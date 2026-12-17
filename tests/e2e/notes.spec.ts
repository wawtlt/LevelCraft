import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';

/** Default viewport: origin at (48, 48) inside the canvas, 32 px per map unit at 100%. */
async function toScreen(page: Page, x: number, y: number) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  if (!box) throw new Error('canvas not visible');
  return { x: box.x + 48 + x * 32, y: box.y + 48 + y * 32 };
}

async function clickAt(page: Page, x: number, y: number) {
  const p = await toScreen(page, x, y);
  await page.mouse.click(p.x, p.y);
}

async function dragWorld(page: Page, x1: number, y1: number, x2: number, y2: number) {
  const from = await toScreen(page, x1, y1);
  const to = await toScreen(page, x2, y2);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

const field = (page: Page, name: string) => page.getByTestId(`prop-${name}`);
const tool = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const noteList = (page: Page) => page.getByTestId('note-list').getByRole('button', { name: /^(?!Fold|Unfold)/ });
const floorButton = (page: Page, name: string) => page.getByRole('list', { name: 'Floors' }).getByRole('button', { name, exact: true });
const itemLinks = (page: Page) => page.getByTestId('item-links').getByRole('listitem');

/** A rectangle "Rectangle 1" covering (1, 1)–(5, 4), then back to the select tool. */
async function drawRect(page: Page) {
  await tool(page, 'Rectangle (R)').click();
  await dragWorld(page, 1, 1, 5, 4);
  await tool(page, 'Select (V)').click();
}

/** Places a note with its corner at (x, y) (default size 6 × 3.5) and names it. */
async function placeNote(page: Page, x: number, y: number, title: string) {
  await tool(page, 'Note (N)').click();
  await clickAt(page, x, y);
  // The title field is focused right away.
  await expect(field(page, 'note-title')).toBeFocused();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
  await expect(field(page, 'note-title')).toHaveValue(title);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('notes are placed, edited, listed and kept after a reload', async ({ page }) => {
  await placeNote(page, 10, 1, 'Security camera');
  await field(page, 'note-body').fill('Turns on when the player comes near.\nLinked to the power room.');
  await field(page, 'note-category').fill('Gimmick');
  await field(page, 'note-category').press('Enter');
  await expect(field(page, 'x')).toHaveValue('13');
  await expect(field(page, 'width')).toHaveValue('6');

  await page.getByTestId('tab-notes').click();
  await expect(noteList(page)).toHaveCount(1);
  await expect(noteList(page).first()).toContainText('Security camera');
  await expect(noteList(page).first()).toContainText('Gimmick');

  // Fold: only the title bar stays (height is kept for unfolding).
  await field(page, 'note-collapsed').check();
  await expect(page.getByRole('button', { name: 'Unfold' })).toBeVisible();

  // Duplicate, then undo it.
  await page.getByRole('button', { name: 'Duplicate note' }).click();
  await expect(noteList(page)).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(noteList(page)).toHaveCount(1);

  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
  await page.reload();
  await page.getByTestId('tab-notes').click();
  await noteList(page).first().click();
  await expect(field(page, 'note-title')).toHaveValue('Security camera');
  await expect(field(page, 'note-body')).toHaveValue('Turns on when the player comes near.\nLinked to the power room.');
  await expect(field(page, 'note-collapsed')).toBeChecked();
});

test('link lines connect objects and notes, follow them, and keep references intact', async ({ page }) => {
  await drawRect(page);
  await placeNote(page, 10, 1, 'Camera');

  // Link tool: drag from the rectangle onto the note.
  await tool(page, 'Link line (L)').click();
  await dragWorld(page, 3, 2.5, 13, 2.75);
  await expect(field(page, 'link-type')).toHaveValue('relation');
  await expect(field(page, 'link-arrow')).not.toBeChecked();

  // The type brings its look along; label and description are free text.
  await field(page, 'link-type').selectOption('trigger');
  await expect(field(page, 'link-arrow')).toBeChecked();
  await field(page, 'link-label').fill('Power');
  await field(page, 'link-label').press('Enter');
  await field(page, 'link-description').fill('Cut the power to stop the camera.');
  await field(page, 'link-description').blur();

  // Clicking an end of the link selects (focuses) that item.
  await page.getByRole('button', { name: /Rectangle 1/ }).first().click();
  await expect(field(page, 'name')).toHaveValue('Rectangle 1');
  await expect(itemLinks(page)).toHaveCount(1);
  await expect(itemLinks(page).first()).toContainText('Power');
  await expect(itemLinks(page).first()).toContainText('Camera');

  // Moving the object keeps the link: it is stored by id, not by position.
  await field(page, 'x').fill('6');
  await field(page, 'x').press('Enter');
  await expect(itemLinks(page)).toHaveCount(1);

  // Click the line on the canvas (midway between the rectangle's right edge and the note).
  await page.keyboard.press('Escape');
  await clickAt(page, 1, 8);
  await tool(page, 'Select (V)').click();
  await clickAt(page, 9.5, 2.6);
  await expect(field(page, 'link-label')).toHaveValue('Power');

  // Deleting the object removes its links; undo restores both.
  await page.getByTestId('tab-notes').click();
  await page.getByTestId('tab-objects').click();
  await page.getByTestId('object-list').getByRole('button', { name: /Rectangle 1/ }).click();
  await page.keyboard.press('Delete');
  await page.getByTestId('tab-notes').click();
  await noteList(page).first().click();
  await expect(page.getByTestId('item-links')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(itemLinks(page)).toHaveCount(1);
});

test('links reach other floors and their far end jumps there', async ({ page }) => {
  await drawRect(page);
  await page.getByRole('button', { name: 'Floor', exact: true }).click();
  await placeNote(page, 2, 6, 'Power room');

  // Add a link from the properties panel to the rectangle on the floor below.
  await field(page, 'add-link').selectOption({ label: 'Rectangle 1' });
  await expect(field(page, 'link-type')).toHaveValue('relation');
  const to = page.getByRole('button', { name: /Rectangle 1 \(1F\)/ });
  await expect(to).toBeVisible();
  await to.click();
  await expect(field(page, 'name')).toHaveValue('Rectangle 1');
  await expect(floorButton(page, '1F')).toHaveAttribute('aria-current', 'true');
  await expect(itemLinks(page).first()).toContainText('Power room (2F)');

  // Deleting the upper floor deletes its note and the link with it.
  await floorButton(page, '2F').click();
  await page.getByRole('button', { name: 'Delete floor' }).click();
  const confirm = page.getByRole('dialog');
  if (await confirm.isVisible()) await confirm.getByRole('button', { name: /Delete/ }).click();
  await page.getByTestId('object-list').getByRole('button', { name: /Rectangle 1/ }).click();
  await expect(page.getByTestId('item-links')).toHaveCount(0);
});

test('notes can be faded into focus or hidden, and are exported to SVG', async ({ page }) => {
  await drawRect(page);
  await placeNote(page, 10, 1, 'Camera <A>');
  const toggle = page.getByRole('button', { name: /^Notes and link lines:/ });
  await expect(toggle).toHaveAccessibleName(/shown/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName(/focus/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName(/hidden/);

  // Hidden notes are not hit on the canvas: clicking there clears the selection.
  await clickAt(page, 12, 2);
  await expect(page.getByText('Nothing selected')).toBeVisible();
  await toggle.click();
  await clickAt(page, 12, 2);
  await expect(field(page, 'note-title')).toHaveValue('Camera <A>');

  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'SVG image' }).check();
  await expect(dialog.getByRole('checkbox', { name: 'Include notes and link lines' })).toBeChecked();
  const downloads: Download[] = [];
  page.on('download', (d) => downloads.push(d));
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await expect.poll(() => downloads.length).toBe(1);
  const svg = await readFile(await downloads[0]!.path(), 'utf8');
  expect(svg).toContain('data-note-id=');
  expect(svg).toContain('Camera &lt;A&gt;');
});
