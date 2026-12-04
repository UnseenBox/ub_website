// The campaign: missions in story order. A mission is a short stand (2–3 waves)
// at one place, with an objective, a bonus goal for the third star and rewards
// that stay. Act 1, "Hold the Line", and Act 2, "Push the Fog", have nine
// missions each, ending with a boss.

import type { ViewId } from './viewpoints';
import { ENEMIES } from './enemies';
import type { LocationId } from './locations';
import type { RecruitId } from './squad';
import type { DefenseId, ModId, SupportId } from './upgrades';
import { WaveDef, newEnemiesInWave } from './waves';
import { cagesFor } from './cages';

/** Gear the player can own and bring into a mission, named like the shop items. */
export type GearId = `mod:${ModId}` | `support:${SupportId}` | `defense:${DefenseId}`;

export type BonusGoal =
  | { kind: 'headshots'; count: number }
  | { kind: 'accuracy'; fraction: number }
  | { kind: 'noSupport'; id: SupportId }
  /** Protect missions: the asset ends above this share of its health. */
  | { kind: 'assetHealth'; fraction: number }
  /** Evacuate missions: every vehicle gets through. */
  | { kind: 'saveAll' };

export type AssetKind = 'mast' | 'fuel' | 'wreck' | 'generator';

export type Objective =
  | { kind: 'hold' }
  /** A structure in the field with its own health; some of the dead go for it instead of the bunker. */
  | { kind: 'protect'; asset: AssetKind; name: string; x: number; z: number; health: number; share: number }
  /** Vehicles cross the field one after another; the dead chase them. Enough must get through. */
  | { kind: 'evacuate'; name: string; vehicles: number; mustSave: number; health: number; speed: number; z: number; interval: number; share: number }
  /** Kill the boss (it arrives with the waves). */
  | { kind: 'boss'; enemy: string }
  /** Fog nests out in the field keep spawning the dead until they are shot apart. */
  | { kind: 'nests'; count: number; health: number; spawn: { id: string; every: number } }
  /** Free this many cats (they must reach the bunker) by the time the waves are done. */
  | { kind: 'rescue'; cats: number };

/** Conditions on top of the objective. */
export interface MissionModifiers {
  /** Darkness: a light around the crosshair, and flares (Q) to light up the field. */
  night?: boolean;
  /** Supply crates parachute into the field every this many seconds: shoot them to claim them. */
  drops?: number;
  /** Kill cash multiplier (Fog Surge "Bounty"). */
  cashMul?: number;
  /** Share of the bunker's health it starts with (Fog Surge "Thin walls"). */
  bunkerMul?: number;
  /** Storm: rain, a dim field and lightning that lights everything for a moment. */
  storm?: boolean;
  /** The battle is fought from a moving gun: Kestrel's helicopter door or the bed of Diesel's truck. */
  mount?: 'chopper' | 'truck';
  /** Names shown on the mission banner (Fog Surge modifiers). */
  tags?: string[];
}

export interface RadioLine {
  who: 'HALE' | 'VARGA' | 'PATCHES' | 'GHOST' | 'MEATBALL' | 'KESTREL' | 'ROOK' | 'DUCHESS' | 'DIESEL';
  text: string;
}

export interface MissionDef {
  id: string;
  /** Generated modes outside the campaign: today's Fog Surge, or Last Stand (endless). */
  /** 'side': a side quest marked on the map (see data/quests.ts). */
  mode?: 'surge' | 'endless' | 'side';
  /** A Veteran replay of a won mission: tougher, bigger waves for a medal (see Campaign.veteranMission). */
  veteran?: boolean;
  act: number;
  /** 1-based position inside the act. */
  number: number;
  name: string;
  location: LocationId;
  /** Where it is fought from, when not the usual place for it (see data/viewpoints.ts). */
  view?: ViewId;
  /** Where it is, in words ("Harlow farm bunker"). */
  place: string;
  objective: Objective;
  waves: WaveDef[];
  /** Armory cash at deployment. */
  startCash: number;
  /** Recommended power (see Progression.playerPower). */
  threat: number;
  /** Weapons, gear and squad lent for this mission, on top of what the player owns. */
  issue: { weapons: string[]; gear: GearId[]; recruits?: RecruitId[] };
  modifiers?: MissionModifiers;
  bonus: BonusGoal;
  /** Rescue first: the battle is won only with this many cats home as the waves end. */
  catGoal?: number;
  /** Supplies for a one-star win; stars and a first clear add to it. */
  supplies: number;
  /** Paid once, on the first win. */
  firstClear: { weapons: string[]; gear: GearId[]; recruits?: RecruitId[] };
  brief: RadioLine[];
  debrief: RadioLine[];
  /** Position on the valley map (map pixels, 1280×720). */
  map: { x: number; y: number };
}

const hold: Objective = { kind: 'hold' };

