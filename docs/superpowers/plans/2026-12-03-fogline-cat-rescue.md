# Fogline: Save the Cats — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Fogline into a cat-rescue campaign: an opening cutscene, cages and Snatcher carriers in every battle, seven cat soldiers recruited from gold cages, a gun truck, Juniper's story across all five acts, with placeholder art under final texture keys.

**Architecture:** Rescue rules are pure functions (`systems/rescueRules.ts`) tested in Vitest; a battle system (`systems/CatRescue.ts`) owns cages and running cats the way `FieldObjects` owns crates, using `Shootables` for the locks. The Snatcher is an enemy with a new `carry` special driven from `entities/tricks.ts`. Story text lives in mission data; cutscenes are data-driven picture sequences played by one `IntroScene`.

**Tech Stack:** Phaser 3.90, TypeScript, Vite 8, Vitest 5. Commands run in `D:\ub-fogline\fogline`.

**Spec:** `D:\ub-fogline\docs\superpowers\specs\2026-12-03-fogline-cat-rescue-design.md`

## Global Constraints

- Name stays **Fogline**. No new acts or missions; the 45 mission ids, recruit ids (`dot`, `mara`, `brick`, `kestrel`, `rook`, `vesna`) and save key `fogline.profile.v2` do not change.
- Cats are never hurt: cats are not `Shootable`; nothing damages them.
- No code-drawn cats in the finished game: every cat, cage, Snatcher, truck and cutscene picture is a texture key listed in `src/data/catArt.ts`; placeholders are generated only for keys whose picture file is missing.
- Picture files go in `src/assets/cats/<key>.webp`; a picture dropped there replaces its placeholder with no code change.
- No text tutorials. Story is told by the cutscenes and radio lines. Radio lines ≤ 70 characters.
- No "lab"/"laboratory" in any player-facing text or place name.
- No gun lent by a mission; shooting, aim, guns, upgrades and monster fighting rules unchanged.
- Events carry no personal data; new event names exactly: `intro_start`, `intro_skip` (`at`), `intro_end`, `cage_open`, `cats_home`, `carrier_escape`, `recruit_join`; `mission_end` gains `cats`, `taken`.
- CrazyGames first load: cutscene frames and a1m1 pictures eager; all other cat pictures deferred through `game/lateAssets.ts`.
- **Do not commit.** The user commits, pushes and deploys only on request. Each task ends with tsc and tests green instead of a commit.
- Verification commands: `npx tsc --noEmit` (no output) and `npx vitest run` (all pass).

## Review Focus

1. A Snatcher carrying a cage is shot dead → the cage drops where it died and its lock can be shot; a cage being carried cannot be opened. (Task 2 test `carried cage cannot be opened`, Task 5 test `dropped cage keeps its cats`.)
2. The battle ends while freed cats are still running → on a win they all count as home; on a loss the ones already freed still count. (Task 2 test `cats still running when the battle ends`.)
3. A Snatcher escapes in an act's last battle → its cats are owed to the next act's first battle; after a5m8 they are credited in the ending. (Task 3 test `owed cats roll into the next act`.)
4. An old save already past a recruit's gold-cage mission keeps that recruit, gets cat credit for won missions and sees the intro once. (Task 3 test `migrates a save from before the cats`.)
5. Replays, Veteran, Fog Surge and Last Stand do not push Meridian's counter below zero or count a mission's cats twice. (Task 3 test `meridian counts each mission's best once`.)

---

### Task 1: Cat art keys, placeholders and the art list

**Files:**
- Create: `src/data/catArt.ts`, `src/rendering/CatPlaceholders.ts`, `src/data/catArt.test.ts`, `docs/CAT_ART_LIST.md`, `src/assets/cats/.gitkeep`
- Modify: `src/game/BootScene.ts` (load present pictures, then fill placeholders)

