import { ENGLISH, LANGS } from "@/lib/languages";
import { badRequest, handle, sarvam, SarvamError } from "@/lib/sarvam";
import { isVoiceId } from "@/lib/speak";

export const maxDuration = 60;

const CODES = new Set([ENGLISH.tts, ...LANGS.map((l) => l.tts)]);

export async function POST(req: Request) {
  return handle(async () => {
    const input = await req.formData();
    const file = input.get("file");
    const language = String(input.get("language") ?? "en-IN");
    if (!(file instanceof File) || !file.size || file.size > 4_000_000) throw badRequest("The voice sample is empty or too large.");
    if (!CODES.has(language)) throw badRequest("Unknown language.");
    const form = new FormData();
    form.append("file", file);
    form.append("name", `bol-do-${crypto.randomUUID().slice(0, 8)}`);
    form.append("language", language);
    const res = await sarvam("/voices/create", { method: "POST", body: form, retry: false, timeoutMs: 45_000 });
    return { voiceId: (await res.json()).data.voice_id };
  });
}

/** Only the browser that made a voice knows its id, so only that browser can delete it. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const { voiceId } = await req.json();
    if (!isVoiceId(voiceId)) throw badRequest("Bad voice id.");
    try {
      await sarvam(`/voices/delete/${voiceId}`, { method: "DELETE", timeoutMs: 20_000 });
    } catch (e) {
      if (!(e instanceof SarvamError) || e.status !== 404) throw e; // already gone is what was asked for
    }
    return { deleted: true };
  });
}
