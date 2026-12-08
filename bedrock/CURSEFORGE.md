# SuperLoot (Bedrock)

Loot chests scattered across the Overworld: on the surface, on the sea floor, and in large caves. Choose how many appear and how good the loot is in the pack's settings.

This is the Bedrock version of the SuperLoot mod for Java Edition, with the same loot, amounts and settings.

## Where the chests are

- **Surface chests** sit on the ground, under trees rather than on top of them. In oceans, lakes and rivers they're on the floor, waterlogged.
- **Cave chests** sit on the floors of **large caves**: big open rooms at least 12 blocks below the surface. They avoid narrow tunnels and anything near lava.
- Amounts are per **256×256 block area**, with surface and cave chests counted separately. Each chest is in a different chunk.

## What's inside

- **Common chests:** everyday supplies: food, torches, coal, arrows, iron and gold nuggets, copper, redstone, lapis, stone and iron tools, a bucket, a shield, a bow, a fishing rod, leather armor, and now and then an enchanted book or a golden apple.
- **Rare chests:** treasure: diamonds, emeralds, ender pearls, bottles o' enchanting, netherite scrap, enchanted diamond gear and weapons, a trident, enchanted golden apples, a totem of undying, a heart of the sea and music discs.

## Settings

Open the world's **Behavior Packs** screen, select SuperLoot, and open its settings. The world owner sets these for the whole world.

| Setting | Options |
|---|---|
| **Surface Chests** | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| **Cave Chests** | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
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
- **Loot:** the loot is rolled when the chest is placed rather than when it's first opened.

By ZacMods. MIT license.
