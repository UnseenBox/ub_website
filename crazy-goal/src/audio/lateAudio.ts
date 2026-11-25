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
  /** Starts the download of the ability sounds. */
  abilities(): void;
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
    setTimeout(() => late.abilities(), ABILITIES_AFTER_MS);
    setTimeout(music, MUSIC_AFTER_MS);
  });
}
