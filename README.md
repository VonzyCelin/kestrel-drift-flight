# Kestrel Drift III — Sunlit Archipelago Air Rally

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/VonzyCelin/kestrel-drift-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A bright 3D flight game in hand-written WebGL — no libraries, no CDN, fully
offline. Six sorties over five sunlit procedural islands in a red floatplane:
thread gold rings over Aurelia town, parachute cargo onto island pads, grease
the Dunehaven short strip, buzz four lighthouses, slalom the volcano crater,
or just fly. Chase and cockpit views with a lit six-gauge instrument panel,
compass strip, minimap, procedural engine/wind audio.

![Cover — ring rally over Aurelia](screenshots/1-cover.jpg)
![Cockpit — lit gauges, rings ahead](screenshots/2-cockpit.jpg)
![Volcano slalom — Cinder Peak crater](screenshots/3-volcano.jpg)
![Menu — six sorties](screenshots/4-menu.jpg)

## The 6 sorties

| # | Sortie | Brief |
|---|--------|-------|
| 1 | ◎ Ring Rally | Thread 10 gold rings from Aurelia town to Brine Cay; centre hits pay double. |
| 2 | ▣ Cargo Drop | Drop 4 supply crates (Space) onto marked pads; bullseyes pay best. |
| 3 | ✈ Short-Strip Landing | Put her down slow, flat and centred on the Dunehaven strip. |
| 4 | ⚓ Lighthouse Tour | Buzz all 4 lighthouses low and close, then land back at Aurelia. |
| 5 | △ Volcano Slalom | Slalom 8 rings around Cinder Peak and over the glowing crater. |
| 6 | ✦ Free Flight | Five islands, no orders; score for low passes, steep banks, altitude. |

Every sortie grades S/A/B/C/D on score, time and hull, and your best grade
per sortie is remembered.

## The world

5 islands — **Aurelia** (town, church spire, town-hall dome, runway,
lighthouse), **Brine Cay** (fishing village), **Cinder Peak** (snowcapped
volcano with a glowing lava crater), **Dunehaven** (desert strip, windmills)
and **Ember Isle** — with 200+ houses with lit windows, 600+ trees, beach
palms, 7 turning windmills, 4 lighthouses with sweeping beams, sailboats
with wakes, flapping bird flocks, drifting clouds, sun glitter and specular
sparkle on the sea, wingtip contrails and splash spray on the floats.
Four bright palettes: morning, noon, golden hour and peach.

## Flying

- **Arrows / WASD / mouse** — bank and pitch (pull = nose up, like a stick)
- **Shift / Ctrl** — throttle · **B** — brake · **Space** — drop crate
- **C** — chase ⇄ cockpit · **P** — pause · **R** — restart · **M** — mute · **Esc** — menu
- Bank to turn, pitch trades speed for height; slow + nose-up stalls.
  Land on strips or splash down on the floats — hard arrivals cost hull.

## Run it

Static files, zero dependencies: open `game/index.html` in a desktop browser,
or `node serve.ts` and visit http://localhost:8080.

Tests for the pure flight/world/mission logic: `node tests/run-tests.mjs`
(37 assertions). Hand-in build: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
writes `out/dossier.json` via the vendored make.fun `buildDossier`.

MIT licensed. Built for the make.fun best-flight-game bounty.
