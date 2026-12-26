import { badRequest, handle } from "@/lib/sarvam";
import { speak } from "@/lib/speak";

export const maxDuration = 60;

// The browser asks again without a voiceId when cloning fails, so the persona
// voice is always a visible choice and never a silent swap.
export async function POST(req: Request) {
  return handle(async () => {
    const { text, langId, voiceId } = await req.json();
    if (typeof text !== "string" || typeof langId !== "string") throw badRequest("Missing text.");
    if (voiceId != null && !/^svc-[\w-]{8,64}$/.test(voiceId)) throw badRequest("Bad voice id.");
    const audio = await speak(text, langId, voiceId ?? null);
    return new Response(new Uint8Array(audio), { headers: { "content-type": "audio/mpeg" } });
  });
}
