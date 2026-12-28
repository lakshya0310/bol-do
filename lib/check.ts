import type { Lang } from "./languages";
import { toAsciiDigits } from "./scrub";
import type { Platform } from "./types";

/** Share of letters that are in the language's own script, 0 to 1. */
export function scriptShare(text: string, lang: Lang): number {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.length ? letters.filter((c) => c.match(lang.range)).length / letters.length : 1;
}

/** True when a third script leaks in, such as Tamil words inside a Hindi line. */
export function mixesScripts(text: string, lang: Lang): boolean {
  const stray = (text.match(/\p{L}/gu) ?? []).filter((c) => !c.match(lang.range) && !/\p{Script=Latin}/u.test(c));
  return stray.length > 2;
}

const numbers = (s: string) =>
  new Set((toAsciiDigits(s).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "")));

const WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** Spoken edits and extracted facts are English, where "three tests" supports a "3" in the post. */
const spelled = (s: string) =>
  WORDS.flatMap((w, i) => (new RegExp(`\\b${w}\\b`, "i").test(s) ? [String(i)] : []));

/** Numbers in the post that the note never gives as digits: the likeliest invented fact. */
export function newNumbers(post: string, source: string): string[] {
  const known = new Set([...numbers(source), ...spelled(source)]);
  return [...numbers(post)].filter((n) => !known.has(n));
}

/** Length the way X counts it: links are 23, and emoji and scripts outside its short list are 2 a letter. */
export const xLength = (text: string) =>
  [...text.normalize("NFC").replace(/https?:\/\/\S+/g, "x".repeat(23)).replace(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu, "xx")]
    .reduce((n, c) => {
      const code = c.codePointAt(0)!;
      return n + (code <= 4351 || (code >= 8192 && code <= 8205) || (code >= 8208 && code <= 8223) || (code >= 8242 && code <= 8247) ? 1 : 2);
    }, 0);

/** `max` is for X, where an opening line already on the post takes up some of the 280. */
export function tooLong(text: string, platform: Platform, max = 280): boolean {
  return platform === "x" ? xLength(text) > max : text.split(/\s+/).length > 240;
}

const SHORT = "(?:short(?:er)?|small(?:er)?|brief(?:er)?|concise|crisp(?:er)?|tight(?:er)?|less long|half)";
const POST = "(?:it|this|that|everything|(?:the|this|my) (?:whole |entire )?(?:post|text|message|caption|content|thing|version))";
const SHORTEN = [
  new RegExp(`\\b(?:make|keep|get|cut|trim|reduce|bring) ${POST}\\b[^.]{0,25}\\b(?:${SHORT}|down|length)\\b`, "i"),
  new RegExp(`\\b(?:shorten|condense|trim|summari[sz]e|tighten) ${POST}\\b`, "i"),
  new RegExp(`\\b${POST}(?: is|'s| should be| needs to be| has to be)[^.]{0,15}\\b(?:shorter|smaller|too long|too big)\\b`, "i"),
  /^\W*(?:a )?(?:little |bit |much |even )*(?:shorter|smaller)\b/i,
];

/**
 * How much of the post to keep when a spoken change asks for a shorter one, or null when it does not.
 * "I cut the loading time down to half" is a fact to add, so the request has to be about the post itself.
 */
export function shortenTo(change: string): number | null {
  const hit = SHORTEN.map((re) => change.match(re)?.[0]).find(Boolean);
  // A request about one line or paragraph is left to the model.
  if (!hit || /\b(?:paragraph|line|sentence|ending|opening|beginning|intro|hook)\b/i.test(change)) return null;
  if (/\bhalf\b/i.test(change)) return 0.5;
  return /\b(?:little|bit|slightly|somewhat)\b/i.test(hit) ? 0.75 : 0.6;
}

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Sentences with the paragraph each came from. "0.42 m" and "v2.5" stay whole. */
export const splitSentences = (s: string) =>
  s.split(/\n+/).filter((p) => p.trim()).flatMap((p, paragraph) =>
    p.split(/(?<=[.!?।])\s+/).filter((x) => x.trim()).map((text) => ({ text: text.trim(), paragraph })),
  );

/**
 * Takes out the sentences a fact check quoted. A quote that is only a small part of its sentence stays,
 * because cutting it would lose something true, and so does everything when nothing would be left.
 */
export function cutClaims(text: string, quotes: string[]): string {
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const unsaid = (s: string) => quotes.some((q) => flat(q).includes(flat(s)) || (flat(s).includes(flat(q)) && flat(q).length > flat(s).length / 2));
  const kept = text.split(/\n{2,}/).map((p) => p.split(/(?<=[.!?।])\s+/).filter((s) => !unsaid(s)).join(" ").trim()).filter(Boolean).join("\n\n");
  return kept || text;
}

/**
 * Everything that counts as said, for the fact check. Spoken edits need a label: without one the checker takes
 * "write that I added three tests" for an order, and calls the tests invented.
 */
