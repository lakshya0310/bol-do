import { DICTATE_CONTEXT, OUTPUT_RULES } from "./prompts";
import { sarvam } from "./sarvam";
import { VOCABULARY } from "./terms";
import type { Facts, JobReply } from "./types";

/** Each call is a new billed job, so this never goes through the retry path. */
export async function createJob(file: File, language: string): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("language_code", language);
  form.append("mode", "codemix");
  form.append("style", JSON.stringify({ preset: "clean" }));
  form.append("vocabulary", JSON.stringify(VOCABULARY));
  form.append("context", JSON.stringify({ text: DICTATE_CONTEXT }));
  form.append("output_rules", OUTPUT_RULES);
  form.append("model", "dictate-v1-2026-11-05");
  const res = await sarvam("/v2/dictate/jobs", { method: "POST", body: form, retry: false, timeoutMs: 45_000 });
  return (await res.json()).job_id;
}

export async function readJob(jobId: string): Promise<JobReply> {
  const j = await (await sarvam(`/v2/dictate/jobs/${jobId}`, { timeoutMs: 20_000 })).json();
  const r = j.result;
  if (j.job_state !== "Completed" || !r) return { state: j.job_state, error: j.error };

  let facts: Facts | null = null;
  try {
    const s: string = r.output?.text ?? "";
    facts = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
  } catch {
    // The rewrite works from the transcript alone.
  }
  return {
    state: j.job_state,
    text: r.text,
    transcript: r.transcript,
    language: r.language_code,
    degraded: r.degraded,
    corrections: r.corrections ?? [],
    facts,
    // A degraded result is not billed.
    usage: r.degraded ? {} : { dictateSeconds: r.usage?.audio_duration_s ?? 0 },
  };
}
