# CRAZY KORA: MATCHDAY makeover (design)

Written 25 Nov 2026 from the CrazyGames Basic Launch dashboard (18–24 Nov) and a read of the code.
The implementation plan is `docs/superpowers/plans/2026-11-25-matchday-makeover.md`.

---

## 1. Where we are

### The scorecard (each platform needs 9 of 15 to pass)

| | Avg playtime | D1 retention | Gameplay conversion | Total |
|---|---|---|---|---|
| **Desktop** | 4m53s → 2 (3 at 5m34s) | 1.52% → 2 (3 at 2.82%) | 66.85% → 3 (4 at 66.95%) | **7 / 15** |
| **Mobile & tablet** | 4m57s → 3 (4 at 6m44s) | 0.97% → 2 (3 at 3.03%) | 37.43% → 2 (3 at 41.91%) | **7 / 15** |

### The funnel (all devices)

| Step | Players | Share of visits |
|---|---|---|
| Game visited | 2,427 | 100% |
| Loading started | 1,596 | 65.8% |
| Playing started | 1,343 | 55% |
| Played 1 min | 1,178 | 48.5% (this is "gameplay conversion") |
| Played 10 min | 209 | **8.6%**: 5 of 6 players leave between minute 1 and minute 10 |
| Played 30 min | 21 | 0.9% |

Other signals: returning users 2.47% (bottom 20%), D1 1.25% (bottom 20%), rating 7.8 from 37 votes (people who stay like it),
average loading time 4.5 s and **rising** (2.8 s → 6.3 s over the week), crash rates fine (0.17% / 0.23%).

### Targets for the makeover

| | Playtime | D1 | Conversion | Total |
|---|---|---|---|---|
| Desktop | ≥ 6m00s → 3 | ≥ 3.0% → 3 | ≥ 70% → 4 | **10** |
| Mobile | ≥ 7m00s → 4 | ≥ 3.1% → 3 | ≥ 45% → 3 | **10** |

Funnel targets: played 1 min ≥ 55% of visits, played 10 min ≥ 15% of visits.

---

## 2. Why players leave

1. **Every match looks and plays the same.** All 40 matches are a small walled box seen in one frame, one ball, one
   shot, and a score number to beat (7,000 / 12,000). The walls change shape; the game does not. There is no football in
   it: no players, a cat in goal, a taxi on the pitch. The novelty runs out around minute 5, which is exactly where the
   funnel falls off a cliff.
2. **The first minutes are school.** Match 1 is eight lessons (straight, bend, air, bank, free kick, then three ability
   lessons) with a coach card, before the first real match. An average session (4m55s) is roughly the tutorial plus two
   matches.
3. **More meta did not help.** The 23 Nov update added club level, Street League, bonus objectives, boss matches and
   Frenzy. It is only in the last day or two of this data, so it is not proven either way, but by design it acts on
   players who already stay, and 83% of players leave before minute 10. Meta cannot fix a core that stops being
   interesting.
4. **The levers that work on conversion and D1 were never shipped.** From `FULL-LAUNCH-PLAN.md`: Step 5 (cut the
   download), Step 6 (new players land straight in the game), Step 7 (cloud save) and Step 8 (daily reward) are not in
   the code. The build still downloads 7.5 MB, including a 3.1 MB music file, a 1.4 MB WAV sound sheet and a 1 MB goal
   cheer, which matches the rising load time.

---

## 3. The makeover in one paragraph

**Keep the kick, change the game.** Every level becomes a **match moment** on a real, bigger pitch with **players on
it**: your teammates, their defenders and a real goalkeeper. You still drag back and let go, curl it, lob it and bank it
off the boards, and the boosts still work. What is new is that the ball can go **to a teammate**: if he controls it, you
kick again from his feet. So a level is a short move (pass, pass, shoot) instead of one trick shot. The stadium grows as
you go up: five stadiums from a neighbourhood ground to the World Final, each one bigger, louder and with a longer pitch
that the camera follows. The "crazy" stays: the club cat escapes onto the pitch, sprinklers come on, a mower crosses
midfield, the ultras' drums fall on the grass. The first goal is scored within 10 seconds of the game loading, there is
no tutorial screen, and there are two reasons to come back tomorrow: a daily match and a gift calendar.

