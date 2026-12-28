import { EDITABLE, type Mark, type SharedShot, type Shot, type ShotEdit, type World, type Write, removed } from '@minelens/core';
import { firebaseConfig } from '@minelens/core/firebase';

type Value =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { bytesValue: string }
  | { arrayValue: { values?: Value[] } }
  | { mapValue: { fields: Fields } };
type Fields = Record<string, Value>;

/** One line of an album: a picture, or the mark that one has left. */
export type AlbumChange = SharedShot & { at: string; thumb?: string };
export type MarkChange = Mark & { at: string };

export interface Session {
  uid: string;
  email: string;
  refreshToken: string;
}

const { apiKey, projectId } = firebaseConfig;
const DB = `projects/${projectId}/databases/(default)/documents`;
const FIRESTORE = `https://firestore.googleapis.com/v1/${DB}`;

export function encode(v: unknown): Value {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Uint8Array) return { bytesValue: Buffer.from(v).toString('base64') };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: encodeFields(v as object) } };
}

export function encodeFields(o: object): Fields {
  return Object.fromEntries(
    Object.entries(o)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, encode(v)]),
  );
}

export function decode(v: Value): unknown {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields ?? {});
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(decode);
  return Object.values(v)[0];
}

export const decodeFields = (f: Fields) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

export class SignedOutError extends Error {}
/** The rules say no: for a shared album, that it is over or that one is no longer in it. */
export class DeniedError extends Error {}

/** Account ids may start with a digit, which a field path only takes between quotes. */
const fieldPath = (path: string[]) => path.map((p) => (/^[A-Za-z_]\w*$/.test(p) ? p : `\`${p}\``)).join('.');

async function post<T>(url: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (res.ok) return (await res.json()) as T;
  const text = await res.text();
  if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(text)) throw new SignedOutError(text);
  if (res.status === 403) throw new DeniedError(`403 ${text.slice(0, 300)}`);
  throw new Error(`${res.status} ${text.slice(0, 300)}`);
}

