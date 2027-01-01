// @ts-check
/**
 * SuperLoot for Minecraft Bedrock Edition.
 *
 * Puts loot chests in the Overworld, on the surface (on land, or on the sea/lake/river floor) and
 * in large caves, and in the open parts of the Nether. Each dimension is split into areas: 256x256
 * blocks (16x16 chunks) in the Overworld, 128x128 blocks (8x8 chunks) in the Nether. The first time a
 * player comes near an area, SuperLoot decides how many chests the area gets (using the pack
 * settings at that moment) and saves that plan in the world. Chests are then placed as the
 * chunks they belong to are loaded, a few chunks away from players.
 *
 * Bedrock add-ons can't hook into world generation from a script, so chests are placed into
 * chunks after they load rather than while they generate.
 */
import { world, system, BlockPermutation, BlockVolume, LiquidType } from "@minecraft/server";

// ---------------------------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {"s" | "k" | "n"} Kind  surface, cave or Nether chest
 * @typedef {{ id: string, areaChunks: number, propPrefix: string, salt: number, kinds: Kind[], tallSpaces: boolean, loot: [string, string] }} Dim
 */

/**
 * The dimensions SuperLoot works in. `areaChunks` is the side of an area in chunks, `loot` the common and rare tables.
 * Nether areas are smaller because fog, walls and several levels of terrain hide most chests there. `tallSpaces`
 * puts chests where the open space is tallest, so they can be seen from further away.
 * @type {Dim[]}
 */
const DIMENSIONS = [
	{ id: "minecraft:overworld", areaChunks: 16, propPrefix: "superloot:area:", salt: 0, kinds: ["s", "k"], tallSpaces: false, loot: ["superloot/common", "superloot/rare"] },
	{ id: "minecraft:nether", areaChunks: 8, propPrefix: "superloot:nether:", salt: 0x4e455448, kinds: ["n"], tallSpaces: true, loot: ["superloot/nether_common", "superloot/nether_rare"] },
];

/** Each chest gets this many possible chunks; if one doesn't work out, the next is tried. */
const SURFACE_CANDIDATES = 4;
const CAVE_CANDIDATES = 8;

/** Chests are placed in chunks at least this far (in chunks) from every player, so they don't pop in right in front of you... */
const MIN_PLAYER_DISTANCE = 3;
/** ...and no farther than this, so the chunk is actually loaded. */
const MAX_PLAYER_DISTANCE = 8;

/** How often (in ticks, 20 per second) SuperLoot looks for work. */
const CHECK_INTERVAL = 20;

/** In "Mixed" loot mode, the chance a chest is a rare one. */
const MIXED_RARE_CHANCE = 0.25;

/** Chests per area for setting 0..3 (Off, Low, Medium, High). */
const AMOUNTS = [
	[0, 0],
	[0, 1],
	[1, 2],
	[2, 3],
];

// Surface search
const SURFACE_ATTEMPTS = 48;
const MAX_SCAN_DEPTH = 128;

// Large cave test: a 9x9x5 box sitting on the cave floor must have at least this many open (air/water) blocks.
const CAVE_MIN_DEPTH = 12;
const CAVE_MIN_HEADROOM = 4;
const CAVE_BOX_RADIUS = 4;
const CAVE_BOX_HEIGHT = 5;
const CAVE_MIN_OPEN_BLOCKS = 260;
const CAVE_SPOTS_TO_SCORE = 60;

// Where tall spaces are favored: how much each open block above a spot counts, and how far up to look.
const TALL_SPACE_WEIGHT = 5;
const TALL_SPACE_MAX_HEIGHT = 40;

const RETRY_COOLDOWN_TICKS = 200;

// ---------------------------------------------------------------------------------------------
// Block helpers
// ---------------------------------------------------------------------------------------------

const WATER_TYPES = ["minecraft:water", "minecraft:flowing_water"];
const LAVA_TYPES = ["minecraft:lava", "minecraft:flowing_lava"];
const OPEN_TYPES = ["minecraft:air", ...WATER_TYPES];

