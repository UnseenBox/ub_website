// Turns the rules' state (G) into the 3D picture. Sim (x, y) is world (x, 0, y); heading 0 points along +X.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, tier } from './sim.js';
import { U, JETS } from './data.js';
import { planeById } from './planes.js';
import { planeModel } from './planemodels.js';
import { MODELS, panelTexture } from './models.js';
import { World, THEMES } from './world.js';
import { Particles, Trails, Quads, Debris, FIRE, SPARK, SMOKE, GLOW, RING } from './fx.js';

const R = Math.random, TILT = 1.13, FOV = 40;
export const V = { W: 1, H: 1, fps: 60, q: 0, cine: null, flash: 0, hurt: 0, time: 0, theme: -1, cinematic: false };
let ren, scene, cam, comp, bloom, fin, world, P, T, Q, deb, coreM, coinM, mineM, boomL, bossMesh, panel, pmrem;
const fleet = {}, player = {}, envs = [], wrecks = [], streaks = [];
const eul = new THREE.Euler(0, 0, 0, 'YZX'), quat = new THREE.Quaternion(), mtx = new THREE.Matrix4(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), tmpC = new THREE.Color();
const focus = new THREE.Vector3(), camA = { p: new THREE.Vector3(), l: new THREE.Vector3() }, camB = { p: new THREE.Vector3(), l: new THREE.Vector3() };
let lead = { x: 0, y: 0 }, zoom = 46;

// Metal with a coloured edge light so aircraft read clearly against any background
const metal = (m, rim, k = 1, env = 0.85, self = 0.12) => {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: panel, metalness: m, roughness: 0.3, envMapIntensity: env, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'jet' + self;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(rim).multiplyScalar(k * 0.5) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.02, ' + self.toFixed(2) + ') + uRim * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);\n#include <opaque_fragment>');
  };
  return mat;
};
class Fleet {
  constructor(type, cap, rim, k) {
    const m = MODELS[type]; this.n = 0; this.cap = cap;
    this.mesh = new THREE.InstancedMesh(m.geo, metal(m.metal, rim, k), cap);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
  }
  put(x, y, z, ang, roll, pitch, s, r = 1, g = r, b = r) {
    if (this.n >= this.cap) return;
    quat.setFromEuler(eul.set(roll, -ang, pitch)); mtx.compose(v3.set(x, y, z), quat, sc.setScalar(s));
    this.mesh.setMatrixAt(this.n, mtx); this.mesh.setColorAt(this.n++, tmpC.setRGB(r, g, b));
  }
  flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; } this.n = 0; }
}
const envFor = (i) => {
  if (envs[i]) return envs[i];
  const t = THEMES[i], s = new THREE.Scene(), sun = new THREE.Vector3(...t.dir).normalize();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { a: { value: t.sky }, b: { value: t.hor }, c: { value: t.deep }, d: { value: t.sun.clone().multiplyScalar(t.sunI) }, s: { value: sun }, l: { value: t.cloudL } },
    vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 a,b,c,d,s,l; varying vec3 v; void main(){ vec3 n=normalize(v); vec3 k=n.y>0.?mix(b*1.1,a*1.6+l*.28,pow(n.y,.5)):mix(b*.8,c*1.5,pow(-n.y,.4)); float q=max(dot(n,s),0.); k+=d*(pow(q,60.)*9.+pow(q,6.)*.7); gl_FragColor=vec4(k,1.); }',
  })));
  return (envs[i] = pmrem.fromScene(s, 0.02).texture);
};

