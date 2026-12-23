// Festivals: a day, a place, opening hours, who stands where, and what they say.
import type { Json } from './model.ts';
import { MOD } from './model.ts';
import { line, parseScene, sceneScript, type Scene } from './scenes.ts';

export const DATES = 'Data/Festivals/FestivalDates', festivalFile = (day: string) => `Data/Festivals/${day}`;
export const readDay = (id: string) => { const m = /^(spring|summer|fall|winter)(\d+)$/.exec(id); return m ? { season: m[1], day: +m[2] } : null; };
export interface Hours { place: string; from: number; to: number }
export const readHours = (v: Json | undefined): Hours => { const [place, time] = String(v ?? 'Town/900 1400').split('/'), [from, to] = (time ?? '').split(' ').map(Number); return { place, from: from || 900, to: to || 1400 }; };
export const hoursText = (h: Hours) => `${h.place}/${h.from} ${h.to}`;
/** Everything in a festival that isn't something a person says. */
export const isScript = (key: string) => /^(name|conditions|set-up|mainEvent|after|shop|file|[A-Z]\w*(Win|Loses?)$|governor|Event\.cs)/i.test(key) || /_(set-up|spouse)/.test(key);

/** The opening of a new festival is kept as a scene, so people can be placed on a stage by dragging. */
export function festivalScene(setup: string): Scene { return parseScene('festival', setup); }
export function festivalSetup(day: string, s: Scene, map: string): string {
  return sceneScript({ ...s, camera: { x: -1000, y: -1000 }, lines: [...(map ? [line(`changeToTemporaryMap ${map}`)] : []), line('viewport player clamp true unfreeze'), line('globalFadeToClear'), line(`playerControl ${MOD}_${day}`)] });
}
export const festivalMap = (s: Scene) => /^changeToTemporaryMap (\S+)/.exec(s.lines.find(l => l.raw.startsWith('changeToTemporaryMap'))?.raw ?? '')?.[1] ?? '';
