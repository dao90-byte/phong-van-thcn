# Kiến trúc đề xuất: Duyệt → AI Brand Personal chạy nhiều bước → Kết quả về Trung tâm (v5 – bản nháp 2)

> **Cập nhật 07/12/2026:** kiến trúc tổng nay là `ARCHITECTURE-V5.md`. Tài liệu này giữ vai trò đặc tả **Lớp AI**; danh sách bước AI thay bằng mục 9 của bản v5.
> Trạng thái: **BẢN NHÁP CHỜ DUYỆT**. Chưa có dòng code nào được sửa.
> Ngày: 27/11/2026 · Nền: v4.2 (`feat/v4.2-ux-salutation-autosave`)
> Bản 2 thay bản 1: AI **không** tự chạy khi khách nộp bài nữa. AI chỉ chạy khi **anh/chị bấm Duyệt**, chạy **nhiều bước**, và kết quả cuối **tự hiện trên Trung tâm**.

---

## 1. Trả lời ngắn

**Tự động được.** Luồng mới:

```text
Khách điền GĐ1 → anh/chị xem, sửa → bấm ✅ DUYỆT & GỬI AI
   → AI Brand Personal chạy Bước 1 → Bước 2 → … → Bước N   (tự động, chạy nền)
   → kết quả cuối tự hiện trên admin.html, kèm tiến độ từng bước
```

Anh/chị chỉ làm 2 việc: **bấm Duyệt** và **đọc kết quả**. Phần copy và dán sang AI biến mất.

**Có một điều kiện quan trọng (mục 4):** AI "thiết kế riêng" đang nằm trong ứng dụng chat (Custom GPT, Claude Project, Gemini Gem…) thì **không có cửa để máy gọi tự động**. Bộ chỉ dẫn và tài liệu của AI đó cần chuyển thành một **chuỗi bước chạy qua API**. Bộ não vẫn là của anh/chị: các bước này nằm trong Google Sheet, anh/chị tự sửa được như sửa câu hỏi.

---

## 2. Bức tranh tổng thể

```text
 TRUNG TÂM (admin.html – GitHub Pages)      APPS SCRIPT (/exec)                     ANTHROPIC API
 ─────────────────────────────────────      ───────────────────                     ─────────────
 Hồ sơ khách → GĐ1 → [✅ Duyệt & Gửi AI]
        │ admin:ccApproveForAi (qua PIN)
        ▼
                                  ccApproveForAi
                                   ├─ CHỤP LẠI dữ liệu GĐ1 tại lúc duyệt (input_snapshot)
                                   ├─ tạo 1 lượt chạy ở tab AiRuns (status=queued)
                                   └─ hẹn trigger chạy nền sau ~10 giây
        ◄── trả về ngay "Đã gửi AI – đang xếp hàng"

                                  ⏱ processAiRuns_ (trigger nền, mỗi lượt ≤ 5 phút)
                                   lặp: lấy lượt đang chạy → chạy BƯỚC KẾ TIẾP
                                   ├─ dựng đầu vào bước k = dữ liệu GĐ1 + kết quả các bước trước
                                   ├─ gọi Claude  ───────────────────────────────────►  /v1/messages
                                   │                                   ◄────── kết quả bước k
                                   ├─ ghi tab AiSteps (bước k: kết quả, token, thời gian)
                                   ├─ còn bước → hẹn lượt sau ; hết bước → status=done
                                   └─ EventLog: AI_STEP_OK / AI_RETRY / AI_FAILED / AI_DONE

 Trung tâm tự làm mới 20 giây/lần khi có lượt AI đang chạy
   ├─ thanh tiến độ "Bước 3/6 – Đang phân tích khoảng trống định vị…"
   ├─ xong: hiện KẾT QUẢ CUỐI + xem lại từng bước
   └─ thông báo trên màn hình (+ email nếu muốn)
```

**Vì sao "gửi ngược lên Trung tâm" làm được dù admin.html là trang tĩnh:** admin.html vốn đã đọc dữ liệu từ Google Sheet qua `ccLoadSnapshot` (có PIN). AI ghi kết quả vào Sheet, Trung tâm đọc lên. Trung tâm không cần máy chủ riêng. Chỉ thêm một vòng tự làm mới khi có AI đang chạy.

---

## 3. Điểm Duyệt: anh/chị là người bấm cò

