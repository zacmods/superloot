package com.superloot.client;

import java.util.Locale;
import java.util.function.Consumer;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.CycleButton;
import net.minecraft.client.gui.components.Tooltip;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.CommonComponents;
import net.minecraft.network.chat.Component;

import com.superloot.config.SuperLootConfig;
import com.superloot.config.SuperLootConfig.ChestAmount;
import com.superloot.config.SuperLootConfig.LootQuality;

/**
 * The SuperLoot settings page, opened from the Mods screen. Minecraft before 1.21 has no ready-made
 * options list screen for mods to reuse, so this one lays out its own buttons.
 */
public class SuperLootSettingsScreen extends Screen {
	private final Screen previous;

	public SuperLootSettingsScreen(Screen previous) {
		super(Component.translatable("superloot.options.title"));
		this.previous = previous;
	}

	@Override
	protected void init() {
		int x = this.width / 2 - 155;
		int y = this.height / 6;

		this.addRenderableWidget(cycle("superloot.option.surface_chest_amount", ChestAmount.values(),
				SuperLootConfig.surfaceChestAmount(), SuperLootConfig::setSurfaceChestAmount, x, y));
		this.addRenderableWidget(cycle("superloot.option.cave_chest_amount", ChestAmount.values(),
				SuperLootConfig.caveChestAmount(), SuperLootConfig::setCaveChestAmount, x, y + 24));
		this.addRenderableWidget(cycle("superloot.option.nether_chest_amount", ChestAmount.values(),
				SuperLootConfig.netherChestAmount(), SuperLootConfig::setNetherChestAmount, x, y + 48));
		this.addRenderableWidget(cycle("superloot.option.loot_quality", LootQuality.values(),
				SuperLootConfig.lootQuality(), SuperLootConfig::setLootQuality, x, y + 72));

		this.addRenderableWidget(Button.builder(CommonComponents.GUI_DONE, button -> this.onClose())
				.bounds(this.width / 2 - 100, this.height - 27, 200, 20)
				.build());
	}

	@Override
	public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
		// On 1.20.1 the screen draws its own background.
		this.renderBackground(graphics);
		super.render(graphics, mouseX, mouseY, partialTick);
		graphics.drawCenteredString(this.font, this.title, this.width / 2, 15, 0xFFFFFF);
	}

	@Override
	public void onClose() {
		this.minecraft.setScreen(this.previous);
	}

	@Override
	public void removed() {
		super.removed();
		SuperLootConfig.save();
	}

	private static <E extends Enum<E>> CycleButton<E> cycle(String key, E[] values, E current, Consumer<E> setter, int x, int y) {
		return CycleButton.<E>builder(value -> Component.translatable(valueKey(key, value)))
				.withValues(values)
				.withInitialValue(current)
				.withTooltip(value -> Tooltip.create(Component.translatable(valueKey(key, value) + ".tooltip")))
				.create(x, y, 310, 20, Component.translatable(key), (button, value) -> setter.accept(value));
	}

	private static String valueKey(String key, Enum<?> value) {
		return key + "." + value.name().toLowerCase(Locale.ROOT);
	}
}
