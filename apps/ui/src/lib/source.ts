import type { Bridge, Shot, ShotEdit } from '@minelens/core';

/** Where the interface gets its shots from: this computer's library, or the cloud. */
export interface Source {
  subscribe(cb: (shots: Shot[]) => void, onError: (message: string) => void): () => void;
  thumb(shot: Shot): string;
  /** The large picture. Reject means it is not available. */
  image(shot: Shot): Promise<string>;
  edit(shot: Shot, edit: ShotEdit): Promise<void>;
}

declare global {
  interface Window {
    minelens?: Bridge;
  }
}

export const bridge = window.minelens;

export function desktopSource(b: Bridge): Source {
  return {
    subscribe(cb) {
      void b.shots().then(cb);
      return b.onShots(cb);
    },
    thumb: (s) => `shot://thumb/${s.id}`,
    image: async (s) => `shot://full/${s.id}`,
    edit: (s, edit) => b.edit(s.id, edit),
  };
}
