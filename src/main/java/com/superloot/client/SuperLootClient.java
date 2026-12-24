package com.superloot.client;

import net.neoforged.fml.ModLoadingContext;
import net.neoforged.neoforge.client.ConfigScreenHandler;

/** Adds the settings button for SuperLoot on NeoForge's "Mods" screen. Only called in the game client. */
public final class SuperLootClient {
	private SuperLootClient() {
	}

	public static void register() {
		ModLoadingContext.get().registerExtensionPoint(ConfigScreenHandler.ConfigScreenFactory.class,
				() -> new ConfigScreenHandler.ConfigScreenFactory((minecraft, previous) -> new SuperLootSettingsScreen(previous)));
	}
}
