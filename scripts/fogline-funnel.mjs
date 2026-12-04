/**
 * Fogline's funnel, from the events the game has sent:
 *
 *   node scripts/fogline-funnel.mjs [--days 14] [--build 2026-12-02T10:00] [--device mobile]
 *
 * Reads DATABASE_URL from the environment, falling back to .env.local. It only reads.
 */

import { readFileSync } from "node:fs";
import { summarise } from "./fogline-funnel-sums.mjs";

function loadEnvLocal() {
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    // no .env.local — rely on the real environment
  }
}

const option = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};

if (process.argv.includes("--help")) {
  console.log(`Fogline's funnel from the game's events.

  node scripts/fogline-funnel.mjs [--days 14] [--build 2026-12-02T10:00] [--device mobile]

Prints how far visits got, who went on to the next mission, the opening cutscene
(started, skipped, watched, median skip second), cats home per mission, the cat
soldiers who joined, and visits by device. Reads DATABASE_URL (or .env.local).`);
  process.exit(0);
}

loadEnvLocal();
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL;
if (!url) {
  console.error("No DATABASE_URL found. Add it to .env.local, or export it before running this script.");
  process.exit(1);
}

const days = Number(option("days") ?? 14);
const build = option("build") ?? null;
const device = option("device") ?? null;
const { neon } = await import("@neondatabase/serverless");
const rows = await neon(url).query(
  `select session, name, t, props, device from fogline_events
   where received_at > now() - make_interval(days => $1::int)
     and ($2::text is null or build = $2)
     and ($3::text is null or session in (select session from fogline_events where device = $3))`,
  [days, build, device],
);

const s = summarise(rows);
console.log(`\nFogline, last ${days} days${build ? `, build ${build}` : ""}${device ? `, ${device}` : ""}: ${s.visits} visits\n`);
console.log("How far visits got");
const first = s.funnel[0]?.visits || s.visits || 1;
for (const { step, visits } of s.funnel) console.log(`  ${step.padEnd(20)} ${String(visits).padStart(6)}  ${((100 * visits) / first).toFixed(1).padStart(5)}%`);
console.log("\nWent on to another mission in the same visit");
for (const r of s.next) console.log(`  ${r.mission.padEnd(6)} after a ${r.after.padEnd(4)} ${String(r.wentOn).padStart(5)} of ${String(r.ended).padStart(5)}  ${((100 * r.wentOn) / r.ended).toFixed(1).padStart(5)}%`);
const pct = (n, of) => (of ? `${((100 * n) / of).toFixed(1)}%` : "-");
console.log("\nThe opening cutscene");
console.log(`  started ${s.intro.started}, skipped ${s.intro.skipped} (${pct(s.intro.skipped, s.intro.started)}), watched ${s.intro.watched} (${pct(s.intro.watched, s.intro.started)})${s.intro.medianSkipAt == null ? "" : `, median skip at ${s.intro.medianSkipAt}s`}`);
console.log("\nCats home per mission");
for (const r of s.cats) console.log(`  ${r.mission.padEnd(6)} ${String(r.battles).padStart(5)} battles  avg ${String(r.avgHome).padStart(5)} home  a cat taken in ${pct(r.taken, r.battles)}`);
console.log("\nCat soldiers who joined (visits)");
for (const [id, n] of Object.entries(s.recruits)) console.log(`  ${id.padEnd(10)} ${n}`);
console.log("\nVisits by device");
for (const [name, n] of Object.entries(s.devices)) console.log(`  ${name.padEnd(10)} ${n}`);
