import './style.css';
import { ModelViewer } from './viewer.js';
import { decodeAsset, pixelCanvas } from './assets.js';
import { SOURCES, FIELDS, newRecord, newVisit, today, sortedVisits, read, write, put, fileKey } from './records.js';
import { icon } from './icons.js';

const $ = (selector) => document.querySelector(selector);
const escape = (value = '') => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const number = new Intl.NumberFormat('vi-VN');
const formatDate = (date) => date ? date.split('-').reverse().join('/') : 'Chưa có ngày';
const tabNames = { record: 'Hồ sơ', exam: 'Khám', diagnosis: 'Chẩn đoán', treatment: 'Điều trị' };
let records = [], visits = [], record, visit, viewer, activeTab = 'record', busy = true;
let revision = 0, savedRevision = 0, saveTimer, pendingSave = Promise.resolve();

$('#app').innerHTML = `
  <header class="app-header">
    <a class="brand" href="/">${icon('teeth')}<span>FaceCare<small>HỒ SƠ & TIẾN TRÌNH 3D</small></span></a>
    <div class="patient-summary"><span class="patient-avatar">${icon('face')}</span><div><strong id="header-name">Bệnh án mới</strong><span id="header-code">Đang mở hồ sơ…</span></div></div>
    <nav class="header-actions" aria-label="Quản lý hồ sơ"><label class="record-select"><span class="sr-only">Chọn bệnh án</span><select id="record-picker" aria-label="Chọn bệnh án"></select></label><button class="button" id="new-record">${icon('plus')}<span>Bệnh án mới</span></button><button class="icon-button" id="format-help" aria-label="Hướng dẫn định dạng" title="Hướng dẫn định dạng">${icon('info')}</button></nav>
  </header>
  <main>
    <div class="workspace-heading"><div><span class="section-kicker">KHÔNG GIAN BỆNH ÁN</span><h1>Tiến trình điều trị 3D</h1></div><div class="save-status" id="save-status" role="status">Đang mở bộ nhớ thiết bị…</div></div>
    <div class="workspace">
      <aside class="sources panel" aria-labelledby="sources-title"><div class="panel-heading"><h2 id="sources-title">${icon('layers')}Nguồn dữ liệu</h2><span id="source-count" class="badge">0 / 5</span></div><p class="panel-subtitle">File của lần khám đang chọn</p><div class="source-list">${SOURCES.map((source) => `
        <section class="source-card" data-source="${source.id}">
          <div class="source-heading"><span class="source-symbol">${icon(source.icon)}</span><div><h3>${source.name}</h3><p>${source.label}</p></div><label class="toggle"><input type="checkbox" id="${source.id}-visible" aria-label="Hiện ${source.name}" data-unavailable="true" disabled/><span></span></label></div>
          <button class="preview" id="${source.id}-preview" aria-label="Xem riêng ${source.name}" disabled data-unavailable="true"><img alt="Xem trước ${source.name}" hidden/><span class="preview-placeholder">${icon(source.icon)}<span>Chưa có dữ liệu</span></span></button>
          <p class="file-info" id="${source.id}-info">${source.formats}</p>
          <div class="source-actions"><label class="upload-button" for="${source.id}-file">${icon('upload')}<span>Tải file</span><input id="${source.id}-file" type="file" ${source.accept ? `accept="${source.accept}"` : ''}/></label><button class="remove-button icon-button" data-remove="${source.id}" aria-label="Xóa ${source.name}" title="Xóa file tại mốc này" hidden>${icon('trash')}</button><span class="visibility-label" id="${source.id}-visibility">Chưa tải</span></div>
          <div class="source-settings" id="${source.id}-settings" hidden><label class="opacity-label" for="${source.id}-opacity">Độ hiển thị <output id="${source.id}-opacity-value">100%</output></label><input type="range" id="${source.id}-opacity" min="0" max="100" value="100" aria-label="Độ hiển thị ${source.name}"/><div class="frame-controls" id="${source.id}-frames" hidden><label for="${source.id}-frame">Khung / lát ảnh <output id="${source.id}-frame-label"></output></label><input id="${source.id}-frame" type="range" min="1" max="1" value="1" aria-label="Khung ảnh ${source.name}"/></div><details class="dicom-details" id="${source.id}-dicom" hidden><summary>Thông tin và cửa sổ DICOM</summary><p id="${source.id}-metadata"></p><div class="window-fields"><label>Độ rộng cửa sổ<input id="${source.id}-window" type="number" min="1" step="any"/></label><label>Tâm cửa sổ<input id="${source.id}-level" type="number" step="any"/></label></div><button class="text-button" data-window-reset="${source.id}">Cửa sổ tự động</button></details></div>
        </section>`).join('')}</div><p class="local-note">Lưu trên thiết bị này · Không gửi file lên máy chủ</p></aside>

      <section class="viewer-panel" aria-label="Khung nhìn y khoa">
        <div class="viewer-stage" id="canvas-wrap"><div id="viewport"></div>
          <div class="view-toolbar" role="group" aria-label="Chế độ xem"><button class="mode-button active" data-mode="overlay" aria-pressed="true">${icon('layers')}Xếp lớp</button><button class="mode-button" data-mode="split" aria-pressed="false">${icon('split')}Chia đôi</button></div>
          <div class="visit-badge" id="viewer-visit">Khám ban đầu</div>
          <div class="empty-state" id="empty-state"><div class="empty-illustration">${icon('face')}</div><span class="section-kicker">MỖI MỐC KHÁM, MỘT GÓC NHÌN</span><h2>Hành trình điều trị<br>bắt đầu từ dữ liệu.</h2><p>Tải mô hình hoặc ảnh y khoa từ cột bên trái.<br>Mỗi file được lưu riêng cho lần khám đang chọn.</p></div>
          <div class="vertical-tools" role="group" aria-label="Công cụ góc nhìn"><button class="icon-button active" data-tool="rotate" aria-label="Xoay" title="Xoay">${icon('rotate')}</button><button class="icon-button" data-tool="zoom" aria-label="Thu phóng" title="Thu phóng">${icon('zoom')}</button><button class="icon-button" data-tool="pan" aria-label="Di chuyển" title="Di chuyển">${icon('pan')}</button><span></span><button class="icon-button" id="reset-view" aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn">${icon('reset')}</button></div>
          <div class="split-controls" id="split-controls" hidden><label class="sr-only" for="split-ratio">Vị trí chia đôi</label><input id="split-ratio" type="range" min="10" max="90" value="50"/><span id="split-label"></span></div>
          <div class="viewport-caption"><span id="stat-source">Chưa có nguồn đang hiện</span><span id="stat-points"></span></div>
          <div class="loading-state" id="loading-state" role="status" hidden><span class="spinner"></span><span>Đang xử lý dữ liệu…</span></div>
        </div>
        <div class="layer-bar"><span>Ưu tiên lớp</span><div id="layer-order"></div><label class="wireframe-toggle"><input type="checkbox" id="wireframe"/>Lưới 3D</label></div>
        <p class="viewer-note" id="viewer-note">Xoay: kéo chuột · Thu phóng: con lăn · Di chuyển: Shift + kéo.</p>
      </section>

      <aside class="clinical panel" aria-labelledby="clinical-title"><div class="panel-heading"><h2 id="clinical-title">${icon('chart')}Hồ sơ bệnh án</h2><span class="editable-badge">Có thể sửa</span></div><div class="clinical-tabs" role="tablist" aria-label="Các phần bệnh án">${Object.entries(tabNames).map(([key, name]) => `<button role="tab" id="tab-${key}" data-tab="${key}" aria-selected="${key === activeTab}" aria-controls="clinical-form" tabindex="${key === activeTab ? 0 : -1}" class="${key === activeTab ? 'active' : ''}">${name}</button>`).join('')}</div><div class="clinical-scroll"><section class="current-visit"><span class="section-kicker">LẦN KHÁM ĐANG CHỌN</span><label for="visit-title">Tên mốc khám<input id="visit-title" maxlength="100"/></label><label for="visit-date">Ngày khám<input id="visit-date" type="date"/></label></section><form id="clinical-form" role="tabpanel" aria-labelledby="tab-record"></form></div><div class="clinical-footer"><span id="updated-label">Chưa chỉnh sửa</span><button class="button small" id="save-now">${icon('save')}Lưu</button></div></aside>
    </div>
    <p class="error-message" id="error" role="alert" hidden></p><p class="status-message" id="status" role="status" aria-live="polite">Đang khôi phục bệnh án…</p>

    <section class="timeline-panel panel" aria-labelledby="timeline-title"><div class="timeline-heading"><h2 id="timeline-title">${icon('calendar')}Dòng thời gian bệnh án</h2><div class="timeline-actions"><button class="icon-button" id="previous-visit" aria-label="Mốc khám trước">${icon('left')}</button><button class="icon-button" id="next-visit" aria-label="Mốc khám sau">${icon('right')}</button><button class="button primary" id="add-visit">${icon('plus')}Thêm mốc khám</button></div></div><div class="timeline-content"><div class="timeline-track" id="timeline" aria-label="Chọn mốc khám"></div><div class="quick-actions"><button class="button" id="export-record">${icon('download')}Xuất bệnh án</button><label class="button import-label" for="import-record">${icon('folder')}Nhập bản sao<input id="import-record" type="file" accept=".zip"/></label></div></div></section>
  </main>
  <footer><span>FaceCare · Không gian hồ sơ và hình ảnh y khoa</span><span>Lưu cục bộ trên trình duyệt này · Nên xuất bản sao bệnh án định kỳ</span></footer>
  <dialog id="visit-dialog"><form id="new-visit-form"><span class="dialog-icon">${icon('calendar')}</span><h2>Thêm mốc khám</h2><p>Thông tin và 5 nguồn dữ liệu sẽ bắt đầu trống ở mốc mới.</p><label>Tên mốc khám<input name="title" required maxlength="100" placeholder="Ví dụ: Tái khám sau điều trị"/></label><label>Ngày khám<input name="date" type="date" required/></label><div class="dialog-actions"><button type="button" class="button" data-close="visit-dialog">Hủy</button><button type="submit" class="button primary">Tạo mốc khám</button></div></form></dialog>
  <dialog id="record-dialog"><form id="new-record-form"><span class="dialog-icon">${icon('folder')}</span><h2>Tạo bệnh án</h2><p>Mỗi bệnh án có dòng thời gian và dữ liệu riêng.</p><label>Họ và tên người bệnh<input name="name" required maxlength="100" autocomplete="off"/></label><div class="dialog-actions"><button type="button" class="button" data-close="record-dialog">Hủy</button><button type="submit" class="button primary">Tạo bệnh án</button></div></form></dialog>
  <dialog id="help-dialog"><div class="help-content"><span class="dialog-icon">${icon('info')}</span><h2>Định dạng và cách hiển thị</h2><dl><dt>Face Scan / IOS</dt><dd>PLY ASCII, Binary little-endian hoặc big-endian; có màu đỉnh, lưới tam giác hoặc đám mây điểm.</dd><dt>X-quang</dt><dd>PNG, JPEG, TIFF nhiều trang, BMP, WebP và ảnh DICOM.</dd><dt>MRI / CT Scan</dt><dd>DICOM Part 10: .dcm, .dicom, .ima hoặc file không có đuôi. Hỗ trợ file một và nhiều khung; chọn khung bằng thanh trượt.</dd></dl><p>Nội dung file được kiểm tra, không chỉ tên đuôi. DICOMDIR, NIfTI, video và ZIP chuỗi DICOM chưa được đọc như ảnh. Mỗi khối nhận một file, tối đa 100 MB.</p><p>Ảnh DICOM được hiển thị theo khung 2D. Thứ tự lớp chỉ xác định nguồn nằm trên; chưa tự đăng ký tọa độ, tái tạo thể tích 3D hoặc tính bản đồ sai khác theo mm.</p><p>Hồ sơ và file lưu trong trình duyệt trên thiết bị này, không đồng bộ máy khác. Xuất bản sao trước khi xóa dữ liệu trình duyệt.</p><button class="button primary" data-close="help-dialog">Đã hiểu</button></div></dialog>`;

