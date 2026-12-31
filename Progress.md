# NEST Gates Rally: progress log

Read this first whenever work resumes. The owner approved Phases 2 to 6 in advance on 30 Dec 2026; that temporary authority ended with Phase 6 and its note was removed from CLAUDE.md and AGENTS.md. The normal rules apply again: stop and wait for approval.

## Where we are
* Phase 1: done and approved at commit 8dea33a.
* Phase 2: done (race logic 38e1534, browser race in the next commit, tag phase2).
* Phase 3: done (bee8121, 2c1d92d, 1f25656, tag phase3).
* Phase 4: effects built and checked (tests/e2e/effects.spec.js). Committed together with the first Phase 5 screens, because both touch main.js; the phase4 tag sits on that commit.
* Phase 4: tag phase4 (f93d322).
* Phase 5: done (f93d322, 1b3f73a, tag phase5).
* Phase 6: done (tag phase6). Full check passed on 31 Dec 2026: 126 unit tests, file names, build, 22 browser checks, whole races from the built game in dist on Easy, Normal, Hard and time trial. 20 minute soak passed. Approved by the owner.
* Polish round (31 Dec 2026): look items 1 to 9, free drive without perfect start, near misses tuned, camera on C, StartOnPhone.bat. No driving change: the locked laps are unchanged to the hundredth. Waiting for the owner's review.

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
* Phase 3 was built zone by zone in one pass, not as one finished 200 m stretch first: the shared pieces (printed barriers, arrows, flags, billboards) are the standard and repeat round the lap. The lap pictures every 100 m are the check.
* Logos: trimmed copies in public/logos (nWave, emblem, rally) made by scripts/trimLogos.js with Node's zlib. Only the empty transparent border is cut. brand/ is untouched.
* Font: Montserrat is installed on this computer for this user only. Canvas text asks for Montserrat, then Segoe UI, then Arial. No font file was added (it would be a new dependency).
* Barrier panels: 3.84 by 0.96 m printed faces, 1 m tall barrier body, face still at 9 m. Repeat: emblem, NEST Gates with the light icon, nestgates.site, NEST Gates, then two imigongo panels. Corner arrows replace them on the outside of every bend tighter than 62 m radius, from 14 m before to 6 m after.
* Bends with arrows, kerbs and braking boards (150, 100, 50 on the outside) come from the curvature, so they follow the track file: 408, 488, 570, 752, 872, 978, 1044 (and boards only where the radius is under 56 m).
* The chase camera stays within 8.3 m of the middle, inside the barriers: so it cannot enter the tunnel wall or the hills.
* Engine quirk: R.matte multiplies by vertex colours, so plain three.js geometries need a white colour attribute (circuit.js white()), or they render black.
* Speed on this computer's chip (Intel Graphics 0x7D67, Direct3D 11, 1280 by 720, 4 cars, frame cap off): the full route with live car reflections cost 21 to 24 ms on Medium. Fixes in order: lake water without transmission on Medium and Low (transmission draws the scene twice), no live reflections on Medium (2 extra scene renders a frame, about 7 ms), only trees within 34 m of the road cast shadows. Medium now 13.2 to 15.8 ms at metres 60, 430, 740, 1130, 1450. The brief's Medium reflection size 128 is therefore 0: an owner decision to revisit on faster hardware.
* Frame time test: npx playwright test -c playwright.perf.config.js (opens a real browser window on the graphics chip). Results in shots/perf.json.

