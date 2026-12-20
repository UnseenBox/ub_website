# Blockfall – Architecture

## Big picture
```
 Browser (WASM client + HTML menu)  ─┐                                      blockfall_server
 Browser ...                        ─┼── WebSocket (JSON, protocol v4) ──>  Lobby
 ... any number of players          ─┘                                        ├─ room ABCDE (GameServer: arena,
                                      <── HTTP: index.html / .js / .wasm ──   │   round, 10 players incl. bots)
                                          same port (8081), local play only   └─ room ...   (max 200 rooms)
```
One server process runs every room; each room is its own `GameServer` (arena, round, players, bots), ticked at
60 Hz by the lobby. The server also serves the web files for local play; on CrazyGames the files come from their
CDN and the page connects to the server's `wss://` address (`window.BF_SERVER`, see CRAZYGAMES.md).
A player's identity is the WebSocket connection; the name and look come from the menu (saved in the CrazyGames
data module or localStorage).

### Player-hosted rooms (the default; no server needed)
```
 host's browser                                              other player's browser
 ┌──────────────────────────────┐   WebRTC data channel   ┌──────────────────────┐
 │ page (shell.html)  ◄──────────┼────────────────────────►│ page (shell.html)     │
 │   │ postMessage               │  (reliable, ordered)    │   │ bf_net_msg         │
 │ Web Worker: host_worker.js    │                         │ C++ client (WASM)     │
 │   host.wasm = GameServer ◄────┼── host's own C++ client │                      │
 └──────────────────────────────┘   (loopback, same page)  └──────────────────────┘
        │  MQTT over wss (free public brokers broker.emqx.io + broker.hivemq.com, both at once)
        ├─ NS/rooms/CODE   retained room summary {c,n,h,b,s,t,al,mx,ts}, refreshed every 4 s (public rooms only),
        │                  cleared on leave; the broker's "last will" clears it if the tab dies
        └─ NS/sig/CODE/h, NS/sig/CODE/<joiner>   WebRTC offer / answer (full SDP, no trickle ICE), AES-GCM
                           encrypted with a key = SHA-256 of the room code
```
- `server/src/host/host_main.cpp` + `server/src/game/*.cpp` + `shared/*.cpp` → `dist/web/host.js|wasm`
  (Emscripten, `-sENVIRONMENT=worker -sMODULARIZE`). `web/host_worker.js` ticks it at 60 Hz with catch-up (a
  worker keeps running when the host's tab is in the background) and forwards messages.
- The C++ client has a second transport (`NetClient::ConnectPage`): the page decides where messages go
  (`bfNetOpen/bfNetSend/bfNetClose` in JS, `bf_net_open/bf_net_msg/bf_net_close` back into C++).
- Quick play: subscribe to the room list, take the fullest public room with space (wait up to 2.5 s for the
  retained list); if none, or joining fails, host a public room with bots.
- Joining: 12 s without an answer → "Room X was not found"; 15 s after the answer without an open channel →
  "Could not connect to the host" (both behind strict NATs; there is no TURN relay). STUN: Google + Cloudflare.
- `window.bfNetMode` = `'p2p'` by default; `'ws'` (dedicated server) when `window.BF_SERVER` / `?server=` is set,
  with `?net=ws`, or for the old tests (`?autotest=1`). `?p2ptest=1` = automated tests of the P2P mode.

### Rooms on a dedicated server (`server/src/lobby.*`, the `ws` mode)
| Join mode (hello `m`) | Result |
|---|---|
| 0 Quick Play | the public room with the most humans that still has space; none → a new public room with bots |
| 1 Create | a new room with a 5-letter code (alphabet without 0/O/1/I); private, or public with `pb:1`; bots on or off (`bt`) |
| 2 Join | the room with code `c` (any case); `reject{c:"notfound"}` / `reject{c:"full"}` (10 humans) |
Room list: instead of a hello the menu's **Browse Rooms** sends `{t:"rooms",v}`; the lobby answers
`{t:"rooms",mx,r:[{c,n,h,b,s,t,al}]}` (public rooms with space, fullest first, max 50: code, host name, humans,
bots, round state, seconds into the live round, players alive) and closes the connection. The menu refreshes it
every 4 s while the list is open. A room closes 1 s after its last human leaves. Bots: rooms with bots on are topped up to 6 players at every
round start (`kBotFillTarget`, or the server option `--fill N`); a joining human replaces a bot when the room is
full.

### Bots (`server/src/game/bots.cpp`)
Bots are ordinary `ServerPlayer`s whose inputs come from a brain instead of a socket (inputs every tick,
decisions ~10/s): heal below 65 HP, drink buff potions, fight the nearest visible enemy (melee up close; pistol,
bow, shock bomb, snowball, grenade by distance with a ballistic aim solver, lead, aim error and reaction time
from a per-bot skill 0.55-0.95), get off the pillar (feather potion, warp orb toward the middle, or a staircase
of blocks toward the center: helper block, step block, remove helper, walk down), melee bots with blocks bridge
to a target on the same height, open crates with the shovel, dig terrain for blocks, and tower up (jump + place)
to stay above the next gas rise. Never frozen: a bot that cannot get down widens its pillar top into a platform
(`BotFortify`, up to 8 blocks), 45% of bots ("builders") build a waist-high cover ring on the ground once per
round, and with nothing to do a bot looks toward the nearest opponent and hops (`BotLookAround`). Up on a tower
above the gas a bot bridges toward an opponent on the same height. Sudden death: when every human in a live round
is out and bots are still fighting, the gas is released (if needed) and rises every 15 s; 30 s after it reached
its top (y 44) the round ends in a draw.

## Folder layout
```
Blockfall/
  CMakeLists.txt        one file: native server + tests, or (under Emscripten) the web client
  shared/               code compiled into BOTH server and client
    constants.h         tick/snapshot rates, world size, rules (fall damage, round timers), weapon tuning
    items.h             item types, item info table, buffs, random drop table, inventory slot, MoveMods
    vec3.h              tiny vector math, yaw/pitch conventions
    world.h/.cpp        voxel grid 96x48x96, arena generation (connected island, 10 pillars on a circle,
                        5 loot crates, trees/rocks; deterministic), DDA ray cast, diff against a fresh arena
    physics.h/.cpp      player movement + collision with buff modifiers (server sim AND client prediction)
    protocol.h/.cpp     versioned network messages: plain structs + JSON encode/decode
    look.h              character look (body, skin, hair, hat, shirt, pants, shoes), name sanitizing
  server/src/
    main.cpp            fixed 60 Hz loop (timeBeginPeriod(1), catch-up), Ctrl+C, --port/--web/--test/--bots
    lobby.h/.cpp        rooms: quick play / create / join by code, room codes, closing empty rooms
    Dockerfile          Linux image of the server (written, not built yet)
    net/ws_server.*     Boost.Beast: HTTP static files + WebSocket sessions, write queues
    game/game_server.h  ServerPlayer (inventory, buffs, fall tracking), Projectile, GameServer class
    game/players.cpp    join/leave (names, looks, roster), color slots, input queue, movement + fall damage,
                        pillar spawn, snapshots, test-mode requests (give / tp / gas)
    game/bots.cpp       bot roster (add / remove / balance) and the bot brain
    game/round.cpp      round state machine (warm-up/countdown/live/over), pillar assignment, random drops,
                        inventory stacking, toxic gas (release, +4 every minute, top y 44)
    game/items.cpp      using the held item: punch/sword/stick melee, pistol, throws, apple/medkit, potions
    game/combat.cpp     damage (shield buff, countdown immunity), knockback, kills
    game/projectiles.cpp grenade bounce + fuse, impact items (shock bomb, snowball, warp orb), explosions that
                        break built blocks, warp teleport
    game/building.cpp   place/remove/dig validation, blocks taken from / returned to the inventory, crate loot
  client/src/
    main.cpp            raylib window, Emscripten main loop, test hooks (bf_test_*)
    net/net_client.*    WebSocket wrapper; callbacks only queue messages (never blocks)
    game/client_game.*  menu -> room -> menu flow, connection, server messages (incl. arena reset, roster),
                        events -> effects/feed/banners/sounds
    game/sounds.h       sound effect ids (the sounds are synthesized in web/shell.html)
    game/client_local.cpp  input, 9-slot selection, item use, fixed-step prediction (with buff modifiers and
                        countdown freeze), reconciliation, build targeting, spectator camera, interpolation
    game/client_render.cpp screen-space sky + sun, scene (cloud sea, soft gas disc), view model pass, name tags,
                        HUD data; near clip plane 0.05 (depth precision: no z-fighting far away)
    game/client_test.cpp   state dump for automated tests
    world/world_mesh.*  16^3 chunk meshes, hidden-face culling, baked light + AO, 1 draw call per chunk; shader
                        with distance fog and a green tint under the gas; render-only scenery (island underside,
                        far floating islands)
    world/block_textures.*  procedural 16x16 pixel-art tiles -> 256x256 mipmapped atlas (wrapped borders)
    render/models.*     blocky humanoid with held items and buff aura, first-person view models for all
                        items, thrown projectiles (first version by OpenCode worker 1, items added by Claude)
    render/effects.*    fixed pools: particles, tracers, explosions, damage numbers
    ui/hud.*            HUD: 9-slot inventory with item icons, round panel (round clock, alive, next-item bar),
                        heart + health bar, buffs, item pop-up, countdown, kill feed, scoreboard with wins,
                        restart-vote panel, controls card (key caps), F3 overlay
    ui/font.*, font_data.h  HUD font: Liberation Sans Bold (SIL OFL, client/assets/) embedded, rasterized at
                        20/40/80 px; ui::FText / ui::FMeasure replace raylib's pixel font
    platform/browser.*  pointer-lock mouse deltas, canvas size, server URL, bridge to the page (play / leave /
                        profile requests in; overlay state, room info, sounds, music out)
  web/shell.html        main menu (character customization, Play / Browse Rooms / Create Room / Join Code), pause screen
                        (room code, invite link, vote restart, settings, leave), settings (volumes, mouse sensitivity), errors, CrazyGames SDK, WebAudio sound effects + music
  scripts/              build / run / stop / test / setup scripts (see SCRIPTS.md)
  tests/                shared_tests.cpp, server_protocol_test.mjs, items_test.mjs, two_client_test.mjs,
                        lobby_bots_test.mjs
  third_party/          downloaded by setup: boost, raylib, nlohmann (not edited)
  dist/                 build output: blockfall_server.exe, web/index.*, tests/
  build/                CMake build dirs, logs, temporary browser profiles
```

## Round flow (server, `round.cpp`)
| State | Starts when | What happens | Ends when |
|---|---|---|---|
| Warm-up | fewer than 2 players | free play on pillars, respawn after 3 s with a new item, item every 60 s | 2+ players -> Countdown |
| Countdown (5 s) | 2+ players | arena reset (built blocks gone), everyone on a random pillar, empty hands, frozen, no damage | timer -> Live (back to Warm-up if a player leaves) |
| Live | countdown over | one random item each at once, then one every 30 s; death = spectator; first crate opened -> toxic gas rises 4 blocks every 60 s, up to y 44 | 1 or 0 alive -> Over; 8 min -> Over (draw) |
| Over (6 s) | round decided | winner +1 win, banner + scoreboard | timer -> Countdown (or Warm-up if fewer than 2 players) |

Players who join during a live round spectate until the next countdown. Corpses are hidden after 2.5 s
(the server moves them below the world).

## Simulation and networking
| Topic | Design |
|---|---|
| Authority | Server owns movement, world, damage, inventory, buffs, cooldowns, projectiles, deaths, rounds |
| Tick | Server 60 Hz fixed step; snapshots 20 Hz (all players + projectiles + your inventory/buffs + round info + ack) |
| Inputs | Client steps at 60 Hz, sends sequenced inputs 2 per message (30 msg/s) |
| Server input queue | 1 input per tick, 2 when a backlog builds, max 30 queued; idle steps if client stalls |
| Prediction | Client runs shared `StepPlayer` with the same `MoveMods` (speed/jump/feather buffs, countdown freeze); on snapshot: rewind to server state, replay unacked inputs |
| Correction | Visual offset that decays (snap if error > 3 units) |
| Remote players | Interpolated 100 ms in the past using server tick timestamps |
| Actions | Client sends intent only (`use` + slot + aim, `bld` + cell); server validates the slot, item, cooldown and computes hits |
| Local feel | The client applies its own use at once (count down, tracer, animation) and ignores server inventory for 0.4 s to avoid flicker |
| Fall damage | Server tracks the highest point since last on ground; on landing: (drop - 3.5) x 6.5 HP; feather resets the height every tick |
| Events | Join, Leave, Swing, Shot, Throw, Hit, Boom, Kill, Spawn, ItemGet, Heal, BuffOn, Warp, RoundStart, RoundEnd, Splash, CrateOpen, GasRelease, GasRise |
| Gas | Server keeps level/target/timer, damages players whose eye is below the level; clients get level + next-rise time in every snapshot and draw a smoothed surface |
| Late join | `welcome.b` lists every cell that differs from a fresh arena (dug terrain, built blocks, opened crates) |
| Limits | 10 players per room, 200 rooms, 20 000 built blocks per room, 64 live projectiles, 600 msg/s per client, 256 KB messages |

## Protocol (v6 since 2026-12-14; v5/v6 additions are documented at the top of `shared/protocol.h` and in `docs/PHYSICS_UPDATE.md` section 3)
Physics update additions: hello `m:3` = training room, client `tut{s}`; server `blks{c}`, `fall{id,c}`, snapshot
`pl[].ct` / `pl[].gb` / `en[]` / `rd.gw` / `rd.ph`, events 21-32. Server code: `physics_items.cpp` (items, support,
falling pieces), `training.cpp`, `bots_physics.cpp`; shared `structure.cpp` (support flood fill).

### Base protocol (v4, still valid)
Client → server: `hello{v,nm,lk,m,c,bt}`, `in{i:[[seq,f,r,btn,yaw,pitch]]}`, `use{s,y,p}`, `bld{pl,c}`, `sel{s}`,
`ping{c}` (test mode only: `give{i,n}`, `tp{p}`, `gas{}` = release the gas / rise now)
Server → client: `welcome{id,slot,b,p,a,rm,pv,ps}`, `pi{id,s,nm,lk,bot}`, `reject{why,c}`, `snap{tk,ack,pl,gr,me,rd}`,
`reset{}`, `blk{c,v}`, `ev{e,a,b,n,w,p,q}`, `pong`
Full field documentation is at the top of `shared/protocol.h`.

## Rendering
- World: chunk meshes with vertex colours + a 16x16 outline texture (visible grid on every block). An arena
  reset only re-meshes the chunks that held player-built blocks.
- Players: ~30 cubes each via rlgl matrices: male / female body, skin, hair, 9 hats, 10 shirts (plain, stripes,
  hoodie, jacket), pants, 7 shoes, a small badge in the player's color; held item in the right hand; buff aura
  cubes; blob shadows; name tag (with wins) + HP bar.
- Main menu: the arena with my character on pillar 0, the camera shifted so the HTML panel does not cover it.
- View model: drawn after clearing depth with its own camera; one animation per item kind.
- Spectating: free camera (client only) while dead.
- Loot crates: plank outline, spinning gold marker and a faint light beam; the shovel target gets an outline.
- Toxic gas: two translucent green planes + drifting puffs at the gas level; inside it the HUD tints green.
- Effects: fixed-size pools, no allocation per frame.

## Sound
All sounds are generated with WebAudio in `web/shell.html` (no audio files): 29 effects (weapons, hits,
explosions, digging, building, items, crates, gas, countdown, win/lose, steps, jumps) and two looping generated
tracks (calm menu arpeggios; game track with drums, bass, pad and a pentatonic lead). The game calls
`bfSfx(id, volume, pan)` with distance-based volume and stereo pan. Master gain follows the CrazyGames
`muteAudio` setting (priority over the Sound / Music toggles); the AudioContext is suspended while the tab is
hidden and resumed on the next click / key / tap.
