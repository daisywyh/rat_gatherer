# Rat Gatherer — Implementation Plan

> **Implementation Plan · v0.1 · Companion to the TDD**
>
> Seven phases from empty repo to a shipped static build, with a parallel asset
> track, an explicit critical path, and an exit checklist for every step.

| | |
|---|---|
| **Owner** | wangyhdaisy@gmail.com |
| **Date** | 2026-08-31 |
| **Basis** | Rat Gatherer TDD v0.1 |
| **Stack** | Phaser 3 · TypeScript · Vite |
| **Milestones** | M0–M5 |

## Contents

1. [How to use this plan](#1-how-to-use-this-plan)
2. [Decisions to lock first](#2-decisions-to-lock-first)
3. [Workstreams & build order](#3-workstreams--build-order)
4. [Phase 0 — Foundations](#4-phase-0--foundations)
5. [Phase 1 — Engine skeleton](#5-phase-1--engine-skeleton)
6. [Phase 2 — Playable core slice](#6-phase-2--playable-core-slice)
7. [Phase 3 — Full game loop](#7-phase-3--full-game-loop)
8. [Phase 4 — Content & balancing](#8-phase-4--content--balancing)
9. [Phase 5 — Asset pipeline & art](#9-phase-5--asset-pipeline--art)
10. [Phase 6 — Polish & ship](#10-phase-6--polish--ship)
11. [Parallel asset production track](#11-parallel-asset-production-track)
12. [Critical path & sequencing](#12-critical-path--sequencing)
13. [Testing & CI cadence](#13-testing--ci-cadence)
14. [Effort estimate](#14-effort-estimate)
15. [The first week, concretely](#15-the-first-week-concretely)

---

## 1. How to use this plan

Each phase has a single **goal**, a list of **dependencies**, a task checklist
grouped by workstream, and hard **exit criteria** — you do not start the next
phase until the current one's criteria are all green. Phases map 1:1 to the TDD
milestones (M0–M5); Phase 0 is setup that precedes M0.

The plan is written for a small team (1–3 people). Where tasks can run in
parallel, they carry a workstream tag: `engine`, `sim`, `content`, `art`, `ops`.
A solo developer runs them top-to-bottom; the
[critical path](#12-critical-path--sequencing) section shows what actually blocks
what.

> **Guiding rule** — Build the loop before the content, and the content before
> the art. Every phase ends in something you can open in a browser and play — no
> phase is purely internal plumbing.

## 2. Decisions to lock first

These are the TDD's open questions. Each one blocks a specific phase; resolve it
no later than the "needed by" column.

| Decision | Options | Needed by |
|---|---|---|
| Rat art direction | (a) redraw all as line art · (b) redraw hero rats, harmonize the rest · (c) harmonize all photos | Phase 5 start; prototype in Phase 2 |
| Title styling | Title is **Rat Gatherer**; confirm capitalization / wordmark for menus + deploy meta | Phase 6 (menus, meta tags, deploy) |
| Audio approach | Original loop + foley · licensed pack · none for v1 | Phase 6 |
| PWA install + offline cache | In scope for v1 · stretch | Phase 6 (affects service worker work) |
| Perf floor (min device / browser) | e.g. "iPhone 11 Safari, Chrome 110+" | Phase 1 (sets the budget you test against) |
| Furniture list & count | TDD says ~12; confirm the exact set and which need art | Phase 4 |
| Replace `crumpled_doritos_bag.html` | Add a real photo to `trash_assets/` | Phase 4 (content authoring) |

## 3. Workstreams & build order

Five parallel tracks. The engine and sim tracks are the spine; content and art
feed into them; ops runs continuously.

- **Engine** — Phaser scenes, rendering, input, DOM overlay UI, camera capture,
  store wiring.
- **Sim** — Pure `src/sim/` — scheduler, spawn rolls, satisfaction, offline
  resolution, seeded RNG. No Phaser imports.
- **Content** — Zod schemas, `rats/cheeses/trash/furniture` JSON, `economy.ts`
  constants, balancing passes.
- **Art** — Asset harmonization pipeline, background removal, style unification,
  backyard illustration, UI line art, animation.
- **Ops** — Repo, CI, Vite config, deploy target, save-migration framework, perf
  tracing.

### Module build order (within the codebase)

1. `src/sim/rng.ts` → `src/sim/*` (pure, testable, no dependencies on the rest).
2. `src/schema/` (Zod) → generated types consumed by both sim and store.
3. `src/store/` (state + events + selectors) → depends on schema types only.
4. `src/save/` (serialize, migrations, photo store) → depends on store shape.
5. `src/scenes/` + `src/ui/` → depend on store + sim, never the reverse.
6. `scripts/build-assets.mjs` → independent; emits the manifest scenes load.

## 4. Phase 0 — Foundations

**P0 · Repo, toolchain, CI · precedes M0**

*Goal: a clean repo that builds, lints, tests, and deploys a blank Phaser canvas.*

- **Depends:** Nothing.
- **Blocks:** Everything.

Tasks:

- [ ] **Scaffold** Vite + TypeScript (strict) + Phaser 3; ESLint + Prettier;
  Vitest + Playwright configured. `ops`
- [ ] **Directory skeleton** from the TDD (`src/sim`, `src/store`, `src/save`,
  `src/schema`, `src/scenes`, `src/ui`, `src/data`, `scripts`, `tests`) with
  placeholder index files. `ops`
- [ ] **Keep the three strict asset folders** in the repo: `rat_assets/`,
  `cheese_assets/`, `trash_assets/`. `ops`
- [ ] **Game boot** `main.ts` with Phaser config and an empty `BootScene` that
  renders a colored rectangle. `engine`
- [ ] **Clock interface** — a `Clock` abstraction (`now()`) injected everywhere
  time is read, with a real and a fake implementation. `sim`
- [ ] **Seeded RNG** `src/sim/rng.ts` (mulberry32) + unit tests for determinism
  and sub-seed derivation. `sim`
- [ ] **CI pipeline** — GitHub Actions: install, typecheck, lint, unit tests,
  build, Playwright smoke. Green on an empty project. `ops`
- [ ] **Deploy target** chosen (static host) with a one-command deploy of the
  build output. `ops`

**Exit:** `npm run build` produces a deployable bundle; CI green; blank canvas
live on the deploy URL; RNG + Clock tested.

## 5. Phase 1 — Engine skeleton

**P1 · Scene graph, store, save round-trip · M0**

*Goal: all scenes exist and transition; state lives in the store and survives a
reload.*

- **Depends:** P0.
- **Blocks:** P2 (needs scenes + store), P6 (migrations build on the save
  framework).

Tasks:

- [ ] **Scene graph** — `Boot → Preload → Yard`, plus `UIScene`, and stubs for
  `Camera`, `Shop`, `Scrapbook`, `Placement` that open and close over a blurred
  yard. `engine`
- [ ] **Store module** — typed state tree, event emitter, selectors; a devtools
  panel to inspect and poke state. `engine`
- [ ] **Schema package** — Zod schemas for the save blob and each content type;
  export inferred TS types. `content`
- [ ] **Save system v1** — serialize store → `localStorage` (debounced); load +
  Zod-validate on boot; corrupt-blob → keep `.corrupt` copy, start fresh. `ops`
- [ ] **Photo store** — IndexedDB wrapper keyed by `{ratId}/{photoId}`,
  referenced by id from the save. `ops`
- [ ] **Migration framework** — versioned save key, ordered `migrations[]`, no-op
  v0→v0 migration wired and tested. `ops`
- [ ] **Perf budget harness** — an FPS/heap overlay and a Playwright trace script
  against the agreed perf floor device profile. `ops`
- [ ] **DOM overlay shell** — the HTML/CSS layer for text-heavy screens, themed
  with the cozy palette, keyboard-navigable. `engine`

**Exit:** every screen reachable and dismissable; mutate state → reload → state
restored; export/import stub round-trips an empty save; CI runs unit + e2e
navigation test.

## 6. Phase 2 — Playable core slice

**P2 · One cheese, one visit, one photo · M1**

*Goal: place a cheese, a rat visits live, photograph it, see the photo in the
scrapbook. Programmer art is fine.*

- **Depends:** P1.
- **Blocks:** P3.

Tasks:

- [ ] **Visit state machine** — `arriving → browsing → settled → leaving → gone`
  in `src/sim/`, driven by the Clock. `sim`
- [ ] **Scheduler v1** — `stepScheduler(state, elapsedMs, rng)` that can produce
  one arrival and one departure from a hardcoded 1-rat pool. `sim`
- [ ] **YardScene reconciliation** — spawn/despawn rat sprites to match sim
  state; place them at a slot; simple idle tween. `engine`
- [ ] **Placement flow** — drag one placeholder cheese from a tray into a yard
  slot; consume a serving per visit; remove when empty. `engine`
- [ ] **Camera capture** — freeze-frame overlay, drawn frame border, shutter,
  keep/retake, crop to a canvas snapshot, JPEG-compress, store via the photo
  store. `engine`
- [ ] **Scrapbook write path** — one page per rat; first-seen date; show captured
  photos; "???" until first photo. `engine`
- [ ] **Content stubs** — 2–3 real `rats.json` entries + 1 `cheeses.json` entry
  validated by the schemas. `content`
- [ ] **Art prototype** — run 3 rats + 2 cheeses + 2 trash through a rough
  version of the harmonization pass to de-risk the look early (informs the rat
  art-direction decision). `art`

**Exit:** full slice playable end to end in a browser; e2e test: place cheese →
advance fake Clock → rat present → photograph → scrapbook page updated → reload
preserves photo.

## 7. Phase 3 — Full game loop

**P3 · Trash → Crumbs → shop → unlocks → offline · M2**

*Goal: the complete economic loop closes, and it runs while the game is shut.*

- **Depends:** P2.
- **Blocks:** P4 (balancing needs a working loop).

Tasks:

- [ ] **Satisfaction model** — `computeSatisfaction(visit, yard)` from cheese
  quality, preferred-furniture availability, crowding. `sim`
- [ ] **Trash drops** — weighted `trashTable` roll on departure; parting-gift
  Crumb bonus at high satisfaction; tokens persist on the ground across
  sessions. `sim`
- [ ] **Ground tokens** — tap to collect, sell for Crumbs with ±15% variance;
  "collect all" action. `engine`
- [ ] **Spawn roll v2** — filter pool by unlock/requirement, weight by
  `rarity × cheese_affinity × furniture_bonus`, draw; daily soft-pity nudge for
  never-seen rats. `sim`
- [ ] **Offline resolution** — `resolveOffline(state, now, rng)`: clamp elapsed
  to ~20h, fast-forward in coarse steps reusing `stepScheduler`, emit an
  `OfflineDigest`. `sim`
- [ ] **"While you were away"** screen — visitors, trash dropped, rats missed;
  auto-shown past a threshold gap. `engine`
- [ ] **Shop** — three tabs (Cheese / Furniture / Yard); buy with Crumbs; cheese
  as stackable inventory, furniture + yard as permanent unlocks; visible unlock
  requirements. `engine`
- [ ] **Furniture placement** — slot types, satisfaction bonuses,
  preferred-furniture poses hook. `engine`
- [ ] **Yard expansion** — reveal a new region of the same illustration and its
  slots on purchase. `engine`
- [ ] **Day/night tint** — wall-clock lighting pass over the yard; cosmetic
  only. `engine`
- [ ] **Sim parity test** — assert coarse offline steps ≈ fine live steps within
  tolerance for the same seed. `sim`

**Exit:** new player can: place cheese → get visits → collect trash → earn Crumbs
→ buy a cheese and a furniture → see new rats. Close for a simulated 6h, reopen,
digest is correct. Offline/live parity test green.

## 8. Phase 4 — Content & balancing

**P4 · Full catalog, tuned economy, pity · M3**

*Goal: all content authored and validated; pacing hits the TDD §6 windows; no
soft-locks.*

- **Depends:** P3.
- **Blocks:** P5 (art fills in against the final catalog).

Tasks:

- [ ] **Author `rats.json`** — ~24 entries, one per file in `rat_assets/`: id,
  name, rarity, tags, `preferredFurniture`, `trashTable`, `visitMinutes`,
  `bio[]`. `content`
- [ ] **Author `cheeses.json`** — exactly 8, one per file in `cheese_assets/`:
  price, servings, `appealWeight`, `affinityTags`, `durationMult`. `content`
- [ ] **Author `trash.json`** — 7 entries mapped to `trash_assets/` files and the
  economy value bands; replace `crumpled_doritos_bag.html` with a real photo
  first. `content`
- [ ] **Author `furniture.json`** — the confirmed ~12 items: price,
  `unlockRequires`, `slotType`, `satisfactionBonus`. `content`
- [ ] **Fill `economy.ts`** — all currency, price, value-band, duration, pity
  constants in one file. `content`
- [ ] **Contract tests** — every JSON validates; every referenced sprite/image id
  resolves to exactly one file in the strict folders; no dangling
  furniture/trash ids. `content`
- [ ] **Pacing simulation test** — scripted "average player" run; assert
  milestone windows from TDD §6 and that an affordable next purchase always
  exists. `sim`
- [ ] **Pose tracker** — scrapbook "poses collected" per rat; unlockable bios at
  1 / 3 / 6 photos; completion stamp. `engine`
- [ ] **Balancing passes** — iterate constants until the pacing test and
  playtests agree. `content`

**Exit:** content-complete build; all contract + pacing tests green; a full
playthrough to "first legendary" feels right in manual testing.

## 9. Phase 5 — Asset pipeline & art

**P5 · Harmonization pipeline + final art integration · M4**

*Goal: every source photo processed into one cozy visual world; the yard and UI
look finished.*

- **Depends:** P4 (final catalog), rat art-direction decision.
- **Blocks:** P6.

Tasks:

- [ ] **`scripts/build-assets.mjs`** — HEIC→PNG convert; background removal; trim;
  geometry + tone normalize; style-unify filter + drawn outline + baked contact
  shadow; atlas per category via `free-tex-packer-core`; emit manifest. `art`
  `ops`
- [ ] **Strict-folder validation in the build** — abort on any non-image file or
  unresolved id in `cheese_assets/` / `trash_assets/` / `rat_assets/`. `ops`
- [ ] **Lock treatment constants** — tone grade, filter strength, outline weight,
  shadow direction fixed in build config so future assets match. `art`
- [ ] **Process all rats** — per the chosen art direction (redraw / hybrid /
  harmonize); consistent framing and ground line. `art`
- [ ] **Process all cheese + trash** — background removed, graded to pastel,
  unified scale and shadow. `art`
- [ ] **Backyard illustration** — final fenced-garden scene with expansion
  regions; string lights; potted plants. `art`
- [ ] **Furniture art** — pet beds, wheels, running bowls, cheese stands as line
  art in the shared style. `art`
- [ ] **UI line-art pass** — buttons, HUD, shop cards, scrapbook page furniture
  (tape, Polaroid frames, stamps), loading card. `art` `engine`
- [ ] **Idle animation** — breathe / ear-twitch / tail-sway loops; eased, no
  bounce; frozen under `prefers-reduced-motion`. `engine`
- [ ] **Paper-grain overlay** — global low-opacity texture tying photos and
  drawings together. `engine`
- [ ] **Visual snapshot tests** — Playwright screenshots of yard, scrapbook
  spread, shop; per-asset alpha-edge review gate. `ops`

**Exit:** no placeholder art remains; cheese/trash read as "real objects in a
sketchbook", not clip art; visual snapshots baselined; asset build is one command
and CI-enforced.

## 10. Phase 6 — Polish & ship

**P6 · First-run, audio, settings, hardening, deploy · M5**

*Goal: a player's first five minutes are guided and calm; the build is robust and
live.*

- **Depends:** P5.
- **Blocks:** Ship.

Tasks:

- [ ] **First-run flow** — 4-beat guided intro (place starter cheese →
  skip-ahead → first rat → first photo), no walls of text. `engine`
- [ ] **Audio** — cozy ambient loop + light foley (shutter, collect, purchase),
  volume control, per the audio decision. `engine`
- [ ] **Settings screen** — volume, reduced-motion override, credits, and full
  save export/import (including photos) to a downloadable JSON. `engine`
- [ ] **Save migrations** — real migration entries for every schema change made
  since P1; tests for each old→current path; quota-cap enforcement + near-quota
  warning. `ops`
- [ ] **Photo quota management** — 6/rat, ~150 total caps; compression tuned to
  target size; cleanup prompt. `engine`
- [ ] **PWA / offline cache** — if in scope: service worker, app manifest,
  install prompt, offline-after-first-load verified. `ops`
- [ ] **Perf pass** — 60fps with max rats + trash on the floor device; load-time
  budget; long-session memory check via trace. `ops`
- [ ] **Full e2e + visual suites green** — first-run, core loop, save/load,
  offline digest, screenshots. `ops`
- [ ] **Meta & launch** — "Rat Gatherer" wordmark + title tag, favicon,
  social/OG tags, analytics-free confirmation, production deploy. `ops`

**Exit:** fresh browser → guided to first photo without confusion; reload and
simulated multi-day gaps behave; all suites green; production URL live.

## 11. Parallel asset production track

Art is the long pole. It runs alongside code from Phase 2 onward so it is ready
when Phase 5 needs it.

| When | Asset work | Feeds |
|---|---|---|
| During P2 | Style exploration: harmonize 3 rats + 2 cheese + 2 trash; draw one backyard concept; settle the palette against real assets. | Rat art-direction decision; P5 treatment constants |
| During P3 | Lock the harmonization recipe (background-removal tool, matte cleanup budget, filter stack). Draft backyard + expansion regions. First furniture set. | P5 pipeline build |
| During P4 | Batch-process cheese (8) and trash (7) — small, fixed sets, can finish early. Rat processing/redraw begins against the now-final catalog. | P5 integration |
| During P5 | Finish all rats; final backyard; full furniture set; UI line art; idle animation frames. | P5 exit |
| During P6 | Polish frames, loading card, any missed alpha edges from snapshot review. | Ship |

> **Fixed-scope wins** — Cheese (8) and trash (7) are closed sets defined
> entirely by their folders — schedule them early and they stay done. Rats (~24)
> are the variable cost; the art-direction decision sets that budget.

## 12. Critical path & sequencing

The chain that cannot be shortened by adding people:

```
P0 toolchain
   └─ P1 store + save + scene graph
        └─ P2 visit state machine + camera + scrapbook write
             └─ P3 economy loop + offline resolution
                  └─ P4 full catalog + pacing tuned
                       └─ P5 harmonization pipeline + art integration
                            └─ P6 first-run + hardening + deploy
```

### What runs in parallel off the path

- `sim` — The pure `src/sim/` modules can be written and fully unit-tested ahead
  of the scenes that call them — start scheduler/satisfaction work during P1.
- `content` — Zod schemas (P1) and `economy.ts` structure (P3) can be stubbed
  before the data is authored.
- `art` — The entire asset track (above) runs from P2 without blocking code,
  until it converges at P5.
- `ops` — Migration framework, perf harness, and CI extensions are continuous and
  rarely block a phase.

### Highest-risk handoffs

- **P2 → art prototype:** if the harmonized photos look like clip art, the rat
  art-direction decision must shift toward redrawing — decide before P5 is
  scheduled.
- **P3 offline parity:** if coarse offline steps diverge from live simulation, P4
  pacing numbers become unreliable — gate P4 on the parity test.
- **P4 → P5:** art should not begin final rat processing until the catalog
  (names, count, rarity) is frozen.

## 13. Testing & CI cadence

| Suite | Runs | Introduced |
|---|---|---|
| Typecheck + lint | Every push | P0 |
| Unit — RNG, Clock | Every push | P0 |
| Unit — sim (scheduler, spawn distribution, satisfaction, offline parity) | Every push | P2–P3 |
| Unit — save (migrations, corrupt recovery, quota, export/import round-trip) | Every push | P1, expanded P6 |
| Contract — content JSON vs. schema + strict-folder resolution | Every push | P4 |
| Unit — economy pacing / no soft-lock | Every push | P4 |
| E2E — navigation, core loop, save/load, offline digest, first-run | Every push (headless) | P1, grows each phase |
| Visual — screenshot diffs (yard, scrapbook, shop) | On demand + pre-release | P5 |
| Perf — FPS / load / memory trace on floor device profile | Pre-release + on suspicion | P1 harness, enforced P6 |

Time is injectable via the `Clock` interface from P0, so every timing-dependent
test runs instantly with no real waiting.

## 14. Effort estimate

Relative sizing, not calendar promises. **S** ≈ a few days, **M** ≈ 1–2 weeks,
**L** ≈ 3–4 weeks for one focused developer plus part-time art.

| Phase | Code | Art | Notes |
|---|---|---|---|
| P0 Foundations | S | — | Mostly config; do it carefully once. |
| P1 Skeleton | M | S | Save + migration framework is the meat. |
| P2 Core slice | M | S | Camera capture + IndexedDB photos are fiddly. |
| P3 Full loop | L | M | Offline resolution + shop + expansions; the biggest code phase. |
| P4 Content | M | M | Authoring is broad; balancing iterates. |
| P5 Pipeline & art | M | L | Art-bound; pipeline code is moderate. |
| P6 Polish & ship | M | S | Long tail of small items; don't under-budget. |

*Rough solo total:* ~4–6 months to a polished v1, with art as the pacing
constraint through P5. A second developer on the sim/content track shortens
P3–P4 materially; a dedicated artist shortens P5.

## 15. The first week, concretely

1. Lock the perf-floor device and the deploy target (two of the
   [decisions](#2-decisions-to-lock-first)).
2. `npm create vite@latest`, add Phaser 3, TypeScript strict, ESLint/Prettier,
   Vitest, Playwright.
3. Commit the directory skeleton and move `rat_assets/`, `cheese_assets/`,
   `trash_assets/` into the repo untouched.
4. Write `src/sim/rng.ts` and the `Clock` interface with tests — the two
   primitives everything else leans on.
5. Stand up CI (typecheck, lint, test, build, Playwright smoke) and get it green.
6. Render a blank Phaser canvas and deploy it. That URL is now the living build.
7. Start P1: sketch the store state tree and the save-blob Zod schema on paper,
   then in code.

---

*Rat Gatherer — Implementation Plan v0.1 · companion to TDD v0.1 · 2026-08-31*
