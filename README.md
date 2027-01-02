# NEST Gates Rally

An arcade rally game for the browser. One circuit, Thousand Hills (1752 m), through a Rwandan landscape: city start, hill climb, red dirt tea fields, a roadside village, a eucalyptus run, a tunnel and the final bends, on a 24 m road with four lanes. Drift to earn nitro, burn it to pass. Three rivals on Easy, Normal or Hard, or a time trial against your own ghost. Six cars to choose from, all free, and races with or without weapons. Up to four people race online, and points earned in races gear up the cars.

## Play

* Double click `StartGame.bat`. It needs Node.js. The first time it installs the packages and builds the game; then it serves `dist` at http://localhost:4317/ and opens your browser. Close its window to stop the game.
* Or by hand: `npm install`, `npm run build`, `npm run serve`.
* After changing the code, run `npm run build` again: StartGame.bat only builds when `dist` is missing.
* On a phone: double click `StartOnPhone.bat`. It serves the built game on your home network and prints the address to type into the phone's browser (for example http://192.168.1.20:4318/). The phone must be on the same home network. If Windows asks whether Node.js may use the network, allow Private networks only. Nothing is shared until you start it, and closing its window stops it.
* For development: `npm run dev`.
* The game needs WebGL 2 (any recent Chrome, Edge or Firefox). Without it, it says so.

| Action | Keys |
|---|---|
| Accelerate | Q, or up |
| Nitro | W, or N |
| Brake, or drift while steering with Q or W held (hold longer for a bigger drift) | S, or down |
| Steer | left and right arrows |
| Corner speed: hold, and the car slows to a safe speed for the next bend | A |
| Drift | Space |
| Missile: fires at the car in the brackets | E |
| Mine: shoots straight ahead, then lies on the road | D |
| Back on the road | R |
| Camera: chase, close behind, bonnet | C |
| Pause | Escape |
| Tuning sliders, debug panel | T, F2 |

Gamepad: right trigger accelerates, left trigger brakes, left stick steers, A drifts, right bumper fires nitro, left bumper holds corner speed, B fires a missile, pressing the right stick or d pad down fires a mine, X back on the road, Y changes the camera, Start pauses.

Touch (phones and tablets, held sideways): steer on the left; brake, drift and nitro on the right, with missile and mine above them in races with weapons; the car accelerates by itself and slows for bends by itself (Touch corner speed in Settings).

A drift starts small and grows while S or Space is held (a tap about 17 degrees, a long hold about 40); released, it keeps its angle until you straighten up. Bigger slides earn more nitro.

## Weapons

On or Off on the title. Everyone starts with one missile; rows of pickups on the road give missiles, mines (two of each at most) and nitro.

* **Missile.** Stay behind a car for half a second until the brackets say Locked, then press E. It follows that car.
* **Dodging.** When one is coming the screen says so. Wait for Dodge now, then drift, or swerve the other way. Too early, too late, or just holding the turn you are in, and it hits.
* **Mine.** Shoots straight where the car points, then lies there. Another driver's mines have a red ring; your own do not, and cannot hurt you.

The controls are shown once before the first race, and again under Controls on the title.

## Racing online

1. Race online on the title. One player types a code (or leaves it empty for a made up one) and chooses **Open a portal**. Copy link gives an address that opens the game with the code filled in.
2. The others type the same code and choose **Find this portal**. They can start searching first.
3. The host sets the laps (1, 2, 3, 5 or 10), computer rivals In or Out and how well they drive, and weapons On or Off, then starts the race. Everyone chooses their own car.
4. Whoever arrives while a race is on, or when all four places are taken, is on the waiting list and gets in when the race ends or a place comes free.

The race ends when everyone is home, or 45 s after the first person. An online race cannot be paused. If the host leaves, the portal closes.

The cars' positions go straight from computer to computer (WebRTC); the server only introduces them. Where two networks refuse that, the race goes through the server, a little less smoothly. The free server passes on about 100 messages a second in all, which is one full race of four that way, not two.

## Account and points

Log in on the title makes an account with a name, an email and a password, or logs in to one. A device stays logged in until you log out. Racing works without an account; points need one.

| Points for a 3 lap race with four cars | 1st | 2nd | 3rd | 4th |
|---|---|---|---|---|
| Easy | 60 | 42 | 30 | 21 |
| Normal | 100 | 70 | 50 | 35 |
| Hard | 160 | 112 | 80 | 56 |
| Online against people | 150 | 105 | 75 | 53 |

