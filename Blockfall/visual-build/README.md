# Blockfall: Visual Build (December 2026)

Based on `Blockfall/latest-build` (protocol v7, the build accepted for CrazyGames Basic Launch), which is unchanged.
Stored only: **nothing in this folder is served by the website**, and it has not been uploaded to CrazyGames.

What is different from `latest-build`:
- HUD, menus, pause, settings, error screens and shop use pictures and icons instead of text. Hover an icon for its name.
- Shop and character pages show real 3D pictures of every item, rendered by the game (`client/src/render/thumbs.cpp`).
- New guided tutorial: one action at a time, with arrows, markers and the exact key or mouse button lit up.
  Falling off puts the player back on the course.
- Match rules and physics are unchanged; the protocol version is still v7.

Layout:
- `source/` full source. Not included: `third_party/` (fetched by `scripts/setup_toolchain.ps1`) and build output.
- `build/web/` the browser build (open through a web server).
- `build/blockfall-crazygames.zip` the same build packaged for the CrazyGames upload.
