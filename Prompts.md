# Prompts for Claude Code

Open Claude Code inside this folder, then paste the first prompt.

## First prompt

```text
We are building NEST Gates Rally, an arcade rally racing game for the browser, built around drifting to earn nitro.

Read CLAUDE.md, GameBrief.md, engine/track.js and reference/originalDemo.js in full. Then read engine/race.js and engine/car.js closely enough to use their exports correctly. Look at the pictures in reference.

Before writing any game code, reply with:
1. The game in five sentences, in your own words.
2. Your plan for Phase 1: files, the handling, drift and nitro model with its equations, and the tests.
3. Anything in the brief that is wrong, contradictory or risky. Be blunt.
4. Any question that truly blocks Phase 1. For the rest, choose a sensible default and tell me.

Then wait for my approval. After I approve, build Phase 1 only: the car driving, drifting and firing nitro on the grey circuit, with live sliders, a debug panel and passing tests. No graphics work yet.

At the end, run every check in section 12 that applies, show me the results, tell me exactly how to start the game, and list what I should test by hand. Then stop.
```

## When the driving feels wrong

Describe what you felt, not the fix. Use this shape:

```text
At [place on the circuit], at about [speed], when I [action], the car [what happened]. I expected [what you wanted]. Find the cause using the debug panel and the tests before changing any number. Change one thing at a time, tell me what you changed and why, and make sure all driving targets still pass.
```

## To start the next phase

```text
Phase [number] is approved. Commit it, then plan Phase [next number] from GameBrief.md in short form and build it. Do not go beyond this phase. Finish with the section 12 checks and stop.
```

## When a picture looks weak

```text
Compare this screenshot with GameBrief.md sections 5 and 6. Name the three things that make it look weakest, in order, and why. Fix only the first, show before and after from the same camera, then ask me about the next.
```
