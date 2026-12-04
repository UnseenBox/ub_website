# Fogline Cartoon Comic World — Act 1 Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Act 1 missions 1–3 play fully in the new cartoon comic world as a rescue (bring N cats home), so the user can judge the look and the goal before the rest is redrawn.

**Architecture:**
- Everything is drawn in code onto canvas textures at boot, under the same texture keys the game already uses. That way `Battlefield`, `WeaponView`, the puppet rigs and the figure sheet render the new art with no change to how they place things.
- A shared comic kit (`src/rendering/comic/`) gives every painter the same ink, palette and halftone.
- The rescue-first goal is a `catGoal` on the mission, read by the win rule, the star rule and the HUD strip.

**Tech Stack:** Phaser 3.90, TypeScript, Vite 8, Vitest. Canvas 2D for all drawing.

**Spec:** `docs/superpowers/specs/2026-12-03-fogline-cartoon-comic-world-design.md`

**Corrections to the spec's slice list, from the mission data:**
- a1m1–a1m3 are fought at the **farm** (a1m1, a1m3) and the **orchard** (a1m2), not the station.
- Their monsters are the shambler, Hollow Hound, Pumpkin Brood, Stalker, Wraith and Snatcher, not the brute.
- The plan draws what those missions actually use.

**Change (2026-12-03, user):** keep the same guns, monsters and battlefields.
- **Tasks 6, 7 and 8 are dropped:** Warden's paws, the cartoon field and the cartoon monsters. Their code was removed.
- **Task 11's sheet** shows cats, cages, squad, portraits and the intro scenes only.
- Everything else stands.

## Global Constraints

- **Ink:** outline colour `#16120f`, round joins. About 3 px outline at 1280×720 for sprites; 6–8 px for panels.
- **Colour:**
  - flat fills with one shadow tone and one highlight tone per shape;
  - a halftone dot layer for soft shading;
  - the world is dusk greens and teal fog, warm lamp yellow, brick red for danger;
  - cats are warm, monsters cold fog-grey with glowing eyes.
- **No gore:** monsters puff into fog.
- **No text tutorials.**
- **Story text:**
  - radio and bubble lines are at most 70 characters;
  - no "lab" in player text;
  - one comic-adventure voice: warm, with stakes, no grim military lines and no slapstick.
- **Saves stay compatible:** ids are unchanged. The save field `supplies` is unchanged; only the display reads "FISH".
- **Boot:** no slower than today's ~4.2 s "assets generated" on desktop. Sprites are drawn at 1×, with no per-frame canvas drawing in battle.
- **Controls unchanged:** instant aim, no aim assist.
- **Git:** no commits. The user commits only when asked. Each task's "Record" step writes the ledger line instead.
- **Folder:** all paths are under `D:\ub-fogline\fogline\` unless written from the repo root.

## Review Focus

1. **Waves end with too few cats home.** The battle is lost with "TOO FEW CATS HOME", not won. *(Task 3 test)*
2. **The relay mast falls in a1m3.** The battle goes on and only the third star is lost. *(Task 3 test)*
3. **Freed cats still running when the last wave ends.** They count toward the goal on a win. *(Task 3 test)*
4. **An old save holds 3 stars on a1m1 from the old rule.** Replaying for 1 star keeps 3. *(Task 3 test)*
5. **The longest 70-character line.** It fits inside the speech bubble on a 1280-wide screen, wrapped, with no overflow. *(Task 5 test)*

---

### Task 1: Comic ink kit, and the cats redrawn to it

**Files:**
- Create: `src/rendering/comic/ink.ts`
- Create: `src/rendering/comic/ink.test.ts`
- Modify: `src/rendering/catDesign.ts` (use the kit's `INK`, `PAL`, `inked`, `halftone`; delete its local `INK`/`outlined`/`shade`)

**Interfaces — Produces:**
- `INK = '#16120f'`
- `PAL` with these keys: `fogDeep, fogMid, fogLight, dusk, lamp, danger, grass, grassDark, dirt, wood, woodDark, metal, paper` (hex strings)
- `LINE = { sprite: 3, panel: 7 }`
- `inked(g: CanvasRenderingContext2D, fill: string, line?: number): void`: fills the current path, then strokes it in `INK`.
- `toned(g, fill: string, y0: number, y1: number): void`: lays one highlight tone (top) and one shadow tone (bottom) over the current path.
- `halftone(g, x: number, y: number, w: number, h: number, alpha: number): void`: a dot grid every 6 px over the rect.
- `shadeOf(hex: string, k: number): string`: k < 0 darkens, k > 0 lightens, clamped to 0..255.

- [ ] **Step 1: Write the failing tests** (`ink.test.ts`)
  - `shadeOf('#808080', -0.5)` is `'#404040'`.
  - `shadeOf('#808080', 0.5)` is `'#c0c0c0'`.
  - `shadeOf('#ffffff', 1)` is `'#ffffff'`.
  - Every `PAL` value matches `/^#[0-9a-f]{6}$/`, and `INK === '#16120f'`.
  - `inked`, `toned` and `halftone` run on the proxy fake context from `catDesign.test.ts` without throwing. Move that fake into `src/rendering/comic/fakeContext.ts` and import it in both tests.
