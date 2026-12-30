> **TEMPORARY AUTHORITY, 30 Dec 2026 (remove when Phase 6 is done).** The owner approved Phases 2 to 6 in advance. The "stop and wait for my approval" rules in this file and in GameBrief.md are suspended until Phase 6 is done. Do not ask questions: choose, record the choice in Progress.md, continue. Allowed inside F:\NEST_Gates_Rally: create, edit, move and delete project files, run commands, install packages already in the brief, run tests, commit, tag phases. Not allowed: publishing, deploying, pushing, spending money, changing files outside this folder, changing system settings, stopping programs you did not start, deleting Git history or the original logo files. Read Progress.md first whenever you resume.

# NEST Gates Rally: standing rules

Read `GameBrief.md` in full before writing code. It is the source of truth.

1. Work on one phase at a time. At the end of each phase, run the checks, show me screenshots, tell me what to test by hand, then **stop and wait for my approval**.
2. Driving comes before beauty. Do not start graphics until I approve how the car drives, drifts and boosts. This is an arcade game: when realism and fun disagree, fun wins.
3. No dash characters in anything a player can see, or in file and folder names. This includes hyphens and minus signs. Write "0.4 s ahead" or "Lap 1 of 3". Code operators, CSS, package names and command flags are exempt.
4. Do not rewrite `engine/race.js` or `engine/car.js`. Import them. If one must change, make the smallest edit, mark it with a comment that starts with `NEST:` and tell me why.
5. Pin `three` to exactly 0.186.1. `race.js` uses internals that other versions may change.
6. No real car brands, badges, circuits or characters.
7. Be blunt with me. If something looks weak or drives badly, say so and say why. Never report a check as passed if you did not run it.
8. Ask before adding a dependency, publishing, pushing or spending money.
