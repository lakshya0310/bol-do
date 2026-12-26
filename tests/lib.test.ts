import assert from "node:assert/strict";
import { test } from "node:test";
import { newNumbers, scriptShare, splitText } from "../lib/check";
import { realClaims } from "../lib/factcheck";
import { byDictCode, byId, EXTRA, LANGS, spoken, targetLabel } from "../lib/languages";
import { scrub } from "../lib/scrub";
import { baseText, initial, reducer } from "../lib/state";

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
