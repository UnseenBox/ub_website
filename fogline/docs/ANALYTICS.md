# Game events

Our own count of where players get to and where they stop, beside CrazyGames' dashboard.

## Switching it on

The build sends events when `VITE_TELEMETRY_URL` is set. For CrazyGames it goes in
`.env.crazygames` (that file is not in git):

    VITE_TELEMETRY_URL=https://unseenbox.com/api/telemetry

The website receives them at `app/api/telemetry/route.ts` and writes them to the
`fogline_events` table in its Neon database (made on first use). Without the variable, in
test mode, or on a developer's own machine, nothing is sent (a `localhost` address is the
one exception, for testing the sending).

## Privacy

No names, no ids that outlive the visit, no cookies. A random label made as the page opens
ties one visit's events together and is never saved. The endpoint stores no network address.
CrazyGames asks for a privacy notice when a game collects personal data beyond its SDK's
events (docs.crazygames.com/requirements/technical, "User Consent"); this design is meant to
collect none. Do not add an install id or anything about the person without adding that notice.

## Events

Every batch carries the visit label, the build (time it was made), device type and browser
language. Every event has `t`, seconds since the page opened.

| Event | When | Extra fields |
| --- | --- | --- |
| `html_ready` | The page arrived, before the game downloads | |
| `script_ready` | The game's script ran | `ms` |
| `sdk_ready` | The CrazyGames SDK settled | `ms`, `live` |
| `loading_start`, `loading_stop` | The loading screen | `ms` |
| `portrait_seen`, `landscape_ok` | A phone held upright, then turned | `seconds` |
| `screen_view` | A screen opens | `scene`, `from` |
| `button` | A button on the results or the map | `screen`, `id`, `mission` |
| `buy` | A purchase in Supplies | `item`, `supplies`, `screen` |
| `first_shot`, `first_kill` | The first of each in a visit | `mission` |
| `wave_start` | A wave begins | `mission`, `wave` |
| `wave_end` | A wave is cleared or lost | `mission`, `wave`, `result`, `seconds`, `bunker`, `kills`, `accuracy` |
| `mission_end` | A battle ends | `mission`, `mode`, `win`, `stars`, `seconds`, `attempt`, `guns`, `helped` |
| `intro_start` | A cutscene begins (the opening or one of Juniper's beats) | `beat` |
| `intro_skip` | The player skipped it (second tap) | `beat`, `at` (seconds in) |
| `intro_end` | It played to the end | `beat`, `seconds` |
| `cage_open` | A cage is shot open in battle | `mission`, `wave`, `gold` (the soldier inside, or empty) |
| `carrier_escape` | A Snatcher got away with cats | `mission`, `wave`, `cats` |
| `cats_home` | A battle ends: the cats brought home | `mission`, `count` |
| `recruit_join` | A cat soldier joins the squad | `id`, `mission` |
| `session_end` | The page is left or hidden (the last one counts) | `scene`, `mission`, `wave` |
| `error` | Something broke (five a visit at most) | `message`, `scene`, `mission`, `wave` |

`kills` and `accuracy` in `wave_end` are for the battle so far.

## Reading the numbers

From the repository root, with the website's database address in `.env.local`:

    node scripts/fogline-funnel.mjs --days 14
    node scripts/fogline-funnel.mjs --days 14 --device mobile

It prints how far visits got, the share that went on to another mission after a win and
after a loss (the number the first-session work is judged by), the opening cutscene (how many
skipped it and at which second), cats home per mission with the share of battles that lost a
cat to a Snatcher, the cat soldiers who joined, and visits by device. `node scripts/fogline-funnel.mjs
--help` lists the options; `node --test scripts/fogline-funnel-sums.test.mjs` checks the sums.

## Limits

- The endpoint is open: anyone can post to it. It checks shapes and sizes, but has no rate
  limit. Treat odd spikes with suspicion.
- Visits that block third-party requests (some ad blockers) are missing.
