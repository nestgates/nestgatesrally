# NEST Gates Rally: game brief

## 1. What we are building

An arcade rally racing game that runs in the browser from a link, with nothing to install. The cars and the world look real; the driving is fast, forgiving and built around **drifting to earn nitro**. The player drives one lap circuit, called Thousand Hills, against three computer rivals for three laps. The place is fictional and inspired by the hills around Kigali, Rwanda.

It is a showpiece for NEST Gates, a digital team in Kigali. A visitor should think: if they can build this, they can build my website.

**Version 1 contains:** 1 circuit, 1 player car, 3 rivals, 3 laps, a time trial mode, keyboard, gamepad and touch controls, sound, 3 quality levels.

**Not in version 1:** online play, accounts, more circuits, a car shop, damage models, a map of real Kigali streets. Do not add these. (Online play, accounts and upgrades were asked for after version 1: see section 13.)

**What success means**

* A first time player finishes a race within 5 minutes of opening the link, without reading instructions.
* The loop is addictive: drift, fill the bar, fire nitro, pass a rival.
* A new player has fun in the first 10 seconds. A good player still finds time after 20 laps.
* 60 frames per second on a normal laptop at Medium. 30 on a mid range Android phone at Low.

## 2. What you have been given

| Path | What it is |
|---|---|
| `engine/race.js` | Road, land, houses, trees, smoke, sun, reflections and picture effects |
| `engine/car.js` | Car bodies, paint, livery and wheels |
| `engine/track.js` | The circuit and its zones |
| `reference/originalDemo.js` | A small demo that shows how `race.js` is used. Its `drive()` function is a simple arcade model: use it as a starting idea, then go well beyond it |
| `reference/*.png` | Test renders of this circuit in this engine. They prove that it works. They are not the quality target |
| `brand/` | NEST Gates logos |

The engine, circuit, dirt road, tunnel, livery and light mode were rendered together on three.js 0.186.1 in headless Chrome without errors. Nothing has been tested on a real graphics card or phone, and the driving in section 4 has not been built yet.

## 3. Technical setup

* Vite, plain JavaScript modules, `three@0.186.1`. No game engine, no React, no physics library: arcade handling is written by hand.
* The build must be static files that work from any folder on any host.
* Suggested layout: `src/driving`, `src/race`, `src/world`, `src/audio`, `src/ui`, `src/input`, `tests`.
* Driving code must not import three.js. It has to run in Node so it can be tested without a browser.
* Vitest for driving and race rules. Playwright for screenshots and console errors.

## 4. Driving: the heart of the game

Arcade. Realistic to look at, exciting to drive. The car does what the player meant, not exactly what physics demands. It still needs weight: the body leans, dives and squats, and the car never spins like a top.

### The model

Treat the car as one body with two directions: where the nose points and where the car is really moving. The gap between them is the drift angle.

