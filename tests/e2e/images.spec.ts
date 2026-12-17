import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

/** A tiny valid PNG (solid color, RGBA) built without any image library. */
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
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgba).flat())]);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const library = (page: Page) => page.getByTestId('asset-library');
const assetItems = (page: Page) => page.getByTestId('asset-item');
const objects = (page: Page) => page.getByTestId('object-list').getByRole('button');

async function importImages(page: Page, files: Array<{ name: string; mimeType: string; buffer: Buffer }>) {
  await page.getByTestId('asset-import-input').setInputFiles(files);
}

const tree = { name: 'tree.png', mimeType: 'image/png', buffer: png(16, 16, [40, 160, 60, 255]) };
const png16Green = () => ({ name: 'green.png', mimeType: 'image/png', buffer: png(16, 16, [40, 160, 60, 255]) });
const tiles = { name: 'floor-tiles.png', mimeType: 'image/png', buffer: png(64, 32, [160, 120, 100, 255]) };

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // The image library shares the lower right panel with the object library.
  await page.getByTestId('library-tab-images').click();
});

test('images are imported into the library and placed on the map', async ({ page }) => {
  await importImages(page, [tree, tiles]);
  await expect(assetItems(page)).toHaveCount(2);
  await expect(assetItems(page).first()).toContainText('16 × 16 px');
  await expect(assetItems(page).first()).toContainText('unused');

  await assetItems(page).nth(1).getByRole('button', { name: 'Place on the map' }).click();
  // 64 × 32 px at 32 px per unit → 2 × 1 units; the new object is selected with its picture.
  await expect(objects(page)).toHaveText([/floor-tiles\s*2 × 1/]);
  await expect(page.getByTestId('prop-picture')).toHaveValue(/.+/);
  await expect(assetItems(page).nth(1)).toContainText('used by 1');

  // Undo removes the placed object in one step.
  await page.keyboard.press('Control+z');
  await expect(objects(page)).toHaveCount(0);
});

test('a picture is assigned to selected objects and adjusted in the properties', async ({ page }) => {
  await importImages(page, [tree]);
  const box = (await page.getByTestId('map-canvas').boundingBox())!;
  await page.getByRole('button', { name: 'Rectangle (R)' }).click();
  await page.mouse.move(box.x + 48 + 32, box.y + 48 + 32);
  await page.mouse.down();
  await page.mouse.move(box.x + 48 + 96, box.y + 48 + 96, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Select (V)' }).click();
  await objects(page).first().click();

  await assetItems(page).first().getByRole('button', { name: 'Assign to selected objects' }).click();
  await expect(page.getByTestId('prop-picture-fit')).toHaveValue('stretch');
  await page.getByTestId('prop-picture-fit').selectOption('contain');
  await page.getByTestId('prop-picture-rotation').fill('45');
  await page.getByTestId('prop-picture-rotation').press('Enter');
  await expect(page.getByTestId('prop-picture-rotation')).toHaveValue('45');

  // The object itself is unchanged by picture edits and by switching the view mode.
  await expect(page.getByTestId('prop-width')).toHaveValue('2');
  for (const mode of ['Pixel view — top-down pictures', 'Shapes view — outlines and sizes', 'Combined view — pictures with outlines']) {
    await page.getByRole('button', { name: mode }).click();
    await expect(page.getByRole('button', { name: mode })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('prop-x')).toHaveValue('2');
    await expect(page.getByTestId('prop-width')).toHaveValue('2');
  }

  // Removing the image keeps the object, without a picture.
  await assetItems(page).first().getByRole('button', { name: 'Delete image (objects keep their shape)' }).click();
  await expect(assetItems(page)).toHaveCount(0);
  await expect(objects(page)).toHaveCount(1);
  await expect(page.getByTestId('prop-picture')).toHaveValue('');
  await page.keyboard.press('Control+z');
  await expect(assetItems(page)).toHaveCount(1);
  await expect(page.getByTestId('prop-picture-fit')).toHaveValue('contain');
});

test('pictures, library and view mode survive a reload', async ({ page }) => {
  await importImages(page, [tiles]);
  await assetItems(page).first().getByRole('button', { name: 'Place on the map' }).click();
  await page.getByRole('button', { name: 'Pixel view — top-down pictures' }).click();
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');

  await page.reload();
  await expect(assetItems(page)).toHaveCount(1);
  await expect(assetItems(page).first()).toContainText('used by 1');
  await expect(assetItems(page).first().locator('img')).toHaveJSProperty('naturalWidth', 64);
  await expect(page.getByRole('button', { name: 'Pixel view — top-down pictures' })).toHaveAttribute('aria-pressed', 'true');
});

test('JSON export embeds the images and imports again with them', async ({ page }) => {
  await importImages(page, [tree]);
  await assetItems(page).first().getByRole('button', { name: 'Place on the map' }).click();

  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'Project file (JSON)' }).check();
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  const text = await readFile(await (await downloadEvent).path(), 'utf8');
  const data = JSON.parse(text) as { schemaVersion: number; assets: Array<{ blobId: string }>; images: Record<string, string> };
  expect(data.schemaVersion).toBe(4);
  expect(data.assets).toHaveLength(1);
  expect(data.images[data.assets[0]!.blobId]).toMatch(/^data:image\/png;base64,/);

  await page.getByRole('button', { name: 'Open…' }).click();
  await page.getByTestId('import-json-input').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(assetItems(page)).toHaveCount(1);
  await expect(assetItems(page).first().locator('img')).toHaveJSProperty('naturalWidth', 16);
  await expect(assetItems(page).first()).not.toContainText('missing');
});

