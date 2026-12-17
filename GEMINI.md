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
1. Chạy 9 bộ kiểm thử (`test_gas.js`, `test_v5.js`, `test_intake.js`, `test_ai_paused.js`, `test_delete.js`, `test_five_clients.js`, `test_fast_open.js`, `test_formats.js`, `test_client_logic.js`), kiểm tra cú pháp JS (`docs/*.js`, `CommandCenter.html`, `admin.html`) và kiểm tra 0 chữ `bạn` trong `docs/` và `gas/`.
2. Commit trên `main` (chỉ các file dự án, bỏ qua `system file/`) và chạy `./scripts/release.sh --push` để đồng bộ nhánh `gas` (15 file phẳng) và đẩy `main` + `gas` lên `origin`.
3. Nâng cấp cấu trúc/dữ liệu mới trên Sheet thật `1GW8ldtGK-AYyr1R2uHgRv_X2LC_uu3M28v7TYKtrIMw` trong nền qua `AGY_ACCOUNT=daothuan90@gmail.com gsheets` (bổ sung cột/seed còn thiếu, idempotent, `--value-input RAW`).
4. Triển khai Apps Script `THCN_App` (`1h8RuMF8BA6NCb0Q13AczVN8bS1H3qzxaR1dMtfX4zeBa9Hnx0rb9mqym`, tài khoản `daothuan90@gmail.com`) trong nền bằng `clasp` (khi `~/.clasprc.json` đã đăng nhập) vào đúng deployment hiện tại để giữ nguyên URL `/exec`, rồi xác minh endpoint `/exec` và dữ liệu Sheet.

## 3b. Trung tâm Điều khiển & AI tạm ngừng (từ 15/12/2026)
- **AI đang tạm ngừng** theo yêu cầu chủ sở hữu: khóa `ai_paused` trong `Config` (thiếu dòng hoặc để trống = tạm ngừng, chỉ `FALSE` mới bật). Khi tạm ngừng không có yêu cầu nào tới Claude và không Gate nào tự quyết; chuyên gia duyệt đăng ký, duyệt từng phần, viết và duyệt báo cáo. Không tự bật lại khi chưa được yêu cầu. Kiểm thử: `tests/test_ai_paused.js`.
- **Mỗi màn hình một việc**: 4 mục Hôm nay, Đăng ký mới, Khách hàng, Hệ thống; trong hồ sơ khách có 5 tab Tổng quan, Câu trả lời, Buổi gặp, Báo cáo, Hồ sơ. Bước tiếp theo của mỗi khách chỉ tính ở một nơi: hàm `stepOf` trong `gas/CommandCenter.html`. Không hiện mã câu, mã trạng thái hay từ kỹ thuật ra giao diện.

## 3c. Hai hình thức phỏng vấn trên cùng một hệ thống (từ 16/12/2026)
- Mỗi khách có một hình thức, cột `format` trong `Clients` và `Leads`: `online` hoặc `meet` (gặp trực tiếp; để trống = `meet`). Khách tự chọn trên trang đăng ký (bắt buộc, trường `interview_format`), chuyên gia thấy sẵn lựa chọn đó và đổi được khi duyệt hoặc khi xác nhận tiền; khách thêm tay thì chọn lúc thêm; đổi được trong tab Hồ sơ, câu trả lời giữ nguyên.
- **Online**: khách thấy một bài liền mạch (Phần 1 + Phần 2 + Phần 3 gộp lúc hiển thị, `ONLINE_MERGED_STAGES`), gửi một lần. Gửi xong chỉ hiện màn hoàn thành và dừng; trong 24 giờ (`ONLINE_EDIT_HOURS`, cột `edit_until` trong `StageReviews`) khách quay lại thấy thêm khung chỉnh sửa, hết hạn thì chỉ còn màn hoàn thành. Phần 4 chỉ mở khi chuyên gia bấm mở. Không nhắc tới buổi gặp ở bất cứ đâu; admin không có tab Buổi gặp. **Gặp trực tiếp**: link chỉ có 4 câu chuẩn bị, Phần 2 hỏi trong tab Buổi gặp và không hiện trên link, trừ khi chuyên gia tích "Cho khách trả lời trước Phần 2 trên link".
- Dữ liệu luôn lưu theo phần gốc của câu hỏi. Việc gộp chỉ nằm ở `portalStage_`, `portalOpenStages_`, `portalLockedStages_` (`gas/Core.gs`); không tạo bảng riêng cho online.
- Bài online có **37 câu** (đã có doanh nghiệp) hoặc **36 câu** (mới bắt đầu), tính cả câu lọc `ON_TAMNHIN` và 6 câu Nội dung `Q26`–`Q31`, khai báo trong `gas/Core.gs`: `ONLINE_QUESTION_TEXT` (câu chính `question`, câu hỏi bổ sung `follow`, gợi ý `hint`; dùng thay chữ trong Sheet), `ONLINE_SKIP_CODES` (bỏ Q02 vì trùng Q07, Q08), `ONLINE_EXTRA_QUESTIONS` (`ON_XACNHAN`, `ON_BAIHOC`, `ON_BINHLUAN`, `ON_DUYET`, `ON_KHACHKHO`, `ON_NGANSACH`).
- **Bản gặp trực tiếp** lấy câu hỏi từ Sheet, trừ các câu trong `MEET_REWRITE_CODES` dùng chung lời với online (Q01, Q03, Q04; trong buổi gặp Q08, Q10, Q12, Q16A, Q16B, Q17, Q20, Q22, Q25B) và `Q07` có lời riêng trong `MEET_QUESTION_TEXT`. Ý cần hỏi thêm nằm ở `MEET_EXTRA_PROBES`. Đã chốt giữ nguyên các câu còn lại.
- **Phần Nội dung và Tăng trưởng (`Q26`–`Q37`)** dùng chung một lời cho cả hai hình thức, khai báo trong `ONLINE_QUESTION_TEXT`; chữ trong Sheet của các câu này không còn được dùng.
- **Quy tắc tách câu theo logic, không theo độ dài**: câu chính chỉ hỏi một ý; ý đào sâu đúng chuyện đó là câu hỏi bổ sung, hiện sau khi khách trả lời câu chính và lưu ở `answer_extra`; ý thuộc chuyện khác thì thành câu riêng; gợi ý chỉ hướng dẫn cách trả lời, không chứa câu hỏi. Khách đổi hình thức thì câu đã trả lời vẫn hiện cho chuyên gia, ở cuối danh sách.
- Kiểm thử: `tests/test_formats.js`.

