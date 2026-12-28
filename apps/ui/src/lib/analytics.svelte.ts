import { untrack } from 'svelte';
import { MEASUREMENT_ID, asksAboutCookies, canMeasure } from './site.ts';

const KEY = 'cookies';
/** When something new is asked for, everybody is asked again. A yes from before there was anything to accept does not count. */
const EDITION = canMeasure ? 2 : 1;
/** As long as Spain's data protection agency considers an answer good for. */
const VALID_MS = 24 * 30 * 24 * 3600_000;
const COOKIE_DAYS = 395;

interface Answer {
  analytics: boolean;
  at: number;
  edition: number;
}

function stored(): Answer | null {
  try {
    const answer = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Answer | null;
    return answer?.edition === EDITION && Date.now() - answer.at < VALID_MS ? answer : null;
  } catch {
    return null;
  }
}

type Tag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

let answer = $state.raw(asksAboutCookies ? stored() : null);
let tag: Tag | undefined;
let page = '';

export const analyticsAllowed = () => answer?.analytics === true;
/** Nobody has answered yet, or it was too long ago. */
export const mustAsk = () => asksAboutCookies && !answer;

export function answerCookies(analytics: boolean) {
  answer = { analytics, at: Date.now(), edition: EDITION };
  localStorage.setItem(KEY, JSON.stringify(answer));
  if (analytics) start();
  else stop();
}

/** Nothing of Google Analytics is even downloaded before somebody has said yes. */
function start() {
  if (!canMeasure || !analyticsAllowed()) return;
  (window as unknown as Record<string, unknown>)[`ga-disable-${MEASUREMENT_ID}`] = false;
  if (tag) return;
  const queue = (window.dataLayer ??= []);
  tag = function () {
    // The library only understands the `arguments` object itself.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };
  tag('js', new Date());
  tag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  // Before anything else, so that no event of Google's own carries the real address.
  tag('set', where(page));
  tag('config', MEASUREMENT_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // Only for this site, and not for everything under the same domain.
    cookie_domain: 'none',
    cookie_expires: COOKIE_DAYS * 24 * 3600,
    cookie_flags: 'SameSite=Lax;Secure',
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(script);
  if (page) view(page);
}

function stop() {
  (window as unknown as Record<string, unknown>)[`ga-disable-${MEASUREMENT_ID}`] = true;
  forgetCookies();
}

export function forgetCookies() {
  for (const name of document.cookie.split('; ').map((c) => c.split('=')[0])) {
    if (/^_ga/.test(name)) document.cookie = `${name}=; path=/; max-age=0`;
  }
}

/** A section was opened. Only its name is sent: addresses can carry invitations and links to pictures. */
export function view(name: string) {
  page = name;
  // Untracked, so that accepting does not count the same visit twice.
  if (!untrack(analyticsAllowed)) return;
  tag?.('set', where(name));
  tag?.('event', 'page_view');
}

export function happened(event: string, details: Record<string, string> = {}) {
  if (analyticsAllowed()) tag?.('event', event, details);
}

const where = (name: string) => ({ page_location: `${location.origin}/${name}`, page_title: name || 'MineLens', page_referrer: referrer() });

/** Which site somebody comes from, without the rest of the address. */
function referrer() {
  try {
    return new URL(document.referrer).origin;
  } catch {
    return '';
  }
}

start();
