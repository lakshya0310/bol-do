import { checkFacts } from "@/lib/factcheck";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 30;

export async function POST(req: Request) {
  return handle(async () => {
    const { source, post } = await req.json();
    if (typeof source !== "string" || typeof post !== "string" || !post.trim() || source.length > 16_000 || post.length > 6000)
      throw badRequest("The post is empty or too long.");
    return checkFacts(source, post);
  });
}
