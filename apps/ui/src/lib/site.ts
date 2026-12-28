import { webOrigin } from '@minelens/core/firebase';
import { Capacitor } from '@capacitor/core';

/**
 * Who answers for people's data, and where to reach them: the law wants both on the site, so they are public. Until they
 * are filled in, the site points to GitHub and measures nothing.
 */
export const OWNER = { name: '', email: '' };
/** The web stream of Google Analytics, like G-XXXXXXXXXX. */
export const MEASUREMENT_ID = 'G-KHX14HZS04';

/** While the domain's DNS goes through Cloudflare, it sees who visits, and the privacy policy has to say so. */
export const BEHIND_CLOUDFLARE = true;

export const ISSUES = 'https://github.com/BiliBC034/MineLens/issues';
export const contactUrl = OWNER.email ? `mailto:${OWNER.email}` : ISSUES;

/** The website itself, and not the desktop window or the phone app, where nothing is ever measured. */
export const onWeb = !window.minelens && !Capacitor.isNativePlatform();
/** People are asked even before anything is measured, and their answer is kept for when it is. */
export const asksAboutCookies = onWeb && Boolean(MEASUREMENT_ID);
export const canMeasure = onWeb && Boolean(MEASUREMENT_ID && OWNER.name && OWNER.email);

export const LEGAL = ['privacidad', 'cookies', 'terminos'] as const;
export type LegalPage = (typeof LEGAL)[number];
export const legalUrl = (page: LegalPage) => `${onWeb ? '' : webOrigin}/${page}`;
export const legalPage = (): LegalPage | undefined => (onWeb ? LEGAL.find((p) => location.pathname === `/${p}`) : undefined);

/** Firebase also serves the site at its own addresses. */
export const oldAddress = onWeb && /^minelens-f3d7d\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
