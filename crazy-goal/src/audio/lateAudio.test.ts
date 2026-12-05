import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from './AudioManager';
import { loadAudioAfterPlayStarts } from './lateAudio';

function rig() {
  let play = (): void => {};
  let goal = (): void => {};
  const music = vi.fn();
  const clip = vi.fn<(name: string, url: string) => void>();
  loadAudioAfterPlayStarts({
    onFirstPlay: (run) => {
      play = run;
    },
    onGoal: (run) => {
      goal = run;
    },
    music,
    clip,
  });
  return { play: () => play(), goal: () => goal(), music, clip };
}

describe('late audio', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('fetches nothing before play starts', () => {
    const r = rig();
    vi.advanceTimersByTime(60_000);
    expect(r.music).not.toHaveBeenCalled();
    expect(r.clip).not.toHaveBeenCalled();
  });

  // 'power up' and the aim charge are not among them: the store and the first pull need them, so they load at boot.
  it('fetches the three ability sounds, and no other clip, 3 s after play starts', () => {
    const r = rig();
    r.play();
    vi.advanceTimersByTime(2999);
    expect(r.clip).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(r.clip.mock.calls.map(([name]) => name)).toEqual(['boost_fire', 'boost_magnet', 'boost_rubber']);
    for (const [, url] of r.clip.mock.calls) expect(url).toContain('ability.mp3');
  });

  it('fetches the music 20 s after play starts when no goal comes first', () => {
    const r = rig();
    r.play();
    vi.advanceTimersByTime(19_999);
    expect(r.music).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(r.music).toHaveBeenCalledTimes(1);
  });

  it('fetches the music at the first goal when that comes sooner, and only once', () => {
    const r = rig();
    r.play();
    vi.advanceTimersByTime(5000);
    r.goal();
    expect(r.music).toHaveBeenCalledTimes(1);
    r.goal();
    vi.advanceTimersByTime(60_000);
    expect(r.music).toHaveBeenCalledTimes(1);
  });
});

/** Just enough of Web Audio to see which buffers get started. */
function fakeAudio() {
  const started: string[] = [];
  const node = () => ({ connect: <T>(next: T): T => next, disconnect: () => {} });
  const param = () => ({ value: 0, setTargetAtTime: () => {} });
  class Context {
    state = 'running';
    currentTime = 0;
    destination = node();
    createGain = () => ({ ...node(), gain: param() });
    createDynamicsCompressor = () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
    createBufferSource = () => {
      const src = { ...node(), buffer: null as { name: string } | null, loop: false, start: () => void started.push(src.buffer?.name ?? '?'), stop: () => {} };
      return src;
    };
    // Silent from the first sample to the last is never trimmed, so the buffer arrives as it is.
    decodeAudioData = (data: ArrayBuffer) =>
      Promise.resolve({ name: `${data.byteLength} bytes`, numberOfChannels: 1, length: 1, sampleRate: 48000, getChannelData: () => new Float32Array([1]) });
  }
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(7)) }));
  return started;
}

/** Lets the fetch and decode promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('music that arrives late', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts at once when the match is already on', async () => {
    const started = fakeAudio();
    const audio = new AudioManager();
    audio.unlock();
    audio.setMusicOn(true);
    expect(started).toEqual([]);
    audio.loadMusic('music.mp3');
    await settle();
    expect(started).toEqual(['7 bytes']);
  });

  it('stays quiet on the menu, and starts with the next match', async () => {
    const started = fakeAudio();
    const audio = new AudioManager();
    audio.unlock();
    audio.loadMusic('music.mp3');
    await settle();
    expect(started).toEqual([]);
    audio.setMusicOn(true);
    expect(started).toEqual(['7 bytes']);
  });
});
