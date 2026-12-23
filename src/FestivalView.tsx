import { useEffect, useMemo, useState } from 'react';
import type { Json, MapDoc } from '../shared/model.ts';
import { MOD } from '../shared/model.ts';
import { DATES, festivalFile, festivalMap, festivalScene, festivalSetup, hoursText, isScript, readDay, readHours, type Hours } from '../shared/festivals.ts';
import { MUSIC, line, type Scene } from '../shared/scenes.ts';
import { S, ask, changed, entry, getMap, keys, label, loadData, loadMap, mapOf, mapTitle, notify, original, setEntry, text, toast, together, useStore } from './store.ts';
import { Choose, DAYS, SEASONS, TIMES, clock, people, places } from './pickers.tsx';
import { Num } from './QuestView.tsx';
import { Stageboard } from './SceneView.tsx';
import { blocked } from './mapengine.ts';
import { Dialog } from './ui.tsx';

const title = (day: string) => { const d = readDay(day); return d ? `${d.season[0].toUpperCase()}${d.season.slice(1)} ${d.day}, ${DAYS[(d.day - 1) % 7][1]}` : day; };
const order = (day: string) => { const d = readDay(day); return d ? SEASONS.findIndex(s => s[0] === d.season) * 28 + d.day : 999; };
const free = (a: string, k: string) => original(a)?.[k] !== undefined ? null : undefined;

/** The open tile nearest to a spot, away from the edges and from tiles that are taken. */
function openTile(d: MapDoc, cx: number, cy: number, taken: Set<string> = new Set(), room = false): { x: number; y: number } {
  let at = { x: Math.max(0, Math.min(d.w - 1, cx)), y: Math.max(0, Math.min(d.h - 1, cy)) }, near = Infinity;
  for (let y = 3; y < d.h - 1; y++) for (let x = 2; x < d.w - 2; x++) { const k = Math.hypot(x - cx, y - cy); if (k < near && !taken.has(`${x},${y}`) && !blocked(d, x, y) && (!room || (!blocked(d, x + 1, y) && !blocked(d, x, y - 1) && !blocked(d, x + 1, y - 1)))) { near = k; at = { x, y }; } }
  return at;
}
/** Finds places on a map of another size for people who would stand off its edge or inside something solid, keeping them near each other. */
function fitOn(d: MapDoc, was: MapDoc | null, actors: Scene['actors']): Scene['actors'] {
  const off = (a: { x: number; y: number }) => a.x < 0 || a.y < 0 || a.x >= d.w || a.y >= d.h; if (was && was.w === d.w && was.h === d.h) return actors;
  const from = actors[0], to = off(from) || blocked(d, from.x, from.y) ? openTile(d, Math.floor(d.w / 2), Math.floor(d.h / 2), new Set(), true) : from, taken = new Set<string>();
  return actors.map(a => { const w = { x: a.x - from.x + to.x, y: a.y - from.y + to.y }, at = off(w) || blocked(d, w.x, w.y) || taken.has(`${w.x},${w.y}`) ? openTile(d, Math.max(2, Math.min(d.w - 3, w.x)), Math.max(3, Math.min(d.h - 2, w.y)), taken) : w; taken.add(`${at.x},${at.y}`); return { ...a, ...at }; });
}

