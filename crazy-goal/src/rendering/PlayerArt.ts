import { AWAY_KEEPER, HOME_KEEPER, type Kit } from '../../data/clubs';
import { clamp, clamp01, hashString, lerp, TAU } from '../core/math';
import { SUN_X, SUN_Y } from './ArenaArt';
import { C, FONT, rgba, SHADOW_ALPHA } from './Palette';

export type Pose = 'idle' | 'run' | 'call' | 'kick' | 'cheer' | 'dive' | 'jump' | 'slide';

/** A heist's people: the crew (striped top, red beanie, eye mask) and the guards (cap and flashlight). */
export type Outfit = 'crew' | 'guard';

/** One footballer as he is to be drawn this frame. */
export interface Footballer {
  x: number;
  y: number;
  /** The way he faces, in radians: 0 is right, PI/2 down the screen. In a dive it is the way he flies. */
  facing: number;
  kit: Kit;
  pose: Pose;
  /** Seconds. It drives the idle sway, the running legs, the waving arm and the swinging boot. */
  t: number;
  num?: number;
  /** 0 to 1: how far off the ground he is. Left out, a jumper is at the top of his jump and anyone else is down. */
  air?: number;
  /** False when the caller has laid the shadow already, with `drawFootballerShadow`. */
  shadow?: boolean;
  /** In a heist: what he wears. Left out, a football kit. */
  outfit?: Outfit;
}

type Spot = readonly [number, number];

/** Where the parts of a pose are in the player's own frame: x the way he faces, y to his side, in world units. */
interface Rig {
  /** The shirt: its middle, half its depth and half its width. */
  torso: number;
  rx: number;
  ry: number;
  /** The shoulders' turn against the way he faces, and their shift to the side. */
  twist: number;
  sway: number;
  head: number;
  hips: number;
  shorts: number;
  /** Where the number sits on the shirt. */
  number: number;
  /** Left, then right. */
  feet: [Spot, Spot];
  hands: [Spot, Spot];
  /** How high above the ground the upper body is drawn, up the screen. */
  lift: number;
  /** Arms held up the screen, over the head. */
  raised: 0 | 1 | 2;
}

const HEAD = 8.2;
/** The head is drawn this much higher than the shoulders. */
const NECK = 1.5;
const OUTLINE = C.ink;
const BOOT = '#15171f';
const GLOVE = '#ffffff';
const SKIN = ['#f1c294', '#c98e5f', '#8d5a36', '#e2a676'] as const;
const HAIR = ['#1c110b', '#4a2a17', '#121214', '#7a5022'] as const;
// Made once: every player is drawn on every frame.
const CROWN_LIGHT = rgba('#ffffff', 0.28);
/** The crew's red beanie, the guards' navy cap and its darker peak. */
const BEANIE = '#d6332e';
const CAP = '#1b2a4a';
const CAP_PEAK = '#101a30';
const SHIRT_LIGHT = rgba('#ffffff', 0.18);
const THROWN_GRASS = rgba('#d9ffc4', 0.75);
const NUMBER_FONT = `900 12.5px ${FONT}`;
/** Two digits are set smaller. */
const WIDE_NUMBER_FONT = `900 10.5px ${FONT}`;

const airOf = (p: Footballer): number => clamp01(p.air ?? (p.pose === 'jump' ? 1 : 0));

/** The boot of a kick: drawn back, swung through, held and brought home, `phase` going 0 to 1. */
function swing(phase: number): number {
  if (phase < 0.4) return lerp(9, -19, phase / 0.4);
  if (phase < 0.58) return lerp(-19, 24, (phase - 0.4) / 0.18);
  if (phase < 0.75) return 24;
  return lerp(24, 9, (phase - 0.75) / 0.25);
}

