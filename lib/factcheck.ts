import { chatJson } from "./chat";
import { FACT_CHECK, GENDER_QUESTION } from "./prompts";
import { sarvamJson } from "./sarvam";
import type { Claim, Usage } from "./types";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Keeps only quotes that really are in the post, so the checker cannot make one up. */
export function realClaims(claims: Claim[], post: string): Claim[] {
  const text = squash(post);
  const seen = new Set<string>();
  return claims
    .map((c) => ({ quote: squash(c.quote), why: squash(c.why) }))
    .filter((c) => c.quote.length > 3 && text.includes(c.quote) && !seen.has(c.quote) && seen.add(c.quote))
    .slice(0, 5);
}

/** A second model, on Token Factory, checks what 105B wrote: a writer should not mark its own work. */
export async function checkFacts(source: string, post: string): Promise<{ claims: Claim[]; usage: Usage }> {
  type Out = { unsupported: Claim[] };
  const valid = (v: unknown): v is Out =>
    Array.isArray((v as Out)?.unsupported) &&
    (v as Out).unsupported.every((c) => typeof c?.quote === "string" && typeof c?.why === "string");
  const claim = {
    type: "object",
    properties: { quote: { type: "string" }, why: { type: "string" } },
    required: ["quote", "why"],
    additionalProperties: false,
  };
  const { value, usage } = await chatJson(
    FACT_CHECK,
    `What the speaker said:\n"""\n${source}\n"""\n\nPost:\n"""\n${post}\n"""`,
    { type: "object", properties: { unsupported: { type: "array", items: claim } }, required: ["unsupported"], additionalProperties: false },
    valid,
    () => null,
    { model: "deepseekv4.1-flash-1214", temperature: 0.1 },
  );
  return {
    claims: realClaims(value.unsupported, post),
    usage: { factoryIn: (usage.chatIn ?? 0) + (usage.chatCached ?? 0), factoryOut: usage.chatOut },
  };
}

/** Whether the note itself shows that someone is a man or a woman, by a family word or by grammar. */
export async function showsGender(note: string, who: "he" | "she"): Promise<{ shown: boolean; usage: Usage }> {
  const r = await sarvamJson<{ answers: { how: { probabilities: Record<string, number> } }; usage: { input_tokens: number } }>(
    "/v2/systemone",
    { model: "sarvam-prism", state: `The note:\n${note}`, questions: { how: GENDER_QUESTION(who) } },
    15_000,
  );
  const p = r.answers.how.probabilities;
  return { shown: (p.family ?? 0) + (p.grammar ?? 0) >= 0.7, usage: { prismIn: r.usage.input_tokens } };
}