---

## 4. What stays and what goes

**Stays (the mechanics):** slingshot aim and power (`ShotController`), AIR and BEND (`Flight.ts`), the boards and
bounces, the aim preview, all ground mechanics (grass, water, ice, sand, boost, slope, fan), bumpers, spinners, tyres,
glass, pipes, the scooter mover, the goalkeeper AI, HARISSA / MAGNET / RUBBER, Crazy Score and style labels, coins,
store, ball skins, club level, duels (web build only, untouched), the portal layer, the fixed 240 Hz physics, the
headless `Level` and the sweep validator.

**Goes:**
- The 40 walled matches (`data/levels/campaign.ts`) and the 8 tutorial lessons. Tagged in git first
  (`kora-walled-matches-v1`), like the houmas before them.
- The coach card (`GuideCard`). Teaching happens on the pitch with the ghost hand only.
- Star gates between worlds. A level opens when the one before it has a goal (or was skipped).
- STREET LEAGUE from the menu (code stays behind a flag). FRENZY becomes GOAL RUSH.
- Per-match bonus table and hint table keyed by old ids (`bonus.ts`, `hints.ts`).

---

## 5. The new game

### 5.1 A chance (one level)

A chance is a pitch, a goal with a keeper, your player on the ball, 0–3 teammates, 0–6 defenders, maybe a crazy
element, and a number of **touches** (kicks allowed, the shot included, default `1 + teammates`, max 5).

What one kick can do:
- **Goal**: the chance is won.
- **Pass**: the ball reaches a teammate who is open, slow enough and low enough to control (within 44 units of him,
  height ≤ 70, speed ≤ 1100). He stops it at his feet, the camera glides to him, and you kick again from there.
  The player who just passed becomes a teammate you can pass back to (give-and-go).
- **Anything else** (the ball stops, the keeper saves, it goes over): the chance is lost and restarts at once, like a
  retry today.

Rules that keep it fair and readable:
- Teammates have no body: a ball that is too hot runs past them ("TOO HOT!"). With one touch left, teammates stop
  calling for the ball (no ring) and cannot receive.
- Defenders are solid. A ball that hits one bounces off it, honestly, and can still go in ("OFF THE DEFENDER").
- A lofted ball flies over anyone lower than it, exactly as it flies over the wall today.
- Nothing is random. Every mover is deterministic, so the validator can prove every chance.

### 5.2 The people on the pitch

All footballers are drawn top-down on the canvas: shoulders, head, kit colours, a shirt number, a shadow, and poses
(idle sway, run, calling for the ball with an arm up, kick, celebrate, dive). Your club is **KORA FC** (yellow shirts,
green shorts). Each opponent is a fictional club with its own kit (section 5.8).

