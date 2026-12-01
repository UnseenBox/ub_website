/**
 * What a batch of game events may look like (sent by fogline/src/portal/telemetry.ts).
 * The endpoint is open to the world, so everything is checked and cut to size, and
 * anything that is not a plain word, number or yes/no is dropped.
 */

export type EventProps = Record<string, string | number | boolean | null>;

export interface EventBatch {
  session: string;
  build: string;
  device: string;
  lang: string;
  events: { name: string; t: number; props: EventProps }[];
}

export const MAX_BODY_CHARS = 32 * 1024;
const MAX_EVENTS = 50;
const MAX_PROPS = 20;
const MAX_WORD = 200;
/** A visit left open for a week is a mistake, not a player. */
const MAX_SECONDS = 7 * 24 * 3600;

const NAME = /^[a-z_]{1,32}$/;
const SESSION = /^[a-z0-9]{6,32}$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const word = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

function plainProps(v: unknown): EventProps {
  const out: EventProps = {};
  if (!isObject(v)) return out;
  for (const [k, x] of Object.entries(v).slice(0, MAX_PROPS)) {
    if (!NAME.test(k)) continue;
    if (typeof x === "string") out[k] = x.slice(0, MAX_WORD);
    else if (x === null || typeof x === "boolean" || (typeof x === "number" && Number.isFinite(x))) out[k] = x;
  }
  return out;
}

/** The batch in a request body, or null when it is not one. */
export function parseBatch(body: string): EventBatch | null {
  if (body.length > MAX_BODY_CHARS) return null;
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isObject(data) || typeof data.session !== "string" || !SESSION.test(data.session)) return null;
  if (!Array.isArray(data.events) || data.events.length === 0 || data.events.length > MAX_EVENTS) return null;
  const events: EventBatch["events"] = [];
  for (const e of data.events) {
    if (!isObject(e) || typeof e.name !== "string" || !NAME.test(e.name)) continue;
    if (typeof e.t !== "number" || !(e.t >= 0 && e.t <= MAX_SECONDS)) continue;
    events.push({ name: e.name, t: e.t, props: plainProps(e.props) });
  }
  if (!events.length) return null;
  return {
    session: data.session,
    build: word(data.build, 40),
    device: word(data.device, 12),
    lang: word(data.lang, 16),
    events,
  };
}
