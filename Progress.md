# NEST Gates Rally: progress log

Read this first whenever work resumes. The owner approved Phases 2 to 6 in advance on 30 Dec 2026 (see the note at the top of CLAUDE.md). Do not ask questions: decide, record here, continue.

## Where we are
* Phase 1: done and approved at commit 8dea33a.
* Phase 2: done (race logic 38e1534, browser race in the next commit, tag phase2).
* Phase 3: next.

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
* Racing line: minimum curvature (fourth difference relaxation, several scales), 6.2 m from the centre at most (road half width 7 m). Rivals may use 6.4 m.
* Rival speed: a speed profile along that line (corner limit from the same grip the player has, engine and braking passes). Rivals drive a fraction of it ("skill"). Nitro is fired where the profile shows room ahead.
* Rival difficulty, tuned from simulation (rival best lap alone, seeds 1 to 3): Easy skill .765 .785 .8 gives 51.9, 50.5, 49.5 s; Normal .86 .88 .9 gives 46.2, 45.1, 44.2 s; Hard .96 .975 .99 gives 41.4, 40.9, 40.3 s. All inside the targets (Easy 49 to 53, Normal 44 to 47, Hard 40 to 42).
* Rival barrier hits per lap alone: Easy 0, Normal 0.22 at worst, Hard 0.21 average in races. Their drift ends early when it runs wide (past 5.6 m and moving out), so they do not copy the drift and nitro bot's hit.
* The drift and nitro bot (tests/drivers.js) still hits once a lap near metre 1023: it drifts at full lock and runs wide. Three fixes were tried (an edge reflex, ending the drift at the edge, a hold check); each moved its locked lap by 0.5 to 2.9 s, so the bot was left as it was. The hit belongs to that test driver, not to the driving.
* Catch up: only the rivals' target speed changes, at most 4 percent either way, never in the last 300 m and never on Hard. It never touches grip, nitro or the player.
* The player starts at the back of the grid (4th), in all race modes. Time trial: alone, 3 laps, then results.
* Clean lap nitro (a third of the bar) is not given on the final lap, where it could not be used.
* Car contact: three circles per car, pushed apart by position, a soft impulse (restitution .2), path turn limited to 0.06 rad per touch, a little speed lost by both. Twenty races per difficulty: nobody stuck, nobody through a wall. Leaning on rivals is slower than racing clean (8 races: 1103 s against 1088 s).
* Twenty races per difficulty with the rough keyboard driver: Easy 20 wins, Normal 3 wins (places spread 1 to 4), Hard 0 wins.
* Playwright starts its own Vite on port 5179 with --bypass-lock, so the owner's own dev server can keep running.
* Debug panel now hidden by default (F2, or ?debug in the address). It covered the map.
* Free drive (?s=metre, ?auto, ?shot) is kept for screenshots and checks: no lights, no rivals, no end.

## Known problems
* Direct3D warning X4122 inside three.js packing.glsl: accepted by the owner.
