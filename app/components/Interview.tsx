"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import { addLine, answers, CALL_LIMIT_S, startCall, type CallState, type Line } from "@/lib/interview";
import { MicIcon } from "./icons";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function InterviewButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button disabled={disabled} onClick={onClick} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-[12px] bg-bg px-5 py-3 text-lead font-semibold text-accent sm:w-auto">
      <MicIcon size={24} /> Not sure what to say? Get interviewed
    </button>
  );
}

/** A short live call. It starts on its own, because the tap that opened it was the consent. */
export function Interview({ onDone, onCancel, onSpent }: { onDone: (note: string) => void; onCancel: () => void; onSpent: (minutes: number) => void }) {
  const [state, setState] = useState<CallState>("connecting");
  const [lines, setLines] = useState<Line[]>([]);
  const [secs, setSecs] = useState(0);
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  const said = useRef<Line[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const act = useRef({ onDone, onSpent });
  act.current = { onDone, onSpent };

  useEffect(() => {
    let gone = false;
    said.current = [];
    setLines([]);
    setSecs(0);
    setProblem("");
    startCall(async () => {
      if (gone) throw new Error("left");
      return (await (await api("/api/interview", { method: "POST" })).json()).url;
    }, {
      onState: (s) => !gone && setState(s),
      onLine: (l) => { said.current = addLine(said.current, l); if (!gone) setLines(said.current); },
      onEnd: (seconds, failed) => {
        if (seconds) act.current.onSpent(Math.ceil(seconds / 60));
        if (gone) return;
        stop.current = null;
        const note = answers(said.current);
        if (note) act.current.onDone(note);
        else setProblem(failed ? "The interviewer did not pick up. Try again, or record a note instead." : "I did not hear an answer. Check your microphone and try again.");
      },
    }).then((end) => { if (gone) end(); else stop.current = end; }, (e) => {
      if (gone) return;
      const name = e instanceof DOMException ? e.name : "";
      setProblem(name === "NotAllowedError" ? "The browser blocked the microphone. Allow it in the address bar, then try again."
        : name === "NotFoundError" ? "No microphone found. Plug one in, or try your phone."
        : e instanceof ApiError ? e.info.message : "The call could not start. Try again, or record a note instead.");
    });
    return () => { gone = true; stop.current?.(); stop.current = null; };
  }, [tries]);

  const live = state !== "connecting" && !problem;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  const asked = lines.findLast((l) => l.role === "bot")?.text;
  const mine = lines.filter((l) => l.role === "user");
  return (
    <section aria-label="Interview" className="rise flex w-full max-w-2xl flex-col items-center gap-6 text-center">
      {problem ? (
        <>
          <p role="alert" className="text-lead">{problem}</p>
          <div className="flex gap-3">
            <button className="btn btn-big" onClick={onCancel}>Back</button>
            <button className="btn btn-big btn-main" onClick={() => { setState("connecting"); setTries((n) => n + 1); }}>Try again</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-meta text-dim"><span role="status">{state === "connecting" ? "Calling your interviewer…" : state === "speaking" ? "Asking" : "Listening to you"}</span>{live && <span className="tabular-nums"> · {clock(secs)} of {clock(CALL_LIMIT_S)}</span>}</p>
          <h1 className="min-h-[2.4em] font-display text-mic font-extrabold" aria-live="polite">{asked ?? (live ? "Tell me one thing you did today." : "")}</h1>
          <span className={`flex size-20 items-center justify-center rounded-full bg-accent text-bg ${state === "listening" ? "rings text-accent" : ""}`}><span className="text-bg"><MicIcon size={36} /></span></span>
          {mine.length > 0 && (
            <div className="card w-full p-4 text-left">
              <h2 className="mb-2 text-meta text-dim">Your answers. Only these go into the post.</h2>
              <ul className="flex flex-col gap-2 text-lead">{mine.map((l, i) => <li key={i}>{l.text}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <button className="btn btn-big" onClick={onCancel}>Cancel</button>
            <button className="btn btn-big btn-main" disabled={!mine.length} onClick={() => stop.current?.()}>That&apos;s enough, use my answers</button>
          </div>
        </>
      )}
    </section>
  );
}
