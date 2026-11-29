import { describe, expect, it } from 'vitest';
import { AWAY_KEEPER, CLUBS, HOME_KEEPER, type ClubId, type Kit } from '../../data/clubs';
import { STAGES, teamKit } from '../../data/career';
import { LEVELS } from '../../data/levels/matches';

/** The grass the players have to stand out from. */
const PITCH_GREEN = '#2E8B3A';
/** The least two colours must be apart, as a distance in RGB, to tell one team from another at a glance. */
const APART = 120;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

function distance(a: string, b: string): number {
  const [p, q] = [rgb(a), rgb(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** The WCAG contrast ratio between two colours, 1 (none) to 21 (black on white). */
function contrast(a: string, b: string): number {
  const light = (hex: string): number => {
    const [r, g, bl] = rgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const IDS = Object.keys(CLUBS) as ClubId[];
const RIVALS = IDS.filter((id) => id !== 'kora');
const KITS: [string, Kit][] = [...IDS.map((id): [string, Kit] => [id, CLUBS[id].kit]), ['home keeper', HOME_KEEPER], ['away keeper', AWAY_KEEPER]];

describe('club kits', () => {
  it('lists KORA, its ten opponents and the four national sides', () => {
    expect(IDS).toEqual([
      'kora',
      'derb-lions',
      'souk-stars',
      'medina-united',
      'port-sharks',
      'atlas-city',
      'riverside',
      'corniche',
      'oasis-rovers',
      'north-star',
      'desert-eagles',
      'red-falcons',
      'blue-waves',
      'sun-tigers',
      'night-wolves',
    ]);
  });

  it.each(STAGES)('stage $stage kit stands out from the grass, reads, and has a visible trim', (def) => {
    const kit = def.kit;
    expect(distance(kit.shirt, PITCH_GREEN)).toBeGreaterThanOrEqual(APART);
    expect(contrast(kit.number, kit.shirt)).toBeGreaterThanOrEqual(4.5);
    expect(distance(kit.trim, kit.shirt)).toBeGreaterThanOrEqual(80);
  });

  it('every chance\'s opponent stands apart from your team in that stage, and so does the away keeper', () => {
    for (const def of LEVELS) {
      const team = teamKit(def.stage);
      expect(distance(CLUBS[def.rival ?? 'derb-lions'].kit.shirt, team.shirt), def.id).toBeGreaterThanOrEqual(APART);
      expect(distance(AWAY_KEEPER.shirt, team.shirt), def.id).toBeGreaterThanOrEqual(APART);
    }
  });

  it.each(KITS)('%s is written in six-digit colours', (_name, kit) => {
    for (const colour of [kit.shirt, kit.trim, kit.shorts, kit.number]) expect(colour).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it.each(RIVALS)('%s stands apart from the KORA shirt and from the grass', (id) => {
    const { shirt } = CLUBS[id].kit;
    expect(distance(shirt, CLUBS.kora.kit.shirt)).toBeGreaterThanOrEqual(APART);
    expect(distance(shirt, PITCH_GREEN)).toBeGreaterThanOrEqual(APART);
  });

  it.each([
    ['home', HOME_KEEPER],
    ['away', AWAY_KEEPER],
  ] as const)('the %s keeper stands apart from every outfield shirt', (_side, keeper) => {
    for (const id of IDS) expect(distance(keeper.shirt, CLUBS[id].kit.shirt), id).toBeGreaterThanOrEqual(APART);
  });

  it.each(KITS)('%s has a number that reads on its shirt and a trim that shows on it', (_name, kit) => {
    expect(contrast(kit.number, kit.shirt)).toBeGreaterThanOrEqual(4.5);
    expect(distance(kit.trim, kit.shirt)).toBeGreaterThanOrEqual(80);
  });
});
