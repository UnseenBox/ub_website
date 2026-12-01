import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../data/enemies';
import { FIELD, VIEW } from '../game/config';
import { breakTricks, newTrick, runTricks, startTricks, throwBack } from './tricks';
import type { Zombie } from './Zombie';

const FRAME = 1 / 60;
/** Dice that always come up low: every chance succeeds, every range starts at its near end. */
const low = (): number => 0.01;
const never = (): number => 0.99;

/** Just enough of a monster for its tricks to run on. */
function monster(id: string, z: number, rng = low) {
  const def = ENEMIES[id];
  const m = {
    def, state: 'walk', z, x: 0, laneX: 0, spawnX: 0, targetX: 0, stopZ: FIELD.attackZ, goal: null as unknown,
    hp: def.health, maxHp: def.health, channelLeft: 0, channelKind: null as string | null, staggerLeft: 0, slowLeft: 0, revealLeft: 0,
    legsHurtLeft: 0, hidden: false, veil: 1, lift: 0, squash: 0, pop: 0, swerve: 0, frenzied: false, action: null as string | null,
    trick: newTrick(), moves: [] as string[], stunned: 0,
    windUp(kind: string, seconds: number) { this.moves.push(kind); this.channelKind = kind; this.channelLeft = seconds; },
    stun(seconds: number) { this.stunned = seconds; },
    bite() { this.state = 'attack'; },
    moveLane(x: number) { this.x = this.laneX = x; },
    surface() { this.state = 'walk'; },
  };
  startTricks(m as unknown as Zombie, rng);
  return m;
}

type Monster = ReturnType<typeof monster>;
/** Runs `seconds` of tricks, walking it in and counting its wind-ups down meanwhile. */
function run(m: Monster, seconds: number, speed = 0, rng = low, see: (t: number) => void = () => {}): void {
  for (let t = 0; t < seconds; t += FRAME) {
    if (m.channelLeft > 0) {
      m.channelLeft = Math.max(0, m.channelLeft - FRAME);
      if (m.channelLeft === 0) m.channelKind = null;
    }
    const busy = runTricks(m as unknown as Zombie, FRAME, rng);
    if (!busy && m.state === 'walk' && m.channelLeft <= 0) m.z = Math.max(m.stopZ, m.z - speed * FRAME);
    see(t);
  }
}

/** A monster already striking at the wire. */
function atTheWire(id: string, rng = low): Monster {
  const m = monster(id, FIELD.attackZ, rng);
  m.state = 'attack';
  return m;
}

describe('climbing the cover', () => {
  const climbers = ['shambler', 'stalker', 'lurker'];

  it('is what Shamblers, Stalkers and Lurkers do at the wire', () => {
    for (const id of climbers) expect(ENEMIES[id].special?.climb, id).toBeDefined();
  });

  it('hauls itself up close, looms with a warning, then strikes and drops back', () => {
    for (const id of climbers) {
      const climb = ENEMIES[id].special!.climb!;
      const m = atTheWire(id);
      let closest = m.z, moved = 0, warned = 0;
      const seen: number[] = [];
      run(m, climb.after[1] + climb.seconds + 2, 0, low, () => {
        closest = Math.min(closest, m.z);
        moved = Math.max(moved, Math.abs(m.lift));
        if (m.channelKind === 'grab') {
          warned += FRAME;
          // where its head is on the screen as it looms
          const head = ENEMIES[id].height * 0.9 + m.lift;
          seen.push(VIEW.horizonY + (VIEW.focal * (VIEW.camHeight - head)) / m.z);
        }
      });
      expect(m.moves, id).toEqual(['grab']);
      expect(closest, id).toBeCloseTo(m.stopZ - climb.closer);
      expect(moved, id).toBeGreaterThan(0.1);
      for (const y of [Math.min(...seen), Math.max(...seen)]) {
        expect(y, `${id}'s head stays on screen`).toBeGreaterThan(70);
        expect(y, id).toBeLessThan(VIEW.wallTop - 120);
      }
      // time enough to put a bullet in its head
      expect(warned, id).toBeGreaterThanOrEqual(1.2);
      expect(m.z, id).toBeCloseTo(m.stopZ);
      expect(m.lift, id).toBe(0);
    }
  });

  it('tries it once, and not always', () => {
    const m = atTheWire('shambler', never);
    run(m, 20, 0, never);
    expect(m.moves).toEqual([]);
    const keen = atTheWire('shambler');
    run(keen, 30);
    expect(keen.moves).toEqual(['grab']);
  });

  it('is thrown back off the cover by a shot that breaks it, and stands dazed', () => {
    const m = atTheWire('stalker');
    run(m, 10, 0, low, () => {
      if (m.channelKind === 'grab' && m.trick.phase === 'loom' && m.stunned === 0) throwBack(m as unknown as Zombie);
    });
    expect(m.stunned).toBeGreaterThan(0.5);
    expect(m.z).toBeGreaterThan(m.stopZ + 1);
    expect(m.state).toBe('walk');
    expect(m.lift).toBe(0);
  });

  it('is left back at the wire if anything else breaks it off', () => {
    const m = atTheWire('shambler');
    run(m, 6, 0, low, () => {
      if (m.trick.phase === 'loom') {
        breakTricks(m as unknown as Zombie);
        m.channelLeft = 0;
        m.channelKind = null;
      }
    });
    expect(m.z).toBeCloseTo(m.stopZ);
    expect(m.lift).toBe(0);
  });
});

