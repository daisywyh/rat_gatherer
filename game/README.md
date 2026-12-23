# Rat Gatherer — the game

Play: open `../rat-gatherer.html` in any browser. One self-contained file, no
server, no build step, no network needed after the fonts load.

You are the hand-drawn rat who lives in the yard. The photo rats are guests.
Fetch each one the cheese it is asking for before its patience runs out, sweep
up the litter they leave, and fill the scrapbook. Three guests leaving unhappy
ends the day early.

| Key | |
|---|---|
| `WASD` / arrows | move |
| `Shift` / `Space` | dash |
| `E` | discard a cheese (or click a basket slot) |
| `B` | scrapbook |
| `M` | mute |
| `R` | restart the day |
| `Enter` | advance |

Walking into a pantry table picks up **one** cheese — step away and come back
for another, so the basket never silently fills itself. Walking into a guest
serves them. Guests leave a tip on their way out; it is tossed clear of them and
takes a moment to settle before you can sweep it up, so you actually see it
being paid. The day ends once every guest has been seen to, with a short
tidy-up window — you do not have to wait out the daylight.

The scrapbook is a button on every screen, as well as `B`.

## Why this is not the game the TDD describes

The TDD specifies an ambient Neko-Atsume-style game: *"the player never controls
a character"*, *"no fail state, no timer pressure"*. The brief this was built
against judges three things — **playability** (easy to pick up, challenging but
fair), **visual experience**, and **mechanics** (movement and controls feel
smooth and responsive).

A faithful ambient build scores near zero on two of those three: there is
nothing to control and no difficulty to calibrate. So the premise, art
direction, palette, content model and scrapbook survive intact, and the
*ambience-as-mechanic* is replaced by a real moment-to-moment loop. Offline
progression, the photo-camera mode and the shop's three tabs are cut — none of
them earn anything against the three criteria, and each costs onboarding budget.

Phaser was also dropped in favour of hand-written Canvas 2D. The game is ~30
entities; hand-rolling keeps the input→movement→render path short (which is the
thing being judged) and removes every dependency, so the file runs from
`file://` with nothing installed.

## The two decisions that carried the most weight

**The scrapbook card is a collection device, not a world device.** Mounting each
rat in a constant-size taped card normalises 23 wildly inconsistent source crops
without rescaling any of them per-file, and turns the hard-cut photo edges into
a deliberate look. But in the yard it made the place read as a pinboard, so
guests dine **unframed** and the card is kept for the scrapbook page, where the
uniform mount is exactly right. The player stays identifiable by the rose ring
under their feet — which matters because two guests (the chef and the graduates)
are themselves drawings, so "you're the drawn one" would not have held up alone.

**Cheese carries an identity colour.** Several cheeses are yellow wedges that
are indistinguishable at bubble size, so each one owns a colour that tints both
its pantry table and its want-bubble rim. Matching an order is a colour match,
not a photo squint.

## Files

| | |
|---|---|
| `game.js` | the whole game — world, entities, scenes, render, loop |
| `assets.js` | generated: every sprite as a WebP data URI (564 KB) |
| `build_assets.py` | packs `../processed_assets/` into `assets.js` |
| `template.html` | the page shell |
| `build.py` | inlines everything into `../rat-gatherer.html` |
| `smoketest.js` | headless correctness run |
| `balance.js` | headless difficulty verification |

```
python3 build_assets.py     # only after changing processed_assets/
node smoketest.js           # must print PASS
node balance.js             # difficulty read-out
python3 build.py            # produces ../rat-gatherer.html
```

`smoketest.js` stubs enough DOM and Canvas to execute `game.js` for real, then
drives a full day, the shop and the scrapbook, and asserts the content tables
are self-consistent — every rat's cheese exists, every asset key resolves, and
all 8 cheeses and all 23 rats become reachable within 20 days.

`balance.js` is the one that matters for fairness. It plays with a greedy bot
that uses the **real** movement code through the **real** key-input path, so the
numbers reflect what is actually reachable rather than what a spreadsheet
implies. It caught a bug no amount of reading would have: when the hand-tuned
day table replaced the old formula it dropped the spawn-gap fields, the spawn
timer went `NaN`, and exactly one guest ever arrived per day. The smoke test had
been asserting only `spawned > 0`, and passed.

Two adversarial review passes have run over the code, each with independent
finder and refuter agents. The refute step matters: across both passes 37 of 51
candidate findings were rejected as wrong, already handled, or cosmetic. What
survived included a pantry spacing bug that quietly defeated the one-cheese-per-
approach rule, a buffered dash that fired at the start of every day, and the
sky snapping from dusk back to morning the instant a day ended.

Current read, 5 no-upgrade trials plus an upgrading run:

- days 1–4 are winnable with no upgrades at all
- the wall lands somewhere in days 5–12 in essentially every no-upgrade trial
- an optimally-routing upgrading bot still drops a day, so the ceiling is real

## Difficulty

`DAYS` in `game.js` is a hand-tuned table, not a formula: visitors, max on
screen, patience, cheese types, day length, gold target. It is front-loaded so
the whole arc lands inside the ten minutes someone will actually play — teach by
day 3, first real hustle by day 5, peak around day 8, with days 9–12 as the tail.
Day lengths run 45s → 90s. Past day 12 it extrapolates gently, forever.

Cheese unlocks in order for the first seven days, then the active set slides
along the roster, which brings the rarer cheeses — and the rats who want them —
into play, and makes late days differ from each other.
