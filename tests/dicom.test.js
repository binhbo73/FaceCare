import { test } from 'node:test';
import assert from 'node:assert/strict';
import imaging from 'dcmjs-imaging';
import { fileURLToPath } from 'node:url';
import { dicomFixture, compressedDicom } from './medical-fixtures.js';
const { DicomImage, NativePixelDecoder } = imaging;
const asBuffer = (buffer) => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

test('decodes synthetic signed, multiframe and MONOCHROME1 DICOM pixels', () => {
  for (const signed of [false, true]) for (const photometric of ['MONOCHROME1', 'MONOCHROME2']) {
    const image = new DicomImage(asBuffer(dicomFixture({ signed, photometric, frames: 3 })));
    assert.equal(Number(image.getNumberOfFrames()), 3);
    const first = image.render({ frame: 0 }), last = image.render({ frame: 2 });
    assert.equal(first.width, 32); assert.equal(first.pixels.byteLength, 32 * 32 * 4);
    assert.notDeepEqual(new Uint8Array(first.pixels), new Uint8Array(last.pixels));
    const rgba = new Uint8Array(first.pixels);
    if (photometric === 'MONOCHROME1') assert.ok(rgba[0] > rgba[31 * 4]);
    else assert.ok(rgba[0] < rgba[31 * 4]);
    assert.equal(image.getElement('PixelSpacing')[0], 0.5);
  }
});

test('decodes generated RLE, JPEG lossless, JPEG-LS and JPEG 2000 files', async () => {
  await NativePixelDecoder.initializeAsync({ webAssemblyModulePathOrUrl: fileURLToPath(new URL('../node_modules/dcmjs-imaging/build/dcmjs-native-codecs.wasm', import.meta.url)) });
  const expected = new Uint8Array(new DicomImage(asBuffer(dicomFixture())).render().pixels);
  for (const syntax of ['1.2.840.10008.1.2.5', '1.2.840.10008.1.2.4.70', '1.2.840.10008.1.2.4.80', '1.2.840.10008.1.2.4.90']) {
    const buffer = await compressedDicom(syntax);
    const image = new DicomImage(asBuffer(buffer));
    assert.equal(image.getTransferSyntaxUid(), syntax);
    const result = image.render();
    assert.equal(result.width, 32); assert.equal(result.height, 32);
    assert.ok(new Set(new Uint8Array(result.pixels)).size > 10);
    assert.deepEqual(new Uint8Array(result.pixels), expected);
  }
});
