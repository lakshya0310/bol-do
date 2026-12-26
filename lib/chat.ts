import { SarvamError, sarvamJson } from "./sarvam";
import type { Usage } from "./types";

type ChatReply = {
  choices: { message: { content: string | null }; finish_reason: string }[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    prompt_tokens_details?: { cached_tokens?: number } | null;
  };
};

function parseJson(raw: string): unknown {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(raw.slice(a, b + 1));
  } catch {
    return null;
  }
}

/**
 * One chat call that must return JSON. `problem` returns null when the answer is usable,
 * or an instruction for the retry. Two retries at most; a parsed answer that still has a
 * problem is returned rather than lost, and the caller decides what to tell the user.
 */
export async function chatJson<T>(
  system: string,
  user: string,
  schema: object,
  valid: (v: unknown) => v is T,
  problem: (v: T) => string | null | Promise<string | null>,
  { model = "sarvam-105b", temperature = 0.6 }: { model?: string; temperature?: number } = {},
): Promise<{ value: T; usage: Usage }> {
  const usage: Required<Pick<Usage, "chatIn" | "chatCached" | "chatOut">> = { chatIn: 0, chatCached: 0, chatOut: 0 };
  const base = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  let messages = base;
  let last: T | null = null;
  let qualityRetries = 0;

  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await sarvamJson<ChatReply>("/v2/chat/completions", {
      model,
      messages,
      temperature,
      max_tokens: attempt === 0 ? 1200 : 2400,
      // On V2, null leaves thinking on and it eats max_tokens. "none" turns it off.
      reasoning_effort: "none",
      // json_object mode makes the model echo its input, so the schema is spelled out.
      response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
    });
    const cached = r.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    usage.chatIn += (r.usage?.prompt_tokens ?? 0) - cached;
    usage.chatCached += cached;
    usage.chatOut += r.usage?.completion_tokens ?? 0;

    const content = r.choices[0]?.message.content ?? "";
    const parsed = parseJson(content);
    if (!valid(parsed)) {
      messages = [...base, { role: "user", content: "Return only JSON, no prose. Use exactly the keys asked for." }];
      continue;
    }
    last = parsed;
    const fix = await problem(parsed);
    if (!fix || qualityRetries === 2) break;
    qualityRetries++;
    messages = [...base, { role: "assistant", content }, { role: "user", content: `${fix} Return the full JSON again.` }];
  }
  if (last === null) throw new SarvamError(502, "bad_model_output", "The writing step did not return usable text.");
  return { value: last, usage };
}

export const objectOf = (keys: string[], value: object = { type: "string" }) => ({
  type: "object",
  properties: Object.fromEntries(keys.map((k) => [k, value])),
  required: keys,
  additionalProperties: false,
});

export const hasStrings = <K extends string>(v: unknown, keys: K[]): v is Record<K, string> =>
  !!v && typeof v === "object" && keys.every((k) => typeof (v as Record<string, unknown>)[k] === "string" && (v as Record<string, string>)[k].trim() !== "");
