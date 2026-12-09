import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'forge-e2e-123';

/** Register a brand-new offline account through the real auth UI. */
export async function register(page: Page): Promise<string> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 10_000)}`;
  const username = `e2e${stamp}`;

  await page.goto('/login');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByPlaceholder('Alex Rivera').fill('E2E Lifter');
  await page.getByPlaceholder('alexr').fill(username);
  await page.getByPlaceholder('you@example.com').fill(`${username}@example.com`);
  await page.locator('input[autocomplete="new-password"]').nth(0).fill(PASSWORD);
  await page.locator('input[autocomplete="new-password"]').nth(1).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  // The login code is shown exactly once before the app opens.
  await expect(page.getByText('Your login code')).toBeVisible();
  await page.getByRole('button', { name: /enter FORGE/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return username;
}