function rigFor(pose: Pose, t: number, seed: number, air: number): Rig {
  const breathe = Math.sin(t * 2.6 + seed);
  const r: Rig = {
    torso: -2,
    rx: 13.5,
    ry: 18.5,
    twist: breathe * 0.025,
    sway: Math.sin(t * 1.7 + seed) * 1.1,
    head: 7,
    hips: -7,
    shorts: -11,
    number: -9.5,
    feet: [[12, -9.5], [12, 9.5]],
    hands: [[3 + breathe * 1.8, -22.5], [3 - breathe * 1.8, 22.5]],
    lift: 5,
    raised: 0,
  };
  switch (pose) {
    case 'idle':
      break;
    case 'run': {
      const s = Math.sin(t * 15 + seed);
      r.feet = [[s * 23, -9], [-s * 23, 9]];
      r.hands = [[-s * 12, -22], [s * 12, 22]];
      r.twist = s * 0.14;
      r.sway = 0;
      r.head = 8.5;
      r.lift += (1 - Math.abs(s)) * 2;
      break;
    }
    case 'call':
      r.raised = 1;
      r.lift += Math.abs(Math.sin(t * 6 + seed)) * 2.2;
      break;
    case 'cheer':
      r.raised = 2;
      r.feet = [[8, -12], [8, 12]];
      r.lift += Math.abs(Math.sin(t * 9 + seed)) * 5;
      break;
    case 'kick': {
      const boot = swing((((t * 1.6) % 1) + 1) % 1);
      r.feet = [[8, -10], [boot, 8]];
      r.hands = [[8, -24], [-9, 23]];
      r.twist = -boot * 0.007;
      r.sway = 0;
      r.head = 6;
      break;
    }
    case 'jump':
      // Legs trail under him, arms come in to guard.
      r.feet = [[lerp(11, -19, air), -9], [lerp(11, -19, air), 9]];
      r.hands = [[lerp(3, 13, air), lerp(-22.5, -20, air)], [lerp(3, 13, air), lerp(22.5, 20, air)]];
      r.sway = 0;
      break;
    case 'dive':
      // Flat out: boots behind, both hands reaching ahead.
      r.torso = 0;
      r.rx = 16;
      r.ry = 13;
      r.twist = 0;
      r.sway = 0;
      // Far enough back for the gloves to lead it.
      r.head = 9.5;
      r.hips = -10;
      r.shorts = -13;
      r.number = -5.5;
      // Boots and gloves go no further than this: a goal may not be seen to pass through one.
      r.feet = [[-23, -6], [-22, 7]];
      r.hands = [[20, -9.5], [20, 9.5]];
      r.lift = 6;
      break;
    case 'slide':
      // Leaning back, one boot hunting the ball, the other leg folded.
      r.torso = -8;
      r.rx = 12;
      r.ry = 14;
      r.twist = 0.35;
      r.sway = 0;
      r.head = -17.5;
      r.hips = 2;
      r.shorts = 2;
      r.number = -1;
      // The lead boot stays close in: further out, it would bury itself in a ball before the ball bounced.
      r.feet = [[10, -18], [21, 5]];
      r.hands = [[-18, -21], [-3, 23]];
      r.lift = 2;
      break;
  }
  r.lift += air * 13;
  return r;
}

