import { expect, test, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { register } from './helpers';

const MAX_CHARS = 4300;

async function readCode(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Create transfer code' }).click();
  const box = page.getByLabel('Transfer code', { exact: true });
  await expect(box).toBeVisible();
  return box.inputValue();
}

async function decodeQr(page: Page): Promise<string | null> {
  await page.getByRole('button', { name: 'Show QR' }).click();
  await expect(page.getByRole('img', { name: 'Transfer code QR' })).toBeVisible();
  // `toCanvas` draws asynchronously: wait until the canvas leaves its default
  // 300 px width, otherwise the pixels can be read half-drawn.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (document.querySelector('canvas[aria-label="Transfer code QR"]') as HTMLCanvasElement)
              ?.width ?? 0,
        ),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(300);
  const image = await page.evaluate(() => {
    const canvas = document.querySelector(
      'canvas[aria-label="Transfer code QR"]',
    ) as HTMLCanvasElement | null;
    if (!canvas) return null;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: pixels.width, height: pixels.height, data: Array.from(pixels.data) };
  });
  if (!image) return null;
  const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
  return decoded?.data ?? null;
}

async function generateSplit(page: Page) {
  await page.goto('/routines');
  await page.getByRole('button', { name: 'Generate' }).click();
  const generator = page.getByRole('dialog', { name: 'Generate a weekly split' });
  await generator.getByRole('button', { name: 'Generate', exact: true }).click();
  await generator.getByRole('button', { name: 'Save as routines' }).click();
  await page.keyboard.press('Escape');
}

test('a code just under the limit still decodes', async ({ page }) => {
  await register(page);
  await generateSplit(page);
  // Settle on the page first: anything the UI writes on mount would otherwise
  // change the size between the search and the click.
  await page.goto('/settings?tab=danger');
  await page.getByText('Offline transfer code').waitFor();

  // Grow the account until the code sits just below the limit. The search uses
  // the same encoder the UI uses, so the limit is tested as shipped.
  const setup = await page.evaluate(async () => {
    const store = await import('/src/lib/store.ts');
    const transfer = await import('/src/lib/transfer.ts');
    const userId = store.db().profiles[0].id;
    const makeWorkout = (i: number) => ({
      id: `w_test_${i}`,
      userId,
      name: `Session ${i}`,
      status: 'completed',
      startedAt: new Date(1767225600000 + i * 86400000).toISOString(),
      endedAt: new Date(1767229200000 + i * 86400000).toISOString(),
      pausedAt: null,
      pausedMs: 0,
      notes: '',
      routineId: null,
      scheduleId: null,
      exercises: [
        {
          id: `we_${i}`,
          exerciseId: 'ex_barbell_bench_press',
          name: 'Barbell Bench Press',
          muscleGroup: 'Chest',
          order: 0,
          notes: '',
          sets: [{ id: `s_${i}`, weight: 100, reps: 5, completed: true, type: 'normal' }],
        },
      ],
      summary: null,
      tags: [],
      createdAt: new Date(1767225600000 + i * 86400000).toISOString(),
    });
    const withCount = (k: number) => {
      const copy = JSON.parse(JSON.stringify(store.db())) as { workouts: unknown[] };
      for (let i = 0; i < k; i++) copy.workouts.push(makeWorkout(i));
      return copy;
    };
    let low = 0;
    let high = 80;
    let best = -1;
    let chars = 0;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const result = await transfer.encodeTransferCode(withCount(mid));
      if (result.fallback) {
        high = mid - 1;
      } else {
        best = mid;
        chars = result.chars;
        low = mid + 1;
      }
    }
    if (best > 0) {
      store.write((d) => {
        for (let i = 0; i < best; i++) d.workouts.push(makeWorkout(i));
      });
    }
    // The live document can grow while the page re-renders, so trim back to the
    // largest code that the UI will actually accept.
    let liveChars = chars;
    for (let guard = 0; guard < 200; guard++) {
      const live = await transfer.encodeTransferCode(store.db());
      if (!live.fallback) {
        liveChars = live.chars;
        break;
      }
      store.write((d) => {
        const index = d.workouts.findIndex((w) => w.id.startsWith('w_test_'));
        if (index >= 0) d.workouts.splice(index, 1);
      });
    }
    return { added: best, chars: liveChars };
  });

  expect(setup.added).toBeGreaterThan(0);
  // Near the limit, not merely a small code.
  expect(setup.chars).toBeGreaterThan(MAX_CHARS - 200);
  expect(setup.chars).toBeLessThanOrEqual(MAX_CHARS);

  const code = await readCode(page);
  expect(code.length).toBeLessThanOrEqual(MAX_CHARS);
  // Close to the limit, so the boundary itself is what gets decoded.
  expect(code.length).toBeGreaterThan(MAX_CHARS - 400);
  expect(await decodeQr(page)).toBe(code);
});
