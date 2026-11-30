# Thiết kế bệnh án, hình ảnh và tiến trình 3D

Ngày rà soát: 30/11/2026. Tài liệu mô tả lựa chọn thiết kế, định dạng thực tế và giới hạn của bản web FaceCare. Các trường lâm sàng để người dùng nhập; ứng dụng không tự đưa ra chẩn đoán hay kết luận điều trị.

## 1. Tổ chức hồ sơ theo người bệnh và lần khám

Thông tin định danh (họ tên, mã, giới tính, ngày sinh) thuộc bệnh án. Mỗi mốc khám có ID riêng, ngày, tên mốc, bốn phần ghi chép và năm nguồn file riêng. Hai lần khám cùng ngày vẫn là hai mốc khác nhau; đổi ngày hoặc tên không đổi ID. Nhãn T0, T1… được tính theo thứ tự ngày, không dùng làm khóa lưu dữ liệu.

| Tab | Các nội dung nhập | Phạm vi lưu |
| --- | --- | --- |
| Hồ sơ | Định danh; lý do khám; tiền sử; dị ứng/thuốc; bác sĩ | Định danh chung; các ghi chú riêng từng mốc |
| Khám | Ngoài mặt; trong miệng/khớp cắn; chức năng; nhận xét cận lâm sàng | Riêng từng mốc |
| Chẩn đoán | Chính; phân biệt; mã nếu có; đánh giá/chỉ định | Riêng từng mốc |
| Điều trị | Kế hoạch; việc đã thực hiện; dặn dò; ngày hẹn | Riêng từng mốc |

