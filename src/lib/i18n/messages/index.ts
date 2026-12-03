// Typed dictionaries. `Messages` is derived from the zh-TW dictionary with literals widened to
// string (function leaves keep their parameters), and `en` must match it exactly.
import type { Locale } from '../locale';
import { en } from './en';
import { zhTW } from './zh-TW';

export type Widen<T> = T extends string
  ? string
  : T extends (...a: infer A) => string
    ? (...a: A) => string
    : { -readonly [K in keyof T]: Widen<T[K]> };

export type Messages = Widen<typeof zhTW>;

export { zhTW, en };

export function getMessages(l: Locale): Messages {
  return l === 'en' ? en : zhTW;
}

/** Each language in its own name, for the language picker (taken from the dictionaries). */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  'zh-TW': zhTW.common.languageName,
  en: en.common.languageName,
};
