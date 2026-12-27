export type Platform = "linkedin" | "x";
export type PaneId = "voice" | "english" | "target";
export type HookId = "A" | "B" | "C";
export const HOOK_IDS: HookId[] = ["A", "B", "C"];

/** What one response consumed. Every route returns this so the footer can add it up. */
export type Usage = {
  dictateSeconds?: number;
  agentMinutes?: number;
  chatIn?: number;
  chatCached?: number;
  chatOut?: number;
  prismIn?: number;
  ttsChars?: number;
  cloneChars?: number;
  translateChars?: number;
  saarasSeconds?: number;
  docPages?: number;
  factoryIn?: number;
  factoryOut?: number;
};

export type Facts = {
  topics: string[] | null;
  facts: string[] | null;
  emotion: string | null;
  audience_hint: string | null;
};
export type Correction = { heard: string; wrote: string; source: string };
export type JobState = "Accepted" | "Pending" | "Running" | "Completed" | "Failed";
export type JobReply = {
  state: JobState;
  error?: { code: string; message: string } | null;
  text?: string;
  transcript?: string;
  language?: string | null;
  degraded?: string | null;
  corrections?: Correction[];
  facts?: Facts | null;
  usage?: Usage;
};

/** One hook, written once per pane so tapping it can top every version. */
export type Hook = { id: HookId; voice: string; english: string; target: string; p: number };

export type WriteRequest = {
  transcript: string;
  facts: Facts | null;
  platform: Platform;
  spoken: string | null; // Dictate code
  part: "own" | "target"; // own = voice + English
  targetId: string;
  hooks?: { A: string; B: string; C: string }; // English hooks to carry into a new target language
  reference?: string; // text from an attached photo or document
  changes?: string[]; // spoken edits, in English, oldest first
  current?: Partial<Record<PaneId, string>>; // set when the last change edits existing text
  hookLength?: number; // the opening line on the post, which takes room on X
  english?: string; // the finished English, which a new third version follows
  alreadyCut?: boolean; // the shortening part of the last change is done
};
export type WriteReply = {
  voice?: string;
  english?: string;
  target?: string;
  hooks?: Record<HookId, string>;
  /** The third version was cut with the others, but this part of the change still has to be made in it. */
  needsEdit?: string;
  warnings: Partial<Record<PaneId, string>>;
  usage: Usage;
};
export type RegretId = "too_personal" | "too_salesy" | "names_someone" | "leaks_work";
export type RegretReply = { answers: Record<RegretId, number>; usage: Usage };
/** Something in the post that the note does not support. */
export type Claim = { quote: string; why: string };
export type DocReply = { state: "running" | "done" | "failed"; text?: string; usage?: Usage };
export type ApiErrorBody = { status: number; code: string; message: string; retryAfter?: number };
