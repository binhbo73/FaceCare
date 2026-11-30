import './style.css';
import { ModelViewer } from './viewer.js';
import { MAX_FILE_SIZE } from './ply.js';

const $ = (selector) => document.querySelector(selector);
const sourceNames = { face: 'Face Scan', ios: 'IOS' };
const number = new Intl.NumberFormat('vi-VN');
const sizeLabel = (size) => `${number.format(Math.round(size / 1024 / 1024 * 100) / 100)} MB`;
let viewer;
let loading = false;

function showError(message) {
  $('#error').textContent = message;
  $('#error').hidden = false;
}

function update() {
  const visible = viewer.visibleModels();
  const hasModel = visible.length > 0;
  $('#empty-state').hidden = hasModel;
  if (!hasModel) {
    $('#empty-state h3').textContent = viewer.models.size ? `Chưa có ${sourceNames[viewer.view] ?? 'mô hình'}` : 'Một góc nhìn mới về dữ liệu của bạn.';
  }
  $('#viewer-label').textContent = visible.map(([key]) => sourceNames[key]).join(' + ') || 'Chưa có mô hình';
  $('#stat-source').textContent = visible.map(([key]) => sourceNames[key]).join(' + ') || '—';
  $('#stat-points').textContent = hasModel ? number.format(visible.reduce((total, [, model]) => total + model.vertices, 0)) : '—';
  $('#stat-faces').textContent = hasModel ? number.format(visible.reduce((total, [, model]) => total + model.triangles, 0)) : '—';
  $('#stat-size').textContent = hasModel ? sizeLabel(visible.reduce((total, [, model]) => total + model.size, 0)) : '—';
  $('#source-count').textContent = `${viewer.models.size} / 2`;
  document.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === viewer.view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  for (const slot of Object.keys(sourceNames)) {
    const model = viewer.models.get(slot);
    const info = $(`#${slot}-info`);
    info.replaceChildren();
    const name = document.createElement('strong');
    name.textContent = model?.name ?? 'Chưa có mô hình';
    const metadata = document.createElement('span');
    metadata.textContent = model ? `${number.format(model.vertices)} đỉnh · ${number.format(model.triangles)} tam giác` : 'Định dạng .ply';
    info.append(name, metadata);
    info.title = model?.name ?? '';
    $(`[data-remove="${slot}"]`).hidden = !model;
    $(`[data-source="${slot}"]`).classList.toggle('has-model', Boolean(model));
  }
}

async function openFile(slot, file) {
  if (!file || loading) return;
  $('#error').hidden = true;
  if (!/\.ply$/i.test(file.name)) return showError('Vui lòng chọn file định dạng .ply.');
  if (file.size > MAX_FILE_SIZE) return showError('Vui lòng chọn file PLY nhỏ hơn hoặc bằng 100 MB.');
  loading = true;
  $('#loading-state').hidden = false;
  $('#status').textContent = `Đang đọc ${file.name}…`;
  document.querySelectorAll('input[type="file"], [data-remove]').forEach((input) => { input.disabled = true; });
  try {
    // Read directly from the selected file; no request or upload is made.
    const buffer = await file.arrayBuffer();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    viewer.load(slot, buffer, file);
    update();
    $('#status').textContent = `Đã mở ${file.name}. Mô hình chỉ được lưu trong phiên trình duyệt này.`;
  } catch (error) {
    showError(`Không thể mở ${sourceNames[slot]}: ${error.message}`);
    $('#status').textContent = 'Không thể đọc file. Bạn có thể chọn lại một file PLY khác.';
  } finally {
    loading = false;
    $('#loading-state').hidden = true;
    document.querySelectorAll('input[type="file"], [data-remove]').forEach((input) => { input.disabled = false; });
  }
}

try {
  viewer = new ModelViewer($('#viewport'));
  viewer.setTool('rotate');
  update();
} catch {
  showError('Không thể khởi tạo WebGL. Hãy dùng trình duyệt hỗ trợ WebGL và bật tăng tốc phần cứng.');
  document.querySelectorAll('button, input').forEach((control) => { control.disabled = true; });
}

if (viewer) {
  for (const slot of Object.keys(sourceNames)) {
    $(`#${slot}-file`).addEventListener('change', async (event) => {
      await openFile(slot, event.target.files[0]);
      event.target.value = '';
    });
    $(`[data-remove="${slot}"]`).addEventListener('click', () => {
      viewer.remove(slot);
      update();
      $('#error').hidden = true;
      $('#status').textContent = `Đã xóa ${sourceNames[slot]} khỏi phiên xem.`;
    });
  }
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
    viewer.show(button.dataset.view);
    update();
    $('#status').textContent = button.dataset.view === 'all' ? 'Chồng ghép theo tọa độ gốc. Chưa tự căn chỉnh mô hình.' : `Đang chọn nguồn ${sourceNames[button.dataset.view]}.`;
  }));
  document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => {
    viewer.setTool(button.dataset.tool);
    document.querySelectorAll('[data-tool]').forEach((tool) => {
      tool.classList.toggle('active', tool === button);
      tool.setAttribute('aria-pressed', String(tool === button));
    });
  }));
  $('#reset-view').addEventListener('click', () => viewer.reset());
  $('#wireframe').addEventListener('change', (event) => viewer.setDisplay({ wireframe: event.target.checked }));
  $('#opacity').addEventListener('input', (event) => {
    $('#opacity-value').textContent = `${event.target.value}%`;
    viewer.setDisplay({ opacity: Number(event.target.value) / 100 });
  });
  $('#viewport').addEventListener('viewer-error', (event) => showError(event.detail));
  window.addEventListener('pagehide', (event) => { if (!event.persisted) viewer.dispose(); });
  if (import.meta.hot) import.meta.hot.dispose(() => viewer.dispose());
}