| Who | Behaviour | Def |
|---|---|---|
| Teammate | stands and calls for the ball (pulsing ring under him, green when your aim line reaches him) | `{ type: 'mate', x, y }` |
| Runner | sprints along a line once the chance's first kick is struck; lead him | `mate` + `run: { x, y, speed }` |
| Defender, stand | stands still | `{ type: 'rival', x, y }` |
| Defender, patrol | shuffles between two points (scooter motion, reset each chance) | `act: 'patrol', to, speed` |
| Defender, press | after each pass, steps `step` units toward the ball | `act: 'press', step` |
| Defender, jump | a wall player who jumps when a lofted ball comes near (blocks lobs near him) | `act: 'jump'` |
| Defender, slide | lunges at a ground ball that passes close | `act: 'slide'` |
| Goalkeeper | today's keeper AI, as a person: reaction, speed, a dive; `standOff` puts him off his line (lob him) | `{ type: 'keeper', speed, standOff? }` |
| Mimi | the club cat. In goal (today's `cat`) or loose on the pitch (`rival` with `look: 'mimi'`) | |

Sizes: footballer radius 22 units, ball radius 18, a defender blocks a ball lower than 62 (like the wall), a keeper
blocks a ball lower than 72. 40 units are one metre.

### 5.3 Three stars, three clear goals

Each star slot is its own goal and is remembered on its own once earned:

1. ★ **Score.**
2. ★ **Crazy Score** at least the chance's target (one number, set from the validator's routes).
3. ★ **The crazy task**: one short goal shown as an icon chip, e.g. CURL IT IN, LOB THE KEEPER, ONE-TWO, USE EVERY
   TEAMMATE, SOLO GOAL (score with your first kick), LONG BALL, THROUGH BALL, OFF THE POST, CLEAN (touch no defender).

New style labels for Crazy Score: PASS (+150 each), LONG BALL (+400, an air pass of 12 m or more), THROUGH BALL (+500,
to a runner), ONE-TWO (+600), TIKI-TAKA (+800, three or more passes), OFF THE DEFENDER (+600), LOB THE KEEPER (+700),
BANK PASS (+300, a pass off a board). The existing labels and the bounce combo stay.

### 5.4 Stadiums that grow

The world is the stadium. Each one is bigger, with more stands, more crowd and more life around the pitch (photographers
behind the goal, ball boys, a coach in the technical area, subs warming up: decoration only).

| Tier | Stadium | Pitch (units) | Pitch (m) | Camera | Look |
|---|---|---|---|---|---|
| 1 | THE HOUMA GROUND | 760 × 1000 | 19 × 25 | whole pitch on screen | one low stand, day |
| 2 | TOWN GROUND | 1000 × 1400 | 25 × 35 | follows the play | two-tier stands, afternoon |
| 3 | CITY STADIUM | 1200 × 1800 | 30 × 45 | follows | full bowl, night, floodlights |
| 4 | NATIONAL ARENA | 1400 × 2100 | 35 × 52.5 | follows | roofed bowl, weather (rain, snow, wind) |
| 5 | WORLD FINAL | 1600 × 2400 | 40 × 60 | follows | giant bowl, gold, fireworks |

Coordinates stay as today: the goal is at the top, the goal line is `y = 170`, the pitch is centred on `x = 800`, the
goal is 220 wide. A full-power ground ball rolls about 2,800 units, so every pitch is reachable.

### 5.5 The camera

- Tier 1 frames the whole pitch, as today.
- Tier 2 and up **follow**. The scale is fixed for the whole chance (so a finger pull always means the same power), and
  the view is about 900 × 1150 units on a phone and 1500 × 1150 on a wide screen.
- Before the first kick of a chance (first attempt only), a 1.1 s **establishing pan** from the goal to the ball shows
  the situation. Any touch skips it.
- While aiming the view sits on the kicker, a quarter of a screen toward goal; in flight it leads the ball; on a pass it
  glides to the receiver; on a goal it goes to the net.
- **Edge pointers**: an arrow at the screen edge for the goal and for each open teammate that is off screen.

### 5.6 The crazy elements (new looks on old mechanics)

| Element | Mechanic underneath | First seen |
|---|---|---|
| Sprinklers on (puddles) | `water` | 1-7 |
| Mimi loose on the pitch | `rival` patrol, `look: 'mimi'` | 1-9 |
| The groundsman's mower | `scooter`, `look: 'mower'` | 2-4 |
| Mud after rain | `sand`, `look: 'mud'` | 2-7 |
| Ultras' drums on the grass | `bumper`, `look: 'drum'` | 2-11 |
| Rotating sprinkler arm | `spinner`, `look: 'sprinkler'` | W3 |
| TV camera buggy on a rail | `scooter`, `look: 'camera'` | W3 |
| Pitch invader (chicken costume) | `rival` patrol, `look: 'invader'` | W3 |
| Rebound nets on the training pitch | `tyre`, `look: 'rebounder'` | W3 |
| Storm gusts | `fan` | W4 |
| Frozen pitch | `ice` | W4 |
| The players' tunnel (in one end, out the other) | `pipe`, `look: 'tunnel'` | W5 |

