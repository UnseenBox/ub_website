# CRAZY KORA (formerly Crazy Goal)

Renamed 2026-10-09. The folder, the site slug (`crazy-goal`) and the LocalStorage keys keep the old name so saves, duel identities and links still work. Since the rename (all of it is now in the git tag `kora-houmas-and-freekicks-v1`, the game was reset on 2026-11-12, see below): 100 houmas in nine chapters (THE HOUMA 1–12, NEW GROUNDS 13–24, CRAZY LEAGUE 25–36, LEGENDS 37–48, STREET KINGS 49–60, NIGHT LEAGUE 61–72, GOLDEN HOUR 73–84, HALL OF FAME 85–96, THE FINALS 97–100) with ground themes (`theme` on a level: street, pitch, beach, court, clay, roof, snow, sunset, night) and ground mechanics (`grass`, `water`, `ice`, `boost`), plus pinball bumpers (`bumper`), spinning turnstiles (`spinner`), gusty fans (`fan`) and leafy hedges (`hedge` walls), ball skins unlocked by stars (`src/ball/Skins.ts`, 27 skins up to 285 stars), a settings screen (sound and music volume, English or Arabic, reset progress), chaptered level select with progress bars and best scores, HUD chapter labels with attempts and star-progress bars, a looping crowd recording as the music (`assets/sfx/bg music.mp3`, on its own volume bus; `src/audio/Music.ts` is an older generated loop that nothing uses any more), layered crowd celebrations with whistle and stadium horn on big goals (`src/audio/SoundLibrary.ts`), and translations in `src/core/i18n.ts` (code writes English; `tr()` swaps it; changing language reloads the page).

**How crazy can you score?**

Street football trick shots in the alleys of the houma. One ball, one goal, one shot: drag back, let go, and get it in any way you can. Off the houses, off the taxi, down the drain, through the window, past the cat. The crazier the route, the bigger the score.

No game engine and no physics library. TypeScript, Vite, Canvas 2D, Web Audio, and nothing else at runtime.

## What is in it

- **Matches, one stadium at a time** (see "One game, built match by match"). Three stars per match, a stadium list with best scores, progress saved. Match 1 is a stadium pitch with a goal.
- **Things in the street:** low walls, leafy hedges (soft bounce), orange crates (dead bounce), the parked taxi (lively bounce, alarm), tyre stacks (throw the ball back faster), pinball bumpers (kick it back harder, with a flash), spinning turnstiles (time your shot), gusty fans (wind that breathes), builder's sand (slows it), a washed-down slope (curves it), manholes (in one, out the other), a delivery scooter (moving, never stops), a pane of glass (bounces a soft shot, breaks for a hard one), a doorbell that opens a shutter, and Mimi the cat in goal.
- **Your last shot stays chalked on the ground**, so you can see what you did and fix it.
- **Crazy Score:** style labels for how the goal went in, a combo multiplier per bounce, a result card.
- Slingshot aiming with a short honest preview, a ball that really rolls, a net that billows, recorded sound effects, pause, mute, instant retry.
- Plays on a desktop and on a phone held upright with the same levels: the pitch is a tall alley.

- **Duels:** challenge a friend by their ID, a tap on a recent rival, or an invite link. Three ways to play: Classic (ten rounds, cards), Quick Clash (five fast rounds, cards), Pure (ten rounds, no cards). Each round is a different street that is the same for both of you, one shot each per round. In Classic and Quick you each hold six cards to play once: three boost your own shot (HARISSA burns through an obstacle, MAGNET pulls the ball into the goal, RUBBER never loses its bounce) and three land on your friend's next shot (MIMI the cat, a half SHUTTER on the goal, SMOKE over the street). Turn based, so you can play together or hours apart. A VS splash opens every duel, goals burst in the scorer's colours, and incoming tricks flash the screen.

Not built yet: spin shots, an endless mode, online leaderboards, in-app purchases, an analytics provider (the event sink exists; see "Analytics and ads"). Settings, music and portal ads are built.

