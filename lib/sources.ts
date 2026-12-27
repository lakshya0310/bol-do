import { chatJson } from "./chat";
import { splitSentences } from "./check";
import { TRACE } from "./prompts";
import type { Usage } from "./types";

/** `from` holds sentence numbers of the note, counted from 1. Empty means nothing in the note says this. */
export type Sources = { text: string; note: string[]; lines: { text: string; from: number[] }[] };

/** What the speaker said, in order. Spoken edits count: a fact added aloud is still theirs. */
export const noteLines = (transcript: string, changes: string[]) => [
  ...splitSentences(transcript).map((s) => s.text),
  ...changes.map((c) => `You asked for: ${c}`),
];
/** The lines of a post that say something. A row of hashtags does not. */
export const postLines = (post: string) =>
  splitSentences(post).map((s) => s.text).filter((t) => t.replace(/#[\p{L}\p{M}\p{N}_]+/gu, "").trim().length > 1);

/**
 * Finds the sentence of the note behind each line of the post. The model answers with numbers only,
 * and the words shown are looked up in the note, so it cannot make up a quote.
 */
export async function trace(lines: string[], note: string[]): Promise<{ from: number[][]; usage: Usage }> {
  const list = (rows: string[]) => rows.map((t, i) => `${i + 1}. ${t}`).join("\n");
  type Out = { from: number[][] };
  const valid = (v: unknown): v is Out =>
    Array.isArray((v as Out)?.from) && (v as Out).from.length === lines.length &&
    (v as Out).from.every((r) => Array.isArray(r) && r.every(Number.isInteger));
  const { value, usage } = await chatJson(
    TRACE,
    `note:\n${list(note)}\n\npost (${lines.length} lines):\n${list(lines)}\n\nMatch them now.`,
    {
      type: "object",
      properties: { from: { type: "array", items: { type: "array", items: { type: "integer" } }, minItems: lines.length, maxItems: lines.length } },
      required: ["from"],
      additionalProperties: false,
    },
    valid,
    () => null,
    { model: "deepseekv4.1-flash-1214", temperature: 0.1 },
  );
  return {
    from: value.from.map((r) => [...new Set(r)].filter((n) => n >= 1 && n <= note.length).sort((a, b) => a - b)),
    usage: { factoryIn: (usage.chatIn ?? 0) + (usage.chatCached ?? 0), factoryOut: usage.chatOut },
  };
}
