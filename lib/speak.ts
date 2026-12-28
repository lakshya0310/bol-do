import { splitText } from "./check";
import { spoken } from "./languages";
import { badRequest, sarvam, sarvamJson, SarvamError } from "./sarvam";

// Longer audio than this passes the 4.5 MB response limit on Vercel functions.
export const MAX_SPEAK_CHARS = 2200;
export const isVoiceId = (v: unknown): v is string => typeof v === "string" && /^svc-[\w-]{8,64}$/.test(v);

/** Speaks text in parts, in order. The clone endpoint takes 1,000 characters, Bulbul 2,500. */
export async function speak(text: string, langId: string, voiceId: string | null, codec: "mp3" | "wav" = "mp3") {
  const rate = codec === "wav" ? 16000 : 24000;
  const lang = spoken(langId);
  if (!lang) throw badRequest("No read-back for this language.");
  if (!text.trim() || text.length > MAX_SPEAK_CHARS)
    throw badRequest(`Read-back takes 1 to ${MAX_SPEAK_CHARS} characters.`);

  const say = async (part: string): Promise<string | undefined> => {
    if (voiceId) {
      const form = new FormData();
      form.append("voice_id", voiceId);
      form.append("text", part);
      form.append("language_code", lang.tts);
      form.append("output_audio_codec", codec);
      form.append("speech_sample_rate", String(rate));
      const res = await sarvam("/voices/clone", { method: "POST", body: form, timeoutMs: 25_000 });
      const j = await res.json();
      return j.audio_b64 ?? j.audio;
    }
    const j = await sarvamJson<{ audios: string[] }>(
      "/text-to-speech",
      {
        text: part, language_code: lang.tts, model: "bulbul:v4-flash", speaker: lang.persona,
        output_audio_codec: codec, speech_sample_rate: rate,
      },
      25_000,
    );
    return j.audios[0];
  };

  const audio: Buffer[] = [];
  for (const part of splitText(text, voiceId ? 1000 : 2400)) {
    const b64 = await say(part);
    if (!b64) throw new SarvamError(502, "no_audio", "Sarvam returned no audio.");
    audio.push(Buffer.from(b64, "base64"));
  }
  return Buffer.concat(audio);
}