1. Fixed step of 120 per second, independent of the picture. Interpolate for drawing. Cap catch up steps after a stall.
2. **Grip driving:** movement follows the nose quickly. Steering is sharp at low speed and calmer at high speed.
3. **Drift:** starts above about 60 km/h (45 on dirt) when the player steers and presses drift. On keyboard, S is the drift and brake key: with Q or W held, while steering above the drift minimum, it drifts and does not brake; in every other case it brakes, and at a standstill it reverses. Pressing S on a straight and then steering with Q or W held turns the braking into a drift. When a drift ends with S still down, S does not brake until it is pressed again or Q and W are both let go, so the car does not lurch out of the drift. Letting go of Q and W during a drift with S down ends the drift cleanly, then brakes. On gamepad, brake starts a drift only as a quick tap, under 0.2 s, while steering with throttle held. Normal braking into a corner never starts a drift. The nose swings into the corner and movement follows slowly. Steering now controls the drift angle and the path: about 10 degrees at full counter steer, 25 neutral, 40 full in, capped at 50, so it never spins out. The path turns with lateral grip f·A_lat/v, where f is about 0.45 at full counter steer, 0.70 neutral and 0.95 full in, blended smoothly and limited at low speed, so the three give clearly different radii.
4. **Leaving a drift:** straighten up, or release drift with the steering centred. The car catches itself smoothly in about 0.3 s, with no snap and no sudden loss of speed. The nose returns to the path for about 70 percent of the angle and the path moves for about 30 percent (a slider). Leaving a 40 degree drift with the steering released turns the path by no more than 15 degrees.
4b. **The drift angle grows with the key.** A drift starts at 30 percent of its full angle and reaches the full angle after 0.6 s of holding S or Space (two sliders). Released, the angle stays where it is until the player straightens up. Measured: a 0.1 s tap gives about 17 degrees, a 0.3 s press about 26, a 0.8 s hold about 40. The nose swings at speed 4 (a slider). Small slides earn little nitro, big ones more.
5. A drift costs a little speed (a slider) and never corners tighter than full grip on asphalt: f stays below 1. On dirt it may match grip. Following the clean line costs nothing. So drifting is a trade: lose a little now, earn nitro for later.
6. **Dirt** makes drifts start easier and run longer, and cuts cornering grip by only about 5 percent. Its dust stays light, low and behind the wheels: it never hides the car, the road ahead or a rival. **Grass** slows it a lot, but never traps it.
7. Hills give weight: slightly slower up, faster down, and the car lies along the road.
8. **Barriers forgive.** A glancing hit slides along with sparks and a small speed loss. A direct hit costs a lot of speed but turns the car back towards the road. No sticking, no flying. Speed kept on impact = max(0.25, cos α·(1 − 0.25·sin α)), where α is the angle between the path and the barrier. Barriers run continuously 9 m either side of the centre line, with a 2 m grass verge, until the circuit is reviewed.
   **A barrier may never carry the car through a bend faster than it could be driven.** When the car touches the outer barrier of a bend, take the tightest curvature bending away from that barrier, from 5 m behind to 15 m ahead; the bend grip limit is sqrt(A_lat/curvature). If the car is above that limit, then for 1 s after the last contact the engine and nitro stop pushing and heavy scraping slows the car, 45 m/s² in all, until it is down to half the bend grip limit. Below the limit, on straights and against the inner barrier, barriers stay as forgiving as above. The four numbers are on sliders. Contacts less than 1 s apart count as one hit; sparks and sound still follow every contact.
9. Wheels, body lean and suspension are animated from speed, steering and drift. They are for show and must not change the handling.

### Nitro

| Rule | Starting value |
|---|---|
| Full bar | 3 seconds of boost |
| At the start line | One third full |
| Drift | About 1 second of good drifting (30 degrees at 100 km/h) fills a quarter. Bigger angle and more speed fill faster, capped so one second of drift never earns more than one second of boost. Gain fades out where the road is nearly straight. It is held as pending gain, shown on the bar, and banks when the drift ends cleanly. The drift, its reward text and the release kick are judged by what it earned; the bar takes only what fits, so a good drift still counts with the bar nearly full |
| Slipstream behind a rival | Slow fill |
| Near miss with a rival or barrier at speed | Small bonus |
| Clean lap without hitting a barrier | Fills one third |
| Hitting a barrier | Ends the current drift and voids its pending gain. Never empties the bar |

* Hold to burn, release to save. It needs at least 10 percent of the bar to start.
* **Perfect start:** press throttle just as the lights go out for a short free boost.
* **Drift release:** firing nitro within half a second of leaving a good drift gives an extra kick. This is the skill move, so teach it with one short hint in the first race.
* Nitro must feel huge: flames from both exhausts, heat haze, wider view, camera pulled back, speed blur, a deep whoosh and stronger engine sound. All of it eases in and out.
* No nitro pickups on the road in version 1. Skill earns it. (Races with weapons have them: see section 13.)

### Targets the tests must check

