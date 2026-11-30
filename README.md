# FaceCare

Không gian bệnh án và tiến trình hình ảnh y khoa bằng tiếng Việt: năm nguồn dữ liệu, hồ sơ có thể chỉnh sửa và timeline riêng từng bệnh án. Bản web dùng Vite + Three.js; bản desktop cũ được giữ trong `RAYCare/`.

Repository: https://github.com/binhbo73/FaceCare

## Chạy bản web

Cài Node.js 22.x từ 22.13 trở lên, mở PowerShell tại thư mục gốc repository:

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở địa chỉ local mà Vite in ra (mặc định `http://127.0.0.1:5173`). Trên macOS/Linux có thể dùng `npm` thay cho `npm.cmd`.

Tính năng bản web:

- Năm khối nguồn: **Face Scan, IOS, X-quang, MRI và CT Scan**; mỗi khối có tải file, ảnh xem trước, công tắc hiện/ẩn, độ hiển thị và xóa file.
- PLY ASCII/Binary cho Face Scan/IOS; PNG, JPEG, TIFF, BMP, WebP và DICOM cho X-quang; DICOM Part 10 cho MRI/CT, kể cả file không có đuôi.
- DICOM và TIFF nhiều khung/trang có thanh chọn khung; DICOM có cửa sổ Width/Center, thông tin modality và mã hóa. WASM codec được phục vụ từ chính website.
- Xếp lớp theo ưu tiên **Face Scan → IOS → CT Scan → MRI → X-quang**. Có chia đôi hai nguồn ưu tiên cao nhất và thay đổi vị trí phân chia.
- Xoay, thu phóng, di chuyển, đặt lại góc nhìn, bật lưới 3D. Không vẽ lại liên tục khi hình ảnh không thay đổi.
- Bốn tab **Hồ sơ, Khám, Chẩn đoán, Điều trị** để nhập thông tin; các ngày hiển thị theo ngày/tháng/năm.
- Tạo/chọn nhiều bệnh án, thêm mốc khám, chuyển mốc trên timeline. Mỗi mốc giữ file, ghi chú, ảnh Face Scan thu nhỏ và trạng thái lớp riêng.
- Tự lưu ghi chú và file gốc vào IndexedDB trên thiết bị; khôi phục sau khi tải lại trang. Không gửi dữ liệu bệnh án lên máy chủ.
- Xuất/nhập bản sao ZIP gồm cả thông tin và file gốc. Nhập tạo bệnh án mới, không ghi đè hồ sơ hiện có.
- Giao diện điện thoại; tối đa 100 MB/file, 32 triệu pixel/khung và 5 triệu đỉnh PLY. Bản sao tối đa 300 MB.

Bản web chưa có đăng ký tọa độ tự động, tái tạo CT/MRI thành thể tích 3D, MPR, phân đoạn, heatmap sai khác hay kết luận lâm sàng tự động. Xếp lớp ảnh 2D chỉ phục vụ quan sát, không phải căn chỉnh giải phẫu. Chưa đọc NIfTI, DICOMDIR, video hoặc ZIP chuỗi DICOM.

**Tài liệu chuyên môn và nguồn tham khảo:** [Thiết kế bệnh án, định dạng và giới hạn y khoa](docs/DINH_DANG_VA_Y_KHOA.md).

## Luồng sử dụng

1. Nhập thông tin tại tab **Hồ sơ**, hoặc bấm **Bệnh án mới** để tạo người bệnh khác.
2. Chọn mốc khám ở timeline; kiểm tra tên và ngày mốc ở cột phải.
3. Tải từng file vào đúng khối bên trái. File được gắn với bệnh án và mốc đang chọn.
4. Bật nhiều công tắc để xếp lớp; bấm ảnh thu nhỏ để xem riêng nguồn đó. Opacity chỉ thay đổi hiển thị, không xóa file.
5. Nhập các phần Khám/Chẩn đoán/Điều trị. Ứng dụng tự lưu; nút **Lưu** xác nhận lưu ngay.
6. Bấm **Thêm mốc khám** cho lần tiếp theo. Mốc mới có dữ liệu trống; mốc cũ vẫn giữ nguyên.
7. Dùng **Xuất bệnh án** để sao lưu. Dùng **Nhập bản sao** trên máy/trình duyệt khác để khôi phục.

Dữ liệu cục bộ gắn với trình duyệt và domain đang dùng. Chuyển domain hoặc xóa dữ liệu trang không tự mang theo hồ sơ; cần xuất bản sao trước. Không có đồng bộ máy chủ, tài khoản hay phân quyền nhiều người dùng trong phiên bản này.

## Deploy lên Vercel

1. Đăng nhập https://vercel.com bằng GitHub.
2. Chọn **Add New → Project**, tìm và **Import** repository `binhbo73/FaceCare`. Nếu chưa thấy repository, cấp quyền truy cập repository này cho Vercel.
3. Giữ **Root Directory** là thư mục gốc (`./`), không chọn `RAYCare/`.
4. Kiểm tra **Framework Preset: Vite**, **Install Command: npm ci**, **Build Command: npm run build**, **Output Directory: dist**, **Node.js: 22.x**. Cấu hình build đã có trong `vercel.json`.
5. Không cần biến môi trường cho bản xem mô hình hiện tại. Bấm **Deploy**.

