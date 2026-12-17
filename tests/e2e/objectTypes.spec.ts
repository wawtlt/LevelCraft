import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function clickAt(page: Page, x: number, y: number) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  await page.mouse.click(box.x + 48 + x * 32, box.y + 48 + y * 32);
}

const library = (page: Page) => page.getByTestId('object-library');
const libraryItem = (page: Page, name: string) => library(page).getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByTestId(`prop-${name}`);
const objectList = (page: Page) => page.getByTestId('object-list').getByRole('button');

async function chooseGenres(page: Page, genres: string[], modes: string[] = []) {
  await page.getByTestId('genre-button').click();
  const dialog = page.getByRole('dialog', { name: 'Genres and game modes' });
  for (const genre of genres) await dialog.getByRole('group', { name: 'Genres' }).getByRole('button', { name: genre, exact: true }).click();
  for (const mode of modes) await dialog.getByRole('group', { name: 'Game modes' }).getByRole('button', { name: mode, exact: true }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
}

async function downloadFrom(page: Page, click: () => Promise<void>): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return readFile(await (download as Download).path(), 'utf8');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the genre chooses the kits; placed types number themselves and can be undone', async ({ page }) => {
  // Without a genre every kit is offered.
  await expect(library(page).getByRole('region', { name: 'FPS / TPS' })).toBeVisible();
  await chooseGenres(page, ['Racing'], ['Checkpoint race']);
  await expect(page.getByTestId('genre-button')).toHaveText(/Genres: Racing/);
  await expect(library(page).getByRole('region', { name: 'Racing' })).toBeVisible();
  await expect(library(page).getByRole('region', { name: 'Common' })).toBeVisible();
  await expect(library(page).getByRole('region', { name: 'FPS / TPS' })).toHaveCount(0);

  // Arm "Checkpoint": the rectangle tool places it with the type's size, numbered in order.
  await libraryItem(page, 'Checkpoint').click();
  await expect(page.getByRole('button', { name: 'Rectangle (R)' })).toHaveAttribute('aria-pressed', 'true');
  await clickAt(page, 2, 2);
  await clickAt(page, 2, 6);
  await expect(objectList(page)).toHaveText([/Checkpoint 1\s*8 × 0\.4/, /Checkpoint 2\s*8 × 0\.4/]);
  await expect(field(page, 'type')).toHaveValue(/.+/);
  await expect(field(page, 'type').locator('option:checked')).toHaveText('Checkpoint');
  await expect(field(page, 'field-order')).toHaveValue('2');
  await expect(page.getByTestId('project-types')).toContainText('Checkpoint');
  await expect(page.getByTestId('project-types')).toContainText('2 on the map');

  // Esc stops placing; undo removes the last object only.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Select (V)' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+z');
  await expect(objectList(page)).toHaveCount(1);

  // The search finds kit types by name.
  await library(page).getByRole('searchbox').fill('boost');
  await expect(libraryItem(page, 'Boost pad')).toBeVisible();
  await expect(libraryItem(page, 'Checkpoint')).toHaveCount(0);
});

test('custom types: create, add a field, place, edit values, delete', async ({ page }) => {
  await page.getByRole('button', { name: 'New type' }).click();
  const editor = page.getByTestId('type-editor');
  await expect(editor).toBeVisible();
  await page.getByTestId('type-name').fill('Lever');
  await page.getByTestId('type-name').press('Enter');
  await page.getByTestId('type-shape').selectOption('box');
  await editor.getByRole('button', { name: 'key', exact: true }).click();
  await editor.getByRole('button', { name: 'Add field' }).click();
  await page.getByTestId('type-field-label').fill('Opens');
  await page.getByTestId('type-field-label').press('Enter');
  await page.getByTestId('type-field-key').fill('opens door');
  await page.getByTestId('type-field-key').press('Enter');
  await expect(editor.getByText(/Use letters, digits/)).toBeVisible();
  await expect(page.getByTestId('type-field-key')).toHaveValue('field');
  await page.getByTestId('type-field-key').fill('opens');
  await page.getByTestId('type-field-key').press('Enter');
  await expect(page.getByTestId('type-field-key')).toHaveValue('opens');
  await page.getByRole('button', { name: 'Done' }).click();

  await libraryItem(page, 'Lever').click();
  await clickAt(page, 3, 3);
  await expect(field(page, 'name')).toHaveValue('Lever 1');
  await field(page, 'field-opens').fill('Gate B');
  await field(page, 'field-opens').press('Enter');
  await expect(field(page, 'field-opens')).toHaveValue('Gate B');

  // Deleting the type keeps the object (and its value) as a plain object.
  await library(page).getByRole('button', { name: 'Edit type Lever' }).click();
  await page.getByRole('button', { name: 'Delete type' }).click();
  await page.getByRole('dialog', { name: 'Delete object type' }).getByRole('button', { name: 'Delete type' }).click();
  await expect(objectList(page)).toHaveCount(1);
  await objectList(page).first().click();
  await expect(field(page, 'type')).toHaveValue('');
  await page.keyboard.press('Control+z');
  await expect(field(page, 'type').locator('option:checked')).toHaveText('Lever');
  await expect(field(page, 'field-opens')).toHaveValue('Gate B');
});

