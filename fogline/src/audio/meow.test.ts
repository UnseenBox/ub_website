import { describe, expect, it } from 'vitest';
import { buildSoundBank } from './SoundBank';
import { MEOW_FILES } from './overrides';

describe('the meow is a real cat', () => {
  it('is a pool of six recorded meows, each a file in the audio folder', () => {
    expect(MEOW_FILES).toHaveLength(6);
    const files = Object.keys(import.meta.glob('../../public/audio/fogline/meow-*.mp3'));
    for (const url of MEOW_FILES) expect(files.some((f) => f.endsWith(url.slice(url.lastIndexOf('/')))), url).toBe(true);
  });

  it('the synthesized meow is gone from the sound bank', () => {
    expect(buildSoundBank(11025).has('meow')).toBe(false);
  });
});
