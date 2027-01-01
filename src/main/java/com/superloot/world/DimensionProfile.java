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
	OVERWORLD(0L, true, false, SuperLootConfig::caveChestAmount, SuperLoot.COMMON_LOOT, SuperLoot.RARE_LOOT),

	/**
	 * The whole Nether is one big cave, so only the cave search is used. The surface search would start at the
	 * highest block and put chests on top of the bedrock roof.
	 */
	NETHER(0x4E4554484552L, false, true, SuperLootConfig::netherChestAmount, SuperLoot.NETHER_COMMON_LOOT, SuperLoot.NETHER_RARE_LOOT);

	public static final Codec<DimensionProfile> CODEC = StringRepresentable.fromEnum(DimensionProfile::values);

	/** Mixed into the area seed so dimensions get unrelated plans. The Overworld's is 0, which keeps SuperLoot 1.0's plans. */
	private final long seedSalt;
	private final boolean surfaceChests;
	private final boolean avoidsLavaSeas;
	private final Supplier<SuperLootConfig.ChestAmount> caveChestAmount;
	private final ResourceKey<LootTable> commonLoot;
	private final ResourceKey<LootTable> rareLoot;

	DimensionProfile(long seedSalt, boolean surfaceChests, boolean avoidsLavaSeas, Supplier<SuperLootConfig.ChestAmount> caveChestAmount,
			ResourceKey<LootTable> commonLoot, ResourceKey<LootTable> rareLoot) {
		this.seedSalt = seedSalt;
		this.surfaceChests = surfaceChests;
		this.avoidsLavaSeas = avoidsLavaSeas;
		this.caveChestAmount = caveChestAmount;
		this.commonLoot = commonLoot;
		this.rareLoot = rareLoot;
	}

	long seedSalt() {
		return seedSalt;
	}

	boolean hasSurfaceChests() {
		return surfaceChests;
	}

	/** Whether the quick look at the terrain should pass over open space that sits on lava. */
	boolean avoidsLavaSeas() {
		return avoidsLavaSeas;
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

	@Override
	public String getSerializedName() {
		return name().toLowerCase(Locale.ROOT);
	}
}
