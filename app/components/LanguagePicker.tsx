import { EXTRA, type Lang, optionLabel } from "@/lib/languages";

export function LanguagePicker({ langs, value, onChange, label, disabled, auto, extra }: {
  langs: Lang[]; value: string; onChange: (id: string) => void; label: string; disabled?: boolean; auto?: boolean; extra?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-10 max-w-full rounded-[12px] border border-line bg-surface px-3 text-body text-ink"
    >
      {auto && <option value="auto">Any language</option>}
      {langs.map((l) => (
        <option key={l.id} value={l.id}>{optionLabel(l)}</option>
      ))}
      {extra && (
        <optgroup label="Text only, no read-back">
          {EXTRA.map((l) => (
            <option key={l.id} value={l.id}>{optionLabel(l)}</option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
