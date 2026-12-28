"use client";
import { useState } from "react";

/** Which voice reads the posts, and the way to add, replace or delete your own. */
export function VoiceControl({ mine, failing, busy, onRecord, onDelete }: {
  mine: boolean; failing: boolean; busy: boolean; onRecord?: () => void; onDelete: () => Promise<boolean>;
}) {
  const [step, setStep] = useState<"idle" | "sure" | "deleting" | "failed" | "gone">("idle");
  const remove = async () => {
    setStep("deleting");
    setStep((await onDelete()) ? "gone" : "failed");
  };
  const line = mine
    ? step === "sure" || step === "deleting"
      ? "Delete your voice from Sarvam, and the read-backs saved in this browser?"
      : failing
        ? "Your cloned voice did not work just now, so a Sarvam voice is reading."
        : "Your cloned voice reads your posts. It is stored on Sarvam."
    : step === "gone"
      ? "Sarvam has deleted your voice, and this browser has forgotten it. A Sarvam voice reads your posts now."
      : "A Sarvam voice reads your posts. It can be yours instead, from 15 seconds of you talking.";
  return (
    <section aria-label="Read-back voice" className="card flex flex-wrap text-ink items-center justify-between gap-3 p-4">
      <p role="status" className="min-w-0 grow basis-64">{step === "failed" ? "Sarvam could not delete it. Your voice is still there, so try again." : line}</p>
      <div className="flex flex-wrap gap-2">
        {mine && (step === "sure" || step === "deleting") ? (
          <>
            <button className="btn" disabled={step === "deleting"} onClick={() => setStep("idle")}>Keep it</button>
            <button className="btn btn-main" disabled={busy || step === "deleting"} onClick={() => void remove()}>{step === "deleting" ? "Deleting…" : "Yes, delete it"}</button>
          </>
        ) : (
          <>
            {onRecord && <button className="btn" disabled={busy} onClick={() => { setStep("idle"); onRecord(); }}>{mine ? "Record it again" : "Use my own voice"}</button>}
            {mine && <button className="btn" disabled={busy} onClick={() => setStep("sure")}>Delete my voice</button>}
          </>
        )}
      </div>
    </section>
  );
}
