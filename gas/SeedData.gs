/**
 * SeedData.gs
 * Cấu hình lõi và bộ lời nhắc (prompt) chuẩn cho Interview & Diagnostic System V3.2
 * (IDS-REL-2026-001 — Universal Core 37 câu gốc + 4 Specialized Modules A/B/C/D).
 * Đã loại bỏ hoàn toàn bộ 39 câu MECE cũ. Danh xưng thống nhất: anh chị.
 */

function getSeedConfig_() {
  return [
    {
      key: 'app_base_url',
      value: 'https://dao90-byte.github.io/phong-van-thcn/',
      note: 'URL trang phỏng vấn (GitHub Pages) để tự sinh link #k=<token>'
    },
    {
      key: 'consent_version',
      value: 'v3.2',
      note: 'Phiên bản cam kết bảo mật & sử dụng dữ liệu V3.2 hiển thị cho khách'
    },
    {
      key: 'consent_text',
      value: 'Tôi đồng ý cung cấp thông tin trên để đội ngũ tư vấn phân tích và xây dựng chiến lược thương hiệu cá nhân. Mọi dữ liệu cá nhân, số liệu nội bộ và thông tin khách hàng được bảo mật tuyệt đối và không công bố ra bên ngoài nếu chưa có sự đồng ý bằng văn bản của tôi.',
      note: 'Nội dung cam kết hiển thị trên màn hình chào của khách hàng'
    },
    {
      key: 'vague_words',
      value: 'tận tâm|uy tín|chuyên nghiệp|kinh nghiệm sâu|tốt hơn đối thủ|khách hàng rất thích|nhiều khách|hiệu quả cao|chất lượng tốt|nhiệt tình|tận tình|hiểu khách hàng|có tâm|rất tốt|rất hiệu quả|giá trị cao',
      note: 'Các tính từ chung chung kích hoạt nhắc Evidence Pinning (ngăn cách bằng |)'
    },
    {
      key: 'zalo_invite_template',
      value: 'Chào anh chị {name},\n\nGửi anh chị đường link chuẩn bị dữ kiện cho chương trình Chẩn đoán & Kiến trúc Thương hiệu Cá nhân:\n{link}\n\n{deadline_line}Anh chị có thể điền dần khi rảnh (hệ thống tự lưu nháp sau mỗi câu) và nên mở bằng Safari/Chrome để dùng nhập giọng nói mượt nhất nhé!',
      note: 'Mẫu tin nhắn Zalo 1-click Copy khi tạo khách mới (biến: {name}, {field}, {link}, {deadline_line})'
    },
    {
      key: 'zalo_next_stage_template',
      value: 'Chào anh chị {name},\n\nPhần chuẩn bị cho Giai đoạn {next_stage} đã được mở sẵn ngay trên đường link cũ của anh chị:\n{link}\n\nAnh chị mở lại đường link này để điền tiếp trước buổi làm việc sắp tới nhé!',
      note: 'Mẫu tin nhắn Zalo 1-click Copy sau khi chốt giai đoạn cũ & mở giai đoạn tiếp theo'
    },
    {
      key: 'prompt_preread_s1',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo hệ thống Interview & Diagnostic System V3.2. Chỉ dựa trên <du_lieu> (Form Pre-work Q01A–Q04A hoặc Q01B–Q04B):',
        '1. Phân tách dữ liệu nền theo 4 nhóm Pre-session Audit: Dữ liệu công khai đã quan sát · Nhận định sơ bộ · Câu hỏi cần khách xác nhận · Thông tin chưa thể suy ra.',
        '2. Đánh dấu từng dữ kiện theo hệ mã V3.2 ([F1], [F2], [O], [V], [A], [G], [I], [R], [U]); chỉ ra điểm thiếu số liệu ở Q02A/Q02B và giới hạn thời gian/ngân sách ở Q03A/Q03B.',
        '3. Đánh giá tín hiệu sơ bộ cho Specialized Module A (Solopreneur), B (Founder SME), C (Platform Founder) và Module D (Worldview & Vision — chỉ ghi nhận tín hiệu, không tự suy luận).',
        '4. Đề xuất 4–6 câu hỏi mở & Evidence Pinning ưu tiên cho Buổi 1 (Human Discovery, Q05–Q15).',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đọc trước Phần 1 – Pre-work (V3.2)'
    },
    {
      key: 'prompt_eval_s1',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Dựa trên <du_lieu> Pre-work và <checklist_nha_tu_van>:',
        '1. Tổng hợp Hồ sơ dữ liệu nền (Q01–Q04), phân loại rõ theo mã [F1]/[F2]/[A]/[G]/[U] kèm mức tin cậy (Cao/Trung bình/Thấp).',
        '2. Chấm 4 tiêu chí nghiệm thu Pre-work (Đạt / Chưa đạt + lý do ngắn).',
        '3. Xác định rõ 1–2 case study tiềm năng nhất ở Q02 để đào sâu bằng Evidence Pinning ở Buổi 1, và chốt khung nguồn lực Q03 làm dữ kiện neo.',
        '4. Viết khối "TÓM TẮT CHỐT PRE-WORK" (tối đa 8 gạch đầu dòng) để chuyển sang Buổi 1 – Human Discovery.',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đánh giá Phần 1 – Pre-work (V3.2)'
    },
    {
      key: 'prompt_preread_s2',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Đọc <tom_tat_gd_truoc> (Pre-work) kết hợp với <du_lieu> Buổi 1 (Q05–Q15 và Module D nếu có):',
        '1. Tóm tắt chân dung năng lực lõi, Origin Story (Q06), Case Study (Q07) và Unfair Advantage (Q08); tách rõ [F1]/[F2]/[V] với [A].',
        '2. Chỉ ra 3–5 điểm còn chung chung hoặc thiếu bằng chứng cứng cần áp dụng chuỗi 7 câu Evidence Pinning trong buổi gặp.',
        '3. Gợi ý câu hỏi đào sâu cho câu trực tiếp Q12 (Positioning Gap) và kiểm tra xem có đủ tín hiệu kích hoạt Module D (D1–D18) không.',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đọc trước Phần 2 – Buổi 1 Human Discovery (V3.2)'
    },
    {
      key: 'prompt_eval_s2',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Dựa trên <tom_tat_gd_truoc>, <du_lieu> Buổi 1 (Q05–Q15, Module D nếu bật) và <checklist_nha_tu_van>:',
        '1. Ánh xạ ghi chú thô/transcript về đúng mã câu, gắn nhãn 9 mã V3.2 ([F1]/[F2]/[O]/[V]/[A]/[G]/[I]/[R]/[U]) kèm nguồn và mức tin cậy.',
        '2. Tổng hợp đầu ra Buổi 1: Hồ sơ năng lực lõi · tối thiểu 1 Case Study (Bối cảnh – Hành động – Kết quả) · Origin Story · Giá trị/Vùng cấm (Q11/Q13) · Mục tiêu 6–12 tháng (Q15).',
        '3. Nếu có dữ liệu Module D (D1–D18), tổng hợp riêng phần Worldview & Vision Synthesis và 6 chiều đánh giá D1–D6 (tuyệt đối không cộng vào điểm sẵn sàng 8 chiều).',
        '4. Chấm 4 tiêu chí nghiệm thu Buổi 1 và viết khối "TÓM TẮT CHỐT BUỔI 1" (tối đa 10 gạch đầu dòng) + danh sách giả thuyết cần kiểm chứng ở Bước 1.5 (VoC) và Buổi 2.',
        'Không suy diễn ngoài dữ liệu; câu nói thành chữ có thể sai chính tả, hãy hiểu theo ngữ cảnh.'
      ].join('\n'),
      note: 'Lời nhắc Bản đánh giá Phần 2 – Buổi 1 Human Discovery (V3.2)'
    },
    {
      key: 'prompt_preread_s3',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Đọc <tom_tat_gd_truoc> kết hợp với <du_lieu> Buổi 2 (Q16–Q25 và Module A/B/C nếu gắn):',
        '1. Kiểm tra tính nhất quán giữa ICP giả định (Q16) với năng lực lõi & bằng chứng Buổi 1; phân biệt người có nhu cầu, người có quyền mua và người đã thực sự trả tiền.',
        '2. Rà soát POV (Q19), Edge (Q20), Anti-positioning (Q21), Positioning Statement (Q22) và mô hình kinh doanh (Q23–Q25 + Module A/B/C) để phát hiện giả định chưa kiểm chứng.',
        '3. Chuẩn bị 5–7 câu hỏi kiểm chứng cho buổi gặp nhằm chốt ICP Hypothesis, tuyên bố định vị kiểm tra được và thiết kế Market Validation Sprint (4 cấp độ bằng chứng).',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đọc trước Phần 3 – Buổi 2 Positioning & Business Diagnosis (V3.2)'
    },
    {
      key: 'prompt_eval_s3',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2 & Stage 3 SOP V1.5. Dựa trên <tom_tat_gd_truoc>, <du_lieu> Buổi 2 (Q16–Q25 + Module A/B/C) và <checklist_nha_tu_van>:',
        '1. Phân loại toàn bộ dữ kiện theo 9 mã V3.2 ([F1]/[F2]/[O]/[V]/[A]/[G]/[I]/[R]/[U]) và tách bạch VoC, Market Validation và Strategic Diagnosis.',
        '2. Tổng hợp Strategic Diagnosis: ICP Hypothesis · Buyer Psychology · Competitive & Alternative Map · Positioning Statement · Business Model Map · Validation Plan 2–4 tuần · Risk & Unknown Register.',
        '3. Chấm sơ bộ 8 chiều chẩn đoán V3.2 (thang 1–5 kèm Confidence Score Cao/Trung bình/Thấp; không cho 4–5 nếu thiếu bằng chứng) và gắn cờ cảnh báo bắt buộc nếu có.',
        '4. Chấm 4 tiêu chí nghiệm thu Buổi 2 và viết khối "TÓM TẮT CHỐT BUỔI 2" (tối đa 10 gạch đầu dòng) làm nền cho Báo cáo Chẩn đoán 8 trang & Buổi 3.',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đánh giá Phần 3 – Buổi 2 Positioning & Business Diagnosis (V3.2)'
    },
    {
      key: 'prompt_preread_s4',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Dựa trên <tom_tat_gd_truoc> và <du_lieu> Buổi 3 (Q26–Q31):',
        '1. Đánh giá Educational Pillars (Q26) và Empathy & Lifestyle (Q27) theo hành trình ra quyết định của khách hàng (Awareness → Conversion) và đối chiếu vùng cấm Q13.',
        '2. Rà soát Lead Magnet (Q28) và Product Bridge (Q29) theo nguyên tắc trung lập, không ép bán.',
        '3. Kiểm tra định dạng (Q30) và kênh chính/phụ (Q31) với quỹ thời gian thực tế Q03; đề xuất 3–5 câu hỏi chốt lịch nội dung 4 tuần.',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đọc trước Phần 4 – Buổi 3 Content & Asset Architecture (V3.2)'
    },
    {
      key: 'prompt_eval_s4',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Dựa trên <tom_tat_gd_truoc>, <du_lieu> Buổi 3 (Q26–Q31) và <checklist_nha_tu_van>:',
        '1. Tổng hợp Kiến trúc Nội dung & Tài sản: 3–5 Content Pillars · Content-to-Conversion Map 6 giai đoạn · Lead Magnet & Product Bridge · Định dạng & Kênh chính/phụ.',
        '2. Đối chiếu khối lượng sản xuất với quỹ thời gian Q03 và vùng cấm Q13 để cảnh báo rủi ro vận hành.',
        '3. Chấm 4 tiêu chí nghiệm thu Buổi 3 và viết khối "TÓM TẮT CHỐT BUỔI 3" (tối đa 10 gạch đầu dòng) làm chuẩn đối chiếu cho Buổi 4.',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đánh giá Phần 4 – Buổi 3 Content & Asset Architecture (V3.2)'
    },
    {
      key: 'prompt_preread_s5',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Đọc <tom_tat_gd_truoc> và dữ liệu cứng Buổi 4 (Q32–Q37, sau 3–6 tháng):',
        '1. So sánh Quality of Reach (Q32) và Trust & Objection (Q33) với ICP & định vị đã chốt ở Buổi 2.',
        '2. Đề xuất 3–5 câu hỏi trọng tâm cho buổi Growth Review nhằm tinh gọn 50% mảng kém hiệu quả (Q34) và đóng gói tài sản trí tuệ IP (Q35–Q37).',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đọc trước Phần 5 – Buổi 4 Growth Review (V3.2)'
    },
    {
      key: 'prompt_eval_s5',
      value: [
        'Đóng vai chuyên gia tư vấn thương hiệu cá nhân theo Interview & Diagnostic System V3.2. Dựa trên <tom_tat_gd_truoc>, <du_lieu> Buổi 4 (Q32–Q37) và <checklist_nha_tu_van>:',
        '1. Lập Báo cáo Hiệu quả & Tăng trưởng theo bộ KPI phù hợp mô hình (Solopreneur / Founder SME / Platform Founder) gắn mã [F1]/[F2]/[V]/[A].',
        '2. Đề xuất kế hoạch tối ưu 80/20 cho chu kỳ 90 ngày tiếp theo và đánh giá mức độ kiểm chứng IP / Thought Leadership (Q35–Q37).',
        '3. Chấm 4 tiêu chí nghiệm thu Buổi 4 và viết khối "TÓM TẮT CHỐT BUỔI 4" (8–10 gạch đầu dòng).',
        'Không suy diễn ngoài dữ liệu.'
      ].join('\n'),
      note: 'Lời nhắc Bản đánh giá Phần 5 – Buổi 4 Growth Review (V3.2)'
    }
  ];
}