| Test | Target |
|---|---|
| 0 to 100 km/h | 2.0 to 2.6 s |
| Top speed without nitro | 220 to 235 km/h |
| Top speed with nitro | 265 to 290 km/h |
| 200 to 260 km/h with nitro | Under 3 s |
| Tightest bend, 25 m radius, at 80 km/h | Can be driven without touching a barrier, by grip and by drift |
| Full steering at any speed for 10 s | Drift angle never passes 50 degrees |
| Same inputs at 30 and 144 pictures per second | Same result, within one step |
| Parked for 60 s on a slope | Does not move |
| Leaving a 40 degree drift, steering released | Path turns no more than 15 degrees |
| Drift at full counter, neutral and full in, at 80, 100 and 150 km/h | Three clearly different radii, none tighter than full grip on asphalt |
| Real tightest bend, metre 940, on dirt | Report the speed it can be driven at, by grip and by drift |
| One second of the best drift | Earns less than one second of boost |
| Zigzag drifting on a straight | Earns almost nothing |
| Braking normally into a corner | Never starts a drift |
| Barrier at 10 degrees, and head on | About 6 % lost; 75 % lost, pointing back along the road |
| A keyboard driver who never brakes (throttle always on, steering left, right or off, 0.2 s late), with and without nitro, in the middle or on the racing line | Best lap at least 1.5 s slower than the clean bot on the racing line |
| A clumsy driver who touches the barriers a few times a lap | Less than 3 s slower than the clean bot |
| Drifting with nitro | The fastest way round, faster than every other driver above |
| A light brush on a straight or a fast bend | Costs almost nothing |
| Steering pressed into a wall for 2 s | Counts one hit |
| A drift tap of 0.1 s, a press of 0.3 s, a hold of 0.8 s | About 13 to 22, 23 to 33 and over 35 degrees; nitro earned grows with each |
| A rough driver holding A (corner speed) | No barrier hits and a lap of 42 to 47 s |
| A skilled driver without A | At least 2 s a lap faster than the best driver holding A |
| Corner speed alone | Never speeds the car up; brakes smoothly to the bend speed and holds it |

Same inputs at different picture rates match because keyboard input is timestamped and applied at the matching step. Gamepads are read once per picture, so for them it holds within one picture.

A rough estimate gives an ideal lap near 39 to 40 seconds. A good human lap will probably be 44 to 52, so a race lasts about two and a half minutes. Correct this once the car can be driven. If two targets conflict, tell me instead of faking one.

### Help for new players

Automatic gears only; gear changes are for sound and display. Gentle steering help, On by default, nudges the car towards the road and can be turned off. Keyboard steering ramps in quickly, because a key is all or nothing.

**Corner speed (A).** While A is held, the car looks about 160 m ahead along the road and slows smoothly to a safe speed for the coming bend, planned with about 70 percent of cornering grip, and holds it. It never speeds the car up: Q still accelerates, but only up to that speed. A with S while steering still drifts. A small "Corner speed" sign shows the target speed while it works. Gamepad: left bumper. Touch: automatic, On by default, with a switch in Settings.

### The road

24 m wide, four marked lanes, barriers 2 m beyond each edge. The width is one number (`ROAD_WIDTH` in `src/driving/world.js`): everything beside the road (land, barriers, kerbs, tunnel, arches, boards, flags, crowd, houses, trees, camera limits, steering help, start grid, arrows, tyre marks) follows it. `?width=14` or `?width=28` compares other widths. Rivals use the whole width and overtake.

## 5. The circuit

1752 m. Metre 0 is the start of the city straight. Every zone has a job.

| Metres | Zone | What the player does | What it shows off |
|---|---|---|---|
| 0 to 300 | City start | Perfect start, first nitro burn, then brake hard | Coloured houses, crowd, reflections on the car |
| 300 to 630 | Hill climb | Linked bends uphill, first drifts fill the bar | Eucalyptus trees with light through the leaves, wide hill views |
| 630 to 980 | Tea fields | Long drifts on red dirt. The best place to earn nitro | Rows of tea, red dust |
| 980 to 1260 | Village | Fast sweeps through a roadside village, pick a line past rivals | Houses, banana plants, trees, a crowd on both sides, NEST Gates boards and flags |
| 1260 to 1395 | Eucalyptus run | One long right bend, build speed for the tunnel | Tall trees, moving shadows on the road |
| 1395 to 1505 | Tunnel | **Nitro zone:** fast and nearly straight | Flames in the dark, dusty air, sun rays through the gaps |
| 1505 to 1752 | Final bends | Two fast right bends, last chance to use nitro | Speed blur, banners, finish arch |