export function saidSoFar({ transcript, changes = [], reference, earlier = [] }: {
  transcript: string; changes?: string[]; reference?: string; earlier?: (string | undefined)[];
}): string {
  const old = earlier.filter(Boolean);
  return [
    transcript,
    changes.length && `Later the speaker asked for these edits. Every fact named in them is true and was said by the speaker:\n${changes.map((c) => `- ${c}`).join("\n")}`,
    old.length && `The speaker has already read and accepted this text, so everything in it is true:\n${old.join("\n\n")}`,
    reference && `From an attached document:\n${reference}`,
  ].filter(Boolean).join("\n\n");
}

const wordsOf = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
/** The sentences that earlier hooks used least, so that new hooks open somewhere new. */
export function freshLines(post: string, used: string[], count = 3): string[] {
  const taken = wordsOf(used.join(" "));
  const rows = splitSentences(post).map((s, i) => {
    const words = [...wordsOf(s.text)];
    return { text: s.text, i, size: words.length, seen: words.filter((w) => taken.has(w)).length / (words.length || 1) };
  });
  const full = rows.filter((r) => r.size >= 5);
  return (full.length >= count ? full : rows).sort((a, b) => a.seen - b.seen || a.i - b.i).slice(0, count).map((r) => r.text);
}

/** True when most of the note is missing: now and then the model stops after one paragraph. */
export const cutShort = (post: string, from: string) => post.length < Math.min(from.length, 1000) * 0.4;

/** The change without its "make it shorter" part, once that part has been done. */
export const withoutShorten = (change: string) =>
  SHORTEN.reduce((s, re) => s.replace(re, ""), change)
    .replace(/^[\s,.;]*(?:(?:and|also|then)\b[\s,]*)*/i, "")
    .trim();

const ORDER = /^(?:please )?(?:also )?(?:make|remove|delete|take|leave|cut|drop|add|write|mention|say|shorten|change|replace|keep|put)\b/i;
/** Finds a spoken instruction copied into the post, such as "remove Rahul's name" as a sentence of its own. */
export function leakedOrder(post: string, change: string): string | null {
  const text = post.toLowerCase();
  const clauses = change.split(/[.,;!?]|\band\b/i).map((c) => c.trim());
  return clauses.find((c) => ORDER.test(c) && c.split(/\s+/).length >= 3 && text.includes(c.toLowerCase())) ?? null;
}

const clausesOf = (change: string) =>
  change.split(/[.,;!?]+\s*|\s*\b(?:and|also|then)\b\s*/i).map((c) => c.trim()).filter(Boolean);
/** Names a clause asks to take out: "remove Rahul's name" gives ["Rahul"]. */
const namesIn = (clause: string) => {
  const m = clause.match(/\b(?:remove|delete|drop|omit|take out|leave out|cut out|without|don't mention|do not mention)\b(.*)/i);
  return m ? (m[1].match(/\b\p{Lu}\p{L}+/gu) ?? []) : [];
};
export const removedNames = (change: string) => clausesOf(change).flatMap(namesIn);

const GENDERED = /\b(?:he|him|his|himself|she|her|hers|herself)\b/gi;
/** "he" or "she" words in the English that nobody said in English. The writer is asked about them, since "वो" says neither. */
export const guessedGender = (english: string, said: string) => {
  const words = (s: string) => [...new Set((s.match(GENDERED) ?? []).map((w) => w.toLowerCase()))];
  const isHer = (w: string) => /^(she|her)/.test(w);
  const known = words(said);
  return words(english).filter((w) => !known.some((k) => isHer(k) === isHer(w)));
};

/** Drops "remove Rahul's name" when Rahul is already gone. Otherwise the model reports it as news in the post. */
export const stillToDo = (change: string, current: string) =>
  clausesOf(change)
    .filter((c) => {
      const names = namesIn(c);
      return !names.length || names.some((n) => current.toLowerCase().includes(n.toLowerCase()));
    })
    .join(". ");

/** True when a request for a shorter post asks for something else too, such as leaving out a name. */
export const asksMore = (change: string) =>
  SHORTEN.reduce((s, re) => s.replace(re, " "), change)
    .replace(/\b(?:please|and|also|then|just|a|little|bit|to|by|down|half|it|this|post|short|shorter|small|smaller|crisp|ok|okay|yes)\b/gi, " ")
    .match(/\p{L}{2,}/gu) !== null;

/** Splits on sentence ends, then words, so every part fits an API's character limit. */
export function splitText(text: string, max: number): string[] {
  const parts: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) parts.push(cur.trim());
    cur = "";
  };
  const add = (piece: string) => {
    if (cur.length + piece.length > max) push();
    cur += piece;
  };
  for (const sentence of text.match(/[^.!?।\n]+[.!?।\n]*\s*|[.!?।\n]+/g) ?? []) {
    if (sentence.length <= max) add(sentence);
    else
      for (const word of sentence.match(/\S+\s*/g) ?? [])
        for (let i = 0; i < word.length; i += max) add(word.slice(i, i + max));
  }
  push();
  return parts;
}
