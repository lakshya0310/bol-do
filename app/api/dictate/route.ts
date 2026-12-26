import { readFile } from "node:fs/promises";
import path from "node:path";
import { handle, sarvam } from "@/lib/sarvam";

export const maxDuration = 60;

// Day-one slice: run the fixture through the Dictate clip endpoint.
export async function GET() {
  return handle(async () => {
    const wav = await readFile(path.join(process.cwd(), "fixtures/note.wav"));
    const form = new FormData();
    form.append("file", new File([wav], "note.wav", { type: "audio/wav" }));
    form.append("language_code", "auto");
    form.append("mode", "codemix");
    form.append("model", "dictate-v1-2026-11-05");
    const res = await sarvam("/v2/dictate", { method: "POST", body: form, retry: false });
    const { text, language_code, usage } = await res.json();
    return { text, language: language_code, usage };
  });
}