Place the start and finish line at metre 90. Fade surfaces into each other over about 8 m, with loose dirt spread on the asphalt.

**Rwandan character.** Green terraced hills, red earth, tea rows, eucalyptus, banana plants near houses, low houses in warm colours with simple metal or tile roofs. The `house()` in the engine looks European, with shutters and chimneys: build a simpler house of our own using `Parts`. Kerbs and barriers can carry an original geometric pattern inspired by imigongo art, in black, white and earth red. Keep it respectful: no huts as decoration, no poverty clichés, no wild animals on the track.

## 6. NEST Gates brand

* **Tagline, exactly:** Building what comes next.
* **Colours:** off white `#F0F0F0`, near black `#1A1A1A`, charcoal `#4F4E51`, lime `#B5CC3C`. Lime is a spice, about 5 to 10 percent. Never a full lime background.
* **Type:** Montserrat. ExtraBold for headlines, Medium for text.
* **Logo:** charcoal or white only. Never recolour it lime, stretch it or redraw it. If the files are missing from `brand/`, ask me. Do not invent a logo.
* **Player car:** start from the `hatch` body and give it its own face and proportions. Off white paint, near black roof, one lime stripe, charcoal logo on the doors, lime brake calipers, rear wing.
* **Banners:** mostly the logo and `nestgates.site`. A few carry the tagline. Do not cover the whole track with adverts.
* **Finish screen:** one quiet link, "Built by NEST Gates", to `https://nestgates.site`. No made up clients, numbers or awards.

## 7. Rivals and race rules

* Rivals drive with the same car model, drift and nitro rules as the player.
* Keep races close with mild catch up help on Easy and Normal: a rival far behind may go up to 4 percent faster, and one far ahead up to 4 percent slower. Never more, never in the last 300 m, and Off on Hard. State this honestly in the settings.
* Each follows a racing line with a target speed worked out from corner radius. Three characters: careful, balanced, brave. Small human errors.
* They avoid the player and each other, and leave room when alongside.
* Difficulty Easy, Normal, Hard changes how well they drive, drift and use nitro.
* Start: grid, five lights, go. Throttle held too early means a slow start, not a penalty.
* A lap counts only after passing checkpoints in order. Driving backwards shows "Wrong way".
* R, or a touch button, puts the car back on the road at low speed, after about 1 second.
* Time trial: alone, with a ghost of the best lap.
* Best times stay in the browser. The game must still work when browser storage is blocked.

## 8. Screen, controls and sound

**During the race, keep it light:** a large nitro bar, speed, position, lap, current time, best time, a small circuit map. Nothing in the middle of the screen except the countdown, "Wrong way" and very short rewards such as "Great drift".

The nitro bar is lime, glows when full and shows drift gain as it is earned. It is the one place where lime may be loud.

| Action | Keyboard | Gamepad |
|---|---|---|
| Throttle | Q, or up | Right trigger |
| Brake | S, or down (it drifts instead when Q or W is held while steering at speed) | Left trigger |
| Steer | Left and right arrows only | Left stick |
| Corner speed (hold) | A | Left bumper |
| Drift | S with Q or W held while steering, or Space | A, or a quick brake tap with throttle held |
| **Nitro** | W, or N | Right bumper |
| Camera | C | Y |
| Put back on road | R | X |
| Pause | Escape | Start |

* Keys are read by physical position, so the layout is the same on every keyboard. Shift is not used: on Windows, pressing it five times can open Sticky Keys.
* W does not accelerate by itself, only through nitro. Holding W still counts as "Q or W held" for the S key.
* Some keyboards miss several keys at once. Test Q, W, S and an arrow held together.
* Touch: steering on the left. Large nitro and drift buttons on the right, plus brake. Throttle is automatic. Targets at least 56 px, landscape. In portrait ask the player to turn the phone.
* Cameras: chase, bonnet, and close behind. The camera follows smoothly, looks into the corner, and never goes through walls or hills.
* Menus work with keyboard, gamepad and touch, with visible focus.
* Small interface motion where it helps: the loading bar turns into the Start button, tabs in settings glide, switches squash slightly, and clearing best times needs a hold. Nothing more.
* Respect reduced motion: no camera shake, no blur, no flashes.
* Sound is made in code with Web Audio: engine following revs and load, tyre noise by surface and slip, nitro whoosh, wind, gravel, impacts, countdown. Music: seven songs made by NEST Gates, free to publish, in `music/` (UMUDIHO on the title, the other six shuffled in races), with their own Music slider; the engine and effects start quieter under them. Separate Master, Engine, Effects and Music sliders. Start audio only after a tap or key. No music the owner has no rights to.

