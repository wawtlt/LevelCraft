import { expect, test, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function clickAt(page: Page, x: number, y: number) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  await page.mouse.click(box.x + 48 + x * 32, box.y + 48 + y * 32);
}

const floorButton = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Floors' }).getByRole('button', { name, exact: true });

const toolbar = (page: Page) => page.getByTestId('connection-toolbar');
const step = (page: Page) => page.getByTestId('connection-step');
const routes = (page: Page) => page.getByTestId('connection-route');

async function chooseKind(page: Page, kind: string) {
  await toolbar(page).getByRole('button', { name: kind }).click();
}

async function chooseFloor(page: Page, name: string) {
  await step(page).getByRole('button', { name, exact: true }).click();
}

/** Builds B1F, 1F, 2F, 3F and leaves 1F active with the connection tool selected. */
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Basement', exact: true }).click();
  await floorButton(page, '1F').click();
  await page.getByRole('button', { name: 'Connection (C)' }).click();
});

test('stairs: click on one floor, choose the floor, click on the other', async ({ page }) => {
  await chooseKind(page, 'Stairs');
  await expect(step(page)).toContainText('Click the start point on 1F');
  await clickAt(page, 2, 2);

  await expect(step(page)).toContainText('Choose the destination floor');
  // Stairs cannot stay on the same floor.
  await expect(step(page).getByRole('button', { name: '1F', exact: true })).toHaveCount(0);
  await chooseFloor(page, '2F');
  await expect(page.getByTestId('active-floor')).toHaveText('Floor: 2F');
  await expect(step(page)).toContainText('Click the end point on 2F');
  await clickAt(page, 5, 3);

  await expect(routes(page)).toHaveText(['1F ↔ 2F']);
  await expect(page.getByTestId('connection-list').getByRole('button', { name: 'Stairs 1' })).toBeVisible();
  // Back on the floor where the operation started.
  await expect(page.getByTestId('active-floor')).toHaveText('Floor: 1F');
});

test('elevator: one connection with several floors, extendable later', async ({ page }) => {
  await chooseKind(page, 'Elevator');
  await clickAt(page, 3, 3);
  await chooseFloor(page, 'B1F');
  await clickAt(page, 3, 3);
  await expect(step(page)).toContainText('Add another floor, or finish');
  await chooseFloor(page, '3F');
  await clickAt(page, 3, 3);
  await step(page).getByRole('button', { name: 'Done' }).click();
  await expect(routes(page)).toHaveText(['1F ↔ B1F ↔ 3F']);

  await page.getByRole('button', { name: 'Add a floor to this elevator' }).click();
  await chooseFloor(page, '2F');
  await clickAt(page, 3, 3);
  await expect(routes(page)).toHaveText(['1F ↔ B1F ↔ 3F ↔ 2F']);
  // Every floor is used now, so the elevator cannot be extended further.
  await expect(page.getByRole('button', { name: 'Add a floor to this elevator' })).toHaveCount(0);
});

test('drop: one-way and only to lower floors', async ({ page }) => {
  await floorButton(page, '2F').click();
  await chooseKind(page, 'Drop');
  await clickAt(page, 1, 1);
  await expect(step(page).getByRole('button')).toHaveText(['1F', 'B1F', 'Cancel']);
  await chooseFloor(page, 'B1F');
  await clickAt(page, 1, 1);
  await expect(routes(page)).toHaveText(['2F → B1F']);
});

test('drop is impossible from the lowest floor', async ({ page }) => {
  await floorButton(page, 'B1F').click();
  await chooseKind(page, 'Drop');
  await expect(step(page)).toContainText('No floor to connect to');
});

test('warp: same floor allowed and optional one-way', async ({ page }) => {
  await chooseKind(page, 'Warp');
  await toolbar(page).getByRole('checkbox', { name: 'One-way' }).check();
  await clickAt(page, 1, 1);
  await chooseFloor(page, '1F');
  await clickAt(page, 8, 6);
  await expect(routes(page)).toHaveText(['1F → 1F']);
});

test('Escape cancels an unfinished connection', async ({ page }) => {
  await chooseKind(page, 'Ladder');
  await clickAt(page, 1, 1);
  await chooseFloor(page, '2F');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('connection-list')).toHaveCount(0);
  await expect(page.getByTestId('active-floor')).toHaveText('Floor: 1F');
  await expect(step(page)).toContainText('Click the start point on 1F');
});

test('deleting a floor detaches its connection stops', async ({ page }) => {
  await chooseKind(page, 'Ramp');
  await clickAt(page, 1, 1);
  await chooseFloor(page, '2F');
  await clickAt(page, 1, 1);
  await expect(routes(page)).toHaveText(['1F ↔ 2F']);

  await floorButton(page, '2F').click();
  await page.getByRole('button', { name: 'Delete floor' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete floor' });
  await expect(dialog).toContainText('1 connection stop(s)');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  // A ramp with only one end left no longer connects anything, so it is removed.
  await expect(page.getByTestId('connection-list')).toHaveCount(0);
});

test('connections can be deleted from the panel', async ({ page }) => {
  await chooseKind(page, 'Stairs');
  await clickAt(page, 1, 1);
  await chooseFloor(page, '2F');
  await clickAt(page, 1, 1);

  await page.getByTestId('connection-list').getByRole('button', { name: 'Delete connection' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('connection-list')).toHaveCount(0);
});
