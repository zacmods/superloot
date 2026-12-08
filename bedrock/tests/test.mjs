// SuperLoot (Bedrock) checks: node bedrock/tests/test.mjs
//  1. The loot tables hold the same loot as the Java version's (java-loot/ is a copy of the Java mod's tables).
//  2. The pack settings and the script agree.
//  3. The script, in a mock world: how many chests, where they go, what's in them, and the settings.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const pack = join(here, "..", "SuperLoot_BP");
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

// ------------------------------------------------------------------ 1. loot

/** Java 26.3 and Bedrock write the same loot differently; this reduces both to plain data. */
function normalizeLoot(table) {
  const strip = (v) => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).filter(([k, x]) => !(k === "type" && /uniform$/.test(x))).map(([k, x]) => [k, strip(x)]));
    }
    return typeof v === "string" ? v.replace("minecraft:", "") : v;
  };
  const fns = (e) => {
    let m = e.modifier ?? e.modifiers ?? e.functions ?? [];
    if (!Array.isArray(m)) m = [m];
    return m.map((f) => {
      const { type, function: fn, ...rest } = f;
      const name = (type ?? fn).replace("minecraft:", "");
      // Java's "#on_random_loot" enchantment list includes treasure enchantments; Bedrock says "treasure": true.
      if (rest.options === "#on_random_loot" || rest.options === "#minecraft:on_random_loot") {
        delete rest.options;
        if (name === "enchant_with_levels") rest.treasure = true;
      }
      return [name, strip(rest)];
    });
  };
  return table.pools.map((p) => ({
    rolls: strip(p.rolls),
    entries: p.entries
      .map((e) => [(e.type ?? "").replace("minecraft:", ""), e.name ?? null, e.weight ?? 1, fns(e)])
      .sort((a, b) => String(a[1]).localeCompare(String(b[1]))),
  }));
}

for (const kind of ["common", "rare"]) {
  await test(`the ${kind} chest loot matches the Java version's`, () => {
    const java = normalizeLoot(json(join(here, "java-loot", `${kind}.json`)));
    const bedrock = normalizeLoot(json(join(pack, "loot_tables", "superloot", `${kind}.json`)));
    assert.deepEqual(bedrock, java);
  });
}

// ------------------------------------------------------------------ 2. settings

const manifest = json(join(pack, "manifest.json"));
const script = readFileSync(join(pack, "scripts", "main.js"), "utf8");

await test("pack settings: three dropdowns, worded and defaulted like the Java settings screen, read by the script", () => {
  const drops = manifest.settings.filter((s) => s.type === "dropdown");
  assert.deepEqual(drops.map((d) => d.name), ["superloot:surface_chests", "superloot:cave_chests", "superloot:loot_quality"]);
  for (const d of drops.slice(0, 2)) {
    assert.deepEqual(d.options.map((o) => o.text), ["Off", "Low (0-1)", "Medium (1-2)", "High (2-3)"]);
    assert.equal(d.default, "medium");
    assert.ok(script.includes(`"${d.name}"`));
  }
  assert.deepEqual(drops[2].options.map((o) => o.text), ["Common", "Mixed", "Rare"]);
  assert.equal(drops[2].default, "common");
  const amounts = JSON.parse(/AMOUNT_OPTIONS = (\[[^\]]*\])/.exec(script)[1]);
  const qualities = JSON.parse(/QUALITY_OPTIONS = (\[[^\]]*\])/.exec(script)[1]);
  assert.deepEqual(amounts, drops[0].options.map((o) => o.name));
  assert.deepEqual(qualities, drops[2].options.map((o) => o.name));
});

// ------------------------------------------------------------------ 3. the script

const work = mkdtempSync(join(tmpdir(), "superloot-"));
const mockUrl = pathToFileURL(join(here, "mock-server.js")).href;
writeFileSync(join(work, "package.json"), '{"type":"module"}');
writeFileSync(join(work, "main.js"), script.replaceAll('"@minecraft/server"', JSON.stringify(mockUrl)));
const mock = await import(mockUrl);
let run = 0;

/** A fresh world with these settings; the player then walks round area (0,0) (chunks 0-15) so every chunk gets a turn. */
async function explore(settings, walk = true, setup = () => {}) {
  mock.reset();
  setup();
  Object.assign(mock.settings, settings);
  await import(`${pathToFileURL(join(work, "main.js")).href}?run=${run++}`);
  mock.loadWorld();
  if (!walk) return;
  for (const cx of [-3, 4, 11, 18]) {
    for (const cz of [-3, 4, 11, 18]) {
      mock.playerAtChunk(cx, cz);
      mock.step(900);
    }
  }
}
const inArea = (c) => c.x >= 0 && c.x < 256 && c.z >= 0 && c.z < 256;
const surface = (list) => list.filter((c) => c.y >= 0);
const cave = (list) => list.filter((c) => c.y < 0);
const plan = (ax, az) => JSON.parse(mock.world.getDynamicProperty(`superloot:area:${ax}:${az}`));

await test("default settings (Medium, Medium, Common): 1-2 surface and 1-2 cave chests in the area, each in its own chunk", async () => {
  await explore({});
  const all = mock.chests().filter(inArea);
  const s = surface(all);
  const k = cave(all);
  assert.ok(s.length >= 1 && s.length <= 2, `surface ${s.length}`);
  assert.ok(k.length >= 1 && k.length <= 2, `cave ${k.length}`);
  const chunks = all.map((c) => `${c.x >> 4},${c.z >> 4}`);
  assert.equal(new Set(chunks).size, chunks.length);
  assert.deepEqual(plan(0, 0), { s: [], k: [] }, "everything planned got placed");
});

