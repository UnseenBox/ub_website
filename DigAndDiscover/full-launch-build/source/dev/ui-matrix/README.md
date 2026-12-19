# UI size matrix (CrazyGames "no overlapping UI" check)
Playwright-core + system Chrome scripts used on 2026-11-25. Start `npm run dev -- --port 5199`, then
`node dev/ui-matrix/ui-matrix.cjs` (18 sizes: desktop 800x450...1920x1080, phones portrait/landscape; stages dig, workshop with 1/2/4 saws,
store, goals, collection, ledger, end of day). It prints OVERLAP / OFFSCREEN lines for HUD elements and the machines and saves screenshots;
`contact-sheet.cjs` builds overview sheets; `ui-offers.cjs` does the same with `?mockads` for the Special Offers wheel, end of day and shop discounts.
Edit the profile/output paths (they point to a session scratch folder) before running. Needs `npm i playwright-core` somewhere on the path.