export function FestivalView() {
  useStore(); const [make, setMake] = useState(false), day = S.festival, file = day ? festivalFile(day) : '';
  useEffect(() => { void loadData(DATES); }, []); useEffect(() => { if (file) void loadData(file); }, [file]);
  const days = original(DATES) ? keys(DATES).sort((a, b) => order(a) - order(b)) : [], ready = !!day && (!S.index.data[file] || !!original(file)) && days.includes(day);
  return <div className="world data"><nav className="list"><button className="primary" onClick={() => setMake(true)}>New festival</button><div className="scroll">{days.map(d => <button key={d} className={'row' + (d === day ? ' on' : '')} onClick={() => { S.festival = d; notify(); }}><span>{text(entry(DATES, d))}<br /><small>{title(d)}</small></span>{(changed(DATES, d) || changed(festivalFile(d))) && <i className="dot" />}</button>)}</div></nav>
    {ready ? <Festival key={day} day={day!} /> : <div className="empty">{day && days.includes(day) ? 'Opening…' : 'Choose a festival on the left, or make a new one.'}</div>}{make && <NewFestival close={() => setMake(false)} />}<datalist id="music">{MUSIC.map(s => <option key={s} value={s} />)}</datalist></div>;
}
function Festival({ day }: { day: string }) {
  const file = festivalFile(day), own = original(file) === null || !S.index.data[file], raw = entry(file, 'set-up'), when = readHours(entry(file, 'conditions')), name = text(entry(file, 'name')), [follow, setFollow] = useState(false);
  const scene = useMemo(() => own && typeof raw === 'string' ? festivalScene(raw) : null, [raw]), map = scene ? festivalMap(scene) : '';
  const put = (k: string, v: Json | undefined) => setEntry(file, k, v), rename = (v: string) => together('data', () => { put('name', v); setEntry(DATES, day, v); });
  const save = (v: Partial<Scene>, m = map) => { if (scene) put('set-up', festivalSetup(day, { ...scene, ...v }, m)); };
  // a different map can be smaller than the one people were placed on
  const useMap = (m: string, place?: string) => { const go = (d: MapDoc | null) => together('data', () => { if (place) hours({ place }); save(d && scene ? { actors: fitOn(d, getMap(`Maps/${map}`), scene.actors) } : {}, m); }); if (!m) return go(null); void loadMap(`Maps/${m}`).then(go, e => toast(e.message)); };
  const talkers = keys(file).filter(k => !isScript(k)), cast = scene ? scene.actors.map(a => a.name).filter(a => a !== 'farmer') : [...new Set(talkers.map(k => k.replace(/_y\d+$/, '')))];
  const hours = (v: Partial<Hours>) => put('conditions', hoursText({ ...when, ...v }));
  const move = (season: string, d: number) => { const to = `${season}${d}`; if (to === day) return; if (entry(DATES, to) !== undefined) return void toast('There is already a festival on that day.'); together('data', () => { for (const k of keys(file)) { const v = entry(file, k)!; setEntry(festivalFile(to), k, k === 'set-up' && scene ? festivalSetup(to, scene, map) : v); setEntry(file, k, undefined); } setEntry(DATES, to, entry(DATES, day)!); setEntry(DATES, day, undefined); }); S.festival = to; notify(); };
  const drop = async () => { if (await ask({ title: own ? `Delete ${name}?` : `Put the original ${name} back?`, ok: own ? 'Delete festival' : 'Put it back', danger: true }) === null) return; together('data', () => { for (const k of Object.keys(S.project!.data[file] ?? {})) setEntry(file, k, undefined); setEntry(DATES, day, undefined); }); if (own) S.festival = null; notify(); };
  const date = readDay(day)!, here = mapOf(when.place)?.slice(5) ?? '';
  const maps = useMemo(() => { const base = here.toLowerCase(); return [...S.project!.maps.filter(m => m.startsWith(`Maps/${MOD}_`)), ...Object.keys(S.index.maps).filter(m => m.slice(5).toLowerCase().startsWith(base))].map((m): [string, string] => [m.slice(5), m.slice(5) === here ? 'As it normally looks' : mapTitle(m)]); }, [here, S.project!.maps.length]);
  const form = <section className="palette"><div className="scroll"><h4>Festival</h4><label className="field">Name<input value={name} onChange={e => rename(e.target.value)} /></label>
    {own ? <><div className="two"><label className="field">Season<Choose label="Season" value={date.season} onChange={s => move(s, date.day)} list={SEASONS} /></label><label className="field">Day<Choose label="Day" value={String(date.day)} onChange={d => move(date.season, +d)} list={Array.from({ length: 28 }, (_, i) => [String(i + 1), String(i + 1)])} /></label></div>
      <label className="field">Place<Choose label="Place" value={when.place} onChange={place => useMap(mapOf(place)?.slice(5) ?? '', place)} list={places()} /></label><label className="field">Decorated map<Choose label="Decorated map" value={map} onChange={m => useMap(m)} list={maps} /><small>To decorate, make a new area from a copy of the place, then choose it here.</small></label></> : <p className="note">{title(day)}, in {mapTitle(mapOf(when.place) ?? when.place)}. The game's code runs this festival's games and contests, so its date and place stay put.</p>}
    <div className="two"><label className="field">Opens<Choose label="Opens" value={String(when.from)} onChange={t => hours({ from: +t })} list={TIMES} /></label><label className="field">Closes<Choose label="Closes" value={String(when.to)} onChange={t => hours({ to: +t })} list={TIMES} /></label></div>{when.to <= when.from && <p className="bad">It has to close after it opens.</p>}<p className="note">Players can walk in between {clock(when.from)} and {clock(when.to)}. When they leave, it's 10 pm.</p>
    {scene && <><label className="field">Music<input list="music" value={scene.music} onChange={e => save({ music: e.target.value.replace(/\//g, '').trim() || 'none' })} /></label><h4>Who comes</h4><Choose label="Invite someone" value="" onChange={v => { const f = scene.actors[0]; if (v) together('data', () => { save({ actors: [...scene.actors, { name: v, x: f.x + 1 + scene.actors.length % 5, y: f.y - 1 - Math.floor(scene.actors.length / 5), dir: 2 }] }); if (entry(file, v) === undefined) put(v, 'What a lovely day for it!$h'); }); }} list={people().filter(([k]) => !cast.includes(k))} /></>}
    {!scene && <h4>What people say</h4>}{cast.map(who => { const a = scene?.actors.findIndex(x => x.name === who) ?? -1; return <details key={who} className="cast"><summary>{label('Data/Characters', who)}{scene && <button className="x" title={`Uninvite ${who}`} onClick={e => { e.preventDefault(); together('data', () => { save({ actors: scene.actors.filter(x => x.name !== who) }); put(who, free(file, who)); }); }}>×</button>}</summary>
      {scene && a > 0 && <label className="field">Faces<Choose label={`${who} faces`} value={String(scene.actors[a].dir)} onChange={d => save({ actors: scene.actors.with(a, { ...scene.actors[a], dir: +d }) })} list={[['0', 'Up'], ['1', 'Right'], ['2', 'Down'], ['3', 'Left']]} /></label>}
      {[who, ...talkers.filter(k => k.startsWith(`${who}_`))].map(k => <label key={k} className="field">{k === who ? 'Says' : /_y(\d+)$/.test(k) ? `Year ${k.match(/_y(\d+)$/)![1]}` : k.slice(who.length + 1)}<textarea value={text(entry(file, k))} onChange={e => put(k, e.target.value.replace(/\n/g, ' '))} /></label>)}{!talkers.includes(`${who}_y2`) && <button className="ghost" onClick={() => put(`${who}_y2`, text(entry(file, who)))}>Say something else from year 2</button>}</details>; })}
    <h4>Shop</h4><p className="note">Put a stall on the festival's map in World, click its tile with Select, and choose "Open a shop".</p>
    {!own && <details><summary>Scripts (advanced)</summary>{keys(file).filter(k => isScript(k) && !/^(name|conditions)$/.test(k)).map(k => <label key={k} className="field">{k}<textarea className="code" spellCheck={false} value={String(entry(file, k))} onChange={e => put(k, e.target.value)} /></label>)}</details>}
    {(own || changed(file) || changed(DATES, day)) && <div className="split"><button className="danger" onClick={() => void drop()}>{own ? 'Delete this festival' : 'Put the original back'}</button></div>}</div></section>;
  return scene ? <><Stageboard key={when.place + map} still="Drag people to where they stand. The farmer is where players arrive." scene={{ ...scene, camera: { x: -1000, y: -1000 }, lines: map ? [line(`changeToTemporaryMap ${map}`)] : [] }} place={when.place} cur={map ? 1 : 0} setCur={() => {}} playing={false} setPlaying={() => {}} follow={follow} setFollow={setFollow} set={v => save(v)} insert={() => {}} /><aside className="side wide">{form}</aside></> : <main className="sheetpane"><div className="form festival">{form}</div></main>;
}
function NewFestival({ close }: { close: () => void }) {
  useStore(); const [name, setName] = useState(''), [season, setSeason] = useState('summer'), [day, setDay] = useState(18), [place, setPlace] = useState('Town'), id = `${season}${day}`, taken = entry(DATES, id) !== undefined, m = mapOf(place), doc = m ? getMap(m) : null;
  const create = () => {
    const clean = name.trim(), cx = Math.floor(doc!.w / 2), cy = Math.floor(doc!.h / 2), at = openTile(doc!, cx, cy, new Set(), true);
    const s: Scene = { ...festivalScene('event1/-1000 -1000/farmer 0 0 2'), actors: [{ name: 'farmer', ...at, dir: 0 }, { name: 'Lewis', x: at.x + 1, y: at.y - 1, dir: 2 }] }, file = festivalFile(id);
    together('data', () => { setEntry(DATES, id, clean); setEntry(file, 'name', clean); setEntry(file, 'conditions', hoursText({ place, from: 900, to: 1400 })); setEntry(file, 'set-up', festivalSetup(id, s, m!.slice(5))); setEntry(file, 'Lewis', `Welcome to the ${clean}, @!$h`); }); S.festival = id; close(); notify();
  };
  return <Dialog title="New festival" close={close}><label className="field">Name<input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Kite Day" /></label><div className="two"><label className="field">Season<Choose label="Season" value={season} onChange={setSeason} list={SEASONS} /></label><label className="field">Day<Num label="Day" value={day} min={1} max={28} onChange={setDay} /></label></div><label className="field">Where<Choose label="Where" value={place} onChange={setPlace} list={places()} /></label>{taken && <p className="bad">There is already a festival on that day.</p>}<footer><button onClick={close}>Cancel</button><button className="primary" disabled={!name.trim() || taken || !doc} onClick={create}>Create</button></footer></Dialog>;
}
