"""Shared drawing helpers for The Wandering Knight asset generator.

All art is generated locally with Pillow. No external or third-party art is used.
"""
from __future__ import annotations

import math
import random
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "public" / "assets"

# Master palette -------------------------------------------------------------
INK = (19, 14, 24, 255)
DEEP = (12, 10, 20, 255)
STEEL_L = (224, 232, 235, 255)
STEEL = (158, 172, 185, 255)
STEEL_M = (118, 132, 150, 255)
STEEL_D = (76, 90, 112, 255)
STEEL_DD = (42, 50, 72, 255)
GOLD_L = (255, 228, 146, 255)
GOLD = (226, 176, 78, 255)
GOLD_D = (144, 96, 42, 255)
CRIMSON_L = (228, 84, 80, 255)
CRIMSON = (174, 48, 56, 255)
CRIMSON_D = (106, 28, 42, 255)
LEATHER = (104, 68, 42, 255)
LEATHER_L = (148, 102, 62, 255)
LEATHER_D = (62, 40, 28, 255)
SKIN = (232, 190, 148, 255)
WHITE = (248, 244, 230, 255)


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def canvas(w: int, h: int) -> Image.Image:
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def save(img: Image.Image, rel: str, scale: int = 1) -> None:
    path = ASSETS / rel
    ensure_dir(path.parent)
    out = img.resize((img.width * scale, img.height * scale), Image.NEAREST) if scale != 1 else img
    out.save(path, "PNG", optimize=True)


def rect(d: ImageDraw.ImageDraw, box, fill, outline=None, width=1):
    d.rectangle([int(v) for v in box], fill=fill, outline=outline, width=width)


def ellipse(d: ImageDraw.ImageDraw, box, fill, outline=None, width=1):
    d.ellipse([int(v) for v in box], fill=fill, outline=outline, width=width)


def poly(d: ImageDraw.ImageDraw, pts, fill, outline=None):
    pts = [(int(round(x)), int(round(y))) for x, y in pts]
    d.polygon(pts, fill=fill)
    if outline:
        d.line(pts + [pts[0]], fill=outline, width=1)


def px(img: Image.Image, x: int, y: int, color) -> None:
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), color)


def thick_line(d: ImageDraw.ImageDraw, p1, p2, fill, width=1):
    d.line([(int(p1[0]), int(p1[1])), (int(p2[0]), int(p2[1]))], fill=fill, width=width)


def mirror(img: Image.Image) -> Image.Image:
    return img.transpose(Image.FLIP_LEFT_RIGHT)


def add_outline(img: Image.Image, color=INK, diagonal=False) -> Image.Image:
    """Add a 1px outline around all opaque pixels of an RGBA sprite."""
    src = img.load()
    out = img.copy()
    dst = out.load()
    w, h = img.size
    steps = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    if diagonal:
        steps += [(-1, -1), (1, -1), (-1, 1), (1, 1)]
    for y in range(h):
        for x in range(w):
            if src[x, y][3] != 0:
                continue
            for dx, dy in steps:
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 180:
                    dst[x, y] = color
                    break
    return out


def rng(seed: int) -> random.Random:
    return random.Random(seed)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def mix(c1, c2, t):
    return tuple(int(lerp(c1[i], c2[i], t)) for i in range(4))


# Tiny 3x5 pixel font for in-world signs (optional) --------------------------
FONT_3X5 = {
    "A": ["010", "101", "111", "101", "101"],
    "B": ["110", "101", "110", "101", "110"],
    "C": ["011", "100", "100", "100", "011"],
    "D": ["110", "101", "101", "101", "110"],
    "E": ["111", "100", "110", "100", "111"],
    "F": ["111", "100", "110", "100", "100"],
    "G": ["011", "100", "101", "101", "011"],
    "H": ["101", "101", "111", "101", "101"],
    "I": ["111", "010", "010", "010", "111"],
    "K": ["101", "101", "110", "101", "101"],
    "L": ["100", "100", "100", "100", "111"],
    "M": ["101", "111", "111", "101", "101"],
    "N": ["110", "101", "101", "101", "101"],
    "O": ["010", "101", "101", "101", "010"],
    "R": ["110", "101", "110", "101", "101"],
    "S": ["011", "100", "010", "001", "110"],
    "T": ["111", "010", "010", "010", "010"],
    "U": ["101", "101", "101", "101", "111"],
    "W": ["101", "101", "111", "111", "101"],
    " ": ["000", "000", "000", "000", "000"],
}


def tiny_text(d: ImageDraw.ImageDraw, x: int, y: int, text: str, color, scale: int = 1):
    cx = x
    for ch in text.upper():
        glyph = FONT_3X5.get(ch, FONT_3X5[" "])
        for gy, row in enumerate(glyph):
            for gx, bit in enumerate(row):
                if bit == "1":
                    d.rectangle(
                        [cx + gx * scale, y + gy * scale, cx + gx * scale + scale - 1, y + gy * scale + scale - 1],
                        fill=color,
                    )
        cx += 4 * scale
