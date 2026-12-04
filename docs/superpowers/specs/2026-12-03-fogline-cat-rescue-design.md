# Fogline: Save the Cats — design

Date: 2026-12-03. Status: approved; the name stays **Fogline** (user, 2026-12-03). Code: worktree `D:\ub-fogline`, game in `fogline/`.

## 1. Why

The user: "the game with the concept is not enough to be a successful game." A bunker shooter with
no one to care about loses players fast: of 240 CrazyGames visits (KSA), 13 played past 10 minutes.
The cure is a heart: cats the fog has taken, one of them yours, and a reason in every battle to
keep going. Success is measured the way all first-session work here is measured: **the share of
players who start another mission** (next-mission rate), then the share past 10 minutes, from the
game's own event tracking (`fogline/docs/ANALYTICS.md`).

## 2. Goals, non-goals, anti-goals

Goals
- Every battle is a rescue: cages out in the field, monsters that run off with them.
- The first second pulls the player in: a dramatic opening cutscene, then a cage in sight within
  about 20 seconds of the first battle starting.
- Cat soldiers fight beside you: shooting, grenades, mortar, a gunship and chopper, a gun truck.
- One thread runs through all five acts — your own cat, Juniper — so players want to see what
  happens next.
- The whole game moves to the new story at once (the user chose this over Act 1 first).

Non-goals
- No change to shooting, aiming, guns, upgrades, the economy or the monsters' fighting rules,
  except where listed here.
- No new acts or missions. The 45 missions stay; their story, names, places and radio change.
- No ads change.

Anti-goals (a failure even if it works)
- Cats hurt, killed or shown suffering in play. Cats are scared, caged, carried — never hit.
  A stray shot at a cat does nothing.
- Code-drawn cats in the finished game. Cats are pictures, like guns and monsters.
- Text tutorials or a story that holds the player back: the cutscene is skippable and short,
  story lines ride on the radio during play.
- Losing cats forever. Cats a carrier gets away with come back in a later battle.
- A "laboratory" look (user dislikes the lab theme).

## 3. Constraints (from the user and the project)

- Pictures only for guns, monsters and now cats. Until the user's pictures arrive, the build uses
  **placeholders** loaded under the final texture keys, so each picture drops in with no code change.
  An art list (`fogline/docs/CAT_ART_LIST.md`) gives every picture's key, size, pivot and look.
- No gun is lent by a mission; guns are unlocked by progress and bought.
- Instant phone aim, no aim assist. Mixed monsters from wave 1. Distinct monsters.
- No text tutorials; teach in play with icons and hints.
- Events carry no personal data and no id that outlives a visit.
- The CrazyGames first download stays light: cutscene pictures are WebP, only the cutscene and
  first-mission pictures load before play, everything else after (`game/lateAssets.ts`).
- Commit, push, deploy and upload only when the user asks.
- Saves keep working: recruit ids (`dot`, `mara`, …), mission ids and save keys do not change.

## 4. Approaches

1. **Act 1 in depth first, rest re-themed lightly** — fastest to players and measurable, later acts
   thinner for a while.
2. **Whole game at once** — every act gets its rescue set pieces, all cat soldiers, the truck and
   every Juniper beat in one release. Longer before anything ships. **Chosen by the user.**
3. A separate cat game beside Fogline — dropped: two games to keep, the cat one starting from zero.

In-battle rescue, chosen by the user: **cages + carriers** (over cages alone or rescues between
battles only). Art, chosen by the user: **placeholders + an art list the user fills.**

## 5. Story

**Premise.** Old valley folklore says cats see what people cannot. It is true: cats are the only
living things that see the fog's creatures coming, and their stare pushes the fog back. So the fog
does not kill cats. It takes them, caged, to **Meridian Station** — an old rail and mine station at
the head of the valley the fog has overgrown into a cage hall. With every cat gone, nothing would see
it coming. **Every cat you free pushes the fog back.**

**You.** Warden, the last gunner on the line (human: the gun pictures show human hands). Your cat
**Juniper** — small, black and white, red collar with a brass bell — saw the fog first, and the fog
took her first. Her bell is the sound of the story.

**People.** Commander Hale stays (radio, orders). Dr. Varga becomes the valley vet who knows the old
folklore and works out what the fog wants (replaces her science role; no lab).

