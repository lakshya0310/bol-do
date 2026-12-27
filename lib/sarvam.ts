// Every api.sarvam.ai call goes through here. Server-side only. Voice Agents live on another host: see agent.ts.
const BASE = "https://api.sarvam.ai";

// A longer Retry-After goes back to the browser, which shows a countdown,
// instead of holding a serverless function open.
const MAX_SERVER_WAIT_S = 5;

export class SarvamError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseError(body: string): { code: string; message: string } {
  try {
    const j = JSON.parse(body);
    const e = j.error ?? j.detail ?? j;
    return {
      code: String(e.code ?? e.type ?? "sarvam_error"),
      message: String(e.message ?? (typeof e === "string" ? e : body)).slice(0, 500),
    };
  } catch {
    return { code: "sarvam_error", message: body.slice(0, 500) };
  }
}

type Init = RequestInit & {
  timeoutMs?: number;
  /** false for calls where a repeat is billed again (Dictate, voice create). */
  retry?: boolean;
};

export async function sarvam(path: string, init: Init = {}): Promise<Response> {
  const { timeoutMs = 60_000, retry = true, ...rest } = init;
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new SarvamError(500, "missing_api_key", "SARVAM_API_KEY is not set on the server.");

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        ...rest,
        // Following a redirect could send the key to another address.
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...(rest.headers as Record<string, string>), "api-subscription-key": key },
        cache: "no-store",
      });
    } catch (e) {
      const timedOut = e instanceof Error && e.name === "TimeoutError";
      if (retry && !timedOut && attempt < 1) {
        await sleep(800);
        continue;
      }
      throw new SarvamError(
        504,
        timedOut ? "timeout" : "network_error",
        timedOut ? "Sarvam took too long to answer." : "Could not reach Sarvam.",
      );
    }
    if (res.ok) return res;

    const { code, message } = parseError(await res.text());
    if (res.status === 402) throw new SarvamError(402, "insufficient_quota_error", "Credits finished");
    if (res.status === 429) {
      const wait = Number(res.headers.get("retry-after")) || 2;
      // A 429 was refused, not billed, so waiting is safe even when retry is false.
      if (attempt < 2 && wait <= MAX_SERVER_WAIT_S) {
        await sleep(wait * 1000 + Math.random() * 500);
        continue;
      }
      throw new SarvamError(429, "rate_limited", message, wait);
    }
    if (res.status >= 500 && retry && attempt < 1) {
      await sleep(800);
      continue;
    }
    throw new SarvamError(res.status, code, message);
  }
}

export async function sarvamJson<T>(path: string, body: unknown, timeoutMs?: number): Promise<T> {
  const res = await sarvam(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs,
  });
  return res.json() as Promise<T>;
}

/** Wraps a route handler so every failure reaches the client in one shape. */
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const out = await fn();
    return out instanceof Response ? out : Response.json(out);
  } catch (e) {
    const err =
      e instanceof SarvamError ? e : new SarvamError(500, "internal_error", "Something broke on our side.");
    if (!(e instanceof SarvamError)) console.error(e);
    return Response.json(
      { error: { status: err.status, code: err.code, message: err.message, retryAfter: err.retryAfter } },
      { status: err.status },
    );
  }
}

export const badRequest = (message: string) => new SarvamError(400, "bad_request", message);
