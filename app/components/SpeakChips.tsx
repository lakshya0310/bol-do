import { LANGS } from "@/lib/languages";

/** "Speak" in each language's own script. */
const SAY: Record<string, string> = {
  hi: "बोलो", bn: "বলো", ta: "பேசு", te: "చెప్పు", kn: "ಹೇಳು", ml: "പറയൂ", mr: "बोला", gu: "બોલો", pa: "ਬੋਲੋ", or: "କୁହ", en: "Speak",
};

export function SpeakChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const chips = [{ id: "auto", say: "Any", label: "Any language" }, ...[...LANGS.map((l) => l.id), "en"].map((id) => ({
    id, say: SAY[id], label: LANGS.find((l) => l.id === id)?.label ?? "English",
  }))];
  return (
    <div role="group" aria-label="Language you will speak" className="grid w-full grid-cols-4 gap-2 md:grid-cols-6 xl:grid-cols-12">
      {chips.map((c) => (
        <button
          key={c.id} aria-pressed={value === c.id} aria-label={c.label} onClick={() => onChange(c.id)}
          className={`flex min-h-16 flex-col items-center justify-center rounded-[12px] border-2 border-bg px-1 py-2 ${value === c.id ? "bg-bg text-accent" : "text-bg hover:bg-bg/10"}`}
        >
          <span className="text-say">{c.say}</span>
          <span className="text-meta">{c.id === "auto" ? "language" : c.label}</span>
        </button>
      ))}
    </div>
  );
}
