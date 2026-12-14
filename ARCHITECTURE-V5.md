# Kiến trúc hệ thống v5 — "COS Tự lái"

> **Trạng thái:** BẢN NHÁP CHỜ ANH/CHỊ DUYỆT. Chưa sửa dòng code nào.
> **Ngày:** 07/12/2026 · **Nền hiện tại:** v4.2 (nhánh `feat/v4.2-ux-salutation-autosave`)
> **Nguồn nghiệp vụ:** bộ tài liệu `system file/PERSONAL BRAND'S SYSTEM/`, gồm COS-MA-01 A.2; Stage 1–2 V1.1.3; Stage 3 V1.5 (`COS-BP-S3-SOP-01`, `S3-REL-2026-003`, `CHG-S3-MODD-01`, 14/12/2026); Stage 4 V1.3; Stage 5 V1.3.4; Stage 6 V1.7; Stage 7 V1.5; Stage 8 V1.4; Stage 9 V1.4; Interview & Diagnostic System V3.2 (`IDS-REL-2026-001`, gồm Module D); Bản đồ thực chiến V3.0.
> **Chỉ đạo của Founder (07/12/2026):** bỏ qua các điều cấm trong COS (AI không được quyết Gate, phải chạy thử thủ công trước khi tự động, chưa duyệt nhà cung cấp AI…). Founder là người phê duyệt cao nhất. COS vẫn là **khung nghiệp vụ** (Stage, Gate, ID, biểu mẫu, mã dữ liệu); riêng phần "cấm" được thay bằng **chính sách tự động có thể bật/tắt** (mục 5).
> **Quan hệ với `ARCHITECTURE-AI.md`:** tài liệu này là kiến trúc tổng. `ARCHITECTURE-AI.md` trở thành đặc tả chi tiết cho **Lớp AI** (động cơ nhiều bước, AiRuns/AiSteps, hết giờ UrlFetch, chi phí), với danh sách bước thay bằng mục 9 dưới đây.

---

## 0. Tóm tắt một trang

**Mục tiêu:** một chuyên gia làm thương hiệu cá nhân, kể cả chưa biết gì về công nghệ hay quy trình, vẫn mở **một màn hình** là biết hôm nay cần làm gì, bấm **một nút** cho mỗi việc. Phần còn lại hệ thống tự chạy, từ lúc khách để lại thông tin (Stage 1) tới chăm sóc sau dự án (Stage 9).

**Kết luận đánh giá:** v4.2 là một **công cụ phỏng vấn tốt**, nhưng mới phủ khoảng **1/9 hành trình COS** (một phần Stage 3), và AI vẫn phải copy-dán tay. → **Giữ nền kỹ thuật, thay lõi nghiệp vụ.**

**Năm thay đổi lớn:**
1. **Lõi là máy trạng thái 9 Stage của COS**, không còn "GĐ1–4". Mỗi khách đi Lead → Client → Project với đúng ID COS (Lead_ID, Client_ID, Project_ID).
2. **Động cơ tự lái (Orchestrator):** cứ mỗi phút đọc trạng thái từng khách rồi tự làm việc đến hạn, gồm gửi mail, nhắc hẹn, chạy AI, tạo tài liệu, chuyển Stage.
3. **AI là "đội phân tích" gồm khoảng 20 kỹ năng**, gọi thẳng Claude API, không copy-dán. AI chấm điểm, gắn mã bằng chứng, viết báo cáo, đề xuất module, soạn báo giá, hợp đồng và nội dung.
4. **Gate có 3 mức tự động** cho từng Gate: *Tự động* / *AI đề xuất + anh/chị bấm 1 chạm* / *Thủ công*. Mặc định: chỗ nào dính tới tiền, hợp đồng hoặc gửi tài liệu cho khách thì để 1 chạm; còn lại tự động.
5. **Trung tâm mới cho người không biết gì:** màn **"Hôm nay"** (hộp việc cần làm, mỗi thẻ một nút), **Hành trình** (bảng kéo 9 cột), **Hồ sơ khách** (dòng thời gian + nút "Bước tiếp theo"), và **trợ lý trong buổi gặp (Live Copilot)**.

**Giữ nguyên:** chi phí hạ tầng 0đ (GitHub Pages + Apps Script + Google Sheets), URL `/exec`, link khách đang dùng, PIN, sao lưu, hàng đợi offline, giọng nói, xưng hô anh/chị, bộ test, sandbox và `release.sh`.

---

## 1. Đánh giá hệ thống cũ (v4.2)

### 1.1. Điểm mạnh, giữ lại
| Hạng mục | Vì sao giữ |
|---|---|
| Hạ tầng 0đ: Pages + Apps Script + Sheets | Đủ sức cho một chuyên gia (dưới vài trăm khách/năm), không tốn tiền máy chủ, chủ sở hữu tự xem được dữ liệu trong Sheet |
| Cổng khách: lưu 0ms, hàng đợi offline, giọng nói `vi-VN`, xưng hô theo từng khách, chạy được trong Zalo WebView | Đã kiểm chứng qua 10 kịch bản thật (REVIEW-v4.2). Đây là điểm chạm thương hiệu tốt |
| Trung tâm Web có PIN SHA-256, chặn dò mã, cache mở 0ms | Nền bảo mật và tốc độ đủ dùng |
| Live Mode tự lưu, Pre-call Brief, Strategy Canvas + PDF | Là mầm của "Live Copilot" và "Báo cáo chẩn đoán" |
| EventLog, sao lưu hằng ngày giữ 14 bản, RUNBOOK | Vận hành được mà không cần lập trình viên |
| 74 test, sandbox giả lập Sheet, `release.sh` kiểm tra không còn chữ "bạn" | Cho phép nâng cấp lớn mà không làm hỏng bản đang chạy |
| Ghi theo tên cột (`upsertRowByHeader_`, `ensureColumn_`), LockService | Thêm tab hoặc cột mới an toàn, không đụng dữ liệu cũ |

