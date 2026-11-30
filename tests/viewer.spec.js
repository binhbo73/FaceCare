import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tetrahedron } from './fixtures.js';
import { dicomFixture, compressedDicom, tiffFixture, multiframeTiff, flatPly } from './medical-fixtures.js';

const file = (name, buffer = Buffer.from(tetrahedron), mimeType = 'application/octet-stream') => ({ name, mimeType, buffer });
async function ready(page) {
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/');
  await expect(page.locator('#save-status')).toHaveText('Đã lưu trên thiết bị');
  await expect(page.locator('#loading-state')).toBeHidden();
}
async function open(page, slot, data) {
  await page.locator(`#${slot}-file`).setInputFiles(data);
  await expect(page.locator(`#${slot}-info`)).toContainText(data.name ?? String(data).split(/[\\/]/).at(-1), { timeout: 30000 });
  await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#error')).toBeHidden();
}
async function newVisit(page, title = 'Tái khám', date = '2026-12-15') {
  await page.locator('#add-visit').click();
  await page.locator('#new-visit-form [name="title"]').fill(title);
  await page.locator('#new-visit-form [name="date"]').fill(date);
  await page.getByRole('button', { name: 'Tạo mốc khám', exact: true }).click();
  await expect(page.locator('#visit-dialog')).not.toBeVisible();
  await expect(page.locator('#visit-title')).toHaveValue(title);
  await expect(page.locator('#loading-state')).toBeHidden();
}
async function centerPixel(page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const canvas = document.querySelector('#viewport canvas');
    const gl = canvas.getContext('webgl2');
    const pixel = new Uint8Array(4);
    gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [...pixel];
  });
}