### 5.7 The first 60 seconds

- **0 s**: splash (as today, at least 1.1 s), `loadingStop`.
- **~1.5 s**: a fresh player (no goal ever) skips the menu. Chance 1-1 is on screen, `gameplayStart` is sent, the ghost
  hand loops "drag back, let go" toward the corner. Sound unlocks on the first touch.
- **~5–10 s**: first goal. GOOOOL banner, crowd, confetti, +coins. Auto-advance.
- **1-2**: a teammate raises his arm. The ghost shows a pass to him, then the shot. Passing is learned by doing it once.
- **1-3**: the curl control pops in with a NEW badge, ghost demo. **1-4**: the lob control pops in the same way.
- **~2 min**: five chances done, the map shows World 1 at 5/12. GOAL RUSH unlocks after 1-6.
- **~7 min**: HOUMA CUP FINAL, trophy, and the reveal of a bigger stadium: "NEW STADIUM: TOWN GROUND". The next chance
  opens there with the establishing pan.

Boosts are introduced one at a time in World 2 (HARISSA 2-1, MAGNET 2-5, RUBBER 2-9) with today's ghost demo, not as
three lessons in a row. The store opens after World 1.

After 4 misses the free-MAGNET-for-an-ad offer appears (today's rule). After 8 misses a **SKIP** chip appears (first
skip free, then a rewarded ad): a stuck player never quits on a wall.

### 5.8 Opponents

Fictional clubs, each with a kit that contrasts with KORA FC yellow: DERB LIONS (red), SOUK STARS (blue), MEDINA UNITED
(purple), PORT SHARKS (teal), ATLAS CITY (sky blue), RIVERSIDE (black and white), CORNICHE FC (orange), OASIS ROVERS
(dark green), NORTH STAR (navy), DESERT EAGLES (sand and brown). Keepers wear grey (yours) or pink (theirs).

### 5.9 World 1: THE HOUMA GROUND (tier 1, 19 m × 25 m)

Positions are in metres: `x` from the goal's centre (right is +), `y` out from the goal line. These are starting
layouts; the validator decides the final numbers, the idea of each chance stays.

| # | Name | Ball | Teammates | Defenders / extras | Keeper | Touches | Teaches | Task (★3) |
|---|---|---|---|---|---|---|---|---|
| 1-1 | FIRST TOUCH | (0, 9) | none | none | slow (110) | 1 | shoot (ghost) | ROCKET |
| 1-2 | PASS AND SHOOT | (-3, 16) | (4.5, 8) | stand (-1.6, 8.5) | 160 | 2 | pass (ghost) | CLEAN |
| 1-3 | CURL IT | (2, 14) | none | wall of 2 at y 9 | 150 | 1 | curl (NEW) | CURL IT IN |
| 1-4 | CHIP IT | (0, 13) | none | stand (2, 9) | 140, 5 m off his line | 1 | lob (NEW) | LOB THE KEEPER |
| 1-5 | OFF THE BOARDS | (-5, 18) | (-6, 6) | stand (-5.5, 12), (-3, 9) | 160 | 2 | bank pass | BANK PASS |
| 1-6 | THE SWITCH | (-6, 17) | (6, 9) | stand line (-4, 13), (-2, 11), (0, 9) | 160 | 2 | air pass | LONG BALL |
| 1-7 | SPRINKLERS | (0, 20) | (-6, 8) | water x −4..4, y 9..13 | 160 | 2 | ground matters | AIR SHOT |
| 1-8 | ONE-TWO | (-2, 16) | (3.5, 11); you run to (-1.5, 7) after passing | stand (-1.8, 11.5) | 170 | 3 | give-and-go | ONE-TWO |
| 1-9 | MIMI'S ESCAPED | (0, 15) | (-5, 9) | Mimi runs (-7, 6) ↔ (7, 6) at 220; stand (2.5, 10) | 170 | 2 | timing | OFF THE POST |
| 1-10 | THE PRESS | (0, 18) | (-5, 11), (5, 10) | press (-2, 13) and (2, 12), step 2.5 m | 180 | 3 | play quickly | SOLO GOAL |
| 1-11 | TIKI-TAKA | (0, 20) | (-6, 14), (6, 12), (-3, 6) | stand (-3, 16), (2, 15), (0, 10), (3, 6) | 180 | 4 | combine | USE EVERY TEAMMATE |
| 1-12 | HOUMA CUP FINAL (boss, vs MEDINA UNITED) | (-4, 21) | (5, 15); runner (-6, 10) → (-3, 5) at 300 | wall of 2 at (-1.5, 12); press (3, 17); patrol (-6, 7) ↔ (0, 7) at 160 | 220 | 3 | everything | THROUGH BALL |

