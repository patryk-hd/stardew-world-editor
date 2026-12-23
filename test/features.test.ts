import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ACTIONS, CHECKS, TRIGGERS, monstersCSharp, newStep, problems, quote, toCSharp } from '../shared/blueprints.ts';
import { diffMap } from '../shared/exporter.ts';
import type { Blueprint, MapDoc, Project } from '../shared/model.ts';
import { MOD } from '../shared/model.ts';
import { command, isWhole, parseScene, perform, sceneKey, sceneScript, stageAt, words } from '../shared/scenes.ts';
import { paintTerrain, terrainAt } from '../shared/terrain.ts';
import { toTmx } from '../shared/tmx.ts';
import { NOTICE, notice } from '../server/build.ts';
import { zip } from '../server/zip.ts';

const grass = (w = 20, h = 20): MapDoc => ({ w, h, props: {}, sheets: [{ id: 'o', image: 'Maps/spring_outdoorsTileSheet', first: 1, columns: 25, count: 1975, props: {} }], layers: ['Back', 'Buildings', 'Front'].map(id => ({ id, visible: true, cells: new Array(w * h).fill(id === 'Back' ? 176 : 0), anim: {}, props: {} })) });
const paint = (d: MapDoc, id: string, pts: [number, number][], on = true) => { for (const e of paintTerrain(d, 1, id, pts.map(([x, y]) => ({ x, y })), on)) { const l = d.layers.find(q => q.id === e.layer)!, i = e.y * d.w + e.x; l.cells[i] = e.cell; if (e.props && Object.keys(e.props).length) l.props[i] = e.props; else delete l.props[i]; } return d; };
const at = (d: MapDoc, l: string, x: number, y: number) => d.layers.find(q => q.id === l)!.cells[y * d.w + x] - 1;
const box = (x: number, y: number, w: number, h: number) => Array.from({ length: w * h }, (_, i): [number, number] => [x + i % w, y + Math.floor(i / w)]);
const bp = (b: Partial<Blueprint> = {}): Blueprint => ({ id: 'b', name: 'Test', on: true, when: newStep(TRIGGERS[0], 'w'), only: [], steps: [newStep(ACTIONS[0], 's')], ...b });
const project = (p: Partial<Project> = {}): Project => ({ id: 'x', name: 'X', author: 'A', version: '1.0.0', description: '', uniqueId: 'A.X', areas: {}, maps: [], textures: {}, data: {}, stamps: [], ...p });

