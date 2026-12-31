"""Lift the three left gills out of the rigged axolotl model for the embryo viewer.

    python lab/embryo/tools/extract_gills.py

Reads assets/axolotl/axolotl-animated.glb and writes lab/embryo/assets/gills.mjs.
Each gill (stalk from the body mesh plus its feathery filaments) is moved into
its own frame: the root at the origin, the stalk along +Y with length 1 and
the filaments mostly toward +X. The viewer mirrors them for the other side.
Positions are stored as 16-bit integers to keep the file small.
"""
import base64
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "assets" / "axolotl" / "axolotl-animated.glb"
TARGET = ROOT / "lab" / "embryo" / "assets" / "gills.mjs"
ROWS = ("top", "middle", "bottom")
RANGE = 2.0  # local coordinates are stored as value / RANGE * 32767

raw = SOURCE.read_bytes()
json_length = struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20:20 + json_length])
blob = raw[20 + json_length + 8:]
DTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def accessor(index):
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    dtype = np.dtype(DTYPE[acc["componentType"]])
    width = WIDTH[acc["type"]]
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = view.get("byteStride") or dtype.itemsize * width
    data = np.frombuffer(blob, dtype=np.uint8, count=stride * (acc["count"] - 1) + dtype.itemsize * width, offset=start)
    rows = np.lib.stride_tricks.as_strided(data, (acc["count"], dtype.itemsize * width), (stride, 1))
    return np.ascontiguousarray(rows).view(dtype).reshape(acc["count"], width)


skin = doc["skins"][0]
names = [doc["nodes"][joint].get("name", "") for joint in skin["joints"]]
bind = accessor(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
heads = np.linalg.inv(bind)[:, :3, 3]


def mesh(index):
    prim = doc["meshes"][index]["primitives"][0]
    attrs = prim["attributes"]
    return (accessor(attrs["POSITION"]).astype(np.float64), accessor(attrs["JOINTS_0"]),
            accessor(attrs["WEIGHTS_0"]).astype(np.float64), accessor(prim["indices"]).reshape(-1, 3).astype(np.int64))


def chain_weight(joints, weights, chain):
    member = np.isin(joints, chain)
    return (weights * member).sum(axis=1) / np.maximum(weights.sum(axis=1), 1e-9)


def components(count, triangles):
    parent = np.arange(count)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b, c in triangles:
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra
        parent[rc] = ra
    return np.array([find(i) for i in range(count)])


body, filaments = mesh(0), mesh(1)
parts = []
longest = None
for row in ROWS:
    chain = [i for i, name in enumerate(names) if name.endswith(" L") and f"gill {row} " in name]
    chain.sort(key=lambda i: int(names[i].split()[2]))
    root = names.index(f"gill base {row} L")
    origin, tip = heads[root], heads[chain[-1]]
    length = np.linalg.norm(tip - origin)
    longest = longest or length
    axis_y = (tip - origin) / length

    pieces = []
    for kind, (positions, joints, weights, triangles) in enumerate((body, filaments)):
        owned = chain_weight(joints, weights, chain + [root]) > 0.5
        keep = triangles[owned[triangles].all(axis=1)]
        used = np.unique(keep)
        remap = -np.ones(len(positions), dtype=np.int64)
        remap[used] = np.arange(len(used))
        pieces.append((positions[used] - origin, remap[keep], kind))

    # Filaments hang to one side of the stalk; that side becomes +X.
    hang = pieces[1][0] - np.outer(pieces[1][0] @ axis_y, axis_y)
    axis_x = hang.mean(axis=0)
    axis_x /= np.linalg.norm(axis_x)
    axis_z = np.cross(axis_x, axis_y)
    frame = np.stack([axis_x, axis_y, axis_z], axis=1) / length

    points, faces, fringe = [], [], []
    for offsets, triangles, kind in pieces:
        local = offsets @ frame
        start = sum(len(p) for p in points)
        if kind == 0:
            reach = np.zeros(len(local))
        else:
            # Each filament is its own connected piece: 0 where it meets the stalk, 1 at its tip.
            group = components(len(local), triangles)
            off_axis = np.hypot(local[:, 0], local[:, 2])
            reach = np.zeros(len(local))
            for g in np.unique(group):
                members = group == g
                anchor = local[members][np.argmin(off_axis[members])]
                distance = np.linalg.norm(local[members] - anchor, axis=1)
                reach[members] = distance / max(distance.max(), 1e-9)
        points.append(local)
        faces.append(triangles + start)
        fringe.append(reach)
    points, faces, fringe = np.concatenate(points), np.concatenate(faces), np.concatenate(fringe)
    assert len(points) < 65536 and np.abs(points).max() < RANGE
    encode = lambda array: base64.b64encode(np.ascontiguousarray(array).tobytes()).decode("ascii")
    parts.append({
        "row": row,
        "length": round(float(length / longest), 4),
        # Natural pose in the viewer's axes: x toward the tail, y up, z toward the animal's left.
        "axis": [round(float(v), 4) for v in (-axis_y[2], axis_y[1], axis_y[0])],
        "hang": [round(float(v), 4) for v in (-axis_x[2], axis_x[1], axis_x[0])],
        "vertices": int(len(points)),
        "stalkVertices": int(len(pieces[0][0])),
        "positions": encode(np.round(points / RANGE * 32767).astype("<i2")),
        "fringe": encode(np.round(fringe * 255).astype(np.uint8)),
        "indices": encode(faces.astype("<u2")),
    })
    print(f"{row}: {len(points)} vertices ({len(pieces[0][0])} stalk), {len(faces)} triangles, "
          f"bounds {points.min(axis=0).round(2)} to {points.max(axis=0).round(2)}")

TARGET.parent.mkdir(parents=True, exist_ok=True)
TARGET.write_text(
    "// Generated by lab/embryo/tools/extract_gills.py from assets/axolotl/axolotl-animated.glb. Do not edit.\n"
    f"export const GILL_RANGE = {RANGE};\n"
    f"export const GILL_PARTS = {json.dumps(parts, indent=1)};\n", encoding="utf-8", newline="\n")
print("wrote", TARGET.relative_to(ROOT), TARGET.stat().st_size, "bytes")
