// How a cat soldier at a window moves: breathing and glancing about, a kick when it fires, and a
// hop when a cat gets home. Pure, so it is unit-tested; SquadSystem applies it to the figure.

export interface SoldierPose {
  /** Pixels toward the field's side (negative is back) and up (negative). */
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  /** Degrees. */
  angle: number;
}

/** `recoil` 1 just after a shot, fading to 0; `cheer` 0..1 through a hop (0 or 1 means on the ground). */
export function soldierPose(t: number, i: number, recoil: number, cheer: number): SoldierPose {
  const beat = t * 2.2 + i * 1.7;
  const breath = Math.sin(beat);
  const glance = Math.sin(t * 0.55 + i * 2.4);
  const hop = Math.sin(Math.min(1, Math.max(0, cheer)) * Math.PI);
  return {
    dx: -7 * recoil + (glance > 0.8 ? 2 : 0),
    dy: -1.6 * Math.max(0, breath) - 22 * hop,
    scaleX: 1 - 0.012 * breath + 0.05 * hop,
    scaleY: 1 + 0.022 * breath - 0.05 * hop + 0.03 * recoil,
    angle: (glance > 0.8 ? 3 : 0) - 3 * recoil + 6 * hop * (i % 2 ? 1 : -1),
  };
}
