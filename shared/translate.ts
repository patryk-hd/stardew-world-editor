// Finds the text players read, so it can be offered to translators and swapped for the mod's own language files.
import type { Json, JsonObject, Project } from './model.ts';
import { MOD, same } from './model.ts';
import { split } from './scenes.ts';
import { allSteps } from './blueprints.ts';

export const LANGUAGES: [string, string][] = [['de', 'German'], ['es', 'Spanish'], ['fr', 'French'], ['hu', 'Hungarian'], ['it', 'Italian'], ['ja', 'Japanese'], ['ko', 'Korean'], ['pt', 'Portuguese'], ['ru', 'Russian'], ['tr', 'Turkish'], ['zh', 'Chinese']];
/** Which slots of the game's slash-separated tables hold text people read. */
const SLOTS: Record<string, number[]> = { 'Data/Quests': [1, 2, 3, 9], 'Data/Monsters': [14], 'Data/Furniture': [7], 'Data/CookingRecipes': [4], 'Data/CraftingRecipes': [5], 'Data/Boots': [1, 6], 'Data/hats': [1, 5], 'Data/NPCGiftTastes': [0, 2, 4, 6, 8] };
const FIELD = /(DisplayName|Description|Message|Dialogue|^Text|Title)$/, WHOLE = /^(Characters\/Dialogue\/|Strings\/|Data\/(mail|ExtraDialogue|EngagementDialogue|SecretNotes)$)/, SPOKEN = /^(speak|splitSpeak|message|textAboveHead|spriteText|end dialogue)\b/i;
/** Where text ends up decides which marks it can't hold. */
type Spot = 'plain' | 'slash' | 'scene' | 'choice';
type Visit = (where: string, text: string, spot: Spot) => string;
export const keyFor = (text: string, spot: Spot = 'plain') => `${spot}\0${text}`;
const safe = (s: string, spot: Spot) => spot === 'slash' ? s.replace(/\//g, '-') : spot === 'scene' ? s.replace(/"/g, '\\"') : spot === 'choice' ? s.replace(/[#\\]/g, ' ').replace(/\//g, '-').replace(/"/g, "'").replace(/\(break\)/g, ' ') : s;
const worth = (s: string) => /\p{L}/u.test(s) && !/^\[[A-Za-z]+ [^\]]*\]$/.test(s);
const tidy = (s: string) => s.replaceAll(`${MOD}_`, '').replaceAll(`${MOD}/`, '');

