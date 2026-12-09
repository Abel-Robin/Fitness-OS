import { expect, test, type Page } from '@playwright/test';
import { register } from './helpers';

const BASE_URL = 'http://127.0.0.1:5173';

interface Store {
  profiles: string[];
  exercises: string[];
  routines: { id: string; userId: string; name: string; exerciseIds: string[] }[];
  xpTotal: number;
  profileXp: number;
}

function readStore(page: Page): Promise<Store | null> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('forge.db.v1');
    if (!raw) return null;
    const doc = JSON.parse(raw) as {
      data: {
        profiles: { id: string; xp: number }[];
        exercises: { id: string }[];
        routines: {
          id: string;
          userId: string;
          name: string;
          exercises: { exerciseId: string }[];
        }[];
        xp: { userId: string; amount: number }[];
      };
    };
    const owner = doc.data.profiles[0]?.id;
    return {
      profiles: doc.data.profiles.map((p) => p.id),
      exercises: doc.data.exercises.map((e) => e.id),
      routines: doc.data.routines.map((r) => ({
        id: r.id,
        userId: r.userId,
        name: r.name,
        exerciseIds: r.exercises.map((e) => e.exerciseId),
      })),
      xpTotal: doc.data.xp.filter((t) => t.userId === owner).reduce((a, t) => a + t.amount, 0),
      profileXp: doc.data.profiles[0]?.xp ?? 0,
    };
  });
}

test('a code from another profile becomes usable data in the new account', async ({ browser }) => {
  // First profile: the account that owns the data.
  const first = await browser.newContext({ baseURL: BASE_URL });
  const pageA = await first.newPage();
  await register(pageA);
  await pageA.goto('/routines');
  await pageA.getByRole('button', { name: 'Generate' }).click();
  const generator = pageA.getByRole('dialog', { name: 'Generate a weekly split' });
  await generator.getByRole('button', { name: 'Generate', exact: true }).click();
  await generator.getByRole('button', { name: 'Save as routines' }).click();
  await pageA.keyboard.press('Escape');

  const source = await readStore(pageA);
  expect(source!.routines.length).toBeGreaterThan(0);
  const sourceRoutineIds = source!.routines.map((r) => r.id).sort();

  await pageA.goto('/settings?tab=danger');
  await pageA.getByRole('button', { name: 'Create transfer code' }).click();
  const codeBox = pageA.getByLabel('Transfer code', { exact: true });
  await expect(codeBox).toBeVisible();
  const code = await codeBox.inputValue();
  expect(code.length).toBeLessThanOrEqual(4300);
  await first.close();

  // Second profile: a different browser context with its own empty storage.
  const second = await browser.newContext({ baseURL: BASE_URL });
  const pageB = await second.newPage();
  await register(pageB);
  const before = await readStore(pageB);
  expect(before?.profiles).toHaveLength(1);
  expect(before?.exercises).toHaveLength(69);
  const accountId = before!.profiles[0];
  expect(before!.profiles).not.toContain(source!.profiles[0]);

  await pageB.goto('/settings?tab=danger');
  await pageB.getByPlaceholder('Paste a FORGE transfer code').fill(code);
  await pageB.getByRole('button', { name: 'Import code' }).click();
  const confirm = pageB.getByRole('group', { name: 'Confirm import' });
  await expect(confirm).toBeVisible();
  // The panel states what will be added, and nothing is applied before it.
  await expect(confirm).toContainText(`Routines (${source!.routines.length})`);
  // The user can read the names before accepting.
  await expect(confirm).toContainText('Three-day push / pull / legs · Push');
  expect(await readStore(pageB)).toEqual(before);

  await confirm.getByRole('button', { name: 'Add to my account' }).click();
  await expect(pageB.getByText('Transfer added to your account')).toBeVisible();

  const after = await readStore(pageB);
  // The imported records now belong to the account that imported them, so the
  // user can actually reach them. No second, unreachable profile is left behind.
  expect(after?.profiles).toEqual([accountId]);
  expect(after!.routines).toHaveLength(before!.routines.length + source!.routines.length);
  const imported = after!.routines.filter((r) => !before!.routines.some((b) => b.id === r.id));
  expect(imported.map((r) => r.id).sort()).toEqual(sourceRoutineIds);
  expect(imported.every((r) => r.userId === accountId)).toBe(true);

  // The library is re-seeded once, and every imported set points at a real exercise.
  expect(after?.exercises).toHaveLength(69);
  const library = new Set(after!.exercises);
  const missing = imported.flatMap((r) => r.exerciseIds).filter((id) => !library.has(id));
  expect(missing).toEqual([]);

  // The cached XP total matches the ledger after the merge.
  expect(after!.profileXp).toBe(after!.xpTotal);

  // The imported routines are visible on the routines page, not hidden under a
  // profile nobody can sign in to.
  await pageB.goto('/routines');
  await expect(pageB.getByText('Three-day push / pull / legs · Push').first()).toBeVisible();

  await pageB.reload();
  await expect(pageB.locator('h1').first()).toBeVisible();
  expect(await readStore(pageB)).toEqual(after);
  await second.close();
});
