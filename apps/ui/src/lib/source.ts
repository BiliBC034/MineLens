import type { Bridge, Shot, ShotEdit, World } from '@minelens/core';

/** Where the interface gets its data from: this computer's library, or the cloud. */
export interface Source {
  subscribe(onShots: (shots: Shot[]) => void, onWorlds: (worlds: World[]) => void, onError: (message: string) => void): () => void;
  thumb(shot: Shot): string;
  /** The large picture. Reject means it is not available. */
  image(shot: Shot): Promise<string>;
  edit(shot: Shot, edit: ShotEdit): Promise<void>;
  saveWorld(world: World): Promise<void>;
}

declare global {
  interface Window {
    minelens?: Bridge;
  }
}

export const bridge = window.minelens;

export function desktopSource(b: Bridge): Source {
  return {
    subscribe(onShots, onWorlds) {
      void b.shots().then(onShots);
      void b.worlds().then(onWorlds);
      const stops = [b.onShots(onShots), b.onWorlds(onWorlds)];
      return () => stops.forEach((stop) => stop());
    },
    thumb: (s) => `shot://thumb/${s.id}`,
    image: async (s) => `shot://full/${s.id}`,
    edit: (s, edit) => b.edit(s.id, edit),
    saveWorld: (w) => b.saveWorld(w),
  };
}
