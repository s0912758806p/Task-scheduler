// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import PrivacyPage, { metadata } from '../../app/privacy/page';

afterEach(cleanup);

describe('/privacy', () => {
  it('has its title and the sections a reader looks for', () => {
    render(<PrivacyPage />);
    expect(metadata.title).toBe('隱私權說明');
    expect(screen.getByRole('heading', { level: 1, name: '隱私權說明' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      '存了哪些資料',
      '瀏覽器裡存的東西',
      '不做的事',
      '誰會經手你的資料',
      '保留多久',
      '匯出與刪除',
    ]);
  });

  it('points to the self-service export and delete, and back to the site', () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/匯出全部資料/)).toBeTruthy();
    expect(screen.getByText(/刪除帳號…/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '回到網站' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /GitHub repo 開 issue/ }).getAttribute('href')).toBe(
      'https://github.com/s0912758806p/Task-scheduler/issues',
    );
  });
});
