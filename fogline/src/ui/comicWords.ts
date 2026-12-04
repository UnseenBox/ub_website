// Comic sound words in battle: a kill pops POW!, a headshot BONK!, a cage CLANG!, a cat home
// MEOW!. Pure: which word, for which event (comicWordFx.ts pops them on screen).

export type WordEvent = 'kill' | 'headshot' | 'cage' | 'catHome';

const KILLS = ['POW!', 'BLAM!', 'THWACK!'];

/** The word for an event; `n` takes kills in turn so they do not repeat. */
export function hitWord(event: WordEvent, weaponId: string, n: number): string {
  switch (event) {
    case 'kill':
      return weaponId === 'm4' ? 'RAT-TAT!' : KILLS[n % KILLS.length];
    case 'headshot':
      return 'BONK!';
    case 'cage':
      return 'CLANG!';
    case 'catHome':
      return 'MEOW!';
  }
}

