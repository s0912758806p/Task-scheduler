'use client';
// Client providers for every page: UI locale (I18nProvider, outermost; value from the server),
// theme preference (cookie value from the server), AntD
// ConfigProvider (zh_TW or en_US by locale, spec §9 tokens, dark/default algorithm matching the effective theme —
// `system` follows prefers-color-scheme), the Redux store (one per tab) and the undo stack +
// toaster (the store posts API error toasts through the same toaster). dayjs's global locale is
// set during render from the locale (zh-tw / en) so dates format the same on server and client.
import { ConfigProvider, theme as antdTheme } from 'antd';
import enUS from 'antd/locale/en_US';
import zhTW from 'antd/locale/zh_TW';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-tw';
import { useState, type ReactNode } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { I18nProvider, useLocale } from '@/client/i18n';
import { makeStore } from '@/client/store';
import { ThemeProvider, useEffectiveTheme, useThemePreference } from '@/client/theme';
import { TOKENS } from '@/client/tokens';
import { createToaster, UndoProvider } from '@/client/undo';
import type { Locale } from '@/lib/i18n/locale';
import type { ThemePref } from '@/lib/theme';

function ThemedAntd({ children }: { children: ReactNode }) {
  const { pref } = useThemePreference();
  const effective = useEffectiveTheme(pref);
  const t = TOKENS[effective];
  const locale = useLocale();
  dayjs.locale(locale === 'en' ? 'en' : 'zh-tw');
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

export default function Providers({ theme, locale, children }: { theme: ThemePref; locale: Locale; children: ReactNode }) {
  const [toaster] = useState(createToaster);
  const [store] = useState(() => makeStore({ toast: toaster.show }));
  return (
    <I18nProvider locale={locale}>
      <ThemeProvider initial={theme}>
        <ThemedAntd>
          <ReduxProvider store={store}>
            <UndoProvider toaster={toaster}>{children}</UndoProvider>
          </ReduxProvider>
        </ThemedAntd>
      </ThemeProvider>
    </I18nProvider>
  );
}
