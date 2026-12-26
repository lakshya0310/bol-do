import { MAX_REFERENCE } from "@/lib/document";
import { extraById } from "@/lib/languages";
import { badRequest, handle } from "@/lib/sarvam";
import type { WriteRequest } from "@/lib/types";
import { writePosts } from "@/lib/write";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json()) as WriteRequest;
    if (!body.transcript?.trim() || body.transcript.length > 8000) throw badRequest("The note is empty or too long.");
    if (!["linkedin", "x"].includes(body.platform)) throw badRequest("Unknown platform.");
    if (extraById(body.targetId) && body.part === "target") throw badRequest("Use the translate route for this language.");
    if ((body.reference?.length ?? 0) > MAX_REFERENCE || (body.changes?.join("").length ?? 0) > 4000 || JSON.stringify(body.current ?? {}).length > 20_000 || (body.english?.length ?? 0) > 6000)
      throw badRequest("There is too much text in that request.");
    return writePosts(body);
  });
}
