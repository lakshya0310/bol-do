// The resolution: post more online. Kept in this browser, like everything else.
export type Goal = { perWeek: number; posted: { id: string; at: number }[] };
export const GOALS = [1, 2, 3, 5];

export function parseGoal(raw: string | null): Goal {
  try {
    const g = JSON.parse(raw ?? "null");
    if (g && Number.isInteger(g.perWeek) && Array.isArray(g.posted))
      return { perWeek: g.perWeek, posted: g.posted.filter((p: Goal["posted"][number]) => p?.id && p.at) };
  } catch {}
  return { perWeek: 0, posted: [] };
}

/** One post counts once, however many times or places it is sent. */
export const addPosted = (g: Goal, id: string, at: number): Goal =>
  g.posted.some((p) => p.id === id) ? g : { ...g, posted: [...g.posted, { id, at }] };

/** Midnight on the Monday of that week, in local time. */
export function weekStart(at: number, back = 0): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - 7 * back).getTime();
}

/** Posts sent this week, and weeks in a row that met the goal. A week still running never breaks the streak. */
export function progress(g: Goal, now: number): { done: number; weeks: number } {
  const count = (back: number) => g.posted.filter((p) => weekStart(p.at) === weekStart(now, back)).length;
  const done = count(0);
  if (!g.perWeek) return { done, weeks: 0 };
  let weeks = done >= g.perWeek ? 1 : 0;
  for (let back = 1; count(back) >= g.perWeek; back++) weeks++;
  return { done, weeks };
}