- [ ] **Step 2: Run, expect FAIL.** `npx vitest run src/rendering/comic/ink.test.ts` → "Cannot find module './ink'".
- [ ] **Step 3: Implement `ink.ts`, then switch `catDesign.ts` to it.** Every cat shape uses `inked(..., LINE.sprite)` and `toned`. Portraits and cages get `halftone(..., 0.12)`.
- [ ] **Step 4: Run.**
  - `npx vitest run src/rendering` → PASS, including the 3 `catDesign` tests.
  - `npx tsc --noEmit` → clean.
- [ ] **Step 5: Record** the task in the ledger.

### Task 2: Comic UI kit (panels, buttons, chips)

**Files:**
- Modify: `src/ui/kit.ts`: `panel`, `button`, `chip` draw comic style.
- Create: `src/ui/comicStyle.ts`
- Create: `src/ui/comicStyle.test.ts`

**Interfaces — Produces:**
- `comicTone(tone: 'plain' | 'go' | 'gold' | 'danger' | 'green'): { fill: number; shadow: number; text: string }`
- `COMIC_UI = { border: 3, panelBorder: 7, offset: 4 }`. `offset` is the hard drop shadow under every panel and button, down and right.

- [ ] **Step 1: Write the failing test**
  - `comicTone('go').fill` is `0xd9472b` (brick-red go button) and `comicTone('gold').fill` is `0xf0b93a`.
  - Every tone's `shadow` is darker than its `fill`: compare the channel sums.
  - `COMIC_UI.panelBorder` is between 6 and 8.
- [ ] **Step 2: Run, expect FAIL** (module missing).
- [ ] **Step 3: Implement `comicStyle.ts`, then restyle `kit.ts`.**
  - Panels: flat `PAL.paper`-dark fill, a 7 px ink border and a 4 px ink drop shadow.
  - Buttons and chips: `comicTone` fill, a 3 px ink border, the same drop shadow, and bold display text.
  - Keep every existing signature, so no caller changes.
- [ ] **Step 4: Run** `npx vitest run` → all pass, and `npx tsc --noEmit` → clean.
- [ ] **Step 5: Record.**

### Task 3: Every slice battle is a rescue (goal, win, stars)

**Files:**
- Modify: `src/data/missions.ts`:
  - `MissionDef.catGoal?: number`;
  - a1m1, a1m2 and a1m3 get `catGoal = Math.ceil(0.6 × the sum of cages[].cats over their waves)`, computed in the same post-pass that applies `cagesFor`. Don't import `catsInMission` from `Campaign`, which would make a circular import; the test checks the value equals `Math.ceil(0.6 * catsInMission(m))`;
  - their `objective` stays.
- Modify: `src/systems/Campaign.ts`:
  - `starsFor` gains a cat rule when `catGoal` is set;
  - new `rescueVerdict`.
- Modify: `src/game/GameScene.ts`:
  - at the end of the waves, call `rescueVerdict` and end the run;
  - `assetDestroyed` no longer ends the run when `catGoal` is set.
- Test: `src/systems/cats.test.ts` (extend)

