package com.superloot.world;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.SplittableRandom;
import java.util.concurrent.ConcurrentHashMap;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.resources.ResourceKey;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.tags.BlockTags;
import net.minecraft.tags.FluidTags;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.NoiseColumn;
import net.minecraft.world.level.WorldGenLevel;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.ChestBlock;
import net.minecraft.world.level.block.entity.RandomizableContainerBlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.feature.Feature;
import net.minecraft.world.level.levelgen.feature.FeaturePlaceContext;
import net.minecraft.world.level.levelgen.feature.configurations.NoneFeatureConfiguration;
import net.minecraft.world.level.material.FluidState;

import com.superloot.SuperLoot;
import com.superloot.config.SuperLootConfig;

/**
 * Places SuperLoot chests: on the Overworld's surface, in its large caves, and in the open parts of the Nether.
 * What a dimension gets is set by its {@link DimensionProfile}.
 *
 * <p>The world is divided into a grid of areas (256x256 blocks in the Overworld, 128x128 in the Nether). For every area,
 * a plan is worked out from the world seed: how many chests it gets and which chunk each chest is in.
 * Because the plan depends only on the seed and the area's position, every chunk of an area agrees
 * on the same plan, no matter what order chunks are generated in.
 *
 * <p>This runs once per chunk, in the last decoration step, so trees, plants and snow are already there.
 */
public class LootChestFeature extends Feature<NoneFeatureConfiguration> {
	public static final LootChestFeature OVERWORLD = new LootChestFeature(DimensionProfile.OVERWORLD);
	public static final LootChestFeature NETHER = new LootChestFeature(DimensionProfile.NETHER);

	/** In "Mixed" loot mode, the chance a chest is a rare one. */
	private static final double MIXED_RARE_CHANCE = 0.25;

	// ---- Surface chests ----

	/** How many spots to try inside the chosen chunk before giving up on a surface chest. */
	private static final int SURFACE_ATTEMPTS = 48;

	/** How far down to look from the highest block (covers deep oceans and tall trees). */
	private static final int MAX_SCAN_DEPTH = 128;

	// ---- Cave chests ----

	/** How many chunks of the area are checked (cheaply) for a big cave before settling on one for each cave chest. */
	private static final int CAVE_CANDIDATE_CHUNKS = 6;

	/** A cave spot must be at least this many blocks below the surface, so it's really underground. */
	private static final int CAVE_MIN_DEPTH = 12;

	/** Room needed above the chest's floor spot, in blocks. */
	private static final int CAVE_MIN_HEADROOM = 4;

	/**
	 * "Large cave" test: around the floor spot, a box 9 wide x 9 long x 5 tall (405 blocks)
	 * must be at least this many blocks of open space (air or water). Narrow tunnels don't pass.
	 */
	private static final int CAVE_BOX_RADIUS = 4;
	private static final int CAVE_BOX_HEIGHT = 5;
	private static final int CAVE_MIN_OPEN_BLOCKS = 260;

	/** How many floor spots get the full "large cave" test (the best one wins). */
	private static final int CAVE_SPOTS_TO_SCORE = 40;

	/** Where tall spaces are favored: how much each open block above the spot counts, and how far up to look. */
	private static final int TALL_SPACE_WEIGHT = 5;
	private static final int TALL_SPACE_MAX_HEIGHT = 40;

	/** Cave plans are worked out once per area and remembered (cleared if it grows large). */
	private static final Map<CavePlanKey, int[]> CAVE_PLANS = new ConcurrentHashMap<>();
	private static final int CAVE_PLAN_CACHE_LIMIT = 4096;

	/** Includes the dimension: the same area coordinates exist in every dimension, each with its own caves. */
	private record CavePlanKey(ResourceKey<Level> dimension, DimensionProfile profile, long seed, int areaX, int areaZ, SuperLootConfig.ChestAmount amount) {
	}

	/** What this feature does; there's one feature for each dimension. */
	private final DimensionProfile profile;

	// Before 26.3 a feature is a class that takes its configuration codec.
	private LootChestFeature(DimensionProfile profile) {
		super(NoneFeatureConfiguration.CODEC);
		this.profile = profile;
	}