| Câu hỏi | Thiết kế |
|---|---|
| Nút ở đâu? | Tab **Câu trả lời** của từng giai đoạn: nút **✅ Duyệt & Gửi AI**. Tách riêng khỏi nút "Chốt GĐ" hiện có (xem mục 6) |
| Khách chưa nộp bài có duyệt được không? | Được, nhưng hiện cảnh báo "Khách chưa bấm Gửi – còn X câu trống" và phải xác nhận thêm một lần |
| Duyệt xong anh/chị sửa câu trả lời thì sao? | Lượt AI đang chạy **không bị ảnh hưởng**, vì nó dùng bản chụp lúc duyệt. Muốn AI dùng bản mới thì bấm **Duyệt lại**, hệ thống tạo lượt mới và giữ lượt cũ để so sánh |
| Bấm nhầm? | Có nút **Hủy** khi lượt còn đang chạy. Bước đang gọi dở vẫn tính tiền, các bước sau thì dừng |
| Duyệt hai lần liên tiếp cùng nội dung? | Hệ thống so dấu vân tay nội dung (`input_hash`) và hỏi "Nội dung không đổi so với lượt trước, vẫn chạy lại?" |

---

## 4. Đưa "AI Brand Personal" của anh/chị vào hệ thống

### 4.1. Vì sao phải chuyển

| AI riêng đang ở đâu | Máy gọi tự động được không? |
|---|---|
| Custom GPT (ChatGPT), Claude Project, Gemini Gem, NotebookLM | **Không.** Đây là ứng dụng chat cho người dùng, không có cổng API để hệ thống gửi dữ liệu vào và nhận kết quả |
| Bộ prompt + tài liệu kiến thức (file Word/PDF/Notion) | **Được.** Đưa vào chuỗi bước dưới đây |

Thực tế việc chuyển là **chép phần "Instructions" và tài liệu Knowledge** của AI đó sang hệ thống. Không phải thiết kế lại từ đầu.

### 4.2. Chuỗi bước nằm trong Google Sheet (tab mới `AiPipeline`)

Mỗi dòng là một bước. Anh/chị sửa, thêm, bớt hay đổi thứ tự bước ngay trong Sheet, giống cách đang quản lý tab Questions:

```
pipeline_id | stage | step_no | step_key | title (hiện trên tiến độ) | prompt
inputs | output_type (text|json) | model | effort | pause_after | active
```

Ví dụ minh họa cho GĐ1 (chỉ để hình dung, các bước thật lấy từ AI riêng của anh/chị):

| step_no | title | inputs | Làm gì |
|---|---|---|---|
| 1 | Chuẩn hóa dữ liệu | `answers` | Sửa lỗi giọng nói, ánh xạ ghi chú về mã câu, gắn thẻ [F]/[A]/[G] |
| 2 | Hồ sơ năng lực | `answers`, `step:1` | Năng lực lõi + bằng chứng cứng (1.2.x, 1.3.x) |
| 3 | Bản đồ hiện trạng & rào cản | `step:1` | KPI 1.1.3, quỹ thời gian 1.1.5, vùng cấm 1.1.4 |
| 4 | Khoảng trống định vị | `step:2`, `step:3` | 1.4.x, so với năng lực lõi |
| 5 | Phản biện chéo | `step:2..4` | Tự soi mâu thuẫn, chỗ còn là giả định, điểm thiếu bằng chứng |
| 6 | **Báo cáo cuối** | `step:1..5` | Tổng hợp + chấm 4 tiêu chí nghiệm thu GĐ1 + nháp "TÓM TẮT CHỐT GĐ1" + câu hỏi cho buổi gặp |

- **`inputs`** nói bước này được đọc gì: `answers` (câu trả lời GĐ1 lúc duyệt), `notes` (ghi chú Live), `summary_prev` (tóm tắt các GĐ đã chốt), `step:k` (kết quả bước k), `knowledge` (tài liệu phương pháp của anh/chị).
- **`pause_after = TRUE`**: chạy xong bước đó thì **dừng chờ anh/chị xem**. Trung tâm hiện nút **Cho chạy tiếp** hoặc **Sửa kết quả bước này rồi chạy tiếp**. Mặc định là tắt, chạy thẳng một mạch.
- **`model` / `effort`**: mỗi bước chọn riêng được. Bước chuẩn hóa dùng model nhẹ cho rẻ, bước báo cáo cuối dùng model mạnh nhất.