## Modes, progression and economy

One game and one career: one wallet (Kora Coins), one star total, one chosen ball. Duels are the social layer on unseenbox.com (they reuse the same gameplay); the portal build hides them.

All the rules of progress are pure functions with named constants in `src/progression/Progression.ts`, covered by `npm test`:

- **Stars.** Any goal is 1 star; each level sets the Crazy Scores for 2 and 3 (`stars` in level data). The HUD shows the three targets while you aim, and the result card says what the next star needs.
- **Coins are for progress, not farming.** The first clear of a level pays `max(10, score / 100)`; each star a level has ever shown pays 10 once (`paidStars` in the save); the coin hanging in each alley pays 10 once ever (`coin` in the save); replaying a level for nothing new pays 0. Duel streets have no coin.
- **Chapters are the worlds of the campaign and are gated by stars.** The first level of chapter `c >= 2` also needs `10 x (c - 1)` stars; any chapter in which a level already has a goal stays open (grandfathering).
- **Boosts** (HARISSA, MAGNET, RUBBER) are taught by three ability lessons right after the five moves (see "One game, built match by match"); the shop stays hidden until the first match after them, which also hands over one free MAGNET.
- **Balls** unlock by total stars (`src/ball/Skins.ts`). With only a few matches the higher balls cannot be reached yet; how balls unlock as matches grow is an open design question.

The save (`crazy-goal-save`) is at version 2 and is never wiped: `src/save/SaveManager.ts` migrates version 1 and keeps the known fields of a newer version. 

## One game, built match by match

**Reset, 2026-11-12.** The hundred houmas and the Free Kicks mode were removed so the game can be rebuilt as one gameplay style: a stadium with a goal, then match after match that adds objects, areas, obstacles and, later, the free-kick moves (air shots and bend) as abilities the player can also use. Matches are built one at a time and polished before the next one starts (`data/levels/matches.ts`). **Match 1 is the tutorial** (`data/levels/matches.ts`): five short lessons in one stadium, the ball always at the bottom centre, each teaching one move: KICK OFF (straight), CURL IT (bend), LOB IT (air), BANK IT (off a board), FREE KICK (a wall of three, any move). A lesson's `guide` data (`GuideDef` in `src/levels/LevelDefinition.ts`) says which controls to show, and the shot to demonstrate. While a lesson runs (until its first goal) the screen shows: a coach card at the top (`src/ui/GuideCard.ts`: lesson pips, an animated picture of the move, its name, two icon chips), a ghost hand and a flowing dotted line along the real path (`drawGuidePath` in `src/rendering/AimArt.ts`), and a pulsing ring and finger on the control it wants next. After two misses the lesson sets the controls for the player. The rules are in `src/core/Guide.ts`; the lessons are checked by `src/levels/levels.validate.test.ts` (the shown shot scores, the wall stops a straight shot, a curler works on both sides).

The free-kick moves are part of the one gameplay style (`src/physics/Flight.ts`): **AIR** lofts the ball (it has a height and flies over anything lower than it, such as the wall, and still scores under the crossbar) and **BEND** curls it round the wall (a sideways pull that turns the velocity, fades out when the ball is slow, and stops at the first touch). Both run inside `PhysicsWorld.stepBody`, so the aim preview and the validation sweep fly exactly like the real ball. The controls (`src/ui/KickControls.ts`) are pictures with no words: two round buttons (ball on the ground, ball over a defender) and a bend dial with a live curve that snaps to straight and to full bend. They sit bottom centre on a phone and bottom left on a wide screen. Goals earn OVER THE WALL and BANANA SHOT labels.

