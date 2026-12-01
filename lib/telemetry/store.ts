import "server-only";

import { getSql } from "@/lib/db/client";
import type { EventBatch } from "./events";

/**
 * Game events in Neon, one row each (read them with `node scripts/fogline-funnel.mjs`).
 * Nothing about the sender is kept beyond what the batch says: no address, no cookie.
 */

const SCHEMA = [
  `create table if not exists fogline_events (
     id bigint generated always as identity primary key,
     received_at timestamptz not null default now(),
     session text not null,
     build text not null,
     device text not null,
     lang text not null,
     name text not null,
     t real not null,
     props jsonb not null default '{}'::jsonb
   )`,
  `create index if not exists fogline_events_time_idx on fogline_events (received_at)`,
];

let ready: Promise<void> | undefined;

/** Creates the table on first use, once per process. */
function ensureTable(): Promise<void> {
  ready ??= (async () => {
    const sql = getSql();
    for (const statement of SCHEMA) await sql.query(statement);
  })().catch((error) => {
    ready = undefined; // let the next request retry
    throw error;
  });
  return ready;
}

export async function saveEvents(batch: EventBatch): Promise<void> {
  await ensureTable();
  await getSql().query(
    `insert into fogline_events (session, build, device, lang, name, t, props)
     select $1, $2, $3, $4, e->>'name', (e->>'t')::real, e->'props'
     from jsonb_array_elements($5::jsonb) as e`,
    [batch.session, batch.build, batch.device, batch.lang, JSON.stringify(batch.events)],
  );
}
