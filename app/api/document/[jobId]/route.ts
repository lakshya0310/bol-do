import { readParse } from "@/lib/document";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 30;

export async function GET(_: Request, ctx: { params: Promise<{ jobId: string }> }) {
  return handle(async () => {
    const { jobId } = await ctx.params;
    if (!/^[\w-]{8,64}$/.test(jobId)) throw badRequest("Bad job id.");
    return readParse(jobId);
  });
}
