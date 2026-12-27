import type { Shot, ShotEdit } from '@minelens/core';
import { firebaseConfig } from '@minelens/core/firebase';

type Value =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { bytesValue: string }
  | { mapValue: { fields: Fields } };
type Fields = Record<string, Value>;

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
  return Object.values(v)[0];
}

export const decodeFields = (f: Fields) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

export class SignedOutError extends Error {}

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
    this.expires = Date.now() + Number(r.expires_in) * 1000;
    return this.token;
  }

  private name(collection: 'shots' | 'images', id: string) {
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
    const fields = encodeFields(edit);
    const writes: unknown[] = [
      { update: { name: this.name('shots', id), fields }, updateMask: { fieldPaths: Object.keys(fields) } },
    ];
    if (edit.deleted) writes.push({ delete: this.name('images', id) });
    await this.commit(writes);
  }

  async editsSince(time: number): Promise<(ShotEdit & { id: string; editedAt: number })[]> {
    const rows = await post<{ document?: { name: string; fields: Fields } }[]>(
      `${FIRESTORE}/users/${this.session.uid}:runQuery`,
      {
        structuredQuery: {
          select: { fields: ['favorite', 'note', 'deleted', 'editedAt'].map((fieldPath) => ({ fieldPath })) },
          from: [{ collectionId: 'shots' }],
          where: { fieldFilter: { field: { fieldPath: 'editedAt' }, op: 'GREATER_THAN', value: encode(time) } },
          orderBy: [{ field: { fieldPath: 'editedAt' } }],
        },
      },
      await this.auth(),
    );
    return rows.flatMap((r) =>
      r.document
        ? [{ ...decodeFields(r.document.fields), id: r.document.name.split('/').pop()! } as ShotEdit & { id: string; editedAt: number }]
        : [],
    );
  }
}
