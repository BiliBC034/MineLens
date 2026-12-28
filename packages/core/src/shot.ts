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
  /** Where the player was looking, in the game's own degrees: 0 is south and turns clockwise; down is positive. */
  yaw?: number;
  pitch?: number;
  dimension?: Dimension;
  biome?: string;
  gameVersion?: string;
  /** The ore, spawner or mob that F3 said the player was pointing at. */
  target?: string;
  /** Single-player world name or server address. */
  world?: string;

  tags?: Record<string, Decision>;
  /** Structures the model considered but was not sure enough to claim, likeliest first. */
  maybe?: string[];
  /** Ores, mobs and spawners the model saw, surest first. */
  finds?: Decision[];
  /** Those it was not sure enough about. */
  maybeFinds?: string[];
  caption?: string;

  favorite?: boolean;
  note?: string;
  deleted?: boolean;
  /** The world the user chose; '' means none. Wins over `world`. */
  worldId?: string;
  /** The structure the user chose; 'none' means there is not one. Wins over the model's answer. */
  structure?: string;
  /** Everything the user says is in the picture. Wins over `finds`. */
  found?: string[];
  /** Whether what it was taken for is over: the structure has been visited, the animal rescued… */
  done?: boolean;
  /** Kept out of the shared album that its world is part of. */
  private?: boolean;
  /** The code of the public link to it; '' when it has been withdrawn. */
  link?: string;
  /** When the user last changed something. */
  editedAt?: number;

  /** Whose it is, when somebody else took it: it comes from a shared album and cannot be edited. */
  by?: { id: string; name: string };
  /** Who said it was done, in a shared album. */
  doneBy?: string;
}

/** What people can change, on any of their devices. Coordinates too, for pictures taken without F3. */
export const EDITABLE = ['favorite', 'note', 'deleted', 'worldId', 'structure', 'found', 'biome', 'done', 'private', 'link', 'x', 'y', 'z', 'dimension'] as const;
export type ShotEdit = Partial<Pick<Shot, (typeof EDITABLE)[number]>>;

/** Keeps only what may be edited, so nothing else can be slipped in. */
export function cleanEdit(edit: ShotEdit): ShotEdit {
  return Object.fromEntries(EDITABLE.filter((k) => edit[k] !== undefined).map((k) => [k, edit[k]]));
}

/** What is left of a picture that has been removed: enough for the other computers to know, and nothing about it. */
export const removed = (id: string, editedAt: number) => ({ id, file: '', takenAt: 0, width: 0, height: 0, deleted: true, editedAt });

export const hasCoords = (s: Shot): s is Shot & { x: number; y: number; z: number } =>
  s.x !== undefined && s.y !== undefined && s.z !== undefined;

/** `2026-01-02_03.04.05.png` (optionally `_2`) is local time. */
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
