// Development only: writes data/levels/careerSeeds.ts from the per-stage files the seed build leaves in .shots/.
//   node tools/careerseeds.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SHOTS } from './shots/driver.mjs';

const blocks = [];
for (const stage of [3, 4, 5]) {
  // Every worker's file for the stage: nine chances and the boss are taken from the lowest seeds found.
  const files = readdirSync(SHOTS).filter((f) => new RegExp(`^careerseeds-${stage}(-\\d+)?\\.json$`).test(f));
  const found = new Map(files.flatMap((f) => JSON.parse(readFileSync(join(SHOTS, f), 'utf8'))).map((p) => [p.seed, p]));
  const picks = [...found.values()].sort((a, b) => a.seed - b.seed).slice(0, 10);
  if (picks.length !== 10) throw new Error(`Stage ${stage} has ${picks.length} of 10 seeds: run the build for it`);
  blocks.push(`  ${stage}: [\n${picks.map((p) => `    { seed: ${p.seed}, target: ${p.target} },`).join('\n')}\n  ],`);
}
writeFileSync(
  join(ROOT, 'data', 'levels', 'careerSeeds.ts'),
  [
    '/** Seeds the sweep has proved for the career stages 3 to 5, with the target of each. Written by tools/careerseeds.mjs',
    ' * from the build in src/levels/careerSeeds.build.test.ts; do not edit by hand. */',
    'export const CAREER_SEEDS: Readonly<Record<3 | 4 | 5, readonly { seed: number; target: number }[]>> = {',
    ...blocks,
    '};',
    '',
  ].join('\n'),
);
console.log('wrote data/levels/careerSeeds.ts');
