import { expect, test } from '@playwright/test';
import { register } from './helpers';

test('signed-out visitors are sent to the login page', async ({ page }) => {
  await page.goto('/history');
  await expect(page).toHaveURL(/\/login$/);
});

test('a new account reaches the dashboard and survives a reload', async ({ page }) => {
  await register(page);
  await expect(page.locator('h1')).toBeVisible();

  // The stored document is the versioned envelope, and the session is re-read
  // from localStorage on reload rather than from memory.
  const envelope = await page.evaluate(() => {
    const raw = localStorage.getItem('forge.db.v1');
    return raw ? (JSON.parse(raw) as { schemaVersion?: number }) : null;
  });
  expect(envelope?.schemaVersion).toBe(3);

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);
  // The dashboard renders only after the session is restored from storage.
  await expect(page.locator('h1').first()).toBeVisible();
});

test('the lazy /records and /programs routes render for a signed-in user', async ({ page }) => {
  await register(page);

  await page.goto('/records');
  await expect(page).toHaveURL(/\/records$/);
  await expect(page.locator('h1')).toBeVisible();

  await page.goto('/programs');
  await expect(page).toHaveURL(/\/programs$/);
  await expect(page.locator('h1')).toBeVisible();
});