Other lengths count by their laps, fewer cars give a little less, and a day gives 5000 at most. Under Car, **Gear up this car** has four parts with five levels: 100 points for the first level, 200 for the second, up to 500 for the fifth. A car with everything laps about a second faster and loses less when it is hit.

## The server

Supabase project NEST Gates Rally, free plan. `supabase/` holds what is on it: the tables and rules, and the sign up function. The address and the public key in `src/net/server.js` are meant to be public; the rules on the server let a player read only their own row, and change nothing except through two functions that check the request.

* Nobody checks that an email address is really the player's, and a forgotten password cannot be reset. Both need a service that sends email.
* Results come from the player's own computer, so somebody who can program can make them up. The server limits it: a lap counts as at least 28 s, races cannot be reported faster than they could be driven, and a day has a most.
* A portal has no password but its code: anyone who guesses the code can join, or disturb it.
* A free Supabase project is paused after about a week without use, and then has to be resumed on its dashboard.

## Settings

Master, Engine, Effects and Music volume; quality Low, Medium or High (the game restarts with the new level); reduced motion (no camera shake, speed blur or streaks); steering help; touch corner speed; clearing best times (hold the button). On the very first start the game measures a few seconds of frames and picks Low if Medium is too slow on that computer.

The sound effects are made in code with Web Audio: engine, tyres by surface, wind, nitro, barrier scraping, impacts and the countdown. The music is seven songs made by NEST Gates (`public/music`, copied from `music/` with plain file names): UMUDIHO on the title, the other six shuffled in races, the next one when a song ends, never the same twice in a row, lower when paused. A song loads only when it starts. The engine and effects start quieter (0.5 and 0.55) so the music carries the game; Master, Engine, Effects and Music each have a slider. Browsers that cannot play AAC in m4a (some Linux builds) play no music and work as before. `npm run serve` (and the two .bat files) send songs in parts, as browsers ask for them.

## On a website

The built game in `dist` uses relative addresses only, so the whole folder can be copied into any folder of any web host and opened from there. The page has a title, a description, an icon and a 1200 by 630 share picture (`share.png`).

## Checks

* `npm test`: driving and race rules (Vitest).
* `tests/netRace.test.js`: whole online races between simulated computers with delay, lost messages and clocks that differ.
* `?room=tabs` in the address: portals between tabs of one browser, without the server (used by the browser checks).
* `npm run check`: tests, file names, build, browser checks with screenshots in `shots/` (Playwright, software drawing), then whole races in the built game from `dist`.
* `npm run dist`: only the built game check (run `npm run build` first).
* `?width=28` (or 14, 24) in the address: another road width to compare; everything beside the road follows it.
* `VSYNC=1 npx playwright test -c playwright.perf.config.js hitch`: every frame of a whole Normal race at 60 Hz, the worst ones listed with where they happened, in `shots/hitch.json`.
* `npx playwright test -c playwright.perf.config.js frames`: real frame time on this computer's graphics chip, in a browser window. Results in `shots/perf.json`.
* `npx playwright test -c playwright.perf.config.js soak`: 20 minutes of races back to back on the graphics chip; memory and frame time every 30 s in `shots/soak.json`. `SOAK_MIN` sets the minutes.
* In the game: T opens the tuning sliders, F2 the debug panel. Both are hidden by default.

## Credits

* `engine/race.js` and `engine/car.js` come from the skills Racing Game Graphics and 3D Car Builder. Author: AugmentClaude Team. License: MIT. Source: augmentclaude.com. They are imported, not rewritten.
* three.js 0.186.1 (MIT).
* Montserrat (variable, Latin), by the Montserrat Project Authors, SIL Open Font License 1.1: `public/fonts/montserrat.woff2` with its licence in `public/fonts/OFL.txt`.
* NEST Gates logos belong to NEST Gates. The copies in `public/logos` are trimmed from the originals in `brand/` by `scripts/trimLogos.js`, and the two icons are made no larger than 1.25 times the largest size the game draws them, which keeps them sharp and the download small.
* Music: UMUDIHO, Rally Till The Finish, Rally Till The Finish II, Hard Roads, Rally with my Side, Wheels In Hills and Wheels In Hills II, made by NEST Gates, free to publish.
* Built by NEST Gates, https://nestgates.site
