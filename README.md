# SKYHOLLOW

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Dederobby/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Dederobby/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

SKYHOLLOW is a voxel sandbox with a twist: gravity is reversed. The ground hangs above you and the sky is below. Mine the ceiling, build against the fall, and collect 10 glowshards to win — while snatchers hunt you from the dark. It runs offline in a desktop browser from static files — no network, no build step.

## Play

Serve the game with `node serve.ts` and open http://localhost:8080.

- **Left click** — mine · **Right click** — place a block
- **Space** — push off · **Shift** — brace · **E** — craft
- **WASD** — move, **mouse** — look

## Goal

Collect 10 glowshards to win. Mine wood and stone from the ceiling, craft planks and tools, and don't let the snatchers touch you — every hit costs hearts, and a fall into the sky below is fatal.

## Layout

- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `game/` — the game itself: `index.html` plus `src/` (config, seeded noise, blocks, world, player, mobs, HUD, audio, effects, main loop).
- `screenshots/` — four real renders of the game's own code.
- `tools/` — the browser probe and verification helpers.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed. An entry for the [make.fun Make Minecraft (with a twist!) bounty](https://make.fun/bounty/make-minecraft-01).
