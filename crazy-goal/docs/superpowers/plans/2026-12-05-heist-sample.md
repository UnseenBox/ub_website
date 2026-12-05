# Heist sample level: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One playable City Museum level in the heist style, with a guard who can spot the loot and a blinking laser,
to show the owner before the rest of the game is redrawn.

**Architecture:** Two new pieces of play (a sight cone on guards, a laser mechanic) go into the shared physics and
mechanics code, so the level checker proves them like everything else. The heist look is switched on by a new venue,
`museum`: every drawing function that has a heist version checks `isHeist(level.def)`, and every football level draws
exactly as before.

**Tech Stack:** TypeScript, Canvas 2D, vitest, the existing level checker (`describeChance`) and screenshot tools.

**Spec:** `crazy-goal/docs/superpowers/specs/2026-12-05-heist-design.md` (step 1 of "How it will be built").

## Global Constraints

- Work in `D:/UnseenBox/.claude/worktrees/kora-matchday/crazy-goal`, branch `heist`. Do not push, merge or publish.
- Every football level draws and plays as before: `npm test` and `npm run typecheck` stay green after each task.
- The level checker is never loosened; the sample level must pass `describeChance` as written today.
- Heist art is drawn in code only: no `<img>`, no picture files.
- Every new word a player sees gets an Arabic entry in `AR` (`src/core/i18n.ts`).
- No violence: guards chase and block, nobody is hurt.
- Commit after each task; messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Level sweeps (`npx vitest run --mode levels <file>`) run in the background to a log file.

## Review Focus

1. **A lob over a guard.** Loot higher than `RIVAL.clear` is not seen: the lofted shot gets a stealth use.
2. **A turning guard.** The cone follows the guard's facing as he patrols and turns at each end.
3. **A laser switching on over the loot.** It waits until the loot is clear: the loot is never trapped inside a beam.
4. **Sweeps repeat exactly.** The laser's clock starts at zero on every reset, so the same kicks give the same result.
5. **Retry clears the alarm.** Resetting a chance puts every alerted guard back to his own behaviour.

---

### Task 1: Guards who can see

**Files:**
- Modify: `src/mechanics/Rival.ts`, `src/mechanics/Mechanic.ts`, `src/levels/LevelDefinition.ts`,
  `data/levels/chance.ts`, `src/core/Chance.ts` (`chanceFacts`), `src/scoring/ShotAnalyzer.ts`,
  `src/scoring/Bonus.ts`, `src/core/i18n.ts`
- Test: `src/mechanics/Rival.test.ts`, `src/scoring/Bonus.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // LevelDefinition rival variant, and the rival() helper's options
  sight?: { range: number; spread: number }   // world units; half-angle in radians
  // Rival
  readonly sight: { range: number; spread: number } | null;
  alerted: boolean;
  /** True when the ball is inside his lit cone and not above his reach (z <= RIVAL.clear). */
  sees(ball: { x: number; y: number; z: number }): boolean;
  // MechEventKind gains 'spotted'; ShotResult gains `spotted: boolean`
  // BonusId gains 'unseen': { label: 'STAY UNSEEN', kick: 'ground', met: (r) => !r.spotted }
  ```

- [ ] **Step 1: Failing tests** in `Rival.test.ts`:
  - `a guard with sight spots a live ball inside his cone, once` (event `spotted` emitted once, `alerted` true)
  - `a ball behind him, beyond his range or above his reach is not seen`
  - `the cone turns with him while he patrols`
  - `an alerted guard rushes the ball on the next kick, like a presser`
  - `reset clears the alarm`
  In `Bonus.test.ts`: `met('unseen', { spotted: false })` is true, `{ spotted: true }` false.
