import { describe, expect, it } from 'vitest';
import { buildSoundBank } from '../audio/SoundBank';
import { CAT_ART } from './catArt';
import { MISSIONS } from './missions';
import { BEATS, type BeatId, beatAfter, beatSeconds, panelShot, shotTransform } from './storyBeats';

describe('the opening tells one clear story', () => {
  it('six pages in order: the friend, the fog, the monsters, Juniper taken, the lock, home', () => {
    const intro = BEATS.intro;
    expect(intro.map((f) => f.vignette)).toEqual(['friend', 'fog', 'monsters', 'taken', 'lock', 'home']);
    expect(intro.map((f) => f.key)).toEqual(['intro_1', 'intro_2', 'intro_3', 'intro_4', 'intro_5', 'intro_6']);
    expect(beatSeconds('intro')).toBe(28);
    expect(intro[intro.length - 1].title).toBe('FOGLINE');
    expect(intro.slice(0, -1).every((f) => !f.title)).toBe(true);
  });

  it('one picture and one plain sentence a page, naming Juniper, her taking and what to do', () => {
    for (const f of BEATS.intro) {
      expect(f.panels, f.key).toBe(1);
      expect(f.caption.length, f.key).toBeLessThanOrEqual(60);
      expect(f.caption.split('. ').length, f.key).toBeLessThanOrEqual(2);
    }
    const text = BEATS.intro.map((f) => f.caption).join(' ');
    expect(BEATS.intro[0].caption).toContain('Juniper');
    expect(text).toMatch(/took|grabbed/i);
    expect(text).toMatch(/lock/i);
    expect(text).toMatch(/home/i);
  });
});

describe('story beats', () => {
  const keys = new Set(CAT_ART.map((a) => a.key));

  it('every beat frame key is in CAT_ART', () => {
    for (const [id, frames] of Object.entries(BEATS)) for (const f of frames) expect(keys.has(f.key), `${id} ${f.key}`).toBe(true);
  });

  it('beatAfter maps the five missions and nothing else', () => {
    const map: Record<string, BeatId> = { a1m9: 'bell', a2m7: 'collar', a3m9: 'empty_cage', a4m5: 'meow', a5m8: 'reunion' };
    for (const m of MISSIONS) expect(beatAfter(m.id), m.id).toBe(map[m.id] ?? null);
  });

  it('beats are at most 14 seconds', () => {
    for (const id of ['bell', 'collar', 'empty_cage', 'meow', 'reunion'] as BeatId[]) {
      expect(BEATS[id].length, id).toBeGreaterThanOrEqual(3);
      expect(BEATS[id].length, id).toBeLessThanOrEqual(4);
      expect(beatSeconds(id), id).toBeLessThanOrEqual(14);
    }
  });

  it('every frame moves the camera and has a sound', () => {
    for (const frames of Object.values(BEATS)) for (const f of frames) {
      expect(f.from).not.toEqual(f.to);
      expect(f.sound, f.key).toBeTruthy();
    }
  });

  it('every beat sound and the cat sounds are in the sound bank', () => {
    const bank = buildSoundBank(11025);
    const sounds = new Set(Object.values(BEATS).flat().map((f) => f.sound!));
    for (const k of ['bell', 'purr', 'cage_open', 'truck_horn', 'engine_loop']) sounds.add(k);
    // The meow is recorded (audio/overrides.ts), not synthesized.
    sounds.delete('meow');
    for (const k of sounds) expect(bank.has(k), k).toBe(true);
  });
});

describe('camera on a frame', () => {
  it('a centred shot at zoom 1 fills the view exactly', () => {
    expect(shotTransform({ x: 0.5, y: 0.5, zoom: 1 }, 1280, 720, 1280, 720)).toEqual({ x: 640, y: 360, scale: 1 });
  });

  it('the picture always covers the view, however far the shot pans', () => {
    for (const frames of Object.values(BEATS)) for (const f of frames) for (const sh of [f.from, f.to]) {
      const t = shotTransform(sh, 1280, 720, 1280, 720);
      const halfW = (1280 * t.scale) / 2, halfH = (720 * t.scale) / 2;
      expect(t.x - halfW, f.key).toBeLessThanOrEqual(0);
      expect(t.x + halfW, f.key).toBeGreaterThanOrEqual(1280);
      expect(t.y - halfH, f.key).toBeLessThanOrEqual(0);
      expect(t.y + halfH, f.key).toBeGreaterThanOrEqual(720);
    }
  });

  it('a wider screen still gets covered', () => {
    const t = shotTransform({ x: 0.5, y: 0.5, zoom: 1 }, 1280, 720, 1560, 720);
    expect((1280 * t.scale)).toBeGreaterThanOrEqual(1560);
  });
});

describe('comic pages', () => {
  it('every page has one to three panels, a caption of at most 60 characters, and no "lab"', () => {
    for (const [id, frames] of Object.entries(BEATS)) for (const f of frames) {
      expect([1, 2, 3], `${id} ${f.key}`).toContain(f.panels);
      expect(f.caption.length, `${id} ${f.key}`).toBeGreaterThan(0);
      expect(f.caption.length, `${id} ${f.key}`).toBeLessThanOrEqual(60);
      expect(/\blab\b/i.test(f.caption), `${id} ${f.key}`).toBe(false);
    }
  });

  it('every page with a sound has a sound word to draw', () => {
    for (const frames of Object.values(BEATS)) for (const f of frames) {
      if (f.sound) expect(f.word, f.key).toBeTruthy();
    }
  });

  it('the camera sweeps across a page: the first panel starts at the frame\'s start, the last ends at its end', () => {
    const f = BEATS.collar[1]; // three panels
    expect(panelShot(f, 0)).toEqual(f.from);
    expect(panelShot(f, f.panels - 1)).toEqual(f.to);
    expect(panelShot(BEATS.intro[0], 0)).toEqual(BEATS.intro[0].from);
  });
});
