import { Capacitor } from '@capacitor/core';
import { webOrigin } from '@minelens/core/firebase';
import type { FirebaseApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

/** It is public, and only good for the site's own address. */
const SITE_KEY = '6LdQAVMuAAAAAKND0h0aTJBt3VMawTNih5kpf0rX';
const RECAPTCHA = 'https://www.google.com/recaptcha/enterprise.js?render=explicit';

let done: Promise<void> | undefined;

/**
 * Lets Firebase know that it is our site or our app that is asking, and not somebody's script. It only measures for now:
 * the desktop app cannot prove who it is, and turning strangers away would leave it out too.
 *
 * On the site it brings reCAPTCHA in, so it waits until somebody signs in or opens a link: nobody needs it to read.
 */
export const protect = (app: FirebaseApp) => (done ??= start(app));

async function start(app: FirebaseApp) {
  if (import.meta.env.VITE_EMULATORS) return;
  if (Capacitor.isNativePlatform()) {
    const { FirebaseAppCheck } = await import('@capacitor-firebase/app-check');
    await FirebaseAppCheck.initialize({ isTokenAutoRefreshEnabled: true });
    const getToken = async () => {
      const { token, expireTimeMillis } = await FirebaseAppCheck.getToken();
      return { token, expireTimeMillis: expireTimeMillis! };
    };
    initializeAppCheck(app, { provider: new CustomProvider({ getToken }), isTokenAutoRefreshEnabled: true });
  } else if (location.origin === webOrigin && (await loads(RECAPTCHA))) {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(SITE_KEY), isTokenAutoRefreshEnabled: true });
  }
}

/** Firebase would wait for reCAPTCHA for ever, and some people block it. */
const loads = (src: string) =>
  new Promise<boolean>((answer) => {
    const script = Object.assign(document.createElement('script'), { src, onload: () => answer(true), onerror: () => answer(false) });
    setTimeout(() => answer(false), 3000);
    document.head.append(script);
  });