### 1.2. Khoảng cách so với mục tiêu mới
| Yêu cầu mới | v4.2 hiện có | Mức thiếu |
|---|---|---|
| Phủ trọn hành trình COS Stage 1–9 | Chỉ phỏng vấn (một phần Stage 3), chia "GĐ1–4" không khớp COS | 🔴 Rất lớn |
| Tiếp nhận lead và chấm Qualification (Stage 1–2) | Chưa có. Khách được tạo tay | 🔴 |
| Bộ câu hỏi chuẩn V3.2 / Stage 3 V1.4 (37 câu, Pre-work A/B, VoC, Module A/B/C) | 39 câu MECE với bộ mã riêng (1.1.1…4.2.3) | 🔴 |
| Mã dữ liệu 9 loại [F1][F2][O][V][A][G][I][R][U] kèm nguồn, thời điểm, độ tin cậy, Evidence Log E-001… | Chỉ có nhãn F/A/G/Q trong ghi chú Live | 🟠 |
| Vòng đời ID: Lead_ID → Client_ID → Project_ID | Một `client_id` + token | 🟠 |
| Gate G1–G9 có lưu quyết định | Checklist 4 ô mỗi GĐ, không có Gate | 🟠 |
| AI tự chạy nhiều bước, kết quả về Trung tâm | Copy prompt → dán vào ChatGPT → dán ngược lại | 🔴 |
| Báo cáo chẩn đoán 8 phần, chấm 8 chiều có trọng số và độ tin cậy | Strategy Canvas 1 trang | 🟠 |
| Thiết kế giải pháp M1–M5, E1/E2, Blueprint (Stage 4) | Chưa có | 🔴 |
| Báo giá, SOW, hợp đồng, thanh toán theo mốc (Stage 5) | Chưa có | 🔴 |
| Onboarding, Delivery, nghiệm thu, Review, Follow-up (Stage 6–9) | Chưa có | 🔴 |
| Người mới vẫn biết hôm nay làm gì | Phải nhớ quy trình 6 bước. Trung tâm có 5 tab, nhiều nút | 🟠 |
| Gửi tin tự động | Chỉ có email báo cho chính anh/chị. Tin cho khách phải copy tay sang Zalo | 🟠 |
| Đo lường (KPI theo COS) | Chưa có | 🟡 |

### 1.3. Chấm điểm theo mục tiêu mới (1–5)
| Tiêu chí | Điểm | Ghi chú |
|---|:-:|---|
| Độ phủ nghiệp vụ COS | **1** | Một phần Stage 3 |
| Mức tự động | **2** | Có lưu tự động và email báo. AI và tin nhắn vẫn làm tay |
| Dễ dùng cho người mới | **3** | Cổng khách tốt. Trung tâm còn đòi phải biết quy trình |
| Độ tin cậy kỹ thuật | **4** | Có test, sao lưu, log, khóa ghi |
| Khả năng mở rộng mã nguồn | **3** | `CommandCenter.html` dài 3.384 dòng, gộp giao diện và logic trong một file |
| Chi phí | **5** | 0đ |

### 1.4. Kết luận
Nền kỹ thuật đủ tốt để **xây tiếp, không cần làm lại từ đầu**. Thứ phải thay là **mô hình nghiệp vụ**: từ "phiếu phỏng vấn 4 giai đoạn" sang **"hành trình khách 9 Stage có động cơ tự chạy"**.

---

## 2. Nguyên tắc thiết kế v5
1. **Một màn hình, một nút chính.** Mỗi việc chỉ có một hành động chính. Người dùng không cần nhớ quy trình vì hệ thống luôn nói "bước tiếp theo".
2. **Mặc định là tự động.** Việc nào máy làm được thì máy làm. Con người chỉ bấm ở các điểm được chọn trong chính sách Gate (mục 5).
3. **COS là khung, không phải rào cản.** Giữ Stage, Gate, ID, biểu mẫu, mã bằng chứng để dữ liệu sạch và truy được nguồn. Bỏ các điều cấm theo chỉ đạo Founder.
4. **AI phải có căn cứ.** Mọi kết luận AI gắn mã bằng chứng (E-xxx) và mã dữ liệu, nhờ đó anh/chị kiểm nhanh. Mục đích là chất lượng, không phải xin phép.
5. **Không phá cái đang chạy.** Giữ URL `/exec`, link khách và dữ liệu cũ. Mọi nâng cấp tự thêm tab và cột, không xóa.
6. **Cấu hình nằm trong Sheet, không nằm trong code.** Câu hỏi, prompt, giá, mẫu tin, chính sách Gate đều sửa được trong tab, không cần lập trình viên.
7. **Nhân bản được.** Một chuyên gia khác dùng = sao chép một bộ Sheet mẫu, chạy **Trình cài đặt 5 bước** là có hệ thống riêng của họ.

---

## 3. Bức tranh tổng thể

```
┌──────────────────────────── LỚP 1 — CỔNG (GitHub Pages, 0đ) ────────────────────────────┐
│  /dang-ky.html        Form 5 câu tiền thẩm định (Stage 1) · ?src=FB_PAGE…               │
│  /#k=<token>          CỔNG KHÁCH MỘT LINK cho cả hành trình: Pre-work, đặt lịch,        │
│                       xem báo cáo, đồng ý báo giá, thanh toán, nghiệm thu, đánh giá      │
│  /admin.html          TRUNG TÂM: Hôm nay · Hành trình · Hồ sơ · Live Copilot · Cài đặt   │
└───────────────────────────────────────┬─────────────────────────────────────────────────┘
                                        │ doPost (action) — giữ nguyên URL /exec
┌───────────────────────── LỚP 2 — ĐỘNG CƠ (Google Apps Script) ──────────────────────────┐
│  API          ClientApi · AdminApi (PIN) · Webhook (thanh toán)                          │
│  ORCHESTRATOR trigger 1 phút → đọc Journey → tạo/chạy Jobs đến hạn → ghi EventLog        │
│  JOURNEY      máy trạng thái 9 Stage · Gate G1–G9 · chính sách tự động                   │
│  AI ENGINE    ~20 kỹ năng · chạy nhiều bước · JSON có cấu trúc · kiểm tra chất lượng     │
│  DOC ENGINE   tạo Google Docs/PDF từ mẫu: Báo cáo, Blueprint, Báo giá, SOW, Hợp đồng     │
│  NOTIFIER     Gmail · Google Calendar · tin Zalo soạn sẵn (tùy chọn Zalo OA/ZNS)         │
└───────────────────────────────────────┬─────────────────────────────────────────────────┘
                                        │
┌──────────────── LỚP 3 — DỮ LIỆU (Google Sheets + Drive) ──────────────┐   ┌─ BÊN NGOÀI ─┐
│  Cấu hình: Config · Questions · Pipelines · Templates · GatePolicy    │   │ Claude API  │
│  Hành trình: People · Journey · Gates · Tasks · Jobs                  │   │ Gmail/Cal   │
│  Nội dung: Responses · Evidence · Artifacts · AiRuns · Messages       │   │ Drive/Docs  │
│  Tiền: Offers · Payments   ·  Nhật ký: EventLog                       │   │ SePay/VietQR│
│  Drive: 1 thư mục/khách (tài liệu, ghi âm, PDF) · Backup_THCN         │   │ Zalo (tùy)  │
└───────────────────────────────────────────────────────────────────────┘   └─────────────┘
```

