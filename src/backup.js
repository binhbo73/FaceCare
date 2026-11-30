import { zip, unzipSync, strToU8, strFromU8 } from 'fflate';
import { SOURCES, FIELDS, newRecord, newVisit, read, write, put, fileKey } from './records.js';

const MAX_ARCHIVE = 300 * 1024 * 1024;
export async function exportRecord(record, visits) {
  const contents = { 'facecare.json': strToU8(JSON.stringify({ format: 'facecare', version: 1, record, visits }, null, 2)) };
  let total = 0;
  for (const visit of visits) for (const source of SOURCES) if (visit.sources[source.id]) {
    const file = await read('files', fileKey(visit.id, source.id));
    if (!file) throw new Error(`Thiếu file ${source.name} tại ${visit.title}. Hãy tải lại file trước khi xuất.`);
    total += file.size;
    if (total > MAX_ARCHIVE) throw new Error('Bệnh án vượt giới hạn xuất 300 MB.');
    contents[`files/${visit.id}/${source.id}`] = new Uint8Array(await file.arrayBuffer());
  }
  const bytes = await new Promise((resolve, reject) => zip(contents, { level: 1 }, (error, data) => error ? reject(error) : resolve(data)));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const link = document.createElement('a'); link.href = url;
  link.download = `${record.code.replace(/[^\p{L}\p{N}_-]/gu, '_') || 'benh-an'}.facecare.zip`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function text(value, limit = 12000) { return typeof value === 'string' ? value.slice(0, limit) : ''; }
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error('Ngày trong bản sao không hợp lệ.');
  return value;
}
export async function importRecord(file) {
  if (file.size > MAX_ARCHIVE) throw new Error('Bản sao vượt giới hạn 300 MB.');
  let entries = 0, declaredSize = 0;
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (entry) => {
    entries++; declaredSize += entry.originalSize;
    if (entries > 2501 || entry.originalSize > 100 * 1024 * 1024 || declaredSize > MAX_ARCHIVE) throw new Error('Bản sao có quá nhiều file hoặc dung lượng giải nén vượt giới hạn.');
    return true;
  } });
  if (!archive['facecare.json'] || archive['facecare.json'].length > 10 * 1024 * 1024) throw new Error('Không tìm thấy manifest bệnh án FaceCare hợp lệ.');
  const manifest = JSON.parse(strFromU8(archive['facecare.json']));
  if (manifest.format !== 'facecare' || manifest.version !== 1 || !manifest.record || !Array.isArray(manifest.visits) || !manifest.visits.length || manifest.visits.length > 500) throw new Error('Đây không phải bản sao bệnh án FaceCare phiên bản 1.');
  const record = { ...newRecord(text(manifest.record.name, 100)), code: text(manifest.record.code, 50),
    birthDate: manifest.record.birthDate ? date(manifest.record.birthDate) : '', sex: ['Nam', 'Nữ', 'Khác'].includes(manifest.record.sex) ? manifest.record.sex : '' };
  const visits = [], operations = [put('records', record)];
  for (const original of manifest.visits) {
    const visit = newVisit(record.id, text(original.title, 100) || 'Lần khám', date(original.date));
    // Preserve chronology when several encounters share a date; importing must not reorder them.
    if (typeof original.createdAt === 'string' && Number.isFinite(Date.parse(original.createdAt))) visit.createdAt = new Date(original.createdAt).toISOString();
    if (typeof original.updatedAt === 'string' && Number.isFinite(Date.parse(original.updatedAt))) visit.updatedAt = new Date(original.updatedAt).toISOString();
    for (const [tab, fields] of Object.entries(FIELDS)) for (const [key] of fields) visit.notes[tab][key] = text(original.notes?.[tab]?.[key]);
    for (const source of SOURCES) {
      const metadata = original.sources?.[source.id]; if (!metadata) continue;
      const content = archive[`files/${original.id}/${source.id}`];
      if (!content?.length) throw new Error(`Bản sao thiếu file ${source.name}. Chưa nhập bệnh án.`);
      const name = text(metadata.name, 200) || `${source.id}.dcm`;
      const frames = Number.isInteger(metadata.frames) && metadata.frames > 0 ? metadata.frames : 1;
      visit.sources[source.id] = { name, size: content.byteLength, type: text(metadata.type, 100), kind: text(metadata.kind, 20),
        visible: Boolean(metadata.visible), opacity: Math.max(0, Math.min(1, Number(metadata.opacity) || 0)), frames,
        frame: Number.isInteger(metadata.frame) && metadata.frame >= 0 && metadata.frame < frames ? metadata.frame : 0,
        vertices: Number(metadata.vertices) || 0, triangles: Number(metadata.triangles) || 0,
        width: Number(metadata.width) || 0, height: Number(metadata.height) || 0,
        windowWidth: Number.isFinite(metadata.windowWidth) ? metadata.windowWidth : undefined,
        windowCenter: Number.isFinite(metadata.windowCenter) ? metadata.windowCenter : undefined,
        thumb: typeof metadata.thumb === 'string' && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(metadata.thumb) && metadata.thumb.length < 1_000_000 ? metadata.thumb : '' };
      operations.push({ store: 'files', key: fileKey(visit.id, source.id), value: new File([content], name, { type: text(metadata.type, 100) }) });
    }
    visits.push(visit); operations.push(put('visits', visit));
  }
  await write(operations); return { record, visits };
}