/** Plants that live in water (removing them leaves water behind). */
const WATER_PLANTS = new Set(["minecraft:kelp", "minecraft:seagrass", "minecraft:sea_pickle"]);

/** Soft blocks a chest may replace even though water doesn't wash them away. */
const EXTRA_SOFT = new Set(["minecraft:snow_layer", ...WATER_PLANTS]);

/** Things that aren't ground even though they're solid: parts of trees and huge fungi, cactus, bamboo, containers... */
const NOT_GROUND = /leaves|_log$|_wood$|_stem$|_hyphae$|mushroom_block|mangrove_roots|wart_block$|^minecraft:(cactus|bamboo|shroomlight|chest|trapped_chest|barrier|bedrock)$/;

/** @param {import("@minecraft/server").Block} b */
function isWater(b) {
	return WATER_TYPES.includes(b.typeId);
}

/** @param {import("@minecraft/server").Block} b */
function isLava(b) {
	return LAVA_TYPES.includes(b.typeId);
}

/** Air, water, or soft stuff like grass, flowers, seagrass or a snow layer. @param {import("@minecraft/server").Block} b */
function isSoft(b) {
	if (b.isAir || isWater(b) || EXTRA_SOFT.has(b.typeId)) {
		return true;
	}

	if (b.isLiquid) {
		return false; // lava
	}

	try {
		return b.canBeDestroyedByLiquidSpread(LiquidType.Water);
	} catch {
		return false;
	}
}

/** Solid ground a chest can sit on. Tree leaves and logs don't count, so chests end up under trees. @param {import("@minecraft/server").Block} b */
function isGround(b) {
	return !b.isAir && !b.isLiquid && !isSoft(b) && !NOT_GROUND.test(b.typeId);
}

/** @param {import("@minecraft/server").Block} b */
function canPutChestIn(b) {
	return !isLava(b) && isSoft(b);
}

/** @param {import("@minecraft/server").Block} b */
function holdsWater(b) {
	return isWater(b) || b.isWaterlogged || WATER_PLANTS.has(b.typeId);
}

/** Thrown when a chunk unloads while we're working on it; the job is tried again later. */
class NotReady extends Error {}

/**
 * @param {import("@minecraft/server").Dimension} dim
 * @param {import("@minecraft/server").Vector3} loc
 */
function blockAt(dim, loc) {
	let b;

	try {
		b = dim.getBlock(loc);
	} catch {
		throw new NotReady();
	}

	if (!b) {
		throw new NotReady();
	}

	return b;
}

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

function readSettings() {
	/** @type {Record<string, unknown>} */
	let s = {};

	try {
		s = world.getPackSettings();
	} catch {
		// Settings unavailable: use defaults.
	}

	return {
		surface: setting(s["superloot:surface_chests"], AMOUNT_OPTIONS, 0, 2),
		cave: setting(s["superloot:cave_chests"], AMOUNT_OPTIONS, 0, 2),
		nether: setting(s["superloot:nether_chests"], AMOUNT_OPTIONS, 0, 2),
		quality: setting(s["superloot:loot_quality"], QUALITY_OPTIONS, 1, 1),
	};
}

/** The settings' dropdown options, in order: chest amounts are 0..3, loot quality 1..3. */
const AMOUNT_OPTIONS = ["off", "low", "medium", "high"];
const QUALITY_OPTIONS = ["common", "mixed", "rare"];

/**
 * A dropdown setting's option as a number (`first` for the first option). Numbers are accepted too.
 * @param {unknown} value
 * @param {string[]} options
 * @param {number} first
 * @param {number} fallback
 */
function setting(value, options, first, fallback) {
	if (typeof value === "string") {
		const i = options.indexOf(value);
		return i >= 0 ? first + i : fallback;
	}

	const n = typeof value === "number" ? Math.round(value) : Number.NaN;
	return Number.isFinite(n) ? Math.min(first + options.length - 1, Math.max(first, n)) : fallback;
}

