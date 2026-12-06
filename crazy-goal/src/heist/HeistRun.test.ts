import { describe, expect, it } from 'vitest';
import { HEIST_JOBS } from '../../data/levels/heistJobs';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { HeistRun, type JobStore } from './HeistRun';

const memory = (seed: Record<string, string> = {}): JobStore & { data: Record<string, string> } => ({
  data: seed,
  getItem(key) {
    return this.data[key] ?? null;
  },
  setItem(key, value) {
    this.data[key] = value;
  },
});

const jobs = (n: number): LevelDefinition[] => HEIST_JOBS.slice(0, n);

describe('the heist run', () => {
  it('starts a new player on the first job, with nothing after it open yet', () => {
    const run = new HeistRun(jobs(3), memory());
    expect(run.start().id).toBe(HEIST_JOBS[0].id);
    expect(run.hasNext()).toBe(false);
    expect(run.label()).toBe('JOB 1/3');
  });

  it('opens the next job on a first win, and goes on to it', () => {
    const run = new HeistRun(jobs(3), memory());
    run.start();
    expect(run.clear(2)).toBe(true);
    expect(run.hasNext()).toBe(true);
    expect(run.next()?.id).toBe(HEIST_JOBS[1].id);
    expect(run.label()).toBe('JOB 2/3');
  });

  it('opens nothing more on a second win of the same job', () => {
    const run = new HeistRun(jobs(3), memory());
    run.start();
    run.clear(1);
    expect(run.clear(3)).toBe(false);
  });

  it('keeps the best stars of each job', () => {
    const store = memory();
    const run = new HeistRun(jobs(3), store);
    run.start();
    run.clear(3);
    run.clear(1);
    expect(new HeistRun(jobs(3), store).stars(HEIST_JOBS[0].id)).toBe(3);
  });

  it('brings a returning player back to the furthest job reached', () => {
    const store = memory();
    const first = new HeistRun(jobs(3), store);
    first.start();
    first.clear(1);
    first.next();
    first.clear(1);
    expect(new HeistRun(jobs(3), store).start().id).toBe(HEIST_JOBS[2].id);
  });

  it('keeps a player who has won every job on the last one, with nothing after it', () => {
    const run = new HeistRun(jobs(2), memory());
    run.start();
    run.clear(1);
    run.next();
    expect(run.clear(1)).toBe(true);
    expect(run.hasNext()).toBe(false);
    expect(run.next()).toBeNull();
    expect(new HeistRun(jobs(2), run.store).start().id).toBe(HEIST_JOBS[1].id);
  });

  it('shrugs off a broken or foreign save', () => {
    for (const raw of ['{', '"x"', 'null', '{"reached":-4,"stars":7}', '{"reached":99}'])
      expect(() => new HeistRun(jobs(3), memory({ 'sneaky-flick-jobs': raw })).start()).not.toThrow();
    expect(new HeistRun(jobs(3), memory({ 'sneaky-flick-jobs': '{"reached":-4}' })).start().id).toBe(HEIST_JOBS[0].id);
    expect(new HeistRun(jobs(3), memory({ 'sneaky-flick-jobs': '{"reached":99}' })).start().id).toBe(HEIST_JOBS[2].id);
  });

  it('plays on when storage refuses to save', () => {
    const run = new HeistRun(jobs(3), {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    run.start();
    expect(run.clear(2)).toBe(true);
    expect(run.next()?.id).toBe(HEIST_JOBS[1].id);
  });

  it('lets the menu pick any job already opened, and nothing past it', () => {
    const run = new HeistRun(jobs(4), memory({ 'sneaky-flick-jobs': JSON.stringify({ reached: 2, stars: {} }) }));
    run.start();
    expect(run.isOpen(0)).toBe(true);
    expect(run.isOpen(2)).toBe(true);
    expect(run.isOpen(3)).toBe(false);
    expect(run.pick(0)?.id).toBe(HEIST_JOBS[0].id);
    expect(run.label()).toBe('JOB 1/4');
    expect(run.pick(3)).toBeNull();
    expect(run.current().id).toBe(HEIST_JOBS[0].id);
    expect(run.pick(-1)).toBeNull();
  });

  it('wins a replayed early job without moving the furthest job back', () => {
    const run = new HeistRun(jobs(4), memory({ 'sneaky-flick-jobs': JSON.stringify({ reached: 3, stars: {} }) }));
    run.start();
    run.pick(0);
    expect(run.clear(3)).toBe(false);
    expect(run.isOpen(3)).toBe(true);
    expect(run.stars(HEIST_JOBS[0].id)).toBe(3);
  });
});