	@Override
	public boolean place(final FeaturePlaceContext<NoneFeatureConfiguration> context) {
		final WorldGenLevel level = context.level();
		final ChunkGenerator chunkGenerator = context.chunkGenerator();
		final RandomSource random = context.random();
		final BlockPos origin = context.origin();
		int chunkX = origin.getX() >> 4;
		int chunkZ = origin.getZ() >> 4;
		int areaSize = profile.areaSizeInChunks();
		int areaX = Math.floorDiv(chunkX, areaSize);
		int areaZ = Math.floorDiv(chunkZ, areaSize);
		int chunkIndexInArea = Math.floorMod(chunkX, areaSize) + Math.floorMod(chunkZ, areaSize) * areaSize;

		boolean placedAny = false;

		if (profile.hasSurfaceChests()) {
			placedAny = placeSurfaceChests(level, random, profile, areaX, areaZ, chunkIndexInArea, chunkX, chunkZ);
		}

		placedAny |= placeCaveChests(level, chunkGenerator, random, profile, areaX, areaZ, chunkIndexInArea, chunkX, chunkZ);
		return placedAny;
	}

	// =====================================================================================
	// Surface
	// =====================================================================================

	private static boolean placeSurfaceChests(WorldGenLevel level, RandomSource random, DimensionProfile profile, int areaX, int areaZ, int chunkIndexInArea, int chunkX, int chunkZ) {
		long areaSeed = areaSeed(level.getSeed(), areaX, areaZ, 0x5355504552L ^ profile.seedSalt()); // "SUPER"
		SplittableRandom areaRandom = new SplittableRandom(areaSeed);

		SuperLootConfig.ChestAmount amount = SuperLootConfig.surfaceChestAmount();
		int chestCount = rollCount(areaRandom, amount);
		int[] chestChunks = pickDistinctChunks(areaRandom, chestCount, profile.areaSizeInChunks());

		boolean placedAny = false;

		for (int i = 0; i < chestCount; i++) {
			if (chestChunks[i] != chunkIndexInArea) {
				continue;
			}

			SplittableRandom chestRandom = new SplittableRandom(areaSeed ^ ((i + 1) * 0x9E3779B97F4A7C15L));
			placedAny |= tryPlaceSurfaceChest(level, random, chestRandom, profile, chunkX << 4, chunkZ << 4);
		}

		return placedAny;
	}

	private static boolean tryPlaceSurfaceChest(WorldGenLevel level, RandomSource random, SplittableRandom chestRandom, DimensionProfile profile, int chunkMinX, int chunkMinZ) {
		ResourceLocation lootTable = chooseLootTable(chestRandom, profile);

		for (int attempt = 0; attempt < SURFACE_ATTEMPTS; attempt++) {
			int x = chunkMinX + chestRandom.nextInt(16);
			int z = chunkMinZ + chestRandom.nextInt(16);
			BlockPos spot = findSurfaceSpot(level, x, z);

			if (spot != null) {
				placeChest(level, random, spot, lootTable);
				return true;
			}
		}

		SuperLoot.LOGGER.debug("No room for a surface chest in chunk at {}, {}", chunkMinX, chunkMinZ);
		return false;
	}

	/**
	 * Finds the block just above the ground at this column: on land that is the grass/sand/stone surface
	 * (under any trees), and in water it is the sea, lake or river floor.
	 * Returns null if the spot is no good (for example a lava lake).
	 */
	private static BlockPos findSurfaceSpot(WorldGenLevel level, int x, int z) {
		int top = level.getHeight(Heightmap.Types.WORLD_SURFACE, x, z);
		int bottom = Math.max(level.getMinBuildHeight(), top - MAX_SCAN_DEPTH);
		BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();

		for (int y = top - 1; y >= bottom; y--) {
			BlockState state = level.getBlockState(pos.set(x, y, z));

			if (state.getFluidState().is(FluidTags.LAVA)) {
				return null;
			}

			if (isGround(state)) {
				BlockPos target = new BlockPos(x, y + 1, z);

				if (target.getY() > (level.getMaxBuildHeight() - 1)) {
					return null;
				}

				return canPutChestIn(level.getBlockState(target)) ? target : null;
			}
		}

		return null;
	}

	// =====================================================================================
	// Caves
	// =====================================================================================

