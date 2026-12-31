"""Generates all character sprite sheets, item icons, UI icons and FX textures."""
from __future__ import annotations

import math
from PIL import Image, ImageDraw, ImageEnhance

from art_common import (
    ASSETS, CRIMSON, CRIMSON_D, CRIMSON_L, GOLD, GOLD_D, GOLD_L, INK, LEATHER, LEATHER_D,
    LEATHER_L, SKIN, STEEL, STEEL_D, STEEL_DD, STEEL_L, STEEL_M, WHITE, add_outline, canvas,
    clamp, ellipse, lerp, mirror, poly, rect, rng, save,
)

FRAME = 48
COL_IDLE, COL_WALK, COL_ATTACK, COL_HURT, COL_DEATH = 0, 4, 10, 14, 16
SHEET_COLS = 20

# Direction rows: S, SW, W, NW, N, NE, E, SE
DIRECTIONS = [
    ("front", False), ("front_diag", True), ("side", True), ("back_diag", True),
    ("back", False), ("back_diag", False), ("side", False), ("front_diag", False),
]


# ---------------------------------------------------------------------------
# KNIGHT
# ---------------------------------------------------------------------------
def _draw_sword(img: Image.Image, hand, tip, blade_w: int = 3, glow: bool = False) -> None:
    d = ImageDraw.Draw(img)
    hx, hy = hand
    tx, ty = tip
    dx, dy = tx - hx, ty - hy
    length = math.hypot(dx, dy) or 1
    ux, uy = dx / length, dy / length
    px_, py_ = -uy, ux

    # grip and pommel (behind hand)
    gx, gy = hx - ux * 5, hy - uy * 5
    d.line([(int(hx), int(hy)), (int(gx), int(gy))], fill=LEATHER_D, width=2)
    d.point((int(gx - ux * 2), int(gy - uy * 2)), fill=GOLD)
    d.point((int(gx - ux * 2 + 1), int(gy - uy * 2)), fill=GOLD)

    # cross guard
    g1 = (hx + px_ * 5, hy + py_ * 5)
    g2 = (hx - px_ * 5, hy - py_ * 5)
    d.line([(int(g1[0]), int(g1[1])), (int(g2[0]), int(g2[1]))], fill=GOLD_D, width=3)
    d.line([(int(g1[0]), int(g1[1])), (int(g2[0]), int(g2[1]))], fill=GOLD_L, width=1)

    # blade: dark base, steel middle, bright edge
    start = (hx + ux * 2, hy + uy * 2)
    d.line([(int(start[0]), int(start[1])), (int(tx), int(ty))], fill=STEEL_DD, width=blade_w + 2)
    d.line([(int(start[0]), int(start[1])), (int(tx), int(ty))], fill=STEEL_L if glow else STEEL, width=blade_w)
    ex = start[0] + px_ * 1.0
    ey = start[1] + py_ * 1.0
    d.line([(int(ex), int(ey)), (int(tx + px_), int(ty + py_))], fill=WHITE, width=1)


