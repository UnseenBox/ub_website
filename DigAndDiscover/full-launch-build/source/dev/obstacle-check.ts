import { paintObstacle, OBSTACLE_ASPECT, type ObstacleKind } from '../src/art/ObstacleArt';

class FakeGradient {
  stops: [number, string][] = [];
  constructor(
    public kind: string,
    public args: number[],
  ) {}
  addColorStop(offset: number, color: string): void {
    this.stops.push([offset, color]);
  }
  serialize(): string {
    return `${this.kind}(${this.args.map((n) => String(n)).join(',')})[${this.stops
      .map((s) => `${s[0]}:${s[1]}`)
      .join(';')}]`;
  }
}

let ACTIVE: Recorder | null = null;

class FakePath2D {
  ops: string[] = [];
  moveTo(x: number, y: number): void {
    this.ops.push(`M ${x} ${y}`);
    ACTIVE?.check('path.moveTo', [[x, y]]);
  }
  lineTo(x: number, y: number): void {
    this.ops.push(`L ${x} ${y}`);
    ACTIVE?.check('path.lineTo', [[x, y]]);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    this.ops.push(`Q ${cx} ${cy} ${x} ${y}`);
    ACTIVE?.check('path.quadraticCurveTo', [
      [cx, cy],
      [x, y],
    ]);
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.ops.push(`C ${c1x} ${c1y} ${c2x} ${c2y} ${x} ${y}`);
    ACTIVE?.check('path.bezierCurveTo', [
      [c1x, c1y],
      [c2x, c2y],
      [x, y],
    ]);
  }
  arc(x: number, y: number, r: number, start: number, end: number, ccw = false): void {
    this.ops.push(`A ${x} ${y} ${r} ${start} ${end} ${ccw}`);
    ACTIVE?.check('path.arc', [
      [x, y],
      [x - r, y - r],
      [x + r, y + r],
    ]);
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot = 0, start = 0, end = 0, ccw = false): void {
    this.ops.push(`E ${x} ${y} ${rx} ${ry} ${rot} ${start} ${end} ${ccw}`);
    ACTIVE?.check('path.ellipse', [
      [x, y],
      [x - rx, y - ry],
      [x + rx, y + ry],
    ]);
  }
  closePath(): void {
    this.ops.push('Z');
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.ops.push(`R ${x} ${y} ${w} ${h}`);
    ACTIVE?.check('path.rect', [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]);
  }
}

type Style = unknown;

interface Saved {
  fillStyle: Style;
  strokeStyle: Style;
  lineWidth: number;
  lineCap: string;
  m: number[];
}

class Recorder {
  calls: string[] = [];
  errors: string[] = [];
  draws = 0;
  fillStyle: Style = '#000';
  strokeStyle: Style = '#000';
  lineWidth = 1;
  lineCap = 'butt';
  lineJoin = 'miter';
  globalAlpha = 1;
  font = '';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  private m = [1, 0, 0, 1, 0, 0];
  private stack: Saved[] = [];
  private minX: number;
  private maxX: number;
  private minY: number;
  private maxY: number;

  constructor(
    public w: number,
    public h: number,
  ) {
    this.minX = -0.01 * w;
    this.maxX = 1.01 * w;
    this.minY = -0.01 * h;
    this.maxY = 1.01 * h;
  }

  private style(s: Style): string {
    return s instanceof FakeGradient ? s.serialize() : String(s);
  }

  private toScreen(x: number, y: number): [number, number] {
    const [a, b, c, d, e, f] = this.m;
    return [a * x + c * y + e, b * x + d * y + f];
  }