**The facility.** Meridian is on the valley map from the first screen, glowing in the fog at the top,
with a counter: cats still held. It is the goal of the whole game.

**Acts and the Juniper thread**

| Act | Where | What happens | Juniper beat |
| --- | --- | --- | --- |
| 1 | Harlow farm, orchard, Millbrook station | Juniper taken (opening). You hold the farm and free the farm cats. The first cat soldiers join. Boss: the Colossus drags a cage wagon. | You hear her bell in the fog at the end of a1m9, going north. |
| 2 | Millbrook town, Highway 9, the river | The town's cats are being moved north in convoys. | Her red collar found in a cage on the bridge (a2m7). |
| 3 | Quarry, rail yard, **Meridian Station** | You storm Meridian and open the cage hall: hundreds of cats run free. Boss: the Heart. | Her cage is there — empty. The fog moved its "seers", the cats that see it best, to the coast. |
| 4 | Saltmarsh harbour, Gull Point, Fort Ashby | The fog loads seer cats onto a ghost ship. | Her meow on a captured radio at the lighthouse (a4m5). |
| 5 | The pass to the summit | The last cages, at the fog's source. | Final battle a5m8; the ending is your reunion with Juniper. |

Act endings use the existing `EndingScene` (act 3, 4, 5 variants), rewritten for the cats, each with
a short picture sequence (below).

## 6. Opening cutscene

New `IntroScene`, about 30 seconds, plays once per save before the first battle (and from Settings →
"Watch intro"). Tap/click or any key shows a SKIP button; a second tap skips. Six painted frames,
each with slow camera pans and zooms, fog layers drifting over them and sound; no narration text
except the title.

1. Night at the bunker. Juniper on the sandbags, purring; rain, a radio murmuring. (5 s)
2. Her ears flatten. She stares into the dark and hisses. The bell stops. (4 s)
3. Fog pours over the hills; across the valley, hundreds of glowing cat eyes go out one by one. (6 s)
4. A clawed hand out of the fog; Juniper dragged away in a cage, yowling, bell ringing. (6 s)
5. Close on your hands grabbing the rifle. (3 s)
6. Title: **FOGLINE**, then straight into battle a1m1 — no menu. (4 s)

New players on CrazyGames go Boot → Intro → a1m1 (today Boot → a1m1). Players with a save see the
intro once on their next launch. Story beats between acts are shorter (3–4 frames) through the same
scene.

## 7. Rescue in battle

**Cages.** A cage is a world object out in the field (pictures: closed, open; a lock on it). Shooting
the lock (a few hits; any gun) opens it: 2–5 cats leap out and run for the bunker along the lane,
taking 4–6 seconds. A monster near their path makes them hide (freeze behind cover, ears flat) until
that monster dies, then they run on. Cats reaching the bunker count as saved (HUD: cat icon and a
number, top bar, with a pop and a meow). Cages appear in waves as listed in each mission's data
(`cages` on a wave: when, where, how many cats). Every mission has at least one; a1m1's first cage is
in sight from the start.

**Carriers (new monster: the Snatcher).** Tall, thin, fast, a cage strapped on its back, it walks in
from the fog, picks up an unopened cage (or arrives carrying one) and runs back to the far fog line.
Kill it before it gets there: the cage drops and can be shot open. If it escapes, those cats are
"taken" — shown on the results — and their cage reappears in a later battle of the same act. Its own
picture art (distinct from every other monster); a red cage icon over it so it reads at once. First
seen in a1m2, wave 2.

**Gold cages.** A cat soldier is recruited by freeing their gold cage in battle (instead of the
current "joins at mission start"). The gold cage has a portrait over it. Freed → the cat joins on the
results screen with a reveal like the gun reveal.

**New objective kind `rescue`.** "Free N cats" for missions whose story is a rescue (for example
a1m4 Evacuation, a2m7, a3m8). Other missions keep their objective; cats are a second score.

**Rewards.** Cats saved count toward a campaign total shown on the map, Meridian's counter and the
fog line. Each freed cat pays a few Supplies; a mission's results show cats saved, cats taken, and a
star-like "every cat home" medal when none were taken. No forced fail for losing cats.

## 8. Cat soldiers

The six squad members become cats (ids stay, so saves keep them). Two slots in battle as now. They
appear at the side windows as pictures and in portraits on the Barracks, results and radio.