## 9. Quality levels and speed

| | High | Medium | Low |
|---|---|---|---|
| Pixel ratio limit | 1.5 | 1 | 1 |
| Shadow map | 2048 | 1024 | 1024 |
| Reflection size | 256 | 128 | Off |
| Smoke | Volumetric | Volumetric, fewer puffs | Simple sprites |
| Sun rays, blur, heat haze | On | On | Off. Nitro keeps its flames, wider view and sound |
| Player car detail | .02 | .025 | .035 |
| Rival detail | .035 | .035 | .045 |
| Trees | Full | About 60 % | About 25 %, fewer leaf cards |
| Triangles per frame, all passes | Under 5 million | Under 3 million | Under 700 thousand |

Choose a level at first start by measuring real frame time for a few seconds, not by guessing from the device name. The player can change it. If the game stays slow, offer a lower level. Do not switch during a race without asking.

Measured in the test scene with only about 100 trees, 22 houses and one car: 2.5 to 4.3 million triangles per frame in the full picture, and 2.3 million in the light picture. **The scene is already heavy before rivals and crowds, so Low needs real cuts, not only switches.**

Show a real loading bar. Building the land and cars takes noticeable time, so spread the work and keep the page responsive. Prepare everything the first race needs during loading (the racing line, every shader with one real picture, the sound), so the race never freezes.

## 10. Things to know about the engine

Learned by reading and running it. These will save you hours.

1. **Light mode.** Setting `on.something.value = 0` hides an effect, but most of the full screen passes still run and still cost time. For Low, do not call `race.render()`. Set `on.mirror`, `on.parallax` and the rest to 0, then call `renderer.setRenderTarget(null)` and `renderer.render(scene, camera)`. Without `setRenderTarget(null)` the picture freezes, because one of the engine's own passes leaves another target active. This route was tested and works.
2. **Surfaces.** `road.road()` covers the whole lap with one material. For dirt, build sections with `road.strip([[-7, 0], [0, .04], [7, 0]], material, { from, to })`. Tested dirt: `asphalt({ lines: false, tint: 0xb5653a, depth: .055 })`.
3. **Slopes.** `road.place()` turns an object but does not tilt it. Work out pitch from the height a little ahead and behind.
4. **Finding your place.** `road.where(x, z, guess)` scans every sample and creates objects. It is too wasteful for every car at 120 steps per second. Write a small local search that starts from the last known position.
5. **Sides.** `d` is positive to the right. Cars look along positive x.
6. **Player first.** The first car given to `race.add()` gets the reflections and makes the waves. Add the player before the rivals.
7. **Two switches named `on`.** `race.js` and `car.js` both export one. Import them under different names.
8. **Smoke** fills a 3D grid on the processor every frame. Measure it, and limit rivals to a few puffs.
9. **Flames.** Only the first 4 created get heat haze. Create the player's two before any rival's. Drive them with `flame.power.value` from 0 to 1.
10. **Nothing under the road.** The Village road runs at normal height; the circuit has no dip for anything to sit in.
11. **Parallax depth** above .06 tears.
12. **Tunnel look.** Haze tested at .03 turned the tunnel exit into a white wall that hid the road in play; the game adds only .003. Tested with `scene.environmentIntensity` at .2, sun at `{ height: 27, turn: -72 }`. Fade in and out over about 0.3 s, and always restore the old values.
13. **Private parts.** `race.js` reads `sun.shadow._cascadeData`. This is why the three.js version is pinned.

## 11. Phases

Stop after each one. Do not continue until I say so.

