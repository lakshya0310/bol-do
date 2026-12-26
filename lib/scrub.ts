// Deterministic PII pass. A regex never makes up a phone number.
export type PiiKind = "phone number" | "email address" | "link" | "@handle" | "address";

const PATTERNS: [PiiKind, RegExp][] = [
  ["email address", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["link", /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi],
  ["@handle", /(?<![\w.])@[A-Za-z_][\w.]{1,29}\b/g],
  // Indian mobiles with or without +91, in 5+5, 3+3+4 or unbroken form, and landlines with an STD code.
  ["phone number", /(?<![\d.₹])(?:(?:\+|00)?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g],
  ["phone number", /(?<![\d.₹])(?:(?:\+|00)?91[\s-]?|0)?[6-9]\d{2}[\s-]\d{3}[\s-]\d{4}(?!\d)/g],
  ["phone number", /(?<![\d.₹])0\d{2,4}[\s-]\d{6,8}(?!\d)/g],
  ["phone number", /(?<!\d)\+\d{1,3}[\s-]?(?:\d[\s-]?){7,11}\d(?!\d)/g],
  ["address", /\b(?:flat|house|plot|door|room)\s*(?:no\.?|number|#)\s*[\w/-]*\d[\w/-]*(?:,\s*[^,.\n।]{2,40}){0,3}/gi],
  ["address", /\b\d{1,4}[A-Za-z]?,?\s+(?:[A-Z][\w']+\s+){1,3}(?:Street|St|Road|Rd|Lane|Nagar|Colony|Marg|Avenue|Layout)\b/g],
];

// Phone numbers are often written in the digits of the post's own script.
const INDIC_ZEROS = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
export const toAsciiDigits = (s: string) =>
  s.replace(/[\u0966-\u0d6f]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const zero = INDIC_ZEROS.find((z) => code >= z && code <= z + 9);
    return zero === undefined ? ch : String(code - zero);
  });

/** Takes the whole sentence when little else is in it, so "My number is ..." leaves no stub. */
function widen(text: string, from: number, to: number): [number, number] {
  const before = text.slice(0, from).search(/(?:[^\s.!?।][^.!?।\n]*)?$/);
  const rest = text.slice(to).match(/^[^.!?।\n]*[.!?।]*[ \t]*/)![0];
  const left = `${text.slice(before, from)} ${rest}`.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w));
  return left.length <= 4 ? [before, to + rest.length] : [from, to];
}

export function scrub(input: string): { text: string; found: PiiKind[] } {
  const found = new Set<PiiKind>();
  let text = input;
  for (const [kind, re] of PATTERNS) {
    // Digit conversion keeps string length, so match positions carry over to the original.
    const spans = [...toAsciiDigits(text).matchAll(re)];
    if (!spans.length) continue;
    found.add(kind);
    for (const m of spans.reverse()) {
      const [from, to] = widen(text, m.index, m.index + m[0].length);
      text = text.slice(0, from) + text.slice(to);
    }
  }
  if (!found.size) return { text: input, found: [] };
  text = text.replace(/\(\s*\)/g, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+([,.!?।])/g, "$1").trim();
  return { text, found: [...found] };
}
