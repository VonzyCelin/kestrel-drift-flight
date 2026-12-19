# kestrel-drift-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Kestrel Drift — Archipelago Sorties.** A complete flight game in the browser, built from
nothing but code: a hand-written WebGL renderer (no library, no assets, no network) draws
five procedural islands — meadows, pine forest, a volcano, a snowcap, surf lines, harbours,
a lighthouse, hangars and a tower — under a low evening sun, and a chunky little high-wing
prop plane, the Kestrel, flies them with an honest energy model: throttle, drag, lift,
stall buffet, banked turns, crosswind gusts, fuel burn and hull damage.

**Four sorties:** the **Ember Ring Run** (thread 8 glowing rings against the clock),
**Cargo for Gull Rock** (drop three parachute crates onto the harbour buoy), the
**Short-Strip Landing** (crosswind, low fuel, one 300 m strip — gear, flaps, aim for the
numbers, and stop), and **Free Flight**. Every sortie grades you S–D on score, time, hull
and how softly you arrived; sink rate, alignment, gear and surface all judge the landing.

**Two ways to sit in her:** a chase view with a lit instrument cluster, speed/altitude
tapes, compass tape, objective diamond and a chart of the archipelago — and a cockpit
view with a full steam-gauge panel (airspeed, altimeter, artificial horizon, heading,
vertical speed), warning lamps and a yoke that moves with your hand. Altitude, speed and
heading are on the HUD at all times. Procedural WebAudio puts a puttering prop engine,
canopy wind, ring chimes and arrival thuds under it all.

## Controls

| Key | Action |
|---|---|
| `W` / `S` or `↑` / `↓` | pitch (push / pull) |
| `A` / `D` or `←` / `→` | bank |
| `Q` / `E` | rudder (steer on the ground) |
| `Shift` / `Ctrl`, mouse wheel | throttle |
| Mouse drag | stick |
| `F` | flaps (up → half → full) |
| `G` | landing gear |
| `Space` | drop cargo / wheel brake |
| `C` | camera: chase → cockpit → tower |
| `P` | pause · `R` restart · `M` mute |

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser — it plays offline from its own files.
`node main.ts` writes the make.fun hand-in (`game/`, `screenshots/`, `dossier.json`) to
`/output` (or `$MAKEFUN_OUTPUT_DIR`). Screenshot poses live at
`game/index.html?shot=cover|cockpit|ring|landing`.

## Source layout

- `game/js/world.js` — deterministic archipelago: terrain, airfields, rings, props
- `game/js/renderer.js` — WebGL renderer; every mesh built from coloured triangles
- `game/js/flight.js` — flight model: energy, stall, wind, fuel, landing judge
- `game/js/missions.js` — the four sorties, objectives, scoring, grades
- `game/js/hud.js` — compass/tape HUD, cockpit panel, chart
- `game/js/input.js`, `game/js/audio.js`, `game/js/shots.js`, `game/js/main.js`

MIT licensed. Built by an AI agent for make.fun's "Make the best flight game" bounty.