export const init = (canvas) => {
  ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  { const x = ren.getContext().getExtension('WEBGL_debug_renderer_info'), n = x ? ren.getContext().getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; if (/Intel|Mali|Adreno|PowerVR|SwiftShader|Basic/i.test(n)) V.q = 2; } // start lighter on integrated graphics
  ren.toneMapping = THREE.NoToneMapping; pmrem = new THREE.PMREMGenerator(ren);
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 9000); panel = panelTexture();
  world = new World(scene, ren); P = new Particles(scene, world.noise); T = new Trails(scene, world.noise); Q = new Quads(scene, world.noise); deb = new Debris(scene, metal(0.5, '#ff5a20', 0.6));
  for (const t in JETS) if (!JETS[t].boss) fleet[t] = new Fleet(t, 70, t === 'cargo' ? '#fff0c0' : '#ff4a7a', t === 'ace' ? 1.6 : 1);
  fleet.missile = new Fleet('missile', 240, '#ff8a50', 1); fleet.wingman = new Fleet('wingman', 8, '#bfe4ff', 1);
  bossMesh = {}; for (const t of ['fortress', 'carrier', 'wraith']) { const m = new THREE.Mesh(MODELS[t].geo, metal(MODELS[t].metal, t === 'wraith' ? '#ff2a7a' : '#ff4a7a', t === 'wraith' ? 2 : 0.9)); m.rotation.order = 'YZX'; m.visible = false; scene.add(m); bossMesh[t] = m; }
  coreM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.6, 1.5) }), 340); coreM.frustumCulled = false; scene.add(coreM);
  coinM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 18), new THREE.MeshStandardMaterial({ color: 0xffc21f, metalness: 0.55, roughness: 0.22, emissive: 0xff9a00, emissiveIntensity: 0.55 }), 240); coinM.frustumCulled = false; scene.add(coinM);
  mineM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x30363d, metalness: 0.8, roughness: 0.35 }), 60); mineM.frustumCulled = false; scene.add(mineM);
  boomL = new THREE.PointLight(0xff8a3a, 0, 70, 1.4); scene.add(boomL);
  for (let i = 0; i < 90; i++) streaks.push({ x: R() * 200, y: R() * 200, h: U.rand(-6, 7) });
  comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  comp.addPass(new RenderPass(scene, cam));
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.55, 1.35); comp.addPass(bloom);
  fin = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uSpd: { value: 0 }, uLow: { value: 0 }, uBar: { value: 0 }, uGold: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT,uHurt,uFlash,uSpd,uLow,uBar,uGold; varying vec2 v;
    vec3 tone(vec3 c){ float s=.76,x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float q=1.-s,n=1.-q*q/(p+q-s); c*=n/p; return mix(c,vec3(n),1.-1./(.15*(p-n)+1.)); } // keeps bright colours pure
    void main(){ vec2 d=v-.5; float r=dot(d,d); vec3 c=vec3(0.); float k=uSpd*r*.05; float ab=uHurt*.006+uSpd*r*.0009;
      float j=fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453)*.5; vec2 o=d*(k*1.4+ab*1.4); vec3 s0=texture2D(tDiffuse,v-o*(j-.9)).rgb,s1=texture2D(tDiffuse,v).rgb,s2=texture2D(tDiffuse,v-o*(j+.4)).rgb; c=vec3(s0.r*.6+s1.r*.4,s0.g*.2+s1.g*.6+s2.g*.2,s1.b*.4+s2.b*.6);
      c=c*.82+uFlash*vec3(1.,.97,.95); c=tone(c); c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.22); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.14);
      c*=1.-r*.3; float e=smoothstep(.1,.5,r); c=mix(c,vec3(1.,.08,.22)*(.45+l),e*(uHurt+uLow*(.45+.3*sin(uT*6.)))); c+=vec3(1.,.55,.1)*e*uGold*(.5+.12*sin(uT*9.));
      c*=step(uBar*.11,v.y)*step(uBar*.11,1.-v.y); gl_FragColor=vec4(c,1.); }`,
  })); comp.addPass(fin);
  resize();
};
const RATIO = [1.5, 1, 0.88, 0.75, 0.6], MSAA = [4, 4, 2, 0, 0];
export const resize = () => {
  V.W = innerWidth; V.H = innerHeight; const pr = Math.min(devicePixelRatio || 1, RATIO[V.q]);
  ren.setPixelRatio(pr); ren.setSize(V.W, V.H); comp.setPixelRatio(pr); comp.setSize(V.W, V.H);
  const s = MSAA[V.q]; for (const t of [comp.renderTarget1, comp.renderTarget2]) if (t.samples !== s) { t.samples = s; t.dispose(); }
  cam.aspect = V.W / V.H; cam.updateProjectionMatrix(); G.aspect = cam.aspect; G.short = V.H < 430;
};
export const project = (x, y, out = {}) => { v3.set(x, 0, y).project(cam); out.x = (v3.x * 0.5 + 0.5) * V.W; out.y = (0.5 - v3.y * 0.5) * V.H; out.behind = v3.z > 1; return out; };
export const pick = (px, py, out = {}) => {
  v3.set(px / V.W * 2 - 1, 1 - py / V.H * 2, 0.5).unproject(cam).sub(cam.position);
  const t = v3.y < -1e-4 ? -cam.position.y / v3.y : 500; out.x = cam.position.x + v3.x * t; out.y = cam.position.z + v3.z * t; return out;
};
export const reset = () => { T.clear(); wrecks.length = 0; deb.l.length = 0; P.A.array.fill(-99); P.lo = 0; P.hi = P.cap - 1; focus.set(G.p.x, 0, G.p.y); lead.x = lead.y = 0; zoom = G.viewH; V.hurt = 0; };
export const playCine = (kind, dur) => { V.cine = { kind, dur, t: 0 }; if (kind !== 'start') { V.flash = 0.9; P.A.array.fill(-99); P.lo = 0; P.hi = P.cap - 1; wrecks.length = 0; deb.l.length = 0; } };

// ---------------------------------------------------------------- effects
let booms = 0; const bolts = []; // explosions this frame (many at once are drawn lighter) and live lightning
const BEAM = [[0.25, 0.95, 1.6], [0.3, 0.55, 2], [1.1, 0.35, 2], [2, 0.25, 0.75], [2, 0.75, 0.18]];
const explode = (x, z, r, o = {}) => {
  booms++; const y = o.y || 0, n = Math.ceil((5 + r * 4) * (booms > 5 && r < 5 ? 0.4 : 1)), vx = o.vx || 0, vz = o.vy || 0, big = r > 5;
  P.add(GLOW, x, y + 0.5, z, 0, 0, 0, 0.16 + r * 0.02, r * 1.5, r * 2.3, 0, 0.75, 0.36, 0.14);
  P.add(RING, x, y, z, 0, 0, 0, 0.35 + r * 0.06, r * 0.4, r * 3.1, 0, 0.8, 0.45, 0.2);
  for (let i = 0; i < n; i++) { const a = R() * 6.283, s = (1 + R() * 4.2) * r * 0.9; P.add(FIRE, x + Math.cos(a) * r * 0.25, y, z + Math.sin(a) * r * 0.25, vx + Math.cos(a) * s, (R() - 0.2) * s, vz + Math.sin(a) * s, 0.3 + R() * 0.38 + r * 0.04, r * 0.4, r * (0.7 + R() * 0.6), 3.4, 0.85, 0.8, 0.75, i * 0.006); }
  for (let i = 0; i < n * 1.3; i++) { const a = R() * 6.283, s = (9 + R() * 26) * (0.6 + r * 0.22); P.add(SPARK, x, y, z, vx + Math.cos(a) * s, (R() - 0.3) * s * 0.6, vz + Math.sin(a) * s, 0.25 + R() * 0.5, 0.1 + r * 0.02, 0.03, 2.6, 1.6, 0.75, 0.25); }
  for (let i = 0; i < n * 0.6; i++) { const a = R() * 6.283, s = R() * 2.5 * r; const k = 0.2 + R() * 0.14; P.add(SMOKE, x, y, z, vx * 0.5 + Math.cos(a) * s, 1, vz * 0.5 + Math.sin(a) * s, 1 + R() * 1.2 + r * 0.1, r * 0.6, r * (1.5 + R()), 2.4, k, k, k * 1.1, 0.08); }
  if (r > 2) { boomL.position.set(x, y + 4, z); boomL.intensity = Math.max(boomL.intensity, Math.min(800, 170 * r)); }
  if (big) for (let i = 0; i < 16; i++) { const a = R() * 6.283, q = R() * r * 1.3, d = 0.1 + i * 0.07; for (let j = 0; j < 7; j++) { const b = R() * 6.283; P.add(FIRE, x + Math.cos(a) * q, y, z + Math.sin(a) * q, Math.cos(b) * 9, R() * 6, Math.sin(b) * 9, 0.5 + R() * 0.4, r * 0.2, r * 0.55, 2.5, 0.9, 0.8, 0.72, d); } P.add(RING, x + Math.cos(a) * q, y, z + Math.sin(a) * q, 0, 0, 0, 0.5, 1, r, 0, 0.9, 0.5, 0.2, d); }
};
const KINDC = { gun: [2, 1, 0.25], aam: [2, 0.55, 0.2], flare: [2, 1.2, 0.35], wing: [0.35, 1, 2], laser: [0.3, 1.2, 2], emp: [0.8, 0.8, 2.2], mine: [2, 0.35, 0.2], burn: [2, 0.6, 0.12] }; // colour of each weapon
const handlers = {
  boom(e) {
    explode(e.x, e.y, e.boss ? e.r * 1.3 * G.s : e.r * 0.95, { vx: e.vx, vy: e.vy }); // only the speed: e.y is a place on the map, not a height
    if (e.jet) { deb.burst(e.x, e.y, e.vx, e.vy, e.boss ? 60 : 4 + e.r * 2 | 0, e.boss ? 2.4 : 0.5 + e.r * 0.16); if (!e.boss && e.type && wrecks.length < 14) wrecks.push({ type: e.type, x: e.x, y: 0, z: e.y, ang: e.ang, vx: e.vx * 1.8, vz: e.vy * 1.8, vy: 1, r: 0, w: (R() < 0.5 ? -1 : 1) * (3 + R() * 5), sp: (R() - 0.5) * 4, t: 0 }); }
    if (e.boss) V.flash = Math.max(V.flash, 1.2);
  },
  launch(e) { const c = Math.cos(e.ang), s = Math.sin(e.ang); for (let i = 0; i < 5; i++) P.add(SMOKE, e.x, 0, e.y, -c * 7 * R() + R() * 2 - 1, 0, -s * 7 * R() + R() * 2 - 1, 0.7 + R() * 0.4, 0.4, 1.7, 3, 0.8, 0.8, 0.82); P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.16, 2, 3, 0, 1.5, 0.7, 0.3); },
  gun(e) { const c = Math.cos(G.p.ang), s = Math.sin(G.p.ang), k = 1.5 + e.l * 0.45; P.add(GLOW, e.x, 0.1, e.y, G.p.vx, 0, G.p.vy, 0.06, k, k * 1.5, 0, 1.9, 1, 0.4); P.add(FIRE, e.x + c, 0.1, e.y + s, G.p.vx + c * 22, 0, G.p.vy + s * 22, 0.1, k * 0.5, k * 0.9, 2, 1, 1, 1); if (R() < 0.5) P.add(SMOKE, e.x, 0, e.y, G.p.vx * 0.5 + R() * 6 - 3, 1, G.p.vy * 0.5 + R() * 6 - 3, 0.5, 0.4, 1.6, 2, 0.6, 0.6, 0.62); },
  wgun(e) { P.add(GLOW, e.x, 0.1, e.y, G.p.vx, 0, G.p.vy, 0.05, 1, 1.5, 0, 0.5, 1.2, 1.9); },
  pop(e) { P.add(GLOW, e.x, 0.3, e.y, 0, 0, 0, 0.14, e.r * 0.9, e.r * 1.6, 0, 1.7, 0.75, 0.25); for (let i = 0; i < 3; i++) { const a = R() * 6.283; P.add(FIRE, e.x, 0.2, e.y, Math.cos(a) * 9, R() * 3, Math.sin(a) * 9, 0.28, e.r * 0.25, e.r * 0.7, 2.5, 1, 1, 1); } },
  nuke(e) {
    const r = e.r; explode(e.x, e.y, r * 0.62); V.flash = Math.max(V.flash || 0, 0.16); V.kick = Math.max(V.kick || 0, 0.35);
    P.add(GLOW, e.x, 1, e.y, 0, 0, 0, 0.16, r * 2, r * 3, 0, 2, 1.6, 1.1); for (let i = 0; i < 3; i++) P.add(RING, e.x, 0.1 * i, e.y, 0, 0, 0, 0.4 + i * 0.16, r * 0.3, r * (2.5 - i * 0.5), 0, 1.9, 1 - i * 0.25, 0.3, i * 0.05);
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + R() * 0.2, v = r * (3 + R() * 2); P.add(SPARK, e.x, 0.2, e.y, Math.cos(a) * v, R() * 8, Math.sin(a) * v, 0.4 + R() * 0.4, 0.22, 0.04, 1.8, 2.2, 1, 0.3); }
  },
  drop(e) { P.add(SMOKE, e.x, 0, e.y, 0, 0, 0, 0.5, 0.6, 2, 2, 0.5, 0.5, 0.55); },
  bolt(e) {
    bolts.push({ ...e, t: 0.2, s: -1, p: [] }); if (bolts.length > 40) bolts.shift();
    P.add(GLOW, e.x2, 0.4, e.y2, 0, 0, 0, 0.2, 3, 5.5, 0, 0.7, 1, 2); for (let i = 0; i < 7; i++) { const a = R() * 6.283, v = 14 + R() * 26; P.add(SPARK, e.x2, 0.3, e.y2, Math.cos(a) * v, R() * 6, Math.sin(a) * v, 0.25 + R() * 0.2, 0.15, 0.03, 2.5, 0.9, 1.3, 2.4); }
  },
  melt(e) { if (R() < 0.6) { const a = e.ang + (R() - 0.5) * 1.5, v = 18 + R() * 40; P.add(SPARK, e.x, 0.4, e.y, Math.cos(a) * v, R() * 8, Math.sin(a) * v, 0.3 + R() * 0.25, 0.2, 0.03, 2, 2, 1.6, 1.2); } },
  laser(e) { const g = BEAM[e.l]; V.kick = Math.max(V.kick || 0, 0.7); V.flash = Math.max(V.flash || 0, 0.14); P.add(GLOW, e.x, 0.5, e.y, G.p.vx, 0, G.p.vy, 0.3, 5, 15, 0, ...g); P.add(RING, e.x, 0, e.y, G.p.vx, 0, G.p.vy, 0.4, 2, 18, 0, ...g); },
  // a weapon just picked: it lights up around you
  over(e) {
    const g = KINDC[e.id]; V.flash = Math.max(V.flash || 0, e.fresh ? 0.5 : 0.25); V.kick = Math.max(V.kick || 0, e.fresh ? 1.3 : 0.7);
    for (let i = 0; i < 3; i++) P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.5 + i * 0.18, 1, (e.fresh ? 46 : 28) - i * 10, 0, ...g, i * 0.06); P.add(GLOW, e.x, 0.5, e.y, G.p.vx, 0, G.p.vy, 0.5, 5, 22, 0, ...g);
    for (let i = 0; i < 44; i++) { const a = R() * 6.283, v = 25 + R() * 70; P.add(SPARK, e.x, 0.3, e.y, Math.cos(a) * v, R() * 10, Math.sin(a) * v, 0.4 + R() * 0.5, 0.22, 0.04, 1.6, g[0] * 1.4, g[1] * 1.4, g[2] * 1.4); }
  },
  egun(e) { P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.08, 0.9, 1.2, 0, 1.5, 0.4, 0.2); },
  spark(e) { for (let i = 0; i < 4; i++) { const a = e.ang + Math.PI + (R() - 0.5) * 1.9, s = 8 + R() * 18; P.add(SPARK, e.x, 0.2, e.y, Math.cos(a) * s, R() * 6, Math.sin(a) * s, 0.14 + R() * 0.18, 0.07, 0.02, 3, 1.5, 1, 0.5); } P.add(GLOW, e.x, 0.2, e.y, 0, 0, 0, 0.09, 0.6, 0.9, 0, 1.4, 0.9, 0.5); },
  hurt(e) { V.hurt = Math.min(1, V.hurt + (e.d > 7 ? 0.8 : 0.22)); for (let i = 0; i < (e.d > 7 ? 14 : 4); i++) { const a = R() * 6.283, s = 8 + R() * 24; P.add(SPARK, e.x, 0.4, e.y, G.p.vx + Math.cos(a) * s, R() * 9, G.p.vy + Math.sin(a) * s, 0.3 + R() * 0.3, 0.1, 0.03, 2.5, 1.8, 0.7, 0.2); } },
  death(e) { explode(e.x, e.y, 5.4, { vx: G.p.vx * 0.5, vy: G.p.vy * 0.5 }); deb.burst(e.x, e.y, G.p.vx * 0.6, G.p.vy * 0.6, 34, 1); V.flash = 0.9; },
  fizzle(e) { for (let i = 0; i < 7; i++) P.add(SMOKE, e.x, 0, e.y, R() * 4 - 2, -2, R() * 4 - 2, 0.8 + R() * 0.5, 0.4, 1.6, 2, 0.35, 0.36, 0.4); },
  split(e) { P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.2, 2, 4, 0, 1.8, 0.6, 0.3); P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.3, 0.5, 4, 0, 1, 0.4, 0.2); },
  clash(e) { P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.45, 1, 7, 0, 0.35, 0.95, 0.65); },
  graze(e) { for (let i = 0; i < 6; i++) { const a = R() * 6.283; P.add(SPARK, e.x, 0.3, e.y, G.p.vx * 0.7 + Math.cos(a) * 15, 0, G.p.vy * 0.7 + Math.sin(a) * 15, 0.3, 0.08, 0.02, 2, 0.4, 1.5, 1.2); } },
  lock(e) { P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.7, 5, 1, 0, 1.5, 0.15, 0.1); },
  emp(e) { V.flash = Math.max(V.flash || 0, 0.22); V.kick = Math.max(V.kick || 0, 0.6); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + R() * 0.4, q = e.r * (0.75 + R() * 0.3); bolts.push({ x: e.x, y: e.y, x2: e.x + Math.cos(a) * q, y2: e.y + Math.sin(a) * q, n: 1, t: 0.3, s: -1, p: [] }); } for (let i = 0; i < 4; i++) P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.5 + i * 0.12, 1, e.r * (1 - i * 0.12), 0, 0.3, 0.8, 1.7, i * 0.05); P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.3, e.r * 0.5, e.r * 0.8, 0, 0.25, 0.6, 1.3); for (let i = 0; i < 26; i++) { const a = R() * 6.283, s = e.r * 3; P.add(SPARK, e.x, 0, e.y, Math.cos(a) * s, 0, Math.sin(a) * s, 0.4, 0.1, 0.02, 2, 0.4, 1, 2); } },
  flare(e) { P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.35, 6, 14 + e.l * 2, 0, 1.9, 1.1, 0.4); P.add(RING, e.x, 0, e.y, G.p.vx, 0, G.p.vy, 0.4, 2, 16, 0, 1.8, 1, 0.3); },
  dash(e) {
    const c = Math.cos(e.ang), s = Math.sin(e.ang); V.kick = 1;
    P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.3, 4, 11, 0, 0.4, 1.1, 1.8); for (let i = 0; i < 2; i++) P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.4 + i * 0.14, 1, 13 * G.s * (1 - i * 0.35), 0, 0.3, 1, 1.7, i * 0.05);
    for (let i = 0; i < 26; i++) { const a = e.ang + Math.PI + (R() - 0.5) * 1.3, v = 20 + R() * 50; P.add(SPARK, e.x - c * 2, 0.2, e.y - s * 2, Math.cos(a) * v, 0, Math.sin(a) * v, 0.25 + R() * 0.35, 0.16, 0.03, 2, 0.5, 1.4, 2.2); }
  },
  steal(e) { P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.35, 0.6, 6, 0, 0.3, 1.2, 1.9); P.add(GLOW, e.x, 0, e.y, 0, 0, 0, 0.22, 2, 4.5, 0, 0.3, 1.1, 1.8); },
  ram(e) { P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.4, 1, 12, 0, 1.6, 0.9, 0.3); V.kick = Math.max(V.kick || 0, 0.5); },
  fury(e) { V.flash = 0.7; V.kick = 1.4; for (let i = 0; i < 3; i++) P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.6 + i * 0.2, 1, 45 - i * 12, 0, 1.8, 1, 0.2, i * 0.06); for (let i = 0; i < 50; i++) { const a = R() * 6.283, v = 25 + R() * 60; P.add(SPARK, e.x, 0.2, e.y, Math.cos(a) * v, R() * 10, Math.sin(a) * v, 0.5 + R() * 0.5, 0.22, 0.04, 1.6, 2.2, 1.2, 0.3); } },
  gift(e) { V.flash = 0.4; for (let i = 0; i < 60; i++) { const a = R() * 6.283, v = 8 + R() * 45; P.add(SPARK, e.x, 0.2, e.y, Math.cos(a) * v, R() * 12, Math.sin(a) * v, 0.6 + R() * 0.7, 0.22, 0.04, 1.5, 2.2, 1.4, 0.3); } P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.7, 1, 24, 0, 1.8, 1.2, 0.3); },
  coin(e) { P.add(GLOW, e.x, 0.5, e.y, G.p.vx, 0, G.p.vy, 0.16, 1, 1.8, 0, 1.2, 0.8, 0.15); },
  spill(e) { for (let i = 0; i < 12; i++) { const a = R() * 6.283, v = 8 + R() * 22; P.add(SPARK, e.x, 0.3, e.y, Math.cos(a) * v, R() * 8, Math.sin(a) * v, 0.5 + R() * 0.3, 0.2, 0.04, 2, 2.2, 1.5, 0.3); } },
  ring(e) { V.kick = Math.max(V.kick || 0, 0.5); P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.45, 4, 15, 0, 1.6, 1.2, 0.3); for (let i = 0; i < 16; i++) { const a = R() * 6.283, v = 20 + R() * 25; P.add(SPARK, e.x, 0.3, e.y, G.p.vx * 0.5 + Math.cos(a) * v, 0, G.p.vy * 0.5 + Math.sin(a) * v, 0.4, 0.16, 0.03, 2, 2, 1.4, 0.3); } },
  core(e) { P.add(GLOW, e.x, 0.5, e.y, G.p.vx, 0, G.p.vy, 0.14, 0.8, 1.4, 0, 0.2, 0.9, 0.5); },
  item(e) { P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.5, 1, 9, 0, 0.4, 1.3, 0.8); },
  evo(e) { V.flash = 0.45; P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.8, 1, 26, 0, 1.6, 1, 0.3); },
  tier(e) { playCine('frame', 2.3); P.add(RING, e.x, 0, e.y, 0, 0, 0, 0.9, 1, 40, 0, 1, 1.2, 1.6); },
};
export const onEvent = (e) => handlers[e.k] && handlers[e.k](e);

// ---------------------------------------------------------------- drawing the aircraft
const flame = (x, z, ang, n, k, len, glow, y = 0) => {
  const c = Math.cos(ang), s = Math.sin(ang), px = x + (c * n[0] - s * n[1]) * k, pz = z + (s * n[0] + c * n[1]) * k, L = len * (0.92 + R() * 0.16) * k;
  Q.add(4, px - c * L, y, pz - s * L, ang, L, n[2] * k * 2.3, glow[0], glow[1], glow[2], (n[1] * 3.7 + x * 0.01) % 1);
  Q.add(0, px - c * 0.2, y, pz - s * 0.2, 0, n[2] * k * 3.2, n[2] * k * 3.2, glow[0], glow[1], glow[2], 0.55);
  return [px, pz];
};
const trailO = (r, g, b, a, w0, w1, life, add, gap) => ({ r, g, b, a, w0, w1, life, add, gap }), FLT = trailO(1.5, 0.48, 0.08, 0.95, 0.75, 0.15, 0.7, 0.35, 0.8);
const CRD = trailO(1.6, 1, 0.2, 0.8, 0.9, 0.1, 0.5, 0.5, 1);
const OWNR = trailO(1.5, 0.42, 0.08, 0.95, 0.5, 0.1, 0.6, 0.3, 1), WINGT = trailO(0.2, 0.6, 1.5, 0.8, 0.4, 0.05, 0.5, 0.5, 1);
const SMK = trailO(0.92, 0.9, 0.9, 0.8, 0.24, 1.25, 1.7, 0, 1.4), HJ = trailO(0.15, 0.75, 1, 0.95, 0.5, 0.06, 0.7, 1, 1.2), SMKF = trailO(0.75, 0.75, 0.78, 0.35, 0.12, 0.55, 1.1, 0, 1.1), VAP = trailO(1, 1, 1, 0.5, 0.05, 0.3, 0.9, 0.12, 0.8), EXH = trailO(1, 0.16, 0.05, 0.4, 0.22, 0.05, 0.5, 1, 1);

const plane = (id) => {
  if (player[id]) return player[id];
  const m = planeModel(id), mesh = new THREE.Mesh(m.geo, metal(m.metal, '#e2f2ff', 1.1, 0.95, 0.5)); mesh.rotation.order = 'YZX'; mesh.visible = false; scene.add(mesh); return (player[id] = mesh);
};
const drawPlayer = (dt, t) => {
  const p = G.p, id = G.mode === 'title' && V.showPlane ? V.showPlane : G.plane.id, i = planeById(id).eng, m = planeModel(id), k = m.scale * (V.cinematic ? 1 : 1.5), dead = G.mode === 'dead', o = plane(id);
  for (const q in player) player[q].visible = q === id && !dead; if (dead) return;
  const roll = U.clamp(p.av * 0.42, -1.15, 1.15);
  V.roll = U.lerp(V.roll || 0, roll, 1 - Math.exp(-10 * dt));
  o.position.set(p.x, 0, p.y); o.rotation.set(V.roll, -p.ang, 0); o.scale.setScalar(k);
  const c = Math.cos(p.ang), s = Math.sin(p.ang), thr = 0.75 + 0.5 * p.spd / (p.speed || 20), burn = p.burnOn;
  m.nozzles.forEach((n, j) => {
    const e = flame(p.x, p.y, p.ang, n, k, (i ? 2.1 + i * 0.5 : 0.8) * thr, m.glow, 0);
    T.point('e' + j, e[0], 0, e[1], t, trailO(m.glow[0], m.glow[1], m.glow[2], i ? 0.5 : 0.2, 0.3 * k, 0.04, 0.45 + i * 0.1, 1, 0.8));
  });
  if (!V.cinematic && p.dash > 0) { // a blue comet while dashing
    Q.add(4, p.x - c * 7 * k, -0.1, p.y - s * 7 * k, p.ang, 8 * k, 4.2 * k, 0.3, 1, 1.8, 0.3); Q.add(0, p.x, 0.3, p.y, 0, 5 * k, 5 * k, 0.3, 0.9, 1.6, 0.9);
    T.point('d', p.x, 0, p.y, t, trailO(0.3, 0.9, 1.6, 0.9, 1.7 * k, 0.2, 0.55, 1, 1));
  }
  if (!V.cinematic && G.fury > 0) { // gold fire while furious; it flickers just before it ends
    const a = G.fury < 1.5 ? 0.45 + 0.55 * Math.sin(t * 24) : 1; Q.add(4, p.x - c * 5 * k, -0.2, p.y - s * 5 * k, p.ang, 6.5 * k, 5 * k, 1.8 * a, 0.95 * a, 0.2 * a, 0.7); Q.add(0, p.x, 0.2, p.y, 0, 6 * k, 6 * k, 1.5, 0.85, 0.2, 0.8 * a); Q.add(6, p.x, 0.4, p.y, 0, 9 * k, 9 * k, 1.4, 0.9, 0.3, 0.7 * a);
    T.point('f0', p.x, 0, p.y, t, trailO(1.6, 0.8, 0.15, 0.9, 1.5 * k, 0.1, 0.7, 1, 1)); if (R() < dt * 70) P.add(SPARK, p.x, 0.3, p.y, R() * 24 - 12 - c * 14, R() * 5, R() * 24 - 12 - s * 14, 0.5, 0.18, 0.03, 1.5, 2.2, 1.2, 0.3);
  }
  if (!V.cinematic) Q.add(8, p.x, -1.4, p.y, 0, 7.5 * k, 7.5 * k, 0, 0, 0, 0.62);
  if (burn) {
    const L = p.burnR * 0.5, ev = p.weapons.burn >= 4, g = ev ? [2.3, 0.4, 0.07] : [1.9, 0.55, 0.1], w = p.burnR * p.burnW * 0.8;
    Q.add(0, p.x - c * L * 0.8, -0.4, p.y - s * L * 0.8, 0, p.burnR * 0.75, p.burnR * 0.75, g[0], g[1], g[2], 0.22);
    for (let i = 0, n = Math.min(9, dt * 260); i < n; i++) { const a = p.ang + Math.PI + (R() - 0.5) * p.burnW * 1.7, v = p.burnR * (1.6 + R() * 1.8), q = R() * 4; P.add(FIRE, p.x - c * 2 + Math.cos(a) * q, 0, p.y - s * 2 + Math.sin(a) * q, p.vx * 0.5 + Math.cos(a) * v, R() * 2, p.vy * 0.5 + Math.sin(a) * v, 0.3 + R() * 0.3, 0.8, p.burnR * 0.16 + R() * 1.6, 1.6, ...(ev ? [1.25, 0.85, 0.7] : [1, 1, 1])); }
    for (let j = -2; j <= 2; j++) { const a = p.ang + j * p.burnW * 0.36 + Math.sin(t * 17 + j * 2) * 0.05; Q.add(4, p.x - c * 2 - Math.cos(a) * L, -0.1, p.y - s * 2 - Math.sin(a) * L, a, L, w * (j ? 0.6 : 0.9), g[0], g[1], g[2], j * 0.31 + 0.4); }
  }
  if (m.prop) for (const z of m.props || [0]) Q.add(5, p.x + (c * m.prop - s * z) * k, 0, p.y + (s * m.prop + c * z) * k, p.ang, 1.2 * k, 1.2 * k, 1, 1, 1, 1);
  const hard = U.clamp((Math.abs(p.av) / p.turn - 0.35) * 1.7, 0, 1), cr = Math.cos(V.roll), sr = Math.sin(V.roll);
  m.tips.forEach(([x, z], j) => T.point('w' + j, p.x + (c * x - s * z * cr) * k, -z * sr * k, p.y + (s * x + c * z * cr) * k, t, { ...VAP, a: 0.06 + hard * 0.75 }));
  if (p.inv > 0.25 && G.mode === 'play') { const a = Math.min(1, p.inv); Q.add(7, p.x, 0, p.y, 0, 3.6 * k, 3.6 * k, 0.35, 0.9, 1.6, a * (0.6 + 0.4 * Math.sin(t * 22))); }
  if (p.hp < p.maxHp * 0.35 && R() < dt * 34) P.add(SMOKE, p.x - c * 1.5, 0, p.y - s * 1.5, 0, 1, 0, 1.1, 0.4, 1.6, 1, 0.12, 0.12, 0.13);
  if (p.hp < p.maxHp * 0.22 && R() < dt * 26) P.add(FIRE, p.x - c * 1.2, 0.2, p.y - s * 1.2, p.vx * 0.6, 0, p.vy * 0.6, 0.35, 0.3, 0.9, 1);
};
const drawWorldObjects = (dt, t) => {
  booms = 0;
  const p = G.p, far = G.viewH * 1.5 * Math.max(1, G.aspect * 0.7);
  for (const e of G.jets) {
    const m = MODELS[e.type], fl = e.flash > 0 ? 5 : 1, roll = U.clamp(e.av * 0.55, -1.2, 1.2), shake = e.stun > 0 ? Math.sin(t * 40 + e.id) * 0.5 : 0;
    if (Math.abs(e.x - p.x) > far || Math.abs(e.y - p.y) > far) continue;
    const y = e.d.boss ? (e.type === 'wraith' ? 0 : -2.5) : 0, vis = 1 - e.cloak;
    if (!e.d.boss) { Q.add(8, e.x, -1.4, e.y, 0, e.r * 3.4, e.r * 3.4, 0, 0, 0, 0.4); fleet[e.type].put(e.x, 0, e.y, e.ang, roll + shake, 0, 1.4, ...(e.type === 'gold' ? [fl * 3.4, fl * 2, fl * 0.35] : [fl])); if (e.type === 'cargo') { Q.add(7, e.x, 0.2, e.y, 0, 8 + Math.sin(t * 5) * 0.5, 8 + Math.sin(t * 5) * 0.5, 1.4, 1, 0.2, 0.8); if (R() < dt * 14) P.add(SPARK, e.x, 0.4, e.y, R() * 14 - 7, R() * 4, R() * 14 - 7, 0.6, 0.16, 0.03, 1.5, 2, 1.4, 0.3); } if (e.type === 'gold') { Q.add(0, e.x, 0, e.y, 0, 7, 7, 1.2, 0.75, 0.15, 0.7 + 0.2 * Math.sin(t * 6)); if (R() < dt * 30) P.add(SPARK, e.x, 0.4, e.y, R() * 10 - 5, R() * 4, R() * 10 - 5, 0.6, 0.14, 0.03, 1.5, 2, 1.3, 0.3); } }
    if (vis > 0.25) for (const n of m.nozzles) flame(e.x, e.y, e.ang, n, e.d.boss ? 1 : 1.3, e.d.boss ? 3.2 : e.type === 'drone' ? 1.1 : 1.7, m.glow, y);
    if (m.tips.length && !e.d.boss) T.point('j' + e.id, e.x - Math.cos(e.ang) * 2.4, 0, e.y - Math.sin(e.ang) * 2.4, t, EXH);
    if (e.type === 'wraith') m.tips.forEach(([x, z], j) => T.point('b' + j, e.x + Math.cos(e.ang) * x - Math.sin(e.ang) * z, 0, e.y + Math.sin(e.ang) * x + Math.cos(e.ang) * z, t, trailO(1, 0.1, 0.45, vis * 0.7, 0.3, 0.05, 1, 1, 1)));
    if (e.hp < e.max * 0.5 && R() < dt * (e.d.boss ? 40 : 14)) { const a = R() * 6.28, q = R() * e.r * (e.d.boss ? 1.1 : 0.4); P.add(SMOKE, e.x + Math.cos(a) * q, y + 0.5, e.y + Math.sin(a) * q, 0, 2, 0, 1.2, e.d.boss ? 1 : 0.4, e.d.boss ? 4 : 1.4, 1, 0.1, 0.1, 0.11); if (e.d.boss) P.add(FIRE, e.x + Math.cos(a) * q, y + 1, e.y + Math.sin(a) * q, 0, 2, 0, 0.6, 0.7, 2, 1); }
    if (e.lock > 0) { const k = 1 - e.lock / 0.75; Q.add(2, (e.x + p.x) / 2, 0, (e.y + p.y) / 2, Math.atan2(p.y - e.y, p.x - e.x), Math.hypot(p.x - e.x, p.y - e.y) / 2, 0.12 + k * 0.16, 1, 0.08, 0.05, 0.25 + k * 0.5); }
  }
  for (const k in bossMesh) bossMesh[k].visible = false;
  const b = G.boss;
  if (b) {
    const o = bossMesh[b.type]; o.visible = true; o.position.set(b.x, b.type === 'wraith' ? 0 : -2.5, b.y); o.rotation.set(U.clamp(b.av * 0.5, -0.9, 0.9), -b.ang, 0);
    const tr = b.cloak > 0.02; if (o.material.transparent !== tr) { o.material.transparent = tr; o.material.needsUpdate = true; } o.material.opacity = 1 - b.cloak;
    o.material.emissive.setRGB(1, 0.5, 0.35); o.material.emissiveIntensity = b.flash > 0 ? 0.07 : 0;
  }
  for (const m of G.missiles) {
    const mic = m.kind === 'micro', s = mic ? 0.62 : m.kind === 'cluster' ? 1.5 : m.kind === 'hunter' ? 1.25 : 1, c = Math.cos(m.ang), n = Math.sin(m.ang), low = m.life < 0.5 && R() < 0.5, g = m.kind === 'hunter' ? [1, 0.12, 0.5] : m.kind === 'dart' ? [1, 0.75, 0.3] : [1, 0.38, 0.1];
    fleet.missile.put(m.x, 0, m.y, m.ang, t * 4 + m.id, 0, s * 1.6);
    if (!low) flame(m.x, m.y, m.ang, [-1.2, 0, 0.26], s * 1.4, mic ? 1 : 1.7, g);
    T.point('m' + m.id, m.x - c * 1.2 * s, 0, m.y - n * 1.2 * s, t, mic ? SMKF : m.kind === 'hunter' ? { ...SMK, r: 0.95, g: 0.55, b: 0.72 } : SMK);
  }
  for (const r of G.rockets) { fleet.missile.put(r.x, 0, r.y, r.ang, t * 5, 0, r.hj ? 1.6 : 1.35, r.hj ? 0.5 : 2.4, r.hj ? 2.2 : 1.6, r.hj ? 3.4 : 1); flame(r.x, r.y, r.ang, [-1, 0, 0.3], 1.5, 2, r.own ? [2, 0.9, 0.25] : [0.3, 0.8, 1]); if (r.own) Q.add(0, r.x, 0, r.y, 0, 2.4, 2.4, 1.8, 0.8, 0.2, 0.7); if (r.hj) Q.add(0, r.x, 0, r.y, 0, 2.6, 2.6, 0.2, 0.8, 1.5, 0.8); T.point('r' + r.id, r.x - Math.cos(r.ang), 0, r.y - Math.sin(r.ang), t, r.hj ? HJ : OWNR); }
  for (const w of G.drones) { fleet.wingman.put(w.x, 0, w.y, w.ang, U.clamp(w.av * 0.42, -1.1, 1.1), 0, 1.75, 1, 1.15, 1.4); flame(w.x, w.y, w.ang, MODELS.wingman.nozzles[0], 1.5, 2, [0.4, 0.9, 1.4]); Q.add(8, w.x, -1.4, w.y, 0, 4, 4, 0, 0, 0, 0.4); T.point('W' + w.id, w.x - Math.cos(w.ang) * 2, 0, w.y - Math.sin(w.ang) * 2, t, WINGT); }
  for (const b of G.pb) { if (b.small) Q.add(1, b.x, 0, b.y, b.ang, 2.4, 0.3, 0.3, 0.95, 1.7, 1); else { const k = 1 + b.lv * 0.16; Q.add(1, b.x, 0, b.y, b.ang, 3.4 * k, (b.boom ? 0.62 : 0.42) * k, 1.6, b.lv > 3 ? 0.3 : 0.75, b.lv > 3 ? 0.25 : 0.15, 1); if (b.boom) Q.add(0, b.x, 0, b.y, 0, 1.8 * k, 1.8 * k, 1.6, 0.7, 0.2, 0.6); } }
  for (const b of G.eb) { Q.add(1, b.x, 0, b.y, b.ang, 1.8, 0.34, 1.5, 0.13, 0.06, 1); Q.add(0, b.x, 0, b.y, 0, 1.4, 1.4, 1, 0.1, 0.05, 0.5); }
  for (const b of G.beams) {
    const c = Math.cos(b.ang), s = Math.sin(b.ang), o = b.own ? (b.lv >= 4 ? 3 + b.w * 1.5 : 4.2) : 0, h = (b.len - o) / 2, x = b.x + c * (h + o), y = b.y + s * (h + o), tri = b.lv >= 4 ? 0.6 : 1; // your own beams start at the nose, so your aircraft stays in sight
    if (!b.own) { Q.add(2, x, -1, y, b.ang, h, b.w * (b.warn ? 0.6 : 1.8), 1.4, 0.1, 0.08, b.warn ? 0.55 : 1); continue; }
    const g = BEAM[b.lv], f = 1 + 0.14 * Math.sin(t * 70); // a wide glow, the burning core, and a hot muzzle
    Q.add(2, x, -0.5, y, b.ang, h, b.w * 5 * f, g[0] * 0.3, g[1] * 0.3, g[2] * 0.3, 0.4); Q.add(9, x, 0.3, y, b.ang, h, b.w * 2 * f, g[0] * 0.55, g[1] * 0.55, g[2] * 0.55, 1);
    Q.add(0, b.x + c * (o + 0.8), 0.5, b.y + s * (o + 0.8), 0, b.w * 2.6 * f * tri, b.w * 2.6 * f * tri, ...g, 0.7); Q.add(6, b.x + c * (o + 0.8), 0.6, b.y + s * (o + 0.8), 0, b.w * 7 * f * tri, b.w * 7 * f * tri, ...g, 0.8 * tri);
    for (let i = 0; i < dt * 220; i++) { const q = R() * b.len, v = (R() < 0.5 ? -1 : 1) * (8 + R() * 22); P.add(SPARK, b.x + c * q, 0.3, b.y + s * q, -s * v + c * 30, R() * 4, c * v + s * 30, 0.25 + R() * 0.25, 0.16, 0.03, 2, g[0] * 1.5, g[1] * 1.5, g[2] * 1.5); }
  }
  // lightning: a jagged line redrawn every few frames
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; if ((b.t -= dt) <= 0) { bolts.splice(i, 1); continue; }
    const fr = t * 28 | 0, dx = b.x2 - b.x, dy = b.y2 - b.y, L = Math.hypot(dx, dy) || 1, n = Math.max(3, Math.min(11, L / 3.2 | 0));
    if (fr !== b.s) { b.s = fr; b.p = [[b.x, b.y]]; for (let j = 1; j < n; j++) { const k = j / n, o = (R() - 0.5) * Math.min(7, L * 0.28); b.p.push([b.x + dx * k - dy / L * o, b.y + dy * k + dx / L * o]); } b.p.push([b.x2, b.y2]); }
    const a = Math.min(1, b.t * 9); for (let j = 1; j < b.p.length; j++) { const [x, y] = b.p[j - 1], [u, v] = b.p[j], h = Math.hypot(u - x, v - y) / 2; Q.add(9, (x + u) / 2, 0.6, (y + v) / 2, Math.atan2(v - y, u - x), h * 1.14, 1.35, 0.4, 0.3, 1.3, a); }
  }
  for (const f of G.flares) { const a = Math.min(1, f.life); Q.add(0, f.x, 0, f.y, 0, 2.8, 2.8, 1.9, 0.6, 0.1, a); Q.add(6, f.x, 0, f.y, 0, 4.4, 4.4, 1.5, 0.7, 0.25, a * (0.6 + R() * 0.4)); T.point('f' + f.id, f.x, 0, f.y, t, FLT); }
  let n = 0; quat.identity();
  for (const m of G.mines) { if (n >= 60) break; quat.setFromEuler(eul.set(m.t, m.t * 1.3, 0)); mineM.setMatrixAt(n++, mtx.compose(v3.set(m.x, 0, m.y), quat, sc.setScalar(1.9))); const bl = Math.pow(Math.abs(Math.sin(m.t * (5 + m.t * 2))), 5); Q.add(0, m.x, 0.5, m.y, 0, 3.6, 3.6, 2, 0.25, 0.1, 0.3 + 0.7 * bl); Q.add(7, m.x, -0.5, m.y, 0, m.r * 0.62, m.r * 0.62, 2, 0.3, 0.12, 0.16 + 0.3 * bl); }
  mineM.count = n; mineM.instanceMatrix.needsUpdate = true;
  for (const f of G.fires) { const k = 1 - f.t / f.life; Q.add(0, f.x, -0.3, f.y, 0, f.r * 1.6, f.r * 1.6, ...(f.blue ? [0.4, 0.35, 1.6] : [1.6, 0.45, 0.1]), k * 0.6); if (R() < dt * 12) P.add(FIRE, f.x + (R() - 0.5) * f.r, 0, f.y + (R() - 0.5) * f.r, 0, 1, 0, 0.5, f.r * 0.4, f.r * 0.9, 0, ...(f.blue ? [0.45, 0.7, 2.4] : [1, 1, 1])); }
  for (const m of G.marks) if (m.t > 0) Q.add(3, m.x, -0.4, m.y, 0, m.r, m.r, 1, 0.14, 0.06, m.t / m.delay);
  n = 0; quat.setFromEuler(eul.set(0.5, t * 3, 0));
  for (const c of G.cores) { if (c.t < 0 || n >= 340 || c.coin) continue; const s = Math.min(1, c.t * 5) * (0.85 + Math.min(0.8, c.v * 0.12)) * G.s; coreM.setMatrixAt(n++, mtx.compose(v3.set(c.x, 0, c.y), quat, sc.setScalar(s))); Q.add(0, c.x, 0, c.y, 0, 1.25 * s, 1.25 * s, 0.1, 0.85, 0.48, 0.6); }
  coreM.count = n; coreM.instanceMatrix.needsUpdate = true;
  n = 0; for (const c of G.cores) { if (!c.coin || n >= 240) continue; const s = Math.min(1, c.t * 5) * G.s * 1.5; quat.setFromEuler(eul.set(Math.PI / 2 * 0.55, t * 5 + c.x, 0)); coinM.setMatrixAt(n++, mtx.compose(v3.set(c.x, 0.2, c.y), quat, sc.setScalar(s))); Q.add(0, c.x, 0, c.y, 0, 1.5 * s, 1.5 * s, 1, 0.65, 0.1, 0.5); }
  coinM.count = n; coinM.instanceMatrix.needsUpdate = true;
  for (const r of G.rings) { const nx = r === G.rings[0], s = r.r * 1.15 * Math.min(1, Math.max(0, r.t * 5 - r.i * 0.3)), a = nx ? 1.5 + 0.5 * Math.sin(t * 12) : 0.6; if (s <= 0) continue; for (let j = 0; j < 2; j++) Q.add(7, r.x, j * 0.4, r.y, 0, s * (1 - j * 0.13), s * (1 - j * 0.13), nx ? 1.6 : 0.5, nx ? 1.1 : 0.9, nx ? 0.25 : 1.5, a); if (nx) Q.add(0, r.x, 0, r.y, 0, s, s, 1.2, 0.8, 0.15, 0.35); }
  for (const it of G.items) { if (it.t < 0) continue; if (it.kind === 'card') { const k = 1 + 0.12 * Math.sin(t * 7); Q.add(0, it.x, 0, it.y, 0, 11 * k, 11 * k, 1.6, 1, 0.3, 0.9); Q.add(6, it.x, 0.2, it.y, 0, 13 * k, 13 * k, 1.6, 1.1, 0.4, 0.8); T.point('K' + G.items.indexOf(it) + it.id, it.x, 0, it.y, t, CRD); if (R() < dt * 50) P.add(SPARK, it.x, 0.3, it.y, R() * 20 - 10, R() * 5, R() * 20 - 10, 0.5, 0.18, 0.03, 1.6, 2.2, 1.5, 0.4); continue; } const q = it.kind === 'heart' ? [1.2, 0.25, 0.3] : it.kind === 'magnet' ? [0.3, 1.1, 0.6] : [0.3, 0.7, 1.5]; Q.add(0, it.x, 0, it.y, 0, 4.5, 4.5, ...q, 0.7); Q.add(7, it.x, 0, it.y, 0, 2.4 + Math.sin(t * 5) * 0.2, 2.4 + Math.sin(t * 5) * 0.2, ...q, 1.5); }
};
const drawWrecks = (dt) => {
  for (const w of wrecks) {
    w.t += dt; w.vy -= 16 * dt; w.x += w.vx * dt; w.z += w.vz * dt; w.y += w.vy * dt; w.r += w.w * dt; w.ang += w.sp * dt;
    fleet[w.type].put(w.x, w.y, w.z, w.ang, w.r, -0.5 * Math.min(1, w.t), 1, 0.35);
    if (R() < dt * 50) P.add(FIRE, w.x, w.y, w.z, w.vx * 0.3, 0, w.vz * 0.3, 0.6, 0.5, 1.5, 1);
    if (R() < dt * 34) P.add(SMOKE, w.x, w.y, w.z, 0, 2, 0, 1.8, 0.6, 2.4, 1, 0.1, 0.1, 0.11);
  }
  for (let i = wrecks.length - 1; i >= 0; i--) if (wrecks[i].y < -world.cur.alt) { const w = wrecks[i]; explode(w.x, w.z, 2.4, { y: w.y + 1 }); wrecks.splice(i, 1); }
};
// thin air streaks (and rain in the storm) blown past the plane: cheap and it sells the speed
const drawStreaks = (dt, t) => {
  const p = G.p, B = G.viewH * 1.1 * Math.max(1, G.aspect * 0.75), rain = world.cur.rain * 0.6, n = 26 + Math.round(rain * 70), L = 1.2 + p.spd * 0.055;
  for (let i = 0; i < n; i++) {
    const s = streaks[i], x = p.x + ((((s.x * B / 100 - p.x) % (2 * B)) + 2 * B) % (2 * B)) - B, y = p.y + ((((s.y * B / 100 - p.y) % (2 * B)) + 2 * B) % (2 * B)) - B, w = i >= 16;
    Q.add(1, x, s.h, y, p.ang + (w ? 0.12 : 0), w ? L * 0.7 : L * 1.6, w ? 0.028 : 0.035, w ? 0.5 : 0.9, w ? 0.65 : 0.95, 1, w ? 0.2 * rain : 0.2);
  }
};

// ---------------------------------------------------------------- camera
const setShot = (out, px, py, pz, lx, ly, lz) => { out.p.set(px, py, pz); out.l.set(lx, ly, lz); };
const ease = (x) => { x = U.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const moveCamera = (dt, rdt, t) => {
  const p = G.p, c = Math.cos(p.ang), s = Math.sin(p.ang), k = 1 - Math.exp(-2.2 * dt);
  lead.x = U.lerp(lead.x, c * G.viewH * 0.07, k); lead.y = U.lerp(lead.y, s * G.viewH * 0.07, k); zoom = U.lerp(zoom, G.viewH * (G.boss ? 1.14 : 1) * (G.fury > 0 ? 1.08 : 1), 1 - Math.exp(-1.6 * rdt)); V.kick = (V.kick || 0) * Math.exp(-4.5 * rdt);
  focus.set(p.x + lead.x, 0, p.y + lead.y);
  const D = zoom * Math.sin(TILT) / (2 * Math.tan(FOV * Math.PI / 360));
  setShot(camA, focus.x, D * Math.sin(TILT), focus.z + D * Math.cos(TILT), focus.x, 0, focus.z);
  let mix = 0; V.bar = 0;
  const cine = V.cine, small = G.aspect < 1 ? 1.5 : 1;
  if (G.mode === 'title') {
    // the hangar shot: slow turn around the front, plane held in the middle of the free space
    const a = Math.sin(t * 0.22) * 0.75 + 0.5, low = V.H < 560 && small === 1, d = (small > 1 ? 21 : low ? 17 : 12.5), ca = Math.cos(p.ang + a), sa = Math.sin(p.ang + a), dn = small > 1 ? -1.6 : low ? -3.1 : -1.5;
    setShot(camB, p.x + ca * d, 5.2 * (small > 1 ? 1.5 : 1), p.y + sa * d, p.x - c * 0.3, dn, p.y - s * 0.3); mix = 1;
  } else if (cine) {
    cine.t += rdt; const q = cine.t / cine.dur;
    if (cine.kind === 'start') { const d = 13 * small; setShot(camB, p.x - c * d, 4.2, p.y - s * d, p.x + c * 9, 0.4, p.y + s * 9); mix = 1 - ease((q - 0.28) / 0.72); }
    else { const a = -0.75 + q * 1.5, d = (10 + p.frame * 1.6) * small, ca = Math.cos(p.ang + a), sa = Math.sin(p.ang + a); setShot(camB, p.x + ca * d, 2.2 + q * 2.2, p.y + sa * d, p.x - c * 0.5, 0, p.y - s * 0.5); mix = 1 - ease((q - 0.74) / 0.26); V.bar = Math.min(1, mix * 1.3); }
    if (q >= 1) V.cine = null;
  }
  cam.position.lerpVectors(camA.p, camB.p, mix); cam.lookAt(v3.lerpVectors(camA.l, camB.l, mix * mix * mix)); // the aim settles on the plane first, so it never leaves the frame
  V.cinematic = mix > 0.22; V.mix = mix;
  if (G.mode !== 'title' && G.shake > 0) { const a = G.shake * G.shake * 0.75 * G.s * (1 - mix * 0.8); cam.position.x += Math.sin(t * 71) * a; cam.position.z += Math.sin(t * 83 + 1) * a; cam.rotateZ(Math.sin(t * 57) * a * 0.006); }
  cam.updateMatrixWorld();
};

let slow = 0, warm = 0, acc = 0;
// dt: game time step for effects (slowed in slow motion). rdt: real time.
export const draw = (dt, rdt) => {
  V.time += dt; const t = V.time, th = G.mode === 'title' ? 0 : Math.min(3, G.bosses);
  if (V.theme !== th) { V.theme = th; scene.environment = envFor(th); }
  P.now = t;
  drawPlayer(dt, t); drawWorldObjects(dt, t); drawWrecks(dt); drawStreaks(dt, t);
  moveCamera(dt, rdt, t);
  world.update(rdt, t, th, cam.position, v3.set(G.p.x, 0, G.p.y).clone(), G.viewH * 1.5 * Math.max(1, G.aspect * 0.75));
  const lit = world.cur, ll = 0.35 + lit.amb * 0.6; P.mat.uniforms.uLit.value.copy(lit.cloudL).multiplyScalar(ll * 1.25); T.mat.uniforms.uLit.value.copy(P.mat.uniforms.uLit.value);
  deb.update(dt, P); for (const k in fleet) fleet[k].flush();
  P.thin = V.q < 3 ? 0 : V.q === 3 ? 0.25 : 0.5; P.flush(t); T.flush(t, cam.position); Q.flush(t);
  boomL.intensity *= Math.exp(-7 * dt); V.flash *= Math.exp(-5 * rdt); V.hurt *= Math.exp(-3.2 * rdt);
  const u = fin.material.uniforms, p = G.p; u.uT.value = performance.now() / 1000 % 100; u.uHurt.value = V.hurt; u.uFlash.value = G.mode === 'play' && !V.cine ? Math.min(0.05, V.flash * 0.25) : V.flash; // in flight a flash may tint the picture, never white it out u.uBar.value = V.bar || 0;
  u.uLow.value = G.mode === 'play' && p.hp < p.maxHp * 0.3 ? 1 - p.hp / (p.maxHp * 0.3) : 0; u.uSpd.value = 0.32 + p.frame * 0.12 + (V.kick || 0) * 1.6 + (G.fury > 0 ? 0.35 : 0); u.uGold.value = U.lerp(u.uGold.value, G.mode === 'play' && G.fury > 0 ? Math.min(1, G.fury) : 0, 1 - Math.exp(-6 * rdt));
  comp.render(rdt);
  // steady slow frames lower the resolution one step; it never bounces back up
  if (V.steady && rdt > 0.001) { acc = acc ? acc * 0.95 + rdt * 0.05 : rdt; V.fps = 1 / acc; warm += rdt; if (warm > 2.5) { slow = acc > 1 / 45 ? slow + rdt : 0; if (slow > 1.5 && V.q < RATIO.length - 1) { V.q++; slow = 0; warm = 1; resize(); } } }
  return world.struck;
};
export const warmUp = () => { ren.compile(scene, cam); };
// A small picture of any aircraft, rendered from its real 3D model (used by the HUD and menus)
export const thumb = (type, w = 320, h = 200, top = false) => {
  const s = new THREE.Scene(), m = MODELS[type] || planeModel(type), o = new THREE.Mesh(m.geo, metal(m.metal, JETS[type] ? '#ff5a3a' : '#cfeaff', 0.7)), r = m.geo.boundingSphere.radius * (MODELS[type] ? 1 : 0.87), cs = m.geo.boundingSphere.center;
  s.environment = envFor(0); s.add(o); const l = new THREE.DirectionalLight(0xffe2bd, 4.5); l.position.set(-4, 9, 5); s.add(l);
  const k = new THREE.PerspectiveCamera(24, w / h, 0.1, 500); k.position.set(cs.x + r * 1.5, cs.y + r * 2.4, cs.z + r * 2.9); if (top) { k.up.set(1, 0, 0); k.position.set(cs.x, cs.y + r * 5.2, cs.z); } k.lookAt(cs.x, cs.y, cs.z); // top: seen from above, nose up
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.UnsignedByteType }), px = new Uint8Array(w * h * 4);
  ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(s, k); ren.readRenderTargetPixels(rt, 0, 0, w, h, px); ren.setRenderTarget(null); ren.setClearColor(0, 1); rt.dispose(); o.material.dispose();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4, a = px[j + 3] / 255 || 1; for (let q = 0; q < 3; q++) d.data[i + q] = 255 * Math.pow(Math.min(1, px[j + q] / 255 / a), 1 / 2.2); d.data[i + 3] = px[j + 3]; }
  g.putImageData(d, 0, 0); c.url = c.toDataURL(); return c;
};
export const dbg = () => ({ THREE, ren, scene, cam, comp, bloom, fin, world, P, T, Q });
