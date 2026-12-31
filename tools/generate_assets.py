"""Regenerates every pixel-art asset in public/assets from code.

Usage (from the project root):
    .venv/bin/python tools/generate_assets.py

Requires Python 3.10+ and Pillow (`pip install pillow`).
The sprites and world scripts are deterministic, so re-running them produces
the same art. Replace or edit the generated PNGs freely; gameplay code only
depends on file names, texture keys and frame sizes.
"""
from __future__ import annotations

import runpy
import sys
import time
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent


def main() -> int:
    started = time.time()
    for script in ("gen_sprites.py", "gen_world.py"):
        path = TOOLS_DIR / script
        if not path.exists():
            print(f"Missing generator: {path}", file=sys.stderr)
            return 1
        print(f"==> Running {script}")
        runpy.run_path(str(path), run_name="__main__")
    print(f"All assets generated in {time.time() - started:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
