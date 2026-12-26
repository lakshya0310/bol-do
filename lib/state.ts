import type {
  ApiErrorBody, Correction, Facts, Hook, HookId, PaneId, Platform, RegretId, WriteReply,
} from "./types";
import type { PiiKind } from "./scrub";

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
  dismissed: string[];
  speaking: PaneId | null;
  error: ApiErrorBody | null;
  wait: number;
};

export const initial: State = {
  stage: "idle", transcript: "", spoken: null, corrections: [], facts: null, degraded: false,
  platform: "linkedin", targetId: "hi", panes: {}, hooks: [], targetHooks: {}, applied: null,
  regret: null, dismissed: [], speaking: null, error: null, wait: 0,
};

export const paneKey = (platform: Platform, pane: PaneId, targetId: string) =>
  pane === "target" ? `${platform}:target:${targetId}` : `${platform}:${pane}`;

export type Action =
  | { type: "stage"; stage: Stage }
  | { type: "set"; patch: Partial<State> }
  | { type: "transcribed"; text: string; spoken: string | null; corrections: Correction[]; facts: Facts | null; degraded: boolean; targetId: string }
  | { type: "wrote"; platform: Platform; targetId: string; reply: WriteReply; scrub: (s: string) => { text: string; found: PiiKind[] } }
  | { type: "hooks"; hooks: Hook[]; targetId: string }
  | { type: "hook"; id: HookId }
  | { type: "edit"; key: string; text: string }
  | { type: "speaking"; pane: PaneId | null }
  | { type: "error"; error: ApiErrorBody | null; stage?: Stage }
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
    case "hooks": {
      const targetHooks = { ...s.targetHooks };
      for (const h of a.hooks) targetHooks[`${a.targetId}:${h.id}`] = h.target;
      return { ...s, hooks: a.hooks, targetHooks };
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
    case "reset":
      return { ...initial, platform: s.platform, targetId: s.targetId };
  }
}
