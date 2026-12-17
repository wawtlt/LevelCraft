import { expect, test, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
const ORIGIN = 48;
const UNIT = 32;

async function canvasBox(page: Page) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  return box;
}

/** Screen position of a world coordinate at the default viewport. */
async function at(page: Page, x: number, y: number) {
  const box = await canvasBox(page);
  return { x: box.x + ORIGIN + x * UNIT, y: box.y + ORIGIN + y * UNIT };
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
  await page.mouse.move(to.x, to.y);
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  const rectTool = page.getByRole('button', { name: 'Rectangle (R)' });
  await rectTool.click();
  await expect(rectTool).toHaveAttribute('aria-pressed', 'true');
});

test('drawing with snap places a grid-aligned rectangle', async ({ page }) => {
  await drag(page, await at(page, 1.2, 0.9), await at(page, 3.8, 3.1));
  const list = page.getByTestId('object-list');
  await expect(list.getByText('Rectangle 1')).toBeVisible();
  await expect(list.getByText('3 × 2')).toBeVisible();
});

test('drawing without snap keeps fractional sizes', async ({ page }) => {
  await page.getByRole('button', { name: 'Snap to grid' }).click();
  await expect(page.getByTestId('canvas-status')).toContainText('Snap off');
  await drag(page, await at(page, 0.5, 0.5), await at(page, 1.75, 1.25));
  await expect(page.getByTestId('object-list').getByText('1.25 × 0.75')).toBeVisible();
});

test('holding Alt disables snapping temporarily', async ({ page }) => {
  await page.keyboard.down('Alt');
  await drag(page, await at(page, 0.5, 0.5), await at(page, 1.75, 1.25));
  await page.keyboard.up('Alt');
  await expect(page.getByTestId('object-list').getByText('1.25 × 0.75')).toBeVisible();
});

test('a click places one grid cell', async ({ page }) => {
  const p = await at(page, 2.4, 2.6);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('object-list').getByText('1 × 1')).toBeVisible();
});

test('status bar shows the pointer position in map units', async ({ page }) => {
  const p = await at(page, 2.5, 1);
  await page.mouse.move(p.x, p.y);
  await expect(page.getByTestId('pointer-position')).toHaveText(/X 2\.5\s+Y 1$/);
});

test('zoom buttons, wheel zoom and reset', async ({ page }) => {
  const level = page.getByTestId('zoom-level');
  await expect(level).toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(level).toHaveText('125%');
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(level).toHaveText('100%');

  const p = await at(page, 3, 3);
  await page.mouse.move(p.x, p.y);
  await page.mouse.wheel(0, -100);
  await expect(level).not.toHaveText('100%');
  // The point under the pointer stays fixed while zooming.
  await expect(page.getByTestId('pointer-position')).toHaveText(/X 3\s+Y 3$/);

  await level.click();
  await expect(level).toHaveText('100%');
});

test('panning with the pan tool and with Space', async ({ page }) => {
  await page.keyboard.press('h');
  const p = await at(page, 2, 2);
  await drag(page, p, { x: p.x + 64, y: p.y + 32 });
  // The world point (2, 2) moved with the drag, so the pointer is now over (0, 1).
  await page.mouse.move(p.x, p.y);
  await expect(page.getByTestId('pointer-position')).toHaveText(/X 0\s+Y 1$/);

  await page.keyboard.press('r');
  await page.keyboard.down('Space');
  await drag(page, p, { x: p.x - 64, y: p.y - 32 });
  await page.keyboard.up('Space');
  await page.mouse.move(p.x, p.y);
  await expect(page.getByTestId('pointer-position')).toHaveText(/X 2\s+Y 2$/);
  // Space-drag must not place anything with the rectangle tool.
  await expect(page.getByTestId('object-list')).toHaveCount(0);
});
