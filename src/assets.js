import { parsePly, MAX_FILE_SIZE } from './ply.js';
import { isDicom, decodeDicom } from './medical.js';

export function pixelCanvas(result) {
  const canvas = document.createElement('canvas');
  canvas.width = result.width;
  canvas.height = result.height;
  canvas.getContext('2d').putImageData(new ImageData(result.rgba, result.width, result.height), 0, 0);
  return canvas;
}

export async function decodeAsset(slot, file) {
  if (!file.size || file.size > MAX_FILE_SIZE) throw new Error('Mỗi file phải có dữ liệu và không vượt quá 100 MB.');
  const buffer = await file.arrayBuffer();
  const prefix = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)));
  if (slot === 'face' || slot === 'ios') {
    if (!/^ply\r?\n/.test(prefix)) throw new Error('Nguồn này cần mô hình PLY ASCII hoặc Binary, không phải ảnh 2D.');
    return { kind: 'mesh', ...parsePly(buffer), frames: 1 };
  }
  if (isDicom(buffer)) {
    const model = await decodeDicom(buffer);
    const first = model.render(0);
    model.canvas = pixelCanvas(first);
    model.windowWidth = first.windowWidth;
    model.windowCenter = first.windowCenter;
    return model;
  }
  if (slot === 'ct' || slot === 'mri') throw new Error('MRI và CT cần ảnh DICOM Part 10 (.dcm, .dicom, .ima hoặc không có đuôi). File NIfTI, ZIP và DICOMDIR chưa được hỗ trợ.');
  const bytes = new Uint8Array(buffer);
  const tiff = (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 42) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[3] === 42);
  if (tiff) {
    const { default: UTIF } = await import('utif2');
    const pages = UTIF.decode(buffer);
    if (!pages.length) throw new Error('File TIFF không có trang ảnh.');
    const render = (frame) => {
      const page = pages[frame];
      const width = Number(page.t256?.[0]), height = Number(page.t257?.[0]);
      if (!(width > 0 && height > 0) || width * height > 32_000_000) throw new Error('Kích thước ảnh TIFF vượt giới hạn 32 triệu pixel.');
      UTIF.decodeImage(buffer, page);
      return { width: page.width, height: page.height, rgba: new Uint8ClampedArray(UTIF.toRGBA8(page)) };
    };
    const first = render(0);
    return { kind: 'tiff', width: first.width, height: first.height, frames: pages.length, render, canvas: pixelCanvas(first) };
  }
  let type;
  if (bytes[0] === 137 && prefix.slice(1, 4) === 'PNG') type = 'image/png';
  else if (bytes[0] === 255 && bytes[1] === 216) type = 'image/jpeg';
  else if (prefix.startsWith('BM')) type = 'image/bmp';
  else if (prefix.startsWith('RIFF') && prefix.slice(8, 12) === 'WEBP') type = 'image/webp';
  else throw new Error('Ảnh X-quang hỗ trợ PNG, JPEG, TIFF, BMP, WebP hoặc DICOM. Nội dung file không khớp các định dạng này.');
  const bitmap = await createImageBitmap(new Blob([buffer], { type }));
  if (bitmap.width * bitmap.height > 32_000_000) { bitmap.close(); throw new Error('Ảnh vượt giới hạn 32 triệu pixel.'); }
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return { kind: 'image', width: canvas.width, height: canvas.height, frames: 1, canvas };
}
