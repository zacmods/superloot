# SuperLoot

A Forge mod for **Minecraft Java 26.4** that scatters loot chests across the Overworld, on the surface and in large caves, and across the Nether.

- The world is split into **256×256 block areas** (16×16 chunks each). Every area gets 0–3 chests, depending on your setting.
- Chests go on the **surface**: on the ground (under trees, not on top of them), or on the **sea, lake or river floor** when the spot is under water. Underwater chests are waterlogged, so there's no air bubble.
- Each chest is in a different chunk of its area, so they're spread out.
- If a spot is no good (a lava lake, for example), it tries up to 48 other spots nearby before giving up.
- **Cave chests** go on the floor of **large caves**: big open rooms at least 12 blocks below the surface, not narrow tunnels. The test is a 9×9×5 space above the floor that's mostly open air or water, with no lava. For each cave chest, the mod first takes a quick look at the underground shape of up to 6 chunks in the area and picks one that seems to have a big cave. It then searches that chunk properly. If no large cave turns up there, that chest is skipped, so cave counts are "up to" the setting.
- **Nether chests** go on solid ground in the open parts of the Nether, never on top of the bedrock roof. They use the same open-space test as cave chests, so they stay clear of lava, and favor tall open places where you can spot them. The Nether hides chests well, so its areas are smaller: **128×128 blocks**. Opening one makes nearby piglins angry, as with any chest.
- Surface, cave and Nether chests are counted separately, so High for all three gives 2–3 of each per area (and a Nether area is a quarter of the size).

## Settings

Open them from **Mods → SuperLoot → Config**. You can also edit `config/superloot.json` directly, which is also how you change settings on a dedicated server.

| Setting | Options |
|---|---|
| **Surface Chests** | Off · Low (0–1) · **Medium (1–2)** · High (2–3) |
| **Cave Chests** | Off · Low (0–1) · **Medium (1–2)** · High (2–3) |
| **Nether Chests** | Off · Low (0–1) · **Medium (1–2)** · High (2–3) |
| **Loot Quality** | **Common** (everyday supplies) · Mixed (about 1 in 4 chests is rare) · Rare (treasure). Applies to all SuperLoot chests. |

The defaults are in bold. Changes apply to **land that hasn't been generated yet**. Chests already in the world stay as they are.

## Loot

- **Common** (`data/superloot/loot_table/chests/common.json`): food, torches, coal, arrows, string, iron/gold/copper, redstone, lapis, and sometimes a stone/iron tool, bow, bucket, shield, saddle, name tag or enchanted book.
- **Rare** (`data/superloot/loot_table/chests/rare.json`): diamonds, emeralds, gold, XP bottles, ender pearls, enchanted diamond and iron gear, enchanted books, and sometimes golden apples, a totem of undying, heart of the sea, music discs, or (very rarely) an enchanted golden apple or netherite scrap.
- **Nether common** (`nether_common.json` in the same folder): food, gold, quartz, glowstone, arrows, fire charges, obsidian, and sometimes gold armor, a flint and steel, a crossbow or a fire resistance potion.
- **Nether rare** (`nether_rare.json`): gold, diamonds, crying obsidian, XP bottles, enchanted diamond and gold gear, enchanted books (including Soul Speed), long fire resistance potions, and sometimes golden apples, a totem of undying, the Pigstep disc or netherite scrap.

To change what's in the chests, edit those JSON files, or override them with a data pack using the same paths.

## Building the .jar

Pick **one** of these.

### Option A: let GitHub build it (no installs)
1. Create a new repository on github.com and upload everything in this folder, including the hidden `.github` folder.
2. Open the **Actions** tab. The "build" workflow runs on its own. If it doesn't, choose **build → Run workflow**.
3. When it turns green, open the run and download **SuperLoot-Forge-jar**. Inside is `superloot-forge-1.1.0+26.4.jar`, which is the mod. Ignore any `-sources` jar.

### Option B: build on your computer
1. Install **Java 25** (e.g. Microsoft Build of OpenJDK 25, or Adoptium Temurin 25).
2. Open a terminal in this folder and run `gradlew build` (Windows) or `./gradlew build` (Mac/Linux).
3. The mod is at `build/libs/superloot-forge-1.1.0+26.4.jar`.

To try it in a test game, run `gradlew runClient`.

## Playing

Install Forge for 26.4 (Forge 67.0.0 or newer) or 26.4.1 (Forge 68), then put `superloot-forge-1.1.0+26.4.jar` in your `mods` folder. Nothing else is needed.

On a server, only the server needs SuperLoot. Players don't need to install it.

## Publishing on CurseForge

1. Name the project SuperLoot and use `src/main/resources/assets/superloot/icon.png` as the logo.
2. Upload `superloot-forge-1.1.0+26.4.jar` as a new file. Set the mod loader to **Forge** and the game version to **26.4**.
3. No dependencies are needed (leave out Fabric API and Mod Menu).
4. Say that the server needs the mod and that it is optional for players.
5. The license is MIT (see `LICENSE`). Change it there and in `src/main/resources/META-INF/mods.toml` if you prefer another one.

## Changing the version or names

- Mod version: `mod_version=` in `gradle.properties`
- Minecraft / Forge versions: `gradle.properties`
- Chest rules (area size, attempts, Mixed rare chance, what counts as a large cave): constants at the top of `src/main/java/com/superloot/world/LootChestFeature.java`
- What each dimension gets (kinds of chests, setting, loot): `src/main/java/com/superloot/world/DimensionProfile.java`

## Minecraft versions

Each Forge jar works with one Minecraft version and its hotfixes. The Fabric version is on the `main`, `26.3`, `26.2` and `26.1` branches, and the NeoForge version is on the `neoforge-26.x` branches.

| Minecraft | Forge | Branch | Jar |
|---|---|---|---|
| 26.4 and 26.4.1 | 67 and 68 | `forge-26.4` | `superloot-forge-1.1.0+26.4.jar` |
| 26.3 | 66 | `forge-26.3` | `superloot-forge-1.1.0+26.3.jar` |
| 26.2 | 65 | `forge-26.2` | `superloot-forge-1.1.0+26.2.jar` |
| 26.1, 26.1.1 and 26.1.2 | 62, 63 and 64 | `forge-26.1` | `superloot-forge-1.1.0+26.1.jar` |