### Phase 1: the car drives
Grey boxes on the real circuit with real heights, surfaces and barriers. Handling, drift, nitro with its bar, simple flames, keyboard and gamepad, chase camera with nitro view change, a debug panel for speed, drift angle and nitro gain, live sliders for the main values, and tests.
Nitro in Phase 1 comes from drifting, the drift release kick and barrier near misses. Slipstream, rival near misses, the perfect start and the clean lap bonus need rivals, lights and laps, so they arrive in Phase 2.
**Done when:** the targets in section 4 pass, and driving alone on the grey track is already fun. I decide that by playing it.

### Phase 2: it is a race
Rivals, start lights, checkpoints, laps, positions, results, restart, time trial with ghost, plain display. Turn on the slipstream, rival near miss, perfect start and clean lap nitro sources.
**Done when:** 20 simulated races finish with no rival stuck, and I can win on Easy and lose on Hard.

### Phase 3: the look
Our car, hills, houses, trees, tea rows, road surfaces, light, village, tunnel, banners, crowd. Build **one finished 200 m stretch first** and show me before doing the rest.
**Done when:** I approve screenshots of all seven zones.

### Phase 4: effects
Smoke, dust, sparks, sun rays, blur, full nitro effects. Each has a before and after picture. Driving results must not change.

### Phase 5: finish
Sound, menus, touch, quality levels, loading, settings, accessibility, error message when WebGL2 is missing.

### Phase 6: launch check
Test on real devices with me, fix, build, write a short README with credits. **Publish only when I say so.**

## 12. Checks after every phase

* Driving and race tests pass, and the build succeeds.
* A Playwright run takes screenshots at metres 60, 430, 740, 1130, 1450 and 1650, with no console errors or shader warnings. One exception is accepted: Direct3D warning X4122 from the constant `UnpackDownscale` in three.js's own `packing.glsl`, which is inside three.js and harmless.
* From phase 3 on, a whole lap is watched. Nothing blocks the road or the camera.
* Measure frame time and say on which machine. Headless Chrome proves that it draws, not that it is fast.
* Search visible text for dash characters.
* End with a short report: what works, what is weak, what was not tested, what I should try by hand.

## 13. Version 2: cars, weapons, online, accounts

Asked for by the owner after version 1. Built one phase at a time, each with its own approval.

### Phase 7: choose a car, weapons
* Six cars, all free: Hatch, GT, Muscle, City, SUV, Pickup. They differ by a few percent and no car is simply the best: best laps stay within 0.6 s of the Hatch. The Hatch drives exactly as approved.
* Weapons can be switched off. Off, a race is exactly the version 1 race. Time trial never has them. Races with weapons keep their own best laps.
* Missile: locks the nearest car ahead after half a second, follows it, and hits unless the driver breaks the lock in the last second with a drift or a swerve the other way. Too early or too late does not count. Fired from close by it still takes 1.3 s, so there is always time.
* Mine: shoots straight ahead, no lock, then lies on the road for 40 s.
* Nitro pickup: a quarter of the bar. Drifting still earns more.
* A hit costs about 2 s and never turns the car round. After a hit nothing can hit that car for 3 s.

### Phase 8: online races
* One player opens a portal with a code and waits. Others type the code and join, at most four people. The host starts the race, and chooses the number of laps (1, 2, 3, 5, 10), whether computer rivals fill the free places, how they drive, and weapons.
* Typing the code while a race is running, or when the portal is full, puts you on a waiting list until that race is over or a place is free.
* Everybody sees the same race: the same order and times at the end, and every hit on the same car. Each computer drives its own car, and a hit or a dodge is decided by what that car's driver saw.
* The race ends when everyone is home, or 45 s after the first person. It cannot be paused. When the host leaves, the portal closes.

### Phase 9: accounts, points, upgrades
* An account has a name, an email address and a password. Logged in once, a device stays logged in until the player logs out. Points belong to the account, so they follow the player to any device. Racing without an account stays possible, without points.
* Points come from finishing races, more for a better place, a longer race and harder rivals, and most against people.
* Points improve the car: engine, nitro, tyres and armour, five small levels each, for each car. Every car stays free. A car with everything is at most 4 percent quicker.
