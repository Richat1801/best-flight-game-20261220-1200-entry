# Kestrel Courier — Dawn Ring Run

![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/Richat1801/best-flight-game-20261220-1200-entry/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/Richat1801/best-flight-game-20261220-1200-entry/reward.svg)

Entry for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

A chase-view flight game over Kestrel Bay at dawn. Thread the gold rings
between the headlands, mind your fuel, hull and the crosswind, then bring
the little mail plane home to runway 09.

## Missions

1. **Dawn Ring Run** — 12 rings over the bay, gentle crosswind, full tank.
2. **Low Pass Courier** — 9 low gates between the headlands.
3. **Storm Mail** — 14 rings in gusting crosswind on a tight tank.

Scoring rewards ring accuracy (dead-centre bonuses), combos, a smooth
landing, time under par, and fuel and hull brought home. Grades run D to S.

## Controls

- `←` / `→` (or `A` / `D`) — bank
- `↑` climb · `↓` dive
- `W` / `S` — throttle (mouse wheel works too)
- `F` — flaps (slower, liftier, lower stall speed)
- Drag with mouse or touch to steer toward the pointer
- `1` / `2` / `3` — choose mission · `Enter` — take off
- `P` pause · `M` sound · `R` restart · `Esc` title

Watch the instruments: compass tape with heading, speed and altitude tapes,
vertical speed and AGL, throttle/fuel/hull gauges, artificial horizon and a
route bar. Stall, terrain and low-fuel warnings flash when you earn them.

## Run it

Static files, no build step, no network:

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes: `?shot=cover|title|landing|debrief`.

## Layout

- `game/` — the game (`index.html` + ES modules under `game/src/`, one job
  per file: `config`, `terrain`, `world` flight model, `render`, `hud`,
  `input`, `audio`, `shots`)
- `screenshots/` — four real renders of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed. All art, terrain, sound and names are original and procedural.
