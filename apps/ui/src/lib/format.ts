import { type Shot, decisionLabel, hasCoords } from '@minelens/core';

export const DIMENSIONS: Record<string, string> = { overworld: 'Overworld', the_nether: 'Nether', the_end: 'End' };

export const dimensionOf = (s: Shot): string | undefined => s.dimension ?? s.tags?.dimension?.value;
export const dimensionName = (d: string) => DIMENSIONS[d] ?? d.replace(/_/g, ' ');

export const coordsText = (s: Shot) =>
  hasCoords(s) ? `${Math.floor(s.x)} / ${Math.floor(s.y)} / ${Math.floor(s.z)}` : '';

const day = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
export const dayText = (t: number) => day.format(t);
export const shortDay = (t: number) => short.format(t);
export const timeText = (t: number) => time.format(t);

export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

/** Everything about a shot that a person might type to find it. */
export function searchText(s: Shot): string {
  const tags = Object.entries(s.tags ?? {}).map(([k, d]) => decisionLabel(k, d.value));
  const dimension = dimensionOf(s);
  return plain(
    [
      s.caption, s.note, s.world, s.biome?.replace(/_/g, ' '), dimension && dimensionName(dimension), coordsText(s),
      dayText(s.takenAt), s.file, s.gameVersion, ...tags,
    ]
      .filter(Boolean)
      .join(' '),
  );
}
