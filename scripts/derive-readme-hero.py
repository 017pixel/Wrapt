#!/usr/bin/env python3
"""Leitet den README-Hero aus dem aktuellen Doku-Dashboard ab.

Das Doku-Motiv ist 1728 x 1117 Pixel groß. Für die README werden die
Seitenleiste (256 px) und die Statusleiste (60 px) entfernt, damit das Bild
auch ohne persönliche Navigation funktioniert.
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs-webseite" / "assets" / "01-dashboard.png"
TARGET = ROOT / "docs-webseite" / "assets" / "readme-dashboard.png"
SIDEBAR_WIDTH = 256
STATUS_HEIGHT = 60


def main() -> None:
    if not SOURCE.exists():
        raise SystemExit(f"Quelle fehlt: {SOURCE}")
    image = Image.open(SOURCE).convert("RGB")
    if image.width <= SIDEBAR_WIDTH or image.height <= STATUS_HEIGHT:
        raise SystemExit(f"Unerwartete Größe: {image.size}")
    cropped = image.crop((SIDEBAR_WIDTH, 0, image.width, image.height - STATUS_HEIGHT))
    cropped.save(TARGET, optimize=True)
    print(f"README-Hero geschrieben: {TARGET} ({cropped.width}x{cropped.height})")


if __name__ == "__main__":
    main()
