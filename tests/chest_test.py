#!/usr/bin/env python3
"""Generates real land on a running test server and checks where SuperLoot put its chests.

Usage: chest_test.py <server run folder>
The server needs RCON on (port 25575, password "superloot").
Used by .github/workflows/chest-test.yml. Python standard library only.
"""
import collections
import gzip
import json
import math
import pathlib
import socket
import struct
import sys
import time
import zlib

AREAS = 4  # generates a 4x4 square of 256x256 block pieces of the Nether
NETHER_AREA = 128  # blocks per side of a SuperLoot area in the Nether
OVERWORLD_AREAS = 2
AMOUNTS = {"off": (0, 0), "low": (0, 1), "medium": (1, 2), "high": (2, 3)}
VIEW = 96  # how far you can see through the fog in the Nether, in blocks
CHESTS = "superloot:chests/"


class Rcon:
    def __init__(self):
        self.sock = socket.create_connection(("127.0.0.1", 25575), timeout=600)
        self.send(3, "superloot")

    def read(self, n):
        data = b""
        while len(data) < n:
            part = self.sock.recv(n - len(data))
            if not part:
                raise ConnectionError("server closed RCON")
            data += part
        return data

    def send(self, kind, text):
        body = struct.pack("<ii", 1, kind) + text.encode() + b"\0\0"
        self.sock.sendall(struct.pack("<i", len(body)) + body)
        size, = struct.unpack("<i", self.read(4))
        reply = self.read(size)
        if struct.unpack("<i", reply[:4])[0] == -1:
            raise PermissionError("wrong RCON password")
        return reply[8:-2].decode("utf-8", "replace")

    def run(self, command):
        return self.send(2, command)


def read_nbt(data):
    pos = 0

    def take(fmt):
        nonlocal pos
        values = struct.unpack_from(">" + fmt, data, pos)
        pos += struct.calcsize(">" + fmt)
        return values[0] if len(values) == 1 else values

    def text():
        nonlocal pos
        n = take("H")
        pos += n
        return data[pos - n:pos].decode("utf-8", "replace")

    def value(tag):
        nonlocal pos
        if 1 <= tag <= 6:
            return take("bhiqfd"[tag - 1])
        if tag in (7, 11, 12):
            n = take("i")
            kind = {7: "b", 11: "i", 12: "q"}[tag]
            size = struct.calcsize(">" + kind)
            out = struct.unpack_from(f">{n}{kind}", data, pos)
            pos += n * size
            return out
        if tag == 8:
            return text()
        if tag == 9:
            kind, n = take("b"), take("i")
            # Lists that mix types store the odd ones out wrapped as {"": value}.
            items = [value(kind) for _ in range(n)]
            return [i[""] if isinstance(i, dict) and i.keys() == {""} else i for i in items]
        if tag == 10:
            out = {}
            while (kind := take("b")) != 0:
                key = text()
                out[key] = value(kind)
            return out
        raise ValueError(f"NBT tag {tag}")

    tag = take("b")
    text()
    return value(tag)


def load_chunks(run_dir, dimension):
    """Reads every saved chunk of a dimension, as {(chunk x, chunk z): chunk}."""
    old = {"overworld": "region", "the_nether": "DIM-1/region"}[dimension]
    world = run_dir / "world"
    folders = [f for f in (world / "dimensions/minecraft" / dimension / "region", world / old) if f.is_dir()]
    chunks = {}
    for path in (p for f in folders for p in f.glob("*.mca")):
        raw = path.read_bytes()
        for i in range(1024 if len(raw) >= 8192 else 0):
            sector = int.from_bytes(raw[i * 4:i * 4 + 3], "big") * 4096
            if sector:
                size, kind = struct.unpack_from(">ib", raw, sector)
                body = raw[sector + 5:sector + 4 + size]
                body = {1: gzip.decompress, 2: zlib.decompress, 3: bytes}[kind](body)
                chunk = read_nbt(body)
                chunks[chunk["xPos"], chunk["zPos"]] = chunk
    return chunks


