import { describe, expect, it, vi } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { ChanceState } from '../core/Chance';
import type { Game } from '../core/Game';
import type { GameState } from '../core/GameState';
import { Camera } from '../rendering/Camera';
import { C } from '../rendering/Palette';
import { BOOT_SPENT, Hud } from './HUD';

// The HUD loads its pictures and asks about the pointer as soon as it is imported.
vi.hoisted(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal(
    'Image',
    class {
      src = '';
    },
  );
});

const pads = (h: number): { top: number; bottom: number } => ({ top: Math.max(100, h * 0.15), bottom: Math.max(158, h * 0.24) });

function camera(width: number, height: number): Camera {
  const cam = new Camera();
  const frame = { cx: 800, cy: 640, w: 870, h: 1120 };
  cam.setFrames({ ...frame, w: 1320, h: 1150 }, frame, pads);
  cam.resize(width, height, 1);
  return cam;
}

/** A chance with `kicks` of its `touches` struck. */
function chanceAt(touches: number, kicks: number): ChanceState {
  const chance = new ChanceState(touches);
  for (let i = 0; i < kicks; i++) chance.kicked();
  return chance;
}

/** As much of a game as the HUD reads on an ordinary frame with no targets, tips or cards. */
function game(chance: ChanceState, state: GameState = 'ready', cam = camera(375, 812)): Game {
  return {
    camera: cam,
    level: { index: -1, def: { ...pitchOf(1), ballStart: m(0, 12) } },
    chance,
    state,
    shotRule: 'free',
    // A finger on the glass: no keyboard card.
    input: { pointer: { touch: true } },
    duelScore: null,
    tip: null,
    rush: null,
    matchday: null,
    banner: null,
    celebration: { active: false },
    juice: { combo: 0 },
    paused: false,
    missKind: 'miss',
    stateT: 0,
    duel: { active: false },
  } as unknown as Game;
}

interface Boot {
  lit: boolean;
  /** Where it was drawn, in world units. */
  x: number;
  y: number;
}

/** The boots a frame of the HUD draws, in order. */
function boots(g: Game): Boot[] {
  const out: Boot[] = [];
  const state: Record<string, unknown> = {};
  /** The shift and scale in force, and those saved under it: nothing here turns the picture. */
  let at = { x: 0, y: 0, k: 1 };
  const saved: (typeof at)[] = [];
  let x = 0;
  let y = 0;
  const own: Record<string, (...a: number[]) => unknown> = {
    save: () => void saved.push({ ...at }),
    restore: () => void (at = saved.pop() ?? at),
    translate: (dx, dy) => void (at = { ...at, x: at.x + dx * at.k, y: at.y + dy * at.k }),
    scale: (k) => void (at = { ...at, k: at.k * k }),
    moveTo: (mx, my) => {
      x = at.x + mx * at.k;
      y = at.y + my * at.k;
    },
    fill: () => {
      const colour = state.fillStyle;
      if (colour === C.sun || colour === BOOT_SPENT) out.push({ lit: colour === C.sun, x, y });
    },
    measureText: () => ({ width: 40 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
  };
  const ctx = new Proxy(state, {
    get: (s, key: string) => own[key] ?? s[key] ?? (() => {}),
    set: (s, key: string, value) => {
      s[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  new Hud().draw(ctx, g);
  return out;
}

const lit = (g: Game): boolean[] => boots(g).map((b) => b.lit);

describe('the touches row', () => {
  it('shows one boot for each touch of the chance, lit while it is still to come', () => {
    expect(lit(game(chanceAt(3, 0)))).toEqual([true, true, true]);
    expect(lit(game(chanceAt(3, 1), 'flight'))).toEqual([true, true, false]);
    expect(lit(game(chanceAt(3, 2), 'received'))).toEqual([true, false, false]);
    expect(lit(game(chanceAt(2, 2), 'missed'))).toEqual([false, false]);
    expect(lit(game(chanceAt(5, 1), 'aiming'))).toEqual([true, true, true, true, false]);
  });

  it('is not there on a chance of one touch, which every level without a tier and every duel is', () => {
    for (const state of ['ready', 'aiming', 'flight', 'missed'] as const) expect(boots(game(new ChanceState(1), state))).toEqual([]);
  });

  it('stays away from the menu, the goal card and a replay', () => {
    for (const state of ['menu', 'goal', 'replay'] as const) expect(boots(game(chanceAt(3, 1), state))).toEqual([]);
  });

  it.each([
    [375, 812],
    [360, 640],
    [812, 375],
    [1366, 768],
  ])('sits in a bottom corner of the room, clear of the controls, at %ix%i', (w, h) => {
    const cam = camera(w, h);
    const found = boots(game(chanceAt(5, 0), 'ready', cam));
    expect(found).toHaveLength(5);
    const { visible, scale } = cam;
    // In CSS pixels from the left and the bottom of the window.
    const left = found.map((b) => (b.x - visible.x) * scale);
    const up = found.map((b) => (visible.y + visible.h - b.y) * scale);
    expect(new Set(up).size).toBe(1);
    if (w < h) {
      // A phone: bottom left, above the dock, and short of the row of abilities that starts near the middle.
      expect(Math.min(...left)).toBeGreaterThan(0);
      expect(Math.max(...left)).toBeLessThan(w / 2 - 80);
      expect(up[0]).toBeGreaterThan(pads(h).bottom);
      expect(up[0]).toBeLessThan(pads(h).bottom + 50);
    } else {
      // A wide screen: bottom right, left of the pause button.
      expect(Math.min(...left)).toBeGreaterThan(w / 2);
      expect(Math.max(...left)).toBeLessThan(w - 68);
      expect(up[0]).toBeGreaterThan(0);
      expect(up[0]).toBeLessThan(60);
    }
    // At least 14 CSS pixels from one boot to the next, so that each stays readable on any screen.
    for (let i = 1; i < left.length; i++) expect(Math.abs(left[i] - left[i - 1])).toBeGreaterThanOrEqual(14);
  });
});

describe('the left column on a following camera', () => {
  it('stays on the screen, under the coins, however far down the pitch the view is', () => {
    const pitch = pitchOf(2);
    const { arena } = pitch;
    const cam = new Camera();
    cam.setFollow({ bounds: { x: arena.x - 140, y: arena.y - 260, w: arena.w + 280, h: arena.h + 400 }, portrait: { w: 880, h: 1150 }, landscape: { w: 1500, h: 1150 } });
    cam.resize(1366, 768, 1);
    cam.focus(800, arena.y + arena.h);
    cam.snap();
    const g = { ...game(new ChanceState(1), 'ready', cam), level: { index: -1, mates: [], def: { ...pitch, ballStart: m(0, 20) } } } as unknown as Game;
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (s, key: string) => s[key] ?? (key === 'measureText' ? () => ({ width: 40 }) : () => ({ addColorStop: () => {} })),
      set: (s, key: string, value) => {
        s[key] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    const hud = new Hud();
    hud.draw(ctx, g);
    expect((hud.column.x - cam.visible.x) * cam.scale).toBeGreaterThanOrEqual(10);
    expect((hud.column.y - cam.visible.y) * cam.scale).toBeGreaterThanOrEqual(56);
    expect((hud.column.y - cam.visible.y) * cam.scale).toBeLessThan(140);
  });
});
