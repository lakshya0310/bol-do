import { splitText } from "./check";
import { extraById, LANGS } from "./languages";
import { badRequest, sarvamJson } from "./sarvam";
import { HOOK_IDS, type HookId, type Usage } from "./types";

/** English to any of the 22 languages. sarvam-translate:v1 takes 2,000 characters at a time. */
export async function translate(text: string, langId: string): Promise<{ text: string; usage: Usage }> {
  const code = extraById(langId)?.code ?? LANGS.find((l) => l.id === langId)?.tts;
  if (!code) throw badRequest("Unknown language.");
  // Paragraph by paragraph, so the post keeps its shape.
  const out: string[] = [];
  let translateChars = 0;
  for (const block of splitBlocks(text)) {
    const r = await sarvamJson<{ translated_text: string }>(
      "/translate",
      { input: block, source_language_code: "en-IN", target_language_code: code, model: "sarvam-translate:v1", mode: "formal" },
      30_000,
    );
    translateChars += block.length;
    out.push(r.translated_text.trim());
  }
  return { text: out.join("\n\n"), usage: { translateChars } };
}

const splitBlocks = (text: string) => {
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());
  // Many tiny paragraphs would eat the 60-a-minute limit, so long posts go in larger pieces.
  return (paragraphs.length <= 8 ? paragraphs : [text]).flatMap((p) => splitText(p, 1900));
};

export async function translateHooks(hooks: Record<HookId, string>, langId: string) {
  const done = await Promise.all(HOOK_IDS.map((k) => translate(hooks[k], langId)));
  return {
    hooks: Object.fromEntries(HOOK_IDS.map((k, i) => [k, done[i].text])) as Record<HookId, string>,
    usage: { translateChars: done.reduce((n, d) => n + (d.usage.translateChars ?? 0), 0) },
  };
}