function localizeDates(root) {
  root.querySelectorAll('input[type="date"]').forEach((input) => {
    input.type = 'text'; input.inputMode = 'numeric'; input.placeholder = 'ngày/tháng/năm';
    input.maxLength = 10; input.dataset.date = 'true';
  });
}
function dateFromInput(value) {
  if (!value.trim()) return '';
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  const iso = parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) {
    throw new Error('Ngày không hợp lệ. Hãy nhập ngày/tháng/năm, ví dụ 30/11/2026.');
  }
  return iso;
}
localizeDates(document);
function message(text) { $('#status').textContent = text; }
function showError(error) {
  $('#error').textContent = error.message || String(error); $('#error').hidden = false;
  if (revision !== savedRevision) $('#save-status').textContent = 'Chưa lưu được thay đổi';
}
function setBusy(value) {
  busy = value;
  $('#loading-state').hidden = !value;
  $('#app').setAttribute('aria-busy', String(value));
  document.querySelectorAll('button, input, textarea, select').forEach((element) => { element.disabled = value || element.dataset.unavailable === 'true'; });
}
async function run(task) {
  if (busy) return;
  setBusy(true); $('#error').hidden = true;
  try { await task(); } catch (error) { showError(error); }
  finally { updateSources(); setBusy(false); }
}
function markDirty() {
  revision++; $('#save-status').textContent = 'Có thay đổi chưa lưu';
  clearTimeout(saveTimer); saveTimer = setTimeout(() => { flush().catch(showError); }, 400);
}
async function flush() {
  clearTimeout(saveTimer);
  if (!record || !visit || revision === savedRevision) { await pendingSave; return; }
  const target = revision;
  visit.updatedAt = new Date().toISOString();
  const operations = [put('records', record), put('visits', visit)];
  $('#save-status').textContent = 'Đang lưu trên thiết bị…';
  pendingSave = pendingSave.catch(() => {}).then(() => write(operations));
  await pendingSave;
  savedRevision = Math.max(savedRevision, target);
  if (revision === target) $('#save-status').textContent = 'Đã lưu trên thiết bị';
  updateHeader(); renderTimeline(); updateTime();
}
function updateTime() { $('#updated-label').textContent = `Cập nhật ${new Date(visit.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`; }
function updateHeader() {
  $('#header-name').textContent = record.name || 'Bệnh án mới';
  $('#header-code').textContent = `${record.code} · ${visits.length} mốc khám`;
  $('#record-picker').replaceChildren(...records.map((item) => new Option(`${item.name || 'Bệnh án mới'} · ${item.code}`, item.id, false, item.id === record.id)));
}
function imageThumbnail(canvas) {
  const thumbnail = document.createElement('canvas'); thumbnail.width = 260; thumbnail.height = 168;
  const context = thumbnail.getContext('2d'); context.fillStyle = '#e5edf8'; context.fillRect(0, 0, 260, 168);
  const scale = Math.min(260 / canvas.width, 168 / canvas.height);
  context.drawImage(canvas, (260 - canvas.width * scale) / 2, (168 - canvas.height * scale) / 2, canvas.width * scale, canvas.height * scale);
  return thumbnail.toDataURL('image/jpeg', 0.82);
}
function updateSources() {
  if (!visit || !viewer) return;
  let loaded = 0;
  for (const source of SOURCES) {
    const metadata = visit.sources[source.id], model = viewer.models.get(source.id);
    if (metadata) loaded++;
    const card = $(`[data-source="${source.id}"]`);
    card.classList.toggle('has-file', Boolean(metadata)); card.classList.toggle('is-visible', Boolean(metadata?.visible));
    const toggle = $(`#${source.id}-visible`);
    toggle.checked = Boolean(metadata?.visible); toggle.dataset.unavailable = String(!model);
    const preview = $(`#${source.id}-preview`); preview.dataset.unavailable = String(!model);
    const img = preview.querySelector('img'); img.hidden = !metadata?.thumb;
    if (metadata?.thumb) img.src = metadata.thumb; else img.removeAttribute('src');
    preview.querySelector('.preview-placeholder').hidden = Boolean(metadata?.thumb);
    $(`#${source.id}-info`).textContent = metadata ? `${metadata.name} · ${metadata.kind === 'mesh' ? `${number.format(metadata.vertices)} đỉnh` : `${metadata.width} × ${metadata.height}`}` : source.formats;
    $(`#${source.id}-info`).title = metadata?.name || source.formats;
    $(`#${source.id}-visibility`).textContent = metadata ? (metadata.visible ? 'Đang hiện' : 'Đã ẩn') : 'Chưa tải';
    $(`[data-remove="${source.id}"]`).hidden = !metadata;
    $(`#${source.id}-settings`).hidden = !metadata;
    $(`#${source.id}-opacity`).value = Math.round((metadata?.opacity ?? 1) * 100);
    $(`#${source.id}-opacity-value`).textContent = `${Math.round((metadata?.opacity ?? 1) * 100)}%`;
    $(`#${source.id}-frames`).hidden = !(metadata?.frames > 1);
    $(`#${source.id}-frame`).max = metadata?.frames || 1;
    $(`#${source.id}-frame`).value = (metadata?.frame || 0) + 1;
    $(`#${source.id}-frame-label`).textContent = `${(metadata?.frame || 0) + 1} / ${metadata?.frames || 1}`;
    $(`#${source.id}-dicom`).hidden = metadata?.kind !== 'dicom';
    $(`#${source.id}-metadata`).textContent = model?.kind === 'dicom' ? `${model.modality} · ${model.photometric}\nMã hóa: ${model.syntax}${model.spacing ? `\nKhoảng cách pixel: ${model.spacing} mm` : ''}` : '';
    $(`#${source.id}-window`).value = metadata?.windowWidth ?? '';
    $(`#${source.id}-level`).value = metadata?.windowCenter ?? '';
  }
  $('#source-count').textContent = `${loaded} / 5`; updateViewer();
}
function updateViewer() {
  const visible = viewer.visibleModels();
  $('#empty-state').hidden = Boolean(visible.length);
  $('#empty-state h2').innerHTML = viewer.models.size ? 'Các nguồn đang được ẩn.' : 'Hành trình điều trị<br>bắt đầu từ dữ liệu.';
  $('#stat-source').textContent = visible.map(([key]) => SOURCES.find((source) => source.id === key).name).join(' + ') || 'Chưa có nguồn đang hiện';
  $('#stat-points').textContent = visible.length ? `${number.format(visible.reduce((total, [, model]) => total + (model.vertices || 0), 0))} đỉnh 3D` : '';
  $('#layer-order').innerHTML = visible.map(([key]) => `<span class="layer-chip">${SOURCES.find((source) => source.id === key).name}</span>`).join('<span class="layer-separator">›</span>') || '<span class="muted">Chưa có lớp hiển thị</span>';
  const split = viewer.mode === 'split';
  $('#split-controls').hidden = !split || visible.length < 2;
  $('#split-label').textContent = visible.slice(0, 2).map(([key]) => SOURCES.find((source) => source.id === key).name).join(' / ');
  $('#viewer-note').textContent = visible.some(([, model]) => model.kind !== 'mesh') ? 'Ảnh 2D được xếp lớp để xem; chưa đăng ký tọa độ với mô hình 3D. DICOM hiển thị khung đã chọn.' : 'Xoay: kéo chuột · Thu phóng: con lăn · Di chuyển: Shift + kéo. Lớp phía trước có ưu tiên cao hơn.';
  const index = sortedVisits(visits).findIndex((item) => item.id === visit.id);
  $('#viewer-visit').textContent = `T${index} · ${visit.title} · ${formatDate(visit.date)}`;
}
function renderForm() {
  const identity = activeTab === 'record' ? `<div class="form-section-label">THÔNG TIN NGƯỜI BỆNH</div><label>Họ và tên<input data-patient="name" maxlength="100" autocomplete="off"/></label><div class="field-pair"><label>Mã bệnh án<input data-patient="code" maxlength="50"/></label><label>Giới tính<select data-patient="sex"><option value="">Chưa ghi</option><option>Nam</option><option>Nữ</option><option>Khác</option></select></label></div><label>Ngày sinh<input data-patient="birthDate" type="date"/></label><div class="form-section-label">THÔNG TIN TẠI MỐC NÀY</div>` : `<div class="form-section-label">${tabNames[activeTab].toUpperCase()} TẠI MỐC ĐANG CHỌN</div>`;
  $('#clinical-form').innerHTML = identity + FIELDS[activeTab].map(([key, label, type]) => `<label>${label}${type === 'textarea' ? `<textarea data-note="${key}" rows="3" maxlength="12000" placeholder="Nhập ${label.toLowerCase()}…"></textarea>` : `<input data-note="${key}" type="${type}" maxlength="1000"/>`}</label>`).join('');
  $('#clinical-form').setAttribute('aria-labelledby', `tab-${activeTab}`);
  localizeDates($('#clinical-form'));
  document.querySelectorAll('[data-patient]').forEach((input) => { const value = record[input.dataset.patient] || ''; input.value = input.dataset.date && value ? formatDate(value) : value; });
  document.querySelectorAll('[data-note]').forEach((input) => { const value = visit.notes[activeTab]?.[input.dataset.note] || ''; input.value = input.dataset.date && value ? formatDate(value) : value; });
  $('#visit-title').value = visit.title; $('#visit-date').value = formatDate(visit.date);
}
function renderTimeline() {
  $('#timeline').innerHTML = sortedVisits(visits).map((item, index) => `<button class="timeline-card ${item.id === visit.id ? 'selected' : ''}" data-visit="${item.id}" aria-pressed="${item.id === visit.id}"><span class="timeline-thumb">${item.sources.face?.thumb ? `<img src="${escape(item.sources.face.thumb)}" alt="Face Scan tại mốc T${index}"/>` : `${icon('face')}<small>Chưa có Face Scan</small>`}</span><span class="timeline-description"><strong>T${index} · ${escape(item.title)}</strong><span>${formatDate(item.date)}</span><span class="timeline-sources">${SOURCES.map((source) => `<span class="${item.sources[source.id] ? 'available' : ''}" title="${source.name}">${icon(source.icon)}</span>`).join('')}</span></span></button>`).join('');
  const ordered = sortedVisits(visits), index = ordered.findIndex((item) => item.id === visit.id);
  $('#previous-visit').dataset.unavailable = String(index <= 0); $('#next-visit').dataset.unavailable = String(index >= ordered.length - 1);
}

