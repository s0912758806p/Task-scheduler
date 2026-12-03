// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { I18nProvider, useT } from '@/client/i18n';
import { LanguageSwitch } from '@/components/LanguageSwitch/LanguageSwitch';

function Probe() {
  return <p data-testid="probe">{useT().common.guestName}</p>;
}

afterEach(() => {
  cleanup();
  refresh.mockClear();
  document.cookie = 'lang=; path=/; max-age=0';
});

describe('i18n client', () => {
  it('defaults to Chinese without a provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toBe('訪客');
  });
  it('uses the provider locale', () => {
    render(
      <I18nProvider locale="en">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('Guest');
  });
  it('follows a new locale prop (server wins after router.refresh)', () => {
    const { rerender } = render(
      <I18nProvider locale="zh-TW">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('訪客');
    rerender(
      <I18nProvider locale="en">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('Guest');
  });
  it('LanguageSwitch marks the other language name with its own lang', () => {
    const { container } = render(
      <I18nProvider locale="en">
        <LanguageSwitch />
      </I18nProvider>,
    );
    expect(container.querySelector('button span')?.getAttribute('lang')).toBe('zh-Hant');
    cleanup();
    const zh = render(
      <I18nProvider locale="zh-TW">
        <LanguageSwitch />
      </I18nProvider>,
    );
    expect(zh.container.querySelector('button span')?.getAttribute('lang')).toBe('en');
  });
  it('LanguageSwitch writes the cookie, updates the UI and refreshes', () => {
    render(
      <I18nProvider locale="zh-TW">
        <Probe />
        <LanguageSwitch />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(document.cookie).toContain('lang=en');
    expect(screen.getByTestId('probe').textContent).toBe('Guest');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
