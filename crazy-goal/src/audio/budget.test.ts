import { readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const kb = (p: string) => statSync(p).size / 1024;
describe('audio budget', () => {
  it('the music loop is at most 450 KB', () => expect(kb('assets/sfx/bg music.mp3')).toBeLessThanOrEqual(450));
  it('the goal cheer is at most 120 KB', () => expect(kb('assets/sfx/GOAL.mp3')).toBeLessThanOrEqual(120));
  it('the sound sheet is an MP3 of at most 300 KB', () => expect(kb('src/assets/sfx.mp3')).toBeLessThanOrEqual(300));
  it('every other clip is at most 80 KB', () => {
    for (const f of readdirSync('assets/sfx').filter((n) => !['bg music.mp3', 'GOAL.mp3'].includes(n))) expect(kb(`assets/sfx/${f}`), f).toBeLessThanOrEqual(80);
  });
});
