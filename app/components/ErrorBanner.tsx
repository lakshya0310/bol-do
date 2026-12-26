import type { ApiErrorBody } from "@/lib/types";

const DEV = process.env.NODE_ENV !== "production";

function sentence(e: ApiErrorBody, spent: string): string {
  if (e.status === 402) return `Sarvam credits are finished, so nothing more can run. This browser has used about ${spent}.`;
  if (e.status === 429) return "Sarvam is still rate limiting us. Give it a minute, then try again.";
  if (e.code === "job_failed") return `Dictate could not read that recording: ${e.message} Try a shorter recording or another language.`;
  if (e.code === "job_timeout" || e.code === "budget" || e.code === "bad_request") return e.message;
  if (e.status === 0) return "You seem to be offline. Your work is still here.";
  if (e.status === 400 || e.status === 422) return "Sarvam did not accept that request. Try again, or record it again.";
  return "Sarvam is having a moment. Your work is still here.";
}

export function ErrorBanner({ error, wait, spent, onRetry, onClose, onOverride }: {
  error: ApiErrorBody | null; wait: number; spent: string;
  onRetry?: () => void; onClose: () => void; onOverride: () => void;
}) {
  if (wait > 0) return <div role="status" className="border-b border-line bg-surface p-3 text-center text-ink">Waiting {wait} s, Sarvam rate limit</div>;
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 border-b border-accent bg-surface p-3 text-ink">
      <span>{sentence(error, spent)}</span>
      {error.status === 402 ? (
        <a className="btn btn-main inline-flex items-center" href="https://dashboard.sarvam.ai" target="_blank" rel="noreferrer">Open Dashboard, then Billing</a>
      ) : error.code === "budget" ? (
        <button className="btn" onClick={onOverride}>I know what I am doing</button>
      ) : (
        onRetry && <button className="btn btn-main" onClick={onRetry}>{error.code === "job_timeout" ? "Check again" : "Try again"}</button>
      )}
      {error.status !== 402 && <button className="btn" onClick={onClose}>Close</button>}
      {DEV && <pre className="w-full overflow-x-auto text-meta text-dim">{error.status} {error.code}: {error.message}</pre>}
    </div>
  );
}
