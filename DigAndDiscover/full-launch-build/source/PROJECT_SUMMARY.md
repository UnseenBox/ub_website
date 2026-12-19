# Dig & Discover: Project Summary (start here)

*Updated 2026-12-16 (December update built, not uploaded: see `UPDATE_2026-12_NOTES.md` and `UPDATE_2026-12_PLAN.md`). This is the short entry point. The long tour of every script and system is `PROJECT_OVERVIEW.md`; the monetization design is `MONETIZATION_DESIGN.md`.*

## What it is
A casual 2D browser game (Phaser 3 + TypeScript + Vite, art painted in code). You are a father with an old shovel and a bank debt: dig down through ten layers, cut rocks open at the workshop saw, sell what is inside, buy better tools and upgrades, pay the monthly bank payment, relocate to a richer deposit at bedrock. Days last 7:00-17:00 in game time (about 4 real minutes).

## Where things are
| What | Where |
| --- | --- |
| **This project (the Full Launch project)** | `D:\WebGames\DigAndDiscover_CrazyGames` (git repo `main`, many uncommitted changes) |
| Clean backup of the Basic state before the Full work (never delete) | `D:\WebGames\DigAndDiscover_BACKUP_basic-launch_2026-11-25` |
| CrazyGames submission copy (not touched) | `D:\WebGames\New main` |
| Friend's version | `D:\WebGames\DigAndDiscover` |
| Older backups | `DigAndDiscover_BACKUP_rockfirst_2026-11-16`, `..._friend-version_pre-rockfirst_2026-11-15`, `..._pre-friend-version_2026-11-15` |
| itch.io kit | `D:\WebGames\D&g itch folder` |
| Website repo (live copy) | GitHub `UnseenBox/ub_website`, `DigAndDiscover/` and `public/arcade/dig-and-discover/` (retention build pushed 2026-11-22, commit `be1b5b2`) |
| Worker copies (can be deleted) | `D:\WebGames\_workers_monet`, `_workers_v2`, `_workers_dec` |
| Backup of the live Full version before the December update (never delete) | `D:\WebGames\DigAndDiscover_BACKUP_full-live_2026-12-16` |

## Run and build
`Play Dig and Discover.bat` builds the **Full** build and opens it (needs Node 18+, internet for the CrazyGames test SDK). Commands:
- `npm run dev` : dev server (port 5173). Ads are off unless the URL has `?mockads`. `window.__dd = {game, state}` exists in dev.
- `npm run build:crazygames` -> `dist-crazygames/` : **Full Launch** (retention features + real ads via the CrazyGames SDK). Current build: 23 files, 3.7 MB.
- `npm run build:crazygames-basic` -> `dist-crazygames-basic/` : Basic Launch (same features, SDK events only, no ad offers). Older than the Full build.
- `npm run build:website` -> `dist-website/` : unseenbox.com build (features on, no SDK, no ads).
- `npm run build` : plain build (retention features off). `npm run typecheck`.
- URL options: `?reset` (clear save and offers), `?mockads` (3-second fake ads in any build), `?dream` (force the intro dream), `?secondsPerHour=3`.
- The feature switch `FEATURES.v2` (`src/config/features.ts`) is on for dev, `crazygames`, `crazygames-basic` and `website`.

## What the game has now

