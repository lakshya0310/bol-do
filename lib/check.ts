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

export function tooLong(text: string, platform: Platform): boolean {
  return platform === "x" ? [...text].length > 280 : text.split(/\s+/).length > 240;
}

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
