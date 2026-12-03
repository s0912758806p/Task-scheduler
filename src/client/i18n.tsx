'use client';
// Client side of the UI language. I18nProvider carries the locale the server resolved
// (app/layout.tsx) so server and client render the same text; without a provider the context
// falls back to zh-TW (so components render, and tests run, without one). When the prop changes
// (router.refresh after the language was switched elsewhere) the provider follows it.
// - useLocale(): current Locale. useT(): its typed dictionary.
// - useSetLocale(): (l) => void — writes the `lang` cookie (path=/, 1 year, SameSite=Lax), updates
//   the context right away and calls router.refresh() so server components follow.
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { LANG_COOKIE, type Locale } from '@/lib/i18n/locale';
import { getMessages, zhTW, type Messages } from '@/lib/i18n/messages';

type Ctx = { locale: Locale; t: Messages; setLocale: (l: Locale) => void };

const I18nContext = createContext<Ctx>({ locale: 'zh-TW', t: zhTW, setLocale: () => {} });

export function I18nProvider({ locale: initial, children }: { locale: Locale; children: ReactNode }) {
  const router = useRouter();
  const [locale, setState] = useState(initial);
  // The server's locale wins: when the prop changes (router.refresh after another tab switched the
  // language) follow it. React's "adjust state when a prop changes" pattern, no effect needed.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setState(initial);
  }
  const setLocale = useCallback(
    (next: Locale) => {
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
      setState(next);
      router.refresh();
    },
    [router],
  );
  const value = useMemo(() => ({ locale, t: getMessages(locale), setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

export function useT(): Messages {
  return useContext(I18nContext).t;
}

export function useSetLocale(): (l: Locale) => void {
  return useContext(I18nContext).setLocale;
}
