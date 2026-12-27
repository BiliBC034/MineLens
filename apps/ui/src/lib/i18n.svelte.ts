import { type Key, LANGS, type Lang, type Text, guessLang, translate } from '@minelens/core';

const KEY = 'lang';

function initial(): Lang {
  const asked = new URLSearchParams(location.hash.split('?')[1]).get('lang') ?? localStorage.getItem(KEY);
  return asked && asked in LANGS ? (asked as Lang) : guessLang(navigator.languages);
}

let lang = $state<Lang>(initial());
document.documentElement.lang = lang;

export const getLang = () => lang;

export function setLang(next: Lang) {
  lang = next;
  localStorage.setItem(KEY, next);
  document.documentElement.lang = next;
}

export const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
/** The current language's side of a bilingual name. */
export const tx = (text: Text) => text[lang];
