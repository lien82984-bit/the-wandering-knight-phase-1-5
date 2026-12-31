"""Generates terrain tileset, world props, buildings, gates and the main-menu painting."""
from __future__ import annotations

import math
from PIL import Image, ImageDraw, ImageFilter

from art_common import (
    CRIMSON, CRIMSON_D, CRIMSON_L, GOLD, GOLD_D, GOLD_L, INK, LEATHER, LEATHER_D, LEATHER_L,
    STEEL, STEEL_D, STEEL_DD, STEEL_L, STEEL_M, WHITE, add_outline, canvas, clamp, ellipse, lerp,
    mirror, mix, poly, rect, rng, save, tiny_text,
)
from gen_sprites import _knight_frame

T = 48

# Tile ids shared with src/world/Tiles.ts -------------------------------------
TILE_NAMES = [
    "grass", "grass_flower", "grass_lush", "grass_dry", "dirt", "dirt_pebble", "cobble", "cobble_alt",
    "sand", "water_a", "water_b", "water_c", "forest", "forest_leaf", "forest_dark", "forest_path",
    "cave", "cave_pebble", "cave_crystal", "cave_wall", "cave_wall_dark", "bridge", "ruin_floor",
    "dirt_dark", "grass_tall", "moss_stone", "cave_moss", "wood_floor",
]


# ---------------------------------------------------------------------------
# TILES
# ---------------------------------------------------------------------------
def _speckle(img, seed, colors, count, y0=0, y1=48, x0=0, x1=48, length=1):
    r = rng(seed)
    px_ = img.load()
    for _ in range(count):
        x = r.randrange(x0, max(x0 + 1, x1 - length + 1))
        y = r.randrange(y0, y1)
        c = r.choice(colors)
        for i in range(length):
            if 0 <= x + i < img.width:
                px_[x + i, y] = c


def _tile_base(color, seed, palette):
    img = Image.new("RGBA", (T, T), color)
    _speckle(img, seed, palette, 70)
    return img


