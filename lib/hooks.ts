import { chatJson, hasStrings, objectOf } from "./chat";
import { mixesScripts, scriptShare } from "./check";
import { addUsage } from "./cost";
import { checkFacts } from "./factcheck";
import { byDictCode, byId, ENGLISH, extraById } from "./languages";
import { HOOK_QUESTION, HOOKS, REGRET_QUESTIONS } from "./prompts";
import { sarvamJson } from "./sarvam";
import { platformName } from "./share";
import { translateHooks } from "./translate";
import { HOOK_IDS, type Hook, type HookId, type Platform, type RegretId, type RegretReply, type Usage } from "./types";

type Prism<A> = { answers: A; usage: { input_tokens: number } };

export async function makeHooks(req: {
  post: string;
  platform: Platform;
  spoken: string | null;
  targetId: string;
}): Promise<{ hooks: Hook[]; usage: Usage }> {
  // 105B writes the ten languages. For a text-only one, the English hooks go through Translate.
  const extra = extraById(req.targetId);
  const target = byId(req.targetId);
  const keys = extra ? ["voice", "english"] : ["voice", "english", "target"];
  type Out = Record<HookId, { voice: string; english: string; target: string }>;
  const valid = (v: unknown): v is Out =>
    !!v && typeof v === "object" && HOOK_IDS.every((k) => hasStrings((v as Out)[k], keys));

  const own = byDictCode(req.spoken);
  let checking: Usage = {};
  const { value, usage } = await chatJson(
    HOOKS,
    `Post:
"""
${req.post}
"""

Platform: ${platformName(req.platform)}
"voice" is the language of the post${own ? `, ${own.label}` : ""}: that language in its own script, English words in Latin letters.
"english" is English.${extra ? ' Leave out "target".' : ` "target" is ${target.label} in ${target.script} script.`}

Write the three hooks now.`,
    objectOf(HOOK_IDS, objectOf(keys)),
    valid,
    async (v) => {
      const bad = HOOK_IDS.find(
        (k) => (own && mixesScripts(v[k].voice, own)) || (!extra && (mixesScripts(v[k].target, target) || scriptShare(v[k].target, target) < 0.4)),
      );
      if (bad) return `Hook ${bad} uses the wrong script. "voice" is ${own?.script ?? "the note's script"}, "target" is ${target.script}. Never mix the two.`;
      const foreign = HOOK_IDS.find((k) => scriptShare(v[k].english, ENGLISH) < 0.5);
      if (foreign) return `Hook ${foreign}: "english" must be in English.`;
      const plain = HOOK_IDS.map((k) => v[k].english.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim());
      const twin = HOOK_IDS.find((_, i) => plain.indexOf(plain[i]) !== i);
      if (twin) return `Hook ${twin} repeats another hook. Open it on a different fact from the post.`;
      // A hook sits on top of the post, so it has to be as true as the post.
      const claims = await checkFacts(req.post, HOOK_IDS.map((k) => v[k].english).join("\n"))
        .then((r) => { checking = addUsage(checking, r.usage); return r.claims; }, () => []);
      return claims.length ? `The post does not say this: ${claims.map((c) => `"${c.quote}"`).join(", ")}. Rewrite those hooks with only what the post says.` : null;
    },
  );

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
