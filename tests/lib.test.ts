import assert from "node:assert/strict";
import { test } from "node:test";
import { newNumbers, scriptShare, splitText } from "../lib/check";
import { byDictCode, byId, LANGS } from "../lib/languages";
import { scrub } from "../lib/scrub";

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