**Interfaces — Produces:**
- `rescueVerdict(home: number, goal: number): { won: boolean; failReason?: 'TOO FEW CATS HOME' }`
- `starsFor(goal: BonusGoal, r: MissionResult, cats?: { goal: number; home: number; total: number; taken: number }): number`. With `cats`:
  - 0 when lost;
  - 1 for the win;
  - +1 when `home >= total && taken === 0`;
  - +1 when `bonusMet(goal, r)`.

  Without `cats` the old rule is unchanged.
- `MissionResult.twistFailed?: boolean`. It is set when a protected asset fell. `bonusMet` is false when it is set.

- [ ] **Step 1: Write the failing tests**
  - `rescueVerdict(4, 5)` is `{ won: false, failReason: 'TOO FEW CATS HOME' }`, and `rescueVerdict(5, 5).won` is `true`.
  - `starsFor(bonus, win, { goal: 5, home: 8, total: 8, taken: 0 })` with the bonus met is 3.
  - The same with `home: 7` is 2.
  - The same with `twistFailed: true` is 2.
  - a1m1, a1m2 and a1m3 each have a `catGoal` between 1 and `catsInMission(m)`. No other mission has one yet.
  - **Review Focus 3:** `settleCats` on cats still running, with `won = true`, counts them. Feed that count to `rescueVerdict`.
  - **Review Focus 4:** a profile with `a1m1.stars = 3`, recorded with a 1-star win, keeps 3.
- [ ] **Step 2: Run, expect FAIL.** `npx vitest run src/systems/cats.test.ts` → `rescueVerdict` is not a function.
- [ ] **Step 3: Implement.** In `GameScene`:
  - where the last wave ends a win today, call `rescueVerdict(this.rescue.finish(true).home, m.catGoal)` when `catGoal` is set;
  - pass `failReason` into `endRun(false, ...)` as the existing fail reasons are passed;
  - on `assetDestroyed`, when `catGoal` is set, set `twistFailed` and carry on.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. All pass.
- [ ] **Step 5: Record.**

### Task 4: Rescue-first HUD strip and fish tins

**Files:**
- Modify: `src/ui/messages.ts`: `stripChips` leads with a big cat chip `home/goal` when the mission has `catGoal`; kills and wave follow, smaller.
- Modify: `src/ui/iconPaths.ts`: add a `fish` icon (a tin with a fish on the label).
- Create: `src/ui/currency.ts`
- Modify: the 13 player-facing "SUPPLIES" strings in `src/game` and `src/ui` (found with `grep -rn "SUPPLIES" src/game src/ui`) to use `CURRENCY.label`, and their supply icon to `CURRENCY.icon`.
- Test: `src/ui/messages.test.ts` (extend)
- Create: `src/ui/currency.test.ts`

**Interfaces — Produces:**
- `CURRENCY = { label: 'FISH', icon: 'fish' }`
- `stripChips(objective, boss, state, catGoal?: number): StripChip[]`. With `catGoal`, the first chip is `{ icon: 'cat', text: `${state.cats ?? 0}/${catGoal}`, tone: home >= goal ? 'green' : 'gold', size: 'big' }`. `StripChip` gains `size?: 'big'`.

- [ ] **Step 1: Write the failing tests**
  - With `catGoal: 5` and `cats: 2`, the first chip is the big cat chip `'2/5'` in gold.
  - With `cats: 5` it is green.
  - Without `catGoal` the old chips are unchanged: the existing tests stay green.
  - `CURRENCY.label === 'FISH'`, and no player-facing string under `src/game` or `src/ui` contains "SUPPLIES". Read the files with `fs` in the test and skip comments.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - The HUD draws a `size: 'big'` chip at 1.6× scale, top centre.
  - `GameScene` passes `this.mission.catGoal` to `stripChips`.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 5: Speech bubbles for the radio, with Hale and Varga as cats

