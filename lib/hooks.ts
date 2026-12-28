import { chatJson, hasStrings, objectOf } from "./chat";
import { freshLines, guessedGender, mixesScripts, scriptShare } from "./check";
import { addUsage } from "./cost";
import { checkFacts, showsGender } from "./factcheck";
import { byDictCode, byId, ENGLISH, extraById } from "./languages";
import { HOOK_QUESTION, HOOKS, REGRET_QUESTIONS } from "./prompts";
import { sarvamJson } from "./sarvam";
import { platformName } from "./share";
import { translate, translateHooks } from "./translate";
import { type Claim, HOOK_IDS, type Hook, type HookId, type Platform, type RegretId, type RegretReply, type Usage } from "./types";

const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

type Prism<A> = { answers: A; usage: { input_tokens: number } };

type HookRequest = {
  post: string;
  platform: Platform;
  spoken: string | null;
  targetId: string;
  avoid?: string[]; // hooks already shown, in the speaker's language, when the speaker asks for new ones
};

type Words = { voice: string; english: string; target: string };

/** Swaps each untrue hook for a true one kept from the try before, as long as it is not there already. */
export function swapUntrue(value: Record<HookId, Words>, untrue: HookId[], spare: Words[]): Record<HookId, Words> {
  const out = { ...value };
  for (const id of untrue) {
    const used = HOOK_IDS.filter((k) => k !== id).map((k) => bare(out[k].english));
    const found = spare.find((h) => !used.includes(bare(h.english)));
    if (found) out[id] = found;
  }
  return out;
}

