import { expect, test } from '@playwright/test';
import { PASSWORD, register } from './helpers';

async function endSession(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    const auth = await import('/src/lib/auth.ts');
    auth.signOut();
  });
  await page.goto('/login');
  await expect(page.getByPlaceholder('you@example.com or ironpanda')).toBeVisible();
}

async function signIn(page: import('@playwright/test').Page, identifier: string, password: string) {
  await page.getByPlaceholder('you@example.com or ironpanda').fill(identifier);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a password copied with spaces at its ends still signs in', async ({ page }) => {
  const username = await register(page);
  await endSession(page);
  // Autofill can add a space at the start or end.
  await signIn(page, username, ` ${PASSWORD} `);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('a registered account signs in with its username or its email', async ({ page }) => {
  const username = await register(page);
  const email = await page.evaluate(async () => {
    const store = await import('/src/lib/store.ts');
    return store.db().credentials[0]?.emailLower ?? '';
  });
  expect(email).toContain('@');

  // The handle the app showed at signup works with the password.
  await endSession(page);
  await signIn(page, username, PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);

  // A leading @ is ignored.
  await endSession(page);
  await signIn(page, `@${username}`, PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);

  // The email still works.
  await endSession(page);
  await signIn(page, email, PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);

  // A wrong password is still refused, with a clear reason.
  await endSession(page);
  await signIn(page, username, 'not-the-password1');
  await expect(page.getByText('Email, username or password is incorrect.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
