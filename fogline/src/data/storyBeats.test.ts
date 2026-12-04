import { describe, expect, it } from 'vitest';
import { buildSoundBank } from '../audio/SoundBank';
import { CAT_ART } from './catArt';
import { MISSIONS } from './missions';
import { BEATS, type BeatId, type PanelDef, beatAfter, beatSeconds, panelShot, shotTransform } from './storyBeats';

describe('the opening', () => {
  it('the intro lasts 28 seconds and ends on the title', () => {
    const intro = BEATS.intro;
    expect(intro.map((f) => [f.key, f.seconds])).toEqual([
      ['intro_1', 5], ['intro_2', 4], ['intro_3', 6], ['intro_4', 6], ['intro_5', 3], ['intro_6', 4],
    ]);
    expect(beatSeconds('intro')).toBe(28);
    expect(intro[intro.length - 1].title).toBe('FOGLINE');
    expect(intro.slice(0, -1).every((f) => !f.title)).toBe(true);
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
    const f = BEATS.intro[2]; // three panels
    expect(panelShot(f, 0)).toEqual(f.from);
    expect(panelShot(f, f.panels - 1)).toEqual(f.to);
    expect(panelShot(BEATS.intro[0], 0)).toEqual(BEATS.intro[0].from);
  });
});

describe('the opening is storyboarded', () => {
  const keys = new Set(CAT_ART.map((a) => a.key));
  const apart = (a: PanelDef, b: PanelDef): boolean =>
    a.key !== b.key || Math.abs(a.shot.zoom - b.shot.zoom) >= 0.4 || Math.hypot(a.shot.x - b.shot.x, a.shot.y - b.shot.y) >= 0.2;

  it('every intro page has a storyboard with one distinct moment per panel', () => {
    for (const f of BEATS.intro) {
      expect(f.storyboard, f.key).toBeDefined();
      const sb = f.storyboard!;
      expect(sb.length, f.key).toBe(f.panels);
      for (const p of sb) expect(keys.has(p.key), p.key).toBe(true);
      for (let i = 0; i < sb.length; i++) for (let j = i + 1; j < sb.length; j++) expect(apart(sb[i], sb[j]), `${f.key} ${i}/${j}`).toBe(true);
    }
  });

  it('speech bubbles are short, spoken by the cast, and the opening has at least one', () => {
    const cast = ['HALE', 'VARGA', 'PATCHES', 'GHOST', 'MEATBALL', 'KESTREL', 'ROOK', 'DUCHESS', 'DIESEL'];
    const bubbles = BEATS.intro.flatMap((f) => f.storyboard ?? []).filter((p) => p.bubble);
    expect(bubbles.length).toBeGreaterThanOrEqual(1);
    for (const p of bubbles) {
      expect(cast).toContain(p.bubble!.who);
      expect(p.bubble!.text.length).toBeLessThanOrEqual(60);
      expect(/\blab\b/i.test(p.bubble!.text)).toBe(false);
    }
  });

  it('the opening still lasts 28 seconds', () => {
    expect(beatSeconds('intro')).toBe(28);
  });
});