/** `spare` is only given on the last try: the true hooks of the first one. */
export async function makeHooks(req: HookRequest, spare?: Words[]): Promise<{ hooks: Hook[]; usage: Usage }> {
  // 105B writes the ten languages. For a text-only one, the English hooks go through Translate.
  const extra = extraById(req.targetId);
  const target = byId(req.targetId);
  const keys = extra ? ["voice", "english"] : ["voice", "english", "target"];
  const lastTry = spare !== undefined;
  type Out = Record<HookId, Words>;
  const valid = (v: unknown): v is Out =>
    !!v && typeof v === "object" && HOOK_IDS.every((k) => hasStrings((v as Out)[k], keys));

  const own = byDictCode(req.spoken);
  // The old hooks are not shown to the model: it copies whatever it is told to avoid.
  const fresh = req.avoid?.length ? freshLines(req.post, req.avoid) : [];
  const badVoice = (h: Out[HookId]) => Boolean(own && (mixesScripts(h.voice, own) || (own.id !== "en" && scriptShare(h.voice, own) < 0.3)));
  const badTarget = (h: Out[HookId]) => !extra && (mixesScripts(h.target, target) || scriptShare(h.target, target) < 0.4);
  const wrongScript = (v: Out) => HOOK_IDS.find((k) => badVoice(v[k]) || badTarget(v[k]));
  let checking: Usage = {};
  // A hook sits on top of the post, so it has to be as true as the post.
  let checked: Out | null = null;
  let untrue: HookId[] = [];
  // "वो" says neither he nor she, so an English hook that picks one says something the speaker did not.
  const guessed = async (v: Out, who: "he" | "she"): Promise<Claim[]> => {
    const lines = HOOK_IDS.map((k) => v[k].english).filter((h) => guessedGender(h, req.post).some((w) => /^(she|her)/.test(w) === (who === "she")));
    if (!lines.length) return [];
    const r = await showsGender(req.post, who).catch(() => null);
    checking = addUsage(checking, r?.usage ?? {});
    return !r || r.shown ? [] : lines.map((quote) => ({ quote, why: `It says "${who}", and you did not.` }));
  };
  const factCheck = async (v: Out) => {
    const [facts, he, she] = await Promise.all([
      checkFacts(req.post, HOOK_IDS.map((k) => v[k].english).join("\n")).then((r) => { checking = addUsage(checking, r.usage); return r.claims; }, () => []),
      guessed(v, "he"),
      guessed(v, "she"),
    ]);
    const claims = [...facts, ...he, ...she];
    checked = v;
    untrue = HOOK_IDS.filter((k) => claims.some((c) => v[k].english.includes(c.quote) || c.quote.includes(v[k].english.trim())));
    return claims;
  };
  const reply = await chatJson(
    HOOKS,
    `Post:
"""
${req.post}
"""

Platform: ${platformName(req.platform)}
"voice" is the language of the post${own ? `, ${own.label}` : ""}: that language in its own script, English words in Latin letters.
"english" is English.${extra ? ' Leave out "target".' : ` "target" is ${target.label} in ${target.script} script.`}

${fresh.length ? `\nBuild each hook on its own line of the post, in fresh words. "voice" stays in ${own?.label ?? "the language of the post"} for all three:\n${fresh.map((l, i) => `${HOOK_IDS[i]}: ${l}`).join("\n")}\n` : ""}
Write the three hooks now.`,
    objectOf(HOOK_IDS, objectOf(keys)),
    valid,
    async (v) => {
      const bad = wrongScript(v);
      if (bad) return `Hook ${bad} uses the wrong script. "voice" is ${own?.script ?? "the note's script"}, "target" is ${target.script}. Never mix the two.`;
      const foreign = HOOK_IDS.find((k) => scriptShare(v[k].english, ENGLISH) < 0.5);
      if (foreign) return `Hook ${foreign}: "english" must be in English.`;
      const plain = HOOK_IDS.map((k) => bare(v[k].english));
      const again = HOOK_IDS.find((k) => req.avoid?.some((h) => bare(h) === bare(v[k].voice)));
      if (again) return `Hook ${again} has been used before. Say this line in other words: "${fresh[HOOK_IDS.indexOf(again)] ?? req.post.slice(0, 200)}"`;
      const twin = HOOK_IDS.find((_, i) => plain.indexOf(plain[i]) !== i);
      if (twin) return `Hook ${twin} repeats another hook. Open it on a different fact from the post.`;
      const claims = await factCheck(v);
      return claims.length ? `The post does not say this: ${claims.map((c) => `"${c.quote}"`).join(", ")}. Rewrite those hooks with only what the post says.` : null;
    },
  );

  const { usage } = reply;
  // The last answer can fail an earlier rule and never reach the fact check.
  if (checked !== reply.value) await factCheck(reply.value);
  const value = spare ? swapUntrue(reply.value, untrue, spare) : reply.value;

  // A hook goes straight onto the post, so one in the wrong language is never shown.
  if (wrongScript(value) && lastTry) {
    // Asking a third time rarely helps, so the wrong lines are translated from their English instead.
    await Promise.all(HOOK_IDS.flatMap((k) => {
      const h = value[k];
      const mend = async (part: "voice" | "target", langId: string) => {
        const r = langId === "en" ? { text: h.english, usage: {} } : await translate(h.english, langId);
        h[part] = r.text;
        checking = addUsage(checking, r.usage);
      };
      return [own && badVoice(h) ? mend("voice", own.id) : null, badTarget(h) ? mend("target", target.id) : null];
    }));
  } else if (!lastTry && (wrongScript(value) || untrue.length)) {
    // Same for one the speaker never said: write three more, and keep the true ones in hand.
    const again = await makeHooks(req, HOOK_IDS.filter((k) => !untrue.includes(k) && !badVoice(value[k]) && !badTarget(value[k])).map((k) => value[k]));
    return { ...again, usage: addUsage(addUsage(usage, checking), again.usage) };
  }

  const lines = Object.fromEntries(HOOK_IDS.map((k) => [k, value[k].voice])) as Record<HookId, string>;
  const translated = extra
    ? await translateHooks(Object.fromEntries(HOOK_IDS.map((k) => [k, value[k].english])) as Record<HookId, string>, extra.id)
    : null;
  if (translated) for (const k of HOOK_IDS) value[k].target = translated.hooks[k];
  const r = await sarvamJson<Prism<{ hook: { probabilities: Record<HookId, number> } }>>("/v2/systemone", {
    model: "sarvam-prism",
    state: `Platform: ${platformName(req.platform)}.\nPost:\n${req.post}\n\nHooks:\n${HOOK_IDS.map((k) => `${k}: ${lines[k]}`).join("\n")}`,
    questions: { hook: HOOK_QUESTION(lines) },
  });
  return {
    hooks: HOOK_IDS.map((id) => ({ id, ...value[id], p: r.answers.hook.probabilities[id] ?? 0 })),
    usage: { ...addUsage(usage, checking), ...translated?.usage, prismIn: r.usage.input_tokens },
  };
}

export async function checkRegret(post: string, platform: Platform): Promise<RegretReply> {
  const r = await sarvamJson<Prism<Record<RegretId, { noul: number }>>>("/v2/systemone", {
    model: "sarvam-prism",
    state: `Platform: ${platformName(platform)}.\nPost:\n${post}`,
    questions: REGRET_QUESTIONS,
  });
  const answers = Object.fromEntries(
    Object.entries(r.answers).map(([k, v]) => [k, v.noul]),
  ) as RegretReply["answers"];
  return { answers, usage: { prismIn: r.usage.input_tokens } };
}
