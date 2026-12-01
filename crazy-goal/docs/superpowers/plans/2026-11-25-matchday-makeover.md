# CRAZY KORA: MATCHDAY makeover, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lift CRAZY KORA from 7/15 to 10/15 on both CrazyGames scorecards by keeping the kick mechanics and replacing the walled one-shot matches with pass-and-shoot football chances on bigger pitches with players, plus a fast start and daily reasons to return.

**Architecture:** Three releases. R0 changes only loading, first screen and save storage on today's game. R1 adds pitch tiers with a follow camera, three new mechanics (`Keeper`, `Rival`, `Mate`) that plug into the existing headless `Level`, a pure `ChanceState` that turns one shot into a multi-kick chance, a multi-leg validator, 24 new chances, GOAL RUSH, MATCHDAY and a gift calendar. R2 adds Worlds 3–5. Everything new that has rules is a pure module with vitest tests; `Game.ts` only wires it.

**Tech Stack:** TypeScript, Vite, Canvas 2D, Web Audio, vitest (node environment, `src/**/*.test.ts` only), CrazyGames SDK v3, ffmpeg for audio and image conversion.

**Spec:** `docs/superpowers/specs/2026-11-25-matchday-makeover-design.md` (read sections 5.1–5.15 before any Phase 2+ task).

## Global Constraints

- All commands run from `crazy-goal/`. Tests: `npm test` runs the fast tests (seconds); `npm run test:levels` runs the slow level sweeps (`src/**/*.validate.test.ts`) and is needed only when physics, `Level`, mechanics or level data change, and before a release; `npm run test:all` runs both. Types: `npm run typecheck`. Portal build: `npm run build:crazygames`.
- No new runtime dependencies. No `Math.random` in mechanics or level code; generators use the seeded `rng()` from Task 24.
- Physics stays a fixed 240 Hz step. 40 world units = 1 metre. Goal at the top, goal line `y = 170`, pitch centred on `x = 800`, goal width 220.
- Tests live under `src/` (vitest `include: ['src/**/*.test.ts']`); data lives under `data/`.
- Every new player-facing string goes through `tr()` and gets an Arabic entry in `src/core/i18n.ts`.
- Save key stays `crazy-goal-save`; R1 moves the save to version 3; a save is never wiped.
- Portal: never an ad mid-shot, in the first 180 s of a session, or in a duel; `gameplayStart`/`gameplayStop` keep their current call sites plus the ones named in tasks.
- Download before the first `gameplayStart`: ≤ 1.5 MB total, no single asset over 500 KB.
- Duels (web build) keep working: duel defs have no `tier`, so none of the chance code may change their behaviour or look.
- Commits: `feat(kora): …` / `fix(kora): …`, ending with the `Co-Authored-By: Claude <model> <noreply@anthropic.com>` line the session gives.

## Review Focus

1. **Same pull, same power at any zoom.** A finger pull of N pixels must give the same kick on a tier-1 static pitch and a tier-5 follow pitch, and before and after a rotate. Pinned in Task 6 (`the scale is fixed while the focus moves`) and checked by hand in Task 29.
2. **The next kick never starts inside a body.** A pressing rival, a runner or a patrolling rival must not end up on the ball's resting spot between touches. Pinned in Task 10 (`press never ends closer than pressGap`) and Task 17 (spacing test over every chance's pass spots).
3. **A pass with no touches left never freezes the game.** With one touch left, mates are disabled and the ball rolls on to a normal miss. Pinned in Task 11 (`a disabled mate never controls`) and Task 12 (`passOpen is false after the last kick`).
4. **Rotating or resizing mid-chance on a phone.** The follow camera re-clamps, the static layer rebuilds at the new size, edge pointers move. Pinned in Task 7 (`rebuilds on resize`) and checked in Task 29's device matrix.
5. **Old players keep what they own.** A v2 save with coins, upgrades, skins and 40 cleared matches loads as v3 with everything kept and World 2 open. Pinned in Task 22.

## Before you start

- [ ] The working tree has uncommitted crazy-goal changes on `bonk-recovery` (Game.ts, Portal.ts, main.ts, Progression.ts, Club.ts, DuelController.ts, package.json, README.md, vite.config.ts, stars.test.ts, .gitignore, plus untracked Y8 files). Ask the owner to commit or stash them. Do not mix them into this work.
- [ ] Create the work branch from `main` (it has the same crazy-goal history as `bonk-recovery` today): `git switch -c kora-matchday main` (or a worktree via superpowers:using-git-worktrees).
- [ ] `npm test` and `npm run typecheck` are green before Task 1. Record the number of passing tests.

## File map

| File | Responsibility | Task |
|---|---|---|
| `src/audio/budget.test.ts` | audio size budget | 1 |
| `src/core/session.ts` (+test) | `firstScreen()` | 2 |
| `src/save/Store.ts` (+test) | key-value storage: cloud, local, memory | 3 |
| `docs/releases.md` | release log with dashboard numbers | 4 |
| `data/levels/pitch.ts`, `src/levels/pitch.test.ts` | pitch tiers, `pitchOf`, `m()` | 5 |
| `src/rendering/Camera.ts` (+test), `src/ui/Pointers.ts` (+test) | follow, pan, edge pointers | 6 |
| `src/rendering/cacheScale.ts` (+test) | static layer resolution cap | 7 |
| `src/rendering/standsFor.ts` (+test) | stands by tier | 8 |
| `src/mechanics/Keeper.ts` (+test) | human keeper; `Cat` becomes Mimi | 9 |
| `src/mechanics/Rival.ts` (+test) | defenders | 10 |
| `src/mechanics/Mate.ts` (+test) | teammates, runners, the starter | 11 |
| `src/core/Chance.ts` (+test) | touches, kicker, passes | 12 |
| `data/clubs.ts`, `src/rendering/PlayerArt.ts`, `src/levels/clubs.test.ts` | kits and footballer drawing | 13 |
| `src/ball/reach.ts` (+test) | aim line reaches a mate | 14 |
| `src/scoring/*` | pass facts, labels, tasks, star mask | 15 |
| `src/levels/chanceSweep.ts` (+test) | headless multi-kick play and search | 16 |
| `src/levels/chances.validate.test.ts` | every chance is fair | 17 |
| `data/levels/chance.ts`, `src/levels/chanceDsl.test.ts` | level DSL in metres | 18 |
| `src/levels/looks.ts` (+test) | crazy-element looks | 19 |
| `data/levels/world1.ts`, `world2.ts` | content | 20, 21 |
| `src/save/SaveManager.ts`, `src/progression/Progression.ts`, `Worlds.ts` | v3 save, worlds, linear unlock | 22 |
| `src/ui/KickControls.ts`, `src/core/Game.ts` | first-time flow, reveals, skip | 23 |
| `src/levels/generate.ts` (+tests), `data/levels/rushPool.ts` | generated chances | 24 |
| `src/progression/Rush.ts` (+test) | GOAL RUSH (replaces Frenzy) | 25 |
| `src/progression/Daily.ts` (+test) | MATCHDAY | 26 |
| `src/progression/Gifts.ts` (+test) | gift calendar | 27 |
| `src/ui/Overlay.ts`, `src/portal/Portal.ts` | menu, ad pacing | 28 |

---

# Phase 0: R0, fast start (ship this first, on today's game)

### Task 1: Download diet and late music

**Files:**
- Modify: `scripts/build-sfx.py` (100 ms of silence between clips, output MP3)
- Create: `src/assets/sfx.mp3` (generated); Delete: `src/assets/sfx.wav`; Modify: `src/assets/sfx.json` (generated)
- Modify: `assets/sfx/*.mp3` (re-encoded in place)
- Modify: `src/core/Game.ts:14,21,33,362` (imports and when clips load)
- Test: `src/audio/budget.test.ts`

**Interfaces:**
- Produces: `AudioManager.loadClip(name, url)` unchanged; Game calls it for `music` only after the first `GOAL_SCORED` or 20 s after the first `gameplayStart`, whichever comes first; ability clips (`hrissa ability`, `magnet ability`, `power up`, `rubber ability`) 3 s after the first `gameplayStart`.

- [ ] **Step 1: Write the failing test**

```ts
import { readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const kb = (p: string) => statSync(p).size / 1024;
describe('audio budget', () => {
  it('the music loop is at most 450 KB', () => expect(kb('assets/sfx/bg music.mp3')).toBeLessThanOrEqual(450));
  it('the goal cheer is at most 120 KB', () => expect(kb('assets/sfx/GOAL.mp3')).toBeLessThanOrEqual(120));
  it('the sound sheet is an MP3 of at most 300 KB', () => expect(kb('src/assets/sfx.mp3')).toBeLessThanOrEqual(300));
  it('every other clip is at most 80 KB', () => {
    for (const f of readdirSync('assets/sfx').filter((n) => !['bg music.mp3', 'GOAL.mp3'].includes(n))) expect(kb(`assets/sfx/${f}`), f).toBeLessThanOrEqual(80);
  });
});
```

- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/audio/budget.test.ts` → music 3054 KB, sheet missing.
- [ ] **Step 3: Re-encode.** Check `ffmpeg -version` (if missing, ask the owner to run `winget install Gyan.FFmpeg`). Music: a 60 s mono 56 kbps loop with a 2 s fade at both ends. GOAL: first 6 s, mono 64 kbps. Other clips: mono 64 kbps. Sheet: `build-sfx.py` writes `sfx.mp3` (mono 96 kbps) with 100 ms of silence between clips so the MP3 encoder delay never bleeds one clip into the next; offsets in `sfx.json` stay on the clip starts.
- [ ] **Step 4: Change loading in `Game.ts`.** Import `sfx.mp3?url` instead of `sfx.wav?url`. Move the music and ability `loadClip` calls to the moments named in Interfaces.
- [ ] **Step 5: Run the test, expect PASS.** Then `npm test` and `npm run typecheck`.
- [ ] **Step 6: Verify in the browser.** `preview_start crazy-kora-crazygames-dev`, clear site data, reload, read network requests: nothing over 500 KB before the first kick, total ≤ 1.5 MB. Kick, tap, goal, bumper and glass sound right (listen for clipped starts). Music starts after the first goal.
- [ ] **Step 7: Commit** `feat(kora): download diet: 1.4 MB before play, music after the first goal`

### Task 2: New players land in a match

**Files:**
- Modify: `src/core/session.ts`; Create: `src/core/session.test.ts`
- Modify: `src/core/Game.ts` `restoreSession()` (around line 500)

**Interfaces:**
- Produces: `export type FirstScreen = 'play' | 'menu' | 'levels' | 'game'` and `export function firstScreen(snapshot: SessionSnapshot | null, everScored: boolean): FirstScreen`.

- [ ] **Step 1: Write the failing tests**

```ts
it('a brand-new player goes straight into play', () => expect(firstScreen(null, false)).toBe('play'));
it('a returning player with no session sees the menu', () => expect(firstScreen(null, true)).toBe('menu'));
it('a fresh player whose last screen was the menu still goes into play', () => expect(firstScreen({ screen: 'menu', level: 0 } as SessionSnapshot, false)).toBe('play'));
it('a reload in a match goes back to the match', () => expect(firstScreen({ screen: 'pause', level: 3 } as SessionSnapshot, true)).toBe('game'));
it('a reload on the level list stays there', () => expect(firstScreen({ screen: 'levels', level: 0 } as SessionSnapshot, true)).toBe('levels'));
```

- [ ] **Step 2: Run, expect FAIL** (`firstScreen` not exported).
- [ ] **Step 3: Implement `firstScreen`.** In `restoreSession`, compute `everScored = Object.values(this.save.data.levels).some((r) => r.goals > 0)` and on `'play'` call `this.play()`. Splash timing in `main.ts` is unchanged.
- [ ] **Step 4: Run, expect PASS**; `npm test`.
- [ ] **Step 5: Verify.** Fresh profile in the preview: after the splash, lesson 1 is on screen with no menu and the SDK log shows `gameplayStart` with no click. With a save that has a goal: the menu shows as before.
- [ ] **Step 6: Commit** `feat(kora): new players land straight in the first match`

### Task 3: Cloud save through the CrazyGames Data module

**Files:**
- Create: `src/save/Store.ts`, `src/save/Store.test.ts`
- Modify: `src/save/SaveManager.ts` (constructor takes a `KeyValueStore`), `src/portal/Portal.ts` (adds `dataStore()`), `src/main.ts` (waits for SDK init, at most 1500 ms, before `new Game`)

**Interfaces:**
- Produces:
  - `export interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }`
  - `export function memoryStore(): KeyValueStore`
  - `export function browserStore(): KeyValueStore` (localStorage; memory if it throws)
  - `export function chooseStore(cloud: KeyValueStore | null, local: KeyValueStore): KeyValueStore` — reads cloud first then local, writes both, each call in try/catch.
  - `Portal.dataStore(): KeyValueStore | null` — the SDK data module on CrazyGames once `init()` resolved, else null.

- [ ] **Step 1: Read the docs first.** Open https://docs.crazygames.com/sdk/data/ in the browser pane and confirm the v3 calls (`CrazyGames.SDK.data.getItem/setItem/removeItem`, synchronous) and when they are usable. If they differ, adapt the adapter, not the interface.
- [ ] **Step 2: Write the failing tests**

```ts
it('no cloud: local only', () => { const l = memoryStore(); const s = chooseStore(null, l); s.setItem('k', 'a'); expect(l.getItem('k')).toBe('a'); });
it('the cloud copy wins on read', () => { const c = memoryStore(); const l = memoryStore(); c.setItem('k', 'cloud'); l.setItem('k', 'local'); expect(chooseStore(c, l).getItem('k')).toBe('cloud'); });
it('an empty cloud falls back to local, and the next write fills both', () => { const c = memoryStore(); const l = memoryStore(); l.setItem('k', 'old'); const s = chooseStore(c, l); expect(s.getItem('k')).toBe('old'); s.setItem('k', 'new'); expect(c.getItem('k')).toBe('new'); expect(l.getItem('k')).toBe('new'); });
it('a cloud that throws never loses the save', () => { const bad: KeyValueStore = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => {} }; const l = memoryStore(); l.setItem('k', 'v'); const s = chooseStore(bad, l); expect(s.getItem('k')).toBe('v'); s.setItem('k', 'w'); expect(l.getItem('k')).toBe('w'); });
```

- [ ] **Step 3: Run, expect FAIL.**
- [ ] **Step 4: Implement `Store.ts`, `Portal.dataStore()`; `SaveManager` gets `constructor(store: KeyValueStore = browserStore())`; `main.ts` awaits `Promise.race([portal.init(), wait(1500)])`, then `new Game(...)` with `chooseStore(portal.dataStore(), browserStore())`.**
- [ ] **Step 5: Run, expect PASS**; `npm test` (SaveManager tests still green).
- [ ] **Step 6: Verify** in the CrazyGames dev build: play a goal, reload, progress is there; with the SDK blocked (offline), the game still loads within 2 s and saves locally.
- [ ] **Step 7: Commit** `feat(kora): save through the CrazyGames Data module, local copy kept`

### Task 4: Ship R0

**Files:** Modify `package.json` (version `1.3.0`); Create `docs/releases.md`.

- [ ] **Step 1:** `npm test`, `npm run typecheck`, `npm run build:crazygames`. Expected: all green; `dist-crazygames` ≤ 2.5 MB on disk.
- [ ] **Step 2:** Pack `dist-crazygames` contents into `crazy-kora-crazygames.zip` the way the README says.
- [ ] **Step 3:** Write `docs/releases.md` with a table: version, date, what changed, and the baseline numbers from spec section 1. Leave the "after 7 days" columns empty.
- [ ] **Step 4: Commit** `chore(kora): R0 fast start, v1.3.0`. Uploading the zip in the CrazyGames Developer Portal is the owner's action: tell them the file is ready.

---

# Phase 1: bigger pitches

Order: 5 → 6 → 7. Task 8 needs only Task 5.

### Task 5: Pitch tiers

**Files:**
- Create: `data/levels/pitch.ts`, `src/levels/pitch.test.ts`
- Modify: `src/levels/LevelDefinition.ts` (adds `export type Tier = 1 | 2 | 3 | 4 | 5` and `tier?: Tier` on `LevelDefinition`)

**Interfaces:**
- Produces:
  - `export const PITCH: Readonly<Record<Tier, { w: number; h: number; name: string; follow: boolean }>>` = 1: 760×1000 'THE HOUMA GROUND' no follow; 2: 1000×1400 'TOWN GROUND'; 3: 1200×1800 'CITY STADIUM'; 4: 1400×2100 'NATIONAL ARENA'; 5: 1600×2400 'WORLD FINAL' (2–5 follow).
  - `export function pitchOf(tier: Tier): { arena: ArenaDef; goal: GoalDef; boundary: BoundaryDef }` — arena `{ x: 800 - w/2, y: 170, w, h }`, goal `{ x: 800, lineY: 170, width: 220, depth: 64 }`, boundary `roundedRect(arena, goal)` from `data/levels/shapes.ts`.
  - `export const m = (x: number, y: number): Point => ({ x: 800 + x * 40, y: 170 + y * 40 })` — metres from the goal centre, `y` out from the goal line.

- [ ] **Step 1: Write the failing tests**

```ts
it('m() converts metres', () => expect(m(0, 9)).toEqual({ x: 800, y: 530 }));
it.each([1, 2, 3, 4, 5] as const)('tier %i is centred on the goal and sized from the table', (t) => {
  const { arena, goal } = pitchOf(t);
  expect(arena.x + arena.w / 2).toBe(800); expect(arena.y).toBe(170);
  expect([arena.w, arena.h]).toEqual([PITCH[t].w, PITCH[t].h]); expect(goal.width).toBe(220);
});
it.each([1, 2, 3, 4, 5] as const)('a level builds on tier %i and its centre is playable', (t) => {
  const level = new Level({ id: `t${t}`, name: 't', hint: '', ...pitchOf(t), ballStart: m(0, 9), walls: [], mechanics: [], stars: [1, 1], tier: t });
  expect(pointInPolygon(m(0, PITCH[t].h / 80), level.playable)).toBe(true);
});
```
(`pointInPolygon` is a 10-line helper in the test file.)

- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(kora): five pitch tiers and m() for metres`