---

## 4. Hành trình 9 Stage chạy tự động

Mỗi dòng cho biết: khách làm gì, hệ thống tự làm gì, AI làm gì, anh/chị bấm gì. Cột cuối là **mức tự động mặc định của Gate** (đổi được, xem mục 5).

| Stage (nguồn COS) | Khách | Hệ thống tự làm | AI làm | Anh/chị | Gate · mặc định |
|---|---|---|---|---|---|
| **1. Tiếp nhận lead** (S1–2 V1.1.3) | Điền form 5 câu tiền thẩm định (`/dang-ky`) | Tạo **Lead_ID**, ghi nguồn (6 mã nguồn từ `?src=`), gộp trùng theo SĐT/email, gửi mail cảm ơn ngay | Tóm tắt lead thành 3 dòng | — | *(Stage 1 không có Gate)* |
| **2. Thẩm định** (S1–2) | Trả lời câu bổ sung nếu bị "Pending Information" | Hỏi bổ sung tự động, nhắc sau 48h | Chấm 4 tiêu chí × 0–2 (Problem Fit, Significance, Readiness, Feasibility) → Qualified 6–8 / Nurture 4–5 / Disqualified 0–3, kèm lý do | Bấm duyệt ca 4–5 điểm hoặc ca AI không chắc | **G1** · Tự động khi điểm ≥6 hoặc ≤3 và AI tự tin; còn lại 1 chạm |
| ↳ Chốt buổi chẩn đoán | Đặt lịch (Google Calendar), chuyển khoản 2.900.000đ qua VietQR | Gửi link đặt lịch + mã QR. Xác nhận tiền tự động qua webhook SePay. Tạo **Client_ID**, mở Pre-work | — | — | tự động |
| **3. Chẩn đoán** (S3 V1.5 + V3.2) | Pre-work A/B (câu 1–4) trên cổng; dự buổi 1 (câu 5–15 + Module D nếu kích hoạt), VoC, buổi 2 (câu 16–25 + Module A/B/C) | Nhắc Pre-work, gửi lịch, tạo thư mục Drive, nhận bản ghi buổi gặp | **Pre-call Brief** (kiểm tra trước buổi gặp, gợi ý tín hiệu Module D, danh sách câu cần xác minh) → **Live Copilot** gắn mã + thuộc tính mô tả ngay trong buổi → **Evidence Log** → 10 lớp phân tích (+ nhánh Module D khi kích hoạt) → Priority Matrix P1/P2/P3 → chấm 8 chiều (+ 6 chiều riêng Module D nếu bật) → **Báo cáo 8 phần** | Dẫn buổi gặp (Copilot nhắc câu, lời mở đầu V1.5, quyết định kích hoạt Module D theo tín hiệu). Đọc báo cáo rồi bấm **Gửi khách** | **G2** · 1 chạm (báo cáo là thứ khách thấy) |
| ↳ Khách chọn hướng | Chọn trên cổng: Tự triển khai / Tư vấn trọng tâm / Đồng hành DWY; rồi Proceed / Defer / Decline | Ghi Client Decision; Defer → hẹn nhắc; Decline → sang Stage 9 rút gọn | — | — | tự động |
| **4. Thiết kế giải pháp** (S4 V1.3) | — | Tạo bản Solution Blueprint từ mẫu | Đánh giá đủ điều kiện M1–M5 (E1/E2, MHC-01…05), chọn Primary/Supporting, viết Blueprint, Acceptance Matrix, timeline, rủi ro | Đọc Blueprint, sửa nếu cần, bấm **Duyệt** | **G3** · 1 chạm |
| **5. Báo giá & ký** (S5 V1.3.4) | Xem báo giá trên cổng, bấm **Đồng ý**, ký (gõ họ tên + OTP email), thanh toán đợt 1 | Tính giá theo công thức S5 §5 (giá sàn, biên lợi nhuận), tạo Báo giá + SOW + Hợp đồng (Google Docs → PDF), gửi, nhắc hạn hiệu lực. Ký xong và nhận đợt 1 → tạo **Project_ID** | Soạn Proposal/SOW, chia mốc thanh toán, rà mâu thuẫn giữa 3 tài liệu | Chốt giá (sửa 1 ô), bấm **Gửi báo giá** | **G4** · 1 chạm để gửi; tự chuyển Stage khi khách ký + tiền về |
| **6. Onboarding** (S6 V1.7) | Điền form khởi động (tài khoản, KPI nền, tài liệu), đặt lịch kickoff | Tạo checklist onboarding, workspace, quyền Drive, lịch kickoff | Soạn Project Brief, kiểm checklist G6.1–G6.8 | — | **G6** · Tự động khi đủ checklist |
| **7. Triển khai** (S7 V1.5) | Nhận từng sản phẩm trên cổng: **Chấp nhận** / **Yêu cầu sửa** | Tạo work item theo module, nhắc hạn, báo trễ, quản lý yêu cầu thay đổi (CR), báo mốc thanh toán | Soạn bản nháp từng sản phẩm (định vị, Offer, Content Pillars, lịch nội dung, kịch bản bán hàng, SOP…), QA chéo với Blueprint. Buổi 3 V3.2 (câu 26–31) dùng ở đây cho M3 | Duyệt bản nháp rồi gửi khách | **G7** · Tự động khi mọi sản phẩm được chấp nhận |
| **8. Đánh giá & đóng** (S8 V1.4) | Điền phiếu đánh giá, xác nhận KPI | Đối soát công nợ, thu quyền truy cập, chốt lưu trữ dữ liệu | So sánh KPI thực tế với nền, rút bài học, viết bản Case Study nháp | — | **G8** · Tự động khi có đánh giá + đủ tiền |
| **9. Chăm sóc sau** (S9 V1.4) | Trả lời check-in 30/60/90 ngày; Buổi 4 V3.2 (câu 32–37) ở mốc 3–6 tháng | Gửi check-in theo lịch, xin testimonial và giới thiệu, đề xuất gói tiếp theo | Tóm tắt phản hồi, phát hiện cơ hội bán tiếp | — | **G9** · Tự động sau mốc cuối |

> **Bộ câu hỏi:** đặt 37 câu V3.2 đúng vị trí trong hành trình. Câu 1–25 + VoC + Module A/B/C ở Stage 3; câu 26–31 ở Stage 7 (M3); câu 32–37 ở Stage 9. Đây là **đề xuất của em**. V3.2 không gán câu vào Stage nên anh/chị cần chốt (mục 15).

---

## 5. Chính sách tự động cho Gate (thay cho các điều cấm COS)

Tab `GatePolicy`, mỗi Gate một dòng:

