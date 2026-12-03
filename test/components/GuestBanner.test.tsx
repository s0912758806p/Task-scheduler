// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/client/i18n';
import { stubBrowserApis } from '../helpers/dom';

type Result = { error: { status?: number } | null };
const deleteAnonymousUser = vi.fn<() => Promise<Result>>(async () => ({ error: null }));
const signOut = vi.fn(async () => ({ error: null }));
vi.mock('@/client/authClient', () => ({
  deleteAnonymousUser: () => deleteAnonymousUser(),
  signOut: () => signOut(),
}));
const hardNavigate = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/client/navigate', () => ({ hardNavigate: (url: string) => hardNavigate(url) }));

import { GuestBanner } from '@/components/GuestBanner/GuestBanner';

beforeEach(() => {
  stubBrowserApis();
  deleteAnonymousUser.mockReset();
  deleteAnonymousUser.mockImplementation(async () => ({ error: null }));
  signOut.mockClear();
  hardNavigate.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function confirmRegister() {
  render(<GuestBanner />);
  expect(screen.getByText('你正在使用試用帳號，資料會在 24 小時後刪除。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '註冊正式帳號' }));
  fireEvent.click(await screen.findByRole('button', { name: '前往註冊' }));
}

describe('GuestBanner', () => {
  it('asks first, then deletes the trial account and opens the 註冊 tab', async () => {
    await confirmRegister();
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login?tab=signup'));
    expect(deleteAnonymousUser).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('留在試用 keeps the account', async () => {
    render(<GuestBanner />);
    fireEvent.click(screen.getByRole('button', { name: '註冊正式帳號' }));
    fireEvent.click(await screen.findByRole('button', { name: '留在試用' }));
    expect(deleteAnonymousUser).not.toHaveBeenCalled();
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('signs out instead when the delete fails, so the login page still opens', async () => {
    deleteAnonymousUser.mockImplementation(async () => ({ error: { status: 500 } }));
    await confirmRegister();
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login?tab=signup'));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('GuestBanner in English', () => {
  it('shows English text and the confirm dialog', async () => {
    render(
      <I18nProvider locale="en">
        <GuestBanner />
      </I18nProvider>,
    );
    expect(screen.getByRole('region', { name: 'Trial account' })).toBeTruthy();
    expect(screen.getByText("You're using a trial account. Its data is deleted after 24 hours.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign up for a real account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to sign up' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login?tab=signup'));
  });
});
