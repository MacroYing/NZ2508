#!/usr/bin/env python3
"""Derive web/favicon assets from the supplied NZ2508 class badge."""
from PIL import Image
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = Path("/root/workspace/班徽_NZ2508_透明底.png")
OUT = ROOT / "public" / "logo"
OUT.mkdir(parents=True, exist_ok=True)
badge = Image.open(SRC).convert("RGBA")
bbox = badge.getchannel("A").getbbox()
badge = badge.crop(bbox)
print("badge crop", badge.size, "ratio", round(badge.width / badge.height, 3))

# Wide nav logo, 2x for crisp rendering at ~40px high.
nav_h = 160
nav = badge.resize((round(badge.width * nav_h / badge.height), nav_h), Image.Resampling.LANCZOS)
nav.save(OUT / "badge-nav.webp", "WEBP", quality=95, method=6)
nav.save(OUT / "badge-nav.png", "PNG", optimize=True)

# Square tab/maskable icon with the complete emblem visible.
def square(size: int, ratio: float) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    w = round(size * ratio)
    h = round(w * badge.height / badge.width)
    art = badge.resize((w, h), Image.Resampling.LANCZOS)
    canvas.alpha_composite(art, ((size - w) // 2, (size - h) // 2))
    return canvas

for size in [16, 32, 48, 180, 192, 512]:
    square(size, 0.94).save(OUT / f"favicon-{size}.png", "PNG", optimize=True)
square(256, 0.94).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
# A social preview / home hero fallback in the same brand language.
banner = Image.new("RGBA", (1200, 630), (12, 25, 40, 255))
art = badge.resize((860, round(860 * badge.height / badge.width)), Image.Resampling.LANCZOS)
banner.alpha_composite(art, ((1200 - art.width) // 2, (630 - art.height) // 2))
banner.convert("RGB").save(OUT / "og-cover.png", "PNG", optimize=True)
# Apple touch icon uses a dark tile so white emoji-like transparency looks intentional.
touch = Image.new("RGBA", (180, 180), (12, 25, 40, 255))
sq = square(180, 0.9)
touch.alpha_composite(sq)
touch.save(OUT / "apple-touch-icon.png", "PNG", optimize=True)
print("generated logo assets")
