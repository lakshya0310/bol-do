import { chatJson, hasStrings, objectOf } from "./chat";
import { asksMore, leakedOrder, mixesScripts, newNumbers, removedNames, scriptShare, shortenTo, splitSentences, stillToDo, tooLong, withoutShorten } from "./check";
import { addUsage } from "./cost";
import { byDictCode, byId, ENGLISH } from "./languages";
import { EDIT, LENGTH_RULE, REFERENCE_RULE, SHAPE, VOICE_MATCH } from "./prompts";
import { shortenPosts } from "./shorten";
import { HOOK_IDS, type HookId, type PaneId, type WriteReply, type WriteRequest } from "./types";

const clean = (s: string) => s.replace(/\s*[—–]\s*/g, ", ").trim();

/** Writes or edits one part of the post. A spoken "make it shorter" is cut first, then edited if it asked for more. */
export async function writePosts(req: WriteRequest): Promise<WriteReply> {
  const change = req.changes?.at(-1) ?? "";
  const keep = req.current && shortenTo(change);
  if (!keep || req.part !== "own" || !req.current?.voice || !req.current.english) return compose(req);

  const { voice, english, target } = req.current;
  const cut = await shortenPosts({ voice, english, target }, change, keep);
  // English decides: it always spells a name in Latin letters, and all versions were cut together.
  const rest = stillToDo(withoutShorten(change), cut.english);
  if (!asksMore(rest)) return { ...cut, warnings: {} };
  const changes = [...req.changes!.slice(0, -1), rest];
  const edited = await compose({ ...req, changes, current: { voice: cut.voice, english: cut.english }, alreadyCut: true });
  // The third version comes back cut but not yet edited: the client sends it on with the finished English.
  return { ...edited, target: cut.target, needsEdit: rest, usage: addUsage(cut.usage, edited.usage) };
}

async function compose(req: WriteRequest): Promise<WriteReply> {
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
    ? `\n\nInstructions the speaker gave afterwards, oldest first. Follow them, and never copy their wording into the post as a sentence. Any new fact in them counts as part of the note:\n${changes.map((c) => `- ${c}`).join("\n")}`
    : "";
  const current = req.current
    ? `\n\nCurrent text:\n${panes.map((p) => `${p}:\n${quote(req.current![p] ?? "")}`).join("\n")}${
        req.part === "target" && req.current.english
          ? `\n\nThe English version, with the change already made:\n${quote(req.current.english)}\nEnd up with the same content as this: drop any sentence it no longer has, add any it gained.`
          : ""
      }`
    : "";
  // With the note in view, the model puts back the sentences that were just cut.
  const note = req.alreadyCut ? "" : `Voice note:
${quote(req.transcript)}${facts}`;
  const user = `${note}${reference}${edits}${current}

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
    const leak = panes.map((p) => leakedOrder(text(v, p), changes.join(". "))).find(Boolean);
    if (leak) return `"${leak}" is an instruction to you, not part of the post. Take that sentence out and do what it says.`;
    const name = req.current && removedNames(changes.at(-1) ?? "").find((n) => panes.some((p) => new RegExp(`\\b${n}\\b`, "i").test(text(v, p))));
    if (name) return `"${name}" is still in the post. Take the name out, and do not say that you did.`;
    // The third version is matched to the finished English, so extra sentences mean something was not taken out.
    const english = req.part === "target" && req.current?.english;
    if (english && splitSentences(text(v, "target")).length > splitSentences(english).length + 1)
      return `"target" says more than the English version. Give only what these ${splitSentences(english).length} sentences say:\n${quote(english)}`;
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
