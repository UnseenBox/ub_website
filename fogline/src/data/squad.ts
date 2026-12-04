// The squad: cat soldiers freed from their gold cages, who fight from the side
// firing positions of the bunker. They are always weaker than the player:
// they cover a weak side, they never play the game for you.

export type RecruitId = 'dot' | 'mara' | 'brick' | 'kestrel' | 'rook' | 'vesna' | 'diesel';
export type RecruitRole = 'engineer' | 'sniper' | 'gunner' | 'pilot' | 'grenadier' | 'mortar' | 'driver';

export interface RecruitDef {
  id: RecruitId;
  name: string;
  role: RecruitRole;
  /** One line for the Barracks card. */
  description: string;
  /** Damage per shot (sniper, gunner) or bunker health repaired per second (engineer), at level 1. */
  power: number;
  /** Seconds between shots (sniper, gunner). */
  interval: number;
  /** How far out they engage, in metres. */
  range: number;
  /** Said over the radio when a wave starts and they are in position, so you know they are ready. */
  ready: string;
  /** Radio lines, picked at random now and then. */
  lines: string[];
}

export const RECRUITS: RecruitDef[] = [
  {
    id: 'dot',
    name: 'Patches',
    role: 'engineer',
    description: 'Engineer. A calico with a welding torch. Patches the bunker while the waves are on.',
    power: 6,
    interval: 0,
    range: 0,
    ready: 'Patches on the left wall. I fix, you shoot.',
    lines: ['Wall is patched. No thanks needed.', 'Hold still, sandbag. Hold STILL.', 'I have nine lives. The wall does not.'],
  },
  {
    id: 'mara',
    name: 'Ghost',
    role: 'sniper',
    description: 'Sniper. One blue eye, one green, and never a wasted shot. Spitters and Screamers first.',
    power: 170,
    interval: 2.6,
    range: 75,
    ready: 'Ghost at the left window. Nothing moves out there unseen.',
    lines: ['Screamer down.', 'Long one. Gone.', 'I saw it before it saw me.'],
  },
  {
    id: 'brick',
    name: 'Meatball',
    role: 'gunner',
    description: 'Gunner. A huge orange tom with a belt-fed gun. Sprays anything that gets near the wire.',
    power: 22,
    interval: 0.16,
    range: 16,
    ready: 'Meatball on the right window. Meatball is READY.',
    lines: ['Too close! Meatball is ANGRY!', 'Nothing gets over this wall.', 'Reloading! Somebody pet me later!'],
  },
  {
    id: 'kestrel',
    name: 'Kestrel',
    role: 'pilot',
    description: 'Pilot. A sleek grey cat in a red scarf. Calls her gunship in to strafe the thickest lane.',
    power: 70,
    interval: 38,
    range: 70,
    ready: 'Kestrel airborne. Circling the lane, whiskers to the wind.',
    lines: ['Coming in hot. Heads down!', 'Rolling in on the lane.', 'Off target. Going round again.'],
  },
  {
    id: 'rook',
    name: 'Rook',
    role: 'grenadier',
    description: 'Grenadier. A black cat with one eye and no fear. Lobs grenades into the biggest crowd.',
    power: 120,
    interval: 7,
    range: 45,
    ready: 'Rook here. Grenades ready. Waiting for a crowd.',
    lines: ['Frag out!', 'That bunched them nicely.', 'Grenade! Down range!'],
  },
  {
    id: 'vesna',
    name: 'Duchess',
    role: 'mortar',
    description: 'Mortar crew. A fluffy Persian in pearls who shells the farthest group, very politely.',
    power: 260,
    interval: 12,
    range: 90,
    ready: 'Duchess has the mortar laid. Do try to keep up.',
    lines: ['Shot out, darling. Splash in five.', 'Adjusting fire. How tedious.', 'The far field? With pleasure.'],
  },
  {
    id: 'diesel',
    name: 'Diesel',
    role: 'driver',
    description: 'Driver. A scarred tabby in a trucker cap. Runs his gun truck across the field now and then.',
    power: 18,
    interval: 30,
    range: 25,
    ready: 'Diesel. Engine is warm, gun is loaded. Say when.',
    lines: ['Coming through! Mind the paint!', 'Gun truck rolling!', 'Made it. Again. Barely.'],
  },
];

export const SQUAD_SLOTS = 2;
export const MAX_RECRUIT_LEVEL = 5;

export function recruitById(id: string): RecruitDef | undefined {
  return RECRUITS.find((r) => r.id === id);
}

/** Supplies to train a recruit from `level` to the next one, or null at the max. */
export function recruitCost(level: number): number | null {
  if (level >= MAX_RECRUIT_LEVEL) return null;
  return Math.round(90 * 1.5 ** (level - 1));
}

/** A recruit's power at a level: +15% per level above 1 (and engineers repair faster). */
export function recruitPower(def: RecruitDef, level: number): number {
  return def.power * (1 + 0.15 * (Math.max(1, level) - 1));
}

/** Seconds between shots at a level: 5% quicker per level above 1. */
export function recruitInterval(def: RecruitDef, level: number): number {
  return def.interval * (1 - 0.05 * (Math.max(1, level) - 1));
}
