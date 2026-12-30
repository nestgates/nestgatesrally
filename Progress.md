# NEST Gates Rally: progress log

Read this first whenever work resumes. The owner approved Phases 2 to 6 in advance on 30 Dec 2026 (see the note at the top of CLAUDE.md). Do not ask questions: decide, record here, continue.

## Where we are
* Phase 1: done and approved at commit 8dea33a.
* Phase 2: in progress.

## Locked driving reference (8dea33a), alone on the track, best flying lap
| Driver | Lap | Must stay within |
|---|---|---|
| Drift and nitro bot (tests/drivers.js) | 37.65 s | 0.3 s |
| Clean bot | 40.89 s | 0.3 s |
| Never brakes | 43.89 s | 0.3 s |
| Never brakes, nitro held | 44.50 s | 0.3 s |
| 2 s steering into a wall | 1 hit | exact |

`npm test` checks these in tests/balance.test.js and tests/barrier.test.js. Barrier sliders stay at wallTrigger 1, wallGrip .5, wallTime 1, wallSlow 45.

## Plan
* Phase 2, the race: racing line using the road width, rivals (3, careful, balanced, brave) with drift and nitro under the player's rules, grid, five lights, perfect start, checkpoints, 3 laps, positions, wrong way, results, restart, time trial with ghost, slipstream, rival near miss, clean lap nitro, soft car to car contact, catch up help on Easy and Normal, 20 simulated races per difficulty.
* Phase 3, the look: one finished 200 m stretch first, then all zones. NEST Gates branding on both sides all the way round, corner arrows and braking boards, camera never through walls, tunnel or hills.
* Phase 4, effects: smoke, red dust, splash, tunnel rays, blur, full nitro, sparks and scrape marks on every barrier contact.
* Phase 5, finish: title, menus, settings, sound in code, touch, quality levels, loading bar, pause, results, no WebGL2 message, reduced motion, colour safe, debug off by default.
* Phase 6, ready to test: automated full races, 20 minute soak, dist build, README with credits, StartGame.bat.

## Decisions
(newest last)

## Known problems
* Direct3D warning X4122 inside three.js packing.glsl: accepted by the owner.
