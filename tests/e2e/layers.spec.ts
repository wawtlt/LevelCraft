import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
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

async function downloadFrom(page: Page, click: () => Promise<void>): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return readFile(await (download as Download).path(), 'utf8');
}

interface ExportedProject {
  schemaVersion: number;
  layers: Array<{ id: string; name: string; visible: boolean; locked: boolean }>;
  objects: Array<{ name: string; layerId?: string }>;
  assets: Array<{ name: string; category: string; tags: string[]; favorite: boolean; hash: string }>;
}

async function exportJson(page: Page): Promise<ExportedProject> {
  const json = await downloadFrom(page, async () => {
    await page.getByRole('button', { name: 'Export…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: 'Project file (JSON)' }).check();
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  });
  return JSON.parse(json) as ExportedProject;
}

const tool = (page: Page, name: string) => page.getByRole('button', { name });
const layerRows = (page: Page) => page.getByTestId('layer-row');
const objectButtons = (page: Page) => page.getByTestId('object-list').getByRole('button');

/** A tiny valid PNG (solid color, RGBA). */
function png(width: number, height: number, rgba: [number, number, number, number]): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer) => {
    let c = 0xffffffff;
    for (const b of bytes) c = table[(c ^ b) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgba).flat())]);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('layers hold items on every floor, can be hidden, locked, reordered and deleted safely', async ({ page }) => {
  await page.getByTestId('tab-layers').click();
  await expect(layerRows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Add layer (above the active one)' }).click();
  await expect(layerRows(page)).toHaveCount(2);
  // Top of the list = drawn on top; the new layer is active.
  await expect(layerRows(page).first().getByRole('button', { name: 'Layer 1', exact: true })).toHaveAttribute('aria-current', 'true');

  await tool(page, 'Rectangle (R)').click();
  await dragOnMap(page, [2, 2], [6, 5]);
  await expect(layerRows(page).first()).toContainText('1');

  // Locked: drawn, but cannot be selected, and drawing on it is refused with a hint.
  await page.getByRole('button', { name: 'Lock layer Layer 1' }).click();
  await tool(page, 'Rectangle (R)').click();
  await expect(page.getByTestId('layer-blocked')).toContainText('is locked');
  await dragOnMap(page, [8, 2], [10, 4]);
  await page.keyboard.press('v');
  await clickAt(page, 4, 3.5);
  await expect(page.getByText('Nothing selected')).toBeVisible();
  await page.getByRole('button', { name: 'Lock layer Layer 1' }).click();

  // Hidden: gone from the canvas and the object list cannot select it.
  await page.getByRole('button', { name: 'Show layer Layer 1' }).click();
  await clickAt(page, 4, 3.5);
  await expect(page.getByText('Nothing selected')).toBeVisible();
  await page.getByTestId('tab-objects').click();
  await expect(objectButtons(page)).toHaveCount(1);
  await expect(objectButtons(page).first()).toBeDisabled();
  await page.getByTestId('tab-layers').click();
  await page.getByRole('button', { name: 'Show layer Layer 1' }).click();

  // Move the object to the base layer with the properties panel.
  await clickAt(page, 4, 3.5);
  await expect(page.getByTestId('prop-layer')).toHaveValue(await layerRows(page).first().getAttribute('data-layer-id') ?? '');
  await page.getByTestId('prop-layer').selectOption({ label: 'Base' });
  await expect(layerRows(page).nth(1)).toContainText('1');
  await expect(layerRows(page).first()).toContainText('0');

  // Deleting a layer with items asks where they go.
  await layerRows(page).nth(1).getByRole('button', { name: 'Base', exact: true }).click();
  await page.getByRole('button', { name: 'Delete layer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete layer?' });
  await expect(dialog).toContainText('holds 1 items');
  await dialog.getByRole('button', { name: 'Move to "Layer 1"' }).click();
  await expect(layerRows(page)).toHaveCount(1);
  await expect(layerRows(page).first()).toContainText('1');

  // Undo brings the layer back with its item.
  await page.keyboard.press('Control+z');
  await expect(layerRows(page)).toHaveCount(2);

  const data = await exportJson(page);
  expect(data.schemaVersion).toBe(6);
  expect(data.layers.map((l) => l.name)).toEqual(['', 'Layer 1']);
  expect(data.objects.map((o) => o.layerId)).toEqual([data.layers[0]!.id]);
});

test('draw order changes with the buttons and Ctrl+[ / ]', async ({ page }) => {
  await tool(page, 'Rectangle (R)').click();
  await dragOnMap(page, [2, 2], [6, 6]);
  await dragOnMap(page, [4, 4], [8, 8]);
  await page.keyboard.press('v');
  // The overlap belongs to the later rectangle (on top).
  await clickAt(page, 5, 5);
  await expect(page.getByTestId('prop-name')).toHaveValue('Rectangle 2');
  await page.getByRole('button', { name: 'Send to back (Ctrl+Shift+[)' }).click();
  await clickAt(page, 5, 5);
  await expect(page.getByTestId('prop-name')).toHaveValue('Rectangle 1');
  await page.keyboard.press('Control+[');
  await clickAt(page, 5, 5);
  await expect(page.getByTestId('prop-name')).toHaveValue('Rectangle 2');

  const data = await exportJson(page);
  expect(data.objects.map((o) => o.name)).toEqual(['Rectangle 1', 'Rectangle 2']);
});

test('export can include chosen layers, one file per layer', async ({ page }) => {
  await tool(page, 'Rectangle (R)').click();
  await dragOnMap(page, [2, 2], [4, 4]);
  await page.getByTestId('tab-layers').click();
  await page.getByRole('button', { name: 'Add layer (above the active one)' }).click();
  await tool(page, 'Rectangle (R)').click();
  await dragOnMap(page, [6, 2], [8, 4]);

  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'SVG image' }).check();
  const layers = dialog.getByTestId('export-layers');
  await expect(layers.getByRole('checkbox')).toHaveCount(2);
  await dialog.getByRole('checkbox', { name: /One file per layer/ }).check();
  const downloads: Download[] = [];
  page.on('download', (d) => downloads.push(d));
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const names = downloads.map((d) => d.suggestedFilename()).sort();
  expect(names[0]).toContain('Base');
  expect(names[1]).toContain('Layer 1');
  const svgs = await Promise.all(downloads.map(async (d) => readFile(await d.path(), 'utf8')));
  for (const svg of svgs) expect(svg.match(/data-name="Rectangle/g)).toHaveLength(1);
});

test('image library: categories, tags, favorites, search, thumbnails and duplicates', async ({ page }) => {
  await page.getByTestId('library-tab-images').click();
  const files = [
    { name: 'oak.png', mimeType: 'image/png', buffer: png(16, 16, [40, 160, 60, 255]) },
    { name: 'crate.png', mimeType: 'image/png', buffer: png(16, 16, [160, 110, 60, 255]) },
  ];
  await page.getByTestId('asset-import-input').setInputFiles(files);
  const items = page.getByTestId('asset-item');
  await expect(items).toHaveCount(2);

  // The same picture again (other file name) is refused.
  await page.getByTestId('asset-import-input').setInputFiles([{ ...files[0]!, name: 'oak-copy.png' }]);
  await expect(page.getByRole('alert')).toContainText('"oak-copy.png" is already in the library as "oak"');
  await expect(items).toHaveCount(2);

  const oak = items.filter({ has: page.locator('input[value="oak"]') });
  await oak.getByTestId('asset-category').fill('Nature');
  await oak.getByTestId('asset-category').press('Enter');
  await oak.getByTestId('asset-tags').fill('tree, forest, tree');
  await oak.getByTestId('asset-tags').press('Enter');
  await expect(oak.getByTestId('asset-tags')).toHaveValue('tree, forest');

  await page.getByTestId('asset-search').fill('forest');
  await expect(items).toHaveCount(1);
  await page.getByTestId('asset-search').fill('');
  await page.getByTestId('asset-filter').selectOption('Nature');
  await expect(items).toHaveCount(1);
  await page.getByTestId('asset-filter').selectOption({ label: 'All' });

  // Favorites come first.
  const crate = items.filter({ has: page.locator('input[value="crate"]') });
  await crate.getByRole('button', { name: 'Favorite' }).click();
  await expect(items.first().getByLabel('Image name')).toHaveValue('crate');

  // Thumbnail view: a tile per image, details for the clicked one.
  await page.getByRole('button', { name: 'Show thumbnails' }).click();
  const grid = page.getByTestId('asset-grid');
  await expect(grid.getByRole('button')).toHaveCount(2);
  await expect(items).toHaveCount(0);
  await grid.getByRole('button', { name: 'oak' }).click();
  await expect(items).toHaveCount(1);

  const data = await exportJson(page);
  const byName = Object.fromEntries(data.assets.map((a) => [a.name, a]));
  expect(byName.oak).toMatchObject({ category: 'Nature', tags: ['tree', 'forest'], favorite: false });
  expect(byName.crate?.favorite).toBe(true);
  expect(byName.oak?.hash).toMatch(/^[0-9a-f]{64}$/);
});