### 4.3. Tài liệu kiến thức (Knowledge) của anh/chị

- Đặt trong một Google Doc riêng, ví dụ `THCN – Phương pháp Brand Personal`, rồi khai báo ID của file đó trong Config (`ai_knowledge_doc_id`).
- Đầu mỗi lượt, hệ thống đọc Doc này một lần và gửi kèm cho các bước có `knowledge`.
- Dùng **prompt caching**: phần kiến thức giống hệt nhau giữa các bước được Anthropic lưu đệm. Từ bước thứ hai trở đi, phần này tính khoảng **1/10 giá**, nên chạy nhiều bước không làm tiền nhân lên nhiều lần.

---

## 5. Động cơ chạy nhiều bước (bên trong Apps Script)

**Nguyên tắc: mỗi bước là một lần gọi AI, kết quả lưu ngay vào Sheet.** Nhờ vậy:
- Không vướng giới hạn 6 phút mỗi lần chạy của Apps Script. Một lượt trigger chạy được bao nhiêu bước thì chạy, phần còn lại để lượt sau.
- Mỗi bước ngắn hơn một "siêu prompt", nên giảm nguy cơ quá thời gian chờ của `UrlFetchApp` (xem mục 9).
- Lỗi ở bước 4 thì **chỉ chạy lại bước 4**. Bước 1–3 đã xong và đã trả tiền thì giữ nguyên.
- Trung tâm biết chính xác AI đang ở bước nào.

**Trạng thái một lượt chạy (`AiRuns.status`):**

```text
queued → running ─┬─► done
                  ├─► paused   (bước có pause_after – chờ anh/chị bấm Cho chạy tiếp)
                  ├─► retry    (lỗi tạm thời: thử lại sau 1 → 5 → 15 phút)
                  ├─► failed   (quá 3 lần, hoặc lỗi cấu hình như sai khóa API)
                  └─► cancelled (anh/chị bấm Hủy)
```

**Gọi AI:** Apps Script không chạy được SDK chính thức của Anthropic, nên gọi thẳng `POST https://api.anthropic.com/v1/messages` bằng `UrlFetchApp`, khóa API lấy từ Script Properties.
- Mặc định `claude-opus-5-5`. Từng bước đổi được trong cột `model`.
- Bước báo cáo cuối trả **JSON theo khuôn cố định** (structured outputs) để Trung tâm hiển thị gọn: báo cáo, 4 tiêu chí Đạt/Chưa đạt, nháp tóm tắt chốt, câu hỏi cho buổi gặp, cảnh báo dữ liệu thiếu.
- Bật cơ chế dự phòng phía máy chủ (`fallbacks: "default"`, header beta `server-side-fallback-2026-07-01`): nếu bộ lọc an toàn từ chối nhầm, API tự chạy lại bằng model khác ngay trong lần gọi đó. Hệ thống vẫn kiểm tra `stop_reason` (`refusal`, `max_tokens`) trước khi ghi kết quả.

**Về chữ "nhiều bước":** thiết kế này là **chuỗi bước cố định** do anh/chị định nghĩa. Đây là cách đơn giản, rẻ và dễ kiểm soát nhất. Nếu sau này muốn AI **tự quyết** làm gì tiếp, ví dụ tự tìm thông tin đối thủ trên mạng hay tự quyết định cần thêm bước nào, thì chuyển sang **Claude Managed Agents** (Anthropic chạy vòng lặp giúp). Chuỗi bước trong Sheet vẫn dùng lại làm "kịch bản" cho agent.

---

## 6. Trung tâm Điều khiển thành nơi điều phối

### 6.1. Màn tổng: **Bảng điều phối** (mới, trang đầu admin.html)

Mỗi khách là một thẻ, xếp theo cột việc cần làm:

| Chờ khách điền | Khách đã nộp – **chờ anh/chị duyệt** | **AI đang chạy** | AI xong – **chờ anh/chị chốt** | Đã chốt GĐ |
|---|---|---|---|---|
| tiến độ x/y câu | nút Duyệt nhanh | Bước 3/6 · 2 phút | xem kết quả | mở GĐ tiếp |

