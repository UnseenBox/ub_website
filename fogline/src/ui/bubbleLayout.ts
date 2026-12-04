// Comic speech bubbles for the radio: how a line wraps inside a bubble, and whose cat face
// goes beside it. Pure, so it is unit-tested; kit.ts draws the bubble.

import { catSpeaker } from './messages';

/** Padding inside the bubble and the height of one line of text, in game pixels. */
export const BUBBLE = { pad: 20, lineHeight: 26 } as const;

/**
 * Wraps `text` on spaces to fit a bubble at most `maxWidth` wide (padding included), with
 * characters about `charWidth` wide. Returns the lines and the bubble's size.
 */
export function bubbleLayout(text: string, maxWidth: number, charWidth: number): { lines: string[]; width: number; height: number } {
  const room = Math.max(1, Math.floor((maxWidth - 2 * BUBBLE.pad) / charWidth));
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length <= room || !cur) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  const longest = lines.reduce((n, l) => Math.max(n, l.length), 0);
  return {
    lines,
    width: Math.min(maxWidth, longest * charWidth + 2 * BUBBLE.pad),
    height: lines.length * BUBBLE.lineHeight + 2 * BUBBLE.pad,
  };
}

/** Everyone in the story is a cat: the commander and the vet too. */
const CAST: Record<string, string> = { HALE: 'hale', VARGA: 'varga' };

/** The portrait picture of whoever speaks a line. */
export function portraitKey(who: string): string {
  const id = CAST[who.trim().toUpperCase()] ?? catSpeaker(who) ?? who.trim().toLowerCase();
  return `portrait_${id}`;
}