// ---------------------------------------------------------------------------------------------
// Repeatable randomness (from the world seed) for area plans
// ---------------------------------------------------------------------------------------------

let seedHash = 0;

/** @param {string} str */
function hashString(str) {
	let h = 2166136261;

	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}

	return h >>> 0;
}

/** @param {number} h */
function mix32(h) {
	h ^= h >>> 16;
	h = Math.imul(h, 0x85ebca6b);
	h ^= h >>> 13;
	h = Math.imul(h, 0xc2b2ae35);
	h ^= h >>> 16;
	return h >>> 0;
}

/** @param {number} seed */
function mulberry32(seed) {
	let a = seed | 0;

	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * @param {() => number} rng
 * @param {number} n
 */
function randInt(rng, n) {
	return Math.floor(rng() * n);
}

// ---------------------------------------------------------------------------------------------
// Area plans (saved in the world)
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {{ c: number[], r: number }} PlannedChest  candidate chunks (numbered from 0 within the area) and rare flag
 * @typedef {Partial<Record<Kind, PlannedChest[]>>} AreaPlan  chests still to place, by kind
 */

/** @type {Map<string, AreaPlan>} */
const planCache = new Map();

/**
 * @param {Dim} d
 * @param {number} ax
 * @param {number} az
 */
function propKey(d, ax, az) {
	return `${d.propPrefix}${ax}:${az}`;
}

/**
 * @param {Dim} d
 * @param {number} ax
 * @param {number} az
 * @returns {AreaPlan}
 */
function getPlan(d, ax, az) {
	const key = propKey(d, ax, az);
	const cached = planCache.get(key);

	if (cached) {
		return cached;
	}

	/** @type {AreaPlan | undefined} */
	let plan;
	const saved = world.getDynamicProperty(key);

	if (typeof saved === "string") {
		/** @type {Record<string, unknown>} */
		let parsed = {};

		try {
			parsed = JSON.parse(saved) ?? {};
		} catch {
			// Unreadable: treat the area as done.
		}

		plan = {};

		for (const kind of d.kinds) {
			const list = parsed[kind];
			plan[kind] = Array.isArray(list) ? list : [];
		}
	} else {
		plan = createPlan(d, ax, az);
		savePlan(d, ax, az, plan);
	}

	planCache.set(key, plan);

	if (planCache.size > 512) {
		planCache.clear();
		planCache.set(key, plan);
	}

	return plan;
}

/**
 * @param {Dim} d
 * @param {number} ax
 * @param {number} az
 * @param {AreaPlan} plan
 */
function savePlan(d, ax, az, plan) {
	world.setDynamicProperty(propKey(d, ax, az), JSON.stringify(plan));
}

/**
 * Works out how many chests an area gets and the chunks each one may go in.
 * @param {Dim} d
 * @param {number} ax
 * @param {number} az
 * @returns {AreaPlan}
 */
function createPlan(d, ax, az) {
	const settings = readSettings();
	const rng = mulberry32(mix32(seedHash ^ Math.imul(ax, 0x27d4eb2d) ^ Math.imul(az, 0x165667b1) ^ 0x53555052 ^ d.salt));
	const used = new Set();

	/** @param {number} amount @param {number} candidates */
	const makeChests = (amount, candidates) => {
		const [min, max] = AMOUNTS[amount];
		const count = min + randInt(rng, max - min + 1);
		/** @type {PlannedChest[]} */
		const chests = [];

		for (let i = 0; i < count; i++) {
			/** @type {number[]} */
			const c = [];

			while (c.length < candidates) {
				const idx = randInt(rng, d.areaChunks * d.areaChunks);

				if (!used.has(idx)) {
					used.add(idx);
					c.push(idx);
				}
			}

			const rare = settings.quality === 3 || (settings.quality === 2 && rng() < MIXED_RARE_CHANCE);
			chests.push({ c, r: rare ? 1 : 0 });
		}

		return chests;
	};

	const amounts = { s: settings.surface, k: settings.cave, n: settings.nether };
	/** @type {AreaPlan} */
	const plan = {};

	for (const kind of d.kinds) {
		plan[kind] = makeChests(amounts[kind], kind === "s" ? SURFACE_CANDIDATES : CAVE_CANDIDATES);
	}

	return plan;
}

// ---------------------------------------------------------------------------------------------
// Finding work near players
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {{ d: Dim, ax: number, az: number, kind: Kind, chest: PlannedChest, idx: number, cx: number, cz: number }} Job
 */

let busy = false;
/** @type {Map<string, number>} */
const retryAfter = new Map();

/**
 * @param {import("@minecraft/server").Dimension} dim
 * @param {number} cx
 * @param {number} cz
 * @param {boolean} withNeighbors
 */
function chunkLoaded(dim, cx, cz, withNeighbors) {
	const r = withNeighbors ? 1 : 0;

	for (let dx = -r; dx <= r; dx++) {
		for (let dz = -r; dz <= r; dz++) {
			try {
				if (!dim.isChunkLoaded({ x: (cx + dx) * 16 + 8, y: 0, z: (cz + dz) * 16 + 8 })) {
					return false;
				}
			} catch {
				return false;
			}
		}
	}

	return true;
}

/**
 * @param {Dim} d
 * @param {import("@minecraft/server").Dimension} dim
 * @param {{ cx: number, cz: number }[]} players chunk positions of all players in this dimension
 * @returns {Job | undefined}
 */
function findWork(d, dim, players) {
	const now = system.currentTick;
	const AREA_CHUNKS = d.areaChunks;

	for (const p of players) {
		const ax0 = Math.floor((p.cx - MAX_PLAYER_DISTANCE) / AREA_CHUNKS);
		const ax1 = Math.floor((p.cx + MAX_PLAYER_DISTANCE) / AREA_CHUNKS);
		const az0 = Math.floor((p.cz - MAX_PLAYER_DISTANCE) / AREA_CHUNKS);
		const az1 = Math.floor((p.cz + MAX_PLAYER_DISTANCE) / AREA_CHUNKS);

		for (let ax = ax0; ax <= ax1; ax++) {
			for (let az = az0; az <= az1; az++) {
				const plan = getPlan(d, ax, az);

				for (const kind of d.kinds) {
					for (const chest of plan[kind] ?? []) {
						for (const idx of chest.c) {
							const cx = ax * AREA_CHUNKS + (idx % AREA_CHUNKS);
							const cz = az * AREA_CHUNKS + Math.floor(idx / AREA_CHUNKS);
							const dist = Math.max(Math.abs(cx - p.cx), Math.abs(cz - p.cz));

							if (dist < MIN_PLAYER_DISTANCE || dist > MAX_PLAYER_DISTANCE) {
								continue;
							}

							if (players.some((q) => Math.max(Math.abs(cx - q.cx), Math.abs(cz - q.cz)) < MIN_PLAYER_DISTANCE)) {
								continue;
							}

							const jobKey = `${kind}:${ax}:${az}:${idx}`;

							if ((retryAfter.get(jobKey) ?? 0) > now) {
								continue;
							}

							if (!chunkLoaded(dim, cx, cz, kind !== "s")) {
								continue;
							}

							return { d, ax, az, kind, chest, idx, cx, cz };
						}
					}
				}
			}
		}
	}

	return undefined;
}

/**
 * @param {Job} job
 * @param {"placed" | "failed" | "retry"} result
 */
function finishJob(job, result) {
	if (result === "retry") {
		retryAfter.set(`${job.kind}:${job.ax}:${job.az}:${job.idx}`, system.currentTick + RETRY_COOLDOWN_TICKS);

		if (retryAfter.size > 1024) {
			retryAfter.clear();
		}

		return;
	}

	const plan = getPlan(job.d, job.ax, job.az);
	const list = plan[job.kind] ?? [];
	const i = list.indexOf(job.chest);

	if (i < 0) {
		return;
	}

	if (result === "placed") {
		list.splice(i, 1);
	} else {
		job.chest.c = job.chest.c.filter((c) => c !== job.idx);

		if (job.chest.c.length === 0) {
			list.splice(i, 1);
		}
	}

	savePlan(job.d, job.ax, job.az, plan);
}

/**
 * @param {import("@minecraft/server").Dimension} dim
 * @param {Job} job
 * @returns {Generator<void, void, void>}
 */
function* runJob(dim, job) {
	/** @type {"placed" | "failed" | "retry"} */
	let result = "failed";

	try {
		result = job.kind === "s" ? yield* placeSurfaceChest(dim, job) : yield* placeCaveChest(dim, job);
	} catch (e) {
		if (e instanceof NotReady) {
			result = "retry";
		} else {
			console.warn(`[SuperLoot] Problem placing a chest near chunk ${job.cx}, ${job.cz}: ${e}`);
			result = "failed";
		}
	} finally {
		try {
			finishJob(job, result);
		} finally {
			busy = false;
		}
	}
}

// ---------------------------------------------------------------------------------------------
// Surface chests
// ---------------------------------------------------------------------------------------------

/**
 * @param {import("@minecraft/server").Dimension} dim
 * @param {Job} job
 * @returns {Generator<void, "placed" | "failed", void>}
 */
function* placeSurfaceChest(dim, job) {
	for (let attempt = 0; attempt < SURFACE_ATTEMPTS; attempt++) {
		const x = job.cx * 16 + randInt(Math.random, 16);
		const z = job.cz * 16 + randInt(Math.random, 16);
		const spot = findSurfaceSpot(dim, x, z);

		if (spot) {
			placeChest(spot, job.d.loot[job.chest.r]);
			return "placed";
		}

		if (attempt % 8 === 7) {
			yield;
		}
	}

	return "failed";
}

/**
 * Finds the block just above the ground at this column: on land that's the grass/sand/stone surface
 * (under any trees); in water it's the sea, lake or river floor. Undefined if the spot is no good.
 * @param {import("@minecraft/server").Dimension} dim
 * @param {number} x
 * @param {number} z
 */
function findSurfaceSpot(dim, x, z) {
	let top;

	try {
		top = dim.getTopmostBlock({ x, z });
	} catch {
		throw new NotReady();
	}

	if (!top) {
		return undefined;
	}

	const minY = Math.max(dim.heightRange.min, top.y - MAX_SCAN_DEPTH);

	for (let y = top.y; y >= minY; y--) {
		const b = blockAt(dim, { x, y, z });

		if (isLava(b)) {
			return undefined;
		}

		if (isGround(b)) {
			const target = b.above();
			return target && canPutChestIn(target) ? target : undefined;
		}
	}

	return undefined;
}

// ---------------------------------------------------------------------------------------------
// Cave chests
// ---------------------------------------------------------------------------------------------

/**
 * Looks for the roomiest spot on a large cave's floor in this chunk. The Nether works the same way: it's one
 * big cave under a bedrock roof.
 * @param {import("@minecraft/server").Dimension} dim
 * @param {Job} job
 * @returns {Generator<void, "placed" | "failed", void>}
 */
function* placeCaveChest(dim, job) {
	const R = CAVE_BOX_RADIUS;
	const chunkX = job.cx * 16;
	const chunkZ = job.cz * 16;
	const minX = chunkX - R;
	const minZ = chunkZ - R;
	const W = 16 + 2 * R;

	// Surface height of each column, so we only look well underground.
	const tops = new Int32Array(256);
	let highest = dim.heightRange.min;

	for (let dx = 0; dx < 16; dx++) {
		for (let dz = 0; dz < 16; dz++) {
			let top;

			try {
				top = dim.getTopmostBlock({ x: chunkX + dx, z: chunkZ + dz });
			} catch {
				throw new NotReady();
			}

			const y = top ? top.y : dim.heightRange.min;
			tops[dx * 16 + dz] = y;
			highest = Math.max(highest, y);
		}
	}

	yield;

	const yBottom = dim.heightRange.min + 2;
	const yTop = highest - CAVE_MIN_DEPTH + CAVE_BOX_HEIGHT;

	if (yTop - yBottom < CAVE_BOX_HEIGHT + 2) {
		return "failed";
	}

	const H = yTop - yBottom + 1;
	// 0 = something else (stone, dirt...), 1 = open (air or water), 2 = lava
	const grid = new Uint8Array(W * W * H);
	/** @param {number} x @param {number} y @param {number} z */
	const at = (x, y, z) => {
		if (y < yBottom || y > yTop) {
			return 0;
		}

		return grid[(y - yBottom) * W * W + (z - minZ) * W + (x - minX)];
	};

	for (let y0 = yBottom; y0 <= yTop; y0 += 16) {
		const y1 = Math.min(y0 + 15, yTop);
		const volume = new BlockVolume({ x: minX, y: y0, z: minZ }, { x: minX + W - 1, y: y1, z: minZ + W - 1 });

		for (const [types, value] of /** @type {const} */ ([
			[OPEN_TYPES, 1],
			[LAVA_TYPES, 2],
		])) {
			let found;

			try {
				found = dim.getBlocks(volume, { includeTypes: [...types] }, false);
			} catch {
				throw new NotReady();
			}

			for (const loc of found.getBlockLocationIterator()) {
				grid[(loc.y - yBottom) * W * W + (loc.z - minZ) * W + (loc.x - minX)] = value;
			}
		}

		yield;
	}

	// Floor spots: open with headroom, sitting on something that isn't open or lava.
	/** @type {{ x: number, y: number, z: number }[]} */
	const floors = [];

	for (let dx = 0; dx < 16; dx++) {
		for (let dz = 0; dz < 16; dz++) {
			const x = chunkX + dx;
			const z = chunkZ + dz;
			const maxY = Math.min(tops[dx * 16 + dz] - CAVE_MIN_DEPTH, yTop - CAVE_MIN_HEADROOM);

			for (let y = yBottom + 1; y <= maxY; y++) {
				if (at(x, y - 1, z) !== 0 || at(x, y, z) !== 1) {
					continue;
				}

				let room = true;

				for (let h = 1; h < CAVE_MIN_HEADROOM; h++) {
					if (at(x, y + h, z) !== 1) {
						room = false;
						break;
					}
				}

				if (room) {
					floors.push({ x, y, z });
				}
			}
		}
	}

	yield;

	// Shuffle, then score a sample with the large-cave box test.
	for (let i = floors.length - 1; i > 0; i--) {
		const j = randInt(Math.random, i + 1);
		[floors[i], floors[j]] = [floors[j], floors[i]];
	}

	/** @type {{ pos: { x: number, y: number, z: number }, score: number }[]} */
	const scored = [];

	for (const pos of floors.slice(0, CAVE_SPOTS_TO_SCORE)) {
		let open = 0;
		let lava = false;

		for (let dy = 0; dy < CAVE_BOX_HEIGHT && !lava; dy++) {
			for (let ox = -R; ox <= R && !lava; ox++) {
				for (let oz = -R; oz <= R; oz++) {
					const v = at(pos.x + ox, pos.y + dy, pos.z + oz);

					if (v === 2) {
						lava = true;
						break;
					}

					if (v === 1) {
						open++;
					}
				}
			}
		}

		if (!lava && open >= CAVE_MIN_OPEN_BLOCKS) {
			let score = open;

			if (job.d.tallSpaces) {
				let height = 0;

				while (height < TALL_SPACE_MAX_HEIGHT && at(pos.x, pos.y + height + 1, pos.z) === 1) {
					height++;
				}

				score += TALL_SPACE_WEIGHT * height;
			}

			scored.push({ pos, score });
		}
	}

	scored.sort((a, b) => b.score - a.score);

	// Check the best few with real blocks before placing.
	for (const { pos } of scored.slice(0, 5)) {
		const target = blockAt(dim, pos);
		const below = target.below();

		if (below && isGround(below) && canPutChestIn(target)) {
			placeChest(target, job.d.loot[job.chest.r]);
			return "placed";
		}
	}

	return "failed";
}

// ---------------------------------------------------------------------------------------------
// Placing a chest
// ---------------------------------------------------------------------------------------------

const DIRECTIONS = ["north", "south", "east", "west"];

/**
 * @param {import("@minecraft/server").Block} block
 * @param {string} lootTable
 */
function placeChest(block, lootTable) {
	const underWater = holdsWater(block);

	// Remove the rest of any tall plant above (tall grass, kelp...) from the top down, so nothing pops off as items.
	/** @type {import("@minecraft/server").Block[]} */
	const above = [];
	let b = block.above();

	while (b && above.length < 32 && !b.isAir && !b.isLiquid && (isSoft(b) || WATER_PLANTS.has(b.typeId))) {
		above.push(b);
		b = b.above();
	}

	for (let i = above.length - 1; i >= 0; i--) {
		above[i].setType(holdsWater(above[i]) ? "minecraft:water" : "minecraft:air");
	}

	const facing = DIRECTIONS[randInt(Math.random, DIRECTIONS.length)];
	block.setPermutation(BlockPermutation.resolve("minecraft:chest", { "minecraft:cardinal_direction": facing }));

	if (underWater) {
		try {
			block.setWaterlogged(true);
		} catch {
			// Not critical: the chest just won't be waterlogged.
		}
	}

	fillChest(block, lootTable);
}

/**
 * Rolls the loot table and spreads the items across random slots, like vanilla chests.
 * @param {import("@minecraft/server").Block} block
 * @param {string} lootTable
 */
function fillChest(block, lootTable) {
	const container = block.getComponent("minecraft:inventory")?.container;

	if (!container) {
		return;
	}

	const manager = world.getLootTableManager();
	const table = manager.getLootTable(lootTable);

	if (!table) {
		console.warn("[SuperLoot] Loot table missing: " + lootTable);
		return;
	}

	const items = manager.generateLootFromTable(table) ?? [];

	for (const item of items) {
		/** @type {number[]} */
		const free = [];

		for (let slot = 0; slot < container.size; slot++) {
			if (!container.getItem(slot)) {
				free.push(slot);
			}
		}

		if (free.length === 0) {
			container.addItem(item);
			continue;
		}

		container.setItem(free[randInt(Math.random, free.length)], item);
	}
}

// ---------------------------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------------------------

let turn = 0;

function tick() {
	if (busy) {
		return;
	}

	const everyone = world.getPlayers();

	// Take turns on which dimension goes first, so players in one never hold up chests in the other.
	turn = (turn + 1) % DIMENSIONS.length;

	for (let i = 0; i < DIMENSIONS.length; i++) {
		const d = DIMENSIONS[(turn + i) % DIMENSIONS.length];
		const players = everyone
			.filter((p) => p.dimension.id === d.id)
			.map((p) => ({ cx: Math.floor(p.location.x / 16), cz: Math.floor(p.location.z / 16) }));

		if (players.length === 0) {
			continue;
		}

		const dim = world.getDimension(d.id);
		const job = findWork(d, dim, players);

		if (job) {
			busy = true;
			system.runJob(runJob(dim, job));
			return;
		}
	}
}

world.afterEvents.worldLoad.subscribe(() => {
	seedHash = hashString(world.seed);
	const s = readSettings();
	console.log(`[SuperLoot] Ready: surface chests ${s.surface}, cave chests ${s.cave}, Nether chests ${s.nether}, loot quality ${s.quality}`);

	system.runInterval(() => {
		try {
			tick();
		} catch (e) {
			busy = false;
			console.warn(`[SuperLoot] ${e}`);
		}
	}, CHECK_INTERVAL);
});
