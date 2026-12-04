// The comic look for the interface: paper panels and chips with a thick ink border and a hard
// ink drop shadow, buttons in flat comic colours. Text and icons drawn on paper are darkened so
// they read. Pure, so it is unit-tested; kit.ts draws with it.

export type ComicTone = 'plain' | 'go' | 'gold' | 'danger' | 'green';

/** Border widths and the drop shadow's offset (down and right), in game pixels. */
export const COMIC_UI = { border: 3, panelBorder: 7, offset: 4 } as const;

export const INK_N = 0x16120f;
export const PAPER_N = 0xf4ead2;

const TONES: Record<ComicTone, { fill: number; shadow: number; text: string }> = {
  plain: { fill: PAPER_N, shadow: INK_N, text: '#16120f' },
  go: { fill: 0xd9472b, shadow: INK_N, text: '#f4ead2' },
  gold: { fill: 0xf0b93a, shadow: INK_N, text: '#16120f' },
  danger: { fill: 0xb8321f, shadow: INK_N, text: '#f4ead2' },
  green: { fill: 0x7cc04f, shadow: INK_N, text: '#16120f' },
};

export function comicTone(tone: ComicTone): { fill: number; shadow: number; text: string } {
  return TONES[tone];
}

const lumaOf = (c: number): number => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;

/** A text or icon colour that reads on paper: near-white becomes ink, other light colours are darkened. */
export function onPaper(color: number): number {
  const l = lumaOf(color);
  if (l > 0.85) return INK_N;
  if (l <= 0.55) return color;
  const k = 0.5 / l;
  const ch = (s: number): number => Math.round(((color >> s) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
