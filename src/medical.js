import imaging from 'dcmjs-imaging';
import wasmUrl from 'dcmjs-imaging/build/dcmjs-native-codecs.wasm?url';

const { DicomImage, NativePixelDecoder, WindowLevel } = imaging;
let codecs;

export function isDicom(buffer) {
  return buffer.byteLength >= 132 && new TextDecoder().decode(new Uint8Array(buffer, 128, 4)) === 'DICM';
}

export async function decodeDicom(buffer) {
  if (!isDicom(buffer)) throw new Error('Cần file DICOM Part 10 có dữ liệu ảnh, kể cả file không có đuôi. DICOMDIR, PDF và dữ liệu thô không được coi là ảnh.');
  const image = new DicomImage(buffer);
  const width = Number(image.getWidth());
  const height = Number(image.getHeight());
  const frames = Number(image.getNumberOfFrames());
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 32_000_000 || !Number.isInteger(frames) || frames < 1) {
    throw new Error('DICOM không có ảnh hợp lệ hoặc vượt giới hạn 32 triệu pixel mỗi khung.');
  }
  const syntax = image.getTransferSyntaxUid();
  if (!['1.2.840.10008.1.2', '1.2.840.10008.1.2.1', '1.2.840.10008.1.2.2', '1.2.840.10008.1.2.1.99'].includes(syntax)) {
    codecs ??= NativePixelDecoder.initializeAsync({ webAssemblyModulePathOrUrl: wasmUrl }).catch((error) => { codecs = undefined; throw error; });
    await codecs;
  }
  return {
    kind: 'dicom', width, height, frames, image,
    modality: String(image.getElement('Modality') || 'Không ghi'), syntax,
    spacing: image.getElement('PixelSpacing'),
    photometric: String(image.getElement('PhotometricInterpretation') || ''),
    render(frame = 0, windowWidth, windowCenter) {
      if (!Number.isInteger(frame) || frame < 0 || frame >= frames) throw new Error('Số khung DICOM không hợp lệ.');
      const options = { frame, renderOverlays: false };
      if (Number.isFinite(windowWidth) && windowWidth >= 1 && Number.isFinite(windowCenter)) options.windowLevel = new WindowLevel(windowWidth, windowCenter);
      const result = image.render(options);
      return { width: result.width, height: result.height, rgba: new Uint8ClampedArray(result.pixels),
        windowWidth: result.windowLevel?.getWindow(), windowCenter: result.windowLevel?.getLevel() };
    },
  };
}
