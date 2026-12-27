/** For anyone without a microphone, or in a quiet room. Each one is a real recording sent through the real steps. */
export const SAMPLES = [
  { id: "hi", say: "हिन्दी", label: "Hindi" },
  { id: "ta", say: "தமிழ்", label: "Tamil" },
  { id: "en", say: "English", label: "English" },
];

export function Samples({ disabled, onPick }: { disabled: boolean; onPick: (id: string) => void }) {
  return (
    <div role="group" aria-label="Sample voice notes" className="flex flex-wrap items-center justify-center gap-2">
      <span className="w-full text-center font-semibold sm:w-auto">No mic? Use a sample note:</span>
      {SAMPLES.map((s) => (
        <button key={s.id} disabled={disabled} onClick={() => onPick(s.id)} aria-label={`Sample note in ${s.label}`} className="min-h-10 rounded-[12px] border-2 border-bg px-3 font-semibold hover:bg-bg hover:text-accent">
          {s.say}
        </button>
      ))}
    </div>
  );
}
