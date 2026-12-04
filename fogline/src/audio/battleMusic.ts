// The battle music: two tracks played one after the other, looping. Each battle starts with the
// track after the one the previous battle started on, so the tracks take turns from battle to
// battle. The count is every battle started so far (the profile keeps it), so a save keeps its place.

import type { ProfileData } from '../systems/Profile';

/** The two battle tracks, as sound keys (registered in overrides.ts). */
export const BATTLE_TRACKS = ['bgm_1', 'bgm_2'] as const;

export type BattleTrack = (typeof BATTLE_TRACKS)[number];

/** The order a battle plays its tracks in, given how many battles were started before it. */
export function battleSequence(startsBefore: number): BattleTrack[] {
  const first = startsBefore % BATTLE_TRACKS.length;
  return [...BATTLE_TRACKS.slice(first), ...BATTLE_TRACKS.slice(0, first)];
}

/** The position after `i` in a list of `length` tracks: the first one again after the last. */
export function nextIndex(i: number, length: number): number {
  return (i + 1) % length;
}

/** Battles started across every mission. */
export function battleStarts(p: ProfileData): number {
  return Object.values(p.meta.play).reduce((n, s) => n + s.starts, 0);
}