async function restoreVisit(target) {
  const prepared = [];
  const failures = [];
  for (const source of SOURCES) {
    const metadata = target.sources[source.id]; if (!metadata) continue;
    try {
      const file = await read('files', fileKey(target.id, source.id));
      if (!file) throw new Error('Không tìm thấy file đã lưu');
      const asset = await decodeAsset(source.id, file);
      if (asset.render && ((metadata.frame || 0) > 0 || metadata.windowWidth)) {
        const result = asset.render(metadata.frame || 0, metadata.windowWidth, metadata.windowCenter);
        asset.canvas = pixelCanvas(result);
      }
      prepared.push([source.id, viewer.prepare(asset, metadata)]);
    } catch (error) { failures.push(`${source.name}: ${error.message}`); }
  }
  viewer.clear(); visit = target;
  for (const [slot, model] of prepared) viewer.install(slot, model);
  viewer.reset(); renderForm(); renderTimeline(); updateHeader(); updateSources(); updateTime();
  await write([put('settings', { recordId: record.id, visitId: visit.id }, 'selection')]);
  $('#save-status').textContent = 'Đã lưu trên thiết bị';
  message(`Đang xem ${visit.title} · ${formatDate(visit.date)}. Các chỉnh sửa được lưu tự động tại mốc này.`);
  if (failures.length) showError(new Error(`Không khôi phục được một số nguồn. File gốc vẫn được giữ: ${failures.join(' · ')}`));
}
async function selectVisit(id) { if (id === visit.id) return; await flush(); await restoreVisit(visits.find((item) => item.id === id)); }

