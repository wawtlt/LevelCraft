import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function drawRect(page: Page, x1: number, y1: number, x2: number, y2: number) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 48 + x1 * 32, box.y + 48 + y1 * 32);
  await page.mouse.down();
  await page.mouse.move(box.x + 48 + x2 * 32, box.y + 48 + y2 * 32, { steps: 4 });
  await page.mouse.up();
}

async function renameProject(page: Page, name: string) {
  const field = page.getByRole('textbox', { name: 'Project name' });
  await field.fill(name);
  await field.press('Enter');
}

const status = (page: Page) => page.getByTestId('save-status');
const objects = (page: Page) => page.getByTestId('object-list').getByRole('button');
const projectsDialog = (page: Page) => page.getByRole('dialog', { name: 'Projects in this browser' });

async function openProjects(page: Page) {
  await page.getByRole('button', { name: 'Open…' }).click();
  await expect(projectsDialog(page)).toBeVisible();
}

async function exportWith(page: Page, format: string, scope?: string): Promise<Download[]> {
  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: format }).check();
  if (scope) await dialog.getByRole('radio', { name: scope }).check();
  const downloads: Download[] = [];
  page.on('download', (d) => downloads.push(d));
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(dialog).toBeHidden();
  return downloads;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('edits are saved automatically and restored after a reload', async ({ page }) => {
  await expect(status(page)).toHaveText('Not saved yet');
  await renameProject(page, 'Tower');
  await drawRect(page, 1, 1, 4, 3);
  await expect(status(page)).toHaveText('Saved');

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Tower');
  await expect(objects(page)).toHaveText([/Rectangle 1/]);
  await expect(status(page)).toHaveText('Saved');
  // History starts fresh for a reopened project.
  await expect(page.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeDisabled();
});

test('Ctrl+S stores even an untouched new project', async ({ page }) => {
  await page.getByTestId('map-canvas').click();
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved');
  await openProjects(page);
  await expect(projectsDialog(page).getByTestId('project-list').getByRole('listitem')).toHaveCount(1);
});

test('several projects can be kept, switched and deleted', async ({ page }) => {
  await renameProject(page, 'Alpha');
  await drawRect(page, 1, 1, 3, 3);
  await expect(status(page)).toHaveText('Saved');

  await page.getByRole('button', { name: 'New project' }).click();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('');
  await expect(page.getByTestId('object-list')).toHaveCount(0);
  await renameProject(page, 'Beta');
  await expect(status(page)).toHaveText('Saved');

  await openProjects(page);
  const list = projectsDialog(page).getByTestId('project-list');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem').first()).toContainText('Beta');
  await expect(list.getByRole('listitem').first()).toContainText('Open now');
  await list.getByRole('button', { name: 'Open: Alpha' }).click();
  await expect(projectsDialog(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Alpha');
  await expect(objects(page)).toHaveCount(1);

  await openProjects(page);
  await list.getByRole('button', { name: 'Delete project: Beta' }).click();
  await page.getByRole('dialog', { name: 'Delete project' }).getByRole('button', { name: 'Delete' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
});

test('JSON export can be imported again as a separate project', async ({ page }) => {
  await renameProject(page, 'Plan A');
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await drawRect(page, 1, 1, 2.5, 2);
  const [download] = await exportWith(page, 'Project file (JSON)');
  await expect.poll(() => download?.suggestedFilename()).toBe('Plan A.json');
  const text = await readFile(await download!.path(), 'utf8');
  const data = JSON.parse(text) as { schemaVersion: number; name: string; floors: unknown[]; objects: unknown[] };
  expect(data).toMatchObject({ schemaVersion: 2, name: 'Plan A' });
  expect(data.floors).toHaveLength(2);
  expect(data.objects).toHaveLength(1);

  await page.getByRole('button', { name: 'New project' }).click();
  await openProjects(page);
  await page.getByTestId('import-json-input').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(projectsDialog(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Plan A');
  await expect(page.getByRole('list', { name: 'Floors' }).getByRole('button', { name: '2F', exact: true })).toBeVisible();
  await expect(status(page)).toHaveText('Saved');

  await openProjects(page);
  // Imported as a copy: the original stays, nothing is overwritten.
  await expect(projectsDialog(page).getByText('Plan A')).toHaveCount(2);
});

test('invalid files are rejected with a reason', async ({ page }) => {
  await openProjects(page);
  await page.getByTestId('import-json-input').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schemaVersion": 1, "name": "x"}'),
  });
  const alert = projectsDialog(page).getByRole('alert');
  await expect(alert).toContainText('Could not import "broken.json"');
  await expect(alert).toContainText('floors');

  await page.getByTestId('import-json-input').setInputFiles({
    name: 'future.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schemaVersion": 99}'),
  });
  await expect(alert).toContainText('newer than this app supports');
});

test('PNG export writes one image per floor', async ({ page }) => {
  await renameProject(page, 'Tower');
  await page.getByRole('button', { name: 'Basement', exact: true }).click();
  await drawRect(page, 1, 1, 3, 3);
  const downloads = await exportWith(page, 'PNG image', 'All floors — one file each (2)');
  await expect.poll(() => downloads.map((d) => d.suggestedFilename()).sort()).toEqual(['Tower-1F.png', 'Tower-B1F.png']);
  for (const download of downloads) {
    const bytes = await readFile(await download.path());
    expect([...bytes.subarray(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG');
  }
});

test('SVG export of the current floor keeps map coordinates', async ({ page }) => {
  await drawRect(page, 1, 1, 5, 3);
  const [download] = await exportWith(page, 'SVG image', 'Current floor (1F)');
  await expect.poll(() => download?.suggestedFilename()).toBe('Untitled project-1F.svg');
  const svg = await readFile(await download!.path(), 'utf8');
  expect(svg).toContain('data-name="Rectangle 1"');
  expect(svg).toContain('transform="translate(3 2) rotate(0)"');
});