| Cột | Ý nghĩa |
|---|---|
| `gate` | G1, G2, G3, G4, G6, G7, G8, G9 |
| `mode` | `AUTO` (AI quyết, hệ thống chuyển Stage ngay) · `ONE_TAP` (AI điền sẵn quyết định và lý do, anh/chị bấm 1 chạm) · `MANUAL` (anh/chị tự quyết) |
| `auto_if` | Điều kiện để AUTO được phép chạy, ví dụ `score>=6 && confidence=HIGH`. Không đạt thì tự hạ xuống ONE_TAP |
| `notify` | Có báo anh/chị khi AUTO chạy hay không |
| `undo_hours` | Số giờ được **hoàn tác** sau một quyết định AUTO. Mặc định 24h, trước khi khách nhận tin |

Thêm một công tắc trên từng hồ sơ: **"Tự lái hoàn toàn"**. Bật lên thì mọi Gate của khách đó chạy AUTO, trừ G4, vì G4 cần khách ký và tiền về.

Mọi quyết định, dù AUTO hay người bấm, đều ghi vào tab `Gates`: ai hoặc AI nào quyết, kết quả PASS / CONDITIONAL PASS / HOLD, lý do, các mã bằng chứng đã dùng, thời điểm. Nhờ vậy vẫn giữ được dấu vết như COS mà không chặn tốc độ.

---

## 6. Trung tâm cho người "không biết gì"

### 6.1. Màn "Hôm nay" (trang mặc định)
- Danh sách **thẻ việc**, sắp theo mức gấp. Mỗi thẻ có: tên khách · việc cần làm · vì sao · **một nút chính**.
  - Ví dụ: *"Chị Mai — Báo cáo chẩn đoán đã xong, đọc 5 phút rồi gửi"* → **[Xem & Gửi]**
  - Ví dụ: *"Anh Hùng — 4/8 điểm, AI chưa chắc nên Qualified hay Nurture"* → **[Quyết định]**
  - Ví dụ: *"Buổi chẩn đoán với chị Lan lúc 14:00 — Brief đã sẵn"* → **[Mở Copilot]**
- Thanh trên cùng hiện 4 con số: Lead mới · Chờ anh/chị · AI đang chạy · Tiền về tuần này.
- Hết việc thì hiện "Hôm nay đã xong 🎉", kèm việc của ngày mai.

### 6.2. Màn "Hành trình"
Bảng 9 cột (Stage 1–9), mỗi khách là một thẻ. Thẻ có màu: xanh (đang chạy tự động), vàng (chờ anh/chị), đỏ (trễ hạn hoặc lỗi), xám (Nurture/Defer). Bấm vào thẻ để mở Hồ sơ.

### 6.3. Hồ sơ khách
- **Đầu trang:** tên, xưng hô, Stage hiện tại, nút lớn **"Bước tiếp theo"** (đúng việc hệ thống đang chờ).
- **Dòng thời gian:** mọi sự kiện như form, lịch, câu trả lời, AI chạy, Gate, tin đã gửi, tiền.
- **Tab:** Câu trả lời · Bằng chứng (Evidence Log có bộ lọc theo mã) · Tài liệu (Báo cáo, Blueprint, Báo giá… kèm phiên bản) · AI (các lần chạy, xem từng bước, chạy lại bước) · Tiền · Ghi chú.
- **Playbook bên phải:** hướng dẫn ngắn cho Stage hiện tại (lấy từ SOP), ví dụ "Ở Stage 3 cần: lời mở đầu, 7 câu Evidence Pinning…". Người mới đọc là làm theo được.

### 6.4. Live Copilot (dùng trong buổi gặp)
- Màn hình chia đôi: **câu đang hỏi + câu đào sâu + lời nhắc chống dẫn dắt** | **ô ghi chú hoặc chữ chuyển từ giọng nói**.
- AI gắn mã [F1]/[V]/[A]… cho từng ý ngay khi gõ hoặc nói. Câu trả lời chưa có bằng chứng thì nhắc hỏi bằng câu Evidence Pinning.
- Thanh tiến độ phủ nội dung: "Đã có 2 case study, thiếu số liệu kết quả", "Chưa hỏi Urgency".
- Kết thúc buổi: bấm **[Xong buổi]** là pipeline phân tích tự chạy. Bản ghi âm Meet/Zoom (nếu có) thả vào thư mục Drive của khách là hệ thống tự lấy.

### 6.5. Trình cài đặt lần đầu (5 bước, khoảng 15 phút)
1. Tên thương hiệu, xưng hô, ảnh đại diện.
2. Bảng giá (mặc định lấy từ S1–2: Chẩn đoán 2.900.000đ, Kiến trúc hệ thống 29.800.000đ).
3. Tài khoản ngân hàng → tạo VietQR; tùy chọn kết nối SePay để tự xác nhận tiền.
4. Link đặt lịch Google Calendar.
5. Khóa Claude API và mức trần chi phí/tháng.

Xong 5 bước thì hiện **link form đăng ký** để dán lên Facebook, Zalo, website.

### 6.6. Quy tắc giao diện
- Không có thuật ngữ COS nào hiện ra mà không kèm giải thích tiếng Việt (di chuột hoặc chạm để xem). Ví dụ "G2 — Duyệt báo cáo chẩn đoán".
- Mọi nút nguy hiểm (gửi khách, chuyển Stage) đều có **hoàn tác** trong một khoảng thời gian, thay vì hộp "Có chắc không?".
- Dùng tốt trên điện thoại: màn Hôm nay và nút Duyệt bấm được bằng ngón cái.

---

## 7. Cổng khách: một link cho cả hành trình
Giữ `#k=<token>` hiện có. Cổng tự đổi nội dung theo Stage của khách:

| Stage | Khách thấy |
|---|---|
| 2 | Câu hỏi bổ sung (nếu có) → đặt lịch + mã QR thanh toán |
| 3 | Pre-work A/B (giữ mọi điểm mạnh v4.2: lưu 0ms, giọng nói, offline), lịch buổi gặp, rồi **Báo cáo chẩn đoán** + 3 lựa chọn |
| 5 | Báo giá, SOW, hợp đồng → **Đồng ý & ký** → QR đợt 1 |
| 6 | Form khởi động, đặt lịch kickoff |
| 7 | Danh sách sản phẩm: Chấp nhận / Yêu cầu sửa, kèm ô góp ý |
| 8–9 | Phiếu đánh giá, check-in, xin testimonial và giới thiệu |

Link sai hoặc hết hạn vẫn dùng màn lỗi có lối ra như v4.2.

---

## 8. Động cơ tự lái (Orchestrator)

