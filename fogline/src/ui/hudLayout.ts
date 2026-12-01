// Where the battle HUD's slots sit. Only the items a mission offers get a slot, so the bar
// starts nearly empty and fills as the campaign unlocks things. Pure, so it is unit-tested.

import { VIEW } from '../game/config';

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudCounts {
  weapons: number;
  mods: number;
  support: number;
  defense: number;
}

export type HudSlots = Record<keyof HudCounts, SlotRect[]>;

export const HUD_AREA = {
  top: VIEW.hudTop,
  height: VIEW.height - VIEW.hudTop,
  /** Left edge of the first slot and the furthest right a slot may reach. */
  slotsLeft: 19,
  slotsRight: 928,
  slotH: 84,
  maxSlotW: 78,
  /** A gun's slot is a square holding its picture. */
  gunSize: 96,
  gap: 6,
  /** Extra space between two groups. */
  groupGap: 12,
  /** The health shield, meter and cash. */
  status: { x: 942, w: 319 },
} as const;

export function layoutSlots(counts: HudCounts): HudSlots {
  const A = HUD_AREA;
  const order = ['weapons', 'mods', 'support', 'defense'] as const;
  const total = order.reduce((s, k) => s + counts[k], 0);
  const groups = order.filter((k) => counts[k] > 0).length;
  const spacing = A.gap * Math.max(0, total - 1) + A.groupGap * Math.max(0, groups - 1);
  // The guns keep their full squares; the other slots share what is left.
  const room = A.slotsRight - A.slotsLeft - spacing - counts.weapons * A.gunSize;
  const w = Math.min(A.maxSlotW, Math.floor(room / Math.max(1, total - counts.weapons)));
  const out: HudSlots = { weapons: [], mods: [], support: [], defense: [] };
  let x: number = A.slotsLeft;
  for (const k of order) {
    if (!counts[k]) continue;
    const width = k === 'weapons' ? A.gunSize : w;
    const height = k === 'weapons' ? A.gunSize : A.slotH;
    const y = A.top + Math.round((A.height - height) / 2);
    for (let i = 0; i < counts[k]; i++) {
      out[k].push({ x, y, w: width, h: height });
      x += width + A.gap;
    }
    x += A.groupGap;
  }
  return out;
}
