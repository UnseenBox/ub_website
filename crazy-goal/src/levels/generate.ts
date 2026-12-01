import { OPPONENTS, type ClubId } from '../../data/clubs';
import { chance, mate, rival, wallOf, zone } from '../../data/levels/chance';
import { m, PITCH } from '../../data/levels/pitch';
import type { RivalAct } from '../mechanics/Rival';
import type { BonusId } from '../scoring/Bonus';
import { LONG_BALL } from '../scoring/passRules';
import { layoutProblems } from './layout';
import type { LevelDefinition, MechanicDef, Stage, Tier } from './LevelDefinition';

/**
 * Chances built from a number: the same seed always gives the same pitch, players, task and club. The modes that
 * never run out (GOAL RUSH, MATCHDAY) play seeds the sweep has proved winnable (data/levels/rushPool.ts).
 */

export type Difficulty = 1 | 2 | 3;
export type Template = 'one-on-one' | 'wall' | 'switch' | 'through' | 'crowded' | 'crazy';

/** mulberry32: a small, fast run of numbers from 0 up to 1, fixed by its seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES: Readonly<Record<Template, string>> = {
  'one-on-one': 'ONE ON ONE',
  wall: 'THE WALL',
  switch: 'SWITCH PLAY',
  through: 'THROUGH BALL',
  crowded: 'CROWDED BOX',
  crazy: 'CRAZY GROUND',
};
const TEMPLATES = Object.keys(NAMES) as readonly Template[];

interface Setup {
  tier: Tier;
  rivals: readonly [number, number];
  mates: readonly [number, number];
  keeper: number;
  acts: readonly RivalAct[];
}

const SETUP: Readonly<Record<Difficulty, Setup>> = {
  1: { tier: 1, rivals: [1, 2], mates: [0, 1], keeper: 150, acts: ['stand', 'stand', 'patrol'] },
  2: { tier: 2, rivals: [3, 4], mates: [1, 2], keeper: 180, acts: ['stand', 'stand', 'patrol', 'press', 'jump'] },
  3: { tier: 2, rivals: [4, 6], mates: [2, 3], keeper: 210, acts: ['stand', 'patrol', 'press', 'jump', 'slide'] },
};

/** Tries at standing the players apart before giving up on a seed. */
const ATTEMPTS = 300;

/** How far out from the goal line the ball may start, in metres, by pitch tier. */
const DEPTH: Readonly<Record<Tier, readonly [number, number]>> = { 1: [12, 19], 2: [20, 29], 3: [24, 34], 4: [26, 38], 5: [28, 42] };

/** What a career stage asks of the generator: its pitch tier, keeper, clubs and stage. Nothing given: the GOAL RUSH chance. */
export interface GenerateOptions {
  tier?: Tier;
  keeper?: number;
  opponents?: readonly ClubId[];
  stage?: Stage;
}

export function generateChance(seed: number, difficulty: Difficulty, opts: GenerateOptions = {}): LevelDefinition {
  const random = rng(seed);
  const setup = SETUP[difficulty];
  const tier = opts.tier ?? setup.tier;
  const int = (a: number, b: number): number => a + Math.floor(random() * (b - a + 1));
  /** A distance in metres, to the quarter metre. */
  const between = (a: number, b: number): number => Math.round((a + random() * (b - a)) * 4) / 4;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];

  const template = pick(TEMPLATES);
  const club = pick(opts.opponents ?? OPPONENTS);
  /** Half the pitch's width, in metres. */
  const half = PITCH[tier].w / 80;
  const wide = (): number => between(-(half - 3), half - 3);

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const switching = template === 'switch';
    const bx = switching ? pick([-1, 1]) * between(3, half - 3) : wide();
    const by = between(...DEPTH[tier]);
    /** The flank away from the ball. */
    const open = bx >= 0 ? -1 : 1;

    const needsMate = switching || template === 'through';
    const mateCount = Math.max(needsMate ? 1 : 0, int(...(setup.mates as [number, number])));
    const rivalCount = int(...(setup.rivals as [number, number]));

    const mates: MechanicDef[] = [];
    for (let i = 0; i < mateCount; i++) {
      if (i === 0 && template === 'through') mates.push(mate(m(open * between(4, half - 2), between(by - 8, by - 4)), { to: m(between(-3, 3), between(6, 10)), speed: int(26, 32) * 10 }));
      else if (i === 0 && switching) mates.push(mate(m(open * between(5, half - 2), between(6, by - 4))));
      else mates.push(mate(m(between(-(half - 2), half - 2), between(5, by - 3))));
    }

    const defender = (x: number, y: number): MechanicDef => {
      const act = pick(setup.acts);
      if (act === 'patrol') {
        const reach = between(3, 6);
        return rival(m(x, y), 'patrol', { to: m(x > 0 ? x - reach : x + reach, y), speed: int(14, 22) * 10 });
      }
      if (act === 'press') return rival(m(x, y), 'press', { step: int(1, 2) * 40 });
      return rival(m(x, y), act === 'stand' ? undefined : act);
    };
    const rivals: MechanicDef[] = [];
    if (template === 'wall') {
      const along = between(0.5, 0.75);
      rivals.push(...wallOf(m(bx * along, by * along), Math.min(3, rivalCount), difficulty > 1 ? pick<RivalAct | undefined>([undefined, 'jump']) : undefined));
    }
    while (rivals.length < rivalCount) {
      if (template === 'one-on-one') {
        const along = between(0.25, 0.75);
        rivals.push(defender(bx * along + between(-3, 3), by * along));
      } else if (switching) rivals.push(defender(-open * between(0, 6), between(5, by - 2)));
      else if (template === 'through') rivals.push(defender(wide(), by - between(4, 7)));
      else if (template === 'crowded') rivals.push(defender(between(-6, 6), between(4, 12)));
      else rivals.push(defender(wide(), between(4, by - 3)));
    }

    const extras: MechanicDef[] = [];
    if (template === 'crazy') {
      const x = between(-4, 4);
      const y = between(7, by - 4);
      const ground = pick(['water', 'ice', 'mud'] as const);
      extras.push(ground === 'mud' ? zone('sand', x - 3, y - 1.5, x + 3, y + 1.5, 'mud') : zone(ground, x - 3, y - 1.5, x + 3, y + 1.5));
    }

    const ball = m(bx, by);
    const tasks: BonusId[] = ['rocket', 'bend-in', 'post', 'solo', 'clean', 'air-shot', 'lob-keeper', 'off-rival'];
    if (mates.length > 0) tasks.push('every-mate', 'bank-pass');
    if (mates.some((p) => p.type === 'mate' && Math.hypot(p.x - ball.x, p.y - ball.y) >= LONG_BALL)) tasks.push('long-ball');
    if (mates.some((p) => p.type === 'mate' && p.run)) tasks.push('through-ball');

    const def = chance({
      id: opts.stage ? `stage-${opts.stage}-${seed}` : `rush-${difficulty}-${seed}`,
      name: NAMES[template],
      hint: '',
      tier,
      stage: opts.stage,
      ball,
      target: 0,
      task: pick(tasks),
      rival: club,
      mates,
      rivals,
      extras,
      keeper: { speed: opts.keeper ?? setup.keeper },
    });
    if (layoutProblems(def).length === 0) return def;
  }
  throw new Error(`no layout for rush seed ${seed} at difficulty ${difficulty}`);
}
