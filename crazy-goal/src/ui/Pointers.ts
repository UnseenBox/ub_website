import type { ViewRect } from '../rendering/Camera';

/**
 * Where an arrow for an off-screen target sits: on the edge of the view, inset by `margin`, on the line from
 * the view's centre to the target. `angle` is the way it points. Null when the target is already on screen.
 */
export function edgePointer(target: { x: number; y: number }, view: ViewRect, margin: number): { x: number; y: number; angle: number } | null {
  if (target.x >= view.x && target.x <= view.x + view.w && target.y >= view.y && target.y <= view.y + view.h) return null;
  const cx = view.x + view.w / 2;
  const cy = view.y + view.h / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  // A margin that eats the whole view leaves no edge to sit on: the arrow sits at the centre, still turned toward the target.
  if (margin >= view.w / 2 || margin >= view.h / 2) return { x: cx, y: cy, angle: Math.atan2(dy, dx) };
  const kx = dx === 0 ? Infinity : (view.w / 2 - margin) / Math.abs(dx);
  const ky = dy === 0 ? Infinity : (view.h / 2 - margin) / Math.abs(dy);
  const k = Math.min(kx, ky);
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}

/** A pointer for each target that is out of view, in the order given: the teammates a pass can reach. */
export function offViewPointers(targets: readonly { x: number; y: number }[], view: Parameters<typeof edgePointer>[1], margin: number): { x: number; y: number; angle: number }[] {
  return targets.flatMap((t) => {
    const p = edgePointer(t, view, margin);
    return p ? [p] : [];
  });
}