### 5.10 World 2: TOWN GROUND (tier 2, 25 m × 35 m, follow camera)

| # | Name | Ball | Teammates | Defenders / extras | Keeper | Touches | New | Task (★3) |
|---|---|---|---|---|---|---|---|---|
| 2-1 | HARISSA | (0, 16) | none | ad board across the box at (0, 6), 8 m wide | 180 | 1 | HARISSA demo | BURN THROUGH |
| 2-2 | THROUGH BALL | (-3, 26) | runner (6, 20) → (2, 9) at 320 | stand (1, 20), (-2, 15), (4, 13) | 190 | 2 | runners | THROUGH BALL |
| 2-3 | THE LONG GAME | (0, 33) | (-8, 22), (7, 12) | stand (-4, 27), (3, 25), (-5, 17), (2, 14), (6, 7) | 190 | 3 | long build-up | LONG BALL |
| 2-4 | MOWER MAN | (4, 28) | (-6, 12) | mower (-11, 18) ↔ (11, 18) at 180; stand (0, 14), (3, 8) | 190 | 2 | moving hazard | CLEAN |
| 2-5 | MAGNET | (9, 14) | none | none | 200 | 1 | MAGNET demo | CURL IT IN |
| 2-6 | PATROL | (0, 26) | (-7, 15), (7, 15) | patrol (-6, 20) ↔ (6, 20) and (6, 10) ↔ (-6, 10) at 200 | 200 | 3 | timing passes | OFF THE POST |
| 2-7 | MUDBATH | (-2, 24) | (8, 12) | mud x −6..6, y 6..14; stand (2, 18) | 200, 4 m off his line | 2 | lob the mud | AIR SHOT |
| 2-8 | THE WALL JUMPS | (1, 18) | (-9, 10) | jumping wall of 4 at y 12 | 200 | 2 | jumpers | CURL IT IN |
| 2-9 | RUBBER | (-10, 26) | (8, 9) | stand (-4, 18), (0, 14), (4, 18) | 200 | 2 | RUBBER demo | BANK PASS |
| 2-10 | COUNTER ATTACK | (0, 32) | runner (-7, 26) → (-4, 10) at 340; (8, 20) | press (-2, 27), (3, 26) step 3 m; slide (0, 12) | 210 | 3 | sliders | THROUGH BALL |
| 2-11 | DRUMS | (0, 22) | (-8, 7) | drums at (-4, 12), (4, 12), (0, 16) | 210 | 2 | drums | OFF THE DRUM |
| 2-12 | TOWN DERBY (boss, vs DERB LIONS) | (0, 33) | (-9, 24); runner (8, 18) → (3, 7) at 340; (-4, 12) | press ×2, slide ×1, wall of 3 at y 14, patrol | 230, rushes | 4 | everything | USE EVERY TEAMMATE |

