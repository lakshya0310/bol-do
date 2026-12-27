import { titleOf, type Saved } from "@/lib/history";
import { byDictCode } from "@/lib/languages";
import { platformName } from "@/lib/share";
import { PlatformIcon } from "./icons";

/** Sits on the orange opening screen. */
export function RecentPosts({ posts, onOpen, onRemove }: {
  posts: Saved[]; onOpen: (p: Saved) => void; onRemove: (p: Saved) => void;
}) {
  return (
    <section className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-display text-title font-extrabold">Your last posts</h2>
        <p className="text-meta font-semibold">Kept only in this browser. Hearing one again is free.</p>
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {posts.map((p) => (
          <li key={p.id} className="flex min-w-0 items-stretch rounded-[12px] bg-bg text-ink">
            <button onClick={() => onOpen(p)} className="flex min-w-0 grow flex-col gap-1 rounded-[12px] p-4 text-left hover:text-accent">
              <span dir="auto" className="w-full truncate font-semibold">{titleOf(p)}</span>
              <span className="flex flex-wrap items-center gap-2 text-meta text-dim">
                <PlatformIcon p={p.state.platform} />
                {[platformName(p.state.platform), byDictCode(p.state.spoken)?.label,
                  new Date(p.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · ")}
              </span>
            </button>
            <button onClick={() => onRemove(p)} aria-label={`Remove: ${titleOf(p)}`} className="shrink-0 rounded-[12px] px-4 text-meta text-dim hover:text-ink">Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
