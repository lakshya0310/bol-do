// The last ten posts, kept in this browser only. There is no account and nothing is sent anywhere.
import { baseText, paneKey, type State } from "./state";

const KEPT = [
  "transcript", "spoken", "corrections", "facts", "degraded", "platform", "targetId", "panes", "hooks", "targetHooks",
  "applied", "regret", "claims", "sources", "sample", "reference", "changes", "dismissed",
] as const;
export type SavedState = Pick<State, (typeof KEPT)[number]>;
/** `audio` lists this post's read-backs in the audio cache, so they go when the post goes. */
export type Saved = { id: string; at: number; hookCost: number; audio: string[]; state: SavedState };

export const MAX_SAVED = 10;

export const snapshot = (s: State) => Object.fromEntries(KEPT.map((k) => [k, s[k]])) as SavedState;

/** An open post keeps its place in the list. A new one goes on top, and the oldest drops off. */
export function keep(list: Saved[], item: Saved): { list: Saved[]; dropped: Saved[] } {
  const next = list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];
  return { list: next.slice(0, MAX_SAVED), dropped: next.slice(MAX_SAVED) };
}

/** Anything unreadable is left out, so one bad entry cannot break the opening screen. */
export function parseSaved(raw: string | null): Saved[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list)
      ? list.filter((x) => x?.id && x.at && Array.isArray(x.audio) && x.state?.panes && Array.isArray(x.state.hooks) && titleOf(x))
      : [];
  } catch {
    return [];
  }
}

/** The opening words of the speaker's own version. */
export function titleOf({ state }: Saved): string {
  const s = state as State;
  const text = baseText(s, paneKey(s.platform, "voice", s.targetId)).replace(/\s+/g, " ").trim();
  return text.length > 90 ? `${text.slice(0, 90).replace(/\s\S*$/, "")}…` : text;
}

/** Nothing left to write or check, so opening it needs no call to Sarvam. */
export const isComplete = (s: SavedState) =>
  (["voice", "english", "target"] as const).every((p) => s.panes[paneKey(s.platform, p, s.targetId)]) &&
  s.hooks.length > 0 && s.regret !== null && Array.isArray(s.claims);
