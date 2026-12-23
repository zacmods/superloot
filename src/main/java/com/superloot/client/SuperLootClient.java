package com.superloot.client;

import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;

/** Adds the settings button for SuperLoot on Forge's "Mods" screen. Only called in the game client. */
public final class SuperLootClient {
	private SuperLootClient() {
	}

	public static void register(FMLJavaModLoadingContext context) {
		context.registerExtensionPoint(ConfigScreenHandler.ConfigScreenFactory.class,
				() -> new ConfigScreenHandler.ConfigScreenFactory((minecraft, previous) -> new SuperLootSettingsScreen(previous)));
	}
}
