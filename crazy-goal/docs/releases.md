# CRAZY KORA releases

One line per package built for CrazyGames. Date is when the package was built. Measure each release over 7 full
days on the CrazyGames dashboard, counted from the day it goes live, and compare with the baseline below (and the
targets in `docs/superpowers/specs/2026-11-25-matchday-makeover-design.md`, section 1).

## Releases

| Version | Date | What changed |
| --- | --- | --- |
| 1.3.0 (R0, fast start) | 2026-11-25 | **Smaller download:** 1.24 MB asked for before play (0.94 MB as served; the CrazyGames SDK script is not counted), was about 7.5 MB. The whole build is 1.96 MB on disk, was 7.69 MB. Sounds re-encoded as mono MP3; the music is a 60 s loop, fetched after the first goal or 20 s of play; the three ability sounds are fetched 3 s after play starts. **New players** (no goal yet) go from the splash straight into the first match; returning players see the menu as before. **Fixes:** `gameplayStart` is no longer lost when the SDK arrives late, or sent before `loadingStop`; sound also unlocks when a finger lifts. **Also in this package, from work done before the makeover:** after the tutorial lessons, matches pay more coins and club XP. Cloud save was planned for R0 and is not in it. |
| 2.0.0 (R1, MATCHDAY) | 2026-11-29 | **A new game around the same kick:** 24 chances in two stadiums with teammates, passing, defenders and a following camera, replacing the 40 walled matches. No tutorial screen: the pitch teaches, the curl and lob controls appear when taught, and SKIP is offered after 8 misses. **GOAL RUSH** (endless chances, three lives), **MATCHDAY** (a daily match with a streak) and a **daily gift** calendar ending in the KORA GOLD ball. Four-card menu, STREET LEAGUE hidden, no midgame ad in the first three minutes. Old saves keep coins, upgrades and balls. Build: 2.0 MB on disk, 1.6 MB zipped; about 1.26 MB asked for before play. |
| 2.1.0 (THE DREAM) | 2026-11-30 | **A career to climb:** five stages from the neighbourhood to the World Final (54 chances), travel tickets, boots, training and coach, three daily missions, a locker and a career hub as the main menu. **Design:** every menu and the goal card in night blue, a clearer career road, a real settings gear. **Phones:** the match is drawn between control bars, so nothing covers the pitch. |
| 2.2.0 (BOLA) | 2026-11-30 | The game is renamed **BOLA**: a new wordmark with the ball as its O, your club is BOLA FC, the gold ball is BOLA GOLD, new coin, store art and site entry. The site address and saves are unchanged. **CrazyGames package:** progress through the SDK's Data module, safe areas, held page scroll, completion reporting, menus sized for desktop frames, no ads; covers and preview videos in `submission/`. |
| 2.3.0 (BOLA KINGS) | 2026-11-30 | The game is renamed **BOLA KINGS**: a new wordmark with a crown on the ball, new poster, app icons, covers and preview videos. Your club stays BOLA FC. A quieter two-second drum build-up while pulling back (the old sound also played twice over), with quieter power ticks. Site address and saves unchanged. |

## Dashboard numbers

Baseline: CrazyGames Basic Launch dashboard, 18–24 Nov 2026. Each device group needs 9 of 15 points to pass.

| Number | Baseline (18–24 Nov) | 1.3.0 after 7 days | 2.0.0 after 7 days |
| --- | --- | --- | --- |
| Desktop: average playtime | 4m53s (2 points; 3 at 5m34s) | | |
| Desktop: D1 retention | 1.52% (2 points; 3 at 2.82%) | | |
| Desktop: gameplay conversion | 66.85% (3 points; 4 at 66.95%) | | |
| Desktop: total | 7 / 15 | | |
| Mobile and tablet: average playtime | 4m57s (3 points; 4 at 6m44s) | | |
| Mobile and tablet: D1 retention | 0.97% (2 points; 3 at 3.03%) | | |
| Mobile and tablet: gameplay conversion | 37.43% (2 points; 3 at 41.91%) | | |
| Mobile and tablet: total | 7 / 15 | | |
| Funnel: game visited | 2,427 (100%) | | |
| Funnel: loading started | 1,596 (65.8%) | | |
| Funnel: playing started | 1,343 (55%) | | |
| Funnel: played 1 min | 1,178 (48.5%) | | |
| Funnel: played 10 min | 209 (8.6%) | | |
| Funnel: played 30 min | 21 (0.9%) | | |
| Returning users | 2.47% (bottom 20%) | | |
| D1 retention, all devices | 1.25% (bottom 20%) | | |
| Rating | 7.8 (37 votes) | | |
| Average loading time | 4.5 s, rising (2.8 s to 6.3 s over the week) | | |
| Crash rates | 0.17% / 0.23% | | |
