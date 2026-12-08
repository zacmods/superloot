# SuperLoot

Loot chests scattered across the Overworld: 0-3 chests on the surface (on land or the sea floor) and 0-3 more in large caves, in every 256×256 block area. You choose how many chests appear and how good the loot is in the settings.

SuperLoot is a Fabric mod for Java Edition 26.3, published on CurseForge, and a Bedrock Edition add-on. This repository holds the **Bedrock add-on**. The Java mod's source isn't in it yet; `bedrock/tests/java-loot/` holds a copy of the Java mod's loot tables, so the tests can check that both editions give the same loot.

## Getting the Bedrock add-on

GitHub tests and builds the add-on on every push. Open the latest run under **Actions** and download **superloot-mcaddon** from its *Artifacts*. Or build it yourself:

```
python3 bedrock/build.py build
```

That writes `build/SuperLoot.mcaddon`. Open it on the device that runs Minecraft (double-click on Windows, or "Open with Minecraft" on phones and tablets), then turn on the **SuperLoot** behavior pack for a world. It needs Bedrock 1.26.60 or newer, and no experimental toggles.

## Settings

The settings live in the pack (select SuperLoot in a world's Behavior Packs screen and open its settings), and match the Java settings screen:

| Setting | Options |
|---|---|
| Surface Chests | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| Cave Chests | Off · Low (0-1) · **Medium (1-2)** · High (2-3) |
| Loot Quality | **Common** · Mixed (about 1 chest in 4 is rare) · Rare |

## How the Bedrock version works

Bedrock add-ons can't take part in world generation, so the script does it like this:
- **Plans:** the world is split into 256×256 block areas. The first time a player comes near an area, the script decides its chests, using the settings at that moment, and saves that plan in the world.
- **Placing:** each chest is placed when its chunk is loaded 3 to 8 chunks from a player.
- **Retries:** if a chest's chunk doesn't work out, it tries other chunks in the same area: 4 for surface chests and 8 for cave chests.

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
