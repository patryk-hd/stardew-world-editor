# Stardew World Editor

**Build your own corner of the valley.** A free visual editor for Stardew Valley mods. Paint a place, fill it with people and quests, then walk into it in the real game. No code needed.

**[See the website](https://patryk-hd.github.io/stardew-world-editor/)** · [Start](#start) · [Make a mod](#make-a-mod) · [Versions](#versions) · [Good to know](#good-to-know)

<a href="https://ko-fi.com/patrykhd"><img alt="Buy me a coffee on Ko-fi" src="https://img.shields.io/badge/Buy%20me%20a%20coffee-c22f5f?style=for-the-badge&logo=kofi&logoColor=white"></a>

![Painting a path, a pond, raised ground and a fence. The edges join up by themselves.](docs/img/paint.gif)

## What you build is what you play

| In the editor | In the game |
|---|---|
| ![A grove with a cottage, a pond and a fenced field in the map editor](docs/img/world.webp) | ![The same grove in Stardew Valley](docs/img/game.webp) |

Press **Play** and the game opens on a throwaway farm with your mod in it. Keep editing, choose **Send my changes**, and the running game picks them up.

## What you can make

| | |
|---|---|
| **Maps and rooms** | Paths, ponds, cliffs and fences that join up, houses, trees, exits, wallpaper and floors |
| **Items and data** | Crops, fish, animals, weapons, machines, furniture, clothes, recipes, shops, buildings |
| **People** | Dialogue, daily routines, gifts and looks |
| **Quests** | Goals, letters, rewards and follow-ups |
| **Cutscenes** | Drag people on a stage, add lines, feelings and choices |
| **Festivals** | New ones on any free day, or changes to the game's own |
| **Blueprints** | New mechanics from cards: when, only if, then |
| **Enemies** | New ones with their own look, health and drops |
| **Art** | A built-in pixel editor, or drop in a PNG |
| **Translations** | Eleven languages |

| Cutscenes | Blueprints |
|---|---|
| ![The cutscene editor](docs/img/cutscene.webp) | ![A blueprint made of cards](docs/img/blueprint.webp) |
| **Festivals** | **Quests** |
| ![The festival editor](docs/img/festival.webp) | ![The quest editor](docs/img/quests.webp) |

## Privacy and safety

The editor runs on your own computer and only accepts connections from it. There is no account and no tracking. It reads your own copy of the game. It leaves the game's folder alone unless you choose to put a finished mod there. The one exception is SMAPI itself, which may refresh its own list of known harmful mods whenever the game starts, as it does in normal play.

## Start

You need [Node.js 22.18 or newer](https://nodejs.org), the [.NET SDK](https://dotnet.microsoft.com/download) and Stardew Valley 1.6.14 or newer on a computer. For the Play button you also need [SMAPI](https://smapi.io) and [Content Patcher](https://www.nexusmods.com/stardewvalley/mods/1915).

```bash
git clone https://github.com/patryk-hd/stardew-world-editor
cd stardew-world-editor
npm install
npm start
```

Then open http://localhost:5190. The first start copies the game's art, maps and data into `.cache` (about 33 MB). After a game update, run `npm run import` to refresh it. If the game isn't found, set `STARDEW_PATH` to its folder.

## Versions

| | Needed |
|---|---|
| Stardew Valley | 1.6.14 or 1.6.15, on Windows, macOS or Linux |
| SMAPI | 4.4 or newer |
| Content Patcher | 2.9 or newer |

The same goes for the players of your mods. Game version 1.5 and older, phones and consoles aren't supported. The editor has been tested on macOS with 1.6.15; on Windows and Linux only the automatic tests run, not the game.

## Together with other mods

Mods made here only write what you changed, so they work next to other mods. To also see and edit what your installed mods add, click your mod's name at the top left, choose **Game and mods**, and read your mods. The editor starts the game once in a separate folder, collects the result, and lists any mods the game refused to load. If you change something that belongs to another mod, that mod is listed as required.

Two mods that change the same tile or the same value still clash, and the one loaded last wins. Items that live in another framework's own files, such as Json Assets, aren't editable.

## Make a mod

1. **World**: choose New area, or open any map in the game. Paint terrain (paths, raised ground, water, fences) and the edges join up by themselves. Place scenery, any item or machine, enemies and people. Use Exit to connect two places.
2. **Items and data**: change prices, seasons, drops and shop stock, or add your own items, crops, fish, animals, weapons, machines, furniture, hats, boots, shirts, recipes, letters, shops, buildings and enemies. A new one starts as a copy of something in the game.
3. **People**: dialogue, daily routines, gifts and looks.
4. **Quests**: what the player has to do, how it starts, and the rewards.
5. **Cutscenes**: drag people to make them walk, add steps and choices, and press Play. The game's own scenes can be opened and changed too.
6. **Festivals**: change the game's own or add one on any free day. New festivals have guests, talk, music and shops, but no built-in contests.
7. **Blueprints**: new mechanics without code. Pick when it happens, what must be true, and what it does. "See the C#" shows the code it writes, and the "Your own C#" card takes anything the cards can't do.
8. **Art**: redraw any picture, or drop in a PNG.
9. **Play**: starts the game on a throwaway farm with your mod in it. **Send my changes** updates it while it runs.
10. **Make mod**: writes the mod and a zip to share into the project's `export` folder, or puts the mod straight into the game's mod folder.

For houses, choose "Indoors, with a room to build on" in New area and paint rooms; walls and doorways join up. **Translations** are under your mod's name at the top left.

Work saves by itself in `projects/`. Earlier versions are under **Backups** in the same place.

## Good to know

- Trees, bushes and rocks are created when a place is first added to a save. On the game's original maps, new ones only appear in new saves.
- Terrain joins up with terrain painted in this editor. It doesn't reshape cliffs and paths already drawn on the game's own maps.
- Blueprints and placed enemies are compiled into a small SMAPI mod, which goes in the same zip as the Content Patcher pack. Players don't need the .NET SDK.
- That SMAPI mod includes a small part of this editor, so Make mod adds the editor's licence to it as `Stardew World Editor licence.txt`. Leave the file in when you share the mod. The rest of the mod is yours.
- Placed enemies come back each morning and are taken out before the game saves, so a save stays clean if the mod is removed.
- A new item starts with a copy of the game's picture. Make mod lists the ones you haven't redrawn yet.
- Pieces copied from the game's maps use the game's own tile art, which players already have. Don't upload the `.cache` folder anywhere.

## Check it

```bash
npm test
npm run typecheck
npm run test:game -- my-mod
```

The last one loads an exported mod in the real game, prints what the game sees and quits. It uses a temporary mods folder and temporary settings, so your saves and mods are left alone. Run one at a time: a second copy of the game loads too slowly to finish. It runs on macOS and Linux only; on Windows, use **Play** in the editor.

To play through a mod by script, set `SMOKE_PLAY` to a JSON list of steps, for example `[{"Do":"warp","Place":"Town","X":30,"Y":60},{"Do":"shot","Name":"town"},{"Do":"state","Name":"in town"}]`. Pictures are saved in the temporary folder it prints. The steps are in `test/smoke-mod/ModEntry.cs`.

## Found a problem?

Open an [issue](https://github.com/patryk-hd/stardew-world-editor/issues) with what you did, what happened, and your game and SMAPI versions. Check a log before you post it: it can contain your computer's user name.

## Support

The editor is free, with no ads and no tracking. If you enjoy it, you can [buy me a coffee on Ko-fi](https://ko-fi.com/patrykhd). Saying what went wrong in an [issue](https://github.com/patryk-hd/stardew-world-editor/issues) helps just as much.

## Thanks and rights

The editor is free to use, change and share under the [MIT licence](LICENSE). The licence covers the editor's own code, not Stardew Valley or its art.

This is a fan project. It is not affiliated with or endorsed by ConcernedApe. Stardew Valley and the game art shown in the pictures belong to ConcernedApe. None of the game's files are in this repository; you need your own copy.

Mods made here run on [SMAPI](https://smapi.io) and [Content Patcher](https://www.nexusmods.com/stardewvalley/mods/1915), both by Pathoschild.