**The ability lessons** (levels `ability-fire`, `ability-magnet`, `ability-rubber`, `series: 'abilities'`, `guide.boost` in `data/levels/matches.ts`) have no text, only a demonstration on the real pitch. The ability is already on the ball for free (and put back after every shot; the wallet is never touched). While the ball waits, a ghost plays the same shot twice in a loop (`src/rendering/DemoArt.ts`): first without the ability, a pale ball that fails with a red cross, then with it, a glowing ball that scores with a green tick, with what the ability did marked on the way: a flame where HARISSA burned through the board, the goal's rings and bolts as MAGNET grips, a ring at the bounce where RUBBER kept its speed. Both flights are recorded by `traceShot` (`src/levels/sweep.ts`), the same headless physics the validation uses. The coach card shows an animated picture of the same thing (`MOVE_ART` in `src/ui/KickIcons.ts`). `levels.validate.test.ts` checks that each shown shot fails without the ability, scores with it and has no fluke neighbours.

**The stadium** is `roundedRect` in `data/levels/shapes.ts`: a pitch with rounded corners (an `explicit` boundary, so there is no wedge by the goal), ad boards whose panels run on round the corners, a low kerb along the near end, touchlines and corner flags (`paintPitchLines`), a running track, oval stands with the crowd following the bowl, floodlights, a players' tunnel and the big screen (`paintStands` in `src/rendering/ArenaArt.ts`).

**Layout.** On a narrow screen the camera fits the pitch between a strip for the coach card and coins above it and a strip for the controls below it (`pad` in `Camera.setFrames`), the boosts become a row of chips above the free-kick dock, and the coach card keeps left of the coin counter, so nothing is drawn over the pitch. On a wide screen the controls sit over the stands either side, the coach card top right and the coin counter top left. The stadium and balls sheets (`.sheet`) are never wider than the room inside the screen's padding.

**The campaign: 40 matches.** Match 1 is the tutorial (eight lessons), matches 2 and 3 are in `data/levels/matches.ts`, and matches 4 to 40 are in `data/levels/campaign.ts`, in seven worlds, each a different idea on a different ground (`theme`, `surface`, `boundary` outline and `mechanics` all differ):

| World | Matches | What is new |
| --- | --- | --- |
| GROUND RULES | 4-8 | the ground changes the ball: ice, sand and puddles, a slope, boost strips, a gust of wind |
| STREET OBJECTS | 9-14 | things in the way: tyres, a manhole that teleports, a pane of glass, a doorbell that opens a shutter, a taxi, hedges |
| KEEPERS AND MOVERS | 15-20 | timing: a scooter, Mimi the keeper (a lob flies over her), a turnstile, bumpers, a spinning market, night traffic |
| WEATHER | 21-25 | wind, snow, rain and heat, each pushing the ball |
| AFTER DARK | 26-30 | night streets: bumpers, sewer pipes with spinners, a hedge maze, frozen ground, the keeper again |
| ROOFTOPS AND HARBOUR | 31-35 | a tin roof, the tide, a conductor's spinners, the docks, a carousel |
| BIG MATCHES | 36-40 | everything at once, ending on THE FINAL WHISTLE |

Every match is checked by `src/levels/levels.validate.test.ts` (it can be scored, it has at least three routes, a three star route exists), and its two star thresholds come from sweeping it with every kind of shot (`src/levels/stars.test.ts` prints them). A lofted ball flies over Mimi and over a scooter (`clear` on their bodies), so the free-kick moves matter in the campaign too. The matches came from the old hundred houmas (kept in the git tag below), picked for variety and eased where they were too tight for the new moves.

Everything removed is in git: `git checkout kora-houmas-and-freekicks-v1` (the commit just before the reset) has the 100 houmas, the Free Kicks mode, the Daily Kick, `window.CrazyKoraShell` and `docs/FREE_KICKS.md`.

## Install, run, build

```bash
npm install
npm run dev       # http://localhost:5191
npm test          # fast tests, a few seconds
npm run test:levels  # the slow level sweeps: after physics, Level, mechanic or level changes, and before a release
npm run test:all  # everything
npm run build     # type check, then build to dist/
npm run preview   # serve dist/ on http://localhost:4191
```

## Deploy

`dist/` is a static site with relative paths (`base: './'`), so it runs from any folder.

