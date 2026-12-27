"use client";
import { useState } from "react";
import type { Sources } from "@/lib/sources";

/** Each line of the post beside the words it came from. */
export function SourceCard({ sources, checking }: { sources: Sources | null; checking: boolean }) {
  const [open, setOpen] = useState(false);
  if (!sources && !checking) return null;
  const found = sources?.lines.filter((l) => l.from.length).length ?? 0;
  const total = sources?.lines.length ?? 0;
  const used = new Set(sources?.lines.flatMap((l) => l.from));
  const unused = sources?.note.filter((_, i) => !used.has(i + 1)) ?? [];
  return (
    <section>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-title font-bold">
          {!sources || checking ? "Finding where you said each line…" : <><span className="text-accent">{found} of {total}</span> lines come from your own words</>}
        </h2>
        {sources && !checking && (
          <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show where I said it"}</button>
        )}
      </div>
      {open && sources && !checking && (
        <ol className="rise mt-3 flex flex-col gap-2">
          {sources.lines.map((l, i) => (
            <li key={i} className={`card grid gap-x-6 gap-y-2 p-4 md:grid-cols-2 ${l.from.length ? "" : "!border-[#ffb547]"}`}>
              <p dir="auto" className="font-semibold">{l.text}</p>
              {l.from.length ? (
                <p dir="auto" className="border-l-2 border-accent pl-4 text-dim">{l.from.map((n) => sources.note[n - 1]).join(" ")}</p>
              ) : (
                <p className="border-l-2 border-[#ffb547] pl-4 text-[#ffb547]">I could not find this in your note. Keep it only if it is true.</p>
              )}
            </li>
          ))}
          {unused.length > 0 && (
            <li className="p-4 text-dim">
              <p className="font-semibold text-ink">You also said this. It is not in the post:</p>
              {unused.map((t) => <p key={t} dir="auto" className="mt-1">{t}</p>)}
            </li>
          )}
        </ol>
      )}
    </section>
  );
}