| Id | Name | Look | Role (unchanged rules) | Recruited (gold cage) |
| --- | --- | --- | --- | --- |
| dot | Patches | calico, welding goggles | engineer, patches the bunker | a1m3 |
| mara | Ghost | white, one blue one green eye | sniper | a1m6 |
| brick | Meatball | huge orange tom | gunner | a2m1 |
| kestrel | Kestrel | sleek grey, flight scarf | pilot: gunship strafes; flies a3m3 chopper | a2m5 |
| rook | Rook | black, eyepatch | grenadier | a3m4 |
| vesna | Duchess | fluffy grey Persian, pearls | mortar | a4m5 |
| diesel (new) | Diesel | scarred brown tabby, trucker cap | **driver: gun truck** | a2m3 |

Recruiting moves earlier: two soldiers in Act 1 (today the first joins in Act 2), so the player has
company inside the first ten minutes.

**Gun truck (new support role).** Every so often (like the gunship) Diesel's pickup with a mounted
gun drives across the near field, left to right, firing at the closest monsters, then off. Its own
picture. In a5m3 "Dead Convoy" you ride the truck's turret, the same way a3m3 puts you on the
chopper's door gun (reuse the chopper modifier's rules, new view picture).

**Voices.** Radio lines are rewritten with cat character ("Patches here. Wall's fixed, no thanks
needed." / "Meatball sees one. Meatball is ANGRY."). Short meow and purr sounds under their lines.

## 9. First ten minutes (new player)

| Time | What happens |
| --- | --- |
| 0:00 | Intro, 30 s |
| 0:30 | a1m1 starts. A cage already visible at mid-field |
| 0:50 | First cage opened, cats run home, counter pops: 3 |
| 2:00 | Wave 2: more cages |
| ~3:30 | Win. Results: cats saved, Meridian counter drops, next-fight card shows a cage and the new monster |
| 4:00 | a1m2: the first Snatcher runs off with a cage |
| ~8:00 | a1m3: Patches' gold cage. She joins and patches your wall in the next battle |
| ~10:00 | a1m4: the first `rescue` mission — the evac train full of cats |

## 10. Changes by area (for planning)

- Data: `missions.ts` (names, places, radio, debriefs, cages per wave, recruits by gold cage,
  `rescue` objective), `squad.ts` (cat names, lines; new `diesel` driver role), `enemies.ts`
  (Snatcher), `locations.ts` (re-dress `lab` as Meridian's cage hall).
- Systems: cat and cage state in battle; carrier behaviour; saved/taken counts in the profile
  (cats saved total, cages owed back per act); profile migration (credit cats for won missions,
  intro not yet seen).
- Scenes: new `IntroScene` (and act-break beats), `GameScene` (cages, cats, carriers, truck),
  `HUD` (cat counter), `ResultsScene` and next-fight card (cats), `MapScene` (Meridian and the
  counter), `BarracksScene` (cat soldiers), `EndingScene` (new texts and pictures), menu art.
- Events: `intro_start`, `intro_skip` (`at`), `intro_end`, `cage_open`, `cats_home`,
  `carrier_escape`, `recruit_join`; `mission_end` gains `cats`, `taken`.
- Docs: `CAT_ART_LIST.md` (new), `ASSET_MANIFEST.md`, `ENEMY_ROSTER.md`, `GAME_PLAN.md`.
- Tests: pure rules (cage opening, hiding, carrier escape, owed cages, recruit-by-cage, migration,
  rescue objective) in Vitest; battle benches and the results sweep in the browser, as before.

## 11. Calls made by Claude (check these)

- Cats can never be hurt; stray shots do nothing.
- Taken cats come back later in the same act, never lost.
- Dr. Varga becomes the vet; Meridian is a rail and mine station, not a lab.
- Two cat soldiers join in Act 1; the order and missions in §8.
- New driver soldier Diesel with a gun truck, and the a5m3 truck-turret battle.
- Players with a save see the intro once and get cat credit for missions already won.
- Placeholder art is plain silhouettes under final keys; the build is not uploaded to CrazyGames
  until the real pictures are in (the user decides).

## 12. Left to the builder

Exact numbers (lock health, cats per cage, hide radius, Snatcher speed and health, truck timing,
Supplies per cat), cage positions per mission, radio wording beyond the samples, camera moves in the
cutscene, placeholder look.
