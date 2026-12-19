// Tuning tables for Flareline. Distances are world units (a jet is ~4 long), speeds are units per second.
export const TAU = Math.PI * 2;
export const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)),
  pick: (a) => a[(Math.random() * a.length) | 0],
  // signed shortest turn from angle a to angle b
  turn: (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; },
  weighted: (rows) => {
    let s = 0; for (const r of rows) s += r[1];
    let v = Math.random() * s;
    for (const r of rows) { v -= r[1]; if (v <= 0) return r[0]; }
    return rows[rows.length - 1][0];
  },
};

// You fly the plane you bought (planes.js) for the whole run. Each boss you beat opens the next stage: faster, wider, richer.
// Enemy speeds are multiples of the stage speed, so dodging feels the same throughout.
export const STAGES = [
  { speed: 41, view: 98, mach: 1 },
  { speed: 46, view: 106, mach: 1.3 },
  { speed: 52, view: 114, mach: 1.7 },
  { speed: 58, view: 122, mach: 2.2 },
];
// Everyone turns this much quicker than the tables below say, to match the flying speed.
export const AGILITY = 1.32;
// Enemy planes: none before `from` seconds, then one, then a second, then more and more. Until then the sky belongs to missiles.
export const JETS_IN = { from: 24, every: 13, ramp: 60 };
// Dash: a burst you cannot be hurt in. Missiles near you change sides. Near misses refill it.
export const DASH = { time: 0.42, speed: 2.3, reach: 16, regen: 3.4, charges: 2, graze: 0.4 };
// Fury: kills, near misses and stolen missiles fill it; then nothing can stop you for a while.
export const FURY = { time: 7, kill: 0.02, graze: 0.07, steal: 0.045 };
export const TIERS = [
  { first: 1, last: 9, boss: 'fortress' },
  { first: 10, last: 17, boss: 'carrier' },
  { first: 18, last: 26, boss: 'wraith' },
];
export const xpNeed = (lv) => Math.round(10 + 2 * Math.pow(lv, 1.75));

// spd: × frame speed. turn: rad/s. Missiles are faster than you but turn wider: that is the whole game.
export const MISSILES = {
  sam: { spd: 1.5, turn: 1.5, life: 7.5, dmg: 16, hp: 13, r: 0.5 },
  dart: { spd: 2.0, turn: 0.85, life: 4.6, dmg: 14, hp: 9, r: 0.45 },
  hunter: { spd: 1.32, turn: 2.05, life: 9, dmg: 20, hp: 20, r: 0.6 },
  cluster: { spd: 1.4, turn: 1.3, life: 7, dmg: 22, hp: 18, r: 0.7, split: 5 },
  micro: { spd: 1.55, turn: 1.6, life: 3, dmg: 7, hp: 2, r: 0.35 },
};
export const JETS = {
  fighter: { hp: 11, spd: 0.94, turn: 1.6, r: 1.6, xp: 1.5, cost: 1, group: 5, form: true, ram: 12, ai: 'chase', gun: { dmg: 3, rate: 7, burst: 5, cd: 2.4, range: 20 } },
  striker: { hp: 22, spd: 0.92, turn: 1.4, r: 1.8, xp: 3, cost: 2, ram: 12, ai: 'stand', launch: { kind: 'sam', cd: 5.5, n: 1 } },
  drone: { hp: 5, spd: 1.1, turn: 1.7, r: 1.1, xp: 0.7, cost: 0.5, ram: 7, ai: 'ram', group: 7, form: true },
  gold: { hp: 55, spd: 0.88, turn: 1.3, r: 1.9, xp: 6, cost: 0, ram: 0, ai: 'flee' },
  interceptor: { hp: 38, spd: 1.3, turn: 1.1, r: 1.8, xp: 5, cost: 3, ram: 16, ai: 'chase', launch: { kind: 'dart', cd: 4, n: 2 } },
  // a transport stuffed with money: it spills some every time you hurt it
  cargo: { hp: 120, spd: 0.62, turn: 0.35, r: 3.4, xp: 8, cost: 0, ram: 12, ai: 'haul' },
  bomber: { hp: 130, spd: 0.62, turn: 0.5, r: 3.2, xp: 10, cost: 5, ram: 25, ai: 'cross', launch: { kind: 'cluster', cd: 6, n: 1 } },
  ace: { hp: 90, spd: 1.16, turn: 2.0, r: 1.5, xp: 10, cost: 5, ram: 16, ai: 'chase', gun: { dmg: 5, rate: 9, burst: 7, cd: 2, range: 24 }, launch: { kind: 'hunter', cd: 6, n: 1 } },
  fortress: { hp: 3400, spd: 0.55, turn: 0.45, r: 6.5, xp: 60, ram: 18, boss: true, ai: 'boss' },
  carrier: { hp: 19000, spd: 0.5, turn: 0.4, r: 9, xp: 160, ram: 18, boss: true, ai: 'boss' },
  wraith: { hp: 54000, spd: 1.22, turn: 1.7, r: 3.4, xp: 300, ram: 18, boss: true, ai: 'boss' },
};
export const JET_TABLE = [
  [['fighter', 5], ['striker', 3.2], ['drone', 3]],
  [['fighter', 4], ['striker', 3], ['drone', 2.5], ['interceptor', 2.5], ['bomber', 0.7], ['ace', 0.4]],
  [['fighter', 2], ['striker', 3], ['drone', 2.5], ['interceptor', 3.5], ['bomber', 1.3], ['ace', 1.6]],
];
export const MISSILE_TABLE = [
  [['sam', 8], ['dart', 1.2]],
  [['sam', 6], ['dart', 2.5], ['hunter', 2], ['cluster', 1.2]],
  [['sam', 4], ['dart', 3], ['hunter', 3], ['cluster', 2.5]],
];
export const WAVES = [{ type: 'drone', n: 18 }, { type: 'striker', n: 8 }, { type: 'interceptor', n: 9 }];
// Something different happens in the sky every half minute, in this order, over and over.
export const EVENTS = ['rings', 'storm', 'cargo', 'storm', 'wave'], EVENT_GAP = 25;

