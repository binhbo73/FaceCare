export const tetrahedron = `ply
format ascii 1.0
element vertex 4
property float x
property float y
property float z
property uchar red
property uchar green
property uchar blue
element face 4
property list uchar int vertex_indices
end_header
-1 -1 0 230 150 120
1 -1 0 230 150 120
0 1 0 240 180 150
0 0 1.5 210 140 100
3 0 2 1
3 0 1 3
3 1 2 3
3 2 0 3
`;

export const asciiBuffer = (text) => new TextEncoder().encode(text).buffer;

export function binaryTriangle(littleEndian) {
  const header = asciiBuffer(`ply\nformat binary_${littleEndian ? 'little' : 'big'}_endian 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n`);
  const buffer = new ArrayBuffer(header.byteLength + 36 + 13);
  new Uint8Array(buffer).set(new Uint8Array(header));
  const view = new DataView(buffer);
  const points = [-1, -1, 0, 1, -1, 0, 0, 1, 0];
  let offset = header.byteLength;
  for (const point of points) { view.setFloat32(offset, point, littleEndian); offset += 4; }
  view.setUint8(offset++, 3);
  for (const index of [0, 1, 2]) { view.setInt32(offset, index, littleEndian); offset += 4; }
  return buffer;
}