**Files:**
- Create: `src/ui/bubbleLayout.ts`
- Create: `src/ui/bubbleLayout.test.ts`
- Modify: `src/ui/HUD.ts`: `radio(lines)` draws a comic speech bubble with the speaker's portrait in an inked circle at its left and a tail pointing at it, replacing the radio strip. Same timing and queue.
- Modify: `src/data/catArt.ts`: add `portrait_hale` and `portrait_varga`, both 256×256.
- Modify: `src/rendering/catDesign.ts`: add `LOOKS.hale` and `LOOKS.varga` and their portraits.
  - Hale: old ginger tom, one torn ear, grey muzzle, beret.
  - Varga: Siamese, cream body, dark points, blue eyes, round spectacles.
  - Gear ids: `'beret'`, `'torn-ear'`, `'spectacles'`.

**Interfaces — Produces:**
- `bubbleLayout(text: string, maxWidth: number, charWidth: number): { lines: string[]; width: number; height: number }`. Wraps on spaces, with 20 px padding and a 26 px line height.
- `portraitKey(who: string): string`, for example `'HALE'` → `'portrait_hale'`, `'PATCHES'` → `'portrait_dot'`. It uses the existing speaker-to-recruit mapping.

- [ ] **Step 1: Write the failing tests**
  - **Review Focus 5:** a 70-character line with `maxWidth = 560` and `charWidth = 11` gives `width <= 560`, and every line is at most 560 / 11 characters.
  - A short line is one line.
  - `portraitKey` returns a key that exists in `CAT_ART` for every `RadioLine['who']` value.
  - `designFor('portrait_hale')` and `designFor('portrait_varga')` are not null.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** The bubble uses `PAL.paper` fill, a 3 px ink border, `COMIC_UI.offset` shadow and the bold display text.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 6: Warden's paws on the service rifle and the M4

**Files:**
- Create: `src/rendering/comic/gunViews.ts`
- Create: `src/rendering/comic/gunViews.test.ts`
- Modify: `src/data/weapons.ts`: `service.viewTexture = 'view_service_comic'`, `m4.viewTexture = 'view_m4_comic'`.
- Modify: `src/game/BootScene.ts`: stop loading `view_service_photo` and `view_m4_photo`, and call `buildComicGunViews(this)` after the painters.
- Modify: `src/ui/gunTileMath.ts`: crop entries for `service` and `m4` match the new pictures.

**Interfaces — Produces:**
- `buildComicGunViews(scene: Phaser.Scene): void`
- `COMIC_GUN_VIEWS: Record<'service' | 'm4', { key: string; w: number; h: number }>`:
  - `service`: key `'view_service_comic'`, 1280×720;
  - `m4`: key `'view_m4_comic'`, 1280×853.

  These are the photos' sizes, so `WeaponView` scaling and the muzzle and eject points in each weapon's view model stay right.
- `paintGunView(g, id: 'service' | 'm4'): void`. It draws:
  - the gun in the photo's footprint, with the muzzle tip on the weapon's existing view-model muzzle point;
  - Warden's grey tabby paws: one under the fore-grip, one on the grip, with a striped sleeve of fur to the bottom-right edge;
  - pink toe beans visible on the fore-grip paw;
  - flat wood and metal from `PAL`, inked, with `toned` shading.

- [ ] **Step 1: Write the failing tests**
  - `weaponById('service').viewTexture === 'view_service_comic'`, and the same for the M4.
  - `paintGunView` runs on the fake context for both ids.
  - The `COMIC_GUN_VIEWS` sizes equal 1280×720 and 1280×853.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Re-measure `gunCrop` for both ids so the armory tile shows the whole gun.
- [ ] **Step 4: Run** `npx vitest run`, including the existing `gunTile` tests, and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 7: The cartoon battlefield (farm and orchard)

**Files:**
- Create: `src/rendering/comic/fieldArt.ts`
- Create: `src/rendering/comic/fieldArt.test.ts`
- Modify: `src/game/BootScene.ts`: after `buildEnvironmentTextures` and `buildLocationTextures`, call `buildComicField(this)`. It repaints those keys in place, so the painted versions are replaced.