### 8.1. Cách chạy
- **Trigger mỗi 1 phút** gọi `tick_()`:
  1. Lấy khóa (LockService) để không chạy chồng.
  2. Đọc `Jobs` có trạng thái `queued`/`retry` và đã đến giờ `run_at`.
  3. Chạy tối đa khoảng 4 phút, rồi dừng và để lần sau chạy tiếp, tránh giới hạn 6 phút của Apps Script.
- **Sự kiện tạo Job:** khách nộp form, khách bấm trên cổng, tiền về (webhook), anh/chị bấm Duyệt, AI chạy xong một bước, đến hạn nhắc.
- **Máy trạng thái (`Journey`):** mỗi khách có `stage`, `substate` (ví dụ `S3-PREWORK`, `S3-SESSION1-DONE`, `S3-REPORT-READY`, `S3-G2-PASS`) và `next_action`. Bảng chuyển trạng thái nằm trong code, đã có test.

### 8.2. Loại Job
| Job | Ví dụ |
|---|---|
| `ai_run` | Chạy một pipeline AI (mục 9) |
| `send_message` | Gửi mail hoặc soạn tin Zalo theo mẫu `Templates` |
| `reminder` | Nhắc khách làm Pre-work sau 48h, nhắc báo giá sắp hết hạn |
| `make_doc` | Tạo Google Doc/PDF từ mẫu |
| `gate_eval` | Đánh giá Gate theo `GatePolicy` |
| `sla_check` | Phát hiện việc trễ để đẩy lên màn Hôm nay |

Mỗi Job có `attempts`, `last_error`, thử lại với thời gian chờ tăng dần (1 → 5 → 30 phút). Sau 3 lần lỗi thì thành thẻ đỏ trên màn Hôm nay.

---

## 9. Lớp AI: "đội phân tích" gồm các kỹ năng

### 9.1. Danh mục kỹ năng (tab `Pipelines`, sửa được prompt)
| # | Kỹ năng | Stage | Đầu ra (JSON có cấu trúc) | Model gợi ý |
|---|---|---|---|---|
| 1 | Tóm tắt lead | 1 | 3 dòng + nhu cầu chính | Haiku 5.5 |
| 2 | Chấm Qualification | 2 | 4 điểm × 0–2, outcome, lý do, độ tự tin | Sonnet 5.5 |
| 3 | Pre-session Audit / Pre-call Brief | 3 | Danh sách câu cần xác minh, điểm mâu thuẫn, câu nên hỏi sâu | Sonnet 5.5 |
| 4 | Gắn mã trực tiếp (Live) | 3 | Mỗi ý → mã [F1…U] + nguồn + độ tin cậy | Haiku 5.5 |
| 5 | Lập Evidence Log | 3 | E-001… (tuyên bố, bằng chứng, mã, độ tin cậy, còn thiếu) | Sonnet 5.5 |
| 6 | Trích Case Study | 3 | Bối cảnh, vấn đề, hành động, kết quả, bằng chứng | Sonnet 5.5 |
| 7 | Tổng hợp VoC | 3 | Mẫu VoC §19 V3.2 | Sonnet 5.5 |
| 8 | 10 lớp phân tích (Capability → Unknown & Risk) | 3 | 12 đầu ra Strategic Diagnosis §31 V3.2 | **Opus 5.5** |
| 9 | Priority Matrix + chấm 8 chiều | 3 | P1/P2/P3; 8 điểm 1–5 × trọng số; độ tin cậy; cờ cảnh báo §38 | **Opus 5.5** |
| 10 | Viết Báo cáo chẩn đoán 8 phần | 3 | Văn bản cho khách (anh/chị, giọng thương hiệu) | **Opus 5.5** |
| 11 | Kiểm tra chất lượng (chạy sau 8–10) | 3 | Kết luận nào thiếu nguồn, con số nào AI tự bịa, chỗ nào lẫn giả thuyết với sự thật | Sonnet 5.5 |
| 12 | Đánh giá đủ điều kiện M1–M5 (E1/E2, MHC) | 4 | Trạng thái từng module + lý do | **Opus 5.5** |
| 13 | Viết Solution Blueprint + Acceptance Matrix | 4 | Theo mẫu S4 §11 (10 phần) | **Opus 5.5** |
| 14 | Soạn Proposal + SOW + mốc thanh toán | 5 | Theo công thức giá S5 §5–6 | Sonnet 5.5 |
| 15 | Rà khớp Proposal/SOW/Hợp đồng | 5 | Danh sách chỗ lệch | Sonnet 5.5 |
| 16 | Project Brief + checklist G6 | 6 | — | Sonnet 5.5 |
| 17 | Soạn sản phẩm theo module (M1–M5) | 7 | Định vị, Offer, Content Pillars, lịch 4 tuần, bài mẫu… | Opus/Sonnet |
| 18 | Báo cáo đánh giá dự án + Case Study nháp | 8 | KPI thực tế so với nền, bài học | Sonnet 5.5 |
| 19 | Tóm tắt check-in + phát hiện cơ hội | 9 | — | Haiku 5.5 |

### 9.2. Tri thức nền (Knowledge Pack)
- Ghép các tài liệu nguồn (V3.2 gồm Module D, Stage 3 V1.5, Stage 4 V1.3, Bản đồ V3.0, hướng dẫn giọng thương hiệu) thành **một Google Doc tri thức**, cộng thêm **phần hướng dẫn (instructions) của Custom GPT "Solo Brand VSE"** để giữ đúng phong cách AI anh/chị đã tinh chỉnh.
- Đưa vào phần đầu prompt và **cache** lại (prompt caching), nên các lần gọi sau rẻ và nhanh hơn.

### 9.3. Chất lượng
- Đầu ra bắt buộc là JSON theo schema (structured outputs) để Sheet và Docs đọc được, không phải "đoán" văn bản.
- Kỹ năng 11 luôn chạy sau các bước tổng hợp. Có lỗi nghiêm trọng thì tự chạy lại bước đó một lần, sau đó mới báo anh/chị.
- Mọi kết luận đều phải có `evidence_ids`. Kết luận không có nguồn bị gắn nhãn "giả thuyết".

### 9.4. Chi phí và giới hạn
- Chi tiết cơ chế gọi API, hết giờ UrlFetch, Batch API và ước tính chi phí nằm ở `ARCHITECTURE-AI.md` §5, §9, §10.
- Ước tính sơ bộ: khoảng **1–3 USD cho trọn pipeline Stage 3 một khách** (nhiều bước Opus). **Cần đo lại** ở Phase 1.
- Có `ai_monthly_budget_usd`: chạm trần thì AI dừng và báo, không âm thầm chạy tiếp.

---

## 10. Dữ liệu

