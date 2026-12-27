import type { Sharing } from '@minelens/core';

/** What the window can ask for about shared worlds, by name. */
export const SHARING = [
  'shareWorld',
  'invitation',
  'joinWorld',
  'renewInvite',
  'leaveWorld',
  'closeWorld',
  'linkShot',
  'unlinkShot',
] as const satisfies (keyof Sharing)[];
