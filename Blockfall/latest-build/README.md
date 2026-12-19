# Blockfall: Latest Build (physics + shop update, December 2026)

Stored here as a snapshot. **Nothing in this folder is served by the website**: the live game under
`public/arcade/blockfall/` is unchanged.

What is in this build (protocol v7):
- Training level shown first to every new player, then character creation, then the menu.
- Physics identity: ragdoll / stagger reactions, collapsing player-built towers (standard, reinforced, anchor blocks),
  gather -> gas warning -> rising gas match clock, 8 physics items (gust cannon, bubble cannon, gravity gun, pogo stick,
  tower charge, slime ball, emergency airbag, gravity orb).
- Hold-to-break blocks with cracks, pickup toasts, throw items (G) and pick them up by walking over them.
- Coins (computed by the match server), daily challenges, and a cosmetic shop with 53 items (25 animated):
  skins, hats, face and back items, item skins, trails and elimination tombstones. Cosmetics are visual only.

Layout:
- `source/` the full C++ source (client, server, shared), the page (`web/`), scripts, tests and docs.
  Not included: `third_party/` (libraries fetched by `scripts/setup_toolchain.ps1`), build output.
- `build/web/` the browser build (open through a web server; `index.html`, WebAssembly, host worker, `shop.js`).
- `build/blockfall-crazygames.zip` the same build packaged for the CrazyGames upload.

Docs to start with: `source/docs/SHOP_UPDATE.md`, `source/docs/PHYSICS_UPDATE.md`, `source/docs/ARCHITECTURE.md`.
Tests: all 9 suites passed on this build (`source/scripts/run_integration_test.bat`).
