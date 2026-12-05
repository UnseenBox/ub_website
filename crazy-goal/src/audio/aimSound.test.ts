import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AudioManager, PlayOptions } from './AudioManager';
import { SoundLibrary } from './SoundLibrary';

/** An audio manager that only writes down what it was asked to do. */
function recorder() {
  const played: { name: string; options: PlayOptions }[] = [];
  const stopped: string[] = [];
  const audio = {
    play: (name: string, options: PlayOptions = {}) => (played.push({ name, options }), true),
    stop: (name: string) => void stopped.push(name),
  } as unknown as AudioManager;
  return { sounds: new SoundLibrary(audio), played, stopped };
}

describe('the sound of pulling back before a shot', () => {
  it('is the soft charge, below full volume', () => {
    const { sounds, played } = recorder();
    sounds.aimStart();
    expect(played.map((p) => p.name)).toEqual(['aim_charge']);
    expect(played[0].options.gain).toBeLessThan(1);
  });

  it('stops with the pull', () => {
    const { sounds, stopped } = recorder();
    sounds.aimStop();
    expect(stopped).toEqual(['aim_charge']);
  });

  it('ticks quietly up the power ring, a little more at the top', () => {
    const { sounds, played } = recorder();
    sounds.aimStep(3);
    sounds.aimStep(10);
    const gains = played.map((p) => p.options.gain ?? 1);
    expect(Math.max(...gains)).toBeLessThanOrEqual(0.2);
    expect(gains[1]).toBeGreaterThan(gains[0]);
  });

  it('ships as a small file of its own', () => {
    const file = 'assets/sfx/aim charge.mp3';
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(40 * 1024);
  });
});
