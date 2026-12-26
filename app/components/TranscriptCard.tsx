import type { Correction } from "@/lib/types";

export function TranscriptCard({ text, language, corrections, degraded, busy, file, onFile, onRemoveFile, onChange, onConfirm, onRetry }: {
  text: string; language: string; corrections: Correction[]; degraded: boolean; busy: boolean;
  file: { name: string; status: "reading" | "done" | "failed"; problem?: string } | null;
  onFile: (f: File) => void; onRemoveFile: () => void;
  onChange: (s: string) => void; onConfirm: () => void; onRetry: () => void;
}) {
  return (
    <section className="card rise w-full max-w-2xl p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="font-display text-title font-bold">Is this what you said?</h1>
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
        className="w-full resize-y rounded-[12px] border border-line bg-bg p-4 text-lead"
      />
      {corrections.length > 0 && (
        <p className="mt-2 text-meta text-dim">
          What I changed: {[...new Set(corrections.map((c) => `${c.heard} → ${c.wrote}`))].join(", ")}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="btn inline-flex cursor-pointer items-center focus-within:outline-2 focus-within:outline-accent">
          {file ? "Use another file" : "Add a photo or PDF"}
          <input
            type="file" accept="image/jpeg,image/png,application/pdf" className="sr-only" disabled={busy || file?.status === "reading"}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }}
          />
        </label>
        {file && <button className="btn" onClick={onRemoveFile}>Remove</button>}
        <p role="status" className="min-w-0 grow basis-60 text-meta text-dim">
          {!file ? "Optional. A slide, poster or certificate, so names and numbers come out right."
            : file.status === "reading" ? `Reading ${file.name}…`
            : file.status === "done" ? `Read ${file.name}. It is used for spelling and numbers only.`
            : (file.problem ?? "I could not read that file. You can carry on without it.")}
        </p>
      </div>
      <button className="btn btn-main btn-big mt-5 w-full md:w-auto" disabled={busy || !text.trim() || file?.status === "reading"} onClick={onConfirm}>
        Looks right, write it
      </button>
    </section>
  );
}
