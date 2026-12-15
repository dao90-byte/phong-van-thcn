# Quy Tắc Dự Án — Phỏng Vấn Thương Hiệu Cá Nhân (THCN)

## 1. Tự thực thi trọn gói & không làm phiền giao diện
- Không bao giờ yêu cầu người dùng tự chạy lệnh phát hành, tự kéo code hoặc tự bấm menu nâng cấp. Agent tự làm hết đến bước xác minh cuối cùng.
- Ưu tiên chạy nền qua CLI/API (`release.sh`, `gsheets`, `clasp`); khi bắt buộc dùng Web UI (chưa có token `clasp`), dùng 1 phiên trình duyệt tích hợp gọn nhẹ, cấm bật liên tục nhiều cửa sổ/popup gây phiền toái cho người dùng.
- **Luôn kèm link xem trực tiếp**: Sau khi thiết kế hoặc cập nhật bất kỳ trang/màn hình giao diện nào (gồm cả trang phụ như trang cảm ơn, trang trạng thái), luôn cung cấp đầy đủ đường link URL bấm vào xem trực tiếp cho người dùng.

## 2. Quy tắc mã nguồn & an toàn
- **Danh xưng**: Tuyệt đối không dùng từ `bạn` trong `docs/` và `gas/` — thống nhất dùng `anh chị` (không ghi dấu `/` ở giữa).
- **Không lộ tài liệu nội bộ**: Tuyệt đối không stage/commit thư mục `system file/` lên GitHub công khai.
- **Bảo toàn URL `/exec`**: Không bao giờ tạo bản triển khai Apps Script mới làm đổi URL `https://script.google.com/macros/s/AKfycbwDPT-h3y3jDlGEmD2-HjABDeMgAoaIllfir8StmlyTV69pRM8eXYfKkgyvem-O035N/exec`. Luôn chỉnh sửa bản triển khai hiện có (New version).
- **An toàn dữ liệu thật**: Không xóa hoặc ghi đè dữ liệu khách hàng thật trong `CSDL Phỏng vấn THCN` (`1GW8ldtGK-AYyr1R2uHgRv_X2LC_uu3M28v7TYKtrIMw`).

## 3. Quy trình phát hành & nâng cấp chuẩn
1. Chạy 4 bộ kiểm thử (`test_gas.js`, `test_v5.js`, `test_intake.js`, `test_client_logic.js`), kiểm tra cú pháp JS (`docs/*.js`, `CommandCenter.html`, `admin.html`) và kiểm tra 0 chữ `bạn` trong `docs/` và `gas/`.
2. Commit trên `main` (chỉ các file dự án, bỏ qua `system file/`) và chạy `./scripts/release.sh --push` để đồng bộ nhánh `gas` (15 file phẳng) và đẩy `main` + `gas` lên `origin`.
3. Nâng cấp cấu trúc/dữ liệu mới trên Sheet thật `1GW8ldtGK-AYyr1R2uHgRv_X2LC_uu3M28v7TYKtrIMw` trong nền qua `AGY_ACCOUNT=daothuan90@gmail.com gsheets` (bổ sung cột/seed còn thiếu, idempotent, `--value-input RAW`).
4. Triển khai Apps Script `THCN_App` (`1h8RuMF8BA6NCb0Q13AczVN8bS1H3qzxaR1dMtfX4zeBa9Hnx0rb9mqym`, tài khoản `daothuan90@gmail.com`) trong nền bằng `clasp` (khi `~/.clasprc.json` đã đăng nhập) vào đúng deployment hiện tại để giữ nguyên URL `/exec`, rồi xác minh endpoint `/exec` và dữ liệu Sheet.