def make_tile(name: str) -> Image.Image:
    if name == "grass":
        img = Image.new("RGBA", (T, T), (74, 130, 68, 255))
        _speckle(img, 11, [(64, 116, 62, 255), (86, 142, 72, 255), (70, 124, 66, 255)], 90)
        _speckle(img, 12, [(104, 158, 82, 255), (112, 164, 86, 255)], 26, length=1)
        _speckle(img, 13, [(52, 98, 56, 255)], 20)
        return img
    if name == "grass_flower":
        img = make_tile("grass")
        d = ImageDraw.Draw(img)
        r = rng(21)
        for _ in range(6):
            x, y = r.randrange(5, 43), r.randrange(5, 43)
            col = r.choice([(246, 240, 204, 255), (250, 214, 98, 255), (220, 178, 236, 255)])
            d.point((x, y), fill=(50, 92, 54, 255))
            d.point((x - 1, y), fill=col); d.point((x + 1, y), fill=col)
            d.point((x, y - 1), fill=col); d.point((x, y + 1), fill=col)
            d.point((x, y), fill=GOLD_L if col[0] > 240 and col[1] < 230 else WHITE)
        return img
    if name == "grass_lush":
        img = Image.new("RGBA", (T, T), (60, 112, 60, 255))
        _speckle(img, 31, [(50, 96, 54, 255), (72, 126, 66, 255), (86, 140, 72, 255)], 100)
        _speckle(img, 32, [(100, 152, 80, 255)], 24)
        d = ImageDraw.Draw(img)
        for x, y in [(9, 14), (28, 9), (37, 30), (15, 35)]:
            d.line([(x, y), (x - 2, y - 4)], fill=(44, 86, 50, 255))
            d.line([(x + 2, y), (x + 4, y - 4)], fill=(104, 160, 82, 255))
        return img
    if name == "grass_dry":
        img = Image.new("RGBA", (T, T), (88, 138, 70, 255))
        _speckle(img, 41, [(76, 124, 64, 255), (104, 150, 76, 255), (120, 160, 82, 255)], 90)
        _speckle(img, 42, [(150, 164, 92, 255)], 18)
        return img
    if name == "grass_tall":
        img = Image.new("RGBA", (T, T), (64, 118, 62, 255))
        _speckle(img, 51, [(54, 102, 56, 255), (78, 132, 68, 255)], 80)
        d = ImageDraw.Draw(img)
        r = rng(52)
        for _ in range(12):
            x, y = r.randrange(4, 44), r.randrange(12, 44)
            d.line([(x, y), (x - 2, y - 6)], fill=(104, 158, 80, 255))
            d.line([(x + 1, y), (x + 2, y - 7)], fill=(48, 94, 54, 255))
            d.line([(x + 3, y), (x + 5, y - 5)], fill=(88, 142, 72, 255))
        return img
    if name in ("dirt", "dirt_dark", "forest_path"):
        base = {"dirt": (140, 108, 74, 255), "dirt_dark": (112, 86, 64, 255), "forest_path": (102, 82, 62, 255)}[name]
        dark = {"dirt": (116, 88, 62, 255), "dirt_dark": (90, 68, 54, 255), "forest_path": (80, 64, 52, 255)}[name]
        light = {"dirt": (164, 132, 92, 255), "dirt_dark": (134, 106, 80, 255), "forest_path": (124, 102, 76, 255)}[name]
        img = Image.new("RGBA", (T, T), base)
        _speckle(img, 61, [dark, light, base], 80)
        _speckle(img, 62, [(172, 144, 104, 255)], 12)
        _speckle(img, 63, [(84, 62, 48, 255)], 10)
        return img
    if name == "dirt_pebble":
        img = make_tile("dirt")
        d = ImageDraw.Draw(img)
        for x, y, c in [(9, 12, (154, 146, 132, 255)), (30, 28, (126, 120, 114, 255)), (17, 37, (168, 158, 142, 255)), (39, 9, (118, 110, 102, 255))]:
            ellipse(d, (x, y, x + 5, y + 4), c, outline=(84, 72, 64, 255))
            d.point((x + 1, y + 1), fill=(214, 204, 184, 255))
        return img
    if name in ("cobble", "cobble_alt"):
        img = Image.new("RGBA", (T, T), (74, 76, 86, 255))
        r = rng(71 if name == "cobble" else 72)
        d = ImageDraw.Draw(img)
        bw, bh = 16, 12
        for row in range(4):
            off = (row % 2) * 8
            for col in range(-1, 4):
                x0 = col * bw + off + (1 if row % 2 else 0)
                y0 = row * bh
                x1, y1 = x0 + bw - 2, y0 + bh - 2
                base = r.choice([(124, 124, 128, 255), (136, 134, 132, 255), (112, 114, 122, 255), (142, 138, 130, 255)])
                d.rectangle([x0, y0, x1, y1], fill=base)
                d.line([(x0, y0), (x1, y0)], fill=tuple(min(255, c + 28) for c in base[:3]) + (255,))
                d.line([(x0, y0), (x0, y1)], fill=tuple(min(255, c + 18) for c in base[:3]) + (255,))
                d.line([(x0, y1), (x1, y1)], fill=tuple(max(0, c - 26) for c in base[:3]) + (255,))
                d.line([(x1, y0), (x1, y1)], fill=tuple(max(0, c - 30) for c in base[:3]) + (255,))
                if r.random() < 0.3:
                    d.point((x0 + r.randrange(3, 11), y0 + r.randrange(3, 8)), fill=(96, 132, 82, 255))
        return img
    if name == "sand":
        img = Image.new("RGBA", (T, T), (196, 174, 124, 255))
        _speckle(img, 81, [(180, 156, 110, 255), (210, 190, 142, 255), (170, 148, 106, 255)], 90)
        _speckle(img, 82, [(228, 212, 168, 255)], 16)
        return img
    if name in ("water_a", "water_b", "water_c"):
        f = {"water_a": 0, "water_b": 1, "water_c": 2}[name]
        img = Image.new("RGBA", (T, T), (38, 92, 132, 255))
        d = ImageDraw.Draw(img)
        # depth bands
        for y in range(0, T, 8):
            d.line([(0, y), (T, y)], fill=(34, 84, 124, 255))
        for i in range(5):
            yy = (i * 11 + f * 2) % T
            xx = (i * 13 + f * 7) % T
            for k in range(1):
                d.line([(xx, yy), (xx + 9, yy)], fill=(64, 132, 164, 255))
                d.line([(xx + 2, yy - 1), (xx + 6, yy - 1)], fill=(96, 162, 188, 255))
            xx2 = (xx + 25) % T
            d.line([(xx2, (yy + 6) % T), (xx2 + 6, (yy + 6) % T)], fill=(52, 116, 150, 255))
        # glints
        glints = [(8, 6), (32, 22), (18, 36)]
        gx, gy = glints[f]
        d.point((gx, gy), fill=(190, 228, 236, 255))
        d.point((gx + 1, gy), fill=(150, 204, 222, 255))
        if f == 1:
            d.point((37, 9), fill=(190, 228, 236, 255))
        if f == 2:
            d.point((25, 42), fill=(190, 228, 236, 255))
        return img
    if name in ("forest", "forest_leaf", "forest_dark"):
        base = {"forest": (54, 90, 60, 255), "forest_leaf": (64, 92, 56, 255), "forest_dark": (42, 72, 52, 255)}[name]
        img = Image.new("RGBA", (T, T), base)
        _speckle(img, 91, [(44, 76, 52, 255), (70, 106, 64, 255), (58, 98, 60, 255)], 95)
        d = ImageDraw.Draw(img)
        r = rng(92 if name == "forest" else 93)
        for _ in range(10 if name == "forest_leaf" else 5):
            x, y = r.randrange(4, 42), r.randrange(4, 42)
            col = r.choice([(148, 104, 58, 255), (176, 124, 62, 255), (108, 82, 48, 255)])
            d.line([(x, y), (x + 3, y + 1)], fill=col)
            d.point((x + 1, y), fill=tuple(min(255, c + 30) for c in col[:3]) + (255,))
        for _ in range(4):
            x, y = r.randrange(4, 40), r.randrange(8, 42)
            d.line([(x, y), (x - 1, y - 4)], fill=(92, 136, 78, 255))
            d.line([(x + 2, y), (x + 3, y - 4)], fill=(36, 64, 46, 255))
        return img
    if name in ("cave", "cave_pebble", "cave_crystal", "cave_moss"):
        base = {"cave": (82, 82, 100, 255), "cave_pebble": (86, 86, 104, 255), "cave_crystal": (78, 88, 110, 255), "cave_moss": (72, 88, 88, 255)}[name]
        img = Image.new("RGBA", (T, T), base)
        _speckle(img, 101, [(70, 70, 88, 255), (96, 96, 116, 255), (62, 62, 80, 255)], 85)
        d = ImageDraw.Draw(img)
        r = rng(102)
        if name == "cave_pebble":
            for _ in range(7):
                x, y = r.randrange(4, 40), r.randrange(4, 40)
                w = r.randrange(3, 8)
                ellipse(d, (x, y, x + w, y + w // 2 + 1), (104, 104, 124, 255), outline=(54, 54, 72, 255))
                d.point((x + 1, y + 1), fill=(148, 146, 164, 255))
        elif name == "cave_crystal":
            for x, y, c in [(10, 30, (70, 164, 200, 255)), (30, 12, (94, 190, 222, 255)), (36, 34, (62, 142, 182, 255))]:
                d.line([(x, y), (x + 2, y + 3)], fill=c)
                d.point((x + 1, y), fill=(180, 232, 248, 255))
                d.point((x, y + 1), fill=(180, 232, 248, 255))
            for _ in range(5):
                x, y = r.randrange(4, 42), r.randrange(26, 44)
                d.line([(x, y), (x + 4, y + 2)], fill=(52, 52, 70, 255))
        elif name == "cave_moss":
            for _ in range(5):
                x, y = r.randrange(4, 38), r.randrange(8, 42)
                d.ellipse([x, y, x + 7, y + 3], fill=(64, 110, 92, 255))
                d.point((x + 2, y), fill=(96, 142, 108, 255))
        else:
            for _ in range(2):
                x, y = r.randrange(6, 30), r.randrange(6, 30)
                d.line([(x, y), (x + 6, y + 3), (x + 9, y + 8)], fill=(58, 58, 76, 255))
        return img
    if name in ("cave_wall", "cave_wall_dark"):
        dark = name == "cave_wall_dark"
        base = (36, 36, 54, 255) if dark else (48, 48, 68, 255)
        img = Image.new("RGBA", (T, T), base)
        d = ImageDraw.Draw(img)
        r = rng(111 if not dark else 112)
        for _ in range(9):
            x, y = r.randrange(-4, 38), r.randrange(2, 40)
            w, h = r.randrange(12, 24), r.randrange(8, 16)
            c = r.choice([(66, 66, 90, 255), (78, 78, 102, 255), (58, 58, 82, 255)])
            if dark:
                c = tuple(max(0, v - 14) for v in c[:3]) + (255,)
            poly(d, [(x, y + h // 2), (x + w // 2, y), (x + w, y + h // 3), (x + w - 3, y + h), (x + 3, y + h - 2)], c, outline=(28, 28, 44, 255))
            d.line([(x + w // 2, y + 1), (x + w - 2, y + h // 3)], fill=(104, 104, 132, 255) if not dark else (86, 86, 112, 255))
            d.line([(x + 4, y + h - 3), (x + w - 4, y + h - 2)], fill=(28, 28, 44, 255))
        return img
    if name == "bridge":
        img = Image.new("RGBA", (T, T), (66, 48, 38, 255))
        d = ImageDraw.Draw(img)
        for i in range(4):
            y0 = i * 12
            base = [(128, 90, 56, 255), (114, 80, 50, 255), (138, 98, 60, 255), (120, 84, 52, 255)][i]
            d.rectangle([4, y0 + 1, 43, y0 + 10], fill=base)
            d.line([(5, y0 + 2), (42, y0 + 2)], fill=(160, 120, 76, 255))
            d.line([(5, y0 + 9), (42, y0 + 9)], fill=(82, 56, 38, 255))
            d.point((rng(121 + i).randrange(8, 38), y0 + 5), fill=(92, 64, 42, 255))
        d.rectangle([0, 0, 48, 3], fill=(82, 58, 40, 255))
        d.rectangle([0, 44, 48, 47], fill=(82, 58, 40, 255))
        d.line([(0, 0), (48, 0)], fill=(160, 120, 76, 255))
        d.line([(0, 44), (48, 44)], fill=(160, 120, 76, 255))
        return img
    if name == "ruin_floor":
        img = Image.new("RGBA", (T, T), (72, 72, 82, 255))
        d = ImageDraw.Draw(img)
        r = rng(131)
        for gy in range(3):
            for gx in range(3):
                x0 = gx * 16 + (gy % 2) * 4
                y0 = gy * 16
                c = r.choice([(118, 116, 122, 255), (108, 106, 114, 255), (126, 122, 122, 255)])
                d.rectangle([x0 + 1, y0 + 1, x0 + 15, y0 + 15], fill=c)
                d.line([(x0 + 1, y0 + 1), (x0 + 15, y0 + 1)], fill=(148, 144, 142, 255))
                d.line([(x0 + 1, y0 + 15), (x0 + 15, y0 + 15)], fill=(84, 82, 92, 255))
                if r.random() < 0.4:
                    d.line([(x0 + 3, y0 + 6), (x0 + 8, y0 + 9)], fill=(64, 86, 68, 255))
                    d.point((x0 + 8, y0 + 9), fill=(94, 124, 88, 255))
        return img
    if name == "moss_stone":
        img = Image.new("RGBA", (T, T), (80, 84, 86, 255))
        d = ImageDraw.Draw(img)
        r = rng(141)
        for _ in range(6):
            x, y = r.randrange(0, 40), r.randrange(0, 40)
            poly(d, [(x, y), (x + 12, y - 2), (x + 16, y + 8), (x + 5, y + 12), (x - 3, y + 7)], (98, 102, 102, 255), outline=(58, 62, 68, 255))
            d.line([(x + 2, y + 1), (x + 11, y)], fill=(130, 132, 126, 255))
        for _ in range(8):
            x, y = r.randrange(2, 40), r.randrange(2, 43)
            d.line([(x, y), (x + 4, y + 1)], fill=(76, 122, 74, 255))
            d.point((x + 1, y), fill=(104, 150, 86, 255))
        return img
    if name == "wood_floor":
        img = Image.new("RGBA", (T, T), (96, 68, 46, 255))
        d = ImageDraw.Draw(img)
        for i in range(4):
            y0 = i * 12
            base = [(150, 110, 72, 255), (134, 96, 62, 255), (158, 118, 78, 255), (140, 100, 66, 255)][i]
            d.rectangle([0, y0, 48, y0 + 10], fill=base)
            d.line([(0, y0 + 10), (48, y0 + 10)], fill=(82, 56, 38, 255))
            d.line([(8, y0 + 2), (22, y0 + 2)], fill=(110, 78, 50, 255))
        return img
    raise ValueError(name)


def generate_tiles() -> None:
    cols = 8
    rows = (len(TILE_NAMES) + cols - 1) // cols
    sheet = canvas(cols * T, rows * T)
    for i, name in enumerate(TILE_NAMES):
        sheet.alpha_composite(make_tile(name), ((i % cols) * T, (i // cols) * T))
    save(sheet, "tiles/terrain.png")


# ---------------------------------------------------------------------------
# PROPS AND BUILDINGS
# ---------------------------------------------------------------------------
def _shadow(d, cx, cy, rx, ry, a=70):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(8, 10, 16, a))


def _leaf_cluster(d: ImageDraw.ImageDraw, r, cx, cy, radius, cols, count=5):
    """Draws a dark base ellipse plus leafy highlights."""
    dark, mid, light, highlight = cols
    ellipse(d, (cx - radius - 2, cy - radius - 2, cx + radius + 2, cy + radius + 2), dark)
    ellipse(d, (cx - radius, cy - radius, cx + radius, cy + radius), mid)
    ellipse(d, (cx - radius + 4, cy - radius + 2, cx + radius - 6, cy + radius - 10), light)
    for _ in range(count * 3):
        ang = r.random() * math.tau
        dist = r.random() * radius * 0.82
        x = cx + math.cos(ang) * dist
        y = cy + math.sin(ang) * dist - radius * 0.15
        c = highlight if r.random() < 0.45 else light
        d.ellipse([x - 2, y - 1, x + 2, y + 1], fill=c)
        d.point((int(x), int(y) + 1), fill=mid)


def make_oak(seed: int = 1) -> Image.Image:
    img = canvas(96, 128)
    d = ImageDraw.Draw(img)
    r = rng(seed)
    _shadow(d, 48, 117, 36, 9, 80)
    # trunk with roots
    poly(d, [(39, 76), (57, 76), (59, 108), (65, 118), (58, 120), (52, 112), (50, 121), (45, 121), (47, 111), (41, 120), (35, 118), (39, 108)], LEATHER_D)
    poly(d, [(41, 77), (52, 77), (53, 109), (50, 118), (46, 117), (43, 108)], LEATHER)
    d.line([(44, 82), (45, 106)], fill=LEATHER_L)
    d.line([(50, 84), (51, 108)], fill=(82, 52, 34, 255))
    d.line([(47, 90), (48, 99)], fill=(60, 38, 28, 255))
    d.line([(49, 68), (49, 80)], fill=LEATHER_D, width=2)
    cols = ((30, 66, 46, 255), (48, 96, 58, 255), (76, 130, 68, 255), (122, 170, 84, 255))
    _leaf_cluster(d, r, 29, 56, 22, cols, 4)
    _leaf_cluster(d, r, 67, 56, 22, cols, 4)
    _leaf_cluster(d, r, 48, 35, 29, cols, 6)
    _leaf_cluster(d, r, 37, 24, 16, cols, 3)
    _leaf_cluster(d, r, 61, 25, 15, cols, 3)
    _leaf_cluster(d, r, 48, 55, 22, cols, 4)
    return add_outline(img, (18, 34, 32, 255))


def make_pine(seed: int = 2) -> Image.Image:
    img = canvas(80, 128)
    d = ImageDraw.Draw(img)
    _shadow(d, 40, 118, 26, 8, 80)
    poly(d, [(35, 86), (45, 86), (47, 118), (42, 122), (36, 119)], LEATHER_D)
    poly(d, [(37, 88), (42, 88), (42, 118), (38, 117)], LEATHER)
    d.line([(39, 92), (39, 112)], fill=LEATHER_L)
    cols = ((18, 48, 44, 255), (28, 76, 54, 255), (44, 104, 64, 255), (80, 140, 82, 255))
    for i, (y0, w, top) in enumerate([(98, 30, 74), (80, 26, 52), (62, 21, 32), (44, 16, 12), (28, 10, 2)]):
        poly(d, [(40, top), (40 - w, y0), (40 + w, y0)], cols[0])
        poly(d, [(40, top + 4), (40 - w + 5, y0 - 3), (40 + w - 6, y0 - 3)], cols[1])
        poly(d, [(40, top + 7), (40 - w + 11, y0 - 6), (40 - 2, y0 - 5)], cols[2])
        r = rng(seed + i)
        for _ in range(5):
            x = r.randrange(40 - w + 8, 40 + w - 8)
            yy = r.randrange(top + 10, y0 - 4) if top + 10 < y0 - 4 else top + 5
            d.line([(x, yy), (x + 2, yy + 2)], fill=cols[3])
    return add_outline(img, (12, 30, 34, 255))


def make_ancient_tree() -> Image.Image:
    img = canvas(144, 176)
    d = ImageDraw.Draw(img)
    r = rng(301)
    _shadow(d, 72, 160, 58, 13, 95)
    # giant roots and trunk
    poly(d, [(48, 96), (96, 96), (101, 146), (116, 164), (102, 166), (86, 152), (80, 168), (68, 166), (72, 152), (56, 168), (40, 164), (50, 146)], (44, 34, 36, 255))
    poly(d, [(54, 98), (86, 98), (89, 148), (80, 160), (70, 154), (60, 150), (55, 142)], (74, 54, 44, 255))
    for x in range(60, 86, 6):
        d.line([(x, 104), (x - 1 + (x % 3), 148)], fill=(52, 38, 34, 255))
    d.line([(63, 102), (62, 140)], fill=(102, 78, 58, 255))
    # glowing knot face
    ellipse(d, (64, 118, 82, 134), (34, 26, 28, 255))
    ellipse(d, (68, 122, 78, 131), (24, 30, 36, 255))
    d.point((71, 126), fill=(160, 232, 160, 255)); d.point((76, 126), fill=(160, 232, 160, 255))
    d.line([(69, 120), (74, 122)], fill=(52, 38, 34, 255))
    d.line([(78, 122), (82, 119)], fill=(52, 38, 34, 255))
    # hanging moss
    for x, y0, ln in [(40, 76, 26), (58, 62, 18), (104, 70, 30), (118, 84, 20), (28, 92, 18)]:
        d.line([(x, y0), (x - 2, y0 + ln)], fill=(74, 124, 84, 255))
        d.point((x - 2, y0 + ln), fill=(122, 176, 108, 255))
    cols = ((22, 50, 48, 255), (34, 82, 62, 255), (54, 114, 74, 255), (102, 158, 94, 255))
    _leaf_cluster(d, r, 34, 74, 28, cols, 5)
    _leaf_cluster(d, r, 110, 74, 28, cols, 5)
    _leaf_cluster(d, r, 72, 46, 40, cols, 7)
    _leaf_cluster(d, r, 44, 34, 26, cols, 4)
    _leaf_cluster(d, r, 102, 34, 26, cols, 4)
    _leaf_cluster(d, r, 72, 74, 30, cols, 5)
    _leaf_cluster(d, r, 72, 18, 22, cols, 3)
    return add_outline(img, (12, 28, 30, 255))


def make_bush() -> Image.Image:
    img = canvas(48, 40)
    d = ImageDraw.Draw(img)
    r = rng(311)
    _shadow(d, 24, 36, 18, 4, 70)
    cols = ((28, 62, 44, 255), (50, 100, 60, 255), (82, 134, 70, 255), (126, 174, 88, 255))
    _leaf_cluster(d, r, 15, 24, 11, cols, 2)
    _leaf_cluster(d, r, 33, 24, 11, cols, 2)
    _leaf_cluster(d, r, 24, 17, 13, cols, 3)
    for x, y in [(12, 24), (32, 18), (27, 28), (38, 26)]:
        d.point((x, y), fill=(206, 58, 62, 255)); d.point((x + 1, y), fill=(246, 110, 100, 255))
    return add_outline(img, (18, 36, 32, 255))


def make_rock(seed: int = 4, ore: bool = False) -> Image.Image:
    img = canvas(48, 44)
    d = ImageDraw.Draw(img)
    r = rng(seed)
    _shadow(d, 24, 40, 19, 4, 80)
    if ore:
        poly(d, [(6, 34), (9, 18), (17, 10), (28, 8), (38, 15), (43, 29), (38, 39), (14, 40)], (62, 64, 78, 255), outline=INK)
        poly(d, [(10, 32), (12, 20), (19, 13), (28, 11), (25, 22), (18, 30)], (116, 120, 134, 255))
        poly(d, [(28, 11), (37, 17), (41, 29), (36, 37), (25, 36), (26, 24)], (88, 92, 108, 255))
        d.line([(14, 25), (20, 28)], fill=(226, 170, 96, 255))
        d.line([(28, 18), (33, 22)], fill=(238, 186, 108, 255))
        d.line([(30, 30), (36, 31)], fill=(214, 156, 86, 255))
        d.point((13, 22), fill=GOLD_L); d.point((27, 16), fill=GOLD_L); d.point((32, 20), fill=GOLD_L)
        d.point((31, 28), fill=GOLD_L)
    else:
        poly(d, [(5, 35), (8, 22), (15, 13), (27, 10), (37, 16), (43, 28), (39, 39), (13, 40)], (60, 64, 78, 255), outline=INK)
        poly(d, [(9, 32), (11, 23), (17, 16), (26, 13), (23, 23), (17, 31)], (116, 122, 136, 255))
        poly(d, [(26, 13), (36, 18), (40, 28), (37, 37), (24, 36), (24, 25)], (86, 92, 110, 255))
        d.line([(12, 22), (17, 17)], fill=(156, 162, 174, 255))
        d.line([(28, 15), (34, 20)], fill=(124, 130, 146, 255))
        d.line([(20, 27), (24, 32)], fill=(50, 54, 68, 255))
        for x, y in [(14, 14), (22, 12), (30, 12)]:
            d.point((x, y), fill=(84, 132, 80, 255)); d.point((x + 1, y), fill=(106, 152, 90, 255))
        d.line([(11, 35), (15, 32)], fill=(70, 112, 72, 255))
    return img


def make_herb() -> Image.Image:
    img = canvas(32, 32)
    d = ImageDraw.Draw(img)
    r = rng(33)
    _shadow(d, 16, 28, 10, 3, 55)
    for bx, by, col in [(8, 17, (76, 152, 74, 255)), (23, 16, (76, 152, 74, 255)), (11, 10, (108, 184, 86, 255)), (21, 9, (108, 184, 86, 255)), (16, 6, (138, 206, 100, 255))]:
        ellipse(d, (bx - 5, by - 3, bx + 5, by + 4), col, outline=(30, 66, 40, 255))
        d.line([(bx, by), (bx, by + 2)], fill=(40, 84, 46, 255))
    d.line([(16, 28), (16, 14)], fill=(50, 92, 48, 255), width=2)
    for bx, by in [(9, 5), (16, 17), (23, 5)]:
        ellipse(d, (bx - 2, by - 2, bx + 2, by + 2), (250, 242, 220, 255), outline=(180, 170, 140, 255))
        d.point((bx, by), fill=GOLD)
    return add_outline(img, (24, 52, 36, 255))


def make_chest(open_state: bool = False) -> Image.Image:
    img = canvas(48, 48)
    d = ImageDraw.Draw(img)
    _shadow(d, 24, 44, 20, 4, 80)
    # base box
    rect(d, (6, 24, 42, 43), LEATHER_D)
    rect(d, (8, 26, 40, 41), LEATHER)
    for x in range(12, 40, 7):
        d.line([(x, 27), (x, 40)], fill=(84, 54, 34, 255))
    rect(d, (6, 24, 9, 43), GOLD_D); rect(d, (39, 24, 42, 43), GOLD_D)
    rect(d, (7, 25, 8, 42), GOLD)
    rect(d, (40, 25, 41, 42), GOLD)
    rect(d, (6, 40, 42, 43), GOLD_D)
    d.line([(7, 40), (41, 40)], fill=GOLD)
    if not open_state:
        # closed lid
        poly(d, [(6, 24), (9, 12), (39, 12), (42, 24)], LEATHER_D)
        poly(d, [(9, 22), (11, 14), (37, 14), (39, 22)], LEATHER_L)
        d.line([(10, 20), (38, 20)], fill=GOLD_D)
        d.line([(11, 16), (37, 16)], fill=(92, 60, 36, 255))
        rect(d, (5, 20, 43, 25), GOLD_D)
        d.line([(6, 21), (42, 21)], fill=GOLD)
        rect(d, (15, 20, 18, 28), GOLD_D); rect(d, (30, 20, 33, 28), GOLD_D)
        ellipse(d, (20, 20, 28, 29), GOLD_D, outline=INK)
        ellipse(d, (22, 22, 26, 27), GOLD)
        d.point((24, 24), fill=INK)
        d.point((22, 14), fill=GOLD_L); d.point((23, 14), fill=GOLD_L)
    else:
        # opened lid + glow
        poly(d, [(7, 23), (8, 8), (38, 5), (41, 20), (27, 22), (24, 19)], LEATHER_D)
        poly(d, [(10, 20), (11, 10), (36, 7), (39, 18), (27, 20)], LEATHER)
        rect(d, (9, 8, 39, 11), GOLD_D); d.line([(10, 9), (38, 8)], fill=GOLD)
        rect(d, (6, 23, 42, 26), (36, 28, 26, 255))
        for x, y, c in [(14, 29, GOLD_L), (20, 31, STEEL_L), (27, 29, (160, 124, 232, 255)), (33, 32, GOLD)]:
            d.point((x, y), fill=c); d.point((x + 1, y), fill=c)
    return add_outline(img, INK)


def make_pillar() -> Image.Image:
    img = canvas(48, 88)
    d = ImageDraw.Draw(img)
    _shadow(d, 24, 83, 19, 5, 80)
    rect(d, (9, 77, 39, 84), (86, 88, 100, 255), outline=(42, 44, 56, 255))
    rect(d, (12, 74, 36, 79), (118, 120, 130, 255), outline=(42, 44, 56, 255))
    rect(d, (15, 22, 33, 76), (100, 102, 114, 255), outline=(42, 44, 56, 255))
    rect(d, (17, 24, 22, 74), (132, 134, 142, 255))
    rect(d, (28, 26, 31, 73), (78, 80, 96, 255))
    for y in range(32, 70, 12):
        d.line([(16, y), (32, y)], fill=(70, 72, 88, 255))
    # broken top
    poly(d, [(14, 22), (16, 12), (21, 16), (26, 9), (31, 16), (34, 22)], (116, 118, 128, 255), outline=(42, 44, 56, 255))
    d.line([(19, 18), (24, 22)], fill=(70, 72, 88, 255))
    # moss and ivy
    for x, y in [(15, 40), (17, 48), (14, 58), (18, 66), (31, 36), (30, 54)]:
        d.line([(x, y), (x + 2, y + 3)], fill=(74, 124, 76, 255)); d.point((x + 2, y + 2), fill=(112, 160, 94, 255))
    d.line([(12, 75), (17, 74)], fill=(86, 138, 82, 255))
    return img


def make_ruin_wall() -> Image.Image:
    img = canvas(96, 72)
    d = ImageDraw.Draw(img)
    r = rng(88)
    _shadow(d, 48, 67, 42, 5, 80)
    # broken wall with a gap
    blocks = [(6, 28, 28), (6, 44, 28), (6, 58, 32), (28, 34, 44), (28, 50, 46), (44, 20, 36), (46, 36, 50), (44, 52, 54), (66, 30, 22), (68, 46, 26), (68, 60, 30)]
    for i, (x, y, w) in enumerate(blocks):
        h = 15
        c = [(112, 112, 122, 255), (96, 98, 112, 255), (124, 122, 128, 255), (104, 104, 116, 255)][i % 4]
        rect(d, (x, y, x + w, y + h), c, outline=(44, 46, 60, 255))
        d.line([(x + 1, y + 1), (x + w - 1, y + 1)], fill=(154, 150, 150, 255))
        d.line([(x + 1, y + h - 1), (x + w - 1, y + h - 1)], fill=(70, 72, 86, 255))
        if r.random() < 0.45:
            d.line([(x + 4, y + 5), (x + 12, y + 8)], fill=(72, 76, 92, 255))
            d.point((x + 6, y + 2), fill=(84, 136, 82, 255)); d.point((x + 7, y + 2), fill=(84, 136, 82, 255))
    # ivy hanging
    for x, y0 in [(10, 28), (18, 30), (52, 22), (86, 32)]:
        d.line([(x, y0), (x + 1, y0 + 14)], fill=(64, 114, 72, 255))
        for k in range(3):
            d.point((x - 1 + (k % 2) * 2, y0 + 4 + k * 4), fill=(100, 152, 88, 255))
    return add_outline(img, (26, 28, 40, 255))


def make_signpost(text: str = "BLACKWOOD", w: int = 48) -> Image.Image:
    img = canvas(w, 64)
    d = ImageDraw.Draw(img)
    _shadow(d, 24, 60, 12, 3, 70)
    rect(d, (21, 24, 27, 60), LEATHER_D, outline=INK)
    d.line([(23, 27), (23, 57)], fill=LEATHER_L)
    rect(d, (5, 14, 43, 35), LEATHER, outline=INK)
    d.line([(6, 15), (42, 15)], fill=LEATHER_L)
    rect(d, (7, 17, 41, 33), (156, 112, 70, 255))
    # carved border
    d.rectangle([7, 17, 41, 33], outline=(92, 62, 40, 255))
    tiny_text(d, 10, 22, text[:9], (56, 36, 28, 255), scale=1)
    # arrow tip
    poly(d, [(43, 14), (48, 24), (43, 35)], LEATHER, outline=INK)
    d.point((24, 14), fill=GOLD_L)
    return add_outline(img, INK)


def make_torch() -> Image.Image:
    img = canvas(32, 64)
    d = ImageDraw.Draw(img)
    _shadow(d, 16, 61, 11, 3, 70)
    rect(d, (13, 30, 18, 61), LEATHER_D, outline=INK)
    d.line([(14, 32), (14, 58)], fill=LEATHER_L)
    poly(d, [(10, 24), (22, 24), (19, 33), (13, 33)], (62, 62, 76, 255), outline=INK)
    rect(d, (10, 24, 22, 27), (100, 100, 116, 255), outline=INK)
    # flame
    poly(d, [(16, 4), (21, 13), (22, 19), (17, 24), (11, 20), (12, 12)], (238, 118, 46, 255))
    poly(d, [(16, 9), (19, 15), (19, 20), (16, 23), (13, 19), (13, 14)], (255, 186, 72, 255))
    poly(d, [(16, 14), (18, 19), (16, 22), (14, 19)], (255, 242, 170, 255))
    d.point((17, 8), fill=(255, 214, 100, 255))
    return add_outline(img, INK)


def make_stall() -> Image.Image:
    img = canvas(112, 96)
    d = ImageDraw.Draw(img)
    _shadow(d, 56, 90, 46, 6, 85)
    # back posts
    for x in (16, 92):
        rect(d, (x, 34, x + 6, 88), LEATHER_D, outline=INK)
        d.line([(x + 1, 36), (x + 1, 84)], fill=LEATHER_L)
    # goods counter
    rect(d, (12, 62, 100, 84), LEATHER_D, outline=INK)
    rect(d, (14, 64, 98, 74), (152, 108, 66, 255))
    for x in range(18, 96, 12):
        d.line([(x, 65), (x, 74)], fill=(104, 70, 44, 255))
    d.line([(14, 75), (98, 75)], fill=LEATHER_L)
    # crates / goods
    rect(d, (18, 50, 42, 64), (140, 100, 62, 255), outline=INK)
    rect(d, (20, 52, 40, 56), (172, 128, 80, 255))
    for x in range(22, 40, 4):
        d.point((x, 59), fill=(200, 54, 58, 255)); d.point((x + 1, 58), fill=(244, 112, 96, 255))
    rect(d, (72, 52, 94, 64), (118, 84, 54, 255), outline=INK)
    for x in range(75, 92, 5):
        ellipse(d, (x, 54, x + 5, 60), (214, 160, 86, 255), outline=(120, 80, 44, 255))
        d.point((x + 2, 56), fill=(250, 216, 140, 255))
    # awning: striped canopy with scallops
    for i in range(7):
        x0 = 4 + i * 15
        c = CRIMSON if i % 2 == 0 else (238, 220, 178, 255)
        poly(d, [(x0 + 8, 12), (x0 + 22, 12), (x0 + 20, 42), (x0 + 3, 42)], c)
        ellipse(d, (x0 + 3, 37, x0 + 20, 48), c)
        d.line([(x0 + 8, 12), (x0 + 3, 42)], fill=(92, 28, 42, 255) if i % 2 == 0 else (170, 144, 108, 255))
    poly(d, [(10, 12), (102, 12), (106, 20), (6, 20)], (154, 44, 52, 255), outline=INK)
    d.line([(12, 15), (100, 15)], fill=GOLD)
    # front posts
    for x in (6, 100):
        rect(d, (x, 40, x + 5, 88), (104, 70, 44, 255), outline=INK)
        d.line([(x + 1, 42), (x + 1, 85)], fill=LEATHER_L)
        d.point((x + 2, 41), fill=GOLD)
    # hanging lantern
    d.line([(56, 20), (56, 30)], fill=INK)
    rect(d, (51, 30, 61, 39), GOLD_D, outline=INK)
    rect(d, (53, 32, 59, 37), (255, 224, 130, 255))
    return add_outline(img, INK)


def make_well() -> Image.Image:
    img = canvas(64, 88)
    d = ImageDraw.Draw(img)
    _shadow(d, 32, 83, 25, 5, 80)
    # stone ring
    ellipse(d, (7, 58, 57, 82), (72, 74, 86, 255), outline=INK)
    ellipse(d, (10, 56, 54, 76), (126, 126, 136, 255), outline=INK)
    ellipse(d, (15, 60, 49, 72), (26, 44, 62, 255))
    ellipse(d, (18, 62, 46, 70), (42, 78, 102, 255))
    d.point((24, 65), fill=(118, 176, 200, 255))
    for x, y in [(12, 68), (20, 78), (32, 79), (44, 77), (52, 70)]:
        d.line([(x - 3, y), (x + 3, y)], fill=(86, 88, 100, 255))
        d.point((x - 2, y - 1), fill=(164, 162, 164, 255))
    # posts and roof
    rect(d, (13, 30, 19, 66), LEATHER_D, outline=INK)
    rect(d, (45, 30, 51, 66), LEATHER_D, outline=INK)
    d.line([(15, 34), (15, 64)], fill=LEATHER_L)
    d.line([(47, 34), (47, 64)], fill=LEATHER_L)
    # crossbar and rope
    rect(d, (15, 32, 49, 37), LEATHER, outline=INK)
    d.line([(32, 37), (32, 54)], fill=(190, 168, 122, 255))
    rect(d, (28, 54, 36, 62), LEATHER, outline=INK)
    d.line([(29, 56), (35, 56)], fill=GOLD_D)
    # little shingle roof
    poly(d, [(4, 30), (32, 6), (60, 30)], (116, 52, 50, 255), outline=INK)
    poly(d, [(10, 28), (32, 10), (54, 28)], (154, 68, 58, 255))
    for y in (16, 21, 26):
        w = (y - 6) // 2 + 4
        d.line([(32 - w, y), (32 + w, y)], fill=(98, 40, 42, 255))
    for x in (22, 32, 42):
        d.point((x, 13), fill=(198, 100, 76, 255))
    return add_outline(img, INK)


def make_tent() -> Image.Image:
    img = canvas(112, 88)
    d = ImageDraw.Draw(img)
    _shadow(d, 56, 82, 46, 6, 85)
    poly(d, [(56, 8), (104, 80), (8, 80)], (188, 168, 126, 255), outline=INK)
    poly(d, [(56, 8), (60, 80), (104, 80)], (160, 138, 102, 255))
    poly(d, [(56, 24), (82, 80), (30, 80)], CRIMSON_D)
    poly(d, [(56, 34), (74, 80), (38, 80)], (44, 32, 34, 255))
    d.line([(56, 8), (56, 34)], fill=LEATHER_D)
    # seams and pegs
    d.line([(33, 44), (79, 44)], fill=(142, 120, 88, 255))
    d.line([(24, 62), (88, 62)], fill=(142, 120, 88, 255))
    # banner and ropes
    poly(d, [(56, 4), (72, 8), (56, 14)], CRIMSON)
    d.line([(56, 6), (56, 2)], fill=GOLD)
    for x0, y0, x1, y1 in [(10, 80, 3, 85), (102, 80, 109, 85), (32, 26, 20, 79), (80, 26, 92, 79)]:
        d.line([(x0, y0), (x1, y1)], fill=(190, 170, 130, 255))
    return add_outline(img, (34, 26, 28, 255))


def make_campfire() -> Image.Image:
    img = canvas(48, 48)
    d = ImageDraw.Draw(img)
    _shadow(d, 24, 42, 20, 4, 70)
    for x, y in [(8, 38), (16, 42), (26, 43), (37, 39), (40, 34)]:
        ellipse(d, (x - 4, y - 3, x + 4, y + 3), (84, 86, 102, 255), outline=INK)
    d.line([(11, 38), (36, 30)], fill=LEATHER_D, width=5)
    d.line([(14, 38), (37, 31)], fill=LEATHER, width=2)
    d.line([(13, 30), (36, 39)], fill=LEATHER_D, width=5)
    d.line([(15, 31), (35, 38)], fill=LEATHER, width=2)
    poly(d, [(24, 8), (31, 20), (30, 30), (24, 36), (17, 31), (16, 20)], (230, 96, 42, 255))
    poly(d, [(24, 14), (28, 23), (27, 31), (24, 34), (20, 30), (19, 22)], (255, 162, 58, 255))
    poly(d, [(24, 20), (26, 27), (24, 32), (21, 28), (22, 23)], (255, 236, 154, 255))
    d.point((26, 11), fill=(255, 190, 80, 255)); d.point((29, 15), fill=(255, 140, 54, 255))
    return img


def make_crystal(big: bool = True) -> Image.Image:
    w, h = (48, 76) if big else (32, 52)
    img = canvas(w, h)
    d = ImageDraw.Draw(img)
    if big:
        _shadow(d, 24, h - 5, 18, 4, 65)
        shards = [((8, h - 8), (4, 38), (18, 6), (23, 40), (20, h - 8), (155, 228, 248, 200)),
                  ((20, h - 8), (19, 28), (31, 2), (38, 34), (36, h - 8), (184, 240, 254, 220)),
                  ((31, h - 8), (35, 32), (44, 22), (44, 48), (42, h - 8), (112, 198, 232, 200))]
        for pts in shards:
            poly(d, list(pts[:5]), pts[5], outline=(30, 76, 118, 255))
        d.line([(18, 8), (12, 36)], fill=WHITE, width=2)
        d.line([(31, 5), (24, 28)], fill=WHITE)
        d.line([(31, 8), (35, 32)], fill=(126, 212, 242, 255))
        poly(d, [(31, 2), (36, 24), (31, 30)], (128, 216, 246, 180))
        d.line([(10, h - 12), (26, h - 12)], fill=(42, 96, 138, 255))
    else:
        _shadow(d, 16, h - 4, 11, 3, 55)
        poly(d, [(15, h - 5), (7, 24), (16, 4), (26, 24), (25, h - 5)], (158, 228, 248, 215), outline=(30, 76, 118, 255))
        d.line([(16, 6), (11, 24)], fill=WHITE)
        d.line([(17, 8), (21, 25)], fill=(112, 196, 232, 255))
        poly(d, [(16, 4), (26, 24), (17, 28)], (112, 198, 234, 190))
    return img


def _draw_window(d, x0, y0, x1, y1, warm=True, frame_col=LEATHER_D):
    rect(d, (x0 - 3, y0 - 3, x1 + 3, y1 + 3), frame_col, outline=INK)
    if warm:
        rect(d, (x0, y0, x1, y1), (248, 196, 92, 255))
        rect(d, (x0 + 2, y0 + 2, x1 - 2, y0 + (y1 - y0) // 2), (255, 228, 150, 255))
        d.line([(x0, y0 + 8), (x1, y0 + 8)], fill=(150, 92, 42, 255))
    else:
        rect(d, (x0, y0, x1, y1), (68, 94, 122, 255))
        rect(d, (x0 + 2, y0 + 2, x1 - 5, y0 + 9), (104, 138, 166, 255))
    d.line([((x0 + x1) // 2, y0), ((x0 + x1) // 2, y1)], fill=frame_col, width=2)
    d.line([(x0, (y0 + y1) // 2), (x1, (y0 + y1) // 2)], fill=frame_col, width=2)
    d.line([(x0 - 4, y1 + 4), (x1 + 4, y1 + 4)], fill=(92, 66, 46, 255), width=2)


def make_inn() -> Image.Image:
    W, H = 240, 216
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    r = rng(501)
    _shadow(d, 120, 207, 108, 9, 95)
    # stone foundation / lower wall
    rect(d, (22, 112, 218, 200), (96, 94, 102, 255), outline=INK)
    for row in range(6):
        y = 116 + row * 14
        for col in range(-1, 15):
            x = 24 + col * 14 + (row % 2) * 7
            c = r.choice([(128, 124, 124, 255), (112, 110, 118, 255), (140, 134, 128, 255)])
            d.rectangle([x, y, x + 12, y + 12], fill=c)
            d.line([(x, y), (x + 12, y)], fill=(162, 154, 146, 255))
            d.line([(x, y + 12), (x + 12, y + 12)], fill=(78, 78, 90, 255))
    # timber frame + plaster on the gable level
    y_gable = 86
    poly(d, [(22, y_gable + 38), (22, y_gable), (120, 44), (218, y_gable), (218, y_gable + 38)], (224, 204, 160, 255), outline=INK)
    for x in (46, 84, 156, 194):
        d.line([(x, y_gable + 36), (x, 70 + abs(120 - x) * 0.36)], fill=LEATHER_D, width=4)
    d.line([(24, y_gable + 20), (216, y_gable + 20)], fill=LEATHER_D, width=4)
    d.line([(30, 76), (210, 76)], fill=LEATHER_D, width=5)
    # upper windows
    _draw_window(d, 58, 90, 80, 112, warm=True)
    _draw_window(d, 160, 90, 182, 112, warm=True)
    ellipse(d, (112, 70, 128, 86), (66, 50, 42, 255), outline=LEATHER_D)
    d.line([(120, 72), (120, 84)], fill=LEATHER_D); d.line([(114, 78), (126, 78)], fill=LEATHER_D)
    # lower windows + door
    _draw_window(d, 40, 136, 68, 166, warm=True)
    _draw_window(d, 172, 136, 200, 166, warm=True)
    # door arch
    poly(d, [(96, 198), (96, 156), (104, 142), (120, 136), (136, 142), (144, 156), (144, 198)], LEATHER_D, outline=INK)
    poly(d, [(101, 196), (101, 158), (108, 146), (120, 141), (132, 146), (139, 158), (139, 196)], (126, 84, 52, 255), outline=INK)
    for x in (108, 120, 132):
        d.line([(x, 146), (x, 196)], fill=(88, 58, 38, 255))
    d.line([(102, 168), (138, 168)], fill=(70, 46, 34, 255), width=2)
    ellipse(d, (124, 172, 129, 177), GOLD, outline=GOLD_D)
    # step
    rect(d, (92, 197, 148, 203), (128, 126, 132, 255), outline=INK)
    # roof: steep shingled roof
    poly(d, [(8, 92), (120, 12), (232, 92), (222, 108), (120, 34), (18, 108)], (128, 50, 46, 255), outline=INK)
    poly(d, [(20, 92), (120, 24), (220, 92)], (160, 66, 54, 255))
    for row in range(6):
        y = 36 + row * 10
        half = 20 + row * 17
        d.line([(120 - half, y + 2), (120 + half, y + 2)], fill=(112, 42, 42, 255))
        for x in range(120 - half + 6, 120 + half, 16):
            d.line([(x, y - 2), (x, y + 2)], fill=(104, 40, 40, 255))
            d.line([(x + 2, y - 3), (x + 6, y - 3)], fill=(198, 92, 68, 255))
    # ridge highlight and eaves
    d.line([(120, 14), (228, 90)], fill=(96, 36, 38, 255), width=2)
    d.line([(10, 92), (120, 14)], fill=(182, 84, 66, 255), width=2)
    poly(d, [(4, 92), (120, 8), (122, 14), (18, 96)], (94, 34, 38, 255))
    # chimney
    rect(d, (178, 2, 204, 48), (96, 88, 96, 255), outline=INK)
    for y in range(8, 44, 9):
        d.line([(180, y), (202, y)], fill=(76, 70, 82, 255))
        d.line([(181, y + 1), (190, y + 1)], fill=(132, 124, 126, 255))
    rect(d, (175, 0, 207, 7), (118, 110, 118, 255), outline=INK)
    for x, y in [(183, 20), (194, 32), (196, 22)]:
        d.point((x, y), fill=(182, 172, 166, 255))
    # hanging inn sign: swinging board with tankard
    d.line([(32, 106), (24, 122)], fill=INK, width=2)
    d.line([(56, 106), (64, 122)], fill=INK, width=2)
    rect(d, (18, 122, 70, 148), LEATHER_D, outline=INK)
    rect(d, (21, 125, 67, 145), (196, 160, 112, 255), outline=(118, 82, 52, 255))
    # tankard icon
    rect(d, (34, 130, 46, 141), GOLD_D, outline=INK)
    rect(d, (36, 128, 48, 131), WHITE, outline=INK)
    rect(d, (38, 132, 44, 139), GOLD_L)
    d.arc([46, 132, 53, 140], 270, 90, fill=GOLD_D, width=2)
    tiny_text(d, 50, 130, "INN", (70, 46, 34, 255))
    # ivy and flowers
    for x, y in [(26, 110), (28, 118), (216, 112), (214, 124), (30, 190)]:
        d.line([(x, y), (x + 2, y + 6)], fill=(66, 116, 70, 255))
        d.point((x + 1, y + 3), fill=(106, 158, 88, 255)); d.point((x - 1, y + 5), fill=(106, 158, 88, 255))
    # wall lanterns
    for x in (88, 152):
        d.line([(x, 128), (x, 136)], fill=INK)
        rect(d, (x - 4, 136, x + 4, 146), GOLD_D, outline=INK)
        rect(d, (x - 2, 138, x + 2, 144), (255, 226, 132, 255))
    return img


def make_forge() -> Image.Image:
    W, H = 192, 200
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    r = rng(511)
    _shadow(d, 96, 191, 86, 8, 95)
    # stone walls
    rect(d, (18, 96, 174, 184), (86, 84, 94, 255), outline=INK)
    for row in range(7):
        y = 100 + row * 12
        for col in range(-1, 13):
            x = 20 + col * 13 + (row % 2) * 6
            c = r.choice([(112, 108, 112, 255), (98, 98, 110, 255), (124, 118, 116, 255)])
            d.rectangle([x, y, x + 11, y + 10], fill=c)
            d.line([(x, y), (x + 11, y)], fill=(150, 142, 134, 255))
            d.line([(x, y + 10), (x + 11, y + 10)], fill=(70, 70, 82, 255))
    # wooden door at right
    rect(d, (132, 132, 164, 184), LEATHER_D, outline=INK)
    rect(d, (136, 136, 160, 184), (116, 78, 50, 255), outline=INK)
    for x in (143, 151):
        d.line([(x, 138), (x, 184)], fill=(82, 54, 36, 255))
    d.line([(138, 156), (158, 156)], fill=(56, 40, 32, 255), width=2)
    ellipse(d, (138, 162, 142, 166), STEEL, outline=INK)
    # big furnace mouth
    poly(d, [(44, 184), (44, 132), (56, 112), (74, 104), (92, 112), (104, 132), (104, 184)], (42, 34, 42, 255), outline=INK)
    poly(d, [(52, 184), (52, 136), (61, 120), (74, 114), (87, 120), (96, 136), (96, 184)], (26, 18, 26, 255))
    # fire glow
    ellipse(d, (54, 152, 94, 186), (196, 72, 34, 255))
    ellipse(d, (60, 158, 88, 186), (244, 128, 46, 255))
    poly(d, [(74, 140), (82, 156), (90, 170), (86, 184), (64, 184), (58, 170), (66, 156)], (255, 176, 62, 255))
    poly(d, [(74, 150), (79, 162), (83, 172), (80, 184), (68, 184), (65, 172), (70, 162)], (255, 234, 150, 255))
    for x, y in [(60, 148), (88, 144), (71, 132), (80, 138)]:
        d.point((x, y), fill=(255, 188, 80, 255))
    # hood / arch stones
    for i in range(7):
        ang = math.pi + i * math.pi / 6
        x = 74 + math.cos(ang) * 34
        y = 130 + math.sin(ang) * 30
        ellipse(d, (x - 6, y - 5, x + 6, y + 5), (116, 110, 114, 255), outline=INK)
    rect(d, (38, 128, 48, 184), (104, 100, 108, 255), outline=INK)
    rect(d, (100, 128, 110, 184), (104, 100, 108, 255), outline=INK)
    # roof
    poly(d, [(8, 100), (28, 42), (164, 42), (184, 100)], (66, 66, 86, 255), outline=INK)
    poly(d, [(16, 94), (34, 48), (158, 48), (176, 94)], (84, 84, 106, 255))
    for row in range(5):
        y = 52 + row * 9
        for x in range(28 + row * 6, 170 - row * 6, 14):
            rect(d, (x, y, x + 11, y + 6), (96, 96, 116, 255), outline=(56, 56, 76, 255))
            d.line([(x + 1, y + 1), (x + 9, y + 1)], fill=(128, 126, 144, 255))
    rect(d, (26, 38, 170, 46), (54, 54, 74, 255), outline=INK)
    # chimney
    rect(d, (132, 0, 160, 44), (86, 82, 94, 255), outline=INK)
    for y in range(6, 40, 9):
        d.line([(134, y), (158, y)], fill=(64, 60, 74, 255))
        d.line([(135, y + 1), (148, y + 1)], fill=(120, 114, 120, 255))
    rect(d, (129, 0, 163, 7), (104, 98, 108, 255), outline=INK)
    # anvil sign above furnace
    poly(d, [(64, 86), (92, 86), (86, 92), (84, 98), (72, 98), (70, 92)], (52, 52, 66, 255), outline=INK)
    d.line([(66, 87), (88, 87)], fill=(140, 140, 156, 255))
    rect(d, (58, 78, 98, 86), LEATHER_D, outline=INK)
    # tools on wall (tongs, hammer)
    d.line([(118, 118), (118, 148)], fill=LEATHER_D, width=2)
    rect(d, (112, 114, 124, 121), (104, 106, 122, 255), outline=INK)
    d.line([(124, 120), (124, 146)], fill=(54, 54, 68, 255), width=2)
    d.line([(121, 118), (124, 122)], fill=(54, 54, 68, 255), width=2)
    # ivy
    for x, y in [(22, 100), (24, 114), (170, 102)]:
        d.line([(x, y), (x + 2, y + 8)], fill=(64, 114, 72, 255))
        d.point((x + 1, y + 4), fill=(104, 156, 88, 255))
    return img


def make_house() -> Image.Image:
    W, H = 144, 160
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    r = rng(521)
    _shadow(d, 72, 151, 64, 7, 90)
    rect(d, (16, 86, 128, 144), (220, 202, 164, 255), outline=INK)
    # timber frame
    for x in (16, 44, 100, 128):
        rect(d, (x - 2, 84, x + 3, 146), LEATHER_D, outline=INK)
    rect(d, (14, 88, 130, 94), LEATHER_D, outline=INK)
    rect(d, (14, 114, 130, 118), LEATHER_D)
    d.line([(44, 118), (68, 90)], fill=LEATHER_D, width=4)
    d.line([(100, 118), (76, 90)], fill=LEATHER_D, width=4)
    # stone base
    rect(d, (16, 140, 128, 146), (108, 104, 108, 255), outline=INK)
    # windows
    _draw_window(d, 24, 100, 40, 114, warm=True)
    _draw_window(d, 104, 100, 120, 114, warm=True)
    for x0 in (24, 104):
        rect(d, (x0 - 4, 116, x0 + 20, 121), LEATHER, outline=INK)
        for fx in range(x0 - 1, x0 + 18, 4):
            d.point((fx, 118), fill=r.choice([(232, 96, 96, 255), (250, 214, 104, 255), (222, 156, 226, 255)]))
            d.point((fx + 1, 117), fill=(92, 150, 82, 255))
    # door
    rect(d, (60, 112, 86, 146), LEATHER_D, outline=INK)
    rect(d, (64, 116, 82, 146), (70, 96, 112, 255), outline=INK)
    rect(d, (67, 120, 79, 132), (98, 126, 140, 255), outline=(46, 66, 86, 255))
    d.point((78, 134), fill=GOLD)
    # roof
    poly(d, [(4, 90), (72, 16), (140, 90)], (188, 138, 70, 255), outline=INK)
    poly(d, [(16, 86), (72, 28), (128, 86)], (204, 156, 82, 255))
    for row in range(5):
        y = 38 + row * 10
        half = 22 + row * 14
        d.line([(72 - half, y), (72 + half, y)], fill=(156, 110, 56, 255))
        for x in range(72 - half + 4, 72 + half, 11):
            d.line([(x, y - 4), (x, y)], fill=(168, 120, 60, 255))
            d.line([(x + 1, y - 3), (x + 4, y - 3)], fill=(230, 186, 108, 255))
    d.line([(6, 90), (72, 18)], fill=(130, 90, 48, 255), width=2)
    d.line([(72, 16), (138, 90)], fill=(130, 90, 48, 255), width=2)
    # chimney
    rect(d, (104, 22, 122, 58), (112, 94, 94, 255), outline=INK)
    rect(d, (101, 18, 125, 25), (134, 112, 108, 255), outline=INK)
    for y in (30, 40, 50):
        d.line([(105, y), (121, y)], fill=(86, 70, 76, 255))
    # flower bed at base
    for fx in list(range(18, 56, 6)) + list(range(92, 128, 6)):
        d.line([(fx, 147), (fx, 142)], fill=(64, 112, 70, 255))
        d.point((fx, 140), fill=r.choice([(238, 96, 98, 255), (250, 214, 104, 255), (240, 236, 220, 255)]))
    return img


def make_cave_gate() -> Image.Image:
    W, H = 144, 128
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    r = rng(541)
    _shadow(d, 72, 121, 62, 7, 100)
    # rock arch mound
    poly(d, [(2, 124), (6, 70), (24, 34), (52, 10), (92, 8), (120, 32), (140, 72), (142, 124)], (52, 52, 70, 255), outline=INK)
    poly(d, [(14, 106), (16, 70), (32, 42), (56, 20), (88, 18), (112, 38), (130, 72), (134, 104)], (72, 72, 92, 255))
    # rock facets
    for _ in range(28):
        x, y = r.randrange(12, 124), r.randrange(18, 98)
        # keep facets off the opening
        if 40 < x < 104 and y > 46:
            continue
        w, h = r.randrange(8, 18), r.randrange(5, 10)
        c = r.choice([(86, 86, 108, 255), (62, 62, 82, 255), (96, 96, 116, 255)])
        poly(d, [(x, y), (x + w, y - 2), (x + w + 3, y + h), (x + 4, y + h + 2)], c, outline=(38, 38, 56, 255))
        d.line([(x + 2, y + 1), (x + w - 1, y)], fill=(126, 126, 146, 255))
    # dark mouth
    poly(d, [(40, 124), (38, 84), (48, 58), (62, 44), (82, 44), (96, 58), (106, 84), (104, 124)], (18, 16, 28, 255), outline=INK)
    poly(d, [(46, 124), (45, 88), (53, 64), (65, 52), (79, 52), (91, 64), (99, 88), (98, 124)], (10, 9, 18, 255))
    # depth glints
    d.line([(58, 70), (62, 92)], fill=(32, 34, 52, 255), width=3)
    d.line([(86, 68), (84, 90)], fill=(32, 34, 52, 255), width=3)
    # old timber supports
    rect(d, (34, 88, 44, 124), LEATHER_D, outline=INK)
    rect(d, (100, 88, 110, 124), LEATHER_D, outline=INK)
    d.line([(36, 92), (36, 120)], fill=LEATHER_L); d.line([(102, 92), (102, 120)], fill=LEATHER_L)
    rect(d, (30, 80, 114, 92), LEATHER_D, outline=INK)
    rect(d, (34, 82, 110, 88), LEATHER, outline=INK)
    for x in range(40, 108, 12):
        d.line([(x, 83), (x, 87)], fill=LEATHER_D)
        d.point((x + 2, 84), fill=GOLD_D)
    # hanging lanterns
    for x in (28, 116):
        d.line([(x, 66), (x, 76)], fill=INK)
        rect(d, (x - 5, 76, x + 5, 88), (256, 182, 78, 255), outline=INK)
        rect(d, (x - 2, 79, x + 2, 85), (255, 240, 166, 255))
    # moss and runes
    for _ in range(18):
        x, y = r.randrange(8, 134), r.randrange(20, 100)
        if 40 < x < 104 and y > 50:
            continue
        d.line([(x, y), (x + 3, y + 3)], fill=(60, 112, 74, 255))
        d.point((x + 1, y + 1), fill=(100, 152, 90, 255))
    for x, y in [(22, 78), (124, 76), (30, 58), (116, 56)]:
        d.line([(x, y), (x + 5, y)], fill=(126, 188, 196, 255))
        d.line([(x + 2, y), (x + 2, y + 5)], fill=(126, 188, 196, 255))
    # sign
    rect(d, (52, 94, 92, 108), LEATHER_D, outline=INK)
    tiny_text(d, 56, 99, "CAVERN", (226, 204, 160, 255))
    return img


def make_village_gate() -> Image.Image:
    W, H = 128, 124
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    _shadow(d, 64, 117, 56, 6, 90)
    # stone footings
    for x in (8, 96):
        rect(d, (x, 104, x + 24, 118), (106, 104, 112, 255), outline=INK)
        d.line([(x + 2, 106), (x + 20, 106)], fill=(146, 140, 136, 255))
        for k in range(1, 4):
            d.line([(x + k * 6, 106), (x + k * 6, 118)], fill=(76, 74, 88, 255))
    # posts
    for x in (13, 101):
        rect(d, (x, 28, x + 15, 108), LEATHER_D, outline=INK)
        rect(d, (x + 2, 30, x + 12, 106), LEATHER, outline=INK)
        d.line([(x + 4, 34), (x + 4, 102)], fill=LEATHER_L)
        d.line([(x + 8, 36), (x + 8, 98)], fill=(78, 50, 34, 255))
    # arch beams
    rect(d, (6, 24, 122, 38), LEATHER_D, outline=INK)
    rect(d, (9, 26, 119, 34), LEATHER, outline=INK)
    d.line([(12, 28), (116, 28)], fill=LEATHER_L)
    # curved braces
    poly(d, [(28, 28), (46, 28), (28, 52)], LEATHER_D, outline=INK)
    poly(d, [(100, 28), (82, 28), (100, 52)], LEATHER_D, outline=INK)
    poly(d, [(30, 30), (41, 30), (30, 45)], LEATHER, outline=INK)
    poly(d, [(98, 30), (87, 30), (98, 45)], LEATHER, outline=INK)
    # little shingle cap
    poly(d, [(2, 24), (64, 4), (126, 24)], (122, 52, 50, 255), outline=INK)
    poly(d, [(10, 21), (64, 7), (118, 21)], (158, 70, 58, 255))
    for y in (12, 17):
        half = 22 + (y - 12) * 4
        d.line([(64 - half, y), (64 + half, y)], fill=(100, 40, 42, 255))
    # hanging sign
    d.line([(46, 36), (46, 48)], fill=INK); d.line([(82, 36), (82, 48)], fill=INK)
    rect(d, (36, 48, 92, 72), LEATHER_D, outline=INK)
    rect(d, (39, 51, 89, 69), (200, 166, 116, 255), outline=(116, 84, 52, 255))
    tiny_text(d, 44, 55, "GREENFIELD", (66, 44, 34, 255), scale=1)
    tiny_text(d, 56, 63, "HOME", (66, 44, 34, 255), scale=1)
    # lanterns
    for x in (18, 110):
        d.line([(x, 38), (x, 46)], fill=INK)
        rect(d, (x - 4, 46, x + 4, 56), GOLD_D, outline=INK)
        rect(d, (x - 2, 48, x + 2, 54), (255, 230, 140, 255))
    # ivy
    r = rng(551)
    for _ in range(18):
        x = r.choice([10, 12, 16, 22, 104, 110, 116, 120])
        y = r.randrange(40, 100)
        d.line([(x, y), (x + 1, y + 4)], fill=(62, 112, 72, 255))
        d.point((x + 1, y + 2), fill=(102, 154, 88, 255))
    # arrow post at side
    d.line([(64, 34), (64, 42)], fill=INK)
    return img


def make_fence(horizontal: bool) -> Image.Image:
    if horizontal:
        img = canvas(48, 32)
        d = ImageDraw.Draw(img)
        _shadow(d, 24, 29, 20, 3, 55)
        for x in (8, 38):
            rect(d, (x, 8, x + 5, 29), LEATHER_D, outline=INK)
            d.line([(x + 1, 10), (x + 1, 26)], fill=LEATHER_L)
            d.point((x + 2, 8), fill=LEATHER_L)
        rect(d, (0, 13, 48, 18), LEATHER_D, outline=INK)
        rect(d, (0, 15, 48, 17), LEATHER)
        rect(d, (0, 22, 48, 26), LEATHER_D, outline=INK)
        rect(d, (0, 23, 48, 25), LEATHER)
        return img
    img = canvas(24, 48)
    d = ImageDraw.Draw(img)
    _shadow(d, 12, 44, 8, 3, 55)
    rect(d, (7, 4, 13, 45), LEATHER_D, outline=INK)
    rect(d, (8, 6, 11, 43), LEATHER)
    d.line([(9, 8), (9, 40)], fill=LEATHER_L)
    for y in (14, 30):
        rect(d, (3, y, 21, y + 4), LEATHER_D, outline=INK)
        d.line([(5, y + 1), (19, y + 1)], fill=LEATHER_L)
    d.point((10, 4), fill=GOLD)
    return img


def _prop(name: str, img: Image.Image) -> None:
    save(img, f"props/{name}.png")


def generate_props() -> None:
    _prop("tree_oak", make_oak())
    _prop("tree_oak_2", make_oak(7))
    _prop("tree_pine", make_pine())
    _prop("tree_pine_2", make_pine(9))
    _prop("tree_ancient", make_ancient_tree())
    _prop("bush", make_bush())
    _prop("rock", make_rock())
    _prop("rock_2", make_rock(14))
    _prop("iron_node", make_rock(4, ore=True))
    _prop("herb", make_herb())
    _prop("chest", make_chest(False))
    _prop("chest_open", make_chest(True))
    _prop("pillar", make_pillar())
    _prop("ruin_wall", make_ruin_wall())
    _prop("sign_blackwood", make_signpost("BLACKWOOD"))
    _prop("sign_cavern", make_signpost("CAVERN"))
    _prop("sign_village", make_signpost("GREENFIELD"))
    _prop("torch", make_torch())
    _prop("stall", make_stall())
    _prop("well", make_well())
    _prop("tent", make_tent())
    _prop("campfire", make_campfire())
    _prop("crystal", make_crystal(True))
    _prop("crystal_small", make_crystal(False))
    _prop("inn", make_inn())
    _prop("forge", make_forge())
    _prop("house", make_house())
    _prop("cave_gate", make_cave_gate())
    _prop("village_gate", make_village_gate())
    _prop("fence_h", make_fence(True))
    _prop("fence_v", make_fence(False))


# ---------------------------------------------------------------------------
# MAIN MENU BACKGROUND PAINTING (640x360)
# ---------------------------------------------------------------------------
def _dither_gradient(w: int, h: int, stops) -> Image.Image:
    """Banded sky with ordered checker dithering between colour bands."""
    img = Image.new("RGBA", (w, h))
    px_ = img.load()

    def color_at(t: float):
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                k = (t - t0) / (t1 - t0)
                return tuple(int(lerp(c0[j], c1[j], k)) for j in range(3)) + (255,)
        return stops[-1][1] + (255,)

    for y in range(h):
        t = y / (h - 1)
        for x in range(w):
            # 4x4 ordered dither pattern keeps the retro texture
            bayer = ((x & 3) + (y & 3) * 4) / 16.0
            tt = clamp(t + (bayer - 0.5) * 0.018, 0.0, 1.0)
            px_[x, y] = color_at(tt)
    return img


def _ridge(w: int, base_y: float, amp: float, seed: int, roughness: float = 0.5, peaks: int = 7):
    r = rng(seed)
    phases = [(r.random() * math.tau, r.choice([1, 2, 3, 4]), r.uniform(0.3, 1.0)) for _ in range(peaks)]
    pts = []
    for x in range(0, w + 4, 4):
        t = x / w
        y = base_y
        for ph, fr, a in phases:
            y -= math.sin(t * math.tau * fr + ph) * amp * a * roughness
        y -= abs(math.sin(t * math.tau * 1.3 + seed)) * amp * 0.8
        pts.append((x, int(y)))
    return pts


def make_menu_bg() -> Image.Image:
    W, H = 640, 360
    img = _dither_gradient(W, H, [
        (0.0, (10, 14, 38)),
        (0.18, (22, 26, 62)),
        (0.34, (52, 42, 86)),
        (0.46, (110, 66, 100)),
        (0.54, (188, 104, 98)),
        (0.60, (238, 154, 98)),
        (0.66, (250, 194, 120)),
        (0.70, (236, 176, 112)),
        (1.0, (44, 62, 58)),
    ])
    d = ImageDraw.Draw(img)
    r = rng(700)

    # stars
    for _ in range(150):
        x, y = r.randrange(0, W), r.randrange(0, 180)
        b = r.random()
        if y > 140 and r.random() < 0.75:
            continue
        c = (248, 236, 200, 255) if b > 0.6 else ((180, 190, 230, 255) if b > 0.3 else (120, 132, 186, 255))
        d.point((x, y), fill=c)
        if b > 0.93:
            d.point((x - 1, y), fill=(180, 190, 230, 180)); d.point((x + 1, y), fill=(180, 190, 230, 180))
            d.point((x, y - 1), fill=(180, 190, 230, 180)); d.point((x, y + 1), fill=(180, 190, 230, 180))

    # moon with pixel halo
    mx, my, mr = 512, 68, 26
    for rad, a in [(70, 16), (54, 28), (42, 44)]:
        halo = canvas(W, H)
        hd = ImageDraw.Draw(halo)
        hd.ellipse([mx - rad, my - rad, mx + rad, my + rad], fill=(250, 226, 170, a))
        img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(8)))
    d = ImageDraw.Draw(img)
    ellipse(d, (mx - mr, my - mr, mx + mr, my + mr), (248, 228, 184, 255), outline=(222, 196, 152, 255), width=2)
    ellipse(d, (mx - mr + 6, my - mr + 4, mx + mr - 8, my + mr - 10), (255, 242, 208, 255))
    for cx, cy, cr in [(mx - 10, my - 6, 5), (mx + 8, my + 5, 7), (mx - 2, my + 12, 3), (mx + 12, my - 11, 3)]:
        ellipse(d, (cx - cr, cy - cr, cx + cr, cy + cr), (228, 204, 162, 255))
    # wispy clouds
    for cx, cy, w, h, col, a in [(120, 96, 180, 12, (72, 62, 106, 255), 90), (360, 130, 220, 10, (150, 92, 110, 255), 110),
                                 (560, 132, 150, 9, (224, 138, 108, 255), 100), (260, 62, 130, 8, (52, 48, 92, 255), 80),
                                 (470, 158, 240, 9, (244, 170, 116, 255), 120)]:
        cloud = canvas(W, H)
        cd = ImageDraw.Draw(cloud)
        cd.ellipse([cx - w // 2, cy - h, cx + w // 2, cy + h], fill=col[:3] + (a,))
        cd.ellipse([cx - w // 3, cy - h - 4, cx + w // 4, cy + h - 2], fill=col[:3] + (int(a * 0.7),))
        img.alpha_composite(cloud.filter(ImageFilter.GaussianBlur(3)))
    d = ImageDraw.Draw(img)

    # mountain ranges (far to near)
    m1 = [(0, 206)] + [(x, y) for x, y in _ridge(W, 190, 16, 11, 0.6)] + [(W, 206)]
    poly(d, m1 + [(W, 230), (0, 230)], (58, 50, 88, 255))
    # snow caps and warm lit edges on far range
    for x, y in m1[1:-1]:
        if 0 < x < W - 4:
            d.point((x, y), fill=(122, 108, 148, 255))
            if (x // 4) % 7 < 2:
                d.line([(x + 2, y + 2), (x + 5, y + 8)], fill=(150, 136, 172, 255))
    m2 = [(0, 220)] + [(x, y) for x, y in _ridge(W, 202, 14, 23, 0.55, 5)] + [(W, 220)]
    poly(d, m2 + [(W, 240), (0, 240)], (52, 44, 78, 255))
    for x, y in m2[1:-1]:
        if 0 < x < W - 4:
            d.line([(x, y), (x + 4, y + 1)], fill=(92, 66, 100, 255))
    # ruined tower silhouettes on the left mountains
    for tx, ty, tw, th in [(86, 132, 12, 46), (66, 148, 9, 28), (236, 150, 10, 30)]:
        base_y = 192
        rect(d, (tx, ty, tx + tw, base_y), (42, 36, 68, 255))
        for k in range(0, tw, 4):
            rect(d, (tx + k, ty - 3, tx + k + 2, ty), (42, 36, 68, 255))
        for wy in range(ty + 8, base_y - 8, 14):
            d.point((tx + tw // 2, wy), fill=(230, 154, 94, 255))
        d.line([(tx, ty), (tx + tw, ty)], fill=(92, 66, 100, 255))

    # horizon glow band / far land
    rect(d, (0, 202, W, 218), (58, 52, 74, 255))

    # distant forest silhouettes along horizon
    for x in range(0, W, 5):
        h = 8 + int((math.sin(x * 0.21) + 1) * 5) + r.randrange(0, 5)
        if 250 < x < 510:
            h = 4 + r.randrange(0, 3)
        col = (32, 36, 54, 255)
        poly(d, [(x, 208), (x + 3, 208 - h), (x + 6, 208)], col)
    # distant village on the right-center (warm windows)
    vx = 292
    # inn silhouette
    poly(d, [(vx - 20, 204), (vx + 30, 204), (vx + 30, 190), (vx + 24, 180), (vx + 4, 173), (vx - 16, 182), (vx - 22, 190)], (44, 34, 46, 255))
    rect(d, (vx + 16, 168, vx + 22, 186), (40, 30, 42, 255))
    for wx, wy in [(vx - 8, 193), (vx + 2, 193), (vx + 14, 193), (vx + 15, 182), (vx, 182)]:
        rect(d, (wx, wy, wx + 4, wy + 5), (255, 208, 108, 255))
        d.point((wx + 1, wy + 1), fill=(255, 242, 188, 255))
    # forge
    poly(d, [(vx + 46, 204), (vx + 46, 190), (vx + 60, 182), (vx + 76, 190), (vx + 76, 204)], (40, 32, 44, 255))
    rect(d, (vx + 66, 172, vx + 71, 188), (36, 28, 40, 255))
    rect(d, (vx + 54, 194, vx + 60, 202), (255, 150, 64, 255))
    d.point((vx + 57, 198), fill=(255, 232, 150, 255))
    # cottages
    for k in range(3):
        hx = vx - 64 - k * 26
        rsize = 8 + (k % 2) * 3
        poly(d, [(hx, 204), (hx, 196), (hx + 10, 204 - rsize - 4), (hx + 20, 196), (hx + 20, 204)], (38, 32, 46, 255))
        rect(d, (hx + 9, 198, hx + 13, 202), (244, 186, 92, 255))
    # chimney smoke (pixel puffs)
    for k in range(9):
        sx = vx + 68 + int(math.sin(k * 1.2) * 6) + k // 3
        sy = 168 - k * 5
        rad = 3 + k // 2
        ellipse(d, (sx - rad, sy - rad, sx + rad, sy + rad), (116, 100, 112, 70 + k * 3))

    # middle distance fields / hills
    hill1 = [(0, 226)] + [(x, 220 + int(math.sin(x * 0.011 + 0.5) * 8 + math.sin(x * 0.03) * 3)) for x in range(0, W + 1, 8)] + [(W, 260), (0, 260)]
    poly(d, hill1, (56, 100, 74, 255))
    hill2 = [(0, 250)] + [(x, 244 + int(math.sin(x * 0.009 + 2.1) * 10 + math.sin(x * 0.025) * 3)) for x in range(0, W + 1, 8)] + [(W, 290), (0, 290)]
    poly(d, hill2, (48, 92, 66, 255))

    # forest on the left midground
    for layer in range(3):
        for _ in range(18):
            tx = r.randrange(-10, 220)
            ty = r.randrange(214 + layer * 8, 250 + layer * 7)
            th = r.randrange(20, 40) + layer * 4
            col = [(28, 48, 52, 255), (24, 58, 54, 255), (20, 46, 48, 255)][layer]
            tw = th // 3
            rect(d, (tx, ty - th // 3, tx + 3, ty), col)
            poly(d, [(tx - tw, ty - th // 4), (tx + 2, ty - th), (tx + tw + 4, ty - th // 4)], col)
            poly(d, [(tx - tw + 3, ty - th // 2), (tx + 2, ty - th), (tx + tw, ty - th // 2)], tuple(min(255, c + 8) for c in col[:3]) + (255,))

    # pond in the middle-right fields
    pond_box = (356, 246, 508, 284)
    ellipse(d, (pond_box[0] - 6, pond_box[1] - 4, pond_box[2] + 6, pond_box[3] + 4), (66, 100, 74, 255))
    ellipse(d, pond_box, (26, 56, 92, 255))
    ellipse(d, (pond_box[0] + 6, pond_box[1] + 6, pond_box[2] - 8, pond_box[3] - 6), (38, 76, 120, 255))
    for k in range(8):
        wx = pond_box[0] + 16 + k * 18
        wy = pond_box[1] + 16 + int(math.sin(k * 1.7) * 5)
        d.line([(wx, wy), (wx + 12, wy)], fill=(96, 132, 160, 255))
        d.line([(wx + 3, wy - 1), (wx + 8, wy - 1)], fill=(168, 190, 194, 255))
    # moon reflection glints on pond
    for k in range(4):
        gx = 418 + k * 3
        gy = 252 + k * 6
        d.line([(gx, gy), (gx + 8, gy)], fill=(244, 216, 160, 220))

    # meadow flowers and lighter grass bands
    for _ in range(240):
        x, y = r.randrange(0, W), r.randrange(226, 312)
        if 344 < x < 520 and 238 < y < 290:
            continue
        if y < 262:
            c = r.choice([(78, 124, 80, 255), (94, 138, 86, 255), (66, 110, 74, 255)])
        else:
            c = r.choice([(86, 140, 82, 255), (72, 126, 76, 255), (110, 156, 88, 255)])
        d.line([(x, y), (x + r.randrange(1, 4), y)], fill=c)
    for _ in range(70):
        x, y = r.randrange(0, W), r.randrange(222, 310)
        if 344 < x < 520 and 238 < y < 290:
            continue
        if 248 < x < 476 and y < 262:
            continue
        col = r.choice([(250, 226, 136, 255), (248, 240, 212, 255), (230, 164, 196, 255)])
        d.point((x, y), fill=col); d.point((x, y - 1), fill=col)

    # solid base under the foreground hill (prevents sky gradient showing through)
    rect(d, (0, 286, W, H), (40, 70, 54, 255))

    # winding dirt path from village to foreground
    path = [(366, 213), (358, 224), (340, 236), (330, 250), (342, 264), (368, 276), (394, 288), (414, 300), (430, 314), (436, 328), (446, 344), (466, 360)]
    for i in range(len(path) - 1):
        x0, y0 = path[i]
        x1, y1 = path[i + 1]
        w = 3 + i // 2
        d.line([(x0, y0), (x1, y1)], fill=(96, 72, 54, 255), width=w + 2)
        d.line([(x0, y0), (x1, y1)], fill=(152, 116, 78, 255), width=w)
        d.line([(x0 - 1, y0), (x1 - 1, y1)], fill=(190, 150, 100, 255), width=1)

    # foreground hill (dark, frames the knight)
    fg = [(0, 314)] + [(x, 300 + int(math.sin(x * 0.012 + 1.4) * 10 + math.sin(x * 0.035) * 3)) for x in range(0, W + 1, 8)] + [(W, 360), (0, 360)]
    for i, (x, y) in enumerate(fg[1:-1]):
        pass
    pts = [(0, 320), (60, 310), (140, 306), (240, 312), (330, 318), (420, 306), (500, 300), (580, 304), (640, 312), (640, 360), (0, 360)]
    poly(d, pts, (30, 58, 48, 255))
    pts2 = [(0, 336), (80, 328), (180, 332), (300, 340), (400, 326), (500, 318), (580, 322), (640, 334), (640, 360), (0, 360)]
    poly(d, pts2, (22, 44, 42, 255))
    # foreground path continuation
    for i in range(len(path) - 1):
        pass
    fg_path = [(430, 314), (436, 328), (447, 342), (470, 360)]
    d.line(fg_path, fill=(76, 58, 46, 255), width=20)
    d.line(fg_path, fill=(136, 104, 72, 255), width=14)
    d.line([(432, 318), (442, 340), (462, 358)], fill=(174, 138, 92, 255), width=2)
    # grass tufts on foreground
    for _ in range(130):
        x, y = r.randrange(0, W), r.randrange(310, 360)
        if 438 < x < 480:
            continue
        col = r.choice([(48, 86, 62, 255), (64, 106, 72, 255), (38, 72, 56, 255)])
        d.line([(x, y), (x - 1, y - 4)], fill=col)
        d.line([(x + 2, y), (x + 3, y - 5)], fill=col)
        d.line([(x + 4, y), (x + 5, y - 3)], fill=col)
    # wild flowers foreground
    for _ in range(26):
        x, y = r.randrange(10, W - 10), r.randrange(322, 356)
        if 432 < x < 486:
            continue
        col = r.choice([(248, 218, 120, 255), (242, 232, 204, 255), (212, 122, 146, 255)])
        d.point((x, y), fill=col); d.point((x, y - 1), fill=col); d.point((x, y - 2), fill=(54, 92, 64, 255))

    # distant warm village light blooming into the sky
    glow = canvas(W, H)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([240, 150, 440, 240], fill=(255, 176, 96, 48))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))
    d = ImageDraw.Draw(img)

    # foreground knight, back view, scaled 2x
    knight = _knight_frame("back", False, "idle", 0)
    knight2 = knight.resize((96, 96), Image.NEAREST)
    # warm rim glow / shadow under feet
    ellipse(d, (486, 318, 570, 332), (10, 16, 20, 110))
    # slight warm light halo behind the knight
    halo = canvas(W, H)
    hd = ImageDraw.Draw(halo)
    hd.ellipse([490, 236, 566, 326], fill=(255, 188, 110, 40))
    img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(10)))
    d = ImageDraw.Draw(img)
    img.alpha_composite(knight2, (482, 232))
    # a long sword strapped behind the knight adds to the silhouette
    d = ImageDraw.Draw(img)
    d.line([(502, 300), (494, 262)], fill=INK, width=6)
    d.line([(502, 300), (494, 262)], fill=STEEL, width=3)
    d.line([(495, 268), (494, 258)], fill=STEEL_L, width=1)
    d.line([(496, 292), (505, 289)], fill=GOLD_D, width=4)
    d.line([(497, 291), (504, 289)], fill=GOLD, width=1)
    d.line([(505, 302), (500, 289)], fill=LEATHER_D, width=3)
    # fireflies near the path
    for _ in range(22):
        x, y = r.randrange(70, 620), r.randrange(250, 350)
        if 380 < x < 520 and 250 < y < 330:
            continue
        d.point((x, y), fill=(255, 238, 140, 255))
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            d.point((x + dx, y + dy), fill=(255, 230, 120, 90))

    # subtle film vignette
    vig = canvas(W, H)
    vd = ImageDraw.Draw(vig)
    for i in range(36):
        a = int((36 - i) * 2.2)
        vd.rectangle([i * 2, i * 2, W - 1 - i * 2, H - 1 - i * 2], outline=(8, 8, 16, a))
    img.alpha_composite(vig)
    return img


def generate_all_world() -> None:
    generate_tiles()
    generate_props()
    menu = make_menu_bg()
    save(menu, "menu/menu_bg.png")
    print("tiles, props and menu background: done")


if __name__ == "__main__":
    generate_all_world()
