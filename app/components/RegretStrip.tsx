import type { Regret } from "@/lib/state";
import type { PiiKind } from "@/lib/scrub";
import type { Claim, RegretId } from "@/lib/types";

const COPY: Record<RegretId, [string, string]> = {
  too_personal: ["Shares something private", "Cut the line you would not say to a stranger."],
  too_salesy: ["Reads like an ad", "Take out the line that sells, and say what happened."],
  names_someone: ["Names a person in a negative light", "Remove the name, or ask them first."],
  leaks_work: ["May reveal private work details", "Check that this is already public."],
};
const article = (k: PiiKind) => (/^[aeiou]/i.test(k) ? "an" : "a");

export function RegretStrip({ regret, claims, unsourced, removed, dismissed, onDismiss }: {
  regret: Regret | null; claims: Claim[] | "failed" | null; unsourced: string[]; removed: PiiKind[]; dismissed: string[]; onDismiss: (id: string) => void;
}) {
  const rows: { id: string; text: string; todo: string; faint?: boolean }[] = [];
  if (regret) {
    for (const [id, p] of Object.entries(regret.answers) as [RegretId, number][])
      if (p >= 0.35 && COPY[id]) rows.push({ id, text: `${COPY[id][0]} (${p.toFixed(2)})`, todo: COPY[id][1], faint: p <= 0.5 });
    rows.sort((a, b) => Number(a.faint ?? false) - Number(b.faint ?? false));
    for (const k of regret.found)
      rows.push({ id: `has:${k}`, text: `Contains ${article(k)} ${k}`, todo: "Take it out unless you mean to share it." });
  }
  if (Array.isArray(claims))
    for (const c of claims)
      rows.push({ id: `claim:${c.quote}`, text: `Not in your note: “${c.quote}”`, todo: `${c.why} Cut it, or keep it if it is true.` });
  // The fact check reads the English version, so a line added only to the speaker's own version is caught here.
  if (Array.isArray(claims) && !claims.length)
    for (const line of unsourced) rows.push({ id: `line:${line}`, text: `Not in your note: “${line}”`, todo: "Cut it, or keep it if it is true." });
  for (const k of removed)
    rows.push({ id: `cut:${k}`, text: `Contains ${article(k)} ${k}, removed`, todo: "Type it back in if you want it public." });
  const shown = rows.filter((r) => !dismissed.includes(r.id));

  return (
    <section aria-live="polite">
      <h2 className="mb-3 font-display text-title font-bold">Before you post</h2>
      {(!regret || claims === null) && !shown.length ? (
        <p className="text-dim">Checking for anything you might regret…</p>
      ) : !shown.length ? (
        // The brief asks for green and amber here; they are the only colours beyond the palette.
        <p className="card !border-[#5fd38a] p-4 font-semibold text-[#5fd38a]">Nothing to flag</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((r) => (
            <li key={r.id} className={`card flex items-center gap-3 p-3 ${r.faint ? "text-dim" : "!border-[#ffb547]"}`}>
              <span className="grow">
                <span className={r.faint ? "" : "font-semibold text-[#ffb547]"}>{r.text}</span>
                <span className="block text-meta text-dim">{r.todo}</span>
              </span>
              <button className="btn" onClick={() => onDismiss(r.id)} aria-label={`Dismiss: ${r.text}`}>Dismiss</button>
            </li>
          ))}
        </ul>
      )}
      {claims === "failed" && <p className="mt-2 text-meta text-dim">I could not compare the post with your note this time. Read it once yourself.</p>}
    </section>
  );
}
