import { checkRegret } from "@/lib/hooks";
import { badRequest, handle } from "@/lib/sarvam";
import { scrub } from "@/lib/scrub";

export const maxDuration = 30;

export async function POST(req: Request) {
  return handle(async () => {
    const { post, platform } = await req.json();
    if (typeof post !== "string" || !post.trim() || post.length > 6000) throw badRequest("The post is empty or too long.");
    const { text, found } = scrub(post);
    return { ...(await checkRegret(text || post, platform)), found };
  });
}
