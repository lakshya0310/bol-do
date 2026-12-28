"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { cacheAudio, cachedAudio, clearAudio, dropAudio, toFile } from "@/lib/audio";
import { api, ApiError, flag, post, store } from "@/lib/client";
import { saidSoFar, xLength } from "@/lib/check";
import { addUsage, fmt, rupees, STOP_TTS_AT, WARN_AT } from "@/lib/cost";
import { addPosted, parseGoal, progress, type Goal } from "@/lib/goal";
import { sha256 } from "@/lib/hash";
import { isComplete, keep, parseSaved, snapshot, type Saved } from "@/lib/history";
import { languageOf } from "@/lib/interview";
import { byDictCode, byId, DEFAULT_TARGET, ENGLISH, extraById, LANGS, targetLabel } from "@/lib/languages";
import { shrink } from "@/lib/photo";
import { scrub } from "@/lib/scrub";
import { composeUrl, needsShareSheet, platformName } from "@/lib/share";
import { noteLines, postLines, type Sources } from "@/lib/sources";
import { baseText, initial, paneKey, reducer, type Regret } from "@/lib/state";
import type { Claim, DocReply, Hook, HookId, JobReply, PaneId, Platform, Usage, WriteReply } from "@/lib/types";
import { ErrorBanner } from "./components/ErrorBanner";
import { HookPicker } from "./components/HookPicker";
import { LanguagePicker } from "./components/LanguagePicker";
import { PostPane } from "./components/PostPane";
import { Recorder } from "./components/Recorder";
import { RecentPosts } from "./components/RecentPosts";
import { RegretStrip } from "./components/RegretStrip";
import { Resolution } from "./components/Resolution";
import { Interview, InterviewButton } from "./components/Interview";
import { Samples } from "./components/Samples";
import { SayChange } from "./components/SayChange";
import { PlatformIcon, Working } from "./components/icons";
import { SourceCard } from "./components/SourceCard";
import { SpeakChips } from "./components/SpeakChips";
import { SpeakButton } from "./components/SpeakButton";
import { ThreadCard } from "./components/ThreadCard";
import { TranscriptCard } from "./components/TranscriptCard";
import { VoiceControl } from "./components/VoiceControl";
import { VoiceSetup } from "./components/VoiceSetup";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const POLL_MS = 5000;
const POLL_CAP_MS = 120_000;

