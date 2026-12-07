# Đánh giá & Cải tiến v4.2 — Hệ thống Phỏng vấn Thương hiệu Cá nhân

Ngày: 27/11/2026 · Phạm vi: Cổng khách (`docs/index.html`, `app.js`, `logic.js`, `styles.css`), Trung tâm Điều khiển (`gas/CommandCenter.html` → `docs/admin.html`), Backend Apps Script (`gas/*.gs`).

Toàn bộ thử nghiệm chạy trên **sandbox cục bộ** (`scripts/sandbox/`), dùng chính code `gas/*.gs` thật trên Google Sheet giả lập. **Không chạm dữ liệu khách thật.**

---

## 1. Mười lần chạy thực tế

| # | Vai & thiết bị | Kịch bản | Phát hiện chính |
|---|---|---|---|
| 1 | Chuyên gia · máy tính | Mở Trung tâm lần đầu, tạo khách, copy tin Zalo | Tạo khách nhanh (4 thao tác). Tin Zalo mở đầu "Chào anh/chị Lê Thu Hà" — xưng hô chung, gọi cả họ tên, thiếu thân mật. Copy mà không xem trước được nội dung. |
| 2 | Khách · điện thoại | Mở link, đồng ý, trả lời 9 câu, nộp | Màn chào dài 2 màn hình, nút Bắt đầu nằm dưới mép, phải tick ô đồng ý rồi mới bấm được (nút xám, không phản hồi). Mã câu nội bộ `1.1.2` lộ ra cho khách. Hộp nhắc bằng chứng có **2 nút chính cạnh tranh** ("Lưu bổ sung & Tiếp" + "Lưu & Tiếp"). |
| 3 | Chuyên gia · máy tính | Đọc bài, xuất AI đọc trước, email thông báo | **Lỗi giờ**: khách nộp lúc 10:05 nhưng email, bản copy AI và tab Chốt đều ghi "03:05" (giờ UTC, lệch 7 tiếng). Email chỉ link tới Google Sheet, không mở thẳng hồ sơ khách. |
| 4 | Chuyên gia · máy tính | Chế độ Phỏng vấn Live trong buổi gặp | Phải bấm "Lưu câu này" cho **từng câu**. Nháp chỉ nằm trong bộ nhớ: tải lại/đóng tab là **mất trắng**, không có cảnh báo. |
| 5 | Chuyên gia · máy tính | Chốt GĐ1 & mở GĐ2 | Luồng chạy tốt (7 thao tác). Thiếu chỉ dẫn "bước tiếp theo là gì" — 3 tab, 6 nút, 1 menu xuất mà không nói việc nào cần làm ngay. |
| 6 | Khách · điện thoại | Quay lại đúng link cũ làm GĐ2 | Bị thả thẳng vào câu 1 GĐ2: không chào lại, không thấy tóm tắt GĐ1 đã chốt (chỉ nằm trong mục lục). |
| 7 | Khách · điện thoại | Mất mạng giữa chừng, có mạng lại | **Đạt**: hàng đợi offline giữ 2 câu, tự đồng bộ khi có mạng. Đây là điểm mạnh nên giữ. |
| 8 | Khách · điện thoại | Bấm "Làm sau" 3 câu, dùng mục lục, nộp khi còn thiếu | Màn Xem lại không có nút "làm nốt câu còn thiếu"; nút Gửi nằm cuối danh sách dài 2.700px. **Báo động giả**: câu 28 từ có 4 con số vẫn bị nhắc "khá ngắn, thiếu bối cảnh". |
| 9 | Khách · điện thoại | GĐ2 bộ "chuẩn" → chọn nhánh A/B | Thanh tiến độ **nhảy lùi** "Câu 5/5" → "Câu 6/8" sau khi chọn nhánh. Nhãn gợi nhớ hiển thị "ở câu 2.1.1". |
| 10 | Khách & chuyên gia · điện thoại | Link sai/hết hạn; mở Trung tâm trên điện thoại | Màn lỗi là ngõ cụt (không nút thử lại, không chỉ cách xin link mới). Trung tâm trên điện thoại dùng được nhưng không biết khách nào cần xử lý trước. |