test('Vietnamese workspace has five independent file blocks, tabs and clinical timeline', async ({ page }) => {
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  await expect(page.locator('[data-source]')).toHaveCount(5);
  await expect(page.getByRole('tab')).toHaveText(['Hồ sơ', 'Khám', 'Chẩn đoán', 'Điều trị']);
  await expect(page.locator('#timeline .timeline-card')).toHaveCount(1);
  await expect(page.locator('#visit-date')).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
  const originalDate = await page.locator('#visit-date').inputValue();
  await page.locator('#visit-date').fill('31/02/2026'); await page.locator('#visit-date').dispatchEvent('change');
  await expect(page.locator('#error')).toContainText('Ngày không hợp lệ');
  await expect(page.locator('#visit-date')).toHaveValue(originalDate);
  for (const slot of ['face', 'ios', 'xray', 'mri', 'ct']) await expect(page.locator(`#${slot}-visible`)).toBeDisabled();
  await page.locator('#format-help').click();
  await expect(page.locator('#help-dialog')).toBeVisible();
  await expect(page.locator('#help-dialog')).toContainText('DICOM Part 10');
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await page.screenshot({ path: '.runtime/workspace-empty.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('edits all medical tabs and keeps notes, files, visibility and thumbnails isolated by visit after reload', async ({ page }) => {
  await ready(page);
  await page.locator('[data-patient="name"]').fill('Người bệnh kiểm thử');
  await page.locator('[data-note="reason"]').fill('Nội dung khám ban đầu');
  await open(page, 'face', file('face-t0.ply'));
  for (const [tab, key, value] of [['exam', 'extraoral', 'Khám ngoài mặt T0'], ['diagnosis', 'primary', 'Chẩn đoán T0 do người dùng nhập'], ['treatment', 'plan', 'Kế hoạch T0']]) {
    await page.locator(`[data-tab="${tab}"]`).click(); await page.locator(`[data-note="${key}"]`).fill(value);
  }
  await page.locator('#face-opacity').fill('62');
  await page.locator('#face-visible').uncheck();
  await newVisit(page, 'Tái khám riêng', '2026-12-15');
  await expect(page.locator('#source-count')).toHaveText('0 / 5');
  await expect(page.locator('[data-note="plan"]')).toHaveValue('');
  await page.locator('[data-note="plan"]').fill('Kế hoạch T1');
  await open(page, 'ios', file('ios-t1.ply'));
  await page.locator('#save-now').click();
  await expect(page.locator('#loading-state')).toBeHidden();
  await page.reload(); await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#visit-title')).toHaveValue('Tái khám riêng');
  await expect(page.locator('#ios-info')).toContainText('ios-t1.ply');
  await page.locator('[data-tab="treatment"]').click();
  await expect(page.locator('[data-note="plan"]')).toHaveValue('Kế hoạch T1');
  await page.locator('[data-visit]').first().click();
  await expect(page.locator('#visit-title')).toHaveValue('Khám ban đầu');
  await expect(page.locator('#face-info')).toContainText('face-t0.ply');
  await expect(page.locator('#ios-info')).not.toContainText('ios-t1.ply');
  await expect(page.locator('#face-visible')).not.toBeChecked();
  await expect(page.locator('#face-opacity')).toHaveValue('62');
  await expect(page.locator('[data-note="plan"]')).toHaveValue('Kế hoạch T0');
  await page.locator('[data-tab="diagnosis"]').click();
  await expect(page.locator('[data-note="primary"]')).toHaveValue('Chẩn đoán T0 do người dùng nhập');
  await page.locator('[data-tab="record"]').click();
  await expect(page.locator('[data-note="reason"]')).toHaveValue('Nội dung khám ban đầu');
  await expect(page.locator('#timeline .timeline-card').first().locator('img')).toBeVisible();
});

test('source compositor renders Face Scan above IOS above CT and preserves lower layers when toggled', async ({ page }) => {
  await ready(page);
  await open(page, 'ct', file('ct.dcm', dicomFixture()));
  await open(page, 'ios', file('ios-blue.ply', flatPly(0, 0, 255, 0.2)));
  await open(page, 'face', file('face-red.ply', flatPly(255, 0, 0, 0)));
  await expect(page.locator('#layer-order .layer-chip')).toHaveText(['Face Scan', 'IOS', 'CT Scan']);
  let color = await centerPixel(page); expect(color[0]).toBeGreaterThan(color[2] + 30);
  await page.locator('#face-visible').uncheck();
  color = await centerPixel(page); expect(color[2]).toBeGreaterThan(color[0] + 30);
  await page.locator('#ios-visible').uncheck();
  await expect(page.locator('#stat-source')).toHaveText('CT Scan');
  await page.locator('#face-visible').check(); await page.locator('#ios-visible').check();
  await page.getByRole('button', { name: 'Chia đôi', exact: true }).click();
  await expect(page.locator('#split-controls')).toBeVisible();
  await expect(page.locator('#split-label')).toHaveText('Face Scan / IOS');
  await page.locator('#split-ratio').fill('65');
  await page.getByRole('button', { name: 'Xếp lớp', exact: true }).click();
  for (const name of ['Di chuyển', 'Thu phóng', 'Xoay', 'Đặt lại góc nhìn']) await page.getByRole('button', { name, exact: true }).click();
  await page.locator('#wireframe').check();
  await expect(page.locator('#error')).toBeHidden();
});

test('reads PNG, JPEG, WebP, BMP and TIFF X-ray previews from content signatures', async ({ page }) => {
  await ready(page);
  for (const [name, type] of [['xray.png', 'image/png'], ['xray.jpeg', 'image/jpeg'], ['xray.webp', 'image/webp']]) {
    const bytes = await page.evaluate((mime) => { const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32; const context = canvas.getContext('2d'); context.fillStyle = '#59a677'; context.fillRect(0, 0, 32, 32); return Array.from(Uint8Array.from(atob(canvas.toDataURL(mime).split(',')[1]), (c) => c.charCodeAt(0))); }, type);
    await open(page, 'xray', file(name, Buffer.from(bytes), type));
    await expect(page.locator('#xray-preview img')).toBeVisible();
  }
  const bmp = Buffer.alloc(58); bmp.write('BM'); bmp.writeUInt32LE(58, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(1, 18); bmp.writeInt32LE(1, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28); bmp.set([80, 150, 220, 0], 54);
  await open(page, 'xray', file('xray.bmp', bmp));
  await open(page, 'xray', file('xray.tiff', tiffFixture()));
  await expect(page.locator('#xray-info')).toContainText('32 × 32');
  await open(page, 'xray', file('multipage.tif', multiframeTiff()));
  await expect(page.locator('#xray-frame-label')).toHaveText('1 / 2');
  const firstPage = await page.locator('#xray-preview img').getAttribute('src');
  await page.locator('#xray-frame').fill('2'); await page.locator('#xray-frame').dispatchEvent('change');
  await expect(page.locator('#xray-frame-label')).toHaveText('2 / 2');
  await expect(page.locator('#xray-preview img')).not.toHaveAttribute('src', firstPage);
});

test('storage failure rolls back a replacement and preserves the original file after reload', async ({ page }) => {
  await ready(page); await open(page, 'face', file('original.ply'));
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'files') throw new DOMException('Synthetic quota error', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await page.locator('#face-file').setInputFiles(file('replacement.ply', flatPly(0, 0, 255)));
  await expect(page.locator('#error')).toContainText('Bộ nhớ thiết bị đã đầy');
  await expect(page.locator('#face-info')).toContainText('original.ply');
  await page.reload(); await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#face-info')).toContainText('original.ply');
  await expect(page.locator('#face-info')).toContainText('4 đỉnh');
});

test('DICOM multiframe controls, windowing and MRI modality survive a reload without uploading patient data', async ({ page }) => {
  await ready(page);
  const outgoing = []; page.on('request', (request) => { if (request.method() !== 'GET' || !request.url().startsWith('http://127.0.0.1:4173/')) outgoing.push(request.url()); });
  await open(page, 'ct', file('scan-without-extension', dicomFixture({ frames: 3, signed: true })));
  await expect(page.locator('#ct-frame-label')).toHaveText('1 / 3');
  const thumbnail = await page.locator('#ct-preview img').getAttribute('src');
  await page.locator('#ct-frame').fill('3'); await page.locator('#ct-frame').dispatchEvent('change');
  await expect(page.locator('#ct-frame-label')).toHaveText('3 / 3');
  await expect(page.locator('#ct-preview img')).not.toHaveAttribute('src', thumbnail);
  await page.locator('#ct-dicom summary').click();
  await page.locator('#ct-window').fill('800'); await page.locator('#ct-window').dispatchEvent('change');
  await expect(page.locator('#ct-window')).toHaveValue('800');
  await open(page, 'mri', file('mri.ima', dicomFixture({ modality: 'MR', photometric: 'MONOCHROME1' })));
  await expect(page.locator('#mri-metadata')).toContainText('MR · MONOCHROME1');
  await page.reload(); await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#ct-frame-label')).toHaveText('3 / 3');
  await expect(page.locator('#ct-window')).toHaveValue('800');
  expect(outgoing).toEqual([]);
});

for (const [name, syntax] of [['RLE', '1.2.840.10008.1.2.5'], ['JPEG lossless', '1.2.840.10008.1.2.4.70'], ['JPEG-LS', '1.2.840.10008.1.2.4.80'], ['JPEG 2000', '1.2.840.10008.1.2.4.90']]) {
  test(`browser decodes ${name} DICOM with the local WASM codec`, async ({ page }) => {
    await ready(page);
    await open(page, 'ct', file('compressed.dcm', await compressedDicom(syntax)));
    await expect(page.locator('#ct-metadata')).toContainText(syntax);
    await expect(page.locator('#ct-preview img')).toBeVisible();
  });
}

test('invalid replacement preserves the original file and invalid archives do not add records', async ({ page }) => {
  await ready(page); await open(page, 'face', file('valid.ply'));
  await page.locator('#face-file').setInputFiles(file('broken.ply', Buffer.from('broken')));
  await expect(page.locator('#error')).toBeVisible();
  await expect(page.locator('#face-info')).toContainText('valid.ply');
  await expect(page.locator('#face-visible')).toBeChecked();
  await page.locator('#ct-file').setInputFiles(file('false.dcm', Buffer.from(tetrahedron)));
  await expect(page.locator('#error')).toContainText('DICOM Part 10');
  await expect(page.locator('#source-count')).toHaveText('1 / 5');
  await page.locator('#import-record').setInputFiles(file('broken.zip', Buffer.from('no zip')));
  await expect(page.locator('#error')).toBeVisible();
  await expect(page.locator('#record-picker option')).toHaveCount(1);
  await page.getByRole('button', { name: 'Xóa Face Scan', exact: true }).click();
  await expect(page.locator('#source-count')).toHaveText('0 / 5');
  await page.reload(); await expect(page.locator('#loading-state')).toBeHidden();
  await expect(page.locator('#face-visible')).toBeDisabled();
});

test('exports and restores a complete record, while keeping patients independent', async ({ page }, testInfo) => {
  await ready(page);
  await page.locator('[data-patient="name"]').fill('Hồ sơ xuất nhập');
  await page.locator('[data-note="reason"]').fill('Ghi chú cần khôi phục');
  await open(page, 'face', file('saved.ply'));
  await newVisit(page, 'Mốc thứ hai', await page.locator('#visit-date').inputValue());
  await open(page, 'ct', file('saved.dcm', dicomFixture()));
  const downloadEvent = page.waitForEvent('download'); await page.locator('#export-record').click();
  const download = await downloadEvent; const path = testInfo.outputPath('backup.facecare.zip'); await download.saveAs(path);
  await expect(page.locator('#loading-state')).toBeHidden();
  await page.locator('#import-record').setInputFiles(path);
  await expect(page.locator('#record-picker option')).toHaveCount(2);
  await expect(page.locator('#timeline .timeline-card')).toHaveCount(2);
  await expect(page.locator('#timeline .timeline-card').first()).toContainText('Khám ban đầu');
  await expect(page.locator('#timeline .timeline-card').nth(1)).toContainText('Mốc thứ hai');
  await expect(page.locator('#face-info')).toContainText('saved.ply');
  await expect(page.locator('[data-note="reason"]')).toHaveValue('Ghi chú cần khôi phục');
  await page.locator('#new-record').click(); await page.locator('#new-record-form [name="name"]').fill('Người bệnh khác');
  await page.getByRole('button', { name: 'Tạo bệnh án', exact: true }).click();
  await expect(page.locator('#header-name')).toHaveText('Người bệnh khác');
  await expect(page.locator('#source-count')).toHaveText('0 / 5');
  await expect(page.locator('#timeline .timeline-card')).toHaveCount(1);
  await expect(page.locator('[data-note="reason"]')).toHaveValue('');
});

test('mobile layout remains usable without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await ready(page);
  await open(page, 'face', file('mobile.ply'));
  await page.getByRole('tab', { name: 'Chẩn đoán', exact: true }).click();
  await page.locator('[data-note="primary"]').fill('Ghi chú trên điện thoại');
  await page.locator('#save-now').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.runtime/workspace-mobile.png', fullPage: true });
});

const faceFile = fileURLToPath(new URL('../Resting.ply', import.meta.url));
const iosFile = fileURLToPath(new URL('../Upper.ply', import.meta.url));
test('real PLY scans render and generate actual source/timeline thumbnails', async ({ page }) => {
  test.skip(!existsSync(faceFile) || !existsSync(iosFile), 'Local scans are excluded from the repository.');
  test.setTimeout(120000); await ready(page);
  await page.setViewportSize({ width: 1713, height: 1133 });
  await open(page, 'face', faceFile); await open(page, 'ios', iosFile);
  await expect(page.locator('#face-info')).toContainText('131.735 đỉnh');
  await expect(page.locator('#ios-info')).toContainText('228.534 đỉnh');
  await expect(page.locator('#stat-points')).toHaveText('360.269 đỉnh 3D');
  await expect(page.locator('#timeline img')).toBeVisible();
  await page.screenshot({ path: '.runtime/workspace-real.png', fullPage: true });
});
