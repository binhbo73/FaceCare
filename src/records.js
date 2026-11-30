export const SOURCES = [
  { id: 'face', name: 'Face Scan', label: 'Quét khuôn mặt', formats: 'PLY · mô hình 3D', accept: '.ply', icon: 'face', rank: 5 },
  { id: 'ios', name: 'IOS', label: 'Quét trong miệng', formats: 'PLY · mô hình 3D', accept: '.ply', icon: 'teeth', rank: 4 },
  { id: 'xray', name: 'X-quang', label: 'Ảnh X-quang', formats: 'PNG, JPEG, TIFF, BMP, WebP, DICOM', accept: '.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.dcm,.dicom,.ima', icon: 'xray', rank: 1 },
  { id: 'mri', name: 'MRI', label: 'Cộng hưởng từ', formats: 'DICOM · một / nhiều khung', accept: '', icon: 'brain', rank: 2 },
  { id: 'ct', name: 'CT Scan', label: 'Chụp cắt lớp vi tính', formats: 'DICOM · một / nhiều khung', accept: '', icon: 'ct', rank: 3 },
];

export const FIELDS = {
  record: [
    ['reason', 'Lý do đến khám', 'textarea'], ['history', 'Tiền sử bệnh và điều trị', 'textarea'],
    ['allergies', 'Dị ứng / thuốc đang dùng', 'textarea'], ['doctor', 'Bác sĩ phụ trách', 'text'],
  ],
  exam: [
    ['extraoral', 'Khám ngoài mặt', 'textarea'], ['intraoral', 'Khám trong miệng và khớp cắn', 'textarea'],
    ['functional', 'Khám chức năng', 'textarea'], ['imaging', 'Nhận xét cận lâm sàng', 'textarea'],
  ],
  diagnosis: [
    ['primary', 'Chẩn đoán chính', 'textarea'], ['differential', 'Chẩn đoán phân biệt', 'textarea'],
    ['code', 'Mã chẩn đoán (nếu có)', 'text'], ['assessment', 'Đánh giá và chỉ định', 'textarea'],
  ],
  treatment: [
    ['plan', 'Kế hoạch điều trị', 'textarea'], ['performed', 'Điều trị đã thực hiện', 'textarea'],
    ['instructions', 'Dặn dò và theo dõi', 'textarea'], ['followup', 'Ngày hẹn tái khám', 'date'],
  ],
};

export function newRecord(name = '') {
  return { id: crypto.randomUUID(), name, code: `FC-${Date.now().toString().slice(-7)}`, birthDate: '', sex: '', createdAt: new Date().toISOString() };
}

export function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function newVisit(recordId, title = 'Khám ban đầu', date = today()) {
  return { id: crypto.randomUUID(), recordId, title, date, notes: Object.fromEntries(Object.keys(FIELDS).map((key) => [key, {}])), sources: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

export function sortedVisits(visits) {
  return [...visits].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function visibleOrder(sources) {
  return SOURCES.filter((source) => sources[source.id]?.visible).sort((a, b) => b.rank - a.rank);
}

let database;
export function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('facecare-records', 1);
    request.onupgradeneeded = () => {
      for (const store of ['records', 'visits', 'files', 'settings']) request.result.createObjectStore(store);
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(new Error('Không mở được bộ nhớ hồ sơ. Hãy cho phép lưu dữ liệu trang web trong trình duyệt.'));
    request.onblocked = () => reject(new Error('Hãy đóng các tab FaceCare khác rồi thử lại.'));
  });
  return database;
}

export async function read(store, key) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readonly');
    const request = key === undefined ? transaction.objectStore(store).getAll() : transaction.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function write(operations) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([...new Set(operations.map((operation) => operation.store))], 'readwrite');
    try {
      for (const operation of operations) {
        const store = transaction.objectStore(operation.store);
        if (operation.remove) store.delete(operation.key);
        else store.put(operation.value, operation.key);
      }
    } catch (error) {
      // A synchronous request error must also roll back metadata queued earlier in this transaction.
      transaction.abort();
      reject(new Error(error.name === 'QuotaExceededError' ? 'Bộ nhớ thiết bị đã đầy. File cũ vẫn được giữ nguyên.' : 'Không lưu được dữ liệu; các thay đổi trong giao dịch đã được hủy.'));
      return;
    }
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(new Error(transaction.error?.name === 'QuotaExceededError' ?
      'Bộ nhớ thiết bị đã đầy. Hãy xuất bản sao hồ sơ và giải phóng dung lượng trước khi thêm file.' : 'Không lưu được dữ liệu. Thay đổi này chưa được lưu; hãy thử lại.'));
    transaction.onerror = () => {};
  });
}

export const put = (store, value, key = value.id) => ({ store, key, value: structuredClone(value) });
export const fileKey = (visitId, slot) => `${visitId}:${slot}`;