- **Vercel / Netlify:** framework preset Vite, build command `npm run build`, output `dist`.
- **itch.io and HTML5 portals:** zip the *contents* of `dist/` so `index.html` is at the root of the archive.

## CrazyGames

`npm run build:crazygames` builds the portal edition into `dist-crazygames/` (same sources, `VITE_PORTAL=crazygames`), and `crazy-kora-crazygames.zip` packs exactly that for the Developer Portal (User → Submit a game → upload the zip).

What the portal edition changes, all behind `src/portal/Portal.ts`:

- **Duels are hidden.** Their server lives on unseenbox.com, so the menu tile, the invite flow and the `?duel=` link do nothing in this build. Solo play (matches, shop, balls) is untouched.
- **SDK v3** (`src/portal/Portal.ts`): loaded dynamically with a timeout, `init()` in the background, every call guarded. Outside `local` and `crazygames` environments it stays off, so the itch build behaves byte-for-byte as before.
- **Loading:** `loadingStart` at boot, `loadingStop` on the first painted menu.
- **Gameplay signals:** `gameplayStart` on PLAY / level select / resume / duel shots, `gameplayStop` on pause / level list / menu / goal / duel waits. First start measures ~6 MB initial download (limit 50, 20 for the mobile homepage).
- **Midgame ads** at the one natural break: tapping NEXT MATCH after a goal. The game freezes (no input, muted, shop hidden, no pause card) until `adFinished`/`adError`, then the next street loads. Never in duels, never mid-shot. Too-early requests are ignored by the SDK itself.
- **Rewarded ads** at two moments of need (a free MAGNET after four misses on a match, doubled coins on a first clear; see "Analytics and ads"), with a 90 s cooldown, always with the coin shop standing as the no-ad alternative. No reward on `adError`, ever.
- **Housekeeping the QA checks:** tab-hide auto-pauses, no external assets (font, sounds and art are all bundled), no `alert`/`prompt`, no custom fullscreen button, English default with Arabic switch, physics on a fixed 240 Hz step (consistent on 144/165 Hz screens).

`npm run dev` serves the plain build. Locally the SDK starts in `local` mode by itself, so ad calls show test overlays; no query parameter is needed.

## Y8

`npm run build:y8` builds the Y8 edition into `dist-y8/` (same sources, `VITE_PORTAL=y8`, settings in `.env.y8`). Zip the *contents* of `dist-y8/` (so `index.html` is at the archive root) and upload it in the Y8 Developer Portal.

Before building, put the two IDs from the portal (your game > SDK Initialization) into `.env.y8`:

- `VITE_Y8_APP_ID`: turns the SDK on. Empty means the build skips the SDK and plays on without it.
- `VITE_Y8_GAME_ID`: turns ads on. Empty means no ad is ever offered.

What the Y8 edition changes, all behind `src/portal/Portal.ts`:

- **Duels are hidden**, as on CrazyGames (their server lives on unseenbox.com).
- **SDK 2.0** is loaded async from `cdn.y8.com` and initialised once on the `y8sdk.ready` event. `autoLogin` is off: the game needs no account, guests play everything.
- **Ads use `showAd`.** The midgame break (`type: 'next'`) sits where the CrazyGames one does (tapping NEXT MATCH, 180 s apart); rewarded breaks (`type: 'reward'`) are the same two offers as before. The game freezes and mutes in `beforeAd` and resumes in `afterAd`, so a skipped or capped break never leaves it paused. A reward is granted only from `adViewed`, never on dismiss, cap or error. If the SDK stays silent for 15 s the game carries on.
- **Pause and mute on leaving:** the tab being hidden or the frame losing focus pauses play and mutes audio, as Y8 requires. A blocked SDK or ad blocker changes nothing else.
- Not wired (not needed for the submission): login UI, cloud saves, leaderboards, achievements.

## Controls

