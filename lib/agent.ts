import { SarvamError } from "./sarvam";

// Sarvam Voice Agents run on their own host with their own key. The ids only name the agent: nothing opens without the key.
const BASE = "https://apps.sarvam.ai/api/app-runtime";
const ORG = process.env.SARVAM_ORG_ID || "01a1497e-0f51-7a46-b577-d4dbdb6fd689";
const WORKSPACE = process.env.SARVAM_WORKSPACE_ID || "01a1497e-0f58-7654-8cc3-b4cc31cbb469";
const AGENT = process.env.SARVAM_AGENT_ID || "Bol-Do-inte-558e4d5c-6249";

export const agentReady = () => Boolean(process.env.SARVAM_AGENT_KEY);

/** A link that opens one call and then expires. The browser gets this, never the key. */
export async function callLink(): Promise<{ url: string }> {
  const key = process.env.SARVAM_AGENT_KEY;
  if (!key) throw new SarvamError(503, "no_agent", "The interview is not set up on this server.");
  let res: Response;
  try {
    res = await fetch(`${BASE}/orgs/${ORG}/workspaces/${WORKSPACE}/apps/${AGENT}/url?interaction_type=call`, {
      headers: { "X-API-Key": key }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SarvamError(504, "network_error", "Could not reach the interviewer.");
  }
  if (res.status === 402) throw new SarvamError(402, "insufficient_quota_error", "Credits finished");
  if (res.status === 429) throw new SarvamError(503, "agent_busy", "The interviewer is on other calls. Try again in a minute, or record a note instead.");
  const url = res.ok ? (await res.json().catch(() => null))?.url : null;
  if (typeof url !== "string" || !url.startsWith("wss://apps.sarvam.ai/")) throw new SarvamError(502, "agent_failed", "The interviewer did not pick up.");
  return { url };
}