**Interfaces:**
- Produces: `interface CatArt { key: string; w: number; h: number; pivot: [number, number]; eager: boolean; group: 'intro' | 'beat' | 'field' | 'soldier' | 'portrait' | 'monster' | 'vehicle' | 'menu'; look: string }`, `CAT_ART: CatArt[]`, `catArt(key: string): CatArt`, `makeCatPlaceholders(textures: Phaser.Textures.TextureManager): void`, `CAT_PICTURES: Record<string, string>` (key → url from `import.meta.glob('../assets/cats/*.webp', { eager: true, query: '?url', import: 'default' })`).
- Keys (exact): intro `intro_1`..`intro_6` (1280×720); beats `beat_bell`, `beat_collar`, `beat_empty_cage`, `beat_meow`, `beat_reunion_1`, `beat_reunion_2`, `beat_reunion_3` (1280×720); field `cage_closed`, `cage_open`, `cage_gold`, `cage_carried` (256×256, pivot [0.5,1]), `cat_run_a`..`cat_run_d` (128×96, 4 coat colours, pivot [0.5,1]), `cat_hide` (128×96); soldiers `soldier_dot`, `soldier_mara`, `soldier_brick`, `soldier_kestrel`, `soldier_rook`, `soldier_vesna`, `soldier_diesel` (256×320, pivot [0.5,1]); portraits `portrait_<same ids>` and `portrait_juniper` (256×256); monster `snatcher` (puppet atlas, see Task 5); vehicles `gun_truck` (640×320, pivot [0.5,1]), `view_truck_turret` (1280×720); menu `menu_bg_cats` (1280×720); HUD `icon_cat` (64×64).

- [ ] **Step 1: Write the failing test** `catArt.test.ts`: `every key is unique`; `every key has positive size and a look line ≥ 20 chars`; `intro_1..intro_6 and the a1m1 field keys are eager, the rest are not`; `docs/CAT_ART_LIST.md names every key` (read the file with `fs`, assert each `key` appears).
- [ ] **Step 2: Run** `npx vitest run src/data/catArt.test.ts` — expect FAIL (module missing).
- [ ] **Step 3: Implement** `catArt.ts` with the keys above and a one-line `look` for each (style: painted, moody dusk light, warm rim light on cats, grey-green fog; matching the gun and monster pictures). Write `CAT_ART_LIST.md`: intro paragraph on style, then one table per group with key, size, pivot, transparent background yes/no, look. Implement `makeCatPlaceholders`: for each key with no texture, a canvas of the given size with a flat dark silhouette (cat: rounded body, two ear triangles, tail) or a labelled grey card for frames, plus the key printed small in a corner.
- [ ] **Step 4: Wire BootScene:** queue `this.load.image(key, url)` for each eager entry present in `CAT_PICTURES`; defer the rest via `deferImages`; call `makeCatPlaceholders` after load and again in the late-assets `then` (placeholders only fill missing keys, so a late picture never gets overwritten: if a placeholder exists when the real picture arrives, remove it first — extend `fromNetwork` in `lateAssets.ts` to `textures.remove(key)` when the existing texture has `customData.placeholder === true`).
- [ ] **Step 5: Run** `npx tsc --noEmit` and `npx vitest run` — all pass.

### Task 2: Pure rescue rules

**Files:**
- Create: `src/systems/rescueRules.ts`, `src/systems/rescueRules.test.ts`

**Interfaces:**
- Produces:
  - Constants: `LOCK_HITS = 3`, `CAT_SPEED = 3.6` (m/s), `HIDE_RADIUS = 5` (m), `HOME_Z = FIELD.attackZ + 1`, `SUPPLIES_PER_CAT = 2`.
  - `type CageState = 'waiting' | 'carried' | 'open'`; `interface Cage { id: number; x: number; z: number; cats: number; gold: RecruitId | null; state: CageState; hits: number }`.
  - `hitLock(c: Cage): { cage: Cage; opened: boolean }` — no effect unless `state === 'waiting'`.
  - `interface RunningCat { x: number; z: number; hiding: boolean; home: boolean }`.
  - `stepCat(cat: RunningCat, dt: number, threats: { x: number; z: number }[]): RunningCat` — hides while any threat is within `HIDE_RADIUS` and not behind it (threat.z ≤ cat.z + 1); otherwise moves toward `(x → 0, z → HOME_Z)` at `CAT_SPEED`; `home` when `z ≤ HOME_Z`.
  - `settleCats(cats: RunningCat[], won: boolean): number` — cats counted home at the end: all freed cats (running, hiding or home) whether won or lost.
  - `rescueSupplies(cats: number): number`.

