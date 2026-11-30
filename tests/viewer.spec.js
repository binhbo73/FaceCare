import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tetrahedron } from './fixtures.js';

const upload = (name) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(tetrahedron) });

test('opens local files, switches sources, rejects invalid replacements and removes models', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#viewport canvas')).toBeVisible();
  await expect(page.locator('#error')).toBeHidden();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.locator('#face-file').setInputFiles(upload('face.ply'));
  await expect(page.locator('#stat-points')).toHaveText('4');
  await expect(page.locator('#empty-state')).toBeHidden();
  await page.locator('#ios-file').setInputFiles(upload('ios.ply'));
  await expect(page.locator('#stat-source')).toHaveText('IOS');
  await page.getByRole('button', { name: 'Chồng ghép 3D', exact: true }).click();
  await expect(page.locator('#stat-points')).toHaveText('8');
  await expect(page.locator('#source-count')).toHaveText('2 / 2');
  await page.locator('#wireframe').check();
  await page.locator('#opacity').fill('50');
  await expect(page.locator('#opacity-value')).toHaveText('50%');
  for (const mode of ['pan', 'zoom', 'rotate']) {
    await page.locator(`[data-tool="${mode}"]`).click();
    await expect(page.locator(`[data-tool="${mode}"]`)).toHaveAttribute('aria-pressed', 'true');
    const canvas = page.locator('#viewport canvas');
    const bounds = await canvas.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 55, bounds.y + bounds.height / 2 + 30, { steps: 8 });
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Đặt lại góc nhìn' }).click();
  await page.locator('#face-file').setInputFiles({ name: 'broken.ply', mimeType: 'application/octet-stream', buffer: Buffer.from('invalid') });
  await expect(page.locator('#error')).toBeVisible();
  await expect(page.locator('#face-info')).toContainText('face.ply');
  await expect(page.locator('#stat-points')).toHaveText('8');
  await page.getByRole('button', { name: 'Xóa Face Scan', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa IOS', exact: true }).click();
  await expect(page.locator('#empty-state')).toBeVisible();
  await expect(page.locator('#source-count')).toHaveText('0 / 2');
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('works on a mobile viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#face-file').setInputFiles(upload('mobile.ply'));
  await expect(page.locator('#stat-points')).toHaveText('4');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.runtime/web-mobile.png', fullPage: true });
});

const faceFile = fileURLToPath(new URL('../Resting.ply', import.meta.url));
const iosFile = fileURLToPath(new URL('../Upper.ply', import.meta.url));
test('renders both real local PLY files with expected geometry', async ({ page }) => {
  test.skip(!existsSync(faceFile) || !existsSync(iosFile), 'Local scans are excluded from the public repository.');
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.screenshot({ path: '.runtime/web-empty.png', fullPage: true });
  await page.locator('#face-file').setInputFiles(faceFile);
  await expect(page.locator('#face-info')).toContainText('131.735 đỉnh', { timeout: 30000 });
  await page.screenshot({ path: '.runtime/web-face.png', fullPage: true });
  await page.locator('#ios-file').setInputFiles(iosFile);
  await expect(page.locator('#ios-info')).toContainText('228.534 đỉnh', { timeout: 30000 });
  await page.screenshot({ path: '.runtime/web-ios.png', fullPage: true });
  await page.getByRole('button', { name: 'Chồng ghép 3D', exact: true }).click();
  await expect(page.locator('#stat-points')).toHaveText('360.269');
  await expect(page.locator('#error')).toBeHidden();
  expect(errors).toEqual([]);
});