  check(label: string, points: [number, number][]): void {
    for (const [x, y] of points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        this.errors.push(`${label}: non-finite point`);
        continue;
      }
      const [tx, ty] = this.toScreen(x, y);
      if (tx < this.minX - 1e-9 || tx > this.maxX + 1e-9 || ty < this.minY - 1e-9 || ty > this.maxY + 1e-9) {
        if (this.errors.length < 12) {
          this.errors.push(
            `${label}: (${x.toFixed(1)},${y.toFixed(1)}) -> (${tx.toFixed(1)},${ty.toFixed(
              1,
            )}) outside [0,${this.w}]x[0,${this.h}]`,
          );
        }
      }
    }
  }

  private mul(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const [a1, b1, c1, d1, e1, f1] = this.m;
    this.m = [a1 * a + c1 * b, b1 * a + d1 * b, a1 * c + c1 * d, b1 * c + d1 * d, a1 * e + c1 * f + e1, b1 * e + d1 * f + f1];
  }

  save(): void {
    this.stack.push({
      fillStyle: this.fillStyle,
      strokeStyle: this.strokeStyle,
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      m: this.m.slice(),
    });
    this.calls.push('save');
  }
  restore(): void {
    const s = this.stack.pop();
    if (s) {
      this.fillStyle = s.fillStyle;
      this.strokeStyle = s.strokeStyle;
      this.lineWidth = s.lineWidth;
      this.lineCap = s.lineCap;
      this.m = s.m;
    }
    this.calls.push('restore');
  }

  translate(x: number, y: number): void {
    this.calls.push(`translate(${x},${y})`);
    this.mul(1, 0, 0, 1, x, y);
  }
  rotate(angle: number): void {
    this.calls.push(`rotate(${angle})`);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.mul(c, s, -s, c, 0, 0);
  }
  scale(x: number, y: number): void {
    this.calls.push(`scale(${x},${y})`);
    this.mul(x, 0, 0, y, 0, 0);
  }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.calls.push(`transform(${a},${b},${c},${d},${e},${f})`);
    this.mul(a, b, c, d, e, f);
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.calls.push(`setTransform(${a},${b},${c},${d},${e},${f})`);
    this.m = [a, b, c, d, e, f];
  }
  resetTransform(): void {
    this.calls.push('resetTransform');
    this.m = [1, 0, 0, 1, 0, 0];
  }

  beginPath(): void {
    this.calls.push('beginPath');
  }
  closePath(): void {
    this.calls.push('closePath');
  }
  moveTo(x: number, y: number): void {
    this.calls.push(`moveTo(${x},${y})`);
    this.check('moveTo', [[x, y]]);
  }
  lineTo(x: number, y: number): void {
    this.calls.push(`lineTo(${x},${y})`);
    this.check('lineTo', [[x, y]]);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    this.calls.push(`quadraticCurveTo(${cx},${cy},${x},${y})`);
    this.check('quadraticCurveTo', [
      [cx, cy],
      [x, y],
    ]);
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.calls.push(`bezierCurveTo(${c1x},${c1y},${c2x},${c2y},${x},${y})`);
    this.check('bezierCurveTo', [
      [c1x, c1y],
      [c2x, c2y],
      [x, y],
    ]);
  }
  arc(x: number, y: number, r: number, start: number, end: number, ccw = false): void {
    this.calls.push(`arc(${x},${y},${r},${start},${end},${ccw})`);
    this.check('arc', [
      [x, y],
      [x - r, y - r],
      [x + r, y + r],
    ]);
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot = 0, start = 0, end = 0, ccw = false): void {
    this.calls.push(`ellipse(${x},${y},${rx},${ry},${rot},${start},${end},${ccw})`);
    this.check('ellipse', [
      [x, y],
      [x - rx, y - ry],
      [x + rx, y + ry],
    ]);
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void {
    this.calls.push(`arcTo(${x1},${y1},${x2},${y2},${r})`);
    this.check('arcTo', [
      [x1, y1],
      [x2, y2],
    ]);
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.calls.push(`rect(${x},${y},${w},${h})`);
    this.check('rect', [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]);
  }

  fill(path?: FakePath2D): void {
    this.draws++;
    this.calls.push(`fill(${this.style(this.fillStyle)})${path ? ` path[${path.ops.join('|')}]` : ''}`);
  }
  stroke(path?: FakePath2D): void {
    this.draws++;
    this.calls.push(
      `stroke(${this.style(this.strokeStyle)},${this.lineWidth},${this.lineCap})${path ? ` path[${path.ops.join('|')}]` : ''}`,
    );
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    this.draws++;
    this.check('fillRect', [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]);
    this.calls.push(`fillRect(${x},${y},${w},${h},${this.style(this.fillStyle)})`);
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.draws++;
    this.check('strokeRect', [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]);
    this.calls.push(`strokeRect(${x},${y},${w},${h},${this.style(this.strokeStyle)},${this.lineWidth})`);
  }
  clearRect(): void {}
  clip(): void {
    this.calls.push('clip');
  }
  setLineDash(): void {}
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): FakeGradient {
    this.calls.push(`createLinearGradient(${x0},${y0},${x1},${y1})`);
    return new FakeGradient('linear', [x0, y0, x1, y1]);
  }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): FakeGradient {
    this.calls.push(`createRadialGradient(${x0},${y0},${r0},${x1},${y1},${r1})`);
    return new FakeGradient('radial', [x0, y0, r0, x1, y1, r1]);
  }
}

(globalThis as unknown as { Path2D: typeof FakePath2D }).Path2D = FakePath2D;

const KINDS: ObstacleKind[] = ['boulder', 'tire', 'wheel', 'door', 'engine', 'column'];
const WIDTHS = [160, 300];
const SEEDS = [1, 2, 3, 4, 5];

interface Result {
  calls: string[];
  errors: string[];
  draws: number;
  thrown: string | null;
}

function paintOnce(kind: ObstacleKind, w: number, seed: number): Result {
  const h = Math.round(w / OBSTACLE_ASPECT[kind]);
  const rec = new Recorder(w, h);
  ACTIVE = rec;
  let thrown: string | null = null;
  try {
    paintObstacle(rec as unknown as CanvasRenderingContext2D, kind, w, h, seed);
  } catch (e) {
    thrown = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  }
  ACTIVE = null;
  return { calls: rec.calls, errors: rec.errors, draws: rec.draws, thrown };
}

let failures = 0;
let cases = 0;

for (const kind of KINDS) {
  const aspect = OBSTACLE_ASPECT[kind];
  if (typeof aspect !== 'number' || !Number.isFinite(aspect) || aspect <= 0) {
    failures++;
    console.log(`FAIL aspect ${kind}: ${String(aspect)}`);
  }
}

for (const kind of KINDS) {
  for (const w of WIDTHS) {
    for (const seed of SEEDS) {
      cases++;
      const label = `${kind} w=${w} seed=${seed}`;
      const a = paintOnce(kind, w, seed);
      const b = paintOnce(kind, w, seed);
      const problems: string[] = [];
      if (a.thrown) problems.push(`threw ${a.thrown}`);
      if (b.thrown) problems.push(`threw on repeat ${b.thrown}`);
      if (a.draws < 20) problems.push(`only ${a.draws} draw calls`);
      if (a.errors.length) problems.push(a.errors.join(' | '));
      if (a.calls.length !== b.calls.length || a.calls.some((c, i) => c !== b.calls[i])) {
        problems.push('same seed produced different call list');
      }
      if (problems.length) {
        failures++;
        console.log(`FAIL ${label}: ${problems.join(' ; ')}`);
      } else {
        console.log(`PASS ${label} calls=${a.calls.length} draws=${a.draws}`);
      }
    }
  }
}

if (failures) {
  console.log(`FAILURES: ${failures} of ${cases} cases`);
  process.exit(1);
}
console.log(`ALL PASS (${cases} cases)`);
process.exit(0);
