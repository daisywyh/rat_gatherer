"""Inline assets.js + game.js into a single self-contained rat-gatherer.html."""
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "rat-gatherer.html"

tpl = (HERE / "template.html").read_text()
assets = (HERE / "assets.js").read_text()
game = (HERE / "game.js").read_text()

html = tpl.replace("/*ASSETS*/", assets).replace("/*GAME*/", game)
OUT.write_text(html)
print(f"{OUT.name}  {OUT.stat().st_size/1024:.0f} KB")
