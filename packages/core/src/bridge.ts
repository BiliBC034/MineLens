import type { Album, Sharing } from './share.ts';
import type { Shot, ShotEdit } from './shot.ts';
import type { Lang } from './structures.ts';
import type { World } from './world.ts';

export interface Settings {
  autostart: boolean;
  openWithGame: boolean;
  notify: boolean;
  /** Write a sentence about each picture. */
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
  /** Whether the model is here. */
  ai: 'missing' | 'downloading' | 'ready';
  /** Nobody has said yet whether they want descriptions. */
  offerCaptions: boolean;
  /** 0..1 while the model downloads. */
  aiProgress: number;
  /** Bytes being downloaded, or still to download. */
  aiSize: number;
  account: string | null;
  /** Nobody has said yet whether they want an account. */
  welcome: boolean;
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
  /** Says that some pictures are done, to everybody who shares them. */
  markDone(shots: Shot[], done: boolean): Promise<void>;
  saveWorld(world: World): Promise<void>;
  /** Looks at once for what other people have done. */
  refresh(): Promise<void>;
  localWorlds(): Promise<SavedWorld[]>;
  setting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** They would rather go on without one. */
  skipWelcome(): Promise<void>;
  /** Everything in the cloud and the account. Asks Google who it is first, in the browser. */
  deleteAccount(): Promise<void>;
  installAi(): Promise<void>;
  installUpdate(): Promise<void>;
  addFolder(): Promise<void>;
  reveal(id: string): Promise<void>;
  uninstall(): Promise<void>;
}
