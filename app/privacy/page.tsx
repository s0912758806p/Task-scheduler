// /privacy — privacy page (zh-TW 隱私權說明 / English "Privacy"), a static page outside the (app)
// guard, so it opens signed in or out (linked from the login page and the sidebar user menu). It must
// match what the code actually does: the tables in src/server/db/schema.ts, the cookies (Better Auth
// session, `theme`, `lang`), localStorage keys (useNotifications, LegacyImportBanner), retention
// (quota.ts trash purge, guests.ts) and the self-service export (GET /api/export) / delete
// (DeleteAccountDialog). Change it with them.
// The body is two whole-language components picked by getLocale(): PrivacyZh and PrivacyEn say the
// same facts in the same order (six sections) and must be edited together. This file keeps what both
// share: h1, the 「最後更新」 line (PRIVACY_UPDATED in constants.ts, same date in both), the back link
// and the language switch next to it. generateMetadata gives the tab title per language.
import Link from 'next/link';
import { LanguageSwitch } from '@/components/LanguageSwitch/LanguageSwitch';
import { getServerMessages } from '@/lib/i18n/server';
import { PRIVACY_UPDATED } from './constants';
import { PrivacyEn } from './PrivacyEn';
import { PrivacyZh } from './PrivacyZh';
import styles from './privacy.module.scss';

export async function generateMetadata() {
  const { t } = await getServerMessages();
  return { title: t.privacy.title };
}

export default async function PrivacyPage() {
  const { locale, t } = await getServerMessages();
  return (
    <main className={styles.page}>
      <article className={styles.article}>
        <h1>{t.privacy.title}</h1>
        <p className={styles.meta}>{t.privacy.lastUpdated(PRIVACY_UPDATED)}</p>
        {locale === 'en' ? <PrivacyEn /> : <PrivacyZh />}
        <p className={styles.back}>
          <Link href="/">{t.privacy.backToSite}</Link>
          <LanguageSwitch className={styles.lang} />
        </p>
      </article>
    </main>
  );
}