export async function signInWithGoogle(idToken: string): Promise<Session> {
  const r = await post<{ localId: string; email: string; refreshToken: string }>(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${apiKey}`,
    {
      postBody: new URLSearchParams({ id_token: idToken, providerId: 'google.com' }).toString(),
      requestUri: 'http://localhost',
      returnSecureToken: true,
    },
  );
  return { uid: r.localId, email: r.email, refreshToken: r.refreshToken };
}

/** The user's corner of Firestore, over REST: no SDK has to live in the background process. */
export class Cloud {
  private token = '';
  private expires = 0;

  readonly session: Session;

  constructor(session: Session) {
    this.session = session;
  }

  private async auth(): Promise<string> {
    if (Date.now() < this.expires - 60_000) return this.token;
    const r = await post<{ id_token: string; expires_in: string }>(
      `https://securetoken.googleapis.com/v1/token?key=${apiKey}`,
      { grant_type: 'refresh_token', refresh_token: this.session.refreshToken },
    );
    this.token = r.id_token;
    // They last an hour, but asking again soon is how a computer learns that the account has been deleted.
    this.expires = Date.now() + Math.min(Number(r.expires_in), 600) * 1000;
    return this.token;
  }

  private name(collection: 'shots' | 'images' | 'worlds', id: string) {
    return `${DB}/users/${this.session.uid}/${collection}/${id}`;
  }

  private async commit(writes: unknown[]) {
    await post(`${FIRESTORE}:commit`, { writes }, await this.auth());
  }

  /** Writes what the computer found out. Favourites and notes are left alone: they may be newer in the cloud. */
  async upload(shot: Omit<Shot, keyof ShotEdit | 'editedAt'>, media?: { thumb: Uint8Array; image: Uint8Array }) {
    const fields = encodeFields({ ...shot, thumb: media?.thumb });
    const writes: unknown[] = [
      { update: { name: this.name('shots', shot.id), fields }, updateMask: { fieldPaths: Object.keys(fields) } },
    ];
    if (media) writes.push({ update: { name: this.name('images', shot.id), fields: encodeFields({ data: media.image }) } });
    await this.commit(writes);
  }

  async pushEdit(id: string, edit: ShotEdit & { editedAt: number }) {
    if (edit.deleted) {
      await this.commit([
        { update: { name: this.name('shots', id), fields: encodeFields(removed(id, edit.editedAt)) } },
        { delete: this.name('images', id) },
        ...(edit.link ? [{ delete: `${DB}/links/${edit.link}` }] : []),
      ]);
      return;
    }
    const fields = encodeFields(edit);
    await this.commit([{ update: { name: this.name('shots', id), fields }, updateMask: { fieldPaths: Object.keys(fields) } }]);
  }

  async pushWorld(world: World) {
    const fields = encodeFields(world);
    await this.commit([{ update: { name: this.name('worlds', world.id), fields } }]);
  }

  /** Every picture and world in the cloud, and then the account itself. Google must have confirmed who it is just before. */
  async deleteAccount() {
    for (const collectionId of ['shots', 'worlds'] as const) {
      for (;;) {
        const ids = await this.ids(`users/${this.session.uid}`, collectionId, undefined, 200);
        if (!ids.length) break;
        await this.commit(
          ids.flatMap((id) => [
            { delete: this.name(collectionId, id) },
            ...(collectionId === 'shots' ? [{ delete: this.name('images', id) }] : []),
          ]),
        );
      }
    }
    await post(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${apiKey}`, { idToken: await this.auth() });
  }

  /** Some at a time, since a single request can only take so much. */
  async apply(writes: Write[]) {
    for (let i = 0; i < writes.length; i += 100) {
      await this.commit(
        writes.slice(i, i + 100).map((w) => {
          const name = `${DB}/${w.path}`;
          if ('delete' in w) return { delete: name };
          return {
            update: { name, fields: encodeFields(w.data) },
            ...(w.mask && { updateMask: { fieldPaths: w.mask.map(fieldPath) } }),
            ...(w.stamp && { updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }),
          };
        }),
      );
    }
  }

  /** Null when there is nothing there, or when it is not for us to see. */
  async read<T>(path: string): Promise<T | null> {
    const res = await fetch(`${FIRESTORE}/${path}`, {
      headers: { authorization: `Bearer ${await this.auth()}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 404 || res.status === 403) return null;
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
    return decodeFields(((await res.json()) as { fields?: Fields }).fields ?? {}) as T;
  }

  /** What has changed in an album since the last time, by the server's own clock. */
  albumSince(album: string, at: string) {
    return this.since<AlbumChange>(album, 'shots', at);
  }

  marksSince(album: string, at: string) {
    return this.since<MarkChange>(album, 'done', at);
  }

  private async since<T>(album: string, collectionId: 'shots' | 'done', at: string) {
    const rows = await this.query(`albums/${album}`, {
      from: [{ collectionId }],
      where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: at } } },
      orderBy: [{ field: { fieldPath: 'at' } }],
    });
    return rows.map((d) => decodeFields(d.fields!) as unknown as T);
  }

  async shotsIn(album: string, by?: string) {
    return this.ids(`albums/${album}`, 'shots', by);
  }

  async marksIn(album: string) {
    return this.ids(`albums/${album}`, 'done');
  }

  async linksOf(uid: string) {
    return this.ids('', 'links', uid);
  }

  private async ids(parent: string, collectionId: string, by?: string, limit?: number) {
    const rows = await this.query(parent, {
      select: { fields: [{ fieldPath: '__name__' }] },
      from: [{ collectionId }],
      ...(by && { where: { fieldFilter: { field: { fieldPath: 'by' }, op: 'EQUAL', value: { stringValue: by } } } }),
      ...(limit && { limit }),
    });
    return rows.map((d) => d.name.split('/').at(-1)!);
  }

  private async query(parent: string, structuredQuery: object) {
    const rows = await post<{ document?: { name: string; fields?: Fields } }[]>(
      `${FIRESTORE}${parent && `/${parent}`}:runQuery`,
      { structuredQuery },
      await this.auth(),
    );
    return rows.flatMap((r) => (r.document ? [r.document] : []));
  }

  editsSince(time: number) {
    return this.changed<ShotEdit & { id: string; editedAt: number }>('shots', time, [...EDITABLE, 'id', 'editedAt']);
  }

  worldsSince(time: number) {
    return this.changed<World>('worlds', time);
  }

  private async changed<T>(collectionId: 'shots' | 'worlds', time: number, only?: string[]): Promise<T[]> {
    const rows = await this.query(`users/${this.session.uid}`, {
      ...(only && { select: { fields: only.map((fieldPath) => ({ fieldPath })) } }),
      from: [{ collectionId }],
      where: { fieldFilter: { field: { fieldPath: 'editedAt' }, op: 'GREATER_THAN', value: encode(time) } },
      orderBy: [{ field: { fieldPath: 'editedAt' } }],
    });
    return rows.map((d) => decodeFields(d.fields!) as T);
  }
}
