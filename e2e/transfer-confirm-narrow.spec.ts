import { expect, test, type Browser } from '@playwright/test';
import { register } from './helpers';

const BASE_URL = 'http://127.0.0.1:5173';
const WIDTHS = [320, 390];

/** Build one code with seven routines and seven named workouts. */
async function buildSourceCode(browser: Browser): Promise<string> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const page = await context.newPage();
  await register(page);
  await page.goto('/routines');
  await page.getByRole('button', { name: 'Generate' }).click();
  const generator = page.getByRole('dialog', { name: 'Generate a weekly split' });
  await generator.getByRole('button', { name: 'Generate', exact: true }).click();
  await generator.getByRole('button', { name: 'Save as routines' }).click();
  await page.keyboard.press('Escape');

  // One extra routine and seven short workouts, so both lists pass six names.
  await page.evaluate(() => {
    const raw = localStorage.getItem('forge.db.v1')!;
    const doc = JSON.parse(raw);
    const owner = doc.data.profiles[0].id;
    const now = new Date().toISOString();
    doc.data.routines.push({
      id: 'e2e_extra_routine',
      userId: owner,
      name: 'Extra mobility day',
      description: '',
      color: '#a8f21c',
      exercises: [],
      createdAt: now,
      updatedAt: now,
    });
    for (let i = 0; i < 7; i += 1) {
      doc.data.workouts.push({
        id: `e2e_workout_${i}`,
        userId: owner,
        name: `Session ${i} lower body`,
        status: 'completed',
        startedAt: now,
        endedAt: now,
        pausedAt: null,
        pausedMs: 0,
        notes: '',
        routineId: null,
        scheduleId: null,
        exercises: [],
        summary: null,
        createdAt: now,
      });
    }
    localStorage.setItem('forge.db.v1', JSON.stringify(doc));
  });

  await page.goto('/settings?tab=danger');
  await page.getByRole('button', { name: 'Create transfer code' }).click();
  const box = page.getByLabel('Transfer code', { exact: true });
  await expect(box).toBeVisible();
  const code = await box.inputValue();
  await context.close();
  return code;
}

async function checkWidth(browser: Browser, width: number, code: string) {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width, height: width === 320 ? 640 : 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: width === 320 ? 2 : 3,
  });
  const page = await context.newPage();
  await register(page);
  await page.goto('/settings?tab=danger');
  await page.getByPlaceholder('Paste a FORGE transfer code').fill(code);
  await page.getByRole('button', { name: 'Import code' }).click();

  const panel = page.getByRole('group', { name: 'Confirm import' });
  await expect(panel).toBeVisible();

  const layout = await page.evaluate(() => {
    const el = document.querySelector('[aria-label="Confirm import"]') as HTMLElement;
    const rect = el.getBoundingClientRect();
    const header = document.querySelector('header');
    const buttons = Array.from(el.querySelectorAll('button')).map((button) => {
      const r = button.getBoundingClientRect();
      return {
        text: button.textContent?.trim() ?? '',
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
      };
    });
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      panelLeft: rect.left,
      panelRight: rect.right,
      panelTop: rect.top,
      headerBottom: header ? header.getBoundingClientRect().bottom : 0,
      buttons,
    };
  });

  expect(layout.viewportWidth).toBe(width);
  expect(layout.docScrollWidth).toBeLessThanOrEqual(width);
  expect(layout.panelLeft).toBeGreaterThanOrEqual(0);
  expect(layout.panelRight).toBeLessThanOrEqual(width);
  expect(layout.panelTop).toBeGreaterThanOrEqual(layout.headerBottom);

  const add = layout.buttons.find((b) => b.text === 'Add to my account');
  const cancel = layout.buttons.find((b) => b.text === 'Cancel');
  expect(add).toBeTruthy();
  expect(cancel).toBeTruthy();
  for (const button of [add!, cancel!]) {
    expect(button.left).toBeGreaterThanOrEqual(0);
    expect(button.right).toBeLessThanOrEqual(width);
    expect(button.top).toBeGreaterThanOrEqual(0);
    expect(button.bottom).toBeLessThanOrEqual(layout.viewportHeight);
  }

  const routines = panel.getByRole('group', { name: 'Routines' });
  const workouts = panel.getByRole('group', { name: 'Workouts' });
  await expect(routines).toContainText('Routines (7)');
  await expect(workouts).toContainText('Workouts (7)');

  // Seventh entry of each list sits behind its own "Show all" control.
  await expect(routines.getByText('Extra mobility day')).toHaveCount(0);
  await expect(workouts.getByText('Session 6 lower body')).toHaveCount(0);
  await routines.getByRole('button', { name: 'Show all 7' }).click();
  await expect(routines.getByText('Extra mobility day')).toBeVisible();
  await workouts.getByRole('button', { name: 'Show all 7' }).click();
  await expect(workouts.getByText('Session 6 lower body')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Show fewer' })).toHaveCount(2);

  const expanded = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(expanded.docScrollWidth).toBeLessThanOrEqual(expanded.viewportWidth);

  // A longer list must not take the buttons away.
  const confirm = panel.getByRole('button', { name: 'Add to my account' });
  await confirm.scrollIntoViewIfNeeded();
  await expect(confirm).toBeInViewport();
  await expect(panel.getByRole('button', { name: 'Cancel' })).toBeInViewport();

  await confirm.click();
  await expect(page.getByText('Transfer added to your account')).toBeVisible();
  await context.close();
}

test('the import confirmation fits a phone and expands both name lists', async ({ browser }) => {
  const code = await buildSourceCode(browser);
  expect(code.length).toBeLessThanOrEqual(4300);
  for (const width of WIDTHS) {
    await checkWidth(browser, width, code);
  }
});
