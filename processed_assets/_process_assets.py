"""Rat Gatherer — asset processing pass.

Owner's rules (2026-08-31):
  * Rats  : may be MODIFIED (tone/style unification), but NO major element may
            be removed — the hand, the tomato, the blue cloth, the chef hat and
            the graduation caps are part of those rats and all stay.
            => never run a saliency matter over a rat; never drop a blob.
  * Cheese: remove everything that is not the cheese (studio backdrop, shadow).
  * Trash : remove everything that is not the trash. Same rule.
            No restyling of cheese/trash themselves — object removal only.

Outputs:
  processed_assets/rats_raw_png/  HEIC -> PNG, pixels untouched (reference)
  processed_assets/rats/          harmonized, full composition preserved
  processed_assets/cheese/        cut out
  processed_assets/trash/         cut out

Source folders are never written to.
"""
import os
import pathlib
import shutil
import subprocess

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

REPO = pathlib.Path("/Users/DaisyWang/Desktop/renn_games")
OUT = REPO / "processed_assets"

# Alamy comp: watermark bar + Image ID baked into the pixels. Not shippable
# whatever we do to it — it needs a licensed source file, not a stripped bar.
BLOCKED = {"crushed_pepsi_can.jpg": "Alamy comp watermark (Image ID 2XY9FXB)"}

PAD = 12


# ============================================================ rats
def convert_rats():
    """HEIC -> PNG. Lossless, pixels and alpha pass straight through."""
    dst = OUT / "rats_raw_png"
    dst.mkdir(parents=True, exist_ok=True)
    made = []
    for f in sorted((REPO / "rat_assets").iterdir()):
        if f.suffix.lower() == ".heic":
            t = dst / (f.stem + ".png")
            subprocess.run(["sips", "-s", "format", "png", str(f), "--out", str(t)],
                           check=True, capture_output=True)
            made.append((f.name, t))
        elif f.suffix.lower() == ".png":
            t = dst / f.name
            shutil.copy2(f, t)
            made.append((f.name, t))
    return made


def repair_edge(im):
    """Tidy the jagged matting fringe the source cutouts already carry.

    Deliberately gentle: a 1px bite and a soft feather. No blob filtering and
    no silhouette smoothing — both of those delete elements (the tomato is its
    own blob; smoothing eats a tail).
    """
    a = np.array(im.split()[3])
    m = a > 128
    m = ndimage.binary_fill_holes(m)
    m = ndimage.binary_erosion(m, iterations=1)
    a2 = np.where(m, 255, 0).astype(np.uint8)
    a2 = np.array(Image.fromarray(a2).filter(ImageFilter.GaussianBlur(0.8)))
    out = im.copy()
    out.putalpha(Image.fromarray(a2))
    return out


def unify_tone(im):
    """Pull the set onto one exposure without touching hue.

    The earlier spike graded per-channel, which equalises the colour cast and
    turned brown rats grey. Here contrast is normalised on LUMINANCE only and
    the chroma ratios are carried through, so coat colour survives.
    """
    rgb = np.array(im.convert("RGB")).astype(np.float32)
    a = np.array(im.split()[3])
    mask = a > 20
    if mask.sum() < 100:
        return im

    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    lo, hi = np.percentile(lum[mask], [2, 98])
    target = np.clip((lum - lo) / max(1e-3, hi - lo), 0, 1)
    target = 255.0 * target ** 0.92          # lift shadows a touch
    target = target * 0.80 + lum * 0.20      # keep some of the original range

    ratio = target / np.maximum(lum, 1e-3)
    ratio = np.clip(ratio, 0.55, 1.8)[:, :, None]
    rgb = np.clip(rgb * ratio, 0, 255)

    # a whisper of warmth toward the palette, and 8% desaturation
    l2 = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    rgb = rgb * 0.92 + l2[:, :, None] * 0.08
    rgb[:, :, 0] = np.clip(rgb[:, :, 0] * 1.02, 0, 255)
    rgb[:, :, 2] = np.clip(rgb[:, :, 2] * 0.98, 0, 255)

    return Image.fromarray(np.dstack([rgb.astype(np.uint8), a]), "RGBA")


