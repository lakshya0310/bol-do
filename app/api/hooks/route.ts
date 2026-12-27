import { makeHooks } from "@/lib/hooks";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    if (typeof body.post !== "string" || !body.post.trim() || body.post.length > 6000) throw badRequest("The post is empty or too long.");
    if (body.avoid !== undefined && (!Array.isArray(body.avoid) || body.avoid.length > 9 || body.avoid.some((h: unknown) => typeof h !== "string" || h.length > 300)))
      throw badRequest("Too many earlier hooks.");
    return makeHooks(body);
  });
}
