// Draws BOLA KINGS' three CrazyGames covers (1920x1080, 800x1200, 800x800) as vector art: the title only, no other words.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Needs .shots/logo.svg (the output of logoSvg() from src/ui/Logo.ts). Run with: node --experimental-strip-types
const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const OUT = join(ROOT, 'submission', 'covers');
const { football } = await import(pathToFileURL(join(ROOT, 'src/ui/Football.ts')).href);
const { launch, SHOTS } = await import(pathToFileURL(join(ROOT, 'tools/shots/driver.mjs')).href);
const logo = readFileSync(join(SHOTS, 'logo.svg'), 'utf8').replace('<svg ', '<svg overflow="visible" ');
const font = pathToFileURL(join(ROOT, 'src/assets/fonts/bungee-latin.woff2')).href;

const INK = '#0b1230';

/** Seeded dots, so every size gets the same crowd. */
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function background(w, h, horizon) {
  const r = rand(7);
  let crowd = '';
  const colours = ['#ffd23f', '#ff5a8c', '#7ee7ff', '#ffffff', '#4ce16c', '#ff8a4c'];
  for (let i = 0; i < Math.round((w * horizon) / 900); i++) {
    const y = horizon * (0.28 + 0.72 * r());
    const size = 2.5 + 6 * (y / horizon) * r();
    crowd += `<circle cx="${(r() * w).toFixed(0)}" cy="${y.toFixed(0)}" r="${size.toFixed(1)}" fill="${colours[Math.floor(r() * colours.length)]}" opacity="${(0.18 + 0.5 * r()).toFixed(2)}"/>`;
  }
  const lamp = (x, y, s, tilt) =>
    `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})"><path d="M-70 30 L-420 1500 H420 L70 30 Z" fill="url(#beam)"/>` +
    `<rect x="-96" y="-38" width="192" height="76" rx="18" fill="#18244d" stroke="#9fb6ff" stroke-width="4"/>` +
    [-60, -20, 20, 60].flatMap((dx) => [-16, 16].map((dy) => `<circle cx="${dx}" cy="${dy}" r="13" fill="#fff9d6" filter="url(#glow)"/>`)).join('') +
    `</g>`;
  let stripes = '';
  for (let i = -8; i < 9; i++) if (i % 2 === 0) stripes += `<path d="M${w / 2 + i * w * 0.06} ${horizon} L${w / 2 + (i + 1) * w * 0.06} ${horizon} L${w / 2 + (i + 1) * w * 0.2} ${h} L${w / 2 + i * w * 0.2} ${h} Z" fill="#ffffff" opacity=".07"/>`;
  const s = Math.max(w, h) / 1700;
  return (
    `<rect width="${w}" height="${h}" fill="url(#sky)"/>` +
    crowd +
    `<rect y="${horizon - 26}" width="${w}" height="26" fill="#0a1238"/>` +
    `<rect y="${horizon}" width="${w}" height="${h - horizon}" fill="url(#grass)"/>` +
    stripes +
    `<rect y="${horizon}" width="${w}" height="6" fill="#eaffea" opacity=".8"/>` +
    lamp(w * 0.09, h * 0.07, s, -24) +
    lamp(w * 0.91, h * 0.07, s, 24)
  );
}

/** A goal seen from the front-left, its net bulging where the shot is going. */
function goal(x, y, s) {
  let net = '';
  for (let i = 0; i <= 14; i++) {
    const gx = -300 + (600 / 14) * i;
    net += `<path d="M${gx} -260 Q${gx * 0.9 + 40} -120 ${gx * 0.8} 0" />`;
  }
  for (let j = 0; j <= 7; j++) {
    const gy = -260 + (260 / 7) * j;
    net += `<path d="M-300 ${gy} Q40 ${gy + 34} 300 ${gy}" />`;
  }
  return (
    `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="6" rx="330" ry="24" fill="#000" opacity=".25"/>` +
    `<rect x="-300" y="-260" width="600" height="260" fill="#0a1535" opacity=".45"/>` +
    `<g fill="none" stroke="#dbe8ff" stroke-width="3.5" opacity=".75">${net}</g>` +
    `<path d="M-300 4 V-260 H300 V4" fill="none" stroke="${INK}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<path d="M-300 4 V-260 H300 V4" fill="none" stroke="#ffffff" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/></g>`
  );
}

/** A limb: a dark outline under a coloured stroke. */
const limb = (d, width, colour) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 16}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const shape = (d, fill) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>`;

const boot = (x, y, angle, colour) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">${shape('M-34 -24 C6 -34 40 -16 66 -6 C86 2 84 28 60 28 L-30 28 C-46 28 -48 -18 -34 -24 Z', colour)}` +
  `<path d="M-6 -20 L8 4 M12 -16 L26 8" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M-22 36 v10 M10 36 v10 M44 36 v10" stroke="${INK}" stroke-width="9" stroke-linecap="round"/></g>`;

