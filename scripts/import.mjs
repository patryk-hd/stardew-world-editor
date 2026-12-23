// Builds the local cache from the player's own copy of the game. Never writes to the game folder.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const home = homedir();

const steamRoots = [`${home}/Library/Application Support/Steam`, 'C:/Program Files (x86)/Steam', `${home}/.steam/steam`, `${home}/.local/share/Steam`, `${home}/.var/app/com.valvesoftware.Steam/.local/share/Steam`];
/** Every folder Steam installs games in, including ones on other drives. */
function steamLibraries() {
  return steamRoots.flatMap(r => { try { return [r, ...[...readFileSync(path.join(r, 'steamapps/libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)].map(m => m[1].replaceAll('\\\\', '\\'))]; } catch { return [r]; } });
}
let warned = false;
export function findGame() {
  const given = process.env.STARDEW_PATH, roots = given ? [given] : [...steamLibraries().map(l => path.join(l, 'steamapps/common/Stardew Valley')), '/Applications/Stardew Valley.app', 'C:/Program Files/GOG Galaxy/Games/Stardew Valley', `${home}/GOG Games/Stardew Valley/game`];
  for (const root of roots) for (const r of [root, path.join(root, 'Contents')])
    for (const [dlls, content] of [[path.join(r, 'MacOS'), path.join(r, 'Resources/Content')], [r, path.join(r, 'Content')]])
      if (existsSync(path.join(dlls, 'StardewValley.GameData.dll')) && existsSync(path.join(content, 'Data')))
        return { dlls, content };
  // a wrong setting is worth hearing about; quietly using another copy of the game is not
  if (given && !warned) { warned = true; console.error(`STARDEW_PATH is set to ${given}, but Stardew Valley is not there.`); }
  return null;
}

/** Raised when the cache's own layout changes, so older caches are rebuilt. */
const FORMAT = 3;
const compare = (a, b) => { const x = String(a).split(/[.-]/).map(Number), y = String(b).split(/[.-]/).map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
export { compare as compareVersions };
let known = null;
/** The installed game's version, read from its program file, and a stamp that changes whenever that file does. */
export function gameVersion(game = findGame()) {
  if (!game) return null;
  const f = path.join(game.dlls, 'Stardew Valley.dll'); if (!existsSync(f)) return { version: '', build: 0, stamp: `${FORMAT}-unknown` };
  const s = statSync(f), key = `${f}|${s.size}|${s.mtimeMs}`; if (known?.key === key) return known.value;
  const m = /(\d+\.\d+\.\d+), ?[^,\0]{0,40}, ?(\d+), ?/.exec(readFileSync(f, 'latin1')), version = m?.[1] ?? '', build = +(m?.[2] ?? 0);
  known = { key, value: { version, build, stamp: `${FORMAT}-${version || 'unknown'}-${build || s.size}` } }; return known.value;
}
/** Whether the cache matches the installed game. Without a game to compare with, any finished cache will do. */
export function cacheIsCurrent() {
  try { const have = JSON.parse(readFileSync(path.join(root, '.cache/game/index.json'), 'utf8')).game, now = gameVersion(); return !!have && (!now || have.stamp === now.stamp); } catch { return false; }
}

/** The game ships Intel-only builds of plain .NET libraries. On ARM, relabel our copies so .NET will load them. */
function copyLibrary(from, to) {
  copyFileSync(from, to);
  if (process.arch !== 'arm64') return;
  const b = readFileSync(to), pe = b.readUInt32LE(0x3c);
  if (b.readUInt16LE(pe + 4) === 0x8664) { b.writeUInt16LE(0xaa64, pe + 4); writeFileSync(to, b); }
}

export function runImport() {
  const game = findGame();
  if (!game) throw new Error('Could not find Stardew Valley. Set STARDEW_PATH to the folder that contains it.');
  const version = gameVersion(game);
  if (version.version && compare(version.version, '1.6.0') < 0) throw new Error(`This editor needs Stardew Valley 1.6 or newer. You have ${version.version}.`);
  // built beside the old cache and swapped in at the end, so a failed import never loses a working one
  const lib = path.join(root, '.cache/lib'), out = path.join(root, '.cache/game'), next = `${out}.new`;
  mkdirSync(lib, { recursive: true });
  for (const f of ['MonoGame.Framework.dll', 'StardewValley.GameData.dll', 'xTile.dll']) copyLibrary(path.join(game.dlls, f), path.join(lib, f));
  const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: path.join(root, 'importer') }); if (r.error?.code === 'ENOENT') throw new Error('The .NET SDK is needed to read the game. Install it from dotnet.microsoft.com, then start the editor again.'); if (r.status !== 0) throw new Error(`${cmd} failed`); };
  run('dotnet', ['build', '-c', 'Release', '-v', 'q', '-nologo', `-p:GameDlls=${lib}`]);
  rmSync(next, { recursive: true, force: true });
  run('dotnet', ['bin/Release/net6.0/Importer.dll', game.content, game.dlls, next]);
  const index = JSON.parse(readFileSync(path.join(next, 'index.json'), 'utf8')); index.game = version;
  if (!Object.keys(index.textures).length || !Object.keys(index.maps).length || !index.data['Data/Objects']) throw new Error('The game files could not be read. Check the game with Steam or GOG, then try again.');
  writeFileSync(path.join(next, 'index.json'), JSON.stringify(index));
  rmSync(out, { recursive: true, force: true }); renameSync(next, out);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) runImport();
