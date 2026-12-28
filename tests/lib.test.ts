import assert from "node:assert/strict";
import { test } from "node:test";
import { asksMore, cutClaims, cutShort, freshLines, guessedGender, leakedOrder, newNumbers, removedNames, saidSoFar, scriptShare, shortenTo, splitSentences, splitText, stillToDo, withoutShorten, xLength } from "../lib/check";
import { realClaims } from "../lib/factcheck";
import { isComplete, keep, parseSaved, snapshot, titleOf, type Saved } from "../lib/history";
import { addPosted, parseGoal, progress, weekStart } from "../lib/goal";
import { noteLines, postLines } from "../lib/sources";
import { addLine, answers, chunker, fromBase64, languageOf, toBase64, toPcm } from "../lib/interview";
import { swapUntrue } from "../lib/hooks";
import { byDictCode, byId, EXTRA, LANGS, spoken, targetLabel } from "../lib/languages";
import { scrub } from "../lib/scrub";
import { composeUrl, needsShareSheet } from "../lib/share";
import { choose, cut, fit } from "../lib/shorten";
import { splitThread } from "../lib/thread";
import { baseText, initial, reducer } from "../lib/state";

test("a he or she nobody said is questioned, one the speaker said is not", () => {
  assert.deepEqual(guessedGender("Kiran did a review. He was careful with his notes.", "Kiran ने review किया। वो ध्यान से देख रहे थे।"), ["he", "his"]);
  assert.deepEqual(guessedGender("She fixed it.", "My friend fixed it, he is good."), ["she"]);
  assert.deepEqual(guessedGender("He fixed it with his laptop.", "My friend fixed it, he is good."), []);
  assert.deepEqual(guessedGender("They fixed the theme. There it was.", "वो ठीक हो गया"), []);
});

test("scrub removes each kind of PII", () => {
  const cases: [string, string][] = [
    ["Call me on 98765 43210 today", "phone number"],
    ["Call +91-9876543210", "phone number"],
    ["मुझे ९८७६५४३२१० पर call करो", "phone number"],
    ["landline 040-23456789", "phone number"],
    ["mail a.b@iiit.ac.in now", "email address"],
    ["see https://example.com/x?y=1 for more", "link"],
    ["thanks @some_one for this", "@handle"],
    ["I live at Flat No. 302, Sunrise Towers", "address"],
    ["come to 14 Gandhi Nagar", "address"],
  ];
  for (const [input, kind] of cases) {
    const r = scrub(input);
    assert.deepEqual(r.found, [kind], input);
    assert.ok(r.text.length < input.length);
  }
});

test("scrub leaves ordinary numbers alone", () => {
  for (const s of [
    "Cut it from 1200 ms to 340 ms, 71% faster, in 2026",
    "Paid ₹9876543210 for nothing",
    "Trained on 1000000000 rows with v2.5.1",
    "Read 3 papers and 14 pages",
  ])
    assert.deepEqual(scrub(s), { text: s, found: [] });
});

