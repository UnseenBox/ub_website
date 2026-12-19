# Dig & Discover - Full Launch monetization design (2026-11-25)

Project folder = the old Basic Launch project (`D:\WebGames\DigAndDiscover_CrazyGames`). Clean backup of the
Basic state: `D:\WebGames\DigAndDiscover_BACKUP_basic-launch_2026-11-25` (755 files, byte-identical). Never delete it.

## CrazyGames rules that shape the design (read from docs.crazygames.com on 2026-11-25)
- Rewarded: user-initiated, clearly marked with a video icon, reward ONLY after `adFinished`, nothing on `adError`;
  the "no thanks" path must look as good as the offer; button not on the active gameplay screen; no chaining of ads for one reward.
- Midgame: SDK limits it to one per 3 minutes (too early = `adCooldown` error, ignored); never on navigation buttons (menu, settings, shop).
  We use it only when the player starts a new day (a natural break) - unchanged.
- Banners: only on screens open 5+ s, never during gameplay, must not cover UI. DECISION: no banners now (a canvas
  game has no safe free area on phones; the revenue is small; rewarded offers earn more). Revisit later.
- Adblock: never block or punish; offers simply disappear (Portal already does this: `hasAds`, `noAds`).
- Mute and pause only while the ad really plays (Portal does this).

## What is already in the code (kept)
`src/ads/Portal.ts`: one gateway (`rewarded()`, `midgame()`), single-flight (`open`), duplicate-callback guard (`settled`),
20 s rewarded cooldown, mock ad in dev (`?mockads` on built pages). Existing rewarded uses: end-of-day "2x" (kept),
store "refill stamina" row (kept), store "+cash" row (REPLACED by the roulette), workshop "sell for double" (REPLACED by the multiplier offer).

## New systems
1. **Special Offers** = 4th shop tab. A reward roulette (one rewarded ad = one spin) with a weighted table in basis points (sum 10000).
   Coin prizes 90-999 scaled by player level (x1 at level 1, up to x3). Rare "tool loan": the next stronger dig tool for the rest of
   the day (never a permanent gift: it would skip the progression). Spin limits: 8 real minutes and once per in-game day.
2. **Shop discounts**: 15% off one specific item for one ad. Max offers on screen: tools 1, upgrades 3, skills 2.
   Pending offer = normal price. Active (ad watched) = discounted price until bought. 60 s pause before new offers after an ad.
3. **Rock multiplier**: after the cut reveals a rock worth at least 30, an optional "watch an ad: x1.5 / x2 / x3" button next to Sell.
   The multiplier is decided when the offer is created and never changes. Selling normally always works.
4. **Re-select owned tools** (store, Tools tab) and **hidden hole regeneration** (15% of the dug depth per in-game day, invisible).

## Economy facts used
A working day = 240 real seconds. Unupgraded income about $250/day; monthly bank payment $10,000 in month 1 (x2.4 per month).
Tools cost 180 ... 75,000; upgrades 180 ... 12,000+. Average coin prize about 270 (level 1), so one spin per 8 minutes is
about +40% of an early day's income and much less later: it speeds the game up without removing the bank pressure.

## Files
- `src/ads/AdOffers.ts` (pure logic + its own save key `dig-and-discover-offers-main2`), `dev/offers-check.ts` (headless checks).
- Scenes: `StoreScene.ts` (tab, discounts, equip), `WorkshopScene.ts` (multiplier), new `src/ui/RouletteWheel.ts`.

## STATUS (2026-11-25, end of the session) - DONE and tested
Built: `npm run build:crazygames` -> `dist-crazygames` (23 files, 3.7 MB, retention features + ads, loads the real CrazyGames SDK). The Basic build
`dist-crazygames-basic` was NOT rebuilt (it is the live Basic Launch; Basic has no ads, so offers never show there).
`src/config/features.ts` and `vite.config.ts` now turn `FEATURES.v2` / the animated loader on for mode `crazygames` too (the Basic project became the Full project).

Final numbers
- Roulette (basis points of 10000): small coins 90-199 = 4000, coins 200-399 = 2500, big 400-699 = 1500, huge 700-999 = 600,
  full stamina = 800, lucky sale (+50% on the next sale) = 500, tool loan = 99, jackpot (5000 coins) = 1. Coin amounts are multiplied by
  `coinScale(level)` = 1 + 0.5n + 0.1n^2 (n = level - 1, cap 40) because income grows far faster than levels (econ-sim: about 2,000-7,000 a day in
  month 1, tens of thousands from month 2). Average coin prize at level 1 is about 270; at level 10 about 3,600 (roughly half a day of income).
  Spin limit: 8 real minutes AND one per in-game day (a day is about 4 minutes, so the 8 minutes decide). A spin costs one rewarded ad; the prize is
  decided and paid the moment the ad finishes, the wheel only animates to that slice. The chances are printed in the tab.
- Tool loan = the strongest dig tool the player does not own with store level <= player level + 3, for the rest of that in-game day (saved, ends at the next day).
- Shop discounts: 15%, max 1 tool / 3 upgrade / 2 skill offers, one new offer per shop opening or purchase, 60 s quiet time after an ad, pending offers expire after 15 minutes,
  an active discount stays until bought (price rounded, minimum 1). The discount applies to that item (that level for upgrades) only.
- Rock multiplier: offered at most once per 3 minutes, only for rocks worth 30+ (chance 35%, 60% when money < 150, 50% near the next milestone); x1.5 / x2 / x3 weights
  62/30/8 normal, 35/40/25 broke, 50/35/15 near a milestone; fixed when the offer is created; bonus cap 50,000; a ledger pays each offer once.
- Reselect tools: Tools tab, "Use" on an owned tool (free); a bought tool is used at once; the loan tool wins while it lasts.
- Hole regeneration: at the start of each in-game day every dug column rises 15% of its depth (min 1 unit) except around the player (+-150) and around rocks lying in holes;
  best depth, XP and layer rewards never go backwards. Nothing is announced.

Safety built in (all tested in the built page with the real SDK in its local environment and with faked SDK errors)
- rewarded reward only on `adFinished`; `adError` (unfilled / adblock / other), a hang (12 s no start) and a late `adFinished` after the timeout pay nothing; repeated `adFinished` pays once.
- adblock or `adsDisabled`: every ad offer and the Special Offers tab disappear; the game never waits for an ad.
- no ad button on the dig screen; ad offers are hidden in the dream; the old store "+cash" ad row and the workshop "sell for double" button were replaced by the new systems.
- Kept from before: end-of-day "2x" (rewarded) and the store "refill stamina" row, midgame ad when a new day starts (SDK allows one per 3 minutes).
- Not built on purpose: banners (no safe free area in a full-canvas game, and rewarded offers earn more).

Update (after the owner's first play test): the midgame ad at the start of a new day used to show on EVERY new day (a day is about 4 minutes, the SDK
limit is 3). Now `Portal.midgame` needs 10 minutes since the last ad of any kind (`MIDGAME_COOLDOWN = 600`) AND a 20% roll (`MIDGAME_CHANCE = 0.2`),
and the session start counts as an ad, so there is none in the first 10 minutes. Result: most new days start with no ad. Rewarded ads (player's choice) are unchanged.
Workshop: with extra saws the machines now stand close together as a group centred in the free area (no wide empty gap between two machines).

Open question for the owner: the end-of-day "2x your day's earnings" button doubles a whole day; it stacks with the rock multiplier. It is the strongest ad button, so cap it if the economy feels too fast.
