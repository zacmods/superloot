package com.superloot.world;

import java.util.Locale;
import java.util.function.Supplier;

import com.mojang.serialization.Codec;

import net.minecraft.resources.ResourceKey;
import net.minecraft.util.StringRepresentable;
import net.minecraft.world.level.storage.loot.LootTable;

import com.superloot.SuperLoot;
import com.superloot.config.SuperLootConfig;

/**
 * What SuperLoot does in one dimension: which kinds of chests it places, how many, and with what loot.
 * To support another dimension, add a profile here, a placed feature JSON that names it, and a line in
 * {@link SuperLoot#onInitialize()} that adds the placed feature to that dimension's biomes.
 */
public enum DimensionProfile implements StringRepresentable {
	/** Surface chests, plus chests in large caves. */
	OVERWORLD(0L, 16, true, false, 6, SuperLootConfig::caveChestAmount, SuperLoot.COMMON_LOOT, SuperLoot.RARE_LOOT),

	/**
	 * The whole Nether is one big cave, so only the cave search is used. The surface search would start at the
	 * highest block and put chests on top of the bedrock roof.
	 *
	 * <p>Areas are a quarter of the Overworld's size. Fog, walls and several levels of terrain hide most chests in the
	 * Nether, and players travel far less ground there, so with the Overworld's spacing they're very hard to find.
	 */
	NETHER(0x4E4554484552L, 8, false, true, 16, SuperLootConfig::netherChestAmount, SuperLoot.NETHER_COMMON_LOOT, SuperLoot.NETHER_RARE_LOOT);

	public static final Codec<DimensionProfile> CODEC = StringRepresentable.fromEnum(DimensionProfile::values);

	/** Mixed into the area seed so dimensions get unrelated plans. The Overworld's is 0, which keeps SuperLoot 1.0's plans. */
	private final long seedSalt;
	private final int areaSizeInChunks;
	private final boolean surfaceChests;
	private final boolean openTerrain;
	private final int minOpenHeight;
	private final Supplier<SuperLootConfig.ChestAmount> caveChestAmount;
	private final ResourceKey<LootTable> commonLoot;
	private final ResourceKey<LootTable> rareLoot;

	DimensionProfile(long seedSalt, int areaSizeInChunks, boolean surfaceChests, boolean openTerrain, int minOpenHeight, Supplier<SuperLootConfig.ChestAmount> caveChestAmount,
			ResourceKey<LootTable> commonLoot, ResourceKey<LootTable> rareLoot) {
		this.seedSalt = seedSalt;
		this.areaSizeInChunks = areaSizeInChunks;
		this.surfaceChests = surfaceChests;
		this.openTerrain = openTerrain;
		this.minOpenHeight = minOpenHeight;
		this.caveChestAmount = caveChestAmount;
		this.commonLoot = commonLoot;
		this.rareLoot = rareLoot;
	}

	long seedSalt() {
		return seedSalt;
	}

	/** Side of an area, in chunks. The chest settings are amounts per area. */
	int areaSizeInChunks() {
		return areaSizeInChunks;
	}

	boolean hasSurfaceChests() {
		return surfaceChests;
	}

	/** Whether the quick look at the terrain should pass over open space that sits on lava. */
	boolean avoidsLavaSeas() {
		return openTerrain;
	}

	/** Whether chests go where the open space is tallest, so they can be seen from further away. */
	boolean prefersTallSpaces() {
		return openTerrain;
	}

	/** How tall an open space the quick look at the terrain needs to see before it picks a chunk. */
	int minOpenHeight() {
		return minOpenHeight;
	}

	SuperLootConfig.ChestAmount caveChestAmount() {
		return caveChestAmount.get();
	}

	ResourceKey<LootTable> commonLoot() {
		return commonLoot;
	}

	ResourceKey<LootTable> rareLoot() {
		return rareLoot;
	}

	/** Short name of one of the loot tables, for the log. */
	static String lootName(ResourceKey<LootTable> lootTable) {
		for (DimensionProfile profile : values()) {
			String prefix = profile == OVERWORLD ? "" : profile.name().toLowerCase(Locale.ROOT) + "_";

			if (lootTable.equals(profile.commonLoot)) {
				return prefix + "common";
			}

			if (lootTable.equals(profile.rareLoot)) {
				return prefix + "rare";
			}
		}

		return "unknown";
	}

	@Override
	public String getSerializedName() {
		return name().toLowerCase(Locale.ROOT);
	}
}