---

## 2. Phân tích theo phương pháp luận

**Heuristics của Nielsen (10 nguyên tắc)**
- #1 Hiển thị trạng thái hệ thống: tiến độ nhảy lùi (R9); Live không báo đã lưu hay chưa (R4).
- #3 Kiểm soát & tự do: màn lỗi ngõ cụt (R10).
- #5 Phòng lỗi: mất nháp Live khi tải lại (R4); tạo trùng hồ sơ cùng tên (phát hiện khi chạy lại sandbox).
- #6 Nhận ra thay vì phải nhớ: chuyên gia phải nhớ quy trình 6 bước sau khi khách nộp (R5).
- #8 Tối giản: mã câu nội bộ, 2 nút chính cạnh tranh, 3 hộp thông tin chiếm nửa màn hình (R2).

**Định luật Hick & Fitts** — Mỗi màn chỉ nên có 1 hành động chính, nằm trong vùng ngón cái. Trước: nút Bắt đầu, Lưu & Tiếp, Gửi đều có lúc nằm ngoài màn hình trên điện thoại.

**Peak-End Rule** — Khoảnh khắc đáng nhớ nhất là lúc chào và lúc kết thúc. Trước: chào bằng họ tên đầy đủ + "anh/chị" chung; kết thúc không nói chuyện gì xảy ra tiếp.

**Goal-Gradient** — Người dùng tăng tốc khi thấy đích gần. Thanh tiến độ nhảy lùi phá hiệu ứng này đúng lúc giữa chừng.

**Góc nhìn chuyên gia thương hiệu cá nhân** — Trải nghiệm phỏng vấn *chính là* điểm chạm thương hiệu đầu tiên của chuyên gia với khách. Xưng hô đúng ("chị Hà"), không lộ mã kỹ thuật, kết thúc có chỉ dẫn rõ ràng đều trực tiếp tạo cảm nhận "được chăm sóc riêng" — nền móng của niềm tin.

---

## 3. Đã cải tiến (v4.2)

### Cổng khách
| Vấn đề | Cải tiến | Thao tác trước → sau |
|---|---|---|
| Tick đồng ý + bấm Bắt đầu, phải chờ máy chủ | Nút **"Đồng ý & Bắt đầu"** 1 chạm; ghi nhận đồng ý chạy nền, có cờ gửi lại nếu rớt mạng | 3 (cuộn + tick + bấm) → **1** |
| Màn chào dài 2 màn hình | Chip thông tin gọn, 3 mẹo 1 dòng; toàn bộ vừa 1 màn điện thoại | — |
| Xưng hô chung chung | Xưng hô theo từng khách: "Xin chào **chị Mai**", câu hỏi/gợi ý/tin Zalo đều dùng "chị" | — |
| Lộ mã câu `1.1.2`, "ở câu 2.1.1" | Ẩn hết mã nội bộ khỏi màn khách (câu hỏi, mục lục, Xem lại, gợi nhớ) | — |
| 2 nút chính trong hộp nhắc bằng chứng | Chỉ còn 1 nút chính "Lưu & Tiếp"; "Bỏ qua phần này" là lựa chọn phụ | — |
| Nút hành động nằm ngoài màn hình | Thanh hành động **dính đáy** trên điện thoại (Câu trước · Làm sau · Lưu & Tiếp trên 1 hàng) | bớt 1 lần cuộn/câu |
| Báo động giả "khá ngắn" | Có số liệu/trích dẫn và đạt ≥ 60% số từ tối thiểu thì không nhắc | bớt ~1 chạm/câu có số liệu |
| Không có lối làm nốt câu thiếu | Nút **"Làm nốt N câu →"** dẫn lần lượt qua câu thiếu rồi tự về Xem lại | N lần tìm & chạm → **1** |
| Quay lại GĐ mới bị "thả" vào câu 1 | Màn **"Chào mừng chị Mai quay lại"** + tóm tắt GĐ trước mở sẵn | — |
| Tiến độ nhảy lùi 5/5 → 6/8 | Tính trước số câu nhánh A/B (hiện 5/8 ngay từ đầu) | — |
| Màn lỗi ngõ cụt | Phân loại lỗi: lỗi mạng có nút **Thử lại**; link sai có hướng dẫn xin link mới | — |
| Kết thúc không rõ bước sau | 3 bước tiếp theo rõ ràng sau khi gửi | — |
| Thẻ Xem lại là `div` | Thành `button` thật (bàn phím & trình đọc màn hình), có viền focus | — |

