import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import type { ExportSource } from '../shared/exporter.ts';
import { exportProject, goodVersion } from '../shared/exporter.ts';
import { festivalMap, festivalScene, festivalSetup, hoursText, isScript, readDay, readHours } from '../shared/festivals.ts';
import type { JsonObject, MapDoc, OwnTerrain, Project } from '../shared/model.ts';
import { MOD, byId, slug } from '../shared/model.ts';
import { QUEST_KINDS, letterBody, letterText, newQuest, parseQuest, questText, readStart, startEntry } from '../shared/quests.ts';
import { mergeArt, mergeMap, mergeValue } from '../shared/rebase.ts';
import { ownAt, ownTemplate, paintOwn, paintRoom, roomAt } from '../shared/rooms.ts';
import { choiceRaw, parseChoice, parseScene, perform, sceneScript, stageAt, type Choice } from '../shared/scenes.ts';
import { keyFor, languageFiles, projectTexts } from '../shared/translate.ts';
import { unzip, zip } from '../server/zip.ts';

const cache = path.join(import.meta.dirname, '../.cache/game'), noGame = { skip: !existsSync(path.join(cache, 'index.json')) };
const data = (a: string) => JSON.parse(readFileSync(path.join(cache, `data/${a}.json`), 'utf8'));
const tmp = mkdtempSync(path.join(os.tmpdir(), 'editor-test-')); process.env.PROJECTS_DIR = path.join(tmp, 'projects'); after(() => rmSync(tmp, { recursive: true, force: true }));
const store = await import('../server/store.ts'), { looseJson, readMods } = await import('../server/game.ts');
const project = (p: Partial<Project> = {}): Project => ({ id: 'x', name: 'X', author: 'A', version: '1.0.0', description: '', uniqueId: 'A.X', areas: {}, maps: [], textures: {}, data: {}, stamps: [], ...p });
const field = (w = 30, h = 24): MapDoc => ({ w, h, props: {}, sheets: [{ id: 't', image: 'Maps/townInterior', first: 1, columns: 32, count: 2176, props: {} }, { id: 'w', image: 'Maps/walls_and_floors', first: 2177, columns: 16, count: 592, props: {} }, { id: 'o', image: 'Mods/x', first: 2769, columns: 4, count: 16, props: {} }], layers: ['Back', 'Back2', 'Buildings', 'Front'].map(id => ({ id, visible: true, cells: new Array(w * h).fill(0), anim: {}, props: {} })) });
type Edits = ReturnType<typeof paintRoom>;
const put = (d: MapDoc, edits: Edits) => { for (const e of edits) { const l = d.layers.find(q => q.id === e.layer)!, i = e.y * d.w + e.x; l.cells[i] = e.cell; if (e.props && Object.keys(e.props).length) l.props[i] = e.props; else if (e.props) delete l.props[i]; } return d; };
const box = (x: number, y: number, w: number, h: number) => Array.from({ length: w * h }, (_, i) => ({ x: x + i % w, y: y + Math.floor(i / w) }));
const at = (d: MapDoc, l: string, x: number, y: number) => d.layers.find(q => q.id === l)!.cells[y * d.w + x], style = { wall: 0, floor: 0 }, room = (d: MapDoc, pts: { x: number; y: number }[], on = true, s = style) => put(d, paintRoom(d, 1, 2177, s, pts, on));