async function upload(slot, file) {
  if (!file) return; await flush();
  message(`Đang đọc ${file.name}…`);
  const asset = await decodeAsset(slot, file);
  const prior = visit.sources[slot];
  const metadata = { name: file.name, size: file.size, type: file.type, kind: asset.kind, vertices: asset.vertices,
    triangles: asset.triangles, width: asset.width, height: asset.height, frames: asset.frames, frame: 0,
    windowWidth: asset.windowWidth, windowCenter: asset.windowCenter, visible: prior?.visible ?? true, opacity: prior?.opacity ?? 1 };
  const model = viewer.prepare(asset, metadata);
  try {
    metadata.thumb = asset.kind === 'mesh' ? viewer.thumbnail(model) : imageThumbnail(asset.canvas);
    const next = structuredClone(visit); next.sources[slot] = metadata; next.updatedAt = new Date().toISOString();
    await write([put('visits', next), { store: 'files', key: fileKey(visit.id, slot), value: file }]);
    Object.assign(visit, next); viewer.install(slot, model); viewer.reset(); renderTimeline(); updateTime();
    $('#save-status').textContent = 'Đã lưu trên thiết bị';
    message(`Đã lưu ${file.name} vào ${visit.title} (${formatDate(visit.date)}).`);
  } catch (error) { viewer.disposeModel(model); throw error; }
}