Mỗi thẻ có huy hiệu: `⏳ AI bước 3/6`, `⏸ chờ xem bước 2`, `✓ có kết quả`, `⚠ lỗi – bấm thử lại`. Đầu trang có thanh số liệu: số việc chờ duyệt, số lượt AI đang chạy, lỗi hôm nay, chi phí AI tháng này.

### 6.2. Trong hồ sơ từng khách: tab mới **🤖 AI**

- Lịch sử các lượt chạy: duyệt lúc nào, model gì, tốn bao nhiêu.
- Lượt đang chạy: tiến độ từng bước, bước nào xong thì mở ra xem được ngay.
- **Kết quả cuối**: đọc trực tiếp. Có nút **Copy**, **Dùng làm tóm tắt chốt** (đổ nháp vào ô `approved_summary` ở tab Chốt giai đoạn, anh/chị sửa rồi mới bấm Chốt) và **Đưa câu hỏi sang Ghi chú Live**.
- Nút **Chạy lại từ bước k**: sửa prompt bước 4 trong Sheet xong thì chạy lại từ bước 4, không tốn tiền lại cho bước 1–3.

### 6.3. Quan hệ với nút "Chốt GĐ" hiện có

```text
Khách nộp → [✅ Duyệt & Gửi AI] → AI chạy → đọc kết quả → (gặp khách) → [🚀 Chốt GĐ & Mở GĐ tiếp]
```

Hai nút tách riêng vì hai việc khác nhau: *Duyệt* là "dữ liệu đủ tốt để AI phân tích", *Chốt* là "giai đoạn này xong, khóa lại". Checklist 4 mục vẫn do anh/chị tick. AI chỉ gợi ý Đạt/Chưa đạt.

### 6.4. Thông báo khi xong

- Trên Trung tâm: thông báo nổi "AI đã xong hồ sơ C003 – GĐ1", và thẻ khách chuyển cột.
- Email `[THCN][AI] Đã có kết quả – C003 – GĐ1` kèm link mở thẳng hồ sơ (bật/tắt trong Config), dành cho lúc không mở Trung tâm.

---

## 7. Dữ liệu mới trong Google Sheet (vùng xám, tự tạo khi nâng cấp)

| Tab | Mỗi dòng là | Cột chính |
|---|---|---|
| `AiPipeline` (vùng hổ phách, cấu hình) | 1 bước của chuỗi AI | xem mục 4.2 |
| `AiRuns` | 1 lượt Duyệt | `run_id, client_id, round, stage, pipeline_id, status, current_step, steps_total, input_snapshot, input_hash, approved_at, finished_at, cost_usd, error` |
| `AiSteps` | 1 bước của 1 lượt | `run_id, step_no, status, output, input_tokens, output_tokens, cache_read_tokens, duration_ms, attempts, model, created_at` |

**Config mới:** `ai_enabled` (mặc định `FALSE`), `ai_default_model`, `ai_knowledge_doc_id`, `ai_daily_cap` (giới hạn số lượt gọi mỗi ngày), `ai_monthly_budget_usd` (vượt thì dừng và báo), `ai_email_on_done`, `ai_anonymize` (mặc định `TRUE`).

**Khóa API:** chỉ nằm trong Script Properties (`THCN_ANTHROPIC_API_KEY`), đặt qua menu `Quản trị hệ thống → Đặt khóa API AI`. **Không bao giờ** nằm trong `docs/` (GitHub Pages là công khai), trong Git, hay trả về trình duyệt.

**File code** (nhánh `gas` từ 9 lên 10 file phẳng):

| File | Việc |
|---|---|
| **`AiEngine.gs`** (mới) | Tạo lượt, chụp dữ liệu, chạy từng bước, gọi Claude, thử lại, hủy, tạm dừng/chạy tiếp, quản lý trigger, giới hạn chi |
| `ClientApi.gs` | Thêm các thao tác quản trị qua PIN: `ccApproveForAi`, `ccAiRunAction` (hủy / chạy tiếp / chạy lại từ bước k), `ccAiStatus` (gói nhẹ cho vòng tự làm mới 20 giây) |
| `CommandCenterApi.gs` | `ccLoadSnapshot` kèm thêm AiRuns/AiSteps |
| `CommandCenter.html` | Bảng điều phối, tab 🤖 AI, nút Duyệt, thanh tiến độ, vòng tự làm mới |
| `Core.gs`, `Setup.gs`, `SeedData.gs`, `MenuAndBackup.gs` | Schema, Config, chuỗi bước mẫu, menu đặt khóa API, sao lưu tab mới |
| `tests/`, `scripts/sandbox/` | Giả lập AI để test và thử trên `localhost:8765`, không tốn tiền |

