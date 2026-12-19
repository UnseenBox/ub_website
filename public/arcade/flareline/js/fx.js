// Fire, smoke, sparks, shockwaves (GPU particles), ribbon trails, and immediate-mode glow quads.
import * as THREE from 'three';
import { safe } from './world.js';

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const PREMULT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

// ---------------------------------------------------------------- particles: written once, then animated entirely on the GPU
export const FIRE = 0, SPARK = 1, SMOKE = 2, GLOW = 3, RING = 4;
export class Particles {
  constructor(scene, noise, cap = 8000) {
    this.cap = cap; this.i = 0; this.lo = cap; this.hi = -1; this.now = 0;
    const g = quad(), mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = mk('aP', 3); this.V = mk('aV', 3); this.A = mk('aA', 4); this.B = mk('aB', 4); this.C = mk('aC', 3);
    this.A.array.fill(-99); g.instanceCount = cap;
    this.mat = new THREE.ShaderMaterial({
      ...PREMULT, uniforms: { uT: { value: 0 }, N: { value: noise }, uLit: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec3 aP,aV,aC; attribute vec4 aA,aB; uniform float uT; varying vec2 v; varying float vK,vAge,vSeed; varying vec3 vC;
      void main(){ float t=uT-aA.x, age=t/max(aA.y,.001); if(t<0.||age>=1.){ gl_Position=vec4(9.,9.,9.,1.); return; }
        vK=aB.x; vSeed=aB.y; vAge=age; vC=aC; v=position.xy; float k=aB.z; vec3 p=aP+aV*(k>.01?(1.-exp(-k*t))/k:t); float s=mix(aA.z,aA.w,1.-pow(1.-age,2.2));
        if(vK>3.5){ gl_Position=projectionMatrix*viewMatrix*vec4(p+vec3(position.x*s,0.,position.y*s),1.); return; }
        vec4 m=viewMatrix*vec4(p,1.);
        if(vK>.5&&vK<1.5){ vec3 vv=mat3(viewMatrix)*(aV*exp(-k*t)); float l=length(vv.xy)+.001; vec2 d=vv.xy/l; vec2 q=vec2(-d.y,d.x); m.xy+=d*position.x*(s*1.5+l*.028)+q*position.y*s; }
        else { float r=aB.w*(1.+age*.6), c=cos(r), n=sin(r); m.xy+=mat2(c,n,-n,c)*position.xy*s; }
        gl_Position=projectionMatrix*m; }`,
      fragmentShader: safe(`uniform sampler2D N; uniform vec3 uLit; varying vec2 v; varying float vK,vAge,vSeed; varying vec3 vC;
      void main(){ float r=length(v); if(r>1.&&vK!=4.) discard;
        if(vK<.5){ vec2 q=v*.22+vSeed*vec2(7.3,3.1); float n=texture2D(N,q+vec2(0.,vAge*.07)).a*.6+texture2D(N,q*2.7-vAge*.1).r*.5; float d=smoothstep(1.,.1,r+(.52-n)*1.7+vAge*.35)*smoothstep(1.,.75,r); if(d<.01) discard;
          float h=clamp(d*1.25-vAge*1.55+(n-.5)*.9+.28,0.,1.); vec3 f=mix(vec3(.5,.03,.0),vec3(1.6,.36,.04),smoothstep(.05,.4,h)); f=mix(f,vec3(2.5,1.05,.22),smoothstep(.4,.75,h)); f=mix(f,vec3(3.6,2.5,1.2),smoothstep(.78,1.,h));
          float a=d*(1.-vAge)*(1.-smoothstep(.35,.9,h))*.75; gl_FragColor=vec4(f*vC*d*smoothstep(0.,.14,h)*(1.-vAge*vAge)+uLit*.055*a,a); }
        else if(vK<1.5){ float a=pow(max(0.,1.-abs(v.y)),3.)*(1.-abs(v.x))*(1.-vAge); gl_FragColor=vec4(vC*a*4.,0.); }
        else if(vK<2.5){ float n=texture2D(N,v*.2+vSeed*vec2(3.7,9.1)+vAge*.05).r*.6+texture2D(N,v*.55+vSeed*5.).a*.4; float d=smoothstep(1.,.2,r+(.5-n)*1.8)*smoothstep(1.,.7,r)*(1.-vAge)*smoothstep(0.,.08,vAge); vec3 c=vC*uLit*(.45+.75*clamp(v.y*.5+.5+(n-.5),0.,1.)); float a=d*.62; gl_FragColor=vec4(c*a,a); }
        else if(vK<3.5){ float a=pow(1.-r,2.4)*(1.-vAge)*(1.-vAge); gl_FragColor=vec4(vC*a*2.6,0.); }
        else { float n=texture2D(N,vec2(atan(v.y,v.x)*.32,vSeed)).r; float w=mix(.2,.05,vAge); float a=smoothstep(w,0.,abs(r-(.94-w*.5-(n-.5)*.05)))*pow(1.-vAge,1.5); a+=smoothstep(.95,.3,r)*step(r,.95)*.0+pow(clamp(r,0.,1.),5.)*step(r,.93)*.16*(1.-vAge); gl_FragColor=vec4(vC*a*2.2,0.); } }`),
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
  }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, drag, r = 1, g = 1, b = 1, delay = 0) {
    if (this.thin && (kind === SMOKE || kind === SPARK || kind === FIRE) && Math.random() < this.thin) return; // fewer sparks and puffs on slow computers
    const i = this.i, j = i * 3, k = i * 4, P = this.P.array, V = this.V.array, A = this.A.array, B = this.B.array, C = this.C.array; this.i = (i + 1) % this.cap;
    P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; A[k] = this.now + delay; A[k + 1] = life; A[k + 2] = s0; A[k + 3] = s1; B[k] = kind; B[k + 1] = Math.random(); B[k + 2] = drag; B[k + 3] = Math.random() * 6.28; C[j] = r; C[j + 1] = g; C[j + 2] = b;
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush(t) {
    this.now = t; this.mat.uniforms.uT.value = t;
    if (this.hi < this.lo) return;
    for (const a of [this.P, this.V, this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; }
    this.lo = this.cap; this.hi = -1;
  }
}

// ---------------------------------------------------------------- ribbons: missile smoke, wingtip vapour, exhaust streaks
const MT = 280, MP = 44;
export class Trails {
  constructor(scene, noise) {
    this.t = new Map(); this.free = []; for (let i = MT - 1; i >= 0; i--) this.free.push(i);
    const g = this.g = new THREE.BufferGeometry(), n = MT * MP * 2; this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 3); this.col = new Float32Array(n * 4);
    const at = (a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', at(this.pos, 3)); g.setAttribute('aU', at(this.uv, 3)); g.setAttribute('aC', at(this.col, 4));
    const idx = new Uint32Array(MT * (MP - 1) * 6); let k = 0;
    for (let i = 0; i < MT; i++) for (let j = 0; j < MP - 1; j++) { const a = (i * MP + j) * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], k); k += 6; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      ...PREMULT, side: THREE.DoubleSide, uniforms: { N: { value: noise }, uLit: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'attribute vec3 aU; attribute vec4 aC; varying vec3 u; varying vec4 c; void main(){ u=aU; c=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      // aU: distance along, side -1..1, additive share. Smoke breaks up into billows as it ages.
      fragmentShader: safe(`uniform sampler2D N; uniform vec3 uLit; varying vec3 u; varying vec4 c; void main(){ if(c.a<.003) discard; float s=abs(u.y);
        float n=texture2D(N,vec2(u.x*.035,u.y*.1+u.x*.004)).a*.55+texture2D(N,vec2(u.x*.11,u.y*.22)).r*.5; float sm=smoothstep(1.,.25,s+(.52-n)*(1.6-c.a)); float gl=pow(1.-s,2.2);
        float a=mix(sm*c.a,0.,u.z); vec3 k=mix(c.rgb*uLit*(.7+.5*n)*sm*c.a, c.rgb*gl*c.a*2.4, u.z); gl_FragColor=vec4(k,a); }`),
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
  // o: {r,g,b,a, w0,w1, life, add, gap}
  point(id, x, y, z, t, o) {
    let q = this.t.get(id);
    if (!q) { if (!this.free.length) return; q = { slot: this.free.pop(), p: [], o, d: Math.random() * 50 }; this.t.set(id, q); }
    q.o = o; q.last = t; const p = q.p, e = p[0];
    if (p.length > 1) { const f = p[1], g = Math.hypot(x - f.x, z - f.z, y - f.y); if (g < (o.gap || 1)) { e.x = x; e.y = y; e.z = z; e.t = t; return; } if (g > 30) { p.length = 0; } }
    const l = p[0]; q.d += l ? Math.hypot(x - l.x, z - l.z) : 0; p.unshift({ x, y, z, t, d: q.d, a: o.a ?? 1 }); if (p.length > MP) p.pop();
  }
  flush(t, cam) {
    const { pos, uv, col } = this;
    for (const [id, q] of this.t) {
      const p = q.p, o = q.o; while (p.length && t - p[p.length - 1].t > o.life) p.pop();
      const b = q.slot * MP * 2;
      if (p.length < 2) { for (let i = 0; i < MP * 2; i++) col[(b + i) * 4 + 3] = 0; if (t - q.last > 0.3) { this.free.push(q.slot); this.t.delete(id); } continue; }
      for (let j = 0; j < MP; j++) {
        const i = Math.min(j, p.length - 1), c = p[i], f = p[Math.max(0, i - 1)], n = p[Math.min(p.length - 1, i + 1)], age = Math.min(1, (t - c.t) / o.life);
        const tx = f.x - n.x, ty = f.y - n.y, tz = f.z - n.z, cx = cam.x - c.x, cy = cam.y - c.y, cz = cam.z - c.z;
        let sx = ty * cz - tz * cy, sy = tz * cx - tx * cz, sz = tx * cy - ty * cx; const l = Math.hypot(sx, sy, sz) || 1, w = (o.w0 + (o.w1 - o.w0) * Math.sqrt(age)) / l; sx *= w; sy *= w; sz *= w;
        const a = j >= p.length - 1 ? 0 : c.a * (1 - age) * (1 - age * 0.35) * (j === 0 ? 0.6 : 1), v = (b + j * 2);
        pos[v * 3] = c.x + sx; pos[v * 3 + 1] = c.y + sy; pos[v * 3 + 2] = c.z + sz; pos[v * 3 + 3] = c.x - sx; pos[v * 3 + 4] = c.y - sy; pos[v * 3 + 5] = c.z - sz;
        for (let s = 0; s < 2; s++) { const m = v + s; uv[m * 3] = c.d; uv[m * 3 + 1] = s ? 1 : -1; uv[m * 3 + 2] = o.add || 0; col[m * 4] = o.r; col[m * 4 + 1] = o.g; col[m * 4 + 2] = o.b; col[m * 4 + 3] = a; }
      }
    }
    for (const n of ['position', 'aU', 'aC']) this.g.attributes[n].needsUpdate = true;
  }
  clear() { for (const q of this.t.values()) this.free.push(q.slot); this.t.clear(); this.col.fill(0); }
}

// ---------------------------------------------------------------- glow quads rebuilt every frame
// kinds: 0 soft billboard glow, 1 flat streak (tracer), 2 flat beam, 3 flat target mark, 4 exhaust flame, 5 spinning propeller, 6 lens star, 7 flat shield ring, 9 solid energy beam that stays saturated over a bright sea, 8 soft shade that lifts aircraft off a busy background
export class Quads {
  constructor(scene, noise, cap = 3200) {
    this.cap = cap; this.n = 0; const g = this.g = quad(), mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('aA', 4); this.B = mk('aB', 4); this.C = mk('aC', 4);
    this.mat = new THREE.ShaderMaterial({
      ...PREMULT, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, N: { value: noise } },
      vertexShader: `attribute vec4 aA,aB,aC; varying vec2 v; varying vec4 c; varying float k,ln; void main(){ v=position.xy; c=aC; k=aA.w; ln=aB.y; float s=sin(aB.x),o=cos(aB.x);
        if(k<.5||k>5.5&&k<6.5){ vec4 m=viewMatrix*vec4(aA.xyz,1.); m.xy+=position.xy*aB.yz; gl_Position=projectionMatrix*m; }
        else if(k>4.5&&k<5.5){ vec2 q=position.xy*aB.y; gl_Position=projectionMatrix*viewMatrix*vec4(aA.xyz+vec3(-s*q.x,q.y,o*q.x),1.); }
        else { vec2 q=position.xy*aB.yz; gl_Position=projectionMatrix*viewMatrix*vec4(aA.xyz+vec3(o*q.x-s*q.y,0.,s*q.x+o*q.y),1.); } }`,
      fragmentShader: safe(`uniform sampler2D N; uniform float uT; varying vec2 v; varying vec4 c; varying float k,ln;
      void main(){ float r=length(v); vec3 o=vec3(0.); float al=0.;
        if(k<.5){ if(r>1.) discard; o=c.rgb*(pow(1.-r,3.)+pow(max(0.,1.-r*3.2),2.)*1.6); }
        else if(k<1.5){ float a=pow(1.-abs(v.y),2.)*smoothstep(-1.,.75,v.x)*smoothstep(1.,.85,v.x); o=mix(c.rgb,vec3(1.),pow(1.-abs(v.y),8.)*.7)*a*2.4; al=min(1.,a*1.5)*.8*c.w; }
        else if(k<2.5){ float n=texture2D(N,vec2(v.x*ln*.02-uT*1.6,v.y*.2)).a; float e=1.-smoothstep(.9,1.,abs(v.x)); float g=pow(1.-abs(v.y),3.); float q=smoothstep(.34,.1,abs(v.y)+(n-.5)*.22); o=(c.rgb*g*1.6+mix(c.rgb,vec3(1.),.75)*q*3.2)*e; }
        else if(k<3.5){ float p=c.w; float ed=smoothstep(.05,0.,abs(r-.95)); float sw=smoothstep(.06,0.,abs(r-(1.-p)*.95)); float an=atan(v.y,v.x); float tk=smoothstep(.05,0.,abs(r-.83))*step(.0,sin(an*12.+uT*4.)); float cr=(smoothstep(.025,0.,abs(v.x))+smoothstep(.025,0.,abs(v.y)))*step(r,.22); o=c.rgb*(ed+sw*.8+tk*.6+cr+step(r,.95)*.2*p)*(.7+.3*sin(uT*30.*p))*1.5; gl_FragColor=vec4(o,0.); return; }
        else if(k<4.5){ float x=(1.-v.x)*.5; float n=texture2D(N,vec2(x*.5+uT*2.6,v.y*.14+c.w)).a; float wd=mix(.55,.12,pow(x,.7))*(.8+n*.4); float b=smoothstep(wd,0.,abs(v.y)); float f=b*pow(1.-x,1.25)*smoothstep(0.,.09,x); float di=pow(.5+.5*cos(x*42.-uT*9.),3.)*smoothstep(.6,0.,x)*smoothstep(wd*.6,0.,abs(v.y)); o=mix(c.rgb,vec3(1.,.96,.9),pow(b,3.)*smoothstep(.55,0.,x)*.8)*f*2.5+c.rgb*di*1.6; al=min(1.,f*1.3)*.7; }
        else if(k<5.5){ if(r>1.) discard; float an=atan(v.y,v.x)*1.5-uT*31.; float bl=pow(abs(cos(an)),18.); float a=(.1+bl*.35)*smoothstep(1.,.96,r)*smoothstep(.06,.12,r); float tip=smoothstep(.9,.93,r)*smoothstep(1.,.97,r); o=mix(vec3(.16),vec3(1.,.75,.15),tip)*a; al=a*.75; }
        else if(k<6.5){ float a=pow(max(0.,1.-abs(v.x)),4.)*pow(max(0.,1.-abs(v.y)*14.),2.)+pow(max(0.,1.-abs(v.y)),4.)*pow(max(0.,1.-abs(v.x)*14.),2.)+pow(max(0.,1.-r),5.); o=c.rgb*a*2.; }
        else if(k>8.5){ float e=1.-smoothstep(.93,1.,abs(v.x)); float n=texture2D(N,vec2(v.x*ln*.03-uT*2.4,v.y*.22)).a, m=texture2D(N,vec2(v.x*ln*.075-uT*4.1,v.y*.5+.3)).a; float y=abs(v.y)+(n-.5)*.34; float body=smoothstep(.96,.62,y); float core=smoothstep(.4,.14,y); float fil=smoothstep(.09,0.,abs(abs(v.y)-.58+(m-.5)*.9)); o=(c.rgb*(.62+m*.55)*body+mix(c.rgb,vec3(1.),.82)*core*1.7+mix(c.rgb,vec3(1.),.4)*fil*1.3*body)*e*c.w; al=body*.94*e*c.w; gl_FragColor=vec4(o,al); return; }
        else if(k>7.5){ al=pow(max(0.,1.-r),1.3)*c.w; gl_FragColor=vec4(0.,0.,0.,al); return; }
        else { float w=.035; float a=smoothstep(w,0.,abs(r-.94)); a+=pow(clamp(r,0.,1.),6.)*step(r,.94)*.3; o=c.rgb*a; }
        gl_FragColor=vec4(o*(k>2.5&&k<4.5?1.:c.w),al); }`),
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; scene.add(this.mesh);
  }
  add(kind, x, y, z, ang, len, wid, r, g, b, a = 1) {
    const i = this.n; if (i >= this.cap) return; this.n++;
    const A = this.A.array, B = this.B.array, C = this.C.array, o = i * 4;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = kind; B[o] = ang; B[o + 1] = len; B[o + 2] = wid; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a;
  }
  flush(t) {
    this.mat.uniforms.uT.value = t % 600; this.g.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
}

// ---------------------------------------------------------------- tumbling wreckage
export class Debris {
  constructor(scene, mat, cap = 160) {
    this.cap = cap; this.l = []; this.o = new THREE.Object3D();
    const g = new THREE.TetrahedronGeometry(0.5).scale(1.5, 0.35, 0.8), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.12), 3));
    this.m = new THREE.InstancedMesh(g, mat, cap); this.m.frustumCulled = false; scene.add(this.m);
  }
  burst(x, z, vx, vz, n, size) { for (let i = 0; i < n && this.l.length < this.cap; i++) { const a = Math.random() * 6.28, s = 5 + Math.random() * 15; this.l.push({ x, y: 0, z, vx: vx + Math.cos(a) * s, vy: Math.random() * 13 - 2, vz: vz + Math.sin(a) * s, r: Math.random() * 6, w: 4 + Math.random() * 12, s: size * (0.4 + Math.random()), t: 0, hot: Math.random() < 0.3 }); } }
  update(dt, P) {
    let n = 0; const o = this.o;
    this.l = this.l.filter((d) => (d.t += dt) < 2.4);
    for (const d of this.l) {
      d.vy -= 15 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.r += d.w * dt;
      o.position.set(d.x, d.y, d.z); o.rotation.set(d.r, d.r * 0.7, d.r * 1.3); o.scale.setScalar(d.s * Math.min(1, (2.4 - d.t) * 2)); o.updateMatrix(); this.m.setMatrixAt(n++, o.matrix);
      if (d.hot && Math.random() < dt * 26) P.add(FIRE, d.x, d.y, d.z, 0, 0, 0, 0.4 + Math.random() * 0.3, 0.3 * d.s, 0.8 * d.s, 0);
    }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true;
  }
}
