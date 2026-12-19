package com.superloot.client;

import net.neoforged.api.distmarker.Dist;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.client.gui.IConfigScreenFactory;

import com.superloot.SuperLoot;

/** Adds the settings button for SuperLoot on NeoForge's "Mods" screen. Only loaded in the game client. */
@Mod(value = SuperLoot.MOD_ID, dist = Dist.CLIENT)
public final class SuperLootClient {
	public SuperLootClient(ModContainer container) {
		container.registerExtensionPoint(IConfigScreenFactory.class, (mod, previous) -> new SuperLootSettingsScreen(previous));
	}
}
