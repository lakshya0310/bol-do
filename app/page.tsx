"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { cacheAudio, cachedAudio, toFile } from "@/lib/audio";
import { api, ApiError, flag, post, store } from "@/lib/client";
import { addUsage, fmt, rupees, STOP_TTS_AT, WARN_AT } from "@/lib/cost";
import { sha256 } from "@/lib/hash";
import { byDictCode, byId, DEFAULT_TARGET, ENGLISH, LANGS } from "@/lib/languages";
import { scrub } from "@/lib/scrub";
import { initial, paneKey, reducer, type Regret } from "@/lib/state";
import type { HookId, JobReply, PaneId, Platform, Usage, WriteReply } from "@/lib/types";
import { ErrorBanner } from "./components/ErrorBanner";
import { HookPicker } from "./components/HookPicker";
import { LanguagePicker } from "./components/LanguagePicker";
import { PostPane } from "./components/PostPane";
import { Recorder } from "./components/Recorder";
import { RegretStrip } from "./components/RegretStrip";
import { SpeakButton } from "./components/SpeakButton";
import { TranscriptCard } from "./components/TranscriptCard";
import { VoiceSetup } from "./components/VoiceSetup";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const POLL_MS = 5000;
const POLL_CAP_MS = 120_000;

export default function Home() {
  const [s, dispatch] = useReducer(reducer, initial);
  const [spokenChoice, setSpokenChoice] = useState("auto");
  const [usage, setUsage] = useState<Usage>({});
  const [voiceId, setVoiceId] = useState<string | null>(null);
  const [voiceStep, setVoiceStep] = useState<"done" | "ask" | "making" | "failed">("done");
  const [personaOnly, setPersonaOnly] = useState(false); // cloning failed this session
  const [override, setOverride] = useState(false);
  const [listenSecs, setListenSecs] = useState(0);
  const [loadingPane, setLoadingPane] = useState<PaneId | null>(null);
  const [cheap, setCheap] = useState(false);
  const [note, setNote] = useState("");

  // The recording lives in a ref: a re-render must never cost the user their take.
  const take = useRef<Blob | null>(null);
  const jobId = useRef<string | null>(null);
  const retry = useRef<(() => void) | undefined>(undefined);
  const player = useRef<HTMLAudioElement | null>(null);
  const regretCache = useRef(new Map<string, Regret>());
  const run = useRef(0); // a new session makes older replies stale
  const latest = useRef(s);
  latest.current = s;

  useEffect(() => {
    setUsage(JSON.parse(store.get("usage") ?? "{}"));
    setVoiceId(store.get("voice"));
    setSpokenChoice(store.get("spoken") ?? "auto");
    setCheap(flag("cheap") === "1");
    player.current = new Audio();
    const a = player.current;
    a.onended = () => dispatch({ type: "speaking", pane: null });
    return () => a.pause();
  }, []);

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

  async function upload(blob: Blob) {
    const id = ++run.current;
    take.current = blob;
    jobId.current = null;
    dispatch({ type: "error", error: null, stage: "uploading" });
    if (!voiceId && !store.get("voice-skipped") && !cheap) setVoiceStep("ask");
    try {
      const form = new FormData();
      form.append("file", toFile(blob, "note"));
      form.append("language", spokenChoice === "auto" ? "auto" : (LANGS.find((l) => l.id === spokenChoice) ?? ENGLISH).dict);
      const r = await (await api("/api/dictate", { method: "POST", body: form }, onWait)).json();
      if (id !== run.current) return;
      jobId.current = r.jobId;
      await poll(id);
    } catch (e) {
      if (id === run.current) fail(e, () => upload(blob), "idle");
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
            () => take.current && upload(take.current),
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

  async function write(part: "own" | "target", platform: Platform, targetId: string): Promise<WriteReply> {
    const st = latest.current;
    const hooks = part === "target" && st.hooks.length && !st.targetHooks[`${targetId}:A`]
      ? Object.fromEntries(st.hooks.map((h) => [h.id, h.english])) : undefined;
    const reply: WriteReply = await (await api("/api/write", post({
      transcript: st.transcript, facts: st.facts, spoken: st.spoken, platform, part, targetId, hooks,
    }), onWait)).json();
    spend(reply.usage);
    return reply;
  }

  async function writeAll(platform: Platform) {
    const id = run.current;
    const { targetId } = latest.current;
    dispatch({ type: "error", error: null, stage: "writing" });
    dispatch({ type: "set", patch: { platform } });
    try {
      const have = latest.current.panes;
      const needOwn = !have[paneKey(platform, "voice", targetId)];
      const needTarget = !have[paneKey(platform, "target", targetId)];
      const land = async (part: "own" | "target") => {
        const reply = await write(part, platform, targetId);
        if (id === run.current) dispatch({ type: "wrote", platform, targetId, reply, scrub });
        return reply;
      };
      const [own] = await Promise.all([needOwn ? land("own") : null, needTarget ? land("target") : null]);
      if (id !== run.current) return;
      dispatch({ type: "stage", stage: "reviewing" });
      const voice = own?.voice ? scrub(own.voice).text : have[paneKey(platform, "voice", targetId)]?.text;
      if (!voice) return;
      await Promise.all([latest.current.hooks.length ? null : loadHooks(voice, platform), checkRegret(voice, platform)]);
    } catch (e) {
      if (id === run.current) fail(e, () => writeAll(platform), "reviewing");
    }
  }

  async function loadHooks(voice: string, platform: Platform) {
    const id = run.current;
    const { spoken, targetId } = latest.current;
    try {
      const r = await (await api("/api/hooks", post({ post: voice, platform, spoken, targetId }), onWait)).json();
      spend(r.usage);
      if (id === run.current) dispatch({ type: "hooks", hooks: r.hooks, targetId });
    } catch (e) {
      if (id === run.current) fail(e, () => { dispatch({ type: "error", error: null }); void loadHooks(voice, platform); });
    }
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

  async function changeTarget(targetId: string) {
    const id = run.current;
    store.set("target", targetId);
    stop();
    dispatch({ type: "set", patch: { targetId, error: null } });
    const { platform, panes } = latest.current;
    if (panes[paneKey(platform, "target", targetId)]) return;
    try {
      const reply = await write("target", platform, targetId);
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
      store.set("voice", r.voiceId);
      setVoiceId(r.voiceId);
      setPersonaOnly(false);
      setVoiceStep("done");
    } catch (e) {
      if (e instanceof ApiError && e.info.status === 402) fail(e);
      setVoiceStep("failed");
    }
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
    try {
      const get = async (voice: string | null) => {
        const persona = langId === "en" ? ENGLISH.persona : byId(langId).persona;
        const key = await sha256(`${voice ?? persona}|${langId}|${text}|mp3`);
        const hit = await cachedAudio(key);
        if (hit) return hit;
        if (rupees(JSON.parse(store.get("usage") ?? "{}")) >= STOP_TTS_AT && !override)
          throw new ApiError({ status: 0, code: "budget", message: `This browser has used ${fmt(STOP_TTS_AT)} of credits, so new read-backs are off.` });
        const blob = await (await api("/api/speak", post({ text, langId, voiceId: voice }), onWait)).blob();
        spend(voice ? { cloneChars: text.length } : { ttsChars: text.length });
        void cacheAudio(key, blob);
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
  const paneOf = (p: PaneId) => s.panes[paneKey(s.platform, p, s.targetId)];
  const removed = [...new Set((["voice", "english", "target"] as PaneId[]).flatMap((p) => paneOf(p)?.removed ?? []))];
  const targetWaiting = !paneOf("target");
  const voiceLine = useClone ? "Cloned from your 15-second sample on Sarvam" : "Persona voice";

  const pane = (id: PaneId, title: React.ReactNode, langId: string | undefined, busyLine: string) => {
    const p = paneOf(id);
    return (
      <PostPane
        key={id}
        title={title}
        pane={p}
        platform={s.platform}
        busyLine={s.error ? "Not written yet." : busyLine}
        voiceLine={langId ? voiceLine : "Text only, no read-back in this language"}
        onEdit={(text) => { dispatch({ type: "edit", key: paneKey(s.platform, id, s.targetId), text }); }}
        onBlur={() => p && !broke && void checkRegret(p.text, s.platform)}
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

  async function share() {
    const text = paneOf("voice")?.text ?? "";
    // Open first: browsers block a new tab that comes after a wait.
    window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, "_blank", "noopener");
    await navigator.clipboard.writeText(text).catch(() => {});
    setNote("Copied too, in case LinkedIn opens an empty box.");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <ErrorBanner
        error={s.error} wait={s.wait} spent={fmt(spent)}
        onRetry={retry.current && (() => retry.current?.())}
        onClose={() => dispatch({ type: "error", error: null })}
        onOverride={() => { setOverride(true); dispatch({ type: "error", error: null }); }}
      />

      <main className={`mx-auto flex w-full max-w-7xl grow flex-col items-center gap-6 p-4 md:p-8 ${drafting ? "" : "justify-center"}`}>
        {(s.stage === "idle" || s.stage === "recording") && (
          <>
            {s.stage === "idle" && (
              <LanguagePicker
                auto label="Language you will speak" langs={[...LANGS, ENGLISH]} value={spokenChoice}
                onChange={(id) => { setSpokenChoice(id); store.set("spoken", id); }}
              />
            )}
            <Recorder
              soft={90} hard={95} disabled={broke} sendLabel="Use this"
              hint="You have 90 seconds. Say what happened, what broke, what you learned."
              onRecording={(on) => dispatch({ type: "stage", stage: on ? "recording" : "idle" })}
              onSend={(blob) => void upload(blob)}
            />
            {s.stage === "idle" && <h1 className="text-center text-body">Talk for about 90 seconds. What did you do today?</h1>}
          </>
        )}

        {s.stage === "uploading" && <p role="status">Sending your recording…</p>}
        {s.stage === "polling" && !s.error && (
          <p role="status" className="text-center">
            {listenSecs > 25 ? "Still listening. Dictate is finishing the text." : "Listening… (this takes about as long as the recording)"}{" "}
            <span className="tabular-nums text-dim">{Math.round(listenSecs)} s</span>
          </p>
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
            onRetry={() => take.current && void upload(take.current)}
            onConfirm={() => {
              if (spokenLang) { setSpokenChoice(spokenLang.id); store.set("spoken", spokenLang.id); }
              void writeAll(s.platform);
            }}
          />
        )}

        {drafting && (
          <div className="flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1>{s.stage === "writing" ? "Writing it the way you said it…" : "Your post"}</h1>
              <div role="group" aria-label="Platform" className="flex gap-2">
                {(["linkedin", "x"] as Platform[]).map((p) => (
                  <button
                    key={p} aria-pressed={s.platform === p} disabled={broke || s.stage === "writing"}
                    className={`btn ${s.platform === p ? "!border-accent text-accent" : ""}`}
                    onClick={() => { if (p !== s.platform) { stop(); void writeAll(p); } }}
                  >
                    {p === "x" ? "X" : "LinkedIn"}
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
                  label="Third language" langs={LANGS} value={s.targetId}
                  disabled={broke || (targetWaiting && !s.error)} onChange={(id) => void changeTarget(id)}
                />,
                s.targetId,
                `Writing it in ${byId(s.targetId).label}…`,
              )}
            </div>

            {s.hooks.length > 0 ? (
              <HookPicker hooks={s.hooks} applied={s.applied} onPick={(id: HookId) => { stop(); dispatch({ type: "hook", id }); }} />
            ) : (
              s.stage !== "writing" && !s.error && <p role="status" className="text-dim">Thinking of three ways to open it…</p>
            )}
            {s.stage !== "writing" && (
              <>
                <RegretStrip
                  regret={s.regret} removed={removed} dismissed={s.dismissed}
                  onDismiss={(id) => dispatch({ type: "set", patch: { dismissed: [...s.dismissed, id] } })}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button className="btn btn-main" disabled={!paneOf("voice")} onClick={() => void share()}>Post on LinkedIn</button>
                  <button
                    className="btn"
                    onClick={() => {
                      stop();
                      run.current++;
                      take.current = null;
                      jobId.current = null;
                      setNote("");
                      dispatch({ type: "reset" });
                    }}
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

      <footer className={`p-4 text-center text-meta ${spent >= WARN_AT ? "text-[#ffb547]" : "text-dim"}`}>
        About {fmt(spent)} of Sarvam credits used in this browser: {Math.round(usage.dictateSeconds ?? 0)} s heard,{" "}
        {((usage.chatIn ?? 0) + (usage.chatCached ?? 0) + (usage.chatOut ?? 0) + (usage.prismIn ?? 0)).toLocaleString("en-IN")} tokens,{" "}
        {((usage.ttsChars ?? 0) + (usage.cloneChars ?? 0)).toLocaleString("en-IN")} characters spoken
      </footer>
    </div>
  );
}
