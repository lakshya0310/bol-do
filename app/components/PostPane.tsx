"use client";
import { useEffect, useRef, useState } from "react";
import { xLength } from "@/lib/check";
import { Working } from "./icons";
import type { Pane } from "@/lib/state";
import type { Platform } from "@/lib/types";

export function PostPane({ title, mine, glyph, pane, platform, busyLine, voiceLine, speak, onEdit, onBlur }: {
  title: React.ReactNode; mine?: boolean; glyph?: string; pane?: Pane; platform: Platform; busyLine: string; voiceLine: string;
  speak: React.ReactNode; onEdit: (s: string) => void; onBlur: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = pane?.text ?? "";
  const count = platform === "x" ? xLength(text) : [...text].length;
  const over = platform === "x" && count > 280;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <section className={`card flex min-w-0 flex-col ${mine ? "mine" : ""}`}>
      <header className="flex min-h-14 flex-wrap items-center gap-2 border-b border-line p-3">
        {glyph && <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] font-display text-say font-bold ${mine ? "bg-bg text-accent" : "bg-line text-ink"}`}>{glyph}</span>}
        <div className="mr-auto min-w-0 grow basis-20 font-semibold">{title}</div>
        <span className={`count text-meta tabular-nums ${over ? "text-accent" : "text-dim"}`}>{count}{platform === "x" && " / 280"}</span>
        <button
          className="btn"
          disabled={!text}
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        {speak}
      </header>
      {pane ? (
        <div className="rise flex grow flex-col">
          <textarea
            ref={box}
            aria-label="Post text"
            dir="auto"
            value={text}
            onChange={(e) => onEdit(e.target.value)}
            onBlur={onBlur}
            className="min-h-40 w-full grow resize-none overflow-hidden bg-transparent p-4 text-body md:p-5"
          />
          {pane.warning && <p className="px-4 pb-2 text-meta text-accent">{pane.warning}</p>}
          <p className="px-4 pb-3 text-meta text-dim">{voiceLine}</p>
        </div>
      ) : (
        <div className="flex grow flex-col items-start gap-4 p-5"><Working /><p role="status" className="text-dim">{busyLine}</p></div>
      )}
    </section>
  );
}
