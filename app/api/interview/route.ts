import { agentReady, callLink } from "@/lib/agent";
import { badRequest, handle } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

/** Whether to show the button at all. */
export const GET = () => handle(async () => ({ ready: agentReady() }));

/** One call link per tap. Calls cost money, so other sites may not ask for one. */
export async function POST(req: Request) {
  return handle(async () => {
    const from = req.headers.get("origin");
    if (!from || new URL(from).host !== req.headers.get("host")) throw badRequest("Open Bol Do to start an interview.");
    return callLink();
  });
}