	private static boolean placeCaveChests(WorldGenLevel level, ChunkGenerator generator, RandomSource random, DimensionProfile profile, int areaX, int areaZ, int chunkIndexInArea, int chunkX, int chunkZ) {
		SuperLootConfig.ChestAmount amount = profile.caveChestAmount();

		if (amount.max == 0) {
			return false;
		}

		long areaSeed = areaSeed(level.getSeed(), areaX, areaZ, 0x434156455L ^ profile.seedSalt()); // "CAVE"
		int[] chestChunks = cavePlan(level, generator, profile, areaSeed, areaX, areaZ, amount);

		boolean placedAny = false;

		for (int i = 0; i < chestChunks.length; i++) {
			if (chestChunks[i] != chunkIndexInArea) {
				continue;
			}

			SplittableRandom chestRandom = new SplittableRandom(areaSeed ^ ((i + 1) * 0xD1B54A32D192ED03L));
			placedAny |= tryPlaceCaveChest(level, random, chestRandom, profile, chunkX << 4, chunkZ << 4);
		}

		return placedAny;
	}

	/**
	 * Decides which chunk of the area each cave chest goes in. For each chest, a few chunks are checked
	 * with a quick look at the terrain shape (without generating anything); the first one that seems to
	 * have a big open cave is used. If none do, the first chunk is used anyway, since the quick look can
	 * miss some caves.
	 */
	private static int[] cavePlan(WorldGenLevel level, ChunkGenerator generator, DimensionProfile profile, long areaSeed, int areaX, int areaZ, SuperLootConfig.ChestAmount amount) {
		CavePlanKey key = new CavePlanKey(level.getLevel().dimension(), profile, level.getSeed(), areaX, areaZ, amount);
		int[] plan = CAVE_PLANS.get(key);

		if (plan != null) {
			return plan;
		}

		SplittableRandom areaRandom = new SplittableRandom(areaSeed);
		int chestCount = rollCount(areaRandom, amount);
		int areaSize = profile.areaSizeInChunks();
		int[] candidates = pickDistinctChunks(areaRandom, chestCount * CAVE_CANDIDATE_CHUNKS, areaSize);
		plan = new int[chestCount];

		RandomState randomState = level.getLevel().getChunkSource().randomState();

		for (int i = 0; i < chestCount; i++) {
			int first = i * CAVE_CANDIDATE_CHUNKS;
			plan[i] = candidates[first];

			for (int c = first; c < first + CAVE_CANDIDATE_CHUNKS; c++) {
				int chunkX = areaX * areaSize + candidates[c] % areaSize;
				int chunkZ = areaZ * areaSize + candidates[c] / areaSize;

				if (terrainSuggestsBigCave(level, generator, randomState, profile, chunkX, chunkZ)) {
					plan[i] = candidates[c];
					break;
				}
			}
		}

		if (CAVE_PLANS.size() > CAVE_PLAN_CACHE_LIMIT) {
			CAVE_PLANS.clear();
		}

		CAVE_PLANS.put(key, plan);
		return plan;
	}

	/** Quick check of a few columns of a chunk's terrain shape for a tall open space well below the surface. */
	private static boolean terrainSuggestsBigCave(WorldGenLevel level, ChunkGenerator generator, RandomState randomState, DimensionProfile profile, int chunkX, int chunkZ) {
		int[][] offsets = {{8, 8}, {3, 3}, {12, 12}, {3, 12}, {12, 3}};

		for (int[] offset : offsets) {
			int x = (chunkX << 4) + offset[0];
			int z = (chunkZ << 4) + offset[1];
			NoiseColumn column = generator.getBaseColumn(x, z, level, randomState);

			// Find the surface of this column.
			int surface = (level.getMaxBuildHeight() - 1);

			while (surface > level.getMinBuildHeight() && isOpen(column.getBlock(surface))) {
				surface--;
			}

			// Look for a run of open space at least as tall as the large-cave test needs, sitting on solid ground.
			int openRun = 0;
			boolean onLava = false;

			for (int y = level.getMinBuildHeight() + 2; y <= surface - CAVE_MIN_DEPTH; y++) {
				BlockState state = column.getBlock(y);

				if (state.isAir()) {
					openRun++;

					// Open space over a lava sea has no floor to put a chest on.
					if (openRun >= profile.minOpenHeight() && !(onLava && profile.avoidsLavaSeas())) {
						return true;
					}
				} else {
					openRun = 0;
					onLava = state.getFluidState().is(FluidTags.LAVA);
				}
			}
		}

		return false;
	}

