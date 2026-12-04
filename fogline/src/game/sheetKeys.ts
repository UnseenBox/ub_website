// What the style sheet page (?sheet=1) shows: every drawn picture, grouped, for review.

import { CAT_ART } from '../data/catArt';

const of = (test: (key: string, group: string) => boolean): string[] => CAT_ART.filter((a) => test(a.key, a.group)).map((a) => a.key);

export const SHEET_KEYS: { label: string; keys: string[] }[] = [
  { label: 'CATS', keys: of((k) => k.startsWith('cat_') || k === 'icon_cat') },
  { label: 'CAGES', keys: of((k) => k.startsWith('cage_')) },
  { label: 'SQUAD', keys: of((_k, g) => g === 'soldier') },
  { label: 'PORTRAITS', keys: of((_k, g) => g === 'portrait') },
  { label: 'OPENING', keys: of((_k, g) => g === 'intro') },
];

/** The page's query string asks for the sheet. */
export function sheetRequested(search: string): boolean {
  return new URLSearchParams(search).get('sheet') === '1';
}
