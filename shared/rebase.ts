// Moves a project onto a newer copy of the game's files, for example after a game update or when mods are added.
// Anything the project didn't change follows the new files; anything it did change stays.
import type { Json, JsonObject, Layer, MapDoc, Sheet } from './model.ts';
import { formatWarps, parseWarps, same, sheetOf } from './model.ts';
import type { Pixels } from './exporter.ts';

const isObj = (v: unknown): v is JsonObject => !!v && typeof v === 'object' && !Array.isArray(v);
const idList = (v: Json | undefined): v is JsonObject[] => Array.isArray(v) && v.every(e => isObj(e) && typeof e.Id === 'string') && new Set(v.map(e => (e as JsonObject).Id)).size === v.length;

/** Three-way merge of one value: `was` is what the change was made on, `now` is what the game has today. */
export function mergeValue(was: Json | undefined, mine: Json, now: Json | undefined): Json | undefined {
  if (now === undefined || was === undefined || same(was, now)) return mine;
  if (same(was, mine)) return now;
  if (isObj(was) && isObj(mine) && isObj(now)) {
    const out: JsonObject = {};
    for (const k of new Set([...Object.keys(now), ...Object.keys(mine)])) {
      if (!(k in mine)) { if (!(k in was)) out[k] = now[k]; continue; } // taken away here on purpose, unless it is new
      if (!(k in now)) { if (!(k in was) || !same(was[k], mine[k])) out[k] = mine[k]; continue; }
      out[k] = mergeValue(was[k] ?? null, mine[k], now[k])!;
    }
    return out;
  }
  if (idList(was) && idList(mine) && idList(now)) {
    const find = (l: JsonObject[], id: Json) => l.find(r => r.Id === id), out: Json[] = [];
    for (const r of now) { const m = find(mine, r.Id), w = find(was, r.Id); if (m) out.push(mergeValue(w ?? r, m, r)!); else if (!w) out.push(r); }
    for (const r of mine) if (!find(now, r.Id) && !same(find(was, r.Id), r)) out.push(r);
    return out;
  }
  if (typeof was === 'string' && typeof mine === 'string' && typeof now === 'string' && mine.includes('/')) {
    const [a, b, c] = [was, mine, now].map(s => s.split('/')); if (a.length === b.length && b.length === c.length) return b.map((v, i) => v === a[i] ? c[i] : v).join('/');
  }
  return mine;
}

/** Merges a map. Returns null when the two maps are different sizes, since tiles can't be lined up then. */
export function mergeMap(was: MapDoc, mine: MapDoc, now: MapDoc): MapDoc | null {
  if (was.w !== now.w || was.h !== now.h || mine.w !== was.w || mine.h !== was.h) return null;
  const sheets: Sheet[] = structuredClone(now.sheets), moved = new Map<string, Sheet>();
  const home = (s: Sheet) => {
    const hit = moved.get(s.id); if (hit) return hit;
    let t = sheets.find(x => x.image === s.image && x.id === s.id) ?? sheets.find(x => x.image === s.image);
    if (!t) { let id = s.id; for (let n = 2; sheets.some(x => x.id === id); n++) id = `${s.id}_${n}`; t = { ...structuredClone(s), id, first: Math.max(1, ...sheets.map(x => x.first + x.count)) }; sheets.push(t); }
    moved.set(s.id, t); return t;
  };
  const cell = (gid: number) => { const s = gid ? sheetOf(mine, gid) : undefined; if (!s) return 0; const t = home(s); return gid - s.first < t.count ? t.first + gid - s.first : 0; };
  const key = (d: MapDoc, gid: number) => { const s = gid ? sheetOf(d, gid) : undefined; return s ? `${s.image}#${gid - s.first}` : ''; };
  const names = [...now.layers.map(l => l.id), ...mine.layers.map(l => l.id).filter(id => !now.layers.some(l => l.id === id))];
  const layers = names.map((id): Layer => {
    const n = now.layers.find(l => l.id === id), m = mine.layers.find(l => l.id === id), w = was.layers.find(l => l.id === id);
    const out: Layer = n ? structuredClone(n) : { id, visible: true, cells: new Array(now.w * now.h).fill(0), anim: {}, props: {} }; if (!m) return out;
    m.cells.forEach((c, i) => {
      const old = w?.cells[i] ?? 0; if (key(mine, c) === key(was, old) && same(m.anim[i] && { i: m.anim[i].interval, f: m.anim[i].frames.map(f => key(mine, f)) }, w?.anim[i] && { i: w.anim[i].interval, f: w.anim[i].frames.map(f => key(was, f)) }) && same(m.props[i] ?? {}, w?.props[i] ?? {})) return;
      out.cells[i] = cell(c); delete out.anim[i]; delete out.props[i];
      if (m.anim[i]) out.anim[i] = { interval: m.anim[i].interval, frames: m.anim[i].frames.map(cell) }; if (m.props[i]) out.props[i] = m.props[i];
    });
    return out;
  });
  const props = { ...now.props };
  for (const k of new Set([...Object.keys(was.props), ...Object.keys(mine.props)])) if (k !== 'Warp' && was.props[k] !== mine.props[k]) { if (k in mine.props) props[k] = mine.props[k]; else delete props[k]; }
  const id = (x: { x: number; y: number; to: string; tx: number; ty: number }) => `${x.x} ${x.y} ${x.to} ${x.tx} ${x.ty}`, before = new Set(parseWarps(was.props.Warp).map(id)), kept = new Set(parseWarps(mine.props.Warp).map(id));
  const warps = [...parseWarps(now.props.Warp).filter(x => !before.has(id(x)) || kept.has(id(x))), ...parseWarps(mine.props.Warp).filter(x => !before.has(id(x)))].filter((x, i, l) => l.findIndex(y => id(y) === id(x)) === i);
  if (warps.length) props.Warp = formatWarps(warps); else delete props.Warp;
  return { w: now.w, h: now.h, props, sheets, layers };
}

/** Lays the redrawn pixels of a picture over the newer original. */
export function mergeArt(was: Pixels, mine: Pixels, now: Pixels): Pixels {
  const width = Math.max(mine.width, now.width), height = Math.max(mine.height, now.height), data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (p: Pixels) => x < p.width && y < p.height ? (y * p.width + x) * 4 : -1, w = at(was), m = at(mine), n = at(now), eq = w >= 0 && m >= 0 && [0, 1, 2, 3].every(k => was.data[w + k] === mine.data[m + k]);
    const [src, i] = m >= 0 && !eq ? [mine, m] : n >= 0 ? [now, n] : [mine, m]; if (i >= 0) data.set(src.data.subarray(i, i + 4), (y * width + x) * 4);
  }
  return { width, height, data };
}
