// Reads and writes the game's cutscene scripts. Lines the editor doesn't know are kept exactly as they were.
export interface Actor { name: string; x: number; y: number; dir: number }
export interface Line { id: number; raw: string }
export interface Scene { id: string; when: string[]; walkIn: boolean; music: string; camera: { x: number; y: number }; actors: Actor[]; lines: Line[] }
export type SceneArg = 'actor' | 'number' | 'dir' | 'text' | 'emote' | 'sound' | 'music' | 'tile' | 'item' | 'place' | 'person' | 'word' | 'flag' | 'letter';
export interface SceneCard { cmd: string; name: string; group: string; args: { label: string; type: SceneArg; start: string }[] }
const a = (label: string, type: SceneArg, start: string) => ({ label, type, start });

export const SCENE_CARDS: SceneCard[] = [
  { cmd: 'speak', name: 'Speak', group: 'Talk', args: [a('Who', 'actor', ''), a('What they say', 'text', 'Hello, @!$h')] },
  { cmd: 'message', name: 'Show a message', group: 'Talk', args: [a('Message', 'text', 'The wind picks up.')] },
  { cmd: 'textAboveHead', name: 'Words above head', group: 'Talk', args: [a('Who', 'actor', ''), a('Words', 'text', 'Wait!')] },
  { cmd: 'emote', name: 'Show a feeling', group: 'Talk', args: [a('Who', 'actor', 'farmer'), a('Feeling', 'emote', '16')] },
  { cmd: 'quickQuestion', name: 'Let the player choose', group: 'Talk', args: [] },
  { cmd: 'move', name: 'Walk', group: 'Movement', args: [a('Who', 'actor', 'farmer'), a('Tiles right (minus is left)', 'number', '1'), a('Tiles down (minus is up)', 'number', '0'), a('Then face', 'dir', '1'), a('Carry on while they walk', 'flag', 'false')] },
  { cmd: 'faceDirection', name: 'Turn', group: 'Movement', args: [a('Who', 'actor', 'farmer'), a('Face', 'dir', '2')] },
  { cmd: 'warp', name: 'Appear somewhere', group: 'Movement', args: [a('Who', 'actor', 'farmer'), a('Tile across', 'number', '10'), a('Tile down', 'number', '10')] },
  { cmd: 'speed', name: 'Set next walk speed', group: 'Movement', args: [a('Who', 'actor', 'farmer'), a('Speed (3 is normal)', 'number', '5')] },
  { cmd: 'jump', name: 'Jump', group: 'Movement', args: [a('Who', 'actor', 'farmer')] },
  { cmd: 'shake', name: 'Shake', group: 'Movement', args: [a('Who', 'actor', 'farmer'), a('Milliseconds', 'number', '500')] },
  { cmd: 'showFrame', name: 'Hold a pose', group: 'Movement', args: [a('Who', 'actor', ''), a('Picture number', 'number', '0')] },
  { cmd: 'pause', name: 'Wait', group: 'Timing', args: [a('Milliseconds', 'number', '500')] },
  { cmd: 'viewport', name: 'Move the camera', group: 'Camera', args: [a('Tile across', 'number', '10'), a('Tile down', 'number', '10'), a('Fade in', 'flag', 'true')] },
  { cmd: 'globalFade', name: 'Fade to black', group: 'Camera', args: [] },
  { cmd: 'globalFadeToClear', name: 'Fade back in', group: 'Camera', args: [] },
  { cmd: 'screenFlash', name: 'Flash', group: 'Camera', args: [a('Strength (0 to 1)', 'number', '.5')] },
  { cmd: 'changeLocation', name: 'Change place', group: 'Camera', args: [a('Place', 'place', 'Town')] },
  { cmd: 'playSound', name: 'Play a sound', group: 'Sound', args: [a('Sound', 'sound', 'doorOpen')] },
  { cmd: 'playMusic', name: 'Change the music', group: 'Sound', args: [a('Music', 'music', 'playful')] },
  { cmd: 'stopMusic', name: 'Stop the music', group: 'Sound', args: [] },
  { cmd: 'addObject', name: 'Show an item on the ground', group: 'Things', args: [a('Tile across', 'number', '10'), a('Tile down', 'number', '10'), a('Item', 'item', '(O)24')] },
  { cmd: 'removeObject', name: 'Take that item away', group: 'Things', args: [a('Tile across', 'number', '10'), a('Tile down', 'number', '10')] },
  { cmd: 'addItem', name: 'Give the player an item', group: 'Results', args: [a('Item', 'item', '(O)24'), a('How many', 'number', '1')] },
  { cmd: 'money', name: 'Give or take gold', group: 'Results', args: [a('Gold', 'number', '100')] },
  { cmd: 'friendship', name: 'Change friendship', group: 'Results', args: [a('Person', 'person', 'Abigail'), a('Points (250 is one heart)', 'number', '50')] },
  { cmd: 'mail', name: 'Send a letter for tomorrow', group: 'Results', args: [a('Letter', 'letter', '')] },
  { cmd: 'skippable', name: 'Let players skip from here', group: 'Timing', args: [] },
  { cmd: 'end', name: 'End the scene', group: 'Timing', args: [] },
];
export const EMOTES: [string, string][] = [['8', 'Question'], ['16', 'Surprise'], ['20', 'Heart'], ['12', 'Angry'], ['28', 'Sad'], ['32', 'Happy'], ['24', 'Sleepy'], ['36', 'No'], ['40', 'Thinking'], ['52', 'Game controller'], ['56', 'Music'], ['60', 'Blush'], ['4', 'Empty can']];
export const DIRS: [string, string][] = [['0', 'Up'], ['1', 'Right'], ['2', 'Down'], ['3', 'Left']];
export const MUSIC = ['none', 'continue', 'playful', 'jaunty', 'sweet', 'breezy', '50s', 'ragtime', 'sadpiano', 'echos', 'distantBanjo', 'musicboxsong', 'elliottPiano', 'EmilyTheme', 'EmilyDream', 'grandpas_theme', 'gusviolin', 'libraryTheme', 'marnieShop', 'woodsTheme', 'WizardSong', 'spirits_eve', 'desolate', 'heavy', 'tickTock', 'ocean', 'nightTime', 'rain', 'spring_day_ambient', 'spring_night_ambient', 'moonlightJellies', 'shimmeringbastion', 'fallFest', 'event1', 'event2', 'Hospital_Ambient'];