async function changeFrame(slot, automatic = false) {
  const model = viewer.models.get(slot); if (!model?.render) return;
  const frame = Number($(`#${slot}-frame`).value) - 1;
  const width = automatic ? undefined : Number($(`#${slot}-window`).value);
  const center = automatic ? undefined : Number($(`#${slot}-level`).value);
  if (!automatic && model.kind === 'dicom' && (!(width >= 1) || !Number.isFinite(center))) throw new Error('Độ rộng cửa sổ phải từ 1 trở lên; tâm cửa sổ phải là một số hợp lệ.');
  const result = model.render(frame, width, center);
  model.canvas = pixelCanvas(result); model.object.material.map.image = model.canvas; model.object.material.map.needsUpdate = true;
  viewer.invalidate();
  Object.assign(visit.sources[slot], { frame, windowWidth: result.windowWidth, windowCenter: result.windowCenter, thumb: imageThumbnail(model.canvas) });
  markDirty(); await flush();
}

for (const source of SOURCES) {
  $(`#${source.id}-file`).addEventListener('change', (event) => { const file = event.target.files[0]; event.target.value = ''; run(() => upload(source.id, file)); });
  $(`#${source.id}-visible`).addEventListener('change', (event) => {
    const visible = event.target.checked; visit.sources[source.id].visible = visible; viewer.setDisplay(source.id, { visible }); markDirty(); updateSources();
  });
  $(`#${source.id}-opacity`).addEventListener('input', (event) => {
    const opacity = Number(event.target.value) / 100; visit.sources[source.id].opacity = opacity; viewer.setDisplay(source.id, { opacity });
    $(`#${source.id}-opacity-value`).textContent = `${event.target.value}%`; markDirty();
  });
  $(`#${source.id}-preview`).addEventListener('click', () => {
    for (const item of SOURCES) if (visit.sources[item.id]) { const visible = item.id === source.id; visit.sources[item.id].visible = visible; viewer.setDisplay(item.id, { visible }); }
    viewer.reset(); markDirty(); updateSources();
  });
  $(`[data-remove="${source.id}"]`).addEventListener('click', () => run(async () => {
    await flush(); const next = structuredClone(visit); delete next.sources[source.id]; next.updatedAt = new Date().toISOString();
    await write([put('visits', next), { store: 'files', key: fileKey(visit.id, source.id), remove: true }]);
    Object.assign(visit, next); viewer.remove(source.id); viewer.arrangeImages(); viewer.reset(); renderTimeline(); message(`Đã xóa ${source.name} tại mốc này.`);
  }));
  $(`#${source.id}-frame`).addEventListener('change', () => run(() => changeFrame(source.id)));
  for (const suffix of ['window', 'level']) $(`#${source.id}-${suffix}`).addEventListener('change', () => run(() => changeFrame(source.id)));
  $(`[data-window-reset="${source.id}"]`).addEventListener('click', () => run(() => changeFrame(source.id, true)));
}