- [ ] **Step 1: Write failing tests:** `a lock opens on the third hit` (hits 1,2 → not opened; 3 → opened, state 'open'); `carried cage cannot be opened` (state 'carried' → hits unchanged, opened false); `an open cage ignores more hits`; `a cat runs home in about (z - HOME_Z)/3.6 s` (start z 20 → home after stepping 0.1 s × ceil((20-5.3)/0.36)); `a cat hides while a monster is near and runs on once it is gone`; `a monster behind the cat does not scare it` (threat z = cat.z + 3); `cats still running when the battle ends` (`settleCats` of 3 cats with 1 home → 3, for won and for lost); `rescueSupplies(5) === 10`.
- [ ] **Step 2: Run** `npx vitest run src/systems/rescueRules.test.ts` — FAIL.
- [ ] **Step 3: Implement** the functions above (pure, return new objects).
- [ ] **Step 4: Run** — PASS; `npx tsc --noEmit` clean.

### Task 3: Save, migration and campaign rules for cats

**Files:**
- Modify: `src/systems/Profile.ts` (fields, default, parse/migration), `src/systems/Campaign.ts` (rules)
- Test: `src/systems/campaign.test.ts` (new `describe('cats')`)

**Interfaces:**
- Consumes: `MissionDef.waves[].cages` (Task 4) via `catsInMission(m: MissionDef): number`.
- Produces on `ProfileData`: `cats: { best: Record<string, number>; total: number; owed: Record<number, number> }` (best = most cats home in one run of that campaign mission; total = all cats ever home, for the "cats saved" line; owed keyed by act), `introSeen: boolean`, `beats: string[]`.
- Produces in `Campaign.ts`:
  - `TOTAL_CATS: number` = sum of `catsInMission` over campaign missions.
  - `meridianHeld(p: ProfileData): number` = `max(0, TOTAL_CATS - Σ best)`.
  - `recordCats(p, m: MissionDef, home: number, taken: number): ProfileData` — campaign missions only update `best` (max) and owed; every mode adds to `total`; taken cats add to `owed[m.act]` for campaign missions only.
  - `owedCage(p, m): number` — cats owed to this battle: `owed[m.act]` for a campaign mission that is not the act's boss; if `m` is the first mission of act a+1, also `owed[a]`. `takeOwed(p, m): ProfileData` clears what `owedCage` returned.
  - `finaleOwed(p): number` — owed in act 5 after a5m8 is won (credited in the ending).

