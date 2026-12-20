# Shop, coins, dropped items and timed breaking (2026-12-14)

Owner requests after the physics play-test:
- the training must be the very first thing a player sees;
- breaking blocks was instant, with no sign that anything was picked up;
- players should throw items (one key) and pick them up by walking over them;
- a shop with coins: 50+ cosmetics, at least 20 animated (the most expensive), skins for characters and items;
- PART 15 brief: coin economy, 6 categories, rarity, previews, purchase confirmation, elimination tombstones,
  daily challenges, persistence, multiplayer sync, fairness.

Nothing is uploaded. The CrazyGames zip `dist\crazygames\blockfall-crazygames.zip` IS rebuilt with this update
(7 files, 1.5 MB, includes shop.js); the previous Basic Launch build is in `D:\WebGames\Blockfall_BACKUP_basic-launch_2026-12-14`.

Final test run: server 35/35, items 24/24, vote 15/15, physics 32/32, training 9/9, economy 18/18,
two browser clients 29/29 (60 FPS each), rooms and bots 24/24, player-hosted 16/16.

## 1. What changed

| Area | Change | Where |
|---|---|---|
| Training first | Every player sees the training once, first thing. Older saved profiles were counted as "returning" before (that is why the owner never saw it); now the saved `tutV` must be 2. | `web/shell.html` loadProfile / finishTraining |
| Breaking takes time | Hold left click (shovel) or middle click (any item, built blocks, twice as slow). Times per block in `DigTime()`: leaves 0.2 s, dirt/grass/sand 0.35 s, built block 0.3 s, crate 0.45 s, wood 0.5 s, stone 0.65 s, anchor 0.8 s, reinforced 1.1 s. Cracks spread over the block, dust and a chip sound every 0.22 s, a big burst when it breaks. The server refuses a next break before 70 % of that time (own cooldown, placing is not slowed). | `shared/world.h`, `client_local.cpp`, `client_render.cpp` (DrawDigCracks), `building.cpp` |
| Pickup feedback | Anything that lands in the inventory (dug blocks, picked-up items, crate loot) shows a "+3 Blocks" toast with the icon above the hotbar (same item adds up) and a gold pop on the slot that grew. | `client_game.cpp` OnSnapshot, `hud.cpp` |
| Throw + pick up | **G** throws the whole held stack forward. It flies, bounces, lands and waits 45 s (blinks at the end). Anyone alive who walks within 1.5 m picks it up (the thrower only after 1 s); what does not fit stays. A thrown item that hits a player pushes them. An eliminated player's items spill where they fell (not in the void). Drops show a small glowing cube plus the item icon and count floating above. Max 48 drops. | `server/src/game/drops.cpp`, `client_render.cpp` |
| Coins | Earned from matches (server-computed), daily challenges and a one-time 150 for finishing the training. | `shared/cosmetics.h` CoinRules, `round.cpp` SendRewards, `web/shell.html` |
| Shop | 7 tabs, 53 items (25 animated), All / Owned filter, rarity colours, price or OWNED / EQUIPPED, detail box, live 3D preview on the menu character, Buy confirmation, Equip / Unequip, "Need N more coins". | `web/shop.js` (OpenCode worker), `web/shell.html` |
| Cosmetics in game | Outfits, hats, face and back items, item skins (all held items), trails / auras, tombstones; all players see each other's. | `client/src/render/cosmetics_draw.*`, `models.cpp` |
| Tombstones | When A eliminates B, A's equipped tombstone rises where B fell (on the last ground for void falls), stays 12 s and sinks. No credited killer (gas, falling alone, self) = a yellow warning post. Render only: no collision, no physics. | `combat.cpp` Kill, `client_game.cpp`, `cosmetics_draw.cpp` |
| Daily challenges | 3 a day from a list of 10, same set for everyone (UTC day), progress from the server's round stats, Claim button, resets at 00:00 UTC. | `shared/cosmetics.h`, `web/shell.html` |

Controls card (in game, H) and the pause card list **G throw item**, **hold to dig** and **walk over items**.
The training does not have a step for throwing / picking up yet.

## 2. Catalog (53 items, 25 animated)

Every animated item costs 1 500 or more; every static item costs 800 or less, so the 25 animated items are the 25 most
expensive. Accessories are two slots (face + back) so a hat, a face item and a back item can be worn together.

| Category | Count | Common | Rare | Epic (animated) | Legendary (animated) |
|---|---|---|---|---|---|
| Character skins | 15 | 5 (150-250) | 5 (600-800) | Lava Golem, Neon Pulse, Rainbow Rush (1 800-2 200) | Galaxy, Storm Elemental (4 500-5 000) |
| Hats | 10 | 3 (150-220) | 3 (550-700) | Propeller Cap, Wizard Hat | Halo, Royal Crown |
| Face | 4 | 2 | 1 | Cyber Visor | - |
| Back | 5 | - | 1 | Hero Cape, Jetpack | Angel Wings, Pet Orb |
| Item skins | 7 | 2 | 2 | Neon Pulse, Molten Lava | Galaxy Shimmer |
| Trails / auras | 5 | - | - | Sparkle Dust, Bubble Stream, Flame Trail | Rainbow Ribbon, Lightning Aura |
| Tombstones | 7 | 2 | 2 | Giant Skull, Crystal Shard | Gravity Vortex |

