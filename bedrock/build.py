"""Packs the SuperLoot behavior pack as SuperLoot.mcaddon.

Usage: python3 bedrock/build.py <output_dir>
"""
import os
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PACK = os.path.join(HERE, "SuperLoot_BP")
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "build")
os.makedirs(out, exist_ok=True)
addon = os.path.join(out, "SuperLoot.mcaddon")
with zipfile.ZipFile(addon, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, names in os.walk(PACK):
        for n in sorted(names):
            full = os.path.join(root, n)
            z.write(full, os.path.join("SuperLoot_BP", os.path.relpath(full, PACK)))
print(f"built {addon}")
