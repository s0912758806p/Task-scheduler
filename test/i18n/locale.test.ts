import { describe, expect, it } from 'vitest';
import { htmlLang, localeFromHeaders, parseLocale, resolveLocale } from '@/lib/i18n/locale';

describe('locale', () => {
  it.each([
    [{ query: 'en', cookie: 'zh-TW' }, 'en'],
    [{ query: 'fr', cookie: 'en' }, 'en'],
    [{ cookie: 'en' }, 'en'],
    [{ acceptLanguage: 'zh-TW,zh;q=0.9,en;q=0.8' }, 'zh-TW'],
    [{ acceptLanguage: 'en-US,en;q=0.9' }, 'en'],
    [{ acceptLanguage: 'en;q=0.5, zh-TW;q=0.9' }, 'zh-TW'],
    [{ acceptLanguage: 'zh-CN' }, 'zh-TW'],
    [{ acceptLanguage: 'ja-JP,ja;q=0.9' }, 'en'],
    [{ acceptLanguage: '' }, 'zh-TW'],
    [{ acceptLanguage: '*' }, 'zh-TW'],
    [{}, 'zh-TW'],
  ])('resolveLocale(%o) → %s', (input, want) => expect(resolveLocale(input)).toBe(want));

  it('localeFromHeaders reads the lang cookie', () => {
    expect(localeFromHeaders(new Headers({ cookie: 'theme=dark; lang=en' }))).toBe('en');
    expect(localeFromHeaders(new Headers({ 'accept-language': 'en-GB' }))).toBe('en');
    expect(localeFromHeaders(new Headers())).toBe('zh-TW');
  });

  it('parseLocale accepts only known locales', () => {
    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('zh-TW')).toBe('zh-TW');
    expect(parseLocale('fr')).toBeNull();
    expect(parseLocale(null)).toBeNull();
    expect(parseLocale(undefined)).toBeNull();
  });

  it('htmlLang maps to the html lang attribute', () => {
    expect(htmlLang('zh-TW')).toBe('zh-Hant');
    expect(htmlLang('en')).toBe('en');
  });
});