function line(ctx: CanvasRenderingContext2D, a: Spot, b: Spot, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

const between = (a: Spot, b: Spot, k: number): Spot => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

/** Thigh, sock and boot. */
function leg(ctx: CanvasRenderingContext2D, hip: Spot, foot: Spot, facing: number, kit: Kit, skin: string): void {
  const knee = between(hip, foot, 0.5);
  line(ctx, hip, foot, OUTLINE, 10.5);
  line(ctx, hip, knee, skin, 6.5);
  line(ctx, knee, foot, kit.trim, 6.5);
  const bx = foot[0] + Math.cos(facing) * 1.5;
  const by = foot[1] + Math.sin(facing) * 1.5;
  ctx.beginPath();
  ctx.ellipse(bx, by, 5.4, 4, facing, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = BOOT;
  ctx.fill();
}

/** Sleeve, forearm and hand; a keeper has long sleeves and big gloves. */
function arm(ctx: CanvasRenderingContext2D, shoulder: Spot, hand: Spot, kit: Kit, skin: string, keeper: boolean, size: number): void {
  line(ctx, shoulder, hand, OUTLINE, 10.5);
  if (keeper) {
    line(ctx, shoulder, hand, kit.shirt, 7);
  } else {
    const elbow = between(shoulder, hand, 0.55);
    line(ctx, elbow, hand, skin, 5.5);
    line(ctx, shoulder, elbow, kit.shirt, 7);
    line(ctx, between(shoulder, hand, 0.48), elbow, kit.trim, 7);
  }
  ctx.beginPath();
  ctx.arc(hand[0], hand[1], keeper ? 5.8 : size, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.fillStyle = keeper ? GLOVE : skin;
  ctx.fill();
}

/** From above: hair over the back and the crown, a sliver of face and two eyes on the side he looks to. */
function head(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, skin: string, hair: string, outfit?: Outfit): void {
  ctx.beginPath();
  ctx.arc(x, y, HEAD, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.fill();

  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const edge = 0.9;
  ctx.beginPath();
  ctx.arc(x, y, HEAD, facing + edge, facing + TAU - edge);
  ctx.quadraticCurveTo(x + cos * HEAD * 0.5, y + sin * HEAD * 0.5, x + Math.cos(facing + edge) * HEAD, y + Math.sin(facing + edge) * HEAD);
  ctx.fillStyle = outfit === 'crew' ? BEANIE : outfit === 'guard' ? CAP : hair;
  ctx.fill();

  if (outfit === 'crew') {
    // The black eye mask across his face, eyes showing white through it.
    ctx.beginPath();
    ctx.arc(x, y, HEAD * 0.72, facing - 1.05, facing + 1.05);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.2;
    ctx.stroke();
  } else if (outfit === 'guard') {
    // The cap's peak, out over his face, and its badge.
    ctx.beginPath();
    ctx.ellipse(x + cos * HEAD * 0.75, y + sin * HEAD * 0.75, HEAD * 0.55, HEAD * 0.95, facing, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = CAP_PEAK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + cos * HEAD * 0.2, y + sin * HEAD * 0.2, 1.8, 0, TAU);
    ctx.fillStyle = '#f2c14a';
    ctx.fill();
  }

  ctx.fillStyle = outfit === 'crew' ? '#ffffff' : OUTLINE;
  for (const side of [-1, 1]) {
    if (outfit === 'guard') break;
    ctx.beginPath();
    ctx.arc(x + cos * HEAD * 0.7 - sin * side * 3, y + sin * HEAD * 0.7 + cos * side * 3, 1.25, 0, TAU);
    ctx.fill();
  }
  // Noon light on the crown, from the upper left.
  ctx.beginPath();
  ctx.arc(x, y, HEAD * 0.62, Math.PI * 1.05, Math.PI * 1.45);
  ctx.strokeStyle = CROWN_LIGHT;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** A shirt too dark to be told from its own outline gets a rim of its trim, so it still reads on a navy board. */
function dark(colour: string): boolean {
  const n = parseInt(colour.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 45;
}

/** The shadow under him. It lies on the ground, so a caller that sorts by depth lays it before anyone is drawn. */
export function drawFootballerShadow(ctx: CanvasRenderingContext2D, p: Footballer): void {
  const air = airOf(p);
  const flat = p.pose === 'dive' || p.pose === 'slide';
  // The higher he is, the further from his feet the shadow falls, and the smaller and paler it gets.
  const away = (p.pose === 'dive' ? 12 : 7) + air * 9;
  const size = 1 - 0.22 * air;
  ctx.fillStyle = rgba(C.shadow, (SHADOW_ALPHA + 0.05) * (1 - 0.35 * air));
  ctx.beginPath();
  ctx.ellipse(p.x + away * SUN_X, p.y + away * SUN_Y + 1, (flat ? 26 : 19) * size, (flat ? 13 : 16) * size, flat ? p.facing : 0.4, 0, TAU);
  ctx.fill();
}

/**
 * A footballer from above, radius 22: legs and boots on the ground, then shorts, arms, the shirt with its trim and
 * number, and the head, each lifted a little up the screen like everything else that stands on this pitch.
 */
export function drawFootballer(ctx: CanvasRenderingContext2D, p: Footballer): void {
  const { x, y, facing, kit, pose, t, num, outfit } = p;
  const keeper = kit === HOME_KEEPER || kit === AWAY_KEEPER;
  // Each man has his own looks and his own rhythm, so a team does not sway or stride as one.
  const who = (num ?? 0) * 3 + hashString(kit.shirt);
  const skin = SKIN[who % SKIN.length];
  const hair = HAIR[(who >>> 3) % HAIR.length];
  const r = rigFor(pose, t, (num ?? 0) * 1.9, airOf(p));
  // A keeper waits with his gloves out wide.
  if (keeper && pose === 'idle') r.hands = [[9, -22], [9, 22]];

  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  /** A spot in his own frame, on the screen, `lift` above the ground. */
  const at = (fx: number, fy: number, lift: number): Spot => [x + cos * fx - sin * fy, y + sin * fx + cos * fy - lift];

  if (p.shadow !== false) drawFootballerShadow(ctx, p);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pose === 'slide') {
    // Grass thrown up behind him.
    for (const [fx, fy] of [[-25, -9], [-28, 2], [-24, 12]]) line(ctx, at(fx, fy, 0), at(fx - 7, fy * 1.15, 0), THROWN_GRASS, 2.5);
  }

  const footLift = airOf(p) * 10;
  for (const i of [0, 1]) {
    const side = i === 0 ? -1 : 1;
    leg(ctx, at(r.hips, side * 7, r.lift * 0.5), at(r.feet[i][0], r.feet[i][1], footLift), facing, kit, skin);
  }

  const [sx, sy] = at(r.shorts, r.sway * 0.5, r.lift * 0.7);
  ctx.beginPath();
  ctx.ellipse(sx, sy, 9.5, 13, facing, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = kit.shorts;
  ctx.fill();

  const [tx, ty] = at(r.torso, r.sway, r.lift);
  const shoulders: [Spot, Spot] = [at(r.torso, r.sway - r.ry + 4, r.lift), at(r.torso, r.sway + r.ry - 4, r.lift)];
  // Which arms go up. One: the arm that stands clearest of the head. Two: left of the screen, then right.
  const up: number[] = [];
  if (r.raised === 1) up.push(shoulders[0][0] - shoulders[0][1] > shoulders[1][0] - shoulders[1][1] ? 0 : 1);
  if (r.raised === 2) up.push(0, 1);
  for (const i of [0, 1]) {
    if (!up.includes(i)) arm(ctx, shoulders[i], at(r.hands[i][0], r.hands[i][1], r.lift * 0.8), kit, skin, keeper, 3.8);
  }

  const turn = facing + r.twist;
  ctx.beginPath();
  ctx.ellipse(tx, ty, r.rx, r.ry, turn, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = kit.shirt;
  ctx.fill();
  if (dark(kit.shirt)) {
    ctx.beginPath();
    ctx.ellipse(tx, ty, r.rx - 0.7, r.ry - 0.7, turn, 0, TAU);
    ctx.strokeStyle = rgba(kit.trim, 0.55);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(tx - 3.5, ty - 5, 7, 4.5, -0.6, 0, TAU);
  ctx.fillStyle = SHIRT_LIGHT;
  ctx.fill();
  if (outfit === 'crew') {
    // The burglar's striped top: bands across the body.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(tx, ty, r.rx - 1, r.ry - 1, turn, 0, TAU);
    ctx.clip();
    ctx.translate(tx, ty);
    ctx.rotate(turn);
    ctx.fillStyle = kit.trim;
    for (let k = -r.rx + 3; k < r.rx; k += 6) ctx.fillRect(k, -r.ry, 2.6, r.ry * 2);
    ctx.restore();
  }
  // The stripes over both shoulders.
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 2.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(tx, ty, r.rx - 3.2, r.ry - 3.2, turn, side * (Math.PI / 2) - 0.45, side * (Math.PI / 2) + 0.45);
    ctx.stroke();
  }

  const [hx, hy] = at(r.head, r.sway * 1.25, r.lift + NECK);

  if (num !== undefined && !outfit) {
    // Looking down the screen, the back of the shirt is its far edge: the number comes in from it a little.
    const [nx, ny] = at(r.number + Math.max(0, sin) * 1.5, r.sway, r.lift);
    // Upright whichever way he faces, so it is never read upside down.
    ctx.font = num > 9 ? WIDE_NUMBER_FONT : NUMBER_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = kit.number;
    ctx.fillText(String(num), nx, ny + 0.5, 14);
  }

  head(ctx, hx, hy, facing, skin, hair, outfit);
  if (outfit === 'guard' && up.length === 0) {
    // His flashlight, held out in front in his right hand.
    const hand = at(r.hands[1][0], r.hands[1][1], r.lift * 0.8);
    const tip: Spot = [hand[0] + cos * 10, hand[1] + sin * 10];
    line(ctx, hand, tip, OUTLINE, 7);
    line(ctx, hand, tip, '#3b3f4c', 4.2);
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 3.2, 0, TAU);
    ctx.fillStyle = '#fff3a6';
    ctx.fill();
  }

  if (up.length > 0) {
    const wave = Math.sin(t * 9 + (num ?? 0));
    for (const i of up) {
      let hand: Spot;
      if (r.raised === 1) {
        // Out to the side its shoulder is on; sideways on, away from the head. It slides between the two as he turns.
        const dir = clamp((shoulders[i][0] - tx - cos * 8) / 6, -1, 1);
        hand = [tx + dir * 17 + wave * 4.5, ty - 33];
      } else {
        const other = shoulders[1 - i];
        const first = shoulders[i][0] < other[0] - 0.01 || (Math.abs(shoulders[i][0] - other[0]) <= 0.01 && shoulders[i][1] < other[1]);
        hand = [tx + (first ? -1 : 1) * (17 + wave * 2), ty - 31];
      }
      arm(ctx, shoulders[i], hand, kit, skin, keeper, 4.8);
    }
  }
  ctx.restore();
}
