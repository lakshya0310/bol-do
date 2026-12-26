export function SpeakButton({ state, disabled, onClick, label }: {
  state: "idle" | "loading" | "playing"; disabled?: boolean; onClick: () => void; label: string;
}) {
  return (
    <button className="btn" disabled={disabled || state === "loading"} onClick={onClick} aria-label={`${state === "playing" ? "Stop" : "Play"} ${label}`}>
      {state === "loading" ? "Getting voice…" : state === "playing" ? "Stop" : "Play"}
    </button>
  );
}