### Task 6: Follow camera, establishing pan, edge pointers

**Files:**
- Modify: `src/rendering/Camera.ts`; Create: `src/rendering/Camera.test.ts`
- Create: `src/ui/Pointers.ts`, `src/ui/Pointers.test.ts`
- Modify: `src/core/Game.ts` (`frameCamera()` ~line 657, the per-frame `camera.update` call, pointer-down), `src/ui/HUD.ts` (draws pointers)

**Interfaces:**
- Consumes: `PITCH[tier].follow` (Task 5).
- Produces (Camera):
  - `export interface Follow { bounds: ViewRect; landscape: { w: number; h: number }; portrait: { w: number; h: number } }`
  - `setFollow(follow: Follow | null): void` — null keeps today's `setFrames` behaviour. With follow, `scale = min(width / view.w, roomH / view.h)` computed in `resize` only.
  - `focus(x: number, y: number): void`, `snap(): void`, `pan(fromX: number, fromY: number, seconds: number): void`, `skipPan(): void`, `get panning(): boolean`, `get following(): boolean`.
- Produces (Pointers): `export function edgePointer(target: Point, view: ViewRect, margin: number): { x: number; y: number; angle: number } | null`.
- Game constants: `FOLLOW_VIEW = { landscape: { w: 1500, h: 1150 }, portrait: { w: 880, h: 1150 } }`, bounds = arena grown by 140 left/right/bottom and 260 at the top, `PAN_SECONDS = 1.1`, follow damping 5 per second, flight lead 0.25 s of ball velocity.

- [ ] **Step 1: Write the failing tests (Camera)**

```ts
const follow: Follow = { bounds: { x: 0, y: 0, w: 1880, h: 2800 }, landscape: { w: 1500, h: 1150 }, portrait: { w: 880, h: 1150 } };
it('the scale is fixed while the focus moves (same pull, same power)', () => {
  const cam = new Camera(); cam.resize(390, 844, 3); cam.setFollow(follow); const s = cam.scale;
  cam.focus(900, 2500); for (let i = 0; i < 120; i++) cam.update(1 / 60, 0, 0);
  expect(cam.scale).toBe(s);
});
it('the view never leaves the bounds', () => { /* focus at (0,0) and (1880,2800); after 2 s, visible rect inside bounds */ });
it('a world narrower than the view is centred on it', () => { /* bounds w 600 < view w: visible centre x === bounds centre x */ });
it('the establishing pan ends on the focus', () => { /* pan(800,300,1.1); 1.2 s of updates; centre within 2 units of focus; panning false */ });
it('skipPan lands at once', () => { /* pan then skipPan then one update: at focus */ });
```

- [ ] **Step 2: Write the failing tests (Pointers)**

```ts
const view = { x: 0, y: 0, w: 1000, h: 1000 };
it('an on-screen target needs no pointer', () => expect(edgePointer({ x: 500, y: 500 }, view, 40)).toBeNull());
it('a target to the right points right from the right edge', () => { const p = edgePointer({ x: 1600, y: 500 }, view, 40)!; expect(p.x).toBe(960); expect(p.angle).toBeCloseTo(0); });
it('a target above points up', () => expect(edgePointer({ x: 500, y: -900 }, view, 40)!.angle).toBeCloseTo(-Math.PI / 2));
```

- [ ] **Step 3: Run both, expect FAIL.**
- [ ] **Step 4: Implement Camera and Pointers.** In `Game.frameCamera()`: tier with `follow` → `setFollow`, else `setFollow(null)` and today's frames. Focus each frame: `ready`/`aiming` → kicker spot moved toward goal by 0.25 × view height; `flight` → ball + velocity × 0.25; `received` (Task 12) → receiver; `goal` → goal mouth. First attempt of a level: `pan(800, 300, PAN_SECONDS)`. A pointer-down while `panning` calls `skipPan()` and does not start a pull. HUD draws a pointer for the goal and each enabled mate (Task 11) when off screen.
- [ ] **Step 5: Run, expect PASS**; `npm test`.
- [ ] **Step 6: Verify** with a throwaway tier-3 def through the `__cg.try(def)` hook (add it to `src/debug/TestHooks.ts`: loads any `LevelDefinition` at index -1). At 375×812 and 1366×768: pan plays and skips on touch, the view follows a long shot, pointers show the goal when it is off screen, kick power feels the same as on tier 1.
- [ ] **Step 7: Commit** `feat(kora): follow camera with an establishing pan and edge pointers`

### Task 7: The static layer covers the whole world, capped

**Files:**
- Create: `src/rendering/cacheScale.ts`, `src/rendering/cacheScale.test.ts`
- Modify: `src/rendering/Renderer.ts` (`rebuild()` ~line 80: with `camera.following`, `cacheRect` = follow bounds and resolution = `cacheScale(...)`)

**Interfaces:**
- Produces: `export const CACHE_MAX_SIDE = 4096; export const CACHE_MAX_PIXELS = 12_000_000; export function cacheScale(worldW: number, worldH: number, wanted: number): number` (device pixels per world unit) and `export function cacheKey(rect: ViewRect, scale: number): string`. `Renderer` rebuilds the static layer whenever the key changes (a resize, a rotate, a new level).

- [ ] **Step 1: Write the failing tests**

```ts
it('a small world keeps the wanted resolution', () => expect(cacheScale(1000, 1300, 1.2)).toBe(1.2));
it('the biggest stadium fits the caps', () => {
  const s = cacheScale(1880, 2800, 3);
  expect(2800 * s).toBeLessThanOrEqual(CACHE_MAX_SIDE); expect(1880 * 2800 * s * s).toBeLessThanOrEqual(CACHE_MAX_PIXELS);
});
it('rebuilds on resize', () => {
  const rect = { x: 0, y: 0, w: 1880, h: 2800 };
  expect(cacheKey(rect, cacheScale(1880, 2800, 3))).not.toBe(cacheKey(rect, cacheScale(1880, 2800, 1.2)));
  expect(cacheKey(rect, 1.2)).toBe(cacheKey({ ...rect }, 1.2));
});
```

- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.**
- [ ] **Step 5: Verify** on the tier-3 test def at 375×812 (dpr 3) and after rotating to 812×375: no seams while the camera moves, no blur on the ball and players (drawn live), cache canvas within the caps (read `renderer` size in the console).
- [ ] **Step 6: Commit** `feat(kora): static layer for big pitches, capped for phones`

### Task 8: Stands that grow with the tier

**Files:**
- Create: `src/rendering/standsFor.ts`, `src/rendering/standsFor.test.ts`
- Modify: `src/rendering/StadiumArt.ts` (`Mood` gets `tier`; `paintStands` draws `rings` tiers, roof, screens, floodlights, crowd density, and `life` pitch-side figures: photographers behind the goal, ball boys at corners, a coach, subs warming up)
- Modify: `src/debug/TestHooks.ts` (`__cg.tier(n)` loads an empty chance on tier n)

**Interfaces:**
- Produces: `export interface StandsSpec { rings: number; roof: boolean; screens: number; crowd: number; floodlights: number; life: number }` and `export function standsFor(tier: Tier): StandsSpec` with 1: `{1,false,0,0.35,0,2}`, 2: `{2,false,1,0.55,2,4}`, 3: `{3,false,2,0.75,4,6}`, 4: `{3,true,2,0.9,4,8}`, 5: `{4,true,4,1,6,10}`.

- [ ] **Step 1: Failing tests:** rings, crowd and life never decrease from tier 1 to 5; tier 1 has no roof; tier 5 has a roof.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify** with `__cg.tier(1..5)` and save five screenshots through `POST /__poster/tier-N` into `screenshots/tiers/`. Each tier must look clearly bigger and busier than the one before.
- [ ] **Step 6: Commit** `feat(kora): stadiums grow with the tier, with life around the pitch`

---

# Phase 2: players on the pitch

Order: 9, 10 and 11 in any order (all need Task 5) → 12 → 13 → 14, and 15 after 12.

### Task 9: Keeper (a person), Mimi stays

