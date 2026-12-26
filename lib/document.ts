import { sarvam } from "./sarvam";
import type { DocReply } from "./types";

export const MAX_REFERENCE = 4000;

/** Each call is a new billed job, so this never goes through the retry path. */
export async function createParse(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("language", "en-IN");
  form.append("output_format", "md");
  const res = await sarvam("/doc-ai/v1/job/parse", { method: "POST", body: form, retry: false, timeoutMs: 45_000 });
  return (await res.json()).job_id;
}

type Results = { documents: { pages: { blocks: { text?: string; reading_order: number }[] }[] }[] };

export async function readParse(jobId: string): Promise<DocReply> {
  const s = await (await sarvam(`/doc-ai/v1/job/${jobId}/status`, { timeoutMs: 15_000 })).json();
  if (["failed", "rejected"].includes(s.status)) return { state: "failed" };
  if (!["completed", "partially_completed"].includes(s.status)) return { state: "running" };
  const r: Results = await (await sarvam(`/doc-ai/v1/job/${jobId}/results`, { timeoutMs: 15_000 })).json();
  const text = r.documents
    .flatMap((d) => d.pages)
    .flatMap((p) => [...p.blocks].sort((a, b) => a.reading_order - b.reading_order))
    .map((b) => b.text?.trim())
    .filter(Boolean)
    .join("\n");
  return { state: "done", text: text.slice(0, MAX_REFERENCE), usage: { docPages: s.usage?.pages_succeeded ?? 0 } };
}
