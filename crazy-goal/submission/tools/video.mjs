// Records BOLA KINGS' CrazyGames preview videos from real play: the cover first, then goals from five stadiums, no cursor,
// no sound. Needs the preview build (tools/shots/build.mjs), .shots/routes.json (goal routes) and ffmpeg.
//   node submission/tools/video.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGE, ROOT, SHOTS, launch } from '../../tools/shots/driver.mjs';

const FPS = 30;
/** Seconds of the cover at the start, and the length the whole video may not pass (CrazyGames cuts at 20). */
const COVER_SECONDS = 0.9;
const MAX_SECONDS = 19.6;
/** The chances shown, in order, by their place in the campaign. */
const CLIPS = [25, 6, 34, 18, 54];
const FORMATS = [
  { name: 'bola-kings-preview-landscape-1920x1080', w: 1920, h: 1080, cover: 'bola-kings-landscape-1920x1080' },
  { name: 'bola-kings-preview-portrait-1080x1620', w: 1080, h: 1620, cover: 'bola-kings-portrait-800x1200' },
];

const routes = JSON.parse(readFileSync(join(SHOTS, 'routes.json'), 'utf8'));
const save = readFileSync(join(SHOTS, 'late.json'), 'utf8');
const OUT = join(ROOT, 'submission', 'videos');
mkdirSync(OUT, { recursive: true });

for (const format of FORMATS.filter((f) => !process.env.VIDEO_ONLY || f.name.includes(process.env.VIDEO_ONLY))) {
  const frames = join(SHOTS, `frames-${format.w}`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const p = await launch(`video-${format.w}`);
  let count = 0;
  const budget = Math.floor((MAX_SECONDS - COVER_SECONDS) * FPS);
  try {
    await p.viewport(format.w, format.h, false);
    await p.open(PAGE);
    await p.evaluate(`localStorage.setItem('crazy-goal-save', ${JSON.stringify(save)}); sessionStorage.clear(); return true;`);
    await p.open(PAGE);
    await p.sleep(1500);
    // CrazyGames asks for no bars top and bottom: the goal's letterbox stays out of the recording.
    await p.evaluate(`Object.defineProperty(__cg.game.juice, 'cinematic', { get: () => 0, set: () => {} }); return true;`);
    for (const [index, level] of CLIPS.entries()) {
      // Each clip gets a fair share of what is left.
      const share = Math.floor((budget - count) / (CLIPS.length - index));
      let kept = null;
      for (const route of routes[level]) {
        const shots = [];
        const frame = async () => {
          const data = await p.evaluate(`__cg.step(1 / ${FPS}); return document.querySelector('#game').toDataURL('image/jpeg', 0.92);`);
          shots.push(Buffer.from(data.split(',')[1], 'base64'));
        };
        const state = () => p.evaluate('return __cg.game.state;');
        await p.evaluate(`__cg.game.loop.stop(); __cg.game.returnToMenu(); __cg.level(${level}); __cg.game.loop.stop(); __cg.game.input.pointer.touch = true; __cg.step(0.1); __cg.game.camera.skipPan(); __cg.step(0.4); return true;`);
        for (let i = 0; i < 4; i++) await frame();
        let now = 'ready';
        for (const leg of route.legs) {
          for (let i = 0; i < 40 && (await state()) !== 'ready'; i++) await frame();
          // The pull of the slingshot, shown for a moment, then the kick itself exactly as the route has it.
          await p.evaluate(`const g = __cg.game; g.kick.type = '${leg.kick.air ? 'air' : 'ground'}'; g.kick.bend = ${leg.kick.bend};`);
          const aim = `const g = __cg.game, c = g.camera, b = g.ball.body; const x = (b.x - c.visible.x) * c.scale, y = (b.y - c.visible.y) * c.scale; const a = ${leg.angle} * Math.PI / 180, len = Math.min(c.height, c.width) * (0.06 + 0.2 * ${leg.power});`;
          await p.evaluate(`${aim} g.input.pointerDown(x, y, true); return true;`);
          for (let i = 1; i <= 9; i++) {
            await p.evaluate(`${aim} const t = ${i} / 9; g.input.pointerMove(x - Math.cos(a) * len * t, y - Math.sin(a) * len * t); return true;`);
            await frame();
          }
          await p.evaluate(`__cg.game.input.pointerCancel(); __cg.step(0); __cg.shoot(${leg.angle}, ${leg.power}); return true;`);
          for (let i = 0; i < 150; i++) {
            await frame();
            now = await state();
            if (i > 3 && (now === 'ready' || now === 'goal' || now === 'missed')) break;
          }
          if (now !== 'ready') break;
        }
        if (now !== 'goal') {
          if (process.env.VIDEO_DEBUG) console.log('  missed', level, JSON.stringify(await p.evaluate('const g = __cg.game; return [g.state, g.kick.type, g.kick.bend, g.chance.kicker, Math.round(g.ball.body.x), Math.round(g.ball.body.y)];')));
          continue;
        }
        for (let i = 0; i < 40; i++) await frame();
        kept = shots;
        break;
      }
      if (!kept) {
        console.log(`level ${level}: no route replayed to a goal`);
        continue;
      }
      // A long move keeps its end: the finish and the celebration.
      const use = kept.length > share ? kept.slice(kept.length - share) : kept;
      for (const shot of use) writeFileSync(join(frames, `${String(count++).padStart(5, '0')}.jpg`), shot);
      console.log(`${format.name}: level ${level}, ${use.length} frames`);
    }
    console.log('errors', JSON.stringify(p.pageErrors()));
  } finally {
    await p.close();
  }
  const out = join(OUT, `${format.name}.mp4`);
  const size = `scale=${format.w}:${format.h},setsar=1,format=yuv420p`;
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', String(FPS), '-t', String(COVER_SECONDS), '-i', join(ROOT, 'submission', 'covers', `${format.cover}.png`),
    '-framerate', String(FPS), '-i', join(frames, '%05d.jpg'),
    '-filter_complex', `[0:v]${size}[a];[1:v]${size}[b];[a][b]concat=n=2:v=1:a=0[v]`,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', out,
  ]);
  console.log('wrote', out);
}
