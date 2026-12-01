# KORA: THE DREAM — career journey, career hub and locker (design)

Date: 2026-11-29. Builds on the MATCHDAY makeover (`2026-11-25-matchday-makeover-design.md`, v2.0.0, live on
unseenbox.com as KORA MATCHDAY and in the CrazyGames zip). The kick, the chances, the physics and the validators stay
exactly as they are.

## 1. Why

The game plays well now, but a player has no story to follow and few reasons to come back. The owner asked for:

1. A main menu with a new layout and structure: **no picture tiles** (the webp illustrations go), a clean designed UI.
2. A **career you can see**: the player starts in the neighbourhood, moves to rough dirt pitches, then a stadium, then
   the national team, competing for trophies. The character visibly works toward the dream.
3. A **reward system** that brings players back each day and keeps them playing: coins buy **better boots, a better
   coach, tickets to travel to the next stage**, and more.

Success is measured on the CrazyGames dashboard (spec section 1 of the makeover): D1 retention, average playtime,
returning users.

## 2. The Dream: five stages

The campaign becomes five stages. Stages 1 and 2 are the existing Worlds 1 and 2 (same chances, new names, new look).
Stages 3 to 5 are new content.

| # | Stage | Venue (look) | Pitch tier | Chances | Title while playing it | Your team's kit | Ticket to enter | Stage reward (first boss goal) |
|---|---|---|---|---|---|---|---|---|
| 1 | THE NEIGHBOURHOOD | street: asphalt, houses, kids on walls | 1 | 12 (`w1-01`..`w1-12`) | STREET KID | grey tee, blue shorts | none | 150 |
| 2 | THE DIRT PITCH | dirt: dusty ground, fence, trees, benches | 2 | 12 (`w2-01`..`w2-12`) | SUNDAY LEAGUER | HOUMA UNITED, purple | BUS TICKET 150 | 250 |
| 3 | THE CITY STADIUM | stadium (today's stands) | 3 | 10 (`w3-01`..`w3-10`) | KORA FC PRO | KORA FC yellow and green | TRAIN TICKET 300 | 350 |
| 4 | THE NATIONAL TEAM | arena, night | 4 | 10 (`w4-01`..`w4-10`) | NATIONAL STAR | national, white and green | PLANE TICKET 450 | 500 |
| 5 | THE WORLD FINAL | final, sunset and gold | 5 | 10 (`w5-01`..`w5-10`) | NATIONAL CAPTAIN | national with gold trim | FLIGHT TO THE FINAL 600 | 1000 |

After the stage 5 boss the title is **WORLD CHAMPION**.

- The last chance of each stage is its boss (as today). A boss goal completes the stage: trophy, the stage reward
  (replaces the flat 100-coin world reward), and the stage-complete card.
- **Tickets gate stages 2 to 5.** The first chance of stage `s` opens only when the stage before it is cleared (boss
  scored **or skipped**) **and** the player owns ticket `s`. Tickets are bought with coins in the LOCKER (TRAVEL) or
  straight from the hub's TRAVEL button.
- **Economy rule (tested):** for every stage `s` from 1 to 4,
  `25 × chances(s) + reward(s) ≥ ticket price(s + 1)` (25 is the smallest first-clear payout today). A player who only
  ever scores each chance once can always pay the next ticket. GOAL RUSH (open after 1-6), MATCHDAY and the daily
  missions are always there to earn more.
- Your whole team wears the stage kit (all teammates and you, number 10). Opponents: stage 1 and 2 keep the clubs they
  use today, stage 3 uses all ten clubs, stages 4 and 5 play four new national sides: RED FALCONS, BLUE WAVES,
  SUN TIGERS, NIGHT WOLVES. Every opponent used in a stage must stand out against that stage's kit and the grass.

### Story beats

One short line, no tutorial text. Shown once, when the first chance of stage 2, 3, 4 or 5 is loaded for the first time
(after the ticket): `STAGE n / 5`, the stage name, the new kit drawn large, the line, `YOU ARE NOW: <title>`, CONTINUE.
No story card before the very first kick: a new player still goes from the splash straight into 1-1.

| Stage | Line |
|---|---|
| 2 | THE LOCAL CLUB SAW YOU PLAY. YOUR FIRST REAL TEAM IS WAITING ON THE DIRT PITCH. |
| 3 | KORA FC SIGNED YOU. THE CITY STADIUM, THE CROWD, YOUR NAME ON THE SHIRT. |
| 4 | THE NATIONAL COACH CALLED. PULL ON THE NATIONAL SHIRT. |
| 5 | ONE TOURNAMENT LEFT. BRING THE CUP HOME. |

The stage-complete card (today's WORLD COMPLETE) shows the trophy, `<STAGE> COMPLETE`, the reward, and the next step:
`NEXT: <ticket> · <price>`. CONTINUE goes to the hub, where TRAVEL is waiting (or straight on, if the ticket is owned).

## 3. Gear (the LOCKER's GEAR tab)

The store's three shot upgrades become gear the player can picture. Same ids in code and save (`power`, `curl`,
`aim`), five levels instead of three, and **level k can be bought only once stage k is reached**.

| Gear | Level 0 (start) | 1 | 2 | 3 | 4 | 5 | Prices (levels 1-5) | Effect by level (0-5) |
|---|---|---|---|---|---|---|---|---|
| BOOTS (power) | OLD TRAINERS | STREET STUDS | MOULDED BOOTS | PRO BOOTS | ELITE BOOTS | GOLDEN BOOTS | 80, 200, 400, 700, 1100 | shot speed × 1, 1.04, 1.08, 1.12, 1.14, 1.16 |
| TRAINING (curl) | NO TRAINING | WALL PRACTICE | CONE DRILLS | FREE-KICK SESSIONS | PRO CAMP | MASTER CLASS | 80, 200, 400, 700, 1100 | bend × 1, 1.15, 1.30, 1.45, 1.55, 1.65 |
| COACH (aim) | NO COACH | BIG BROTHER | STREET COACH | CLUB COACH | PRO COACH | NATIONAL COACH | 60, 160, 320, 560, 900 | aim line × 1, 1.35, 1.70, 2.05, 2.15, 2.30 |

Levels 1 to 3 keep today's exact effects, so a returning player loses nothing. Gear only changes the player's own
career, GOAL RUSH and MATCHDAY shots; the validators and duels use plain shots, so every chance stays winnable without
gear.

## 4. Daily missions

Three missions a day (UTC day, like MATCHDAY), the same structure for everyone, picked from the player's state so
every one can be done today. Mission 1 is always SCORE n GOALS. Missions 2 and 3 are two different kinds drawn from
what the player can do (curl only once curl is taught, and so on), never both "new chances" and "new stars".

| Kind | Label | Targets by stage 1-5 | Counts when |
|---|---|---|---|
| goals | SCORE {n} GOALS | 5, 6, 8, 10, 12 | any goal in the career, GOAL RUSH or MATCHDAY |
| clears | CLEAR {n} NEW CHANCES | 2, 2, 2, 2, 2 | a first goal on a career chance (only offered with that many chances left) |
| stars | WIN {n} NEW STARS | 3, 3, 4, 4, 5 | stars won for the first time (only offered with that many stars left) |
| bend | CURL IN {n} GOALS | 1, 2, 2, 3, 3 | a goal meeting the `bend-in` task (needs curl taught) |
| lob | LOB THE KEEPER {n} TIMES | 1, 1, 2, 2, 3 | a goal meeting `lob-keeper` (needs lob taught) |
| pass | SCORE {n} GOALS AFTER A PASS | 2, 3, 3, 4, 5 | a goal with at least one pass (needs pass taught) |
| rocket | SCORE {n} ROCKETS | 1, 2, 2, 3, 3 | a goal meeting `rocket` |
| post | SCORE IN OFF THE POST | 1, 1, 1, 1, 1 | a goal meeting `post` |
| rush | SCORE {n} IN ONE GOAL RUSH RUN | 3, 4, 5, 6, 8 | a GOAL RUSH run ends with that many goals (needs GOAL RUSH open) |
| matchday | PLAY TODAY'S MATCHDAY | 1, 1, 1, 1, 1 | today's MATCHDAY reaches full time |

- Each mission pays `30 + 10 × (stage − 1)` coins the moment it is done, with a toast `MISSION DONE +n`.
- All three done pays a bonus of `100 + 25 × (stage − 1)` coins, plus one free boost charge from stage 2 on.
- Duels never count.

## 5. The daily loop (what brings a player back)

Already live: the gift calendar (7 days, KORA GOLD ball), MATCHDAY with its streak, GOAL RUSH best run, club level.
New: daily missions, the dream road with a ticket to save up for, gear to buy for the next stage. The hub always shows
the next thing to do: the next chance, or the ticket and how many coins are missing.

## 6. The career hub (main menu)

The four picture cards, the big logo-and-cards layout and the webp menu illustrations are removed. The hub is built
from HTML, CSS and small inline SVG line icons only. The KORA wordmark (vector) stays, small, in the top bar.

```
 ┌────────────────────────────────────────────┐
 │ [⚙]        CRAZY KORA (small)    (K) 1,042 │  top bar
 │ ┌──────────────────────────────────────┐   │
 │ │ [shirt #10]  STREET KID       LV 4   │   │  player card: kit badge, title, stage, level bar
 │ │              THE NEIGHBOURHOOD       │   │
 │ │              ▓▓▓▓▓▓▓░░░░             │   │
 │ └──────────────────────────────────────┘   │
 │  ●━━━━━○━━━━━○━━━━━○━━━━━○                  │  dream road: 5 stages (done / current / next / locked)
 │  NEIGHBOURHOOD                             │  (on a phone only the current stage's name)
 │ ┌──────────────────────────────────────┐   │
 │ │            ▶  PLAY                   │   │  main button: next chance
 │ │           1-4 · CHIP IT              │   │  or: TRAVEL · BUS TICKET · 150 (NEED 40 MORE)
 │ └──────────────────────────────────────┘   │
 │              [map] CAREER MAP              │
 │ ┌─────────────────┐ ┌─────────────────┐    │
 │ │ ⚡ GOAL RUSH     │ │ 📅 MATCHDAY      │    │  2 x 2 tiles: glyph, name, one status line
 │ │ BEST 12         │ │ DAY STREAK 3    │    │
 │ └─────────────────┘ └─────────────────┘    │
 │ ┌─────────────────┐ ┌─────────────────┐    │
 │ │ ☑ MISSIONS  2/3 │ │ 👕 LOCKER   •    │    │
 │ └─────────────────┘ └─────────────────┘    │
 │            DUEL A FRIEND (web only)        │
 └────────────────────────────────────────────┘
```

(The glyphs above stand for SVG line icons, not emoji.)

- Look: deep navy night (`#0b1430` to `#12305a`), glass cards (`rgba(255,255,255,0.06)`, 1 px `rgba(255,255,255,0.12)`
  border, 20 px radius), the game's yellow (`--sun` `#ffc83a`) for the main button and highlights, `--green-hi`
  `#4ce16c` for done, Bungee for headings (Lalezar in Arabic).
- Phone portrait: one column as drawn. Wide screens (aspect ≥ 6/5): two columns, left the player card, road, main
  button and map link, right the tiles; max width 980 px.
- Every button is at least 44 × 44 CSS px, has a visible focus ring and an aria-label. In Arabic the layout mirrors;
  numbers stay left-to-right.
- PLAY goes straight into the next chance. CAREER MAP opens today's stadium list. LOCKER opens the locker. MISSIONS opens
  the missions sheet. The day's gift still pops up on the first hub visit of the day, as today.
- A new player never sees the hub before the first kick (unchanged).

## 7. The locker

Replaces the STORE screen. Same dark style as the hub. Tabs: **GEAR | TRAVEL | BOOSTS | BALLS**.

- GEAR: one row per gear: name, the level owned (e.g. STREET STUDS), five pips, the next level's name and price, or
  `REACH <STAGE>` when the next level needs a later stage, or MAX.
- TRAVEL: one row per ticket (stages 2-5): destination, ticket name, price and BUY, or OWNED, or locked with
  `FINISH <STAGE>`.
- BOOSTS: today's abilities shop, open once stage 2 is reached (as today: after World 1).
- BALLS: opens today's balls screen.
- Short of coins: the buy button shakes and says `NEED n MORE COINS` (today's behaviour).

## 8. The look of stages 1 and 2

Visual only: the physics, the boundary, the goal and every collision stay the same.

- **Street (stage 1):** asphalt pitch (dark grey, a few cracks and patches, faded chalk lines, a drain cover), low
  concrete walls instead of advertising boards, and around it a pavement, rows of flat-roofed houses in warm plaster
  colours (water tanks, satellite dishes, washing lines), a parked car, trees in planters, a few kids sitting on the
  walls. No stands, no crowd flashes.
- **Dirt (stage 2):** a brown dirt pitch with worn patches and a few tufts of dry grass at the edges, chalk lines half
  rubbed out, a wooden-plank fence instead of boards, and around it rough grass, a chain-link fence, trees, a shed,
  two wooden benches with a few spectators, apartment blocks in the distance. No stands, no crowd flashes.
- Stages 3 to 5 keep the stadium art (tiers 3 to 5 already grow the stands), with the themes stadium, night, sunset.

## 9. Content for stages 3 to 5

Each stage has 9 chances made by the existing generator on the stage's pitch tier, picked from seeds the validator
accepts, plus one hand-written boss: CITY CUP FINAL (vs ATLAS CITY), CONTINENTAL FINAL (vs RED FALCONS),
THE WORLD FINAL (vs SUN TIGERS). Every chance passes the same validator as Worlds 1 and 2.

## 10. Save

Version 4. New fields: `tickets` (stages paid for), `story` (story cards seen), `missions` (today's three and the
bonus), gear levels up to 5. From version 3: a player who completed World 1, or has played any World 2 chance, or is a
veteran, gets ticket 2; everything else is kept.

## 11. Out of scope

Real money, new ads, leaderboards, cloud save, duels changes, new physics, STREET LEAGUE (stays off), deploying (the
owner decides when).