* Effects (src/world/effects.js): two particle pools (soft: smoke, dust, spray; glow: sparks, embers) and a pool of scrape marks. Emission is a rate per second of game time, so a slow frame still gets a full cloud (capped per frame). Effects never feed the driving.
* Sparks use normal blending with a white hot core, not additive: additive sparks vanished against the sunlit white barriers. They leave the rear corner and fly out toward the road, or the car body hid them.
* Tyre smoke: the engine's volumetric smoke for the player on the full route, simple sprites on Low and for rivals.
* Before and after pictures: window.nest.freeze(true) stops driving, effects, camera and clouds but keeps drawing. Speed blur is the exception: it smears motion between pictures, so its pair is taken while driving, a moment apart.
* Browser tests wait for driving time (stepper.time), not wall time: software drawing in the tests runs the game well below real time.
* Sound (src/audio/sound.js): Web Audio only. Engine with five automatic gears, tyres by surface and slip, wind, nitro whoosh, barrier scrape that follows every contact and grinds much harder in the outer barrier slowdown, impact thud, countdown beeps. Master, Engine, Effects volumes. Starts on the first key or tap. No rival engine sounds (simplified).
* Settings: volumes, quality (reloads the game), reduced motion (device, on, off; applied live), steering help, the catch up note, clearing best times needs a 1.2 s hold.
* First start: with no saved quality and no ?q, the title measures 3 s of frames on Medium; over 22 ms a frame it saves Low and reloads once, with a note on the title. High is never chosen automatically.
* Controls card before the first race only (remembered). Also under Controls on the title.
* Touch: steer buttons on the left, brake, drift and nitro on the right, automatic throttle, pause and back on road at the top; all at least 56 px; portrait asks to turn the phone. ?touch forces it on a desktop for checks.
* Colour safe: the map shows the player as an arrow and rivals as numbered circles; the nitro bar says NITRO, NITRO FULL or NITRO ON.
* Gamepad in the menus: d pad moves the focus (left and right change a slider), A presses, B goes back, Start resumes.
* Speed after Phases 4 and 5 (Intel 0x7D67, 1280 by 720, 4 cars bunched, frame cap off), metres 60, 430, 740, 1130, 1450: Medium 13.3, 15.0, 14.8, 16.4, 13.8 ms (average 14.7); Low 6.7, 7.2, 8.7, 7.2, 6.6 ms; High 27 to 43 ms. With a normal 60 Hz cap: Low drops no frames; Medium drops none at 60, 430 and 740 m, 2.2 percent at 1450 m and 7.8 percent on the lake at 1130 m (four cars spraying). Probes with single engine effects off (ripples, smoke, haze, parallax) each saved under 1 ms there, so nothing was removed; rival spray was thinned instead.
* Soak, 20 minutes on the Intel chip at 60 Hz, Medium, 9 races back to back with the menu between: frame time flat at 17.6 ms (one display frame), JavaScript memory cycling 50 to 75 MB with no upward trend, GPU geometries 287 and textures 53 throughout, shader programs 48 then 49, page elements constant. shots/soak.json.
* Not built from the brief: the loading bar turning into the Start button, gliding settings tabs.
* Polish round, look: wheel spray is now sheets of spray fanned out behind each wheel on the water, small droplet streaks and a light mist (src/world/effects.js); sparks and nitro embers are short bright streaks along their travel. The lake is dark and reflective with a sand and mud shore. The player car is white with a near black roof, one lime stripe over bonnet and roof (roofStripe in playerCar.js, because the hatch roof is glass in car.js), the emblem alone on both doors, and a still reflection map taken once from the circuit (circuitReflections), not live reflections. Crowd: instanced people with heads, shoulders, arms and four poses (waving, flag, arms up) moved in the vertex shader. Trees: eucalyptus with slim pale trunks and dark blue green leaves, five shapes. Road: asphalt cleaned in a wrapper of the engine shader (cleanAsphalt in circuit.js, race.js untouched), rubber tracks on the racing line, cracks only in three worn patches. Sky zenith 0x4673ad, horizon 0xd3dde6, haze rings over the far hills. Boards with the emblem use the icon alone beside the name.
* Near misses: a rival passed within 1.9 to 5 m sideways and 10 m along, above 90 km/h. Simulated Normal races give 0 to 4, about 1.5 on average (tests/race.test.js).
* Camera: C or gamepad Y cycles chase, close behind, bonnet; the choice is saved.
* StartOnPhone.bat: serve.js --lan on port 4318, all network cards, prints this computer's home network addresses. Off unless started; closing the window stops it.
* Speed after the polish round (Intel 0x7D67, 1280 by 720, four cars bunched, frame cap off), metres 60, 430, 740, 1130, 1450: Medium 14.1, 14.2, 15.4, 12.9, 12.4 ms (average 13.8); Low 7.5, 7.3, 8.3, 6.1, 6.4 ms.
* The built game check waits up to 180 s for the lights: the software drawing used by the checks is now near 1 s a frame on Low, and the lights need about 60 frames.

## Known problems
* Medium drops 7.8 percent of frames at 60 Hz on the lake (metre 1130) with four cars together, 2.2 percent at 1450. Average frame time meets the target.
* High runs 27 to 43 ms on this Intel chip: it is for faster graphics cards.
* Some races still have no near miss at all (about one in six simulated Normal races).
* The drift and nitro test bot hits the barrier once a lap near metre 1023 (see Decisions).
* Direct3D warning X4122 inside three.js packing.glsl: accepted by the owner.
