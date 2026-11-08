#!/usr/bin/env python3
"""Splits the iOS icon artwork (src-tauri/icons/ios-master.png) into the layers of
the Liquid Glass icon (src-tauri/gen/apple/AppIcon.icon/Assets): the page, the
spine and the mark. The dark ground is the icon's fill (icon.json), so the system
can light, tint and clear each layer (iOS 26). Run after changing the artwork:

    python3 scripts/icon-layers.py
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / "src-tauri/icons/ios-master.png"
OUT = ROOT / "src-tauri/gen/apple/AppIcon.icon/Assets"
BACKGROUND_DISTANCE = 40  # colour distance from the ground that counts as artwork
MARK_DISTANCE = 18  # colour distance from the page that counts as the mark


def dist(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def main():
    im = Image.open(MASTER).convert("RGB")
    w, h = im.size
    px = im.load()
    ground = px[8, 8]
    artwork = Image.new("L", (w, h), 0)
    a = artwork.load()
    for y in range(h):
        for x in range(w):
            if dist(px[x, y], ground) > BACKGROUND_DISTANCE:
                a[x, y] = 255
    # The book's whole shape: the artwork with its holes (the dark mark) filled.
    outside = ImageChops.invert(artwork)
    ImageDraw.floodfill(outside, (0, 0), 128)
    book = outside.point(lambda v: 0 if v == 128 else 255)
    book = book.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    spine = Image.new("L", (w, h), 0)
    s = spine.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r > 190 and 110 < g < 200 and b < 140 and r - b > 80:
                s[x, y] = 255
    spine = spine.filter(ImageFilter.GaussianBlur(0.8))
    sb = spine.getbbox()
    spine_color = px[(sb[0] + sb[2]) // 2, (sb[1] + sb[3]) // 2]
    page_color = px[w // 2, int(h * 0.27)]

    page = Image.new("RGBA", (w, h), page_color + (0,))
    page.putalpha(ImageChops.subtract(book, spine))
    spine_layer = Image.new("RGBA", (w, h), spine_color + (0,))
    spine_layer.putalpha(spine)
    mark = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    m, inside, sp = mark.load(), book.load(), spine.load()
    full = dist((40, 40, 40), page_color)
    for y in range(h):
        for x in range(w):
            if inside[x, y] > 200 and sp[x, y] < 10:
                c = px[x, y]
                d = dist(c, page_color)
                if d > MARK_DISTANCE:
                    alpha = min(255, int(d / full * 255 * 1.15))
                    f = alpha / 255
                    # Un-premultiply against the page, so the mark keeps its colour over glass.
                    m[x, y] = tuple(max(0, min(255, int((ci - pi * (1 - f)) / f))) for ci, pi in zip(c, page_color)) + (alpha,)
    OUT.mkdir(parents=True, exist_ok=True)
    page.save(OUT / "Page.png")
    spine_layer.save(OUT / "Spine.png")
    mark.save(OUT / "Mark.png")
    print(f"Layers written to {OUT}; ground {'#%02x%02x%02x' % ground} is icon.json's fill.")


if __name__ == "__main__":
    main()
