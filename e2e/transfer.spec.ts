import { expect, test, type Page } from '@playwright/test';
import { register } from './helpers';

function readStore(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('forge.db.v1');
    if (!raw) return null;
    const doc = JSON.parse(raw) as {
      data: { routines: { id: string }[]; exercises: { id: string }[] };
    };
    return {
      routines: doc.data.routines.map((r) => r.id).sort(),
      exercises: doc.data.exercises.length,
    };
  });
}

test('a seeded account gets a usable code, shows its QR and imports it back', async ({ page }) => {
  await register(page);
  const before = await readStore(page);
  expect(before?.routines.length).toBeGreaterThan(0);

  await page.goto('/settings?tab=danger');
  await page.getByRole('button', { name: 'Create transfer code' }).click();

  // The shared library no longer bloats the code, so a real account fits.
  await expect(page.getByText(/over the 4300-character limit/)).toHaveCount(0);
  const codeBox = page.getByLabel('Transfer code', { exact: true });
  await expect(codeBox).toBeVisible();
  const code = await codeBox.inputValue();
  expect(code.length).toBeGreaterThan(20);
  expect(code.length).toBeLessThanOrEqual(4300);

  // The lazy qrcode chunk renders the code as an image.
  await page.getByRole('button', { name: 'Show QR' }).click();
  await expect(page.getByRole('img', { name: 'Transfer code QR' })).toBeVisible();

  // Import the same code back through the UI: decode, confirm, then merge.
  await page.getByPlaceholder('Paste a FORGE transfer code').fill(code);
  await page.getByRole('button', { name: 'Import code' }).click();
  const confirm = page.getByRole('group', { name: 'Confirm import' });
  await expect(confirm).toBeVisible();
  // Nothing changes until the user confirms.
  await expect(confirm).toContainText('No new records');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  expect(await readStore(page)).toEqual(before);

  await page.getByRole('button', { name: 'Import code' }).click();
  await page
    .getByRole('group', { name: 'Confirm import' })
    .getByRole('button', { name: 'Add to my account' })
    .click();
  await expect(page.getByText('Transfer added to your account')).toBeVisible();

  const after = await readStore(page);
  expect(after?.routines).toEqual(before?.routines);
  // The code omits the movement library, so the import must not remove it.
  expect(after?.exercises).toBe(69);

  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  expect(await readStore(page)).toEqual(after);
});
