#!/usr/bin/env python3
"""Pack emoji-datasource-apple 64px images into one 4096px sprite + index."""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PKG = ROOT / "node_modules" / "emoji-datasource-apple"
CELL = 64
COLS = 64
OUT = ROOT / "public" / "emoji"


def main() -> None:
    data = json.loads((PKG / "emoji.json").read_text("utf-8"))
    usable = [item for item in data if item.get("has_img_apple")]
    rows = (len(usable) + COLS - 1) // COLS
    sheet = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    items = []
    for index, item in enumerate(usable):
        path = PKG / "img" / "apple" / "64" / item["image"]
        image = Image.open(path).convert("RGBA")
        if image.size != (CELL, CELL):
            image = image.resize((CELL, CELL), Image.Resampling.LANCZOS)
        sheet.alpha_composite(image, ((index % COLS) * CELL, (index // COLS) * CELL))
        keys = []
        for raw in (item.get("unified"), item.get("non_qualified")):
            if not raw:
                continue
            chars = "".join(chr(int(part, 16)) for part in raw.lower().split("-") if part)
            if chars not in keys:
                keys.append(chars)
        items.append({
            "name": item["short_name"],
            "category": item.get("category", "Other"),
            "order": item.get("sort_order", 0),
            # Position in the packed sprite sheet, not emoji-datasource sort order.
            "cell": index,
            "keys": keys,
        })
    OUT.mkdir(parents=True, exist_ok=True)
    # A full 4096x4096 square keeps CSS background sizing exact (64x64 cells).
    square = Image.new("RGBA", (COLS * CELL, COLS * CELL), (0, 0, 0, 0))
    square.alpha_composite(sheet.crop((0, 0, square.width, min(sheet.height, square.height))))
    square.save(OUT / "emoji-sprite.webp", "WEBP", quality=94, method=6, alpha_quality=100)
    payload = {
        "source": "emoji-datasource-apple@16.0.0 (Apple emoji 64px)",
        "cell": CELL,
        "cols": COLS,
        "rows": COLS,
        "sprite": "emoji-sprite.webp",
        "count": len(items),
        "categories": sorted({item["category"] for item in items}),
        "items": items,
    }
    (OUT / "emoji-index.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"packed {len(items)} Apple emoji in {COLS}x{COLS} cells")
    for name in ["emoji-sprite.webp", "emoji-index.json"]:
        print(name, f"{(OUT / name).stat().st_size / 1024 / 1024:.2f} MiB")


if __name__ == "__main__":
    main()
