// English UI end to end: /login?lang=en → the cookie is set and the URL is cleaned (302 from the
// proxy) → "Try it without signing up" → English sample tasks on Today → no CJK text anywhere on the
// page → the default board "My board" → same check → "Switch language" in the command palette goes
// back to Chinese (今日焦點). The trial account is ended at the end so no guest is left behind.
// Runs without the shared session from global-setup; skips as a whole when DATABASE_URL is not set.
import { expect, test, type Page } from '@playwright/test';

test.skip(!process.env.DATABASE_URL, '需要 DATABASE_URL（本機 Docker 或測試用 Neon branch，見 README「端對端測試」）；未設定時略過 E2E。');
test.use({ storageState: { cookies: [], origins: [] }, locale: 'en-US' });

const CJK = /[　-〿一-鿿＀-￯]/;
const pageText = (page: Page) => page.evaluate(() => document.body.innerText);

test('English UI from login to a board, then back to Chinese', async ({ page }) => {
  await page.goto('/login?lang=en');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Try it without signing up' }).click();

  await expect(page).toHaveURL(/\/focus/);
  await expect(page.getByText('Finish requirements analysis').first()).toBeVisible();
  expect(await pageText(page)).not.toMatch(CJK);

  const nav = page.getByRole('navigation', { name: 'Sidebar' });
  await nav.getByRole('link', { name: /My board/ }).click();
  await expect(page).toHaveURL(/\/b\/[^/?]+$/);
  await expect(page.getByRole('button', { name: 'Finish requirements analysis', exact: true })).toBeVisible();
  expect(await pageText(page)).not.toMatch(CJK);

  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: /Search tasks and boards/ }).fill('Switch language');
  await page.getByRole('option', { name: /Switch language/ }).click();
  await expect(page.getByRole('navigation', { name: '側欄' }).getByRole('link', { name: '今日焦點' })).toBeVisible();
  await expect(page.getByText('今日焦點').first()).toBeVisible();

  // Clean up: "結束試用" deletes the guest account and its data, then goes to /login.
  await page.getByRole('button', { name: /的帳號選單/ }).click();
  await page.getByRole('menuitem', { name: '結束試用' }).click();
  await expect(page).toHaveURL(/\/login/);
});
