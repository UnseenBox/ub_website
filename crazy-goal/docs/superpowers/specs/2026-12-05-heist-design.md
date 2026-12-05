# The heist: design

Date: 2026-12-05. Status: waiting for the owner's approval.

## Why

CrazyGames turned the football game down: football is a saturated genre there. The owner wants to keep the project,
its physics and its mechanics, and turn it into a **heist game** that feels original, polished and fun, with
**suspense, surprises and a pull to play one more level**.

## What it is

You are the flicker of a crew of cartoon thieves. Each level is one job: pull back and fling the loot (a diamond at
first), bend it round guards, bank it off walls, pass it to your crew, and get it past the security robot into the
getaway vault. The flick, the passes, the bounces, the stars, the career and the 54 levels all stay. What a level
*is about* changes: guards can see you, lasers switch on and off, and a job can go wrong in surprising ways.

## Decided by the owner

- **Theme:** heist (chosen over Spell Orbs and Cat Gang).
- **Approach B:** a full reskin, plus heist twists on top of the same core and the same levels. Not a reskin alone
  (A), and not a new game on the same physics (C).
- **Art:** drawn in code, like today (vector, bold cartoon, animated), not picture art.
- **Quality bar:** polished, original, suspense, surprise, addictive.

## Goals

1. Nobody looking at the game, its covers or its video can tell it was a football game.
2. Every level has at least one moment of tension (being seen, a laser, the robot lunging) and the career has
   regular surprises.
3. CrazyGames accepts it, and Basic Launch beats the football baseline (play time, D1 retention, conversion, CTR).

## Non-goals

- New physics, a new way to aim, or real-time stealth movement: you still play one flick at a time.
- Multiplayer. The website's friend duel stays hidden on portals, as now.
- Ads in Basic Launch.

## Anti-goals (failure even if it works)

- **Violence.** No weapons; guards chase and block but never hurt anyone. PEGI 12, and a comic caper in tone.
- **Waiting games.** Stealth must never mean sitting still for a guard to walk away for long. A blinking laser or a
  patrol cycles in a second or two, and the player is never held back (an existing rule of this game).
- **Text tutorials.** The game teaches on the level, with icons, as it does today.
- **Football leftovers:** pitch lines, nets, kits, crowds, the words goal, keeper, pitch, match, stadium.
- **Unfair surprises.** A surprise changes the job, never makes it unwinnable: every level stays proved by the
  level checker.

## Constraints

- CrazyGames requirements stay met: small download, SDK gameplay events, Data module save, no ads, readable at their
  frame sizes, nothing covering the play area on phones.
- Saves are never wiped: the save key stays `crazy-goal-save`, and progress, coins and unlocks carry over.
- Every word a player sees also exists in Arabic.
- The level checker (`describeChance`) is not loosened: every changed or new level must pass it.
- Release in steps; each step is a complete, playable game.

## The world (my call; the owner can change any of it)

- **Tone:** a comic caper. A greedy tycoon, **Baron Glitz**, has bought up the city's treasures; your crew steals them
  back, one job at a time. That gives a villain to beat and keeps the theft light-hearted.
- **Five stages** (today's five venues): 1 Corner Shop, 2 Pawn Shop, 3 City Museum, 4 Royal Bank, 5 Baron's Sky
  Tower. Each has its own floor, walls, props and colours, drawn around the play area the way stands are today.
- **What each part becomes:**

| Today | Heist |
| --- | --- |
| Ball, ball skins | The loot: diamond first; ruby, gold idol, crown and others as the collection |
| You, teammates, runners | The flicker and the crew; runners slide in to catch |
| Defenders (stand, patrol, press, jump, slide) | Guards: standing, patrolling with a flashlight, rushing, jumping to block a lob, diving |
| Goalkeeper; Mimi the cat | Security robot; a robot guard dog |
| Goal, net, goal line | The getaway vault, its door, its mouth |
| Hazards (glass, drums, mower, mud, puddles, spinner, fan, pipe, bell) | Display-case glass, crates, cleaning robot, spilled glue, polished floor, revolving door, air vent, air duct, alarm button |
| Boosts HARISSA, MAGNET, RUBBER | Laser cutter, Magnet, Rubber bounce |
| Crazy Score labels (bank shot, past the keeper...) | Heist moves (ricochet, past the robot, threading the lasers...) |
| Career hub, locker, gear, tickets | Hideout, gear (gloves, planning, gadgets), the next job unlocked with a getaway ticket |
| GOAL RUSH, MATCHDAY, missions, daily gift | Smash and Grab (endless), Daily Job, crew missions, daily gift |
| Crowd music and cheers | A sneaky caper music loop, alarm siren, vault clunks, crew cheers |

Menus keep the night blue from today (a heist happens at night); the accent colour becomes alarm red with gold.

## The twists

### Release 1: the heist game, ready for CrazyGames

1. **The full reskin** in the table above, including words, Arabic, covers and preview videos.
2. **Seen by a guard.** A patrolling guard carries a flashlight cone. If the loot crosses a lit cone, that guard is
   alerted: a red "!" pops up, a short siren plays, and he rushes the loot for the rest of the job. Being seen is a
   setback, never a loss. A new third-star task, **UNSEEN**, asks you to finish without being spotted.
3. **Blinking lasers.** A new hazard: a laser beam that switches on and off on a short rhythm. When it's on, it bounces
   the loot like a wall; when it's off, the loot passes. Used in chosen levels, from stage 2.
4. **Loot on the floor.** The coin that sits in each level today becomes a gem to grab on the way: optional, risky
   and worth coins.
5. **The vault moment.** When the loot reaches the vault: slow motion, the robot lunges, the loot gets in, the vault
   door spins shut, and the haul is counted up.

### Release 2: surprises and reasons to come back

6. **Surprise events.** Some jobs start with a twist card: a power cut (only flashlights light the room), a sleeping
   guard dog, a bonus display case to smash, or a guard who switched shifts. Each is a modifier on the same level,
   proved by the level checker with the modifier on.
7. **The crew.** Recruit crew members over the career; each brings a perk (a longer aim line, a lob that floats
   further, one guard who doesn't notice you).
8. **The Daily Job and wanted level.** The daily match becomes a daily job board; a wanted level rises with your fame
   and unlocks harder, richer jobs.
9. **The Baron's finale.** At the end of each stage the boss job is against the Baron's best security, with a twist
   unique to it.

## Approaches considered

- **A. Reskin only:** fastest, all levels untouched. Rejected: it changes the look but not the feel, so it would
  not deliver the suspense asked for.
- **B. Reskin plus heist twists (chosen):** the same core and levels, with new hazards and behaviour on top. Levels
  that get a twist are checked again by the level checker.
- **C. New game on the same physics:** most original, but longest and riskiest. Rejected for now.

## How it will be built (the order)

1. **Sample level first.** One level drawn in the heist style (City Museum), with a guard cone and a laser, shown to
   the owner before the rest is drawn.
2. The art and words of all five stages, menus and the hub.
3. The sight cones and the UNSEEN task, then blinking lasers, each with tests and re-proved levels.
4. Sounds, covers, preview videos, the CrazyGames package (Release 1).
5. Release 2, one twist at a time.

## Still open (the owner's call)

- **The name.** My proposals: **VAULT FLICK**, **HEIST KINGS**, **LOOT RUN**. It's needed before the covers,
  not before the work starts.
- **Music.** I can make a sneaky jazz loop from synthesized instruments, or the owner can supply a track.

## Left to the builder

The exact layout of each laser and cone, the art details, the sound effects, and the order of jobs inside a stage.
