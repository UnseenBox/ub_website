// The hangar: every plane is bought with money. Numbers are multipliers of the basic plane unless noted.
// spd, turn: handling. hp: health. dm: damage. cls: 0 classic, 1 jet, 2 elite, 3 legend. eng: engine sound. view of the perk: [icon, short text].
// perk fields read by sim.js recalc(): ch extra dashes, regen dash recharge, reach steal range, fury meter speed, furyT seconds,
// coin money, magnet pickup range, heal per second, stealth missile turning, taken damage taken, start weapons you take off with.
export const PLANES = [
  { id: 'cub', name: 'Sparrow', price: 0, cls: 0, eng: 0, spd: 1, turn: 2.6, hp: 100, dm: 1, perk: {}, tell: [] },
  { id: 'triplane', name: 'Scarlet', price: 150, cls: 0, eng: 0, spd: 0.98, turn: 3.15, hp: 105, dm: 1.06, perk: {}, tell: [['agility', 'Turns on a coin']] },
  { id: 'racer', name: 'Wasp', price: 350, cls: 0, eng: 0, spd: 1.1, turn: 2.75, hp: 105, dm: 1.1, perk: { magnet: 1.6 }, tell: [['magnet', '+60% pickup range']] },
  { id: 'prop', name: 'Marshal', price: 700, cls: 0, eng: 0, spd: 1.06, turn: 2.8, hp: 130, dm: 1.2, perk: { start: { gun: 1 } }, tell: [['gun', 'Starts with a better cannon']] },
  { id: 'twin', name: 'Twinfang', price: 1200, cls: 0, eng: 0, spd: 1.07, turn: 2.75, hp: 145, dm: 1.24, perk: { start: { aam: 0 } }, tell: [['aam', 'Starts with missiles']] },
  { id: 'gull', name: 'Gullwing', price: 1500, cls: 0, eng: 0, spd: 1.09, turn: 2.9, hp: 155, dm: 1.3, perk: { coin: 1.2 }, tell: [['coin', '+20% money']] },

  { id: 'sabre', name: 'Cutlass', price: 2000, cls: 1, eng: 1, spd: 1.12, turn: 2.95, hp: 160, dm: 1.36, perk: { fury: 1.3 }, tell: [['burn', 'Fury fills 30% faster']] },
  { id: 'tusk', name: 'Tusker', price: 2700, cls: 1, eng: 1, spd: 1, turn: 2.7, hp: 260, dm: 1.5, perk: { taken: 0.8, start: { gun: 1 } }, tell: [['armor', '-20% damage taken'], ['gun', 'Starts with a better cannon']] },
  { id: 'needle', name: 'Needle', price: 3500, cls: 1, eng: 1, spd: 1.22, turn: 2.75, hp: 165, dm: 1.45, perk: { regen: 1.35 }, tell: [['dash', 'Dash recharges 35% faster']] },
  { id: 'jet', name: 'Tigershark', price: 4600, cls: 1, eng: 1, spd: 1.14, turn: 3.1, hp: 180, dm: 1.54, perk: { start: { flare: 0 } }, tell: [['flare', 'Starts with flares']] },
  { id: 'delta', name: 'Azure', price: 6000, cls: 1, eng: 1, spd: 1.19, turn: 2.95, hp: 190, dm: 1.62, perk: { ch: 1 }, tell: [['dash', '3 dashes']] },
  { id: 'kestrel', name: 'Kestrel', price: 7500, cls: 1, eng: 1, spd: 1.17, turn: 3.2, hp: 200, dm: 1.7, perk: { start: { wing: 0 } }, tell: [['wing', 'Starts with a wingman']] },

  { id: 'swing', name: 'Grizzly', price: 9000, cls: 2, eng: 2, spd: 1.22, turn: 2.95, hp: 235, dm: 1.8, perk: { start: { aam: 1 } }, tell: [['aam', 'Starts with twin missiles']] },
  { id: 'strike', name: 'Redhawk', price: 10500, cls: 2, eng: 2, spd: 1.23, turn: 3, hp: 250, dm: 1.92, perk: { coin: 1.35 }, tell: [['coin', '+35% money']] },
  { id: 'canard', name: 'Typhon', price: 12500, cls: 2, eng: 2, spd: 1.21, turn: 3.4, hp: 235, dm: 1.98, perk: { heal: 1 }, tell: [['repair', 'Repairs itself']] },
  { id: 'flank', name: 'Cobra', price: 14500, cls: 2, eng: 2, spd: 1.22, turn: 3.45, hp: 260, dm: 2.06, perk: { reach: 1.35 }, tell: [['aam', 'Steals from 35% further']] },
  { id: 'fsw', name: 'Backblade', price: 16500, cls: 2, eng: 2, spd: 1.23, turn: 3.7, hp: 245, dm: 2.14, perk: { regen: 1.4, ch: 1 }, tell: [['dash', '3 dashes, 40% faster recharge']] },
  { id: 'night', name: 'Nightjar', price: 19000, cls: 2, eng: 2, spd: 1.17, turn: 3.1, hp: 250, dm: 2.4, perk: { stealth: 0.75 }, tell: [['stealth', 'Missiles turn 25% worse']] },

  { id: 'blackbird', name: 'Black Arrow', price: 22000, cls: 3, eng: 3, spd: 1.42, turn: 2.85, hp: 270, dm: 2.3, perk: { start: { burn: 1 }, regen: 1.3 }, tell: [['engine', 'Fastest of all'], ['burn', 'Starts with an afterburner']] },
  { id: 'lancer', name: 'Lancer', price: 26000, cls: 3, eng: 2, spd: 1.26, turn: 3.3, hp: 300, dm: 2.5, perk: { start: { laser: 0 }, stealth: 0.85 }, tell: [['laser', 'Starts with a laser'], ['stealth', 'Stealth skin']] },
  { id: 'manta', name: 'Manta', price: 30000, cls: 3, eng: 2, spd: 1.15, turn: 2.9, hp: 400, dm: 2.75, perk: { start: { mine: 2, emp: 0 }, stealth: 0.8 }, tell: [['mine', 'Starts with mines and a pulse'], ['stealth', 'Stealth skin']] },
  { id: 'apex', name: 'Apex-22', price: 36000, cls: 3, eng: 2, spd: 1.32, turn: 3.6, hp: 330, dm: 2.9, perk: { stealth: 0.7, ch: 1, start: { aam: 2 } }, tell: [['stealth', 'Missiles turn 30% worse'], ['aam', 'Starts with twin missiles'], ['dash', '3 dashes']] },
  { id: 'hyper', name: 'Nova', price: 44000, cls: 3, eng: 3, spd: 1.45, turn: 3.2, hp: 360, dm: 3.1, perk: { fury: 1.5, furyT: 3, regen: 1.3 }, tell: [['burn', 'Fury is longer and fills faster'], ['dash', 'Dash recharges faster']] },
  { id: 'royal', name: 'Sovereign', price: 60000, cls: 3, eng: 3, spd: 1.4, turn: 3.7, hp: 420, dm: 3.5, perk: { coin: 1.6, ch: 2, reach: 1.3, start: { wing: 2 } }, tell: [['coin', '+60% money'], ['dash', '4 dashes'], ['wing', 'Starts with two wingmen']] },
];
// Cards: found in flight, each shows one plane. A plane can only be bought once you hold all of its cards.
const CARDS = { twin: 2, gull: 3, sabre: 4, tusk: 5, needle: 6, jet: 7, delta: 8, kestrel: 9, swing: 10, strike: 11, canard: 12, flank: 13, fsw: 14, night: 15, blackbird: 25, lancer: 28, manta: 32, apex: 40, hyper: 45, royal: 60 };
for (const p of PLANES) p.cards = CARDS[p.id] || 0;
export const CLASS_COL = ['#dfe7ff', '#35e0ff', '#b98aff', '#ffd23f'];
export const planeById = (id) => PLANES.find((p) => p.id === id) || PLANES[0];