- [ ] **Step 1: Write failing tests:** `a fresh profile has no cats and has not seen the intro`; `meridian counts each mission's best once` (record a1m1 home 5 twice → `best.a1m1 === 5`, held = TOTAL−5; surge/veteran records leave `best` alone; held never below 0); `taken cats are owed to the same act`; `owed cats roll into the next act` (taken in a1m9 → `owedCage(p, a2m1)` returns them); `migrates a save from before the cats` (v2 JSON without `cats`/`introSeen`, with a1m1–a1m6 won and recruits ['dot'] → best credited with `catsInMission` for each won mission, `introSeen` false, recruits kept, `beats` contains the beats of acts already passed so they don't replay).
- [ ] **Step 2: Run** `npx vitest run src/systems/campaign.test.ts` — FAIL.
- [ ] **Step 3: Implement** the fields (default `{ best: {}, total: 0, owed: {} }`, `introSeen: false`, `beats: []`), the parse-time migration, and the rules.
- [ ] **Step 4: Run** all tests — PASS.

### Task 4: Cages and gold cages in the mission data

**Files:**
- Modify: `src/data/waves.ts` (`WaveDef`), `src/data/missions.ts` (all 45 missions; `Objective` gets `rescue`), `src/systems/Campaign.ts` (generated modes get cages)
- Test: `src/systems/campaign.test.ts` (`describe('cages in the data')`)

**Interfaces:**
- Produces: `interface CageDef { at: number; x: number; z: number; cats: number; gold?: RecruitId }` and `WaveDef.cages?: CageDef[]`; `Objective` member `{ kind: 'rescue'; cats: number }`; `catsInMission(m): number` (in `Campaign.ts`); generated missions (`surge`, `endless`, `veteran`) get 1 cage per wave, 3 cats, at `at: 6`, `z` 30–45.
- Add `'diesel'` to `RecruitId` here (his squad entry and role come in Task 7).
- Gold cages (exact): `dot` a1m3, `mara` a1m6, `brick` a2m1, `diesel` a2m3, `kestrel` a2m5, `rook` a3m4, `vesna` a4m5. Remove these recruits from `issue.recruits` and `firstClear.recruits` (they now join through the cage, Task 7).
- `rescue` objective on a2m7 (`cats: 12`), a3m8 (`cats: 16`), a4m2 (`cats: 14`), a5m5 (`cats: 18`); those missions carry at least 1.3× the needed cats in cages.
- a1m4 and a1m8 keep `evacuate`, vehicle name `'CAT BUS'`.

- [ ] **Step 1: Write failing tests:** `every campaign mission has a cage`; `a1m1's first cage is in sight at the start` (wave 0, `at === 0`, `z` between 22 and 32); `each recruit has exactly one gold cage, in the listed mission`; `rescue missions hold 1.3× the cats they need`; `cages sit inside the field` (|x| ≤ 0.6 × spawnHalfWidth × z/spawnZ + 2, 14 ≤ z ≤ 60); `generated missions have cages`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Add the data.** Pattern: 1 cage in wave 1 and 1–2 in each later wave; 2–5 cats per cage, more in later acts; gold cage cats = 3 (the soldier plus two). `x` alternates sides so the player looks around.
- [ ] **Step 4: Run** — PASS.

### Task 5: The Snatcher

**Files:**
- Modify: `src/data/enemies.ts` (new def), `src/entities/tricks.ts` (carry step), `src/entities/Zombie.ts` (carry state, cage image), `src/systems/EnemyManager.ts` (escape removal), `src/data/missions.ts` (snatcher groups), `docs/ENEMY_ROSTER.md`
- Test: `src/entities/tricks.test.ts`

**Interfaces:**
- Produces: `EnemyDef.special.carry?: { pickup: number; fleeSpeed: number; escapeZ: number }`; def `snatcher`: `health 220`, `speed 3.0`, `height 2.6`, `reward 40`, `strike 'claws'`, `rig 'run'`, look `stalker` until the `snatcher` puppet exists, `carry { pickup: 1.2, fleeSpeed: 4.0, escapeZ: 92 }`, `intel` one line.
- `carryStep(state: { phase: 'seek' | 'lift' | 'flee'; t: number; z: number; x: number }, dt: number, cage: { x: number; z: number } | null, def: NonNullable<EnemyDef['special']>['carry']): { phase; t; z; x; picked: boolean; escaped: boolean }` — seek walks to the cage (uses `setGoal` with the cage as `FieldGoal`), lift waits `pickup` s, flee moves away (z increasing) at `fleeSpeed`, `escaped` when z ≥ `escapeZ`.
- Zombie hooks used by Task 6: `zombie.carrying: number | null` (cage id), callbacks on `EnemyManager`: `onPickup(z: Zombie, cageId: number)`, `onEscape(z: Zombie, cageId: number)`; on death while carrying, `onDrop(z, cageId, x, z)`.
- A Snatcher with no free cage (no `waiting`, non-gold cage) walks at the bunker like any monster. Snatchers never take gold cages.
- Snatcher groups from a1m2 wave 2 onward, 1–2 per mission in Act 1, 2–4 later; never more Snatchers than non-gold cages in that wave.

- [ ] **Step 1: Write failing tests:** `a snatcher walks to the cage, lifts it, then runs for the fog` (phases in order; `picked` true once); `it escapes past escapeZ`; `without a cage it does nothing special` (phase stays 'seek', no pick); campaign data test `snatchers never outnumber the cages they could take`.
- [ ] **Step 2: Run** `npx vitest run src/entities/tricks.test.ts` — FAIL.
- [ ] **Step 3: Implement** `carryStep`, the def, Zombie state (draw `cage_carried` on its back while carrying, a red cage icon above its head), EnemyManager removal on escape (no kill reward, no kill count), and the data groups.
- [ ] **Step 4: Run** all tests — PASS.

### Task 6: Cages and cats in battle

**Files:**
- Create: `src/systems/CatRescue.ts`
- Modify: `src/game/GameScene.ts` (create, update, end of battle), `src/ui/HUD.ts` (cat counter), `src/systems/ObjectiveState.ts` (`rescue`), `src/portal/watchVisit.ts` only if needed for flush
- Test: `src/systems/logic.test.ts` (`rescue` objective)

**Interfaces:**
- Consumes: Task 2 rules, Task 4 `CageDef`, Task 5 callbacks, `Shootables`, `owedCage`.
- Produces: `class CatRescue { constructor(scene, shootables: Shootables, enemies: EnemyManager); startWave(cages: CageDef[], waveIndex: number): void; addOwed(cats: number): void; update(dt: number): void; freeCages(): Cage[]; dropCage(id: number, x: number, z: number): void; takeCage(id: number): void; escaped(id: number): void; finish(won: boolean): { home: number; taken: number; recruits: RecruitId[] }; onOpen: (cage: Cage) => void; onHome: (count: number, total: number) => void; onGold: (id: RecruitId) => void }`.
- `HUD.setCats(home: number)` — cat icon (`icon_cat`) and number in the top bar, pop + `meow` sound on change.
- ObjectiveState `rescue`: when all waves are cleared, win if home ≥ `cats`, else fail with banner `NOT ENOUGH CATS`; `summary()` gains `cats?: number`.
- Events: `cage_open { mission, wave, gold }`, `cats_home { mission, count }` (once per cage), `carrier_escape { mission, wave, cats }`; `mission_end` gains `cats`, `taken`.

- [ ] **Step 1: Write failing tests** in `logic.test.ts`: `a rescue mission is won with enough cats home`, `a rescue mission fails with too few when the waves are done`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** ObjectiveState `rescue`; then `CatRescue` (cage images by state, lock as a `Shootable` sized 0.9 × 0.9 m at the cage, cat sprites `cat_run_*`/`cat_hide` stepping with `stepCat`, threats = live enemies' x/z), GameScene wiring (cages per wave from `WaveManager` wave start; owed cats added as one extra cage at wave 1 `at: 10`; at battle end `finish(won)` → `recordCats`, `takeOwed`, Supplies via `rescueSupplies`).
- [ ] **Step 4: Run** tsc and tests — PASS.
- [ ] **Step 5: Browser check** (dev server `fogline-cg-dev`, `?dev=0` fresh save, step the game in JS as before): a1m1 shows a cage at start; shooting its lock 3 times opens it; cats run home and the HUD counts them; in a1m2 a Snatcher takes a cage, killing it drops the cage, letting one escape shows `carrier_escape` in the event log. No console errors.

### Task 7: Cat soldiers, recruiting by gold cage, gun truck

**Files:**
- Modify: `src/data/squad.ts`, `src/systems/SquadSystem.ts`, `src/systems/Campaign.ts` (squad from Act 1), `src/game/ResultsScene.ts` (join reveal), `src/ui/prizeReveal.ts` (soldier reveal), `src/game/BarracksScene.ts` (portraits), `src/data/missions.ts` (`RadioLine['who']`), `src/ui/HUD.ts` (radio chip names/portraits)
- Create: `src/systems/GunTruck.ts`
- Test: `src/data/squad.test.ts`

**Interfaces:**
- Produces: `RecruitId` adds `'diesel'`; `RecruitRole` adds `'driver'`; names exactly: dot **Patches**, mara **Ghost**, brick **Meatball**, kestrel **Kestrel**, rook **Rook**, vesna **Duchess**, diesel **Diesel**. Each gets a cat-voiced `description`, `ready` and 3 `lines` (≤ 70 chars). Diesel: `power 18`, `interval 30` (seconds between passes), `range 25`.
- `RadioLine['who']`: `'HALE' | 'VARGA' | 'PATCHES' | 'GHOST' | 'MEATBALL' | 'KESTREL' | 'ROOK' | 'DUCHESS' | 'DIESEL'`; the radio chip shows `portrait_<recruit id>` for cat speakers.
- `class GunTruck { constructor(scene, enemies: EnemyManager, combat: CombatSystem, fx: Fx); pass(level: number): void; update(dt: number): void; clear(): void }` — the `gun_truck` picture drives across the near field (z 9) left to right in 6 s firing 8 shots/s at the nearest live enemy with z ≤ 25, damage `recruitPower(diesel, level)` each.
- Soldier pictures `soldier_<id>` stand at their `POSTS` window during battle.
- Joining: `CatRescue.finish().recruits` → added to `profile.recruits` and to the squad if a slot is free; `recruit_join { id, mission }` event; Results shows a soldier reveal (like the gun reveal) before the next-fight card.
- The squad may deploy from Act 1 (remove any act gate).

- [ ] **Step 1: Write failing tests** in `squad.test.ts`: `there are seven cat soldiers with the listed names`; `diesel is a driver`; `every radio speaker in the missions is a known name`; `every line fits 70 characters`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** data, roles, `GunTruck`, joining, reveal, portraits.
- [ ] **Step 4: Run** tsc and tests — PASS. **Step 5: Browser check:** win a1m3 after opening the gold cage → Patches reveal; next battle her picture at a window and the wall repairs; with Diesel in the squad the truck makes a pass.

### Task 8: Truck turret battle (a5m3)

**Files:**
- Modify: `src/data/missions.ts` (`MissionModifiers.mount?: 'chopper' | 'truck'`, replacing `chopper?: boolean`; a3m3 `mount: 'chopper'`, a5m3 `mount: 'truck'`), `src/game/GameScene.ts` (`buildChopper`/`updateChopper` → `buildMount(kind)`/`updateMount`), `src/systems/Campaign.ts:463`, every other `modifiers?.chopper` reader
- Test: `src/systems/campaign.test.ts`

**Interfaces:**
- Produces: `MissionModifiers.mount`. Truck mount: `view_truck_turret` frame instead of the helicopter frame, engine rumble loop instead of rotor, a gentle side sway (same bump logic, half amplitude), same mounted gun as the chopper.

- [ ] **Step 1: Failing test:** `a3m3 is flown and a5m3 is driven` (`mount` values), `no mission still uses the chopper flag` (grep-free: assert `'chopper' in (m.modifiers ?? {})` is false for all).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Browser check** a5m3 in test mode: turret frame, gun fires, battle completes.

### Task 9: Intro and story beats

**Files:**
- Create: `src/data/storyBeats.ts`, `src/data/storyBeats.test.ts`, `src/game/IntroScene.ts`
- Modify: `src/main.ts` (register scene), `src/game/BootScene.ts:150`, `src/game/MenuScene.ts:336`, `src/game/ResultsScene.ts` (beat after the beat's mission), `src/game/SettingsScene.ts` ("Watch intro"), `public/audio` + `src/audio/AudioManager.ts` (`bell`, `meow`, `purr`, `cage_open` sounds; placeholders synthesized with ffmpeg until real ones are supplied)

**Interfaces:**
- Produces: `type BeatId = 'intro' | 'bell' | 'collar' | 'empty_cage' | 'meow' | 'reunion'`; `interface BeatFrame { key: string; seconds: number; from: { x: number; y: number; zoom: number }; to: { x: number; y: number; zoom: number }; sound?: string; title?: string }`; `BEATS: Record<BeatId, BeatFrame[]>`; `beatAfter(missionId: string): BeatId | null` (a1m9 → bell, a2m7 → collar, a3m9 → empty_cage, a4m5 → meow, a5m8 → reunion); `interface IntroData { beat: BeatId; then: { scene: string; data?: object } }`.
- Intro frames and seconds exactly: `intro_1` 5, `intro_2` 4, `intro_3` 6, `intro_4` 6, `intro_5` 3, `intro_6` 4 with `title: 'FOGLINE'`. Beats of 3–4 frames, ≤ 14 s.
- IntroScene: frames cross-fade 0.6 s, pan/zoom from→to, two fog layers (`fog_tile`) drifting over, sound per frame; first tap/key shows SKIP (top right, 44×44 minimum), second tap skips; plays even while a phone is upright (it is not a battle). Sets `introSeen`/adds to `beats` at the end or skip. Events `intro_start`, `intro_skip { at }`, `intro_end`.
- Flow: new players Boot → Intro(`intro`, then Game a1m1); Menu "play" on a save with `introSeen === false` → Intro then Map; after Results of a beat mission (first win only) → Intro(beat, then Map); the `reunion` beat leads into `EndingScene { act: 5 }`, which adds `finaleOwed(p)` to the cats saved it shows and clears it.

- [ ] **Step 1: Failing tests:** `the intro lasts 28 seconds and ends on the title`; `every beat frame key is in CAT_ART`; `beatAfter maps the five missions and nothing else`; `beats are at most 14 seconds`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Browser check:** fresh save → intro plays, skip works, lands in a1m1 with the cage in view; reload → no intro.

### Task 10: The story text, act by act

**Files:**
- Modify: `src/data/missions.ts` (names where the story needs it, `place`, `brief`, `debrief`, radio), `src/data/quests.ts`, `src/data/locations.ts` (`lab` place text → "Meridian Station, the cage hall"), `src/game/EndingScene.ts` (ACT3/4/5 lines, titles), `src/game/HQScene.ts` / Field Notes text, `src/data/enemies.ts` (`intel` lines in Varga's vet voice)
- Create: `src/data/story.test.ts`

**Interfaces:** none new. Story per spec §5. Juniper is mentioned (radio or debrief) at least once in every act; her beat missions match `beatAfter`. Hale gives orders; Varga is the valley vet; cat soldiers speak with character.

Write it in five passes, one per act, running the tests after each:

- [ ] **Step 1: Write failing tests** `story.test.ts`: `no player text says lab or laboratory` (scan all string fields of missions, quests, locations, enemies, EndingScene line arrays); `every act mentions Juniper`; `every mission has a brief and a debrief`; `radio lines fit 70 characters`.
- [ ] **Step 2:** Act 1 text (Harlow: the night she was taken, the farm cats, the Colossus's cage wagon, bell in the fog). Run tests.
- [ ] **Step 3:** Act 2 (Millbrook convoys moving cats north; collar on the bridge). Run tests.
- [ ] **Step 4:** Act 3 (storming Meridian, the cage hall opened, her cage empty, the seers moved to the coast). Run tests.
- [ ] **Step 5:** Act 4 (the ghost ship, her meow on the lighthouse radio). Run tests.
- [ ] **Step 6:** Act 5 and the three endings (the pass, the last cages, the reunion). Run tests — PASS.

### Task 11: Map, results, next-fight card and menu

**Files:**
- Modify: `src/game/MapScene.ts` + `src/rendering/ValleyMap.ts` (Meridian marker at the top with `meridianHeld`, total cats saved), `src/game/ResultsScene.ts` + `src/ui/rewardCards.ts` (cats home, cats taken, "EVERY CAT HOME" medal), `src/systems/Profile.ts` (`MissionRecord.allCats: boolean`), `src/ui/nextFightCard.ts` (cage count and a cage picture beside the monster portrait), `src/game/MenuScene.ts` (`menu_bg_cats` when present, else the current background)
- Test: `src/systems/campaign.test.ts` (`allCats` recorded only when none taken)

**Interfaces:** consumes `meridianHeld`, `recordCats`, `CatRescue.finish()`; produces `MissionRecord.allCats`.

- [ ] **Step 1: Failing test** `every cat home is recorded only when none were taken`. **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Browser check** with the existing results sweep script (all 45 missions' results screens, win and loss): no overlap, no console errors; map shows Meridian's counter.

### Task 12: Docs, events and the whole-game check

**Files:**
- Modify: `docs/ANALYTICS.md` (new events and fields), `docs/ASSET_MANIFEST.md` (cat keys → see CAT_ART_LIST), `docs/GAME_PLAN.md` (story section replaced by a pointer to the spec), `scripts/fogline-funnel.mjs` (repo root: report cats home per mission and intro skip rate)

- [ ] **Step 1:** Update the docs and the funnel script; `node scripts/fogline-funnel.mjs --help` (or a dry run without a database) runs without a syntax error.
- [ ] **Step 2:** `npx tsc --noEmit` clean, `npx vitest run` all pass.
- [ ] **Step 3:** Battle sweep (bot over all 45 missions in test mode): 0 faults; every mission spawned its cages; Snatchers picked up and escaped or died; no console errors.
- [ ] **Step 4:** First-ten-minutes run on `npm run build:crazygames` served locally, fresh save: intro → a1m1 cage within 20 s → a1m2 Snatcher → a1m3 Patches joins; note the eager download size (must stay within 1 MB of today's 7.6 MB zip before real pictures).
- [ ] **Step 5:** Report to the user: what's built, the art list path, what is still placeholder, nothing committed.