**Files:**
- Create: `src/mechanics/Keeper.ts`, `src/mechanics/Keeper.test.ts`
- Modify: `src/mechanics/Cat.ts` (becomes `class Cat extends Keeper` with Mimi's numbers), `src/mechanics/Mechanic.ts`, `src/physics/Collider.ts`, `src/levels/LevelDefinition.ts`, `src/levels/Level.ts`, `src/rendering/MechanicArt.ts` (placeholder: a circle in the keeper kit; Task 13 draws the person)

**Interfaces:**
- Produces:
  - `Mechanic.touch(_ball: RigidBody): void {}` — a new kick inside the same chance (default no-op).
  - `MechEventKind` adds `'control' | 'tackle' | 'hot'`; `MechEvent` adds `ref?: number`. Feedback shows a "TOO HOT!" popup on `hot`.
  - `Surface` adds `'keeper' | 'rival'`.
  - `export interface KeeperOptions { radius: number; standOff: number; speed: number; reaction: number; clear: number; surface: Surface; diveSpeed: number; diveRange: number }`
  - `export const HUMAN_KEEPER = { radius: 24, reaction: 0.2, clear: 72, surface: 'keeper', diveSpeed: 900, diveRange: 150 } as const`
  - `export const MIMI = { radius: 27, standOff: 58, reaction: 0.24, clear: 48, surface: 'cat', diveSpeed: 0, diveRange: 0 } as const`
  - `export class Keeper extends Mechanic { readonly body: RigidBody; lean: number; pounce: number; dive: number; constructor(o: KeeperOptions, world: PhysicsWorld, goal: Goal) }` — today's Cat logic, plus: a ball coming in within `diveRange` of his line raises his top speed to `diveSpeed` for 0.3 s (`dive` 1 → 0 for the art). `touch()` clears `saved` and `alert`.
  - `MechanicDef` adds `{ type: 'keeper'; speed: number; standOff?: number }` (standOff default 58). `Level.keeper: Keeper | null`. `Level.nextTouch(ball: RigidBody): void` calls `touch(ball)` on every mechanic and clears `boost`, `fireSpent`, `magnetOn`, `lastBurn`.

- [ ] **Step 1: Failing tests**

```ts
it('Mimi keeps her old size and height', () => { const c = new Cat({ speed: 200 }, world, goal); expect(c.body.shape).toEqual({ kind: 'circle', r: 27 }); expect(c.body.clear).toBe(48); });
it('the keeper stays between the posts', () => { /* ball heading 300 units wide; 2 s of move(); x within [leftPost+6, rightPost-6] */ });
it('he waits his reaction time before he moves', () => { /* 0.15 s: |dx| < 1; 0.35 s: moved */ });
it('standOff puts him off his line', () => expect(keeper({ standOff: 200 }).body.y).toBe(goal.lineY + 200));
it('touch() lets him save again', () => { /* contact → 1 save event; contact again → none; touch(); contact → save event */ });
it('a dive reaches a post the walk cannot', () => { /* shot at the right post from 6 m: diveSpeed 900 gets within radius; diveSpeed 0 does not */ });
```

- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run `npm test`: the new tests and every existing test (campaign levels with Mimi) PASS.**
- [ ] **Step 5: Commit** `feat(kora): a human goalkeeper with a dive; Mimi is a Keeper too`

### Task 10: Rival defenders

**Files:**
- Create: `src/mechanics/Rival.ts`, `src/mechanics/Rival.test.ts`
- Modify: `src/levels/LevelDefinition.ts`, `src/levels/Level.ts` (case `'rival'`, `readonly rivals: Rival[]`), `src/feedback/Feedback.ts` (`tackle` → a thud and a small shake)

**Interfaces:**
- Produces:
  - `export type RivalAct = 'stand' | 'patrol' | 'press' | 'jump' | 'slide'`
  - `MechanicDef` adds `{ type: 'rival'; x: number; y: number; act?: RivalAct; to?: Point; speed?: number; step?: number }`
  - `export const RIVAL_RADIUS = 22`
  - `export const RIVAL = { clear: 62, jumpClear: 96, jumpFor: 0.35, jumpRange: 170, slideRange: 90, slideReach: 60, slideSpeed: 650, slideReaction: 0.15, pressTime: 0.4, pressGap: 48 } as const`
  - `export class Rival extends Mechanic { readonly body: RigidBody; readonly act: RivalAct; facing: number; anim: 'idle' | 'run' | 'jump' | 'slide'; constructor(def, world: PhysicsWorld) }` — a mover body (circle, surface `'rival'`, restitution 0.5, clear 62). Patrol: scooter motion, phase reset in `reset()`. Press: `touch(ball)` sets a target `step` units toward the ball, never nearer than `pressGap`, reached over `pressTime`. Contact emits `tackle` once per kick.

- [ ] **Step 1: Failing tests**

```ts
it('a standing rival never moves', () => { /* 5 s of move() with a live ball rolling past */ });
it('a patrol is at its far point after length/speed seconds, and reset() starts it over', () => {});
it('press moves step units toward the ball after pressTime', () => {});
it('press never ends closer than pressGap to the ball', () => { /* ball 30 units away, step 100: final distance === 48 */ });
it('a jumper jumps for an airborne ball in range and lands again', () => { /* z 40 at 150 units → clear 96; after 0.4 s → 62; ground ball → no jump */ });
it('a slider lunges at a close ground ball only', () => { /* pass at 80 units → moves ≤ 60 after 0.15 s; pass at 150 → no move */ });
it('a lob flies over a standing rival, a ground shot does not', () => {
  const def = { id: 'r', name: 'r', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [{ type: 'rival', ...m(0, 6) }], stars: [1, 1] as const, tier: 1 as const };
  expect(fireShot(def, 0, -90, 0.7)).toBeNull();
  // A soft lob clears the 62-high rival and drops under the 64-high bar; a hard one sails over the bar.
  expect([0.05, 0.1, 0.15, 0.2, 0.3].some((p) => fireShot(def, 0, -90, p, 0, { air: true, bend: 0 }) !== null)).toBe(true);
});
```

- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Commit** `feat(kora): defenders who stand, patrol, press, jump and slide`

### Task 11: Teammates, runners and the starter

**Files:**
- Create: `src/mechanics/Mate.ts`, `src/mechanics/Mate.test.ts`
- Modify: `src/levels/LevelDefinition.ts` (adds the mate def and `starterRun?: { x: number; y: number; speed: number }` on `LevelDefinition`), `src/levels/Level.ts` (`readonly mates: Mate[]`; for defs with a `tier`, mate 0 is the starter at `ballStart` moved `MATE.feet` away from the goal, with `run: def.starterRun`; def mates follow from index 1; defs without a tier get no mates)

**Interfaces:**
- Produces:
  - `MechanicDef` adds `{ type: 'mate'; x: number; y: number; run?: { x: number; y: number; speed: number } }`
  - `export const MATE = { radius: 22, control: 44, maxSpeed: 1100, maxHeight: 70, feet: 26 } as const`
  - `export class Mate extends Mechanic { readonly index: number; x: number; y: number; enabled: boolean; running: boolean; constructor(def, index: number, goal: Goal); canControl(bx: number, by: number, z: number, speed: number): boolean; feetSpot(): Point }`
  - No physics body. `after()`: when `enabled && canControl(...)`, the ball stops at `feetSpot()` (velocity, `z`, `vz`, `bend` zeroed) and the sink gets `{ kind: 'control', x, y, strength: speed / MATE.maxSpeed, ref: index }`. When enabled and the ball is within `control` and `maxHeight` but faster than `maxSpeed`, it rolls on and the sink gets `{ kind: 'hot', … }` once per kick. `move()`: a runner starts the first time `live` is true and runs to his target at his speed, then stops. `reset()`: back to the def spot, not running, `enabled = false`.

- [ ] **Step 1: Failing tests**

```ts
it('controls a ball within 44 units, under 70 high, under 1100 fast', () => { expect(mate.canControl(mate.x + 43, mate.y, 60, 1000)).toBe(true); });
it.each([[45, 0, 500], [0, 71, 500], [0, 0, 1101]])('does not control at offset %i, height %i, speed %i', (d, z, v) => expect(mate.canControl(mate.x + d, mate.y, z, v)).toBe(false));
it('a disabled mate never controls', () => {});
it('a controlled ball stops at his feet and says who has it', () => { /* after(): ball at feetSpot, speed 0; sink got control with ref === index */ });
it('a runner waits for the kick, runs at his speed and stops at his target', () => {});
it('a chance gets a starter behind the ball; a duel street gets no mates', () => {});
```

- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Commit** `feat(kora): teammates who control the ball, runners and the starter`

### Task 12: One chance, several kicks

**Files:**
- Create: `src/core/Chance.ts`, `src/core/Chance.test.ts`
- Modify: `src/core/Game.ts` (state type adds `'received'`; `launch()` ~line 1427; the flight check ~line 1508; `missShot()` ~line 1807; retry), `src/debug/TestHooks.ts` (`__cg.try(def)` from Task 6 is the test bed)

**Interfaces:**
- Consumes: `Level.mates`, `Mate.enabled`, `MechEvent.ref`, `Level.nextTouch` (Tasks 9, 11).
- Produces:
  - `export interface PassFact { from: number; to: number; air: boolean; distance: number; bounces: number; runner: boolean }`
  - `export class ChanceState { constructor(touches: number); readonly touches: number; touchesLeft: number; kicker: number; readonly passes: PassFact[]; get passOpen(): boolean; kicked(): void; received(fact: PassFact): void; reset(): void }` — `passOpen` is `touchesLeft > 0`.
  - `export function touchesFor(def: LevelDefinition): number` — `def.touches ?? min(5, 1 + number of 'mate' mechanics)`; 1 when `def.tier` is undefined.
  - `LevelDefinition` adds `touches?: number`.
  - Game: every physics step sets `mate.enabled = chance.passOpen && mate.index !== chance.kicker`. A `control` event → state `'received'` for `RECEIVE_HOLD = 0.45` s (camera glides to the receiver), then `level.nextTouch(ball)`, ball reset at the receiver's `feetSpot()`, state `'ready'`. A miss → `chance.reset()` and `level.resetShot()` as today. The analyzer keeps `chance.passes` for the final result (Task 15).

- [ ] **Step 1: Failing tests**

```ts
it('touchesFor counts the mates, honours touches, caps at 5, and is 1 off a chance', () => {});
it('flow: kick, receive, kick, receive, kick', () => {
  const c = new ChanceState(3);
  c.kicked(); expect([c.touchesLeft, c.passOpen]).toEqual([2, true]);
  c.received({ from: 0, to: 1, air: false, distance: 300, bounces: 0, runner: false }); expect(c.kicker).toBe(1);
  c.kicked(); c.received({ from: 1, to: 0, air: true, distance: 500, bounces: 0, runner: false });
  c.kicked(); expect(c.passOpen).toBe(false);
});
it('passOpen is false after the last kick', () => { const c = new ChanceState(1); c.kicked(); expect(c.passOpen).toBe(false); });
it('reset puts everything back', () => {});
```

- [ ] **Step 2: Run, FAIL. Step 3: Implement `Chance.ts` and the Game wiring. Step 4: Run `npm test`, PASS.**
- [ ] **Step 5: Verify** with `__cg.try()` on a def with one mate and touches 2: pass → he controls it → camera glides → shoot → goal. Pass with one touch left: the ball rolls past him and the chance restarts. A miss after a pass restarts from the first spot with the rivals and runners back in place.
- [ ] **Step 6: Commit** `feat(kora): a chance is several kicks: pass, receive, shoot`

### Task 13: Footballers and kits

**Files:**
- Create: `data/clubs.ts`, `src/rendering/PlayerArt.ts`, `src/levels/clubs.test.ts`
- Modify: `src/rendering/MechanicArt.ts` (Mate, Rival, Keeper drawn with `drawFootballer`; Mimi unchanged), `src/levels/LevelDefinition.ts` (`rival?: ClubId`)

**Interfaces:**
- Produces:
  - `export type ClubId = 'kora' | 'derb-lions' | 'souk-stars' | 'medina-united' | 'port-sharks' | 'atlas-city' | 'riverside' | 'corniche' | 'oasis-rovers' | 'north-star' | 'desert-eagles'`
  - `export interface Kit { shirt: string; trim: string; shorts: string; number: string }`
  - `export const CLUBS: Readonly<Record<ClubId, { name: string; kit: Kit }>>`, `export const HOME_KEEPER: Kit` (grey `#9AA0A6`), `export const AWAY_KEEPER: Kit` (pink `#FF5D8F`)
  - Shirts: kora `#FFD21F` (shorts `#1E9E4A`), derb-lions `#D7263D`, souk-stars `#2B59C3`, medina-united `#7B2CBF`, port-sharks `#0FA3A3`, atlas-city `#5BC0EB`, riverside `#111111` (white trim), corniche `#F77F00`, oasis-rovers `#1B4332`, north-star `#14213D`, desert-eagles `#C2A878` (brown `#6F4518` trim).
  - `export type Pose = 'idle' | 'run' | 'call' | 'kick' | 'cheer' | 'dive' | 'jump' | 'slide'`
  - `export function drawFootballer(ctx: CanvasRenderingContext2D, p: { x: number; y: number; facing: number; kit: Kit; pose: Pose; t: number; num?: number }): void` — top-down: shadow, legs (scissor when running), shorts, shirt with trim and number, arms (one up for `call`, both up for `cheer`), head. Radius 22 at scale 1.

- [ ] **Step 1: Failing test:** every rival shirt is at least 120 apart (RGB distance) from the KORA shirt and from the pitch green `#2E8B3A`; both keeper kits are at least 120 apart from every outfield shirt.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify:** a `__cg.try()` def with 3 mates, 4 rivals and a keeper. Screenshot at 375×812 and 1366×768: teams readable at a glance, poses animate, mates with the ball call for it.
- [ ] **Step 6: Commit** `feat(kora): footballers in club kits`

### Task 14: Who can I pass to?

**Files:**
- Create: `src/ball/reach.ts`, `src/ball/reach.test.ts`
- Modify: `src/ball/TrajectoryPreview.ts` (exposes its points), `src/rendering/MechanicArt.ts` (pulsing ring under enabled mates, green when the aim line reaches one), `src/ui/HUD.ts` (touches left as a row of boots), `src/core/Game.ts`

**Interfaces:**
- Produces: `export function reachTarget(path: readonly Point[], targets: readonly Point[], radius: number): number` — the first target any path point comes within `radius` of, else -1.

- [ ] **Step 1: Failing tests:** a straight path through target 1 returns 1; a path ending 50 short returns -1; two targets on the path returns the first one met.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify:** while aiming, the ring under a mate turns green when the dotted line reaches him; the boots row shows touches left; no rings when one touch is left.
- [ ] **Step 6: Commit** `feat(kora): pass affordances: rings, aim highlight, touches row`

### Task 15: Scoring passes, crazy tasks and the star mask

**Files:**
- Modify: `src/scoring/ShotAnalyzer.ts`, `src/scoring/StyleRecognizer.ts`, `src/scoring/Bonus.ts`, `src/scoring/ScoreSystem.ts`, `src/save/SaveManager.ts` (`LevelRecord.mask: number`, parsed with default 0), `src/core/Game.ts` (`scoreGoal()` ~line 1720), `src/levels/LevelDefinition.ts` (`task?: BonusId`)
- Test: extend `src/scoring/Bonus.test.ts`; Create `src/scoring/StyleRecognizer.test.ts`, `src/scoring/ScoreSystem.test.ts`

**Interfaces:**
- Produces:
  - `ShotResult` adds `passes: readonly PassFact[]`, `matesTotal: number` (def mates, starter excluded), `firstKick: boolean`, `overKeeper: boolean` (the ball crossed the keeper's y higher than his `clear`), `rivalTouches: number` (over the whole chance).
  - Style lines: `PASS ×n` (150 each), `LONG BALL` (+400, an air pass of 480 units or more), `THROUGH BALL` (+500), `ONE-TWO` (+600), `TIKI-TAKA` (+800, 3+ passes), `OFF THE DEFENDER` (+600), `LOB THE KEEPER` (+700), `BANK PASS` (+300).
  - `BonusId` adds `'long-ball' | 'through-ball' | 'one-two' | 'every-mate' | 'solo' | 'clean' | 'lob-keeper' | 'off-rival' | 'bank-pass' | 'fire' | 'drum'` with labels PLAY A LONG BALL, FIND THE RUNNER, PLAY A ONE-TWO, USE EVERY TEAMMATE, SOLO GOAL, TOUCH NO DEFENDER, LOB THE KEEPER, OFF A DEFENDER, BANK A PASS, BURN THROUGH, OFF THE DRUM.
  - `export function starMask(total: number, target: number, taskMet: boolean): number` → `1 | (total >= target ? 2 : 0) | (taskMet ? 4 : 0)`; `export const starCount = (mask: number): number`. A level with `task` stores `record.mask |= starMask(...)` and `record.stars = starCount(record.mask)`; a level without `task` keeps today's `starsFor`.

- [ ] **Step 1: Failing tests:** each new label appears with its points for a hand-built `ShotResult`; each new `BonusId` is met and not met by two hand-built results (`one-two`: passes 0→1 then 1→0); `starMask(900, 1000, true) === 5`; `starCount(7) === 3`; merging masks 1 then 6 gives 3 stars.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run `npm test`, PASS.**
- [ ] **Step 5: Commit** `feat(kora): pass labels, crazy tasks and three independent stars`

---

# Phase 3: prove every chance is fair

### Task 16: Headless chance play and search

**Files:**
- Create: `src/levels/chanceSweep.ts`, `src/levels/chanceSweep.test.ts`
- Modify: `src/levels/sweep.ts` (move the per-step loop of `fireShot` into `simulateKick` so both share it), `src/debug/TestHooks.ts` (`__cg.sweepChance(n)` prints routes)

**Interfaces:**
- Consumes: `ChanceState`, `PassFact` (Task 12), `Mate` (11), `BONUS_OBJECTIVES` and `scoreShot` (15).
- Produces:
  - `export interface Leg { angle: number; power: number; kick: Kick }`
  - `export interface KickOutcome { kind: 'goal' | 'pass' | 'fail'; to?: number; spot: Point; result: ShotResult }`
  - `export function simulateKick(level: Level, ball: RigidBody, chance: ChanceState, leg: Leg): KickOutcome` — mutates `level` and `ball`; same rules as Game (goal, control, rest, 9 s cap).
  - `export function playChance(def: LevelDefinition, legs: readonly Leg[]): { goal: boolean; outcomes: KickOutcome[] }` — a fresh `Level` replayed leg by leg; deterministic.
  - `export interface ChanceRoute { legs: Leg[]; score: number; tasks: BonusId[] }`
  - `export function sweepChance(def: LevelDefinition, o?: { stepDeg?: number; powers?: readonly number[]; keepPerMate?: number; maxRoutes?: number }): ChanceRoute[]` — defaults 3°, `[0.35, 0.5, 0.65, 0.8, 1]`, kicks ground/air × bend −1/0/+1, `keepPerMate` 3 (legs to each mate kept spread by angle), `maxRoutes` 60. Depth-first over legs within `touchesFor(def)`, replaying prefixes with `playChance`.

- [ ] **Step 1: Failing tests** on a fixture def (tier 1, ball `m(0,12)`, mate `m(5,8)`, a wall of rivals straight ahead, keeper 160): a known pass leg then a shot leg → `goal` true and kinds `['pass', 'goal']`; `sweepChance` finds a route whose first leg is a pass; with `touches: 1` no route passes; `playChance` twice gives identical outcomes.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS** (and the existing sweep tests).
- [ ] **Step 5: Commit** `feat(kora): headless multi-kick chances and a route search`

### Task 17: Every chance is fair

**Files:** Create `src/levels/chances.validate.test.ts`.

**Interfaces:** Consumes `sweepChance`, `touchesFor`, `LEVELS`.

- [ ] **Step 1: Write the suite** over every level with a `tier` (it starts with the Task 16 fixture until World 1 lands):
  - solvable within its touches;
  - at least 2 distinct routes (different first receiver or different first kick type);
  - its `task` is met by at least one route;
  - the ★★ target (`stars[0]`) is ≤ the best route score and ≥ the 30th-percentile route score;
  - spacing: no two of starter, mates, rivals (start and every press/patrol spot reached in its routes) and the keeper's home closer than 60 units; everything at least 40 units inside the playable outline; every pass spot in every route is at least `RIVAL.pressGap` from every rival;
  - a level whose `guide.move` is `'pass'` cannot be scored by any first-kick ground shot without bend (passing is needed);
  - with `CHANCE_TABLE=1`, print per level: routes, best, p30, p60, and a suggested target (p60 rounded to 100).
- [ ] **Step 2: Run** `npx vitest run src/levels/chances.validate.test.ts` (timeout 600000 per test). PASS on the fixture.
- [ ] **Step 3: Commit** `test(kora): every chance is solvable, has two routes and an honest target`

---

# Phase 4: content and the first ten minutes

### Task 18: Level DSL in metres

**Files:** Create `data/levels/chance.ts`, `src/levels/chanceDsl.test.ts`; Modify `src/levels/LevelDefinition.ts` (`export type MechLook = 'mimi' | 'invader' | 'mower' | 'camera' | 'drum' | 'sprinkler' | 'rebounder' | 'mud' | 'tunnel'`; `MechanicDef` becomes the current union `& { look?: MechLook }`; Task 19 draws the looks).

**Interfaces:**
- Produces:
  - `export interface ChanceSpec { id: string; name: string; hint: string; tier: Tier; ball: Point; target: number; task: BonusId; rival: ClubId; touches?: number; mates?: MechanicDef[]; rivals?: MechanicDef[]; keeper?: { speed: number; standOff?: number } | 'mimi' | null; walls?: WallDef[]; extras?: MechanicDef[]; theme?: Theme; guide?: GuideDef; starterRun?: { to: Point; speed: number }; boss?: boolean }` (all points already through `m()`)
  - `export function chance(s: ChanceSpec): LevelDefinition` — arena, goal and boundary from `pitchOf(tier)`; theme by tier (`stadium`, `stadium`, `night`, `stadium`, `sunset`) unless given; keeper default `{ speed: 160 + 15 × (tier − 1) }`; `'mimi'` → `{ type: 'cat', speed }`; `null` → none; `stars: [target, target]`; `world` = `PITCH[tier].name`; `starterRun { to, speed }` becomes the def's `{ x, y, speed }`, and so does a mate's `run`.
  - `export const mate = (at: Point, run?: { to: Point; speed: number }): MechanicDef`
  - `export const rival = (at: Point, act?: RivalAct, o?: { to?: Point; speed?: number; step?: number; look?: MechLook }): MechanicDef`
  - `export const wallOf = (centre: Point, n: number, act?: RivalAct): MechanicDef[]` — 48 units apart, centred, facing the ball.
  - `export const zone = (type: 'water' | 'ice' | 'grass' | 'sand', x1: number, y1: number, x2: number, y2: number, look?: MechLook): MechanicDef` — corners in metres.

- [ ] **Step 1: Failing tests:** defaults (theme, keeper speed by tier, world name); `wallOf(m(0,9), 3)` gives x 752/800/848; `zone('water', -4, 9, 4, 13)` is 320 × 160 centred on `m(0, 11)`; a spec with 2 mates gives `touchesFor` 3.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Commit** `feat(kora): chance DSL in metres`

### Task 19: Crazy-element looks

**Files:**
- Create: `src/levels/looks.ts`, `src/levels/looks.test.ts`
- Modify: `src/rendering/MechanicArt.ts`, `src/feedback/Feedback.ts` (the `MechLook` type itself comes from Task 18)

**Interfaces:**
- Produces: `export const LOOK_TYPE: Readonly<Record<MechLook, MechanicDef['type']>>` = mimi→rival, invader→rival, mower→scooter, camera→scooter, drum→bumper, sprinkler→spinner, rebounder→tyre, mud→sand, tunnel→pipe; `export function lookDrawer(look: MechLook): ((ctx: CanvasRenderingContext2D, m: Mechanic, t: number) => void) | null` (from MechanicArt).
- R1 draws mimi (running cat, reuse Mimi's art), mower, mud, drum; R2 adds the rest (`lookDrawer` returns null until then, and the test below only covers looks used in `LEVELS`).
- Sounds: drum → the bumper sound one step lower; mimi → `funny Meow`; mower → the scooter horn.

- [ ] **Step 1: Failing tests:** every level mechanic with a `look` has `LOOK_TYPE[look] === def.type`; every look used in `LEVELS` has a non-null `lookDrawer`.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Commit** `feat(kora): crazy-element looks: Mimi on the loose, mower, mud, drums`

### Task 20: World 1, THE HOUMA GROUND

**Files:**
- Create: `data/levels/world1.ts` (`export const WORLD1: readonly LevelDefinition[]`, ids `w1-01` … `w1-12`)
- Modify: `src/levels/LevelDefinition.ts` (`GuideDef.move` adds `'pass'`; `GuideDef` adds `then?: { angle: number; power: number; air: boolean; bend: number }`, the second leg), `src/core/Guide.ts` (`guideShot` returns the leg for the current kicker), `src/rendering/AimArt.ts` (`drawGuidePath` draws that leg), `data/levels/matches.ts` (`LEVEL_LIST` starts with `...WORLD1`; the old list stays behind it until Task 22)

**Interfaces:** Consumes the DSL (18) and looks (19). Produces `WORLD1`.

- [ ] **Step 1: Write the 12 chances** from spec section 5.9, positions, keepers, touches, tasks and rival clubs as listed (1-12 is `boss: true`, vs `medina-united`). Spec task names map to `BonusId`s: ROCKET `rocket`, CLEAN `clean`, CURL IT IN `bend-in`, LOB THE KEEPER `lob-keeper`, BANK PASS `bank-pass`, LONG BALL `long-ball`, AIR SHOT `air-shot`, ONE-TWO `one-two`, OFF THE POST `post`, SOLO GOAL `solo`, USE EVERY TEAMMATE `every-mate`, THROUGH BALL `through-ball`, BURN THROUGH `fire`, OFF THE DRUM `drum`. Guides: 1-1 `straight`, 1-2 `pass` (both legs), 1-3 `bend`, 1-4 `air`. Opponents for 1-1 … 1-11 rotate through derb-lions, souk-stars, port-sharks, corniche.
- [ ] **Step 2: Run** `CHANCE_TABLE=1 npx vitest run src/levels/chances.validate.test.ts`. Expected at first: some fail.
- [ ] **Step 3: Tune** positions and keeper speeds (never the idea) until every World 1 test passes. Set each `target` to the printed suggestion. Fill the guide legs from the first printed route.
- [ ] **Step 4: Play all 12** in the preview at 375×812 and 1366×768. Each chance should take a first-time player 1–4 tries; anything that needs more than 6 in your hands gets easier. Save a screenshot of each to `screenshots/w1/`.
- [ ] **Step 5: Commit** `feat(kora): World 1, THE HOUMA GROUND, 12 chances`

### Task 21: World 2, TOWN GROUND

**Files:** Create `data/levels/world2.ts` (`WORLD2`, ids `w2-01` … `w2-12`); Modify `data/levels/matches.ts`.

- [ ] **Step 1: Write the 12 chances** from spec section 5.10 (2-12 boss vs `derb-lions`). Ability intros ride on the chance: 2-1 `guide: { move: 'fire', boost: 'fire', … }`, 2-5 `magnet`, 2-9 `rubber` (today's `DemoArt` ghost plays them; validation for those three runs `sweepChance` with the boost on the first leg).
- [ ] **Step 2–3: Validate and tune** as in Task 20.
- [ ] **Step 4: Play all 12** at both sizes, checking the follow camera on every one: the pan shows the situation, pointers find off-screen mates, nothing important is hidden under the controls. Screenshots to `screenshots/w2/`.
- [ ] **Step 5: Commit** `feat(kora): World 2, TOWN GROUND, 12 chances`

### Task 22: Retire the walled matches; two worlds; save v3

**Files:**
- Delete: `data/levels/campaign.ts`, the tutorial lessons and matches 2–3 in `data/levels/matches.ts`, `src/levels/bonus.ts`, `src/levels/hints.ts` and their tests (`bonus.validate.test.ts`, `hints.test.ts`, `levels.validate.test.ts`, `stars.test.ts`, `tune.test.ts`)
- Modify: `data/levels/matches.ts` (`LEVELS = markBosses([...WORLD1, ...WORLD2])`), `src/progression/Progression.ts` (`CHAPTERS` → the worlds; star gates removed), `src/progression/Worlds.ts`, `src/save/SaveManager.ts` (+test), `src/progression/Progression.test.ts`, `src/progression/Worlds.test.ts`, `src/core/Game.ts` (callers of bonus/hints), `README.md`

**Interfaces:**
- Produces:
  - `CHAPTERS = [{ title: 'THE HOUMA GROUND', until: 12 }, { title: 'TOWN GROUND', until: 24 }]` (R2 appends three more).
  - `isLevelUnlocked(save, levels, index)`: index 0, or the level before it has a goal or `skipped`, or (`save.veteran` and index ≤ 12).
  - `SAVE_VERSION = 3`. `SaveData` adds `legacy: Record<string, LevelRecord>`, `veteran: boolean`, `taught: { bend: boolean; air: boolean; pass: boolean }`, `daily: { lastDay: string; streak: number }`, `gifts: { lastDay: string; claimed: number }`, `rushBest: number` (from `frenzyBest`). `LevelRecord` adds `skipped: boolean` (`mask` is already there from Task 15).
  - Until Task 25 replaces FRENZY, point `FRENZY_UNLOCK_ID` at `'w1-06'` and keep its tests green.
  - Migration v2 → v3: old `levels` move to `legacy`; `grantedSkins` gains every skin whose `need` ≤ the old star total; `veteran = old goals ≥ 10`; coins, upgrades, skin, club, sound settings kept; `taught` all true when `veteran`.

- [ ] **Step 1: Tag first:** `git tag kora-walled-matches-v1`.
- [ ] **Step 2: Failing tests (SaveManager):** a v2 save with 40 cleared matches, 70 stars, 500 coins, upgrades and skin `tex-flame` parses to v3 with coins 500, the same upgrades and skin, `grantedSkins` containing every skin with `need ≤ 70`, `veteran` true, `levels` empty; a fresh save is v3 with `veteran` false; a v3 save round-trips.
- [ ] **Step 3: Failing tests (Progression):** linear unlock; a skipped level opens the next; a veteran has index 12 open on a fresh career; no gate ever blocks.
- [ ] **Step 4: Run, FAIL. Step 5: Implement and delete. Step 6: `npm test` and `npm run typecheck` PASS.**
- [ ] **Step 7: Commit** `feat(kora)!: the career is now Worlds 1-2; save v3 keeps what players own`

### Task 23: The first ten minutes

**Files:**
- Modify: `src/ui/KickControls.ts` (bend and air buttons shown only when taught; `reveal(kind: 'bend' | 'air')` animates them in with a NEW badge), `src/core/Game.ts`, `src/ui/HUD.ts`, `src/ui/Overlay.ts`
- Delete: `src/ui/GuideCard.ts` and its wiring (the ghost hand, guide path and `DemoArt` stay)
- Create: `src/ui/controlsShown.ts`, `src/ui/controlsShown.test.ts`

**Interfaces:**
- Produces: `export function controlsShown(taught: { bend: boolean; air: boolean }, guide: GuideDef | undefined): { bend: boolean; air: boolean; reveal: 'bend' | 'air' | null }` — a guide with `move: 'bend'` (or `'air'`) shows that control and reveals it when it was not taught yet; the first goal on it sets `taught`.
- `SKIP`: after `SKIP_MISSES = 8` misses on a chance, a SKIP chip; the first skip ever is free, later ones use a rewarded ad (`portal.rewarded`); a skip sets `record.skipped = true` and moves on.
- World complete (boss goal): the trophy card, then a NEW STADIUM card with the next `PITCH[tier].name`, then the next chance with the establishing pan.
- The store and the boosts bar stay hidden until World 1 is complete.

- [ ] **Step 1: Failing tests:** `controlsShown` for a fresh player on 1-1 shows neither; on 1-3 shows bend with `reveal: 'bend'`; after taught, `reveal` null; a guide-less chance shows only what was taught.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify the whole first session** in a fresh profile at 375×812, timing it: first goal within 10 s of the splash ending; 1-2 teaches the pass with no words; bend and air pop in on 1-3 and 1-4; World 1 complete in roughly 6–9 minutes; the stadium reveal leads into 2-1. Repeat at 1366×768.
- [ ] **Step 6: Commit** `feat(kora): no tutorial screen: learn on the pitch, controls appear when taught, SKIP when stuck`

---

# Phase 5: reasons to stay and to come back

### Task 24: Generated chances and a pre-validated pool

**Files:**
- Create: `src/levels/generate.ts`, `src/levels/generate.test.ts`, `src/levels/rushPool.build.test.ts`, `src/levels/rushPool.test.ts`, `data/levels/rushPool.ts` (written by the build test)

**Interfaces:**
- Produces:
  - `export function rng(seed: number): () => number` (mulberry32)
  - `export type Template = 'one-on-one' | 'wall' | 'switch' | 'through' | 'crowded' | 'crazy'`
  - `export function generateChance(seed: number, difficulty: 1 | 2 | 3): LevelDefinition` — tier 1 for difficulty 1, tier 2 for 2–3; rivals 1–2 / 3–4 / 4–6; mates 0–1 / 1–2 / 2–3; keeper 150 / 180 / 210; template, positions, task and rival club all from `rng(seed)`; id `rush-<difficulty>-<seed>`; `target` 0.
  - `export const RUSH_POOL: Readonly<Record<1 | 2 | 3, readonly number[]>>` — 100 seeds per difficulty, each with ≥ 2 routes under a coarse `sweepChance` (stepDeg 4, powers `[0.4, 0.6, 0.8, 1]`).

- [ ] **Step 1: Failing tests:** `generateChance(7, 2)` deep-equals itself on a second call; different seeds give different layouts; every generated chance passes the spacing rules of Task 17; `rushPool.test.ts` re-validates every 10th seed of each difficulty (guards against generator drift).
- [ ] **Step 2: Run, FAIL. Step 3: Implement `generate.ts`.**
- [ ] **Step 4: Build the pool:** `RUSH_POOL=build npx vitest run src/levels/rushPool.build.test.ts` writes `data/levels/rushPool.ts` (the build test is skipped unless `RUSH_POOL=build`).
- [ ] **Step 5: Run** `npm test`, PASS.
- [ ] **Step 6: Commit** `feat(kora): generated chances from a validated pool`

### Task 25: GOAL RUSH replaces FRENZY

**Files:** Create `src/progression/Rush.ts`, `src/progression/Rush.test.ts`; Delete `src/progression/Frenzy.ts`, `Frenzy.test.ts`; Modify `src/core/Game.ts` (frenzy wiring → rush), `src/ui/Overlay.ts`, `src/ui/HUD.ts`.

**Interfaces:**
- Produces:
  - `export const RUSH = { lives: 3, coinPerGoal: 2, bonusEvery: 5, bonusCoins: 10, unlockId: 'w1-06' } as const`
  - `export const rushDifficulty = (goals: number): 1 | 2 | 3` — under 5 → 1, under 15 → 2, else 3
  - `export interface RushRun { seed: number; lives: number; goals: number; coins: number; continued: boolean; over: boolean }`
  - `export const newRushRun = (seed: number): RushRun`, `export function rushGoal(r: RushRun): RushRun`, `export function rushMiss(r: RushRun): RushRun`, `export function rushContinue(r: RushRun): RushRun` (once per run: 1 life, `continued` true), `export function rushSeed(r: RushRun): number` (picks from `RUSH_POOL[rushDifficulty(r.goals)]` with `rng(r.seed + r.goals)`)
  - Each rush chance allows 1 try; a miss costs a life. Out of lives: the result card with best run and a rewarded "+1 LIFE" (once).

- [ ] **Step 1: Failing tests:** 3 misses end a run; continue works once only; coins 2 per goal plus 10 on goals 5, 10, 15; difficulty table; `rushSeed` is deterministic and always from the pool.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify** a full run in the preview (unlocks after 1-6, best run saved, continue ad shows the SDK test overlay).
- [ ] **Step 6: Commit** `feat(kora): GOAL RUSH, endless chances with three lives`

### Task 26: MATCHDAY, the daily match

**Files:** Create `src/progression/Daily.ts`, `src/progression/Daily.test.ts`; Modify `src/core/Game.ts`, `src/ui/Overlay.ts`.

**Interfaces:**
- Produces:
  - `export const dayKey = (now: Date): string` — UTC `YYYY-MM-DD`
  - `export function matchdayFor(day: string): { seeds: [number, number, number]; club: ClubId }` — hashed from the day, seeds from `RUSH_POOL[2]`
  - `export const MATCHDAY = { tries: 2, winGoals: 2, winCoins: 60, perStreak: 10, maxCoins: 150, loseCoins: 15 } as const`
  - `export function settleMatchday(state: { lastDay: string; streak: number }, day: string, goals: number): { state: { lastDay: string; streak: number }; coins: number; won: boolean }` — same day again: 0 coins, state unchanged; the day after `lastDay`: streak + 1; any other day: streak 1. Coins: win `min(maxCoins, winCoins + perStreak × (streak − 1))`, loss `loseCoins`.
  - Flow: 3 chances, 2 tries each, a scoreboard (KORA FC vs the club), the result card with coins, streak, x2 COINS rewarded on a win, and "TOMORROW: <club of matchdayFor(next day)>".

- [ ] **Step 1: Failing tests:** replay on the same day pays 0; consecutive days grow the streak; a gap resets it to 1; coins cap at 150; `matchdayFor` is the same for the same day and differs across a week; `dayKey` is UTC.
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify** by faking the date (`__cg.today('2026-12-01')` hook): play, replay, next day, skip a day.
- [ ] **Step 6: Commit** `feat(kora): MATCHDAY, a daily match with a streak`

### Task 27: Gift calendar and the KORA GOLD ball

**Files:** Create `src/progression/Gifts.ts`, `src/progression/Gifts.test.ts`, `src/assets/balls/tex-gold.webp`; Modify `src/ball/Skins.ts` (`'gold'` texture, gift-only), `src/ui/Overlay.ts`, `src/core/Game.ts`.

**Interfaces:**
- Produces:
  - `export type Gift = { coins: number } | { boost: Boost; count: number } | { allBoosts: 1 } | { skin: string }`
  - `export const GIFTS: readonly Gift[]` = 25 coins, 40 coins, 1 magnet, 60 coins, one of each boost, 80 coins, skin `gold`
  - `export function giftToday(state: { lastDay: string; claimed: number }, day: string): Gift | null` — null when already claimed today; index `claimed % 7`; after the first week the skin slot pays 150 coins
  - `export function claimGift(state, day): { lastDay: string; claimed: number }`, `export function giftTomorrow(state, day): Gift`
  - The card shows on the first menu of the day, and after the first goal of the day for players who never see the menu; it always shows tomorrow's gift.

- [ ] **Step 1: Make the texture:** `ffmpeg -i src/assets/balls/tex-star.webp -vf "hue=h=45:s=1.6,eq=brightness=0.06" src/assets/balls/tex-gold.webp`, then look at it on a ball in the balls screen.
- [ ] **Step 2: Failing tests:** a week of claims gives the seven gifts in order; claiming twice in a day does nothing; missing days does not reset; week two gives 150 coins instead of the skin.
- [ ] **Step 3: Run, FAIL. Step 4: Implement. Step 5: Run, PASS.**
- [ ] **Step 6: Commit** `feat(kora): a daily gift calendar ending in the KORA GOLD ball`

### Task 28: A simpler menu and gentler ads

**Files:** Modify `src/ui/Overlay.ts`, `src/progression/League.ts` (`export const LEAGUE_ENABLED = false`), `src/portal/Portal.ts` (+ `src/portal/Portal.test.ts` or a new `src/portal/midroll.test.ts`), `src/core/Game.ts`.

**Interfaces:**
- Produces: `export function midrollAllowed(now: number, sessionStart: number, lastAd: number): boolean` — false before 180 000 ms of session, false within `MIDROLL_COOLDOWN` of the last ad.
- Menu: four cards: PLAY (the career map), GOAL RUSH (locked until `w1-06` with a lock label), MATCHDAY (with the streak), STORE (balls inside). The club bar stays. STREET LEAGUE hidden.
- Every end screen (world complete, rush over, matchday result) shows one "next" line: stars to the next ball, or chances to the next stadium, or tomorrow's gift.

- [ ] **Step 1: Failing tests** for `midrollAllowed` (before 3 min, inside cooldown, allowed).
- [ ] **Step 2: Run, FAIL. Step 3: Implement. Step 4: Run, PASS.**
- [ ] **Step 5: Verify** the menu at 375×812 and 1366×768 (no overlaps, four cards readable, Arabic too).
- [ ] **Step 6: Commit** `feat(kora): four-card menu, no ads in the first three minutes`

---

# Phase 6: release R1

### Task 29: Device matrix, performance, Arabic

**Files:** Create `src/core/i18n.coverage.test.ts`; Modify `src/core/i18n.ts`, `README.md`.

- [ ] **Step 1: Failing test:** every `BONUS_OBJECTIVES` label, every new style label, every `CLUBS` name, every `PITCH` name and every level `name` and `hint` has an Arabic entry in the table in `src/core/i18n.ts`.
- [ ] **Step 2: Run, FAIL. Step 3: Add the Arabic. Step 4: Run, PASS.**
- [ ] **Step 5: Device matrix** in the CrazyGames dev build: 375×812, 812×375, 768×1024, 1366×768, 1920×1080. In each: the first session to 1-6, one GOAL RUSH run, one MATCHDAY, a rotate mid-chance. Check: no HUD over the pitch, pointers right, pull power the same before and after rotating, the debug overlay (F3) holds 60 fps on tier 2.
- [ ] **Step 6: Budget check:** network panel from a cleared profile: ≤ 1.5 MB before the first `gameplayStart`; `loadingStop` under 1.5 s on the "Fast 4G" throttle.
- [ ] **Step 7: README:** replace the "One game, built match by match" and campaign sections with the MATCHDAY design in short (link the spec).
- [ ] **Step 8: Commit** `chore(kora): Arabic for MATCHDAY, device matrix pass, README`

### Task 30: Ship R1

- [ ] **Step 1:** `package.json` version `2.0.0`; `npm test`, `npm run typecheck`, `npm run build:crazygames`; zip as in Task 4.
- [ ] **Step 2:** Add the R1 row to `docs/releases.md`.
- [ ] **Step 3: Commit** `chore(kora): R1 MATCHDAY, v2.0.0`. The owner uploads the zip.
- [ ] **Step 4: After 7 full days**, fill the R0 and R1 rows from the dashboard and compare with the targets in spec section 1. If desktop ≥ 9 and mobile < 9, the next work is the mobile funnel, not Phase 7.

---

# Phase 7: R2, the big stadiums

Each task repeats the Task 20 pattern (write from the spec, validate, tune, play, screenshots, commit) and adds what is new.

### Task 31: Tier 3 and World 3, CITY STADIUM

- [ ] Night floodlight pass in `StadiumArt` (light pools on the pitch, player shadows in four directions).
- [ ] Looks `invader`, `camera`, `sprinkler`, `rebounder` in `MechanicArt` with sounds.
- [ ] `data/levels/world3.ts` (12 chances, ideas in spec 5.11; boss vs `atlas-city`); `CHAPTERS` + `{ title: 'CITY STADIUM', until: 36 }`.
- [ ] Commit `feat(kora): World 3, CITY STADIUM`

### Task 32: Tier 4 and World 4, NATIONAL ARENA

- [ ] Weather in `StadiumArt`/particles: rain over puddles, snow over ice, wind streaks over fans; a roofed bowl.
- [ ] `data/levels/world4.ts` (boss vs `north-star`); `CHAPTERS` + `{ title: 'NATIONAL ARENA', until: 48 }`.
- [ ] Commit `feat(kora): World 4, NATIONAL ARENA`

### Task 33: Tier 5 and World 5, WORLD FINAL

- [ ] Gold bowl, fireworks on goals, the `tunnel` look.
- [ ] `data/levels/world5.ts` (boss THE FINAL vs `desert-eagles`, ends with fireworks and a gold-ball award if not owned, else 300 coins); `CHAPTERS` + `{ title: 'WORLD FINAL', until: 60 }`.
- [ ] Commit `feat(kora): World 5, WORLD FINAL`

### Task 34: Ship R2

- [ ] Version `2.1.0`, full test run, Task 29's matrix on tiers 3–5, build, zip, `docs/releases.md` row. Commit `chore(kora): R2 big stadiums, v2.1.0`.
