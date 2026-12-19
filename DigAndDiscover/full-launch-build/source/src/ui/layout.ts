import { GAME_CONFIG } from '../config/GameConfig';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Screen layout shared by every scene, recomputed on resize. */
export interface Layout {
  w: number;
  h: number;
  compact: boolean;
  /** A short landscape screen (a phone on its side): smaller bag, secondary HUD steps aside in the workshop. */
  short: boolean;
  topH: number;
  /** Area left for the dig field / workshop stage. */
  play: Rect;
  tray: Rect;
  stamina: Rect;
  bag: { x: number; y: number };
  depth: Rect;
  slotSize: number;
  /** Slots per row (the bag wraps to a second row after this many). */
  slotCols: number;
  slotGap: number;
  slotX0: number;
  slotY: number;
  button: Rect;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** A bag with more slots than this wraps onto a second row. */
const SLOTS_PER_ROW = 5;
/** Slots shrink a little when there are two rows, to keep the play area big. */
const TWO_ROW_SCALE = 0.84;

/**
 * Narrow screens (phones in portrait) stack the action button under the bag
 * and use bigger touch targets relative to the screen; wide screens put the
 * button beside the bag to leave more room for the play area.
 */
export function computeLayout(w: number, h: number, slots: number = GAME_CONFIG.inventory.slots): Layout {
  const n = Math.min(slots, SLOTS_PER_ROW);
  const rows = Math.max(1, Math.ceil(slots / SLOTS_PER_ROW));
  // Compact = a narrow portrait phone. A phone on its side (short and wide) keeps the wide layout with a smaller bag.
  const short = h < 480;
  const compact = w < 720 && !(short && w > h);
  const topH = Math.round(clamp(h * 0.085, 54, 74));
  const bottomPad = 14;
  const staminaH = compact ? 22 : short ? 20 : 24;

  if (compact) {
    const gap = 8;
    const slot = Math.floor(clamp((w - 28 - gap * (n - 1)) / n, 34, 92) * (rows > 1 ? TWO_ROW_SCALE : 1));
    const rowW = slot * n + gap * (n - 1);
    const slotsH = slot * rows + gap * (rows - 1);
    const x0 = Math.round((w - rowW) / 2);
    const btnH = Math.round(clamp(slot * 0.78, 50, 62));
    const btnY = h - bottomPad - btnH;
    const slotY = btnY - 10 - slotsH;
    const staminaY = slotY - 12 - staminaH;
    const trayY = staminaY - 12;
    const depthW = compact ? 14 : 20;
    return {
      w, h, compact, short, topH,
      play: { x: 0, y: topH, w, h: trayY - topH },
      tray: { x: 6, y: trayY, w: w - 12, h: h - trayY + 30 },
      stamina: { x: x0, y: staminaY, w: rowW, h: staminaH },
      bag: { x: x0 + rowW, y: staminaY + staminaH / 2 },
      depth: { x: w - depthW, y: topH, w: depthW, h: trayY - topH },
      slotSize: slot, slotCols: n, slotGap: gap, slotX0: x0, slotY,
      button: { x: x0, y: btnY, w: rowW, h: btnH },
    };
  }

  const gap = 10;
  const slot = Math.floor(clamp(h * 0.115, short ? 46 : 60, 88) * (rows > 1 ? TWO_ROW_SCALE : 1));
  const rowW = slot * n + gap * (n - 1);
  const slotsH = slot * rows + gap * (rows - 1);
  const btnW = Math.round(clamp(slot * 2.8, short ? 150 : 200, 250));
  const btnH = Math.round(clamp(slot * 0.82, short ? 42 : 52, 66));
  const total = rowW + 18 + btnW;
  const x0 = Math.round((w - total) / 2);
  const slotY = h - bottomPad - slotsH;
  const staminaY = slotY - 12 - staminaH;
  const trayY = staminaY - 12;
  const depthW = compact ? 14 : 20;
  return {
    w, h, compact, short, topH,
    play: { x: 0, y: topH, w, h: trayY - topH },
    tray: { x: x0 - 16, y: trayY, w: total + 32, h: h - trayY + 30 },
    stamina: { x: x0, y: staminaY, w: rowW, h: staminaH },
    bag: { x: x0 + rowW, y: staminaY + staminaH / 2 },
    depth: { x: w - depthW, y: topH, w: depthW, h: trayY - topH },
    slotSize: slot, slotCols: n, slotGap: gap, slotX0: x0, slotY,
    button: { x: x0 + rowW + 18, y: slotY + (slotsH - btnH) / 2 - 2, w: btnW, h: btnH },
  };
}

export function slotCenter(L: Layout, index: number): { x: number; y: number } {
  const col = index % L.slotCols;
  const row = Math.floor(index / L.slotCols);
  return {
    x: L.slotX0 + col * (L.slotSize + L.slotGap) + L.slotSize / 2,
    y: L.slotY + row * (L.slotSize + L.slotGap) + L.slotSize / 2,
  };
}
