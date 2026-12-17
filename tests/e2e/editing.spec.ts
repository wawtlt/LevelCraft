import { expect, test, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function toScreen(page: Page, x: number, y: number, dy = 0) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  return { x: box.x + 48 + x * 32, y: box.y + 48 + y * 32 + dy };
}

async function clickAt(page: Page, x: number, y: number, modifiers: Array<'Shift'> = []) {
  const p = await toScreen(page, x, y);
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.click(p.x, p.y);
  for (const key of modifiers) await page.keyboard.up(key);
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

async function dragWorld(page: Page, x1: number, y1: number, x2: number, y2: number) {
  await drag(page, await toScreen(page, x1, y1), await toScreen(page, x2, y2));
}

const field = (page: Page, name: string) => page.getByTestId(`prop-${name}`);
const objectList = (page: Page) => page.getByTestId('object-list').getByRole('button');

async function expectRect(page: Page, values: Partial<Record<'x' | 'y' | 'width' | 'height' | 'rotation', string>>) {
  for (const [key, value] of Object.entries(values)) await expect(field(page, key)).toHaveValue(value);
}

/** Draws rectangles with the rectangle tool, then switches to the select tool. */
async function drawRects(page: Page, rects: Array<[number, number, number, number]>) {
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  for (const [x1, y1, x2, y2] of rects) await dragWorld(page, x1, y1, x2, y2);
  await page.getByRole('button', { name: 'Select (V)' }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('click selects an object and shows its properties', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await expect(page.getByText('Nothing selected')).toBeVisible();
  await clickAt(page, 3, 2.5);
  await expect(field(page, 'name')).toHaveValue('Rectangle 1');
  await expectRect(page, { x: '3', y: '2.5', width: '4', height: '3', rotation: '0' });
  await expect(objectList(page)).toHaveAttribute('aria-pressed', 'true');

  // Clicking empty space clears the selection.
  await clickAt(page, 12, 9);
  await expect(page.getByText('Nothing selected')).toBeVisible();
});

test('drag moves with snapping, Alt moves freely, and both can be undone', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await dragWorld(page, 3, 2.5, 5.3, 4.4);
  await expectRect(page, { x: '5', y: '4.5' }); // top-left snapped from (1, 1) to (3, 3)

  await page.keyboard.down('Alt');
  await dragWorld(page, 5, 4.5, 5.25, 4.75);
  await page.keyboard.up('Alt');
  await expectRect(page, { x: '5.25', y: '4.75' });

  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expectRect(page, { x: '5', y: '4.5' });
  await page.keyboard.press('Control+z');
  await expectRect(page, { x: '3', y: '2.5' });
  await page.keyboard.press('Control+Shift+z');
  await expectRect(page, { x: '5', y: '4.5' });
  await page.getByRole('button', { name: 'Redo (Ctrl+Shift+Z)' }).click();
  await expectRect(page, { x: '5.25', y: '4.75' });
  await expect(page.getByRole('button', { name: 'Redo (Ctrl+Shift+Z)' })).toBeDisabled();
});

test('resize with a corner handle keeps the opposite corner', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await clickAt(page, 3, 2.5);
  await dragWorld(page, 5, 4, 7.2, 6.1); // bottom-right handle
  await expectRect(page, { x: '4', y: '3.5', width: '6', height: '5' });
});

test('rotate with the rotation handle snaps to 15° steps', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await clickAt(page, 3, 2.5);
  // Rotation handle: 22 px above the top-center handle.
  await drag(page, await toScreen(page, 3, 1, -22), await toScreen(page, 9, 2.7));
  await expectRect(page, { rotation: '90' });
});

test('Escape cancels a drag in progress', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  const from = await toScreen(page, 3, 2.5);
  const to = await toScreen(page, 8, 8);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expectRect(page, { x: '3', y: '2.5' });
  await expect(page.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeEnabled(); // the drawing itself
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('object-list')).toHaveCount(0);
});

