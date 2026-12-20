# Blockfall – Physics identity update (2026-12-14)

The brief asked for: first-minute training, a physics-driven game (ragdoll, block physics, collapsing towers),
a vertical-survival match clock, a new physics item pool, a stronger visual identity, and a retention plan.
This file is the record of what was found, what was built, what was tested and what is left.

Recovery copy of the Basic Launch build (before any change): `D:\WebGames\Blockfall_BACKUP_basic-launch_2026-12-14`
(source, docs, dist incl. the CrazyGames zip; no build folders). Blockfall has no git repository.

## 1. Audit (Milestone 0) – what the project really is

The brief describes "an HTML/CSS/JavaScript game with a central `game.js`". **That is not this project.** Blockfall is:

| Area | Reality (files) |
|---|---|
| Language / tech | C++17. Client: raylib + Emscripten → WebAssembly (`client/src`). HTML/JS only for the page: menu, sounds, CrazyGames SDK, P2P networking (`web/shell.html`, `web/host_worker.js`). |
| Rendering | raylib/rlgl, chunk meshes with a procedural 16×16 texture atlas (`client/src/world/*`), procedural box models (`client/src/render/models.cpp`). |
| Physics | Own deterministic AABB voxel movement `StepPlayer` (`shared/physics.cpp`), shared by the server (authority) and client prediction. No physics library. |
| Items | `shared/items.h` (types, drop table), server use in `server/src/game/items.cpp`, throwables in `projectiles.cpp`. 17 items before the update. |
| Building | `server/src/game/building.cpp` (validation), cells in `shared/world.h`. Player blocks never fell (no support rule). |
| Multiplayer | Server-authoritative `GameServer` (60 Hz, snapshots 20 Hz, client prediction + reconciliation). Runs either in the host player's browser (Web Worker, WebRTC to the others = default) or in a native server (`ws` mode). |
| Match | `round.cpp`: warm-up → countdown → live → over; gas released by the first opened crate. |
| HUD | `client/src/ui/hud.cpp` (raylib 2D). |
| Saves | `profile` in `web/shell.html`: CrazyGames data module or localStorage (`blockfall_profile`). |
| CrazyGames | SDK v3 in `shell.html`: gameplayStart/Stop, mute, data module, rooms/invites, instant multiplayer. No ads are used. |
| Telemetry | None (no analytics events exist). |
| Character | Look (7 parts) chosen on the menu's Character page, saved in the profile. |
| Crouch / stamina | **Do not exist.** Not added (the brief says: teach only mechanics that exist). |

Consequence: everything was built **inside the existing C++ architecture** – no engine change, no new library, no
`game.js`. The "integration file" role of `game.js` is played here by `GameServer` (server) and `ClientGame` (client);
those stayed with Claude; workers only got isolated new files.

## 2. What was built

### Milestone 1 – first minute: training level (implemented)
- **First visit → training, no menu first.** The page starts a private room in mode 3 ("training") as soon as the
  game has loaded. A short card says "Welcome to BLOCKFALL! … Click Start" (one click is needed for mouse capture;
  browsers require it). **Skip Training** is on that card.
- **The course** (server, `server/src/game/training.cpp`): a 7×7 deck around spawn pillar 0, a 3×3 lower deck 6 blocks
  down, and a **Target Dummy** (a bot that never thinks). Same server, same physics, same HUD as a match; rounds are
  switched off.
- **8 objectives** (`client/src/game/client_tutorial.cpp`), each with a completion condition, a short line and (where it
  makes sense) a progress bar, shown in a card on the left:
  1. Look around (turn the mouse ~170°) 2. Walk (8 m) 3. Jump (3×) 4. Mind the edge – drop to the lower deck (fall
  damage, health bar) 5. Heal up – an Apple is given, select it (1-9 / wheel) and eat 6. Build up – 16 blocks, tower
  back up to the deck 7. Push! – Gust Cannon given, blast the dummy off 8. Survive the fall – Airbag given, jump off.
  Then "TRAINING COMPLETE!" → **character creation** (the Character page with a hint) → **Done → main menu**.
- **Returning players** skip it: the profile stores `tutDone`. Anyone who had saved a profile before this update counts
  as returning. Invite links / instant multiplayer never force the training. **Training** button on the Home page to
  replay it; `?training=1` forces it, `?notraining=1` skips it.
