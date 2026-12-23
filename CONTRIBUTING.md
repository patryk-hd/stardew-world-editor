# Contributing

Thank you for helping. A clear bug report is as useful as code.

## Report a problem or suggest something

Open an [issue](https://github.com/patryk-hd/stardew-world-editor/issues/new/choose). For a problem, say what you did, what happened, and which game, SMAPI and Content Patcher versions you have. They are listed under your mod's name, in **Game and mods**.

Read a log before you post it. It can contain your computer's user name.

## What would help most

- Trying the editor with the game on Windows or Linux. So far it has only been played on macOS.
- Mods made with it that don't behave in the game the way the editor showed them.
- Setup steps that didn't work or weren't clear.

## Run it while you work on it

Set the editor up as the [README](README.md#start) describes, then:

```bash
npm run dev
```

The page updates as you change files in `src`. Restart it after changing `server` or `scripts`.

To keep your own mods out of the way, point the editor at another folder:

```bash
PROJECTS_DIR=/tmp/test-mods npm run dev
```

## Where things are

| Folder | What it does |
|---|---|
| `src` | The editor you see in the browser |
| `server` | The local server: projects, backups, building and playing mods |
| `shared` | Rules used by both, such as terrain joining, quests, festivals, blueprints and export |
| `importer`, `scripts` | Find the game and read its art, maps and data |
| `runtime` | C# that goes into finished mods, and the helper used for test plays |
| `test` | Automatic tests, and a small mod for checking exports in the game |
| `docs` | The website. It is plain HTML, CSS and JavaScript, with no build step |

## Test it

```bash
npm test
npm run typecheck
npm run test:game -- my-mod
```

The last one loads an exported mod in the real game, prints what the game sees and quits. It uses a temporary mods folder and temporary settings, so your saves and mods are left alone. Run one at a time: a second copy of the game loads too slowly to finish. It runs on macOS and Linux only; on Windows, use **Play** in the editor.

To play through a mod by script, set `SMOKE_PLAY` to a JSON list of steps, for example `[{"Do":"warp","Place":"Town","X":30,"Y":60},{"Do":"shot","Name":"town"},{"Do":"state","Name":"in town"}]`. Pictures are saved in the temporary folder it prints. The steps are in `test/smoke-mod/ModEntry.cs`.

## Before you open a pull request

- Run `npm test` and `npm run typecheck`. GitHub runs both on Windows, macOS and Linux. Tests that need the game's files skip themselves there.
- Try the change in the editor, and in the game if it affects exported mods. Say what you tried and on which system.
- For the website, check it on a phone-sized screen and with the keyboard.
- Never add files from Stardew Valley, the `.cache` folder, or a mod in `projects`.

By contributing you agree that your work is shared under the [MIT licence](LICENSE).
