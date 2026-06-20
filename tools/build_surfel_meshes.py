#!/usr/bin/env python3
"""Build browser-friendly surfel mesh assets from downsampled CasaMaestro PLY files."""

from __future__ import annotations

import json
import math
import random
import struct
from pathlib import Path


SOURCE_DIR = Path("/Users/jiyuzhou/Downloads/cm-syn-new")
OUT_DIR = Path("static/data")
TARGET_SURFELS = 360_000


def read_vertex_count(path: Path) -> tuple[int, int]:
    vertex_count = 0
    offset = 0
    with path.open("rb") as handle:
        while True:
            line = handle.readline()
            if not line:
                raise ValueError(f"{path} has no end_header")
            offset += len(line)
            text = line.decode("ascii", errors="replace").strip()
            if text.startswith("element vertex"):
                vertex_count = int(text.split()[-1])
            if text == "end_header":
                break
    return vertex_count, offset


def sample_indices(vertex_count: int, target_count: int, seed: int) -> set[int]:
    count = min(vertex_count, target_count)
    rng = random.Random(seed)
    step = vertex_count / count
    indices = set()
    last = -1
    for sample_id in range(count):
        index = int((sample_id + rng.random()) * step)
        if index <= last:
            index = last + 1
        if index >= vertex_count:
            index = vertex_count - 1
        indices.add(index)
        last = index
    return indices


def build_surfel_mesh(path: Path) -> dict[str, object]:
    vertex_count, offset = read_vertex_count(path)
    selected = sample_indices(vertex_count, TARGET_SURFELS, seed=sum(path.stem.encode("utf-8")))

    mins = [math.inf, math.inf, math.inf]
    maxs = [-math.inf, -math.inf, -math.inf]
    color_sum = [0, 0, 0]
    records = []

    with path.open("rb") as handle:
        handle.seek(offset)
        for index, raw in enumerate(handle):
            parts = raw.split()
            if len(parts) < 6:
                continue
            x, y, z = map(float, parts[:3])
            for axis, value in enumerate((x, y, z)):
                mins[axis] = min(mins[axis], value)
                maxs[axis] = max(maxs[axis], value)
            if index not in selected:
                continue
            r, g, b = map(int, parts[3:6])
            records.append((x, y, z, r, g, b))
            color_sum[0] += r
            color_sum[1] += g
            color_sum[2] += b

    extent = [maxs[i] - mins[i] for i in range(3)]
    diagonal = math.sqrt(sum(value * value for value in extent))
    radius = max(diagonal / 780.0, 0.018)

    out_name = path.name.replace("_base.ply", "_surfels.bin")
    out_path = OUT_DIR / out_name
    with out_path.open("wb") as handle:
        handle.write(struct.pack("<I", len(records)))
        for x, y, z, r, g, b in records:
            handle.write(struct.pack("<fffBBBBf", x, y, z, r, g, b, 255, radius))

    center = [(mins[i] + maxs[i]) * 0.5 for i in range(3)]
    avg_color = [round(channel / max(1, len(records))) for channel in color_sum]

    return {
        "id": path.stem.replace("_base", ""),
        "name": path.stem.replace("_base", "").replace("_", " ").title(),
        "file": f"static/data/{out_name}",
        "sourcePoints": vertex_count,
        "surfels": len(records),
        "radius": radius,
        "bounds": {"min": mins, "max": maxs, "center": center, "extent": extent},
        "averageColor": avg_color,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    clouds = [build_surfel_mesh(path) for path in sorted(SOURCE_DIR.glob("*.ply"))]
    metadata = {
        "format": "casamaestro-surfel-mesh-bin-v1",
        "record": "uint32 count, then repeated float32 x/y/z, uint8 r/g/b/a, float32 radius",
        "targetSurfelsPerCloud": TARGET_SURFELS,
        "clouds": clouds,
    }
    (OUT_DIR / "pointclouds.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
