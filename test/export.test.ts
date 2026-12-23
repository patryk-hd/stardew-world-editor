import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { ExportSource, Pixels } from '../shared/exporter.ts';
import { changedAreas, diffMap, exportProject } from '../shared/exporter.ts';
import type { JsonObject, MapDoc, Project } from '../shared/model.ts';
import { MOD, formatWarps, parseWarps, slug } from '../shared/model.ts';
import { toTmx } from '../shared/tmx.ts';

const layer = (id: string, cells: number[]) => ({ id, visible: true, cells, anim: {}, props: {} });
const map = (cells = [1, 1, 1, 1, 1, 1]): MapDoc => ({ w: 3, h: 2, props: { Outdoors: 'T' }, sheets: [{ id: 'ground', image: 'Maps/spring_outdoorsTileSheet', first: 1, columns: 25, count: 1975, props: {} }], layers: [layer('Back', cells), layer('Buildings', [0, 0, 0, 0, 0, 0])] });
const pixels = (w: number, h: number): Pixels => ({ width: w, height: h, data: new Uint8Array(w * h * 4) });
const project = (p: Partial<Project> = {}): Project => ({ id: 'x', name: 'X', author: 'A', version: '1.0.0', description: '', uniqueId: 'A.X', areas: {}, maps: [], textures: {}, data: {}, stamps: [], ...p });
const source = (s: Partial<ExportSource> = {}): ExportSource => ({ map: () => map(), originalMap: () => map(), originalData: () => ({}), texture: () => pixels(32, 32), originalTexture: () => pixels(32, 32), textureSize: () => ({ w: 400, h: 1264 }), encodePng: p => p.data, ...s });
const changes = (p: Project, s: ExportSource) => { const r = exportProject(p, s); return { ...r, list: JSON.parse(r.files['content.json'] as string).Changes as JsonObject[] }; };