| Input | Action |
| --- | --- |
| Press and drag back, release | Aim, set power, shoot. The press can be anywhere, not only on the ball |
| Click or tap after a miss or a goal | Retry at once; the same press starts the next pull |
| R | Instant restart |
| Space or Enter after a goal | Next alley |
| Esc | Cancel a pull, otherwise pause |
| M | Sound on or off |
| F3 | Debug overlay (development builds) |

Touch uses the same code path as the mouse through Pointer Events. On screen there is a pause button, and retry and next buttons under the result card.

## How it fits together

```
data/levels/matches.ts   the tutorial, matches 2 and 3 (plain data)
data/levels/campaign.ts   matches 4 to 40 (plain data)
src/
  core/        Game (state machine), GameLoop, Time, EventBus
  progression/ Progression: every rule of stars, coins, gates and unlocks (pure, tested)
  analytics/   Analytics: a subscriber on the EventBus (console in dev, no-op in production)
  input/       InputManager + Pointer, Keyboard, Touch
  physics/     RigidBody, Collision, CollisionResolver, SpatialGrid, PhysicsWorld
  ball/        Ball, ShotController, TrajectoryPreview, BallTrail
  goal/        Goal, GoalNet, GoalDetector, GoalCelebration
  levels/      LevelDefinition, Level
  mechanics/   Mechanic (base) + Tyre, Bumper, Spinner, Fan, Pipe, Zones (Sand, Slope), Scooter, Glass, Bell, Cat
  scoring/     ShotAnalyzer, StyleRecognizer, ScoreSystem
  feedback/    Feedback: every event turned into sound, particles, camera, time
  particles/   ParticleSystem, Popups
  audio/       AudioManager, SoundLibrary
  rendering/   Renderer, Camera, ArenaArt, MechanicArt, GoalArt, BallArt, AimArt
  ui/          HUD (canvas), Overlay (title, level list, pause, result buttons: DOM)
  save/        SaveManager
  debug/       DebugOverlay, TestHooks
```

Three rules hold it together:

1. **`Level` is headless.** It owns the physics world and the mechanics and knows nothing about drawing, sound or the player. A script can build one and fire a thousand shots at it, which is how levels are validated.
2. **`Game` decides what happened** (launch, bounce, goal, miss, reset) and announces it on the `EventBus`.
3. **`Feedback.ts` decides how it feels.** Sound, particles, shake and hit stop all live there, so tuning the juice never touches gameplay.

The shot states are `menu → ready → aiming → flight → goal | missed → ready`.

## Physics

The world is top down. The alley is 700 units wide; 40 units are shown to the player as one metre.

- **Fixed step, 240 Hz**, so nothing tunnels. Rendering interpolates between steps.
- **Shapes:** circles and boxes; boxes can be rotated.
- **Static bodies** live in a `SpatialGrid`. **Movers** (the scooter, the cat) are kinematic: they follow their own path, and the ball bounces off them in their frame of reference, so a scooter coming at the ball adds its pace.
- **Response** (`CollisionResolver.ts`): restitution along the normal, fading at low speed so the ball settles; Coulomb friction on the contact slip.
- **Rolling:** a fixed deceleration plus proportional drag. Hard shots carry, slow balls stop instead of creeping.
- **Fields** (the slope) add to `body.ax / ay`, which the integrator applies and clears each step.

The aim preview runs the same `stepBody` on a ghost ball. It shows the start of the shot and the first touch only; it does not follow pipes or slopes, so later alleys are harder to read by design.

Feel is tuned in `BALL_TUNING` (`ball/Ball.ts`), `SHOT_TUNING` (`ball/ShotController.ts`), the `BLOCKS` table in `levels/Level.ts`, and the constants at the top of each mechanic.

## Adding a level

1. Add an entry to `CAMPAIGN` in `data/levels/campaign.ts`: where the ball starts, the goal, `walls`, `mechanics`, and the scores for two and three stars.
2. Run the game and call `__cg.sweep(n)` in the console, where `n` is its number. It fires every angle at several powers at a private copy of the level and lists the shots that score, with bounce counts and which mechanics they used. An empty list means the level is impossible; if every hit looks the same, it has only one answer.

