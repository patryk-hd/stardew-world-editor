// Small controls shared by the blueprint and cutscene screens.
import { useState } from 'react';
import { MOD } from '../shared/model.ts';
import { ITEM_TABLES, S, entry, icon, itemInfo, keys, label, mapOf, mapTitle, notify, pretty, spaced } from './store.ts';
import { MONSTERS } from '../shared/monsters.ts';
import { isWhole } from '../shared/scenes.ts';
import { IconPic } from './ui.tsx';

export function ItemPick({ value, onChange, label: l }: { value: string; onChange: (v: string) => void; label: string }) {
  const [q, setQ] = useState<string | null>(null), it = value ? itemInfo(value) : null;
  if (q === null) return <button className="pick" aria-label={l} onClick={() => setQ('')}><IconPic icon={it?.icon ?? null} size={22} />{it?.name ?? (value ? value.replaceAll(`${MOD}_`, '') : 'Choose an item')}</button>;
  const found = ITEM_TABLES.flatMap(([t, a]) => keys(a).filter(k => label(a, k).toLowerCase().includes(q.toLowerCase())).slice(0, 24).map(k => ({ id: `(${t})${k}`, name: label(a, k), icon: icon(a, k) }))).slice(0, 24);
  return <span className="adder" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setQ(null); }}><input autoFocus aria-label={l} placeholder="Type an item's name" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQ(null); if (e.key === 'Enter' && found[0]) { onChange(found[0].id); setQ(null); } }} />
    <span className="menu tall">{found.map(f => <button key={f.id} onClick={() => { onChange(f.id); setQ(null); }}><IconPic icon={f.icon} size={20} />{f.name}</button>)}</span></span>;
}
const Options = ({ list, value }: { list: [string, string][]; value: string }) => <>{!list.some(([v]) => v === value) && <option value={value}>{value ? value.replaceAll(`${MOD}_`, '') : 'Choose…'}</option>}{list.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</>;
export const Choose = ({ label: l, value, onChange, list }: { label: string; value: string; onChange: (v: string) => void; list: [string, string][] }) => <select aria-label={l} value={value} onChange={e => onChange(e.target.value)}><Options list={list} value={value} /></select>;
export const clock = (t: number) => `${(Math.floor(t / 100) + 11) % 12 + 1}:${String(t % 100).padStart(2, '0')} ${Math.floor(t / 100) % 24 < 12 ? 'am' : 'pm'}`;
const byName = (x: [string, string][]) => x.sort((a, b) => a[1].localeCompare(b[1]));
export const people = () => byName(keys('Data/Characters').map(k => [k, label('Data/Characters', k)]));
export const places = () => byName(keys('Data/Locations').filter(k => k !== 'Default' && mapOf(k)).map(k => [k, mapTitle(mapOf(k)!)]));
export const enemies = () => byName(keys('Data/Monsters').filter(k => k in MONSTERS || S.project!.monsters?.[k]).map(k => [k, label('Data/Monsters', k)]));
/** Every cutscene in this mod, as "Town/the scene's ID". */
export const scenes = (): [string, string][] => Object.entries(S.project!.data).filter(([a]) => a.startsWith('Data/Events/')).flatMap(([a, e]) => Object.entries(e).filter(([, v]) => typeof v === 'string' && isWhole(v)).map(([k]): [string, string] => { const id = k.split('/')[0]; return [`${a.slice(12)}/${id}`, `${spaced(pretty(id))} (${mapTitle(mapOf(a.slice(12)) ?? a.slice(12))})`]; }));
export const letters = (): [string, string][] => keys('Data/mail').map(k => [k, String(entry('Data/mail', k)).split('[#]')[1]?.trim() || pretty(k)]);
export const quests = (): [string, string][] => byName(keys('Data/Quests').map(k => [k, label('Data/Quests', k)]));
export const shops = (): [string, string][] => byName(keys('Data/Shops').map(k => [k, spaced(pretty(k)).replace(/_/g, ' ')]));
export const recipes = (): [string, string][] => byName(['Data/CookingRecipes', 'Data/CraftingRecipes'].flatMap(a => keys(a).map((k): [string, string] => [k, label(a, k)])));
export const SEASONS: [string, string][] = [['spring', 'Spring'], ['summer', 'Summer'], ['fall', 'Fall'], ['winter', 'Winter']];
export const WEATHER: [string, string][] = [['Sun', 'Sunny'], ['Rain', 'Rain'], ['Storm', 'Storm'], ['Snow', 'Snow'], ['Wind', 'Windy'], ['GreenRain', 'Green rain']];
export const DAYS: [string, string][] = [['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday'], ['Sun', 'Sunday']];
export const TIMES: [string, string][] = Array.from({ length: 121 }, (_, i) => { const m = 360 + i * 10, t = Math.floor(m / 60) * 100 + m % 60; return [String(t), clock(t)]; });
/** Sends the user to the map to click a tile, then comes back. */
export function pickTile(text: string, place: string, done: (place: string, x: number, y: number) => void, solid = false) {
  const back = S.view, m = mapOf(place); if (m) S.mapAsset = m;
  S.pick = { text, back, done, solid }; S.view = 'world'; notify();
}
