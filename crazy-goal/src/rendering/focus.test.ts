import { describe, expect, it } from 'vitest';
import { focusFor } from './focus';

const ball = { x: 800, y: 2000, vx: 100, vy: -400 };
const goal = { x: 800, y: 170 };
describe('focusFor', () => {
  it('waiting: the kicker spot moved toward the goal by a quarter of the view height', () => {
    expect(focusFor('ready', { x: 800, y: 2000 }, ball, goal, 1000)).toEqual({ x: 800, y: 1750 });
    expect(focusFor('aiming', { x: 800, y: 2000 }, ball, goal, 1000)).toEqual({ x: 800, y: 1750 });
  });
  it('flight leads the ball by 0.25 s of its velocity', () => {
    expect(focusFor('flight', { x: 0, y: 0 }, ball, goal, 1000)).toEqual({ x: 825, y: 1900 });
  });
  it('a goal looks at the goal mouth', () => {
    expect(focusFor('goal', { x: 0, y: 0 }, ball, goal, 1000)).toEqual({ x: 800, y: 170 });
  });
  it('a pass looks at the receiver spot, not at the ball and not up the pitch from him', () => {
    expect(focusFor('received', { x: 500, y: 900 }, ball, goal, 1000)).toEqual({ x: 500, y: 900 });
  });
});