**Interfaces — Produces:**
- `COMIC_FIELD_KEYS: string[]`. It holds every key `Battlefield` draws for the bunker view (`backdrop, clouds, ground, parapet, shutters, frame, fog_tile, grain`) plus every `props[].key` of the `farm` and `orchard` locations, at their existing sizes.
- `buildComicField(scene: Phaser.Scene): void`. It paints each key onto a canvas texture of the same width and height as the texture it replaces:
  - a dusk sky in two flat bands;
  - rolling inked hills;
  - flat fog bands with soft ink edges;
  - a cartoon sandbag parapet with stitched bags;
  - wooden shutters with bolts;
  - a farm silo and barn with flat red boards, cartoon trees and an orchard tree with round fruit;
  - halftone on every shaded face.
  - `grain` becomes a light halftone, not noise.

- [ ] **Step 1: Write the failing tests**
  - `COMIC_FIELD_KEYS` includes `'backdrop'`, `'parapet'`, `'silo'`, `'barn'`, `'orchard_tree'`, and every prop key of `LOCATIONS.farm` and `LOCATIONS.orchard`.
  - `paintFieldKey(g, key, w, h)` runs on the fake context for every key.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Repaint by drawing into the existing texture's canvas, or remove it and add a canvas texture of the same size. Sizes come from the existing texture, so placement code is untouched.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 8: Cartoon monsters (the slice's six)

**Files:**
- Create: `src/rendering/comic/monsterArt.ts`
- Create: `src/rendering/comic/monsterArt.test.ts`
- Modify: `src/puppet/index.ts`: add `snatcher: { ...stalker }`. It has the same rig and animation, under its own atlas `puppet_snatcher`.
- Modify: `src/data/enemies.ts`: `snatcher.look = 'snatcher'`.
- Modify: `src/game/BootScene.ts`:
  - for every look in `COMIC_LOOKS`, skip loading its `.webp` atlas and paint it instead;
  - paint the shambler figure sheet under `ZOMBIE_SHEET_TEXTURE`.

**Interfaces — Produces:**
- `COMIC_LOOKS = ['hound', 'brood', 'stalker', 'wraith', 'snatcher'] as const`
- `paintPuppetAtlas(look: string): HTMLCanvasElement`. The canvas is as wide and tall as the furthest `frame` edge in that look's rig. Each part is drawn inside its own `frame` rectangle:
  - **Body / torso / belly:** an inked blob.
  - **Head:** an inked head with two glowing eyes, `PAL.lamp` for most and `PAL.danger` for the Snatcher, with no mouth gore.
  - **Limbs:** tapered inked capsules with claw tips.
  - **Snatcher:** the same, plus a chained cage on its back drawn into its body part.
- `paintShamblerSheet(): HTMLCanvasElement`. It is the size of the existing sheet, with each `SHEET_PARTS` frame drawn the same way.
- `creatureLook(look)` palettes:
  - hound: low, dark charcoal with teal fog wisps;
  - brood: round pumpkin-orange, sprouting;
  - stalker: tall, pale grey;
  - wraith: translucent teal;
  - snatcher: pale grey-green with the cage;
  - shambler: lumpy fog-green.

