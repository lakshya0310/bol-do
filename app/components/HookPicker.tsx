import type { Hook, HookId } from "@/lib/types";

export function HookPicker({ hooks, applied, onPick }: { hooks: Hook[]; applied: HookId | null; onPick: (id: HookId) => void }) {
  const best = hooks.reduce((a, b) => (b.p > a.p ? b : a));
  return (
    <section className="rise">
      <h2 className="mb-2">Pick an opening line</h2>
      <div className="grid gap-3 lg:grid-cols-3">
        {hooks.map((h) => (
          <button
            key={h.id}
            onClick={() => onPick(h.id)}
            aria-pressed={applied === h.id}
            className={`card flex flex-col gap-2 p-4 text-left ${applied === h.id ? "!border-accent" : ""}`}
          >
            <span className="flex w-full justify-between text-meta text-dim">
              <span>{h.id}</span>
              <span className="text-accent">{applied === h.id ? "on your post" : h === best ? "use this" : ""}</span>
            </span>
            <span className="grow">{h.voice}</span>
            {h.voice !== h.english && <span className="text-meta text-dim">{h.english}</span>}
            <span className="h-1 w-full rounded-full bg-line" aria-hidden>
              <span className="block h-1 rounded-full bg-accent" style={{ width: `${h.p * 100}%` }} />
            </span>
            <span className="text-meta text-dim">{Math.round(h.p * 100)}% likely to get picked</span>
          </button>
        ))}
      </div>
    </section>
  );
}