$('#clinical-form').addEventListener('submit', (event) => event.preventDefault());
$('#clinical-form').addEventListener('input', (event) => {
  const target = event.target;
  if (target.dataset.date) { target.setCustomValidity(''); return; }
  if (target.dataset.patient) record[target.dataset.patient] = target.value;
  if (target.dataset.note) visit.notes[activeTab][target.dataset.note] = target.value;
  markDirty();
});
$('#clinical-form').addEventListener('change', (event) => {
  const target = event.target; if (!target.dataset.date) return;
  try {
    const value = dateFromInput(target.value);
    if (target.dataset.patient) record[target.dataset.patient] = value;
    if (target.dataset.note) visit.notes[activeTab][target.dataset.note] = value;
    target.value = value ? formatDate(value) : ''; target.setCustomValidity(''); markDirty();
  } catch (error) { target.setCustomValidity(error.message); target.reportValidity(); showError(error); }
});
$('#visit-title').addEventListener('input', (event) => { visit.title = event.target.value || 'Lần khám'; markDirty(); updateViewer(); });
$('#visit-date').addEventListener('change', (event) => {
  try { const date = dateFromInput(event.target.value); if (date) { visit.date = date; markDirty(); updateViewer(); } }
  catch (error) { showError(error); }
  event.target.value = formatDate(visit.date);
});
function selectTab(tab) {
  activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach((button) => {
    const active = button.dataset.tab === tab; button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
  }); renderForm();
}
document.querySelectorAll('[data-tab]').forEach((button) => {
  button.addEventListener('click', () => selectTab(button.dataset.tab));
  button.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); const keys = Object.keys(tabNames), index = keys.indexOf(activeTab);
    const target = event.key === 'Home' ? keys[0] : event.key === 'End' ? keys.at(-1) : keys[(index + (event.key === 'ArrowRight' ? 1 : 3)) % 4];
    selectTab(target); $(`#tab-${target}`).focus();
  });
});
document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
  viewer.mode = button.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach((item) => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
  updateViewer();
}));
document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => {
  viewer.setTool(button.dataset.tool); document.querySelectorAll('[data-tool]').forEach((item) => item.classList.toggle('active', item === button));
}));
$('#split-ratio').addEventListener('input', (event) => { viewer.split = Number(event.target.value) / 100; });
$('#wireframe').addEventListener('change', (event) => viewer.setWireframe(event.target.checked));
$('#reset-view').addEventListener('click', () => viewer.reset());
$('#viewport').addEventListener('viewer-error', (event) => showError(new Error(event.detail)));
$('#timeline').addEventListener('click', (event) => { const button = event.target.closest('[data-visit]'); if (button) run(() => selectVisit(button.dataset.visit)); });
for (const [id, step] of [['previous-visit', -1], ['next-visit', 1]]) $(`#${id}`).addEventListener('click', () => run(async () => {
  const ordered = sortedVisits(visits), index = ordered.findIndex((item) => item.id === visit.id);
  if (ordered[index + step]) await selectVisit(ordered[index + step].id);
}));
$('#add-visit').addEventListener('click', () => { $('#new-visit-form').reset(); $('#new-visit-form [name="date"]').value = formatDate(today()); $('#visit-dialog').showModal(); });
$('#new-record').addEventListener('click', () => { $('#new-record-form').reset(); $('#record-dialog').showModal(); });
$('#format-help').addEventListener('click', () => $('#help-dialog').showModal());
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
$('#new-visit-form').addEventListener('submit', (event) => {
  event.preventDefault(); const data = new FormData(event.target);
  run(async () => { await flush(); const target = newVisit(record.id, String(data.get('title')).trim(), dateFromInput(String(data.get('date'))));
    if (!target.title) throw new Error('Vui lòng nhập tên mốc khám.');
    await write([put('visits', target)]); visits.push(target); $('#visit-dialog').close(); await restoreVisit(target); });
});
$('#new-record-form').addEventListener('submit', (event) => {
  event.preventDefault(); const data = new FormData(event.target);
  run(async () => { await flush(); const next = newRecord(String(data.get('name')).trim());
    if (!next.name) throw new Error('Vui lòng nhập họ tên.');
    const target = newVisit(next.id); await write([put('records', next), put('visits', target)]);
    records.push(next); record = next; visits = [target]; $('#record-dialog').close(); await restoreVisit(target); });
});
$('#record-picker').addEventListener('change', (event) => {
  const id = event.target.value;
  run(async () => { await flush(); record = records.find((item) => item.id === id); visits = (await read('visits')).filter((item) => item.recordId === id); await restoreVisit(sortedVisits(visits).at(-1)); });
});
$('#save-now').addEventListener('click', () => run(async () => { await flush(); message('Đã lưu hồ sơ và thông tin mốc khám trên thiết bị.'); }));
$('#export-record').addEventListener('click', () => run(async () => {
  await flush(); const { exportRecord } = await import('./backup.js'); await exportRecord(record, visits); message('Đã xuất bản sao gồm bệnh án, các mốc khám và file gốc.');
}));
$('#import-record').addEventListener('change', (event) => {
  const file = event.target.files[0]; event.target.value = ''; if (!file) return;
  run(async () => { await flush(); const { importRecord } = await import('./backup.js'); const imported = await importRecord(file);
    records.push(imported.record); record = imported.record; visits = imported.visits; await restoreVisit(sortedVisits(visits)[0]); message('Đã nhập bản sao thành một bệnh án riêng.'); });
});
window.addEventListener('beforeunload', (event) => { if (revision !== savedRevision || busy) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', (event) => { if (!event.persisted) viewer?.dispose(); });
if (import.meta.hot) import.meta.hot.dispose(() => viewer?.dispose());

async function start() {
  setBusy(true);
  try {
    viewer = new ModelViewer($('#viewport')); viewer.setTool('rotate');
    records = await read('records'); const allVisits = await read('visits'); const selection = await read('settings', 'selection');
    if (!records.length) {
      const initial = newRecord(), first = newVisit(initial.id); await write([put('records', initial), put('visits', first)]);
      records = [initial]; allVisits.push(first);
    }
    record = records.find((item) => item.id === selection?.recordId) || records[0];
    visits = allVisits.filter((item) => item.recordId === record.id);
    await restoreVisit(visits.find((item) => item.id === selection?.visitId) || sortedVisits(visits)[0]);
    navigator.storage?.persist?.().catch(() => {});
    setBusy(false);
  } catch (error) { showError(new Error(`Không mở được ứng dụng: ${error.message}`)); $('#save-status').textContent = 'Chưa mở được hồ sơ'; $('#loading-state').hidden = true; }
}
start();