### 10.1. Các tab (tự tạo khi nâng cấp, không xóa tab cũ)
| Vùng | Tab | Nội dung chính |
|---|---|---|
| Cấu hình | `Config` | Giữ + thêm khóa mới (giá, ngân hàng, lịch, ngân sách AI) |
| | `Questions` | Thay bằng ngân hàng câu V3.2: `code` (Q01…Q37, PW-1A…, VOC-1…, MA-A1…), `stage` (1–9), `session`, `question_live/self`, `probes`, `evidence_pinning`, `anti_leading` |
| | `Templates` | Mẫu tin nhắn, mail, Docs theo Stage |
| | `Pipelines` | Kỹ năng AI và các bước (thay `AiPipeline` ở bản AI cũ) |
| | `GatePolicy` | Mục 5 |
| Hành trình | `People` | Một dòng/người: `lead_id`, `client_id`, `project_id`, tên, xưng hô, liên hệ, `source`, `token` |
| | `Journey` | `person_id`, `stage`, `substate`, `next_action`, `due_at`, `autopilot`, `owner` |
| | `Gates` | Nhật ký quyết định Gate (mục 5) |
| | `Tasks` | Việc cho người (màn Hôm nay) |
| | `Jobs` | Hàng đợi việc cho máy (mục 8) |
| Nội dung | `Responses` | Giữ, thêm `session`, `question_code_v32` |
| | `Evidence` | `evidence_id` E-001…, `person_id`, `claim`, `code` [F1…U], `source`, `captured_at`, `confidence`, `missing`, `next_action` |
| | `Artifacts` | Tài liệu sinh ra: loại, phiên bản, `doc_url`, trạng thái (Nháp AI → Đã duyệt → Đã gửi → Khách chấp nhận) |
| | `AiRuns` / `AiSteps` | Như `ARCHITECTURE-AI.md` §7 |
| | `Messages` | Mọi tin đã hoặc sẽ gửi: kênh, mẫu, trạng thái |
| Tiền | `Offers` | Báo giá: giá trước thuế, thuế, tổng, hạn hiệu lực, mốc |
| | `Payments` | Mốc, số tiền, hạn, trạng thái, mã giao dịch |
| Nhật ký | `EventLog` | Giữ nguyên |

`LiveNotes` và `StageReviews` cũ giữ nguyên để đọc lịch sử, dữ liệu mới ghi vào `Evidence` và `Gates`.

> **Đã triển khai ở Phase 0+1 (07/12/2026) — khác bảng trên ở 3 điểm, có chủ đích:**
> - **Không tạo tab `People`.** Tab `Clients` cũ tiếp tục là sổ khách (thêm cột `email`, `phone`, `lead_id`, `project_id`), tab `Journey` khóa theo `client_id`. Lý do: giữ nguyên token/link khách và mọi chỗ đang đọc `Clients`; `People` sẽ tách ra ở Phase 2 khi có Lead chưa thành khách.
> - **Không tạo tab `Tasks`.** Việc trên màn Hôm nay được **tính** từ `Journey` + `AiRuns` + `Jobs` mỗi lần mở, nên không bao giờ lệch trạng thái.
> - **Cổng khách v32 có 5 phần**: 1 = Chuẩn bị (Q01–Q04 A/B), 2 = Buổi 1 (Q05–Q15), 3 = Buổi 2 (Q16–Q25 A/B), 4 = Buổi 3 – Nội dung & tài sản (Q26–Q31), 5 = Buổi 4 – Rà soát tăng trưởng (Q32–Q37, có Đợt như GĐ4 cũ). Chẩn đoán Stage 3 chỉ xét phần 1–3; Q26–Q37 không bị tính là "thiếu". Template v32 cũ (3 phần) được setup nâng lên 5 phần đúng một lần.
> - **Live Copilot** là một tab trong hồ sơ khách (chưa tách màn riêng): đồng hồ buổi, câu cần hỏi từ Pre-call Brief, câu hỏi của phần đang mở + câu đào sâu, chuỗi 7 câu ghim bằng chứng, ghi nhanh với 9 mã V3.2, AI gợi ý hỏi tiếp sau mỗi lần lưu, đẩy ghi chú sang Evidence Log một chạm. Trạng thái tick/đồng hồ lưu trên trình duyệt của chuyên gia.
> - **Docs/PDF**: báo cáo và Brief xuất ra Google Docs + PDF trong thư mục `THCN_AI_Data` (chưa tách thư mục từng khách, chưa dùng file mẫu). Tự xuất khi duyệt G2; email gửi khách đính kèm PDF. Khách tự lưu PDF trên cổng bằng nút In / Lưu PDF, nên không cần chia sẻ file Drive.
> - Tab đã tạo: `Pipelines`, `GatePolicy`, `Journey`, `Gates`, `Jobs`, `Evidence`, `Artifacts`, `AiRuns`, `AiSteps`. Văn bản > 45.000 ký tự (báo cáo dài) tự lưu sang Drive (`THCN_AI_Data`), ô chỉ giữ `drive:<id>`.
> - **Cập nhật Stage 3 V1.5 & V3.2 Module D (14/12/2026)**:
>   - Thêm **18 câu hỏi Module D (`D1`–`D18`, 6 nhóm `MD.D1`–`MD.D6`)** ở chế độ hỏi trực tiếp có điều kiện (`mode: 'live'`, không nằm trong `template v32` nên khách không thấy trên cổng và không bị tính là thiếu khi chưa kích hoạt).
>   - Tab `Journey` thêm `module_d_status` (`unreviewed` / `signal` / `recommended` / `active` / `not_needed`) và `module_d_rationale`. Tab `Evidence` thêm `descriptor` (`SELF-REPORTED`, `ASPIRATION`, `HYPOTHESIS`, `UNKNOWN`) bổ sung cho 9 mã `[F1..U]`.
>   - `S3_BRIEF` tự đánh giá tín hiệu Module D (`module_d_assessment`); `S3_DIAGNOSIS` thêm bước `module_d` (chỉ chạy khi `module_d_status === 'active'`, ngược lại tự `skipped` không tốn chi phí AI), xuất 7 bản đồ `D-01`..`D-07`, tiểu mục *Worldview & Vision Synthesis* và bảng điểm **6 chiều riêng** (`Experience Depth`..`Execution Connection`, thang 1–5 hoặc `[U]`) tách biệt tuyệt đối khỏi điểm tổng 8 chiều V3.2.
>   - Trung tâm Điều khiển (`CommandCenter.html` / `docs/admin.html`) bổ sung điều khiển Module D ở tab **AI & Báo cáo**, thuộc tính mô tả ở **Bằng chứng**, và 18 câu `D1`–`D18` + 5 lớp đào sâu (`What / Why / Origin / Challenge / Action`) trong **Live Copilot**.

