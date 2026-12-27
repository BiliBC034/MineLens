import type { Album, Sharing } from './share.ts';
import type { Shot, ShotEdit } from './shot.ts';
import type { Lang } from './structures.ts';
import type { World } from './world.ts';

export interface Settings {
  autostart: boolean;
  openWithGame: boolean;
  notify: boolean;
  /** Have a second model describe each picture. */
  captions: boolean;
  /** Install new versions by itself; if not, the app only says that there is one. */
  autoUpdate: boolean;
  language: Lang;
}

export interface UpdateState {
  status: 'none' | 'available' | 'downloading' | 'ready';
  version?: string;
  /** Where to get it, when the app cannot install it itself. */
  url?: string;
}

/** A single-player world found on this computer, or just the name of a server. */
export interface SavedWorld {
  name: string;
  seed?: string;
  version?: string;
}

export interface Status {
  game: boolean;
  busy: '' | 'importing' | 'thinking' | 'uploading';
  pending: number;
  /** Shots whose picture is not in the cloud yet. */
  unsynced: number;
  error: string;
  folders: string[];
  /** Whether every model that the settings ask for is here. */
  ai: 'missing' | 'downloading' | 'ready';
  aiCanDecide: boolean;
  aiCanWrite: boolean;
  /** The describing model: how much it takes, whether any of it is on this computer, and whether to offer it. */
  writer: { size: number; onDisk: boolean; offer: boolean };
  /** 0..1 while the models download. */
  aiProgress: number;
  /** Bytes being downloaded, or still to download. */
  aiSize: number;
  account: string | null;
  settings: Settings;
  version: string;
  platform: 'windows' | 'mac' | 'appimage' | 'deb';
  update: UpdateState;
}

/** The albums I am in, and which of their members is me. */
export interface SharedWorlds {
  me: string;
  albums: Album[];
}

/** What the desktop shell offers to the interface as `window.minelens`. */
export interface Bridge extends Sharing {
  shots(): Promise<Shot[]>;
  worlds(): Promise<World[]>;
  status(): Promise<Status>;
  onShots(cb: (shots: Shot[]) => void): () => void;
  onWorlds(cb: (worlds: World[]) => void): () => void;
  onStatus(cb: (status: Status) => void): () => void;
  albums(): Promise<SharedWorlds>;
  onAlbums(cb: (albums: SharedWorlds) => void): () => void;
  edit(id: string, edit: ShotEdit): Promise<void>;
  saveWorld(world: World): Promise<void>;
  localWorlds(): Promise<SavedWorld[]>;
  setting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** Everything in the cloud and the account. Asks Google who it is first, in the browser. */
  deleteAccount(): Promise<void>;
  installAi(): Promise<void>;
  /** Deletes the describing model. Only does it while descriptions are off. */
  removeWriter(): Promise<void>;
  installUpdate(): Promise<void>;
  addFolder(): Promise<void>;
  reveal(id: string): Promise<void>;
  uninstall(): Promise<void>;
}
