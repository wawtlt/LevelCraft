import { expect, test, type Page } from '@playwright/test';

/** Floor names from top to bottom as shown in the floor list. */
async function floorStack(page: Page): Promise<string[]> {
  return page
    .getByRole('list', { name: 'Floors' })
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') ?? ''));
}

async function addFloor(page: Page, which: 'Floor' | 'Basement' | 'Roof') {
  await page.getByRole('button', { name: which, exact: true }).click();
}

function floorButton(page: Page, name: string) {
  return page.getByRole('list', { name: 'Floors' }).getByRole('button', { name, exact: true });
}

async function drawRect(page: Page) {
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  await page.mouse.click(box.x + 48 + 32 * 2.5, box.y + 48 + 32 * 2.5);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('a new project starts with 1F only, and the last floor cannot be deleted', async ({ page }) => {
  expect(await floorStack(page)).toEqual(['1F']);
  await expect(page.getByRole('button', { name: 'Delete floor' })).toBeDisabled();
});

test('adds floors above, basements and a single roof', async ({ page }) => {
  await addFloor(page, 'Floor');
  await addFloor(page, 'Basement');
  await addFloor(page, 'Roof');
  await addFloor(page, 'Floor');
  expect(await floorStack(page)).toEqual(['RF', '3F', '2F', '1F', 'B1F']);
  await expect(page.getByRole('button', { name: 'Roof', exact: true })).toBeDisabled();
  // The newly added floor becomes the active one.
  await expect(floorButton(page, '3F')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('active-floor')).toHaveText('Floor: 3F');
});

test('objects belong to their floor', async ({ page }) => {
  await addFloor(page, 'Floor');
  await floorButton(page, '1F').click();
  await drawRect(page);
  await expect(page.getByTestId('object-list').getByRole('listitem')).toHaveCount(1);

  await floorButton(page, '2F').click();
  await expect(page.getByTestId('object-list')).toHaveCount(0);
  await floorButton(page, '1F').click();
  await expect(page.getByTestId('object-list').getByRole('listitem')).toHaveCount(1);
});

test('duplicates a floor with its objects and renumbers auto-named floors', async ({ page }) => {
  await addFloor(page, 'Floor');
  await floorButton(page, '1F').click();
  await drawRect(page);

  await page.getByRole('button', { name: 'Duplicate floor (with objects)' }).click();
  expect(await floorStack(page)).toEqual(['3F', '2F', '1F']);
  await expect(floorButton(page, '2F')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('object-list').getByRole('listitem')).toHaveCount(1);
});

test('renaming keeps the floor and its objects', async ({ page }) => {
  await addFloor(page, 'Basement');
  await floorButton(page, 'B1F').click();
  await drawRect(page);

  await floorButton(page, 'B1F').dblclick();
  const input = page.getByRole('textbox', { name: 'Floor name' });
  await input.fill('Parking');
  await input.press('Enter');

  expect(await floorStack(page)).toEqual(['1F', 'Parking']);
  await expect(page.getByTestId('object-list').getByRole('listitem')).toHaveCount(1);

  // Escape cancels a rename; an empty name is ignored.
  await floorButton(page, 'Parking').dblclick();
  await page.getByRole('textbox', { name: 'Floor name' }).fill('Nope');
  await page.getByRole('textbox', { name: 'Floor name' }).press('Escape');
  await floorButton(page, 'Parking').dblclick();
  await page.getByRole('textbox', { name: 'Floor name' }).fill('   ');
  await page.getByRole('textbox', { name: 'Floor name' }).press('Enter');
  expect(await floorStack(page)).toEqual(['1F', 'Parking']);
});

test('deleting a floor with objects asks for confirmation', async ({ page }) => {
  await addFloor(page, 'Floor');
  await drawRect(page); // on 2F (active after adding)

  await page.getByRole('button', { name: 'Delete floor' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete floor' });
  await expect(dialog).toContainText('"2F"');
  await expect(dialog).toContainText('1 object(s)');

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(await floorStack(page)).toEqual(['2F', '1F']);

  await page.getByRole('button', { name: 'Delete floor' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  expect(await floorStack(page)).toEqual(['1F']);
  await expect(floorButton(page, '1F')).toHaveAttribute('aria-current', 'true');
});

test('deleting an empty floor needs no confirmation', async ({ page }) => {
  await addFloor(page, 'Basement');
  await page.getByRole('button', { name: 'Delete floor' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await floorStack(page)).toEqual(['1F']);
});
