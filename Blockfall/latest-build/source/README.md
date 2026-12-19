# Blockfall

A multiplayer 3D browser game for 2 to 10 players. Everyone starts a round on a tall pillar; the 10 pillars
stand evenly on a circle around one big connected island. Falls hurt, so the way down is to build, dig, jump
carefully, or warp. Every player has a shovel, gets one random item the moment the round starts and another
one every 30 seconds. Inside the pillar circle, 5 loot crates hold one good item each - but the first crate
that is opened releases a toxic gas that rises 4 blocks every minute (and stops 4 blocks under the build limit),
so everyone has to get back up high and build.
The last player standing wins the round, and a new round starts on fresh pillars.

Main menu with male / female characters and cosmetics (hats, shirts, pants, shoes, hair, skin). Play a random
public room, pick one from the room list (**Browse Rooms**), or create your own room - public (listed) or private -
and invite friends with a code or link. An empty room fills with bots.
Synthesized sound effects and music.

**No game server needed:** the player who creates a room hosts it in their own browser (the C++ game server
compiled to WebAssembly, running in a Web Worker); other players connect straight to that browser (WebRTC). Free
public MQTT brokers carry the public room list and the connection set-up. The native C++ server (Boost.Beast,
many rooms) still exists for the automated tests and for a paid dedicated server later. Client: raylib compiled
to WebAssembly with Emscripten.

**Play online:** https://unseenbox.com/en/play/blockfall

## Play it (Windows)

Double-click **`play.bat`** in this folder. It rebuilds everything, starts the local server (here it only serves
the page) and opens two separate Chrome windows side by side. Click **PLAY** in both windows: the first one hosts
a public room with bots in its browser, the second one finds it in the room list and joins it (needs internet for
the free room-list / connection service). Or click **Create Room** in one window and **Join Code** in the other (or **Browse Rooms** if the room is public). When you are done,
press a key in the `play.bat` console to stop the server and close both windows.

More players: open `http://localhost:8081/` in more tabs or windows (10 per room). Esc frees the mouse and opens
the pause screen (room code, Copy Invite Link, Leave Room, Sound / Music).

## Controls

| Key | Action |
|---|---|
| WASD (or ZQSD, or arrows), Space, Shift | move, jump, sprint |
| Mouse | look and aim (click the canvas to capture it, Esc releases it) |
| 1 - 9, mouse wheel | choose an inventory slot |
| Left click | use the held item: punch (empty hand), dig (shovel, hold), hit, shoot, throw, eat, drink |
| Right click (hold) | place a block (blocks in hand); holding keeps placing, good for bridges |
| Middle click | break a player-built block; you get the block back |
| Tab | scoreboard |
| F3 | debug overlay |
| Dead | free spectator camera: WASD fly, Space up, Shift down |
| Esc | free the mouse: pause screen with room code, invite link, leave room, sound toggles |

## Items (random drops)

| Category | Items |
|---|---|
| Build | Blocks x16 (or x32) |
| Tool | Shovel (everyone has one in slot 1): digs ground, built blocks and loot crates; every dug block goes into your inventory. Pillars cannot be dug. |
| Attack | Sword (30 dmg), Pistol (12 shots, 20 dmg), Knock Stick (tiny damage, huge knockback), Bow x8 arrows (22 dmg) |
| Throw | Grenade x2 (bounces, explodes, breaks built blocks), Shock Bomb (impact, huge knockback), Snowballs x8 (push), Warp Orb (teleports you where it lands) |
| Heal | Apple x2 (+20 HP), Medkit (+60 HP) |
| Buff (20 s) | Speed, Jump (about 3 blocks high), Feather (slow fall, no fall damage), Shield (half damage), Strength (stronger melee) |

**Loot crates** (5, on the ground inside the pillar circle, gold marker + light beam): dig one with the
shovel for one good item: Bow x16, Pistol x24 (an ammo box), Grenade x3, Medkit x2, Shield Potion x2,
Shock Bomb x2, Warp Orb x2, Sword or Blocks x64.

**Toxic gas:** the first crate opened in a live round releases it just under the ground. Every 60 s it rises
4 blocks (height 7, 11, 15, 19 ...) and it stops at height 44, 4 blocks under the build limit (48), so a player
standing on the highest blocks is always safe from it. While your head is in it you lose 12 HP per second. The HUD
shows its height and when it rises next ("stopped rising" at the top).

Fall damage: free up to 3.5 blocks, then 6.5 HP per block (a fall from a pillar is deadly). Falling off the
island edge into the void kills.

## Documentation
- [docs/OVERVIEW.md](docs/OVERVIEW.md) - summary, rules, numbers, technology
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - folders, server/client design, rooms, bots, sound, protocol v4
- [docs/SCRIPTS.md](docs/SCRIPTS.md) - every script, manual commands, logs
- [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md) - current state, change log (added / changed / removed), limits
- [docs/CRAZYGAMES.md](docs/CRAZYGAMES.md) - CrazyGames requirements checklist, server hosting, packaging
- [docs/HOSTING.md](docs/HOSTING.md) - free hosting of the game server (Oracle Cloud Always Free + DuckDNS), step by step

## Build and test by hand
```
scripts\build_all.bat              builds server + shared tests + WebAssembly client into dist\
scripts\run_local_test.bat         server on 8081 + two Chrome windows (what play.bat uses)
scripts\stop_local_test.bat        stops them
scripts\run_integration_test.bat   all automated tests (server checks, two headless browsers, rooms + bots)
scripts\build_crazygames.ps1 -Server wss://host/ws   CrazyGames upload zip
```
The portable toolchain lives in `D:\DevTools` (see `scripts\setup_toolchain.ps1`).