def block_at(chunks, x, y, z):
    chunk = chunks.get((x >> 4, z >> 4))
    for section in chunk["sections"] if chunk else ():
        if section["Y"] == y >> 4 and "block_states" in section:
            states = section["block_states"]
            palette = states["palette"]
            index = 0
            if "data" in states:
                bits = max(4, math.ceil(math.log2(len(palette))))
                per_long = 64 // bits
                n = (y & 15) << 8 | (z & 15) << 4 | (x & 15)
                index = (states["data"][n // per_long] >> (n % per_long * bits)) & ((1 << bits) - 1)
            entry = palette[index]
            # 26.4 saves blocks in their default state as just a name, and others as {"id", "properties"}.
            name = entry if isinstance(entry, str) else entry.get("id") or entry.get("Name") or str(entry)
            return name.removeprefix("minecraft:")
    return "air"


def generate(rcon, dimension, areas):
    for ax in range(areas):
        for az in range(areas):
            x, z = ax * 256, az * 256
            prefix = f"execute in minecraft:{dimension} "
            started = time.time()
            print(rcon.run(f"{prefix}run forceload add {x} {z} {x + 255} {z + 255}"), end=" ")
            waiting = [(x + i * 16, z + j * 16) for i in range(16) for j in range(16)]
            while waiting:
                waiting = [p for p in waiting if "passed" not in rcon.run(f"{prefix}if loaded {p[0]} 64 {p[1]}").lower()]
                if waiting and time.time() - started > 300:
                    sys.exit(f"{dimension} area {ax},{az} never finished generating ({len(waiting)} chunks left)")
                time.sleep(0.5 if waiting else 0)
            rcon.run(f"{prefix}run forceload remove {x} {z} {x + 255} {z + 255}")
            print(f"[{time.time() - started:.0f}s]")


def find_chests(chunks, areas):
    found = []
    for (cx, cz), chunk in chunks.items():
        if 0 <= cx < areas * 16 and 0 <= cz < areas * 16:
            for entity in chunk.get("block_entities", ()):
                if str(entity.get("LootTable", "")).startswith(CHESTS):
                    found.append((entity["x"], entity["y"], entity["z"], entity["LootTable"].removeprefix(CHESTS)))
    return sorted(found)


SEE_THROUGH = {"air", "cave_air", "fire", "soul_fire", "crimson_roots", "warped_roots", "nether_sprouts", "crimson_fungus",
               "warped_fungus", "weeping_vines", "weeping_vines_plant", "twisting_vines", "twisting_vines_plant"}


def in_view(chunks, eye, chest):
    """Whether nothing solid is between a flying player's eyes and a chest (aiming at its middle and its top)."""
    for target in ((chest[0] + 0.5, chest[1] + 0.5, chest[2] + 0.5), (chest[0] + 0.5, chest[1] + 1.2, chest[2] + 0.5)):
        steps = int(math.dist(eye, target) * 2)
        for i in range(steps):
            x, y, z = (math.floor(a + (b - a) * i / steps) for a, b in zip(eye, target))
            if (x, y, z) == chest[:3]:
                return True
            if block_at(chunks, x, y, z) not in SEE_THROUGH:
                break
        else:
            return True
    return False


def fly(chunks, chests, size):
    """Flies straight lines over the test land at a few heights and reports how many chests come into view."""
    blocks = seen_total = close_total = 0
    for height in (50, 70, 90):
        for line in range(128, size, 256):
            for along_x in (True, False):
                close, seen = set(), set()
                for step in range(0, size, 8):
                    eye = (step + 0.5, height + 0.5, line + 0.5) if along_x else (line + 0.5, height + 0.5, step + 0.5)
                    near = [c for c in chests if c not in seen and math.dist(eye, c[:3]) <= VIEW]
                    close.update(near)
                    if near and block_at(chunks, *map(math.floor, eye)) in SEE_THROUGH:
                        seen.update(c for c in near if in_view(chunks, eye, c))
                blocks += size
                seen_total += len(seen)
                close_total += len(close)
    rate = seen_total * 1000 / blocks
    print(f"  Flying straight: {rate:.1f} chests come into view per 1000 blocks ({close_total * 1000 / blocks:.1f} are within {VIEW} blocks)")
    return rate


def main():
    run_dir = pathlib.Path(sys.argv[1])
    settings = json.loads((run_dir / "config/superloot.json").read_text())
    low, high = AMOUNTS[settings["nether_chest_amount"]]
    print(f"Settings: {settings}")
    rcon = Rcon()
    problems = []

    # Loot: fill a chest from each table many times and see what comes out. Stack sizes, enchantments and potion
    # types are silently dropped if the game can't read them.
    rcon.run("forceload add 0 0")
    for table in ("common", "rare", "nether_common", "nether_rare"):
        seen = collections.Counter()
        biggest = 0
        for _ in range(150):
            rcon.run("setblock 0 300 0 minecraft:air")
            rcon.run("setblock 0 300 0 minecraft:chest")
            rcon.run(f"loot insert 0 300 0 loot {CHESTS}{table}")
            items = rcon.run("data get block 0 300 0 Items")
            names = [part.split('"')[1] for part in items.split(" id: ")[1:]] or [part.split('"')[1] for part in items.split("id:")[1:]]
            seen.update(names or ["NOTHING"])
            if "minecraft:potion" in names and "fire_resistance" not in items:
                problems.append(f"{table}: a potion isn't fire resistance: {items}")
            if "minecraft:book" in names:
                problems.append(f"{table}: a book has no enchantment: {items}")
            biggest = max([biggest] + [int(part.split(",")[0].split("}")[0]) for part in items.split("count: ")[1:]])
        print(f"{table}: {len(seen)} different items: {dict(seen.most_common())}")
        if biggest < 4:
            problems.append(f"{table}: stack sizes are ignored (the biggest stack was {biggest})")
        if seen["NOTHING"] or len(seen) < 15:
            problems.append(f"{table} gives too little: {seen}")

    rcon.run("setblock 0 300 0 minecraft:air")
    generate(rcon, "the_nether", AREAS)
    generate(rcon, "overworld", OVERWORLD_AREAS)
    rcon.run("save-all flush")
    time.sleep(5)

    nether = load_chunks(run_dir, "the_nether")
    chests = find_chests(nether, AREAS)
    per_area = collections.Counter((x // NETHER_AREA, z // NETHER_AREA) for x, _, z, _ in chests)
    side = AREAS * 256 // NETHER_AREA
    near_lava = 0
    # Make sure the lava check below can see lava at all: the Nether's lava sea reaches height 31.
    sea = sum(block_at(nether, x, 30, z) == "lava" for x in range(8, AREAS * 256, 16) for z in range(8, AREAS * 256, 16))
    print(f"\nLava sea under {sea} of {(AREAS * 16) ** 2} Nether chunks")
    if sea == 0:
        problems.append("The test found no lava in the Nether, so its lava check can't be trusted")
    print(f"\nNether: {len(nether)} chunks saved, {len(chests)} chests in {side * side} areas")
    for x, y, z, table in chests:
        floor = block_at(nether, x, y - 1, z)
        lava = any(block_at(nether, x + dx, y + dy, z + dz) == "lava" for dx in range(-4, 5) for dy in range(5) for dz in range(-4, 5))
        near_lava += lava
        print(f"  {x:5} {y:4} {z:5}  {table:14} on {floor}{'  (lava nearby)' if lava else ''}")
        if not 2 <= y <= 116:
            problems.append(f"Nether chest at a bad height: {x} {y} {z}")
        if floor in ("air", "cave_air", "lava", "fire", "soul_fire", "nether_wart_block", "warped_wart_block", "shroomlight"):
            problems.append(f"Nether chest at {x} {y} {z} sits on {floor}")
        if block_at(nether, x, y, z) != "chest":
            problems.append(f"Expected a chest at {x} {y} {z}, found {block_at(nether, x, y, z)}")
        if not table.startswith("nether_"):
            problems.append(f"Nether chest at {x} {y} {z} has {table} loot")
    counts = collections.Counter(per_area[ax, az] for ax in range(side) for az in range(side))
    print(f"  chests per area: {dict(sorted(counts.items()))}")
    print(f"  {len(chests) / side ** 2:.2f} chests per area; the setting asks for {(low + high) / 2}")
    rate = fly(nether, chests, AREAS * 256)
    if rate < (low + high) * 1.5:  # Medium: 4.5, High: 7.5
        problems.append("Nether chests are too hard to find")
    if max(per_area.values(), default=0) > high:
        problems.append("An area has more chests than the setting allows")
    short = sum(n for count, n in counts.items() if count < low)
    if short > side * side // 4:
        problems.append(f"{short} of {side * side} Nether areas have fewer chests than the setting's minimum")
    if near_lava > len(chests) // 4:  # a little is fine: lava can flow in after the land is made
        problems.append(f"{near_lava} of {len(chests)} Nether chests are near lava")

    overworld = load_chunks(run_dir, "overworld")
    chests = find_chests(overworld, OVERWORLD_AREAS)
    print(f"\nOverworld: {len(overworld)} chunks saved, {len(chests)} chests in {OVERWORLD_AREAS ** 2} areas")
    for x, y, z, table in chests:
        print(f"  {x:5} {y:4} {z:5}  {table}")
        if table not in ("common", "rare"):
            problems.append(f"Overworld chest at {x} {y} {z} has {table} loot")
    if len(chests) < OVERWORLD_AREAS ** 2:
        problems.append("Too few Overworld chests")

    rcon.run("stop")
    print("\n" + ("\n".join(["PROBLEMS:", *problems]) if problems else "All checks passed"))
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
