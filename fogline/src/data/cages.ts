// Where the cages go in each campaign battle. A fixed pattern places them (one in the first
// wave, one or two in each later wave, more cats in later acts, sides alternating so the
// player looks around); the story's special cages are set here by name: the first cage of the
// game, the cat soldiers' gold cages and the extra cages of the rescue missions.

import type { MissionDef } from './missions';
import type { RecruitId } from './squad';
import type { CageDef, WaveDef } from './waves';

/** Each cat soldier's gold cage, by mission. */
export const GOLD_CAGES: Record<string, RecruitId> = {
  a1m3: 'dot', a1m6: 'mara', a2m1: 'brick', a2m3: 'diesel', a2m5: 'kestrel', a3m4: 'rook', a4m5: 'vesna',
};

/** Cats freed in a wave's cages. */
export function catsInWave(w: WaveDef): number {
  return (w.cages ?? []).reduce((n, c) => n + c.cats, 0);
}

function placed(seed: number, i: number, k: number, at: number, cats: number): CageDef {
  const z = 18 + ((i * 7 + k * 11 + seed * 5) % 18);
  const side = (seed + i + k) % 2 ? 1 : -1;
  const x = Math.round(side * (0.08 + 0.08 * ((i + k) % 3)) * z * 10) / 10;
  return { at, x, z, cats };
}

/** The cages of one campaign mission (`seed` is its place in the campaign). */
export function cagesFor(m: MissionDef, seed: number): WaveDef[] {
  const waves = m.waves.map((w, i): WaveDef => {
    const count = i === 0 ? 1 : 1 + (i % 2 === 1 && m.act >= 2 ? 1 : 0);
    const cages: CageDef[] = [];
    for (let k = 0; k < count; k++) {
      const cats = Math.min(5, 2 + Math.floor((m.act - 1) / 2) + ((i + k) % 2));
      cages.push(placed(seed, i, k, i === 0 && k === 0 ? 4 : 6 + 9 * k, cats));
    }
    // Snatchers come for the cages from the second battle on: one in an Act 1 battle's second
    // wave (and its last, from mission 5), one in each later battle's odd waves.
    const snatch = m.id !== 'a1m1' && i > 0 && (m.act === 1 ? i === 1 || (m.number >= 5 && i === m.waves.length - 1) : i % 2 === 1);
    const groups = snatch ? [...w.groups, { enemy: 'snatcher', count: m.act >= 3 && cages.length > 1 ? 2 : 1, delay: 8, interval: 9 }] : w.groups;
    return { ...w, cages, groups };
  });
  if (m.id === 'a1m1') waves[0].cages![0] = { at: 0, x: -3, z: 22, cats: 3 };
  const gold = GOLD_CAGES[m.id];
  if (gold) {
    const w = waves[Math.min(1, waves.length - 1)];
    w.cages = [...w.cages!, { at: 5, x: 4, z: 30, cats: 3, gold }];
  }
  if (m.objective.kind === 'rescue') {
    const need = Math.ceil(m.objective.cats * 1.3);
    let have = waves.reduce((n, w) => n + catsInWave(w), 0);
    for (let n = 0; have < need; n++) {
      const i = n % waves.length;
      const k = waves[i].cages!.length;
      waves[i].cages = [...waves[i].cages!, placed(seed + 3, i, k, 10 + 8 * k, 4)];
      have += 4;
    }
  }
  return waves;
}

/** One cage of three cats a wave, for the generated battles (Last Stand). */
export function plainCages(n: number): CageDef[] {
  return [placed(n, n, 0, 6, 3)];
}
