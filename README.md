# Tumbleworks — Physics Sandbox

A 2D physics sandbox game: build with balls, crates, planks, wheels, springs and ropes on a custom verlet physics engine, knock down the crate tower, ride the seesaw, and bridge the gap so a ball can roll to the goal flag.

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Nghyuu/best-physics-sandbox-game-20261129-0300-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Nghyuu/best-physics-sandbox-game-20261129-0300-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

## How to play

Open `game/index.html` in a browser — no build step, no network, no libraries.

- **Goal:** build a bridge across the gap so a ball can roll to the red flag. A ball that reaches the flag triggers the GOAL banner and confetti. There is also a crate tower to knock down and a seesaw on a real pivot.
- **Tools (toolbar or keys 1–9):** Ball, Crate, Plank (drag for length + angle), Wheel, Spring (click two bodies to connect them), Rope (click to hang one), Pin (freeze a part, or click empty space for an anchor), Grab (drag parts around), Eraser.
- **Controls:** Space pauses, G cycles gravity (Earth / Moon / Jupiter / Zero-G), R resets the scene, C clears what you built.
- **Physics:** a from-scratch verlet point-mass engine — gravity, stacking, collapse, rolling, springs, ropes, substepped simulation with clamped velocities so fast parts can't tunnel through the ground or planks.

## Files

- `game/index.html` — page shell + toolbar + styles
- `game/src/main.js` — boot + fixed-timestep game loop
- `game/src/physics.js` — verlet engine (particles, constraints, collisions)
- `game/src/world.js` — scene, bodies, tools, goal detection
- `game/src/render.js` — canvas drawing (terrain, bodies, dust, confetti, banner)
- `game/src/input.js` — mouse, keyboard, toolbar wiring
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|end`)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes `dossier.json`