test('types travel in project files and type libraries, and show in SVG export', async ({ page }) => {
  await chooseGenres(page, ['FPS'], ['Bomb defusal']);
  await libraryItem(page, 'Bomb site').click();
  await clickAt(page, 1, 1);
  await libraryItem(page, 'Attacker spawn').click();
  await clickAt(page, 10, 2);
  await page.keyboard.press('Escape');

  // Several objects get one type at once.
  await page.keyboard.press('Control+a');
  await field(page, 'type-multiple').selectOption({ label: 'Attacker spawn — Spawns' });
  await expect(field(page, 'type-multiple')).toHaveValue(/.+/);
  await page.keyboard.press('Control+z');

  const json = await downloadFrom(page, async () => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: 'Project file (JSON)' }).check();
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  });
  const data = JSON.parse(json) as {
    schemaVersion: number;
    genres: string[];
    modes: string[];
    objectTypes: Array<{ id: string; name: string; source: string }>;
    objects: Array<{ typeId?: string; properties: Record<string, unknown> }>;
  };
  expect(data.schemaVersion).toBe(6);
  expect(data.genres).toEqual(['fps']);
  expect(data.modes).toEqual(['fps.bombDefusal']);
  expect(data.objectTypes.map((t) => t.source)).toEqual(['shooter.bombSite', 'shooter.attackerSpawn']);
  expect(data.objects.map((o) => o.properties)).toEqual([{ site: 'A' }, { team: 'Team A' }]);

  const svg = await downloadFrom(page, async () => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: 'SVG image' }).check();
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  });
  expect(svg).toContain('data-type="Bomb site"');
  expect(svg).toContain('<ellipse');

  // Type library: export from this project, import into a new one.
  const types = await downloadFrom(page, () => page.getByRole('button', { name: "Export this project's types" }).click());
  expect(JSON.parse(types)).toMatchObject({ format: 'levelcraft-object-types', version: 1 });
  await page.getByRole('button', { name: 'New project' }).click();
  await expect(page.getByTestId('project-types')).toHaveCount(0);
  await page.getByTestId('type-import-input').setInputFiles({ name: 'types.json', mimeType: 'application/json', buffer: Buffer.from(types) });
  await expect(library(page).getByRole('alert')).toContainText('2 type(s) added, 0 already in the project.');
  await expect(page.getByTestId('project-types').getByRole('button', { name: 'Bomb site', exact: true })).toBeVisible();
  await page.getByTestId('type-import-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"x"}') });
  await expect(library(page).getByRole('alert')).toContainText('These types could not be imported');
});

test('typed objects and genres are kept after a reload', async ({ page }) => {
  await chooseGenres(page, ['Horror']);
  await libraryItem(page, 'Patrol point').click();
  await clickAt(page, 2, 2);
  await clickAt(page, 4, 2);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
  await page.reload();
  await expect(page.getByTestId('genre-button')).toHaveText(/Genres: Horror/);
  await objectList(page).nth(1).click();
  await expect(field(page, 'type').locator('option:checked')).toHaveText('Patrol point');
  await expect(field(page, 'field-order')).toHaveValue('2');
});
