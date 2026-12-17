import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function screenPoint(page: Page, x: number, y: number) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  return { x: box.x + 48 + x * 32, y: box.y + 48 + y * 32 };
}

async function clickAt(page: Page, x: number, y: number) {
  const p = await screenPoint(page, x, y);
  await page.mouse.click(p.x, p.y);
}

async function dragOnMap(page: Page, from: [number, number], to: [number, number]) {
  const a = await screenPoint(page, ...from);
  const b = await screenPoint(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await page.mouse.up();
}

const tool = (page: Page, name: string) => page.getByRole('button', { name });
const field = (page: Page, name: string) => page.getByTestId(`prop-${name}`);
const library = (page: Page) => page.getByTestId('object-library');

async function downloadFrom(page: Page, click: () => Promise<void>): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return readFile(await (download as Download).path(), 'utf8');
}

async function openMapSettings(page: Page) {
  await page.getByTestId('map-settings-button').click();
  return page.getByRole('dialog', { name: 'Map settings' });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('routes are drawn point by point, measured, edited and undone', async ({ page }) => {
  await tool(page, 'Route (W)').click();
  await expect(page.getByTestId('route-toolbar')).toBeVisible();
  await page.getByRole('group', { name: 'Route kind' }).getByRole('button', { name: 'Enemy route' }).click();
  await clickAt(page, 2, 2);
  await clickAt(page, 10, 2);
  await expect(page.getByTestId('route-step')).toContainText('2 point(s)');
  await expect(page.getByTestId('route-step')).toContainText('8 u');
  await clickAt(page, 10, 8);
  await page.keyboard.press('Enter');

  // Finished: back to the select tool with the new route selected.
  await expect(tool(page, 'Select (V)')).toHaveAttribute('aria-pressed', 'true');
  await expect(field(page, 'name')).toHaveValue('Enemy route 1');
  await expect(field(page, 'route-kind')).toHaveValue('enemy');
  await expect(field(page, 'route-length')).toHaveText('14 u');

  // Closing the loop adds the way back (10 + 14 = 24).
  await field(page, 'route-closed').check();
  await expect(field(page, 'route-length')).toHaveText('24 u');
  await field(page, 'route-closed').uncheck();

  // Dragging a point moves it (one undo step); double-clicking a point deletes it.
  await dragOnMap(page, [10, 8], [10, 5]);
  await expect(field(page, 'route-length')).toHaveText('11 u');
  const corner = await screenPoint(page, 10, 2);
  await page.mouse.dblclick(corner.x, corner.y);
  await expect(field(page, 'route-length')).toHaveText(/^8\.54 u$/);
  await page.keyboard.press('Control+z');
  await expect(field(page, 'route-length')).toHaveText('11 u');
  await page.keyboard.press('Control+z');
  await expect(field(page, 'route-length')).toHaveText('14 u');

  // Esc drops a route being drawn; Delete removes the selected route.
  await page.keyboard.press('w');
  await clickAt(page, 3, 10);
  await clickAt(page, 6, 10);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  await clickAt(page, 6, 2);
  await expect(field(page, 'route-kind')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(page.getByText('Nothing selected')).toBeVisible();
});

test('the measure tool shows distance, travel time and the line of sight', async ({ page }) => {
  await tool(page, 'Measure and line of sight (M)').click();
  await dragOnMap(page, [1, 1], [7, 9]);
  const readout = page.getByTestId('measure-readout');
  await expect(readout).toContainText('10 u');
  await expect(readout).toContainText('No sight-blocking objects on this floor');

  // Units: 1 map unit = 2 m, walking 4 m/s.
  const dialog = await openMapSettings(page);
  await dialog.getByTestId('units-name').fill('m');
  await dialog.getByTestId('units-name').press('Enter');
  await dialog.getByTestId('units-scale').fill('2');
  await dialog.getByTestId('units-scale').press('Enter');
  await dialog.getByTestId('units-speed').fill('4');
  await dialog.getByTestId('units-speed').press('Enter');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('map-settings-button')).toHaveText(/Units: m/);

  // A wall (blocks sight) across the line.
  await library(page).getByRole('button', { name: 'Wall', exact: true }).click();
  await clickAt(page, 3, 5);
  await page.keyboard.press('Escape');
  await expect(field(page, 'real-size')).toContainText('8 m × 1 m');
  await page.keyboard.press('m');
  await dragOnMap(page, [1, 1], [7, 9]);
  await expect(readout).toContainText('20 m');
  await expect(readout).toContainText('Travel ≈ 5 s');
  await expect(readout).toContainText('Line of sight: blocked by Wall 1');
  await dragOnMap(page, [1, 1], [1, 9]);
  await expect(readout).toContainText('Line of sight: clear');
});

test('symmetry: the axis, mirrored copies and objects without a counterpart', async ({ page }) => {
  await tool(page, 'Rectangle (R)').click();
  await clickAt(page, 2, 3);
  const dialog = await openMapSettings(page);
  await dialog.getByTestId('symmetry-mode').selectOption('vertical');
  await dialog.getByTestId('symmetry-x').fill('10');
  await dialog.getByTestId('symmetry-x').press('Enter');
  await dialog.getByTestId('symmetry-check').check();
  await expect(dialog.getByTestId('symmetry-result')).toHaveText('1 object(s) without a counterpart on this floor');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByTestId('object-list').getByRole('button').first().click();
  await page.getByTestId('mirror-copy').click();
  await expect(page.getByTestId('object-list').getByRole('button')).toHaveCount(2);
  // The copy is selected: top-left cell (2, 3) → center 2.5 mirrored at x = 10 → 17.5.
  await expect(field(page, 'x')).toHaveValue('17.5');
  await expect(field(page, 'y')).toHaveValue('3.5');
  const settings = await openMapSettings(page);
  await expect(settings.getByTestId('symmetry-result')).toHaveText('Every object on this floor has a counterpart');
  await settings.getByRole('button', { name: 'Done' }).click();
});

test('a racing line through checkpoints, kept in files and after a reload', async ({ page }) => {
  await page.getByTestId('genre-button').click();
  const genres = page.getByRole('dialog', { name: 'Genres and game modes' });
  await genres.getByRole('group', { name: 'Genres' }).getByRole('button', { name: 'Racing', exact: true }).click();
  await genres.getByRole('button', { name: 'Done' }).click();
  await library(page).getByRole('button', { name: 'Checkpoint', exact: true }).click();
  // Placed out of order on the map: the route follows the checkpoint numbers 1 → 2 → 3.
  await clickAt(page, 2, 2);
  await clickAt(page, 2, 12);
  await clickAt(page, 14, 12);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+a');
  await page.getByTestId('route-through').click();
  await expect(field(page, 'route-kind')).toHaveValue('racingLine');
  await expect(field(page, 'route-closed')).toBeChecked();
  // Checkpoints are 8 × 0.4: centers (6, 2.2), (6, 12.2), (18, 12.2) → lap 10 + 12 + 15.62.
  await expect(field(page, 'route-length')).toHaveText('37.62 u');

  const json = await downloadFrom(page, async () => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: 'Project file (JSON)' }).check();
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  });
  const data = JSON.parse(json) as {
    schemaVersion: number;
    routes: Array<{ kind: string; closed: boolean; points: unknown[] }>;
    units: unknown;
    symmetry: unknown;
  };
  expect(data.schemaVersion).toBe(6);
  expect(data.routes).toMatchObject([{ kind: 'racingLine', closed: true, points: [{ x: 6, y: 2.2 }, { x: 6, y: 12.2 }, { x: 18, y: 12.2 }] }]);
  expect(data.units).toEqual({ name: '', scale: 1, speed: 0 });
  expect(data.symmetry).toEqual({ mode: 'none', x: 0, y: 0 });

  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
  await page.reload();
  await clickAt(page, 12, 12.2);
  await expect(field(page, 'route-kind')).toHaveValue('racingLine');
  await expect(field(page, 'route-length')).toHaveText('37.62 u');
});
