// Server-side locale: reads the `lang` cookie and Accept-Language through next/headers
// (localeFromHeaders), so it can be called from server components, generateMetadata and route
// handlers. getServerMessages() returns the locale together with its dictionary.
import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, resolveLocale, type Locale } from './locale';
import { getMessages, type Messages } from './messages';

export async function getLocale(): Promise<Locale> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return resolveLocale({ cookie: c.get(LANG_COOKIE)?.value, acceptLanguage: h.get('accept-language') });
}

export async function getServerMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await getLocale();
  return { locale, t: getMessages(locale) };
}
