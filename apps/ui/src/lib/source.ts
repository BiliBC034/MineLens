import type { Bridge, SharedWorlds, Shot, ShotEdit, Sharing, World } from '@minelens/core';

/** Where the interface gets its data from: this computer's library, or the cloud. */
export interface Source extends Sharing {
  subscribe(on: {
    shots: (shots: Shot[]) => void;
    worlds: (worlds: World[]) => void;
    albums: (albums: SharedWorlds) => void;
    error: (message: string) => void;
  }): () => void;
  thumb(shot: Shot): string;
  /** The large picture. Reject means it is not available. */
  image(shot: Shot): Promise<string>;
  edit(shot: Shot, edit: ShotEdit): Promise<void>;
  /** Says that some pictures are done, or not, to everybody who has them. Other people's can be marked too. */
  markDone(shots: Shot[], done: boolean): Promise<void>;
  /** Many pictures at once. */
  editAll(edits: [Shot, ShotEdit][]): Promise<void>;
  saveWorld(world: World): Promise<void>;
  /** Where news do not arrive by themselves, goes for them. */
  refresh?(): Promise<void>;
}

declare global {
  interface Window {
    minelens?: Bridge;
  }
}

export const bridge = window.minelens;

export function desktopSource(b: Bridge): Source {
  return {
    subscribe({ shots, worlds, albums }) {
      void b.shots().then(shots);
      void b.worlds().then(worlds);
      void b.albums().then(albums);
      const stops = [b.onShots(shots), b.onWorlds(worlds), b.onAlbums(albums)];
      return () => stops.forEach((stop) => stop());
    },
    thumb: (s) => `shot://thumb/${s.id}`,
    image: async (s) => `shot://full/${s.id}`,
    edit: (s, edit) => b.edit(s.id, edit),
    markDone: (shots, done) => b.markDone(shots, done),
    editAll: async (edits) => {
      for (const [s, edit] of edits) await b.edit(s.id, edit);
    },
    saveWorld: (w) => b.saveWorld(w),
    refresh: () => b.refresh(),
    shareWorld: (w, nickname) => b.shareWorld(w, nickname),
    invitation: (code) => b.invitation(code),
    joinWorld: (code, nickname, worldId) => b.joinWorld(code, nickname, worldId),
    renewInvite: (album) => b.renewInvite(album),
    leaveWorld: (album, who) => b.leaveWorld(album, who),
    closeWorld: (album) => b.closeWorld(album),
    linkShot: (shot, world, withCoordinates) => b.linkShot(shot, world, withCoordinates),
    unlinkShot: (shot) => b.unlinkShot(shot),
  };
}
