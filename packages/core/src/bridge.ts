import type { Shot, ShotEdit } from './shot.ts';

export interface Settings {
  autostart: boolean;
  openWithGame: boolean;
  notify: boolean;
}

export interface Status {
  game: boolean;
  busy: '' | 'importing' | 'thinking' | 'uploading';
  pending: number;
  error: string;
  folders: string[];
  ai: 'missing' | 'downloading' | 'ready';
  /** 0..1 while the models download. */
  aiProgress: number;
  account: string | null;
  settings: Settings;
  version: string;
}

/** What the desktop shell offers to the interface as `window.minelens`. */
export interface Bridge {
  shots(): Promise<Shot[]>;
  status(): Promise<Status>;
  onShots(cb: (shots: Shot[]) => void): () => void;
  onStatus(cb: (status: Status) => void): () => void;
  edit(id: string, edit: ShotEdit): Promise<void>;
  setting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  installAi(): Promise<void>;
  addFolder(): Promise<void>;
  reveal(id: string): Promise<void>;
}
