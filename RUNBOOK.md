# Sổ Tay Vận Hành & Xử Lý Sự Cố 1 Trang (RUNBOOK)

> Dành cho chủ sở hữu hoặc trợ lý/cộng tác viên (không cần biết lập trình). Làm đúng theo từng mục dưới đây để hệ thống chạy ổn định và không bao giờ làm hỏng đường link khách hàng đang dùng.

---

## 1. Quy trình làm việc hàng ngày (Chỉ 1 cửa sổ)

1. Mở Trung tâm Điều khiển Web: `https://dao90-byte.github.io/phong-van-thcn/admin.html` (nhập mã PIN 1 lần đầu).
2. **Màn Hôm nay** liệt kê mọi việc đang chờ anh chị, việc gấp nhất ở trên cùng. Bấm nút của việc đó là tới đúng chỗ làm.
3. **Đăng ký mới**: đọc câu trả lời → chọn một trong bốn cách (Mời khách, Cần hỏi thêm, Chưa phải lúc, Không phù hợp). Khách chuyển tiền → bấm **Đã nhận tiền, tạo hồ sơ**.
4. **Thêm khách trực tiếp**: màn Khách hàng → **Thêm khách** → **Copy tin nhắn mời** gửi qua Zalo.
   - *Khách dùng iPhone*: nhắn kèm *"Anh chị bấm dấu 3 chấm góc trên trong Zalo chọn Mở bằng Safari để nói thành chữ mượt nhất nhé"*.
5. **Khách gửi bài**: tab **Câu trả lời** → đọc → **Duyệt Phần 1**. Phần 2 mở trên link cũ của khách; bấm **Copy tin báo khách**.
6. **Buổi gặp**: tab **Buổi gặp** hiện từng câu một, câu trả lời tự lưu. Câu cuối có nút **Xong buổi gặp**.
7. **Báo cáo**: tab **Báo cáo** → viết → **Viết xong, sang bước duyệt** → chọn **Gửi cho khách**. Thu hồi được trong 24 giờ.

**AI đang tạm ngừng.** Anh chị duyệt và thao tác mọi bước, không có dữ liệu nào gửi tới AI. Bật lại: màn **Hệ thống** → **Bật lại AI**.

---

## 2. Kiểm tra sức khỏe hệ thống (2 phút mỗi tuần)

Mở Google Sheet `CSDL Phỏng vấn THCN` → xem tab **`EventLog`** (cuối cùng, màu xám):
- **`BACKUP_OK`**: Sao lưu tự động 02:00 sáng hàng ngày đang chạy tốt.
- **`EMAIL_FAILED`**: Khách đã nộp bài nhưng Gmail bị lỗi/hết hạn mức (100 mail/ngày). Mở ngay Trung tâm Điều khiển để xem bài khách.
- **`LOCK_TIMEOUT`**: Có nhiều thao tác lưu đè nhau cùng lúc. Nếu xuất hiện > 5 lần/tuần → báo kỹ thuật tối ưu thêm.
- **`ADMIN_BAD_PIN`**: Có người nhập sai mã PIN quản trị. Nếu thấy nhiều lần liên tiếp bất thường → đổi mã PIN ngay trong menu `⚙️ Tư vấn THCN → Quản trị hệ thống → Đặt mã PIN Trung tâm Web`.

---

## 3. Khôi phục dữ liệu khi xóa nhầm hoặc hỏng Sheet (RTO ≤ 15 phút)

1. Vào Google Drive (tài khoản `daothuan90@gmail.com`) → mở thư mục **`Backup_THCN`**.
2. Chọn bản sao lưu gần nhất trước thời điểm xảy ra sự cố (hệ thống tự lưu mỗi ngày lúc 02:00 sáng, giữ 14 bản).
3. Mở file sao lưu đó và copy lại đúng tab bị hỏng (ví dụ `Responses` hoặc `Clients`) dán đè sang file `CSDL Phỏng vấn THCN` hiện tại.
   - **QUAN TRỌNG**: Không xóa file `CSDL Phỏng vấn THCN` gốc để thay bằng file sao lưu, vì Apps Script và đường link `/exec` đang gắn chặt với file gốc.

---

## 4. Cập nhật hệ thống mới (TUYỆT ĐỐI KHÔNG LÀM HỎNG LINK KHÁCH)

Mỗi khi có bản nâng cấp mới trên GitHub:
1. Mở Google Sheet `CSDL Phỏng vấn THCN` → chọn `Tiện ích mở rộng → Apps Script`.
2. Kéo code mới từ nhánh **`gas`** (15 file phẳng từ v5 Phase 2: thêm `SeedV5.gs`, `Journey.gs`, `Orchestrator.gs`, `AiEngine.gs`, `CommandCenterV5.gs`, `Intake.gs`). File nào chưa có trong Apps Script thì bấm **+ → Tập lệnh** tạo đúng tên rồi dán nội dung.
3. Bấm **Triển khai (Deploy) → Quản lý các bản triển khai (Manage deployments)**.
4. Bấm biểu tượng **Cây bút (Chỉnh sửa / Edit)** ở bản triển khai đang chạy → mục Phiên bản chọn **Phiên bản mới (New version)** → bấm **Triển khai**.
   - **CẤM**: Không bấm "Tạo bản triển khai mới (New deployment)" vì sẽ làm đổi đường link `/exec` và khiến toàn bộ link đã gửi khách bị lỗi.