- Leaving mid-training: nothing is saved, so the next visit starts the training again (restart, not resume: it is
  about a minute long). Dying mid-step puts you back on the deck and repeats the needed step.

### Milestone 2 – physics foundation (implemented)
- **Reaction states** (server authority, sent as `pl[].ct`): *Normal*; *Stagger* (impulse ≥ 9 m/s: inputs ignored for
  0.35 s, momentum kept); *Ragdoll* (impulse ≥ 15.5 m/s: no control, the body tumbles and **bounces** off walls and
  floors with restitution 0.45; ends once on the ground after 0.8 s, at the latest after 2.2 s). Hard landings
  (> 18 m/s) stagger. Small hits (punch, snowball) are plain pushes.
- The ragdoll **look** is a procedural tumble (body rotates with speed, arms and legs flail) – an articulated-looking
  animation driven by the server state, **not** a joint simulation (decision: a joint ragdoll per player per client
  would not match between players; this matches everywhere because it is derived from synced state).
- **Block physics**: three player block types – Standard (1 hit), **Reinforced** (3 hits / survives the edge of a
  blast), **Anchor** (holds a loose structure). After any removal the server runs a **support check**
  (`shared/structure.cpp`, flood fill through built blocks; a structure is supported when it touches any non-built
  solid cell). Loose parts become **one falling piece** (no per-block physics): synced with one `fall` message,
  offset in snapshots, lands as blocks again; plain blocks may shatter on hard landings; a falling piece hurts
  players it crushes. Limits: 8 falling pieces, 300 cells each, 4096 cells per check (bigger = treated as supported).
- **Anchor**: a loose piece with an anchor (≤ 40 blocks per anchor) is held for 6 s, then falls if still unsupported.
- **Spawn pillars, terrain and bedrock are never destroyed by blasts** (only built blocks).

### Milestone 3 – vertical survival (implemented, on top of the existing loop)
The arena already had the lower area (island ground with dirt to dig, loot crates) and rising gas. Changed:
- The gas now comes **on the match clock**, not from the first crate: *gather 75 s* → *warning 15 s* ("GAS IS COMING",
  siren, HUD strip "GAS IN 0:12 – GET UP HIGH!") → gas rises 4 blocks every 45 s (top y 44) → draw at 8:00.
- **First goal**: being above the gas when its first rise ends gives "ABOVE THE GAS! You survived the first wave"
  (≈ minute 2 of a round; the brief suggested minute 3–5 for the *session*, which includes the training).
- All timings in one struct: `MatchConfig` (`shared/constants.h`): countdown, gather, warning, gas interval/step,
  **item interval (30 s default; 60 s = change `itemInterval`, or `GameServer::SetItemInterval`)**, round max, result
  time. The next round starts in the same room without reconnecting (unchanged).

### Milestone 4 – physics item pool (implemented)
| Item | Behaviour (server) | Notes |
|---|---|---|
| Gust Cannon | cone 11 m / 28°: push + lift, point blank = ragdoll; pushes bubbles, thrown things; recoil in the air | 6 shots |
| Bubble Cannon | ONE bubble per shot (blowing a new one pops your old one); jump into it to ride it up; 8 s life; pops on any hit or by jumping out; floats out of the gas | 2 shots; max 12 bubbles |
| Gravity Gun | grabs ONE plain built block (rips it out → can collapse a tower), launches it (14 dmg, strong knock); it settles as a loose block | 5 launches; no towers, no reinforced/anchor/terrain |
| Pogo Stick | equipped: landing speed → bounce (×0.78, +3.2 when Space is held, 6.5–20 m/s); no fall damage while held; settles if Space is not held | shared physics (prediction matches) |
| Tower Charge | sticks to the aimed block, 3 s fuse with blinking timer, destroys built blocks in 3.2 m (reinforced/anchor only near the center), knocks players | pillars safe |
| Slime Ball | thrown; 2.6 m slime patch for 12 s; ground grip 6% = sliding | shared physics |
| Emergency Airbag | passive, **rare (2/106)**, once per round: a fall that would kill (void, gas, ≥ 80% HP) inflates a 3×3 bouncy cushion and throws you up | no second one per round |
| Gravity Orb | (did not exist before) thrown; 7.5 m field for 4.5 s pulls players, bubbles, thrown things; tears up to 6 plain built blocks loose as debris that swirls in and hurts | |
| Reinforced / Anchor blocks | as above | |

