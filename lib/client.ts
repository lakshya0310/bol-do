// Browser side of our own API: one error shape, a visible 429 countdown, and dev flags.
import type { ApiErrorBody } from "./types";

export class ApiError extends Error {
  constructor(public info: ApiErrorBody) {
    super(info.message);
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ?fail=402|429|500|degraded|failed, ?slow=1 and ?cheap=1. Failures are forced, successes never are. */
export const flag = (name: string) => new URLSearchParams(location.search).get(name);

let failed429 = 0;
function forced(): ApiErrorBody | null {
  const f = flag("fail");
  if (f === "402") return { status: 402, code: "insufficient_quota_error", message: "Credits finished" };
  if (f === "429" && failed429++ < 1) return { status: 429, code: "rate_limited", message: "Rate limited", retryAfter: 4 };
  if (f === "500") return { status: 500, code: "forced", message: "Forced failure" };
  return null;
}

export async function api(
  path: string,
  init: RequestInit = {},
  onWait: (seconds: number) => void = () => {},
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    if (flag("slow")) await sleep(3000);
    let info = forced();
    if (!info) {
      let res: Response;
      try {
        res = await fetch(path, init);
      } catch {
        throw new ApiError({ status: 0, code: "offline", message: "No connection." });
      }
      if (res.ok) return res;
      info = (await res.json().catch(() => null))?.error ?? { status: res.status, code: "http_error", message: res.statusText };
    }
    // A passing fault upstream gets one more go. Recordings are left alone, since each upload is a new billed job.
    if (info!.status >= 500 && attempt === 0 && typeof init.body === "string") {
      await sleep(700);
      continue;
    }
    if (info!.status !== 429 || attempt >= 2) throw new ApiError(info!);
    for (let s = Math.ceil(info!.retryAfter ?? 4); s > 0; s--) {
      onWait(s);
      await sleep(1000);
    }
    onWait(0);
    await sleep(Math.random() * 500);
  }
}

export const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(`boldo:${k}`);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(`boldo:${k}`, v);
    } catch {}
  },
  drop: (k: string) => {
    try {
      localStorage.removeItem(`boldo:${k}`);
    } catch {}
  },
};
