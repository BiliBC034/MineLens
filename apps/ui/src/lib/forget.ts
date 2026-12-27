/** Set before a reload that should find the device as if MineLens had never been there. */
export const FORGET = 'forget';

/** Runs before anything opens a database, because an open one cannot be deleted. */
export async function forgetIfAsked() {
  if (localStorage.getItem(FORGET)) await forgetEverything();
}

export async function forgetEverything() {
  localStorage.clear();
  for (const name of document.cookie.split('; ').map((c) => c.split('=')[0])) document.cookie = `${name}=; path=/; max-age=0`;
  sessionStorage.clear();
  const names = (await indexedDB.databases?.().catch(() => [])) ?? [];
  await Promise.all(
    names.map(
      ({ name }) =>
        new Promise<void>((done) => {
          const request = indexedDB.deleteDatabase(name!);
          // Another tab may be holding it; it goes as soon as that one closes.
          request.onsuccess = request.onerror = request.onblocked = () => done();
        }),
    ),
  );
}