## 4. Kiến trúc hệ thống chuẩn V3.3 (Tuyệt đối không dùng bộ 39 câu MECE cũ)
- Toàn bộ hệ thống vận hành duy nhất theo **Interview & Diagnostic System V3.3** (`IDS-REL-2026-002`, 16/12/2026; bộ Online ở Phần XIX, bộ Trực tiếp ở Phần XX) và **Stage 3 SOP V1.6**:
  - **Universal Core (37 câu hỏi gốc, 5 phần trên cổng khách)**: Phần 1 Pre-work A/B (`Q01A`–`Q04B`), Phần 2 Buổi 1 – Human Discovery (`Q05`–`Q15`), Phần 3 Buổi 2 – Positioning & Business Diagnosis (`Q16A`/`Q16B`, `Q17`–`Q22`, `Q23A`–`Q25B`), Phần 4 Buổi 3 – Content & Asset Architecture (`Q26`–`Q31`), Phần 5 Buổi 4 – Growth Review & Thought Leadership (`Q32`–`Q37`).
  - **4 Specialized Modules**: Module A – Solopreneur (`A1`–`A8`), Module B – Founder SME (`B1`–`B10`), Module C – Platform Founder (`C1`–`C12`), Module D – Personal Worldview & Vision Discovery (`D1`–`D18`, kích hoạt có điều kiện và chấm điểm riêng 6 chiều, không cộng vào điểm sẵn sàng 8 chiều).
  - **4 Template chuẩn**: `v32` (mặc định), `v32-solo`, `v32-sme`, `v32-platform`.
  - **Hệ phân loại dữ liệu 9 mã**: `[F1]`, `[F2]`, `[O]`, `[V]`, `[A]`, `[G]`, `[I]`, `[R]`, `[U]`.
- Cấm khôi phục hoặc tạo mới bất kỳ thành phần nào của bộ 39 câu MECE cũ (`1.1.1`–`4.2.3`, `chuyen-gia-co-KD`, `moi-bat-dau`, `chuan`).

