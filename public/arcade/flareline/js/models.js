// Aircraft built in code. Local axes: +X is the nose, +Y up, +Z the right wing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const col = (hex) => new THREE.Color(hex);
const paint = (g, hex) => {
  const n = g.attributes.position.count, c = col(hex), a = new Float32Array(n * 3), uv = new Float32Array(n * 2), p = g.attributes.position;
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; uv[i * 2] = p.getX(i) * 0.16; uv[i * 2 + 1] = (p.getZ(i) + p.getY(i) * 0.7) * 0.16; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};
// Smooth body through cross-sections [x, halfWidth, halfHeight, y, z, squareness]
export const loft = (secs, hex, seg = 18) => {
  const pos = [], idx = [], n = secs.length;
  for (const [x, w, h, y = 0, z = 0, e = 2] of secs) for (let j = 0; j < seg; j++) {
    const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 2 / e;
    pos.push(x, y + h * Math.sign(s) * Math.abs(s) ** q, z + w * Math.sign(c) * Math.abs(c) ** q);
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  for (const i of [0, n - 1]) { const s = secs[i], m = pos.length / 3; pos.push(s[0], s[3] || 0, s[4] || 0); for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; i ? idx.push(a, b, m) : idx.push(b, a, m); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return paint(g.toNonIndexed(), hex);
};
// Bevelled plate from an outline; map(u, v, w) places outline u,v and thickness w in space.
export const slab = (pts, t, hex, map, inset = 0.86) => {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const P = [], v = (u, q, w) => P.push(...map(u, q, w)), n = pts.length, inn = pts.map(([a, b]) => [cx + (a - cx) * inset, cy + (b - cy) * inset]);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = inn[i], d = inn[(i + 1) % n];
    for (const w of [t, -t]) { v(a[0], a[1], 0); v(b[0], b[1], 0); v(c[0], c[1], w); v(b[0], b[1], 0); v(d[0], d[1], w); v(c[0], c[1], w); v(c[0], c[1], w); v(d[0], d[1], w); v(cx, cy, w * 1.1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  return paint(g, hex);
};
// Pair of wings from a right-side outline [x, z]
export const wings = (pts, t, hex, y = 0, dih = 0) => [1, -1].map((s) => slab(pts, t, hex, (x, z, w) => [x, y + z * dih + w, z * s]));
// Pair of fins from a side outline [x, height]
export const fins = (pts, t, hex, z, y, cant = 0) => (z ? [1, -1] : [1]).map((s) => slab(pts, t, hex, (x, h, w) => [x, y + h * Math.cos(cant), s * (z + h * Math.sin(cant)) + w]));
export const pods = (secs, hex, z, seg = 12) => [1, -1].map((s) => loft(secs.map(([x, w, h, y]) => [x, w, h, y, z * s]), hex, seg));
export const build = (...parts) => {
  const g = mergeGeometries(parts.flat()); g.computeBoundingSphere(); return g;
};

// nozzles: [x, z, size] exhaust points. tips: [x, z] wingtips for vapour trails. glow: exhaust colour.
const D = {}; // definitions
// ---- enemies: deep plum with hot red marks, always red exhaust
const E1 = '#4a4168', E2 = '#231d3a', ER = '#ff2e4d';
D.fighter = () => ({
  geo: build(
    loft([[2.3, 0.14, 0.14], [2.15, 0.3, 0.3], [0.6, 0.4, 0.42], [-1.4, 0.38, 0.38], [-2.3, 0.26, 0.26]], E1, 14),
    loft([[1.3, 0.05, 0.04, 0.3], [0.8, 0.2, 0.24, 0.34], [0, 0.06, 0.1, 0.36]], '#05070a', 10),
    wings([[0.8, 0.35], [-1.1, 2.3], [-1.6, 2.3], [-0.9, 0.35]], 0.07, E1), wings([[-0.5, 1.7], [-1.1, 2.32], [-1.62, 2.32], [-1.35, 1.7]], 0.08, ER),
    wings([[-1.5, 0.25], [-2.35, 1.1], [-2.7, 1.1], [-2.2, 0.25]], 0.05, E1), fins([[-0.9, 0], [-2.2, 1.25], [-2.65, 1.25], [-2.2, 0]], 0.05, ER, 0, 0.3)),
  nozzles: [[-2.35, 0, 0.34]], tips: [[-1.4, 2.3], [-1.4, -2.3]], metal: 0.5,
});
D.striker = () => ({
  geo: build(
    loft([[2.7, 0.02, 0.02], [1.9, 0.22, 0.2], [0.4, 0.46, 0.38], [-1.8, 0.5, 0.36], [-2.4, 0.36, 0.28]], E1, 14),
    loft([[1.6, 0.05, 0.04, 0.22], [1.1, 0.2, 0.2, 0.28], [0.3, 0.05, 0.08, 0.36]], '#05070a', 10),
    wings([[1.1, 0.4], [-1.7, 2.6], [-2.2, 2.6], [-2.1, 0.4]], 0.08, E1), wings([[-1.2, 2.1], [-1.7, 2.62], [-2.22, 2.62], [-2.2, 2.1]], 0.09, ER),
    wings([[1.7, 0.25], [1.0, 1.0], [0.75, 1.0], [0.9, 0.25]], 0.04, E2), pods([[0.4, 0.02, 0.02, -0.2], [0.1, 0.12, 0.12, -0.2], [-1.5, 0.12, 0.12, -0.2]], '#d9d4c8', 1.35, 8),
    fins([[-1.2, 0], [-2.3, 1.2], [-2.7, 1.2], [-2.4, 0]], 0.05, E2, 0, 0.3)),
  nozzles: [[-2.45, 0, 0.4]], tips: [[-2, 2.6], [-2, -2.6]], metal: 0.5,
});
D.drone = () => ({
  geo: build(loft([[0.95, 0.05, 0.04], [0.4, 0.26, 0.2], [-0.5, 0.2, 0.16]], E2, 10), wings([[0.75, 0.1], [-0.65, 1.35], [-0.95, 1.3], [-0.4, 0.1]], 0.07, E1), wings([[-0.25, 1.0], [-0.65, 1.37], [-0.96, 1.32], [-0.72, 1.0]], 0.08, ER)),
  nozzles: [[-0.55, 0, 0.2]], tips: [], metal: 0.4,
});
D.interceptor = () => ({
  geo: build(
    loft([[3.6, 0.02, 0.02], [2.4, 0.18, 0.18], [0.5, 0.34, 0.34], [-1.8, 0.4, 0.34], [-2.4, 0.34, 0.28]], '#5c5280', 14),
    loft([[2.0, 0.04, 0.03, 0.18], [1.5, 0.16, 0.18, 0.22], [0.7, 0.04, 0.08, 0.3]], '#05070a', 10),
    pods([[0.9, 0.2, 0.2], [0, 0.28, 0.26], [-2.2, 0.28, 0.26], [-2.7, 0.2, 0.2]], E2, 0.62), wings([[0.6, 0.5], [-1.7, 1.95], [-2.15, 1.95], [-2.0, 0.5]], 0.06, ER),
    fins([[-1.1, 0], [-2.3, 1.2], [-2.7, 1.2], [-2.4, 0]], 0.05, '#5c5280', 0.62, 0.2, 0.2)),
  nozzles: [[-2.7, 0.62, 0.34], [-2.7, -0.62, 0.34]], tips: [[-2, 1.95], [-2, -1.95]], metal: 0.65,
});
D.ace = () => ({
  geo: build(
    loft([[3.2, 0.02, 0.02], [2.3, 0.2, 0.18], [0.8, 0.42, 0.36], [-1.6, 0.5, 0.34], [-2.3, 0.4, 0.28]], '#1d1733', 14),
    loft([[2.0, 0.04, 0.03, 0.2], [1.5, 0.18, 0.2, 0.26], [0.6, 0.05, 0.08, 0.36]], '#3b0503', 10),
    wings([[-1.2, 0.4], [0.5, 2.7], [0.05, 2.75], [-2.3, 0.4]], 0.08, '#1d1733'), wings([[0.05, 2.2], [0.5, 2.72], [0.04, 2.77], [-0.5, 2.2]], 0.09, ER),
    wings([[1.7, 0.3], [0.9, 1.2], [0.6, 1.2], [0.9, 0.3]], 0.05, ER), fins([[-1.1, 0], [-2.3, 1.35], [-2.75, 1.35], [-2.5, 0]], 0.05, ER, 0.55, 0.2, 0.45)),
  nozzles: [[-2.35, 0.25, 0.34], [-2.35, -0.25, 0.34]], tips: [[0.2, 2.75], [0.2, -2.75]], metal: 0.7,
});
D.bomber = () => ({
  geo: build(
    loft([[3.8, 0.1, 0.1], [3.2, 0.55, 0.5], [1, 0.75, 0.65], [-2.5, 0.6, 0.5], [-4.2, 0.12, 0.2, 0.2]], E1, 16),
    loft([[3.55, 0.2, 0.06, 0.28], [3.1, 0.4, 0.2, 0.36], [2.5, 0.2, 0.1, 0.56]], '#05070a', 10),
    wings([[1.5, 0.6], [-1.6, 5.6], [-2.4, 5.6], [-1.2, 0.6]], 0.14, E1), wings([[-1.2, 4.7], [-1.6, 5.62], [-2.42, 5.62], [-2.2, 4.7]], 0.15, ER),
    pods([[1.1, 0.26, 0.26, -0.25], [0.6, 0.34, 0.34, -0.25], [-0.8, 0.24, 0.24, -0.2]], E2, 1.9), pods([[0.1, 0.24, 0.24, -0.2], [-0.4, 0.32, 0.32, -0.2], [-1.7, 0.22, 0.22, -0.15]], E2, 3.3),
    wings([[-2.9, 0.3], [-4.2, 2.0], [-4.7, 2.0], [-4.1, 0.3]], 0.07, E1), fins([[-2.8, 0], [-4.3, 1.7], [-4.9, 1.7], [-4.3, 0]], 0.07, ER, 0, 0.3)),
  nozzles: [[-0.9, 1.9, 0.3], [-0.9, -1.9, 0.3], [-1.8, 3.3, 0.3], [-1.8, -3.3, 0.3]], tips: [[-2.3, 5.6], [-2.3, -5.6]], metal: 0.45,
});
const turret = (x, z, y, s = 1) => loft([[x + 0.55 * s, 0.3 * s, 0.1, y, z], [x + 0.4 * s, 0.5 * s, 0.35 * s, y, z], [x - 0.4 * s, 0.5 * s, 0.35 * s, y, z], [x - 0.55 * s, 0.3 * s, 0.1, y, z]], '#ff2e4d', 10);
const barrel = (x, z, y, s = 1) => loft([[x + 1.5 * s, 0.07 * s, 0.07 * s, y, z], [x, 0.07 * s, 0.07 * s, y, z]], '#0c0d0f', 6);
D.fortress = () => ({
  geo: build(
    loft([[10.5, 0.2, 0.2], [9.6, 1.1, 1.0], [6, 1.6, 1.35], [-3, 1.5, 1.3], [-8, 0.8, 0.8, 0.3], [-11, 0.15, 0.3, 0.7]], E1, 22),
    loft([[10.0, 0.4, 0.1, 0.55], [9.0, 0.8, 0.5, 0.9], [7.6, 0.4, 0.3, 1.2]], '#05070a', 12),
    wings([[4.2, 1.3], [0.2, 13.2], [-1.6, 13.4], [-3.4, 1.3]], 0.36, E1, 0.1, 0.02), wings([[1.0, 10.6], [0.2, 13.25], [-1.62, 13.45], [-2.0, 10.6]], 0.4, ER, 0.1, 0.02),
    ...[4, 7, 10].map((z) => pods([[4.1 - z * 0.3, 0.5, 0.5, 0], [3.4 - z * 0.3, 0.72, 0.72, 0], [0.4 - z * 0.3, 0.6, 0.6, 0], [-1.6 - z * 0.2, 0.36, 0.36, 0]], E2, z, 14)),
    wings([[-7.6, 0.6], [-9.4, 5.2], [-10.8, 5.2], [-10.4, 0.6]], 0.2, E1, 0.4), fins([[-7, 0], [-9.6, 3.3], [-11.2, 3.3], [-11, 0]], 0.16, ER, 0, 0.7), fins([[-9, 0], [-10, 2.2], [-11, 2.2], [-10.8, 0]], 0.12, ER, 4.9, 0.4),
    turret(4, 0, 1.4, 1.5), turret(-2, 0, 1.4, 1.5), turret(0.5, 5.5, 0.6, 1.1), turret(0.5, -5.5, 0.6, 1.1),
    ...[[4, 0.3, 1.5], [4, -0.3, 1.5], [-2, 0.3, 1.5], [-2, -0.3, 1.5], [0.5, 5.5, 0.7], [0.5, -5.5, 0.7]].map(([x, z, y]) => barrel(x, z, y, 1.5))),
  nozzles: [4, 7, 10].flatMap((z) => [[-1.7 - z * 0.2, z, 0.6], [-1.7 - z * 0.2, -z, 0.6]]), tips: [[-1, 13.4], [-1, -13.4]], metal: 0.5,
});
D.carrier = () => ({
  geo: build(
    wings([[12, 0], [9, 3], [-1, 17.5], [-5, 18.2], [-5.5, 10], [-9, 6], [-9.5, 0]], 1.0, '#3a3d43'), wings([[1.2, 14.2], [-1, 17.55], [-5.05, 18.25], [-5.2, 14.2]], 1.06, ER),
    loft([[12.5, 0.2, 0.15], [10, 1.5, 0.9, 0.3], [3, 2.4, 1.3, 0.6], [-6, 2.0, 1.1, 0.6], [-9.6, 1.1, 0.5, 0.4]], E2, 22),
    slab([[8.5, -1.1], [8.5, 1.1], [-8.5, 1.5], [-8.5, -1.5]], 0.1, '#565b63', (x, z, w) => [x, 1.9 + w, z]), slab([[7.5, -0.12], [7.5, 0.12], [-7.8, 0.12], [-7.8, -0.12]], 0.1, '#e8c23a', (x, z, w) => [x, 1.98 + w, z]),
    slab([[1.5, 3.2], [1.5, 4.8], [-3.5, 4.8], [-3.5, 3.2]], 1.1, E1, (x, z, w) => [x, 1.5 + w, z]), slab([[0.6, 3.6], [0.6, 4.4], [-2, 4.4], [-2, 3.6]], 0.7, '#12151a', (x, z, w) => [x, 2.9 + w, z]),
    ...[6.5, 10, 13].map((z) => pods([[3 - z * 0.4, 0.7, 0.6, 0.4], [1.5 - z * 0.4, 1.1, 0.9, 0.4], [-4 - z * 0.1, 0.8, 0.6, 0.2]], E2, z, 14)),
    turret(5, 4.5, 0.9, 1.5), turret(5, -4.5, 0.9, 1.5), turret(-5, -4.5, 0.9, 1.5), fins([[-5, 0], [-8, 3.2], [-9.6, 3.2], [-9, 0]], 0.18, ER, 5.2, 0.5, 0.4)),
  nozzles: [6.5, 10, 13].flatMap((z) => [[-4.1 - z * 0.1, z, 0.8], [-4.1 - z * 0.1, -z, 0.8]]), tips: [[-4, 18], [-4, -18]], metal: 0.55,
});
D.wraith = () => ({
  geo: build(
    loft([[7, 0.02, 0.02], [4.5, 0.4, 0.25], [1.5, 1.0, 0.55], [-2.5, 1.2, 0.5], [-4.8, 0.7, 0.2]], '#0d0f13', 12),
    loft([[4.4, 0.05, 0.04, 0.22], [3.5, 0.26, 0.26, 0.34], [2, 0.08, 0.1, 0.52]], '#4d0a30', 10),
    wings([[5, 0.3], [1.6, 1.7], [-2.8, 6.6], [-4.4, 7.0], [-3.2, 4.4], [-4.8, 3.2], [-3.6, 1.8], [-4.8, 0.3]], 0.15, '#14171c'), wings([[1.9, 1.5], [-2.7, 6.62], [-3.1, 6.6], [1.1, 1.5]], 0.17, '#7a1030'),
    fins([[-2.4, 0], [-4.4, 1.9], [-5.1, 1.9], [-4.6, 0]], 0.08, '#14171c', 1.6, 0.2, 0.85)),
  nozzles: [[-4.6, 0.6, 0.5], [-4.6, -0.6, 0.5]], tips: [[-4.2, 7], [-4.2, -7]], glow: [1, 0.15, 0.5], metal: 0.8,
});
D.cargo = () => ({
  geo: build(
    loft([[4.4, 0.1, 0.1], [3.8, 0.7, 0.65], [2, 1.0, 0.95], [-2.4, 0.95, 0.9], [-4.8, 0.2, 0.35, 0.45]], '#f4f6fb', 18), loft([[1.7, 1.005, 0.955], [1.1, 1.0, 0.95]], '#ffc21f', 18), loft([[0.5, 0.995, 0.945], [-0.1, 0.985, 0.935]], '#ffc21f', 18),
    loft([[4.15, 0.25, 0.08, 0.36], [3.7, 0.55, 0.25, 0.46], [3.1, 0.3, 0.12, 0.8]], '#10304f', 12), wings([[1.4, 0.8], [0.2, 6.0], [-0.8, 6.1], [-1.0, 0.8]], 0.16, '#f4f6fb', 0.6), wings([[0.46, 4.9], [0.2, 6.03], [-0.82, 6.13], [-0.85, 4.9]], 0.17, '#ffc21f', 0.6),
    pods([[1.7, 0.2, 0.2, 0.3], [1.3, 0.36, 0.36, 0.3], [-0.4, 0.24, 0.24, 0.3]], '#ffc21f', 2.3), pods([[1.4, 0.2, 0.2, 0.3], [1.0, 0.36, 0.36, 0.3], [-0.7, 0.24, 0.24, 0.3]], '#ffc21f', 4.1),
    wings([[-3.4, 0.3], [-4.5, 2.3], [-5.0, 2.3], [-4.8, 0.3]], 0.08, '#f4f6fb', 0.5), fins([[-3.0, 0], [-4.5, 2.1], [-5.2, 2.1], [-4.8, 0]], 0.08, '#ffc21f', 0, 0.6)),
  nozzles: [[-0.5, 2.3, 0.24], [-0.5, -2.3, 0.24], [-0.8, 4.1, 0.24], [-0.8, -4.1, 0.24]], tips: [[-0.3, 6.1], [-0.3, -6.1]], glow: [1, 0.6, 0.2], metal: 0.2,
});
D.missile = () => ({
  geo: build(loft([[1.15, 0.02, 0.02], [0.8, 0.15, 0.15], [-0.8, 0.15, 0.15], [-0.95, 0.1, 0.1]], '#d8dad6', 10), loft([[0.62, 0.16, 0.16], [0.45, 0.16, 0.16]], ER, 10),
    wings([[-0.4, 0.1], [-0.75, 0.5], [-1.0, 0.5], [-0.95, 0.1]], 0.03, ER), fins([[-0.4, -0.5], [-0.4, 0.5], [-1, 0.5], [-1, -0.5]], 0.03, ER, 0, 0)),
  nozzles: [[-1, 0, 0.3]], tips: [], metal: 0.3,
});
D.wingman = () => ({
  geo: build(loft([[1.5, 0.02, 0.02], [0.8, 0.2, 0.16], [-0.8, 0.26, 0.18], [-1.1, 0.18, 0.12]], '#9aa6b2', 10), wings([[0.6, 0.15], [-0.7, 1.4], [-1.05, 1.4], [-0.8, 0.15]], 0.05, '#7d8996'), wings([[-0.4, 1.1], [-0.7, 1.42], [-1.06, 1.42], [-1.0, 1.1]], 0.06, '#e08a2c')),
  nozzles: [[-1.1, 0, 0.22]], tips: [], metal: 0.6,
});
export const MODELS = {};
for (const k in D) { const m = D[k](); MODELS[k] = { glow: [1, 0.22, 0.06], scale: 1, ...m }; }
MODELS.gold = { ...MODELS.interceptor, glow: [1.4, 0.85, 0.15] };

// Panel lines, rivets and wear, projected from above over every aircraft.
export const panelTexture = () => {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S);
  const R = Math.random;
  const split = (x, y, w, h, d) => {
    if (d > 0 && (w > 90 || h > 90) && R() < 0.94) { const k = 0.3 + R() * 0.4; if (w > h) { split(x, y, w * k, h, d - 1); split(x + w * k, y, w * (1 - k), h, d - 1); } else { split(x, y, w, h * k, d - 1); split(x, y + h * k, w, h * (1 - k), d - 1); } return; }
    const v = 226 + R() * 29 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(20,24,40,.2)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect(x + 2.5, y + 2.5, w - 3, h - 3);
  };
  split(0, 0, S, S, 9);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
