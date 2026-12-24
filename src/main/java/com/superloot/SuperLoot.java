package com.superloot;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.levelgen.feature.Feature;

import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.fml.javafmlmod.FMLJavaModLoadingContext;
import net.neoforged.fml.loading.FMLEnvironment;
import net.neoforged.neoforge.registries.DeferredRegister;

import com.superloot.client.SuperLootClient;
import com.superloot.config.SuperLootConfig;
import com.superloot.world.LootChestFeature;

/**
 * SuperLoot: scatters 0-3 loot chests across every 256x256 block area of the Overworld surface
 * (on land, or on the sea floor when the spot is under water), plus 0-3 more in large caves.
 */
@Mod(SuperLoot.MOD_ID)
public final class SuperLoot {
	public static final String MOD_ID = "superloot";
	public static final Logger LOGGER = LoggerFactory.getLogger("SuperLoot");

	public static final ResourceLocation COMMON_LOOT = id("chests/common");
	public static final ResourceLocation RARE_LOOT = id("chests/rare");

	// The feature type that does the actual chest placement. It is added to every Overworld biome, in the last
	// decoration step (after trees, plants and snow), by data/superloot/neoforge/biome_modifier/loot_chests.json.
	private static final DeferredRegister<Feature<?>> FEATURES = DeferredRegister.create(BuiltInRegistries.FEATURE, MOD_ID);

	static {
		FEATURES.register("loot_chests", () -> LootChestFeature.INSTANCE);
	}

	public SuperLoot() {
		IEventBus modBus = FMLJavaModLoadingContext.get().getModEventBus();
		SuperLootConfig.load();
		FEATURES.register(modBus);

		if (FMLEnvironment.dist == Dist.CLIENT) {
			SuperLootClient.register();
		}

		LOGGER.info("SuperLoot ready: surface chests = {}, cave chests = {}, loot quality = {}",
				SuperLootConfig.surfaceChestAmount(), SuperLootConfig.caveChestAmount(), SuperLootConfig.lootQuality());
	}

	public static ResourceLocation id(String path) {
		return new ResourceLocation(MOD_ID, path);
	}
}
