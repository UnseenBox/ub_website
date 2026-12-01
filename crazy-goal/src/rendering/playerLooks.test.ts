import { describe, expect, it } from 'vitest';
import { AWAY_KEEPER, CLUBS } from '../../data/clubs';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball } from '../ball/Ball';
import { ChanceState, touchesFor } from '../core/Chance';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import type { Mechanic } from '../mechanics/Mechanic';
import { FIXED_DT } from '../physics/PhysicsWorld';
import { drawMechanicGround, drawMechanicSolid, paintMechanicShadows, solidsByDepth, type Solid } from './MechanicArt';
import { footballerFor, HOLD_GAP, type PitchScene } from './playerLooks';

function def(over: Partial<LevelDefinition> = {}): LevelDefinition {
  return {
    id: 'looks',
    name: 'looks',
    hint: '',
    ...pitchOf(1),
    ballStart: m(0, 12),
    walls: [],
    mechanics: [
      { type: 'mate', ...m(4, 8) },
      { type: 'mate', ...m(-4, 8), run: { ...m(-4, 4), speed: 200 } },
      { type: 'rival', ...m(1, 6), act: 'slide' },
      { type: 'rival', ...m(-1, 6), act: 'jump' },
      { type: 'keeper', speed: 160 },
    ],
    stars: [1, 1],
    tier: 1,
    ...over,
  };
}

function scene(over: Partial<LevelDefinition> = {}): PitchScene {
  const level = new Level(def(over));
  // A chance waiting for its first kick, with no aim line out.
  return { level, ball: new Ball(level.def.ballStart.x, level.def.ballStart.y), chance: new ChanceState(touchesFor(level.def)), state: 'ready', aimed: -1 };
}

/** Puts the ball somewhere, as the renderer would see it. */
function put(s: PitchScene, x: number, y: number): void {
  s.ball.reset(x, y);
}

/** Looks at him frame after frame for a second, so everything that eases in has arrived. */
function settle(s: PitchScene, i: number, from = 0): ReturnType<typeof footballerFor> {
  let look = null;
  for (let k = 0; k <= 60; k++) look = footballerFor(s.level.mechanics[i], s, from + k / 60);
  return look;
}

const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