export const MISSIONS: MissionDef[] = [
  {
    id: 'a1m1', act: 1, number: 1, name: 'Last Light', location: 'farm', place: 'Harlow farm bunker',
    objective: hold, threat: 10, startCash: 400,
    waves: [
      { name: 'First Contact', speedMul: 1, healthMul: 1, groups: [
        { enemy: 'shambler', count: 9, delay: 0, interval: 2.8 },
        { enemy: 'hollow_hound', count: 2, delay: 12, interval: 12 },
      ] },
      { name: 'Out of the Fog', speedMul: 1, healthMul: 1, groups: [
        { enemy: 'shambler', count: 10, delay: 0, interval: 2.6 },
        { enemy: 'hollow_hound', count: 3, delay: 8, interval: 9 },
        { enemy: 'shambler', count: 3, delay: 22, interval: 3, burst: 2 },
      ] },
      { name: 'Hold Fast', speedMul: 1.02, healthMul: 1, groups: [
        { enemy: 'shambler', count: 9, delay: 0, interval: 2.6 },
        { enemy: 'hollow_hound', count: 3, delay: 8, interval: 8 },
        { enemy: 'pumpkin_brood', count: 1, delay: 20, interval: 1 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 12 },
    supplies: 100,
    firstClear: { weapons: ['m4'], gear: [] },
    brief: [
      { who: 'HALE', text: 'Warden! The fog took Juniper. Every cat in Harlow is next.' },
      { who: 'HALE', text: 'See that cage in the field? Shoot the lock. Bring them home.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Cats home, safe and dry. Good shooting, Warden.' },
      { who: 'HALE', text: 'The armory has an M4. It is worth every fish tin.' },
    ],
    map: { x: 110, y: 600 },
  },
  {
    id: 'a1m2', act: 1, number: 2, name: 'Orchard Road', location: 'orchard', place: 'Orchard road checkpoint',
    objective: hold, threat: 13, startCash: 500,
    waves: [
      { name: 'Movement', speedMul: 1, healthMul: 1, groups: [
        { enemy: 'shambler', count: 14, delay: 0, interval: 1.7 },
        { enemy: 'hollow_hound', count: 3, delay: 8, interval: 10 },
        { enemy: 'stalker', count: 2, delay: 18, interval: 9 },
      ] },
      { name: 'Fast Movers', speedMul: 1.02, healthMul: 1.02, groups: [
        { enemy: 'shambler', count: 10, delay: 0, interval: 2.3 },
        { enemy: 'hollow_hound', count: 3, delay: 6, interval: 8 },
        { enemy: 'stalker', count: 2, delay: 12, interval: 11 },
      ] },
      { name: 'Stampede', speedMul: 1.03, healthMul: 1.03, groups: [
        { enemy: 'shambler', count: 10, delay: 0, interval: 2.1 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 10.2 },
        { enemy: 'stalker', count: 3, delay: 10, interval: 9 },
        { enemy: 'hollow_hound', count: 2, delay: 34, interval: 1.8, burst: 2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 20 },
    supplies: 130,
    firstClear: { weapons: [], gear: ['mod:double'] },
    brief: [
      { who: 'HALE', text: 'The orchard road is how the cats get home. Keep it open.' },
      { who: 'VARGA', text: 'Watch the pale ones. They want the cages, not you.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Varga, valley vet. I know this fog from the old songs.' },
      { who: 'VARGA', text: 'It takes cats because only cats can see it coming.' },
    ],
    map: { x: 240, y: 515 },
  },
  {
    id: 'a1m3', act: 1, number: 3, name: 'Radio Silence', location: 'farm', place: 'Harlow relay mast',
    objective: { kind: 'protect', asset: 'mast', name: 'RELAY MAST', x: -9, z: 26, health: 700, share: 0.35 },
    threat: 16, startCash: 600,
    waves: [
      { name: 'Ground Level', speedMul: 1.02, healthMul: 1.03, groups: [
        { enemy: 'shambler', count: 8, delay: 0, interval: 2.8 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 10 },
        { enemy: 'wraith', count: 2, delay: 14, interval: 10 },
      ] },
      { name: 'Close Quarters', speedMul: 1.03, healthMul: 1.04, groups: [
        { enemy: 'shambler', count: 8, delay: 0, interval: 2.8 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 10 },
        { enemy: 'stalker', count: 3, delay: 12, interval: 8 },
        { enemy: 'shambler', count: 3, delay: 14, interval: 4.8, burst: 2 },
      ] },
      { name: 'Static', speedMul: 1.04, healthMul: 1.05, groups: [
        { enemy: 'shambler', count: 8, delay: 0, interval: 2.7 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 11 },
        { enemy: 'stalker', count: 2, delay: 10, interval: 9 },
        { enemy: 'wraith', count: 2, delay: 14, interval: 8 },
        { enemy: 'shambler', count: 4, delay: 12, interval: 4, burst: 2 },
      ] },
    ],
    issue: { weapons: [], gear: ['support:gunship'] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 160,
    firstClear: { weapons: ['shotgun'], gear: ['support:gunship'], recruits: ['dot'] },
    brief: [
      { who: 'HALE', text: 'That mast calls the cat buses home. Keep it standing.' },
      { who: 'HALE', text: 'The gunship is up. Press A and it sweeps the field.' },
      { who: 'VARGA', text: 'A gold cage out there. A soldier is locked inside.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Patches. Engineer. I fix walls, you shoot. We find Juniper.' },
      { who: 'HALE', text: 'The Barracks is open. Your cats train there.' },
    ],
    map: { x: 150, y: 385 },
  },
  {
    id: 'a1m4', act: 1, number: 4, name: 'Evacuation', location: 'station', place: 'Millbrook evac station',
    objective: { kind: 'evacuate', name: 'CAT BUS', vehicles: 3, mustSave: 2, health: 420, speed: 2.6, z: 19, interval: 32, share: 0.3 },
    threat: 20, startCash: 700,
    waves: [
      { name: 'Boarding', speedMul: 1.03, healthMul: 1.05, groups: [
        { enemy: 'shambler', count: 15, delay: 0, interval: 1.6 },
        { enemy: 'hollow_hound', count: 3, delay: 10, interval: 9 },
        { enemy: 'wraith', count: 2, delay: 14, interval: 10 },
        { enemy: 'brute', count: 1, delay: 20, interval: 1 },
      ] },
      { name: 'Giants in the Fog', speedMul: 1.04, healthMul: 1.06, groups: [
        { enemy: 'shambler', count: 11, delay: 0, interval: 2.3 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 10.8 },
        { enemy: 'stalker', count: 3, delay: 10, interval: 9 },
        { enemy: 'shambler', count: 2, delay: 14, interval: 6, burst: 2 },
        { enemy: 'brute', count: 1, delay: 12, interval: 22 },
      ] },
      { name: 'Last Seats', speedMul: 1.05, healthMul: 1.07, groups: [
        { enemy: 'shambler', count: 12, delay: 0, interval: 2.2 },
        { enemy: 'hollow_hound', count: 3, delay: 5, interval: 8 },
        { enemy: 'wraith', count: 2, delay: 12, interval: 10 },
        { enemy: 'stalker', count: 2, delay: 18, interval: 8 },
        { enemy: 'brute', count: 1, delay: 10, interval: 20 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 190,
    firstClear: { weapons: [], gear: ['defense:wall'] },
    brief: [
      { who: 'HALE', text: 'Three cat buses leave the station. Get two of them out.' },
      { who: 'VARGA', text: 'Something big walks with them. Head, or belly when it roars.' },
      { who: 'PATCHES', text: 'My pump shotgun is in the armory. Made for the close ones.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'A bought gun goes straight onto your keys.' },
    ],
    map: { x: 320, y: 300 },
  },
  {
    id: 'a1m5', act: 1, number: 5, name: 'Smoke Line', location: 'orchard', place: 'Orchard road, east gate',
    objective: hold, threat: 24, startCash: 800,
    waves: [
      { name: 'Shields Up', speedMul: 1.04, healthMul: 1.07, groups: [
        { enemy: 'shambler', count: 12, delay: 0, interval: 2.1 },
        { enemy: 'wraith', count: 3, delay: 8, interval: 7 },
        { enemy: 'stalker', count: 2, delay: 14, interval: 8 },
      ] },
      { name: 'Smoke Line', speedMul: 1.05, healthMul: 1.08, groups: [
        { enemy: 'shambler', count: 12, delay: 0, interval: 2.0 },
        { enemy: 'wraith', count: 4, delay: 6, interval: 6 },
        { enemy: 'hollow_hound', count: 2, delay: 12, interval: 9 },
        { enemy: 'stalker', count: 2, delay: 16, interval: 8 },
      ] },
      { name: 'Breach', speedMul: 1.06, healthMul: 1.09, groups: [
        { enemy: 'shambler', count: 12, delay: 0, interval: 1.9 },
        { enemy: 'wraith', count: 4, delay: 6, interval: 5.4 },
        { enemy: 'stalker', count: 2, delay: 10, interval: 9 },
        { enemy: 'shambler', count: 4, delay: 14, interval: 4, burst: 2 },
        { enemy: 'brute', count: 1, delay: 20, interval: 1 },
      ] },
    ],
    issue: { weapons: [], gear: ['mod:ap'] },
    bonus: { kind: 'headshots', count: 30 },
    supplies: 220,
    firstClear: { weapons: ['m249'], gear: ['mod:ap', 'mod:fire'] },
    brief: [
      { who: 'VARGA', text: 'Wraiths. They hide in their own smoke. Hit them when eyes burn.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Did you see? The fog pulled back as the cats ran home.' },
      { who: 'PATCHES', text: 'New in the armory: incendiary and armour-piercing rounds.' },
    ],
    map: { x: 470, y: 410 },
  },
  {
    id: 'a1m6', act: 1, number: 6, name: 'Pump Station', location: 'farm', place: 'Harlow fuel depot',
    objective: { kind: 'protect', asset: 'fuel', name: 'FUEL DEPOT', x: 8, z: 21, health: 1100, share: 0.35 },
    threat: 28, startCash: 900,
    waves: [
      { name: 'Fuel Run', speedMul: 1.04, healthMul: 1.05, groups: [
        { enemy: 'shambler', count: 16, delay: 0, interval: 1.9 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 9 },
        { enemy: 'wraith', count: 2, delay: 12, interval: 7 },
        { enemy: 'stalker', count: 2, delay: 18, interval: 8 },
      ] },
      { name: 'Pressure', speedMul: 1.05, healthMul: 1.06, groups: [
        { enemy: 'shambler', count: 12, delay: 0, interval: 2.0 },
        { enemy: 'hollow_hound', count: 1, delay: 4, interval: 8 },
        { enemy: 'wraith', count: 3, delay: 14, interval: 7 },
        { enemy: 'shambler', count: 4, delay: 10, interval: 3.8, burst: 2 },
        { enemy: 'stalker', count: 1, delay: 20, interval: 9 },
        { enemy: 'brute', count: 1, delay: 10, interval: 18 },
      ] },
      { name: 'Hot Zone', speedMul: 1.06, healthMul: 1.07, groups: [
        { enemy: 'shambler', count: 13, delay: 0, interval: 1.8 },
        { enemy: 'wraith', count: 4, delay: 8, interval: 5.2 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 8 },
        { enemy: 'stalker', count: 3, delay: 16, interval: 8 },
        { enemy: 'brute', count: 1, delay: 14, interval: 16 },
      ] },
    ],
    issue: { weapons: [], gear: ['support:orbital'] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 250,
    firstClear: { weapons: ['m32'], gear: ['support:orbital'], recruits: ['mara'] },
    brief: [
      { who: 'HALE', text: 'That depot fuels every cat bus we have. Keep them off it.' },
      { who: 'PATCHES', text: 'Command lent us the orbital lance. Press S to call it down.' },
    ],
    debrief: [
      { who: 'GHOST', text: 'Ghost. Sniper. I see them before they see me. Mostly.' },
      { who: 'PATCHES', text: 'The lance is yours. A grenade launcher is in the armory too.' },
    ],
    map: { x: 600, y: 540 },
  },
  {
    id: 'a1m7', act: 1, number: 7, name: 'Swollen Dead', location: 'orchard', place: 'Orchard packing sheds',
    objective: hold, threat: 32, startCash: 1000,
    waves: [
      { name: 'Swollen', speedMul: 1.06, healthMul: 1.11, groups: [
        { enemy: 'shambler', count: 14, delay: 0, interval: 1.9 },
        { enemy: 'pumpkin_brood', count: 1, delay: 6, interval: 24 },
        { enemy: 'hollow_hound', count: 3, delay: 10, interval: 7.5 },
        { enemy: 'stalker', count: 2, delay: 16, interval: 8 },
      ] },
      { name: 'Burst', speedMul: 1.07, healthMul: 1.12, groups: [
        { enemy: 'shambler', count: 14, delay: 0, interval: 1.7 },
        { enemy: 'pumpkin_brood', count: 1, delay: 4, interval: 27 },
        { enemy: 'wraith', count: 4, delay: 10, interval: 5.2 },
        { enemy: 'stalker', count: 2, delay: 14, interval: 9 },
        { enemy: 'shambler', count: 4, delay: 16, interval: 3.6, burst: 2 },
      ] },
      { name: 'Swollen Dead', speedMul: 1.08, healthMul: 1.13, groups: [
        { enemy: 'shambler', count: 16, delay: 0, interval: 1.6 },
        { enemy: 'pumpkin_brood', count: 2, delay: 4, interval: 16 },
        { enemy: 'hollow_hound', count: 4, delay: 8, interval: 5.6 },
        { enemy: 'stalker', count: 2, delay: 12, interval: 9 },
        { enemy: 'wraith', count: 2, delay: 18, interval: 8 },
        { enemy: 'brute', count: 1, delay: 8, interval: 14 },
      ] },
    ],
    issue: { weapons: [], gear: ['mod:cryo'] },
    bonus: { kind: 'headshots', count: 40 },
    supplies: 280,
    firstClear: { weapons: [], gear: ['mod:cryo'] },
    brief: [
      { who: 'VARGA', text: 'Pumpkin Broods. They lob bombs. Shoot the bombs out of the air.' },
      { who: 'PATCHES', text: 'Crowds are what a grenade launcher is for.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Cryo rounds are yours. They slow anything you hit.' },
      { who: 'GHOST', text: 'The barn cats are home. Every one of them stares north.' },
    ],
    map: { x: 690, y: 370 },
  },
  {
    id: 'a1m8', act: 1, number: 8, name: 'Last Bus', location: 'station', place: 'Millbrook evac station',
    objective: { kind: 'evacuate', name: 'CAT BUS', vehicles: 4, mustSave: 3, health: 520, speed: 2.8, z: 20, interval: 26, share: 0.35 },
    threat: 36, startCash: 1200,
    waves: [
      { name: 'Final Call', speedMul: 1.07, healthMul: 1.13, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4 },
        { enemy: 'hollow_hound', count: 4, delay: 4, interval: 6 },
        { enemy: 'wraith', count: 4, delay: 10, interval: 5 },
        { enemy: 'stalker', count: 4, delay: 16, interval: 6 },
        { enemy: 'brute', count: 1, delay: 12, interval: 16 },
      ] },
      { name: 'Everyone Out', speedMul: 1.08, healthMul: 1.14, groups: [
        { enemy: 'shambler', count: 20, delay: 0, interval: 1.4, burst: 2 },
        { enemy: 'hollow_hound', count: 5, delay: 5, interval: 4.3 },
        { enemy: 'pumpkin_brood', count: 1, delay: 10, interval: 24 },
        { enemy: 'stalker', count: 3, delay: 12, interval: 7 },
        { enemy: 'wraith', count: 3, delay: 18, interval: 6 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.8, burst: 3 },
        { enemy: 'brute', count: 2, delay: 8, interval: 13 },
      ] },
    ],
    issue: { weapons: [], gear: ['support:nuke'] },
    bonus: { kind: 'saveAll' },
    supplies: 320,
    firstClear: { weapons: [], gear: ['support:nuke'] },
    brief: [
      { who: 'HALE', text: 'Four cat buses, the last cats on the farms. Three must make it.' },
      { who: 'HALE', text: 'Command authorised one tactical nuke. Press D if we break.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Every farm cat is out. But something huge is coming.' },
      { who: 'VARGA', text: 'The old songs say a giant pulls the cage wagon.' },
    ],
    map: { x: 800, y: 480 },
  },
  {
    id: 'a1m9', act: 1, number: 9, name: 'The Colossus', location: 'farm', place: 'Harlow farm line',
    objective: { kind: 'boss', enemy: 'colossus' },
    threat: 40, startCash: 1500,
    waves: [
      { name: 'Tremors', speedMul: 1.06, healthMul: 1.1, groups: [
        { enemy: 'shambler', count: 16, delay: 0, interval: 1.6 },
        { enemy: 'hollow_hound', count: 3, delay: 4, interval: 6.5 },
        { enemy: 'wraith', count: 4, delay: 10, interval: 5.2 },
        { enemy: 'stalker', count: 3, delay: 14, interval: 7 },
        { enemy: 'brute', count: 1, delay: 10, interval: 15 },
      ] },
      { name: 'The Colossus', speedMul: 1.06, healthMul: 1.1, groups: [
        { enemy: 'colossus', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 16, delay: 0, interval: 2.3 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 9.5 },
        { enemy: 'stalker', count: 2, delay: 14, interval: 10 },
        { enemy: 'wraith', count: 2, delay: 22, interval: 10 },
        { enemy: 'shambler', count: 4, delay: 18, interval: 5, burst: 2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 45 },
    supplies: 450,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'It drags the cage wagon. The head is its only soft spot.' },
      { who: 'HALE', text: 'If it reaches the wall, the line is gone. Stop it, Warden.' },
    ],
    debrief: [
      { who: 'HALE', text: 'The farm line held. Now we stop running and push back.' },
      { who: 'VARGA', text: 'The wagon was empty. They moved the cats north, to Meridian.' },
      { who: 'VARGA', text: 'Listen. A bell in the fog, going north. Juniper is alive.' },
    ],
    map: { x: 850, y: 250 },
  },

  // ================================================================ ACT 2: PUSH THE FOG
  {
    id: 'a2m1', act: 2, number: 1, name: 'Into Millbrook', location: 'town', place: 'Millbrook high street',
    objective: hold, threat: 44, startCash: 1400,
    waves: [
      { name: 'Main Street', speedMul: 1.08, healthMul: 1.14, groups: [
        { enemy: 'shambler', count: 16, delay: 0, interval: 1.7 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'spitter', count: 2, delay: 10, interval: 12 },
        { enemy: 'hollow_hound', count: 3, delay: 8, interval: 6.4 },
      ] },
      { name: 'Acid Rain', speedMul: 1.08, healthMul: 1.15, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'spitter', count: 4, delay: 6, interval: 8 },
        { enemy: 'wraith', count: 4, delay: 12, interval: 5 },
        { enemy: 'shambler', count: 4, delay: 16, interval: 3.5, burst: 2 },
      ] },
      { name: 'Town Square', speedMul: 1.09, healthMul: 1.16, groups: [
        { enemy: 'shambler', count: 22, delay: 0, interval: 1.2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'spitter', count: 4, delay: 4, interval: 7 },
        { enemy: 'hollow_hound', count: 5, delay: 8, interval: 4.8 },
        { enemy: 'brute', count: 1, delay: 12, interval: 16 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 45 },
    supplies: 330,
    firstClear: { weapons: ['m82'], gear: [], recruits: ['brick'] },
    brief: [
      { who: 'HALE', text: 'Into Millbrook. They move the town cats north in convoys.' },
      { who: 'PATCHES', text: 'Every cage we open, the fog gives ground. I keep the walls up.' },
    ],
    debrief: [
      { who: 'MEATBALL', text: 'Meatball. Big. Hungry. Hits hard. Where are the bad ones?' },
      { who: 'VARGA', text: 'The fog pulled back two streets. The cats are doing that.' },
    ],
    map: { x: 120, y: 590 },
  },
  {
    id: 'a2m2', act: 2, number: 2, name: 'The Nest', location: 'town', place: 'Millbrook church square',
    objective: { kind: 'nests', count: 3, health: 1100, spawn: { id: 'shambler', every: 7 } },
    threat: 47, startCash: 1500,
    waves: [
      { name: 'Growths', speedMul: 1.09, healthMul: 1.16, groups: [
        { enemy: 'shambler', count: 14, delay: 0, interval: 1.9 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'carrion_screamer', count: 1, delay: 10, interval: 28 },
        { enemy: 'hollow_hound', count: 3, delay: 6, interval: 6.4 },
      ] },
      { name: 'Choir Practice', speedMul: 1.1, healthMul: 1.17, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'carrion_screamer', count: 2, delay: 6, interval: 15 },
        { enemy: 'spitter', count: 3, delay: 12, interval: 8 },
        { enemy: 'wraith', count: 4, delay: 16, interval: 5 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 40 },
    supplies: 350,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Those growths in the square are fog nests. Shoot them apart.' },
      { who: 'PATCHES', text: 'A .50 goes through armour, and through a whole line of them.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Patient shots win this war.' },
    ],
    map: { x: 250, y: 500 },
  },
  {
    id: 'a2m3', act: 2, number: 3, name: 'Highway 9', location: 'highway', place: 'Highway 9 overpass',
    objective: hold, threat: 50, startCash: 1500, modifiers: { drops: 34 },
    waves: [
      { name: 'Traffic', speedMul: 1.1, healthMul: 1.17, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 1, delay: 10, interval: 24 },
        { enemy: 'hollow_hound', count: 4, delay: 6, interval: 5.5 },
      ] },
      { name: 'Live Wires', speedMul: 1.1, healthMul: 1.18, groups: [
        { enemy: 'shambler', count: 22, delay: 0, interval: 1.2, burst: 2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 13.5 },
        { enemy: 'spitter', count: 3, delay: 12, interval: 8 },
        { enemy: 'wraith', count: 4, delay: 16, interval: 5 },
      ] },
      { name: 'Pile-Up', speedMul: 1.11, healthMul: 1.19, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.5, burst: 2 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 7 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 12 },
        { enemy: 'carrion_screamer', count: 1, delay: 12, interval: 28 },
        { enemy: 'brute', count: 1, delay: 14, interval: 16 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 50 },
    supplies: 370,
    firstClear: { weapons: [], gear: [], recruits: ['diesel'] },
    brief: [
      { who: 'HALE', text: 'A gun truck is stuck on the overpass. Its driver is caged.' },
      { who: 'HALE', text: 'Crates come down on chutes. Shoot them before the dead do.' },
    ],
    debrief: [
      { who: 'DIESEL', text: 'Diesel. I drive. Truck is beat up, but the gun still works.' },
      { who: 'GHOST', text: 'He drives like a dog. I mean that kindly.' },
    ],
    map: { x: 350, y: 390 },
  },
  {
    id: 'a2m4', act: 2, number: 4, name: 'Night Watch', location: 'town', place: 'Millbrook rooftops, night',
    objective: hold, threat: 53, startCash: 1600, modifiers: { night: true },
    waves: [
      { name: 'Lights Out', speedMul: 1.11, healthMul: 1.19, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 5, delay: 4, interval: 4.8 },
        { enemy: 'spitter', count: 3, delay: 10, interval: 8 },
      ] },
      { name: 'Eyes in the Dark', speedMul: 1.12, healthMul: 1.2, groups: [
        { enemy: 'shambler', count: 16, delay: 0, interval: 1.6 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 7 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 12.5 },
        { enemy: 'carrion_screamer', count: 1, delay: 10, interval: 28 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.8, burst: 3 },
      ] },
      { name: 'Dawn', speedMul: 1.12, healthMul: 1.21, groups: [
        { enemy: 'shambler', count: 26, delay: 0, interval: 1, burst: 2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 6, delay: 4, interval: 4.2 },
        { enemy: 'wraith', count: 5, delay: 10, interval: 4.5 },
        { enemy: 'brute', count: 1, delay: 14, interval: 15 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 45 },
    supplies: 390,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'Hold the rooftops until dawn. The dead do not sleep.' },
      { who: 'PATCHES', text: 'Your light follows your sights. Press Q to fire a flare.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Dawn. We still hold Millbrook. A mayday from the highway.' },
    ],
    map: { x: 470, y: 470 },
  },
  {
    id: 'a2m5', act: 2, number: 5, name: 'Kestrel Down', location: 'highway', place: 'Highway 9 crash site',
    objective: { kind: 'protect', asset: 'wreck', name: "KESTREL'S CHOPPER", x: 7, z: 24, health: 1100, share: 0.4 },
    threat: 56, startCash: 1700,
    waves: [
      { name: 'Mayday', speedMul: 1.12, healthMul: 1.21, groups: [
        { enemy: 'shambler', count: 20, delay: 0, interval: 1.4 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 5, delay: 4, interval: 4.8 },
        { enemy: 'hollow_hound', count: 1, delay: 10, interval: 24 },
      ] },
      { name: 'Hold Them Off', speedMul: 1.13, healthMul: 1.22, groups: [
        { enemy: 'shambler', count: 24, delay: 0, interval: 1.2, burst: 2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'spitter', count: 4, delay: 6, interval: 7 },
        { enemy: 'carrion_screamer', count: 1, delay: 10, interval: 28 },
        { enemy: 'wraith', count: 5, delay: 12, interval: 4.5 },
      ] },
      { name: 'Extraction', speedMul: 1.13, healthMul: 1.23, groups: [
        { enemy: 'shambler', count: 26, delay: 0, interval: 1, burst: 2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 6, delay: 4, interval: 3.7 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 12 },
        { enemy: 'brute', count: 2, delay: 10, interval: 13 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 410,
    firstClear: { weapons: [], gear: [], recruits: ['kestrel'] },
    brief: [
      { who: 'HALE', text: 'A cat pilot is down on Highway 9, caged in her own wreck.' },
      { who: 'MEATBALL', text: 'Meatball knows that chopper. Meatball is ANGRY.' },
    ],
    debrief: [
      { who: 'KESTREL', text: 'Kestrel. You came for me. Get me a bird and I fly for you.' },
      { who: 'KESTREL', text: 'From up there I saw cages on the river bridge. Lots.' },
    ],
    map: { x: 560, y: 340 },
  },
  {
    id: 'a2m6', act: 2, number: 6, name: 'Bone and Steel', location: 'bridge', place: 'Millbrook river bridge',
    objective: hold, threat: 59, startCash: 1800,
    waves: [
      { name: 'Heavy Feet', speedMul: 1.13, healthMul: 1.23, groups: [
        { enemy: 'shambler', count: 22, delay: 0, interval: 1.2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'crimson_brute', count: 1, delay: 14, interval: 1 },
        { enemy: 'hollow_hound', count: 5, delay: 6, interval: 4.8 },
      ] },
      { name: 'Ironclad', speedMul: 1.14, healthMul: 1.24, groups: [
        { enemy: 'shambler', count: 24, delay: 0, interval: 1.1, burst: 2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'crimson_brute', count: 1, delay: 10, interval: 40 },
        { enemy: 'wraith', count: 6, delay: 8, interval: 4 },
        { enemy: 'hollow_hound', count: 1, delay: 14, interval: 20 },
      ] },
      { name: 'Steel Tide', speedMul: 1.14, healthMul: 1.25, groups: [
        { enemy: 'shambler', count: 20, delay: 0, interval: 1.4, burst: 2 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 7 },
        { enemy: 'hollow_hound', count: 3, delay: 10, interval: 9 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'crimson_brute', count: 1, delay: 8, interval: 36 },
        { enemy: 'spitter', count: 4, delay: 6, interval: 7 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.9, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 50 },
    supplies: 430,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Crimson Brutes. Bone plates. Aim for the head, or load AP.' },
      { who: 'PATCHES', text: 'A shotgun at the wire: short reach, nothing walks through it.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Close work from here on.' },
    ],
    map: { x: 660, y: 470 },
  },
  {
    id: 'a2m7', act: 2, number: 7, name: 'River Crossing', location: 'bridge', place: 'Millbrook river bridge',
    objective: { kind: 'rescue', cats: 12 },
    threat: 62, startCash: 1900, modifiers: { drops: 40 },
    waves: [
      { name: 'Convoy', speedMul: 1.14, healthMul: 1.25, groups: [
        { enemy: 'shambler', count: 24, delay: 0, interval: 1.2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 6, delay: 4, interval: 4.2 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 12.5 },
        { enemy: 'spitter', count: 3, delay: 12, interval: 9 },
      ] },
      { name: 'Over the Water', speedMul: 1.15, healthMul: 1.26, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.6, burst: 2 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 7 },
        { enemy: 'hollow_hound', count: 4, delay: 10, interval: 8 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'carrion_screamer', count: 1, delay: 8, interval: 28 },
        { enemy: 'crimson_brute', count: 1, delay: 14, interval: 1 },
        { enemy: 'shambler', count: 6, delay: 12, interval: 2.9, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 450,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'Cages on the bridge, bound north. Free twelve cats.' },
      { who: 'KESTREL', text: 'Pale ones on the far bank. They will grab cages and run.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'This was hooked on the bars. A red collar. A brass bell.' },
      { who: 'HALE', text: "Juniper's. She came this way. We keep going." },
    ],
    map: { x: 770, y: 380 },
  },
  {
    id: 'a2m8', act: 2, number: 8, name: 'The Hive', location: 'town', place: 'Millbrook old mill, night',
    objective: { kind: 'nests', count: 4, health: 1300, spawn: { id: 'hollow_hound', every: 20 } },
    threat: 65, startCash: 2000, modifiers: { night: true },
    waves: [
      { name: 'Hive Mind', speedMul: 1.15, healthMul: 1.26, groups: [
        { enemy: 'shambler', count: 22, delay: 0, interval: 1.2 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'carrion_screamer', count: 1, delay: 8, interval: 24 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Swarm', speedMul: 1.16, healthMul: 1.27, groups: [
        { enemy: 'shambler', count: 18, delay: 0, interval: 1.4, burst: 2 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 7 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 2, delay: 6, interval: 12 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 1 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.9, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 45 },
    supplies: 470,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The old mill is one big nest. Burn it out tonight.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'My grandmother sang of Meridian. A hall of cages in the hill.' },
      { who: 'HALE', text: 'Later, Varga. Something is singing on the bridge.' },
    ],
    map: { x: 820, y: 230 },
  },
  {
    id: 'a2m9', act: 2, number: 9, name: 'The Choir', location: 'bridge', place: 'Millbrook river bridge',
    objective: { kind: 'boss', enemy: 'choir' },
    threat: 68, startCash: 2400,
    waves: [
      { name: 'Overture', speedMul: 1.16, healthMul: 1.27, groups: [
        { enemy: 'shambler', count: 24, delay: 0, interval: 1.1 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'hollow_hound', count: 6, delay: 4, interval: 4.2 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 1 },
        { enemy: 'hollow_hound', count: 2, delay: 8, interval: 12.5 },
      ] },
      { name: 'The Choir', speedMul: 1.16, healthMul: 1.28, groups: [
        { enemy: 'choir', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 20, delay: 0, interval: 2.1 },
        { enemy: 'wraith', count: 4, delay: 18, interval: 9 },
        { enemy: 'stalker', count: 3, delay: 15, interval: 9 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 9 },
        { enemy: 'shambler', count: 6, delay: 16, interval: 3.7, burst: 2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 50 },
    supplies: 600,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The Choir. Every dead thing hears it. Kill it, they go deaf.' },
      { who: 'HALE', text: 'Everything we have, Warden. Everything.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Millbrook is ours. The fog is falling back to the quarry.' },
      { who: 'VARGA', text: 'Past the quarry is Meridian. That is where the cats are.' },
    ],
    map: { x: 860, y: 110 },
  },
  // ---------------------------------------------------------------- Act 3: The Source
  {
    id: 'a3m1', act: 3, number: 1, name: 'Into the Quarry', location: 'quarry', place: 'Harlow quarry road',
    objective: hold, threat: 70, startCash: 2200,
    waves: [
      { name: 'Dust', speedMul: 1.16, healthMul: 1.28, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'hollow_hound', count: 5, delay: 6, interval: 4.8 },
        { enemy: 'spitter', count: 3, delay: 10, interval: 9 },
      ] },
      { name: 'Long Arms', speedMul: 1.17, healthMul: 1.29, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.85 },
        { enemy: 'stalker', count: 6, delay: 8, interval: 4.3 },
        { enemy: 'crimson_brute', count: 1, delay: 14, interval: 1 },
      ] },
      { name: 'Rockfall', speedMul: 1.17, healthMul: 1.3, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.8, burst: 2 },
        { enemy: 'stalker', count: 8, delay: 6, interval: 3.2 },
        { enemy: 'hollow_hound', count: 1, delay: 10, interval: 20 },
        { enemy: 'shambler', count: 6, delay: 16, interval: 2.8, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 55 },
    supplies: 520,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Meridian was a rail and mine station. The fog made it a prison.' },
      { who: 'HALE', text: 'Then we break it open. The quarry road first. Bring explosives.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Make every round count. Juniper is up that road.' },
    ],
    map: { x: 130, y: 565 },
  },
  {
    id: 'a3m2', act: 3, number: 2, name: 'Blasting Charges', location: 'quarry', place: 'Harlow quarry, explosives store',
    objective: { kind: 'protect', asset: 'fuel', name: 'EXPLOSIVES STORE', x: -8, z: 24, health: 1300, share: 0.4 },
    threat: 73, startCash: 2300,
    waves: [
      { name: 'Powder Keg', speedMul: 1.17, healthMul: 1.3, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.9 },
        { enemy: 'stalker', count: 6, delay: 6, interval: 4 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 11.2 },
      ] },
      { name: 'Short Fuse', speedMul: 1.18, healthMul: 1.31, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.8, burst: 2 },
        { enemy: 'spitter', count: 4, delay: 8, interval: 7 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 28 },
        { enemy: 'stalker', count: 6, delay: 16, interval: 3.2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 540,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'PATCHES', text: 'That store can blow the Meridian gate. Or us, if they set it off.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Store is safe. I can build mags and hollow points now. Come see.' },
    ],
    map: { x: 250, y: 530 },
  },
  {
    id: 'a3m3', act: 3, number: 3, name: 'Door Gunner', location: 'railyard', place: "Kestrel's helicopter over the rail yard",
    objective: { kind: 'evacuate', name: 'TRAIN', vehicles: 3, mustSave: 2, health: 1000, speed: 3.2, z: 22, interval: 30, share: 0.4 },
    threat: 76, startCash: 2000, modifiers: { mount: 'chopper' },
    waves: [
      { name: 'Wheels Up', speedMul: 1.18, healthMul: 1.31, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'stalker', count: 8, delay: 6, interval: 3 },
        { enemy: 'spitter', count: 3, delay: 10, interval: 8 },
      ] },
      { name: 'Hot Rails', speedMul: 1.18, healthMul: 1.32, groups: [
        { enemy: 'shambler', count: 44, delay: 0, interval: 0.65, burst: 2 },
        { enemy: 'hollow_hound', count: 6, delay: 4, interval: 4.3 },
        { enemy: 'crimson_brute', count: 1, delay: 10, interval: 28 },
        { enemy: 'hollow_hound', count: 2, delay: 14, interval: 10 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 560,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'KESTREL', text: 'Told you I would fly again. Strap in on the door gun, Warden.' },
      { who: 'HALE', text: 'Cat trains in the yard below. Two of three have to get clear.' },
    ],
    debrief: [
      { who: 'KESTREL', text: 'Nice shooting. Call me when you need the gunship.' },
    ],
    map: { x: 380, y: 610 },
  },
  {
    id: 'a3m4', act: 3, number: 4, name: 'The Yard', location: 'railyard', place: 'Harlow rail yard',
    objective: { kind: 'nests', count: 3, health: 1600, spawn: { id: 'stalker', every: 11 } },
    threat: 79, startCash: 2400,
    waves: [
      { name: 'Sidings', speedMul: 1.18, healthMul: 1.32, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.85 },
        { enemy: 'carrion_screamer', count: 1, delay: 8, interval: 24 },
        { enemy: 'stalker', count: 6, delay: 10, interval: 3.7 },
      ] },
      { name: 'Roundhouse', speedMul: 1.19, healthMul: 1.33, groups: [
        { enemy: 'shambler', count: 36, delay: 0, interval: 0.8, burst: 2 },
        { enemy: 'crimson_brute', count: 1, delay: 8, interval: 24 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.9, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 55 },
    supplies: 580,
    firstClear: { weapons: [], gear: [], recruits: ['rook'] },
    brief: [
      { who: 'VARGA', text: 'Nests in the sidings, and a gold cage in the signal box.' },
    ],
    debrief: [
      { who: 'ROOK', text: 'Rook. Grenadier. Thought nobody was coming. Point me at a crowd.' },
    ],
    map: { x: 470, y: 470 },
  },
  {
    id: 'a3m5', act: 3, number: 5, name: 'Ravager', location: 'railyard', place: 'Harlow rail yard, night',
    objective: hold, threat: 82, startCash: 2500, modifiers: { night: true },
    waves: [
      { name: 'Lights Out', speedMul: 1.19, healthMul: 1.33, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.85 },
        { enemy: 'stalker', count: 8, delay: 6, interval: 3.2 },
        { enemy: 'hollow_hound', count: 1, delay: 12, interval: 20 },
      ] },
      { name: 'Something Big', speedMul: 1.19, healthMul: 1.34, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.8, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 8, interval: 20 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Ravaged', speedMul: 1.2, healthMul: 1.35, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75, burst: 2 },
        { enemy: 'ravager', count: 3, delay: 6, interval: 16 },
        { enemy: 'stalker', count: 8, delay: 10, interval: 3 },
        { enemy: 'carrion_screamer', count: 1, delay: 16, interval: 24 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 60 },
    supplies: 600,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Something big moves in the yard. Do not let it reach the wire.' },
      { who: 'PATCHES', text: 'Heavy ones tonight. A big round settles them.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Ravagers. The fog guards Meridian with its worst now.' },
    ],
    map: { x: 600, y: 540 },
  },
  {
    id: 'a3m6', act: 3, number: 6, name: 'Last Train Out', location: 'railyard', place: 'Harlow rail yard',
    objective: { kind: 'evacuate', name: 'TRAIN', vehicles: 4, mustSave: 3, health: 1100, speed: 3, z: 22, interval: 26, share: 0.4 },
    threat: 85, startCash: 2600, modifiers: { drops: 38 },
    waves: [
      { name: 'All Aboard', speedMul: 1.2, healthMul: 1.35, groups: [
        { enemy: 'shambler', count: 36, delay: 0, interval: 0.8 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 11.2 },
      ] },
      { name: 'Derail', speedMul: 1.2, healthMul: 1.36, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 8, interval: 18 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 24 },
        { enemy: 'shambler', count: 6, delay: 14, interval: 2.9, burst: 3 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 620,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'Last cat trains south. Three of four must leave the yard.' },
    ],
    debrief: [
      { who: 'HALE', text: 'The yard is clear. Nothing left between us and Meridian.' },
    ],
    map: { x: 700, y: 410 },
  },
  {
    id: 'a3m7', act: 3, number: 7, name: 'Meridian Gate', location: 'gate', place: 'Meridian Station, outer gate',
    objective: { kind: 'protect', asset: 'generator', name: 'GATE GENERATOR', x: 7, z: 25, health: 1500, share: 0.4 },
    threat: 88, startCash: 2700,
    waves: [
      { name: 'The Fence', speedMul: 1.2, healthMul: 1.36, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Watchtowers', speedMul: 1.21, healthMul: 1.37, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 6, interval: 16 },
        { enemy: 'carrion_screamer', count: 1, delay: 10, interval: 24 },
        { enemy: 'hollow_hound', count: 2, delay: 14, interval: 12 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 650,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'PATCHES', text: 'The generator holds the gate locks. Keep it up while I cut in.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Gate is open, Warden. Now we empty Meridian.' },
    ],
    map: { x: 620, y: 280 },
  },
  {
    id: 'a3m8', act: 3, number: 8, name: 'The Breach', location: 'gate', place: 'Meridian Station, inner yard, night',
    objective: { kind: 'rescue', cats: 16 },
    threat: 91, startCash: 2800, modifiers: { night: true },
    waves: [
      { name: 'Breach', speedMul: 1.21, healthMul: 1.37, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'crimson_brute', count: 1, delay: 8, interval: 24 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Deep Fog', speedMul: 1.22, healthMul: 1.38, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 6, interval: 14 },
        { enemy: 'stalker', count: 10, delay: 10, interval: 2.4 },
        { enemy: 'carrion_screamer', count: 1, delay: 14, interval: 24 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 60 },
    supplies: 680,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The cage hall is past this yard. Free sixteen cats on the way.' },
      { who: 'GHOST', text: 'Juniper could be in there. Shoot straight.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'I can hear something beating under the hall.' },
    ],
    map: { x: 760, y: 200 },
  },
  {
    id: 'a3m9', act: 3, number: 9, name: 'The Heart', location: 'lab', place: 'Meridian Station, the cage hall',
    objective: { kind: 'boss', enemy: 'heart' },
    threat: 95, startCash: 3200,
    waves: [
      { name: 'Antechamber', speedMul: 1.22, healthMul: 1.38, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'ravager', count: 1, delay: 12, interval: 1 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 12.5 },
      ] },
      { name: 'The Heart', speedMul: 1.22, healthMul: 1.4, groups: [
        { enemy: 'heart', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 36, delay: 0, interval: 1.1 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 28 },
        { enemy: 'shambler', count: 6, delay: 16, interval: 3.7, burst: 2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 65 },
    supplies: 900,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The Heart. It keeps every cage locked. It will not come to you.' },
      { who: 'HALE', text: 'Every gun, every strike, every one of you. End it, Warden.' },
    ],
    debrief: [
      { who: 'HALE', text: 'It is dead. The cages are opening, all of them.' },
      { who: 'VARGA', text: 'Hundreds of cats, Warden. The fog is lifting off the valley.' },
    ],
    map: { x: 850, y: 120 },
  },
  // ---------------------------------------------------------------- Act 4: The Fog Returns
  {
    id: 'a4m1', act: 4, number: 1, name: 'Low Tide', location: 'harbour', place: 'Saltmarsh harbour',
    objective: hold, threat: 98, startCash: 3000,
    waves: [
      { name: 'Mudflats', speedMul: 1.22, healthMul: 1.4, groups: [
        { enemy: 'shambler', count: 36, delay: 0, interval: 0.8 },
        { enemy: 'stalker', count: 8, delay: 6, interval: 3 },
        { enemy: 'spitter', count: 3, delay: 10, interval: 8 },
      ] },
      { name: 'From Below', speedMul: 1.22, healthMul: 1.41, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.8 },
        { enemy: 'lurker', count: 10, delay: 8, interval: 3 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 28 },
      ] },
      { name: 'Harbour Wall', speedMul: 1.23, healthMul: 1.42, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'lurker', count: 12, delay: 6, interval: 2.4 },
        { enemy: 'hollow_hound', count: 2, delay: 12, interval: 11.2 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 70 },
    supplies: 950,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The fog took the seer cats to the coast. Saltmarsh is waking.' },
      { who: 'HALE', text: 'New line, same job. Hold the harbour. Juniper may be out here.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Lurkers. They wait under the mud. Watch the near field too.' },
    ],
    map: { x: 120, y: 560 },
  },
  {
    id: 'a4m2', act: 4, number: 2, name: 'Container Yard', location: 'harbour', place: 'Saltmarsh container yard',
    objective: { kind: 'rescue', cats: 14 },
    threat: 101, startCash: 3100,
    waves: [
      { name: 'Stacks', speedMul: 1.23, healthMul: 1.42, groups: [
        { enemy: 'shambler', count: 36, delay: 0, interval: 0.8 },
        { enemy: 'carrion_screamer', count: 1, delay: 8, interval: 24 },
        { enemy: 'stalker', count: 8, delay: 10, interval: 3 },
      ] },
      { name: 'Quayside', speedMul: 1.23, healthMul: 1.43, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 8, interval: 16 },
        { enemy: 'lurker', count: 10, delay: 12, interval: 2.8 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 70 },
    supplies: 980,
    firstClear: { weapons: ['tesla'], gear: [] },
    brief: [
      { who: 'PATCHES', text: 'Cages stacked in the containers. Free fourteen cats.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Harbour is ours. A storm is coming in off the sea.' },
    ],
    map: { x: 250, y: 460 },
  },
  {
    id: 'a4m3', act: 4, number: 3, name: 'Storm Warning', location: 'harbour', place: 'Saltmarsh harbour, in the storm',
    objective: hold, threat: 104, startCash: 3200, modifiers: { storm: true },
    waves: [
      { name: 'First Squall', speedMul: 1.23, healthMul: 1.43, groups: [
        { enemy: 'hollow_hound', count: 8, delay: 14, interval: 2 },
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'lurker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Lightning', speedMul: 1.24, healthMul: 1.44, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 2.4 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 28 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 70 },
    supplies: 1000,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'PATCHES', text: 'A Tesla bolt jumps to the dead next to it. Fitting weather.' },
      { who: 'HALE', text: 'You only see them when the lightning hits. Make it count.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'If you own that Tesla gun, do not fire it near my whiskers.' },
    ],
    map: { x: 380, y: 560 },
  },
  {
    id: 'a4m4', act: 4, number: 4, name: 'Gull Point', location: 'lighthouse', place: 'Gull Point lighthouse',
    objective: { kind: 'protect', asset: 'generator', name: 'BEACON GENERATOR', x: -7, z: 25, health: 1800, share: 0.4 },
    threat: 107, startCash: 3300,
    waves: [
      { name: 'Rocks', speedMul: 1.24, healthMul: 1.44, groups: [
        { enemy: 'pumpkin_brood', count: 3, delay: 8, interval: 9 },
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'lurker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 11.2 },
      ] },
      { name: 'High Water', speedMul: 1.24, healthMul: 1.45, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 8, interval: 16 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 1020,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'The beacon guides the cat boats home. Keep its generator up.' },
    ],
    debrief: [
      { who: 'KESTREL', text: 'A ship out there with no lights. Cages on the deck.' },
    ],
    map: { x: 480, y: 420 },
  },
  {
    id: 'a4m5', act: 4, number: 5, name: 'Dead Light', location: 'lighthouse', place: 'Gull Point, night',
    objective: hold, threat: 110, startCash: 3400, modifiers: { night: true },
    waves: [
      { name: 'Fog Fall', speedMul: 1.24, healthMul: 1.45, groups: [
        { enemy: 'stalker', count: 5, delay: 12, interval: 5 },
        { enemy: 'shambler', count: 36, delay: 0, interval: 0.8 },
        { enemy: 'wraith', count: 4, delay: 6, interval: 9 },
        { enemy: 'stalker', count: 8, delay: 10, interval: 3 },
      ] },
      { name: 'Grey Air', speedMul: 1.25, healthMul: 1.46, groups: [
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75, burst: 2 },
        { enemy: 'wraith', count: 6, delay: 4, interval: 6.7 },
        { enemy: 'lurker', count: 10, delay: 10, interval: 2.6 },
      ] },
      { name: 'Choked', speedMul: 1.25, healthMul: 1.47, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'wraith', count: 6, delay: 4, interval: 6 },
        { enemy: 'crimson_brute', count: 1, delay: 10, interval: 28 },
        { enemy: 'carrion_screamer', count: 1, delay: 14, interval: 24 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 75 },
    supplies: 1050,
    firstClear: { weapons: [], gear: [], recruits: ['vesna'] },
    brief: [
      { who: 'VARGA', text: 'Wraiths in the sea spray. Kill them far out.' },
      { who: 'HALE', text: 'A gold cage at the foot of the lighthouse.' },
    ],
    debrief: [
      { who: 'DUCHESS', text: 'Duchess. Coastal artillery. My mortar is on the cliff.' },
      { who: 'HALE', text: 'Warden, the radio. Listen. That is a meow. It is Juniper.' },
      { who: 'VARGA', text: 'The ghost ship. She is on it. It is sailing for Fort Ashby.' },
    ],
    map: { x: 600, y: 520 },
  },
  {
    id: 'a4m6', act: 4, number: 6, name: 'Fishing Fleet', location: 'lighthouse', place: 'Gull Point coast road, in the storm',
    objective: { kind: 'evacuate', name: 'TRUCK', vehicles: 4, mustSave: 3, health: 1200, speed: 3, z: 21, interval: 26, share: 0.4 },
    threat: 113, startCash: 3500, modifiers: { storm: true },
    waves: [
      { name: 'Coast Road', speedMul: 1.25, healthMul: 1.47, groups: [
        { enemy: 'carrion_screamer', count: 3, delay: 10, interval: 6 },
        { enemy: 'shambler', count: 38, delay: 0, interval: 0.75 },
        { enemy: 'lurker', count: 12, delay: 6, interval: 2.4 },
        { enemy: 'hollow_hound', count: 2, delay: 10, interval: 11.2 },
      ] },
      { name: 'Breakers', speedMul: 1.25, healthMul: 1.48, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7, burst: 2 },
        { enemy: 'wraith', count: 4, delay: 6, interval: 9 },
        { enemy: 'ravager', count: 2, delay: 10, interval: 16 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 1080,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'DUCHESS', text: 'Point me at the far field, darling. I shall clear it.' },
      { who: 'HALE', text: 'The fishing crews carry cats in their trucks. Get three out.' },
    ],
    debrief: [
      { who: 'DUCHESS', text: 'The mortar stays with me. So do the cushions.' },
    ],
    map: { x: 700, y: 400 },
  },
  {
    id: 'a4m7', act: 4, number: 7, name: 'Fort Ashby', location: 'fort', place: 'Fort Ashby, outer walls',
    objective: { kind: 'nests', count: 4, health: 2200, spawn: { id: 'wraith', every: 14 } },
    threat: 116, startCash: 3600,
    waves: [
      { name: 'The Walls', speedMul: 1.26, healthMul: 1.48, groups: [
        { enemy: 'crimson_brute', count: 2, delay: 16, interval: 14 },
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 2.6 },
        { enemy: 'spitter', count: 4, delay: 10, interval: 7 },
      ] },
      { name: 'Gatehouse', speedMul: 1.26, healthMul: 1.49, groups: [
        { enemy: 'shambler', count: 42, delay: 0, interval: 0.68, burst: 2 },
        { enemy: 'lurker', count: 12, delay: 6, interval: 2.4 },
        { enemy: 'crimson_brute', count: 1, delay: 10, interval: 28 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 75 },
    supplies: 1100,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The fort is a garden of nests. Every one you burst, it clears.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Something huge in the inner yard. It is flowering.' },
    ],
    map: { x: 610, y: 270 },
  },
  {
    id: 'a4m8', act: 4, number: 8, name: 'The Long Storm', location: 'fort', place: 'Fort Ashby, in the storm',
    objective: hold, threat: 119, startCash: 3700, modifiers: { storm: true, drops: 36 },
    waves: [
      { name: 'Downpour', speedMul: 1.26, healthMul: 1.5, groups: [
        { enemy: 'wraith', count: 6, delay: 9, interval: 4 },
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7 },
        { enemy: 'wraith', count: 4, delay: 6, interval: 9 },
        { enemy: 'lurker', count: 12, delay: 8, interval: 2.4 },
      ] },
      { name: 'Gale', speedMul: 1.27, healthMul: 1.51, groups: [
        { enemy: 'shambler', count: 42, delay: 0, interval: 0.66, burst: 2 },
        { enemy: 'ravager', count: 2, delay: 6, interval: 14 },
        { enemy: 'carrion_screamer', count: 1, delay: 10, interval: 24 },
        { enemy: 'hollow_hound', count: 2, delay: 14, interval: 12 },
      ] },
      { name: 'Eye of the Storm', speedMul: 1.27, healthMul: 1.52, groups: [
        { enemy: 'shambler', count: 44, delay: 0, interval: 0.64, burst: 2 },
        { enemy: 'stalker', count: 11, delay: 4, interval: 2.3 },
        { enemy: 'crimson_brute', count: 2, delay: 10, interval: 18 },
        { enemy: 'wraith', count: 4, delay: 14, interval: 7.5 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 80 },
    supplies: 1150,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'The storm will not let up and neither will they. Hold.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'The Bloom is waiting in the yard. Burst its pods first.' },
    ],
    map: { x: 760, y: 190 },
  },
  {
    id: 'a4m9', act: 4, number: 9, name: 'The Bloom', location: 'fort', place: 'Fort Ashby, inner yard',
    objective: { kind: 'boss', enemy: 'bloom' },
    threat: 122, startCash: 4200,
    waves: [
      { name: 'Petals', speedMul: 1.27, healthMul: 1.52, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7 },
        { enemy: 'lurker', count: 12, delay: 6, interval: 2.4 },
        { enemy: 'ravager', count: 1, delay: 12, interval: 1 },
        { enemy: 'wraith', count: 4, delay: 10, interval: 7.5 },
      ] },
      { name: 'The Bloom', speedMul: 1.27, healthMul: 1.54, groups: [
        { enemy: 'bloom', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 38, delay: 0, interval: 1.1 },
        { enemy: 'crimson_brute', count: 1, delay: 12, interval: 28 },
        { enemy: 'stalker', count: 10, delay: 16, interval: 2.6 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 80 },
    supplies: 1400,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The Bloom. Its pods shield it. Burst them, then the head.' },
      { who: 'HALE', text: 'The ghost ship is moored behind it. Bring them home.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'The Bloom is ash. The ship is ours. Cats in every hold.' },
    ],
    map: { x: 850, y: 110 },
  },
  {
    id: 'a4m10', act: 4, number: 10, name: 'The Gorger', location: 'fort', place: 'Fort Ashby, the gate',
    objective: { kind: 'boss', enemy: 'gorger' },
    threat: 130, startCash: 4500,
    waves: [
      { name: 'Gorged', speedMul: 1.3, healthMul: 1.55, groups: [
        { enemy: 'shambler', count: 40, delay: 0, interval: 0.7 },
        { enemy: 'lurker', count: 10, delay: 6, interval: 2.4 },
        { enemy: 'crimson_brute', count: 1, delay: 10, interval: 24 },
      ] },
      { name: 'The Gorger', speedMul: 1.3, healthMul: 1.58, groups: [
        { enemy: 'gorger', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 38, delay: 0, interval: 1.1 },
        { enemy: 'stalker', count: 8, delay: 16, interval: 2.8 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 80 },
    supplies: 1500,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'The Gorger. Keep the wire between you and its arms.' },
      { who: 'HALE', text: 'Then we make it stop, Warden.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'It is down. The fog is thinning over the whole coast.' },
      { who: 'GHOST', text: 'No Juniper on the ship. The seers keep staring at the summit.' },
    ],
    map: { x: 760, y: 250 },
  },

  // ================================================================ ACT 5: NO RETREAT
  {
    id: 'a5m1', act: 5, number: 1, name: 'The High Road', location: 'highway', place: 'Pass road, lower bend',
    objective: hold,
    threat: 134, startCash: 4600,
    waves: [
      { name: 'Climb', speedMul: 1.28, healthMul: 1.57, groups: [
        { enemy: 'shambler', count: 28, delay: 0, interval: 1.0 },
        { enemy: 'hollow_hound', count: 8, delay: 6, interval: 3.6 },
        { enemy: 'stalker', count: 6, delay: 12, interval: 5 },
      ] },
      { name: 'Switchback', speedMul: 1.29, healthMul: 1.58, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'brute', count: 2, delay: 6, interval: 20 },
        { enemy: 'stalker', count: 6, delay: 10, interval: 5 },
        { enemy: 'wraith', count: 5, delay: 14, interval: 6 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 73 },
    supplies: 1500,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'The seers were right. The fog comes from the summit.' },
      { who: 'VARGA', text: 'The last cages are up there. Juniper with them, I am sure of it.' },
    ],
    debrief: [
      { who: 'KESTREL', text: 'First bend is ours. It gets steeper, and so do they.' },
    ],
    map: { x: 120, y: 580 },
  },
  {
    id: 'a5m2', act: 5, number: 2, name: 'Rockfall', location: 'quarry', place: 'Summit generator',
    objective: { kind: 'protect', asset: 'generator', name: 'GENERATOR', x: -8, z: 23, health: 1500, share: 0.4 },
    threat: 137, startCash: 4700,
    waves: [
      { name: 'Loose Stone', speedMul: 1.29, healthMul: 1.59, groups: [
        { enemy: 'shambler', count: 28, delay: 0, interval: 1.0 },
        { enemy: 'crimson_brute', count: 2, delay: 6, interval: 20 },
        { enemy: 'hollow_hound', count: 8, delay: 10, interval: 4 },
      ] },
      { name: 'Landslide', speedMul: 1.30, healthMul: 1.60, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'brute', count: 2, delay: 4, interval: 22 },
        { enemy: 'pumpkin_brood', count: 2, delay: 12, interval: 20 },
        { enemy: 'stalker', count: 8, delay: 14, interval: 4 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 1520,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'PATCHES', text: 'No generator, no floodlights. Some of them will go for it.' },
    ],
    debrief: [
      { who: 'PATCHES', text: 'Lights stay on. I could kiss this machine.' },
    ],
    map: { x: 250, y: 480 },
  },
  {
    id: 'a5m3', act: 5, number: 3, name: 'Dead Convoy', location: 'bridge', place: 'Gorge bridge',
    objective: { kind: 'evacuate', name: 'TRUCK', vehicles: 4, mustSave: 3, health: 760, speed: 2.9, z: 19, interval: 28, share: 0.3 },
    threat: 140, startCash: 4800, modifiers: { mount: 'truck' },
    waves: [
      { name: 'First Trucks', speedMul: 1.29, healthMul: 1.61, groups: [
        { enemy: 'shambler', count: 28, delay: 0, interval: 1.0 },
        { enemy: 'stalker', count: 8, delay: 6, interval: 4 },
        { enemy: 'carrion_screamer', count: 2, delay: 10, interval: 20 },
      ] },
      { name: 'Last Across', speedMul: 1.30, healthMul: 1.62, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'hollow_hound', count: 12, delay: 4, interval: 2.8 },
        { enemy: 'brute', count: 2, delay: 10, interval: 20 },
        { enemy: 'crimson_brute', count: 1, delay: 24, interval: 1 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'saveAll' },
    supplies: 1540,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'DIESEL', text: 'Hop in the back, Warden. I drive, you shoot.' },
      { who: 'HALE', text: 'Village trucks full of cats. Get three of four over the gorge.' },
    ],
    debrief: [
      { who: 'DIESEL', text: 'Convoy across. Truck needs a hug. And a mechanic.' },
    ],
    map: { x: 380, y: 560 },
  },
  {
    id: 'a5m4', act: 5, number: 4, name: 'The Narrows', location: 'railyard', place: 'Tunnel mouth',
    objective: hold,
    threat: 143, startCash: 4900, modifiers: { night: true },
    waves: [
      { name: 'Echoes', speedMul: 1.30, healthMul: 1.63, groups: [
        { enemy: 'shambler', count: 28, delay: 0, interval: 1.0 },
        { enemy: 'wraith', count: 8, delay: 6, interval: 5 },
        { enemy: 'lurker', count: 10, delay: 10, interval: 3 },
      ] },
      { name: 'No Light', speedMul: 1.31, healthMul: 1.64, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'wraith', count: 8, delay: 4, interval: 4.5 },
        { enemy: 'stalker', count: 8, delay: 10, interval: 4 },
        { enemy: 'carrion_screamer', count: 2, delay: 16, interval: 18 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 82 },
    supplies: 1560,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Black in the tunnel mouth, and the Wraiths like it. Use flares.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'Something in that tunnel was calling them. It has stopped.' },
    ],
    map: { x: 460, y: 420 },
  },
  {
    id: 'a5m5', act: 5, number: 5, name: 'Summit Village', location: 'town', place: 'Hochfeld square',
    objective: { kind: 'rescue', cats: 18 },
    threat: 146, startCash: 5000,
    waves: [
      { name: 'Empty Streets', speedMul: 1.30, healthMul: 1.65, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'ravager', count: 2, delay: 6, interval: 24 },
        { enemy: 'hollow_hound', count: 10, delay: 10, interval: 3.4 },
      ] },
      { name: 'Square One', speedMul: 1.31, healthMul: 1.66, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.9 },
        { enemy: 'crimson_brute', count: 3, delay: 4, interval: 16 },
        { enemy: 'pumpkin_brood', count: 2, delay: 12, interval: 18 },
        { enemy: 'stalker', count: 8, delay: 14, interval: 4 },
      ] },
      { name: 'Bells', speedMul: 1.32, healthMul: 1.67, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.9 },
        { enemy: 'brute', count: 3, delay: 6, interval: 16 },
        { enemy: 'carrion_screamer', count: 3, delay: 10, interval: 14 },
        { enemy: 'lurker', count: 10, delay: 16, interval: 2.8 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'assetHealth', fraction: 0.6 },
    supplies: 1580,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'MEATBALL', text: 'Cages all over the village square. Meatball counts eighteen.' },
      { who: 'ROOK', text: 'Pale ones on the rooftops. They will grab and run.' },
    ],
    debrief: [
      { who: 'GHOST', text: 'Every bell in the village rang at the end. I heard hers too.' },
    ],
    map: { x: 590, y: 500 },
  },
  {
    id: 'a5m6', act: 5, number: 6, name: 'Whiteout', location: 'gate', place: 'Frontier gate',
    objective: hold,
    threat: 149, startCash: 5100, modifiers: { storm: true, drops: 34 },
    waves: [
      { name: 'Sleet', speedMul: 1.31, healthMul: 1.67, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'stalker', count: 10, delay: 6, interval: 3.6 },
        { enemy: 'wraith', count: 6, delay: 12, interval: 6 },
      ] },
      { name: 'Blind', speedMul: 1.32, healthMul: 1.68, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.9 },
        { enemy: 'crimson_brute', count: 3, delay: 6, interval: 16 },
        { enemy: 'hollow_hound', count: 12, delay: 10, interval: 2.6 },
        { enemy: 'carrion_screamer', count: 2, delay: 14, interval: 20 },
      ] },
      { name: 'Break in the Weather', speedMul: 1.33, healthMul: 1.69, groups: [
        { enemy: 'shambler', count: 34, delay: 0, interval: 0.88 },
        { enemy: 'ravager', count: 3, delay: 4, interval: 16 },
        { enemy: 'lurker', count: 12, delay: 10, interval: 2.4 },
        { enemy: 'pumpkin_brood', count: 2, delay: 18, interval: 18 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 88 },
    supplies: 1600,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'KESTREL', text: 'Storm over the gate. I cannot see the ground. You will have to.' },
    ],
    debrief: [
      { who: 'KESTREL', text: 'Cloud is lifting. A lot of something is coming up the far side.' },
    ],
    map: { x: 700, y: 370 },
  },
  {
    id: 'a5m7', act: 5, number: 7, name: 'Signal Fire', location: 'fort', place: 'Watch fort',
    objective: { kind: 'nests', count: 3, health: 3200, spawn: { id: 'stalker', every: 7 } },
    threat: 152, startCash: 5200,
    waves: [
      { name: 'Kindling', speedMul: 1.31, healthMul: 1.69, groups: [
        { enemy: 'shambler', count: 30, delay: 0, interval: 0.95 },
        { enemy: 'brute', count: 2, delay: 8, interval: 22 },
        { enemy: 'wraith', count: 6, delay: 12, interval: 6 },
      ] },
      { name: 'Blaze', speedMul: 1.32, healthMul: 1.70, groups: [
        { enemy: 'shambler', count: 32, delay: 0, interval: 0.9 },
        { enemy: 'crimson_brute', count: 3, delay: 6, interval: 16 },
        { enemy: 'hollow_hound', count: 10, delay: 10, interval: 3 },
        { enemy: 'carrion_screamer', count: 2, delay: 14, interval: 18 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 91 },
    supplies: 1620,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'HALE', text: 'Three nests ring the watch fort. Burst them, light the fire.' },
    ],
    debrief: [
      { who: 'VARGA', text: 'The valley sees our fire. So does something much bigger.' },
    ],
    map: { x: 620, y: 235 },
  },
  {
    id: 'a5m8', act: 5, number: 8, name: 'Twin Giants', location: 'farm', place: 'The pass farm',
    objective: { kind: 'boss', enemy: 'gorger' },
    threat: 156, startCash: 5600,
    waves: [
      { name: 'The First Giant', speedMul: 1.32, healthMul: 1.71, groups: [
        { enemy: 'colossus', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 30, delay: 0, interval: 1.2 },
        { enemy: 'stalker', count: 8, delay: 14, interval: 5 },
        { enemy: 'hollow_hound', count: 8, delay: 22, interval: 5 },
      ] },
      { name: 'The Second', speedMul: 1.33, healthMul: 1.72, groups: [
        { enemy: 'gorger', count: 1, delay: 3, interval: 1 },
        { enemy: 'shambler', count: 30, delay: 0, interval: 1.3 },
        { enemy: 'wraith', count: 6, delay: 12, interval: 9 },
        { enemy: 'brute', count: 2, delay: 24, interval: 26 },
      ] },
    ],
    issue: { weapons: [], gear: [] },
    bonus: { kind: 'headshots', count: 94 },
    supplies: 2200,
    firstClear: { weapons: [], gear: [] },
    brief: [
      { who: 'VARGA', text: 'Two giants guard the last cage. Juniper is in it.' },
      { who: 'HALE', text: 'Everything you have, Warden. Bring her home.' },
    ],
    debrief: [
      { who: 'HALE', text: 'Both down. Nothing in the pass but snow. Go get her, Warden.' },
    ],
    map: { x: 820, y: 150 },
  },
];

/** Stars needed across earlier acts before an act's first mission opens. */
export const ACT_STAR_GATE: Record<number, number> = { 2: 15, 3: 33, 4: 55, 5: 76 };
export const ACT_NAMES: Record<number, string> = { 1: 'HOLD THE LINE', 2: 'PUSH THE FOG', 3: 'THE SOURCE', 4: 'THE FOG RETURNS', 5: 'NO RETREAT' };

/** The gear every new player starts with. */
export const STARTING_GEAR: GearId[] = ['defense:repair'];

export function missionById(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function missionIndex(id: string): number {
  return MISSIONS.findIndex((m) => m.id === id);
}

// Every battle gets its cages (data/cages.ts).
MISSIONS.forEach((m, i) => { m.waves = cagesFor(m, i); });

/**
 * Rescue first: every campaign battle is won by bringing cats home as the waves end: 60% of the
 * cats in its cages, or the number a rescue battle names itself (never more than its cages hold).
 */
for (const m of MISSIONS) {
  if (m.mode) continue;
  const cats = m.waves.reduce((n, w) => n + (w.cages ?? []).reduce((k, c) => k + c.cats, 0), 0);
  m.catGoal = m.objective.kind === 'rescue' ? Math.min(m.objective.cats, cats) : Math.ceil(0.6 * cats);
}

/** Every wave of the campaign in order, so "new enemy" banners know what came in earlier missions. */
const CAMPAIGN_WAVES: WaveDef[] = MISSIONS.flatMap((m) => m.waves);

/** Enemy ids met for the first time in `wave` (1-based) of `missionId`. */
export function newEnemiesInMissionWave(missionId: string, wave: number): string[] {
  const i = missionIndex(missionId);
  if (i < 0) return [];
  const offset = MISSIONS.slice(0, i).reduce((n, m) => n + m.waves.length, 0);
  return newEnemiesInWave(offset + wave - 1, CAMPAIGN_WAVES);
}

export function objectiveText(o: Objective): string {
  switch (o.kind) {
    case 'hold':
      return 'Hold the line';
    case 'protect':
      return `Protect the ${o.name.toLowerCase()}`;
    case 'evacuate':
      return `Get ${o.mustSave} of ${o.vehicles} ${plural(o.name).toLowerCase()} through`;
    case 'boss':
      return `Kill ${ENEMIES[o.enemy]?.name ?? 'the boss'}`;
    case 'nests':
      return `Destroy ${o.count} fog nests`;
    case 'rescue':
      return `Free ${o.cats} cats`;
  }
}

/** "BUS" → "BUSES", "TRUCK" → "TRUCKS". */
export function plural(name: string): string {
  return /(S|SH|CH|X)$/i.test(name) ? `${name}ES` : `${name}S`;
}
