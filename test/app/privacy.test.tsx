// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/client/i18n';
import type { Locale } from '@/lib/i18n/locale';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
let locale: Locale = 'zh-TW';
vi.mock('@/lib/i18n/server', async () => {
  const { getMessages } = await import('@/lib/i18n/messages');
  return { getLocale: async () => locale, getServerMessages: async () => ({ locale, t: getMessages(locale) }) };
});

import PrivacyPage, { generateMetadata } from '../../app/privacy/page';

beforeEach(() => {
  locale = 'zh-TW';
});
afterEach(cleanup);

async function renderPage() {
  render(<I18nProvider locale={locale}>{await PrivacyPage()}</I18nProvider>);
}

describe('/privacy', () => {
  it('has its title and the sections a reader looks for', async () => {
    await renderPage();
    expect((await generateMetadata()).title).toBe('隱私權說明');
    expect(screen.getByRole('heading', { level: 1, name: '隱私權說明' })).toBeTruthy();
    expect(screen.getByText('最後更新：2026-12-04')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      '存了哪些資料',
      '瀏覽器裡存的東西',
      '不做的事',
      '誰會經手你的資料',
      '保留多久',
      '匯出與刪除',
    ]);
  });

  it('names the database host that actually holds the data', async () => {
    await renderPage();
    expect(screen.getByText('Supabase：')).toBeTruthy();
    expect(screen.queryByText(/Neon/)).toBeNull();
  });

  it('points to the self-service export and delete, and back to the site', async () => {
    await renderPage();
    expect(screen.getByText(/匯出全部資料/)).toBeTruthy();
    expect(screen.getByText(/刪除帳號…/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '回到網站' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /GitHub repo 開 issue/ }).getAttribute('href')).toBe(
      'https://github.com/s0912758806p/Task-scheduler/issues',
    );
    expect(screen.getByRole('button', { name: 'English' })).toBeTruthy();
  });

  it('English: same six sections, same date and Issues link, language switch to 中文', async () => {
    locale = 'en';
    await renderPage();
    expect((await generateMetadata()).title).toBe('Privacy');
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeTruthy();
    expect(screen.getByText('Last updated: 2026-12-04')).toBeTruthy();
    expect(screen.getByText('Supabase:')).toBeTruthy();
    expect(screen.queryByText(/Neon/)).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'What we store',
      "What's in your browser",
      "What we don't do",
      'Who handles your data',
      'How long we keep it',
      'Export and deletion',
    ]);
    expect(screen.getByRole('link', { name: 'Back to site' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /open an issue/i }).getAttribute('href')).toBe(
      'https://github.com/s0912758806p/Task-scheduler/issues',
    );
    expect(screen.getByRole('button', { name: '中文' })).toBeTruthy();
  });
});
