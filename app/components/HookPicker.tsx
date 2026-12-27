import type { Hook, HookId } from "@/lib/types";
import { Working } from "./icons";

export function HookPicker({ hooks, applied, busy, cost, onPick, onRefresh }: {
  hooks: Hook[]; applied: HookId | null; busy: boolean; cost: string; onPick: (id: HookId) => void; onRefresh?: () => void;
}) {
  const best = hooks.reduce((a, b) => (b.p > a.p ? b : a));
  return (
    <section className="rise">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-title font-bold">Pick an opening line</h2>
        {busy && <Working />}
        <button className="btn" disabled={busy || !onRefresh} onClick={onRefresh}>{busy ? "Writing three more…" : `Three new ones · ${cost}`}</button>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {hooks.map((h) => (
          <button
            key={h.id}
            disabled={busy}
            onClick={() => onPick(h.id)}
            aria-pressed={applied === h.id}
            className={`card flex flex-col gap-3 p-5 text-left hover:!border-accent ${applied === h.id ? "!border-accent bg-accent/10" : ""}`}
          >
            <span className="flex w-full items-start justify-between">
              <span className={`font-display text-[52px] font-extrabold leading-none tabular-nums ${h === best ? "text-accent" : "text-dim"}`}>{Math.round(h.p * 100)}%</span>
              {(applied === h.id || h === best) && (
                <span className="rounded-full bg-accent px-3 py-1 text-meta font-semibold text-bg">{applied === h.id ? "On your post" : "Use this"}</span>
              )}
            </span>
            <span className="text-meta text-dim">likely to get picked</span>
            <span className="grow text-lead font-semibold">{h.voice}</span>
            {h.voice !== h.english && <span className="text-meta text-dim">{h.english}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
