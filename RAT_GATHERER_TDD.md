# Rat Gatherer — Technical Design Document

> **Technical Design Document · v0.1 · Draft**
>
> A cozy backyard where hand-drawn rats wander in for cheese, leave little
> treasures behind, and slowly fill a scrapbook with the memory of every visit.

| | |
|---|---|
| **Owner** | wangyhdaisy@gmail.com |
| **Date** | 2026-08-31 |
| **Platform** | Web (browser) |
| **Engine** | Phaser 3 + TypeScript |
| **Persistence** | Local-only (offline) |
| **Status** | Pre-production |

## Contents

1. [Overview](#1-overview)
2. [Goals & non-goals](#2-goals--non-goals)
3. [Design pillars](#3-design-pillars)
4. [Core gameplay loop](#4-core-gameplay-loop)
5. [Game systems](#5-game-systems)
6. [Economy & balancing](#6-economy--balancing)
7. [Art direction](#7-art-direction)
8. [Asset pipeline](#8-asset-pipeline)
9. [Technical architecture](#9-technical-architecture)
10. [Content data schemas](#10-content-data-schemas)
11. [Save system](#11-save-system)
12. [Screens & UX flows](#12-screens--ux-flows)
13. [Project structure](#13-project-structure)
14. [Testing strategy](#14-testing-strategy)
15. [Milestones](#15-milestones)
16. [Risks & open questions](#16-risks--open-questions)

---

## 1. Overview

**Rat Gatherer** is an ambient collection game modeled on *Neko Atsume*. The
player never controls a character. Instead they arrange a small backyard with
cozy furniture and put out cheese; rats visit on their own schedule, including
while the game is closed. Each visit is an opportunity to take a photo for the
scrapbook. When rats leave they drop bits of trash that the player sells for
*Crumbs*, the soft currency used to unlock new cheeses, furniture, and backyard
expansions.

The game is designed for short, low-pressure sessions: open it, see who came by,
tidy up, restock cheese, maybe snap a rare visitor, close it again. There is no
fail state, no timer pressure, and no competitive layer.

> **One-line pitch** — Put out cheese, and the neighborhood rats will do the rest.

## 2. Goals & non-goals

### Goals

- Deliver a complete, shippable single-player web build that runs offline after
  first load.
- Support offline progression — visits resolve based on elapsed real time when
  the player returns.
- Ship with a content catalog of ~24 rats, **8 cheeses (all of `cheese_assets/`)**,
  **7 trash types (all of `trash_assets/`)**, and ~12 furniture items, all
  data-driven and easy to extend by adding source files.
- Hit a consistent 60fps on a mid-range laptop and a 3-year-old phone browser.
- Establish a cohesive hand-drawn pastel art style that reads as calm and warm.

### Non-goals (v1)

- No accounts, cloud save, or cross-device sync.
- No real-money purchases, ads, or analytics SDKs.
- No multiplayer, trading, or social feed.
- No native app packaging (PWA install is a stretch goal, not a requirement).
- No procedural or generative rat art — all rats come from a fixed asset set.

## 3. Design pillars

Every feature and asset decision is checked against these three. If it doesn't
serve at least one, it is cut.

- **Cozy, not idle-grindy** — Rewards come from noticing and collecting, not from
  optimizing numbers. Waiting is pleasant, not punishing.
- **Handmade warmth** — Soft pastel palette, 2D line art, visible paper texture.
  Nothing sharp, glossy, or high-contrast.
- **The scrapbook is the point** — Progression is measured in memories collected,
  not currency banked. The photobook is the true save file.

## 4. Core gameplay loop

1. **Set out cheese** — Player places one or more cheeses on the backyard. Each
   cheese has a size (servings) and an appeal profile that biases which rats show
   up.
2. **Time passes** — The visit scheduler runs, in real time and offline. Rats
   arrive, settle at furniture or cheese, linger, then leave.
3. **Player returns** — Scene shows whoever is currently present. A summary card
   lists visitors since last session.
4. **Take photos** — Tapping a present rat opens the camera. Photos are saved to
   that rat's scrapbook page.
5. **Collect trash & restock** — Departed rats leave trash tokens on the ground.
   Player taps to collect, sells for Crumbs, and refills eaten cheese.
6. **Spend Crumbs** — Unlock new cheeses (new rats), furniture (longer visits,
   more photo variety), and yard expansions (more capacity).

The loop has no hard end. "Completion" is a full scrapbook: every rat
photographed, ideally in every furniture pose.

## 5. Game systems

### Cheese (attractors)

Cheese is the only consumable. **Every cheese in the game is one of the images in
`cheese_assets/` — no cheese art is drawn, invented, or sourced elsewhere.** The
current folder holds 8 images (`blue_cheese`, `brie`, `cheddar`, `cheese_slices`,
`gouda`, `mozarella`, `parm`, `swiss`), so the v1 cheese catalog is exactly these
8. Adding a cheese means adding a file to `cheese_assets/` first. Each placed
cheese holds a number of *servings*; each rat visit consumes one serving. When
servings hit zero the cheese disappears and must be re-placed from inventory (or
the player buys more). Cheese defines:

- **Appeal weight** — a multiplier on the base spawn chance while this cheese is
  out.
- **Rat affinity tags** — biases the weighted roll toward rats that share tags
  (e.g. `fancy`, `stinky`, `common`).
- **Visit duration modifier** — richer cheeses make rats linger longer.
- **Servings** — cheap cheeses feed 3, premium cheeses feed 1 but pull rare
  visitors.

### Rats (visitors)

Rats are defined entirely in data and drawn from `rat_assets/`. Each rat has:

| Field | Purpose |
|---|---|
| `id` | Stable key, used in the save file and scrapbook. |
| `name` | Display name shown once first photographed (before that: "???"). |
| `rarity` | `common \| uncommon \| rare \| legendary` — sets base spawn weight. |
| `tags` | Affinity tags matched against cheese and furniture. |
| `preferredFurniture` | Furniture ids this rat seeks out; unlocks unique photo poses. |
| `trashTable` | Weighted list of trash ids this rat may drop on departure. |
| `sprite` / `poses` | Base sprite plus optional per-furniture pose sprites. |
| `bio` | Two or three cozy sentences revealed in the scrapbook after 3 photos. |

#### Visit lifecycle

A visit is a small state machine: `arriving → browsing → settled → leaving →
gone`. During `settled` the rat occupies a slot (a piece of furniture or a
cheese) and holds a pose; this is the prime photo window. `leaving` triggers the
trash drop and a possible *parting gift* (rare bonus token) if the rat was highly
satisfied.

#### Satisfaction

Each visit computes a hidden satisfaction score from: cheese quality, whether
preferred furniture was available, and yard crowding. Higher satisfaction →
longer stay, better trash roll, higher chance the rat returns sooner, and higher
parting-gift chance.

### Trash (currency source)

Trash tokens spawn on the ground when a rat leaves and persist across sessions
until collected. **Every trash token is one of the images in `trash_assets/` — no
trash art is drawn or sourced elsewhere.** The current folder holds 7 files,
grouped into value bands for the economy (see [Asset pipeline](#8-asset-pipeline)):

| Trash id (source file) | Rough value band | Dropped by |
|---|---|---|
| crushed_coke_can · crushed_pepsi_can · crushed_sprite_can | low | common rats |
| empty_chip_bag | low–mid | common / uncommon |
| crumpled_doritos_bag | mid | uncommon |
| crumpled_paper | mid | uncommon |
| crumpled_newspaper | mid–high | rare |

The *parting gift* for a highly satisfied rat is a bonus payout of Crumbs rather
than a distinct art asset, so it needs no image. Adding a trash type means adding
a file to `trash_assets/` first.

Exact values are tuned in a single `economy.ts` constants file, not scattered
through the code. Trash has slight per-instance value variance (±15%) so
collecting always has a small surprise.

### Shop & unlocks

One shop screen with three tabs: **Cheese**, **Furniture**, **Yard**. Purchases
cost Crumbs. Items have a visible unlock requirement (Crumbs, and sometimes
"photograph N different rats first") so the player always has a next goal. Cheese
is bought as stackable inventory; furniture and yard expansions are one-time
permanent unlocks.

### Scrapbook (photobook)

A book with one spread per rat, laid out like a pasted-in photo album: taped
Polaroid frames, handwritten-style captions, a stamp when the page is "complete".
Each page tracks:

- Up to 6 saved photos (player picks favorites; older ones can be replaced).
- First-seen date, total visits, favorite furniture.
- Unlockable bio text at 1 / 3 / 6 photos.
- A "poses collected" tracker for rats with furniture-specific poses.

Photos are captured as cropped snapshots of the game canvas (framed with a drawn
border overlay) and stored as compressed data URLs. A hard cap on stored photos
keeps the save within quota (see [Save system](#11-save-system)).

### Time & offline progression

On every launch the game reads `lastSeenAt`, computes elapsed real seconds
(clamped to a max of ~20 hours to bound the simulation), and fast-forwards the
visit scheduler in coarse steps. Results: current occupants are placed live, and
a "While you were away" digest lists past visitors, trash dropped, and any rats
missed. Wall-clock time of day lightly tints the backyard lighting (dawn / day /
dusk / night) but does not gate gameplay.

## 6. Economy & balancing

All tunable numbers live in `src/data/economy.ts` and `src/data/*.json` so
balancing never requires touching logic. Target pacing for a new player:

| Milestone | Target time | Gate |
|---|---|---|
| First 3 rats photographed | Session 1 (~5 min active + one wait) | Starter cheese only |
| First furniture unlock | Day 1–2 | ~1 restock cycle of trash |
| First yard expansion | Week 1 | ~8–10 sessions |
| First legendary rat | Week 2–3 | Premium cheese + preferred furniture |
| Full scrapbook | 4–8 weeks casual | All content unlocked, pose hunting |

The spawn roll each scheduler step: filter the rat pool by "is this rat's
cheese/furniture requirement met", then weight by
`rarity_weight × cheese_affinity × furniture_bonus`, then draw. A daily soft pity
nudges never-seen rats upward so collection can't fully stall on bad luck.

## 7. Art direction

The visual target: a well-loved sketchbook. Warm paper ground, confident but soft
ink linework, flat pastel fills with a hint of colored-pencil grain. Photographic
elements (cheese, trash) are the deliberate texture contrast — real objects
sitting in a drawn world, like stickers in a journal.

> **Constraint — source assets are unstyled**
>
> The images in `rat_assets/`, `cheese_assets/`, and `trash_assets/` are casual
> photos: **mixed backgrounds, mixed lighting, mixed angles and resolutions, no
> transparency, no shared look**. They cannot be dropped into the scene as-is.
> Every asset must go through a harmonization pass (see
> [§8](#8-asset-pipeline)) that **keeps the original image** but removes its
> background and pulls it toward one unified style. This is a mandatory
> production step for all three categories, not an optional polish.

### Palette

| Role | Hex | Use |
|---|---|---|
| Paper cream | `#FAF5EF` | Base ground, UI panels |
| Soft ink | `#3A322C` | Linework, body text (never pure black) |
| Dusty rose | `#C67F92` | Primary accent, buttons, highlights |
| Garden sage | `#7E9B77` | Foliage, secondary accent |
| Warm cheese | `#E4B45C` | Currency, rewards, callouts |
| Muted lilac | `#9787B4` | Dusk lighting, rare-rarity marker |

Contrast is kept gentle on purpose. Accessibility floor: body text and
interactive labels still meet WCAG AA against their background; decorative text
may sit lower.

### Linework & rendering

- All drawn assets exported at 2× for retina, with generous transparent padding.
- Line weight consistent across a scene (~3–4px at 1× reference resolution).
- A single subtle paper-grain texture overlaid at low opacity on the whole canvas
  ties photo and drawing together.
- Animation is minimal and eased: rats breathe, ears twitch, tails sway;
  furniture is static. No bouncy easing, no particle spam. Respect
  `prefers-reduced-motion` by freezing idle loops.

### The backyard

A single fixed scene: a fenced garden corner with grass, a couple of potted
plants, a low wooden fence, string lights. Furniture (pet beds, rat wheels,
running/spinning bowls, cheese stands) is placed into a set of predefined slots.
Yard expansions reveal new regions of the same illustration (a second planter
bed, a little porch step) rather than switching scenes.

## 8. Asset pipeline

All three source folders are **strict** (nothing is drawn or sourced elsewhere)
*and* **raw** — the photos arrive with cluttered backgrounds, inconsistent
lighting, varying camera angles, different resolutions, and no common palette.
The pipeline's job is to take each original image and make it belong in the same
cozy world without discarding it.

### Harmonization pass (all categories)

Every rat, cheese, and trash asset runs through the same sequence. The original
photo is always the input; the output is a cleaned, style-matched sprite.

1. **Background removal.** Cut the subject out to a clean alpha edge (automated
   matting first pass, hand cleanup on misses). No source keeps its original
   background.
2. **Geometry normalize.** Deskew / reframe to a consistent viewing angle, crop
   to the subject, resize to a per-category reference footprint, set a common
   baseline so nothing floats or dwarfs its neighbors.
3. **Tone normalize.** Pull every asset to one white balance and exposure target,
   then grade toward the pastel palette (lift shadows, desaturate slightly, warm
   the midtones) so a photo of blue cheese and a photo of a Sprite can sit side
   by side.
4. **Style unification.** Apply the shared treatment: a light painterly /
   posterize filter to soften photo noise, a thin drawn outline to tie photos to
   the line-art world, and a baked soft contact shadow with consistent direction.
5. **Paper integration.** The global paper-grain overlay (applied at scene level)
   sits over everything, giving photos and drawings the same surface.

Target: a viewer should read cheese and trash as "real objects tucked into a
sketchbook," never as clip art pasted on top. The treatment values in step 3–4
are fixed constants in the build config so every current and future asset comes
out matching.

### Rats — `rat_assets/` (strict source)

**Every rat is taken strictly from `rat_assets/`** — no rat is invented or
sourced elsewhere. The folder currently holds **1 PNG** (`basic_rat.png`) and
**23 HEIC** photos (≈ the 24-rat target). Rat-specific steps, on top of the
shared harmonization pass:

1. Batch-convert HEIC → PNG (lossless) with `sips` / `libheif`. HEIC is not
   browser-safe and must never ship.
2. The photos vary wildly in pose, crop, and lighting — normalize to a consistent
   side-on framing and a common ground line so rats read as one cast.
3. Author a `rats.json` entry per sprite with id, rarity, tags, trash table, and
   bio.
4. Optional per-rat pose variants (sitting in bed, on the wheel) are separate
   sprites keyed by furniture id.

> **Open item** — The rat photos are photos, not line art. Decision needed:
> redraw in the hand-drawn style, or push through the harmonization pass (cutout
> + painterly filter + drawn outline) as shipping sprites? Pillar 2 (handmade
> warmth) favors redrawing, at least for hero rats. See
> [Risks](#16-risks--open-questions).

### Cheese — `cheese_assets/` (strict source)

**Every cheese asset is taken strictly from `cheese_assets/`.** No cheese is
drawn, AI-generated, or pulled from any other folder or the web. The catalog *is*
the folder contents; to add a cheese you add a file here first, then a
`cheeses.json` entry. Current contents (8): `blue_cheese.jpg`, `brie.png`,
`cheddar.png`, `cheese_slices.jpg`, `gouda.jpg`, `mozarella.jpg`, `parm.jpg`,
`swiss.jpg`. These are ordinary product/food photos on assorted backgrounds — the
harmonization pass (background removal, tone grade to pastel, unify scale and
shadow) is what makes them a matching set.

### Trash — `trash_assets/` (strict source)

**Every trash asset is taken strictly from `trash_assets/`.** Same rule: nothing
drawn or sourced elsewhere; the folder defines the set. Current contents (7):
`crushed_coke_can.jpg`, `crushed_pepsi_can.jpg`, `crushed_sprite_can.jpeg`,
`crumpled_newspaper.jpg`, `crumpled_paper.jpeg`, `empty_chip_bag.jpg`,
`crumpled_doritos_bag.html`. Also mixed-background photos; same harmonization pass
applies, plus:

- **Fix needed:** `crumpled_doritos_bag.html` is not an image file. It must be
  replaced with a real photo (`.jpg`/`.png`) in `trash_assets/` before it can be
  used; the build-assets step should hard-fail on any non-image file in the
  strict folders.

### Build-time processing

A `scripts/build-assets.mjs` step runs before bundling: converts rat HEIC → PNG,
removes backgrounds and trims transparent bounds on cheese/trash, generates a
texture atlas per category via `free-tex-packer-core`, and emits a manifest
consumed by the Phaser loader. It also validates the strict folders: every id
referenced in `cheeses.json` / `trash.json` must resolve to exactly one file in
`cheese_assets/` / `trash_assets/`, and any file with a non-image extension
aborts the build. Raw sources stay in their `*_assets/` folders; processed
atlases live in `public/assets/`.

## 9. Technical architecture

### Stack

| Concern | Choice | Notes |
|---|---|---|
| Rendering / game loop | Phaser 3 (WebGL, Canvas fallback) | Mature 2D, good atlas + tween support |
| Language | TypeScript (strict) | Data schemas as types shared with runtime validation |
| Bundler / dev server | Vite | Fast HMR, simple static output |
| State | Plain TS store module + event emitter | No React; Phaser scenes subscribe |
| UI (menus, shop, scrapbook) | Phaser DOM elements + HTML/CSS overlay | Text-heavy screens are real DOM for accessibility & layout |
| Persistence | `localStorage` (JSON), `IndexedDB` for photos | Photos are large; keep them out of the main blob |
| Schema validation | Zod | Validate content JSON at build and save data at load |
| Testing | Vitest + Playwright | Unit for sim/economy, e2e for save/load & core loop |

### Scene graph

- `BootScene` — load manifest, init store, run migrations.
- `PreloadScene` — load atlases, fonts, show a drawn loading card.
- `YardScene` — the persistent world: background, furniture slots, live rats,
  trash tokens, day/night tint.
- `CameraScene` — overlay for photo capture (framing, shutter, save-to-page).
- `UIScene` — always-on HUD: Crumbs counter, cheese quick-slot, buttons to Shop /
  Scrapbook / Placement.
- `ShopScene`, `ScrapbookScene`, `PlacementScene` — modal DOM-heavy screens over
  a blurred yard.

### Simulation module

`src/sim/` is pure, deterministic, and engine-free — no Phaser imports — so it is
fully unit-testable. It exposes:

```ts
function stepScheduler(state: WorldState, elapsedMs: number, rng: Rng): SimResult
function resolveOffline(state: WorldState, now: number, rng: Rng): OfflineDigest
function rollVisitor(pool: RatDef[], context: SpawnContext, rng: Rng): RatDef | null
function computeSatisfaction(visit: ActiveVisit, yard: YardState): number
```

The RNG is a seeded PRNG (mulberry32). The seed is stored in the save so offline
resolution is reproducible and testable; a fresh sub-seed is derived per step.

### Update flow

1. `YardScene.update()` accumulates real delta time.
2. Every *N* seconds it calls `stepScheduler` with the accumulated slice.
3. `SimResult` (arrivals, departures, drops) is applied to the store; the store
   emits events.
4. Scene reconciles sprites to state — spawn/despawn rat sprites, place trash,
   update poses.
5. Store is debounce-saved to `localStorage` after any mutation.

## 10. Content data schemas

Content is authored as JSON, validated by Zod schemas that also produce the
TypeScript types. Illustrative shapes:

```jsonc
// rats.json — one entry per rat
{
  "id": "whiskers_the_bold",
  "name": "Whiskers the Bold",
  "rarity": "uncommon",
  "tags": ["common", "curious"],
  "preferredFurniture": ["rat_wheel", "round_bed"],
  "trashTable": [
    { "trashId": "crushed_can", "weight": 6 },
    { "trashId": "cardboard", "weight": 2 }
  ],
  "visitMinutes": [40, 140],
  "sprite": "rat/whiskers_the_bold",
  "poses": { "rat_wheel": "rat/whiskers_wheel" },
  "bio": ["...", "...", "..."]
}

// cheeses.json
{
  "id": "aged_gouda",
  "name": "Aged Gouda",
  "price": 120,
  "servings": 2,
  "appealWeight": 1.6,
  "affinityTags": ["fancy", "stinky"],
  "durationMult": 1.3,
  "image": "cheese/aged_gouda"
}

// furniture.json
{
  "id": "rat_wheel",
  "name": "Exercise Wheel",
  "price": 300,
  "unlockRequires": { "ratsPhotographed": 5 },
  "slotType": "large",
  "satisfactionBonus": 0.15,
  "image": "furniture/rat_wheel"
}
```

## 11. Save system

Local-only, single implicit save slot.

| Store | Key | Contents |
|---|---|---|
| localStorage | `ratgatherer.save.v{n}` | Version, RNG seed, Crumbs, inventory, unlocks, furniture placement, active visits, trash on ground, per-rat progress, `lastSeenAt`. |
| IndexedDB | `ratgatherer-photos` | Photo blobs keyed by `{ratId}/{photoId}`, referenced by id from the main save. |
| localStorage | `ratgatherer.settings` | Audio volume, reduced-motion override, last backup timestamp. |

### Rules

- **Versioned + migrated.** A `migrations[]` array upgrades old saves on boot.
  Never mutate an old schema in place.
- **Validated on load.** Zod-parse the blob; on failure, keep a `.corrupt` copy
  and start fresh rather than crash.
- **Quota-bounded.** Photos capped (e.g. 6 per rat, ~150 total); JPEG-compress
  captures to a target size before storing. Warn and prompt cleanup near quota.
- **Manual export/import.** A settings option serializes the full save (including
  photos) to a downloadable JSON file and restores from one — the only "backup"
  in a local-only build.
- **Debounced writes** (~1s) to avoid thrashing localStorage on rapid mutations.

## 12. Screens & UX flows

| Screen | Purpose | Key interactions |
|---|---|---|
| Yard (home) | See who's here now | Tap rat → camera; tap trash → collect; bottom bar → other screens |
| While you were away | Digest on return | Auto-shown if >X minutes elapsed; scrollable list; "collect all trash" button |
| Placement | Arrange cheese & furniture | Drag from tray into slots; remove back to inventory |
| Camera | Capture a photo | Pinch/drag to frame, shutter, keep/retake, assign to rat page |
| Shop | Spend Crumbs | Three tabs; buy; shows next unlock requirement |
| Scrapbook | Review collection | Page flip per rat; view/replace photos; read bios; completion stamps |
| Settings | Config & backup | Volume, motion, export/import save, credits |

First-run: a 4-beat guided intro (place starter cheese → wait / skip-ahead →
first rat arrives → take first photo) with no modal walls of text.

## 13. Project structure

```
rat-gatherer/
├─ rat_assets/             # strict source — raw rat images (HEIC + PNG)
├─ cheese_assets/          # strict source — raw cheese photos
├─ trash_assets/           # strict source — raw trash photos
├─ public/assets/          # built, processed atlases + manifest
├─ scripts/
│  └─ build-assets.mjs     # HEIC convert, trim, atlas, manifest
├─ src/
│  ├─ main.ts              # Phaser game config, scene registration
│  ├─ scenes/              # Boot, Preload, Yard, Camera, UI, Shop, Scrapbook, Placement
│  ├─ sim/                 # pure simulation — no Phaser imports
│  │  ├─ scheduler.ts
│  │  ├─ spawn.ts
│  │  ├─ satisfaction.ts
│  │  └─ rng.ts
│  ├─ store/               # state module + events + selectors
│  ├─ save/                # serialize, migrations, photo store, export/import
│  ├─ data/                # rats.json, cheeses.json, trash.json, furniture.json, economy.ts
│  ├─ schema/              # Zod schemas → shared types
│  └─ ui/                  # DOM overlay components + styles
└─ tests/
   ├─ unit/                # Vitest: sim, economy, migrations
   └─ e2e/                 # Playwright: loop, save/load, offline resolve
```

## 14. Testing strategy

| Layer | Tool | Covers |
|---|---|---|
| Unit — simulation | Vitest | Seeded scheduler determinism; spawn weighting distributions over many rolls; satisfaction math; trash-table rolls; offline resolution vs. equivalent live steps. |
| Unit — economy | Vitest | Pacing assertions: a scripted "average player" run hits milestone windows from §6; no soft-locks (always an affordable next step). |
| Unit — save | Vitest | Every migration path old→current; corrupt-blob recovery; quota-cap enforcement; export→import round-trip equality. |
| Contract — content | Vitest | All JSON validates against schemas; every referenced sprite/image exists in the manifest; no dangling furniture/trash ids. |
| E2E | Playwright | First-run flow to first photo; place cheese → advance clock (injected time) → rat present → photograph → scrapbook updated; reload preserves state; "while you were away" shows after simulated gap. |
| Visual | Playwright screenshots | Yard, scrapbook spread, shop — snapshot diffs to catch layout/asset regressions. |
| Perf | Manual + trace | 60fps with max rats + trash on target devices; load time budget; memory over a long session. |

Time is injectable everywhere (a `Clock` interface) so offline progression and
visit timing are tested without real waiting. CI runs unit + contract + e2e on
every push; visual and perf on demand.

## 15. Milestones

| Milestone | Definition of done |
|---|---|
| M0 — Skeleton | Vite + Phaser + TS building; scene graph stubbed; store + save round-trips; CI green. |
| M1 — Playable core | Place one cheese, one rat visits live, take a photo, photo appears in scrapbook. Programmer art OK. |
| M2 — Full loop | Trash drops → Crumbs → shop → unlock new cheese/furniture → new rats. Offline resolution + digest working. |
| M3 — Content complete | Full catalog authored (~24 rats, 8 cheese from `cheese_assets/`, 7 trash from `trash_assets/`, 12 furniture); economy tuned to §6 targets; pity system in. |
| M4 — Art pass | Harmonization pipeline final (background removal + style unification tuned and locked); all rat/cheese/trash assets processed through it and integrated; palette, paper grain, idle animation, day/night; drawn UI overlay. |
| M5 — Polish & ship | First-run flow, audio, settings, export/import, save migrations, perf pass on target devices, e2e + visual suites green. Deploy static build. |

## 16. Risks & open questions

| Item | Impact | Proposed handling |
|---|---|---|
| Rat photos (HEIC) vs. hand-drawn pillar | High — defines the whole look | Decide early: redraw hero rats as line art; process the rest as stylized cutouts. Prototype both on 2–3 rats before M4. |
| Raw source assets have no unified style or clean backgrounds | High — could look like a clip-art collage | Mandatory harmonization pass on all three folders (§8): background removal, geometry + tone normalize, shared painterly/outline treatment, global paper grain. Fixed treatment constants so every asset matches. Prototype on 3 assets per category in M1 with the real photos, never placeholders. |
| Background removal quality on messy photos | Medium — bad alpha edges read as cheap | Auto-matte first pass, budget hand cleanup per asset, visual snapshot review before an asset is accepted into the atlas. |
| localStorage quota for photos | Medium — data loss risk | Photos in IndexedDB, hard caps, aggressive JPEG compression, quota warnings, manual export. |
| Offline sim divergence from live sim | Medium — feels unfair if wrong | Single shared `stepScheduler`; unit test that coarse offline steps ≈ fine live steps within tolerance. |
| Economy soft-locks | Medium — player stuck with no move | Automated pacing test asserts an affordable next purchase always exists; daily pity on spawns. |
| Scope of pose/variant art | Medium — art cost scales fast | Poses are optional per rat; ship base sprites for all, poses only for hero rats in v1. |
| Number of usable rats from asset set | Low–medium | 23 HEIC + 1 PNG ≈ target of 24; confirm each converts to a usable sprite during asset pipeline setup. |
| Strict asset folders limit catalog size | Low | Cheese/trash counts are fixed at whatever `cheese_assets/` and `trash_assets/` contain (8 and 7 today). Growing the catalog is an art task — add source files — not a code change. |
| `crumpled_doritos_bag.html` is not an image | Low | Replace with a real photo in `trash_assets/`; build-assets step hard-fails on non-image files in the strict folders. |

### Questions for the owner

- Rat art direction — redraw, or stylized photo cutouts? (blocks M4, informs M1
  prototype)
- Title is **Rat Gatherer** — confirm final capitalization / styling for menus
  and store listing.
- Audio: original cozy loop + foley, or licensed? Any budget?
- PWA install + offline caching — in scope for v1 or stretch?
- Target minimum device / browser versions for the perf floor?

---

*Rat Gatherer — Technical Design Document v0.1 · draft for review · 2026-08-31*
