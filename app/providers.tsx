'use client';
// Client providers for every page: UI locale (I18nProvider, outermost; value from the server),
// theme preference (cookie value from the server), AntD
// ConfigProvider (zh_TW or en_US by locale, spec §9 tokens, dark/default algorithm matching the effective theme —
// `system` follows prefers-color-scheme), the Redux store (one per tab) and the undo stack +
// toaster (the store posts API error toasts through the same toaster, wording them with the current
// dictionary through a ref that follows the locale — the store is created once, so a language switch
// keeps the Redux data). There is no global dayjs locale (mutating it during render is not safe on
// the server): components format with a per-call `.locale(...)`, and AntD's DatePicker formats
// through the ConfigProvider locale; the zh-tw locale data is registered by the import below.
import { ConfigProvider, theme as antdTheme } from 'antd';
import enUS from 'antd/locale/en_US';
import zhTW from 'antd/locale/zh_TW';
import 'dayjs/locale/zh-tw'; // registers zh-tw (used per call and by AntD's zh_TW DatePicker)
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { I18nProvider, useLocale, useT } from '@/client/i18n';
import { makeStore } from '@/client/store';
import { ThemeProvider, useEffectiveTheme, useThemePreference } from '@/client/theme';
import { TOKENS } from '@/client/tokens';
import { createToaster, UndoProvider } from '@/client/undo';
import type { Locale } from '@/lib/i18n/locale';
import type { Messages } from '@/lib/i18n/messages';
import type { ThemePref } from '@/lib/theme';

function ThemedAntd({ children }: { children: ReactNode }) {
  const { pref } = useThemePreference();
  const effective = useEffectiveTheme(pref);
  const t = TOKENS[effective];
  const locale = useLocale();
  return (
    <ConfigProvider
      locale={locale === 'en' ? enUS : zhTW}
      theme={{
        algorithm: effective === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: t.accent,
          colorBgLayout: t.bg,
          colorBgContainer: t.surface,
          colorBgElevated: t.surface,
          colorText: t.text,
          colorBorder: t.border,
          borderRadius: t.radius,
          fontFamily: 'var(--font-inter), var(--font-noto), system-ui, sans-serif',
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}

/** One store per tab; its toasts are worded with the dictionary current at the time of the error. */
function StoreProvider({ toaster, children }: { toaster: ReturnType<typeof createToaster>; children: ReactNode }) {
  const t = useT();
  const latest = useRef<Messages>(t);
  useEffect(() => {
    latest.current = t;
  }, [t]);
  // The getter reads the ref only when an error is toasted (in an event/async callback), never during render.
  // eslint-disable-next-line react-hooks/refs
  const [store] = useState(() => makeStore({ toast: toaster.show, t: () => latest.current }));
  return <ReduxProvider store={store}>{children}</ReduxProvider>;
}

export default function Providers({ theme, locale, children }: { theme: ThemePref; locale: Locale; children: ReactNode }) {
  const [toaster] = useState(createToaster);
  return (
    <I18nProvider locale={locale}>
      <ThemeProvider initial={theme}>
        <ThemedAntd>
          <StoreProvider toaster={toaster}>
            <UndoProvider toaster={toaster}>{children}</UndoProvider>
          </StoreProvider>
        </ThemedAntd>
      </ThemeProvider>
    </I18nProvider>
  );
}
