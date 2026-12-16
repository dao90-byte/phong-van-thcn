# HANDOFF — Hệ thống Phỏng vấn Thương hiệu Cá nhân (THCN)

Tài liệu bàn giao nhanh để tiếp tục phát triển và vận hành dự án trong phiên làm việc mới.

## 1. Tổng quan kiến trúc (v3.3)
- **Web App khách hàng (GitHub Pages)**: thư mục `docs/` → https://dao90-byte.github.io/phong-van-thcn/#k=<token>
- **Trung tâm Điều khiển Web độc lập (GitHub Pages)**: mở trực tiếp tại mặt chính https://dao90-byte.github.io/phong-van-thcn/ (tự chuyển tức thì 0ms sang `admin.html` khi không có `#k=`), đồng bộ tự động từ `gas/CommandCenter.html`, bảo vệ bằng mã PIN SHA-256 + tự nhớ trình duyệt + cache `localStorage` mở tức thì 0ms
- **Backend API & Trung tâm Điều khiển (Google Apps Script)**: thư mục `gas/` (9 tệp phẳng đồng bộ sang nhánh `gas`)
- **Cơ sở dữ liệu (Google Sheets)**: 8 tab chia 3 vùng (`Dashboard`, `Questions`, `Templates`, `Config`, `Clients`, `Responses`, `LiveNotes`, `StageReviews`)

## 2. Định danh hệ thống đang chạy thật (Production)
- **GitHub Repo**: `https://github.com/dao90-byte/phong-van-thcn` (SSH: `git@github.com:dao90-byte/phong-van-thcn.git`)
  - Nhánh `main`: mã nguồn đầy đủ (`docs/`, `gas/`, `tests/`, `scripts/`)
  - Nhánh `gas`: nhánh phẳng chỉ chứa đúng 9 tệp Apps Script ở thư mục gốc
- **Google Sheet (`daothuan90@gmail.com`)**: `CSDL Phỏng vấn THCN`
  - Spreadsheet ID: `1GW8ldtGK-AYyr1R2uHgRv_X2LC_uu3M28v7TYKtrIMw`
  - Locale: `vi_VN`, TimeZone: `Asia/Saigon`
- **Google Apps Script (`daothuan90@gmail.com`)**: `THCN_App`
  - Project ID: `1h8RuMF8BA6NCb0Q13AczVN8bS1H3qzxaR1dMtfX4zeBa9Hnx0rb9mqym`
  - Bản triển khai: **v3.3** (cần Pull từ nhánh `gas` → Sửa bản triển khai hiện tại → Phiên bản mới, giữ nguyên URL `/exec`)
- **Web App `/exec` URL (BẮT BUỘC GIỮ NGUYÊN khi cập nhật bản triển khai)**:
  - `https://script.google.com/macros/s/AKfycbwDPT-h3y3jDlGEmD2-HjABDeMgAoaIllfir8StmlyTV69pRM8eXYfKkgyvem-O035N/exec`

