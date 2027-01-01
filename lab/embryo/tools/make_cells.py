"""Draw the pigment-cell sprite sheet for the embryo viewer.

    python lab/embryo/tools/make_cells.py [--encode-only]

Writes lab/embryo/assets/cells.png (to look at, or to replace with hand-made
art) and lab/embryo/assets/cells.mjs (the same picture as a data URL, which is
what the viewer loads). With --encode-only it keeps the cells.png that is
already there and only rewrites cells.mjs from it.

Sheet layout: 4 x 4 tiles of 128 px.
  rows 0-1  eight dark cells (melanophores): a body with branching arms
  row 2     four yellow cells (xanthophores): rounder, short stubby arms
  row 3     four shiny cells (iridophores): a faint cell body carrying dozens of
            tiny crystal plates
Channels for dark and yellow cells:
  red    the cell's shape (coverage)
  green  how far along the cell a spot is: 0 at the middle, 1 at the arm tips,
         so pigment can spread outward along the arms
  blue   grain, to mottle the pigment
Channels for shiny cells: red is shape (low for the cell body, full for a
plate), green and blue tilt each plate so plates flash at different angles.
"""
import base64
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = Path(__file__).resolve().parents[1] / "assets"
TILE, SCALE = 128, 4
BIG = TILE * SCALE
HALF = BIG / 2


def to_pixels(x, y):
    return HALF + x * HALF, HALF + y * HALF


def blob(draw, rng, radius, lobes, wobble):
    phase = rng.uniform(0, 6.283, size=3)
    points = []
    for k in range(72):
        angle = k / 72 * 6.283
        r = radius * (1 + wobble * np.sin(lobes * angle + phase[0]) + wobble * 0.5 * np.sin((lobes + 2) * angle + phase[1])
                      + wobble * 0.3 * np.sin(2 * angle + phase[2]))
        points.append(to_pixels(r * np.cos(angle), r * np.sin(angle)))
    draw.polygon(points, fill=255)


def arm(draw, rng, x, y, angle, length, width, depth, limit, fork):
    """A tapering, wandering arm that may fork. Units are half-tiles."""
    steps = max(3, int(length / 0.045))
    for step in range(steps):
        t = step / steps
        w = width * (1 - 0.72 * t)
        angle += rng.normal(0, 0.2)
        nx, ny = x + np.cos(angle) * length / steps, y + np.sin(angle) * length / steps
        if np.hypot(nx, ny) > limit:
            break
        draw.line([to_pixels(x, y), to_pixels(nx, ny)], fill=255, width=max(2, int(w * HALF)))
        r = w * HALF / 2
        px, py = to_pixels(nx, ny)
        draw.ellipse([px - r, py - r, px + r, py + r], fill=255)
        if depth < 2 and step > 1 and rng.random() < fork:
            side = rng.choice([-1, 1]) * rng.uniform(0.5, 1.0)
            arm(draw, rng, nx, ny, angle + side, length * (1 - t) * rng.uniform(0.5, 0.8), w * 0.75, depth + 1, limit, fork * 0.7)
        x, y = nx, ny
    r = max(2.0, width * 0.34 * HALF)
    px, py = to_pixels(x, y)
    draw.ellipse([px - r, py - r, px + r, py + r], fill=255)  # small end foot


def pigment_cell(seed, dark):
    rng = np.random.default_rng(seed)
    image = Image.new("L", (BIG, BIG), 0)
    draw = ImageDraw.Draw(image)
    if dark:
        body = rng.uniform(0.13, 0.19)
        blob(draw, rng, body, int(rng.integers(3, 6)), 0.16)
        arms = int(rng.integers(5, 9))
        for k in range(arms):
            angle = k / arms * 6.283 + rng.normal(0, 0.28)
            arm(draw, rng, np.cos(angle) * body * 0.6, np.sin(angle) * body * 0.6, angle,
                rng.uniform(0.42, 0.78), rng.uniform(0.07, 0.11), 0, 0.9, 0.3)
    else:
        body = rng.uniform(0.3, 0.38)
        blob(draw, rng, body, int(rng.integers(4, 7)), 0.14)
        arms = int(rng.integers(4, 8))
        for k in range(arms):
            angle = k / arms * 6.283 + rng.normal(0, 0.3)
            arm(draw, rng, np.cos(angle) * body * 0.7, np.sin(angle) * body * 0.7, angle,
                rng.uniform(0.2, 0.38), rng.uniform(0.12, 0.17), 1, 0.88, 0.15)
    soft = ndimage.gaussian_filter(np.asarray(image, dtype=np.float32), 3.0)
    mask = soft > 110
    # Distance from the middle, measured along the cell so it follows the arms.
    reached = np.zeros_like(mask)
    centre = int(HALF)
    reached[centre - 6:centre + 6, centre - 6:centre + 6] = True
    reached &= mask
    distance = np.full(mask.shape, -1, dtype=np.int32)
    distance[reached] = 0
    step = 0
    square = np.ones((3, 3), dtype=bool)
    plus = ndimage.generate_binary_structure(2, 1)
    while True:
        step += 1
        # Alternating the two neighbourhoods keeps the spreading front round instead of square.
        grown = ndimage.binary_dilation(reached, structure=square if step % 3 == 0 else plus) & mask & ~reached
        if not grown.any():
            break
        distance[grown] = step
        reached |= grown
    along = np.where(distance >= 0, distance / max(1, np.percentile(distance[distance >= 0], 97)), 1.0).clip(0, 1)
    grain = ndimage.gaussian_filter(rng.random(mask.shape).astype(np.float32), 2.2)
    grain = (grain - grain.min()) / (grain.max() - grain.min())
    shape = np.clip((soft - 70) / 80, 0, 1) * (distance >= 0)
    near = ndimage.binary_dilation(mask, iterations=6)
    # Constant values away from the cell and coarse grain keep the PNG small.
    return shape, np.where(near, along, 1.0), np.where(near, np.round(grain * 12) / 12, 0.0)


