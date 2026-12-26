import type { Hook, HookId } from "@/lib/types";

export function HookPicker({ hooks, applied, onPick }: { hooks: Hook[]; applied: HookId | null; onPick: (id: HookId) => void }) {
  const best = hooks.reduce((a, b) => (b.p > a.p ? b : a));
  return (
    <section className="rise">
      <h2 className="mb-3 font-display text-title font-bold">Pick an opening line</h2>
      <div className="grid gap-3 lg:grid-cols-3">
        {hooks.map((h) => (
          <button
            key={h.id}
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
