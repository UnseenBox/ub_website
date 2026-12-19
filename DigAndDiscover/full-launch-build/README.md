# Dig & Discover: Full Launch Build

The latest Full Launch version of Dig & Discover (CrazyGames Full release, December 2026 update), kept here for safekeeping.
**This folder is not served by the website.** The game that runs on unseenbox.com is untouched (`public/arcade/dig-and-discover/`).

| What | Where |
| --- | --- |
| Complete source (Phaser 3 + TypeScript + Vite) | `source/` |
| The built game (CrazyGames Full build, with the CrazyGames SDK tag) | `build/` |
| Upload zip of the same build (index.html at the root) | `DigAndDiscover_FullLaunchBuild_2026-12-19.zip` |

Built 2026-12-19 from the working copy with `npm run build:crazygames`.

## What is in this version (December 2026 update)
- Phone controls: tap marks the digging spot, hold to keep digging; the tutorial teaches it.
- Settings (sound, auto-scroll, vibration), a "What's new" card, ground about 1.8x deeper, the hole is saved.
- Weather (heat, rain, snow) with a forecast, buried boulders and junk, rich pockets with Rock and Deep Scanners.
- Tool Belt, new Gear upgrades, lighting that gets darker with depth, a colour-coded shop.
- Holes refill flat from the bottom overnight; thin dirt slivers between holes crumble.
- Rewarded ads (Lucky Wheel, stamina refill, shop discounts, x2 / x3 sale, end-of-day 2x) and a rare midgame ad, through the CrazyGames SDK.

## Run it
```
cd source
npm install
npm run dev                  # dev server
npm run build:crazygames     # Full Launch build -> dist-crazygames/
```
Ads are off in dev unless the URL has `?mockads`. See `source/PROJECT_SUMMARY.md` for the map of the code.
