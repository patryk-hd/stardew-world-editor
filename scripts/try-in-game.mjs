// Loads an exported mod in the real game and prints what the game sees: npm run test:game -- <project-id>
// To play a list of actions instead, put them in SMOKE_PLAY; see the Player class in test/smoke-mod.
// Uses its own mods folder and its own settings folder, so your mods, saves and logs are not touched.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findGame } from './import.mjs';

// Windows ignores the settings folder this script asks for, so the test farm would end up among the player's own saves
if (process.platform === 'win32') { console.error('This check runs on macOS and Linux only. On Windows, use Play in the editor, which keeps your saves separate.'); process.exit(1); }
const root = path.join(import.meta.dirname, '..'), project = process.argv[2];
if (!project) { console.error('Say which project to try, for example: npm run test:game -- my-mod'); process.exit(1); }
const exported = path.join(root, 'projects', project, 'export'), packs = fs.readdirSync(exported).filter(f => /^\[(CP|SMAPI)\]/.test(f));
const game = findGame(), exe = path.join(game.dlls, 'StardewModdingAPI');
const version = dir => { try { return /"Version"\s*:\s*"(\d+)\.(\d+)\.?(\d*)/i.exec(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).slice(1).reduce((n, v) => n * 1000 + Number(v), 0); } catch { return 0; } };
const cp = ['Mods', 'Mods_', '__Mods'].map(d => path.join(path.dirname(exe), d, 'ContentPatcher')).filter(version).sort((a, b) => version(b) - version(a))[0]; // the newest one, since an old one can't load these mods
if (!cp) { console.error('Content Patcher was not found in your mods folder.'); process.exit(1); }
const smoke = path.join(root, 'test/smoke-mod');
execFileSync('dotnet', ['build', '-c', 'Release', '-v', 'q', '-nologo', `-p:GameDlls=${path.dirname(exe)}`], { cwd: smoke, stdio: ['ignore', 'ignore', 'inherit'] });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'world-editor-')), mods = path.join(tmp, 'Mods'), out = path.join(tmp, 'result.json');
fs.cpSync(cp, path.join(mods, 'ContentPatcher'), { recursive: true });
for (const p of packs) fs.cpSync(path.join(exported, p), path.join(mods, p), { recursive: true });
fs.mkdirSync(path.join(tmp, 'config')); // .NET ignores a settings folder that does not exist
fs.writeFileSync(path.join(mods, 'SMAPI-config.json'), JSON.stringify({ CheckForUpdates: false })); // don't look the mod up online
fs.mkdirSync(path.join(mods, 'SmokeTest'));
fs.copyFileSync(path.join(smoke, 'manifest.json'), path.join(mods, 'SmokeTest/manifest.json'));
fs.copyFileSync(path.join(smoke, 'bin/Release/net6.0/SmokeTest.dll'), path.join(mods, 'SmokeTest/SmokeTest.dll'));
const id = JSON.parse(fs.readFileSync(path.join(mods, packs[0], 'manifest.json'), 'utf8')).UniqueID.replace(/\.Code$/, '');

const child = spawn(exe, ['--mods-path', mods, '--no-terminal'], { cwd: path.dirname(exe), env: { ...process.env, XDG_CONFIG_HOME: path.join(tmp, 'config'), SMOKE_OUT: out, SMOKE_MOD_ID: id } });
let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', d => { log += d; });
const timer = setTimeout(() => child.kill(), 100_000);
child.on('error', e => { log += e.message; });
child.on('close', code => {
  clearTimeout(timer);
  const problems = log.split('\n').filter(l => /\b(WARN|ERROR|ALERT|FATAL)\b/.test(l));
  if (problems.length) console.log(problems.join('\n'));
  if (fs.existsSync(out)) console.log(fs.readFileSync(out, 'utf8')); else { console.log(`The game closed (${code}) before the check finished.\n${log.slice(-3000)}`); process.exitCode = 1; }
  console.log(`Log and temporary files: ${tmp}`);
});
