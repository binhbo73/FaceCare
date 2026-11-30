import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

export const MAX_FILE_SIZE = 100 * 1024 * 1024;

export function parsePly(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength > MAX_FILE_SIZE) {
    throw new Error('Vui lòng chọn file PLY nhỏ hơn hoặc bằng 100 MB.');
  }
  const prefix = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 65536)));
  const end = /^end_header[ \t]*\r?\n/m.exec(prefix);
  if (!/^ply\r?\n/.test(prefix) || !end) {
    throw new Error('File không có cấu trúc PLY hợp lệ hoặc header quá dài.');
  }
  const header = prefix.slice(0, end.index);
  if (!/^format (ascii|binary_little_endian|binary_big_endian) 1\.0\r?$/m.test(header)) {
    throw new Error('Định dạng PLY chưa được hỗ trợ. Dùng PLY ASCII hoặc Binary 1.0.');
  }
  const vertexMatch = /^element vertex (\d+)\r?$/m.exec(header);
  const faceMatch = /^element face (\d+)\r?$/m.exec(header);
  const vertices = Number(vertexMatch?.[1] ?? 0);
  const faces = Number(faceMatch?.[1] ?? 0);
  if (!Number.isSafeInteger(vertices) || vertices < 1 || vertices > 5_000_000 || faces > 10_000_000) {
    throw new Error('Số đỉnh hoặc số mặt trong file PLY không hợp lệ hoặc quá lớn.');
  }

  let geometry;
  try {
    geometry = new PLYLoader().parse(buffer);
    const positions = geometry.getAttribute('position');
    if (!positions || !positions.count || !positions.array.every(Number.isFinite)) {
      throw new Error('Mô hình chứa tọa độ không hợp lệ hoặc dữ liệu bị thiếu.');
    }
    const indices = geometry.getIndex();
    const triangleCount = indices ? indices.count / 3 : (faces ? positions.count / 3 : 0);
    if ((indices && !indices.array.every((index) => index < positions.count)) ||
        ((indices || !faces) && positions.count !== vertices) ||
        (faces && (triangleCount < faces || !Number.isInteger(triangleCount)))) {
      throw new Error('Dữ liệu PLY không đầy đủ so với header.');
    }
    const colors = geometry.getAttribute('color');
    if (colors && !colors.array.every(Number.isFinite)) {
      throw new Error('Mô hình chứa dữ liệu màu không hợp lệ.');
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    if (!Number.isFinite(geometry.boundingSphere.radius)) {
      throw new Error('Kích thước mô hình không hợp lệ.');
    }
    if (faces && !geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    return { geometry, vertices, triangles: triangleCount };
  } catch (error) {
    geometry?.dispose();
    throw new Error(error instanceof RangeError ? 'File PLY bị thiếu dữ liệu hoặc vượt giới hạn bộ nhớ.' :
      (error.message || 'Không thể đọc file PLY. File có thể bị hỏng.'));
  }
}
