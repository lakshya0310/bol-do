import type {
  ApiErrorBody, Claim, Correction, Facts, Hook, HookId, PaneId, Platform, RegretId, WriteReply,
} from "./types";
import type { PiiKind } from "./scrub";
import type { Sources } from "./sources";

export type Stage =
  | "idle" | "recording" | "uploading" | "polling" | "confirming" | "writing" | "reviewing" | "speaking";
export type Pane = { text: string; warning?: string; removed: PiiKind[] };
export type Regret = { answers: Record<RegretId, number>; found: PiiKind[] };

export type State = {
  stage: Stage;
  transcript: string;
  spoken: string | null;
  corrections: Correction[];
  facts: Facts | null;
  degraded: boolean;
  platform: Platform;
  targetId: string;
  /** Keyed by paneKey, so going back to a language or platform is free. */
  panes: Record<string, Pane>;
  hooks: Hook[];
  /** English hooks carried into other target languages: `${lang}:${hook}` -> text. */
  targetHooks: Record<string, string>;
  applied: HookId | null;
  regret: Regret | null;
  /** null while checking, "failed" when the check could not run. */
  claims: Claim[] | "failed" | null;
  sources: Sources | null;
  /** A sample note, which does not count towards the resolution. */
  sample: boolean;
  reference: { name: string; text: string } | null;
  changes: string[];
  undo: Pick<State, "panes" | "changes" | "hooks" | "targetHooks" | "applied">[];
  dismissed: string[];
  speaking: PaneId | null;
  error: ApiErrorBody | null;
  wait: number;
};

export const initial: State = {
  stage: "idle", transcript: "", spoken: null, corrections: [], facts: null, degraded: false,
  platform: "linkedin", targetId: "hi", panes: {}, hooks: [], targetHooks: {}, applied: null,
  regret: null, claims: null, sources: null, sample: false, reference: null, changes: [], undo: [], dismissed: [], speaking: null, error: null, wait: 0,
};

export const paneKey = (platform: Platform, pane: PaneId, targetId: string) =>
  pane === "target" ? `${platform}:target:${targetId}` : `${platform}:${pane}`;

type Scrub = (s: string) => { text: string; found: PiiKind[] };

export type Action =
  | { type: "stage"; stage: Stage }
  | { type: "set"; patch: Partial<State> }
  | { type: "transcribed"; text: string; spoken: string | null; corrections: Correction[]; facts: Facts | null; degraded: boolean; targetId: string }
  | { type: "wrote"; platform: Platform; targetId: string; reply: WriteReply; scrub: Scrub }
  | { type: "revised"; platform: Platform; targetId: string; change: string; replies: WriteReply[]; scrub: Scrub }
  | { type: "undo" }
  | { type: "hooks"; hooks: Hook[]; targetId: string }
  | { type: "hook"; id: HookId }
  | { type: "edit"; key: string; text: string }
  | { type: "speaking"; pane: PaneId | null }
  | { type: "error"; error: ApiErrorBody | null; stage?: Stage }
  | { type: "open"; saved: Partial<State> }
  | { type: "reset" };

/** The hook text for one pane key, or "" when that pane has none. */
function hookFor(s: State, key: string, id: HookId | null): string {
  if (!id) return "";
  const [, pane, lang] = key.split(":");
  if (pane === "target") return s.targetHooks[`${lang}:${id}`] ?? "";
  return s.hooks.find((h) => h.id === id)?.[pane as "voice" | "english"] ?? "";
}
const withHook = (text: string, hook: string) => (hook ? `${hook}\n\n${text}` : text);
const withoutHook = (text: string, hook: string) =>
  hook && text.startsWith(hook) ? text.slice(hook.length).trimStart() : text;

/** A pane's text without the hook on top, for calls that need the post alone. */
export const baseText = (s: State, key: string) => withoutHook(s.panes[key]?.text ?? "", hookFor(s, key, s.applied));

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "stage":
      return { ...s, stage: a.stage };
    case "set":
      return { ...s, ...a.patch };
    case "transcribed":
      return { ...s, stage: "confirming", transcript: a.text, spoken: a.spoken, corrections: a.corrections, facts: a.facts, degraded: a.degraded, targetId: a.targetId };
    case "wrote": {
      const next: State = { ...s, targetHooks: { ...s.targetHooks }, panes: { ...s.panes } };
      for (const [id, text] of Object.entries(a.reply.hooks ?? {})) next.targetHooks[`${a.targetId}:${id}`] = text;
      for (const pane of ["voice", "english", "target"] as const) {
        const raw = a.reply[pane];
        if (raw === undefined) continue;
        const { text, found } = a.scrub(raw);
        const key = paneKey(a.platform, pane, a.targetId);
        next.panes[key] = { text: withHook(text, hookFor(next, key, s.applied)), warning: a.reply.warnings[pane], removed: found };
      }
      return next;
    }
    case "revised": {
      // Text for other platforms and languages predates the change, so it is dropped and rewritten on demand.
      // The hooks go too: one of them may say the very thing the speaker asked to take out.
      const { panes, changes, hooks, targetHooks, applied } = s;
      const undo = [...s.undo, { panes, changes, hooks, targetHooks, applied }];
      const blank: State = { ...s, panes: {}, changes: [...changes, a.change], hooks: [], targetHooks: {}, applied: null, undo };
      return a.replies.reduce<State>(
        (st, reply) => reducer(st, { type: "wrote", platform: a.platform, targetId: a.targetId, reply, scrub: a.scrub }),
        blank,
      );
    }
    case "undo": {
      const last = s.undo.at(-1);
      return last ? { ...s, ...last, undo: s.undo.slice(0, -1) } : s;
    }
    case "hooks": {
      // New hooks replace the old ones everywhere, so an old one comes off the top of the post first.
      const targetHooks = Object.fromEntries(a.hooks.map((h) => [`${a.targetId}:${h.id}`, h.target]));
      const panes = Object.fromEntries(
        Object.entries(s.panes)
          // Versions in other languages were written with the old hooks. They are written again when asked for.
          .filter(([key]) => !s.hooks.length || !key.includes(":target:") || key.endsWith(`:${a.targetId}`))
          .map(([key, p]) => [key, { ...p, text: withoutHook(p.text, hookFor(s, key, s.applied)) }]),
      );
      return { ...s, hooks: a.hooks, targetHooks, panes, applied: null };
    }
    case "hook": {
      const id = s.applied === a.id ? null : a.id; // tapping the applied hook takes it off
      const panes = Object.fromEntries(
        Object.entries(s.panes).map(([key, p]) => [
          key,
          { ...p, text: withHook(withoutHook(p.text, hookFor(s, key, s.applied)), hookFor(s, key, id)) },
        ]),
      );
      return { ...s, applied: id, panes };
    }
    case "edit":
      return { ...s, panes: { ...s.panes, [a.key]: { ...s.panes[a.key], text: a.text } } };
    case "speaking":
      return { ...s, speaking: a.pane, stage: a.pane ? "speaking" : s.stage === "speaking" ? "reviewing" : s.stage };
    case "error":
      return { ...s, error: a.error, wait: 0, stage: a.stage ?? s.stage };
    case "open":
      return { ...initial, ...a.saved, stage: "reviewing" };
    case "reset":
      return { ...initial, platform: s.platform, targetId: s.targetId };
  }
}