5. Quay lại Google Sheet → bấm menu **`⚙️ Tư vấn THCN → Quản trị hệ thống → 🚀 Nâng cấp lên v5`** (tạo các tab mới gồm `Leads`; chạy lại nhiều lần vẫn an toàn) — với bản cũ hơn v5 là **`Kiểm tra / Nâng cấp cấu trúc Sheet`** (an toàn, không bao giờ xóa dữ liệu khách) và bấm **`Bật sao lưu tự động hàng ngày (02:00)`** 1 lần.

---

## 5. Chạy thử an toàn trước khi cập nhật (Sandbox – không chạm dữ liệu thật)

```bash
python3 scripts/sandbox/serve.py
```
Mở `http://localhost:8765/admin.html` (PIN thử: `1234`). Sandbox chạy đúng code `gas/*.gs` trên một Google Sheet giả lập lưu trong trình duyệt — tạo khách, mở link khách, nộp bài, chốt giai đoạn đều thử được mà không ảnh hưởng `CSDL Phỏng vấn THCN`.

**Từ v4.2**: tab `Clients` có thêm cột `salutation` (anh / chị / để trống). Cột này tự được thêm ở lần tạo hoặc sửa khách đầu tiên — không cần thao tác tay.

---

## 6. Cửa vào: form đăng ký → khách trả phí (v5 Phase 2)

**Link form** (gắn vào bio Facebook, Zalo, Website): Trung tâm → **Đăng ký mới** → **Link đăng ký** → chọn nơi đăng → **Copy link**. Mỗi nguồn có link riêng `dang-ky.html?src=FB_PAGE` để biết khách đến từ đâu.

**Cài 1 lần** (tab `Config` trong Sheet):
| Khóa | Ý nghĩa |
|---|---|
| `brand_name` | Tên hiện trên form và email (mặc định `Đào Thuận`) |
| `bank_bin` | Mã BIN ngân hàng nhận tiền (VD Vietcombank `970436`, Techcombank `970407`, MB `970422`) |
| `bank_account`, `bank_account_name` | Số tài khoản, tên chủ tài khoản (KHÔNG DẤU, in hoa) |
| `booking_url` | Link đặt lịch (Google Calendar Appointment / Calendly) |
| `price_diagnosis`, `price_architecture` | Giá hiện trên form (mặc định 2.900.000 / 29.800.000) |
| `lead_form_open` | `FALSE` để tạm đóng form khi kín lịch |
| `lead_auto_delay_min` | Số phút chờ trước khi email kết quả AI tự quyết đến khách (để kịp hoàn tác, mặc định 10) |

**Tự xác nhận tiền (tùy chọn)**: menu **💳 Bật webhook SePay** → dán URL hiện ra vào SePay → Webhooks. Khách chuyển đúng nội dung `THCN<mã lead>` và đủ tiền → hệ thống tự tạo hồ sơ khách và gửi link phần Chuẩn bị. Không dùng SePay thì bấm **Đã nhận tiền, tạo hồ sơ** trong đăng ký của khách.

**Khi AI tạm ngừng (hiện tại)**: khách gửi form → anh chị nhận email → mở **Đăng ký mới** và quyết định. Đăng ký không có email thì nhắn khách qua Zalo bằng nút copy có sẵn.

**Khi bật lại AI**: khách gửi form → AI chấm 4 tiêu chí (0–8 điểm) → G1:
- 6–8 điểm và AI tự tin → tự gửi khách QR thanh toán + link đặt lịch (sau `lead_auto_delay_min` phút, hoàn tác được trên thẻ lead).
- 0–3 điểm và AI tự tin → tự chuyển *Nuôi dưỡng*, hẹn xem lại sau 30 ngày.
- Thiếu thông tin → tự hỏi khách bổ sung; 7 ngày không trả lời → *Nuôi dưỡng*.
- 4–5 điểm, AI chưa chắc, hoặc chưa có khóa Claude → hiện việc **Thẩm định lead (G1)** trên màn Hôm nay để anh chị bấm 1 nút.
- Muốn tự quyết mọi lead: tab `GatePolicy` → dòng `G1` → `mode` = `ONE_TAP`.

**Sự cố thường gặp**
- Khách không thấy mã QR → kiểm tra `bank_bin`, `bank_account` trong `Config` (màn **Hệ thống** → *Cần cài thêm*).
- Email không tự gửi → màn **Hệ thống** báo *Việc tự động chưa bật*: bật động cơ tự lái trong menu Google Sheet, hoặc bấm **Chạy ngay**.
- Tiền về mà không tự tạo khách → khách ghi sai nội dung; tra EventLog `SEPAY_UNMATCHED`, rồi bấm **Đã nhận tiền** thủ công.
