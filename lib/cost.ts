import type { Usage } from "./types";

// Pay-as-you-go rupees, excluding GST, from docs.sarvam.ai/api/pricing (26 Dec 2026).
const RATE: Record<keyof Usage, number> = {
  dictateSeconds: 0.5 / 60,
  agentMinutes: 3.5, // Voice Agents bill whole minutes
  chatIn: 10 / 1e6,
  chatCached: 0.25 / 1e6,
  chatOut: 25 / 1e6,
  prismIn: 4 / 1e6,
  ttsChars: 2 / 1000,
  cloneChars: 2 / 1000,
  translateChars: 2 / 1000,
  saarasSeconds: 0.49 / 60,
  docPages: 0.5,
  factoryIn: 14 / 1e6, // deepseekv4.1-flash, introductory price to the end of 2026
  factoryOut: 55 / 1e6,
};
const KEYS = Object.keys(RATE) as (keyof Usage)[];

export const WARN_AT = 500;
export const STOP_TTS_AT = 800;

export const addUsage = (a: Usage, b: Usage = {}): Usage =>
  Object.fromEntries(KEYS.map((k) => [k, (a[k] ?? 0) + (b[k] ?? 0)]));
export const rupees = (u: Usage) => KEYS.reduce((sum, k) => sum + (u[k] ?? 0) * RATE[k], 0);
export const fmt = (r: number) => `₹${r.toFixed(2)}`;