test("splitText keeps every part under the limit and loses no words", () => {
  const text = "पहला वाक्य यहाँ है। दूसरा वाक्य। ".repeat(60) + "x".repeat(2500);
  const parts = splitText(text, 1000);
  assert.ok(parts.every((p) => p.length <= 1000));
  assert.equal(parts.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
});

test("script check separates native from romanised text", () => {
  assert.ok(scriptShare("கடந்த வாரம் நான் ஒரு app செய்தேன்", byId("ta")) > 0.5);
  assert.ok(scriptShare("kadantha vaaram naan oru app", byId("ta")) < 0.1);
});

test("new numbers are caught across scripts", () => {
  assert.deepEqual(newNumbers("४० मिनट, 95%", "it took 40 minutes"), ["95"]);
});

test("ten languages, with the Odia code mapped", () => {
  assert.equal(LANGS.length, 10);
  assert.equal(byId("or").dict, "or-IN");
  assert.equal(byId("or").tts, "od-IN");
  assert.equal(byDictCode("or-IN")?.id, "or");
});

test("scrub leaves no stub sentence behind", () => {
  assert.equal(scrub("I fixed it. My number is 98765 43210. It works now.").text, "I fixed it. It works now.");
  assert.equal(scrub("ठीक हो गया। मेरा number है 98765 43210। अब चलता है।").text, "ठीक हो गया। अब चलता है।");
  assert.equal(scrub("If anyone needs help with this bug call 98765 43210 tonight.").text, "If anyone needs help with this bug call tonight.");
});

test("fact check drops quotes that are not in the post", () => {
  const post = "I fixed it.\n\nOver 500 people use it.";
  const why = "x";
  assert.deepEqual(realClaims([{ quote: "Over 500 people use it.", why }, { quote: "I won a prize", why }], post), [
    { quote: "Over 500 people use it.", why },
  ]);
});

test("the twelve text-only languages are separate from the ten", () => {
  assert.equal(EXTRA.length, 12);
  for (const l of EXTRA) {
    assert.ok(!LANGS.some((x) => x.id === l.id));
    assert.equal(targetLabel(l.id), l.label);
    assert.equal(spoken(l.id), undefined);
  }
});

test("a spoken number supports a digit in the post", () => {
  assert.deepEqual(newNumbers("I added 3 tests and 9 docs", "write that I added three tests"), ["9"]);
});

test("a change drops the old hooks, and undo restores everything", () => {
  const scrub = (text: string) => ({ text, found: [] });
  const wrote = (voice: string) => ({ voice, english: `${voice} en`, warnings: {}, usage: {} });
  let s = reducer(initial, { type: "wrote", platform: "linkedin", targetId: "hi", reply: wrote("old"), scrub });
  s = reducer(s, { type: "hooks", targetId: "hi", hooks: [{ id: "A", voice: "HOOK", english: "HOOK en", target: "t", p: 1 }] });
  s = reducer(s, { type: "hook", id: "A" });
  const before = s.panes;
  assert.equal(before["linkedin:voice"].text, "HOOK\n\nold");
  assert.equal(baseText(s, "linkedin:voice"), "old");
  s = reducer(s, { type: "revised", platform: "linkedin", targetId: "hi", change: "c", replies: [wrote("new")], scrub });
  assert.equal(s.panes["linkedin:voice"].text, "new");
  assert.equal(s.hooks.length, 0);
  assert.deepEqual(s.changes, ["c"]);
  s = reducer(s, { type: "undo" });
  assert.deepEqual(s.panes, before);
  assert.deepEqual(s.changes, []);
  assert.equal(s.applied, "A");
  assert.equal(s.hooks.length, 1);
});

test("a request for a shorter post is recognised, a fact about something short is not", () => {
  const yes: [string, number][] = [
    ["Make it shorter.", 0.6],
    ["Make it a little smaller and remove Rahul's name.", 0.75],
    ["Cut it down to half.", 0.5],
    ["Shorten this post", 0.6],
    ["Please keep it short and crisp", 0.6],
    ["Remove the name and make the post a bit shorter", 0.75],
    ["This is too long", 0.6],
    ["Shorter, please", 0.6],
  ];
  for (const [s, r] of yes) assert.equal(shortenTo(s), r, s);
  for (const s of [
    "Write that I cut the loading time down to half.",
    "Remove Rahul's name",
    "Say that the clip was too short",
    "Add that it took too long to load",
    "Make the second paragraph shorter",
    "Mention that I trimmed the audio",
  ])
    assert.equal(shortenTo(s), null, s);
});

test("only a plain request to shorten skips the edit step", () => {
  for (const s of ["Make it shorter.", "Please make it a little smaller", "Cut it down to half."]) assert.equal(asksMore(s), false, s);
  for (const s of ["Make it shorter and remove Rahul's name", "Make it smaller, and add that I wrote three tests"]) assert.equal(asksMore(s), true, s);
});

test("cutting keeps whole sentences, in order, inside the budget, in every version", () => {
  const english = "I built a small test tool. The weather was hot and very dull.\n\nThe config file had a typo. It worked after I fixed that. Drift was 0.42 m over all.";
  // "It worked" outranks the rest, and brings along the sentence it leans on.
  const kept = choose(english, [0.8, 0.1, 0.3, 0.9, 0.2], 0.6);
  assert.deepEqual([...kept].sort(), [1, 3, 4]);
  const out = cut({ voice: "एक। दो।\n\nतीन, चार। पाँच।", english, target: "" }, kept, { voice: [[1], [2], [3, 4], [5]] });
  assert.equal(out.voice, "एक।\n\nतीन, चार।");
  assert.equal(out.english, "I built a small test tool.\n\nThe config file had a typo. It worked after I fixed that.");
});

test("an instruction never ends up in the post", () => {
  const change = "Make it a little smaller and remove Rahul's name, and also write that I added three tests.";
  assert.equal(withoutShorten(change), "remove Rahul's name, and also write that I added three tests.");
  assert.equal(leakedOrder("It works.\n\nRemove Rahul's name.", change), "remove Rahul's name");
  assert.equal(leakedOrder("It works. I added three tests.", change), null);
  assert.deepEqual(removedNames(change), ["Rahul"]);
  assert.equal(stillToDo(withoutShorten(change), "My friend helped."), "write that I added three tests");
  assert.equal(stillToDo("remove Rahul's name", "Rahul helped."), "remove Rahul's name");
});

test("share links carry the whole post, and only LinkedIn on a phone uses the share sheet", () => {
  const text = "पहली line\n\n50% faster & done #dev";
  for (const p of ["linkedin", "x"] as const) assert.equal(new URL(composeUrl(p, text)).searchParams.get("text"), text);
  assert.equal(needsShareSheet("linkedin", true, true), true);
  assert.equal(needsShareSheet("linkedin", false, true), false);
  assert.equal(needsShareSheet("linkedin", true, false), false);
  assert.equal(needsShareSheet("x", true, true), false);
});

test("a claim the speaker never made is cut, and the true part of a sentence is not", () => {
  const post = "मैंने login page बनाया।\n\nForm center में आया। इससे मुझे लेआउट की अच्छी समझ मिली।";
  assert.equal(cutClaims(post, ["इससे मुझे लेआउट की अच्छी समझ मिली।"]), "मैंने login page बनाया।\n\nForm center में आया।");
  const mixed = "I changed the button colour on the login page for users.";
  assert.equal(cutClaims(mixed, ["for users"]), mixed);
  assert.equal(cutClaims("Only this.", ["Only this."]), "Only this.");
});

test("a post for X is cut to whole sentences until every version fits", () => {
  const say = (n: number) => `Sentence number ${n} tells one more small thing about the app.`;
  const english = Array.from({ length: 12 }, (_, i) => say(i + 1)).join(" ");
  const voice = english.replaceAll("Sentence", "Yeh sentence");
  const out = fit({ voice, english }, Array.from({ length: 12 }, (_, i) => (i === 10 ? 1 : 0.5)), { voice: Array.from({ length: 12 }, (_, i) => [i + 1]) }, 280);
  assert.ok(out.voice.length <= 280 && out.english.length <= 280 && out.english.length > 150);
  assert.ok(out.english.includes(say(11)) && out.english.startsWith(say(1)));
  assert.equal(cutShort("Only the start.", english), true);
  assert.equal(cutShort("I built a page.", "I built a page today."), false);
});

test("a fact in a spoken edit counts as said", () => {
  assert.equal(saidSoFar({ transcript: "note" }), "note");
  assert.match(saidSoFar({ transcript: "note", changes: ["Write that I added three tests."] }), /true and was said by the speaker:\n- Write that I added three tests\./);
});

test("a thread keeps every sentence whole, in order, numbered and within X's limit", () => {
  const long = Array.from({ length: 6 }, (_, p) => Array.from({ length: 3 }, (_, i) => `पहले मैंने step ${p}${i} किया और उससे बहुत कुछ समझ आया।`).join(" ")).join("\n\n");
  const parts = splitThread(long);
  assert.ok(parts.length > 2 && parts.every((p, i) => xLength(p) <= 280 && p.endsWith(`\n\n${i + 1}/${parts.length}`)));
  const body = parts.map((p) => p.replace(/\n\n\d+\/\d+$/, "")).join("\n\n");
  assert.deepEqual(splitSentences(body).map((s) => s.text), splitSentences(long).map((s) => s.text));
  const sizes = parts.map(xLength);
  assert.ok(Math.min(...sizes) > Math.max(...sizes) / 3, String(sizes));
  assert.deepEqual(splitThread("Short one."), ["Short one."]);
  assert.ok(splitThread("ᱥᱟᱱᱛᱟᱲᱤ ".repeat(120)).every((p) => xLength(p) <= 280));
});

test("length is counted the way X counts it", () => {
  assert.equal(xLength("नमस्ते"), 6);
  assert.equal(xLength("hi 👍🏽"), 5);
  assert.equal(xLength("ᱥᱟ"), 4);
  assert.equal(xLength("see https://bol-do-one.vercel.app/a/very/long/path"), 27);
});

test("new hooks take the old one off the post and drop versions written with it", () => {
  const hook = (id: "A" | "B" | "C", n: string) => ({ id, voice: `${n}${id} v`, english: `${n}${id} e`, target: `${n}${id} t`, p: 0.3 });
  const set = (n: string) => (["A", "B", "C"] as const).map((id) => hook(id, n));
  const pane = (text: string) => ({ text, removed: [] });
  let s = { ...initial, targetId: "ta", panes: { "linkedin:voice": pane("body"), "linkedin:target:ta": pane("udal"), "linkedin:target:bn": pane("old") } };
  s = reducer({ ...s, hooks: [] }, { type: "hooks", hooks: set("1"), targetId: "ta" }) as typeof s;
  assert.ok(s.panes["linkedin:target:bn"]);
  s = reducer(s, { type: "hook", id: "B" }) as typeof s;
  assert.equal(s.panes["linkedin:voice"].text, "1B v\n\nbody");
  s = reducer(s, { type: "hooks", hooks: set("2"), targetId: "ta" }) as typeof s;
  assert.equal(s.panes["linkedin:voice"].text, "body");
  assert.equal(s.panes["linkedin:target:ta"].text, "udal");
  assert.equal(s.panes["linkedin:target:bn"], undefined);
  assert.equal(s.applied, null);
});

test("new hooks are pointed at the lines earlier hooks did not use", () => {
  const post = "The app took nine seconds to open. I spent three nights on the bug. It was loading a whole month of menus.\n\nForty students use it now. Rahul spotted it in ten seconds.";
  const lines = freshLines(post, ["The app took nine seconds just to open.", "Three nights I spent on one bug."]);
  assert.equal(lines.length, 3);
  assert.ok(!lines.some((l) => /nine seconds|three nights/.test(l)), lines.join(" | "));
  assert.equal(freshLines("Only one line here today.", []).length, 1);
});

test("saved posts: ten at most, opened as they were, and a broken list is ignored", () => {
  const pane = (text: string) => ({ text, removed: [] });
  const hook = { id: "A" as const, voice: "Hook", english: "Hook e", target: "Hook t", p: 0.5 };
  const s = {
    ...initial, stage: "speaking" as const, targetId: "ur", hooks: [hook], targetHooks: { "ur:A": "Hook t" }, applied: "A" as const,
    panes: { "linkedin:voice": pane("Hook\n\nI fixed the bug."), "linkedin:english": pane("Hook e\n\nI fixed it."), "linkedin:target:ur": pane("Hook t\n\nx") },
  };
  const item = (id: string): Saved => ({ id, at: 1, hookCost: 0.02, audio: [], state: snapshot(s) });
  let list: Saved[] = [];
  for (let i = 0; i < 10; i++) list = keep(list, item(String(i))).list;
  assert.equal(list[0].id, "9");
  const same = keep(list, { ...item("4"), at: 2 });
  assert.deepEqual(same.list.map((x) => x.id), list.map((x) => x.id));
  const more = keep(list, item("new"));
  assert.equal(more.list.length, 10);
  assert.deepEqual(more.dropped.map((x) => x.id), ["0"]);

  assert.equal(titleOf(list[0]), "I fixed the bug.");
  const [back] = parseSaved(JSON.stringify(list));
  const opened = reducer(initial, { type: "open", saved: back.state });
  assert.equal(opened.stage, "reviewing");
  assert.deepEqual(opened.panes, s.panes);
  assert.equal(reducer(opened, { type: "hook", id: "A" }).panes["linkedin:voice"].text, "I fixed the bug.");
  assert.equal(isComplete(back.state), false); // the checks had not finished
  assert.equal(isComplete({ ...back.state, claims: [], regret: { answers: {} as never, found: [] } }), true);

  assert.deepEqual(parseSaved("{not json"), []);
  assert.equal(parseSaved(JSON.stringify([{ id: "x" }, null, list[0]])).length, 1);
});

test("the resolution counts a post once, by week, and a week still running keeps the streak", () => {
  const sunday = new Date(2026, 11, 27, 22).getTime();
  const monday = new Date(2026, 11, 28, 1).getTime();
  assert.equal(weekStart(sunday), new Date(2026, 11, 21).getTime());
  assert.equal(weekStart(monday), new Date(2026, 11, 28).getTime());
  let g = { ...parseGoal(null), perWeek: 2 };
  assert.deepEqual(progress(g, sunday), { done: 0, weeks: 0 });
  g = addPosted(addPosted(addPosted(g, "a", sunday), "a", sunday), "b", sunday);
  assert.deepEqual(progress(g, sunday), { done: 2, weeks: 1 });
  assert.deepEqual(progress(g, monday), { done: 0, weeks: 1 });
  g = addPosted(addPosted(g, "c", new Date(2026, 11, 15).getTime()), "d", new Date(2026, 11, 16).getTime());
  assert.deepEqual(progress(g, monday), { done: 0, weeks: 2 });
  assert.deepEqual(parseGoal("{bad"), { perWeek: 0, posted: [] });
  assert.deepEqual(parseGoal(JSON.stringify(g)), g);
});

test("source lines leave out hashtags and count spoken edits as the speaker's own words", () => {
  assert.deepEqual(postLines("I fixed it. It took a day.\n\n#buildinpublic #sarvam"), ["I fixed it.", "It took a day."]);
  assert.deepEqual(postLines("मैंने ठीक किया। #काम"), ["मैंने ठीक किया।"]);
  assert.deepEqual(noteLines("I fixed it. Then I slept.", ["say it took a day"]), ["I fixed it.", "Then I slept.", "You asked for: say it took a day"]);
});

test("a hook the speaker never said is swapped for a true one, never for a repeat", () => {
  const h = (english: string) => ({ voice: english, english, target: english });
  const three = { A: h("I found a bug."), B: h("It took weeks."), C: h("A second model checks it.") };
  const spare = [h("i found a bug"), h("It added things I never said.")];
  assert.equal(swapUntrue(three, ["B"], spare).B.english, "It added things I never said.");
  assert.deepEqual(swapUntrue(three, [], spare), three);
  assert.equal(swapUntrue(three, ["B"], []).B.english, "It took weeks.");
  const both = swapUntrue(three, ["B", "C"], spare);
  assert.equal([both.A, both.B, both.C].filter((x) => x.english === "It added things I never said.").length, 1);
});

test("only the speaker's answers become the note, never the questions", () => {
  assert.equal(answers([{ role: "bot", text: "What broke?" }, { role: "user", text: " The login. " }, { role: "user", text: "" }, { role: "user", text: "I fixed it." }]), "The login.\nI fixed it.");
});

test("an answer sent twice is kept once, and different answers are all kept", () => {
  const u = (text: string) => ({ role: "user" as const, text });
  const all = (...t: string[]) => answers(t.map(u).reduce(addLine, [] as ReturnType<typeof u>[]));
  assert.equal(all("I fixed the login bug", "I fixed the login bug after two days"), "I fixed the login bug after two days");
  assert.equal(all("I fixed the login bug after two days", "fixed the login bug"), "I fixed the login bug after two days");
  assert.equal(all("I fixed the login bug", "It took two days", "I fixed the login bug. It took two days. Then I slept."), "I fixed the login bug. It took two days. Then I slept.");
  assert.equal(all("I fixed the login bug", "It took two days", "yes"), "I fixed the login bug\nIt took two days\nyes");
});

test("the interview's language comes from its script", () => {
  assert.equal(languageOf("मैंने login ठीक किया", "auto").id, "hi");
  assert.equal(languageOf("मी login दुरुस्त केलं", "mr").id, "mr");
  assert.equal(languageOf("நான் சரி செய்தேன்", "hi").id, "ta");
  assert.equal(languageOf("I fixed the login", "hi").id, "en");
});

test("microphone audio reaches 16 kHz whole, whatever rate it came in", () => {
  for (const rate of [16000, 44100, 48000]) {
    let n = 0;
    const feed = chunker(rate, (pcm) => { assert.equal(pcm.length, 480); n += pcm.length; });
    for (let i = 0; i < rate; i += 128) feed(new Float32Array(Math.min(128, rate - i)).fill(0.5));
    assert.ok(Math.abs(n - 16000) <= 480, `${rate}: ${n}`);
  }
  const back = fromBase64(toBase64(toPcm(Float32Array.from([0, 0.5, -0.5, 1]))));
  assert.ok([0, 0.5, -0.5, 1].every((v, i) => Math.abs(back[i] - v) < 0.001));
});
