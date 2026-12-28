import { chatJson, hasStrings, objectOf } from "./chat";
import { asksMore, cutClaims, cutShort, guessedGender, leakedOrder, mixesScripts, newNumbers, removedNames, saidSoFar, scriptShare, shortenTo, splitSentences, stillToDo, tooLong, withoutShorten } from "./check";
import { addUsage } from "./cost";
import { byDictCode, byId, ENGLISH } from "./languages";
import { checkFacts, showsGender } from "./factcheck";
import { EDIT, FOLLOW, LENGTH_RULE, REFERENCE_RULE, SHAPE, VOICE_MATCH } from "./prompts";
import { fitPosts, shortenPosts } from "./shorten";
import { postLines, trace } from "./sources";
import { translate } from "./translate";
import { type Claim, HOOK_IDS, type HookId, type PaneId, type Usage, type WriteReply, type WriteRequest } from "./types";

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
  const source = [req.transcript, ...(req.facts?.facts ?? []), req.reference ?? "", ...changes, req.english ?? ""].join("\n");
  // Text already on screen counts as said: the speaker may have typed a fact in.
  const said = saidSoFar({ transcript: req.transcript, changes, reference: req.reference, earlier: [req.english, ...Object.values(req.current ?? {})] });
  const quote = (s: string) => `"""\n${s.replaceAll('"""', '"')}\n"""`;

  const max = 280 - (req.hookLength ? Math.min(req.hookLength + 2, 140) : 0);
  const lengthRule = LENGTH_RULE[req.platform].replace("280", String(max));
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
  const follow = req.part === "target" && !req.current && req.english;
  const english = follow ? `\n\nThe English version, already finished:\n${quote(req.english!)}` : "";
  // With the note in view, the model puts back the sentences that were just cut.
  // For X the English has been cut to fit, and the note would bring the rest back too.
  const note = req.alreadyCut || (follow && req.platform === "x") ? "" : `Voice note:
${quote(req.transcript)}${facts}`;
  const user = `${note}${reference}${edits}${current}${english}

Platform: ${lengthRule}
${language}
${req.current ? EDIT : follow ? FOLLOW : SHAPE}${carry}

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

  // A second model looks for things the speaker never said. If it is down, the post still gets through.
  let checking: Usage = {};
  const seen = new Map<string, Promise<Claim[]>>();
  const unsaid = (post: string) => {
    if (!seen.has(post))
      seen.set(post, checkFacts(said, post).then(async (r) => {
        checking = addUsage(checking, r.usage);
        return follow && r.claims.length ? secondOpinion(post, r.claims) : r.claims;
      }).catch(() => []));
    return seen.get(post)!;
  };
  // The check sometimes doubts a faithful translation. The English is checked already, so a line that matches it stays.
  const secondOpinion = async (post: string, claims: Claim[]) => {
    const lines = postLines(post);
    const r = await trace(lines, postLines(req.english!)).catch(() => null);
    if (!r) return claims;
    checking = addUsage(checking, r.usage);
    const flat = (s: string) => s.replace(/\s+/g, " ").trim();
    return claims.filter((c) => {
      const at = lines.findIndex((l) => flat(l).includes(c.quote) || c.quote.includes(flat(l)));
      return at < 0 || !r.from[at].length;
    });
  };
  const thin = (post: string) => Boolean(follow) && req.platform === "linkedin" && postLines(post).length < postLines(req.english!).length * 0.7;

  // If Prism is down, the writer's word stands: a guess is better than no post.
  const shown = new Map<string, Promise<boolean>>();
  const genderShown = (who: "he" | "she") => {
    if (!shown.has(who))
      shown.set(who, showsGender(said, who).then((r) => {
        checking = addUsage(checking, r.usage);
        return r.shown;
      }).catch(() => true));
    return shown.get(who)!;
  };
  const { value, usage } = await chatJson(VOICE_MATCH, user, schema, valid, async (v) => {
    const r = romanised(v);
    if (r) return `"${r}" is romanised. Write in ${langOf[r]!.script} script only.`;
    const mixed = panes.find((p) => langOf[p] && mixesScripts(text(v, p), langOf[p]!));
    if (mixed) return `"${mixed}" mixes in a third script. Use ${langOf[mixed]!.script} script and Latin letters only.`;
    const long = panes.find((p) => tooLong(text(v, p), req.platform, max));
    if (long) return `"${long}" is too long. ${lengthRule}`;
    const part = !req.current && req.platform === "linkedin" && panes.find((p) => cutShort(text(v, p), req.english ?? req.transcript));
    if (part) return `"${part}" stops early and leaves out most of what was said. Write the whole post.`;
    if (follow && thin(text(v, "target"))) return `"target" leaves things out. Say everything these ${splitSentences(req.english!).length} sentences say:\n${quote(req.english!)}`;
    const leak = panes.map((p) => leakedOrder(text(v, p), changes.join(". "))).find(Boolean);
    if (leak) return `"${leak}" is an instruction to you, not part of the post. Take that sentence out and do what it says.`;
    const name = req.current && removedNames(changes.at(-1) ?? "").find((n) => panes.some((p) => new RegExp(`\\b${n}\\b`, "i").test(text(v, p))));
    if (name) return `"${name}" is still in the post. Take the name out, and do not say that you did.`;
    // The third version is matched to the finished English, so extra sentences mean something was not taken out.
    const english = req.part === "target" && (req.current?.english ?? req.english);
    if (english && splitSentences(text(v, "target")).length > splitSentences(english).length + 1)
      return `"target" says more than the English version. Give only what these ${splitSentences(english).length} sentences say:\n${quote(english)}`;
    const invented = panes.flatMap((p) => newNumbers(text(v, p), source));
    if (invented.length)
      return `These numbers are not in the note as digits: ${[...new Set(invented)].join(", ")}. Keep one only if the speaker said it in words. Remove any other.`;
    const claims = (await Promise.all(panes.map((p) => unsaid(text(v, p))))).flat();
    if (claims.length)
      return `The speaker never said this:\n${claims.map((c) => `- "${c.quote}"`).join("\n")}\nTake it out of every version, put nothing in its place, and keep every other sentence as it is.`;
    const guessed = req.part === "own" ? guessedGender(text(v, "english"), said) : [];
    for (const who of ["she", "he"] as const) {
      const words = guessed.filter((w) => /^(she|her)/.test(w) === (who === "she"));
      if (words.length && !(await genderShown(who)))
        return `"english" says ${words.map((w) => `"${w}"`).join(", ")}, but the note does not say whether that person is a man or a woman. Use the name or "they" instead, and keep every other word as it is.`;
    }
    return null;
  });

  const reply: WriteReply = { warnings: {}, usage, hooks: value.hooks };
  const left = await Promise.all(panes.map((p) => unsaid(text(value, p))));
  reply.usage = addUsage(usage, checking);
  for (const [i, p] of panes.entries()) reply[p] = cutClaims(text(value, p), left[i].map((c) => c.quote));
  if (follow && thin(reply.target!)) {
    const whole = await translate(req.english!, target.id).catch(() => null);
    if (whole) {
      reply.target = clean(whole.text);
      reply.usage = addUsage(reply.usage, whole.usage);
    }
  }

  if (req.platform === "x" && panes.some((p) => tooLong(reply[p]!, "x", max))) {
    const against = reply.english ?? req.english ?? req.current?.english;
    const main = reply.voice ?? reply.target;
    if (against && main) {
      const short = await fitPosts({ voice: main, english: against }, max);
      reply.usage = addUsage(reply.usage, short.usage);
      if (req.part === "own") Object.assign(reply, { voice: short.voice, english: short.english });
      else reply.target = short.voice;
    }
  }
  for (const p of panes) {
    const extra = newNumbers(reply[p]!, source);
    if (extra.length) reply.warnings[p] = `Check ${extra.join(", ")}: not in your note as a digit.`;
  }
  return reply;
}
