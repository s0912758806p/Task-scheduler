// Root layout: fonts (Inter + Noto Sans TC via next/font, exposed as --font-inter / --font-noto),
// global styles + design tokens, and the theme from the `theme` cookie (light | dark | system):
// light/dark → <html data-theme>, system → no attribute (tokens.scss follows prefers-color-scheme),
// so the first paint already has the right colours. AntdRegistry collects AntD's CSS-in-JS for SSR;
// Providers adds the UI locale, AntD theme, Redux store and undo stack. The UI language comes from
// getLocale() (`lang` cookie → Accept-Language → zh-TW): <html lang> is htmlLang(locale) and the
// locale is passed to Providers.
// generateMetadata(): title/template, description, Open Graph locale and Twitter card come from the
// dictionary's `metadata` section for that locale. metadataBase is
// BETTER_AUTH_URL, else Vercel's production domain, else localhost, so the share image gets an
// absolute URL. The share image (1200x630) is chosen by language: public/og-zh.png or
// public/og-en.png, set in openGraph.images and twitter.images (there is no app/opengraph-image
// file on purpose: a file-based image would override these). app/icon.svg and app/apple-icon.png
// are picked up by file convention.
import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Inter, Noto_Sans_TC } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { htmlLang } from '@/lib/i18n/locale';
import { getServerMessages } from '@/lib/i18n/server';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import '@/styles/globals.scss';
import Providers from './providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const notoSansTC = Noto_Sans_TC({
  subsets: ['latin'],
  variable: '--font-noto',
  display: 'swap',
  preload: false, // CJK font: loaded per unicode-range on demand
});

const METADATA_BASE = new URL(
  process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : 'http://localhost:3000'),
);

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getServerMessages();
  const m = t.metadata;
  const image = locale === 'en' ? '/og-en.png' : '/og-zh.png';
  return {
    metadataBase: METADATA_BASE,
    title: { default: m.siteName, template: m.titleTemplate },
    description: m.description,
    applicationName: m.siteName,
    openGraph: { type: 'website', siteName: m.siteName, title: m.siteName, description: m.description, locale: m.ogLocale, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title: m.siteName, description: m.description, images: [image] },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const { locale } = await getServerMessages();
  return (
    <html
      lang={htmlLang(locale)}
      data-theme={theme === 'system' ? undefined : theme}
      className={`${inter.variable} ${notoSansTC.variable}`}
    >
      <body>
        <AntdRegistry>
          <Providers theme={theme} locale={locale}>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
