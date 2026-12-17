import { expect, test } from '@playwright/test';

test('renders the editor layout', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Floors' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Objects' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Properties' })).toBeVisible();
  await expect(page.getByTestId('map-canvas').locator('canvas')).toBeVisible();
});

test('switches language to Japanese and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('ja');

  await expect(page.getByRole('heading', { name: '階層' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');

  await page.reload();
  await expect(page.getByRole('heading', { name: '階層' })).toBeVisible();
});

test('tool buttons and grid toggle reflect their state', async ({ page }) => {
  await page.goto('/');

  const pan = page.getByRole('button', { name: 'Pan (H)' });
  await pan.click();
  await expect(pan).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Select (V)' })).toHaveAttribute('aria-pressed', 'false');

  const grid = page.getByRole('button', { name: 'Show grid' });
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'false');
});

test('unimplemented actions are disabled', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
});
