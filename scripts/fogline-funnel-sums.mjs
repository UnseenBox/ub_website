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
  return { visits: all.length, funnel, next, devices };
}