Sau khi kết nối GitHub với Vercel, đặt **Production Branch** là `main`. Mỗi lần push lên `main`, Vercel tự triển khai bản production; Pull Request có bản preview. Địa chỉ chính thức lấy từ kết quả deploy của Vercel.

Kiểm tra bản production tại máy trước khi deploy:

```powershell
npm.cmd run build
npm.cmd run preview
```

Tài liệu: [Vite trên Vercel](https://vite.dev/guide/static-deploy.html#vercel), [Tích hợp Vercel với GitHub](https://vercel.com/docs/git/vercel-for-github).

## Kiểm thử bản web

```powershell
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Kiểm thử bao gồm PLY, ảnh thường/TIFF nhiều trang, DICOM signed/MONOCHROME1/2/nhiều khung và RLE/JPEG lossless/JPEG-LS/JPEG 2000; kiểm tra pixel sau giải mã lossless so với ảnh gốc. Kiểm thử trình duyệt xác minh ưu tiên lớp bằng màu pixel thực, lưu/chuyển mốc, tách bệnh án, ngày tiếng Việt, rollback khi hết bộ nhớ, xuất/nhập bản sao và giao diện điện thoại.

Các bài bổ sung với `Resting.ply` và `Upper.ply` tự bỏ qua nếu không có file trên máy. Fixture hình học và DICOM được tạo tổng hợp bằng code, không chứa dữ liệu bệnh nhân. Chi tiết bàn giao nằm trong [báo cáo kiểm thử](docs/KIEM_THU.md).

GitHub Actions tự chạy kiểm thử web, build và Chromium trên các lần push vào `main` và các Pull Request. Kiểm tra kết quả tại tab **Actions**.

## Cấu trúc source

```text
index.html              Giao diện bản web
src/                    Đọc ảnh/PLY/DICOM, xếp lớp 3D, IndexedDB, hồ sơ và bản sao
public/                 Tài nguyên tĩnh công khai
tests/                  Kiểm thử web và fixture hình học tổng hợp
docs/                   Thiết kế y khoa, nguồn tham khảo và báo cáo kiểm thử
vercel.json             Cấu hình deploy Vercel từ thư mục gốc
.github/workflows/      Kiểm tra tự động trên GitHub
RAYCare/                Source và kiểm thử bản desktop
start-raycare.cmd       Mở desktop trên Windows
```

## Chạy bản desktop trên Windows

Cài Python 3.11 (64-bit), mở PowerShell tại thư mục repository và chạy:

```powershell
cd RAYCare
python -m venv .venv-windows
.\.venv-windows\Scripts\python.exe -m pip install -r requirements.txt
.\.venv-windows\Scripts\python.exe app.py
```

Sau khi cài môi trường, có thể nhấn đúp `start-raycare.cmd` ở thư mục gốc để mở ứng dụng.

Chọn **Mở Face Scan** hoặc **Mở IOS** và chọn file `.ply` trên máy. Có thể xoay, thu phóng, di chuyển, đổi nguồn và xem chồng ghép theo tọa độ gốc. Chưa có chức năng tự căn chỉnh mô hình.

## Dữ liệu cục bộ

Các file quét `.ply`, `.stl`, DICOM, thư mục dữ liệu, môi trường Python, ảnh kiểm thử và khóa bí mật được loại khỏi Git bằng `.gitignore`. Giữ các file quét trên máy rồi mở từ ứng dụng; không cần đưa chúng lên GitHub.

Các thông tin bệnh nhân, tiến độ và nhận xét có sẵn trong giao diện desktop là dữ liệu minh họa cố định. Xem phạm vi tính năng trong `RAYCare/HUONG_DAN.txt`.

## Kiểm tra desktop

```powershell
cd RAYCare
.\.venv-windows\Scripts\python.exe -m pip check
.\.venv-windows\Scripts\python.exe -m unittest -v test_app
```

Ba bài kiểm thử mô hình thực cần có `Resting.ply` và `Upper.ply` trong thư mục gốc. Các file này không đi kèm repository công khai.

## Quản lý code bằng Git

Sau khi sửa code, chạy từ thư mục gốc:

```powershell
git status
git add .
git diff --cached
git commit -m "Mô tả thay đổi"
git push
```

Để làm một tính năng riêng:

```powershell
git switch -c feature/ten-tinh-nang
git add .
git commit -m "Thêm tính năng"
git push -u origin feature/ten-tinh-nang
```

Sau đó mở Pull Request trên GitHub để kiểm tra trước khi gộp vào `main`. Trên máy đã clone repository, dùng `git pull --ff-only` để nhận code mới khi thư mục làm việc không có thay đổi chưa lưu.
