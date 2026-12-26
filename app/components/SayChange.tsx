"use client";
import { useState } from "react";
import { Recorder } from "./Recorder";

export function SayChange({ busy, heard, disabled, canUndo, onSend, onUndo }: {
  busy: "" | "listening" | "changing"; heard: string; disabled: boolean; canUndo: boolean;
  onSend: (blob: Blob, secs: number) => void; onUndo: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" aria-expanded={open} disabled={disabled || busy !== ""} onClick={() => setOpen(!open)}>Say a change</button>
        {canUndo && <button className="btn" disabled={disabled || busy !== ""} onClick={onUndo}>Undo change</button>}
        <p role="status" className="text-meta text-dim">
          {busy === "listening" ? "Listening to your change…" : busy === "changing" ? `Heard: “${heard}” Changing it now…` : heard ? `Changed: “${heard}”` : "Speak in any language. For example: make it shorter, and leave out the name."}
        </p>
      </div>
      {open && !busy && (
        <div className="card rise flex flex-col items-center p-5">
          <Recorder
            small soft={20} hard={25} hint="Say what to change." sendLabel="Change it" disabled={disabled}
            onRecording={() => {}} onSend={(blob, secs) => { setOpen(false); onSend(blob, secs); }}
          />
        </div>
      )}
    </section>
  );
}
