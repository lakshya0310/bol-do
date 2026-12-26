import { badRequest, handle } from "@/lib/sarvam";
import type { WriteRequest } from "@/lib/types";
import { writePosts } from "@/lib/write";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json()) as WriteRequest;
    if (!body.transcript?.trim() || body.transcript.length > 8000) throw badRequest("The note is empty or too long.");
    if (!["linkedin", "x"].includes(body.platform)) throw badRequest("Unknown platform.");
    return writePosts(body);
  });
}
