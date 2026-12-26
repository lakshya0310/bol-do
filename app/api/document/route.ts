import { createParse } from "@/lib/document";
import { badRequest, handle } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(req: Request) {
  return handle(async () => {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !file.size) throw badRequest("The file is empty.");
    if (file.size > 4_000_000) throw badRequest("That file is over 4 MB. Try a photo of the page.");
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) throw badRequest("Use a JPG, PNG or PDF.");
    return { jobId: await createParse(file) };
  });
}