const escapes = (s: string) => s.replace(/\\"/g, '"');
/** Puts every piece of readable text in one entry through `visit` and returns the entry with the results in place. */
export function visitEntry(asset: string, key: string, value: Json, original: Json | undefined, visit: Visit): Json {
  const at = tidy(`${asset.replace(/^(Data|Characters)\//, '')}.${key.split('/')[0]}`), slots = SLOTS[asset];
  if (typeof value === 'string') {
    if (asset.startsWith('Data/Events/') || (asset.startsWith('Data/Festivals/') && /^(set-up|mainEvent|after)/.test(key))) return visitScript(value, at, visit);
    if (asset.startsWith('Data/Festivals/') ? !/^(conditions|file)$/.test(key) : WHOLE.test(asset)) return worth(value) ? visit(at, value, 'plain') : value;
    if (!slots) return value;
    const was = typeof original === 'string' ? original.split('/') : []; return value.split('/').map((v, i) => slots.includes(i) && worth(v) && v !== was[i] ? visit(`${at}.${i}`, v, 'slash') : v).join('/');
  }
  const walk = (v: Json, o: Json | undefined, path: string, name: string): Json => {
    if (typeof v === 'string') return (FIELD.test(name) || (asset === 'Data/Buildings' && name === 'Name')) && name !== 'Name' && worth(v) && v !== o ? visit(path, v, 'plain') : v;
    if (Array.isArray(v)) return v.map((x, i) => { const id = x && typeof x === 'object' && !Array.isArray(x) ? x.Id : undefined, was = Array.isArray(o) ? id !== undefined ? o.find(y => (y as JsonObject | null)?.Id === id) : o[i] : undefined; return walk(x, was, `${path}.${typeof id === 'string' ? tidy(id) : i}`, name); });
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, (o as JsonObject | undefined)?.[k], `${path}.${k}`, k)]));
    return v;
  };
  return walk(value, original, at, '');
}
function visitScript(script: string, at: string, visit: Visit): string {
  let n = 0; const quoted = (cmd: string) => SPOKEN.test(cmd.trim()) ? cmd.replace(/"((?:\\"|[^"])*)"/g, (all, t: string) => worth(t) ? `"${visit(`${at}.${++n}`, escapes(t), 'scene')}"` : all) : cmd;
  return split(script, '/').map(c => {
    if (!c.trim().startsWith('quickQuestion ')) return quoted(c);
    const [ask, ...after] = c.trim().slice(14).split('(break)'), say = (t: string) => worth(t) ? visit(`${at}.${++n}`, t, 'choice') : t;
    return `quickQuestion ${[ask.split('#').map(say).join('#'), ...after.map(l => l.split('\\').map(x => SPOKEN.test(x.trim()) ? x.replace(/"([^"]*)"/g, (_, t: string) => `"${say(t)}"`) : x).join('\\'))].join('(break)')}`;
  }).join('/');
}
const TALK = new Set(['message', 'notice', 'says', 'ask']);
/** All text in a project that a player can read, each with a place name for the language file. */
export function projectTexts(p: Project, original: (asset: string) => Record<string, Json> | null): { where: string; text: string; spot: Spot }[] {
  const out: { where: string; text: string; spot: Spot }[] = [], see: Visit = (where, text, spot) => { out.push({ where, text, spot }); return spot === 'scene' ? safe(text, spot) : text; };
  for (const [asset, entries] of Object.entries(p.data)) { const base = original(asset); for (const [k, v] of Object.entries(entries)) if (v !== null && !same(base?.[k], v) && !(WHOLE.test(asset) && base?.[k] === v)) visitEntry(asset, k, v, base?.[k], see); }
  for (const b of p.blueprints ?? []) if (b.on) allSteps(b.steps).forEach((s, i) => { if (TALK.has(s.kind)) for (const k of ['text', 'yes', 'no']) if (typeof s.args[k] === 'string' && worth(s.args[k])) see(`blueprint.${tidy(b.name)}.${i + 1}.${k}`, s.args[k], 'plain'); });
  return out;
}
/** Language files for a mod, and the name each piece of text goes by in them. Null when nothing has been translated. */
export function languageFiles(p: Project, original: (asset: string) => Record<string, Json> | null): { files: Record<string, string>; keyOf: Map<string, string> } | null {
  const done = Object.entries(p.translations ?? {}).filter(([l, t]) => LANGUAGES.some(([c]) => c === l) && Object.values(t).some(Boolean)); if (!done.length) return null;
  const keyOf = new Map<string, string>(), used = new Set<string>(), all: { key: string; text: string; spot: Spot }[] = [], real = (s: string) => s.replaceAll(MOD, p.uniqueId);
  for (const { where, text, spot } of projectTexts(p, original)) {
    if (keyOf.has(keyFor(text, spot))) continue; const base = where.replace(/[^A-Za-z0-9.]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'text'; let key = base; for (let n = 2; used.has(key.toLowerCase()); n++) key = `${base}-${n}`;
    used.add(key.toLowerCase()); keyOf.set(keyFor(text, spot), key); all.push({ key, text, spot });
  }
  const page = (of: (t: string) => string | undefined) => JSON.stringify(Object.fromEntries(all.flatMap(x => { const t = of(x.text); return t ? [[x.key, real(safe(t, x.spot))]] : []; })), null, 2) + '\n';
  const files: Record<string, string> = { 'i18n/default.json': page(t => t) }; for (const [l, t] of done) files[`i18n/${l}.json`] = page(x => t[x]);
  return { files, keyOf };
}