test('every kind of terrain can be laid and taken away again without a trace', () => {
  const clean = JSON.stringify(grass().layers.map(l => [l.cells, l.props]));
  for (const id of ['fence', 'cliff']) { const d = paint(grass(), id, box(5, 5, 5, 3)); assert.notEqual(JSON.stringify(d.layers.map(l => [l.cells, l.props])), clean); paint(d, id, box(5, 5, 5, 3), false); assert.equal(JSON.stringify(d.layers.map(l => [l.cells, l.props])), clean, id); }
  for (const id of ['path', 'dirt', 'long', 'water']) { const d = paint(grass(), id, box(5, 5, 5, 3)); assert.equal(terrainAt(d, 1, 7, 6), id); paint(d, id, box(3, 3, 9, 7), false); assert.equal(at(d, 'Buildings', 7, 6), -1); assert.notEqual(terrainAt(d, 1, 7, 6), id); }
});
test('terrain painted in any order ends up the same', () => {
  const pts = box(6, 6, 4, 3);
  for (const id of ['path', 'fence', 'cliff']) { const a = paint(grass(), id, pts), b = pts.toReversed().reduce((d, p) => paint(d, id, [p]), grass()); assert.deepEqual(a.layers.map(l => l.cells), b.layers.map(l => l.cells), id); }
});
test('fences join at corners and raised ground gets a four-tile rock face', () => {
  const f = paint(grass(), 'fence', [[5, 5], [6, 5], [7, 5], [5, 6], [5, 7]]); assert.deepEqual([5, 6, 7].map(x => at(f, 'Buildings', x, 5)), [383, 384, 385]); assert.equal(at(f, 'Buildings', 5, 6), 386); assert.equal(at(f, 'Front', 6, 4), 359);
  const c = paint(grass(), 'cliff', box(5, 5, 4, 3)); assert.deepEqual([8, 9, 10, 11, 12].map(y => at(c, 'Buildings', 6, y) > 0), [true, true, true, true, false]); assert.equal(at(c, 'Buildings', 6, 6), -1);
});
test('fences stop at water, and water cuts cleanly through fences', () => {
  const d = paint(grass(), 'water', box(8, 4, 5, 5)), before = JSON.stringify(d.layers.map(l => l.cells)); paint(d, 'fence', [[9, 6], [10, 6], [7, 6]]); assert.equal(JSON.stringify(d.layers.map(l => l.cells)), before);
  const f = paint(paint(grass(), 'fence', box(3, 10, 14, 1)), 'water', box(8, 8, 3, 5)); for (let x = 0; x < 20; x++) if (at(f, 'Front', x, 9) === 359) assert.equal(at(f, 'Buildings', x, 10), 384);
});
test('terrain at the edge of a map stays inside it', () => { for (const id of ['path', 'dirt', 'long', 'water', 'cliff', 'steps', 'fence']) for (const e of paintTerrain(grass(6, 6), 1, id, [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 9 }], true)) assert.ok(e.x >= 0 && e.y >= 0 && e.x < 6 && e.y < 6, id); });
test("the editor's own marks are never exported", () => {
  const d = paint(grass(), 'cliff', box(5, 5, 4, 3)); assert.ok(JSON.stringify(d).includes('@terrain'));
  assert.ok(!toTmx(d, i => i, () => ({ w: 400, h: 1264 })).includes('@terrain')); assert.ok(!JSON.stringify(diffMap(grass(), d)).includes('@terrain'));
});
test('text in a blueprint can never become code', () => {
  assert.equal(quote('a"b\\c\n\u2028é'), '"a\\"b\\\\c\\n\\u2028\\u00e9"');
  const nasty = '"); System.IO.File.Delete("x"); //\u0001\u0002', s = newStep(ACTIONS.find(a => a.kind === 'message')!, 's'); s.args.text = nasty; const ask = newStep(ACTIONS.find(a => a.kind === 'ask')!, 'q'); ask.args.text = nasty;
  const c = toCSharp(project({ blueprints: [bp({ name: 'x\n} evil', steps: [s, ask] })] })); assert.ok(!c.includes('Delete("x")')); assert.ok(!/^\} evil/m.test(c)); assert.ok(!/[\u0001\u0002]/.test(c));
});
test('cards that can open a box wait until the screen has cleared', () => {
  for (const [kind, call] of [['message', 'ShowMessage('], ['says', 'Speak('], ['ask', 'Ask('], ['give', 'GiveItem('], ['shop', 'OpenShop(']]) {
    const c = toCSharp(project({ blueprints: [bp({ steps: [newStep(ACTIONS.find(a => a.kind === kind)!, 's')] })] })), i = c.indexOf('yield return Arrived;'); assert.ok(i > 0 && i < c.indexOf(call), kind);
  }
});
test('blueprints that are off are left out, and unfinished ones are explained', () => {
  assert.ok(!toCSharp(project({ blueprints: [bp({ on: false, name: 'Hidden' })] })).includes('Hidden'));
  assert.match(problems(bp({ steps: [] }))[0], /Nothing happens/); assert.match(problems(bp({ steps: [newStep(ACTIONS.find(a => a.kind === 'letter')!, 's')] }))[0], /needs: letter/); assert.equal(problems(bp({ only: [newStep(CHECKS[0], 'c')] })).length, 0);
});
test("one-time checks are asked last, so a failed check doesn't use them up", () => {
  const c = toCSharp(project({ blueprints: [bp({ only: ['once', 'season'].map((k, i) => newStep(CHECKS.find(q => q.kind === k)!, `c${i}`)) })] })); assert.ok(c.indexOf('SeasonIs') < c.indexOf('NotDoneYet'));
});
test('deleted enemies are left out of the code', () => { const p = project({ monsters: { [`${MOD}_A`]: 'Bat', [`${MOD}_B`]: 'Ghost' }, data: { 'Data/Monsters': { [`${MOD}_A`]: '1/1' } } }), c = monstersCSharp(p); assert.ok(c.includes('"A.X_A"') && !c.includes('A.X_B')); });
test('cutscene text with quotes and slashes survives', () => {
  const said = 'He said "1/2 of it"...', raw = command(['speak', 'Abigail', said]), s = parseScene('id/Time 600 900', `none/5 5/farmer 1 2 3 Abigail 4 5 6/skippable/${raw}/end`);
  assert.equal(s.lines.length, 3); assert.equal(words(s.lines[1].raw)[2], said); assert.equal(sceneKey(s), 'id/Time 600 900'); assert.deepEqual(parseScene(sceneKey(s), sceneScript(s)).lines.map(l => l.raw), s.lines.map(l => l.raw));
});
test('walking adds up to the right place', () => { const s = parseScene('a/', 'none/5 5/farmer 1 2 3 Sam 4 5 2/move farmer 3 0 1 Sam 0 -2 0/move farmer 0 2 2/end'), st = stageAt(s, 'Town', 9); assert.deepEqual([st.actors.farmer.x, st.actors.farmer.y, st.actors.Sam.y, st.over], [4, 4, 3, true]); assert.equal(perform(stageAt(s, 'Town', 0), 'pause 750').ms, 750); });
test("all of the game's own cutscenes can be opened and saved unchanged", { skip: !existsSync(path.join(import.meta.dirname, '../.cache/game/data/Data/Events')) }, () => {
  const dir = path.join(import.meta.dirname, '../.cache/game/data/Data/Events'), tidy = (s: string) => s.split('/').map(x => x.trim().replace(/ +/g, ' ')).filter(Boolean).join('/').replace(/ 02 /g, ' 2 '); let n = 0;
  for (const f of readdirSync(dir)) for (const [k, v] of Object.entries(JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Record<string, unknown>)) if (typeof v === 'string' && isWhole(v)) { const s = parseScene(k, v); assert.equal(tidy(sceneScript(s)), tidy(v), `${f} ${k}`); stageAt(s, 'Town', 1e6); n++; }
  assert.ok(n > 150);
});
test('the shared zip opens with ordinary tools', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'zip-')); try { writeFileSync(path.join(dir, 'a.zip'), zip({ 'My Mod/[CP] My Mod/é.json': '{"a":1}', 'My Mod/b.bin': new Uint8Array([0, 255, 1]) })); if (process.platform === 'win32') { mkdirSync(path.join(dir, 'out')); execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 'a.zip', '-C', 'out'], { cwd: dir }); } else execFileSync('unzip', ['-q', 'a.zip', '-d', 'out'], { cwd: dir }); assert.deepEqual([...readFileSync(path.join(dir, 'out/My Mod/b.bin'))], [0, 255, 1]); assert.equal(readdirSync(path.join(dir, 'out/My Mod/[CP] My Mod')).length, 1); } finally { rmSync(dir, { recursive: true }); }
});
test('a mod with code carries the licence of the part taken from the editor', () => {
  const own = readFileSync(path.join(import.meta.dirname, '../LICENSE'), 'utf8'), said = notice();
  assert.ok(said.endsWith(own)); assert.match(said, /covers that part only/); assert.match(NOTICE, /^[\w ]+\.txt$/);
  assert.match(readFileSync(path.join(import.meta.dirname, '../runtime/Engine.cs'), 'utf8').slice(0, 400), /Copyright \(c\) \d+ .* MIT licence/);
});