## 3. Tính năng hiện có (đến v3.3)
- **Trung tâm Điều khiển Web độc lập (`docs/admin.html`)**: ghim bookmark trên trình duyệt, mở toàn màn hình tức thì (0ms từ cache `localStorage` + tự đồng bộ nền từ Sheet), không cần mở Google Sheets. Bảo vệ bằng mã PIN băm SHA-256 (`PROP_KEYS.ADMIN_PIN_HASH`, cài 1 lần trong menu Google Sheet `⚙️ Tư vấn THCN → Quản trị hệ thống → Đặt mã PIN Trung tâm Web`), chống dò mã PIN (rate-limit 10 lần/5 phút).
- **Tải nhanh 0ms**: `ccLoadSnapshot()` đọc mỗi tab đúng 1 lượt (≤ 4 lượt đọc khi cache nóng), nhúng JSON trực tiếp vào `CommandCenter.html` khi mở hộp thoại; chuyển khách, chuyển giai đoạn và Copy 1-click xử lý hoàn toàn trên trình duyệt.
- **4 màn hình, mỗi màn một việc** (từ 15/12/2026): Hôm nay (việc cần làm, việc đầu tiên nổi bật), Đăng ký mới, Khách hàng, Hệ thống. Hồ sơ khách có 5 tab: Tổng quan (đang ở bước nào, bấm gì tiếp), Câu trả lời (đọc, sửa tại chỗ, duyệt phần), Buổi gặp (từng câu một, tự lưu, giọng nói, ghi nhanh, đồng hồ), Báo cáo (viết, xem như khách, duyệt gửi, thu hồi), Hồ sơ.
- **Trang khách trả lời theo nhịp buổi gặp** (từ 15/12/2026, `viewQuestion` trong `docs/index.html`): dãy số câu của phần đang làm, "Câu N", khách bấm để nói hoặc gõ, rồi "Câu hỏi bổ sung" tối đa 1 lần khi câu trả lời ngắn hoặc chung chung (`Logic.buildFollowUpQuestion`, theo quy tắc, không dùng AI). Rà lại câu đã trả lời thì không hỏi thêm. "Tạm nghỉ" lưu và đưa về trang phần đang làm (thay nút "Tổng quan" cũ).
- **AI tạm ngừng** (`Config` → `ai_paused`, mặc định `TRUE`): chuyên gia duyệt và thao tác toàn bộ; bật lại ở màn Hệ thống. Trạng thái mới `S3-WRITE` (chờ viết báo cáo); API mới `ccSaveReportDraft`, `ccSetAiPaused`.
- **Tự cập nhật trên Trung tâm**: trang đang mở tự lấy dữ liệu mỗi phút và khi quay lại tab (`poll` trong `CommandCenter.html`); không vẽ lại khi đang gõ, đang chọn để xóa hoặc đang mở hộp thoại.
- **Đăng ký lại**: form trùng số điện thoại hoặc email vẫn gộp vào hồ sơ cũ, nhưng `leadResubmit_` đưa hồ sơ về nhóm Cần duyệt tới khi chuyên gia quyết định hoặc bấm Đã xem (`ccLeadSeen`).
- **Xóa khách và đăng ký** (`ccDeleteRecords`): xóa từng người hoặc chọn nhiều người; xóa khách thì xóa mọi dòng liên quan và đăng ký nguồn. Trước khi xóa luôn ghi tệp JSON vào thư mục Drive `THCN_Khach_da_xoa`, ghi lỗi thì không xóa gì. Mã đã xóa không cấp lại (`THCN_ID_FLOOR` trong Script Properties).
- **Gửi bài không mất câu**: trang khách gửi theo thứ tự hướng câu hỏi → mọi câu còn chờ → `submitStage` kèm `codes`; máy chủ từ chối nếu còn câu chưa lưu (`MISSING_ANSWERS`) hoặc phần trống (`EMPTY_STAGE`). Lời cảm ơn chỉ hiện khi máy chủ đã nhận. Đóng trang giữa chừng thì lần mở sau tự gửi tiếp.
- **Tốc độ máy chủ**: mỗi lần chạy chỉ đọc một tab một lần (`TAB_VALUES_` trong `Core.gs`); luôn lấy khóa bằng `scriptLock_()` (xóa bộ nhớ đệm sau khi có khóa), không gọi thẳng `LockService`.
- **Mở trang khách không mở Google Sheet** (riêng việc mở Sheet đã mất khoảng 2 giây): `prepareSessions_` trong `ClientApi.gs` dựng sẵn phiên từng khách vào CacheService mỗi phút. Mọi chỗ ghi Sheet phải đi qua `upsertRowByHeader_` hoặc `deleteRowsWhere_` để `markChanged_` bỏ bản cũ; ghi thẳng bằng `setValues` thì tự gọi `markChanged_`. Xóa dòng bằng tay trong Sheet có thể chậm khoảng 10 phút mới tới khách.
- **Nhịp mỗi phút** không có việc đến hạn thì không mở Sheet (`hasNoJobDue_`), để không chạm trần 90 phút chạy nền mỗi ngày của Gmail thường.
- **Trang khách nhớ phiên trên máy** (`rememberSession` trong `docs/app.js`, 14 ngày): mở lại là hiện ngay, bản mới ghép vào sau bằng `applyFresh`, không ghi đè câu đang gõ. Chỉ nhớ câu máy chủ đã nhận.
- **Email báo khách gửi bài** đi qua hàng đợi (`submit_notify`); nhịp mỗi phút tắt quá 5 phút thì gửi ngay tại chỗ.
- **Cách gọi**: khách thấy `Phần 1–4`; các phần nhỏ bên trong Phần 2 gọi là `Chặng`.
- Bản xuất cho AI (đọc trước, đánh giá) không còn trên Trung tâm; vẫn có trong `ExportEngine.gs`.

- **Hai hình thức phỏng vấn** (16/12/2026): `online` và `meet`, quy tắc ở mục 3c của `GEMINI.md`. Bài online 31 câu (mới bắt đầu: 30), sau câu mục tiêu có câu lọc `ON_TAMNHIN`: khách chọn chia sẻ thì mở thêm chặng tầm nhìn 11 câu (`show_if` trong `gas/Core.gs`), đổi ý thì 11 câu này không hiện và không vào bản xuất nhưng vẫn giữ trong Sheet; mỗi câu gồm câu chính và câu hỏi bổ sung (nếu có); bản gặp trực tiếp đổi lời 3 câu tự điền và 10 câu trong buổi gặp; phần Nội dung, Tăng trưởng dùng chung lời mới. Sheet thật tự thêm cột `format` ở lần ghi đầu tiên; hồ sơ cũ để trống vẫn chạy như gặp trực tiếp.