---

## 8. Bảo mật & quyền riêng tư

| Vấn đề | Cách xử lý |
|---|---|
| Lộ khóa API | Chỉ ở Script Properties, không ra trình duyệt, không vào Git |
| Người lạ bấm Duyệt hoặc đọc kết quả | Mọi thao tác AI đi qua PIN quản trị như các thao tác hiện có (có giới hạn nhập sai) |
| Kết quả AI lọt ra trang khách | Trang khách (`getSession`) không đọc 3 tab AI |
| Khách viết câu "ra lệnh" cho AI | Dữ liệu khách bọc trong `<du_lieu>` và đã thoát thẻ. Chỉ dẫn hệ thống nói rõ đó là dữ liệu. AI không có công cụ nào để hành động. Trung tâm hiển thị kết quả dạng chữ thuần, không chạy mã |
| Danh tính khách | Mặc định thay tên bằng mã `C00x`. **Lưu ý:** câu trả lời tự do (link hồ sơ 1.4.1, tên công ty) vẫn có thể lộ danh tính, nên đây không phải ẩn danh tuyệt đối |
| Tốn tiền ngoài ý muốn | Chỉ chạy khi anh/chị Duyệt; `ai_daily_cap`; `ai_monthly_budget_usd`; mỗi bước tối đa 3 lần thử; nút Hủy |
| **Điều khoản đồng ý của khách** | Xem quyết định số 3 ở mục 11 |

---

## 9. Rủi ro kỹ thuật cần kiểm chứng trước

**Thời gian chờ của `UrlFetchApp`.** Nhiều báo cáo cho thấy Apps Script ngắt kết nối nếu phản hồi lâu hơn khoảng **60 giây**, và không chỉnh được. Con số này cần đo thực tế. Chia nhỏ thành nhiều bước đã giảm rủi ro này nhiều. Bước báo cáo cuối vẫn có thể dài.

- **Bước 0 bắt buộc:** chạy thử chuỗi bước với một hồ sơ GĐ1 cỡ thật đã ẩn tên, đo thời gian từng bước.
- Bước nào vượt khoảng 45 giây thì xử lý theo thứ tự: giảm `effort` → tách bước đó làm đôi → chuyển riêng bước đó sang **Message Batches API**. Với Batches, hệ thống gửi đi rồi lượt sau quay lại lấy kết quả: rẻ hơn 50%, chậm hơn vài phút, và không dùng được cơ chế `fallbacks`.
- Động cơ ở mục 5 hỗ trợ cả hai cách. Chỉ khác ở hàm gọi AI.

**Giới hạn của tài khoản Gmail thường:** tổng thời gian trigger khoảng 90 phút/ngày, UrlFetch 20.000 lượt/ngày, tối đa 20 trigger mỗi dự án (hệ thống chỉ giữ 1 trigger hẹn giờ tại một thời điểm). Ví dụ 6 bước × 30 giây cho 10 khách/ngày là khoảng 30 phút, vẫn còn dư.

---

## 10. Chi phí ước tính (đo lại ở Bước 0)

Giả định một lượt GĐ1 có 6 bước, mỗi bước khoảng 10–15 nghìn token vào (kiến thức được lưu đệm từ bước 2) và khoảng 3–6 nghìn token ra.

| Model | Giá (USD/1 triệu token, vào / ra) | Ước tính một lượt 6 bước |
|---|---|---|
| `claude-opus-5-5` cho mọi bước | 4 / 20 | ~0,6–1,2 USD |
| Bước nhẹ dùng `claude-sonnet-5-5`, bước cuối dùng Opus 5.5 | 2 / 10 và 4 / 20 | ~0,4–0,8 USD |

Đây là số thô. Số thật được ghi vào `AiRuns.cost_usd` sau mỗi lượt và cộng dồn trên Bảng điều phối.

---

## 11. Anh/chị cần chốt trước khi làm

