import { STRUCTURES, type Shot, type World, decisionLabel, dimensionOf, hasCoords, structureOf, worldIdOf } from '@minelens/core';
import { getLang } from './i18n.svelte.ts';

const DIMENSIONS: Record<string, string> = { overworld: 'Overworld', the_nether: 'Nether', the_end: 'End' };
export const dimensionName = (d: string) => DIMENSIONS[d] ?? d.replace(/_/g, ' ');

export const blocks = (p: { x?: number; y?: number; z?: number }) =>
  p.x === undefined || p.z === undefined
    ? ''
    : [p.x, p.y, p.z]
        .filter((v) => v !== undefined)
        .map(Math.floor)
        .join(' / ');
export const coordsText = (s: Shot) => (hasCoords(s) ? blocks(s) : '');

const cache = new Map<string, Intl.DateTimeFormat>();
function format(time: number, options: Intl.DateTimeFormatOptions) {
  const key = getLang() + JSON.stringify(options);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat(getLang(), options)));
  return f.format(time);
}
export const dayText = (time: number) => format(time, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (time: number) => format(time, { day: 'numeric', month: 'short', year: 'numeric' });
export const timeText = (time: number) => format(time, { hour: '2-digit', minute: '2-digit' });

export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

/** Everything about a shot that a person might type to find it. */
export function searchText(s: Shot, worlds: Map<string, World>): string {
  const structure = structureOf(s);
  const dimension = dimensionOf(s);
  const tags = Object.entries(s.tags ?? {})
    .filter(([k]) => k !== 'structure')
    .map(([k, d]) => decisionLabel(k, d.value, getLang()));
  return plain(
    [
      s.caption, s.note, worlds.get(worldIdOf(s) ?? '')?.name ?? s.world, s.biome?.replace(/_/g, ' '),
      dimension && dimensionName(dimension), structure && Object.values(STRUCTURES[structure].name).join(' '), coordsText(s),
      dayText(s.takenAt), s.file, s.gameVersion, ...tags,
    ]
      .filter(Boolean)
      .join(' '),
  );
}

/** Bytes as gigabytes, with the decimal mark of the language. */
export const gigabytes = (bytes: number) =>
  (bytes / 1e9).toLocaleString(getLang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
