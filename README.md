# sunrise-ring-runner-flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/hklkalok/sunrise-ring-runner-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/hklkalok/sunrise-ring-runner-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Sunrise Ring Runner** is a dawn ring-course flight game. Pilot a coral-and-cream low-wing tourer in chase view (press `C` for the cockpit) over a sunrise archipelago — sand spits, pine islands, glittering water — and thread nine golden rings in order before the clock runs out. Centre hits pay a bonus, every ring buys four more seconds, and the course ends with a landing on the island runway, edge lights still burning.

The panel is always lit: airspeed, artificial horizon, altimeter, throttle, vertical speed, a heading tape and a course map. Watch the stall warning, mind the hillsides, and do not ditch in the bay.

- **Steer:** arrow keys / WASD, or move the mouse and the plane banks toward it
- **Throttle:** Shift / Ctrl, or the mouse wheel
- **C** camera · **P** pause · **M** mute · **R** restart
- Screenshots in `screenshots/` are real frames from the game. Sound is synthesised live with WebAudio — propeller, wind, ring chimes. No downloads, no network requests; the whole game is static files under `game/`, rendered by a small software 3D engine on a 2D canvas.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
# or hand it in / build the dossier:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=hklkalok&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
