import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { LEVELS } from '../../data/levels/matches';
import { Ball } from '../ball/Ball';
import { lookDrawer } from '../rendering/MechanicArt';
import { Level } from './Level';
import type { LevelDefinition } from './LevelDefinition';
import { LOOK_TYPE } from './looks';
import type { MechEvent } from '../mechanics/Mechanic';
import { FIXED_DT } from '../physics/PhysicsWorld';

const looked = LEVELS.flatMap((def) => def.mechanics.filter((x) => x.look).map((x) => ({ id: def.id, look: x.look!, type: x.type })));

describe('crazy-element looks', () => {
  it('each look sits on the mechanic it dresses', () => {
    for (const l of looked) expect(LOOK_TYPE[l.look], `${l.id} ${l.look}`).toBe(l.type);
  });

  it('every look in the game is drawn', () => {
    for (const l of looked) expect(lookDrawer(l.look), `${l.id} ${l.look}`).not.toBeNull();
    for (const look of ['mimi', 'mower', 'mud', 'drum'] as const) expect(lookDrawer(look), look).not.toBeNull();
  });

  it('a hit tells which look was hit, so it sounds right', () => {
    const def: LevelDefinition = { id: 'd', name: 'd', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [{ type: 'bumper', ...m(0, 8), look: 'drum' }], stars: [1, 1], tier: 1 };
    const level = new Level(def);
    const ball = new Ball(m(0, 9.5).x, m(0, 9.5).y).body;
    ball.vy = -900;
    const heard: MechEvent[] = [];
    for (let i = 0; i < 60; i++) level.step(ball, FIXED_DT, true, null, (e) => heard.push(e));
    expect(heard.find((e) => e.kind === 'bumper')?.look).toBe('drum');
  });
});
