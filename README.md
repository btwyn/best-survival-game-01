# LAST EMBER — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/btwyn/best-survival-game-01/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/btwyn/best-survival-game-01/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down 2D survival game for the [make.fun best-survival-game-20261130-2200 bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

> The fire died at dusk. The mountain took your friends. Walk out before the last
> ember fades — or become part of the snow.

## How to play

Serve the game locally (`node serve.ts` from this directory, then open
http://localhost:8080) — it runs entirely offline; all art is drawn on canvas and all
sound is synthesized with WebAudio.

- **Move** WASD / arrows · **Sprint** Shift (loud, drains stamina) · **Sneak** C
  (slow, quiet, hidden in cover) · **Dodge roll** Space (brief invulnerability)
- **E** gather / interact · **Q** craft menu · **F** throw bait · **1–4** use items
  (berry / bandage / torch / bait) · **P** pause · **M** mute

## The game

Five stages — **Ember Camp → Whisperwood Forest → Hollow Cave → Whitepeak blizzard →
Evac Point** — each a fixed 1280×720 arena with its own weather, light and danger.
Reach the exit gate to advance; in stage 5 the helicopter leaves after 150 seconds.

- **Wolves with an 8-state AI** — PATROL / HEARD / CHASE / POUNCE / SEARCH / FLANK /
  DISTRACTED / STUNNED — shown live in the intent panel with a state countdown bar.
  They hunt by sight and by the noise you make; an alpha and a cave bear join the pack.
- **Every obstacle has two routes**: a fast, exposed crossing and a slow, hidden one,
  both marked on the ground.
- **Gather → craft**: wood, stone, berries, herbs and ember shards become campfires,
  torches, bandages, snare traps and shelters. Fire is light, warmth and healing.
- **Pressure**: a nightfall timer per stage (night makes the pack aggressive), hunger,
  and freezing cold on Whitepeak.
- **3 side quests per stage** (15 total), a hidden relic per stage, ember-shard
  currency, and a pick-1-of-3 talent after every run that persists between runs.
- **Results screen**: per-part scores (Survival / Stealth / Gathering / Quests / Speed),
  an S/A/B/C grade, and a danger-proximity curve showing how close the wolves got.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | Canvas + status line, loads `src/main.js` |
| `game/src/config.js` | Tuning numbers, palette, stage/quest/talent tables |
| `game/src/random.js` | Seeded RNG (mulberry32) |
| `game/src/input.js` | Keyboard / pointer input |
| `game/src/audio.js` | Procedural WebAudio sounds |
| `game/src/world.js` | State, stages, quests, wolf AI, crafting, scoring |
| `game/src/render.js` | All canvas drawing: world, HUD, panels, screens, curve chart |
| `game/src/shots.js` | Staged scenes for `?shot=title\|play\|night\|results` |
| `game/src/main.js` | Boot, fixed-step loop, screens, `?shot=` handling |

## Screenshots

`?shot=title`, `?shot=play`, `?shot=night`, `?shot=results` (add `&seed=N` for a
repeatable layout). Taken with `../shots-tool/shots.mjs` — see `shots.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
