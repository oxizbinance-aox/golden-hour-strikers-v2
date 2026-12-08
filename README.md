# Golden Hour Strikers v2

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/oxizbinance-aox/golden-hour-strikers-v2/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/oxizbinance-aox/golden-hour-strikers-v2/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5-a-side arcade football game played under sunset floodlights — built for the
[make.fun "Make the best soccer game" bounty](https://make.fun/c/best-soccer-game-20261207-1600).

Crimson (you) take on Navy (the AI) in a single two-minute match. If the score
is level when the clock hits zero, the game goes to golden goal: next goal wins,
and if nobody scores within a minute, the points are shared.

## How it plays

- **Move** — WASD or arrow keys. The gold-ringed player is yours; X switches
  to the teammate nearest the ball when you are defending.
- **Shoot** — hold Space to charge the shot, release to fire. A full charge
  (about 0.8 s) is a rocket; a tap is a placed finish. The ring around the
  ball fills as you charge.
- **Sprint** — hold Shift for a burst of pace. It drains the stamina bar under
  your player in about three seconds and refills in two when you ease off.
- **Pass** — X while you have the ball picks out the best-placed teammate.
- **Pause / mute** — P pauses, M mutes, and both have buttons on screen too.
  Everything is clickable: difficulty, kick-off and play-again are all buttons,
  so mouse-only play works as well as keyboard.

## The match

Two teams of five — a keeper, two defenders, a midfielder and a striker each,
with names and shirt numbers (Adi, Bima, Cakra, Dewa and Eko for Crimson;
Fajar, Guntur, Hadi, Irfan and Jaya for Navy). Crimson attack the right-hand
goal, Navy the left.

The ball has real weight: it rolls with friction, bounces off the touchlines,
deflects off defenders, and only counts as a shot when it is genuinely
on target — sprayed wide, it never shows up in the stats. Keepers read a shot
once, commit to one dive, and either catch it (a save) or watch it hit the net.
Goals trigger a banner with the scorer's name and number, a net bulge, a
confetti burst and the crowd bouncing in the stands.

Pick a difficulty on the title screen before kick-off:

- **Amateur** — slower opponents, a sleepier keeper, fewer Navy shots.
- **Pro** — the balanced game the numbers were tuned around.
- **Legend** — faster opponents, a quicker keeper, harder pressing.

## What the AI does

Your teammates hold their shape, push up in support and pass when they are
closed down. Navy press the ball, mark goal-side and only shoot from a real
chance in front of goal, with a breather between attempts. Both keepers track
the ball along their line and dive at the shot's projected crossing point.

## Sound

Everything is synthesized live with WebAudio — no audio files. A whistle for
kick-off and full time, a thump for every kick, a crowd swell for every goal,
and a low ambient murmur underneath it all. M mutes everything.

## Tech

- Plain HTML5 canvas, ES modules, no libraries and no network requests —
  every file the page loads lives under `game/`.
- Fixed 1/60 s simulation step, seeded RNG: the same seed always replays the
  same match, which is how the screenshots were staged.
- A ball-following camera that sits wide on the title screen and zooms to
  1.35× during play, so the players stay big and readable.
- `main.ts` (Node 22+) copies `game/` and `screenshots/` to the output
  directory and writes the entry dossier with the vendored make.fun library.

## How to run

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open the page in desktop Chrome, pick a difficulty and hit **KICK OFF**.
To stage the screenshots exactly as submitted:

```sh
# ?shot=start | play | goal | end, &seed=N — same seed, same frame
open http://localhost:8080/?shot=play&seed=7
```

## How to hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That writes `out/dossier.json` next to the game and the four screenshots.

## License

MIT — see `LICENSE`.
