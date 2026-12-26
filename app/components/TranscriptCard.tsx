import type { Correction } from "@/lib/types";

export function TranscriptCard({ text, language, corrections, degraded, busy, onChange, onConfirm, onRetry }: {
  text: string; language: string; corrections: Correction[]; degraded: boolean; busy: boolean;
  onChange: (s: string) => void; onConfirm: () => void; onRetry: () => void;
}) {
  return (
    <section className="card rise w-full max-w-2xl p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2>Is this what you said?</h2>
        <span className="rounded-full border border-line px-3 py-1 text-meta text-dim">{language}</span>
      </div>
      {degraded && (
        <div role="status" className="mb-3 text-meta text-accent">
          Dictate heard you but could not finish the text, so this is the raw version. You can fix it here.{" "}
          <button className="underline" onClick={onRetry} disabled={busy}>Try again (bills the recording again)</button>
        </div>
      )}
      <textarea
        aria-label="Transcript"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        maxLength={8000}
        rows={9}
        className="w-full resize-y rounded-[12px] border border-line bg-bg p-3"
      />
      {corrections.length > 0 && (
        <p className="mt-2 text-meta text-dim">
          What I changed: {[...new Set(corrections.map((c) => `${c.heard} → ${c.wrote}`))].join(", ")}
        </p>
      )}
      <button className="btn btn-main mt-4 w-full md:w-auto" disabled={busy || !text.trim()} onClick={onConfirm}>
        Looks right, write it
      </button>
    </section>
  );
}
