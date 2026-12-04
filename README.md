# Pale Seam Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/bjc2006429-oss/best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/bjc2006429-oss/best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

The storm front is about to erase the navigation baseline. You fly one small survey skiff on a final 120-second sortie: chart four fixes across a fixed star chart and get home to Keel Anchorage before the front closes. Every discovery rewrites the way home — a fuel cache, a forecast of the storm's next phase, a safe gap cut through the burning band.

## How it plays

- **Two budgets, one route**: 100 fuel and a 120-second countdown. Thrust costs 7 fuel/s, braking 8/s, turning and coasting are free — burn a second then glide is cheap but slow, full throttle is fast but dear. That is the route decision.
- **The Pale Seam**: a vertical storm band splits the near three sites from the far two. It burns for 12 seconds of every 20 (6 fuel/s inside it) and calms for 8. Cross on the calm, or open a permanent gap.
- **Five discoveries change the next move**: Silt-Eye's wind vane puts the storm's next phase switch on your HUD; Tallow Well's reserve oil adds +36 fuel; Hem Relay's calibration cuts a north gap through the Seam; Fray Crown's shepherd beacon buys +18 fuel at the service buoy; Glass Shoal's crack survey cuts a south gap straight home. Near sites are worth 1 fix each, far sites 2 — any winning route must cross the Seam.
- **Scan and dock**: Q scans every site within 170 units and reveals its berth and reward; E docks within 36 units of a berth at 24 u/s or slower. Win by filing 4 fixes and docking back at Keel; lose if the clock hits zero outside port.
- **Feel**: short amber thrust cone and bright particles, a fading exhaust trail, a cyan scan pulse that answers, a discovery banner that lands with a chord, and a return track drawn through the gap you opened.

## Controls

| Input | Action |
|---|---|
| W / ↑ | Thrust |
| A / ←, D / → | Turn |
| S / ↓ | Brake |
| Q | Scan |
| E | Dock |
| Esc | Pause |
| Enter | Launch / resume / confirm restart |
| R | Restart panel |
| Mouse | Click a site to set the route, click empty chart to clear it; menus |

## Run it

Open `game/index.html` in desktop Chrome. Pure 2D canvas, zero external libraries, zero downloaded resources, zero network requests — every script and sound is a file under `game/` or a `data:` URI, and the sound effects are synthesised with WebAudio. To serve it locally: `node serve.ts` (serves `game/` at http://localhost:8080).

Verified by real keyboard play-testing (thrust drops fuel 100 → 82 and builds speed) and staged-frame checks of all four screenshots: 0 console errors, 0 network requests.

## Structure

- `game/` — the game itself: `index.html` plus 7 focused JS modules (main, chart, flight, survey, render, input, audio), one job each.
- `main.ts` — the hand-in entry point: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — the kit's copy, unchanged.
- `screenshots/` — 4 real renders of the game's own code in a browser: cover (88 fuel, 2/4 fixes, 1:18), scan echo (78 fuel, 2/4, 1:05), discovery (73 fuel, 4/4, 0:58), chart filed (56 fuel, 4 filed, 0:25).
- `test.mjs` — the play test: syntax checks, live keyboard play, zero-error / zero-network checks, and the four screenshot stages.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wjabc6q2&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
