import fireAbilitySfxUrl from '../../assets/sfx/hrissa ability.mp3?url';
import magnetAbilitySfxUrl from '../../assets/sfx/magnet ability.mp3?url';
import rubberAbilitySfxUrl from '../../assets/sfx/rubber ability.mp3?url';

/** The ability (boost) sounds, by the name they are played under. */
const ABILITY_SOUNDS = [
  ['boost_fire', fireAbilitySfxUrl],
  ['boost_magnet', magnetAbilitySfxUrl],
  ['boost_rubber', rubberAbilitySfxUrl],
] as const;
/** The ability sounds are fetched this long after play first starts. */
const ABILITIES_AFTER_MS = 3_000;
/** The music is fetched this long after play first starts, unless a goal comes sooner. */
const MUSIC_AFTER_MS = 20_000;

export interface LateAudio {
  /** Takes what to run when play first starts. */
  onFirstPlay(run: () => void): void;
  /** Takes what to run at every goal. */
  onGoal(run: () => void): void;
  /** Starts the download of the music. */
  music(): void;
  /** Starts the download of one sound, playable by `name`. */
  clip(name: string, url: string): void;
}

/**
 * The music and the ability sounds are not needed to start playing, so neither is part of the download before the
 * first match: the music is asked for at the first goal or 20 s after play starts, whichever comes first (and only
 * once), the ability sounds 3 s after play starts.
 */
export function loadAudioAfterPlayStarts(late: LateAudio): void {
  let musicAsked = false;
  const music = (): void => {
    if (musicAsked) return;
    musicAsked = true;
    late.music();
  };
  late.onGoal(music);
  late.onFirstPlay(() => {
    setTimeout(() => {
      for (const [name, url] of ABILITY_SOUNDS) late.clip(name, url);
    }, ABILITIES_AFTER_MS);
    setTimeout(music, MUSIC_AFTER_MS);
  });
}
