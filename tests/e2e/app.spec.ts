import { expect, test } from '@playwright/test';

test('renders the editor layout', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Floors' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Floors' }).getByRole('button', { name: '1F' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Objects/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: /Notes/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Properties' })).toBeVisible();
  // One <canvas> per Konva layer (grid + world).
  await expect(page.getByTestId('map-canvas').locator('canvas').first()).toBeVisible();
});

test('switches language to Japanese and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('ja');

  await expect(page.getByRole('heading', { name: '階層' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');

  await page.reload();
  await expect(page.getByRole('heading', { name: '階層' })).toBeVisible();
});

test('tool buttons and grid toggle reflect their state', async ({ page }) => {
  await page.goto('/');

  const pan = page.getByRole('button', { name: 'Pan (H)' });
  await pan.click();
  await expect(pan).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Select (V)' })).toHaveAttribute('aria-pressed', 'false');

  const grid = page.getByRole('button', { name: 'Show grid' });
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'false');
});

test('keyboard shortcuts switch tools', async ({ page }) => {
  await page.goto('/');
  const pan = page.getByRole('button', { name: 'Pan (H)' });
  // Retry: the global key listener is attached right after the first render.
  await expect(async () => {
    await page.keyboard.press('h');
    await expect(pan).toHaveAttribute('aria-pressed', 'true', { timeout: 250 });
  }).toPass();
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Rectangle (R)' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('v');
  await expect(page.getByRole('button', { name: 'Select (V)' })).toHaveAttribute('aria-pressed', 'true');
});

test('undo and redo are disabled until there is something to undo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Redo (Ctrl+Shift+Z)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save (Ctrl+S)' })).toBeEnabled();
});

for (const width of [800, 1024]) {
  test(`toolbar controls do not overlap at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    const header = page.getByRole('banner');
    const boxes = await header
      .locator('button, input, select')
      .evaluateAll((elements) =>
        elements
          .filter((e) => e.getClientRects().length > 0 && !e.closest('dialog'))
          .map((e) => {
            const r = e.getBoundingClientRect();
            return { name: e.getAttribute('aria-label') ?? e.textContent ?? '', left: r.left, right: r.right, width: r.width };
          }),
      );
    expect(boxes.length).toBeGreaterThan(15);
    const headerBox = await header.boundingBox();
    for (const [i, box] of boxes.entries()) {
      expect(box.width, `${box.name} keeps its size`).toBeGreaterThanOrEqual(24);
      expect(box.right, `${box.name} is inside the toolbar`).toBeLessThanOrEqual(headerBox!.x + headerBox!.width + 0.5);
      const next = boxes[i + 1];
      if (next) expect(next.left, `${next.name} starts after ${box.name}`).toBeGreaterThanOrEqual(box.right - 0.5);
    }
  });
}