Việc tách định danh khỏi lần khám tham khảo mô hình [FHIR Patient](https://hl7.org/fhir/patient.html) và [FHIR Encounter](https://hl7.org/fhir/encounter.html). Tách nhận định chẩn đoán và ý định điều trị tham khảo [FHIR Condition](https://hl7.org/fhir/condition.html), [FHIR CarePlan](https://hl7.org/fhir/careplan.html). Đây là tham khảo mô hình dữ liệu, chưa phải triển khai API FHIR hoặc xuất bệnh án chuẩn FHIR.

Thông tin ở mốc mới bắt đầu trống. Không tự sao chép chẩn đoán cũ sang lần khám mới. Ảnh nhỏ trên timeline được tạo từ Face Scan thực của mốc tương ứng; chưa có file thì hiển thị biểu tượng trống.

## 2. Ma trận định dạng

| Nguồn | Định dạng đọc được | Trình bày |
| --- | --- | --- |
| Face Scan | PLY ASCII 1.0, Binary little-endian, Binary big-endian | Lưới tam giác/đám mây điểm; màu đỉnh khi có |
| IOS | Các biến thể PLY trên | Như Face Scan |
| X-quang | PNG, JPEG, TIFF, BMP, WebP; DICOM Part 10 | Ảnh 2D; TIFF nhiều trang và DICOM nhiều khung có chọn khung |
| MRI | DICOM Part 10; .dcm, .dicom, .ima hoặc không có đuôi | Khung ảnh 2D, chọn khung và cửa sổ ảnh |
| CT Scan | Như MRI | Khung ảnh 2D, không tự coi một file là thể tích 3D |

Mỗi khối nhận một file. Nội dung được nhận diện trước khi giải mã, kể cả khi tên file không có đuôi. Đổi tên file sang `.dcm` hoặc `.ply` không làm file trở thành hợp lệ. Giới hạn: 100 MB/file, 32 triệu pixel/khung ảnh, 5 triệu đỉnh PLY.

Đọc PLY bằng [Three.js PLYLoader](https://threejs.org/docs/pages/PLYLoader.html). Đọc TIFF bằng [UTIF](https://github.com/photopea/UTIF.js); hiển thị TIFF là biểu diễn RGBA để xem, không giữ nguyên độ sâu bit của ảnh nguồn trong canvas. File gốc được lưu riêng trong hồ sơ.

Chưa nhận NIfTI, NRRD, HEIC, SVG, PDF, video hoặc ZIP chuỗi DICOM vào khối ảnh. ZIP ở nút **Nhập bản sao** là gói bệnh án FaceCare, không phải trình đọc ZIP DICOM tùy ý. Không có tuyên bố hỗ trợ mọi định dạng chỉ dựa vào phần mở rộng.

## 3. DICOM: file, khung và mã hóa

DICOM Part 10 quy định preamble, dấu nhận diện DICM và metadata của file. Một file chứa một SOP Instance; instance có thể chứa nhiều khung ảnh. DICOMDIR là chỉ mục, không phải một ảnh CT/MRI có thể hiển thị như pixel thông thường. Nguồn: [DICOM PS3.10, chương 7](https://dicom.nema.org/medical/dicom/current/output/chtml/part10/chapter_7.html).

Mã hóa Transfer Syntax xác định cách đọc dataset và pixel; đuôi file không xác định codec. Nguồn: [DICOM PS3.5, chương 10](https://dicom.nema.org/Medical/dicom/2026c/output/chtml/part05/chapter_10.html).

Bộ đọc dùng [dcmjs-imaging](https://github.com/PantelisGeorgiadis/dcmjs-imaging) và WASM codec phục vụ từ cùng website. Đã bổ sung kiểm thử tổng hợp cho ảnh signed 16-bit, MONOCHROME1/2, nhiều khung, RLE, JPEG lossless, JPEG-LS và JPEG 2000. Codec thư viện có phạm vi rộng hơn tập fixture đã kiểm thử; file thực vẫn cần qua xác nhận giải mã. Các SOP Class không chứa ảnh pixel sẽ bị từ chối. Không tuyên bố đã kiểm thử mọi máy chụp hoặc mọi SOP Class.

Thông tin modality, kiểu sáng tối, mã Transfer Syntax và pixel spacing được hiển thị để kiểm tra. Ứng dụng không lấy PatientName trong DICOM để tự ghi đè người bệnh đang chọn. Người nhập chịu trách nhiệm gắn đúng file với đúng bệnh án và mốc khám.

Window Width/Center điều khiển ánh xạ giá trị pixel sang độ sáng, khác với opacity của toàn lớp. Bộ đọc áp dụng xử lý sáng tối và các thuộc tính ảnh qua pipeline DICOM; người dùng có thể đổi cửa sổ hoặc khôi phục tự động. Nguồn: [DICOM VOI LUT Module](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.2.html).

## 4. Ưu tiên lớp và ý nghĩa hình học

Theo yêu cầu giao diện, ưu tiên từ cao xuống thấp là **Face Scan → IOS → CT Scan → MRI → X-quang**. Công tắc bật/tắt từng nguồn độc lập. Thanh độ hiển thị từ 0–100% chỉ đổi độ trong suốt, không xóa file. Tách depth buffer giữa các lớp bảo đảm lớp ưu tiên cao phủ lớp thấp ngay cả khi tọa độ chiều sâu khác nhau. Chế độ chia đôi hiển thị hai nguồn đang bật có ưu tiên cao nhất, có thanh thay đổi vị trí phân chia.

Đây là thứ tự vẽ. Nó không chứng minh các bề mặt đã trùng giải phẫu. Hai PLY giữ tọa độ gốc. Ảnh 2D được bố trí ở vùng xem để quan sát, chưa định vị theo hệ tọa độ người bệnh. Không dùng cách xếp lớp này để suy ra sai lệch theo mm.

DICOM có Pixel Spacing, Image Position (Patient) và Image Orientation (Patient) để mô tả mặt phẳng ảnh trong không gian. Hệ trục này cần được xử lý rõ ràng khi ghép với mô hình quét khác. Nguồn: [DICOM Image Plane Module](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html).

Muốn bổ sung căn chỉnh chuyên môn cần chọn dữ liệu cố định/di động, xác định điểm tương ứng hoặc thuật toán đăng ký, lưu biến đổi và đánh giá sai số. Tham khảo cách tiếp cận điểm mốc trong [3D Slicer Landmark Registration](https://slicer.readthedocs.io/en/latest/user_guide/modules/landmarkregistration.html). Chưa triển khai bước này, MPR, phân đoạn hay volume rendering.

Không hiển thị heatmap, tỷ lệ giảm tổn thương, tiến độ 72% hoặc số đo tự động khi chưa có phép tính và dữ liệu kiểm chứng. Các giá trị trong ảnh tham khảo không trở thành kết quả của người bệnh.

## 5. Lưu dữ liệu và bản sao

IndexedDB giữ metadata bệnh án, từng mốc và file gốc dưới khóa gồm ID mốc + loại nguồn. Thay file chỉ cập nhật giao diện sau khi transaction lưu thành công; file sai định dạng hoặc lưu thất bại giữ nguyên file cũ. Ghi chú được lưu tự động; trước khi chuyển bệnh án/mốc, ứng dụng chờ ghi xong.

**Xuất bệnh án** tạo ZIP gồm manifest và tất cả file gốc của bệnh án. **Nhập bản sao** tạo một bệnh án có ID mới để tránh đè bệnh án đang có. Giới hạn gói bản sao: 300 MB. Dữ liệu bệnh án và ảnh không được gửi lên Vercel hay GitHub.

Lưu cục bộ phụ thuộc trình duyệt và origin của website: chuyển domain, máy hoặc hồ sơ trình duyệt không tự mang theo dữ liệu. Người dùng cần xuất bản sao trước khi xóa dữ liệu trang. Ứng dụng xin persistent storage khi trình duyệt cho phép; việc cấp quyền tùy trình duyệt. Nguồn: [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API).

Chưa có đăng nhập, phân quyền, máy chủ hồ sơ, PACS/DICOMweb hoặc nhật ký chỉnh sửa nhiều người dùng. Bản này phục vụ xem ảnh và nhập hồ sơ cục bộ; chưa thay thế một hệ thống hồ sơ bệnh án triển khai cho cơ sở y tế.
