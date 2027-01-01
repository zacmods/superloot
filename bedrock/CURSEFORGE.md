# SuperLoot (Bedrock)

Loot chests scattered across the Overworld and the Nether: on the surface, on the sea floor, in large caves and across the Nether. Choose how many appear and how good the loot is in the pack's settings.

This is the Bedrock version of the SuperLoot mod for Java Edition, with the same loot, amounts and settings.

## Where the chests are

- **Surface chests** sit on the ground, under trees rather than on top of them. In oceans, lakes and rivers they're on the floor, waterlogged.
- **Cave chests** sit on the floors of **large caves**: big open rooms at least 12 blocks below the surface. They avoid narrow tunnels and anything near lava.
- **Nether chests** sit on solid ground in tall, open parts of the Nether, away from lava and never on the bedrock roof. Opening one makes nearby piglins angry!
- Amounts are per **256×256 block area** (**128×128** in the Nether), with surface, cave and Nether chests counted separately. Each chest is in a different chunk.

## What's inside

- **Common chests:** everyday supplies: food, torches, coal, arrows, iron and gold nuggets, copper, redstone, lapis, stone and iron tools, a bucket, a shield, a bow, a fishing rod, leather armor, and now and then an enchanted book or a golden apple.
- **Rare chests:** treasure: diamonds, emeralds, ender pearls, bottles o' enchanting, netherite scrap, enchanted diamond gear and weapons, a trident, enchanted golden apples, a totem of undying, a heart of the sea and music discs.
- **Common Nether chests:** food, gold, quartz, glowstone, arrows, fire charges, obsidian, and now and then gold armor, a flint and steel, a crossbow or a fire resistance potion.
- **Rare Nether chests:** gold, diamonds, crying obsidian, bottles o' enchanting, enchanted diamond and gold gear, Soul Speed books, long fire resistance potions, golden apples, and very rarely netherite scrap.

## Settings

Open the world's **Behavior Packs** screen, select SuperLoot, and open its settings. The world owner sets these for the whole world.

| Setting | Options |
|---|---|
| **Surface Chests** | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| **Cave Chests** | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| **Nether Chests** | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| **Loot Quality** | **Common** · Mixed (about 1 chest in 4 is rare) · Rare |

The defaults are in bold. Each area's chests are decided the first time a player comes near it, so changes apply to areas you haven't been near yet.

## Requirements

- Minecraft Bedrock 1.26.60 or newer.
- No experimental toggles, so achievements stay on.
- Install the .mcaddon and turn on the SuperLoot behavior pack for your world. On a Realm or server, add it to the world like any other behavior pack.

## Differences from the Java version

Bedrock add-ons can't take part in world generation, so SuperLoot adds its chests to chunks just after they load:

- **When chests appear:** chests are placed 3 to 8 chunks away from players, so they don't pop in right in front of you.
- **Existing worlds:** in a world you've already explored, chests can also turn up in places you've been, including near your builds.
- **Retries:** if a chest's chunk doesn't work out (for example, there's no large cave there), it tries other chunks in the same area. Cave chests turn up more reliably than in Java because of this.
- **Nether common chests:** they hold regular arrows, because Bedrock has no spectral arrows.
- **Loot:** the loot is rolled when the chest is placed rather than when it's first opened.

By ZacMods. MIT license.
