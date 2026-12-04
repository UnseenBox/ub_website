// The results headline. A cat battle leads with the cats: how many came home, or how many a
// Snatcher carried off. Pure, so it is unit-tested.

export interface HeadlineInput {
  win: boolean;
  mode: string | undefined;
  home: number;
  taken: number;
}

export function resultHeadline(r: HeadlineInput, failReason = 'BUNKER OVERRUN'): string {
  if (r.mode === 'endless') return 'THE LINE FELL';
  if (r.win) {
    if (r.home > 0) return r.home === 1 ? '1 CAT SAVED' : `${r.home} CATS SAVED`;
    return r.mode === 'surge' ? 'SURGE BROKEN' : r.mode === 'side' ? 'QUEST COMPLETE' : 'MISSION COMPLETE';
  }
  if (r.taken > 0) return r.taken === 1 ? '1 CAT TAKEN' : `${r.taken} CATS TAKEN`;
  return failReason;
}
