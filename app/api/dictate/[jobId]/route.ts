import { readJob } from "@/lib/dictate";
import { badRequest, handle, sarvam } from "@/lib/sarvam";

export const maxDuration = 60;

type Ctx = { params: Promise<{ jobId: string }> };

async function id(ctx: Ctx) {
  const { jobId } = await ctx.params;
  if (!/^[\w-]{8,64}$/.test(jobId)) throw badRequest("Bad job id.");
  return jobId;
}

export async function GET(_: Request, ctx: Ctx) {
  return handle(async () => readJob(await id(ctx)));
}

// Called once the browser holds the result, so a lost response can still be read again.
export async function DELETE(_: Request, ctx: Ctx) {
  return handle(async () => {
    await sarvam(`/v2/dictate/jobs/${await id(ctx)}`, { method: "DELETE", timeoutMs: 15_000 });
    return { ok: true };
  });
}
