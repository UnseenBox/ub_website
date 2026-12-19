// Sky, sea, islands and clouds. Everything is shader-drawn from one tileable noise texture.
import * as THREE from 'three';

// Tileable fractal noise: R and G are soft clouds/terrain, B is fine grain, A is billowy
export const noiseTexture = (S = 512) => {
  const perm = new Float32Array(65536); for (let i = 0; i < 65536; i++) perm[i] = Math.random();
  const val = (x, y, p, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const h = (a, b) => perm[((((a % p) + p) % p) * 157 + (((b % p) + p) % p) * 1031 + s * 7919) & 65535];
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, base, oct, s, bil) => { let r = 0, a = 0.5, p = base, n = 0; for (let o = 0; o < oct; o++) { let q = val(x * p, y * p, p, s + o); if (bil) q = 1 - Math.abs(q * 2 - 1); r += q * a; n += a; a *= 0.5; p *= 2; } return r / n; };
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, u = x / S, v = y / S;
    d[i] = fbm(u, v, 4, 7, 1) * 255; d[i + 1] = fbm(u, v, 5, 7, 20) * 255; d[i + 2] = fbm(u, v, 24, 4, 40) * 255; d[i + 3] = fbm(u, v, 6, 6, 60, true) * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
};

// pow() of a number that rounds a hair below zero gives NaN, which bloom would smear over the whole screen
export const safe = (src) => 'float pw(float a,float b){return pow(max(a,1e-5),b);} vec3 pw(vec3 a,vec3 b){return pow(max(a,vec3(1e-5)),b);}\n' + src.replace(/\bpow\(/g, 'pw(');
const WHITE = new THREE.Color(1, 1, 1);
const C = (h) => new THREE.Color(h);
// One look per stage: tropical noon, neon city night, violet sunset, arctic morning.
export const THEMES = [
  { deep: C('#0b63c4'), shallow: C('#25dccf'), land: C('#43b864'), rock: C('#8fa08f'), sand: C('#ffe6a8'), sun: C('#fff1d6'), sunI: 2.5, sky: C('#1f7dff'), hor: C('#a9dcff'), cloudL: C('#ffffff'), cloudD: C('#a3bff0'), cov: 0.675, city: 0, dir: [0.35, 0.7, -0.62], amb: 1.12, alt: 48, rain: 0, rim: C('#d5ecff') },
  { deep: C('#150a45'), shallow: C('#4a24b0'), land: C('#20155c'), rock: C('#2c1f78'), sand: C('#45309c'), sun: C('#b79cff'), sunI: 1.7, sky: C('#12093f'), hor: C('#5b2fc4'), cloudL: C('#8d6cff'), cloudD: C('#21145c'), cov: 0.63, city: 1, dir: [-0.4, 0.7, -0.6], amb: 0.78, alt: 62, rain: 1, rim: C('#ff62cc') },
  { deep: C('#4a1c86'), shallow: C('#e0508f'), land: C('#a8459c'), rock: C('#c0609a'), sand: C('#ffb48c'), sun: C('#ffc08a'), sunI: 2.8, sky: C('#5a35e0'), hor: C('#ff8fa8'), cloudL: C('#ffdccd'), cloudD: C('#a066d0'), cov: 0.64, city: 0.12, dir: [0.1, 0.55, -0.82], amb: 1.0, alt: 90, rain: 0, rim: C('#8fd6ff') },
  { deep: C('#0c4a8f'), shallow: C('#6fe3ff'), land: C('#ffffff'), rock: C('#b4d0ff'), sand: C('#d8f0ff'), sun: C('#ffffff'), sunI: 2.9, sky: C('#2a6cf0'), hor: C('#cdeaff'), cloudL: C('#ffffff'), cloudD: C('#b5cdf8'), cov: 0.68, city: 0, dir: [-0.3, 0.75, -0.6], amb: 1.3, alt: 70, rain: 0, rim: C('#ffd0f0') },
];

// Costly noise is drawn once into tiling textures, so each screen pixel needs only a few lookups.
// TERRAIN repeats every 1613 units, CLOUDS every 625.
const TP = 1 / 1613, CP = 1 / 625;
const BAKE = {
  terrain: `float h(vec2 u){ return texture2D(N,u).r*.6+texture2D(N,u*4.+.37).g*.28+texture2D(N,u*15.+.11).a*.12; }
    void main(){ float d=.0014, a=h(v); gl_FragColor=vec4(a,a-h(v+vec2(d,0.)),a-h(v+vec2(0.,d)),texture2D(N,v*5.+.7).r); }`,
  waves: 'void main(){ float a=texture2D(N,v).b; gl_FragColor=vec4(a-texture2D(N,v+vec2(.005,0.)).b,a-texture2D(N,v+vec2(0.,.005)).b,a,1.); }',
  clouds: `uniform vec3 uSun; float D(vec2 u){ u+=(vec2(texture2D(N,u*3.).g,texture2D(N,u*3.+.5).r)-.5)*.042; return texture2D(N,u).r*.6+texture2D(N,u*4.).g*.28+texture2D(N,u*13.).a*.12; }
    void main(){ gl_FragColor=vec4(D(v),D(v+uSun.xz*.0144),D(v+uSun.xz*.0384),texture2D(N,v*21.).a); }`,
};
const COMMON = `
uniform sampler2D N; uniform float uT, uFlash; uniform vec3 uSun, uSunC, uHor, uSky, uCam;
vec3 haze(vec3 c, float d){ float f = 1. - exp(-pow(d*.0005, 1.5)); return mix(c, uHor, clamp(f,0.,1.)); }`;

export class World {
  constructor(scene, ren) {
    this.noise = noiseTexture(); this.ren = ren;
    const bakeT = (size) => { const r = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, depthBuffer: false, anisotropy: 4 }); return r; };
    this.rt = { terrain: bakeT(1024), waves: bakeT(512), clouds: bakeT(1024) };
    const t0 = THEMES[0];
    this.cur = {}; for (const k in t0) this.cur[k] = t0[k].isColor ? t0[k].clone() : Array.isArray(t0[k]) ? new THREE.Vector3(...t0[k]) : t0[k];
    const shared = this.shared = {
      HT: { value: this.rt.terrain.texture }, WV: { value: this.rt.waves.texture }, CT: { value: this.rt.clouds.texture }, N: { value: this.noise }, uT: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Vector3(...t0.dir).normalize() }, uSunC: { value: C('#fff') }, uHor: { value: C('#fff') }, uSky: { value: C('#fff') }, uCam: { value: new THREE.Vector3() },
      uDeep: { value: C('#000') }, uShallow: { value: C('#000') }, uLand: { value: C('#000') }, uRock: { value: C('#000') }, uSand: { value: C('#000') }, uCity: { value: 0 }, uCov: { value: 0.5 }, uCL: { value: C('#fff') }, uCD: { value: C('#fff') }, uAmb: { value: 1 },
    };
    const vs = 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
    const plane = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      uniforms: shared, vertexShader: vs, fragmentShader: safe(`${COMMON}
#define TP ${TP.toFixed(8)}
#define CP ${CP.toFixed(8)}
      uniform vec3 uDeep,uShallow,uLand,uRock,uSand; uniform float uCity,uCov,uAmb; varying vec3 vW;
      uniform sampler2D HT,WV,CT; float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
      void main(){
        vec2 p = vW.xz; vec3 V = normalize(uCam - vW); float dist = length(uCam - vW), t = uT, far = clamp(dist/900.,0.,1.);
        vec4 H = texture2D(HT,p*TP), f = texture2D(N,p*.05), m = texture2D(N,p*.011);
        float e = H.r - .535 + (f.b-.5)*.012; vec3 wat = vec3(0.), lan = vec3(0.);
        if(e < .004){
          vec2 w = texture2D(WV,p*.013+vec2(t*.008,t*.005)).rg + texture2D(WV,p*.041-vec2(t*.011,-t*.007)).rg*.7;
          vec3 n = normalize(vec3(w.x*mix(1.5,.3,far),1.,w.y*mix(1.5,.3,far)));
          float depth = smoothstep(-.085,0.,e);
          wat = mix(mix(uDeep,uShallow,.12+m.g*.16),uShallow,smoothstep(.35,1.,depth)*.92);
          float fr = pow(1.-max(dot(n,V),0.),4.); wat = mix(wat, mix(uSky,uHor,far*.6), clamp(fr*.36,0.,1.));
          float sp = max(dot(reflect(-V,n),uSun),0.); wat += uAmb*uAmb*uSunC*(pow(sp,420.)*.5+pow(sp,24.)*.07);
          float foam = smoothstep(-.0055,-.0005,e+(f.r-.5)*.004), wave = smoothstep(.5,1.,sin(e*620.+t*1.6+m.r*9.))*smoothstep(-.026,-.005,e)*.16;
          wat = mix(wat, vec3(uAmb*uAmb*.8)*mix(vec3(1.),uSky*3.,uCity*.8), clamp(foam*.75+wave*.6,0.,1.));
          wat += uCity*vec3(1.,.5,.2)*.1*smoothstep(-.03,0.,e)*smoothstep(.5,.64,H.a);
        }
        if(e > 0.){
          vec3 ln = normalize(vec3(H.g*22.,1.,H.b*22.)); float dif = max(dot(ln,uSun),0.);
          lan = mix(uSand, uLand*(.92+f.b*.1+m.r*.14), smoothstep(.0045,.0062,e)); lan = mix(lan, uRock*(.95+f.a*.12), smoothstep(.082,.09,e+m.a*.05-.02));
          lan = mix(lan, uLand*.72, smoothstep(.53,.56,m.a)*smoothstep(.012,.016,e)*.9);
          lan *= uAmb*.4 + dif*mix(uSunC,vec3(dot(uSunC,vec3(.33))),.6)*.52;
          if(uCity>.01){
            float c0 = smoothstep(.5,.64,H.a)*smoothstep(.004,.02,e)*smoothstep(.11,.05,e);
            if(c0>.01){ vec2 q = mat2(.94,.34,-.34,.94)*p, r = abs(fract(q*.085)-.5), r2 = abs(fract(q*.34)-.5); float road = smoothstep(.47,.5,max(r.x,r.y)), st = smoothstep(.43,.5,max(r2.x,r2.y))*.35;
              vec2 c = mod(floor(q*1.35),512.); float lit = step(.6,hash(c))*smoothstep(.5,.15,length(fract(q*1.35)-.5)); vec3 lc = mix(vec3(1.,.55,.18),vec3(.55,.8,1.),step(.9,hash(c+7.)));
              lan += uCity*c0*(vec3(1.,.42,.1)*(road*.5+st*.28)+lc*lit*.85+vec3(1.,.4,.1)*.035); }
          }
        }
        vec3 col = e<0. ? wat : mix(wat,lan,smoothstep(0.,.004,e));
        col *= 1.-.2*smoothstep(uCov,uCov+.1,texture2D(CT,(p+uSun.xz*30.+vec2(t*1.6,t*.5))*CP).r);
        col += uFlash*vec3(.25,.32,.5)*.5;
        gl_FragColor = vec4(haze(col,dist),1.);
      }`) }));
    this.ground.frustumCulled = false; this.ground.renderOrder = -10; scene.add(this.ground);
    // two cloud decks at different heights: they slide past each other and give real depth
    this.decks = [0.62, 0.3].map((k, i) => {
      const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        uniforms: { ...shared, uS: { value: i ? 1.35 : 1 }, uO: { value: i ? 400 : 0 }, uA: { value: i ? 0.8 : 0.95 }, uC2: { value: i ? 0.05 : 0 } }, transparent: true, depthWrite: false, vertexShader: vs, fragmentShader: safe(`${COMMON}
#define CP ${CP.toFixed(8)}
        uniform float uCov,uS,uO,uA,uC2; uniform vec3 uCL,uCD; varying vec3 vW;
        uniform sampler2D CT; void main(){
          vec2 p = (vW.xz+uO+vec2(uT*1.6,uT*.5))*uS; float dist = length(uCam-vW); vec4 q = texture2D(CT,p*CP);
          float fine = texture2D(N,p*.034).a, c = uCov+uC2, d = q.r+(fine-.5)*.022, a = smoothstep(c,c+.1,d); if(a<.004) discard;
          float li = clamp(.3+(q.r-q.g)*11.+(q.r-q.b)*5.,0.,1.2)*(.75+.45*fine);
          vec3 col = mix(uCD,uCL,li); col += uSunC*pow(clamp(1.-abs(d-c-.035)*16.,0.,1.),2.)*.13*li;
          col += uFlash*vec3(.7,.85,1.3)*(.4+texture2D(N,p*.003+uT*.01).r);
          float fade = 1.-smoothstep(1500.,4200.,dist);
          gl_FragColor = vec4(haze(col,dist*.8), a*uA*fade);
        }`) }));
      m.frustumCulled = false; m.renderOrder = -9 + i; m.userData.k = k; scene.add(m); return m;
    });
    // loose vapour around flight level: rushes past and sells the speed
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    const n = this.nPuff = 30, o = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = Math.random();
    q.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); q.instanceCount = n;
    this.puffs = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { ...shared, uP: { value: new THREE.Vector3() }, uBox: { value: 100 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 o; uniform vec3 uP; uniform float uBox; varying vec2 v; varying float vs, va;
      void main(){ v=position.xy; vs=o.w; vec3 b=vec3(uBox*2.,1.,uBox*2.); vec3 c=vec3(o.x*b.x,0.,o.y*b.z); c.xz = mod(c.xz-uP.xz,b.xz)-b.xz*.5+uP.xz;
        float hi = step(.8,o.z); c.y = mix(-26.+o.z*24., 9.+o.w*9., hi); float s = mix(9.+o.w*17., 6.+o.x*6., hi);
        vec2 e=abs(c.xz-uP.xz)/(b.xz*.5); va = (1.-smoothstep(.7,1.,max(e.x,e.y)))*mix(.34,.1,hi);
        vec4 m = viewMatrix*vec4(c,1.); va *= smoothstep(14.,46.,-m.z); if(va<.004){ gl_Position=vec4(9.,9.,9.,1.); return; } m.xy += position.xy*s*vec2(1.5,1.); gl_Position=projectionMatrix*m; }`,
      fragmentShader: safe(`uniform sampler2D N; uniform vec3 uCL,uCD; uniform float uFlash; varying vec2 v; varying float vs,va;
      void main(){ float r=length(v); float n=texture2D(N,v*.16+vs*7.).r*.65+texture2D(N,v*.5+vs*3.).a*.35; float a=smoothstep(1.,.15,r+(.5-n)*1.5)*smoothstep(1.,.6,r)*va; if(a<.004) discard; vec3 c=mix(uCD,uCL,clamp(.45+v.y*.35+(n-.5)*1.6,0.,1.))+uFlash*vec3(.4,.5,.8); gl_FragColor=vec4(c,a); }`) }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 6; scene.add(this.puffs);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4600, 32, 16), new THREE.ShaderMaterial({
      uniforms: shared, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: safe(`${COMMON} uniform float uCity; varying vec3 vD; float h1(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uHor,uSky,pow(smoothstep(0.,.55,y),.62)); float s=max(dot(d,normalize(vec3(uSun.x,.1+uSun.y*.12,uSun.z))),0.);
        c+=uSunC*(pow(s,900.)*14.+pow(s,60.)*.55+pow(s,7.)*.22); float cl=texture2D(N,d.xz/(y+.22)*.16+uT*.0006).r; c=mix(c,mix(uHor,uSunC*.4,.4)*1.15,smoothstep(.52,.75,cl)*smoothstep(.02,.22,y)*.45);
        c+=step(.9985,h1(floor(d*230.)))*smoothstep(.12,.5,y)*(uCity*.9); gl_FragColor=vec4(c,1.); }`) }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -20; scene.add(this.sky);
    this.sunL = new THREE.DirectionalLight(0xffffff, 3); this.rimL = new THREE.DirectionalLight(0x88bbff, 1.3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x224466, 1);
    scene.add(this.sunL, this.sunL.target, this.rimL, this.rimL.target, this.hemi);
    this.bolt = 4; this.baked = -1; this.apply(); this.bake('terrain'); this.bake('waves');
  }
  bake(k, sun) {
    const m = new THREE.ShaderMaterial({ uniforms: { N: { value: this.noise }, uSun: { value: sun || new THREE.Vector3() } }, depthTest: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D N; varying vec2 v;\n' + BAKE[k] });
    const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); this.ren.setRenderTarget(this.rt[k]); this.ren.render(s, new THREE.Camera()); this.ren.setRenderTarget(null); m.dispose();
  }
  apply() {
    const c = this.cur, u = this.shared, sunC = c.sun.clone().multiplyScalar(c.sunI * 0.5);
    u.uSun.value.copy(c.dir).normalize(); u.uSunC.value.copy(sunC); u.uHor.value.copy(c.hor); u.uSky.value.copy(c.sky);
    u.uDeep.value.copy(c.deep); u.uShallow.value.copy(c.shallow); u.uLand.value.copy(c.land); u.uRock.value.copy(c.rock); u.uSand.value.copy(c.sand); u.uCity.value = c.city; u.uCov.value = c.cov; u.uCL.value.copy(c.cloudL); u.uCD.value.copy(c.cloudD); u.uAmb.value = c.amb;
    this.sunL.color.copy(c.sun).lerp(WHITE, 0.45); this.sunL.intensity = 1.6 + c.sunI * 0.7; this.rimL.color.copy(c.rim); this.hemi.color.copy(c.sky).lerp(c.cloudL, 0.6); this.hemi.groundColor.copy(c.deep).lerp(c.cloudD, 0.5); this.hemi.intensity = 0.8 + c.amb * 0.7;
  }
  // tier: which theme to drift toward. focus: the player. box: half-size of the visible area.
  update(dt, t, tier, cam, focus, box) {
    const T = THEMES[tier], k = 1 - Math.exp(-dt * 0.7), c = this.cur;
    if (this.baked !== tier) { this.baked = tier; this.bake('clouds', new THREE.Vector3(...T.dir).normalize()); } // cloud light depends on the sun
    for (const n in T) { if (T[n].isColor) c[n].lerp(T[n], k); else if (Array.isArray(T[n])) { c[n].x += (T[n][0] - c[n].x) * k; c[n].y += (T[n][1] - c[n].y) * k; c[n].z += (T[n][2] - c[n].z) * k; } else c[n] += (T[n] - c[n]) * k; }
    this.apply();
    const u = this.shared; u.uT.value = t; u.uCam.value.copy(cam);
    // storm: lightning inside the clouds
    this.struck = false; this.bolt -= dt;
    if (c.rain > 0.5 && this.bolt <= 0) { this.bolt = 3 + Math.random() * 8; u.uFlash.value = 0.55; this.struck = true; }
    u.uFlash.value = u.uFlash.value * Math.exp(-5 * dt);
    for (const m of [this.ground, ...this.decks]) { m.position.x = focus.x; m.position.z = focus.z; }
    this.ground.position.y = -c.alt; for (const d of this.decks) d.position.y = -c.alt * d.userData.k;
    this.sky.position.copy(cam); this.puffs.material.uniforms.uP.value.copy(focus); this.puffs.material.uniforms.uBox.value = box;
    this.sunL.position.copy(focus).addScaledVector(u.uSun.value, 50); this.sunL.target.position.copy(focus);
    this.rimL.position.set(focus.x - u.uSun.value.x * 40, 26, focus.z - u.uSun.value.z * 50); this.rimL.target.position.copy(focus);
  }
  snap(tier) { const T = THEMES[tier], c = this.cur; for (const n in T) { if (T[n].isColor) c[n].copy(T[n]); else if (Array.isArray(T[n])) c[n].set(...T[n]); else c[n] = T[n]; } this.apply(); }
}
