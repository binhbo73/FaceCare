import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parsePly } from '../src/ply.js';
import { asciiBuffer, binaryTriangle, tetrahedron } from './fixtures.js';

test('reads colored ASCII geometry and triangulation', () => {
  const model = parsePly(asciiBuffer(tetrahedron));
  assert.equal(model.vertices, 4);
  assert.equal(model.triangles, 4);
  assert.equal(model.geometry.getAttribute('color').count, 4);
  assert.ok(model.geometry.boundingSphere.radius > 0);
  model.geometry.dispose();
});

for (const littleEndian of [true, false]) {
  test(`reads ${littleEndian ? 'little' : 'big'} endian binary PLY`, () => {
    const model = parsePly(binaryTriangle(littleEndian));
    assert.equal(model.vertices, 3);
    assert.equal(model.triangles, 1);
    model.geometry.dispose();
  });
}

test('reads a point cloud without faces', () => {
  const model = parsePly(asciiBuffer('ply\nformat ascii 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n1 1 1\n'));
  assert.equal(model.vertices, 2);
  assert.equal(model.triangles, 0);
  model.geometry.dispose();
});

test('rejects malformed, unsupported, empty and non-finite geometry', () => {
  for (const text of ['not ply', tetrahedron.replace('end_header', 'missing_header'),
    tetrahedron.replace('ascii 1.0', 'ascii 2.0'), tetrahedron.replace('vertex 4', 'vertex 0'),
    tetrahedron.replace('-1 -1 0', 'NaN -1 0'), tetrahedron.replace('3 2 0 3', '3 2 0 999')]) {
    assert.throws(() => parsePly(asciiBuffer(text)));
  }
});

test('rejects truncated ASCII and binary files', () => {
  assert.throws(() => parsePly(asciiBuffer(tetrahedron.slice(0, tetrahedron.indexOf('-1 -1 0') + 8))));
  assert.throws(() => parsePly(binaryTriangle(true).slice(0, -5)));
});

for (const [name, vertices, triangles] of [['Resting.ply', 131735, 262438], ['Upper.ply', 228534, 456239]]) {
  const path = new URL(`../${name}`, import.meta.url);
  test(`reads local ${name} with vertex colors`, { skip: !existsSync(path) }, () => {
    const bytes = readFileSync(path);
    const model = parsePly(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    assert.equal(model.vertices, vertices);
    assert.equal(model.triangles, triangles);
    assert.ok(model.geometry.hasAttribute('color'));
    model.geometry.dispose();
  });
}