def soften_noise(im):
    """Light denoise so 23 phone photos read as one set. No posterisation."""
    base = im.convert("RGB")
    soft = base.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.4))
    out = Image.blend(base, soft, 0.35).convert("RGBA")
    out.putalpha(im.split()[3])
    return out


def trim(im, pad=PAD):
    a = np.array(im.split()[3])
    ys, xs = np.where(a > 8)
    if not len(xs):
        return im
    return im.crop((max(0, xs.min() - pad), max(0, ys.min() - pad),
                    min(im.width, xs.max() + 1 + pad),
                    min(im.height, ys.max() + 1 + pad)))


def harmonize_rats(converted):
    dst = OUT / "rats"
    dst.mkdir(parents=True, exist_ok=True)
    rep = []
    for name, png in converted:
        im = Image.open(png).convert("RGBA")
        before = int((np.array(im.split()[3]) > 128).sum())
        out = trim(soften_noise(unify_tone(repair_edge(im))))
        after = int((np.array(out.split()[3]) > 128).sum())
        t = dst / png.name
        out.save(t)
        rep.append((name, t.name,
                    f"tone unified, composition kept ({after/max(before,1)*100:.0f}% "
                    f"of subject pixels retained), {out.width}x{out.height}"))
    return rep


# ================================================== cheese & trash
def cutout(path, session):
    from rembg import remove
    src = Image.open(path).convert("RGB")
    cut = remove(src, session=session, post_process_mask=True).convert("RGBA")

    rgb = np.array(src).astype(np.float32)
    a = np.array(cut.split()[3]).astype(np.float32) / 255.0

    border = np.zeros(a.shape, bool)
    border[:8, :] = border[-8:, :] = border[:, :8] = border[:, -8:] = True
    px = rgb[border & (a < 0.05)]
    bg = px.mean(axis=0) if len(px) > 50 else np.array([255.0, 255.0, 255.0])

    # Edge decontamination: remove the backdrop's contribution to partially
    # transparent pixels so no white halo survives the cut.
    fringe = (a > 0.02) & (a < 0.98)
    fg = rgb.copy()
    unmul = (rgb - (1.0 - a)[:, :, None] * bg) / np.maximum(a, 0.15)[:, :, None]
    fg[fringe] = unmul[fringe]

    im = Image.fromarray(
        np.dstack([np.clip(fg, 0, 255).astype(np.uint8), (a * 255).astype(np.uint8)]),
        "RGBA")
    return trim(im), float((a > 0.5).mean())


def do_category(name, folder, session):
    dst = OUT / name
    dst.mkdir(parents=True, exist_ok=True)
    rep = []
    for f in sorted((REPO / folder).iterdir()):
        if f.suffix.lower() not in (".jpg", ".jpeg", ".png"):
            rep.append((f.name, None, f"SKIPPED — not an image ({f.suffix})"))
            continue
        if f.name in BLOCKED:
            rep.append((f.name, None, f"BLOCKED — {BLOCKED[f.name]}"))
            continue
        im, cov = cutout(f, session)
        t = dst / (f.stem + ".png")
        im.save(t)
        rep.append((f.name, t.name,
                    f"background removed — subject {cov*100:.0f}% of frame, "
                    f"{im.width}x{im.height}"))
    return rep


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)

    converted = convert_rats()
    rats = harmonize_rats(converted)

    from rembg import new_session
    try:
        session = new_session("isnet-general-use")
    except Exception as e:                      # model fetch failed
        print("isnet unavailable, falling back to u2net:", e)
        session = new_session("u2net")

    cheese = do_category("cheese", "cheese_assets", session)
    trash = do_category("trash", "trash_assets", session)

    for title, rep in (("RATS", rats), ("CHEESE", cheese), ("TRASH", trash)):
        print(f"\n=== {title} ({len(rep)}) ===")
        for a, b, note in rep:
            print(f"  {a:44s} -> {str(b):30s} {note}")
