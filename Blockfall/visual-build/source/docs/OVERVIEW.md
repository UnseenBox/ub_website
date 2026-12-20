# Blockfall – Overview and Summary

## Summary
Blockfall is a round-based multiplayer 3D browser game for 2 to 10 players per room, made for CrazyGames
(Basic Launch, see CRAZYGAMES.md).
- **Main menu:** pick a male or female character and customize skin, hair, hat, shirt, pants and shoes (saved).
  **Play** joins a random public room; **Browse Rooms** lists the public rooms (host, players, bots, round
  state) to join one; **Create Room** opens your own room with a code - private, or public (listed) - bots on or
  off; **Join Code** enters a friend's room. Invite links skip the menu.
- **Player-hosted rooms:** there is no game server. Creating a room (or PLAY when no public room has space) makes
  your browser the host; friends and strangers connect to it directly. If the host leaves or closes the tab, the
  room closes for everyone ("The host closed the room").
- **Bots:** a player alone is never alone - new public rooms (and private rooms with bots on) fill up to 6 players
  with bots that fight, build stairs down, bridge, open crates, dig and tower above the gas. Humans replace bots.
  Bots never just stand still: without enough blocks to get down they widen their pillar top into a platform,
  "builder" bots put up a cover wall on the ground, and an idle bot looks around and hops.
- **Sound:** synthesized sound effects for every action and two generated music tracks (menu and game), with
  Sound / Music toggles.
- **Map:** one big connected island (a rough disc, radius about 38 blocks, with gentle hills, trees and rocks)
  floating over a void. Ten 1x1 **pillars** stand evenly on a circle (radius 30) around it, all with their
  top at height 30 (24-26 blocks above the ground), so every spawn mirrors the others.
- **Loot crates:** 5 crates on a small circle (radius 11) in the middle, each with one good item.
- **Start of a round:** every player is placed on a random pillar, frozen for a 5 s countdown, then receives
  **one random item instantly**.
- **Shovel:** everyone has one (slot 1). Hold left click to dig ground, built blocks and crates; every dug
  block goes into the inventory. Pillars cannot be dug.
- **During the round:** every **30 s** every living player receives another random item.
- **Toxic gas (the twist):** the first crate opened in a live round releases a gas just under the ground. It
  rises 4 blocks every 60 s (6 s smooth rise) and hurts 6 HP every 0.5 s while your head is in it. Crate
  hunters have to get back up high and build. It stops at height 44, 4 blocks under the build limit, so the top
  of the build space is always safe.
- **Fall damage:** free up to 3.5 blocks, then 6.5 HP per block, so jumping off a pillar is deadly.
  The ways down are building, warp orbs, feather potions or being careful. Walking off the island edge
  into the void kills.
- **Elimination:** a dead player spectates with a free camera until the next round. The **last player
  standing wins** (+1 win). After 6 s the next round starts on fresh pillars, with the arena reset
  (built blocks gone) and empty inventories.
- **Warm-up:** in a room with only one player (a private room with bots off) there is no round. You can play
  freely: respawns are on and items arrive every 30 s. A round starts as soon as a second player joins.
- **Sudden death:** when every human in a round is out but bots are still fighting, the gas rises every 15 s;
  30 s after it reached its top the round ends in a draw, so the watching player never waits long.
- **Round limit:** a round that lasts 8 minutes ends in a draw.

## Items
Inventory: 9 slots (keys 1 - 9 / wheel). An empty hand punches (5 damage, small knockback).

| Item | Category | Drop | Effect |
|---|---|---|---|
| Blocks | build | x16 (x32 rarer) | right click places, middle click breaks a built block and returns it |
| Sword | attack | 1 | 30 dmg, 0.6 s, knockback |
| Pistol | attack | 12 shots | 20 dmg hitscan, 0.3 s, item disappears when empty (no reload) |
| Knock Stick | attack | 1 | 4 dmg, very strong knockback |
| Grenade | throw | x2 | bounces, explodes after 2.2 s (up to 60 dmg, radius 4), destroys built blocks within 2.5 |
| Shock Bomb | throw | 1 | explodes on impact: 10 dmg, very strong knockback (radius 5) |
| Snowball | throw | x8 | 2 dmg + a push, hold to keep throwing |
| Warp Orb | throw | 1 | teleports the thrower to where it lands (no fall damage) |
| Bow | attack | 8 arrows | arrow projectile, 22 dmg, small push, 0.55 s |
| Shovel | tool | always | digs blocks (0.25 s each), opens crates |
| Apple | heal | x2 | +20 HP (not used at full health) |
| Medkit | heal | 1 | +60 HP |
| Speed / Jump / Feather / Shield / Strength potion | buff | 1 | 20 s: x1.35 speed / ~3-block jumps / slow fall and no fall damage / half damage / x1.5 melee damage and x1.3 knockback |

Drop table `kDropTable` and crate loot `kCrateLoot` are in `shared/items.h`. Crate loot: Bow x16, Pistol x24,
Grenade x3, Medkit x2, Shield Potion x2, Shock Bomb x2, Warp Orb x2, Sword, Blocks x64.

## Technology
| Part | Technology |
|---|---|
| Browser client | C++17, raylib 5.5, compiled to WebAssembly with Emscripten 3.1.74 (WebGL1) |
| Client networking | Emscripten WebSockets API |
| Server | Native C++17, Boost.Asio / Boost.Beast 1.86 (WebSocket + HTTP on one port) |
| Messages | JSON (nlohmann/json 3.11.3), protocol version 4 |
| Menu, SDK, audio | HTML/CSS/JS in `web/shell.html`; CrazyGames HTML5 SDK v3 (only on CrazyGames); WebAudio synthesis |
| Build | CMake 3.30 + Ninja, MinGW-w64 GCC 14.2 (portable, in `D:\DevTools`) |
| Tests | Native C++ tests, Node.js test drivers, headless Chrome via DevTools protocol |

All tuning numbers live in `shared/constants.h` (rules, weapons, timers) and `shared/items.h` (items, drop table).