## Adding a mechanic

1. Add its shape to the `MechanicDef` union in `levels/LevelDefinition.ts`.
2. Write a class in `src/mechanics/` extending `Mechanic`. Override only what it needs: `move` (every step), `contact` (the ball hit one of its bodies), `after` (after the ball moved), `reset` (new shot), `tick` (animation). Announce what it did through the `sink`.
3. Add one `case` to `Level.addMechanic`.
4. Draw it in `rendering/MechanicArt.ts`: `drawMechanicGround` if it lies flat, `drawMechanicSolid` if it stands up (set `sortY` so it sorts against the ball).
5. Give it a sound and particles in the `MECHANIC` handler of `feedback/Feedback.ts`, and a style label in `scoring/StyleRecognizer.ts` if it deserves one.

No core system changes.

## The goalkeeper

`mechanics/Cat.ts`. She sees only what the player sees: she watches the ball's current line, and after a reaction delay runs to where that line crosses hers, at a limited speed and acceleration. She cannot read a bounce before it happens. A new keeper is a new `speed` in level data, or a new class with a different `move`.

## Scoring

`ShotAnalyzer` records the facts of a shot. `StyleRecognizer` turns facts into labels, each with points. `ScoreSystem` adds them, applies the combo, and awards stars.

```
Crazy Score = (GOAL 1000 + style bonuses) x (1 + 0.15 per bounce)
```

Banks are worth 100 / 300 / 800 / 1500 for 0 to 3 bounces and 2400 and up beyond that. Using something in the street adds its own label (BOING, PINBALL WIZARD, SPIN DOCTOR, WIND RIDER, HEDGEHOPPER, BOING BOING, OFF THE TAXI, PIPE DREAM, SMASH AND GRAB, DING DONG, SCOOTER ASSIST, OFF THE CAT...), three different ones in a shot is a CHAIN REACTION, and there are labels for how it was struck (BOOMERANG, PERFECT, ROCKET, JUST ENOUGH, IN OFF THE POST). A new label is one more rule in `recognizeStyles`.

## Duels

A duel needs a server, and the only one is the UnseenBox website (`D:/DEV/UnseenBox_website`): `app/api/duel/route.ts` and `lib/duel/store.ts`, with two tables in its Neon database (`duel_players`, `duels`). Duels are versioned: version 2 (ten rounds, no mode) still plays as Classic; new duels store their mode too. The game calls `/api/duel` on its own origin, so duels work when the build is served from unseenbox.com and nowhere else; on itch.io or a portal the lobby says so and the rest of the game is unaffected. In development Vite proxies `/api` to the site running on port 3210.

How it works:

- **Identity.** The first time the lobby opens, the server issues a six character ID and a secret. Both are kept in LocalStorage. The ID is what a friend types; the secret proves you are you. There are no accounts.
- **Rounds.** `data/duel/rounds.ts` holds the streets: what stands in each one, where the ball starts and where the goal is. A duel's seed picks and orders ten of them, the same for both players. Nothing is placed by the players.
- **Shots.** A duel street allows one shot (`shotRule: 'single'`). The outcome, the recorded path, the card played and what the street did (`events`, `movers`) go to the server.
- **Cards.** `src/abilities/Cards.ts` lists the six. A boost changes the physics of your own shot and lives in `Level` (`arm`, `magnetField`, the burn and rubber code in `step`); the aim preview uses the same magnet field, so the dotted line bends the way the ball will. A trick changes the other player's next street and lives in `buildDuelLevel` (the cat, the shutter) or is only drawn (`Game.smoke`). Each card is played once per duel, one per round; the server voids a card played twice.
- **Replays.** Your friend's shot is shown by moving the ball along their recorded path, not by running the physics again, so both players always see the same thing whatever their browser. The recorded events put the street through the same motions: the pane breaks, the shutter lifts, the burnt crate goes.
- **Order of play** is one function, `nextStep` in `DuelController.ts`: take your shot of the round, wait for theirs if it is not in, watch it, move on. A round opens once both shots of the one before are in, which is also what makes a trick land on the right shot.