### Trung tâm Điều khiển
| Vấn đề | Cải tiến |
|---|---|
| Không biết việc gì cần làm ngay | Thanh **"Bước tiếp theo"**: theo trạng thái khách chỉ ra đúng 1 việc + 1 nút (gửi link → nhắc → AI đọc trước / mở Live → AI đánh giá / mở Chốt → copy bản xác nhận) |
| Mất nháp Live, bấm lưu từng câu | **Tự lưu sau 2 giây** ngừng gõ (giữ nguyên con trỏ), nháp giữ trong trình duyệt qua tải lại trang, cảnh báo khi đóng tab lúc đang lưu. Câu khách đã tự trả lời **không bị tự ghi đè** — chỉ ghi khi bấm "Cập nhật chốt" |
| Giờ UTC lệch 7 tiếng | Mọi mốc thời gian (email, bản copy, AI, tab Chốt, ghi chú) hiển thị giờ Việt Nam |
| Email chỉ dẫn tới Sheet | Email có link **mở thẳng hồ sơ khách** trên Trung tâm Web (`admin.html#c=C001&s=1`) |
| Tin Zalo "Chào anh/chị Lê Thu Hà" | Ô **Xưng hô** (Chị/Anh/Để chung) khi tạo & sửa khách → "Chào chị Hà," cho tin mời, tin nhắc, bản xác nhận |
| Tạo trùng hồ sơ cùng tên | Hỏi xác nhận khi tên đã tồn tại |

### Backend
- Cột mới `salutation` trong tab `Clients` — **tự thêm khi cần** (`ensureColumn_`), không bắt buộc chạy "Nâng cấp cấu trúc Sheet"; Sheet cũ vẫn chạy bình thường.
- `getSession` trả thêm `address_name`, `salutation`, `pending_branch_count`.
- Kiểm thử: GAS **70/70**, Client logic **30/30** (thêm 13 ca mới).

---

## 4. Việc còn lại (chưa làm, đề xuất)

1. **Kiểm chứng với 3–5 khách thật** trước khi coi là xong: đo thời gian hoàn thành GĐ1 và tỷ lệ bỏ dở so với bản cũ.
2. Trung tâm trên điện thoại vẫn còn 3 hàng nút ở đầu trang — có thể gộp vào thanh "Bước tiếp theo".
3. Xem trước tin Zalo ngay trong banner sau khi tạo khách (hiện vẫn copy "mù" — đã có xem trước trong menu Xuất).
4. Câu hỏi gốc trong tab `Questions` của Sheet thật vẫn chứa mã câu trong vài gợi ý; cổng khách đã tự ẩn khi hiển thị, nhưng nên sửa tận gốc khi rảnh.

---

## 5. Triển khai lên production

1. `./scripts/release.sh --push` (chạy test → đồng bộ `docs/admin.html` → đẩy nhánh `gas`).
2. Apps Script: kéo code nhánh `gas` → **Sửa bản triển khai hiện tại → Phiên bản mới** (giữ nguyên URL `/exec`).
3. Không cần thao tác Sheet: cột `salutation` tự thêm ở lần tạo/sửa khách đầu tiên. Khách cũ hiển thị như trước ("anh/chị") cho tới khi chọn xưng hô trong tab Hồ sơ.

## 6. Chạy thử an toàn (sandbox)

```bash
python3 scripts/sandbox/serve.py
```
Mở `http://localhost:8765/admin.html`, PIN `1234`. Dữ liệu lưu trong trình duyệt (localStorage), xoá bằng `__THCN_SANDBOX__.reset()` trong Console.
