import { ensureReady, getSql, hasDatabase } from "@/lib/db/client";

/**
 * TWINBERRY keeps a shared farm here so a couple can go on another day, from
 * any device. A farm is one opaque packed document under its six-character
 * code; whoever knows the code may open it, just as in the game itself.
 * The game works without this endpoint: each browser also keeps its own copy.
 */
const CODE = /^[A-Z2-9]{6}$/;
const MAX_BODY_CHARS = 420_000;
/** The test version asks for a password; the game sends its fingerprint along with every save and load. */
const GATE = "200f307785375765f760b214a59d9ebfca67f28418940165f598e8b43b14d5df";

const reply = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  if (!hasDatabase()) return reply({ error: "no_database" }, 503);
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return reply({ error: "too_large" }, 413);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ error: "bad_json" }, 400);
  }

  const { action, code, rev, data, key } = body;
  if (key !== GATE) return reply({ error: "locked" }, 403);
  if (typeof code !== "string" || !CODE.test(code)) return reply({ error: "bad_code" }, 400);

  try {
    await ensureReady();
    const sql = getSql();
    if (action === "load") {
      const rows = (await sql.query(`select rev, data from farms where code = $1`, [code])) as { rev: string | number; data: string }[];
      return reply(rows.length ? { rev: Number(rows[0].rev), data: rows[0].data } : { rev: -1 });
    }
    if (action === "save") {
      if (typeof data !== "string" || typeof rev !== "number" || !Number.isSafeInteger(rev) || rev < 0) return reply({ error: "bad_farm" }, 400);
      // An older copy never replaces a newer one.
      await sql.query(
        `insert into farms (code, rev, data) values ($1, $2, $3)
         on conflict (code) do update set rev = excluded.rev, data = excluded.data, updated_at = now()
         where excluded.rev >= farms.rev`,
        [code, rev, data],
      );
      return reply({ ok: true });
    }
    return reply({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("farm api", action, error);
    return reply({ error: "server_error" }, 500);
  }
}