The server stores each shot once and never lets a slot be overwritten. It does not re-run the physics, so it trusts the client about whether a shot went in: this is a scoreboard between friends, not an anti-cheat system. Duels from before the cards (five rounds, with traps) are no longer listed.

To add a street, add a template to `DUEL_TEMPLATES` and check it with `__cg.duelWays('<id>')` in the dev console, which counts the test shots that score on it (with a boost or a trick too, if asked). To add a card, add it to `CARDS`, to the server's `CARDS`, give it its behaviour in `Level` or `buildDuelLevel`, its look in `AbilityArt.ts` and its icon in `DuelUi.ts`.

## Sound

The effects are recordings, not synthesis. They come from two CC0 packs by Kenney (Impact Sounds, Interface Sounds; see `src/assets/CREDITS.txt`). `scripts/build-sfx.py` picks the clips the game uses, trims and levels them, and packs them end to end into one mono MP3, `src/assets/sfx.mp3` (needs ffmpeg), with `src/assets/sfx.json` saying where each starts. One file means one download and one decode. `src/audio/budget.test.ts` holds the size limits of the sounds; the music and the ability sounds are only downloaded once play has started (`src/audio/lateAudio.ts`).

`SoundLibrary.ts` decides what plays when: it layers clips (a ball thump under whatever was hit), picks a heavier recording for a harder hit, and detunes each play slightly so repeats do not sound stamped. Three things are still synthesised: the taxi alarm and the scooter horn, which are electronic in real life, and the cat, for which there is no recording yet.

To change a sound, edit the `SOUNDS` table in the script (game sound, pack, file, number of variants), run it against the unzipped packs, and rebuild. To use your own recording, point an entry at your file.

## Testing without a human

In development builds `window.__cg` drives the game deterministically. Call `__cg.game.loop.stop()` first so only your steps advance time.

```js
__cg.level(7)          // jump to an alley, locked or not
__cg.shoot(-120, 0.8)  // angle in degrees (-90 is straight up the alley), power 0 to 1
__cg.step(1.5)         // advance 1.5 seconds without waiting for frames
__cg.info()            // state, ball, score, style lines
__cg.sweep(7)          // every scoring shot on alley 7
```

The dev server also accepts `POST /__poster/<name>` with a JPEG body and writes it to `.shots/`, which is how the game's own canvas is captured for checking; `POST /__poster` writes `poster.jpg`.

## Analytics and ads

**Analytics** (`src/analytics/Analytics.ts`) is a subscriber on the `EventBus`. It turns eight career events into a funnel: `level_start`, `level_goal` (stars, score, attempts, first clear), `level_gate_blocked`, `fk_stage_end`, `daily_done`, `boost_used`, `ad_offer` and `ad_done`. Events carry numbers, ids and flags only. A development build logs them to the console (`[analytics] ...`); a production build uses a no-op provider and sends nothing until the owner picks a provider and passes it to `analytics.setProvider`. This is what tunes `GATE_PER_CHAPTER`, the coin values and `STUCK_MISSES`.

**Ads** sit behind `src/portal/Portal.ts` (see "CrazyGames"). Rewarded ads are offered only where a player wants help, only in solo play, never during aiming, flight or a celebration, never in a duel, and they share one 90 second cooldown:

- **Stuck assist.** After 4 misses on one match (`STUCK_MISSES`), a chip under the boost cards offers a free MAGNET for an ad. The coin shop stays the no-ad way.
- **x2 COINS.** On the result card of a level's first clear, an ad doubles the coins that clear paid, once.
- The old pause-menu +30 coins offer is switched off (`PAUSE_REWARD_ENABLED` in `Progression.ts`).

No reward is ever granted on `adError`.
