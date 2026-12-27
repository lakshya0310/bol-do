import { GOALS, progress, type Goal } from "@/lib/goal";

/** The New Year resolution this app is for. Sits on the orange opening screen. */
export function Resolution({ goal, onChange }: { goal: Goal; onChange: (perWeek: number) => void }) {
  const { done, weeks } = progress(goal, Date.now());
  const left = goal.perWeek - done;
  return (
    <section className="flex w-full flex-wrap items-center gap-x-6 gap-y-3 rounded-[12px] border-2 border-bg p-4">
      <div role="group" aria-label="Posts a week" className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 font-display text-say font-extrabold">My resolution: post</h2>
        {GOALS.map((n) => (
          <button
            key={n} aria-pressed={goal.perWeek === n} onClick={() => onChange(goal.perWeek === n ? 0 : n)}
            className={`size-11 rounded-[12px] border-2 border-bg font-display text-say font-extrabold ${goal.perWeek === n ? "bg-bg text-accent" : "hover:bg-bg/10"}`}
          >
            {n}
          </button>
        ))}
        <span className="font-display text-say font-extrabold">{goal.perWeek === 1 ? "time a week" : "times a week"}</span>
      </div>
      {goal.perWeek > 0 && (
        <div className="flex flex-wrap items-center gap-3 font-semibold md:ml-auto">
          <span className="flex gap-1.5" aria-hidden>
            {Array.from({ length: goal.perWeek }, (_, i) => <i key={i} className={`size-4 rounded-full border-2 border-bg ${i < done ? "bg-bg" : ""}`} />)}
          </span>
          <p role="status">
            {left > 0 ? `${done} of ${goal.perWeek} this week` : "Done for this week"}
            {weeks > 1 && ` · ${weeks} weeks in a row`}
          </p>
        </div>
      )}
    </section>
  );
}