	private static boolean tryPlaceCaveChest(WorldGenLevel level, RandomSource random, SplittableRandom chestRandom, DimensionProfile profile, int chunkMinX, int chunkMinZ) {
		ResourceLocation lootTable = chooseLootTable(chestRandom, profile);
		List<BlockPos> floors = findCaveFloors(level, chunkMinX, chunkMinZ);

		// Shuffle (repeatably), then give the large-cave test to a sample of them and keep the roomiest.
		for (int i = floors.size() - 1; i > 0; i--) {
			int j = chestRandom.nextInt(i + 1);
			BlockPos tmp = floors.get(i);
			floors.set(i, floors.get(j));
			floors.set(j, tmp);
		}

		BlockPos best = null;
		int bestScore = CAVE_MIN_OPEN_BLOCKS - 1;

		for (int i = 0; i < Math.min(floors.size(), CAVE_SPOTS_TO_SCORE); i++) {
			BlockPos spot = floors.get(i);
			int score = openSpaceAround(level, spot);

			// In the Nether nearly every spot is roomy, so also favor tall open space, where a chest can be seen from afar.
			if (score >= CAVE_MIN_OPEN_BLOCKS && profile.prefersTallSpaces()) {
				score += TALL_SPACE_WEIGHT * openHeightAbove(level, spot);
			}

			if (score > bestScore) {
				bestScore = score;
				best = spot;
			}
		}

		if (best == null) {
			SuperLoot.LOGGER.debug("No large cave for a chest in chunk at {}, {}", chunkMinX, chunkMinZ);
			return false;
		}

		placeChest(level, random, best, lootTable);
		return true;
	}

	/**
	 * Lists cave floor spots in this chunk: an open block (air or water) sitting on solid ground,
	 * with room above it, well below the surface. Every other column is checked to keep this quick.
	 */
	private static List<BlockPos> findCaveFloors(WorldGenLevel level, int chunkMinX, int chunkMinZ) {
		List<BlockPos> floors = new ArrayList<>();
		BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
		int minY = level.getMinBuildHeight() + 2;

		for (int dx = 0; dx < 16; dx += 2) {
			for (int dz = 0; dz < 16; dz += 2) {
				int x = chunkMinX + dx;
				int z = chunkMinZ + dz;
				int maxY = level.getHeight(Heightmap.Types.WORLD_SURFACE, x, z) - CAVE_MIN_DEPTH;
				boolean belowIsGround = false;

				for (int y = minY; y <= maxY; y++) {
					BlockState state = level.getBlockState(pos.set(x, y, z));

					if (belowIsGround && canPutChestIn(state) && hasHeadroom(level, x, y, z)) {
						floors.add(new BlockPos(x, y, z));
					}

					belowIsGround = isGround(state);
				}
			}
		}

		return floors;
	}

	private static boolean hasHeadroom(WorldGenLevel level, int x, int y, int z) {
		BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();

		for (int dy = 1; dy < CAVE_MIN_HEADROOM; dy++) {
			if (!isOpen(level.getBlockState(pos.set(x, y + dy, z)))) {
				return false;
			}
		}

		return true;
	}

	/** How many blocks above the spot are open before the first ceiling, up to a limit. */
	private static int openHeightAbove(WorldGenLevel level, BlockPos floor) {
		BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();

		for (int dy = 1; dy <= TALL_SPACE_MAX_HEIGHT; dy++) {
			if (!isOpen(level.getBlockState(pos.set(floor.getX(), floor.getY() + dy, floor.getZ())))) {
				return dy - 1;
			}
		}

		return TALL_SPACE_MAX_HEIGHT;
	}

	/** Counts open blocks in a 9x9x5 box sitting on the floor spot. Returns 0 if there's lava nearby. */
	private static int openSpaceAround(WorldGenLevel level, BlockPos floor) {
		BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
		int open = 0;

		for (int dy = 0; dy < CAVE_BOX_HEIGHT; dy++) {
			for (int dx = -CAVE_BOX_RADIUS; dx <= CAVE_BOX_RADIUS; dx++) {
				for (int dz = -CAVE_BOX_RADIUS; dz <= CAVE_BOX_RADIUS; dz++) {
					BlockState state = level.getBlockState(pos.set(floor.getX() + dx, floor.getY() + dy, floor.getZ() + dz));

					if (state.getFluidState().is(FluidTags.LAVA)) {
						return 0;
					}

					if (isOpen(state)) {
						open++;
					}
				}
			}
		}

		return open;
	}

	// =====================================================================================
	// Shared
	// =====================================================================================

	/** Air (including cave air) or water, i.e. space you could stand or swim in. */
	private static boolean isOpen(BlockState state) {
		return state.isAir() || (state.getFluidState().is(FluidTags.WATER) && !state.isSolid());
	}