test('only the changed fields of an existing item are exported', () => {
  const s = source({ originalData: () => ({ 24: { Name: 'Parsnip', Price: 35, Tags: ['a'] } }) });
  const { list } = changes(project({ data: { 'Data/Objects': { 24: { Name: 'Parsnip', Price: 99, Tags: ['a'] } } } }), s);
  assert.equal(list.length, 1); assert.deepEqual(list[0].Fields, { 24: { Price: 99 } }); assert.equal(list[0].Entries, undefined);
});
test('an entry put back to its original value exports nothing', () => {
  const s = source({ originalData: () => ({ 24: { Price: 35 } }) }), r = changes(project({ data: { 'Data/Objects': { 24: { Price: 35 } } } }), s);
  assert.equal(r.list.length, 0); assert.match(r.warnings[0], /does nothing/);
});
test('shop stock changes row by row so other mods keep theirs', () => {
  const s = source({ originalData: () => ({ SeedShop: { Items: [{ Id: 'a', Price: 1 }, { Id: 'b', Price: 2 }] } }) });
  const { list } = changes(project({ data: { 'Data/Shops': { SeedShop: { Items: [{ Id: 'a', Price: 5 }, { Id: 'c', Price: 3 }] } } } }), s);
  assert.deepEqual(list, [{ LogName: 'Edit Data/Shops SeedShop Items', Action: 'EditData', Target: 'Data/Shops', TargetField: ['SeedShop', 'Items'], Entries: { a: { Id: 'a', Price: 5 }, c: { Id: 'c', Price: 3 }, b: null } }]);
});
test('files the game does not have are created before they are edited', () => {
  const { list, files } = changes(project({ data: { [`Characters/Dialogue/${MOD}_Jo`]: { Mon: 'Hi' } } }), source({ originalData: () => null }));
  assert.deepEqual(list.map(c => c.Action), ['Load', 'EditData']); assert.ok(files['assets/blank.json']);
});
test('an edited original map ships only the tiles that changed', () => {
  const now = map([1, 1, 5, 0, 1, 1]), d = diffMap(map(), now);
  assert.deepEqual(d.overlay!.layers.map(l => [l.id, l.cells]), [['Back', [0, 0, 5, 0, 0, 0]]]);
  assert.deepEqual(d.removed, [{ Layer: 'Back', Position: { X: 0, Y: 1 }, Remove: 'true' }]);
});
test('adding an exit keeps the exits that were already there', () => {
  const old = map(), now = map(); old.props.Warp = '0 0 Farm 1 1'; now.props.Warp = `0 0 Farm 1 1 2 1 ${MOD}_Cave 4 4`;
  const { list } = changes(project({ maps: ['Maps/Town'] }), source({ map: () => now, originalMap: () => old }));
  assert.deepEqual(list, [{ LogName: 'Edit Maps/Town', Action: 'EditMap', Target: 'Maps/Town', AddWarps: [`2 1 ${MOD}_Cave 4 4`] }]);
});
test('new areas use the real mod ID inside map files, where tokens do not work', () => {
  const doc = map(); doc.props.Warp = `0 0 ${MOD}_Cave 1 1`;
  const { files } = changes(project({ maps: [`Maps/${MOD}_Grove`] }), source({ map: () => doc }));
  const tmx = Object.entries(files).find(([f]) => f.endsWith('.tmx'))![1] as string;
  assert.ok(tmx.includes('0 0 A.X_Cave 1 1')); assert.ok(!tmx.includes('{{'));
});
test('redrawn art ships only the squares that changed', () => {
  const now = pixels(48, 32); now.data[(20 * 48 + 20) * 4 + 3] = 255; now.data.fill(9, 0, 4);
  assert.deepEqual(changedAreas(pixels(48, 32), now), [{ X: 0, Y: 0, Width: 16, Height: 16 }, { X: 16, Y: 16, Width: 16, Height: 16 }]);
  const { files } = changes(project({ textures: { 'Maps/springobjects': { w: 48, h: 32, isNew: false } } }), source({ texture: () => now, originalTexture: () => { const p = pixels(48, 32); p.data.fill(7, 40 * 4, 41 * 4); now.data.set([7, 7, 7, 7], 40 * 4); return p; } }));
  assert.equal((files['assets/art/Maps_springobjects.png'] as Uint8Array)[40 * 4], 0, 'the unchanged original pixel is left out');
});
test('exits and names survive a round trip', () => {
  assert.equal(formatWarps(parseWarps('1 2 Farm 3 4  5 6 Town 7 8')), '1 2 Farm 3 4 5 6 Town 7 8'); assert.equal(slug("Élodie's old mill"), 'ElodiesOldMill');
});
test('a mod folder made by somebody else is never overwritten', async () => {
  const { writeMod } = await import('../server/store.ts'), dir = mkdtempSync(path.join(os.tmpdir(), 'editor-test-'));
  const theirs = path.join(dir, 'theirs'), ours = path.join(dir, 'ours'), manifest = JSON.stringify({ UniqueID: 'A.X' });
  mkdirSync(theirs); writeFileSync(path.join(theirs, 'manifest.json'), manifest);
  assert.throws(() => writeMod(theirs, 'A.X', { 'manifest.json': '{}' }), /left alone/); assert.equal(readFileSync(path.join(theirs, 'manifest.json'), 'utf8'), manifest);
  writeMod(ours, 'A.X', { 'manifest.json': manifest, 'old.txt': '1' }); writeFileSync(path.join(ours, 'notes.txt'), 'mine');
  writeMod(ours, 'A.X', { 'manifest.json': manifest }); assert.deepEqual(readdirSync(ours).filter(f => !f.startsWith('.')).sort(), ['manifest.json', 'notes.txt']);
  assert.throws(() => writeMod(ours, 'A.X', { '../escape.txt': 'x' })); rmSync(dir, { recursive: true });
});

const maps = path.join(import.meta.dirname, '../.cache/game/maps/Maps');
test('every map in the game can be written without losing a tile', { skip: !existsSync(maps) && 'run npm run import first' }, () => {
  for (const f of readdirSync(maps, { recursive: true }) as string[]) {
    if (!f.endsWith('.json')) continue;
    const doc: MapDoc = JSON.parse(readFileSync(path.join(maps, f), 'utf8')), xml = toTmx(doc, i => i, () => ({ w: 400, h: 400 }));
    const written = [...xml.matchAll(/<data encoding="csv">([^<]*)<\/data>/g)].map(m => m[1].split(',').map(Number));
    assert.equal(written.length, doc.layers.length, f);
    doc.layers.forEach((l, n) => { assert.equal(written[n].length, doc.w * doc.h, `${f} ${l.id}`); assert.equal(written[n].filter(Boolean).length, l.cells.filter(Boolean).length, `${f} ${l.id}`); });
  }
});