- **December 2026 update (2026-12-16, built, NOT uploaded; the Full version is live on CrazyGames):** tap-to-mark + hold digging on phones (dream teaches it), DPR hold-aim fix, Settings card (gear: sound, auto-scroll, vibration, What's new), What's new card (`src/data/updates.ts`), ground in tiles (`scenes/Terrain.ts`, 0.75 resolution on phones), layers 1.8x deeper (80 m), the hole saved, weather (`systems/WeatherSystem.ts` + water/snow `systems/GroundCover.ts`), buried obstacles and rich pockets (`systems/Underground.ts`, art `art/ObstacleArt.ts`), scanners on sale, Tool Belt (`ui/ToolBelt.ts`), Gear upgrades, lighting, colour-coded shop, new Extra Saws icon and pickaxe sprite. Backup of the live version: `D:\WebGames\DigAndDiscover_BACKUP_full-live_2026-12-16`.
- **Core:** ten layers, 9 digging tools, scanners (coming soon), upgrades and a Skills tab, 43 minerals, 71 finds, goals and levels, deposits, household bills and a bank debt (one **monthly** payment of $10,000 in month 1, x2.4 per month, "bank is waiting" card, auto-collect on the last evening).
- **Retention update (Nov 21-22):** the intro **dream** (real gameplay at half strength with the best tool, no timer, ends 4.5 s after the 3 dream rocks are cut, wordless tutorial), animated loading screen, 3 **daily goals**, **Extra Saws** (up to 4 machines cutting together), phone HUD that hides level bar and daily chip in the workshop and dream.
- **Full Launch update (Nov 25):**
  - **Special Offers** shop tab: rewarded-ad prize wheel (weights in basis points, coin prizes scale with level, tool = one-day loan, 8-minute and once-per-day limit).
  - **Shop discounts:** 15% on one item after an ad (max 1 tool / 3 upgrades / 2 skills offers).
  - **Rock multiplier:** workshop button "watch an ad: x1.5 / x2 / x3" next to Sell.
  - **Re-select tools:** "Use" on any owned tool in the Tools tab (free); `ProgressSystem.selectTool`.
  - **Hole regeneration:** 15% of dug depth refills at each new in-game day (hidden, skips the active shaft and rocks in holes).
  - **Ad safety:** reward only after `adFinished`; errors, adblock, a 12 s hang and late callbacks pay nothing; duplicate callbacks pay once.
  - Midgame ad at the start of a new day is now rare: 20% chance, at least 10 minutes after any other ad, never in the first 10 minutes (`MIDGAME_CHANCE`, `MIDGAME_COOLDOWN` in `Portal.ts`).
  - Kept: end-of-day "2x" ad, store "refill stamina" row. Removed: store "+cash" row, workshop "sell for double". No banners (decision in `MONETIZATION_DESIGN.md`).

## Code map (new or changed in the Full update)
- `src/ads/Portal.ts` CrazyGames SDK gateway (rewarded, midgame, mute, gameplay events, watchdog).
- `src/ads/AdOffers.ts` pure rules: roulette table and spin, `OfferBook` (discounts, cooldowns), rock multiplier and its ledger. Own save key `dig-and-discover-offers-main2`. `src/ads/offerStore.ts` holds the singletons.
- `src/ui/RouletteWheel.ts` the wheel. `src/scenes/StoreScene.ts` tabs, discounts, Special Offers panel, Use buttons. `src/scenes/WorkshopScene.ts` multi-machine layout, multiplier button.
- `src/systems/ProgressSystem.ts` owned/selected/loan tool, lucky-sale bonus, save. `src/core/GameState.ts` store purchases (discount-aware), `applyRouletteResult`, `offerView`.
- `src/systems/ExcavationSystem.ts` heightmap terrain + `regenerate`; `src/scenes/DigScene.ts` repaints refilled soil (`onDayStarted`).
- Other scenes: Boot, Dig, Workshop, Hud, EndOfDay, Store, Goals, Collection, Relocate, Ledger, GameOver, Reset, DebtNotice, Dream (overlay, registered last).

## Checks (headless, no browser; esbuild comes with Vite)
`npx esbuild dev/<file>.ts --bundle --platform=node --format=cjs --outfile=%TEMP%\x.cjs && node %TEMP%\x.cjs`
- `dev/offers-check.ts` (ad offer rules), `dev/regen-check.ts` (hole regeneration), `dev/daily-goals-sim.ts`, `dev/econ-sim.ts` (economy), `dev/finance-v2-check.ts` (needs `--define:import.meta.env='{"MODE":"crazygames"}'`), upgrade/skills sims.
- Browser tests used Playwright with system Chrome against `vite preview` (never `python -m http.server`: it serves .js as text/plain here).

## State and open items
- Verified: type-check, builds, the real CrazyGames SDK in its local mode (wheel spin pays after the demo ad), faked SDK failures, phone (400x800) and desktop (1280x720) layouts, save/reload of loan and lucky sale.
- UI size matrix check 2026-11-25 (18 sizes, `dev/ui-matrix`); fixes: landscape phones, workshop machines vs HUD, wheel SPIN visible on short screens.
- Final platform check done 2026-11-25 (end of `CRAZYGAMES_CHECK.md`). Upload file: `DigAndDiscover_FULL_crazygames-upload.zip` (rebuild after any code change: `cd dist-crazygames`, then `tar -a -c -f ../DigAndDiscover_FULL_crazygames-upload.zip index.html assets`). **REJECTED 2026-11-30, fixed and rebuilt the same day** (see the end of `CRAZYGAMES_CHECK.md` and `CRAZYGAMES_RESUBMIT_2026-11-30.md` for update notes and the ads-placement reply): sharp high-DPI rendering (`src/ui/dpr.ts`), save only through the SDK Data Module (`src/core/storage.ts`, 30 s batches), gameplayStop on the bank card, canvas outline removed, workshop card overlap fixed, tutorial greys out locked UI. In the submission now pick the **Data Module** progress save (not Automatic Progress Save).
- Not done: real-phone play test; real ad fill (only the SDK test mode was seen); uploading the Full build; the working copy is uncommitted; Basic Launch assets (covers, preview video, sound licences in `AUDIO_CREDITS.md`, name check) per `CRAZYGAMES_CHECK.md`.
- Owner decision pending: cap the end-of-day "2x" ad button?
- The unseenbox.com copy still has the retention build without the Full-launch features; it is hidden from the Arcade since 2026-11-30 (seed `enabled: false`).

## Doc index
`PROJECT_OVERVIEW.md` (full tour; status block at top), `README.md` (quick start), `MONETIZATION_DESIGN.md` (ad design, numbers, safety), `RETENTION_UPDATE_REMINDER.md` (retention update history and how the features were moved), `CRAZYGAMES_CHECK.md` (portal requirements checklist, 2026-11-16), `AUDIO_CREDITS.md`, `BACKUP_README.md` (older backup note), `dev/upgrade-test-results.md`.
