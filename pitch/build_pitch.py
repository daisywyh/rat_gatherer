#!/usr/bin/env python3
"""Inline every {{IMG:name}} placeholder in pitch.src.html as a WebP data URI.

Keeps the authored source readable while producing the single self-contained
file the Artifact publisher needs.
"""
import base64
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
SRC = HERE / "pitch.src.html"
OUT = HERE / "pitch.html"
IMG = HERE / "img"

src = SRC.read_text(encoding="utf-8")
used, missing = [], []


def sub(m):
    name = m.group(1)
    f = IMG / f"{name}.webp"
    if not f.exists():
        missing.append(name)
        return m.group(0)
    used.append((name, f.stat().st_size))
    return "data:image/webp;base64," + base64.b64encode(f.read_bytes()).decode()


out = re.sub(r"\{\{IMG:([A-Za-z0-9_-]+)\}\}", sub, src)

if missing:
    sys.exit("missing images: " + ", ".join(sorted(set(missing))))

leftover = re.findall(r"\{\{[^}]+\}\}", out)
if leftover:
    sys.exit("unsubstituted placeholders: " + ", ".join(sorted(set(leftover))))

OUT.write_text(out, encoding="utf-8")
print(f"{len(used)} images inlined, {sum(s for _, s in used) / 1024:.0f} KB of art")
print(f"{OUT.name}: {OUT.stat().st_size / 1024 / 1024:.2f} MB")
