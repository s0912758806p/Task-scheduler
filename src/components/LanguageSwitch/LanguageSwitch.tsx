'use client';
// Text button that switches the UI language: shows the OTHER language's name
// (t.common.switchLanguage) and, on click, switches to it via useSetLocale. `className` is passed
// wrapped in <span lang=…> (WCAG 3.1.2) and `className` is passed
// through so callers can place it. Not mounted anywhere by itself; screens add it.
import { useLocale, useSetLocale, useT } from '@/client/i18n';
import { htmlLang, type Locale } from '@/lib/i18n/locale';
import styles from './LanguageSwitch.module.scss';

export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const t = useT();
  const other: Locale = locale === 'en' ? 'zh-TW' : 'en';
  return (
    <button
      type="button"
      className={className ? `${styles.switch} ${className}` : styles.switch}
      onClick={() => setLocale(other)}
    >
      <span lang={htmlLang(other)}>{t.common.switchLanguage}</span>
    </button>
  );
}
