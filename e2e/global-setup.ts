// Signs up a fresh email/password test account through the sign-up API (the server always accepts
// email/password) and saves the session cookie to e2e/.auth/state.json for every test. The sign-up
// request is sent in Chinese (Accept-Language zh-TW), so the new user's empty default board is named
// 「我的看板」, which main-flow.spec.ts relies on (it also pins its browser locale to zh-TW).
// With DATABASE_WS_PROXY set (the local Docker database from e2e/docker-compose.yml, locally or in
// CI) it first applies drizzle/ with drizzle-orm's migrator, which is idempotent; against a Neon
// branch you run `npm run db:migrate` yourself. Does nothing without DATABASE_URL (the whole suite
// skips then).
import { mkdirSync, writeFileSync } from 'node:fs';
import { Pool } from '@neondatabase/serverless';
import { request, type FullConfig } from '@playwright/test';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import { configureNeon } from '../src/server/db/wsProxy';

export const STATE_PATH = 'e2e/.auth/state.json';

export default async function globalSetup(config: FullConfig) {
  mkdirSync('e2e/.auth', { recursive: true });
  if (!process.env.DATABASE_URL) {
    // The projects reference this file as storageState; keep it valid even though tests skip.
    writeFileSync(STATE_PATH, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  if (process.env.DATABASE_WS_PROXY) {
    configureNeon();
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
    } finally {
      await pool.end();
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
