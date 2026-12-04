// Signs up a fresh email/password test account through the sign-up API (the server always accepts
// email/password) and saves the session cookie to e2e/.auth/state.json for every test. The sign-up
// request is sent in Chinese (Accept-Language zh-TW), so the new user's empty default board is named
// 「我的看板」, which main-flow.spec.ts relies on (it also pins its browser locale to zh-TW).
// When DATABASE_URL points at this machine (the Docker database from e2e/docker-compose.yml, locally
// or in CI; see isLocalDatabaseUrl in src/server/db/url.ts) it first applies drizzle/ with drizzle-orm's migrator, which is
// idempotent. A cloud database is never migrated here: run `npm run db:migrate` against it yourself.
// Does nothing without DATABASE_URL (the whole suite skips then).
import { mkdirSync, writeFileSync } from 'node:fs';
import { request, type FullConfig } from '@playwright/test';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { isLocalDatabaseUrl } from '../src/server/db/url';

export const STATE_PATH = 'e2e/.auth/state.json';

export default async function globalSetup(config: FullConfig) {
  mkdirSync('e2e/.auth', { recursive: true });
  if (!process.env.DATABASE_URL) {
    // The projects reference this file as storageState; keep it valid even though tests skip.
    writeFileSync(STATE_PATH, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  if (isLocalDatabaseUrl(process.env.DATABASE_URL)) {
    const client = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
    try {
      await migrate(drizzle(client), { migrationsFolder: 'drizzle' });
    } finally {
      await client.end();
    }
  }
  const baseURL = config.projects[0].use.baseURL ?? 'http://localhost:3000';
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL, 'Accept-Language': 'zh-TW' } });
  const response = await api.post('/api/auth/sign-up/email', {
    data: {
      name: 'E2E 測試',
      email: `e2e-${Date.now()}@example.test`,
      password: 'e2e-password-123',
    },
  });
  if (!response.ok()) {
    throw new Error(`E2E sign-up failed: ${response.status()} ${await response.text()}`);
  }
  await api.storageState({ path: STATE_PATH });
  await api.dispose();
}
