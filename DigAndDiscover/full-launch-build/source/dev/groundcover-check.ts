import { GroundCover } from "../src/systems/GroundCover";

const COLUMNS = 121;
const COLUMN_WIDTH = 10;
const SURFACE_Y = 40;
const UNDUG = SURFACE_Y + 2;

let failures = 0;

function check(name: string, ok: boolean, detail: string): void {
  if (ok) {
    console.log(`PASS  ${name}`);
  } else {
    failures++;
    console.log(`FAIL  ${name}  ${detail}`);
  }
}

function makeFloors(): number[] {
  const f = new Array<number>(COLUMNS);
  f.fill(UNDUG - 2);
  return f;
}

function fillRange(f: number[], lo: number, hi: number, y: number): void {
  for (let c = lo; c <= hi; c++) f[c] = y;
}

function newCover(): GroundCover {
  return new GroundCover({ columns: COLUMNS, columnWidth: COLUMN_WIDTH, surfaceY: SURFACE_Y });
}

function flowFor(gc: GroundCover, floors: ArrayLike<number>, totalMs: number, dtMs: number): void {
  let t = 0;
  while (t < totalMs - 1e-9) {
    const step = Math.min(dtMs, totalMs - t);
    gc.flow(floors, step);
    t += step;
  }
}

function waterTop(floors: ArrayLike<number>, gc: GroundCover, c: number): number {
  return gc.topY(floors, c);
}

