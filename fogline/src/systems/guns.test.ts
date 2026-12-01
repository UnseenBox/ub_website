import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../data/missions';
import { MOUNTED_WEAPONS, WEAPONS } from '../data/weapons';
import { GUN_PRICE } from '../data/workshop';
import {
  LOADOUT_WEAPONS, MissionResult, applyResult, buyGun, gunStatus, gunsForSale, isGunUnlocked, missionArsenal,
  ownedWeapons, resolveLoadout, weaponUnlockMission,
} from './Campaign';
import { defaultProfile, parseProfile } from './Profile';

const win = (over: Partial<MissionResult> = {}): MissionResult => ({
  victory: true, wavesCleared: 3, totalWaves: 3, kills: 30, headshots: 20, accuracy: 0.6, bunkerFraction: 0.9,
  supportsUsed: [], earned: 500, assetFraction: 1, saved: 3, vehicles: 3, ...over,
});

const gunsBought = WEAPONS.filter((w) => w.price > 0);

describe('guns are unlocked by progress, then bought', () => {
  it('gives every gun but the starter one price and one mission that unlocks it', () => {
    for (const w of gunsBought) {
      expect(GUN_PRICE[w.id], w.id).toBeGreaterThan(0);
      expect(MISSIONS.filter((m) => m.firstClear.weapons.includes(w.id)), w.id).toHaveLength(1);
    }
    expect(GUN_PRICE.service).toBeUndefined();
  });

  it('never lends a gun: a mission issues none', () => {
    for (const m of MISSIONS) expect(m.issue.weapons.filter((w) => !MOUNTED_WEAPONS.includes(w)), m.id).toEqual([]);
  });

  it('starts every gun locked but the service rifle', () => {
    const p = defaultProfile();
    for (const w of gunsBought) {
      expect(isGunUnlocked(p, w.id), w.id).toBe(false);
      expect(gunStatus(p, w.id).status, w.id).toBe('locked');
    }
    expect(gunStatus(p, 'service').status).toBe('owned');
    expect(gunsForSale(p)).toEqual([]);
    p.supplies = 1e6;
    expect(buyGun(p, 'm4')).toBe('locked');
    expect(ownedWeapons(p)).toEqual(['service']);
    expect(p.supplies).toBe(1e6);
  });

  it('unlocks a gun on the win without handing it over', () => {
    const p = defaultProfile();
    const o = applyResult(p, MISSIONS[0], win());
    expect(o.unlockedWeapons).toEqual(['m4']);
    expect(isGunUnlocked(p, 'm4')).toBe(true);
    expect(ownedWeapons(p)).toEqual(['service']);
    expect(gunsForSale(p)).toEqual(['m4']);
    expect(missionArsenal(p, MISSIONS[1]).weapons).toEqual(['service']);
    // winning again announces nothing new
    expect(applyResult(p, MISSIONS[0], win()).unlockedWeapons).toEqual([]);
  });

  it('unlocks nothing on a loss', () => {
    const p = defaultProfile();
    expect(applyResult(p, MISSIONS[0], win({ victory: false, wavesCleared: 1 })).unlockedWeapons).toEqual([]);
    expect(isGunUnlocked(p, 'm4')).toBe(false);
  });

  it('can be bought once, for its price, and is then carried', () => {
    const p = defaultProfile();
    applyResult(p, MISSIONS[0], win());
    p.supplies = GUN_PRICE.m4 - 1;
    expect(gunStatus(p, 'm4')).toEqual({ cost: GUN_PRICE.m4, status: 'supplies' });
    expect(buyGun(p, 'm4')).toBe('supplies');
    expect(ownedWeapons(p)).toEqual(['service']);
    p.supplies = GUN_PRICE.m4 + 5;
    expect(buyGun(p, 'm4')).toBe('ok');
    expect(p.supplies).toBe(5);
    expect(ownedWeapons(p)).toEqual(['service', 'm4']);
    expect(resolveLoadout(p).weapons).toEqual(['service', 'm4']);
    expect(missionArsenal(p, MISSIONS[1]).weapons).toEqual(['service', 'm4']);
    expect(gunStatus(p, 'm4').status).toBe('owned');
    expect(buyGun(p, 'm4')).toBe('owned');
    expect(p.supplies).toBe(5);
    // it survives a save
    expect(ownedWeapons(parseProfile(JSON.stringify(p))!)).toEqual(['service', 'm4']);
  });

  it('puts a new gun in the loadout, giving up the service rifle when the keys are full', () => {
    const p = defaultProfile();
    for (const m of MISSIONS) applyResult(p, m, win());
    p.supplies = 1e6;
    for (const id of ['m4', 'shotgun', 'm249']) buyGun(p, id);
    expect(resolveLoadout(p).weapons).toHaveLength(LOADOUT_WEAPONS);
    buyGun(p, 'tesla');
    const carried = resolveLoadout(p).weapons;
    expect(carried).toContain('tesla');
    expect(carried).not.toContain('service');
    buyGun(p, 'm82');
    expect(resolveLoadout(p).weapons).toContain('m82');
    expect(resolveLoadout(p).weapons).toHaveLength(LOADOUT_WEAPONS);
  });

  it('unlocks each gun by the mission before it used to be handed out, cheapest first', () => {
    const order = ['m4', 'shotgun', 'm249', 'm32', 'm82', 'tesla'];
    expect(order.map((id) => weaponUnlockMission(id)!.id)).toEqual(['a1m1', 'a1m3', 'a1m5', 'a1m6', 'a2m1', 'a4m2']);
    for (let i = 1; i < order.length; i++) expect(GUN_PRICE[order[i]]).toBeGreaterThan(GUN_PRICE[order[i - 1]]);
  });

  it('can afford each gun by the time it unlocks, buying guns before anything else', () => {
    const p = defaultProfile();
    for (const m of MISSIONS) {
      // a modest player: two stars each time
      applyResult(p, m, win({ headshots: 0, assetFraction: 0, saved: 0 }));
      for (const id of gunsForSale(p)) expect(buyGun(p, id), `${id} after ${m.id}: ${p.supplies}`).toBe('ok');
    }
    expect(ownedWeapons(p)).toHaveLength(WEAPONS.length - MOUNTED_WEAPONS.length);
  });

  it('keeps the guns an older save already owns', () => {
    const old = parseProfile(JSON.stringify({ version: 2, weapons: ['m4', 'shotgun'] }))!;
    expect(ownedWeapons(old)).toEqual(['service', 'm4', 'shotgun']);
    expect(gunStatus(old, 'm4').status).toBe('owned');
  });
});
