import { chatJson } from "./chat";
import { splitSentences, wordCount, xLength } from "./check";
import { addUsage } from "./cost";
import { ALIGN, KEEP_QUESTION } from "./prompts";
import { sarvamJson } from "./sarvam";
import type { PaneId, Usage } from "./types";

type Other = "voice" | "target";
/** For each sentence of a version, in order, the English sentence numbers that say the same thing. */
export type Alignment = Partial<Record<Other, number[][]>>;

// "It worked first time" means nothing once the sentence before it is gone.
const LEANS_BACK = /^(?:So|It|That|This|These|Those|He|She|They|His|Her|Their|Because of|Which|But|And)\b|\b(?:his|her|he|she|him)\b/i;

const pick = (text: string, keep: (n: number) => boolean) => {
  let out = "";
  let last = -1;
  splitSentences(text).forEach((s, i) => {
    if (!keep(i + 1)) return;
    out += (out ? (s.paragraph === last ? " " : "\n\n") : "") + s.text;
    last = s.paragraph;
  });
  return out;
};

/** Which English sentences stay: highest score first, until the word budget is full. */
export function choose(english: string, scores: number[], keep: number): Set<number> {
  const sentences = splitSentences(english);
  const budget = Math.max(15, wordCount(english) * keep * 1.05);
  const kept = new Set<number>();
  let words = 0;
  const order = sentences.map((_, i) => i).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0) || a - b);
  for (const i of order) {
    const need: number[] = [];
    for (let j = i; j >= 0 && !kept.has(j + 1); j--) {
      need.push(j + 1);
      if (!LEANS_BACK.test(sentences[j].text)) break;
    }
    const cost = need.reduce((sum, n) => sum + wordCount(sentences[n - 1].text), 0);
    if (!need.length || (kept.size && words + cost > budget)) continue;
    words += cost;
    need.forEach((n) => kept.add(n));
  }
  return kept;
}

/** Cuts every version to the same content. Whole sentences only, so nothing can be invented. */
export function cut<T extends Partial<Record<PaneId, string>> & { english: string }>(texts: T, kept: Set<number>, align: Alignment): T {
  const out = { ...texts, english: pick(texts.english, (n) => kept.has(n)) };
  for (const p of ["voice", "target"] as Other[])
    if (texts[p]) out[p] = pick(texts[p], (n) => (align[p]?.[n - 1] ?? []).some((e) => kept.has(e))) || texts[p];
  return out;
}

type Texts = { voice: string; english: string; target?: string };

export async function shortenPosts(texts: Texts, change: string, keep: number) {
  const { scores, align, usage } = await weigh(texts, change);
  return { ...cut(texts, choose(texts.english, scores, keep), align), usage };
}

/** Cuts until every version is within `max` characters. Asked to do this itself, 105B often stays over. */
export async function fitPosts(texts: Texts, max: number) {
  const { scores, align, usage } = await weigh(texts, "Make it short enough for X.");
  return { ...fit(texts, scores, align, max), usage };
}

export function fit<T extends Texts>(texts: T, scores: number[], align: Alignment, max: number): T {
  let out = texts;
  // The opening sentence says what the post is about, and the rest makes no sense without it.
  const ranked = scores.map((s, i) => (i === 0 ? Infinity : s));
  for (let keep = 0.95; keep > 0; keep -= 0.05) {
    out = cut(texts, choose(texts.english, ranked, keep), align);
    if ([out.voice, out.english, out.target ?? ""].every((t) => xLength(t) <= max)) break;
  }
  return out;
}

/** How much each English sentence matters, and which sentences of the other versions match it. */
async function weigh(texts: Texts, change: string) {
  const english = splitSentences(texts.english);
  const others = (["voice", "target"] as Other[]).filter((p) => texts[p]);
  const list = (text: string) => splitSentences(text).map((s, i) => `${i + 1}. ${s.text}`).join("\n");
  const sizes = Object.fromEntries(others.map((p) => [p, splitSentences(texts[p]!).length]));

  type Out = Record<Other, number[][]>;
  const valid = (v: unknown): v is Out =>
    others.every((p) => {
      const rows = (v as Out)?.[p];
      return Array.isArray(rows) && rows.length === sizes[p] && rows.every(Array.isArray);
    });
  const row = { type: "array", items: { type: "integer" } };

  const [prism, aligned] = await Promise.all([
    sarvamJson<{ answers: Record<string, { noul: number }>; usage: { input_tokens: number } }>("/v2/systemone", {
      model: "sarvam-prism",
      state: `Post:\n${texts.english}\n\nThe speaker said: ${change}`,
      questions: Object.fromEntries(english.map((s, i) => [`s${i + 1}`, KEEP_QUESTION(s.text)])),
    }),
    chatJson(
      ALIGN,
      `english:\n${list(texts.english)}\n\n${others.map((p) => `${p} (${sizes[p]} sentences):\n${list(texts[p]!)}`).join("\n\n")}\n\nMatch them now.`,
      {
        type: "object",
        properties: Object.fromEntries(others.map((p) => [p, { type: "array", items: row, minItems: sizes[p], maxItems: sizes[p] }])),
        required: others,
        additionalProperties: false,
      },
      valid,
      () => null,
      { temperature: 0.1 },
    ),
  ]);
  const scores = english.map((_, i) => prism.answers[`s${i + 1}`]?.noul ?? 0);
  const usage: Usage = addUsage(aligned.usage, { prismIn: prism.usage.input_tokens });
  return { scores, align: aligned.value as Alignment, usage };
}