/** Our number 10, side on, just after the strike. Drawn round (0,0) at the hips, about 560 tall. */
function striker(x, y, s) {
  const skin = '#b97a4e';
  const shirt = '#ffd21f';
  const green = '#1e9e4a';
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">` +
    `<ellipse cx="0" cy="262" rx="190" ry="26" fill="#000" opacity=".28"/>` +
    // Back arm, then the standing leg.
    limb('M-30 -170 Q-130 -150 -170 -78', 38, skin) +
    limb('M-30 -170 Q-84 -166 -104 -138', 52, shirt) +
    limb('M-22 4 L-66 124 L-92 214', 50, skin) +
    limb('M-72 142 L-92 214', 52, '#ffffff') +
    boot(-92, 238, 4, '#ff1f5e') +
    // The kicking leg, swung through.
    limb('M10 6 L118 74 L222 22', 52, skin) +
    limb('M150 58 L222 22', 54, '#ffffff') +
    boot(246, 8, -30, '#ff1f5e') +
    // Shorts and shirt.
    shape('M-70 -42 L52 -46 L116 52 L56 96 L6 36 L-20 92 L-86 66 Z', green) +
    shape('M-84 -196 C-40 -232 40 -230 66 -192 L54 -36 C10 -14 -40 -18 -74 -36 Z', shirt) +
    `<path d="M-72 -62 C-30 -44 14 -44 52 -60" fill="none" stroke="${green}" stroke-width="14"/>` +
    `<text x="-8" y="-98" font-family="Bungee" font-size="76" text-anchor="middle" fill="#0a4a22">10</text>` +
    // Neck and head.
    limb('M-6 -216 L4 -246', 40, skin) +
    `<circle cx="22" cy="-312" r="78" fill="${skin}" stroke="${INK}" stroke-width="9"/>` +
    `<circle cx="-46" cy="-300" r="20" fill="${skin}" stroke="${INK}" stroke-width="8"/>` +
    shape('M-58 -324 C-70 -398 6 -420 56 -396 C100 -388 112 -344 100 -322 C80 -344 58 -352 40 -350 C26 -330 -4 -332 -18 -346 C-22 -318 -36 -308 -58 -324 Z', '#2a160e') +
    `<path d="M40 -326 q18 -12 34 -2 M2 -330 q14 -10 28 -4" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>` +
    `<ellipse cx="58" cy="-304" rx="9" ry="12" fill="${INK}"/><ellipse cx="18" cy="-306" rx="8" ry="11" fill="${INK}"/>` +
    `<circle cx="61" cy="-309" r="3.5" fill="#fff"/><circle cx="21" cy="-311" r="3" fill="#fff"/>` +
    shape('M22 -272 Q52 -262 80 -276 Q72 -240 46 -242 Q26 -246 22 -272 Z', '#ffffff') +
    // Front arm.
    limb('M36 -176 Q132 -176 178 -240', 38, skin) +
    limb('M36 -176 Q92 -178 118 -196', 52, shirt) +
    `</g>`
  );
}

/** Their keeper, diving full stretch and not getting there. Drawn round his middle, flying up and to the left. */
function keeper(x, y, s, angle) {
  const skin = '#8f5a37';
  const kit = '#ff5a8c';
  return (
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">` +
    limb('M50 20 L150 54 L232 40', 46, '#18244d') +
    limb('M60 -4 L170 -8 L246 -42', 46, '#18244d') +
    boot(252, 38, 8, '#ffffff') +
    boot(264, -50, -22, '#ffffff') +
    shape('M-96 -52 C-30 -66 40 -48 76 -26 L66 44 C8 56 -52 50 -92 32 Z', kit) +
    limb('M-74 -34 L-168 -88 L-244 -118', 40, kit) +
    limb('M-70 22 L-170 -6 L-250 -44', 40, kit) +
    `<circle cx="-272" cy="-128" r="34" fill="#ffffff" stroke="${INK}" stroke-width="9"/><circle cx="-280" cy="-50" r="34" fill="#ffffff" stroke="${INK}" stroke-width="9"/>` +
    `<circle cx="-110" cy="-74" r="54" fill="${skin}" stroke="${INK}" stroke-width="9"/>` +
    shape('M-158 -92 C-156 -144 -78 -152 -62 -102 C-92 -112 -128 -112 -158 -92 Z', '#1b0f0a') +
    `<ellipse cx="-132" cy="-76" rx="7" ry="10" fill="${INK}"/><ellipse cx="-102" cy="-72" rx="7" ry="10" fill="${INK}"/>` +
    `<ellipse cx="-122" cy="-44" rx="14" ry="11" fill="${INK}"/></g>`
  );
}

