# Blockfall – Scripts

All scripts use relative paths; run them from anywhere (double-click works).

| Script | What it does |
|---|---|
| `play.bat` (root) | **Build + launch in one step**: builds everything, stops any old test session, starts the server, opens two Chrome windows. Use this to test. |
| `build_all.bat` (root → `scripts\build_all.bat`) | Builds the native server, runs the shared tests, builds the WebAssembly client. Output in `dist\`. Stops with a clear `[build] ERROR` message on failure. |
| `run_local_test.bat` (root → `scripts\`) | Starts the server on port 8081 (hidden, logs in `build\server.log`), waits for `/health`, opens two separate Chrome windows (Chrome → Edge → Brave fallback) with separate profiles, side by side. Builds first if no build exists. |
| `stop_local_test.bat` (root → `scripts\`) | Stops the server (PID file + process name) and closes the two test browser windows. |
| `scripts\run_integration_test.bat` | Fresh test server (`--test --bots 0`) on port 8090 → `server_protocol_test.mjs` (35 checks) → fresh server → `items_test.mjs` (23 checks: items, shovel, crates, gas, gas top) → fresh server → `two_client_test.mjs` (two headless Chrome processes) → fresh server with bots → `lobby_bots_test.mjs` (24 checks: rooms, codes, room list, public rooms, no frozen bots, bots playing a round to the end) → fresh server (only serves the page) → `p2p_test.mjs` (16 checks: player-hosted rooms with two headless Chrome over WebRTC; needs internet). Exit code 0 = all passed. Takes about 15 minutes. `set BF_SERVER_EXE=build\dist_alt\blockfall_server.exe` tests another server build. |
| `scripts\build_crazygames.ps1 [-Server wss://host/ws]` | Packages `dist\web` for CrazyGames into `dist\crazygames\blockfall-crazygames.zip` with the game server address baked in; checks wss://, relative paths, file count and size. See `docs\CRAZYGAMES.md`. |
| `scripts\make_server_package.ps1` | Packs the server source, Boost/nlohmann headers, `dist\web` and `server_setup.sh` into `dist\server\blockfall-server-package.tar.gz` (~16 MB) for a Linux machine. |
| `scripts/server_setup.sh DOMAIN` (on the Linux server, with sudo) | Installs g++/cmake/ninja/Caddy, compiles and installs the server in `/opt/blockfall`, runs it as the `blockfall` systemd service, opens ports 80/443, sets up HTTPS with Caddy. Re-run to update. Guide: `docs/HOSTING.md`. Written for Ubuntu 22.04/24.04; **not run yet** (no Linux here). |
| `scripts\setup_toolchain.ps1` | One-time portable install of GCC, CMake, Ninja, Emscripten, Boost, raylib, nlohmann/json into `D:\DevTools` and `third_party\`. Safe to rerun (skips what exists). |
| `scripts\env.bat` | Puts the toolchain on PATH for the current console (used by the other scripts). `set BF_TOOLS=...` to move the tools. |

## Manual commands
```
dist\blockfall_server.exe --port 8081 --web dist\web
```
Server options: `--port N`, `--web <folder>`, `--bots 0` (no bots; the older test suites use it), `--fill N`
(rooms with bots are topped up to N players instead of 6; used for the promo recordings), `--test` (tests
only: lets clients ask for items `{t:"give"}` and teleports `{t:"tp"}` and the gas `{t:"gas"}`; never use it for
real games).

Building while a server runs: Windows locks `dist\blockfall_server.exe`. `play.bat` stops the old server first.
To build a second copy elsewhere: `cmake -S . -B build\server_alt -G Ninja -DBF_SERVER_OUT=<folder> ...`.

Then open `http://localhost:8081/` in as many windows as you like (10 players per room, any number of rooms).
Add `?server=ws://host:port/ws` to the URL to connect to another server, `?room=CODE` to join a room directly
(that is what invite links look like outside CrazyGames), `?cg=1` to load the CrazyGames SDK locally (local mode,
demo user), `?net=ws` to use the server that served the page
instead of player-hosted rooms, `?p2ptest=1` (automated tests of player-hosted rooms), `?showcase=1` for the
promo-video camera: the page opens a private room with bots, hides all page UI,
the HUD and the mouse cursor, and an automatic director cuts between a wide arena orbit, chase, orbit and
over-the-shoulder shots of the most active players (`bfCine(1..4)` in the console forces one shot type, `bfCine(0)`
goes back to the director).

Promo videos (`Promotinoal\`): the footage is recorded from inside the page (canvas `captureStream` +
`MediaRecorder` in a headless Chrome on the GPU, 1920x1080), so nothing else on the screen can end up in it, then
cut with the ffmpeg that comes with Shotcut. See `docs/PROJECT_STATE.md` for the files.

## Logs
- `build\server.log`, `build\server_err.log` – server started by run_local_test
- `build\build_all.log` – when piped by scripts
- `tests\results\` – test screenshots and `results.json`