/** Splits on a character, leaving anything inside "quotes" alone. */
export function split(s: string, by: string, keep = true): string[] {
  const out: string[] = []; let now = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '"') { now += keep ? '\\"' : '"'; i++; }
    else if (c === '"') { quoted = !quoted; if (keep) now += c; }
    else if (c === by && !quoted) { out.push(now); now = ''; } else now += c;
  }
  out.push(now); return out;
}
let count = 0;
export const line = (raw: string): Line => ({ id: ++count, raw });
export const words = (raw: string) => split(raw.trim(), ' ', false);
/** Writes a command, quoting text that needs it. Slashes and quotes would otherwise end the line early. */
export const command = (args: string[]) => args.map((v, i) => i && (v === '' || /[ /"]/.test(v)) ? `"${v.replace(/"/g, '\\"').replace(/\\$/, '')}"` : v).join(' ');
/** The fixed text for a card, with the actor it should start with. */
export const fromCard = (c: SceneCard, who: string) => c.cmd === 'quickQuestion' ? line(choiceRaw({ question: 'What do you say?', answers: [{ text: 'Yes', lines: [] }, { text: 'No', lines: [] }] })) : line(command([c.cmd, ...c.args.map(x => x.type === 'actor' && !x.start ? who : x.start)]));

/** A question with a few answers, each followed by its own steps. The game keeps all of it in one command. */
export interface Choice { question: string; answers: { text: string; lines: string[] }[] }
export function parseChoice(raw: string): Choice {
  const [ask = '', ...after] = raw.trim().replace(/^quickQuestion\s+/, '').split('(break)'), [question = '', ...answers] = ask.split('#').map(s => s.trim());
  return { question, answers: answers.map((text, i) => ({ text, lines: (after[i] ?? '').split('\\').map(s => s.trim()).filter(Boolean) })) };
}
/** Marks that would cut the command short are swapped for harmless ones. */
const calm = (s: string) => s.replace(/\(break\)/g, ' ').replace(/[#\\\n]/g, ' ').replace(/\//g, '-').replace(/"/g, "'");
export const choiceRaw = (c: Choice) => `quickQuestion ${[c.question, ...c.answers.map(x => x.text)].map(s => calm(s).trim() || '...').join('#')}${c.answers.map(x => `(break)${x.lines.map(l => l.replace(/\\"/g, "'").replace(/\\/g, '').replace(/\(break\)/g, ' ')).join('\\')}`).join('')}`;

export function parseScene(key: string, script: string): Scene {
  const [id, ...when] = split(key, '/'), p = split(script, '/').map(s => s.trim()), [x, y] = (p[1] ?? '').split(' ').map(Number), who = split(p[2] ?? '', ' ', false).filter(Boolean), actors: Actor[] = [];
  for (let i = 0; i + 3 < who.length; i += 4) actors.push({ name: who[i], x: +who[i + 1], y: +who[i + 2], dir: +who[i + 3] });
  return { id, when: when.filter(Boolean), walkIn: key.includes('/') || /^\d+$/.test(key), music: p[0] ?? 'none', camera: { x: x || 0, y: y || 0 }, actors, lines: p.slice(3).filter(Boolean).map(line) };
}
export const sceneKey = (s: Scene) => s.walkIn ? `${s.id}/${s.when.join('/')}` : s.id;
export const sceneScript = (s: Scene) => [s.music || 'none', `${s.camera.x} ${s.camera.y}`, s.actors.map(q => `${/ /.test(q.name) ? `"${q.name}"` : q.name} ${q.x} ${q.y} ${q.dir}`).join(' '), ...s.lines.map(l => l.raw)].join('/');
/** Short scripts used by other scenes (forks) have no opening lines, so they can't be shown on a stage. */
export const isWhole = (script: string) => { const p = split(script, '/'); return p.length > 3 && /^-?\d+ -?\d+/.test(p[1].trim()) && /^\S.* -?\d+ -?\d+ \d/.test(p[2].trim()); };

export interface Pose { x: number; y: number; dir: number; frame?: number; hidden?: boolean; walk?: number }
export interface Stage { place: string; actors: Record<string, Pose>; camera: { x: number; y: number }; dark: number; talk?: { who?: string; text: string; head?: boolean }; emote?: { who: string; id: number }; items: { x: number; y: number; item: string }[]; shake?: string; over: boolean; speed: Record<string, number>; /** A map shown in place of the usual one. */ map?: string; ask?: Choice }
export const opening = (s: Scene, place: string): Stage => ({ place, actors: Object.fromEntries(s.actors.map(q => [q.name, { x: q.x, y: q.y, dir: q.dir }])), camera: { ...s.camera }, dark: 0, items: [], over: false, speed: {} });
export interface Move { who: string; dx: number; dy: number; dir: number; ms: number }

/** Works out what one line does to the stage. Returns how long it takes, and any walking to play out meanwhile. */
export function perform(st: Stage, raw: string): { ms: number; moves: Move[] } {
  const w = words(raw), n = (i: number, or = 0) => { const v = Number(w[i]); return Number.isFinite(v) ? v : or; }, who = st.actors[w[1]?.replace(/\?$/, '')], moves: Move[] = [];
  delete st.talk; delete st.emote; delete st.shake; delete st.ask; let ms = 0;
  switch (w[0]) {
    case 'speak': st.talk = { who: w[1], text: w[2] ?? '' }; ms = 1200 + 45 * (w[2] ?? '').length; break;
    case 'message': st.talk = { text: w[1] ?? '' }; ms = 1200 + 45 * (w[1] ?? '').length; break;
    case 'quickQuestion': st.ask = parseChoice(raw); break;
    case 'changeToTemporaryMap': st.map = w[1]; break;
    case 'textAboveHead': st.talk = { who: w[1], text: w[2] ?? '', head: true }; break;
    case 'emote': st.emote = { who: w[1], id: n(2) }; ms = w[3] === 'true' ? 0 : 1200; break;
    case 'move': {
      const ahead = (w.length - 1) % 4 === 1 && w[w.length - 1] === 'true';
      for (let i = 1; i + 3 < w.length; i += 4) { const dx = n(i + 1), dy = n(i + 2), tiles = Math.max(Math.abs(dx), Math.abs(dy)); moves.push({ who: w[i].replace(/\?$/, ''), dx, dy, dir: n(i + 3), ms: tiles * 64 / (st.speed[w[i]] ?? 3) / 60 * 1000 }); delete st.speed[w[i]]; }
      ms = ahead ? 0 : Math.max(0, ...moves.map(m => m.ms)); break;
    }
    case 'faceDirection': if (who) { who.dir = n(2); delete who.frame; } ms = w[3] === 'true' ? 0 : 300; break;
    case 'warp': if (who) { who.x = n(2); who.y = n(3); } break;
    case 'speed': st.speed[w[1]] = n(2, 3); break;
    case 'jump': st.shake = w[1]; ms = 350; break;
    case 'shake': st.shake = w[1]; ms = 0; break;
    case 'showFrame': if (w.length === 2) { if (st.actors.farmer) st.actors.farmer.frame = n(1); } else if (who) who.frame = n(2); break;
    case 'animate': if (who) who.frame = n(5); break;
    case 'stopAnimation': if (who) delete who.frame; break;
    case 'makeInvisible': break;
    case 'pause': case 'precisePause': ms = n(1); break;
    case 'viewport': if (w[1] === 'move') { ms = 0; st.camera.x += n(2) * n(4) / 64 / 16; st.camera.y += n(3) * n(4) / 64 / 16; } else if (Number.isFinite(Number(w[1]))) { st.camera = { x: n(1), y: n(2) }; } else { const p = st.actors[w[1] === 'player' ? 'farmer' : w[1]]; if (p) st.camera = { x: p.x, y: p.y }; } st.dark = 0; break;
    case 'globalFade': case 'fade': st.dark = w[1] === 'unfade' ? 0 : 1; ms = 900; break;
    case 'globalFadeToClear': st.dark = 0; ms = 900; break;
    case 'changeLocation': st.place = w[1]; delete st.map; break;
    case 'addObject': case 'addBigProp': st.items.push({ x: n(1), y: n(2), item: w[0] === 'addBigProp' ? `(BC)${w[3]}` : w[3] ?? '' }); break;
    case 'removeObject': st.items = st.items.filter(i => i.x !== n(1) || i.y !== n(2)); break;
    case 'addTemporaryActor': st.actors[w[1]] = { x: n(4), y: n(5), dir: n(6) }; break;
    case 'end': st.over = true; break;
  }
  return { ms, moves };
}
export const arrive = (st: Stage, m: Move) => { const p = st.actors[m.who]; if (p) { p.x += m.dx; p.y += m.dy; p.dir = m.dir; delete p.walk; delete p.frame; } };
/** The stage as it stands after the first `upTo` lines. */
export function stageAt(s: Scene, place: string, upTo: number): Stage {
  const st = opening(s, place), run = (raw: string, last: boolean) => {
    for (const m of perform(st, raw).moves) arrive(st, m);
    // later steps are shown as if the first answer was picked
    if (st.ask && !last) for (const l of st.ask.answers[0]?.lines ?? []) run(l, false);
  };
  const lines = s.lines.slice(0, upTo); lines.forEach((l, i) => run(l.raw, i === lines.length - 1)); return st;
}

export interface Rule { cmd: string; name: string; args: { label: string; type: SceneArg | 'time' | 'season' | 'weather' | 'day'; start: string }[] }
/** Conditions for a scene that starts when the player walks in. Older one-letter names are understood too. */
export const RULES: Rule[] = [
  { cmd: 'Friendship', name: 'Someone likes the player', args: [{ label: 'Person', type: 'person', start: 'Abigail' }, { label: 'Points (250 is one heart)', type: 'number', start: '500' }] },
  { cmd: 'Time', name: "It's between two times", args: [{ label: 'From', type: 'time', start: '900' }, { label: 'Until', type: 'time', start: '1700' }] },
  { cmd: 'Season', name: "It's a certain season", args: [{ label: 'Season', type: 'season', start: 'spring' }] },
  { cmd: 'Weather', name: 'The weather is right', args: [{ label: 'Weather', type: 'weather', start: 'Sun' }] },
  { cmd: 'DayOfWeek', name: "It's a certain day", args: [{ label: 'Day', type: 'day', start: 'Fri' }] },
  { cmd: 'DaysPlayed', name: 'Enough days have passed', args: [{ label: 'Days', type: 'number', start: '7' }] },
  { cmd: 'SawEvent', name: 'Another cutscene was seen', args: [{ label: 'Cutscene ID', type: 'word', start: '' }] },
  { cmd: 'HasItem', name: 'The player has an item', args: [{ label: 'Item', type: 'item', start: '(O)24' }] },
  { cmd: 'HasMoney', name: 'The player has enough money', args: [{ label: 'Gold', type: 'number', start: '1000' }] },
  { cmd: 'GameStateQuery', name: "One of the game's own checks", args: [{ label: 'Game state query', type: 'word', start: 'PLAYER_FARMING_LEVEL Current 5' }] },
];
const LETTERS: Record<string, string> = { f: 'Friendship', t: 'Time', w: 'Weather', j: 'DaysPlayed', e: 'SawEvent', i: 'HasItem', M: 'HasMoney', G: 'GameStateQuery' };
export function ruleOf(raw: string): { rule?: Rule; args: string[] } { const [c, ...rest] = words(raw), rule = RULES.find(r => r.cmd === (LETTERS[c] ?? c)); return rule?.cmd === 'GameStateQuery' ? { rule, args: [rest.join(' ')] } : { rule: rule && rest.length <= rule.args.length ? rule : undefined, args: rest }; }
export const ruleRaw = (r: Rule, args: string[]) => r.cmd === 'GameStateQuery' ? `${r.cmd} ${args[0]}` : command([r.cmd, ...args]);