test('SVG export in pixel view contains the pictures', async ({ page }) => {
  await importImages(page, [tree]);
  await assetItems(page).first().getByRole('button', { name: 'Place on the map' }).click();
  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'SVG image' }).check();
  await dialog.getByRole('radio', { name: 'Pixel (pictures)' }).check();
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  const svg = await readFile(await (await downloadEvent).path(), 'utf8');
  expect(svg).toContain('<symbol id="lc-image-1"');
  expect(svg).toContain('href="data:image/png;base64,');
  expect(svg).toContain('<use href="#lc-image-1"');
});

test('PNG export draws the pictures', async ({ page }) => {
  await importImages(page, [png16Green()]);
  await assetItems(page).first().getByRole('button', { name: 'Place on the map' }).click();
  // Object at the origin: the export frame is (-3, -3)–(3, 3), so the picture is in the middle.
  for (const [field, value] of [['prop-x', '0'], ['prop-y', '0']] as const) {
    await page.getByTestId(field).fill(value);
    await page.getByTestId(field).press('Enter');
  }
  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'PNG image' }).check();
  await dialog.getByRole('radio', { name: 'Pixel (pictures)' }).check();
  await dialog.getByRole('radio', { name: '1×' }).check();
  await expect(dialog.getByTestId('export-size')).toHaveText('192 × 192 px');
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  const bytes = await readFile(await (await downloadEvent).path());
  const center = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(96, 96, 1, 1).data];
  }, bytes.toString('base64'));
  expect(center).toEqual([40, 160, 60, 255]);
});

test('unsupported files are rejected with a reason', async ({ page }) => {
  await importImages(page, [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }]);
  await expect(library(page).getByRole('alert')).toContainText('"notes.txt" is not a PNG, JPEG, WebP or SVG image.');
  await importImages(page, [{ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png') }]);
  await expect(library(page).getByRole('alert')).toContainText('"broken.png" could not be read as an image.');
  await expect(assetItems(page)).toHaveCount(0);
});

test('a v0.1.0 project file (schemaVersion 1) still opens', async ({ page }) => {
  const v1 = {
    schemaVersion: 1,
    id: 'old',
    name: 'Old plan',
    grid: { size: 1 },
    floors: [{ id: 'g', name: '1F', level: 0, kind: 'floor' }],
    objects: [{ id: 'o', floorId: 'g', kind: 'rect', name: 'Hall', x: 2, y: 2, width: 3, height: 1, rotation: 0, fill: '#4c8dff', properties: {} }],
    connections: [],
  };
  await page.getByRole('button', { name: 'Open…' }).click();
  await page.getByTestId('import-json-input').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(v1)) });
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(objects(page)).toHaveText([/Hall\s*3 × 1/]);
  await expect(assetItems(page)).toHaveCount(0);
});
