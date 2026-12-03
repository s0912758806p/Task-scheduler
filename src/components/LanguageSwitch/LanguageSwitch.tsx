'use client';
// Text button that switches the UI language: shows the OTHER language's name
// (t.common.switchLanguage) and, on click, switches to it via useSetLocale. `className` is passed
// through so callers can place it. Not mounted anywhere by itself; screens add it.
import { useLocale, useSetLocale, useT } from '@/client/i18n';
import styles from './LanguageSwitch.module.scss';

export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const t = useT();
  return (
    <button
      type="button"
      className={className ? `${styles.switch} ${className}` : styles.switch}
      onClick={() => setLocale(locale === 'en' ? 'zh-TW' : 'en')}
    >
      {t.common.switchLanguage}
    </button>
  );
}