## 4. Lệnh kiểm thử & phát hành cục bộ (macOS)
Máy dùng `jsc` tích hợp sẵn của macOS và `python3` (không cần `node`):

```bash
# Chạy toàn bộ test: GAS v4, v5 Stage 3 + Module D, Cửa vào Stage 1–2, luồng AI tạm ngừng, logic giao diện khách
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_gas.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_v5.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_intake.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_ai_paused.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_delete.js
# 5 khách giả đi từ đăng ký tới hết Phần 4, kèm đếm số lượt gọi Google Sheet mỗi thao tác
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_five_clients.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_fast_open.js
# Hai hình thức online và gặp trực tiếp, gồm đổi hình thức giữa chừng
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_formats.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_client_logic.js

# Kiểm tra danh xưng (phải trả về 0 kết quả)
grep -rn -i "bạn" docs/ gas/

# Đóng gói, chạy kiểm thử, đồng bộ 15 file sang nhánh 'gas' và đẩy cả main + gas lên GitHub
./scripts/release.sh --push
```

Nếu dùng CLI `gsheets` với bảng tính trên, luôn chỉ định đúng tài khoản chủ sở hữu:
```bash
AGY_ACCOUNT=daothuan90@gmail.com gsheets ...
```

## 4b. v5 (COS tự lái) – bản đồ file
- `gas/SeedV5.gs` câu hỏi V3.2 (gồm 18 câu Module D `D1`–`D18`), Pipelines (prompt + schema AI, gồm bước `module_d` có điều kiện), GatePolicy, Config v5.
- `gas/Journey.gs` máy trạng thái Stage 3 (kèm trạng thái Module D `module_d_status`), Gate, Evidence (kèm thuộc tính mô tả `descriptor`), Artifacts, xuất Docs/PDF.
- `gas/Orchestrator.gs` hàng đợi Jobs chạy mỗi phút.
- `gas/AiEngine.gs` gọi Claude (Batch + trực tiếp), chế độ mock, tổng hợp & chấm điểm 6 chiều riêng cho Module D.
- `gas/CommandCenterV5.gs` API admin v5 (`ccSetModuleD`…) + màn Hôm nay.
- `gas/Intake.gs` **Cửa vào Stage 1–2**: `lead:*` công khai, AI thẩm định, G1, VietQR, webhook SePay (`?sepay=`), tạo khách.
- `docs/dang-ky.html` + `docs/dang-ky.js` form đăng ký công khai và trang trạng thái của lead (`#l=<mã>`).
- Chi tiết: `ARCHITECTURE-V5.md`; vận hành: `RUNBOOK.md` mục 6.

## 5. Quy tắc bắt buộc phải tuân thủ
1. **Danh xưng**: Tuyệt đối KHÔNG dùng từ `bạn` trong `docs/` và `gas/` — thống nhất dùng `anh chị`.
2. **Bảo toàn URL `/exec`**: Khi triển khai Apps Script mới, luôn vào **Triển khai → Quản lý các bản triển khai → Sửa bản triển khai hiện tại → Phiên bản mới**. Tuyệt đối không tạo bản triển khai mới làm đổi URL.
3. **An toàn dữ liệu thật**: Không xóa hoặc ghi đè dữ liệu khách hàng thật trong `CSDL Phỏng vấn THCN` khi kiểm thử.
4. **Locale `vi_VN` & Typed Columns**: Giữ `getFormulaSeparators_(ss)` trong `Setup.gs` (`;` và `\`) và `try { SpreadsheetApp.flush(); } catch (e) {}` khi định dạng `@` trong `Core.gs` / `Setup.gs`.
5. **Những nội dung đã loại bỏ (không thêm lại)**: Chế độ Demo trong `docs/`, nút `Lưu nháp` thừa, câu miễn trừ AI training trong `consent_text`, nhãn mô tả giai đoạn, dòng `Đang nghe (tiếng Việt)...`, dấu logo và chữ "Thuận hỏi" phía trên câu hỏi, nhãn "Anh chị trả lời / kể thêm" trên ô trả lời, mẹo bấm phím đọc chính tả cạnh nút "Bấm để nói", và ghi chú trong ngoặc về gửi ảnh Zalo ở câu `1.2.2`.
