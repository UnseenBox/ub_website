import { hasDatabase } from "@/lib/db/client";
import { MAX_BODY_CHARS, parseBatch } from "@/lib/telemetry/events";
import { saveEvents } from "@/lib/telemetry/store";

/**
 * Where Fogline sends its game events. The game posts plain text with no cookies, from
 * CrazyGames' own origin, so no preflight is needed and every origin may post. It never
 * reads the answer, so the answer is only a status.
 */

function reply(status: number): Response {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (!hasDatabase()) return reply(503);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_CHARS * 3) return reply(413);
  const batch = parseBatch(await request.text());
  if (!batch) return reply(400);
  try {
    await saveEvents(batch);
  } catch (error) {
    console.error("telemetry api", error);
    return reply(500);
  }
  return reply(204);
}