- [ ] **Step 2:** `npx vitest run src/mechanics/Rival.test.ts src/scoring/Bonus.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `sees` uses the guard's `facing`; `move()` checks it while `live` and emits `spotted`
  once. Behaviour uses an `acting` value (`alerted ? 'press' : act`) wherever `act` chooses what he does. `reset()`
  clears `alerted`. `chanceFacts` sets `spotted` from any alerted rival on the level. Arabic for `STAY UNSEEN`:
  `ابقَ دون أن تُرى`.
- [ ] **Step 4:** the two test files, then `npm test` and `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(heist): guards who can see the loot, and the UNSEEN task`.

### Task 2: The blinking laser

**Files:**
- Create: `src/mechanics/Laser.ts`, `src/mechanics/Laser.test.ts`
- Modify: `src/levels/LevelDefinition.ts`, `src/levels/Level.ts` (the mechanic factory), the physics `Surface`
  type (add `'laser'`), `src/audio/SoundLibrary.ts` (a `laser` bounce: the `metal` sound, quieter)

**Interfaces:**
- Produces:
  ```ts
  // MechanicDef
  | { type: 'laser'; x1: number; y1: number; x2: number; y2: number; on?: number; off?: number; phase?: number }
  // Laser (defaults: on 1.2 s, off 1.0 s, phase 0)
  lit: boolean;     // the beam is solid now
  warn: boolean;    // the last 0.25 s before it lights
  ```

- [ ] **Step 1: Failing tests** in `Laser.test.ts`:
  - `a lit beam bounces the ball like a wall`
  - `an unlit beam lets it through`
  - `it keeps its rhythm, and warns before it lights`
  - `it does not light while the ball is inside the beam`
  - `reset starts its clock again, so the same kicks give the same result`
- [ ] **Step 2:** `npx vitest run src/mechanics/Laser.test.ts` → FAIL.
- [ ] **Step 3: Implement** a thin static box between the two points (built like `Glass`), switched on and off by
  its `layer` (as `Bell` does with its shutter), its clock advanced in `move()`, which runs whether or not the
  ball is live.
- [ ] **Step 4:** the test file, `npm test`, `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(heist): a laser that blinks on and off`.

### Task 3: The museum look

**Files:**
- Create: `src/rendering/HeistArt.ts` (and `HeistArt.test.ts` for the pure helpers)
- Modify: `src/levels/LevelDefinition.ts` (`Venue` gains `'museum'`), `src/rendering/VenueArt.ts`,
  `src/rendering/PitchArt.ts`, `src/rendering/GoalArt.ts` call sites in `Renderer.ts`, `src/rendering/PlayerArt.ts`,
  `src/rendering/playerLooks.ts`, `src/rendering/MechanicArt.ts`, `src/rendering/BallArt.ts` call site

**Interfaces:**
- Produces:
  ```ts
  export const isHeist: (def: LevelDefinition) => boolean;          // venueOf(def) === 'museum'
  // Footballer gains: outfit?: 'crew' | 'guard'
  export function paintMuseum(ctx, view: ViewRect, level: Level): void;     // walls, columns, cases, paintings
  export function paintMarble(ctx, level: Level): void;                     // the floor, no football markings
  export function drawVault(ctx, goal: Goal, flash: number, time: number): void;
  export function drawRobot(ctx, keeper: Keeper, time: number): void;
  export function drawLoot(ctx, x: number, y: number, r: number, time: number): void;   // the diamond
  export function drawCone(ctx, rival: Rival, time: number): void;          // yellow, red once alerted
  export function drawAlarm(ctx, rival: Rival, time: number): void;         // the red "!" over him
  export function drawLaser(ctx, laser: Laser, time: number): void;         // emitters, beam, warning flicker
  ```

- [ ] **Step 1: Failing tests** in `HeistArt.test.ts`: `isHeist` is true only for the museum venue;
  `surfaceOf('museum')` is `'marble'`; the cone's points follow the guard's facing (a pure `conePoints(rival)`).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement** the drawing. Crew: striped top, red beanie, black eye mask. Guards: navy uniform, cap,
  a flashlight in hand. The robot replaces the keeper; the vault replaces the net and the goal frame; the diamond
  replaces the ball (sparkle, glow, its trail tinted cyan). A spotted guard: the cone turns red, the "!" pops, a
  red flash at the screen edge, and the `whistle` sound plays as the siren for now. Football levels take none of
  these branches.
- [ ] **Step 4:** `npm test`, `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(heist): the museum look`.

### Task 4: The sample level

**Files:**
- Create: `data/levels/heistSample.ts`, `src/levels/heistSample.validate.test.ts`
- Modify: `data/levels/chance.ts` (`ChanceSpec` gains `venue?: Venue`), `src/main.ts` (development only:
  `?sample=heist` loads it), `src/core/i18n.ts` (its name and hint)

**Interfaces:**
- Produces: `export const HEIST_SAMPLE: LevelDefinition` — City Museum, tier 3, one patrolling guard with sight, a
  laser across the middle, two crew members (one runner), two more guards, the robot, task `unseen`.

- [ ] **Step 1:** write the level and `heistSample.validate.test.ts` (`describeChance(HEIST_SAMPLE)`).
- [ ] **Step 2:** in the background, `npx vitest run --mode levels src/levels/heistSample.validate.test.ts`;
  move players or the target as the failures say until it passes. Never change the checker.
- [ ] **Step 3:** `node tools/shots/build.mjs`, then screenshots at 390x844, 844x390 and 1366x768 of the level
  waiting, mid-flight with a guard spotting the loot, and the vault moment. Look at each one.
- [ ] **Step 4:** `npm test`, `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(heist): the City Museum sample level`, and send the owner the screenshots.
