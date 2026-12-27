import { splitSentences, splitText, xLength } from "./check";

const MAX = 280;

/** Fills parts with whole sentences up to `cap`, and keeps the paragraph breaks inside a part. */
function pack(sentences: { text: string; paragraph: number }[], cap: number): string[] {
  const parts: string[] = [];
  let cur = "";
  let last = -1;
  for (const s of sentences) {
    const joined = cur + (s.paragraph === last ? " " : "\n\n") + s.text;
    if (cur && xLength(joined) > cap) {
      parts.push(cur);
      cur = s.text;
    } else cur = cur ? joined : s.text;
    last = s.paragraph;
  }
  return cur ? [...parts, cur] : parts;
}

/** Splits a long post into numbered parts for X. A sentence is only broken when it cannot fit in one part. */
export function splitThread(text: string, max = MAX): string[] {
  if (xLength(text) <= max) return [text.trim()];
  const room = max - 7; // for "\n\n12/12"
  const sentences = splitSentences(text).flatMap((s) =>
    // Half the room, because a letter can count as two on X.
    (xLength(s.text) <= room ? [s.text] : splitText(s.text, Math.floor(room / 2))).map((t) => ({ text: t, paragraph: s.paragraph })),
  );
  let parts = pack(sentences, room);
  // Same number of parts, but even: otherwise the last one is often a single short line.
  for (let cap = room - 10; cap > 0; cap -= 10) {
    const tighter = pack(sentences, cap);
    if (tighter.length > parts.length) break;
    parts = tighter;
  }
  return parts.map((p, i) => `${p}\n\n${i + 1}/${parts.length}`);
}
