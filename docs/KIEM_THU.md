# Báo cáo kiểm thử FaceCare

Ngày: 30/11/2026. Phạm vi: bản web bệnh án và tiến trình hình ảnh theo thiết kế được cung cấp.

## Kết quả

| Nhóm | Kết quả |
| --- | --- |
| Kiểm thử đọc dữ liệu (`npm test`) | 10/10 đạt trên máy có hai PLY cục bộ |
| Build production (`npm run build`) | Thành công, có WASM codec trong output |
| Chromium (`npm run test:e2e`) | 14/14 đạt, lượt chạy cuối 45 giây |
| Dependency (`npm audit`) | 0 cảnh báo lỗ hổng sau cập nhật dependency gián tiếp |
| Rà ảnh giao diện | Đã xem desktop có Face Scan/IOS và giao diện điện thoại |

Hai kiểm thử PLY cục bộ và một kiểm thử trình duyệt với PLY thực tự bỏ qua ở máy/CI không có `Resting.ply`, `Upper.ply`. Các kiểm thử còn lại dùng hình học và DICOM tổng hợp, không cần dữ liệu người bệnh.

## Các luồng trình duyệt đã kiểm tra

| Luồng | Nội dung xác nhận |
| --- | --- |
| Khởi động | Đủ 5 khối nguồn, 4 tab tiếng Việt, timeline và thông báo lưu |
| Ngày khám | Hiển thị ngày/tháng/năm; từ chối 31/02/2026 và giữ ngày cũ |
| Lưu từng mốc | Nhập Hồ sơ/Khám/Chẩn đoán/Điều trị, chuyển mốc và tải lại vẫn đúng dữ liệu |
| Tách nguồn theo mốc | Mốc mới trống; file, ẩn/hiện và opacity của mốc cũ không bị thay đổi |
| Ưu tiên lớp | Kiểm tra màu pixel thật: Face Scan phủ IOS dù IOS ở vị trí sâu khác; tắt lớp trên để lộ lớp dưới |
| Công cụ xem | Chia đôi, thay vị trí chia, chọn xoay/zoom/pan/reset và lưới 3D |
| Ảnh X-quang | Đọc PNG, JPEG, WebP, BMP và TIFF; TIFF hai trang đổi ảnh xem trước |
| MRI/CT | DICOM nhiều khung, file không đuôi, modality MR/CT, MONOCHROME1, cửa sổ ảnh, giữ khung/cửa sổ sau reload |
| DICOM nén | RLE, JPEG lossless, JPEG-LS, JPEG 2000 giải mã bằng WASM trong trình duyệt |
| File lỗi | Từ chối PLY sai, file giả đuôi DICOM và ZIP lỗi; không làm mất file cũ hoặc thêm bệnh án lỗi |
| Hết dung lượng | Giả lập lỗi QuotaExceededError tại bước ghi blob; metadata/file cũ còn nguyên sau reload |
| Bản sao | Xuất đủ hai mốc và file gốc, nhập thành bệnh án mới, giữ ghi chú và ảnh |
| Tách người bệnh | Bệnh án mới không chứa dữ liệu của người trước |
| Điện thoại | Nhập chẩn đoán, lưu được; không tràn ngang ở 390 × 844 |
| PLY thực | Face Scan 131.735 đỉnh/262.438 mặt; IOS 228.534 đỉnh/456.239 mặt; có ảnh thu nhỏ nguồn và timeline |
| Mạng khi xử lý ảnh | Luồng ảnh không gửi POST/upload hoặc yêu cầu ra dịch vụ ngoài |

## Kiểm tra tính đúng dữ liệu ảnh

Kiểm thử Node xác nhận PLY ASCII, Binary hai chiều endian, màu đỉnh, point cloud và file hỏng. Với DICOM tổng hợp: kiểm tra nhiều khung, số có dấu, chiều sáng MONOCHROME1/2; pixel RGBA sau giải mã từng codec lossless được so sánh với pixel render của ảnh chưa nén.

Đây là kiểm tra phần mềm và dữ liệu tổng hợp, chưa phải thẩm định chẩn đoán hoặc xác nhận với file MRI/CT thực từ máy chụp của người dùng. Chưa kiểm thử mọi SOP Class, codec hoặc biến thể file của nhà sản xuất. Phạm vi được mô tả ở [tài liệu định dạng và y khoa](DINH_DANG_VA_Y_KHOA.md).

## Chạy lại

Yêu cầu Node.js 22.x từ 22.13 trở lên:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd audit
```

CI trên GitHub dùng Node 22.x, cài Chromium và chạy kiểm thử/build. Xem trạng thái lần push tương ứng tại [GitHub Actions](https://github.com/binhbo73/FaceCare/actions).

Ảnh kiểm tra được lưu cục bộ trong `.runtime/`, không đưa ảnh quét thật hoặc ảnh chụp có dữ liệu quét lên repository công khai. Bản desktop không được thay đổi trong lần triển khai này.