### 10.2. ID
- *Phase 0+1 giữ `client_id` dạng `C001`; hàm `nextSeqId_` (dạng `PREFIX-YYMM-NNNN`) đã có sẵn cho Lead/Project ở Phase 2–3.*
- `L-YYMM-NNNN` (Lead) → `C-YYMM-NNNN` (Client, tạo khi qua G1 và trả phí chẩn đoán) → `P-YYMM-NN` (Project, tạo khi qua G4).
- `client_id` cũ của v4.2 được ánh xạ sang `C-…`. Token giữ nguyên nên link khách không đổi.

### 10.3. Quy mô
Google Sheets tối đa 10 triệu ô. Một khách trọn hành trình ước khoảng 2–5 nghìn ô, nên dư sức cho hàng nghìn khách. Ghi chú dài (báo cáo, transcript) để trong Google Docs, Sheet chỉ giữ link.

---

## 11. Tích hợp bên ngoài
| Việc | Cách làm | Tự động |
|---|---|---|
| Email cho khách và cho anh/chị | GmailApp | ✅ (tài khoản Gmail cá nhân giới hạn **100 người nhận/ngày**) |
| Đặt lịch | Google Calendar Appointment Schedule. Trigger đọc lịch mới để gắn đúng khách | ✅ |
| Tài liệu và PDF | Google Docs từ mẫu → xuất PDF vào thư mục Drive của khách | ✅ |
| Thu tiền | VietQR (mã QR chứa số tiền + nội dung `C-2612-0007`). **SePay** gửi webhook khi tiền về → tự khớp | ✅ nếu dùng SePay; không thì anh/chị bấm "Đã nhận" |
| Ký hợp đồng | Trên cổng: xem PDF → gõ họ tên → mã OTP qua email → lưu bằng chứng (thời điểm, IP, bản PDF có mã băm). Muốn chặt hơn thì nối DocuSign/eSign VN ở phase sau | ✅ |
| Zalo | Phase đầu: soạn sẵn, bấm 1 chạm để copy hoặc mở Zalo. Phase sau: **Zalo OA + ZNS** (có phí theo tin) để gửi tự động | ⚠️ bán tự động |
| Bản ghi buổi gặp | Thả file vào thư mục Drive của khách. Nếu có transcript Meet thì lấy text. Ghi âm thô thì dùng dịch vụ chuyển giọng nói (chọn ở Phase 1) | ✅ |
| AI | Claude API qua UrlFetchApp, khóa đặt trong Script Properties | ✅ |

---

## 12. Chuyển đổi từ v4.2 (không làm hỏng gì đang chạy)
1. **Giữ** URL `/exec`, token khách, tab cũ. Chỉ **thêm** tab và cột.
2. Lệnh menu "Nâng cấp lên v5" làm 4 việc:
   - Tạo tab mới.
   - Ánh xạ khách cũ sang `People` + `Journey`: khách đang ở GĐ1–2 → Stage 3 `S3-PREWORK`/`S3-SESSION…`; khách đã xong → Stage 3 `S3-REPORT-PENDING`.
   - Ánh xạ câu trả lời cũ sang mã V3.2 theo bảng ánh xạ (mục 13, Phase 0).
   - Chuyển nhãn F/A/G cũ: F → [F2], A → [A], G → [G], kèm độ tin cậy "Trung bình".
3. Chạy trên **sandbox** trước, sau đó chạy trên một **bản sao** của Sheet thật, rồi mới tới Sheet thật. Có sao lưu ngay trước khi chạy.
4. Màn khách v4.2 vẫn chạy song song cho tới khi cổng v5 qua test.

---

## 13. Lộ trình
| Phase | Nội dung | Xong khi |
|---|---|---|
| **0. Nền** | Bảng ánh xạ 39 câu cũ ↔ 37 câu V3.2; tab mới; `People`/`Journey`/`Jobs`/`Gates`; Orchestrator chạy mỗi phút; lệnh nâng cấp; test máy trạng thái | Sandbox: tạo khách → đi hết Stage 3 bằng tay → EventLog đúng |
| **1. Stage 3 tự lái** *(giá trị lớn nhất)* | Ngân hàng câu V3.2 trên cổng; Live Copilot; 9 mã + Evidence Log; kỹ năng AI 3–11; Báo cáo 8 phần (Docs/PDF); màn **Hôm nay** + Hồ sơ mới; G2 | Một khách thật: từ Pre-work tới báo cáo gửi khách, anh/chị chỉ bấm ≤5 lần; đo chi phí AI thực tế |
| **2. Cửa vào (Stage 1–2)** ✅ *(đã xây)* | `/dang-ky`, mã nguồn, gộp trùng, chấm Qualification, đặt lịch, VietQR + SePay, G1, tạo Client_ID | Lead từ Facebook tới đã trả phí, đặt lịch, không thao tác tay |
| **3. Bán (Stage 4–5)** | Kỹ năng 12–15, Blueprint, công cụ tính giá, Báo giá/SOW/Hợp đồng, ký trên cổng, mốc thanh toán, G3/G4, Project_ID | Từ báo cáo chẩn đoán tới hợp đồng đã ký trong 1 ngày |
| **4. Làm & giữ (Stage 6–9)** | Onboarding, work item, nghiệm thu trên cổng, CR, Review, check-in 30/60/90, testimonial | Một dự án chạy trọn vòng trên sandbox |
| **5. Đóng gói** | Trình cài đặt 5 bước, Sheet mẫu, hướng dẫn video, chế độ "Tự lái hoàn toàn", Zalo OA (tùy chọn) | Một chuyên gia khác tự cài và chạy khách đầu tiên trong 1 buổi |

Mỗi phase phát hành qua `release.sh` (test → kiểm danh xưng → nhánh `gas` → cập nhật **bản triển khai hiện tại**).

---