describe('footballerFor', () => {
  it('dresses the mates in the KORA kit with their own numbers, the starter as number 10', () => {
    const s = scene();
    const looks = s.level.mates.map((x) => footballerFor(x, s, 0)!);
    expect(looks.map((l) => l.kit)).toEqual([CLUBS.kora.kit, CLUBS.kora.kit, CLUBS.kora.kit]);
    expect(looks[0].num).toBe(10);
    expect(new Set(looks.map((l) => l.num)).size).toBe(3);
  });

  it('dresses the rivals in the club of the level, DERB LIONS when it names none', () => {
    const s = scene();
    expect(s.level.rivals.map((r) => footballerFor(r, s, 0)!.kit)).toEqual([CLUBS['derb-lions'].kit, CLUBS['derb-lions'].kit]);
    expect(new Set(s.level.rivals.map((r) => footballerFor(r, s, 0)!.num)).size).toBe(2);
    const sharks = scene({ rival: 'port-sharks' });
    expect(footballerFor(sharks.level.rivals[0], sharks, 0)!.kit).toBe(CLUBS['port-sharks'].kit);
  });

  it('puts the keeper in the away kit, and leaves Mimi and everything else alone', () => {
    const s = scene();
    const keeper = footballerFor(s.level.keeper!, s, 0)!;
    expect(keeper.kit).toBe(AWAY_KEEPER);
    expect(keeper.num).toBe(1);
    const cat = scene({ mechanics: [{ type: 'cat', speed: 120 }, { type: 'tyre', ...m(2, 6) }] });
    for (const x of cat.level.mechanics.filter((x) => !cat.level.mates.includes(x as never))) expect(footballerFor(x, cat, 0)).toBeNull();
  });

  it('poses a mate running, calling while he can receive the next kick, otherwise idle', () => {
    const s = scene();
    const mate = s.level.mates[1];
    const pose = (): string => footballerFor(mate, s, 0)!.pose;
    // Waiting for the first kick: he calls, though the game has not opened him yet.
    expect(mate.enabled).toBe(false);
    expect(pose()).toBe('call');
    // The man on the ball does not.
    expect(footballerFor(s.level.mates[0], s, 0)!.pose).toBe('idle');
    mate.running = true;
    expect(pose()).toBe('run');
    mate.running = false;
    s.state = 'received';
    mate.enabled = true;
    expect(pose()).toBe('idle');
  });

  it('has nobody calling when only one touch is left', () => {
    const s = scene({ touches: 1 });
    for (const mate of s.level.mates) {
      mate.enabled = true;
      expect(footballerFor(mate, s, 0)!.pose).toBe('idle');
    }
  });

  it('poses a rival as he acts', () => {
    const s = scene();
    const rival = s.level.rivals[0];
    for (const anim of ['idle', 'run', 'jump', 'slide'] as const) {
      rival.anim = anim;
      expect(footballerFor(rival, s, 0)!.pose).toBe(anim);
    }
  });

  it('poses the keeper diving only while he dives', () => {
    const s = scene();
    const keeper = s.level.keeper!;
    expect(footballerFor(keeper, s, 0)!.pose).toBe('idle');
    keeper.dive = 0.6;
    keeper.lean = 0.9;
    expect(footballerFor(keeper, s, 0.1)!.pose).toBe('dive');
    keeper.dive = 0;
    expect(footballerFor(keeper, s, 0.2)!.pose).toBe('idle');
  });

  it('dives to one side and stays on it, however his lean changes on the way', () => {
    const s = scene();
    const keeper = s.level.keeper!;
    for (const side of [-1, 1]) {
      keeper.dive = 0;
      footballerFor(keeper, s, side + 5);
      keeper.dive = 1;
      keeper.lean = side * 0.8;
      const first = footballerFor(keeper, s, side + 5.02)!.facing;
      expect(Math.sign(Math.cos(first))).toBe(side);
      keeper.lean = -side * 0.8;
      keeper.dive = 0.5;
      expect(footballerFor(keeper, s, side + 5.1)!.facing).toBe(first);
    }
  });

  it('dives to where the ball will cross him, not the way he was still drifting as it started', () => {
    const s = scene();
    const keeper = s.level.keeper!;
    const k = keeper.body;
    for (const side of [-1, 1]) {
      // The ball starts level with him and is struck across to one side.
      put(s, k.x, k.y + 140);
      s.ball.body.vx = side * 400;
      s.ball.body.vy = -900;
      keeper.dive = 1;
      keeper.lean = -side * 0.8;
      // Still going the wrong way: he is not down yet.
      expect(footballerFor(keeper, s, side + 5)!.pose).toBe('idle');
      keeper.lean = side * 0.8;
      const look = footballerFor(keeper, s, side + 5.02)!;
      expect(look.pose).toBe('dive');
      expect(Math.sign(Math.cos(look.facing))).toBe(side);
      keeper.dive = 0;
      footballerFor(keeper, s, side + 5.04);
    }
  });

  it('stays on his feet for a shot straight at him, with no more than the drift he had left', () => {
    const s = scene();
    const keeper = s.level.keeper!;
    put(s, keeper.body.x, keeper.body.y + 140);
    s.ball.body.vy = -900;
    keeper.dive = 1;
    // Between shots he paces at up to 0.3 of his speed.
    for (const [i, lean] of [0.3, 0.1, 0, -0.3, 0].entries()) {
      keeper.lean = lean;
      expect(footballerFor(keeper, s, i / 60)!.pose).toBe('idle');
    }
  });

  it('stays down for the rest of a dive once he has set off, though he stops where the ball is', () => {
    const s = scene();
    const keeper = s.level.keeper!;
    keeper.dive = 1;
    keeper.lean = 0.9;
    expect(footballerFor(keeper, s, 0)!.pose).toBe('dive');
    keeper.dive = 0.4;
    keeper.lean = 0;
    expect(footballerFor(keeper, s, 0.1)!.pose).toBe('dive');
    keeper.dive = 0;
    expect(footballerFor(keeper, s, 0.2)!.pose).toBe('idle');
    // The next dive starts from his feet again.
    keeper.dive = 1;
    expect(footballerFor(keeper, s, 0.3)!.pose).toBe('idle');
  });

  it.each([160, 260])('on his own legs (speed %i) stays up for a shot at him and goes down for one beside him', (speed) => {
    for (const [offset, goesDown] of [[0, false], [90, true], [-90, true]] as const) {
      const s = scene({ mechanics: [{ type: 'keeper', speed }] });
      const keeper = s.level.keeper!;
      put(s, keeper.body.x + offset, keeper.body.y + 400);
      const ball = s.ball.body;
      ball.vy = -900;
      let dived = false;
      let down = false;
      for (let t = FIXED_DT; ball.y > keeper.body.y; t += FIXED_DT) {
        keeper.move(FIXED_DT, ball, true, null);
        ball.y += ball.vy * FIXED_DT;
        dived ||= keeper.dive > 0;
        down ||= footballerFor(keeper, s, t)!.pose === 'dive';
      }
      expect(dived).toBe(true);
      expect(down).toBe(goesDown);
    }
  });

  it('keeps a slider facing the way he went down, though he goes on watching the ball', () => {
    const s = scene();
    const rival = s.level.rivals[0];
    rival.anim = 'slide';
    rival.facing = 0.4;
    expect(footballerFor(rival, s, 0)!.facing).toBeCloseTo(0.4);
    rival.facing = -2;
    expect(footballerFor(rival, s, 0.2)!.facing).toBeCloseTo(0.4);
  });

  it('lifts a jumper off the ground smoothly and sets him down again', () => {
    const s = scene();
    const rival = s.level.rivals[1];
    footballerFor(rival, s, 0);
    rival.anim = 'jump';
    const rising = footballerFor(rival, s, 1 / 60)!.air!;
    expect(rising).toBeGreaterThan(0);
    expect(rising).toBeLessThan(1);
    let t = 1 / 60;
    for (let k = 0; k < 30; k++) footballerFor(rival, s, (t += 1 / 60));
    expect(footballerFor(rival, s, t)!.air!).toBeGreaterThan(0.95);
    rival.anim = 'idle';
    const falling = footballerFor(rival, s, (t += 1 / 60))!.air!;
    expect(falling).toBeGreaterThan(0);
    for (let k = 0; k < 30; k++) footballerFor(rival, s, (t += 1 / 60));
    expect(footballerFor(rival, s, t)!.air!).toBeLessThan(0.05);
  });

  it('turns an idle mate to the ball and a running one to where he runs', () => {
    const s = scene();
    const mate = s.level.mates[1];
    put(s, mate.x - 300, mate.y);
    expect(Math.abs(angle(settle(s, s.level.mechanics.indexOf(mate))!.facing - Math.PI))).toBeLessThan(0.05);
    mate.running = true;
    let look = null;
    for (let k = 1; k <= 60; k++) {
      mate.x += 3;
      look = footballerFor(mate, s, 1 + k / 60);
    }
    expect(Math.abs(angle(look!.facing))).toBeLessThan(0.05);
  });

  it('never twitches: a second look in the same frame is the same look', () => {
    const s = scene();
    const mate = s.level.mates[1];
    footballerFor(mate, s, 0);
    put(s, mate.x + 200, mate.y + 90);
    const first = footballerFor(mate, s, 1 / 60);
    expect(footballerFor(mate, s, 1 / 60)).toEqual(first);
  });

  it('stands the man on the ball far enough behind it that he never covers it, without moving him', () => {
    const s = scene();
    const starter = s.level.mates[0];
    const home = { x: starter.x, y: starter.y };
    const look = settle(s, s.level.mechanics.indexOf(starter))!;
    expect(Math.hypot(look.x - s.ball.renderX, look.y - s.ball.renderY)).toBeCloseTo(HOLD_GAP, 0);
    // Behind the ball: further from the goal than where he really is.
    expect(look.y).toBeGreaterThan(starter.y);
    expect({ x: starter.x, y: starter.y }).toEqual(home);
    // Once the ball has gone he eases back to his own spot.
    put(s, 800, 300);
    const after = settle(s, s.level.mechanics.indexOf(starter), 1.1)!;
    expect(after.x).toBeCloseTo(starter.x, 0);
    expect(after.y).toBeCloseTo(starter.y, 0);
  });

  it('starts afresh after a reset instead of easing across the pitch', () => {
    const s = scene();
    const mate = s.level.mates[1];
    put(s, mate.x - 300, mate.y);
    settle(s, s.level.mechanics.indexOf(mate));
    mate.x += 200;
    const look = footballerFor(mate, s, 1.02)!;
    expect(look.x).toBe(mate.x);
    expect(Math.abs(angle(look.facing - Math.atan2(s.ball.renderY - mate.y, s.ball.renderX - mate.x)))).toBeLessThan(1e-6);
  });
});

