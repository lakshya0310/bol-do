import { makeHooks } from "@/lib/hooks";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    if (typeof body.post !== "string" || !body.post.trim() || body.post.length > 6000) throw badRequest("The post is empty or too long.");
    return makeHooks(body);
  });
}
