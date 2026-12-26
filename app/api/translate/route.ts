import { badRequest, handle } from "@/lib/sarvam";
import { translate, translateHooks } from "@/lib/translate";
import type { WriteReply } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async (): Promise<WriteReply> => {
    const { text, langId, hooks } = await req.json();
    if (typeof text !== "string" || !text.trim() || text.length > 6000) throw badRequest("The post is empty or too long.");
    const [post, lines] = await Promise.all([translate(text, langId), hooks ? translateHooks(hooks, langId) : null]);
    return {
      target: post.text,
      hooks: lines?.hooks,
      warnings: {},
      usage: { translateChars: (post.usage.translateChars ?? 0) + (lines?.usage.translateChars ?? 0) },
    };
  });
}