/** How many player shadows a drawing routine lays. */
function shadowsLaid(draw: (ctx: CanvasRenderingContext2D) => void): number {
  const fills: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (s, key: string) => (key === 'fill' ? () => void fills.push(String(s.fillStyle)) : (s[key] ?? (() => {}))),
    set: (s, key: string, value) => {
      s[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  draw(ctx);
  return fills.filter((f) => f.startsWith('rgba(44,52,112')).length;
}

describe('solidsByDepth', () => {
  /**
   * A rival near the shooter listed first, something flat, a rival near the goal and a mate between them. The level
   * itself adds the starter, behind the ball, before its other mates.
   */
  function crowd(): Mechanic[] {
    const { level } = scene({
      mechanics: [
        { type: 'rival', ...m(1, 9) },
        { type: 'sand', ...m(0, 7), w: 80, h: 80 },
        { type: 'rival', ...m(-1, 3) },
        { type: 'mate', ...m(2, 6) },
      ],
    });
    return [...level.mechanics];
  }

  it('orders what stands up from the top of the screen down, so a nearer player is drawn over a farther one', () => {
    const [near, , far, starter, between] = crowd();
    expect(solidsByDepth([near, far, starter, between])).toEqual([far, between, near, starter]);
    // What lies flat is not among them.
    const all = crowd();
    expect(solidsByDepth(all)).toEqual([all[2], all[4], all[0], all[3]]);
  });

  it('follows them as they move, in the list it was given', () => {
    const list = crowd();
    const kept: Solid[] = [];
    expect(solidsByDepth(list, kept)).toBe(kept);
    list[2].sortY = list[3].sortY! + 1;
    expect(solidsByDepth(list, kept)).toEqual([list[4], list[0], list[3], list[2]]);
  });

  /** A level without teammates, so the list is exactly what is written here. */
  const props = (...mechanics: LevelDefinition['mechanics'][number][]): Mechanic[] => [...scene({ tier: undefined, mechanics }).level.mechanics];

  it('leaves everything that is not a player in the order of the level, as it has always been drawn', () => {
    // Listed nearest first, and drawn so: the farther tyre stays on top.
    const list = props({ type: 'tyre', ...m(0, 9) }, { type: 'tyre', ...m(0, 3) });
    expect(solidsByDepth(list)).toEqual(list);
  });

  it('puts a player over what stands farther up and under what stands nearer', () => {
    const [rival, far, near] = props({ type: 'rival', ...m(0, 6) }, { type: 'tyre', ...m(0, 3) }, { type: 'tyre', ...m(0, 9) });
    expect(solidsByDepth([rival, far, near])).toEqual([far, rival, near]);
  });
});

describe('player shadows', () => {
  it('are laid once for each player, on the ground and not again with his body', () => {
    const s = scene();
    // The starter, two mates, two rivals and the keeper.
    expect(s.level.mechanics.filter((x) => footballerFor(x, s, 0))).toHaveLength(6);
    for (const x of s.level.mechanics) {
      expect(shadowsLaid((ctx) => drawMechanicGround(ctx, x, 0, s))).toBe(1);
      expect(shadowsLaid((ctx) => drawMechanicSolid(ctx, x, 0, s))).toBe(0);
    }
  });

  it('are never painted into the cached static layer, since players move', () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_s, key: string) => () => void calls.push(key),
      set: () => true,
    }) as unknown as CanvasRenderingContext2D;
    paintMechanicShadows(ctx, scene().level.mechanics);
    expect(calls).toEqual([]);
  });
});
