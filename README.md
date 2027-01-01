# SuperLoot

A Forge mod for **Minecraft Java 1.21.6, 1.21.7 and 1.21.8** that scatters loot chests across the Overworld, on the surface and in large caves, and across the Nether.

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
3. When it turns green, open the run and download **SuperLoot-Forge-jar**. Inside is `superloot-forge-1.1.0+1.21.6-1.21.8.jar`, which is the mod. Ignore any `-sources` jar.

### Option B: build on your computer
1. Install **Java 25** to run the build (e.g. Microsoft Build of OpenJDK 25, or Adoptium Temurin 25). The build downloads Java 21, which Minecraft 1.21.6, 1.21.7 and 1.21.8 use, by itself.
2. Open a terminal in this folder and run `gradlew build` (Windows) or `./gradlew build` (Mac/Linux).
3. The mod is at `build/libs/superloot-forge-1.1.0+1.21.6-1.21.8.jar`.

To try it in a test game, run `gradlew runClient`.

## Playing

Install Forge for 1.21.6 (Forge 56), 1.21.7 (Forge 57) or 1.21.8 (Forge 58), then put `superloot-forge-1.1.0+1.21.6-1.21.8.jar` in your `mods` folder. Nothing else is needed.

On a server, only the server needs SuperLoot. Players don't need to install it.

## Publishing on CurseForge

1. Name the project SuperLoot and use `src/main/resources/assets/superloot/icon.png` as the logo.
2. Upload `superloot-forge-1.1.0+1.21.6-1.21.8.jar` as a new file. Set the mod loader to **Forge** and the game versions to **1.21.6, 1.21.7 and 1.21.8**.
3. No dependencies are needed (leave out Fabric API and Mod Menu).
4. Say that the server needs the mod and that it is optional for players.
5. The license is MIT (see `LICENSE`). Change it there and in `src/main/resources/META-INF/mods.toml` if you prefer another one.

## Changing the version or names

- Mod version: `mod_version=` in `gradle.properties`
- Minecraft / Forge versions: `gradle.properties`
- Chest rules (area size, attempts, Mixed rare chance, what counts as a large cave): constants at the top of `src/main/java/com/superloot/world/LootChestFeature.java`
- What each dimension gets (kinds of chests, setting, loot): `src/main/java/com/superloot/world/DimensionProfile.java`

---

## Bedrock Edition

SuperLoot also comes as a Bedrock Edition add-on. Its source is in `bedrock/`; the Java mod above is in the rest of this repository.

### Getting the Bedrock add-on

GitHub tests and builds the add-on on every push. Open the latest run under **Actions** and download **superloot-mcaddon** from its *Artifacts*. Or build it yourself:

```
python3 bedrock/build.py build
```

That writes `build/SuperLoot.mcaddon`. Open it on the device that runs Minecraft (double-click on Windows, or "Open with Minecraft" on phones and tablets), then turn on the **SuperLoot** behavior pack for a world. It needs Bedrock 1.26.60 or newer, and no experimental toggles.

### Settings

The settings live in the pack (select SuperLoot in a world's Behavior Packs screen and open its settings), and match the Java settings screen:

| Setting | Options |
|---|---|
| Surface Chests | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| Cave Chests | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| Nether Chests | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| Loot Quality | **Common** · Mixed (about 1 chest in 4 is rare) · Rare |

### How the Bedrock version works

Bedrock add-ons can't take part in world generation, so the script does it like this:
- **Plans:** the world is split into 256×256 block areas (128×128 in the Nether). The first time a player comes near an area, the script decides its chests, using the settings at that moment, and saves that plan in the world.
- **Placing:** each chest is placed when its chunk is loaded 3 to 8 chunks from a player.
- **Retries:** if a chest's chunk doesn't work out, it tries other chunks in the same area: 4 for surface chests and 8 for cave and Nether chests.

The spot rules are the Java ones:
- **Surface:** the first solid ground below the top block, skipping leaves and logs, so chests end up under trees.
- **Sea floor:** underwater chests are waterlogged.
- **Caves:** a floor at least 12 blocks below the surface, with 4 blocks of headroom, where a 9×9×5 box around the spot is at least 260 blocks of open space and has no lava.

| Path | What it is |
|---|---|
| `bedrock/SuperLoot_BP/manifest.json` | Pack info and the settings dropdowns |
| `bedrock/SuperLoot_BP/scripts/main.js` | All the logic. The numbers at the top can be adjusted. |
| `bedrock/SuperLoot_BP/loot_tables/superloot/` | The common and rare loot tables |
| `bedrock/build.py` | Packs `SuperLoot.mcaddon` |
| `bedrock/tests/` | Checks against the Java loot tables and a mock world: `node bedrock/tests/test.mjs` |
| `bedrock/CURSEFORGE.md` | The CurseForge page text |

## License

MIT, see `LICENSE`.

## Minecraft versions

Each Forge jar works with the Minecraft versions in its row. The Fabric version is on `main` and the branches named after a version (`26.3`, `1.21.11`, `1.20.1` and so on), and the NeoForge version is on the `neoforge-` branches.

| Minecraft | Forge | Branch | Jar |
|---|---|---|---|
| 26.4 and 26.4.1 | 67 and 68 | `forge-26.4` | `superloot-forge-1.1.0+26.4.jar` |
| 26.3 | 66 | `forge-26.3` | `superloot-forge-1.1.0+26.3.jar` |
| 26.2 | 65 | `forge-26.2` | `superloot-forge-1.1.0+26.2.jar` |
| 26.1, 26.1.1 and 26.1.2 | 62, 63 and 64 | `forge-26.1` | `superloot-forge-1.1.0+26.1.jar` |
| 1.21.11 | 61 | `forge-1.21.11` | `superloot-forge-1.1.0+1.21.11.jar` |
| 1.21.9 and 1.21.10 | 59 and 60 | `forge-1.21.10` | `superloot-forge-1.1.0+1.21.9-1.21.10.jar` |
| 1.21.6, 1.21.7 and 1.21.8 | 56, 57 and 58 | `forge-1.21.8` | `superloot-forge-1.1.0+1.21.6-1.21.8.jar` |
| 1.21.5 | 55 | `forge-1.21.5` | `superloot-forge-1.1.0+1.21.5.jar` |
| 1.21.4 | 54 | `forge-1.21.4` | `superloot-forge-1.1.0+1.21.4.jar` |
| 1.21.3 | 53 | `forge-1.21.3` | `superloot-forge-1.1.0+1.21.3.jar` |
| 1.21.1 | 52 | `forge-1.21.1` | `superloot-forge-1.1.0+1.21.1.jar` |
| 1.20.6 | 50 | `forge-1.20.6` | `superloot-forge-1.1.0+1.20.6.jar` |
| 1.20.3 and 1.20.4 | 49 | `forge-1.20.4` | `superloot-forge-1.1.0+1.20.3-1.20.4.jar` |
| 1.20.2 | 48 | `forge-1.20.2` | `superloot-forge-1.1.0+1.20.2.jar` |
| 1.20 and 1.20.1 | 46 and 47 (also NeoForge for 1.20.1) | `forge-1.20.1` | `superloot-forge-1.1.0+1.20-1.20.1.jar` |
