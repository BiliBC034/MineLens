import type { Dimension } from './f3.ts';

export interface Decision {
  value: string;
  /** Probability the model gave to `value`, 0..1. */
  p: number;
}

export interface Shot {
  /** First 20 hex digits of the file's SHA-256, so the same picture is the same shot on every computer. */
  id: string;
  file: string;
  takenAt: number;
  width: number;
  height: number;

  x?: number;
  y?: number;
  z?: number;
  facing?: string;
  dimension?: Dimension;
  biome?: string;
  gameVersion?: string;
  /** Single-player world name or server address. */
  world?: string;

  tags?: Record<string, Decision>;
  caption?: string;

  favorite?: boolean;
  note?: string;
  deleted?: boolean;
  /** When the user last touched favorite, note or deleted. */
  editedAt?: number;
}

export type ShotEdit = Partial<Pick<Shot, 'favorite' | 'note' | 'deleted'>>;

export const hasCoords = (s: Shot): s is Shot & { x: number; y: number; z: number } =>
  s.x !== undefined && s.y !== undefined && s.z !== undefined;

/** `2026-07-17_23.52.29.png` (optionally `_2`) is local time. */
export function takenAtFromName(file: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)_(\d\d)\.(\d\d)\.(\d\d)/.exec(file);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  const t = new Date(y, mo - 1, d, h, mi, s).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Same spot in the other dimension: the Nether is eight times smaller. */
export function linkedCoords(s: Shot): { dimension: Dimension; x: number; z: number } | null {
  if (!hasCoords(s)) return null;
  if (s.dimension === 'overworld') return { dimension: 'the_nether', x: Math.floor(s.x / 8), z: Math.floor(s.z / 8) };
  if (s.dimension === 'the_nether') return { dimension: 'overworld', x: Math.floor(s.x * 8), z: Math.floor(s.z * 8) };
  return null;
}
