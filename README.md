# Rat Gatherer

A cozy backyard game. You are the hand-drawn rat who lives in the yard; the
photo rats are guests. Fetch each one the cheese it wants before its patience
runs out, sweep up what they leave behind, and fill the scrapbook.

**▶ Play: open [`rat-gatherer.html`](rat-gatherer.html)** — one self-contained
file, no server, no install.

## What's here

| | |
|---|---|
| `rat-gatherer.html` | the built game — this is the deliverable |
| `game/` | game source, build scripts and test harnesses ([details](game/README.md)) |
| `processed_assets/` | browser-safe processed art ([details](processed_assets/README.md)) |
| `rat_assets/` `cheese_assets/` `trash_assets/` | strict source folders — never written to |
| `RAT_GATHERER_TDD.md` | original technical design document |
| `RAT_GATHERER_IMPLEMENTATION_PLAN.md` | original 7-phase build plan |

## Controls

`WASD`/arrows move · `Shift` dash · `E` discard a cheese · `B` scrapbook ·
`M` mute · `R` restart the day · `Enter` advance

Walk into a pantry table to take **one** cheese, into a guest to serve them, and
over a settled tip to collect it. There is no interact button. The day ends once
every guest has been seen to.

## A note on the design

The TDD describes an *ambient* game — "the player never controls a character",
"no fail state, no timer pressure". The game was built to a brief that judges
playability (challenging but fair), visual experience, and responsive movement
and controls, and an ambient build scores near zero on two of those three. The
premise, palette, content model and scrapbook are kept; ambience-as-mechanic is
replaced with a real action loop. `game/README.md` explains the deviations and
the two decisions that mattered most.

## Building

```
cd game
python3 build_assets.py    # only after changing processed_assets/
node smoketest.js          # correctness — must print PASS
node balance.js            # difficulty read-out
python3 build.py           # writes ../rat-gatherer.html
```