function maxDiff(values: number[]): number {
  if (values.length === 0) return 0;
  let lo = values[0];
  let hi = values[0];
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi - lo;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1. Undug field: rain for 5 s at rate 4 -> no water.
{
  const f = makeFloors();
  const gc = newCover();
  gc.rain(f, 4, 5000);
  check("1. undug field holds no rainwater", gc.totalWater() === 0, `total=${gc.totalWater()}`);
}

// 2. One pit fills; water stays in 50..60, surfaces level, total preserved.
{
  const f = makeFloors();
  fillRange(f, 50, 60, 240);
  const gc = newCover();
  gc.rain(f, 4, 3000);
  flowFor(gc, f, 10000, 16);

  let onlyPit = true;
  for (let c = 0; c < COLUMNS; c++) {
    if ((c < 50 || c > 60) && gc.water[c] > 1e-4) onlyPit = false;
  }
  const tops: number[] = [];
  for (let c = 50; c <= 60; c++) tops.push(waterTop(f, gc, c));
  const total = gc.totalWater();
  check(
    "2. single pit: confined, level, total preserved",
    onlyPit && maxDiff(tops) <= 0.5 && Math.abs(total - 132) <= 132 * 0.01,
    `onlyPit=${onlyPit} topSpread=${maxDiff(tops).toFixed(3)} total=${total.toFixed(3)}`,
  );
}

function twoPits(ridgeY: number): number[] {
  const f = makeFloors();
  fillRange(f, 30, 40, 300);
  fillRange(f, 41, 45, ridgeY);
  fillRange(f, 46, 56, 300);
  return f;
}

// 3. Ridge blocks water between two pits.
{
  const f = twoPits(120);
  const gc = newCover();
  gc.water[35] = 50;
  flowFor(gc, f, 10000, 16);

  let pitB = 0;
  for (let c = 46; c <= 56; c++) pitB += gc.water[c];
  let ridge = 0;
  for (let c = 41; c <= 45; c++) ridge += gc.water[c];
  check(
    "3. ridge separates two pools",
    pitB < 1e-4 && ridge < 1e-4,
    `pitB=${pitB.toFixed(4)} ridge=${ridge.toFixed(4)}`,
  );
}

// 4. Dig the ridge down and pour enough to crest the 290 saddle: the pools merge.
{
  const f = twoPits(290);
  const gc = newCover();
  gc.water[35] = 300;
  const before = gc.totalWater();
  flowFor(gc, f, 40000, 16);

  const topsA: number[] = [];
  for (let c = 30; c <= 40; c++) topsA.push(waterTop(f, gc, c));
  const topsB: number[] = [];
  for (let c = 46; c <= 56; c++) topsB.push(waterTop(f, gc, c));
  const aLevel = topsA.reduce((s, v) => s + v, 0) / topsA.length;
  const bLevel = topsB.reduce((s, v) => s + v, 0) / topsB.length;
  const after = gc.totalWater();
  check(
    "4. spill-over connects both pits",
    Math.abs(aLevel - bLevel) <= 0.5 && Math.abs(after - before) <= before * 0.01,
    `aLevel=${aLevel.toFixed(3)} bLevel=${bLevel.toFixed(3)} before=${before} after=${after.toFixed(3)}`,
  );
}

// 5. Overflow spills onto undug ground and is lost.
{
  const f = makeFloors();
  fillRange(f, 50, 60, 80);
  const gc = newCover();
  gc.water[55] = 400;
  flowFor(gc, f, 10000, 16);

  let undugWater = 0;
  for (let c = 0; c < COLUMNS; c++) {
    if (f[c] <= UNDUG) undugWater += gc.water[c];
  }
  const total = gc.totalWater();
  check(
    "5. overflow lost over the rim",
    total <= 11 * 38 + 5 && undugWater < 1e-4,
    `total=${total.toFixed(3)} undugWater=${undugWater.toFixed(4)}`,
  );
}

// 6. Stability with random floors / water at dt 100.
{
  const rng = mulberry32(12345);
  const f = new Array<number>(COLUMNS);
  for (let c = 0; c < COLUMNS; c++) f[c] = 40 + Math.floor(rng() * 561);
  const gc = newCover();
  for (let c = 0; c < COLUMNS; c++) {
    if (f[c] > UNDUG) gc.water[c] = rng() * 10;
  }
  const startTotal = gc.totalWater();
  let prevTotal = startTotal;
  let bad = false;
  for (let i = 0; i < 200; i++) {
    gc.flow(f, 100);
    for (let c = 0; c < COLUMNS; c++) {
      const w = gc.water[c];
      if (!isFinite(w) || w < 0) bad = true;
    }
    const now = gc.totalWater();
    if (now > prevTotal + 1e-3) bad = true;
    prevTotal = now;
  }
  check(
    "6. random conditions stay finite and non-increasing",
    !bad,
    `start=${startTotal.toFixed(3)} end=${prevTotal.toFixed(3)}`,
  );
}

// 7. dt independence.
{
  const f = makeFloors();
  fillRange(f, 20, 40, 200);
  fillRange(f, 60, 80, 300);
  const a = newCover();
  const b = newCover();
  for (let c = 0; c < COLUMNS; c++) {
    if (f[c] > UNDUG) {
      a.water[c] = 3;
      b.water[c] = 3;
    }
  }
  flowFor(a, f, 2000, 16);
  flowFor(b, f, 2000, 100);

  let maxCol = 0;
  for (let c = 0; c < COLUMNS; c++) maxCol = Math.max(maxCol, Math.abs(a.water[c] - b.water[c]));
  const ta = a.totalWater();
  const tb = b.totalWater();
  check(
    "7. dt 16 vs dt 100 agree",
    Math.abs(ta - tb) <= ta * 0.01 && maxCol <= 2,
    `total16=${ta.toFixed(3)} total100=${tb.toFixed(3)} maxColDiff=${maxCol.toFixed(3)}`,
  );
}

// 8. Snowfall caps at the grass line, undug stays bare.
{
  const f = makeFloors();
  fillRange(f, 50, 60, 70);
  const gc = newCover();
  gc.snowfall(f, 10, 10000);

  let ok = true;
  for (let c = 0; c < COLUMNS; c++) {
    if (f[c] <= UNDUG) {
      if (gc.snow[c] !== 0) ok = false;
    } else {
      const snowTop = f[c] - gc.snow[c];
      if (snowTop < UNDUG - 0.01) ok = false;
    }
  }
  check("8. snow caps at grass line", ok, `totalSnow=${gc.totalSnow().toFixed(3)}`);
}

// 9. scoopWater removes from the scoop area only.
{
  const f = makeFloors();
  fillRange(f, 50, 60, 240);
  const gc = newCover();
  for (let c = 50; c <= 60; c++) gc.water[c] = 20;
  const before = gc.totalWater();
  const snapshot = Array.from(gc.water);
  const removed = gc.scoopWater(55, 30, 2);
  let onlyScoop = true;
  for (let c = 0; c < COLUMNS; c++) {
    if (c < 53 || c > 57) {
      if (gc.water[c] !== snapshot[c]) onlyScoop = false;
    }
  }
  const after = gc.totalWater();
  check(
    "9. scoopWater takes 30 from the 53..57 area",
    Math.abs(removed - 30) < 1e-4 && Math.abs(before - after - 30) < 1e-4 && onlyScoop,
    `removed=${removed.toFixed(4)} drop=${(before - after).toFixed(4)} onlyScoop=${onlyScoop}`,
  );
}

// 10. clearSnow behaves the same and never over-removes.
{
  const f = makeFloors();
  fillRange(f, 50, 60, 240);
  const gc = newCover();
  for (let c = 50; c <= 60; c++) gc.snow[c] = 20;
  const before = gc.totalSnow();
  const removed = gc.clearSnow(55, 30, 2);
  const after = gc.totalSnow();
  let areaLeft = 0;
  for (let c = 53; c <= 57; c++) areaLeft += gc.snow[c];
  const over = gc.clearSnow(55, 1000, 2);
  const afterOver = gc.totalSnow();
  check(
    "10. clearSnow removes exactly what is there",
    Math.abs(removed - 30) < 1e-4 &&
      Math.abs(before - after - 30) < 1e-4 &&
      Math.abs(over - areaLeft) < 1e-4 &&
      Math.abs(after - afterOver - over) < 1e-4,
    `removed=${removed.toFixed(4)} over=${over.toFixed(4)} left=${afterOver.toFixed(4)}`,
  );
}

// 11. evaporate / melt never go below zero.
{
  const gc = newCover();
  for (let c = 0; c < COLUMNS; c++) {
    gc.water[c] = 0.5;
    gc.snow[c] = 0.5;
  }
  gc.evaporate(100, 1000);
  gc.melt(100, 1000);
  let ok = true;
  for (let c = 0; c < COLUMNS; c++) {
    if (gc.water[c] < 0 || gc.snow[c] < 0) ok = false;
  }
  check(
    "11. evaporate / melt clamp at zero",
    ok && gc.totalWater() === 0 && gc.totalSnow() === 0,
    `water=${gc.totalWater()} snow=${gc.totalSnow()}`,
  );
}

// 12. save / restore round trip and rejection of bad data.
{
  const gc = newCover();
  for (let c = 0; c < COLUMNS; c++) {
    gc.water[c] = c * 0.31415;
    gc.snow[c] = c * 0.2718;
  }
  const save = gc.toSave();
  const gc2 = newCover();
  gc2.restore(save);
  let ok = true;
  for (let c = 0; c < COLUMNS; c++) {
    if (Math.abs(gc2.water[c] - gc.water[c]) > 0.1) ok = false;
    if (Math.abs(gc2.snow[c] - gc.snow[c]) > 0.1) ok = false;
  }
  gc2.restore(null);
  const emptyAfterNull = gc2.totalWater() === 0 && gc2.totalSnow() === 0;
  gc2.restore({ water: [1, 2] });
  const emptyAfterShort = gc2.totalWater() === 0 && gc2.totalSnow() === 0;
  check(
    "12. save / restore round trip and bad data clears",
    ok && emptyAfterNull && emptyAfterShort,
    `roundTrip=${ok} null=${emptyAfterNull} short=${emptyAfterShort}`,
  );
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures ? 1 : 0);
