"use client";
import { useState } from "react";
import { xLength } from "@/lib/check";
import { composeUrl } from "@/lib/share";
import { splitThread } from "@/lib/thread";
import type { PaneId } from "@/lib/types";
import { PlatformIcon } from "./icons";

/** The full post as numbered parts. X has no link that opens a whole thread, so each part is copied on its own. */
export function ThreadCard({ versions, open, onOpen }: {
  versions: { id: PaneId; label: string; text: string }[]; open: boolean; onOpen: (on: boolean) => void;
}) {
  const [pick, setPick] = useState<PaneId>("voice");
  const [copied, setCopied] = useState<string | null>(null);
  const version = versions.find((v) => v.id === pick) ?? versions[0];
  if (!version) return null;
  const parts = splitThread(version.text);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-big" aria-expanded={open} onClick={() => onOpen(!open)}>
          <PlatformIcon p="x" />{open ? "Hide the thread" : "Post it all as a thread"}
        </button>
        <p className="text-meta text-dim">The X version above is cut to fit. A thread keeps the full post.</p>
      </div>
      {open && (
        <div className="rise flex flex-col gap-3">
          <div role="group" aria-label="Thread language" className="flex flex-wrap gap-2">
            {versions.map((v) => (
              <button
                key={v.id} aria-pressed={v.id === version.id} onClick={() => setPick(v.id)}
                className={`btn ${v.id === version.id ? "!border-accent bg-accent/10 text-accent" : ""}`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <ol className="grid gap-3 lg:grid-cols-3">
            {parts.map((part, i) => (
              <li key={i} className="card flex flex-col gap-3 p-4">
                <p dir="auto" className="grow whitespace-pre-wrap">{part}</p>
                <div className="flex items-center gap-2">
                  <span className="mr-auto text-meta tabular-nums text-dim">{xLength(part)} / 280</span>
                  <button
                    className="btn" aria-label={`Copy part ${i + 1}`}
                    onClick={async () => {
                      await navigator.clipboard.writeText(part);
                      setCopied(part);
                      setTimeout(() => setCopied((c) => (c === part ? null : c)), 1500);
                    }}
                  >
                    {copied === part ? "Copied" : "Copy"}
                  </button>
                  {i === 0 && (
                    <button className="btn btn-main" onClick={() => window.open(composeUrl("x", part), "_blank", "noopener")}>Open on X</button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {parts.length > 1 && <p className="text-meta text-dim">Open part 1 on X, then tap the + in its post box to paste in the next part.</p>}
        </div>
      )}
    </section>
  );
}
