import { badRequest, handle } from "@/lib/sarvam";
import { trace } from "@/lib/sources";

export const maxDuration = 30;

const rows = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.length <= 80 && v.every((s) => typeof s === "string" && s.trim()) && v.join("").length <= 16_000;

export async function POST(req: Request) {
  return handle(async () => {
    const { lines, note } = await req.json();
    if (!rows(lines) || !rows(note)) throw badRequest("The post is empty or too long.");
    return trace(lines, note);
  });
}