### 13.1. Ghi chú Phase 2 (đã xây)
- **Tab `Leads`** (không tách `People`): một dòng mỗi lead, mã `L-YYMM-NNNN`, `token` riêng cho trang trạng thái `dang-ky.html#l=<token>`; lead thành khách thì `Clients.lead_id` trỏ ngược lại.
- **API công khai** `lead:config|submit|status|answerMore|claimPaid|markBooked` (không cần token khách); bẫy bot bằng ô ẩn, giới hạn 12 lượt gửi/phút.
- **Gộp trùng** theo SĐT (chuẩn hoá `+84→0`) hoặc email: không tạo lead mới, gộp câu trả lời vào lead cũ, mở lại thẩm định nếu lead đang Nuôi dưỡng/Không phù hợp. Chỉ trả lại link hồ sơ cũ khi khớp **cả** SĐT và email.
- **AI thẩm định** gọi trực tiếp (pipeline `LEAD_QUALIFY`, Sonnet 5.5, schema `qualify`), điểm kẹp 0–2 × 4 tiêu chí; không có khóa/chạm trần ngân sách thì chuyển chuyên gia, không chặn lead.
- **G1** ghi vào tab `Gates` (`client_id` = mã lead). AI tự quyết có hạn hoàn tác `lead_auto_delay_min`; khách chỉ thấy kết quả sau hạn đó.
- **Thanh toán**: VietQR ảnh tĩnh `img.vietqr.io` (không cần API key); nội dung `THCN<mã lead>`. SePay webhook `?sepay=<bí mật>` chống ghi trùng theo mã giao dịch; thiếu tiền thì chỉ báo chuyên gia.
- **Tạo khách**: `ccCreateClient` (template mặc định `v32`) → hành trình `S3-PREWORK`, email link phần Chuẩn bị gửi ngay.
- **Đặt lịch**: dùng link ngoài (`booking_url`); khách bấm "Chọn lịch" được ghi `booked_at`. Đồng bộ lịch hai chiều để Phase 5.

## 14. Giới hạn và rủi ro
| Rủi ro | Ảnh hưởng | Cách xử lý |
|---|---|---|
| Apps Script tài khoản thường: trigger chạy tối đa **90 phút/ngày**, mỗi lần tối đa 6 phút | Nhiều khách chạy AI cùng ngày sẽ bị nghẽn | Bước dài chuyển sang Batch API; Orchestrator xếp hàng. Khi vượt khoảng 30 khách/tháng thì cân nhắc Google Workspace (6 giờ/ngày) |
| Gmail 100 người nhận/ngày | Ngày cao điểm có thể chạm trần | Gom tin; Workspace (1.500/ngày) hoặc Zalo ZNS |
| UrlFetch hết giờ khi Opus viết dài | Bước AI lỗi | Chia nhỏ bước, Batch API, thử lại (xem `ARCHITECTURE-AI.md` §9) |
| AI viết sai hoặc bịa số liệu | Báo cáo gửi khách bị sai | Kỹ năng 11 kiểm tra; bắt buộc `evidence_ids`; G2 để 1 chạm mặc định |
| Gate AUTO quyết sai | Khách bị xếp nhầm | `auto_if` + hoàn tác 24h + nhật ký `Gates` |
| Chi phí AI tăng | — | Trần chi phí tháng; dùng Haiku/Sonnet cho bước nhẹ; cache tri thức |
| Pháp luật về dữ liệu cá nhân (Luật Bảo vệ dữ liệu cá nhân, hiệu lực 01/01/2026) | Độc lập với COS | Thêm một dòng "dữ liệu được xử lý bằng công cụ AI" vào nội dung đồng ý trên cổng; xóa dữ liệu khi khách yêu cầu |
| `CommandCenter.html` quá dài | Khó sửa tiếp | Tách thành nhiều file giao diện (Hôm nay / Hành trình / Hồ sơ / Copilot) khi làm Phase 1 |

---

## 15. Anh/chị cần chốt
1. **Vị trí câu hỏi trong hành trình:** câu 26–31 ở Stage 7 và câu 32–37 ở Stage 9 như mục 4, hay giữ cả 37 câu ở Stage 3?
2. **Mức tự động mặc định của Gate** (mục 4–5): đồng ý bảng mặc định, hay muốn G2 (gửi báo cáo cho khách) cũng AUTO?
3. **Thu tiền:** dùng SePay để tự xác nhận chuyển khoản, hay bấm "Đã nhận" bằng tay?
4. **Zalo:** chỉ soạn sẵn + copy (miễn phí), hay đăng ký Zalo OA/ZNS để gửi tự động (có phí)?
5. **Phạm vi người dùng:** chỉ anh/chị dùng, hay đóng gói cho chuyên gia khác (Phase 5)?
6. **Custom GPT "Solo Brand VSE":** anh/chị dán phần Instructions vào để đưa vào Knowledge Pack.
7. **Bắt đầu từ Phase 0 + 1** (Stage 3 tự lái) như đề xuất?

---

## Phụ lục A. Tài liệu COS nào điều khiển phần nào của hệ thống
| Tài liệu | Dùng cho |
|---|---|
| COS-MA-01 V1.1 A.2 | Máy trạng thái, Gate G1–G9 (G5 bỏ trống), vòng đời ID, Handoff Envelope |
| CJ-S1S2-01 V1.1.3 | `/dang-ky`, mã nguồn, trạng thái lead, rubric Qualification, bảng giá |
| COS-BP-S3-SOP-01 V1.5 + V3.2 (`IDS-REL-2026-001`) | Ngân hàng câu (37 câu + 18 câu Module D), lời mở đầu, Evidence Pinning, 9 mã + 4 thuộc tính mô tả, 10 lớp phân tích, Priority Matrix, Báo cáo 8 phần, Module D (D-01..D-07 & 6 chiều riêng), G2 |
| COS-BP-S4-SOP-01 V1.3 | M1–M5, E1/E2, MHC-01…05, Blueprint 10 phần, G3 |
| COS-BP-S5-SOP-01 V1.3.4 + Forms V1.1 | Công thức giá, mốc thanh toán, Proposal/SOW/MSA, CDR, G4 |
| COS-BP-S6…S9 | Checklist onboarding G6.1–6.8, work item và nghiệm thu, closeout G8, follow-up G9 |
| COS-GOV-DDS-01 V1.1 | Lệnh "Xóa/ẩn danh dữ liệu khách" (DELETE / ANONYMIZE / RESTRICT) |
| Bản đồ V3.0 | Nội dung Playbook, Module A/B/C, nhịp vận hành, KPI theo mô hình |

## Phụ lục B. Việc dọn bộ tài liệu nguồn (không chặn việc xây)
- Register V1.7 đã được cập nhật nội dung ngày 14/12/2026 để đồng bộ Stage 3 V1.5 (`S3-REL-2026-003`, `CHG-S3-MODD-01`) và Interview & Diagnostic System V3.2 (`IDS-REL-2026-001`). Lưu ý nhỏ còn mở trong COS-MA-01: nhãn nội bộ `3.2.1` trong thân file V3.2 cần chuẩn hóa về `V3.2` theo Document Control.
- README nhắc tới `Dao_Thuan_Master_Context_3.0.md` và `Visual_Communication_Guideline_v1.0.docx` nhưng thư mục chưa có. Cả hai cần cho Knowledge Pack (giọng thương hiệu, hình ảnh báo cáo).