await test("surface chests sit on the ground (grass or the sea floor, waterlogged there); cave chests on the cave floor", () => {
  for (const c of mock.chests()) {
    const below = mock.typeAt(c.x, c.y - 1, c.z);
    if (c.y >= 0) {
      const ocean = c.x >= 128 && c.x < 256;
      assert.equal(below, ocean ? "minecraft:sand" : "minecraft:grass_block", JSON.stringify(c));
      assert.equal(mock.isWaterlogged(c.x, c.y, c.z), ocean);
    } else {
      assert.equal(c.y, -30);
      assert.equal(below, "minecraft:stone");
    }
    assert.ok(["north", "south", "east", "west"].includes(mock.stateAt(c.x, c.y, c.z)["minecraft:cardinal_direction"]));
  }
});

await test("chests are filled from the common table on Common, spread over random slots", () => {
  const filled = mock.chests().filter(inArea);
  assert.ok(filled.length > 0);
  for (const c of filled) assert.deepEqual(c.items.map((i) => i.typeId).sort(), ["superloot/common:item1", "superloot/common:item2"]);
  assert.ok(mock.lootRolls.every((p) => p === "superloot/common"));
});

await test("chests never appear in chunks right next to the player (they're placed 3-8 chunks away)", async () => {
  await explore({}, false);
  mock.playerAtChunk(8, 8);
  mock.step(3000);
  for (const c of mock.chests()) {
    const d = Math.max(Math.abs((c.x >> 4) - 8), Math.abs((c.z >> 4) - 8));
    assert.ok(d >= 3 && d <= 8, `chest ${d} chunks away`);
  }
});

await test("High / High / Rare: 2-3 of each, all from the rare table", async () => {
  await explore({ "superloot:surface_chests": "high", "superloot:cave_chests": "high", "superloot:loot_quality": "rare" });
  const all = mock.chests().filter(inArea);
  assert.ok(surface(all).length >= 2 && surface(all).length <= 3);
  assert.ok(cave(all).length >= 2 && cave(all).length <= 3);
  assert.ok(mock.lootRolls.length > 0 && mock.lootRolls.every((p) => p === "superloot/rare"));
});

await test("Off / Off: no chests at all", async () => {
  await explore({ "superloot:surface_chests": "off", "superloot:cave_chests": "off" });
  assert.equal(mock.chests().length, 0);
  assert.deepEqual(plan(0, 0), { s: [], k: [] });
});

await test("Mixed: about 1 chest in 4 is rare (over many areas)", async () => {
  await explore({ "superloot:surface_chests": "high", "superloot:cave_chests": "high", "superloot:loot_quality": "mixed" }, false);
  let rare = 0;
  let total = 0;
  for (let ax = 0; ax < 30; ax++) {
    for (let az = 0; az < 10; az++) {
      mock.playerAtChunk(ax * 16 + 8, az * 16 + 8);
      mock.step(20); // the area's plan is made as soon as a player is near
      const p = plan(ax, az);
      for (const c of [...p.s, ...p.k]) {
        total++;
        rare += c.r;
      }
    }
  }
  const share = rare / total;
  assert.ok(share > 0.18 && share < 0.32, `${rare} of ${total}`);
});

await test("cave chests stay out of caves with lava in them", async () => {
  await explore({ "superloot:surface_chests": "off" }, false);
  mock.terrain.lavaIn = (x, y) => y === -30 && x % 3 === 0; // lava pools all over the cave floor
  for (const cx of [-3, 4, 11, 18]) {
    for (const cz of [-3, 4, 11, 18]) {
      mock.playerAtChunk(cx, cz);
      mock.step(900);
    }
  }
  assert.equal(cave(mock.chests()).length, 0);
});

await test("an area's plan is made once and kept: changing the settings later only affects new areas", async () => {
  await explore({ "superloot:surface_chests": "high" }, false);
  mock.playerAtChunk(8, 8);
  mock.step(20);
  const surfaceTotal = () => plan(0, 0).s.length + surface(mock.chests().filter(inArea)).length; // planned + placed
  const before = surfaceTotal();
  assert.ok(before >= 2, "made with High");
  mock.settings["superloot:surface_chests"] = "off";
  mock.step(400);
  assert.equal(surfaceTotal(), before, "same plan: chests only leave it by being placed");
  mock.playerAtChunk(40 * 16, 40 * 16);
  mock.step(400); // after any job still running near the old spot
  assert.equal(plan(40, 40).s.length, 0, "a new area uses Off");
});

await test("surface chests replace grass and seagrass and take tall plants above them away cleanly", async () => {
  // Seagrass over the whole sea floor and grass all over the land: every chest has to clear a plant.
  await explore({ "superloot:cave_chests": "off", "superloot:surface_chests": "high" }, true, () => {
    for (let x = 0; x < 256; x++) {
      for (let z = 0; z < 256; z++) {
        if (x >= 128) mock.setBlockType(x, 46, z, "minecraft:seagrass");
        else mock.setBlockType(x, 64, z, "minecraft:short_grass");
      }
    }
  });
  const s = surface(mock.chests().filter(inArea));
  assert.ok(s.length >= 2);
  for (const c of s) {
    assert.ok(c.y === 64 || c.y === 46, `y ${c.y}`);
    if (c.y === 46) assert.ok(mock.isWaterlogged(c.x, c.y, c.z), "seagrass counts as water");
  }
});

rmSync(work, { recursive: true, force: true });
console.log(`\n${passed} checks passed`);