test('properties panel edits values and rejects invalid ones', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await clickAt(page, 3, 2.5);

  await field(page, 'x').fill('2.125');
  await field(page, 'x').press('Enter');
  await field(page, 'width').fill('0');
  await field(page, 'width').press('Enter');
  await field(page, 'rotation').fill('-90');
  await field(page, 'rotation').press('Tab');
  await field(page, 'name').fill('Lobby');
  await field(page, 'name').press('Enter');

  await expectRect(page, { x: '2.125', width: '4', rotation: '270' });
  await expect(objectList(page)).toHaveAccessibleName('Lobby');

  await field(page, 'y').fill('7');
  await field(page, 'y').press('Escape');
  await expectRect(page, { y: '2.5' });
});

test('Shift+click and box selection select several items; Delete removes them', async ({ page }) => {
  await drawRects(page, [
    [1, 1, 3, 3],
    [5, 1, 7, 3],
    [9, 1, 11, 3],
  ]);
  await clickAt(page, 2, 2);
  await clickAt(page, 6, 2, ['Shift']);
  await expect(page.getByText('2 items selected')).toBeVisible();
  await clickAt(page, 6, 2, ['Shift']); // toggles it off again
  await expect(field(page, 'name')).toHaveValue('Rectangle 1');

  // Box from empty space touching the second and third rectangles.
  await dragWorld(page, 6.5, 0.5, 13, 4);
  await expect(page.getByText('2 items selected')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(objectList(page)).toHaveText([/Rectangle 1/]);

  await page.keyboard.press('Control+z');
  await expect(objectList(page)).toHaveCount(3);
  await page.keyboard.press('Control+a');
  await expect(page.getByText('3 items selected')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Nothing selected')).toBeVisible();
});

test('arrow keys nudge the selection by one grid cell (Shift: five)', async ({ page }) => {
  await drawRects(page, [[1, 1, 5, 4]]);
  await clickAt(page, 3, 2.5);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await expectRect(page, { x: '4', y: '7.5' });
});

test('connection points can be selected, moved and edited', async ({ page }) => {
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await page.getByRole('list', { name: 'Floors' }).getByRole('button', { name: '1F', exact: true }).click();
  await page.getByRole('button', { name: 'Connection (C)' }).click();
  await page.getByTestId('connection-toolbar').getByRole('button', { name: 'Elevator' }).click();
  await clickAt(page, 2, 2);
  await page.getByTestId('connection-step').getByRole('button', { name: '2F', exact: true }).click();
  await clickAt(page, 2, 2);
  await page.getByTestId('connection-step').getByRole('button', { name: '3F', exact: true }).click();
  await clickAt(page, 2, 2); // every floor is used: the elevator is finished automatically

  // After finishing, the stop on the starting floor is selected.
  await expect(page.getByTestId('prop-route')).toHaveText('1F ↔ 2F ↔ 3F');
  await page.getByRole('button', { name: 'Select (V)' }).click();
  await dragWorld(page, 2, 2, 4, 3);
  await expectRect(page, { x: '4', y: '3' });

  await field(page, 'name').fill('Main lift');
  await field(page, 'name').press('Enter');
  await expect(page.getByTestId('connection-list').getByRole('button', { name: 'Main lift' })).toBeVisible();

  await page.getByRole('button', { name: 'Remove this floor from the elevator' }).click();
  await expect(page.getByTestId('connection-route')).toHaveText(['2F ↔ 3F']);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('connection-route')).toHaveText(['1F ↔ 2F ↔ 3F']);
});

test('floor operations can be undone', async ({ page }) => {
  await page.getByRole('button', { name: 'Basement', exact: true }).click();
  const floors = page.getByRole('list', { name: 'Floors' }).getByRole('button', { name: /^B?1F$/ });
  await expect(floors).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(floors).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(floors).toHaveCount(2);
});