- [ ] **Step 1: Write the failing tests**
  - For every look in `COMIC_LOOKS`, every rig part is painted inside its frame. Record the fake context's `rect` and `ellipse` calls and check each centre falls inside some part frame.
  - `CREATURES.snatcher.rig === CREATURES.stalker.rig`, and `enemyById('snatcher').look === 'snatcher'`.
  - Every enemy that appears in a1m1–a1m3's waves has a look in `COMIC_LOOKS` or is the shambler.
  - The existing "every monster has picture art" test changes to "every monster has picture art or a comic look".
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`, including the `puppet` solve tests, and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 9: Comic sound words in battle

**Files:**
- Create: `src/ui/comicWords.ts`
- Create: `src/ui/comicWords.test.ts`
- Modify: `src/game/GameScene.ts`: show a word on each kill and on each cage opening.

**Interfaces — Produces:**
- `hitWord(event: 'kill' | 'headshot' | 'cage' | 'catHome', weaponId: string, n: number): string`:
  - kill: `['POW!', 'BLAM!', 'THWACK!']` by `n % 3`; with `'m4'` it is `'RAT-TAT!'`;
  - headshot: `'BONK!'`;
  - cage: `'CLANG!'`;
  - catHome: `'MEOW!'`.
- `showWord(scene: Phaser.Scene, x: number, y: number, word: string): void`. It pops a word in the display face, with `PAL.lamp` fill, ink stroke and a -0.12 rad tilt. It scales 0.4 → 1.1 → 1 over 260 ms, rises 30 px and fades out over 500 ms.

- [ ] **Step 1: Write the failing tests:** the exact words above for each event, weapon and `n`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** In `GameScene`, call `showWord` at the monster's screen position on kill (headshot when the hit zone was the head), and at the cage on `rescue.onOpen`. Pool the words: at most 6 at once, and reuse the oldest.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 10: The opening drawn scene by scene; the slice's words in one voice

**Files:**
- Modify: `src/rendering/catDesign.ts`:
  - `paintSceneCat` becomes `paintScene(g, key, w, h)`, with one drawn scene per intro key that matches its caption;
  - the beat frames keep the shared Juniper scene until the roll-out.
- Modify: `src/rendering/CatPlaceholders.ts`: call `paintScene`.
- Modify: `src/data/storyBeats.ts`: the intro captions in the comic voice.
- Modify: `src/data/missions.ts`: a1m1, a1m2 and a1m3 briefs and debriefs in the comic voice. Warden is a cat; the cast is cats; at most 70 characters per line.
- Test: `src/rendering/catDesign.test.ts` and `src/data/story.test.ts` (extend)

**Interfaces — Produces:** `paintScene(g, key: string, w: number, h: number): void`. The intro scenes:

| Key | Scene |
| --- | --- |
| `intro_1` | Rainy night at the bunker; Juniper on the sandbags, purring, the radio glowing beside her. |
| `intro_2` | Close on Juniper: fur up, eyes wide, the bell still. |
| `intro_3` | Wide valley; fog rolling over the hills; farm windows full of glowing cat eyes going dark. |
| `intro_4` | A long fog claw; Juniper in a rusted cage, bell swinging. |
| `intro_5` | Warden's paws grabbing the rifle off the sandbags. |
| `intro_6` | The bunker from the field, one lamp burning, room at the top for the title. |

- [ ] **Step 1: Write the failing tests**
  - Each `intro_1`…`intro_6` key paints a different scene. Count the fake context's drawing calls per key; no two are equal, and each is more than the shared scene's count.
  - a1m1–a1m3 lines have no "Warden, they", no "supply" and no "supplies". They are at most 70 characters, and the existing story tests pass.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 11: The style sheet page for review

**Files:**
- Create: `src/game/SheetScene.ts` (scene key `'Sheet'`, registered in `main.ts`)
- Create: `src/game/sheetKeys.ts`
- Create: `src/game/sheetKeys.test.ts`
- Modify: `src/game/BootScene.ts`: `?sheet=1` starts `'Sheet'` instead of the menu.

**Interfaces — Produces:** `SHEET_KEYS: { label: string; keys: string[] }[]`, grouped as:
- cats;
- cages;
- squad;
- portraits;
- guns (`view_service_comic`, `view_m4_comic`);
- field (`COMIC_FIELD_KEYS`);
- monsters (each `puppet_<look>` and the shambler sheet);
- intro scenes.

`SheetScene` shows each group as a labelled row, scaled to fit, on the comic paper background.

- [ ] **Step 1: Write the failing test.** `SHEET_KEYS` covers every key painted by Tasks 1, 5, 6, 7, 8 and 10: compare against their exported key lists.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Record.**

### Task 12: Play the slice and show it

- [ ] **Step 1:** Run `npx tsc --noEmit` and `npx vitest run`. All pass; record the counts.
- [ ] **Step 2:** In the browser, on the CrazyGames-mode dev server with a fresh save (`?dev=0`, game stepped by hand as before), play the opening → a1m1 → a1m2 → a1m3.
  - Each battle's win needs enough cats home.
  - The HUD leads with the cat chip.
  - Bubbles show for every brief line.
  - Words pop on kills and cages.
  - No console errors.
- [ ] **Step 3:** Read the boot log's "assets generated in N ms" and compare it with 4243 ms. Record it.
- [ ] **Step 4:** Screenshot the style sheet (`?sheet=1`), one battle, a speech bubble and the results. Send them to the user, and name what is still painted (every screen outside the slice).
- [ ] **Step 5:** Record, and report. Nothing is committed.