describe('hurled wreckage', () => {
  it('is what the Brutes and the Colossus do', () => {
    for (const id of ['brute', 'ravager', 'colossus']) expect(ENEMIES[id].special?.hurl, id).toBeDefined();
  });

  it('stops to heave it from mid field, again and again', () => {
    const hurl = ENEMIES.brute.special!.hurl!;
    const m = monster('brute', hurl.from - 1);
    m.trick.wait = 1e9; // no roaring in this test
    run(m, hurl.every * 2 + 4);
    expect(m.moves.filter((x) => x === 'hurl').length).toBeGreaterThanOrEqual(2);
  });

  it('is not thrown from out in the fog, nor from right at the wire', () => {
    const hurl = ENEMIES.brute.special!.hurl!;
    for (const z of [hurl.from + 6, hurl.to - 1]) {
      const m = monster('brute', z);
      m.trick.wait = 1e9;
      run(m, 20);
      expect(m.moves, `at ${z}`).not.toContain('hurl');
    }
  });
});

describe('frenzy', () => {
  it('takes a badly hurt Shambler or Lurker once, and makes it run', () => {
    for (const id of ['shambler', 'lurker']) {
      const f = ENEMIES[id].special!.frenzy!;
      expect(f.speed).toBeGreaterThanOrEqual(1.8);
      const m = monster(id, 30);
      run(m, 1);
      expect(m.frenzied, id).toBe(false);
      m.hp = m.maxHp * (f.below - 0.05);
      m.action = null;
      run(m, FRAME * 2);
      expect(m.frenzied, id).toBe(true);
      expect(m.action, id).toBe('frenzy');
      // a shot to the legs ends it, and it does not start again
      m.frenzied = false;
      run(m, 2);
      expect(m.frenzied, id).toBe(false);
    }
  });

  it('does not take every one of them', () => {
    const m = monster('shambler', 30, never);
    m.hp = 1;
    run(m, 2, 0, never);
    expect(m.frenzied).toBe(false);
  });
});

describe('the Pumpkin Brood', () => {
  it('bursts when it dies and hurts the dead around it', () => {
    const blast = ENEMIES.pumpkin_brood.special!.deathBlast!;
    expect(blast.radius).toBeGreaterThan(3);
    expect(blast.damage).toBeGreaterThanOrEqual(ENEMIES.shambler.health * 2);
  });
});

describe('a boss that fights from out in the yard', () => {
  it('stops to strike from range before it reaches the line it would claw from', () => {
    const shooters = Object.values(ENEMIES).filter((e) => e.boss && e.special?.ranged);
    expect(shooters.map((e) => e.id).sort()).toEqual(['bloom', 'gorger', 'heart']);
    for (const e of shooters) expect(e.special!.ranged!.stopRange[0], e.id).toBeGreaterThan(e.boss!.stopZ);
  });
});

describe('blows at the wire', () => {
  it('land each in their own way', () => {
    const styles = new Set(Object.values(ENEMIES).map((e) => e.strike));
    expect(styles).toEqual(new Set(['claws', 'bite', 'slam', 'splash']));
    expect(ENEMIES.hollow_hound.strike).toBe('bite');
    expect(ENEMIES.brute.strike).toBe('slam');
  });
});
