// Root layout: fonts (Inter + Noto Sans TC via next/font, exposed as --font-inter / --font-noto),
// global styles + design tokens, and the theme from the `theme` cookie (light | dark | system):
// light/dark → <html data-theme>, system → no attribute (tokens.scss follows prefers-color-scheme),
// so the first paint already has the right colours. AntdRegistry collects AntD's CSS-in-JS for SSR;
// Providers adds the AntD theme, Redux store and undo stack.
// metadata: title template 「%s · 任務排程器」, description, Open Graph / Twitter card. metadataBase is
// BETTER_AUTH_URL, else Vercel's production domain, else localhost, so the share image in app/opengraph-image.png gets an
// absolute URL; app/icon.svg and app/apple-icon.png are picked up by file convention.
import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Inter, Noto_Sans_TC } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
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

const SITE_NAME = '任務排程器 Task Scheduler';
const DESCRIPTION =
  '用看板管理待辦：待處理／進行中／已完成三欄拖曳、今日焦點彙整逾期與到期任務、⌘K 指令面板，資料雲端同步。免註冊即可一鍵試用。';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.BETTER_AUTH_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : 'http://localhost:3000'),
  ),
  title: { default: SITE_NAME, template: '%s · 任務排程器' },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: 'website', siteName: SITE_NAME, title: SITE_NAME, description: DESCRIPTION, locale: 'zh_TW' },
  twitter: { card: 'summary_large_image', title: SITE_NAME, description: DESCRIPTION },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="zh-Hant"
      data-theme={theme === 'system' ? undefined : theme}
      className={`${inter.variable} ${notoSansTC.variable}`}
    >
      <body>
        <AntdRegistry>
          <Providers theme={theme}>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