What the animated ones do: lava cracks breathe, neon lines run and change colour, rainbow stripes scroll, galaxy stars
twinkle and shed stardust, storm bolts jump and throw sparks; the propeller spins (faster when moving), the wizard hat's
stars twinkle, the halo floats and glows, the crown's gems glint; the visor's scan line sweeps; the cape waves (more
when running), jetpack flames flicker, wings flap, the pet orb circles you; item skins pulse / flow / shift colour;
trails stream behind a moving player (the aura crackles even standing still); the skull's eyes glow and its jaw
chatters with smoke, the crystal spins and pulses, the vortex spins on the ground while the stone rises from it.

All prices, names and challenge numbers are in `shared/cosmetics.h` (the page reads them through `bf_catalog()`).

## 3. Economy

Match reward (only for players who were in the round when it went live; rounds shorter than 40 s pay only kill and
milestone coins; training pays nothing; disconnected players get nothing):

| Part | Coins |
|---|---|
| Finished the round | 20 |
| Survival | 1 per 10 s alive, max 30 |
| Eliminations (credited kills of others) | 10 each, max 5 per round |
| Win | 50 |
| Above the gas (first wave) | 10 |

Estimate for an average 5-minute round with 6 players: 20 + about 15 survival + about 8 kills + 50/6 win + about 5
milestone = **about 55 coins a round (about 11 a minute)**, plus about 260 a day from the three daily challenges.

| Rarity | Price | Rounds to buy (no dailies) | Feel |
|---|---|---|---|
| Common | 150-250 | the 150 training coins buy one right away; then 3-5 rounds | first minutes |
| Rare | 550-800 | 10-15 rounds (about 1 h) | first session goal |
| Epic | 1 500-2 200 | 27-40 rounds (2.5-3.5 h, less with dailies) | saving up over days |
| Legendary | 4 000-5 000 | 70-90 rounds (6-8 h) | long-term goal |

The whole catalog costs 85 550 coins.

### Anti-farming
- Coins are computed by the match server from its own record of the round (`SendRewards`), never from a client claim.
- Kill coins only for kills credited by the server (a push within 8 s counts; gas, falls with nobody to blame and
  self-eliminations credit nobody). At most 5 paid kills a round.
- Quick rounds (restart votes, instant wins) under 40 s pay no finish / survival / win coins.
- The page caps one reward message at 400 coins.

### Honest limit
The wallet, owned items and challenge progress are saved where the rest of the profile is saved (the CrazyGames data
module, or localStorage outside CrazyGames). There is no account server, so a player who edits their own saved data can
give themselves coins. Nothing can be bought with real money and cosmetics change nothing in play, so this only
affects that player's own looks. The server also does not check ownership of what other players wear (it only clears
ids that do not exist).

## 4. Multiplayer sync
- Equipped cosmetics are 7 more numbers in the look (`Look` parts 7..13), sent once in `hello` / player info: no
  per-frame traffic. Protocol version 7 (P2P namespace `bfx-k7q2/v7`), so old and new builds never share a room.
- Tombstones: one `Tombstone` event (34) per elimination: killer, victim, the killer's tombstone id, the spot.
- Dropped items: entity kind 5 in the snapshot (item, count, time left). Pickups: event 33.
- Rewards: one `rwd` message per player at the round end.
- Trails / animations are drawn locally from the look; about 14 particle bursts a second per character, only
  near players (the shared 600-particle pool).

## 5. Fairness
Cosmetics only change colours and decorative boxes: hitboxes, collision, speed, jump, health and damage are untouched
(nothing in shared/physics or the server reads them). Item skins recolour the same item geometry. Trails are small and
short-lived; tombstones have no collision and disappear after 12 s.

## 6. Worker
- **OpenCode** (deepseek-v4.1-flash-free, high effort): wrote `web/shop.js` (570 lines: shop logic + page) from an
  exact brief with a logic self-check (9 lines, all matched; I re-ran it). Reviewed: no innerHTML with item text, atomic
  buy (check then coins and owned together), one style element. I only connected it to the page.
- Everything else (server, cosmetics art, page wiring, tests) was mine: tightly tied to the game code or art direction.

## 7. Tests
- New `tests/economy_test.mjs` (in `scripts/run_integration_test.bat`): look sync of cosmetics, unknown ids cleared,
  throw / land / walk-over pickup, server dig pace, kill credit + the killer's tombstone, void tombstone on the last
  ground, environment marker, reward message numbers and stats, short-round rule.
- `physics_test.mjs`: the reinforced-block check now tests the dig pace instead of 3 hits.
- `lobby_bots_test.mjs`: looks are 14 numbers now.
- Browser: training first on a fresh profile, Home with coins / SHOP / daily challenges, shop page, previews of a
  skin (Galaxy), the crown, wings and a tombstone on the menu character.

## 8. Owner acceptance checklist
1. Fresh browser profile (or another browser): the game opens straight into the training.
2. Hold left click with the shovel on dirt and stone: cracks grow, stone takes longer; "+1 Blocks" appears by the hotbar.
3. Middle-hold a placed block with fists: slower than with the shovel.
4. Press **G** with blocks in hand: they fly and land; walk over them: "+N Blocks" and the slot flashes. Throw at the
   other window's player: they get pushed.
5. Eliminate the other player: their items spill where they fell and a tombstone rises there.
6. Finish a round of 40 s or more: a coin card at the top lists the reward; Home shows the new total.
7. Daily challenges on Home: progress after a round; a full one shows **Claim** and adds its coins.
8. Shop: tabs, Owned filter, a card shows the item on your character; Buy -> confirm -> equipped; too poor -> "Need N
   more coins" and the coin pill shakes. Reload the page: coins, items and what you wear are still there.
9. Second window: you see the other player's skin, hat, back item, item skin, trail; their kills leave their tombstone.
10. Settings / sound / the restart vote / CrazyGames events still work as before.
