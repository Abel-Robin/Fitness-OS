import { expect, test } from '@playwright/test';
import { register } from './helpers';

test('generates a split, saves it as routines and builds a training block', async ({ page }) => {
  await register(page);

  await page.goto('/routines');
  await page.getByRole('button', { name: 'Generate' }).click();

  const generator = page.getByRole('dialog', { name: 'Generate a weekly split' });
  await expect(generator).toBeVisible();
  await generator.getByLabel('Days per week').selectOption('3');
  await generator.getByRole('button', { name: 'Generate', exact: true }).click();

  // The three-day template is deterministic, so the split name is known ahead.
  const split = 'Three-day push / pull / legs';
  await expect(generator.getByRole('heading', { name: split })).toBeVisible();
  await generator.getByRole('button', { name: 'Save as routines' }).click();
  await expect(generator.getByRole('button', { name: 'Start day 1' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(generator).toBeHidden();

  // The generated days are stored as normal routines.
  for (const day of ['Push', 'Pull', 'Legs']) {
    await expect(page.getByText(`${split} · ${day}`).first()).toBeVisible();
  }

  // Build a block from the first generated routine.
  await page.goto('/programs');
  await page.getByRole('button', { name: 'New block' }).click();

  const block = page.getByRole('dialog', { name: 'New training block' });
  await block.getByLabel('Routine').selectOption({ index: 1 });
  await block.getByRole('button', { name: 'Create block' }).click();

  await expect(page.getByRole('heading', { name: 'Strength block' })).toBeVisible();
  await expect(page.getByText('4 weeks')).toBeVisible();
  await expect(page.getByText(/0\/12 sessions completed/)).toBeVisible();
  await expect(page.getByText('60% (deload)')).toBeVisible();

  // The block is persisted in the local database, not only in component state.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Strength block' })).toBeVisible();
  await expect(page.getByText(/0\/12 sessions completed/)).toBeVisible();
});