BODY_LEVEL = 0.2  # coverage of the faint cell body; the plates on it are drawn at 1


def shiny_cell(seed):
    """A faint rounded cell body carrying dozens of tiny, long six-sided plates."""
    rng = np.random.default_rng(seed)
    body = Image.new("L", (BIG, BIG), 0)
    blob(ImageDraw.Draw(body), rng, rng.uniform(0.44, 0.52), int(rng.integers(3, 6)), 0.13)
    soft = ndimage.gaussian_filter(np.asarray(body, dtype=np.float32) / 255, 14.0)
    plates = Image.new("L", (BIG, BIG), 0)
    tilt_x = Image.new("L", (BIG, BIG), 128)
    tilt_y = Image.new("L", (BIG, BIG), 128)
    for _ in range(int(rng.integers(54, 76))):
        # Crowded in the middle of the cell, thinning toward its edge.
        distance, direction = min(0.62, abs(rng.normal(0, 0.26))), rng.uniform(0, 6.283)
        cx, cy = distance * np.cos(direction), distance * np.sin(direction)
        long, turn = rng.uniform(0.034, 0.066), rng.uniform(0, 6.283)
        wide = long * rng.uniform(0.38, 0.62)
        corners = []
        for k in range(6):
            angle = k / 6 * 6.283
            x, y = long * np.cos(angle), wide * np.sin(angle)
            corners.append(to_pixels(cx + x * np.cos(turn) - y * np.sin(turn), cy + x * np.sin(turn) + y * np.cos(turn)))
        ImageDraw.Draw(plates).polygon(corners, fill=255)
        ImageDraw.Draw(tilt_x).polygon(corners, fill=int(rng.integers(0, 256)))
        ImageDraw.Draw(tilt_y).polygon(corners, fill=int(rng.integers(0, 256)))
    shape = np.maximum(BODY_LEVEL * np.clip(soft * 1.5, 0, 1), np.asarray(plates, dtype=np.float32) / 255)
    return [shape] + [np.asarray(channel, dtype=np.float32) / 255 for channel in (tilt_x, tilt_y)]


def shrink(channel):
    picture = Image.fromarray(np.round(np.clip(channel, 0, 1) * 255).astype(np.uint8), "L")
    return np.asarray(picture.resize((TILE, TILE), Image.LANCZOS))


OUT.mkdir(parents=True, exist_ok=True)
if "--encode-only" not in sys.argv:
    sheet = np.zeros((TILE * 4, TILE * 4, 3), dtype=np.uint8)
    for tile in range(16):
        if tile < 8:
            channels = pigment_cell(100 + tile, dark=True)
        elif tile < 12:
            channels = pigment_cell(300 + tile, dark=False)
        else:
            channels = shiny_cell(500 + tile)
        row, column = divmod(tile, 4)
        for c, channel in enumerate(channels):
            sheet[row * TILE:(row + 1) * TILE, column * TILE:(column + 1) * TILE, c] = shrink(channel)

    Image.fromarray(sheet, "RGB").save(OUT / "cells.png", optimize=True)
encoded = base64.b64encode((OUT / "cells.png").read_bytes()).decode("ascii")
(OUT / "cells.mjs").write_text(
    "// Generated by lab/embryo/tools/make_cells.py from cells.png. Do not edit.\n"
    f'export const CELL_SHEET = "data:image/png;base64,{encoded}";\n', encoding="utf-8", newline="\n")
print("wrote cells.png", (OUT / "cells.png").stat().st_size, "bytes")
