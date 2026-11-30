import codecs from 'dcmjs-codecs';
import UTIF from 'utif2';
import { fileURLToPath } from 'node:url';

const { Transcoder, NativeCodecs } = codecs;
export function dicomFixture({ frames = 1, modality = 'CT', photometric = 'MONOCHROME2', signed = false, syntax = '1.2.840.10008.1.2.1' } = {}) {
  const pixels = signed ? new Int16Array(32 * 32 * frames) : new Uint16Array(32 * 32 * frames);
  for (let frame = 0; frame < frames; frame++) for (let i = 0; i < 1024; i++) pixels[frame * 1024 + i] = (i % 32) * 30 + frame * 180 - (signed ? 400 : 0);
  const transcoder = new Transcoder({
    SOPClassUID: modality === 'MR' ? '1.2.840.10008.5.1.4.1.1.4' : '1.2.840.10008.5.1.4.1.1.2',
    SOPInstanceUID: '2.25.321001', StudyInstanceUID: '2.25.321002', SeriesInstanceUID: '2.25.321003',
    PatientName: 'SYNTHETIC^PHANTOM', PatientID: 'TEST-ONLY', Modality: modality,
    Rows: 32, Columns: 32, SamplesPerPixel: 1, PhotometricInterpretation: photometric,
    NumberOfFrames: frames, BitsAllocated: 16, BitsStored: 16, HighBit: 15, PixelRepresentation: signed ? 1 : 0,
    PixelSpacing: [0.5, 0.5], RescaleSlope: 1, RescaleIntercept: 0, WindowWidth: 1200, WindowCenter: 450,
    PixelData: [pixels.buffer], _vrMap: { PixelData: 'OW' },
  }, syntax);
  return Buffer.from(transcoder.getDicomPart10());
}

let initialized;
export async function compressedDicom(syntax) {
  initialized ??= NativeCodecs.initializeAsync({ webAssemblyModulePathOrUrl: fileURLToPath(new URL('../node_modules/dcmjs-codecs/build/dcmjs-native-codecs.wasm', import.meta.url)) });
  await initialized;
  // Buffer offsets are normalized explicitly because Buffer may use a shared pool.
  const source = dicomFixture();
  const image = new Transcoder(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength));
  image.transcode(syntax);
  return Buffer.from(image.getDicomPart10());
}

export function tiffFixture() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < pixels.length; i += 4) { pixels[i] = 170; pixels[i + 1] = 180; pixels[i + 2] = 200; pixels[i + 3] = 255; }
  return Buffer.from(UTIF.encodeImage(pixels, 32, 32));
}

export function multiframeTiff() {
  const pages = [0, 1].map(() => ({ t256: [16], t257: [16], t258: [8, 8, 8, 8], t259: [1], t262: [2], t273: [0], t277: [4], t278: [16], t279: [1024], t284: [1], t338: [2] }));
  const headerSize = UTIF.encode(pages).byteLength;
  pages[0].t273 = [headerSize]; pages[1].t273 = [headerSize + 1024];
  const header = new Uint8Array(UTIF.encode(pages)), output = new Uint8Array(headerSize + 2048);
  output.set(header);
  for (let page = 0; page < 2; page++) for (let i = 0; i < 1024; i += 4) output.set(page ? [20, 20, 220, 255] : [220, 20, 20, 255], headerSize + page * 1024 + i);
  return Buffer.from(output);
}

export function flatPly(red, green, blue, z = 0) {
  return Buffer.from(`ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n-1 -1 ${z} ${red} ${green} ${blue}\n1 -1 ${z} ${red} ${green} ${blue}\n0 1 ${z} ${red} ${green} ${blue}\n3 0 1 2\n`);
}
