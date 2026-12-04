/**
 * Sums over Fogline's game events: how far visits got, and whether players went on to
 * another mission. A "visit" is one page load. Pure, so it can be checked without a database.
 */

const MISSION = /^a(\d+)m(\d+)$/;

/** True when `id` is the mission after `done` (the next one, or the first of the next act). */
function follows(done, id) {
  const a = MISSION.exec(done), b = MISSION.exec(String(id));
  if (!a || !b) return false;
  const [act, n, act2, n2] = [+a[1], +a[2], +b[1], +b[2]];
  return (act2 === act && n2 === n + 1) || (act2 === act + 1 && n2 === 1);
}

const STEPS = [
  ["page shown", (e) => e.name === "html_ready"],
  ["game script ran", (e) => e.name === "script_ready"],
  ["loading finished", (e) => e.name === "loading_stop"],
  ["first kill", (e) => e.name === "first_kill"],
  ["mission 1 won", (e) => won(e, "a1m1")],
  ["mission 2 started", (e) => started(e, "a1m2")],
  ["mission 3 started", (e) => started(e, "a1m3")],
  ["mission 3 won", (e) => won(e, "a1m3")],
  ["mission 4 won", (e) => won(e, "a1m4")],
];

function won(e, id) {
  return e.name === "mission_end" && e.props.mission === id && e.props.win === true;
}
function started(e, id) {
  return e.name === "wave_start" && e.props.mission === id;
}

/** `rows`: {session, name, t, props, device}. */
export function summarise(rows) {
  const visits = new Map();
  for (const row of rows) {
    if (!visits.has(row.session)) visits.set(row.session, []);
    visits.get(row.session).push(row);
  }
  const all = [...visits.values()];

  const funnel = STEPS.map(([step, is]) => ({ step, visits: all.filter((v) => v.some(is)).length }));

  // After each finished mission: did the same visit start the next one (after a win), or
  // any battle at all (after a loss)? The last result of a mission in a visit counts.
  const tally = new Map();
  for (const events of all) {
    const last = new Map();
    for (const e of events) {
      if (e.name !== "mission_end" || !MISSION.test(String(e.props.mission))) continue;
      const key = `${e.props.mission} ${e.props.win ? "win" : "loss"}`;
      if (!last.has(key) || last.get(key).t < e.t) last.set(key, e);
    }
    for (const e of last.values()) {
      const mission = e.props.mission, after = e.props.win ? "win" : "loss";
      const key = `${mission} ${after}`;
      const row = tally.get(key) ?? { mission, after, ended: 0, wentOn: 0 };
      row.ended++;
      const on = events.some((x) => x.name === "wave_start" && x.t > e.t && (after === "loss" || follows(mission, x.props.mission)));
      if (on) row.wentOn++;
      tally.set(key, row);
    }
  }
  const order = (id) => { const m = MISSION.exec(id); return +m[1] * 100 + +m[2]; };
  const next = [...tally.values()].sort((a, b) => order(a.mission) - order(b.mission) || b.after.localeCompare(a.after));

  const devices = {};
  for (const events of all) {
    const device = events.find((e) => e.device)?.device;
    if (device) devices[device] = (devices[device] ?? 0) + 1;
  }
  return { visits: all.length, funnel, next, devices, cats: catsHome(all), intro: introWatch(all), recruits: recruitJoins(all) };
}

/** Per mission: battles that ended with a cat count, the average brought home, and how many of those battles lost a cat to a Snatcher. */
function catsHome(all) {
  const rows = new Map();
  for (const events of all) {
    for (const e of events) {
      if (e.name !== "cats_home" || !MISSION.test(String(e.props.mission))) continue;
      const row = rows.get(e.props.mission) ?? { mission: e.props.mission, battles: 0, home: 0, taken: 0 };
      row.battles++;
      row.home += Number(e.props.count) || 0;
      if (events.some((x) => x.name === "carrier_escape" && x.props.mission === e.props.mission && x.t <= e.t)) row.taken++;
      rows.set(e.props.mission, row);
    }
  }
  const order = (id) => { const m = MISSION.exec(id); return +m[1] * 100 + +m[2]; };
  return [...rows.values()]
    .sort((a, b) => order(a.mission) - order(b.mission))
    .map(({ mission, battles, home, taken }) => ({ mission, battles, avgHome: Math.round((10 * home) / battles) / 10, taken }));
}

/** The opening cutscene: how many started it, skipped it, watched it through, and the median second of a skip. */
function introWatch(all) {
  const of = (name) => all.flatMap((v) => v.filter((e) => e.name === name && e.props.beat === "intro"));
  const skips = of("intro_skip").map((e) => Number(e.props.at)).sort((a, b) => a - b);
  const mid = skips.length / 2;
  const medianSkipAt = skips.length === 0 ? null : skips.length % 2 ? skips[Math.floor(mid)] : (skips[mid - 1] + skips[mid]) / 2;
  return { started: of("intro_start").length, skipped: skips.length, watched: of("intro_end").length, medianSkipAt };
}

/** Visits that saw each cat soldier join. */
function recruitJoins(all) {
  const out = {};
  for (const events of all) {
    for (const id of new Set(events.filter((e) => e.name === "recruit_join").map((e) => e.props.id))) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}
