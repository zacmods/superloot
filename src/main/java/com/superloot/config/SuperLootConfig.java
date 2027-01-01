package com.superloot.config;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import net.fabricmc.loader.api.FabricLoader;

import com.superloot.SuperLoot;

/**
 * SuperLoot settings, stored in config/superloot.json.
 * Changes apply to land that hasn't been explored yet; chests already in the world stay as they are.
 */
public final class SuperLootConfig {
	/** How many chests appear in each area: 256x256 blocks in the Overworld, 128x128 in the Nether. */
	public enum ChestAmount {
		OFF(0, 0),
		LOW(0, 1),
		MEDIUM(1, 2),
		HIGH(2, 3);

		public final int min;
		public final int max;

		ChestAmount(int min, int max) {
			this.min = min;
			this.max = max;
		}
	}

	/** What kind of loot the chests hold. */
	public enum LootQuality {
		/** Everyday supplies: food, torches, basic ores, simple tools. */
		COMMON,
		/** Mostly common chests, with about one in four being a rare chest. */
		MIXED,
		/** Treasure: diamonds, enchanted gear, golden apples and more. */
		RARE
	}

	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
	private static final String FILE_NAME = "superloot.json";

	private static volatile ChestAmount surfaceChestAmount = ChestAmount.MEDIUM;
	private static volatile ChestAmount caveChestAmount = ChestAmount.MEDIUM;
	private static volatile ChestAmount netherChestAmount = ChestAmount.MEDIUM;
	private static volatile LootQuality lootQuality = LootQuality.COMMON;

	private SuperLootConfig() {
	}

	public static ChestAmount surfaceChestAmount() {
		return surfaceChestAmount;
	}

	public static ChestAmount caveChestAmount() {
		return caveChestAmount;
	}

	public static ChestAmount netherChestAmount() {
		return netherChestAmount;
	}

	public static LootQuality lootQuality() {
		return lootQuality;
	}

	public static void setSurfaceChestAmount(ChestAmount value) {
		surfaceChestAmount = value;
	}

	public static void setCaveChestAmount(ChestAmount value) {
		caveChestAmount = value;
	}

	public static void setNetherChestAmount(ChestAmount value) {
		netherChestAmount = value;
	}

	public static void setLootQuality(LootQuality value) {
		lootQuality = value;
	}

	private static Path path() {
		return FabricLoader.getInstance().getConfigDir().resolve(FILE_NAME);
	}

	public static void load() {
		Path file = path();

		if (Files.exists(file)) {
			try (Reader reader = Files.newBufferedReader(file)) {
				JsonObject json = JsonParser.parseReader(reader).getAsJsonObject();
				// "chest_amount" is the name SuperLoot 1.0 used for the surface setting.
				ChestAmount oldSurface = readEnum(json, "chest_amount", ChestAmount.class, ChestAmount.MEDIUM);
				surfaceChestAmount = readEnum(json, "surface_chest_amount", ChestAmount.class, oldSurface);
				caveChestAmount = readEnum(json, "cave_chest_amount", ChestAmount.class, ChestAmount.MEDIUM);
				netherChestAmount = readEnum(json, "nether_chest_amount", ChestAmount.class, ChestAmount.MEDIUM);
				lootQuality = readEnum(json, "loot_quality", LootQuality.class, LootQuality.COMMON);
			} catch (Exception e) {
				SuperLoot.LOGGER.warn("Could not read {}, using default settings", file, e);
			}
		}

		// Write the file back so it always exists and lists every setting.
		save();
	}

	public static void save() {
		JsonObject json = new JsonObject();
		json.addProperty("_help_chest_amounts", "off, low = 0-1, medium = 1-2, high = 2-3 chests per 256x256 block area (128x128 in the Nether)");
		json.addProperty("surface_chest_amount", surfaceChestAmount.name().toLowerCase(Locale.ROOT));
		json.addProperty("cave_chest_amount", caveChestAmount.name().toLowerCase(Locale.ROOT));
		json.addProperty("nether_chest_amount", netherChestAmount.name().toLowerCase(Locale.ROOT));
		json.addProperty("_help_loot_quality", "common = everyday supplies, mixed = mostly common with some rare, rare = treasure");
		json.addProperty("loot_quality", lootQuality.name().toLowerCase(Locale.ROOT));

		Path file = path();

		try {
			Files.createDirectories(file.getParent());

			try (Writer writer = Files.newBufferedWriter(file)) {
				GSON.toJson(json, writer);
			}
		} catch (IOException e) {
			SuperLoot.LOGGER.warn("Could not save {}", file, e);
		}
	}

	private static <E extends Enum<E>> E readEnum(JsonObject json, String key, Class<E> type, E fallback) {
		if (!json.has(key)) {
			return fallback;
		}

		try {
			return Enum.valueOf(type, json.get(key).getAsString().trim().toUpperCase(Locale.ROOT));
		} catch (Exception e) {
			SuperLoot.LOGGER.warn("Unknown value for '{}' in {}, using {}", key, FILE_NAME, fallback.name().toLowerCase(Locale.ROOT));
			return fallback;
		}
	}
}
