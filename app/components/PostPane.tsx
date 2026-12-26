"use client";
import { useEffect, useRef, useState } from "react";
import type { Pane } from "@/lib/state";
import type { Platform } from "@/lib/types";

export function PostPane({ title, pane, platform, busyLine, voiceLine, speak, onEdit, onBlur }: {
  title: React.ReactNode; pane?: Pane; platform: Platform; busyLine: string; voiceLine: string;
  speak: React.ReactNode; onEdit: (s: string) => void; onBlur: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = pane?.text ?? "";
  const count = [...text].length;
  const over = platform === "x" && count > 280;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <section className="card flex min-w-0 flex-col">
      <header className="flex min-h-14 flex-wrap items-center gap-2 border-b border-line p-3">
        <div className="mr-auto min-w-0">{title}</div>
        <span className={`text-meta tabular-nums ${over ? "text-accent" : "text-dim"}`}>{count}{platform === "x" && " / 280"}</span>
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
            className="min-h-40 w-full grow resize-none overflow-hidden bg-transparent p-4"
          />
          {pane.warning && <p className="px-4 pb-2 text-meta text-accent">{pane.warning}</p>}
          <p className="px-4 pb-3 text-meta text-dim">{voiceLine}</p>
        </div>
      ) : (
        <p role="status" className="p-4 text-dim">{busyLine}</p>
      )}
    </section>
  );
}
