// Quests as the game stores them, one line of text each, and how a quest reaches the player.
import type { Json, JsonObject } from './model.ts';
import { MOD } from './model.ts';

export type QuestArg = 'person' | 'item' | 'number' | 'monster' | 'place' | 'tile' | 'building';
export interface QuestKind { type: string; name: string; hint: string; args: { label: string; type: QuestArg; start: string }[]; thanks?: boolean }
const a = (label: string, type: QuestArg, start: string) => ({ label, type, start });
export const QUEST_KINDS: QuestKind[] = [
  { type: 'ItemDelivery', name: 'Bring something to someone', hint: 'The player hands the item over.', args: [a('Who wants it', 'person', 'Lewis'), a('Item', 'item', '(O)24'), a('How many', 'number', '1')], thanks: true },
  { type: 'LostItem', name: 'Find a lost item', hint: 'It lies on the tile you choose until it is found, then goes back to its owner.', args: [a('Who lost it', 'person', 'Lewis'), a('Item', 'item', '(O)789'), a('Place', 'place', 'Forest'), a('Tile across', 'tile', '60'), a('Tile down', 'tile', '30')], thanks: true },
  { type: 'Monster', name: 'Defeat enemies', hint: 'Pick someone to report to, or leave it empty to finish at once.', args: [a('Enemy', 'monster', 'Green Slime'), a('How many', 'number', '5'), a('Then report to', 'person', '')], thanks: true },
  { type: 'ItemHarvest', name: 'Gather something', hint: 'Finishes when the player picks up enough.', args: [a('Item', 'item', '(O)24'), a('How many', 'number', '1')] },
  { type: 'Location', name: 'Go somewhere', hint: 'Finishes when the player arrives.', args: [a('Place', 'place', 'Forest')] },
  { type: 'Crafting', name: 'Craft something', hint: 'Finishes when the player crafts it.', args: [a('Item', 'item', '(BC)130')] },
  { type: 'Building', name: 'Build something', hint: 'Finishes when the building stands on the farm.', args: [a('Building', 'building', 'Coop')] },
  { type: 'Basic', name: 'Something else', hint: 'A blueprint finishes it, with the card "Finish a quest".', args: [] },
];
export interface Quest { type: string; title: string; text: string; goal: string; args: string[]; next: string[]; gold: number; cancel: boolean; thanks: string }
const plain = (s: string) => s.replace(/\//g, '-');

export function parseQuest(raw: string): Quest {
  const f = raw.split('/'), type = f[0] || 'Basic', words = !f[4] || f[4] === '-1' || f[4] === 'null' ? [] : f[4].split(' ');
  if (type === 'Monster') { words[0] = words[0]?.startsWith(MOD) ? words[0] : (words[0] ?? '').replace(/_/g, ' '); if (words[2] === 'null') words[2] = ''; words[3] ??= 'false'; }
  if (type === 'Crafting' && words[0] && !words[0].startsWith('(')) words.splice(0, 2, `${words[1] === 'true' ? '(BC)' : '(O)'}${words[0]}`);
  QUEST_KINDS.find(k => k.type === type)?.args.forEach((x, i) => { if (x.type === 'number') words[i] ??= '1'; });
  return { type, title: f[1] ?? '', text: f[2] ?? '', goal: f[3] === 'null' ? '' : f[3] ?? '', args: words, next: (f[5] ?? '').split(' ').filter(x => x && x !== '-1'), gold: Math.max(0, +(f[6] ?? 0) || 0), cancel: f[8] === 'true', thanks: f.slice(9).join('/') };
}
/** A follow-up can be marked with an h, which gives it to the host only in multiplayer. */
export const nextId = (s: string) => /^h\d/.test(s) ? s.slice(1) : s;
export function questText(q: Quest): string {
  const kind = QUEST_KINDS.find(k => k.type === q.type), args = kind ? [...kind.args.map((x, i) => q.args[i] ?? x.start), ...q.args.slice(kind.args.length)] : q.args; let words = args;
  if (q.type === 'Monster') words = [(args[0] || 'Green Slime').replace(/ /g, '_'), args[1] || '1', args[2] || 'null', q.args[3] || 'false'];
  return [q.type, plain(q.title), plain(q.text), plain(q.goal) || 'null', words.join(' ').trim() || '-1', q.next.join(' ') || '-1', String(Math.max(0, Math.round(q.gold))), '-1', String(q.cancel), ...(q.thanks || (kind?.thanks && (q.type !== 'Monster' || args[2])) ? [plain(q.thanks || 'Thank you!')] : [])].join('/');
}
export const newQuest = (type: string, title: string): Quest => { const k = QUEST_KINDS.find(x => x.type === type) ?? QUEST_KINDS[0]; return { type: k.type, title, text: 'What the journal says about this quest.', goal: 'What to do next.', args: [...k.args.map(x => x.start), ...(k.type === 'Monster' ? ['false'] : [])], next: [], gold: 100, cancel: true, thanks: k.thanks ? "That's just what I needed. Thank you!$h" : '' }; };

/** How a quest begins: by letter, straight into the journal, after another quest, or only when a blueprint starts it. */
export interface Start { how: 'letter' | 'journal' | 'none'; when: 'day' | 'date' | 'hearts'; day: number; season: string; person: string; hearts: number; letter: string }
export const startId = (quest: string) => `${quest}_Start`, letterId = (quest: string) => `${quest}_Letter`;
export const startCondition = (s: Start) => s.when === 'day' ? `DAYS_PLAYED ${s.day}` : s.when === 'date' ? `SEASON_DAY ${s.season} ${s.day}` : `PLAYER_HEARTS Current ${s.person} ${s.hearts}`;
export const startEntry = (quest: string, s: Start): JsonObject => ({ Id: startId(quest), Trigger: 'DayStarted', Condition: startCondition(s), HostOnly: false, Action: s.how === 'letter' ? `AddMail Current ${letterId(quest)} Now` : `AddQuest ${quest}`, MarkActionApplied: true });
export const letterText = (quest: string, title: string, body: string) => `${body.replace(/\n/g, '^')}%item quest ${quest} %%[#]${title}`;
export const letterBody = (mail: string) => mail.split('[#]')[0].replace(/%item .*?%%/g, '').replace(/\^/g, '\n');
export function readStart(quest: string, trigger: Json | undefined, mail: Json | undefined): Start {
  const t = trigger as JsonObject | undefined, c = String(t?.Condition ?? ''), base: Start = { how: 'none', when: 'day', day: 2, season: 'spring', person: 'Lewis', hearts: 2, letter: typeof mail === 'string' ? letterBody(mail) : 'Dear @,^Could you help me with something?^   -A friend'.replace(/\^/g, '\n') };
  if (!t) return base; base.how = String(t.Action).startsWith('AddMail') ? 'letter' : 'journal';
  const day = /^DAYS_PLAYED (\d+)/.exec(c), date = /^SEASON_DAY (\w+) (\d+)/.exec(c), heart = /^PLAYER_HEARTS Current (.+) (\d+)$/.exec(c);
  if (day) base.day = +day[1]; if (date) Object.assign(base, { when: 'date', season: date[1].toLowerCase(), day: +date[2] }); if (heart) Object.assign(base, { when: 'hearts', person: heart[1], hearts: +heart[2] }); return base;
}
