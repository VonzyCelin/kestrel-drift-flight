# Kestrel Drift II — 6 Sorties, 5 Islands, Storm & Night Mail

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A golden-hour archipelago flight game in a red seaplane. Six sorties over five
procedural islands — ring runs, cargo drops, a short-strip landing, a storm
rescue, moonlit night mail and free flight — with chase and cockpit views,
a full instrument HUD, and procedural engine/wind audio. Static, offline,
zero dependencies: open `game/index.html` in a desktop browser and fly.

![Cover](screenshots/1-cover.jpg)
![Cockpit](screenshots/2-cockpit.jpg)
![Ring run](screenshots/3-ring.jpg)
![Night mail](screenshots/4-night.jpg)

## The 6 sorties

| # | Sortie | Brief |
|---|--------|-------|
| 1 | ◎ Ring Run | Thread 8 glowing rings over Aurelia and Brine Cay; centre hits score double. |
| 2 | ▣ Cargo Drop | Drop 3 supply crates (Space) onto marked zones; bullseyes pay best. |
| 3 | ✈ Short-Strip Landing | Put her down slow, flat and centred on the Dunehaven strip. |
| 4 | ⚡ Storm Rescue | Find the flare in the squall, fly low over the boat, race home. |
| 5 | ☾ Night Mail | Touch 3 lighthouse beacons by moonlight and deliver to Ember Isle. |
| 6 | ✦ Free Flight | Five islands, no orders; score for low passes, steep banks, altitude. |

## The world

5 islands — **Aurelia** (town, lighthouse, runway), **Brine Cay** (fishing
village), **Cinder Peak** (volcano with lava crater and snowcap),
**Dunehaven** (desert strip, windmills) and **Ember Isle** (night-mail town) —
with 150 houses with lit windows, 300+ trees, 7 turning windmills,
2 lighthouses with rotating beams, sailboats with wakes, flapping bird
flocks, drifting clouds, sun glitter on the sea, and wingtip contrails.
Four palettes: day, golden hour, storm (rain, lightning, gusts) and night
(stars, moon, town lights).

## Flying

- **Fly:** arrow keys / WASD / mouse · **Throttle:** Shift / Ctrl
- **Space:** drop cargo · **C:** chase ⇄ cockpit (working gauges + yoke)
- **B:** brake · **M:** mute · **Esc:** menu · **1–6:** pick a sortie
- Flight model: banked coordinated turns, throttle/drag/gravity energy,
  stall with nose-drop, wind and storm gusts, fuel burn, hull damage on
  hard arrivals. HUD shows altitude/AGL, speed, heading, a compass tape
  with objective marker, a live minimap, fuel/hull/throttle bars, and
  stall / low-fuel / sink-rate warnings. Scores earn S–D grades; best
  scores persist per sortie.

## Sound

Procedural WebAudio only — twin-oscillator engine pitched by throttle,
filtered-noise wind by airspeed, and chimes for objectives. No audio files.

## Layout

```
game/index.html        entry point (open this)
game/style.css         HUD, menu and results styling
game/js/world.js       deterministic archipelago generation (5 islands, props)
game/js/flight.js      pure flight model (turns, energy, stall, ground contact)
game/js/missions.js    6 sortie definitions + scoring/grades
game/js/renderer.js    Canvas2D pseudo-3D renderer (sea, islands, plane, cockpit)
game/js/hud.js         instruments, compass tape, minimap
game/js/audio.js       procedural WebAudio engine/wind/chimes
game/js/input.js       keyboard + mouse controls
game/js/main.js        game state, sortie logic, ?shot= poses
screenshots/           4 posed captures (cover, cockpit, ring, night)
tests/run-tests.mjs    unit tests for flight/world/missions logic
main.ts                hand-in generator → game/, screenshots/, dossier.json
```

Screenshot poses: `game/index.html?shot=cover|cockpit|ring|night` render
deterministic scenes (the four images above).

## Tests & hand-in

```sh
node tests/run-tests.mjs     # flight model, world gen, scoring
node main.ts                 # writes hand-in to $MAKEFUN_OUTPUT_DIR or /output
```

## Licence

MIT — see [LICENSE](LICENSE).