// Auto-firing weapons: 4 levels, then an evolution. The words are only used for tooltips.
export const WEAPONS = {
  gun: { name: 'Ripper', evo: 'Hailstorm', tip: 'explosive shells tear up everything ahead' },
  aam: { name: 'Havoc', evo: 'Armageddon', tip: 'a salvo of homing missiles' },
  flare: { name: 'Phoenix', evo: 'Death angel', tip: 'wings of fire that burst on contact' },
  wing: { name: 'Wolfpack', evo: 'Black squadron', tip: 'armed wingmen hunt beside you' },
  laser: { name: 'Annihilator', evo: 'Triple scythe', tip: 'a beam cuts through everything in line' },
  emp: { name: 'Thunder', evo: 'Stormgod', tip: 'lightning jumps from enemy to enemy' },
  mine: { name: 'Shockbomb', evo: 'Doomsday', tip: 'bombs that set off more bombs' },
  burn: { name: 'Dragonfire', evo: 'Inferno', tip: 'a river of flame behind you' },
};
export const PASSIVES = {
  engine: { name: 'Engine', tip: '+6% speed' },
  agility: { name: 'Thrust vectoring', tip: '+8% turning' },
  armor: { name: 'Armor', tip: '-7% damage taken' },
  repair: { name: 'Auto repair', tip: '+0.5 health per second' },
  magnet: { name: 'Magnet', tip: '+30% pickup range' },
  reload: { name: 'Fast reload', tip: '-8% weapon cooldown' },
  warhead: { name: 'Warheads', tip: '+12% damage' },
  stealth: { name: 'Stealth skin', tip: 'missiles turn 6% worse' },
};
export const TRADES = {
  redline: { name: 'Redline', gain: 'engine', cost: 'heart', tip: '+20% speed and turning, -25% max health' },
  glass: { name: 'Glass wing', gain: 'warhead', cost: 'armor', tip: '+40% damage, +25% damage taken' },
  heavy: { name: 'Heavy frame', gain: 'heart', cost: 'agility', tip: '+60% max health, -10% turning' },
};
export const MAX_PASSIVE = 5, MAX_SLOTS = 5;
