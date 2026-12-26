import { badRequest, handle, sarvam } from "@/lib/sarvam";

export const maxDuration = 30;

// Saaras hears a spoken edit in any language and returns it in English, ready for the prompt.
export async function POST(req: Request) {
  return handle(async () => {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !file.size || file.size > 2_000_000) throw badRequest("The recording is empty or too long.");
    const form = new FormData();
    // Chrome labels recordings "audio/webm;codecs=opus", and Saaras rejects the codec part.
    form.append("file", new File([file], file.name, { type: file.type.split(";")[0] }));
    form.append("model", "saaras:v4");
    form.append("mode", "translate");
    form.append("language_code", "unknown");
    const res = await sarvam("/speech-to-text", { method: "POST", body: form, retry: false, timeoutMs: 25_000 });
    return { text: String((await res.json()).transcript ?? "").trim() };
  });
}
