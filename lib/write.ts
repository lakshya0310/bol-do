import { chatJson, hasStrings, objectOf } from "./chat";
import { mixesScripts, newNumbers, scriptShare, tooLong } from "./check";
import { byDictCode, byId, ENGLISH } from "./languages";
import { EDIT, LENGTH_RULE, REFERENCE_RULE, SHAPE, VOICE_MATCH } from "./prompts";
import { HOOK_IDS, type HookId, type PaneId, type WriteReply, type WriteRequest } from "./types";

const clean = (s: string) => s.replace(/\s*[—–]\s*/g, ", ").trim();

export async function writePosts(req: WriteRequest): Promise<WriteReply> {
  const own = byDictCode(req.spoken);
  const target = byId(req.targetId);
  const panes: PaneId[] = req.part === "own" ? ["voice", "english"] : ["target"];
  const langOf = { voice: own, english: ENGLISH, target };
  const changes = req.changes ?? [];
  const source = [req.transcript, ...(req.facts?.facts ?? []), req.reference ?? "", ...changes].join("\n");
  const quote = (s: string) => `"""\n${s.replaceAll('"""', '"')}\n"""`;

  const keys = [...panes, ...(req.hooks ? ["hooks"] : [])];
  const facts = req.facts?.facts?.length ? `\n\nFacts in the note:\n${req.facts.facts.map((f) => `- ${f}`).join("\n")}` : "";
  const language =
    req.part === "own"
      ? `Language of "voice": the language of the note${own ? `, ${own.label}` : ""}. Keep the note's own mix: that language in its own script, English words in Latin letters.`
      : `Target language: ${target.label}. <script> is ${target.script}.`;
  const carry = req.hooks
    ? `\n\nAlso return "hooks": these three lines in ${target.label}, ${target.script} script. Do not put them in the post.\n${HOOK_IDS.map((k) => `${k}: ${req.hooks![k]}`).join("\n")}`
    : "";
  const reference = req.reference ? `\n\nAttached text:\n${quote(req.reference)}\n${REFERENCE_RULE}` : "";
  const edits = changes.length
    ? `\n\nChanges the speaker asked for afterwards, oldest first. They count as part of the note:\n${changes.map((c) => `- ${c}`).join("\n")}`
    : "";
  const current = req.current
    ? `\n\nCurrent text:\n${panes.map((p) => `${p}:\n${quote(req.current![p] ?? "")}`).join("\n")}${
        req.part === "target" && req.current.english
          ? `\n\nThe English version, with the change already made:\n${quote(req.current.english)}\nEnd up with the same content as this: drop any sentence it no longer has, add any it gained.`
          : ""
      }`
    : "";
  const user = `Voice note:
${quote(req.transcript)}${facts}${reference}${edits}${current}

Platform: ${LENGTH_RULE[req.platform]}
${language}
${req.current ? EDIT : SHAPE}${carry}

Write the post now. Return JSON with only these keys: ${keys.join(", ")}. Give each post as an array of strings, one per ${req.platform === "x" ? "line" : "short paragraph of 1 to 3 sentences"}.`;
  const schema = {
    ...objectOf(keys),
    properties: Object.fromEntries(keys.map((k) => [k, k === "hooks" ? objectOf(HOOK_IDS) : { type: "array", items: { type: "string" }, minItems: 1 }])),
  };

  // Asked for one string, the model returns one unbroken block, so each post comes back as paragraphs.
  type Out = Record<PaneId, string[]> & { hooks?: Record<HookId, string> };
  const valid = (v: unknown): v is Out =>
    !!v &&
    panes.every((p) => {
      const list = (v as Out)[p];
      return Array.isArray(list) && list.every((x) => typeof x === "string") && list.join("").trim() !== "";
    }) && (!req.hooks || hasStrings((v as { hooks?: unknown }).hooks, ["A", "B", "C"]));

  const text = (v: Out, p: PaneId) => clean(v[p].map((x) => x.trim()).filter(Boolean).join("\n\n"));
  const romanised = (v: Out) =>
    panes.find((p) => {
      const lang = langOf[p];
      // The voice pane is code-mixed on purpose, so it is allowed far more Latin.
      return lang && lang.id !== "en" && scriptShare(text(v, p), lang) < (p === "voice" ? 0.25 : 0.5);
    });

  const { value, usage } = await chatJson(VOICE_MATCH, user, schema, valid, (v) => {
    const r = romanised(v);
    if (r) return `"${r}" is romanised. Write in ${langOf[r]!.script} script only.`;
    const mixed = panes.find((p) => langOf[p] && mixesScripts(text(v, p), langOf[p]!));
    if (mixed) return `"${mixed}" mixes in a third script. Use ${langOf[mixed]!.script} script and Latin letters only.`;
    const long = panes.find((p) => tooLong(text(v, p), req.platform));
    if (long) return `"${long}" is too long. ${LENGTH_RULE[req.platform]}`;
    const invented = panes.flatMap((p) => newNumbers(text(v, p), source));
    if (invented.length)
      return `These numbers are not in the note as digits: ${[...new Set(invented)].join(", ")}. Keep one only if the speaker said it in words. Remove any other.`;
    return null;
  });

  const reply: WriteReply = { warnings: {}, usage, hooks: value.hooks };
  for (const p of panes) {
    reply[p] = text(value, p);
    const extra = newNumbers(reply[p], source);
    if (extra.length) reply.warnings[p] = `Check ${extra.join(", ")}: not in your note as a digit.`;
  }
  return reply;
}
