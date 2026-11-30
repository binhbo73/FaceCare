# FaceCare

Ứng dụng xem mô hình 3D Face Scan và IOS, gồm bản web dùng Vite + Three.js và bản desktop Python/PySide6/VTK trong `RAYCare/`.

Repository: https://github.com/binhbo73/FaceCare

## Chạy bản web

Cài Node.js 22.12 trở lên, mở PowerShell tại thư mục gốc repository:

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở địa chỉ local mà Vite in ra (mặc định `http://127.0.0.1:5173`). Trên macOS/Linux có thể dùng `npm` thay cho `npm.cmd`.

Tính năng bản web:

- Đọc PLY ASCII, Binary little-endian và big-endian; hiển thị màu đỉnh hoặc point cloud.
- Mở Face Scan và IOS riêng, chuyển nguồn hoặc chồng ghép theo tọa độ gốc.
- Xoay, thu phóng, di chuyển, đặt lại góc nhìn, bật lưới tam giác và chỉnh độ hiển thị.
- Xem số đỉnh, số tam giác và dung lượng; thay file hoặc xóa từng nguồn.
- Đọc file trong trình duyệt, không upload mô hình lên máy chủ và không lưu sau khi tải lại trang.
- Hỗ trợ giao diện điện thoại; giới hạn mỗi file 100 MB, tối đa 5 triệu đỉnh.

Bản web hiện chỉ xem mô hình, chưa có tự căn chỉnh, phân tích lâm sàng, cơ sở dữ liệu, tài khoản hay báo cáo.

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

Kiểm thử bao gồm các định dạng PLY, file lỗi, đổi nguồn, chồng ghép, thao tác camera, thay/xóa file và giao diện điện thoại. Các bài kiểm thử bổ sung với `Resting.ply` và `Upper.ply` tự bỏ qua nếu không có file trên máy. Fixture hình học nhỏ được tạo bằng code, không chứa dữ liệu bệnh nhân.

GitHub Actions tự chạy kiểm thử web, build và Chromium trên các lần push vào `main` và các Pull Request. Kiểm tra kết quả tại tab **Actions**.

## Cấu trúc source

```text
index.html              Giao diện bản web
src/                    Đọc PLY, hiển thị Three.js và xử lý giao diện
public/                 Tài nguyên tĩnh công khai
tests/                  Kiểm thử web và fixture hình học tổng hợp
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