### 5.11 Worlds 3–5 (second release)

Same rules, same tooling, 12 chances each, the last one a boss.

- **World 3, CITY STADIUM (tier 3, night):** sliding tacklers everywhere, the rotating sprinkler arm, the TV camera
  buggy, the pitch invader, rebound nets in a "training session" chance, 3–4 touches, first 4-pass chances. Boss: CITY
  CUP FINAL vs ATLAS CITY.
- **World 4, NATIONAL ARENA (tier 4, weather):** rain puddles, a frozen pitch, storm gusts that push lofted passes,
  keepers who rush, a jumping wall plus a press, long build-ups from your own half. Boss: THE NATIONAL FINAL vs NORTH STAR.
- **World 5, WORLD FINAL (tier 5, gold):** everything at once, the players' tunnel, five-touch moves, the fastest keeper.
  Boss: THE FINAL vs DESERT EAGLES, ending with fireworks and a gold ball.

### 5.12 Modes

- **CAREER**: the worlds above. One map screen, stadium by stadium.
- **GOAL RUSH** (replaces FRENZY, unlocks after 1-6): endless chances picked from a pre-validated pool, three lives, it
  gets harder every 5 goals, 2 coins a goal, +10 every 5, best run saved. One rewarded "+1 LIFE" per run.
- **MATCHDAY** (daily): three chances from the pool, the same for everyone that day, against a named club. Two tries per
  chance. Win (2 goals or more): 60 coins + 10 per streak day (max 150); lose: 15 coins. The streak counts consecutive
  days played. The result card says who you play tomorrow.
- **DUELS**: unchanged, web build only.

### 5.13 Coming back tomorrow

- **Gift calendar**: one gift per day you visit (it does not reset if you miss a day). Day 1: 25 coins. Day 2: 40.
  Day 3: a free MAGNET. Day 4: 60. Day 5: one of each boost. Day 6: 80. Day 7: the KORA GOLD ball (only from here).
  The card always shows tomorrow's gift.
- **Matchday streak** and the "tomorrow you play X" line.
- **Cloud save** through the CrazyGames Data module, so progress survives cleared site data and storage partitioning in
  the CrazyGames iframe. A player who loses progress never comes back.
- **Unfinished business** on every end screen: stars to the next ball, chances to the next stadium.

### 5.14 Loading and first frame

- Before the first `gameplayStart`: at most 1.5 MB downloaded, no single asset over 500 KB.
- Music ≤ 450 KB (mono loop), fetched only after the first goal. GOAL cheer ≤ 120 KB. The sound sheet as MP3 ≤ 300 KB.
  Ability sounds fetched after gameplay starts.
- New players skip the menu; returning players get the menu.
- No midgame ad in the first 3 minutes of a session; afterwards as today (at NEXT, 180 s apart).

### 5.15 Saves

Save version 3, key unchanged. Old matches no longer count, but nothing a player owns is lost: coins, upgrades, the ball
in use and club level stay; every ball the player had unlocked by stars is granted for good; a player with 10 or more
goals in the old matches is a **veteran** and starts with World 2 open.

---

## 6. Releases

| Release | Contents | Why first |
|---|---|---|
| **R0: Fast start** (1–2 days) | download diet, new players land in a match, cloud save | moves conversion and D1 now, on the current game, while R1 is built |
| **R1: Matchday** | bigger pitch engine, players, chance flow, Worlds 1–2 (24 chances), GOAL RUSH, MATCHDAY, gift calendar, simpler menu | the makeover |
| **R2: Big stadiums** | Worlds 3–5 (36 chances), tiers 3–5, weather | more content for the players R1 keeps |

Measure each release over 7 full days on the CrazyGames dashboard against section 1. If R1 lands desktop ≥ 9 but mobile
< 9, the next work is the mobile funnel (portrait and landscape layouts, first-touch audio unlock, load time on 4G), not
more content.