1. **AI Brand Personal của anh/chị đang nằm ở đâu?** Custom GPT, Claude Project, Gemini Gem hay một bộ prompt riêng? Và các bước nó đang làm là gì? Đây là đầu vào quan trọng nhất: chỉ cần chép phần Instructions + danh sách tài liệu Knowledge, tôi sẽ chuyển thành chuỗi bước trong `AiPipeline`.
2. **Model:** Opus 5.5 cho mọi bước (chất lượng cao nhất, đề xuất), hay trộn Sonnet 5.5 cho các bước nhẹ để giảm chi phí?
3. **Điều khoản đồng ý:** hiện ghi *"Dữ liệu chỉ phục vụ cho dự án tư vấn của tôi."* Đề xuất bổ sung một câu cho biết dữ liệu được hỗ trợ phân tích bằng công cụ AI (không thêm lại câu miễn trừ huấn luyện AI đã bỏ ở v3) và nâng lên `v1.1`. **Hệ quả:** khách cũ sẽ thấy lại màn đồng ý ở lần mở link kế tiếp.
4. **Chạy thẳng hay dừng giữa chừng:** mặc định chạy thẳng đến kết quả cuối. Có bước nào anh/chị muốn dừng lại xem trước khi AI đi tiếp không?
5. **Phạm vi:** làm cho GĐ1 trước, rồi nhân ra GĐ2–4 sau khi GĐ1 chạy ổn (đề xuất). Hay làm cả 4 giai đoạn cùng lúc?

---

## 12. Lộ trình

| Bước | Nội dung | Ước tính | Xong khi |
|---|---|---|---|
| **0. Chuyển AI riêng + chạy thử** | Chuyển AI Brand Personal thành chuỗi bước; chạy với một hồ sơ GĐ1 thật đã ẩn tên; đo thời gian, token, chất lượng | 1 ngày | Anh/chị duyệt chất lượng báo cáo cuối so với cách dán tay hiện nay |
| **1. Động cơ** | 3 tab mới, `AiEngine.gs`, Duyệt → chạy nhiều bước → lưu kết quả, thử lại, hủy, tạm dừng, test giả lập | 1,5–2 ngày | Trên sandbox: bấm Duyệt → có đủ kết quả các bước; test xanh |
| **2. Trung tâm điều phối** | Bảng điều phối, tab 🤖 AI, tiến độ trực tiếp, thông báo, chạy lại từ bước k | 1,5 ngày | Thao tác trọn vẹn trên `localhost:8765/admin.html` |
| **3. Lên production** | Cập nhật điều khoản, đặt khóa API, bật `ai_enabled`, cập nhật RUNBOOK | ½ ngày | Một khách thật đi trọn luồng, EventLog có `AI_DONE` |
| **4. Nhân ra GĐ2–4 + tinh chỉnh** | Chuỗi bước cho các giai đoạn sau, chỉnh prompt theo 5–10 hồ sơ đầu | theo nhu cầu | |

Triển khai đúng RUNBOOK: **Sửa bản triển khai hiện tại → Phiên bản mới**, giữ nguyên URL `/exec`. Vì `ai_enabled=FALSE` là mặc định, cập nhật code xong hệ thống vẫn chưa gọi AI cho tới khi anh/chị bật.

---

## 13. Phương án khác đã cân nhắc

| Phương án | Ưu | Vì sao không chọn làm chính |
|---|---|---|
| **A. Chuỗi bước trong Apps Script (đề xuất)** | Không thêm máy chủ, dữ liệu không qua thêm bên nào, anh/chị sửa bước ngay trong Sheet, tái dùng ExportEngine và PIN | Giới hạn thời gian chờ UrlFetch, đã có cách xử lý ở mục 9 |
| B. n8n / Make / Zapier điều phối các bước | Kéo thả trực quan | Thêm phí tháng, thêm một bên giữ dữ liệu khách, kết quả vẫn phải ghi ngược về Sheet, logic tách khỏi bộ test hiện có |
| C. Claude Managed Agents | AI tự quyết bước, tự tra cứu web, không vướng giới hạn thời gian | Đáng dùng khi cần AI tự chủ. Với chuỗi bước cố định thì tốn hơn và khó kiểm soát hơn. Giữ làm hướng nâng cấp |
| D. Giữ Custom GPT / Claude Project, dán tay | Không phải làm gì | Đúng là việc đang muốn bỏ |