test('a room gets three rows of wall, solid edges and a way out', () => {
  const d = room(field(), [...box(8, 10, 6, 4), { x: 10, y: 14 }]);
  assert.equal(at(d, 'Back', 8, 7), 2177); assert.equal(at(d, 'Back', 8, 8), 2177 + 16); assert.equal(at(d, 'Buildings', 8, 9), 2177 + 32); assert.ok(at(d, 'Back', 8, 10) >= 2177 + 336);
  for (let x = 7; x <= 14; x++) for (let y = 6; y <= 14; y++) { const inside = (x >= 8 && x <= 13 && y >= 10 && y <= 13) || (x === 10 && y === 14); if (inside) { assert.equal(at(d, 'Buildings', x, y), 0, `${x},${y}`); assert.equal(roomAt(d, x, y), 'room'); } else if ((y !== 7 && y !== 8 || x === 7 || x === 14) && !(y === 14 && (x === 7 || x === 14))) assert.ok(at(d, 'Buildings', x, y) > 0, `${x},${y} can be walked through`); }
});
test('rooms come out the same in any order, and erasing leaves nothing behind', () => {
  const pts = [...box(8, 10, 6, 4), ...box(14, 12, 5, 5)], a = room(field(), pts), b = pts.toReversed().reduce((d, p) => room(d, [p]), field()), cells = (d: MapDoc) => d.layers.map(l => [l.cells, l.props]);
  assert.deepEqual(cells(a), cells(b)); room(a, pts, false); assert.deepEqual(cells(a), cells(field()));
});
test('furniture in a room survives painting around it', () => { const d = room(field(), box(8, 10, 6, 4)); d.layers[2].cells[12 * d.w + 9] = 500; room(d, box(9, 11, 3, 3), true, { wall: 5, floor: 9 }); assert.equal(at(d, 'Buildings', 9, 12), 500); });
test('rooms at the edge of a map stay inside it', () => { for (const e of paintRoom(field(6, 6), 1, 2177, style, [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 9 }], true)) assert.ok(e.x >= 0 && e.y >= 0 && e.x < 6 && e.y < 6); assert.deepEqual(paintRoom(field(), 1, 2177, style, [], true), []); });
test('your own ground joins up, and can be erased', () => {
  const t: OwnTerrain = { id: 'a', name: 'A', image: 'Mods/x', x: 0, y: 0 }, lay = (d: MapDoc, pts: { x: number; y: number }[], on = true) => put(d, paintOwn(d, 2769, 4, t, pts, on)), d = lay(field(), box(5, 5, 3, 2));
  assert.equal(at(d, 'Back2', 6, 5), 2769 + 15); assert.equal(at(d, 'Back2', 4, 4), 2769 + 8); assert.equal(at(d, 'Back2', 8, 7), 2769 + 1); assert.equal(ownAt(d, 2769, 4, t, 6, 5), 15);
  assert.deepEqual(d.layers[1].cells, box(5, 5, 3, 2).reduce((m, p) => lay(m, [p]), field()).layers[1].cells); lay(d, box(4, 4, 5, 4), false); assert.ok(d.layers.every(l => l.cells.every(c => !c)));
  const px = ownTemplate([100, 50, 20]); assert.equal(px[3], 0); assert.equal(px[(60 * 64 + 60) * 4 + 3], 255);
});
test('a choice in a cutscene keeps its text and steps', () => {
  const c: Choice = { question: 'Tea or coffee?', answers: [{ text: 'Tea', lines: ['speak Lewis "Good pick."', 'pause 500'] }, { text: 'Coffee', lines: [] }] }; assert.deepEqual(parseChoice(choiceRaw(c)), c);
  const s = parseScene('a/', `none/5 5/farmer 1 2 3 Lewis 4 5 2/${choiceRaw(c)}/move farmer 1 0 1/end`); assert.equal(s.lines.length, 3); assert.equal(parseScene('a/', sceneScript(s)).lines[0].raw, s.lines[0].raw); assert.equal(stageAt(s, 'Town', 3).actors.farmer.x, 2);
  const nasty = parseChoice(choiceRaw({ question: 'a#b/c(break)"d"\\', answers: [{ text: '#', lines: ['speak Lewis "a (break) b"'] }, { text: '', lines: [] }] })); assert.equal(nasty.answers.length, 2); assert.equal(nasty.answers[0].lines.length, 1);
  const st = stageAt(s, 'Town', 0); perform(st, s.lines[0].raw); assert.equal(st.ask?.answers.length, 2);
});
test("all of the game's own quests can be opened and saved unchanged", noGame, () => { const all = Object.entries(data('Data/Quests') as Record<string, string>); assert.ok(all.length > 50); for (const [k, v] of all) { const q = parseQuest(v), f = v.split('/'), g = questText(q).split('/'); assert.deepEqual(parseQuest(g.join('/')), q, k); assert.deepEqual([g[0], g[1], g[5], g[6], g[8] ?? 'false'], [f[0], f[1], f[5] || '-1', f[6], f[8] ?? 'false'], k); if (q.type === 'Monster') assert.equal(g[4].split(' ')[3], f[4].split(' ')[3] ?? 'false', k); } });
test('a new quest of every kind reads back the same, with how it starts', () => {
  for (const k of QUEST_KINDS) { const q = newQuest(k.type, 'A/B'.replace('/', '-')); assert.deepEqual(parseQuest(questText(q)), q, k.type); assert.equal(questText({ ...q, title: 'a/b', text: 'c/d' }).split('/').length, questText(q).split('/').length); }
  const start = readStart('Q', undefined, undefined); for (const s of [{ ...start, how: 'letter', when: 'date', season: 'fall', day: 5, letter: 'Hello @\nBye' }, { ...start, how: 'journal', when: 'hearts', person: 'Sam', hearts: 4 }] as (typeof start)[]) {
    const back = readStart('Q', startEntry('Q', s), s.how === 'letter' ? letterText('Q', 'T', s.letter) : undefined); assert.equal(back.how, s.how); assert.equal(back.when, s.when); assert.equal(back.day, s.when === 'date' ? 5 : back.day); if (s.when === 'hearts') assert.deepEqual([back.person, back.hearts], ['Sam', 4]);
  } assert.equal(letterBody(letterText('Q', 'T', 'Hello @\nBye')), 'Hello @\nBye');
});
test('festivals keep their place, hours, people and map', () => {
  assert.deepEqual(readDay('summer18'), { season: 'summer', day: 18 }); assert.equal(readDay('x'), null); assert.deepEqual(readHours(hoursText({ place: 'Beach', from: 900, to: 1400 })), { place: 'Beach', from: 900, to: 1400 });
  const s = { ...festivalScene('event1/-1000 -1000/farmer 0 0 2'), actors: [{ name: 'farmer', x: 5, y: 6, dir: 0 }, { name: 'Lewis', x: 7, y: 6, dir: 2 }] }, back = festivalScene(festivalSetup('summer18', s, 'Town')); assert.deepEqual(back.actors, s.actors); assert.equal(festivalMap(back), 'Town'); assert.equal(back.music, 'event1');
  assert.ok(isScript('set-up_y2') && isScript('conditions') && !isScript('Lewis') && !isScript('Abigail_y2'));
});
test('translations only list text from this mod, and keep codes safe', () => {
  const p = project({ data: { 'Data/Objects': { [`${MOD}_Pie`]: { Name: 'Pie', DisplayName: 'Pie', Description: 'So tasty.', Price: 5 } }, 'Data/Quests': { q: questText(newQuest('ItemDelivery', 'Help')) } } }), none = () => null;
  assert.equal(languageFiles(p, none), null); const texts = projectTexts(p, none).map(t => t.text); assert.ok(texts.includes('So tasty.') && texts.includes('Help') && !texts.includes('5')); p.translations = { de: { 'So tasty.': 'Lecker.', Help: 'Hilfe/Los' } };
  const f = languageFiles(p, none)!, en = JSON.parse(f.files['i18n/default.json']), de = JSON.parse(f.files['i18n/de.json']), key = f.keyOf.get(keyFor('So tasty.'))!; assert.equal(en[key], 'So tasty.'); assert.equal(de[key], 'Lecker.'); assert.ok(!Object.values(de).some(v => String(v).includes('/')));
});
test('a game update keeps your changes and brings in the new ones', () => {
  assert.deepEqual(mergeValue({ a: 1, b: 1, c: 1 }, { a: 2, b: 1, c: 1 }, { a: 1, b: 5, c: 1, d: 9 }), { a: 2, b: 5, c: 1, d: 9 }); assert.equal(mergeValue('x', 'x', 'y'), 'y'); assert.equal(mergeValue('x', 'z', 'y'), 'z');
  const was = field(), mine = field(), now = field(); mine.layers[0].cells[5] = 9; now.layers[0].cells[7] = 8; const m = mergeMap(was, mine, now)!; assert.deepEqual([m.layers[0].cells[5], m.layers[0].cells[7]], [9, 8]); assert.equal(mergeMap(was, mine, field(31, 24)), null);
  const px = (v: number[]) => ({ width: 2, height: 1, data: new Uint8Array(v.flatMap(n => [n, n, n, 255])) }); assert.deepEqual([...mergeArt(px([1, 1]), px([7, 1]), px([1, 4])).data].filter((_, i) => i % 4 === 0), [7, 4]);
});
test('versions, IDs and list tables', () => {
  for (const v of ['1.0.0', '1.2', '2.0.0-beta.1']) assert.ok(goodVersion(v), v); for (const v of ['', 'one', '1', '1.0.0.0', '01.0.0', '1.0.0 beta']) assert.ok(!goodVersion(v), v);
  assert.equal(slug("Lewis's café"), 'LewissCafe'); assert.deepEqual(byId([{ Id: 'a', n: 1 }]), { a: { Id: 'a', n: 1 } }); assert.deepEqual(byId({ a: 1 }), { a: 1 });
});
test('mods made on top of other mods load after them, and say what they need', () => {
  const px = { width: 16, height: 16, data: new Uint8Array(1024) }, src: ExportSource = { map: () => field(), originalMap: () => null, originalData: a => a === 'Data/Objects' ? { 'Other.Mod_Pie': { Price: 5, DisplayName: 'Pie' } } : null, texture: () => px, originalTexture: () => px, textureSize: () => ({ w: 16, h: 16 }), encodePng: () => new Uint8Array(), mods: [{ id: 'Other.Mod', name: 'Other' }, { id: 'Other.Mod2', name: 'Unrelated' }], inGame: () => true };
  const p = project({ withMods: true, data: { 'Data/Objects': { 'Other.Mod_Pie': { Price: 9, DisplayName: 'Pie' } } } }), r = exportProject(p, src), c = JSON.parse(r.files['content.json'] as string).Changes as JsonObject[], m = JSON.parse(r.files['manifest.json'] as string); assert.equal(c[0].Priority, 'Late'); assert.deepEqual(c[0].Fields, { 'Other.Mod_Pie': { Price: 9 } }); assert.deepEqual(m.Dependencies.map((d: JsonObject) => d.UniqueID), ['Other.Mod']); assert.deepEqual(r.needs, ['Other']);
});
test('a saved copy opens again, and unsafe zips are refused', () => {
  const files = { 'project.json': Buffer.from('{}'), 'maps/é.json': new Uint8Array([1, 2, 3]) }, back = unzip(zip(files)); assert.deepEqual([...back['maps/é.json']], [1, 2, 3]);
  assert.throws(() => unzip(Buffer.from('not a zip'))); assert.throws(() => unzip(zip({ a: new Uint8Array(5000) }), 1000)); for (const bad of ['../evil', '/evil', 'a/../../evil', 'C:\\evil']) { let out: Record<string, unknown> = {}; try { out = unzip(zip({ [bad]: 'x' })); } catch { /* refused */ } assert.throws(() => store.importProject(out as never)); }
});
test('projects are saved, copied, backed up, put back and imported', noGame, () => {
  const p = store.newProject('My Mod', 'Me'); assert.throws(() => store.checkRev(p.id, 99)); store.checkRev(p.id, store.loadProject(p.id).rev ?? 0);
  p.data = { 'Data/Objects': { 24: { Price: 1 } } }; store.saveProject(p); store.backup(p.id); const [b] = store.listBackups(p.id); assert.ok(b && !Number.isNaN(b.time));
  p.data = {}; store.saveProject(p); const back = store.restore(p.id, b.id); assert.deepEqual(store.loadProject(p.id).data, { 'Data/Objects': { 24: { Price: 1 } } }); assert.ok((back.rev ?? 0) > (p.rev ?? 0)); assert.throws(() => store.restore(p.id, '../../x'));
  const copy = store.duplicate(p.id); assert.notEqual(copy.id, p.id); assert.notEqual(copy.uniqueId, p.uniqueId); assert.ok(!existsSync(path.join(store.projectsDir, copy.id, '.backups')));
  const again = store.importProject(unzip(zip(store.projectFiles(p.id)))); assert.deepEqual(again.data, store.loadProject(p.id).data); store.binProject(copy.id); assert.ok(readdirSync(path.join(store.projectsDir, '.deleted')).length === 1);
});
test('a project follows the game when it changes', noGame, () => {
  const p = store.newProject('Follow', 'Me'); p.data = { 'Data/Objects': { 24: { ...data('Data/Objects')[24], Price: 77 } } }; store.saveProject(p);
  const base = path.join(store.projectsDir, p.id, 'base/data'), f = path.join(base, readdirSync(base)[0]), old = JSON.parse(readFileSync(f, 'utf8')); old[24].Edibility = 1; writeFileSync(f, JSON.stringify(old)); const saved = store.loadProject(p.id); saved.base = 'older'; (saved.data['Data/Objects'][24] as JsonObject).Edibility = 1; writeFileSync(path.join(store.projectsDir, p.id, 'project.json'), JSON.stringify(saved));
  const { project: q, notes } = store.openProject(p.id), e = q.data['Data/Objects'][24] as JsonObject; assert.equal(e.Price, 77); assert.equal(e.Edibility, data('Data/Objects')[24].Edibility); assert.match(notes[0], /changed/); assert.equal(store.listBackups(p.id).length > 0, true);
});
test('damaged or hostile project files are refused', () => {
  for (const bad of [null, [], { id: 'a' }, { ...project(), data: [] }, { ...project(), maps: ['../x'] }, { ...project(), textures: { '../../x': { w: 1, h: 1 } } }, { ...project(), terrains: [{}] }, { ...project(), uniqueId: 'a/b' }]) assert.throws(() => store.checkProject(bad), JSON.stringify(bad)?.slice(0, 80));
  assert.throws(() => store.parse('{"__proto__":{"x":1}}')); for (const id of ['..', 'a/b', '', '.x', 'A B']) assert.throws(() => store.projectDir(id), id); assert.throws(() => store.checkPng(new Uint8Array([1, 2, 3])));
});
test("other mods' manifests are read the relaxed way the game reads them", () => {
  assert.deepEqual(looseJson('\uFEFF{ // hi\n "a": "x // y", /* z */ "b": [1, 2,], }'), { a: 'x // y', b: [1, 2] }); const dir = path.join(tmp, 'mods'); for (const [d, m] of [['A', '{"UniqueID":"A.A","Name":"A","Version":"1.0.0",}'], ['Group/B', '{"UniqueID":"B.B","Name":"B","Version":"2.0.0"}'], ['.Off', '{"UniqueID":"C.C","Name":"C","Version":"1.0.0"}'], ['Bad', '{{{']]) { mkdirSync(path.join(dir, d), { recursive: true }); writeFileSync(path.join(dir, d, 'manifest.json'), m); }
  assert.deepEqual(readMods(dir).map(m => m.id).sort(), ['A.A', 'B.B']);
});