**Interactions** (work through the shared systems, so new ones need no special code): bubble + gust (steer a bubble /
its rider), gust + pogo/airborne (recoil changes your trajectory), gravity gun + loose blocks (any plain block, debris,
fallen pieces), gravity orb + loose blocks (debris field), tower charge + anchor (supports gone, the anchor holds the
top for 6 s), gravity orb + bubble (pulled in). Gravity gun + slime ball (a slippery projectile) is **not** done.

**Random distribution**: server-side, every 30 s, weighted table in `shared/items.h` (weights sum 106: physics 46,
building 28, classic weapons 20, heal 6, potions 6), **no immediate repeat** of the same item, airbag never twice in a
round. Old items audited: all kept, but the knock stick, snowball, shock bomb (overlap with the gust cannon), pistol,
bow and potions are now rare; sword and grenade stay as the "classic" fallback.

### Milestone 5 – visual and feedback polish (partly)
Done: models for all 10 new items following the owner's reference sheet (blue/white gust cannon with cyan rings,
silver/purple bubble cannon, yellow-black gravity gun with claws + floating held block, red/yellow pogo, red tower
charge with a red digital timer, yellow airbag with a blue arrow, wobbly slime ball, purple orb with shards, stone
blocks with yellow corners / a cyan anchor); HUD icons for all of them; textures for reinforced, anchor and airbag
blocks; effects: wind streaks, iridescent bubbles with a flicker before popping, glossy slime patches, purple gravity
well with rings and spiralling shards, falling pieces with dust on landing and camera shake; 14 new synthesized
sounds; item pop-up with a one-line caption (the sheet's taglines: "Push your enemies!", "Bounce higher!", …);
"KNOCKED!" hint while ragdolling. **Not done**: a broader art-direction pass (characters, terrain style) – see §6.

### Milestone 6 – retention (plan only, as the brief asked)
See §5.

## 3. Networking and authority
Everything new is decided by the server (`GameServer`): reaction states, knockback, bubble capture/ride, grabs and
launches, charge fuse and blast, support checks, falling pieces, slime patches, fields, airbags. Clients send only
intents (`use` slot + aim, `bld` cell, `tut` step in training). New sync: `pl[].ct` (state), `pl[].gb` (held block),
`en[]` (bubbles, slime, fields, falling pieces), `blks` (batched cell changes), `fall` (piece start), events 21–32.
Client prediction uses the same `StepPlayer` with the same modifiers (ragdoll, pogo, slime), so a slide or a bounce
does not jitter; while riding a bubble the client follows the server position. Protocol bumped to **v6** (and the P2P
namespace stays separate per protocol version, so old and new builds never mix).

## 4. Workers
| Worker | Task | Result |
|---|---|---|
| OpenCode (deepseek-v4.1-flash-free, high) | `shared/structure.cpp`: support flood fill + self-check (6 cases) | Done in ~10 min, checks passed. **Review found a bug**: it stopped a fill at the first support, so a later fill of the same structure could miss that support and drop blocks wrongly. Fixed by Claude + a 7th regression case. |
| OpenCode (same) | `server/src/game/bots_physics.cpp`: bots use the bubble (escape the gas), gravity gun (grab + throw), tower charge (on the target's tower) | Done, syntax check clean, reviewed, merged unchanged. |
| Kilo / Cline | not used: every other piece touched the integration classes (`GameServer`, `ClientGame`) or was art, which the brief keeps with Claude. Cline is not installed on this PC. |

## 5. Retention plan (not implemented)
- **Persistence**: reuse `profile` (CrazyGames data module / localStorage). Add `stats: {wins, rounds, bestPlace,
  gasWaves}`, `coins`, `owned: {hats: [...], skins: [...], itemSkins: [...]}`, `daily: {date, goals:[{id,prog,done}]}`.
  `tutDone` is already there. Keep everything optional so old profiles load.
- **Coins**: end-of-round reward from the server's round result (survival time, place, gas waves survived, knock-offs);
  the host's server cannot be trusted for currency in P2P rooms – coins must stay cosmetic-only and capped per round.
- **Daily goals** (3 per day, local date): "Survive 2 gas waves", "Knock 3 players off with the Gust Cannon", "Ride a
  bubble for 5 s", "Build 20 blocks high". The game already emits the needed events (`bfGameEvent` hook exists).
- **Unlocks**: hats/shirts already exist as look parts; item skins would be colour variants of the new models.
  No pay-to-win: no item, stat or drop-rate effects.
- **Shop**: only after the new core has been played and evaluated.

## 6. Status, limits, risks
| Implemented and tested by scripts | all 8 suites green on 2026-12-14: shared tests, server 35/35, items 24/24, vote 15/15, physics 32/32, training 9/9, two browsers 29/29, rooms + bots 24/24, player-hosted rooms 16/16. Browser check: training start card, objective card, gather-phase strip, hotbar icons, first-person models, no console errors. Not clicked through all 8 training steps in the browser (pointer lock and held keys do not work in the preview pane) – the owner's checklist A covers it. |
|---|---|
| Implemented, needs the owner's play-test | everything that is about feel: ragdoll strength, gust range, pogo height, bubble catchability, item balance, training wording |
| Partly | visual identity (items/effects done; characters and terrain look unchanged); ragdoll is a procedural tumble, not joints |
| Not implemented | crouch and stamina (they do not exist in the game); gravity gun + slime combo; shop / coins / dailies (by design); CTR thumbnails (they are made in the CrazyGames dashboard Art tab – the owner's step; the analytics numbers were not changed or used for anything else) |
| Known limits | a structure bigger than 4096 cells is never checked (treated as supported); > 8 falling pieces or > 300 cells crumble to dust; a late joiner does not see pieces already falling; the HUD's next-item bar assumes 30 s; anchors are not highlighted while holding |
| Risks | P2P host = authority: a cheating host could still do anything (unchanged by this update); many falling pieces + debris in a full room has not been profiled on a low-end device |

## 7. Build and run
- Build everything: `build_all.bat` (native server + tests + WebAssembly client into `dist\`).
- Play locally: `play.bat` (two browser windows). The first window starts in the training if its profile is new;
  use `?training=1` / `?notraining=1` to force or skip.
- Tests: `scripts\run_integration_test.bat` (now also `physics_test.mjs` and `training_test.mjs`).
- CrazyGames zip: **not rebuilt** – `dist\crazygames\blockfall-crazygames.zip` is still the Basic Launch build (also in
  the backup folder). Rebuild it with the packaging step in `docs/CRAZYGAMES.md` only after the play-test; nothing uploaded.

## 8. Acceptance checklist for the owner
Use `play.bat` (two windows = two players) unless a line says otherwise.

**A. First minute**
- [ ] New player (private window or `?training=1`): the game opens in the training, not the menu; the card says Start / Skip.
- [ ] Mouse look, WASD, Space work; each objective completes and the next one appears with a sound.
- [ ] The drop to the lower deck costs some health and the health bar shows it; the apple heals it.
- [ ] Building back up with right click works; the gust cannon knocks the dummy off; the airbag saves the jump.
- [ ] "Training complete" → Character page (with the hint) → Done → main menu.
- [ ] Reload: the menu comes directly (no training). Character and name are kept.
- [ ] Skip Training goes straight to the Character page. The Home page has a Training button.

**B. Player physics**
- [ ] Walking/jumping feel unchanged. A punch or snowball only pushes. A point-blank gust, a shock bomb, a sword hit
      with strength, a charge: the target tumbles (ragdoll), bounces off walls, gets up within ~2 s.
- [ ] Both windows show the same tumble at the same place.

**C. Block physics**
- [ ] Blocks snap to the grid; a supported tower never wobbles.
- [ ] Break the bottom of an overhang/bridge: the loose part falls as one piece, lands, dust + shake.
- [ ] Reinforced blocks need 3 hits (tink sound), anchor holds a loose top ~6 s.
- [ ] Charges and grenades never damage spawn pillars or the ground.
- [ ] Both windows see the same collapse.

**D. Items** – each one alone, then: bubble + gust (steer someone's bubble), pogo + gust (shoot down/sideways while
bouncing), gravity gun on a tower block (tower above collapses), gravity orb next to a plain tower (debris), tower
charge under an anchored top.

**E. Match loop** – spawn on pillars; "GATHER BLOCKS – gas in 1:30" strip; warning at 1:15 + siren; gas rises every
45 s; "ABOVE THE GAS!" once; items every 30 s; falling into gas/void eliminates; last one wins; next round without
reconnecting.

**F. Multiplayer** – two windows see each other, items, blocks, collapses, ragdolls the same; closing one window
mid-round does not break the other; rejoining works.

**G. CrazyGames** – loads from the zip build; gameplay start/stop still reported; no console errors; FPS fine with a
few collapses and effects at once.