def _knight_upright(view: str, anim: str, idx: int, total: int, flip: bool) -> Image.Image:
    img = canvas(FRAME, FRAME)
    d = ImageDraw.Draw(img)

    if anim == "walk":
        phase = (idx / total) * math.tau
        bob = -int(round(abs(math.sin(phase)) * 1.6))
    elif anim == "idle":
        phase = (idx / total) * math.tau
        bob = [0, -1, 0, 0][idx % 4]
    elif anim == "attack":
        phase = 0.0
        bob = [0, -1, 1, 1][idx]
    elif anim == "hurt":
        phase = 0.0
        bob = 1
    else:
        phase = 0.0
        bob = 0

    by = bob
    sway = math.sin(phase * 1.0) * (1.8 if anim == "walk" else 0.6)
    is_walk = anim == "walk"
    is_attack = anim == "attack"
    swing = math.sin(phase) if is_walk else 0.0

    # --- cape behind body ------------------------------------------------
    if view in ("back", "back_diag"):
        cx_shift = 2 if view == "back_diag" else 0
        cape = [
            (16 + cx_shift, 19 + by), (31 + cx_shift, 19 + by),
            (35 + cx_shift + sway, 36), (31 + cx_shift, 41), (25 + cx_shift, 38),
            (19 + cx_shift, 41), (12 + cx_shift + sway, 36),
        ]
        poly(d, cape, CRIMSON_D)
        inner = [
            (17 + cx_shift, 20 + by), (30 + cx_shift, 20 + by),
            (33 + cx_shift + sway, 35), (30 + cx_shift, 39), (25 + cx_shift, 36),
            (20 + cx_shift, 39), (14 + cx_shift + sway, 35),
        ]
        poly(d, inner, CRIMSON)
        d.line([(20 + cx_shift, 22 + by), (18 + cx_shift, 38)], fill=CRIMSON_D)
        d.line([(25 + cx_shift, 22 + by), (25 + cx_shift, 36)], fill=CRIMSON_D)
        d.line([(30 + cx_shift, 22 + by), (31 + cx_shift, 38)], fill=CRIMSON_D)
        d.line([(14 + cx_shift + sway, 36), (19 + cx_shift, 40)], fill=GOLD_D)
        d.line([(19 + cx_shift, 40), (25 + cx_shift, 37)], fill=GOLD)
        d.line([(25 + cx_shift, 37), (31 + cx_shift, 40)], fill=GOLD)
        d.line([(31 + cx_shift, 40), (34 + cx_shift + sway, 36)], fill=GOLD_D)
    elif view == "side":
        cape = [(21, 19 + by), (15 + sway, 27), (10 + sway, 37), (16, 36), (22, 31)]
        poly(d, cape, CRIMSON_D)
        poly(d, [(21, 20 + by), (17 + sway, 27), (13 + sway, 35), (17, 33), (22, 29)], CRIMSON)
        d.line([(17 + sway, 27), (16, 34)], fill=CRIMSON_L)
    else:
        # edges of the cape peeking out behind the shoulders
        poly(d, [(15, 20 + by), (12 + sway, 31), (15, 35), (18, 25 + by)], CRIMSON_D)
        poly(d, [(32, 20 + by), (35 + sway, 31), (32, 35), (29, 25 + by)], CRIMSON_D)

    # --- legs ------------------------------------------------------------
    def leg(x: int, top: int, lift: int, forward: int = 0, back_leg: bool = False) -> None:
        x += forward
        bottom = 42 - lift
        col = STEEL_D if back_leg else STEEL
        rect(d, (x, top, x + 4, bottom - 4), col)
        d.line([(x, top + 1), (x, bottom - 5)], fill=STEEL_L if not back_leg else STEEL_M)
        rect(d, (x - 1, bottom - 4, x + 5, bottom), LEATHER_D)
        rect(d, (x, bottom - 4, x + 4, bottom - 2), LEATHER)
        d.point((x + 4, bottom - 1), fill=STEEL_L)
        d.point((x + 3, bottom - 1), fill=STEEL_L)

    if view in ("front", "back", "back_diag"):
        lift_l = max(0.0, swing) * 2.2 if is_walk else (2 if (is_attack and idx in (1, 2)) else 0)
        lift_r = max(0.0, -swing) * 2.2 if is_walk else 0
        leg(18, 32 + by // 2, int(round(lift_l)))
        leg(25, 32 + by // 2, int(round(lift_r)))
    elif view == "front_diag":
        off = swing * 2.5 if is_walk else (2 if (is_attack and idx in (1, 2)) else 0)
        leg(18, 32 + by // 2, int(max(0.0, -swing) * 2), int(-off), back_leg=True)
        leg(25, 32 + by // 2, int(max(0.0, swing) * 2), int(off))
    else:  # side
        off = swing * 3.0 if is_walk else (2 if (is_attack and idx in (1, 2)) else 0)
        leg(20, 33 + by // 2, int(max(0.0, -swing) * 2.5), int(-off), back_leg=True)
        leg(24, 33 + by // 2, int(max(0.0, swing) * 2.5), int(off))

    # --- torso / armour --------------------------------------------------
    if view == "side":
        ellipse(d, (15, 17 + by, 31, 35 + by), STEEL_DD)
        ellipse(d, (17, 19 + by, 30, 34 + by), STEEL)
        rect(d, (18, 21 + by, 21, 30 + by), STEEL_L)
        d.line([(19, 24 + by), (22, 24 + by)], fill=WHITE)
        # tabard strip at the front
        poly(d, [(27, 20 + by), (31, 22 + by), (31, 33 + by), (27, 36 + by)], CRIMSON)
        d.line([(31, 22 + by), (31, 33 + by)], fill=GOLD)
        d.line([(27, 21 + by), (27, 35 + by)], fill=CRIMSON_D)
        rect(d, (17, 31 + by, 31, 33 + by), LEATHER_D)
        rect(d, (27, 31 + by, 29, 33 + by), GOLD)
    else:
        ellipse(d, (15, 17 + by, 33, 35 + by), STEEL_DD)
        ellipse(d, (17, 19 + by, 31, 34 + by), STEEL)
        rect(d, (18, 21 + by, 21, 30 + by), STEEL_L)
        d.line([(18, 22 + by), (18, 29 + by)], fill=WHITE)
        d.line([(29, 23 + by), (29, 32 + by)], fill=STEEL_D)
        rect(d, (17, 31 + by, 31, 33 + by), LEATHER_D)
        rect(d, (22, 31 + by, 26, 33 + by), GOLD_D)
        rect(d, (23, 31 + by, 25, 32 + by), GOLD_L)
        if view != "back":
            shift = 1 if view == "front_diag" else 0
            tab = [(21 + shift, 20 + by), (27 + shift, 20 + by), (28 + shift, 34 + by),
                   (24 + shift, 37 + by), (20 + shift, 34 + by)]
            poly(d, tab, CRIMSON_D)
            poly(d, [(22 + shift, 21 + by), (26 + shift, 21 + by), (27 + shift, 33 + by),
                     (24 + shift, 35 + by), (21 + shift, 33 + by)], CRIMSON)
            d.line([(22 + shift, 22 + by), (21 + shift, 33 + by)], fill=CRIMSON_L)
            d.line([(26 + shift, 21 + by), (27 + shift, 33 + by)], fill=GOLD)
            # gold sun emblem
            ex, ey = 24 + shift, 26 + by
            d.polygon([(ex, ey - 3), (ex + 3, ey), (ex, ey + 3), (ex - 3, ey)], fill=GOLD)
            d.point((ex, ey), fill=GOLD_L)
            d.point((ex - 1, ey), fill=GOLD_L)

    # --- pauldrons and arms ---------------------------------------------
    if view == "side":
        ellipse(d, (14, 18 + by, 22 + by * 0 + 21, 26 + by), STEEL_DD)
        ellipse(d, (15, 19 + by, 21, 25 + by), STEEL_L)
        ellipse(d, (22, 18 + by, 31, 26 + by), STEEL_DD)
        ellipse(d, (23, 19 + by, 30, 25 + by), STEEL)
        d.line([(25, 21 + by), (28, 21 + by)], fill=STEEL_L)
    elif view == "front_diag":
        ellipse(d, (13, 18 + by, 21, 26 + by), STEEL_DD)
        ellipse(d, (14, 19 + by, 20, 25 + by), STEEL)
        ellipse(d, (27, 18 + by, 36, 27 + by), STEEL_DD)
        ellipse(d, (28, 19 + by, 35, 26 + by), STEEL)
        d.line([(29, 21 + by), (33, 21 + by)], fill=STEEL_L)
        ellipse(d, (30, 21 + by, 36, 24 + by), GOLD_D)
    else:
        ellipse(d, (12, 18 + by, 21, 26 + by), STEEL_DD)
        ellipse(d, (13, 19 + by, 20, 25 + by), STEEL)
        d.line([(14, 20 + by), (18, 20 + by)], fill=STEEL_L)
        ellipse(d, (27, 18 + by, 36, 26 + by), STEEL_DD)
        ellipse(d, (28, 19 + by, 35, 25 + by), STEEL)
        d.line([(29, 20 + by), (33, 20 + by)], fill=STEEL_L)
        ellipse(d, (31, 21 + by, 37, 24 + by), GOLD_D)

    # --- shield ----------------------------------------------------------
    def shield(sx: int, sy: int) -> None:
        pts = [(sx, sy), (sx + 8, sy), (sx + 8, sy + 9), (sx + 4, sy + 14), (sx, sy + 9)]
        poly(d, pts, STEEL_DD)
        inner = [(sx + 1, sy + 1), (sx + 7, sy + 1), (sx + 7, sy + 8), (sx + 4, sy + 12), (sx + 1, sy + 8)]
        poly(d, inner, CRIMSON)
        poly(d, [(sx + 1, sy + 1), (sx + 7, sy + 1), (sx + 7, sy + 3), (sx + 1, sy + 3)], fill=CRIMSON_D)
        d.line([(sx + 4, sy + 3), (sx + 4, sy + 10)], fill=GOLD)
        d.line([(sx + 2, sy + 6), (sx + 6, sy + 6)], fill=GOLD)
        d.point((sx + 4, sy + 6), fill=GOLD_L)
        d.line([(sx + 1, sy + 1), (sx + 1, sy + 7)], fill=STEEL_L)
        d.point((sx + 4, sy + 1), fill=GOLD_L)

    if view in ("front", "back"):
        shield(8, 21 + by)
    elif view == "side":
        shield(30, 21 + by)
    elif view == "front_diag":
        shield(30, 21 + by)
    else:  # back_diag
        shield(32, 21 + by)

    # --- helmet ----------------------------------------------------------
    if view == "front":
        ellipse(d, (17, 6 + by, 31, 21 + by), STEEL_DD)
        ellipse(d, (18, 7 + by, 30, 19 + by), STEEL)
        ellipse(d, (20, 8 + by, 25, 12 + by), STEEL_L)
        d.point((21, 8 + by), fill=WHITE)
        d.point((22, 8 + by), fill=WHITE)
        rect(d, (19, 11 + by, 29, 12 + by), GOLD_D)
        rect(d, (20, 13 + by, 28, 15 + by), (24, 18, 30, 255))
        d.point((22, 13 + by), fill=GOLD_L)
        d.point((24, 13 + by), fill=GOLD_L)
        d.point((26, 13 + by), fill=GOLD_L)
        rect(d, (20, 16 + by, 28, 17 + by), GOLD_D)
        d.line([(24, 17 + by), (24, 20 + by)], fill=STEEL_L)
        d.line([(21, 18 + by), (21, 19 + by)], fill=STEEL_D)
        d.line([(27, 18 + by), (27, 19 + by)], fill=STEEL_D)
    elif view == "front_diag":
        ellipse(d, (18, 6 + by, 32, 21 + by), STEEL_DD)
        ellipse(d, (19, 7 + by, 31, 19 + by), STEEL)
        ellipse(d, (21, 8 + by, 25, 12 + by), STEEL_L)
        rect(d, (20, 11 + by, 31, 12 + by), GOLD_D)
        rect(d, (23, 13 + by, 31, 15 + by), (24, 18, 30, 255))
        d.point((25, 13 + by), fill=GOLD_L)
        d.point((27, 13 + by), fill=GOLD_L)
        d.point((29, 13 + by), fill=GOLD_L)
        rect(d, (22, 16 + by, 31, 17 + by), GOLD_D)
        d.line([(25, 17 + by), (25, 20 + by)], fill=STEEL_L)
    elif view == "side":
        ellipse(d, (18, 6 + by, 32, 21 + by), STEEL_DD)
        ellipse(d, (19, 7 + by, 31, 19 + by), STEEL)
        ellipse(d, (21, 8 + by, 26, 12 + by), STEEL_L)
        d.point((22, 8 + by), fill=WHITE)
        # protruding visor
        poly(d, [(29, 11 + by), (35, 13 + by), (35, 17 + by), (29, 18 + by)], STEEL_DD)
        poly(d, [(30, 12 + by), (34, 13 + by), (34, 14 + by), (30, 14 + by)], GOLD_D)
        d.line([(31, 15 + by), (34, 15 + by)], fill=(24, 18, 30, 255))
        d.point((33, 15 + by), fill=GOLD_L)
        poly(d, [(29, 17 + by), (34, 17 + by), (32, 19 + by), (29, 20 + by)], STEEL_D)
        d.line([(29, 12 + by), (29, 19 + by)], fill=GOLD)
        d.line([(24, 19 + by), (24, 21 + by)], fill=STEEL_L)
    elif view == "back":
        ellipse(d, (17, 6 + by, 31, 21 + by), STEEL_DD)
        ellipse(d, (18, 7 + by, 30, 19 + by), STEEL_M)
        ellipse(d, (20, 8 + by, 25, 12 + by), STEEL)
        d.line([(24, 8 + by), (24, 19 + by)], fill=STEEL_L)
        d.line([(21, 10 + by), (21, 17 + by)], fill=STEEL_D)
        d.line([(27, 10 + by), (27, 17 + by)], fill=STEEL_D)
        rect(d, (19, 16 + by, 29, 17 + by), GOLD_D)
        d.line([(24, 19 + by), (24, 21 + by)], fill=STEEL_L)
    else:  # back_diag
        ellipse(d, (18, 6 + by, 32, 21 + by), STEEL_DD)
        ellipse(d, (19, 7 + by, 31, 19 + by), STEEL_M)
        ellipse(d, (21, 8 + by, 26, 12 + by), STEEL)
        d.line([(26, 8 + by), (27, 19 + by)], fill=STEEL_L)
        d.line([(22, 10 + by), (22, 17 + by)], fill=STEEL_D)
        poly(d, [(30, 11 + by), (34, 13 + by), (34, 16 + by), (30, 17 + by)], STEEL_DD)
        d.line([(31, 13 + by), (33, 14 + by)], fill=GOLD_D)
        d.line([(31, 15 + by), (33, 15 + by)], fill=(24, 18, 30, 255))
        rect(d, (20, 16 + by, 31, 17 + by), GOLD_D)
        d.line([(26, 19 + by), (26, 21 + by)], fill=STEEL_L)

    # plume -- flowing feather crest
    trail = 2.5 if view in ("side", "back_diag", "front_diag") else 0
    pl = [
        (20, 5 + by, 24, 8 + by),
        (17 - trail * 0.4 + sway, 4 + by, 22 - trail * 0.4 + sway, 7 + by),
        (14 - trail * 0.8 + sway, 6 + by, 19 - trail * 0.8 + sway, 9 + by),
        (11 - trail + sway, 9 + by, 16 - trail + sway, 11 + by),
    ]
    for i, box in enumerate(pl):
        ellipse(d, (box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1), CRIMSON_D)
    for i, box in enumerate(pl):
        ellipse(d, box, CRIMSON_L if i < 2 else CRIMSON)
    d.point((int(19 - trail * 0.4 + sway), int(5 + by)), fill=(255, 160, 140, 255))

    # --- sword arm and sword --------------------------------------------
    if is_attack:
        if view in ("side", "front_diag"):
            hands = [(20, 25), (27, 22), (35, 27), (35, 30)]
            tips = [(8, 10), (32, 5), (46, 26), (44, 40)]
        else:
            hands = [(32, 25), (36, 23), (35, 29), (34, 30)]
            tips = [(40, 8), (46, 18), (44, 38), (39, 44)]
        hand = (hands[idx][0], hands[idx][1] + by)
        tip = (tips[idx][0], tips[idx][1] + (by if idx != 3 else 0))
    else:
        if view in ("side",):
            hand, tip = (18, 28 + by), (11 - sway, 15 + by)
        elif view == "front_diag":
            hand, tip = (17, 29 + by), (10 - sway, 16 + by)
        elif view == "back_diag":
            hand, tip = (35, 29 + by), (40, 43)
        else:
            hand, tip = (35, 29 + by), (40, 43)
    # arm connecting shoulder to hand
    shoulder = (30 if view in ("side",) else 29, 22 + by)
    d.line([shoulder, (int(hand[0]), int(hand[1]))], fill=STEEL_DD, width=5)
    d.line([shoulder, (int(hand[0]), int(hand[1]))], fill=STEEL_M, width=3)
    d.line([(shoulder[0] - 1, shoulder[1]), (shoulder[0] + 1, shoulder[1])], fill=STEEL_L)
    # gauntlet
    ellipse(d, (hand[0] - 3, hand[1] - 3, hand[0] + 3, hand[1] + 3), STEEL_DD)
    ellipse(d, (hand[0] - 2, hand[1] - 2, hand[0] + 2, hand[1] + 2), STEEL)
    d.line([(hand[0] - 1, hand[1] - 1), (hand[0] + 1, hand[1] - 1)], fill=GOLD)
    _draw_sword(img, hand, tip, blade_w=3, glow=is_attack and idx in (1, 2))

    # hurt expression: small red slash accents
    if anim == "hurt":
        if idx == 1:
            d.line([(15, 12 + by), (12, 15 + by)], fill=CRIMSON_L)
            d.line([(33, 20 + by), (36, 22 + by)], fill=CRIMSON_L)
        else:
            d.line([(14, 15 + by), (12, 18 + by)], fill=CRIMSON_L)

    img = add_outline(img, INK)
    if flip:
        img = mirror(img)
    return img


def _collapse(base: Image.Image, angle: float, fall_left: bool) -> Image.Image:
    if fall_left:
        base = mirror(base)
    big = canvas(180, 180)
    big.alpha_composite(base, (90 - 24, 140 - 42))
    rotated = big.rotate(-angle, resample=Image.NEAREST, center=(90, 140))
    k = clamp(angle / 88.0, 0.0, 1.0)
    tx = 24 - 15 * k
    ty = 42 - 2 * k
    out = canvas(FRAME, FRAME)
    crop = rotated.crop((90 - int(round(tx)), 140 - int(round(ty)), 90 - int(round(tx)) + FRAME, 140 - int(round(ty)) + FRAME))
    out.alpha_composite(crop)
    if fall_left:
        out = mirror(out)
    return out


def _knight_frame(view: str, flip: bool, anim: str, idx: int) -> Image.Image:
    if anim == "death":
        base = _knight_upright(view, "idle", 0, 4, False)
        base = add_outline(base, INK)
        angle = [24, 50, 74, 88][idx]
        return _collapse(base, angle, flip)
    total = {"idle": 4, "walk": 6, "attack": 4, "hurt": 2, "sprint": 6}[anim]
    return _knight_upright(view, anim, idx, total, flip)


def generate_knight() -> None:
    sheet = canvas(SHEET_COLS * FRAME, 8 * FRAME)
    for row, (view, flip) in enumerate(DIRECTIONS):
        for col in range(SHEET_COLS):
            if col < COL_WALK:
                anim, idx = "idle", col - COL_IDLE
            elif col < COL_ATTACK:
                anim, idx = "walk", col - COL_WALK
            elif col < COL_HURT:
                anim, idx = "attack", col - COL_ATTACK
            elif col < COL_DEATH:
                anim, idx = "hurt", col - COL_HURT
            else:
                anim, idx = "death", col - COL_DEATH
            fr = _knight_frame(view, flip, anim, idx)
            sheet.alpha_composite(fr, (col * FRAME, row * FRAME))
    save(sheet, "sprites/knight.png")


# ---------------------------------------------------------------------------
# ENEMIES (single row, 20 frames of 48x48, facing right)
# ---------------------------------------------------------------------------
SLIME_D = (22, 74, 48, 255)
SLIME_M = (58, 154, 76, 255)
SLIME_L = (120, 214, 104, 255)
SLIME_XL = (206, 248, 168, 255)


def _slime_shadow(d: ImageDraw.ImageDraw, w: int = 26, a: int = 70) -> None:
    d.ellipse([24 - w // 2, 41, 24 + w // 2, 46], fill=(8, 10, 14, a))


def _slime_body(img, box, eyes: str = "normal", mouth: str = "smile", highlight: bool = True):
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = [int(v) for v in box]
    ellipse(d, (x0 - 2, y0 - 2, x1 + 2, y1 + 2), SLIME_D)
    ellipse(d, (x0, y0, x1, y1), SLIME_M)
    ellipse(d, (x0 + 2, y1 - 10, x1 - 2, y1 - 1), SLIME_D)
    if highlight:
        ellipse(d, (x0 + 4, y0 + 3, x0 + 11, y0 + 8), SLIME_L)
        ellipse(d, (x0 + 5, y0 + 4, x0 + 8, y0 + 6), SLIME_XL)
        d.point((x1 - 7, y0 + 7), fill=SLIME_L)
    cx = (x0 + x1) // 2
    ey = y0 + (y1 - y0) // 2 + 1
    if eyes == "normal":
        for ex in (cx - 6, cx + 3):
            rect(d, (ex, ey, ex + 3, ey + 4), INK)
            d.point((ex + 1, ey + 1), fill=WHITE)
    elif eyes == "angry":
        for ex in (cx - 6, cx + 3):
            rect(d, (ex, ey, ex + 3, ey + 4), INK)
            d.point((ex + 1, ey + 1), fill=GOLD_L)
        d.line([(cx - 7, ey - 2), (cx - 2, ey)], fill=SLIME_D)
        d.line([(cx + 2, ey), (cx + 7, ey - 2)], fill=SLIME_D)
    elif eyes == "x":
        for ex in (cx - 6, cx + 3):
            d.line([(ex, ey), (ex + 3, ey + 3)], fill=INK)
            d.line([(ex + 3, ey), (ex, ey + 3)], fill=INK)
    if mouth == "smile":
        d.arc([cx - 4, ey + 2, cx + 4, ey + 8], 20, 160, fill=INK, width=1)
    elif mouth == "open":
        ellipse(d, (cx - 5, ey + 3, cx + 5, ey + 10), INK)
        ellipse(d, (cx - 3, ey + 6, cx + 3, ey + 9), CRIMSON)
    elif mouth == "flat":
        d.line([(cx - 3, ey + 5), (cx + 3, ey + 5)], fill=INK)


def _slime_frame(anim: str, idx: int) -> Image.Image:
    img = canvas(FRAME, FRAME)
    d = ImageDraw.Draw(img)
    _slime_shadow(d)
    if anim == "idle":
        bob = [0, -1, 0, 1][idx]
        sq = [0, 1, 0, -1][idx]
        _slime_body(img, (10 + sq, 24 + bob, 38 - sq, 44 + bob))
    elif anim == "move":
        p = idx / 6.0 * math.tau
        hop = abs(math.sin(p))
        yoff = -hop * 9
        sq = int(round((1 - hop) * 2.5))
        _slime_body(img, (10 + sq, 24 + yoff, 38 - sq, 44 + yoff))
        d.ellipse([14, 42, 34, 45], fill=(8, 10, 14, 46))
    elif anim == "attack":
        if idx == 0:
            _slime_body(img, (8, 28, 40, 44), eyes="angry")
        elif idx == 1:
            _slime_body(img, (10, 14, 38, 38), eyes="angry", mouth="open")
            d.ellipse([15, 41, 33, 45], fill=(8, 10, 14, 46))
        elif idx == 2:
            _slime_body(img, (7, 28, 41, 45), eyes="angry", mouth="open")
            d.line([(9, 23), (4, 20)], fill=SLIME_L)
            d.line([(39, 23), (44, 20)], fill=SLIME_L)
        else:
            _slime_body(img, (10, 26, 38, 44), eyes="angry", mouth="flat")
    elif anim == "hurt":
        off = [-2, 2][idx]
        _slime_body(img, (8 + off, 28, 40 + off, 44), eyes="x", mouth="flat", highlight=False)
        d.line([(18, 31), (21, 33)], fill=WHITE)
        d.line([(29, 32), (32, 30)], fill=WHITE)
    else:  # death
        w = [12, 16, 20, 24][idx]
        h = [8, 6, 4, 2][idx]
        alpha = [255, 230, 190, 140][idx]
        layer = canvas(FRAME, FRAME)
        ld = ImageDraw.Draw(layer)
        ellipse(ld, (24 - w, 44 - h, 24 + w, 45), (SLIME_D[0], SLIME_D[1], SLIME_D[2], 255))
        ellipse(ld, (24 - w + 2, 44 - h, 24 + w - 2, 44), SLIME_M)
        ellipse(ld, (24 - w + 4, 44 - max(2, h - 1), 24 - w + 8, 44), SLIME_L)
        if idx < 2:
            ld.line([(16, 36), (18, 38)], fill=INK)
            ld.line([(18, 36), (16, 38)], fill=INK)
            ld.line([(29, 37), (31, 39)], fill=INK)
            ld.line([(31, 37), (29, 39)], fill=INK)
        if alpha < 255:
            layer.putalpha(layer.getchannel("A").point(lambda v: int(v * alpha / 255)))
        img.alpha_composite(layer)
    return img


WOLF_D = (42, 42, 56, 255)
WOLF_M = (80, 82, 100, 255)
WOLF_L = (120, 122, 138, 255)
WOLF_BELLY = (164, 152, 136, 255)
WOLF_EYE = (238, 92, 58, 255)


def _wolf_frame(anim: str, idx: int) -> Image.Image:
    img = canvas(FRAME, FRAME)
    d = ImageDraw.Draw(img)
    # ground shadow
    d.ellipse([8, 41, 42, 46], fill=(8, 10, 14, 70))
    body_dy = 0
    stretch = 0
    mouth_open = False
    eyes = "normal"
    dx = 0
    tail_sway = 0
    leg_shift = 0.0
    if anim == "idle":
        body_dy = [0, 0, 1, 0][idx]
        tail_sway = [-2, 0, 2, 0][idx]
        leg_shift = 0
    elif anim == "move":
        p = idx / 6.0 * math.tau
        body_dy = -int(round(abs(math.sin(p)) * 1.5))
        leg_shift = math.sin(p) * 3.5
        tail_sway = int(math.sin(p) * 2)
    elif anim == "attack":
        tail_sway = -2
        leg_shift = 0
        if idx == 0:
            body_dy = 2; dx = -1; eyes = "angry"; stretch = -2
        elif idx == 1:
            body_dy = -3; dx = 2; eyes = "angry"; mouth_open = True; stretch = 2
        elif idx == 2:
            body_dy = -1; dx = 3; eyes = "angry"; mouth_open = True; stretch = 3
        else:
            body_dy = 1; dx = 1; eyes = "normal"
    elif anim == "hurt":
        dx = [-2, -1][idx]; body_dy = 1; eyes = "x"; mouth_open = True
    elif anim == "death":
        if idx == 0:
            dx = -2; body_dy = 3; eyes = "x"
        elif idx == 1:
            dx = -2; body_dy = 6; eyes = "x"
        elif idx == 2:
            dx = -2; body_dy = 10; eyes = "closed"
        else:
            dx = -2; body_dy = 12; eyes = "closed"; mouth_open = False

    by = body_dy
    cx_shift = dx - 3  # shift body slightly left to leave room for the head/lunge
    # tail
    tail_pts = [(10 + cx_shift, 28 + by), (5 + cx_shift, 24 + by + tail_sway), (2 + cx_shift, 27 + by + tail_sway)]
    if anim == "move" or anim == "death":
        tail_pts = [(10 + cx_shift, 29 + by), (4 + cx_shift, 28 + by + tail_sway // 2), (1 + cx_shift, 30 + by)]
    d.line(tail_pts, fill=WOLF_D, width=5)
    d.line([(tail_pts[0][0], tail_pts[0][1] - 1), (tail_pts[1][0], tail_pts[1][1] - 1)], fill=WOLF_M, width=2)

    # legs (back pair then front pair)
    def leg(x: float, top_y: float, shift: float, front: bool) -> None:
        fx = x + shift
        d.line([(int(x), int(top_y)), (int(fx), int(42 + min(0, by)))], fill=WOLF_D, width=4)
        d.line([(int(x), int(top_y + 1)), (int(fx), int(41 + min(0, by)))], fill=WOLF_M, width=2)
        d.rectangle([int(fx) - 2, int(42 + min(0, by)), int(fx) + 2, int(44 + min(0, by))], fill=WOLF_D)
        if front:
            d.point((int(fx) + 2, int(43 + min(0, by))), fill=WOLF_L)

    if anim == "death":
        leg_shift = 0
    leg(14 + cx_shift, 33 + by, leg_shift, False)
    leg(18 + cx_shift, 33 + by, -leg_shift, False)
    leg(29 + cx_shift, 32 + by, -leg_shift, True)
    leg(33 + cx_shift, 32 + by, leg_shift, True)

    # body
    bx0 = 10 + cx_shift - max(0, stretch)
    bx1 = 36 + cx_shift + max(0, stretch)
    ellipse(d, (bx0 - 1, 23 + by, bx1 + 1, 39 + by), WOLF_D)
    ellipse(d, (bx0, 24 + by, bx1, 38 + by), WOLF_M)
    ellipse(d, (bx0 + 4, 24 + by, bx1 - 3, 30 + by), WOLF_L)
    # fur tufts along the back
    for tx in range(bx0 + 5, bx1 - 3, 5):
        d.polygon([(tx, 25 + by), (tx + 2, 21 + by), (tx + 4, 25 + by)], fill=WOLF_D)
        d.point((tx + 2, 24 + by), fill=WOLF_L)
    # belly
    ellipse(d, (bx0 + 6, 32 + by, bx1 - 2, 38 + by), WOLF_BELLY)
    d.arc([bx0 + 8, 29 + by, bx1 - 3, 38 + by], 20, 160, fill=WOLF_L, width=1)

    # head
    hx = 33 + cx_shift + (1 if anim in ("move", "attack") else 0)
    hy = 22 + by + (2 if anim == "death" else 0)
    # ears
    poly(d, [(hx - 1, hy + 2), (hx + 1, hy - 6), (hx + 5, hy + 1)], WOLF_D)
    poly(d, [(hx + 4, hy + 1), (hx + 8, hy - 5), (hx + 10, hy + 3)], WOLF_D)
    poly(d, [(hx + 1, hy - 1), (hx + 2, hy - 4), (hx + 4, hy + 1)], WOLF_L)
    poly(d, [(hx + 6, hy + 1), (hx + 8, hy - 3), (hx + 9, hy + 2)], WOLF_L)
    # skull + cheek ruff
    ellipse(d, (hx - 3, hy, hx + 12, hy + 12), WOLF_D)
    ellipse(d, (hx - 2, hy + 1, hx + 10, hy + 11), WOLF_M)
    poly(d, [(hx - 2, hy + 7), (hx - 5, hy + 10), (hx + 1, hy + 10), (hx + 3, hy + 8)], WOLF_L)
    # snout
    if mouth_open:
        poly(d, [(hx + 8, hy + 5), (hx + 16, hy + 4), (hx + 15, hy + 7), (hx + 9, hy + 8)], WOLF_L)
        poly(d, [(hx + 8, hy + 8), (hx + 15, hy + 8), (hx + 13, hy + 12), (hx + 7, hy + 10)], WOLF_D)
        d.polygon([(hx + 10, hy + 7), (hx + 11, hy + 5), (hx + 12, hy + 7)], fill=WHITE)
        d.polygon([(hx + 13, hy + 7), (hx + 14, hy + 5), (hx + 14, hy + 7)], fill=WHITE)
        d.polygon([(hx + 9, hy + 9), (hx + 10, hy + 11), (hx + 11, hy + 9)], fill=WHITE)
        d.polygon([(hx + 12, hy + 9), (hx + 13, hy + 11), (hx + 14, hy + 8)], fill=WHITE)
        d.ellipse([hx + 10, hy + 7, hx + 14, hy + 10], fill=CRIMSON_D)
    else:
        poly(d, [(hx + 8, hy + 5), (hx + 16, hy + 6), (hx + 15, hy + 9), (hx + 9, hy + 9)], WOLF_L)
        rect(d, (hx + 14, hy + 5, hx + 16, hy + 8), WOLF_D)
        d.point((hx + 13, hy + 6), fill=WOLF_D)
        d.line([(hx + 9, hy + 9), (hx + 13, hy + 9)], fill=WOLF_D)
    # nose
    rect(d, (hx + 15, hy + 5, hx + 17, hy + 7), INK)
    # eye
    if eyes == "normal":
        rect(d, (hx + 5, hy + 4, hx + 7, hy + 5), WOLF_EYE)
        d.point((hx + 5, hy + 4), fill=INK)
    elif eyes == "angry":
        d.line([(hx + 3, hy + 2), (hx + 8, hy + 4)], fill=WOLF_D)
        rect(d, (hx + 5, hy + 4, hx + 8, hy + 5), WOLF_EYE)
        d.point((hx + 5, hy + 4), fill=INK)
    elif eyes == "x":
        d.line([(hx + 4, hy + 3), (hx + 8, hy + 6)], fill=INK)
        d.line([(hx + 8, hy + 3), (hx + 4, hy + 6)], fill=INK)
    else:
        d.line([(hx + 4, hy + 5), (hx + 8, hy + 5)], fill=INK)

    # collar / shoulder fur
    d.line([(hx - 2, hy + 8), (hx + 1, hy + 12)], fill=WOLF_D)
    d.line([(hx + 1, hy + 8), (hx + 3, hy + 12)], fill=WOLF_L)

    if anim == "hurt":
        d.line([(16, 25 + by), (20, 30 + by)], fill=CRIMSON_L)
        d.line([(24, 24 + by), (27, 28 + by)], fill=WHITE)
    if idx >= 2 and anim == "death":
        alpha = [255, 255, 220, 170][idx]
        if alpha < 255:
            img.putalpha(img.getchannel("A").point(lambda v: int(v * alpha / 255)))
    return add_outline(img, INK)


BAT_D = (36, 28, 64, 255)
BAT_M = (76, 58, 118, 255)
BAT_L = (128, 96, 178, 255)
BAT_WING = (92, 66, 136, 255)
BAT_MEM = (62, 46, 100, 255)
BAT_EYE = (255, 186, 74, 255)


def _bat_frame(anim: str, idx: int) -> Image.Image:
    img = canvas(FRAME, FRAME)
    d = ImageDraw.Draw(img)
    # shadow far below
    d.ellipse([18, 43, 32, 46], fill=(8, 10, 14, 46))
    cx, cy = 24, 26
    flap = 0.0
    dx, dy = 0, 0
    mouth = "fangs"
    eyes = "normal"
    if anim == "idle":
        flap = math.sin(idx / 4.0 * math.tau)
        dy = [0, -1, 0, 1][idx]
    elif anim == "move":
        flap = math.sin(idx / 6.0 * math.tau * 1.5)
        dy = -int(round(abs(math.sin(idx / 6.0 * math.tau)) * 2.5))
        dx = [0, 1, 1, 0, -1, -1][idx]
    elif anim == "attack":
        if idx == 0:
            flap = 1.0; dy = -4; dx = -2; eyes = "angry"; mouth = "closed"
        elif idx == 1:
            flap = -0.5; dy = 2; dx = 2; eyes = "angry"; mouth = "open"
        elif idx == 2:
            flap = -1.0; dy = 5; dx = 3; eyes = "angry"; mouth = "open"
        else:
            flap = 0.2; dy = 0; dx = 1
    elif anim == "hurt":
        flap = -0.8; dy = 2; dx = [-2, -1][idx]; eyes = "x"; mouth = "open"
    elif anim == "death":
        flap = [-0.4, 0.6, -0.9, -1.0][idx]
        dy = [2, 6, 11, 15][idx]; dx = [-1, 0, 1, 2][idx]
        eyes = "x"; mouth = "open" if idx < 2 else "closed"

    # wing geometry: left/right symmetric about cx
    tip_y = cy - 4 - int(round(flap * 11)) + dy
    top_y = cy - 4 + dy
    mid_y = cy + 2 + dy
    low_y = cy + 8 + dy + int(round(flap * 3))
    for side in (-1, 1):
        root = (cx + side * 3, top_y + 2)
        tip = (cx + side * 21, tip_y)
        elbow = (cx + side * 12, top_y - 4 + int(round(flap * 2)))
        wing_pts = [root, elbow, tip, (cx + side * 17, tip_y + 7), (cx + side * 13, low_y - 2),
                    (cx + side * 10, low_y + 2), (cx + side * 7, mid_y + 2), (cx + side * 4, low_y)]
        poly(d, wing_pts, BAT_D)
        inner = [(root[0] + side * 1, root[1] + 1), (elbow[0] - side * 1, elbow[1] + 2),
                 (tip[0] - side * 2, tip[1] + 2), (cx + side * 16, tip_y + 7),
                 (cx + side * 12, low_y - 2), (cx + side * 9, low_y + 1),
                 (cx + side * 6, mid_y + 2), (cx + side * 4, low_y - 2)]
        poly(d, inner, BAT_WING if flap > -0.2 else BAT_MEM)
        # membrane ribs
        d.line([(root[0], root[1]), (tip[0] - side * 2, tip[1] + 2)], fill=BAT_L)
        d.line([(elbow[0], elbow[1] - 1), (cx + side * 10, low_y - 1)], fill=BAT_D)
        d.line([(elbow[0], elbow[1] - 1), (cx + side * 16, tip_y + 5)], fill=BAT_D)
        d.line([(cx + side * 8, top_y + 1), (cx + side * 7, mid_y + 2)], fill=BAT_D)

    # body (fuzzy oval)
    bx, by = cx + dx, cy + dy
    for ox, oy in [(-4, 0), (4, 0), (-3, -3), (3, -3)]:
        d.polygon([(bx + ox * 2, by - 1), (bx + ox * 2 + 2, by - 5), (bx + ox * 2 + 4, by - 1)], fill=BAT_D)
    ellipse(d, (bx - 6, by - 7, bx + 6, by + 8), BAT_D)
    ellipse(d, (bx - 5, by - 6, bx + 5, by + 6), BAT_M)
    ellipse(d, (bx - 3, by - 4, bx + 1, by + 1), BAT_L)
    ellipse(d, (bx - 3, by + 2, bx + 3, by + 7), BAT_D)

    # ears
    poly(d, [(bx - 5, by - 4), (bx - 6, by - 12), (bx - 1, by - 6)], BAT_D)
    poly(d, [(bx + 1, by - 6), (bx + 6, by - 12), (bx + 5, by - 4)], BAT_D)
    poly(d, [(bx - 4, by - 5), (bx - 5, by - 10), (bx - 2, by - 6)], CRIMSON)
    poly(d, [(bx + 2, by - 6), (bx + 5, by - 10), (bx + 4, by - 5)], CRIMSON)

    # eyes
    if eyes == "normal":
        for ex in (bx - 3, bx + 1):
            rect(d, (ex, by - 4, ex + 2, by - 2), BAT_EYE)
            d.point((ex + 1, by - 3), fill=INK)
    elif eyes == "angry":
        for ex in (bx - 4, bx + 1):
            rect(d, (ex, by - 4, ex + 3, by - 2), BAT_EYE)
            d.point((ex + 1, by - 3), fill=INK)
        d.line([(bx - 5, by - 6), (bx - 1, by - 4)], fill=BAT_D)
        d.line([(bx + 1, by - 4), (bx + 5, by - 6)], fill=BAT_D)
    elif eyes == "x":
        for ex in (bx - 4, bx + 2):
            d.line([(ex, by - 5), (ex + 2, by - 3)], fill=BAT_EYE)
            d.line([(ex + 2, by - 5), (ex, by - 3)], fill=BAT_EYE)

    # mouth and fangs
    if mouth == "fangs":
        d.line([(bx - 2, by + 1), (bx + 2, by + 1)], fill=INK)
        d.point((bx - 1, by + 2), fill=WHITE)
        d.point((bx + 1, by + 2), fill=WHITE)
    elif mouth == "open":
        ellipse(d, (bx - 3, by, bx + 3, by + 6), INK)
        ellipse(d, (bx - 2, by + 3, bx + 2, by + 5), CRIMSON)
        d.point((bx - 2, by + 1), fill=WHITE)
        d.point((bx + 2, by + 1), fill=WHITE)
    else:
        d.line([(bx - 2, by + 2), (bx + 2, by + 2)], fill=INK)

    out = add_outline(img, INK)
    if anim == "death" and idx >= 2:
        alpha = [255, 255, 255, 190][idx]
        if alpha < 255:
            out.putalpha(out.getchannel("A").point(lambda v: int(v * alpha / 255)))
    return out


def _enemy_sheet(frame_fn, filename: str) -> None:
    sheet = canvas(SHEET_COLS * FRAME, FRAME)
    for col in range(SHEET_COLS):
        if col < COL_WALK:
            anim, idx = "idle", col - COL_IDLE
        elif col < COL_ATTACK:
            anim, idx = "move", col - COL_WALK
        elif col < COL_HURT:
            anim, idx = "attack", col - COL_ATTACK
        elif col < COL_DEATH:
            anim, idx = "hurt", col - COL_HURT
        else:
            anim, idx = "death", col - COL_DEATH
        sheet.alpha_composite(frame_fn(anim, idx), (col * FRAME, 0))
    save(sheet, f"sprites/{filename}")


# ---------------------------------------------------------------------------
# ITEM + UI ICONS, FX TEXTURES
# ---------------------------------------------------------------------------
ITEM_ICONS = ["potion_health", "potion_stamina", "herb", "iron_ore", "slime_gel", "wolf_pelt", "bat_wing", "crystal_shard", "ancient_relic"]
ITEM_FRAME = 24


def _icon_potion(img, d, liquid, liquid_l, label):
    rect(d, (8, 3, 15, 5), LEATHER_D)
    rect(d, (9, 1, 14, 2), GOLD)
    rect(d, (9, 5, 14, 8), (200, 220, 230, 190))
    ellipse(d, (5, 7, 18, 21), (196, 214, 224, 255), outline=INK, width=1)
    ellipse(d, (7, 11, 16, 19), liquid)
    ellipse(d, (8, 13, 11, 16), liquid_l)
    d.line([(8, 10), (11, 9)], fill=WHITE)
    if label == "H":
        d.line([(10, 13), (13, 13)], fill=WHITE)
        d.line([(11, 12), (12, 12)], fill=WHITE)
        d.point((11, 14), fill=WHITE); d.point((12, 14), fill=WHITE)
    else:
        d.line([(10, 13), (11, 11), (12, 13), (13, 13)], fill=WHITE)


def _make_items_icon(idx: int) -> Image.Image:
    img = canvas(24, 24)
    d = ImageDraw.Draw(img)
    name = ITEM_ICONS[idx]
    if name == "potion_health":
        _icon_potion(img, d, (204, 56, 64, 255), (255, 132, 120, 255), "H")
    elif name == "potion_stamina":
        _icon_potion(img, d, (232, 178, 58, 255), (255, 232, 140, 255), "S")
    elif name == "herb":
        d.line([(12, 21), (12, 10)], fill=(52, 88, 44, 255), width=2)
        for bx, by, col in [(6, 9, (88, 166, 80, 255)), (16, 8, (88, 166, 80, 255)), (11, 4, (134, 206, 100, 255)), (5, 15, (66, 134, 68, 255))]:
            ellipse(d, (bx - 4, by - 2, bx + 4, by + 3), col, outline=(30, 62, 36, 255))
            d.line([(bx, by), (bx, by + 1)], fill=(40, 80, 42, 255))
        d.arc([10, 16, 17, 21], 270, 90, fill=(52, 88, 44, 255), width=2)
    elif name == "iron_ore":
        poly(d, [(3, 18), (6, 8), (13, 4), (17, 10), (21, 16), (16, 21), (8, 21)], (74, 82, 100, 255), outline=INK)
        poly(d, [(6, 17), (8, 10), (13, 7), (12, 14)], (142, 154, 172, 255))
        poly(d, [(13, 7), (17, 11), (20, 16), (15, 19), (12, 14)], (108, 118, 138, 255))
        d.line([(9, 12), (12, 15)], fill=(230, 172, 96, 255))
        d.line([(15, 11), (17, 14)], fill=(230, 172, 96, 255))
        d.point((8, 12), fill=WHITE)
    elif name == "slime_gel":
        ellipse(d, (4, 8, 20, 21), SLIME_M, outline=SLIME_D, width=2)
        ellipse(d, (7, 10, 11, 14), SLIME_XL)
        ellipse(d, (13, 15, 17, 19), SLIME_D)
        d.point((15, 12), fill=SLIME_L); d.point((16, 13), fill=SLIME_L)
        ellipse(d, (2, 19, 7, 22), SLIME_M)
    elif name == "wolf_pelt":
        poly(d, [(5, 4), (10, 7), (14, 5), (19, 8), (18, 14), (20, 19), (14, 21), (9, 19), (4, 16), (6, 11)], (108, 112, 132, 255), outline=INK)
        poly(d, [(8, 8), (14, 8), (16, 12), (13, 18), (9, 16), (7, 13)], (178, 174, 170, 255))
        d.line([(8, 10), (15, 11)], fill=(68, 70, 88, 255))
        d.line([(7, 14), (14, 16)], fill=(68, 70, 88, 255))
        d.point((10, 12), fill=WHITE)
    elif name == "bat_wing":
        poly(d, [(4, 8), (12, 10), (20, 6), (18, 13), (20, 19), (13, 15), (9, 19), (8, 13)], BAT_WING, outline=INK)
        d.line([(12, 10), (20, 6)], fill=BAT_L)
        d.line([(12, 10), (18, 13)], fill=BAT_D)
        d.line([(12, 10), (9, 19)], fill=BAT_D)
        d.line([(12, 10), (17, 18)], fill=BAT_D)
        ellipse(d, (9, 7, 13, 12), BAT_M, outline=BAT_D)
    elif name == "crystal_shard":
        poly(d, [(12, 2), (19, 9), (16, 21), (9, 21), (5, 10)], (86, 198, 232, 150), outline=(32, 82, 124, 255))
        poly(d, [(12, 2), (14, 11), (11, 21), (9, 21), (5, 10)], (164, 232, 250, 220))
        poly(d, [(12, 2), (19, 9), (14, 11)], (120, 214, 244, 255))
        d.line([(12, 4), (9, 10)], fill=WHITE)
        d.line([(15, 12), (14, 18)], fill=(58, 154, 204, 255))
        d.point((17, 8), fill=WHITE)
    elif name == "ancient_relic":
        ellipse(d, (4, 4, 20, 20), GOLD_D, outline=INK)
        ellipse(d, (6, 6, 18, 18), GOLD)
        ellipse(d, (8, 8, 16, 16), (86, 62, 110, 255))
        poly(d, [(12, 7), (15, 12), (12, 17), (9, 12)], (170, 132, 236, 255))
        d.point((12, 11), fill=WHITE)
        for x, y in [(4, 8), (18, 7), (3, 14), (19, 14), (11, 2), (12, 21)]:
            d.point((x, y), fill=GOLD_L)
    return add_outline(img, INK)


def generate_items() -> None:
    sheet = canvas(len(ITEM_ICONS) * ITEM_FRAME, ITEM_FRAME)
    for i in range(len(ITEM_ICONS)):
        sheet.alpha_composite(_make_items_icon(i), (i * ITEM_FRAME, 0))
    save(sheet, "ui/items.png")


UI_ICONS = ["sword", "shield", "boot", "skill", "map", "pause", "bag", "quest", "coin", "heart", "stamina", "interact"]


def _make_ui_icon(name: str) -> Image.Image:
    img = canvas(24, 24)
    d = ImageDraw.Draw(img)
    if name == "sword":
        d.line([(5, 19), (18, 6)], fill=STEEL_DD, width=4)
        d.line([(6, 18), (18, 6)], fill=STEEL_L, width=2)
        d.line([(5, 17), (8, 20)], fill=GOLD_D, width=3)
        d.line([(5, 18), (7, 20)], fill=GOLD_L, width=1)
        d.line([(4, 20), (7, 17)], fill=GOLD, width=2)
        d.point((3, 21), fill=GOLD_L)
    elif name == "shield":
        poly(d, [(12, 2), (20, 5), (19, 14), (12, 22), (5, 14), (4, 5)], GOLD_D, outline=INK)
        poly(d, [(12, 4), (18, 6), (17, 13), (12, 19), (7, 13), (6, 6)], CRIMSON)
        d.line([(12, 6), (12, 16)], fill=GOLD)
        d.line([(8, 10), (16, 10)], fill=GOLD)
        d.point((12, 10), fill=GOLD_L)
    elif name == "boot":
        poly(d, [(8, 3), (14, 3), (14, 12), (20, 15), (20, 20), (7, 20), (7, 14)], LEATHER, outline=INK)
        rect(d, (8, 3, 14, 6), LEATHER_L)
        d.line([(15, 11), (17, 11)], fill=STEEL_L)
        d.line([(7, 19), (20, 19)], fill=LEATHER_D, width=2)
        d.line([(10, 8), (12, 8)], fill=GOLD)
        d.line([(10, 10), (12, 10)], fill=GOLD)
    elif name == "skill":
        poly(d, [(12, 2), (15, 9), (22, 9), (16, 14), (18, 22), (12, 17), (6, 22), (8, 14), (2, 9), (9, 9)], GOLD_L, outline=GOLD_D)
        poly(d, [(12, 5), (14, 10), (19, 10), (15, 13), (16, 18), (12, 15), (8, 18), (9, 13), (5, 10), (10, 10)], GOLD)
        d.point((11, 11), fill=WHITE)
    elif name == "map":
        poly(d, [(3, 5), (9, 3), (15, 5), (21, 3), (21, 19), (15, 21), (9, 19), (3, 21)], (222, 204, 164, 255), outline=INK)
        d.line([(9, 4), (9, 19)], fill=(150, 120, 84, 255))
        d.line([(15, 5), (15, 20)], fill=(150, 120, 84, 255))
        d.line([(5, 14), (8, 10), (12, 13), (16, 8), (19, 10)], fill=CRIMSON, width=1)
        d.line([(15, 11), (18, 14), (18, 8)], fill=CRIMSON, width=1)
        d.point((15, 8), fill=INK); d.point((16, 8), fill=INK); d.point((17, 8), fill=INK)
    elif name == "pause":
        rect(d, (6, 4, 10, 20), GOLD_L, outline=INK)
        rect(d, (14, 4, 18, 20), GOLD_L, outline=INK)
        d.line([(7, 6), (7, 17)], fill=WHITE)
        d.line([(15, 6), (15, 17)], fill=WHITE)
    elif name == "bag":
        ellipse(d, (5, 8, 19, 21), LEATHER, outline=INK)
        d.arc([8, 3, 16, 13], 180, 360, fill=GOLD, width=2)
        rect(d, (5, 13, 19, 15), LEATHER_D)
        rect(d, (11, 12, 13, 16), GOLD)
        d.line([(7, 10), (8, 16)], fill=LEATHER_L)
    elif name == "quest":
        rect(d, (5, 3, 19, 21), (226, 210, 172, 255), outline=INK)
        d.line([(8, 7), (16, 7)], fill=(96, 72, 52, 255))
        d.line([(8, 11), (16, 11)], fill=(96, 72, 52, 255))
        d.line([(8, 15), (13, 15)], fill=(96, 72, 52, 255))
        ellipse(d, (15, 15, 21, 21), CRIMSON, outline=INK)
        d.line([(18, 16), (18, 18)], fill=WHITE); d.point((18, 20), fill=WHITE)
    elif name == "coin":
        ellipse(d, (4, 4, 20, 20), GOLD_D, outline=INK)
        ellipse(d, (6, 6, 18, 18), GOLD)
        ellipse(d, (8, 8, 11, 11), GOLD_L)
        d.line([(12, 9), (12, 15)], fill=GOLD_D)
        d.line([(10, 11), (14, 11)], fill=GOLD_D)
        d.line([(10, 14), (14, 14)], fill=GOLD_D)
    elif name == "heart":
        ellipse(d, (4, 7, 12, 14), CRIMSON, outline=INK)
        ellipse(d, (12, 7, 20, 14), CRIMSON, outline=INK)
        poly(d, [(5, 13), (12, 21), (19, 13)], CRIMSON, outline=INK)
        d.point((8, 9), fill=CRIMSON_L); d.point((9, 9), fill=CRIMSON_L); d.point((8, 10), fill=CRIMSON_L)
    elif name == "stamina":
        poly(d, [(13, 2), (5, 13), (11, 13), (9, 22), (19, 10), (13, 10)], GOLD_L, outline=GOLD_D)
        d.line([(12, 5), (8, 11)], fill=WHITE)
    elif name == "interact":
        ellipse(d, (6, 8, 18, 20), (226, 190, 150, 255), outline=INK)
        rect(d, (9, 2, 12, 10), (226, 190, 150, 255), outline=INK)
        rect(d, (13, 4, 16, 11), (226, 190, 150, 255), outline=INK)
        rect(d, (16, 6, 19, 12), (226, 190, 150, 255), outline=INK)
        d.line([(7, 11), (3, 9)], fill=(226, 190, 150, 255), width=3)
        d.line([(8, 13), (11, 16)], fill=(188, 148, 110, 255), width=2)
    return add_outline(img, INK)


def generate_ui_icons() -> None:
    sheet = canvas(len(UI_ICONS) * 24, 24)
    for i, name in enumerate(UI_ICONS):
        sheet.alpha_composite(_make_ui_icon(name), (i * 24, 0))
    save(sheet, "ui/icons.png")


def generate_fx() -> None:
    # soft radial light (white -> transparent) used with ADD blend; 256x256
    size = 256
    light = canvas(size, size)
    lp = light.load()
    for y in range(size):
        for x in range(size):
            dx, dy = (x - size / 2 + 0.5) / (size / 2), (y - size / 2 + 0.5) / (size / 2)
            dist = math.sqrt(dx * dx + dy * dy)
            a = max(0.0, 1.0 - dist) ** 2.2
            lp[x, y] = (255, 255, 255, int(a * 255))
    save(light, "fx/light_radial.png")

    # tighter, brighter core for torches / crystals
    glow = canvas(128, 128)
    gp = glow.load()
    for y in range(128):
        for x in range(128):
            dx, dy = (x - 63.5) / 64, (y - 63.5) / 64
            dist = math.sqrt(dx * dx + dy * dy)
            a = max(0.0, 1.0 - dist) ** 3.0
            gp[x, y] = (255, 255, 255, int(a * 255))
    save(glow, "fx/light_core.png")

    # blob shadow
    sh = canvas(64, 24)
    sp = sh.load()
    for y in range(24):
        for x in range(64):
            dx, dy = (x - 31.5) / 30, (y - 11.5) / 10
            dist = math.sqrt(dx * dx + dy * dy)
            a = max(0.0, 1.0 - dist) ** 1.4
            sp[x, y] = (6, 7, 12, int(a * 120))
    save(sh, "fx/shadow.png")

    # particle dot (soft 5x5)
    dot = canvas(5, 5)
    dp = dot.load()
    for y in range(5):
        for x in range(5):
            dist = math.hypot(x - 2, y - 2)
            a = max(0.0, 1.0 - dist / 2.6)
            dp[x, y] = (255, 255, 255, int(a * 255))
    save(dot, "fx/particle.png")

    # firefly (bright center, 3x3)
    ff = canvas(3, 3)
    for yy in range(3):
        for xx in range(3):
            ff.putpixel((xx, yy), (255, 240, 150, 255 if (xx, yy) == (1, 1) else 160))
    save(ff, "fx/firefly.png")

    # rain streak
    rain = canvas(2, 10)
    rd = ImageDraw.Draw(rain)
    rd.line([(0, 0), (1, 9)], fill=(188, 216, 240, 170), width=1)
    rd.point((1, 9), fill=(224, 240, 255, 220))
    save(rain, "fx/rain.png")

    # falling leaf 8x8 (two variants side by side)
    leaves = canvas(16, 8)
    for i, col in enumerate([(196, 132, 54, 255), (116, 150, 64, 255)]):
        ox = i * 8
        pts = [(ox + 4, 0), (ox + 8, 3), (ox + 7, 6), (ox + 4, 8), (ox + 1, 6), (ox, 3)]
        ImageDraw.Draw(leaves).polygon(pts, fill=col, outline=(72, 48, 34, 255))
        ImageDraw.Draw(leaves).line([(ox + 4, 1), (ox + 4, 7)], fill=(96, 70, 42, 255))
    save(leaves, "fx/leaves.png")

    # grass tuft strip: 2 frames, 16x20 each, origin at bottom
    grass = canvas(32, 20)
    gd = ImageDraw.Draw(grass)
    for frame in range(2):
        ox = frame * 16
        for i, (bx, h, lean) in enumerate([(3, 11, -2), (6, 15, -1), (8, 12, 0), (10, 16, 1), (13, 10, 2)]):
            c = [(54, 112, 58, 255), (86, 156, 72, 255), (124, 190, 88, 255), (70, 136, 64, 255), (98, 168, 78, 255)][i]
            l = lean + (1 if frame == 0 else -1)
            gd.line([(ox + bx, 19), (ox + bx + l, 19 - h)], fill=c, width=1)
            gd.point((ox + bx + l, 19 - h - 1), fill=(156, 214, 100, 255))
        gd.line([(ox + 2, 19), (ox + 14, 19)], fill=(36, 76, 46, 255))
    save(grass, "fx/grass_tuft.png")

    # slash arc: 96x96 crescent pointing right, origin at center-left? Drawn centred, rotated by game.
    sl = canvas(96, 96)
    spx = sl.load()
    cx, cy = 34, 48
    for y in range(96):
        for x in range(96):
            dx, dy = x - cx, y - cy
            dist = math.hypot(dx, dy)
            ang = math.degrees(math.atan2(dy, dx))
            if 42 <= dist <= 62 and abs(ang) <= 62:
                edge = 1.0 - abs(dist - 53) / 12.0
                fade = 1.0 - abs(ang) / 72.0
                a = max(0.0, min(1.0, edge * fade)) ** 1.2
                bright = min(255, int(180 + 75 * a))
                spx[x, y] = (bright, bright, 255, int(a * 230))
    save(sl, "fx/slash_arc.png")

    # soft ring for shockwave / whirlwind
    ring = canvas(128, 128)
    rp = ring.load()
    for y in range(128):
        for x in range(128):
            dist = math.hypot(x - 63.5, y - 63.5)
            a = max(0.0, 1.0 - abs(dist - 54) / 10.0)
            rp[x, y] = (255, 255, 255, int(a * 200))
    save(ring, "fx/ring.png")

    # smoke puff
    puff = canvas(16, 16)
    pp = puff.load()
    for y in range(16):
        for x in range(16):
            dist = math.hypot(x - 7.5, y - 7.5) / 8.0
            a = max(0.0, 1.0 - dist) ** 1.3
            pp[x, y] = (220, 218, 214, int(a * 170))
    save(puff, "fx/smoke.png")

    # white 8x8 soft hit flash
    flash = canvas(32, 32)
    fp = flash.load()
    for y in range(32):
        for x in range(32):
            dist = math.hypot(x - 15.5, y - 15.5) / 16.0
            a = max(0.0, 1.0 - dist) ** 1.5
            fp[x, y] = (255, 255, 255, int(a * 255))
    save(flash, "fx/flash.png")



# ---------------------------------------------------------------------------
# NPCS (4 rows: S, W, E, N; 4 columns: idle x2, walk x2)
# ---------------------------------------------------------------------------
NPC_ROLES = {
    "npc_innkeeper": {
        "skin": (236, 196, 156, 255), "hair": (126, 74, 44, 255), "hair_l": (164, 104, 62, 255),
        "top": (66, 116, 86, 255), "top_d": (42, 82, 66, 255), "trim": (238, 228, 204, 255),
        "bottom": (52, 86, 68, 255), "apron": True, "dress": True, "hat": "bun", "female": True,
    },
    "npc_blacksmith": {
        "skin": (214, 164, 124, 255), "hair": (58, 44, 40, 255), "hair_l": (92, 72, 62, 255),
        "top": (128, 84, 58, 255), "top_d": (84, 54, 40, 255), "trim": (192, 170, 140, 255),
        "bottom": (68, 62, 70, 255), "apron": True, "dress": False, "hat": "bald", "female": False,
        "beard": True, "broad": True,
    },
    "npc_merchant": {
        "skin": (228, 180, 142, 255), "hair": (54, 40, 70, 255), "hair_l": (92, 66, 124, 255),
        "top": (112, 66, 132, 255), "top_d": (74, 42, 92, 255), "trim": (236, 192, 88, 255),
        "bottom": (58, 86, 104, 255), "apron": False, "dress": True, "hat": "scarf", "female": True,
    },
    "npc_elder": {
        "skin": (226, 190, 154, 255), "hair": (206, 204, 198, 255), "hair_l": (238, 236, 228, 255),
        "top": (86, 100, 78, 255), "top_d": (56, 68, 56, 255), "trim": (188, 166, 110, 255),
        "bottom": (76, 68, 62, 255), "apron": False, "dress": False, "hat": "bald", "female": False,
        "beard": True, "long_robe": True, "staff": True,
    },
    "npc_trader": {
        "skin": (220, 174, 132, 255), "hair": (96, 62, 40, 255), "hair_l": (138, 92, 56, 255),
        "top": (158, 118, 72, 255), "top_d": (108, 78, 50, 255), "trim": (82, 122, 96, 255),
        "bottom": (86, 74, 70, 255), "apron": False, "dress": False, "hat": "cap", "female": False,
        "mustache": True, "satchel": True,
    },
}


def _npc_frame(role: str, view: str, col: int) -> Image.Image:
    cfg = NPC_ROLES[role]
    img = canvas(FRAME, FRAME)
    d = ImageDraw.Draw(img)
    phase = [0, 1, 0, -1][col]
    walking = col >= 2
    bob = [-1, 0, 0, 1][col] if walking else [-1, 0, -1, 0][col]
    side = view in ("W", "E")
    back = view == "N"
    mirror_flag = view == "W"
    skin = cfg["skin"]; hair = cfg["hair"]; hair_l = cfg["hair_l"]
    top = cfg["top"]; top_d = cfg["top_d"]; trim = cfg["trim"]; bottom = cfg["bottom"]
    broad = 2 if cfg.get("broad") else 0
    by = bob

    # shadow + shoes
    d.ellipse([13, 42, 35, 46], fill=(8, 10, 14, 60))
    def shoe(x: int, lift: int = 0) -> None:
        rect(d, (x, 39 - lift, x + 5, 43 - lift), LEATHER_D)
        d.line([(x, 41 - lift), (x + 4, 41 - lift)], fill=LEATHER_L)
        d.point((x + 5, 42 - lift), fill=LEATHER_L)
    if side:
        stride = phase * 2 if walking else 0
        shoe(20 + stride, max(0, -stride) // 2)
        shoe(24 - stride, max(0, stride) // 2)
    else:
        lift_l = max(0, phase) * 2 if walking else 0
        lift_r = max(0, -phase) * 2 if walking else 0
        shoe(18, int(lift_l)); shoe(25, int(lift_r))

    # lower body
    if cfg["dress"]:
        poly(d, [(19 - broad // 2, 30 + by), (29 + broad // 2, 30 + by), (33, 40), (15, 40)], top_d)
        poly(d, [(20, 31 + by), (28, 31 + by), (30, 39), (18, 39)], top)
        d.line([(23, 32 + by), (21, 39)], fill=top_d)
        d.line([(26, 32 + by), (27, 39)], fill=top_d)
        if cfg["apron"]:
            poly(d, [(20, 31 + by), (28, 31 + by), (29, 40), (19, 40)], cfg["trim"])
            d.line([(24, 33 + by), (24, 39)], fill=(200, 190, 170, 255))
    elif cfg.get("long_robe"):
        poly(d, [(18 - broad // 2, 31 + by), (30 + broad // 2, 31 + by), (33, 41), (15, 41)], top_d)
        poly(d, [(19, 32 + by), (29, 32 + by), (31, 40), (17, 40)], top)
        d.line([(24, 33 + by), (24, 40)], fill=trim)
        d.line([(15, 40), (33, 40)], fill=trim)
    else:
        rect(d, (20 - broad // 2, 33 + by, 24, 40), bottom)
        rect(d, (25, 33 + by, 29 + broad // 2, 40), bottom)
        d.line([(21, 35 + by), (21, 39)], fill=tuple(min(255, c + 24) for c in bottom[:3]) + (255,))
        d.line([(27, 35 + by), (27, 39)], fill=tuple(min(255, c + 24) for c in bottom[:3]) + (255,))
        if cfg["apron"]:
            poly(d, [(20, 30 + by), (28, 30 + by), (30, 40), (18, 40)], top_d)
            poly(d, [(21, 31 + by), (27, 31 + by), (28, 39), (20, 39)], (150, 106, 70, 255))
            d.line([(24, 32 + by), (24, 39)], fill=(112, 78, 52, 255))
            d.line([(21, 34 + by), (27, 34 + by)], fill=(96, 66, 46, 255))

    # torso
    if side:
        ellipse(d, (17, 22 + by, 30, 37 + by), top_d)
        ellipse(d, (18, 23 + by, 29, 36 + by), top)
        d.line([(20, 25 + by), (20, 34 + by)], fill=tuple(min(255, c + 28) for c in top[:3]) + (255,))
        if cfg["apron"]:
            rect(d, (25, 25 + by, 30, 35 + by), cfg["trim"] if cfg["dress"] else (150, 106, 70, 255))
    else:
        ellipse(d, (16 - broad, 22 + by, 32 + broad, 37 + by), top_d)
        ellipse(d, (17 - broad, 23 + by, 31 + broad, 36 + by), top)
        d.line([(19 - broad, 25 + by), (19 - broad, 34 + by)], fill=tuple(min(255, c + 26) for c in top[:3]) + (255,))
        d.line([(24, 24 + by), (24, 35 + by)], fill=top_d)
        # belt / trim
        rect(d, (17 - broad, 32 + by, 31 + broad, 34 + by), LEATHER_D)
        rect(d, (23, 32 + by, 25, 34 + by), trim)
        if cfg["apron"] and not cfg["dress"] and not back:
            rect(d, (19, 23 + by, 21, 31 + by), top_d)
            rect(d, (27, 23 + by, 29, 31 + by), top_d)

    # arms
    skin_tone = skin
    if cfg["apron"] and not cfg["dress"] and role == "npc_blacksmith":
        # rolled-up sleeves: bare forearms
        for x0 in ([12, 31] if not side else [17, 30]):
            rect(d, (x0, 26 + by, x0 + 5, 30 + by), top)
            rect(d, (x0, 30 + by, x0 + 5, 35 + by), skin_tone)
            d.point((x0 + 2, 36 + by), fill=skin_tone)
    else:
        if side:
            rect(d, (19, 26 + by, 23, 34 + by), top_d)
            d.point((22, 35 + by), fill=skin_tone)
        else:
            for x0 in (12 - broad, 31 + broad):
                rect(d, (x0, 25 + by, x0 + 5, 33 + by), top_d)
                rect(d, (x0 + 1, 26 + by, x0 + 3, 31 + by), top)
                d.rectangle([x0 + 1, 34 + by, x0 + 4, 36 + by], fill=skin_tone)

    # satchel strap
    if cfg.get("satchel") and not side:
        d.line([(28, 24 + by), (19, 34 + by)], fill=LEATHER_D, width=2)
        rect(d, (15, 33 + by, 21, 38 + by), LEATHER_D)
        d.line([(16, 34 + by), (20, 34 + by)], fill=LEATHER_L)
        d.point((18, 36 + by), fill=GOLD)

    # head
    hx = 2 if side else 0
    ellipse(d, (17 + hx, 9 + by, 31 + hx, 25 + by), (44, 30, 28, 255))
    ellipse(d, (18 + hx, 10 + by, 30 + hx, 24 + by), skin)
    # ears
    if not side:
        d.point((17, 17 + by), fill=skin); d.point((17, 18 + by), fill=skin)
        d.point((31, 17 + by), fill=skin); d.point((31, 18 + by), fill=skin)
    else:
        d.point((24, 17 + by), fill=skin)

    hat = cfg["hat"]
    if hat == "bun":
        ellipse(d, (17, 8 + by, 31, 17 + by), hair)
        ellipse(d, (19, 9 + by, 25, 13 + by), hair_l)
        ellipse(d, (27, 5 + by, 35, 13 + by), hair)
        ellipse(d, (29, 7 + by, 33, 10 + by), hair_l)
        if not back:
            d.line([(18, 14 + by), (22, 12 + by)], fill=hair_l)
    elif hat == "scarf":
        ellipse(d, (16, 7 + by, 32, 17 + by), hair)
        poly(d, [(17, 14 + by), (20, 8 + by), (30, 8 + by), (32, 14 + by)], hair)
        poly(d, [(19, 10 + by), (23, 7 + by), (27, 9 + by)], hair_l)
        d.line([(18, 14 + by), (32, 14 + by)], fill=GOLD)
        d.point((30, 15 + by), fill=GOLD_L)
        if back:
            poly(d, [(18, 16 + by), (31, 16 + by), (30, 25 + by), (21, 27 + by), (18, 23 + by)], hair)
            d.line([(22, 18 + by), (21, 25 + by)], fill=hair_l)
    elif hat == "cap":
        ellipse(d, (17, 8 + by, 31, 16 + by), top_d)
        ellipse(d, (18, 9 + by, 30, 14 + by), top)
        if not back:
            poly(d, [(27, 12 + by), (35, 13 + by), (34, 16 + by), (27, 15 + by)], top_d)
        else:
            rect(d, (18, 14 + by, 30, 18 + by), top_d)
        d.line([(19, 14 + by), (28, 14 + by)], fill=trim)
    elif hat == "bald":
        # hair on the sides / back
        if back:
            ellipse(d, (18, 11 + by, 31, 22 + by), hair)
            ellipse(d, (20, 12 + by, 26, 17 + by), hair_l)
        elif side:
            ellipse(d, (18, 11 + by, 25, 21 + by), hair)
            d.line([(19, 13 + by), (21, 17 + by)], fill=hair_l)
        else:
            rect(d, (17, 13 + by, 19, 20 + by), hair)
            rect(d, (29, 13 + by, 31, 20 + by), hair)
            ellipse(d, (20, 10 + by, 24, 12 + by), hair_l)

    # face details
    if not back:
        ex1, ex2 = (21, 26) if not side else (26, 32)
        if view == "E" or view == "W" or True:
            pass
        if side:
            # profile: one eye + projecting nose
            rect(d, (27, 16 + by, 28, 18 + by), INK)
            d.point((28, 16 + by), fill=WHITE)
            d.point((31, 18 + by), fill=skin)
            d.point((31, 19 + by), fill=tuple(max(0, c - 26) for c in skin[:3]) + (255,))
            d.line([(27, 21 + by), (29, 21 + by)], fill=(120, 70, 62, 255))
            d.line([(29, 21 + by), (30, 21 + by)], fill=(120, 70, 62, 255))
        else:
            rect(d, (ex1, 16 + by, ex1 + 1, 18 + by), INK)
            rect(d, (ex2, 16 + by, ex2 + 1, 18 + by), INK)
            d.point((ex1, 16 + by), fill=WHITE); d.point((ex2, 16 + by), fill=WHITE)
            d.line([(21, 14 + by), (22, 14 + by)], fill=hair)
            d.line([(26, 14 + by), (27, 14 + by)], fill=hair)
            d.point((24, 19 + by), fill=tuple(max(0, c - 30) for c in skin[:3]) + (255,))
            if cfg.get("beard"):
                # beard / moustache
                ellipse(d, (19, 19 + by, 29, 28 + by), hair)
                ellipse(d, (20, 21 + by, 24, 26 + by), hair_l)
                d.line([(22, 21 + by), (26, 21 + by)], fill=(72, 52, 46, 255))
            elif cfg.get("mustache"):
                d.line([(21, 21 + by), (27, 21 + by)], fill=hair, width=2)
                d.line([(23, 22 + by), (25, 22 + by)], fill=(120, 70, 62, 255))
            else:
                d.line([(22, 22 + by), (26, 22 + by)], fill=(168, 86, 78, 255))
                d.point((21, 21 + by), fill=(244, 188, 170, 255)); d.point((27, 21 + by), fill=(244, 188, 170, 255))
    else:
        # back of head
        if hat in ("bun", "scarf"):
            pass
        else:
            ellipse(d, (18 + hx, 10 + by, 30 + hx, 21 + by), hair)
            ellipse(d, (20 + hx, 11 + by, 25 + hx, 15 + by), hair_l)
            d.line([(24, 13 + by), (24, 21 + by)], fill=tuple(max(0, c - 24) for c in hair[:3]) + (255,))

    if cfg.get("staff"):
        sx = 36 if not side else 34
        if not mirror_flag:
            d.line([(sx, 12 + by), (sx - 2, 44)], fill=LEATHER_D, width=3)
            d.line([(sx - 1, 14 + by), (sx - 3, 42)], fill=LEATHER_L, width=1)
            ellipse(d, (sx - 4, 7 + by, sx + 3, 15 + by), (126, 190, 196, 255), outline=LEATHER_D)
            d.point((sx - 1, 9 + by), fill=WHITE)
        # (mirrored below for W)
    if role == "npc_innkeeper" and side and not back:
        # tray with a tankard in front
        tx = 33
        rect(d, (tx, 29 + by, tx + 8, 30 + by), LEATHER_D)
        rect(d, (tx + 2, 25 + by, tx + 6, 29 + by), GOLD_D)
        rect(d, (tx + 3, 24 + by, tx + 5, 25 + by), WHITE)

    img = add_outline(img, INK)
    if mirror_flag:
        img = mirror(img)
    if back and cfg.get("staff") and mirror_flag:
        pass
    return img


def generate_npcs() -> None:
    sheet_cols = 4
    sheet_rows = 4
    for role in NPC_ROLES:
        sheet = canvas(sheet_cols * FRAME, sheet_rows * FRAME)
        for row, view in enumerate(["S", "W", "E", "N"]):
            for col in range(4):
                fr = _npc_frame(role, view, col)
                sheet.alpha_composite(fr, (col * FRAME, row * FRAME))
        save(sheet, f"sprites/{role}.png")


def generate_all_sprites() -> None:
    generate_knight()
    _enemy_sheet(_slime_frame, "slime.png")
    _enemy_sheet(_wolf_frame, "wolf.png")
    _enemy_sheet(_bat_frame, "bat.png")
    generate_items()
    generate_ui_icons()
    generate_fx()
    generate_npcs()
    print("sprites, icons and FX: done")


if __name__ == "__main__":
    generate_all_sprites()
