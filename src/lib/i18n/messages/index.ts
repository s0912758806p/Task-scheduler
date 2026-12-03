// Typed dictionaries. `Messages` is derived from the zh-TW dictionary with literals widened to
// string (function leaves keep their parameters), and `en` must match it exactly: a missing/extra
// key or a different parameter type fails `tsc`; a different parameter COUNT still type-checks
// (fewer parameters are assignable) and is caught only by the runtime `.length` check in
// test/i18n/messages.test.ts.
import type { Locale } from '../locale';
import { en } from './en';
import type { Priority } from '../../types';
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

/** Name of a task priority (0 urgent … 3 low) in the dictionary's language. */
export function priorityName(t: Messages, p: Priority): string {
  return [t.priority.urgent, t.priority.high, t.priority.medium, t.priority.low][p];
}
