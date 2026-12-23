// Turns a project's blueprints, enemies and placed things into a compiled SMAPI mod.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { monstersCSharp, toCSharp } from '../shared/blueprints.ts';
import type { Project } from '../shared/model.ts';
import { MOD } from '../shared/model.ts';
import { root, write } from './store.ts';
import { SUPPORTED, findGame, gameVersion } from './game.ts';

/** Goes in every mod with code in it, because the editor's own Engine.cs is compiled into that mod. */
export const NOTICE = 'Stardew World Editor licence.txt';
export const notice = () => `This mod was made with Stardew World Editor and includes a small part of it, the code that runs blueprints, enemies and placed items.
https://github.com/patryk-hd/stardew-world-editor

The licence below covers that part only. It does not cover the rest of this mod, which belongs to its author.
Please keep this file with the mod when you share it.

${readFileSync(path.join(root, 'LICENSE'), 'utf8')}`;
export const codeId = (p: Project) => `${p.uniqueId}.Code`;
/** C# source files, readable on their own and safe to take over by hand. */
export function sources(p: Project, keyOf?: Map<string, string>): Record<string, string> {
  const g = findGame()?.dlls ?? '', name = codeId(p).replace(/[^A-Za-z0-9_.]/g, '_');
  const ref = (f: string) => `    <Reference Include="${path.basename(f, '.dll')}"><HintPath>$(GameDlls)/${f}</HintPath><Private>false</Private></Reference>`;
  return {
    'Engine.cs': readFileSync(path.join(root, 'runtime/Engine.cs'), 'utf8'), 'Blueprints.cs': toCSharp(p, keyOf), 'Enemies.cs': monstersCSharp(p),
    [`${name}.csproj`]: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><AssemblyName>${name}</AssemblyName><TargetFramework>net6.0</TargetFramework><LangVersion>latest</LangVersion><CheckEolTargetFramework>false</CheckEolTargetFramework><DebugType>none</DebugType><GenerateDependencyFile>false</GenerateDependencyFile><NoWarn>MSB3270;AvoidNetField;AvoidImplicitNetFieldCast</NoWarn>
    <GameDlls Condition="'$(GameDlls)' == ''">${g.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</GameDlls></PropertyGroup>
  <ItemGroup>
${['Stardew Valley.dll', 'StardewValley.GameData.dll', 'StardewModdingAPI.dll', 'MonoGame.Framework.dll', 'xTile.dll', 'smapi-internal/SMAPI.Toolkit.CoreInterfaces.dll'].map(ref).join('\n')}
  </ItemGroup>
</Project>
`,
  };
}
export async function buildCode(p: Project, keyOf?: Map<string, string>): Promise<Record<string, string | Uint8Array>> {
  const src = sources(p, keyOf), dir = path.join(root, '.cache/build', p.id), dll = path.join(dir, 'out', `${codeId(p).replace(/[^A-Za-z0-9_.]/g, '_')}.dll`), stamp = path.join(dir, 'built.txt'), hash = createHash('sha256').update(JSON.stringify(src) + gameVersion()?.stamp).digest('hex');
  if (!existsSync(dll) || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== hash) {
    rmSync(dir, { recursive: true, force: true });
    for (const [f, body] of Object.entries(src)) write(path.join(dir, f), body);
    const project = Object.keys(src).find(f => f.endsWith('.csproj'))!;
    const log = await new Promise<string>((ok, no) => execFile('dotnet', ['build', project, '-c', 'Release', '-v', 'q', '-nologo', '-o', 'out'], { cwd: dir, maxBuffer: 1e7, timeout: 120_000 }, (e, out, err) => {
      if (e && (e as NodeJS.ErrnoException).code === 'ENOENT') no(new Error('Blueprints, enemies and placed items need the .NET SDK to build. Install it from dotnet.microsoft.com, then try again.')); else ok(e ? out + err || e.message : '');
    }));
    if (log) {
      const errors = [...new Set([...log.matchAll(/^(.*?)\((\d+),\d+\): error \w+: (.*?)(?: \[.*)?$/gm)].map(m => `${path.basename(m[1])}, line ${m[2]}: ${m[3]}`))];
      throw new Error(errors.length ? `The C# didn't build. ${errors.slice(0, 5).join(' ')}` : `The C# didn't build. ${log.slice(-600)}`);
    }
    write(stamp, hash);
  }
  return {
    'manifest.json': JSON.stringify({ Name: `${p.name} (code)`, Author: p.author, Version: p.version, Description: `Runs the blueprints, enemies and placed items in ${p.name}.`, UniqueID: codeId(p), EntryDll: path.basename(dll), MinimumApiVersion: SUPPORTED.smapi, MinimumGameVersion: SUPPORTED.min, UpdateKeys: p.nexus ? [`Nexus:${p.nexus}`] : [] }, null, 2) + '\n',
    [path.basename(dll)]: readFileSync(dll),
    [NOTICE]: notice(),
    'placed.json': JSON.stringify((p.placed ?? []).map(t => ({ ...t, location: t.location.replaceAll(MOD, p.uniqueId), ref: t.ref.replaceAll(MOD, p.uniqueId) })), null, 1) + '\n',
  };
}
