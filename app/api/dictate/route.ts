import { createJob } from "@/lib/dictate";
import { ENGLISH, LANGS } from "@/lib/languages";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 60;

const CODES = new Set(["auto", ENGLISH.dict, ...LANGS.map((l) => l.dict)]);

export async function POST(req: Request) {
  return handle(async () => {
    const form = await req.formData();
    const file = form.get("file");
    const language = String(form.get("language") ?? "auto");
    if (!(file instanceof File) || !file.size) throw badRequest("The recording is empty.");
    if (file.size > 4_000_000) throw badRequest("The recording is too large. Keep it to about 90 seconds.");
    if (!CODES.has(language)) throw badRequest("Unknown language.");
    return { jobId: await createJob(file, language) };
  });
}