## 5. Hệ thống Thiết kế Chủ đạo — Master Design System (Bắt buộc cho MỌI cấu phần hệ thống)
Mọi trang web, biểu mẫu, cổng phỏng vấn, trang cảm ơn, trang trạng thái, báo cáo khách hàng và Trung tâm Điều khiển trong hệ thống **bắt buộc dùng chung một ngôn ngữ thiết kế thống nhất theo tinh thần chủ đạo của trang đăng ký (`docs/dang-ky.css`)**, không cần người dùng nhắc lại:
- **Nguồn token duy nhất**: [docs/brand-system.css](file:///Users/doping/antigravity/PROJECT/DAO%20THUAN'S%20BRAND/interview/docs/brand-system.css) (đồng bộ 100% OKLCH tokens với `docs/dang-ky.css`).
- **Bảng màu 65 / 25 / 10 (Apple Porcelain + Midnight Navy 80% Dark + Champagne & Bronze Gold)**:
  - **Nền sáng Apple Porcelain**: `--bg: oklch(0.976 0.004 255)` kèm 2 dải sáng radial ấm (Champagne Gold) + lạnh (Midnight Navy) rất nhẹ ở phía trên; bề mặt thẻ `--surface: oklch(1 0 0)` và `--surface-warm: oklch(0.988 0.006 74)`.
  - **Mảng nhấn tối Midnight Navy (80% đen / 20% deep royal navy)**: `--navy-80: oklch(0.165 0.032 254)` → `--navy-85: oklch(0.132 0.026 254)` dùng cho khối Hero chào mừng, nút hành động chính (Primary CTA), thẻ được chọn nổi bật và đầu trang Báo cáo Chẩn đoán.
  - **Điểm nhấn Champagne & Bronze Gold**: `--gold: oklch(0.60 0.088 70)`, `--gold-bright: oklch(0.80 0.082 75)`, `--gold-border`, `--gold-soft` dùng cho đường hairline đỉnh khối Hero, thanh tiến độ, viền focus và chỉ báo trọng tâm.
  - **Chữ (Ink)**: `--ink` (tiêu đề), `--ink-body` (nội dung), `--ink-secondary`, `--ink-muted` trên nền sáng; `--on-navy` / `--on-navy-body` / `--on-navy-muted` trên nền Midnight Navy.
- **Typography**:
  - Display / Tiêu đề / Nhãn thương hiệu: `Montserrat` (500, 600, 700), tracking siết gọn (`-0.02em` → `-0.028em`).
  - **Trang khách xem (cổng phỏng vấn `docs/index.html` và trang đăng ký `docs/dang-ky.html`)**: mọi câu hỏi, tiêu đề, nhãn, thẻ dịch vụ và nút đều dùng `Be Vietnam Pro` (600, tiêu đề lớn 700) để dễ đọc tiếng Việt; `Montserrat` chỉ giữ cho màn THANK YOU và chữ ký thương hiệu. Câu hỏi 24px/1.5, lời dặn thêm tách xuống dòng riêng bằng `Logic.splitQuestion`. Mọi phần dùng chung một khung: dòng nhãn `Phần … · Câu x/y` trên thẻ, ô tiến độ góc phải luôn là `Đã làm x/y`.
  - UI / Nội dung chính: `Be Vietnam Pro` (300, 400, 500, 600, 700), tối ưu dấu tiếng Việt.
  - Trích dẫn / Thư / Báo cáo dài: `Lora` (500, 600).
- **Nhận diện thương hiệu**: Luôn dùng logo chính thức `logo-dao-thuan.svg` ở góc trái đầu trang và `favicon-dt.svg`; không đặt lặp logo ở cuối trang.
- **Nguyên tắc thiết kế (luôn áp dụng)**: tối giản, tinh tế và sang trọng. Tạo sự sang trọng bằng kiểu chữ, khoảng trống và tối đa một điểm nhấn vàng mảnh mỗi khối; không lặp cùng một thông tin, không thêm con dấu, ánh sáng hay chữ chuyển màu để trang trí.
- **Thẩm mỹ & Tương tác**: Khối thẻ bo góc lớn (`--radius-xl: 24px`, `--radius-lg: 18px`), đổ bóng đa tầng mềm (`--shadow-module`, `--shadow-navy`), chuyển động gọn mượt (`220ms cubic-bezier(0.22, 1, 0.36, 1)`), tôn trọng `prefers-reduced-motion`, không chèn icon/emoji trang trí lòe loẹt hoặc badge rác.
- **Chuẩn hiển thị hỏi – đáp** (màn Xem lại, Trung tâm Điều khiển, thông tin đăng ký): câu hỏi là phần phụ (`Be Vietnam Pro`, `--ink-secondary`), lời khách là trọng tâm (`Lora` 500, `--ink`, cỡ lớn hơn câu hỏi); các câu nối liền bằng đường kẻ mảnh, không tách thành từng thẻ xám; nhãn `Dẫn chứng bổ sung` màu `--gold`. Riêng chế độ Phỏng vấn trực tiếp giữ câu hỏi đậm vì chuyên gia cần đọc để hỏi.
- **Quy ước ngôn từ cố định trên giao diện khách**:
  - Toàn bộ hệ thống **chỉ sử dụng đúng nhãn `Gợi ý`** cho mọi khung gợi ý câu hỏi (không ghi dài thành "Gợi ý để trả lời sát thực tế").
  - Màn chào mừng (`renderWelcomeScreen` trong `docs/app.js`, lời mặc định `DEFAULT_INTRO_*` trong `gas/ClientApi.gs`), mọi màn cùng một khung: tiêu đề, lời dẫn, câu mời bấm, chữ ký "Thân mến! ĐÀO THUẬN" (hệ thống tự cá nhân hoá xưng hô nếu khách có `salutation`; không ghi tên khách trong tiêu đề):
    - Lần đầu: *"Mến chào anh chị!"*; bài online dùng lời "Thuận rất vui được đồng hành… Chúng ta sẽ dành buổi trò chuyện này…", gặp trực tiếp giữ câu "dành khoảng 5–10 phút…"; câu mời *"Anh chị bấm vào bên dưới để bắt đầu hành trình anh chị nhé!"*.
    - Quay lại: *"Mến chào anh chị đã quay trở lại!"*, *"Hành trình vạn dặm bắt đầu từ một bước chân."*, câu mời "…để tiếp tục hành trình anh chị nhé!". Riêng khách gặp trực tiếp lần đầu sang Phần 2 đọc lời "Chúng ta sẽ dành buổi trò chuyện này…".
    - Đổi lời mặc định thì chép lời cũ vào `OLD_DEFAULT_INTROS` để khách đã tạo trước đó cũng thấy lời mới.
