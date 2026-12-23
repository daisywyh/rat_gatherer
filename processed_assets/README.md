# processed_assets

Browser-safe, processed versions of the three strict source folders. Generated
by `_process_assets.py` (a copy of the script that produced this folder).
**Nothing here is authored art** — every file traces back to exactly one file in
`rat_assets/`, `cheese_assets/`, or `trash_assets/`, which are never written to.

Regenerate with:

```
python _process_assets.py     # needs pillow, numpy, scipy, rembg[cpu]
```

## What's in here

| Folder | Count | What was done |
|---|---|---|
| `rats/` | 24 | Tone unified + light denoise. **Full composition preserved.** |
| `rats_raw_png/` | 24 | HEIC → PNG only. Pixels untouched. Reference / fallback. |
| `cheese/` | 8 | Background and drop shadow removed. Cheese itself unaltered. |
| `trash/` | 5 | Background and drop shadow removed. Trash itself unaltered. |

`_review_*.png` are before/after contact sheets for eyeballing the whole set.

## Rules these follow

**Rats may be modified, but no major element may be removed.** The hand, the
tomato, the blue cloth, the white bag, the chef hat and spoon, the graduation
robes, the candy-corn hat and the branch are all part of those rats and all
survive the pass. Concretely this means the rat path must never run a saliency
matter (rembg would delete exactly those props) and must never drop a
disconnected blob (the tomato is its own blob).

The rat treatment is deliberately conservative:

- Edge repair is a 1px bite plus a soft feather — enough to tidy the jagged
  matting fringe the sources already carry, not enough to eat a tail.
- Contrast is normalised on **luminance only**. An earlier pass graded per
  channel, which equalises the colour cast and turned the brown rats grey.
  Working on luminance and carrying the chroma ratios through keeps coat colour.
- No posterisation and no drawn outline. At sprite size the outline read as
  "cleanly cut", not "hand-drawn", so it wasn't earning its place.

**Cheese and trash get the opposite rule:** remove everything that is not the
food or the litter — studio backdrop, drop shadow, surface. These are inventory
items and need clean cutouts. Their own pixels are not restyled. Cutouts use
`rembg` (isnet-general-use) followed by edge decontamination, which un-mixes the
backdrop's contribution to partially transparent pixels so no white halo
survives.

## Known gaps

- **`crushed_pepsi_can.jpg` is not processed.** It is an Alamy comp: the
  watermark bar and Image ID `2XY9FXB` are baked into the pixels. A cutout would
  drop the bar, but that only hides the problem — a comp can't ship regardless.
  It needs a licensed source file, or a different photo. This leaves trash at 5
  usable types, not the 7 the TDD assumes.
- `crumpled_doritos_bag.html` referenced in the TDD is no longer in
  `trash_assets/`. Nothing to convert; the TDD's trash table needs updating.
- Framing is still not normalised. The sources range from tight face crops to
  full body with tail, so a single scale rule makes a head look enormous next to
  a body. This wants a per-file pose tag (`face` / `body` / `action`) before
  sizes can be matched — art direction, not a filter.
