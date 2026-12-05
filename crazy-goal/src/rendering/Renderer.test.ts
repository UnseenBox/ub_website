import { describe, expect, it, vi } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball } from '../ball/Ball';
import { ShotController } from '../ball/ShotController';
import { ChanceState, touchesFor } from '../core/Chance';
import type { Game } from '../core/Game';
import { GoalNet } from '../goal/GoalNet';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { Camera } from './Camera';
import { Renderer } from './Renderer';

/** What was drawn, in order. */
const drawn = vi.hoisted(() => {
  // Some painters load their pictures as soon as they are imported.
  vi.stubGlobal(
    'Image',
    class {
      src = '';
    },
  );
  return [] as string[];
});

// Only the order matters here: the painters are stand-ins.
vi.mock('./AimArt', () => ({
  drawAimBand: () => void drawn.push('band'),
  drawAimHandle: () => void drawn.push('handle'),
  drawAimOver: () => void drawn.push('arrow and power ring'),
  drawGuidePath: () => {},
  drawKickBadge: () => {},
  drawTutorialGhost: () => {},
}));
vi.mock('./MechanicArt', async (original) => ({
  ...(await original<typeof import('./MechanicArt')>()),
  paintMechanicShadows: () => {},
  drawMechanicGround: () => void drawn.push('ground'),
  drawMechanicSolid: () => void drawn.push('solid'),
}));
vi.mock('./AbilityArt');
vi.mock('./ArenaArt');
vi.mock('./BallArt');
vi.mock('./CoinArt');
vi.mock('./DemoArt');
vi.mock('./DuelArt');
vi.mock('./GoalArt');
vi.mock('./PitchArt');
vi.mock('./StadiumArt');

/** A canvas that takes any call and draws nothing. */
function canvas(): HTMLCanvasElement {
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (s, key: string) => s[key] ?? (() => {}),
    set: (s, key: string, value) => {
      s[key] = value;
      return true;
    },
  });
  return { width: 375, height: 812, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

/** One frame of an aim on a level, and what was drawn in it. */
function aimFrame(over: Partial<LevelDefinition>): string[] {
  const level = new Level({ id: 'layers', name: 'layers', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [{ type: 'keeper', speed: 160 }], stars: [1, 1], ...over });
  const camera = new Camera();
  camera.resize(375, 812, 1);
  const shot = new ShotController();
  shot.begin();
  shot.update(0, 40, 1 / 60);
  const none = (): null => null;
  const g = {
    level,
    ball: new Ball(level.def.ballStart.x, level.def.ballStart.y),
    chance: new ChanceState(touchesFor(level.def)),
    state: 'aiming',
    aimedMate: -1,
    shot,
    time: { elapsed: 0 },
    aimDraw: { x: 0, y: 0 },
    duelLook: null,
    shownBoost: null,
    juice: { combo: 0, comboColor: () => '#ffffff', speedLines: 0, edgeGlow: 0, alarm: 0, cinematic: 0, flashAlpha: 0, reduced: false },
    goalFlash: 0,
    lastPath: { count: 0 },
    coinVisible: false,
    record: { coin: false },
    trail: {},
    net: new GoalNet(level.goal),
    skin: { patch: '#000000', base: '#ffffff', texture: null },
    particles: { draw: () => {} },
    preview: {},
    kickBadge: none,
    guideGhost: none,
    smoke: 0,
    popups: { draw: () => {} },
    debug: { enabled: false },
    hud: { draw: () => {} },
  } as unknown as Game;
  vi.stubGlobal('document', { createElement: canvas });
  const renderer = new Renderer(canvas(), camera);
  drawn.length = 0;
  renderer.render(g);
  vi.unstubAllGlobals();
  return [...drawn];
}

describe('the aim over the players', () => {
  it('draws the handle, the arrow and the power ring over every player of a chance, and the band under them', () => {
    const order = aimFrame({ tier: 1 });
    const lastPlayer = order.lastIndexOf('solid');
    expect(order.filter((x) => x === 'solid').length).toBeGreaterThan(0);
    expect(order.indexOf('band')).toBeLessThan(order.indexOf('solid'));
    expect(order.filter((x) => x === 'handle')).toHaveLength(1);
    expect(order.indexOf('handle')).toBeGreaterThan(lastPlayer);
    expect(order.indexOf('arrow and power ring')).toBeGreaterThan(order.indexOf('handle'));
  });

  it('leaves a level without a tier as it was: band and handle on the ground, under what stands on it', () => {
    const order = aimFrame({});
    expect(order.filter((x) => x === 'handle')).toHaveLength(1);
    expect(order.indexOf('handle')).toBe(order.indexOf('band') + 1);
    expect(order.indexOf('handle')).toBeLessThan(order.indexOf('solid'));
    expect(order.indexOf('arrow and power ring')).toBeGreaterThan(order.lastIndexOf('solid'));
  });
});
