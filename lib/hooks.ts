import { chatJson, hasStrings, objectOf } from "./chat";
import { mixesScripts, scriptShare } from "./check";
import { byDictCode, byId } from "./languages";
import { HOOK_QUESTION, HOOKS, REGRET_QUESTIONS } from "./prompts";
import { sarvamJson } from "./sarvam";
import { HOOK_IDS, type Hook, type HookId, type Platform, type RegretId, type RegretReply, type Usage } from "./types";

type Prism<A> = { answers: A; usage: { input_tokens: number } };
const platformName = (p: Platform) => (p === "x" ? "X" : "LinkedIn");

export async function makeHooks(req: {
  post: string;
  platform: Platform;
  spoken: string | null;
  targetId: string;
}): Promise<{ hooks: Hook[]; usage: Usage }> {
  const target = byId(req.targetId);
  type Out = Record<HookId, { voice: string; english: string; target: string }>;
  const valid = (v: unknown): v is Out =>
    !!v && typeof v === "object" && HOOK_IDS.every((k) => hasStrings((v as Out)[k], ["voice", "english", "target"]));

  const own = byDictCode(req.spoken);
  const { value, usage } = await chatJson(
    HOOKS,
    `Post:
"""
${req.post}
"""

Platform: ${platformName(req.platform)}
"voice" is the language of the post${own ? `, ${own.label}` : ""}: that language in its own script, English words in Latin letters.
"english" is English. "target" is ${target.label} in ${target.script} script.

Write the three hooks now.`,
    objectOf(HOOK_IDS, objectOf(["voice", "english", "target"])),
    valid,
    (v) => {
      const bad = HOOK_IDS.find(
        (k) => (own && mixesScripts(v[k].voice, own)) || mixesScripts(v[k].target, target) || scriptShare(v[k].target, target) < 0.4,
      );
      return bad ? `Hook ${bad} uses the wrong script. "voice" is ${own?.script ?? "the note's script"}, "target" is ${target.script}. Never mix the two.` : null;
    },
  );

  const lines = Object.fromEntries(HOOK_IDS.map((k) => [k, value[k].voice])) as Record<HookId, string>;
  const r = await sarvamJson<Prism<{ hook: { probabilities: Record<HookId, number> } }>>("/v2/systemone", {
    model: "sarvam-prism",
    state: `Platform: ${platformName(req.platform)}.\nPost:\n${req.post}\n\nHooks:\n${HOOK_IDS.map((k) => `${k}: ${lines[k]}`).join("\n")}`,
    questions: { hook: HOOK_QUESTION(lines) },
  });
  return {
    hooks: HOOK_IDS.map((id) => ({ id, ...value[id], p: r.answers.hook.probabilities[id] ?? 0 })),
    usage: { ...usage, prismIn: r.usage.input_tokens },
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