export default function Home() {
  const [s, dispatch] = useReducer(reducer, initial);
  const [spokenChoice, setSpokenChoice] = useState("auto");
  const [usage, setUsage] = useState<Usage>({});
  const [voiceId, setVoiceId] = useState<string | null>(null);
  const [voiceGone, setVoiceGone] = useState(false); // keeps the "deleted" message up on the opening screen
  const [voiceStep, setVoiceStep] = useState<"done" | "ask" | "making" | "failed">("done");
  const [personaOnly, setPersonaOnly] = useState(false); // cloning failed this session
  const [override, setOverride] = useState(false);
  const [listenSecs, setListenSecs] = useState(0);
  const [loadingPane, setLoadingPane] = useState<PaneId | null>(null);
  const [cheap, setCheap] = useState(false);
  const [note, setNote] = useState("");
  const [hookCost, setHookCost] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [thread, setThread] = useState(false);
  const seenHooks = useRef<string[]>([]);
  const [started, setStarted] = useState(false); // the orange opening screen gives way at the first recording
  const [file, setFile] = useState<{ name: string; status: "reading" | "done" | "failed"; problem?: string } | null>(null);
  const [changing, setChanging] = useState<"" | "listening" | "changing">("");
  const [heard, setHeard] = useState("");
  const [interview, setInterview] = useState<"off" | "ready" | "on">("off"); // off until the server says it can place calls

  // The recording lives in a ref: a re-render must never cost the user their take.
  const take = useRef<Blob | null>(null);
  const jobId = useRef<string | null>(null);
  const retry = useRef<(() => void) | undefined>(undefined);
  const player = useRef<HTMLAudioElement | null>(null);
  const regretCache = useRef(new Map<string, Regret>());
  const claimCache = useRef(new Map<string, Claim[]>());
  const fileRun = useRef(0);
  const run = useRef(0); // a new session makes older replies stale
  const [goal, setGoal] = useState<Goal>({ perWeek: 0, posted: [] });
  const [sampleUrl, setSampleUrl] = useState("");
  const [tracing, setTracing] = useState(false);
  const sourceCache = useRef(new Map<string, Sources>());
  const [recent, setRecent] = useState<Saved[]>([]);
  const session = useRef<Pick<Saved, "id" | "at" | "audio"> | null>(null); // the saved post on screen
  const latest = useRef(s);
  latest.current = s;
  const latestCost = useRef(hookCost);
  latestCost.current = hookCost;

  useEffect(() => {
    setUsage(JSON.parse(store.get("usage") ?? "{}"));
    setVoiceId(store.get("voice"));
    setSpokenChoice(store.get("spoken") ?? "auto");
    setCheap(flag("cheap") === "1");
    setRecent(parseSaved(store.get("recent")));
    setGoal(parseGoal(store.get("goal")));
    fetch("/api/interview").then((r) => r.json()).then((r) => r.ready && setInterview("ready"), () => {});
    player.current = new Audio();
    const a = player.current;
    a.onended = () => dispatch({ type: "speaking", pane: null });
    return () => a.pause();
  }, []);

  // Saved as it changes, so closing the tab never loses a post.
  useEffect(() => {
    if (s.stage !== "writing") savePost();
  }, [s.stage, s.panes, s.hooks, s.applied, s.regret, s.claims, s.sources, s.dismissed]); // eslint-disable-line react-hooks/exhaustive-deps

  function savePost() {
    const st = latest.current;
    if (!st.panes[paneKey(st.platform, "voice", st.targetId)]?.text.trim()) return;
    session.current ??= { id: crypto.randomUUID(), at: Date.now(), audio: [] };
    // Read storage first, so a second tab's posts are kept.
    const { list, dropped } = keep(parseSaved(store.get("recent")), { ...session.current, hookCost: latestCost.current, state: snapshot(st) });
    store.set("recent", JSON.stringify(list));
    setRecent(list);
    void dropAudio(unused(dropped, list));
  }

  /** Two posts can share a read-back, so only audio that no kept post uses is deleted. */
  const unused = (gone: Saved[], kept: Saved[]) => gone.flatMap((p) => p.audio).filter((k) => !kept.some((p) => p.audio.includes(k)));

  function openPost(p: Saved) {
    startOver();
    setStarted(true);
    setVoiceStep("done");
    session.current = { id: p.id, at: p.at, audio: p.audio };
    setHookCost(p.hookCost);
    if (p.state.reference) setFile({ name: p.state.reference.name, status: "done" });
    dispatch({ type: "open", saved: p.state });
    // One closed halfway is finished now. The timeout lets the opened post reach `latest` first.
    if (!isComplete(p.state)) setTimeout(() => void writeAll(p.state.platform), 0);
  }

  function removePost(p: Saved) {
    const list = parseSaved(store.get("recent")).filter((x) => x.id !== p.id);
    store.set("recent", JSON.stringify(list));
    setRecent(list);
    void dropAudio(unused([p], list));
  }

  function saveGoal(next: Goal) {
    store.set("goal", JSON.stringify(next));
    setGoal(next);
  }

  /** Sent to a site is as far as this app can see, so that is what counts. */
  function countPost(): string {
    if (latest.current.sample || !session.current) return "";
    const next = addPosted(parseGoal(store.get("goal")), session.current.id, Date.now());
    saveGoal(next);
    if (!next.perWeek) return "";
    const { done } = progress(next, Date.now());
    return done >= next.perWeek ? " That is your resolution done for this week." : ` That is ${done} of ${next.perWeek} this week.`;
  }

  function startOver() {
    stop();
    setSampleUrl("");
    setStarted(false);
    run.current++;
    session.current = null;
    take.current = null;
    jobId.current = null;
    retry.current = undefined;
    setNote("");
    setHeard("");
    setChanging("");
    setRefreshing(false);
    setThread(false);
    setVoiceGone(false);
    seenHooks.current = [];
    removeFile();
    dispatch({ type: "reset" });
  }

  const spend = useCallback((u?: Usage) => {
    if (!u) return;
    // Read storage first so two tabs add up instead of overwriting each other.
    const next = addUsage(JSON.parse(store.get("usage") ?? "{}"), u);
    store.set("usage", JSON.stringify(next));
    setUsage(next);
  }, []);

  const onWait = useCallback((wait: number) => dispatch({ type: "set", patch: { wait } }), []);

  function fail(e: unknown, again?: () => void, stage?: typeof s.stage) {
    retry.current = again;
    const error = e instanceof ApiError ? e.info : { status: 500, code: "client_error", message: String(e) };
    dispatch({ type: "error", error, stage });
  }

  // ---- Dictate ----

  async function useSample(sample: string) {
    const id = ++run.current;
    setStarted(true);
    const url = `/samples/${sample}.m4a`;
    dispatch({ type: "error", error: null, stage: "uploading" });
    try {
      const blob = await (await api(url)).blob();
      if (id !== run.current) return;
      setSampleUrl(url);
      dispatch({ type: "set", patch: { sample: true } });
      await upload(new Blob([blob], { type: "audio/mp4" }), true);
    } catch (e) {
      if (id === run.current) fail(e, () => void useSample(sample), "idle");
    }
  }

  /** The answers from a live interview arrive as text, so they go straight to the same check as a note. */
  function useAnswers(text: string) {
    run.current++;
    take.current = null;
    setInterview("ready");
    setStarted(true);
    setSampleUrl("");
    dispatch({ type: "set", patch: { sample: false } });
    const lang = languageOf(text, spokenChoice);
    dispatch({
      type: "transcribed", text, spoken: lang.dict, corrections: [], facts: null, degraded: false,
      targetId: store.get("target") ?? (lang.id !== "en" ? lang.id : DEFAULT_TARGET),
    });
  }

  async function upload(blob: Blob, sample = false) {
    const id = ++run.current;
    take.current = blob;
    jobId.current = null;
    dispatch({ type: "error", error: null, stage: "uploading" });
    if (!sample) { setSampleUrl(""); dispatch({ type: "set", patch: { sample: false } }); }
    if (!sample && !voiceId && !store.get("voice-skipped") && !cheap) setVoiceStep("ask");
    try {
      const form = new FormData();
      form.append("file", toFile(blob, "note"));
      form.append("language", sample || spokenChoice === "auto" ? "auto" : (LANGS.find((l) => l.id === spokenChoice) ?? ENGLISH).dict);
      const r = await (await api("/api/dictate", { method: "POST", body: form }, onWait)).json();
      if (id !== run.current) return;
      jobId.current = r.jobId;
      await poll(id);
    } catch (e) {
      if (id === run.current) fail(e, () => upload(blob, sample), "idle");
    }
  }

  async function poll(id: number) {
    const job = jobId.current;
    const began = Date.now();
    dispatch({ type: "error", error: null, stage: "polling" });
    setListenSecs(0);
    const tick = setInterval(() => setListenSecs((Date.now() - began) / 1000), 1000);
    try {
      while (Date.now() - began < POLL_CAP_MS) {
        await sleep(POLL_MS);
        const r: JobReply = await (await api(`/api/dictate/${job}`, {}, onWait)).json();
        if (id !== run.current) return;
        const forced = flag("fail");
        if (r.state === "Failed" || forced === "failed")
          return fail(
            new ApiError({ status: 422, code: "job_failed", message: r.error?.message ?? "The job failed." }),
            () => take.current && upload(take.current, latest.current.sample),
            "idle",
          );
        if (r.state !== "Completed") continue;
        spend(r.usage);
        void fetch(`/api/dictate/${job}`, { method: "DELETE" }).catch(() => {});
        if (!r.text?.trim())
          return fail(new ApiError({ status: 400, code: "bad_request", message: "I did not hear any words in that. Check your microphone and record again." }), undefined, "idle");
        const lang = byDictCode(r.language ?? null);
        const degraded = Boolean(r.degraded) || forced === "degraded";
        const remembered = store.get("target");
        dispatch({
          type: "transcribed", text: degraded ? (r.transcript ?? r.text) : r.text, spoken: r.language ?? null,
          corrections: r.corrections ?? [], facts: r.facts ?? null, degraded,
          targetId: remembered ?? (lang && lang.id !== "en" ? lang.id : DEFAULT_TARGET),
        });
        return;
      }
      fail(new ApiError({ status: 504, code: "job_timeout", message: "Dictate is taking longer than two minutes. Checking again is free." }), () => poll(id), "polling");
    } catch (e) {
      // The job keeps running on Sarvam, so read it again and never create a second one.
      if (id === run.current) fail(e, () => poll(id), "polling");
    } finally {
      clearInterval(tick);
    }
  }

  // ---- Writing ----

  /** `english` is the finished English, which the third version is written or translated from. */
  async function write(
    part: "own" | "target", platform: Platform, targetId: string, english = "",
    edit?: { changes: string[]; current: Partial<Record<PaneId, string>>; alreadyCut?: boolean },
  ): Promise<WriteReply> {
    const st = latest.current;
    const hooks = part === "target" && st.hooks.length && !st.targetHooks[`${targetId}:A`]
      ? Object.fromEntries(st.hooks.map((h) => [h.id, h.english])) : undefined;
    const on = platform === "x" && st.hooks.find((h) => h.id === st.applied);
    const hookLength = on ? Math.max(...[on.voice, on.english, st.targetHooks[`${targetId}:${on.id}`] ?? ""].map(xLength)) : undefined;
    const request = part === "target" && extraById(targetId)
      ? api("/api/translate", post({ text: english, langId: targetId, hooks }), onWait)
      : api("/api/write", post({
          transcript: st.transcript, facts: st.facts, hookLength, spoken: st.spoken, platform, part, targetId, hooks,
          reference: st.reference?.text, changes: edit?.changes ?? st.changes, current: edit?.current, english: part === "target" && !edit ? english : undefined, alreadyCut: edit?.alreadyCut,
        }), onWait);
    const reply: WriteReply = await (await request).json();
    spend(reply.usage);
    return reply;
  }

  async function writeAll(platform: Platform) {
    const id = run.current;
    const { targetId } = latest.current;
    setThread(false);
    dispatch({ type: "error", error: null, stage: "writing" });
    dispatch({ type: "set", patch: { platform } });
    try {
      const have = latest.current.panes;
      const needOwn = !have[paneKey(platform, "voice", targetId)];
      const needTarget = !have[paneKey(platform, "target", targetId)];
      const land = async (part: "own" | "target", english?: string) => {
        const reply = await write(part, platform, targetId, english);
        if (id === run.current) dispatch({ type: "wrote", platform, targetId, reply, scrub });
        return reply;
      };
      const own = needOwn ? await land("own") : null;
      if (id !== run.current) return;
      const english = own?.english ? scrub(own.english).text : baseText(latest.current, paneKey(platform, "english", targetId));
      const voice = own?.voice ? scrub(own.voice).text : have[paneKey(platform, "voice", targetId)]?.text;
      if (!voice) return;
      dispatch({ type: "stage", stage: "reviewing" });
      // The third version follows the English, and the hooks and checks need not wait for it.
      await Promise.all([needTarget ? land("target", english) : null, latest.current.hooks.length ? null : loadHooks(voice, platform), checkRegret(voice, platform), checkClaims(english)]);
    } catch (e) {
      if (id === run.current) fail(e, () => writeAll(platform), "reviewing");
    }
  }

  async function loadHooks(voice: string, platform: Platform, applyBest = false, avoid?: string[]) {
    const id = run.current;
    const { spoken, targetId } = latest.current;
    try {
      const r = await (await api("/api/hooks", post({ post: voice, platform, spoken, targetId, avoid }), onWait)).json();
      spend(r.usage);
      if (id !== run.current) return;
      setHookCost(rupees(r.usage));
      // The language was changed while these were being written, so their third version is the wrong one.
      if (avoid && targetId !== latest.current.targetId) return;
      dispatch({ type: "hooks", hooks: r.hooks, targetId });
      if (applyBest) dispatch({ type: "hook", id: (r.hooks as Hook[]).reduce((a, b) => (b.p > a.p ? b : a)).id });
    } catch (e) {
      if (id === run.current) fail(e, () => { dispatch({ type: "error", error: null }); void loadHooks(voice, platform, applyBest, avoid); });
    }
  }

  async function newHooks() {
    const st = latest.current;
    const id = run.current;
    stop();
    setRefreshing(true);
    seenHooks.current = [...seenHooks.current, ...st.hooks.map((h) => h.voice)].slice(-9);
    await loadHooks(baseText(st, paneKey(st.platform, "voice", st.targetId)), st.platform, st.applied !== null, seenHooks.current);
    if (id === run.current) setRefreshing(false);
  }

  /** A thread carries the full post, so the checks have to read that and not the version cut for X. */
  function openThread(on: boolean) {
    setThread(on);
    const from: Platform = on ? "linkedin" : "x";
    const st = latest.current;
    const text = (p: PaneId) => st.panes[paneKey(from, p, st.targetId)]?.text ?? "";
    void checkRegret(text("voice"), from);
    void checkClaims(text("english"));
  }

  async function checkRegret(text: string, platform: Platform) {
    if (!text.trim()) return;
    const id = run.current;
    try {
      const key = await sha256(platform + text);
      let r = regretCache.current.get(key);
      if (!r) {
        const j = await (await api("/api/regret", post({ post: text, platform }), onWait)).json();
        spend(j.usage);
        r = { answers: j.answers, found: j.found } as Regret;
        regretCache.current.set(key, r);
      }
      if (id === run.current) dispatch({ type: "set", patch: { regret: r } });
    } catch (e) {
      if (id === run.current) fail(e, () => { dispatch({ type: "error", error: null }); void checkRegret(text, platform); });
    }
  }

  // A second opinion, so a failure is mentioned in the strip and never stops anything.
  async function checkClaims(english: string) {
    if (!english.trim()) return;
    const id = run.current;
    const { transcript, reference, changes } = latest.current;
    const source = saidSoFar({ transcript, changes, reference: reference?.text });
    dispatch({ type: "set", patch: { claims: null } });
    try {
      const key = await sha256(`${source}|${english}`);
      let claims = claimCache.current.get(key);
      if (!claims) {
        const j = await (await api("/api/factcheck", post({ source, post: english }), onWait)).json();
        spend(j.usage);
        claims = j.claims as Claim[];
        claimCache.current.set(key, claims);
      }
      if (id === run.current) dispatch({ type: "set", patch: { claims } });
    } catch {
      if (id === run.current) dispatch({ type: "set", patch: { claims: "failed", wait: 0 } });
    }
  }

  // Runs once the text has been still for a moment, so a hook, an edit and an undo are all covered here.
  const traced = s.stage === "reviewing" || s.stage === "speaking" ? s.panes[paneKey(s.platform, "voice", s.targetId)]?.text ?? "" : "";
  useEffect(() => {
    setTracing(false);
    if (!traced.trim() || latest.current.sources?.text === traced || latest.current.error?.status === 402) return;
    let live = true;
    const timer = setTimeout(async () => {
      const { transcript, changes } = latest.current;
      const note = noteLines(transcript, changes);
      const lines = postLines(traced);
      if (!note.length || !lines.length) return;
      setTracing(true);
      try {
        const key = JSON.stringify([note, lines]);
        let found = sourceCache.current.get(key);
        if (!found) {
          const j: { from: number[][]; usage: Usage } = await (await api("/api/sources", post({ lines, note }), onWait)).json();
          spend(j.usage);
          found = { text: traced, note, lines: lines.map((text, i) => ({ text, from: j.from[i] })) };
          sourceCache.current.set(key, found);
        }
        if (live) dispatch({ type: "set", patch: { sources: { ...found, text: traced } } });
      } catch {
        if (live) dispatch({ type: "set", patch: { sources: null, wait: 0 } }); // an extra: it never stops the post
      } finally {
        if (live) setTracing(false);
      }
    }, 1200);
    return () => { live = false; clearTimeout(timer); };
  }, [traced]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Spoken changes ----

  async function sayChange(blob: Blob, secs: number) {
    const id = run.current;
    stop();
    dispatch({ type: "error", error: null });
    setHeard("");
    setChanging("listening");
    try {
      const form = new FormData();
      form.append("file", toFile(blob, "change"));
      const { text } = await (await api("/api/listen", { method: "POST", body: form }, onWait)).json();
      spend({ saarasSeconds: secs });
      if (id !== run.current) return;
      if (!text) throw new ApiError({ status: 400, code: "bad_request", message: "I did not hear a change in that. Try again, a little closer to the microphone." });
      await applyChange(text);
    } catch (e) {
      if (id === run.current) fail(e, () => void sayChange(blob, secs));
    } finally {
      if (id === run.current) setChanging("");
    }
  }

  async function applyChange(change: string) {
    const id = run.current;
    const st = latest.current;
    const { platform, targetId } = st;
    const text = (p: PaneId) => baseText(st, paneKey(platform, p, targetId));
    const changes = [...st.changes, change];
    setHeard(change);
    setChanging("changing");
    const extra = Boolean(extraById(targetId));
    // One after the other: edited side by side, the versions can disagree about what was taken out.
    const own = await write("own", platform, targetId, "", {
      changes, current: { voice: text("voice"), english: text("english"), target: extra ? undefined : text("target") },
    });
    const english = scrub(own.english ?? "").text;
    // "Make it shorter" cuts all three together. Anything else is then edited into the third version.
    const last = own.target && !own.needsEdit
      ? own
      : await write("target", platform, targetId, english, extra ? undefined : {
          changes: own.needsEdit ? [...st.changes, own.needsEdit] : changes,
          current: { target: own.target ?? text("target"), english }, alreadyCut: Boolean(own.needsEdit),
        });
    if (id !== run.current) return;
    dispatch({ type: "revised", platform, targetId, change, replies: [own, last], scrub });
    const voice = scrub(own.voice ?? "").text;
    void loadHooks(voice, platform, st.applied !== null);
    void checkRegret(voice, platform);
    void checkClaims(english);
  }

  function undoChange() {
    const last = latest.current.undo.at(-1);
    if (!last) return;
    stop();
    setHeard("");
    dispatch({ type: "undo" });
    // The language or platform may have changed since, so fill any gap and check the restored text.
    setTimeout(() => void writeAll(latest.current.platform), 0);
  }

  // ---- Attached file ----

  async function readFile(input: File) {
    const id = ++fileRun.current;
    const name = input.name.length > 40 ? `${input.name.slice(0, 37)}…` : input.name;
    dispatch({ type: "set", patch: { reference: null } });
    setFile({ name, status: "reading" });
    const failed = (problem?: string) => id === fileRun.current && setFile({ name, status: "failed", problem });
    try {
      const small = await shrink(input).catch(() => null);
      if (!small) return failed("I could not open that picture. Try a JPG or PNG.");
      if (small.size > 4_000_000) return failed("That file is over 4 MB. Try a photo of the page.");
      const form = new FormData();
      form.append("file", small);
      const { jobId: doc } = await (await api("/api/document", { method: "POST", body: form }, onWait)).json();
      for (const began = Date.now(); Date.now() - began < 90_000 && id === fileRun.current; ) {
        await sleep(3000);
        const r: DocReply = await (await api(`/api/document/${doc}`, {}, onWait)).json();
        if (r.state === "running") continue;
        spend(r.usage);
        if (r.state === "failed" || !r.text) return failed(r.state === "done" ? "I found no text in that file. You can carry on without it." : undefined);
        if (id !== fileRun.current) return;
        dispatch({ type: "set", patch: { reference: { name, text: r.text } } });
        setFile({ name, status: "done" });
        return;
      }
      failed();
    } catch (e) {
      if (e instanceof ApiError && e.info.status === 402) fail(e);
      failed();
    }
  }

  function removeFile() {
    fileRun.current++;
    setFile(null);
    dispatch({ type: "set", patch: { reference: null } });
  }

  async function changeTarget(targetId: string) {
    const id = run.current;
    store.set("target", targetId);
    stop();
    dispatch({ type: "set", patch: { targetId, error: null } });
    const { platform, panes } = latest.current;
    if (panes[paneKey(platform, "target", targetId)]) return;
    try {
      const reply = await write("target", platform, targetId, baseText(latest.current, paneKey(platform, "english", targetId)));
      if (id === run.current) dispatch({ type: "wrote", platform, targetId, reply, scrub });
    } catch (e) {
      if (id === run.current) fail(e, () => changeTarget(targetId));
    }
  }

  // ---- Voice ----

  async function makeVoice(wav: Blob, lang: "hi" | "en") {
    setVoiceStep("making");
    try {
      const form = new FormData();
      form.append("file", toFile(wav, "voice"));
      form.append("language", `${lang}-IN`);
      const r = await (await api("/api/voice", { method: "POST", body: form }, onWait)).json();
      if (voiceId) void removeVoice(voiceId).catch(() => {}); // replaced, so the old one should not stay on Sarvam
      store.set("voice", r.voiceId);
      setVoiceId(r.voiceId);
      setPersonaOnly(false);
      setVoiceStep("done");
    } catch (e) {
      if (e instanceof ApiError && e.info.status === 402) fail(e);
      setVoiceStep("failed");
    }
  }

  const removeVoice = (id: string) => api("/api/voice", { ...post({ voiceId: id }), method: "DELETE" });

  async function deleteVoice(): Promise<boolean> {
    if (!voiceId) return true;
    stop();
    try {
      await removeVoice(voiceId);
    } catch {
      return false; // the id is kept, or the voice could never be deleted
    }
    store.drop("voice");
    store.set("voice-skipped", "1"); // someone who just deleted it should not be asked again
    setVoiceId(null);
    setVoiceGone(true);
    await clearAudio();
    return true;
  }

  function stop() {
    player.current?.pause();
    if (latest.current.speaking) dispatch({ type: "speaking", pane: null });
  }

  const useClone = Boolean(voiceId) && !personaOnly && !cheap;

  async function speak(pane: PaneId, langId: string, text: string) {
    if (s.speaking === pane) return stop();
    stop();
    setNote("");
    setLoadingPane(pane);
    const current = session.current;
    try {
      const get = async (voice: string | null) => {
        const persona = langId === "en" ? ENGLISH.persona : byId(langId).persona;
        const key = await sha256(`${voice ?? persona}|${langId}|${text}|mp3`);
        if (current && !current.audio.includes(key)) current.audio = [...current.audio, key];
        const hit = await cachedAudio(key);
        if (hit) return hit;
        if (rupees(JSON.parse(store.get("usage") ?? "{}")) >= STOP_TTS_AT && !override)
          throw new ApiError({ status: 0, code: "budget", message: `This browser has used ${fmt(STOP_TTS_AT)} of credits, so new read-backs are off.` });
        const blob = await (await api("/api/speak", post({ text, langId, voiceId: voice }), onWait)).blob();
        spend(voice ? { cloneChars: text.length } : { ttsChars: text.length });
        void cacheAudio(key, blob);
        if (current && current === session.current) savePost();
        return blob;
      };
      let blob: Blob;
      try {
        blob = await get(useClone ? voiceId : null);
      } catch (e) {
        // Out of credits, rate limited or offline would fail the same way in any voice.
        if (!useClone || !(e instanceof ApiError) || [0, 402, 429].includes(e.info.status)) throw e;
        setPersonaOnly(true);
        blob = await get(null);
      }
      const a = player.current!;
      if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
      a.src = URL.createObjectURL(blob);
      try {
        await a.play();
        dispatch({ type: "speaking", pane });
      } catch {
        setNote("Your audio is ready. Tap play once more."); // iOS wants a fresh tap after a wait
      }
    } catch (e) {
      fail(e, () => { dispatch({ type: "error", error: null }); void speak(pane, langId, text); });
    } finally {
      setLoadingPane(null);
    }
  }

  // ---- View ----

  const broke = s.error?.status === 402;
  const spent = rupees(usage);
  const drafting = ["writing", "reviewing", "speaking"].includes(s.stage);
  const spokenLang = byDictCode(s.spoken);
  const opening = s.stage === "idle" && !started;
  const paneOf = (p: PaneId) => s.panes[paneKey(s.platform, p, s.targetId)];
  // An open thread shows the full post, so what was taken out of that counts too.
  const shownOn: Platform[] = thread ? [s.platform, "linkedin"] : [s.platform];
  const removed = [...new Set(shownOn.flatMap((on) => (["voice", "english", "target"] as PaneId[]).flatMap((p) => s.panes[paneKey(on, p, s.targetId)]?.removed ?? [])))];
  const targetWaiting = !paneOf("target");
  const full = ([["voice", spokenLang?.label ?? "Your voice"], ["english", "English"], ["target", targetLabel(s.targetId)]] as [PaneId, string][])
    .map(([id, label]) => ({ id, label, text: s.panes[paneKey("linkedin", id, s.targetId)]?.text ?? "" }))
    // Speaking English or keeping the third version in your own language gives the same label twice.
    .filter((v, i, all) => v.text && all.findIndex((o) => o.label === v.label) === i);
  const voiceLine = useClone ? "Cloned from your 15-second sample on Sarvam" : "Persona voice";

  const pane = (id: PaneId, title: React.ReactNode, langId: string | undefined, busyLine: string) => {
    const p = paneOf(id);
    return (
      <PostPane
        key={id}
        title={title}
        mine={id === "voice"}
        glyph={id === "target" ? undefined : [...(id === "english" ? ENGLISH : spokenLang)?.native ?? "?"][0]}
        pane={p}
        platform={s.platform}
        busyLine={s.error ? "Not written yet." : busyLine}
        voiceLine={langId ? voiceLine : "Text only, no read-back in this language"}
        onEdit={(text) => { dispatch({ type: "edit", key: paneKey(s.platform, id, s.targetId), text }); }}
        onBlur={() => {
          if (!p || broke) return;
          void checkRegret(p.text, s.platform);
          if (id === "english") void checkClaims(p.text);
        }}
        speak={langId && (
          <SpeakButton
            label={id}
            state={loadingPane === id ? "loading" : s.speaking === id ? "playing" : "idle"}
            disabled={broke || !p?.text.trim() || loadingPane !== null || (cheap && id === "target")}
            onClick={() => p && void speak(id, langId, p.text)}
          />
        )}
      />
    );
  };

  /** Each site gets the version written for it, and it is shown before it can be posted. */
  async function switchTo(platform: Platform) {
    stop();
    setNote(`This is the ${platformName(platform)} version. Read it, then tap Post on ${platformName(platform)}.`);
    await writeAll(platform);
  }

  /** Runs on a real link, which opens the site by itself. Browsers that block script-opened tabs still allow it. */
  async function share(platform: Platform, e: React.MouseEvent) {
    const text = paneOf("voice")?.text ?? "";
    // No waiting before the share: browsers only allow it straight after a tap.
    const copied = navigator.clipboard?.writeText(text).then(() => true, () => false);
    const phone = matchMedia("(pointer: coarse)").matches && !/Windows/.test(navigator.userAgent);
    if (needsShareSheet(platform, phone, Boolean(navigator.share))) {
      e.preventDefault();
      setNote("Pick LinkedIn in the list. The post is copied too, in case the box opens empty.");
      try {
        await navigator.share({ text });
        setNote(`The post is copied too, in case the box opened empty.${countPost()}`);
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return setNote(""); // closed without choosing
      }
      window.open(composeUrl(platform, text), "_blank", "noopener");
    }
    const site = platform === "x" ? "x.com" : "linkedin.com";
    const counted = countPost();
    setNote(((await copied) ? `The post is copied too. If the box is empty or no tab opened, go to ${site} and paste it.` : "") + counted);
  }

  return (
    <div className={`flex min-h-dvh flex-col ${opening ? "flood" : ""}`}>
      <ErrorBanner
        error={s.error} wait={s.wait} spent={fmt(spent)}
        onRetry={retry.current && (() => retry.current?.())}
        onClose={() => dispatch({ type: "error", error: null })}
        onOverride={() => { setOverride(true); dispatch({ type: "error", error: null }); }}
      />

      {!opening && <p className="mx-auto w-full max-w-7xl px-4 pt-4 font-display text-title font-extrabold text-accent md:px-8" lang="hi">बोल दो</p>}

      <main className={`mx-auto flex w-full max-w-7xl grow flex-col items-center gap-6 p-4 md:p-8 ${drafting ? "" : "justify-center"}`}>
        {interview === "on" && (
          <Interview onDone={useAnswers} onCancel={() => { setInterview("ready"); setStarted(false); }} onSpent={(agentMinutes) => spend({ agentMinutes })} />
        )}
        {interview !== "on" && (s.stage === "idle" || s.stage === "recording") && (
          <div className={opening ? "grid w-full items-center gap-8 lg:grid-cols-[3fr_2fr]" : "contents"}>
            {opening && (
              <div className="text-center lg:text-left">
                <h1 lang="hi" className="whitespace-nowrap pt-[0.14em] font-display text-[clamp(96px,17.4vw,240px)] font-extrabold leading-[0.95]">बोल दो</h1>
                <p className="mx-auto max-w-md text-lead font-semibold lg:mx-0">
                  Talk for about 90 seconds about your day. Get a post in your own language, where every line is something you really said.
                </p>
              </div>
            )}
            <Recorder
              flood={opening}
              soft={90} hard={95} disabled={broke} sendLabel="Use this"
              hint="You have 90 seconds. Say what happened, what broke, what you learned."
              onRecording={(on) => { if (on) setStarted(true); dispatch({ type: "stage", stage: on ? "recording" : "idle" }); }}
              onSend={(blob) => void upload(blob)}
            />
            {opening && (
              <div className="lg:col-span-2">
                {interview === "ready" && (
                  <div className="mb-6 flex justify-center"><InterviewButton disabled={broke} onClick={() => { setStarted(true); dispatch({ type: "error", error: null }); setInterview("on"); }} /></div>
                )}
                <div className="mb-6"><Samples disabled={broke} onPick={(id) => void useSample(id)} /></div>
                <SpeakChips value={spokenChoice} onChange={(id) => { setSpokenChoice(id); store.set("spoken", id); }} />
              </div>
            )}
            {opening && <div className="lg:col-span-2"><Resolution goal={goal} onChange={(perWeek) => saveGoal({ ...goal, perWeek })} /></div>}
            {opening && (voiceId || voiceGone) && <div className="lg:col-span-2"><VoiceControl mine={Boolean(voiceId)} failing={false} busy={false} onDelete={deleteVoice} /></div>}
            {opening && recent.length > 0 && (
              <div className="min-w-0 lg:col-span-2">
                <RecentPosts posts={recent} onOpen={openPost} onRemove={removePost} />
              </div>
            )}
          </div>
        )}

        {(s.stage === "uploading" || (s.stage === "polling" && !s.error)) && <Working />}
        {s.stage === "uploading" && <p role="status" className="text-lead">Sending your recording…</p>}
        {s.stage === "polling" && !s.error && (
          <p role="status" className="text-center text-lead">
            {listenSecs > 25 ? "Still listening. Dictate is finishing the text." : "Listening… (this takes about as long as the recording)"}{" "}
            <span className="tabular-nums text-dim">{Math.round(listenSecs)} s</span>
          </p>
        )}

        {sampleUrl && ["uploading", "polling", "confirming"].includes(s.stage) && (
          <figure className="flex w-full max-w-2xl flex-col items-center gap-2">
            <audio src={sampleUrl} controls autoPlay className="w-full" aria-label="The sample note" />
            <figcaption className="text-meta text-dim">A sample note, spoken by Sarvam Bulbul. Everything after this is live.</figcaption>
          </figure>
        )}

        {voiceStep !== "done" && ["uploading", "polling", "confirming"].includes(s.stage) && (
          <VoiceSetup
            langId={spokenLang?.id ?? spokenChoice} status={voiceStep}
            onSample={(wav, lang) => void makeVoice(wav, lang)}
            onSkip={() => { store.set("voice-skipped", "1"); setVoiceStep("done"); }}
          />
        )}

        {s.stage === "confirming" && (
          <TranscriptCard
            text={s.transcript} corrections={s.corrections} degraded={s.degraded} busy={broke}
            language={spokenLang?.label ?? s.spoken ?? "Language not detected"}
            onChange={(transcript) => dispatch({ type: "set", patch: { transcript } })}
            file={file} onFile={(f) => void readFile(f)} onRemoveFile={removeFile}
            onRetry={() => take.current && void upload(take.current, s.sample)}
            onConfirm={() => {
              if (spokenLang && !s.sample) { setSpokenChoice(spokenLang.id); store.set("spoken", spokenLang.id); }
              if (voiceStep === "ask") setVoiceStep("done");
              void writeAll(s.platform);
            }}
          />
        )}

        {drafting && (
          <div className="flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-mic font-extrabold">{s.stage === "writing" ? "Writing it the way you said it…" : "Your post"}</h1>
              <div role="group" aria-label="Platform" className="flex gap-2">
                {(["linkedin", "x"] as Platform[]).map((p) => (
                  <button
                    key={p} aria-pressed={s.platform === p} disabled={broke || changing !== "" || s.stage === "writing"}
                    className={`btn ${s.platform === p ? "!border-accent bg-accent/10 text-accent" : ""}`}
                    onClick={() => { if (p !== s.platform) { stop(); setNote(""); void writeAll(p); } }}
                  >
                    <PlatformIcon p={p} />{platformName(p)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-3">
              {pane("voice", `Your voice${spokenLang ? ` · ${spokenLang.label}` : ""}`, spokenLang?.id, "Writing it the way you said it…")}
              {pane("english", "English", "en", "Writing it in English…")}
              {pane(
                "target",
                <LanguagePicker
                  extra label="Third language" langs={LANGS} value={s.targetId}
                  disabled={broke || changing !== "" || ((targetWaiting || !s.hooks.length) && !s.error)} onChange={(id) => void changeTarget(id)}
                />,
                extraById(s.targetId) ? undefined : s.targetId,
                `Writing it in ${targetLabel(s.targetId)}…`,
              )}
            </div>

            {s.stage !== "writing" && paneOf("voice") && !cheap && (voiceStep === "done" ? (
              <VoiceControl
                mine={Boolean(voiceId)} failing={personaOnly} busy={broke || loadingPane !== null}
                onRecord={() => { stop(); setVoiceStep("ask"); }} onDelete={deleteVoice}
              />
            ) : (
              <div className="flex justify-center">
                <VoiceSetup
                  langId={spokenLang?.id ?? spokenChoice} status={voiceStep} skipLabel={voiceId ? "Keep the voice I have" : undefined}
                  onSample={(wav, lang) => void makeVoice(wav, lang)} onSkip={() => setVoiceStep("done")}
                />
              </div>
            ))}

            {s.stage !== "writing" && paneOf("voice") && (
              <SayChange
                busy={changing} heard={heard} disabled={broke || targetWaiting || !s.hooks.length} canUndo={s.undo.length > 0}
                onSend={(blob, secs) => void sayChange(blob, secs)} onUndo={undoChange}
              />
            )}

            {s.hooks.length > 0 ? (
              <HookPicker
                hooks={s.hooks} applied={s.applied} busy={refreshing} cost={fmt(hookCost)}
                onRefresh={broke || changing || targetWaiting || s.stage === "writing" ? undefined : () => void newHooks()}
                onPick={(id: HookId) => { stop(); dispatch({ type: "hook", id }); }}
              />
            ) : (
              s.stage !== "writing" && !s.error && <p role="status" className="text-dim">Thinking of three ways to open it…</p>
            )}
            {s.platform === "x" && s.stage !== "writing" && full.length > 0 && xLength(full[0].text) > 280 && (
              <ThreadCard versions={full} open={thread} onOpen={openThread} />
            )}
            {s.stage !== "writing" && (
              <>
                <SourceCard sources={s.sources} checking={tracing} />
                <RegretStrip
                  regret={s.regret} claims={s.claims} unsourced={tracing ? [] : (s.sources?.lines.filter((l) => !l.from.length).map((l) => l.text) ?? [])} removed={removed} dismissed={s.dismissed}
                  onDismiss={(id) => dispatch({ type: "set", patch: { dismissed: [...s.dismissed, id] } })}
                />
                <div className="flex flex-wrap items-center gap-3">
                  {(["linkedin", "x"] as Platform[]).map((p) => p === s.platform && paneOf("voice") ? (
                    <a
                      key={p} className="btn btn-big btn-main grow md:grow-0" target="_blank" rel="noopener"
                      href={composeUrl(p, paneOf("voice")?.text ?? "")}
                      onClick={(e) => void share(p, e)}
                    >
                      <PlatformIcon p={p} />{`Post on ${platformName(p)}`}
                    </a>
                  ) : (
                    <button
                      key={p} className="btn btn-big grow md:grow-0"
                      disabled={!paneOf("voice") || broke || changing !== ""}
                      onClick={() => void switchTo(p)}
                    >
                      <PlatformIcon p={p} />{`Post on ${platformName(p)}`}
                    </button>
                  ))}
                  <button
                    className="btn btn-big grow md:grow-0"
                    onClick={startOver}
                  >
                    Start another
                  </button>
                  {note && <p role="status" className="text-meta text-dim">{note}</p>}
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <footer className={`p-4 text-center text-meta ${opening ? "" : spent >= WARN_AT ? "text-[#ffb547]" : "text-dim"}`}>
        About {fmt(spent)} of Sarvam credits used in this browser: {Math.round(usage.dictateSeconds ?? 0)} s heard,{" "}
        {((usage.chatIn ?? 0) + (usage.chatCached ?? 0) + (usage.chatOut ?? 0) + (usage.prismIn ?? 0) + (usage.factoryIn ?? 0) + (usage.factoryOut ?? 0)).toLocaleString("en-IN")} tokens,{" "}
        {((usage.ttsChars ?? 0) + (usage.cloneChars ?? 0)).toLocaleString("en-IN")} characters spoken
      </footer>
    </div>
  );
}
