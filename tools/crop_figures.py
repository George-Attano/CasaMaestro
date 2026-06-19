#!/usr/bin/env python3
"""Trim white margins from rendered paper figures."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageChops


FIGURES = [
    "casamaestro-teaser.png",
    "casamaestro-intro.png",
    "casamaestro-method.png",
    "casamaestro-supp-loss.png",
    "casamaestro-qualitative-syn.png",
    "casamaestro-qualitative-real.png",
]

IMAGE_DIR = Path("static/images")
THRESHOLD = 246
PADDING = 28


def crop(path: Path) -> Path:
    image = Image.open(path).convert("RGB")
    bg = Image.new("RGB", image.size, "white")
    diff = ImageChops.difference(image, bg).convert("L")
    mask = diff.point(lambda value: 255 if value > 255 - THRESHOLD else 0)
    bbox = mask.getbbox()
    if bbox is None:
        return path

    left, top, right, bottom = bbox
    left = max(0, left - PADDING)
    top = max(0, top - PADDING)
    right = min(image.width, right + PADDING)
    bottom = min(image.height, bottom + PADDING)
    out = path.with_name(path.stem + "-cropped.png")
    image.crop((left, top, right, bottom)).save(out, optimize=True)
    return out


def main() -> None:
    for name in FIGURES:
        out = crop(IMAGE_DIR / name)
        print(out)


if __name__ == "__main__":
    main()
