# BOLA KINGS: CrazyGames Basic Launch submission

Built 2026-11-30 from `crazy-goal/` (version 2.3.0). Requirements read from docs.crazygames.com the same day.

## Files to upload

| What | File |
| --- | --- |
| Game build (zip, `index.html` at the root) | `bola-kings-crazygames.zip` (1.6 MB, 42 files, 2.0 MB unzipped) |
| Cover, landscape 1920x1080 | `covers/bola-kings-landscape-1920x1080.png` |
| Cover, portrait 800x1200 | `covers/bola-kings-portrait-800x1200.png` |
| Cover, square 800x800 | `covers/bola-kings-square-800x800.png` |
| Preview videos | **Not recorded for BOLA KINGS.** CrazyGames asks for a landscape and a portrait video with a submission; record them with `node submission/tools/video.mjs` (see Rebuild) |

## Submission form

- **Title:** BOLA KINGS (not checked against other games' names)
- **Category:** Sports (soccer / football)
- **Tags:** soccer, football, sports, 2D, skill, aiming, career, level-based, mobile, mouse
- **Orientation:** landscape and portrait (both)
- **SDK:** yes, CrazyGames SDK v3
- **Progress save:** yes, **using the Data module of the CrazyGames SDK** (select exactly this, or saves stay local)
- **Ads:** none (Basic Launch; the build has `VITE_ADS=off`)
- **Multiplayer:** no. **In-game purchases:** no.
- **Languages:** English, Arabic (follows the SDK's locale; English otherwise)

### Description

> BOLA KINGS is a street football career in one flick. Pull back, let go, and bend, lob and bank the ball past defenders and
> the keeper. Pass to a teammate and you kick again from their feet, so every chance is a little puzzle with more than
> one answer.
>
> Climb five stages, from the neighbourhood and the dirt pitch to the city stadium, your national team and the World
> Final: 54 chances, a boss match at the end of each stage, and travel tickets to earn along the way. Chase three stars
> on every chance, buy better boots, training and coaching, collect new balls, and use boosts such as HARISSA, MAGNET
> and RUBBER when a shot needs a little magic.
>
> Come back for GOAL RUSH (endless chances, three lives), the daily MATCHDAY match with a streak, three daily missions
> and a daily gift.

### Controls

**Desktop**

- Drag with the mouse (pull back) to aim, release to shoot
- F: switch between ground and lofted shot
- Q / E: bend left / right
- R: retry, P: pause, M: sound

**Mobile and tablet**

- Drag anywhere to aim, lift your finger to shoot
- GROUND / AIR buttons and the BEND slider change the shot
- Tap the badges to arm a boost, tap PAUSE for the menu

## Requirements check

| Requirement (Basic Launch) | Status |
| --- | --- |
| Initial download ≤ 50 MB (≤ 20 MB for the mobile homepage) | 1.4 MB to first gameplay, measured with the SDK; total 2.0 MB |
| ≤ 1500 files, relative paths only | 42 files, relative |
| SDK gameplay start when play begins | Fires about 1.4 s after load on this machine; loading start/stop and stop events too |
| No ads, no ad buttons without effect | No ad calls and no ad buttons on any screen checked (skip is free) |
| Readable at CrazyGames frame sizes | 907x510 to 1920x1080, 800x450, 1080x607 and two phones: no clipped or off-screen items |
| Same physics at any refresh rate | Fixed 240 Hz physics step |
| English included, locale from SDK | Yes, with Arabic |
| No fullscreen button, no external links or cross-promotion | None (the friend duel of the website version is left out) |
| Escape not used, page does not scroll, no right-click menu | P pauses; wheel, arrows and space are held |
| Text not selectable, sound resumes on iOS after interruptions | Yes |
| Safe areas in the CrazyGames app | Uses the SDK's `--safe-area-inset-*` variables |
| New players land in gameplay | Yes, straight into the first chance |
| PEGI 12 | Cartoon football, no violence |
| Progress saved | Data module; a save made before moves in once |
| Completion and feedback context | `reportGameCompletedPercentage` and `setGameContext` sent |

## Before you press Submit

1. In the Developer Portal, upload the zip and open the **QA tool / preview**. Check that gameplay start appears, that
   a goal saves, and that reloading keeps progress.
2. Try it on a real Android phone and, if you can, an iPhone and Safari. This build has been checked only in headless
   Edge, not on real devices or Safari.
3. Play a few chances in every stage. Stages 3 to 5 are generated and proved winnable by the headless player, but few
   people have played them yet.

## After launch

Basic Launch lasts 7 to 21 days (500 plays). From 23 November 2026 CrazyGames measures four numbers: average play
time, day-1 retention, conversion (a visit that plays at least a minute) and click-through rate on the cover.

## Rebuild

```
npm run build:crazygames        # needs .env.crazygames (not in git): VITE_PORTAL=crazygames, VITE_ADS=off
node tools/shots/build.mjs
node tools/shots/qa.mjs         # the size and requirement checks
node submission/tools/video.mjs # needs .shots/routes.json (goal routes) and ffmpeg
```

Then zip the contents of `dist-crazygames/`.
