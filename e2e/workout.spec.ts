import { expect, test } from '@playwright/test';
import { register } from './helpers';

test('logging a set and finishing a session writes history and a record', async ({ page }) => {
  await register(page);

  await page.getByRole('button', { name: 'Quick start' }).click();
  await expect(page).toHaveURL(/\/workout$/);

  await page.getByRole('button', { name: 'Add exercise' }).first().click();
  await page.getByPlaceholder('Bench press, squat, dumbbell…').fill('barbell bench press');
  await page
    .getByRole('button', { name: /Barbell Bench Press/i })
    .first()
    .click();

  await page
    .getByLabel(/set 1 weight$/i)
    .first()
    .fill('100');
  await page
    .getByLabel(/set 1 reps$/i)
    .first()
    .fill('5');
  await page.getByLabel('Complete set').first().click();

  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Finish & save' }).click();
  await expect(page.getByText('Session complete')).toBeVisible();

  await page.getByRole('button', { name: 'View session' }).click();
  await expect(page).toHaveURL(/\/history\/.+/);

  // The finished session is persisted, not just shown from in-memory state.
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  await page.goto('/records');
  await expect(page.getByText('Barbell Bench Press').first()).toBeVisible();
});