/** The ball, large, with the streak it has come along. */
function shot(from, bend, to, r) {
  const path = `M${from[0]} ${from[1]} Q${bend[0]} ${bend[1]} ${to[0]} ${to[1]}`;
  return (
    `<g fill="none" stroke-linecap="round"><path d="${path}" stroke="url(#fire)" stroke-width="${r * 1.7}" opacity=".5" filter="url(#glow)"/>` +
    `<path d="${path}" stroke="url(#fire)" stroke-width="${r * 1.1}"/><path d="${path}" stroke="url(#core)" stroke-width="${r * 0.42}"/></g>` +
    `<circle cx="${to[0]}" cy="${to[1]}" r="${r * 1.3}" fill="#ffd23f" opacity=".35" filter="url(#glow)"/>` +
    football(to[0], to[1], r)
  );
}

const spark = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r / 20})" d="M0 -20 Q3 -3 20 0 Q3 3 0 20 Q-3 3 -20 0 Q-3 -3 0 -20Z" fill="#fff7c2"/>`;

const defs = (w, h) =>
  `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070d2b"/><stop offset=".55" stop-color="#16357f"/><stop offset="1" stop-color="#2f64d6"/></linearGradient>` +
  `<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c8f48"/><stop offset="1" stop-color="#0a4a2a"/></linearGradient>` +
  `<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".34"/><stop offset=".75" stop-color="#cfe0ff" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="fire" gradientUnits="userSpaceOnUse" x1="0" y1="${h}" x2="${w}" y2="0"><stop offset="0" stop-color="#ff1f5e" stop-opacity="0"/><stop offset=".45" stop-color="#ff7a1f"/><stop offset="1" stop-color="#ffd23f"/></linearGradient>` +
  `<linearGradient id="core" gradientUnits="userSpaceOnUse" x1="0" y1="${h}" x2="${w}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff7c2"/></linearGradient>` +
  `<radialGradient id="vignette" cx=".5" cy=".48" r=".75"><stop offset=".62" stop-color="#040820" stop-opacity="0"/><stop offset="1" stop-color="#040820" stop-opacity=".7"/></radialGradient>` +
  `<filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9"/></filter></defs>`;

const title = (x, y, w) => `<g filter="drop-shadow(0 14px 16px rgba(0,0,0,.55))">${logo.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${(w * 300) / 364}" `)}</g>`;

const COVERS = [
  {
    name: 'bola-kings-landscape-1920x1080', w: 1920, h: 1080,
    art: (w, h) =>
      background(w, h, 640) + goal(1490, 720, 1.28) + keeper(1480, 585, 0.9, 22) +
      shot([1000, 845], [1250, 770], [1215, 345], 116) + striker(760, 765, 1.12) +
      spark(1420, 220, 44) + spark(1020, 190, 26) + spark(1800, 340, 30) + title(36, 20, 590),
  },
  {
    name: 'bola-kings-portrait-800x1200', w: 800, h: 1200,
    art: (w, h) =>
      background(w, h, 760) + goal(480, 860, 0.96) + shot([395, 1060], [640, 960], [590, 575], 88) +
      keeper(520, 765, 0.6, 26) + striker(225, 968, 0.8) +
      spark(720, 470, 30) + spark(380, 540, 22) + title(90, 4, 620),
  },
  {
    name: 'bola-kings-square-800x800', w: 800, h: 800,
    art: (w, h) =>
      background(w, h, 500) + goal(545, 560, 0.76) + shot([335, 700], [520, 650], [600, 300], 76) +
      keeper(600, 500, 0.5, 22) + striker(200, 622, 0.6) +
      spark(735, 195, 28) + spark(455, 375, 16) + title(24, 0, 430),
  },
];

mkdirSync(OUT, { recursive: true });
const p = await launch('covers');
try {
  for (const c of COVERS) {
    const file = join(SHOTS, `${c.name}.html`);
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Bungee';src:url('${font}') format('woff2')}html,body{margin:0;width:${c.w}px;height:${c.h}px;overflow:hidden}svg{display:block}</style><svg width="${c.w}" height="${c.h}" viewBox="0 0 ${c.w} ${c.h}">${defs(c.w, c.h)}${c.art(c.w, c.h)}<rect width="${c.w}" height="${c.h}" fill="url(#vignette)" pointer-events="none"/></svg>`);
    await p.viewport(c.w, c.h, false);
    await p.open(pathToFileURL(file).href);
    await p.evaluate('await document.fonts.load("48px Bungee"); await document.fonts.ready; return true;');
    await p.sleep(600);
    const r = await p.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${c.name}.png`), Buffer.from(r.data, 'base64'));
    console.log(c.name);
  }
  console.log('errors', JSON.stringify(p.pageErrors()));
} finally {
  await p.close();
}
