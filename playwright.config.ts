// Playwright E2E (spec §10). Needs a real, throw-away Postgres in DATABASE_URL: the local Docker one
// from e2e/docker-compose.yml (with DATABASE_WS_PROXY) or a Neon branch made for tests — see README
// 「端對端測試」. Locally, without DATABASE_URL the server is not started and every test skips itself,
// so `npm run test:e2e` still exits 0; in CI (CI set) a missing DATABASE_URL is an error instead, so
// the suite can never skip itself green. Server: `npm run dev` locally, `npm run start` in CI (the
// workflow builds first). The server always accepts email/password, which global-setup uses to sign
// up once and save the session as e2e/.auth/state.json (signup.spec.ts exercises the real login page
// without that session). No retries: a flaky test gets fixed, not hidden.
import { defineConfig, devices } from '@playwright/test';

const hasDb = Boolean(process.env.DATABASE_URL);
const isCI = Boolean(process.env.CI);

if (isCI && !hasDb) {
  throw new Error('CI must run the E2E suite against a database: set DATABASE_URL (see e2e/docker-compose.yml).');
}

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: isCI,
  reporter: 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/state.json' } }],
  webServer: hasDb
    ? {
        command: isCI ? 'npm run start' : 'npm run dev',
        url: 'http://localhost:3000/login',
        reuseExistingServer: !isCI,
        timeout: 120_000,
        env: process.env as Record<string, string>,
      }
    : undefined,
});
