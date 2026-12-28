import { Capacitor } from '@capacitor/core';

const native = Capacitor.isNativePlatform();
/** Where the phone keeps the picture while it is being sent. */
const SENT = 'sent';

/** Whether this device has a menu to send things with. */
export const canSend = native || ('share' in navigator && matchMedia('(pointer: coarse)').matches);

/** Changing one's mind is not a mistake. */
const given = (e: unknown) => {
  if (!/cancel|abort/i.test(String(e))) throw e;
};

export async function sendLink(url: string) {
  if (!native) return navigator.share({ url }).catch(given);
  const { Share } = await import('@capacitor/share');
  await Share.share({ url }).catch(given);
}

/** The phone app cannot download, but its menu can save the picture or send it to somebody. */
export async function sendPicture(url: string, name: string) {
  const [{ Share }, { Directory, Filesystem }] = await Promise.all([import('@capacitor/share'), import('@capacitor/filesystem')]);
  const blob = await (await fetch(url)).blob();
  const data = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done((reader.result as string).split(',')[1]);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
  await forgetSent();
  const { uri } = await Filesystem.writeFile({ path: `${SENT}/${name}`, data, directory: Directory.Cache, recursive: true });
  await Share.share({ files: [uri] }).catch(given);
}

export async function forgetSent() {
  if (!native) return;
  const { Directory, Filesystem } = await import('@capacitor/filesystem');
  await Filesystem.rmdir({ path: SENT, directory: Directory.Cache, recursive: true }).catch(() => {});
}