	/** Solid ground a chest can sit on. Parts of trees and huge fungi don't count, so chests end up under them. */
	private static boolean isGround(BlockState state) {
		return state.isSolid()
				&& !state.canBeReplaced()
				&& !state.is(BlockTags.LEAVES)
				&& !state.is(BlockTags.LOGS)
				&& !state.is(BlockTags.WART_BLOCKS)
				&& !state.is(Blocks.SHROOMLIGHT)
				&& state.getFluidState().isEmpty();
	}

	/** Air, water, or soft stuff like grass, flowers, seagrass, moss carpet or a snow layer. */
	private static boolean canPutChestIn(BlockState state) {
		if (state.getFluidState().is(FluidTags.LAVA)) {
			return false;
		}

		return state.isAir() || state.canBeReplaced();
	}

	private static ResourceLocation chooseLootTable(SplittableRandom chestRandom, DimensionProfile profile) {
		boolean rare = switch (SuperLootConfig.lootQuality()) {
			case COMMON -> false;
			case RARE -> true;
			case MIXED -> chestRandom.nextDouble() < MIXED_RARE_CHANCE;
		};
		return rare ? profile.rareLoot() : profile.commonLoot();
	}

	private static void placeChest(WorldGenLevel level, RandomSource random, BlockPos pos, ResourceLocation lootTable) {
		FluidState fluid = level.getFluidState(pos);
		boolean underWater = fluid.is(FluidTags.WATER);

		BlockState chest = Blocks.CHEST.defaultBlockState()
				.setValue(ChestBlock.FACING, Direction.Plane.HORIZONTAL.getRandomDirection(random))
				.setValue(ChestBlock.WATERLOGGED, underWater);

		level.setBlock(pos, chest, Block.UPDATE_CLIENTS);
		if (level.getBlockEntity(pos) instanceof RandomizableContainerBlockEntity container) {
			container.setLootTable(lootTable, random.nextLong());
		}

		removeUnsupportedBlocksAbove(level, pos);

		SuperLoot.LOGGER.debug("Placed {} chest at {}", DimensionProfile.lootName(lootTable), pos);
	}

	/**
	 * If the chest replaced the bottom of a tall plant (tall grass, kelp, sugar cane...),
	 * remove the floating part above it, leaving water behind where there was water.
	 */
	private static void removeUnsupportedBlocksAbove(WorldGenLevel level, BlockPos chestPos) {
		BlockPos.MutableBlockPos pos = chestPos.mutable();

		for (int i = 0; i < 64; i++) {
			pos.move(Direction.UP);

			if (pos.getY() > (level.getMaxBuildHeight() - 1)) {
				return;
			}

			BlockState state = level.getBlockState(pos);

			if (state.isAir() || state.canSurvive(level, pos)) {
				return;
			}

			level.setBlock(pos, state.getFluidState().createLegacyBlock(), Block.UPDATE_CLIENTS);
		}
	}

	private static int rollCount(SplittableRandom random, SuperLootConfig.ChestAmount amount) {
		return amount.min + random.nextInt(amount.max - amount.min + 1);
	}

	/** Picks a different chunk (numbered from 0 within the area) for each entry, so chests are spread out. */
	private static int[] pickDistinctChunks(SplittableRandom random, int count, int areaSize) {
		int chunksPerArea = areaSize * areaSize;
		int[] chunks = new int[Math.min(count, chunksPerArea)];

		for (int i = 0; i < chunks.length; i++) {
			int candidate;
			boolean taken;

			do {
				candidate = random.nextInt(chunksPerArea);
				taken = false;

				for (int j = 0; j < i; j++) {
					if (chunks[j] == candidate) {
						taken = true;
						break;
					}
				}
			} while (taken);

			chunks[i] = candidate;
		}

		return chunks;
	}

	private static long areaSeed(long worldSeed, int areaX, int areaZ, long salt) {
		long seed = worldSeed ^ salt;
		seed ^= areaX * 0x632BE59BD9B4E019L;
		seed ^= areaZ * 0x85157AF5L;
		// Final mix (from SplitMix64) so neighbouring areas get unrelated plans.
		seed = (seed ^ (seed >>> 30)) * 0xBF58476D1CE4E5B9L;
		seed = (seed ^ (seed >>> 27)) * 0x94D049BB133111EBL;
		return seed ^ (seed >>> 31);
	}
}
