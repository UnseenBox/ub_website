import { describe, expect, it } from 'vitest';
import { layoutProblems, passSpotProblems, percentile } from './chanceRules';
import { playChance, sweepChance, type ChanceRoute, type SweepOptions } from './chanceSweep';
import type { LevelDefinition } from './LevelDefinition';

/** The checks of one chance, for the *.validate.test.ts files (one per world, so they run side by side). */

const SEARCH: SweepOptions = { stepDeg: 4, powers: [0.3, 0.45, 0.6, 0.8, 1], airPowers: [0.08, 0.16, 0.25, 0.35, 0.5], maxRoutes: 160, keepPerMate: 4 };

/** Waits tried when something on the pitch moves on its own. */
const WAITS: SweepOptions = { ...SEARCH, delays: [0, 0.8, 1.6] };

/** The search every chance is checked with (the validators and the career seeds use it). */
export const CHANCE_SEARCH: SweepOptions = SEARCH;

/** The search for one chance: waits when something moves, and the ability it teaches on its first kick. */
export function searchFor(def: LevelDefinition): SweepOptions {
  const boost = def.guide?.boost;
  return { ...(moves(def) ? WAITS : SEARCH), ...(boost ? { boost } : {}) };
}

/** The second star's score: the thirtieth percentile up to the sixtieth, in hundreds, and never above the best route. */
export function honestTarget(scores: readonly number[]): number {
  const best = Math.max(...scores);
  const p30 = percentile(scores, 0.3);
  const p60 = percentile(scores, 0.6);
  return Math.min(best, Math.max(p30, Math.round(p60 / 100) * 100));
}

/** Every rule a chance must keep, as messages: no route, one way only, its task never met, bad spots, kicks in a body. */
export function chanceProblems(def: LevelDefinition, routes: readonly ChanceRoute[]): string[] {
  const problems: string[] = [];
  if (routes.length === 0) problems.push('no route wins it');
  else if (new Set(routes.map(signature)).size < 2) problems.push('only one way to win it');
  if (def.task && !routes.some((r) => r.tasks.includes(def.task!))) problems.push(`its task ${def.task} is never met`);
  problems.push(...layoutProblems(def));
  problems.push(...passSpotProblems(def, routes));
  return problems;
}

const moves = (def: LevelDefinition): boolean => def.mechanics.some((m) => (m.type === 'rival' && m.act === 'patrol') || m.type === 'scooter' || m.type === 'spinner' || m.type === 'cat' || m.type === 'laser');

/** What the player must choose differently for two routes to count as two: who gets it first, and how it is struck. */
const signature = (r: ChanceRoute): string => `${r.receivers[0] ?? 'goal'}|${r.legs[0].kick.air ? 'air' : 'ground'}|${r.legs[0].kick.bend}`;

export function describeChance(def: LevelDefinition): void {
  describe(`${def.id} ${def.name}`, () => {
    let found: ChanceRoute[] | null = null;
    const routes = (): ChanceRoute[] => (found ??= sweepChance(def, searchFor(def)));

    it('stands every player where he should', () => {
      expect(layoutProblems(def)).toEqual([]);
    });

    it('can be won, more than one way', { timeout: 600000 }, () => {
      expect(routes().length).toBeGreaterThan(0);
      expect(new Set(routes().map(signature)).size).toBeGreaterThanOrEqual(2);
    });

    it('can meet its task', { timeout: 600000 }, () => {
      if (def.task) expect(routes().some((r) => r.tasks.includes(def.task!))).toBe(true);
    });

    it('asks an honest score for its second star', { timeout: 600000 }, () => {
      const scores = routes().map((r) => r.score);
      const best = Math.max(...scores);
      const p30 = percentile(scores, 0.3);
      if (process.env.CHANCE_TABLE) {
        const p60 = percentile(scores, 0.6);
        console.log(`${def.id} ${def.name}: routes ${scores.length}, best ${best}, p30 ${p30}, p60 ${p60}, suggest ${Math.round(p60 / 100) * 100}`);
        console.log(`  tasks met: ${[...new Set(routes().flatMap((r) => r.tasks))].join(', ')}`);
        const sample = routes().find((r) => !def.task || r.tasks.includes(def.task)) ?? routes()[0];
        console.log(`  sample: ${JSON.stringify(sample.legs)}`);
      }
      expect(def.stars[0]).toBeLessThanOrEqual(best);
      expect(def.stars[0]).toBeGreaterThanOrEqual(p30);
    });

    it('never starts a kick inside a player', { timeout: 600000 }, () => {
      expect(passSpotProblems(def, routes())).toEqual([]);
    });

    if (def.guide?.move === 'pass') {
      it('cannot be won with a straight shot, without a pass', { timeout: 600000 }, () => {
        for (const power of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 1])
          for (let angle = -180; angle < 180; angle += 3) {
            // A bank off the boards is allowed: that is the crazy way round.
            const first = playChance(def, [{ angle, power, kick: { air: false, bend: 0 } }]).outcomes[0];
            expect(first.kind === 'goal' && first.result.bounces === 0, `${angle} at ${power}`).toBe(false);
          }
      });
    }
  });
}
