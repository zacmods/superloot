// A small imitation of @minecraft/server with a simple generated Overworld, enough to run SuperLoot in Node.
//
// Terrain (unless a test overrides blocks): stone up to y=60, dirt 61-62, grass at 63, air above. Chunk columns with
// x from 128 to 255 are ocean instead: sand floor at y=45, water up to y=62. Under everything is one big cave:
// air from y=-30 to y=-22 (9 tall) on a stone floor, the kind of room the large-cave test looks for.
export const LiquidType = { Water: "Water" };
export const terrain = { caveTop: -22, caveBottom: -30, oceanFrom: 128, oceanTo: 256, lavaIn: null };

const overrides = new Map();
const waterlogged = new Set();
const states = new Map();
const key = (x, y, z) => `${x},${y},${z}`;

function base(x, y, z) {
  const ocean = x >= terrain.oceanFrom && x < terrain.oceanTo;
  if (y >= terrain.caveBottom && y <= terrain.caveTop) {
    if (terrain.lavaIn && terrain.lavaIn(x, y, z)) return "minecraft:lava";
    return "minecraft:air";
  }
  if (ocean) {
    if (y <= 44) return "minecraft:stone";
    if (y === 45) return "minecraft:sand";
    if (y <= 62) return "minecraft:water";
    return "minecraft:air";
  }
  if (y <= 60) return "minecraft:stone";
  if (y <= 62) return "minecraft:dirt";
  if (y === 63) return "minecraft:grass_block";
  return "minecraft:air";
}
export function typeAt(x, y, z) {
  return overrides.get(key(x, y, z)) ?? base(x, y, z);
}
export function setBlockType(x, y, z, t) {
  overrides.set(key(x, y, z), t);
  states.delete(key(x, y, z));
  waterlogged.delete(key(x, y, z));
}
export function reset() {
  intervals.length = 0;
  jobs.length = 0;
  loadHandlers.length = 0;
  lootRolls.length = 0;
  system.currentTick = 0;
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(terrain, { lavaIn: null });
  overrides.clear();
  waterlogged.clear();
  states.clear();
  containers.clear();
  dynamic.clear();
}
export const isWaterlogged = (x, y, z) => waterlogged.has(key(x, y, z));
export const stateAt = (x, y, z) => states.get(key(x, y, z));

/** Every chest that's been placed: [{ x, y, z }] */
export function chests() {
  const out = [];
  for (const [k, t] of overrides) {
    if (t === "minecraft:chest") {
      const [x, y, z] = k.split(",").map(Number);
      out.push({ x, y, z, items: containers.get(k)?.slots.filter(Boolean) ?? [] });
    }
  }
  return out;
}

const SOFT = /short_grass|tall_grass|fern|dandelion|poppy|seagrass|kelp|snow_layer|deadbush/;

class Container {
  constructor(size) { this.size = size; this.slots = new Array(size).fill(undefined); }
  getItem(i) { return this.slots[i]; }
  setItem(i, s) { this.slots[i] = s; }
  addItem(s) { const i = this.slots.findIndex((x) => !x); if (i >= 0) this.slots[i] = s; }
}
const containers = new Map();

export class Block {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; this.location = { x, y, z }; }
  get typeId() { return typeAt(this.x, this.y, this.z); }
  get isAir() { return this.typeId === "minecraft:air"; }
  get isLiquid() { return /water|lava/.test(this.typeId); }
  get isWaterlogged() { return waterlogged.has(key(this.x, this.y, this.z)); }
  above() { return new Block(this.x, this.y + 1, this.z); }
  below() { return new Block(this.x, this.y - 1, this.z); }
  canBeDestroyedByLiquidSpread() { return SOFT.test(this.typeId); }
  setType(t) { setBlockType(this.x, this.y, this.z, t); }
  setPermutation(p) {
    setBlockType(this.x, this.y, this.z, p.type);
    states.set(key(this.x, this.y, this.z), p.states);
    if (p.type === "minecraft:chest") containers.set(key(this.x, this.y, this.z), new Container(27));
  }
  setWaterlogged(v) { if (v) waterlogged.add(key(this.x, this.y, this.z)); }
  getComponent(id) {
    const c = containers.get(key(this.x, this.y, this.z));
    return id === "minecraft:inventory" && c ? { container: c } : undefined;
  }
}

export const BlockPermutation = { resolve: (type, states) => ({ type, states }) };
export class BlockVolume {
  constructor(from, to) { this.from = from; this.to = to; }
}

export const dimension = {
  id: "minecraft:overworld",
  heightRange: { min: -64, max: 320 },
  getBlock({ x, y, z }) { return new Block(Math.floor(x), Math.floor(y), Math.floor(z)); },
  getTopmostBlock({ x, z }) {
    for (let y = 319; y >= -64; y--) if (typeAt(x, y, z) !== "minecraft:air") return new Block(x, y, z);
    return undefined;
  },
  isChunkLoaded() { return true; },
  getBlocks(volume, { includeTypes }) {
    const { from, to } = volume;
    const want = new Set(includeTypes);
    return {
      *getBlockLocationIterator() {
        for (let y = from.y; y <= to.y; y++)
          for (let z = from.z; z <= to.z; z++)
            for (let x = from.x; x <= to.x; x++) if (want.has(typeAt(x, y, z))) yield { x, y, z };
      },
    };
  },
};

// ------------------------------------------------------------------ world
const dynamic = new Map();
export const settings = {};
export const players = [];
export const lootRolls = [];
const loadHandlers = [];
export const world = {
  seed: "12345",
  getPackSettings: () => ({ ...settings }),
  getDynamicProperty: (k) => dynamic.get(k),
  setDynamicProperty: (k, v) => dynamic.set(k, v),
  getDynamicPropertyIds: () => [...dynamic.keys()],
  getPlayers: () => players,
  getDimension: () => dimension,
  afterEvents: { worldLoad: { subscribe: (h) => loadHandlers.push(h) } },
  getLootTableManager: () => ({
    getLootTable: (path) => (["superloot/common", "superloot/rare"].includes(path) ? { path } : undefined),
    generateLootFromTable: (table) => {
      lootRolls.push(table.path);
      return [{ typeId: `${table.path}:item1` }, { typeId: `${table.path}:item2` }];
    },
  }),
};
export function loadWorld() { loadHandlers.forEach((h) => h({})); }

// ------------------------------------------------------------------ system
const intervals = [];
const jobs = [];
export const system = {
  currentTick: 0,
  runInterval: (fn, every = 1) => intervals.push({ fn, every }),
  runJob: (gen) => jobs.push(gen),
};
/** Ticks the game: intervals, then each running job one step. */
export function step(n = 1) {
  for (let i = 0; i < n; i++) {
    system.currentTick++;
    for (const { fn, every } of intervals) if (system.currentTick % every === 0) fn();
    for (const gen of [...jobs]) if (gen.next().done) jobs.splice(jobs.indexOf(gen), 1);
  }
}
/** Puts the (only) player at a chunk position. */
export function playerAtChunk(cx, cz) {
  players.length = 0;
  players.push({ dimension: { id: "minecraft:overworld" }, location: { x: cx * 16 + 8, y: 64, z: cz * 16 + 8 } });
}
