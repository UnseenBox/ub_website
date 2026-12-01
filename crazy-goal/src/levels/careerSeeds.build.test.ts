import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stageDef } from '../../data/career';
import { chanceProblems, honestTarget, searchFor } from './chanceSuite';
import { sweepChance } from './chanceSweep';
import { generateChance } from './generate';
import { RUSH_SWEEP } from './rushPool.fixture';

/**
 * Not a test: finds the seeds of the career stages 3 to 5 that pass every rule of a chance. Each stage writes its own
 * file, `.shots/careerseeds-<stage>.json`, so the three can run side by side, and `node tools/careerseeds.mjs` writes
 * data/levels/careerSeeds.ts from them. Run it after changing the generator, the physics or the sweep:
 *   CAREER_SEEDS=build CAREER_STAGE=3 npx vitest run src/levels/careerSeeds.build.test.ts
 * More workers can search one stage at once from other seeds (CAREER_FROM=200); each writes its own file.
 */
const PER_STAGE = 9;
const TRIED_AT_MOST = 600;
const KEEPER: Readonly<Record<3 | 4 | 5, number>> = { 3: 210, 4: 220, 5: 230 };
const ALL_STAGES = [3, 4, 5] as const;
const ONLY: readonly (3 | 4 | 5)[] = process.env.CAREER_STAGE ? ALL_STAGES.filter((s) => s === Number(process.env.CAREER_STAGE)) : ALL_STAGES;

/** The first seed this worker tries. */
const FROM = Number(process.env.CAREER_FROM ?? 1);

describe.skipIf(process.env.CAREER_SEEDS !== 'build')('the career seeds build', { timeout: 14_400_000 }, () => {
  for (const stage of ONLY) {
    it(`stage ${stage}: finds nine proved seeds and writes them down`, () => {
      const picks: { seed: number; target: number }[] = [];
      for (let seed = FROM; seed < FROM + TRIED_AT_MOST && picks.length < PER_STAGE; seed++) {
        const def = generateChance(seed, 3, { tier: stage, keeper: KEEPER[stage], opponents: stageDef(stage).rivals, stage });
        // A cheap screen first: most seeds fail it, and it is what the GOAL RUSH pool used.
        if (sweepChance(def, RUSH_SWEEP).length < 2) continue;
        const routes = sweepChance(def, searchFor(def));
        if (chanceProblems(def, routes).length > 0) continue;
        picks.push({ seed, target: honestTarget(routes.map((r) => r.score)) });
        process.stdout.write(`stage ${stage}: ${picks.length} of ${PER_STAGE} (seed ${seed})\n`);
        writeFileSync(`.shots/careerseeds-${stage}${FROM > 1 ? `-${FROM}` : ''}.json`, JSON.stringify(picks));
      }
      expect(picks, `stage ${stage}`).toHaveLength(PER_STAGE);
    });
  }
});