// Permanent upgrades bought in the workshop: they help whatever you fly.
export const UPS = {
  power: { icon: 'warhead', name: 'Firepower', per: 0.05, max: 10, cost: 60 },
  hull: { icon: 'armor', name: 'Hull', per: 0.07, max: 10, cost: 50 },
  dash: { icon: 'dash', name: 'Dash', per: 0.05, max: 10, cost: 70 },
  magnet: { icon: 'magnet', name: 'Magnet', per: 0.08, max: 10, cost: 40 },
  income: { icon: 'coin', name: 'Money', per: 0.05, max: 10, cost: 90 },
};
export const upCost = (k, lv) => Math.round(UPS[k].cost * 1.72 ** lv / 10) * 10;

// Missions: three at a time, each kind gets harder every time you finish it. at: counter kept by the game. best: counts one run only.
export const MISSIONS = {
  kills: { icon: 'skull', goal: [25, 120, 400, 900, 2000, 5000], pay: [60, 180, 450, 1000, 2400, 6000], text: 'Shoot down planes' },
  stolen: { icon: 'aam', goal: [8, 40, 120, 300, 700, 1600], pay: [60, 200, 500, 1100, 2600, 6000], text: 'Steal missiles with a dash' },
  time: { icon: 'clock', best: 1, goal: [60, 120, 210, 330, 480, 720], pay: [50, 180, 500, 1200, 2800, 6500], text: 'Survive in one flight (seconds)' },
  grazes: { icon: 'dodge', goal: [10, 40, 120, 300, 700, 1500], pay: [50, 180, 450, 1000, 2400, 5500], text: 'Near misses' },
  bosses: { icon: 'crown', goal: [1, 4, 10, 20, 40, 80], pay: [150, 450, 1000, 2200, 4800, 10000], text: 'Destroy bosses' },
  chain: { icon: 'star', best: 1, goal: [20, 50, 100, 180, 300, 500], pay: [60, 220, 550, 1300, 3000, 7000], text: 'Best chain in one flight' },
  furies: { icon: 'burn', goal: [2, 8, 20, 45, 100, 220], pay: [60, 200, 500, 1100, 2600, 6000], text: 'Use fury' },
  gold: { icon: 'gift', goal: [1, 5, 14, 30, 60, 130], pay: [80, 240, 550, 1200, 2800, 6500], text: 'Catch golden jets' },
  rings: { icon: 'ring', goal: [5, 25, 70, 160, 350, 800], pay: [60, 200, 500, 1100, 2500, 5800], text: 'Fly through rings' },
};
export const DAILY = [100, 200, 350, 500, 750, 1100, 2000], DAILY_CARDS = [1, 1, 1, 2, 2, 2, 4];
