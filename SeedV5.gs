/**
 * SeedV5.gs — Dữ liệu mẫu v5 "COS Tự lái" (Phase 0 + 1)
 * - Ngân hàng câu hỏi Interview & Diagnostic System V3.2 (Pre-work 1A–4B, Buổi 1 câu 5–15, Buổi 2 câu 16–25,
 *   Buổi 3 câu 26–31 – Nội dung & tài sản, Buổi 4 câu 32–37 – Rà soát tăng trưởng sau 3–6 tháng)
 * - Template 'v32' (5 phần trên cổng khách: Chuẩn bị · Buổi 1 · Buổi 2 · Buổi 3 · Buổi 4)
 * - Chuỗi bước AI (tab Pipelines): S3_BRIEF, S3_DIAGNOSIS, LIVE_TAG
 * - Chính sách tự động cho Gate (tab GatePolicy)
 * - Khóa Config mới
 * Mọi seed chỉ THÊM dòng còn thiếu (theo khóa), không ghi đè nội dung đã tùy biến trong Sheet.
 */

var V32_STAGE_TITLES = 'Chuẩn bị trước buổi gặp|Khám phá & Chẩn đoán chiến lược|' +
  'Nội dung & tài sản|Rà soát tăng trưởng & dẫn dắt tư tưởng';
var V32_PORTAL_STAGE = { PREWORK: 1, DISCOVERY: 2, SESSION1: 2, SESSION2: 2, SESSION3: 3, SESSION4: 4 };
/** Phạm vi chẩn đoán Stage 3 (Brief + Chẩn đoán): Chuẩn bị (1) + Khám phá & Chẩn đoán chiến lược (2, gộp Buổi 1 & 2). */
var V32_DIAGNOSIS_MAX_STAGE = 2;

function v32Q_(code, stage, group, order, mode, branch, output, qLive, qSelf, hint, goal, probes, minWords, checkVague) {
  return {
    code: code, stage: stage, group: group, order: order, active: true,
    mode: mode, branch: branch || '', output: output,
    question_live: qLive, question_self: qSelf || '', self_hint: hint || '',
    hidden_goal: goal || '', probes: (probes || []).join('|'),
    min_words: minWords || 0, check_vague: !!checkVague
  };
}

function getSeedQuestionsV32_() {
  var S1 = V32_PORTAL_STAGE.PREWORK, S2 = V32_PORTAL_STAGE.SESSION1, S3 = V32_PORTAL_STAGE.SESSION2;
  return getSeedQuestionsV32Core_(S1, S2, S3).concat(getSeedQuestionsV32Growth_());
}

function getSeedQuestionsV32Core_(S1, S2, S3) {
  return [
    // ===== PHIÊN 1: PRE-WORK A/B (V3.2 §13) =====
    v32Q_('Q01A', S1, 'PW', 1, 'self', 'A', 'Hồ sơ dữ liệu nền',
      'Đội ngũ đã tổng hợp sẵn một số link kênh cá nhân và bài viết công khai của anh chị. Anh chị kiểm tra giúp xem đã đủ chưa, hoặc có dấu ấn uy tín nào riêng tư muốn bổ sung thêm không?',
      'Anh chị cung cấp các link kênh cá nhân, website, bài viết hoặc phỏng vấn công khai tiêu biểu nhất. Có dấu ấn uy tín nào (giải thưởng, chứng nhận, dự án lớn) chưa xuất hiện công khai mà anh chị muốn bổ sung không?',
      'Ngoài ra, có khách hàng cũ nào sẵn sàng xác nhận chất lượng làm việc của anh chị khi cần không?',
      'Pre-session Audit: gom nguồn công khai + nguồn xác minh độc lập.', ['Link nào phản ánh đúng nhất năng lực hiện tại?'], 0, false),
    v32Q_('Q01B', S1, 'PW', 1, 'self', 'B', 'Hồ sơ dữ liệu nền',
      'Anh chị gửi giúp link trang cá nhân chính (Facebook/LinkedIn) và chia sẻ nhanh 1–2 cột mốc công việc hoặc kỹ năng khiến anh chị tự hào nhất đến hiện tại nhé?',
      'Anh chị gửi giúp link trang cá nhân chính (Facebook/LinkedIn) và chia sẻ nhanh 1–2 cột mốc công việc hoặc kỹ năng khiến anh chị tự hào nhất đến hiện tại nhé?',
      'Không cần thành tích quá lớn — chỉ cần là công việc hoặc dự án nội bộ mà đồng nghiệp/cấp trên luôn tin tưởng giao cho anh chị.',
      'Pre-session Audit cho người mới chuyển hướng.', [], 0, false),
    v32Q_('Q02A', S1, 'PW', 2, 'self', 'A', 'Kho bằng chứng thô',
      'Đâu là 2–3 kết quả công việc hoặc dự án cụ thể mà anh chị tâm đắc nhất từng tạo ra cho doanh nghiệp hoặc khách hàng?',
      'Đâu là 2–3 kết quả công việc hoặc dự án cụ thể mà anh chị tâm đắc nhất từng tạo ra cho doanh nghiệp hoặc khách hàng?',
      'Anh chị ghi nhanh con số trước và sau khi có sự tham gia của mình (có thể ước lượng và bổ sung báo cáo chi tiết sau).',
      'Bằng chứng kết quả ban đầu, có số liệu trước/sau.', ['Có tài liệu nào xác minh được con số đó?'], 25, true),
    v32Q_('Q02B', S1, 'PW', 2, 'self', 'B', 'Kho bằng chứng thô',
      'Đâu là 2–3 bài toán thực tế khó nhằn nhất mà anh chị từng tự tay giải quyết thành công cho công ty hoặc hỗ trợ người khác vượt qua?',
      'Đâu là 2–3 bài toán thực tế khó nhằn nhất mà anh chị từng tự tay giải quyết thành công cho công ty hoặc hỗ trợ người khác vượt qua?',
      'Lúc đó vấn đề ban đầu là gì và kết quả sau khi anh chị xử lý thay đổi ra sao?',
      'Bằng chứng năng lực khi chưa có khách trả tiền.', [], 25, true),
    v32Q_('Q03A', S1, 'PW', 3, 'self', 'A', 'Mức độ sẵn sàng',
      'Mỗi tuần, anh chị có thể dành trực tiếp khoảng bao nhiêu thời gian cho việc chia sẻ thông tin hoặc ghi hình cùng đội ngũ?',
      'Mỗi tuần, anh chị có thể dành trực tiếp khoảng bao nhiêu thời gian cho việc chia sẻ thông tin hoặc ghi hình cùng đội ngũ?',
      'Anh chị muốn tự thực hiện nội dung hay cần đội ngũ hỗ trợ trọn gói (viết/quay dựng/đăng bài)? Ngân sách dự kiến hằng tháng khoảng bao nhiêu?',
      'Năng lực vận hành: thời gian, ngân sách, mức tự làm.', [], 10, false),
    v32Q_('Q03B', S1, 'PW', 3, 'self', 'B', 'Mức độ sẵn sàng',
      'Với lịch làm việc hiện tại, mỗi tuần anh chị có thể dành bao nhiêu giờ cho việc xây dựng nội dung và chuẩn bị sản phẩm chuyên môn đầu tiên?',
      'Với lịch làm việc hiện tại, mỗi tuần anh chị có thể dành bao nhiêu giờ cho việc xây dựng nội dung và chuẩn bị sản phẩm chuyên môn đầu tiên?',
      'Anh chị dự định tự viết/quay là chính hay có ngân sách thuê hỗ trợ từng phần? Ngân sách dự kiến hằng tháng (nếu có) khoảng bao nhiêu?',
      'Năng lực vận hành cho người mới bắt đầu.', [], 10, false),
    v32Q_('Q04A', S1, 'PW', 4, 'self', 'A', 'Gu nội dung',
      'Anh chị thường thích đọc hoặc theo dõi 2–3 nhân vật nào trên mạng xã hội mỗi tuần (trong hoặc ngoài ngành)?',
      'Anh chị thường thích đọc hoặc theo dõi 2–3 nhân vật nào trên mạng xã hội mỗi tuần (trong hoặc ngoài ngành)?',
      'Điểm gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút, và có phong cách nào ở họ mà anh chị không muốn áp dụng cho mình?',
      'Tham chiếu giọng và phong cách, cả điều muốn tránh.', [], 0, false),
    v32Q_('Q04B', S1, 'PW', 4, 'self', 'B', 'Gu nội dung',
      'Anh chị thường thích đọc hoặc theo dõi 2–3 người làm nội dung nào mỗi tuần (trong hoặc ngoài ngành)?',
      'Anh chị thường thích đọc hoặc theo dõi 2–3 người làm nội dung nào mỗi tuần (trong hoặc ngoài ngành)?',
      'Điểm gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút, và có phong cách nào ở họ mà anh chị không muốn áp dụng cho mình?',
      'Tham chiếu giọng và phong cách, cả điều muốn tránh.', [], 0, false),

    // ===== PHIÊN 2: BUỔI 1 – HUMAN DISCOVERY (câu 5–15) =====
    v32Q_('Q05', S2, 'B1.N1', 5, 'hybrid', '', 'Hồ sơ năng lực lõi',
      'Trong công việc hằng ngày, khi đồng nghiệp hoặc người quen gặp khó khăn, họ thường tìm đến anh chị để nhờ gỡ rối việc gì nhất?',
      'Trong công việc hằng ngày, khi đồng nghiệp hoặc người quen gặp khó khăn, họ thường tìm đến anh chị để nhờ gỡ rối việc gì nhất?',
      'Anh chị nhớ lại cuộc gọi hoặc tin nhắn gần nhất mà ai đó nhờ mình hỗ trợ nhé — lúc đó họ đã hỏi câu gì?',
      'Định vị tự nhiên – năng lực được người khác thừa nhận.',
      ['Người đó là ai và quan hệ với anh chị như thế nào?', 'Họ tìm đến anh chị bao nhiêu lần?', 'Có việc gì họ thường không tìm đến anh chị không?'], 20, true),
    v32Q_('Q06', S2, 'B1.N1', 6, 'hybrid', '', 'Origin Story',
      'Cơ duyên hoặc khoảnh khắc nào đã đưa anh chị đến với lĩnh vực hiện tại và gắn bó cho đến hôm nay?',
      'Cơ duyên hoặc khoảnh khắc nào đã đưa anh chị đến với lĩnh vực hiện tại và gắn bó cho đến hôm nay?',
      'Thời điểm đó, anh chị đã phải vượt qua rào cản hoặc đánh đổi điều gì để theo đuổi con đường này?',
      'Câu chuyện nghề nghiệp và bước ngoặt.',
      ['Có sự kiện cụ thể nào đánh dấu bước ngoặt?', 'Điều gì khiến anh chị tiếp tục, thay vì chọn con đường khác?', 'Quan điểm về nghề của anh chị đã thay đổi ra sao?'], 25, false),
    v32Q_('Q07', S2, 'B1.N2', 7, 'hybrid', '', 'Kho Case Study',
      'Anh chị chia sẻ 2–3 trường hợp khách hàng (hoặc dự án) tiêu biểu nhất mà mình từng trực tiếp xử lý: lúc đầu họ bế tắc ra sao, anh chị đã làm gì và kết quả thay đổi thế nào?',
      'Anh chị chia sẻ 2–3 trường hợp khách hàng (hoặc dự án) tiêu biểu nhất mà mình từng trực tiếp xử lý: lúc đầu họ bế tắc ra sao, anh chị đã làm gì và kết quả thay đổi thế nào?',
      'Trước khi gặp anh chị, họ từng thử cách nào khác mà chưa hiệu quả không? Điều gì khiến họ bất ngờ nhất khi làm việc cùng anh chị? (Chưa có khách trả tiền thì dùng dự án nội bộ, ca hỗ trợ miễn phí hoặc vấn đề tự giải quyết cho chính mình.)',
      'Case Study theo Bối cảnh – Hành động – Kết quả, có bằng chứng.',
      ['Chọn một case phân tích sâu: Bối cảnh – Hành động – Kết quả', 'Đâu là phần anh chị trực tiếp làm, đâu là phần của đội ngũ?', 'Kết quả nào đo được, kết quả nào chỉ là cảm nhận?', 'Có tài liệu nào có thể xác minh?'], 40, true),
    v32Q_('Q08', S2, 'B1.N2', 8, 'hybrid', '', 'Unfair Advantage',
      'Có trường hợp nào gần đây khách hàng từng làm với bên khác bị trục trặc, nhưng khi chuyển sang tay anh chị thì giải quyết êm đẹp không? (Chưa có khách: tình huống hóc búa nhất mà người khác bó tay nhưng anh chị gỡ được?)',
      'Có trường hợp nào khách hàng từng làm với bên khác bị trục trặc, nhưng khi chuyển sang tay anh chị thì giải quyết êm đẹp không? Nếu chưa có, anh chị kể tình huống hóc búa nhất mà người khác bó tay nhưng anh chị gỡ được.',
      'Cụ thể bên trước đó đã làm chưa tới ở bước nào? Trong 48 giờ đầu tiếp nhận, anh chị đã làm điều gì khác đi?',
      'Lợi thế khác biệt có bằng chứng (hỏi trung lập, không mặc định có lợi thế).',
      ['Có trường hợp nào anh chị xử lý theo cách khác với cách thông thường không?', 'Phần nào trong cách làm có thể được người khác học, phần nào đòi hỏi kinh nghiệm tích lũy?'], 30, true),
    v32Q_('Q09', S2, 'B1.N2', 9, 'hybrid', '', 'Ngôn ngữ thị trường',
      'Nếu mở lại tin nhắn hoặc nhớ lại lời cảm ơn gần nhất của một khách hàng thân thiết (hoặc đồng nghiệp/sếp), họ đã dùng chính xác từ ngữ nào để mô tả về anh chị khi giới thiệu cho người khác?',
      'Nếu mở lại tin nhắn hoặc nhớ lại lời cảm ơn gần nhất của một khách hàng thân thiết (hoặc đồng nghiệp/sếp), họ đã dùng chính xác từ ngữ nào để mô tả về anh chị? Anh chị chép nguyên văn giúp nhé.',
      'Trong những từ họ dùng, có từ nào khiến anh chị bất ngờ không? Anh chị muốn giữ lại từ khóa nào và muốn bỏ đi ấn tượng nào?',
      'Voice of Customer nguyên văn.',
      ['Có thể tìm lại tin nhắn hoặc lời giới thiệu nguyên văn không?', 'Nhận xét đó xuất hiện ở nhiều người hay chỉ một trường hợp?', 'Có phản hồi trái chiều nào không?'], 15, false),
    v32Q_('Q10', S2, 'B1.N3', 10, 'hybrid', '', 'Bài học nghề nghiệp',
      'Làm nghề lâu năm chắc hẳn ai cũng có những bài học đắt giá. Với anh chị, đâu là trải nghiệm chưa như ý hoặc cú vấp nghề nghiệp lớn nhất từng buộc mình phải thay đổi hoàn toàn cách làm việc?',
      'Đâu là trải nghiệm chưa như ý hoặc cú vấp nghề nghiệp lớn nhất từng buộc anh chị phải thay đổi hoàn toàn cách làm việc?',
      'Cái giá phải trả lúc đó là gì? Sau trải nghiệm đó, nguyên tắc làm việc của anh chị đã thay đổi như thế nào?',
      'Chiều sâu, bài học, nguyên tắc hình thành từ thất bại.',
      ['Yếu tố nào anh chị có thể kiểm soát và không thể kiểm soát?', 'Bài học này có thay đổi cách chọn khách hàng hoặc dự án không?'], 20, false),
    v32Q_('Q11', S2, 'B1.N3', 11, 'hybrid', '', 'Giá trị & nguyên tắc',
      'Trong quá trình làm nghề, có nguyên tắc cốt lõi nào mà nếu khách hàng hoặc đối tác đi ngược lại, anh chị sẵn sàng từ chối hợp tác dù cơ hội đó rất lớn?',
      'Có nguyên tắc cốt lõi nào mà nếu khách hàng hoặc đối tác đi ngược lại, anh chị sẵn sàng từ chối hợp tác dù cơ hội đó rất lớn?',
      'Anh chị đã từng từ chối một hợp đồng hay khách hàng cụ thể nào vì lý do này chưa? Lúc đó anh chị đã trao đổi với họ ra sao?',
      'Giá trị, ranh giới bất khả thương lượng.',
      ['Nguyên tắc đó hình thành từ trải nghiệm nào?', 'Có trường hợp nào anh chị từng phải thỏa hiệp không?'], 15, false),
    v32Q_('Q12', S2, 'B1.N3', 12, 'live', '', 'Positioning Gap',
      '(Mở ảnh chụp trang cá nhân đã báo trước ở Pre-work) Nếu một khách hàng lý tưởng ghé thăm trang cá nhân của anh chị hôm nay, theo anh chị họ đang bỏ lỡ điều giá trị nhất nào về con người và chuyên môn của mình?',
      '', '',
      'Khoảng trống giữa năng lực thật và hình ảnh trực tuyến.',
      ['Điều gì anh chị làm rất giỏi ngoài đời nhưng trên mạng chưa ai biết tới?', 'Kiểu thể hiện nào khiến anh chị thấy thiếu tự nhiên nhất?', 'Nội dung nào phản ánh đúng nhất năng lực hiện tại? Nội dung nào có thể gây hiểu nhầm?'], 0, false),
    v32Q_('Q13', S2, 'B1.N3', 13, 'hybrid', '', 'Ranh giới riêng tư & phong cách',
      'Để giữ sự bình yên cho cá nhân và gia đình, có giới hạn riêng tư nào anh chị tuyệt đối không muốn đưa lên mạng xã hội?',
      'Để giữ sự bình yên cho cá nhân và gia đình, có giới hạn riêng tư nào anh chị tuyệt đối không muốn đưa lên mạng xã hội?',
      'Nếu gặp bình luận trái chiều trên mạng, anh chị thường ứng xử thế nào? Nếu một bài viết đạt khoảng 80% ý nhưng câu chữ hơi khác thói quen, anh chị duyệt đăng luôn hay muốn chỉnh từng chữ?',
      'Vùng cấm, phong cách duyệt nội dung.',
      ['Có chủ đề nào cần xin phép trước khi khai thác?', 'Mức độ tham gia vào quy trình duyệt nội dung phù hợp?'], 10, false),
    v32Q_('Q14', S2, 'B1.N4', 14, 'hybrid', '', 'Urgency',
      'Trong khoảng 3 tháng gần đây, có tình huống cụ thể nào xảy ra khiến anh chị quyết định phải bắt tay làm thương hiệu cá nhân ngay lúc này?',
      'Trong khoảng 3 tháng gần đây, có tình huống cụ thể nào xảy ra khiến anh chị quyết định phải bắt tay làm thương hiệu cá nhân ngay lúc này?',
      'Nếu trì hoãn thêm 1 năm nữa, anh chị thấy mình sẽ bỏ lỡ cơ hội hoặc doanh thu khoảng bao nhiêu?',
      'Mức độ cấp bách thật sự.',
      ['Điều gì khiến việc này quan trọng ở thời điểm hiện tại?', 'Đây là nhu cầu cấp bách hay mong muốn dài hạn?'], 20, true),
    v32Q_('Q15', S2, 'B1.N4', 15, 'hybrid', '', 'Mục tiêu 6–12 tháng',
      'Sau 6 đến 12 tháng tới, kết quả cụ thể nào sẽ khiến anh chị thấy việc đầu tư thời gian và công sức lần này hoàn toàn xứng đáng?',
      'Sau 6 đến 12 tháng tới, kết quả cụ thể nào sẽ khiến anh chị thấy việc đầu tư lần này hoàn toàn xứng đáng?',
      'Nếu chỉ được chọn MỘT ưu tiên số một: nhiều người biết tới, được giới chuyên môn nể trọng, hay có thêm khách hàng trả phí cao — anh chị chọn điều nào? Hiện trạng chỉ số đó là bao nhiêu và mục tiêu là bao nhiêu?',
      'Mục tiêu đo được, KPI ưu tiên duy nhất.',
      ['Hiện trạng của chỉ số đó là bao nhiêu?', 'Mức mục tiêu cụ thể?', 'Chỉ số nào là kết quả chính, chỉ số nào là chỉ báo hỗ trợ?'], 20, true),

    // ===== PHIÊN 3: BUỔI 2 – POSITIONING & BUSINESS (câu 16–25) =====
    v32Q_('Q16A', S3, 'B2.N1', 16, 'hybrid', 'A', 'ICP Hypothesis',
      'Trong số những người anh chị có thể hỗ trợ, nhóm khách hàng nào đang gặp vấn đề cấp bách nhất và sẵn sàng chi trả xứng đáng nhất?',
      'Trong số những người anh chị có thể hỗ trợ, nhóm khách hàng nào đang gặp vấn đề cấp bách nhất và sẵn sàng chi trả xứng đáng nhất? Mô tả càng cụ thể càng tốt (vai trò, ngành, quy mô).',
      'Ai sẵn sàng chuyển khoản ngay trong 1 tuần nếu giải quyết được bài toán? Nhóm nào tốn công chăm sóc nhất nhưng phí thấp nhất?',
      'ICP có bằng chứng; phân biệt người có nhu cầu, người có quyền mua và người đã mua.',
      ['Ai thực sự đã mua giải pháp tương tự?', 'Ai có quyền quyết định và ngân sách?', 'Hệ quả khi không giải quyết là gì?'], 25, true),
    v32Q_('Q16B', S3, 'B2.N1', 16, 'hybrid', 'B', 'ICP Hypothesis',
      'Nhìn lại các mối quan hệ xung quanh hoặc đồng nghiệp cũ, ai là nhóm người thường xuyên than phiền với anh chị về vấn đề này nhất và đang loay hoay tìm cách giải quyết?',
      'Nhìn lại các mối quan hệ xung quanh hoặc đồng nghiệp cũ, ai là nhóm người thường xuyên than phiền với anh chị về vấn đề này nhất và đang loay hoay tìm cách giải quyết?',
      'Trong số đó, ai đang chịu áp lực công việc/tài chính lớn nhất nếu không giải quyết sớm? Họ thường tự tìm hiểu qua đâu nhưng vẫn chưa làm được?',
      'ICP giả thuyết cho người chưa có khách trả tiền.',
      ['Vấn đề xảy ra thường xuyên hay chỉ một lần?', 'Ai là người sử dụng và ai là người trả tiền?'], 25, true),
    v32Q_('Q17', S3, 'B2.N1', 17, 'live', '', 'Buyer Psychology',
      'Đối chiếu với phản hồi thu thập được ở bước VoC, họ thường đang ở trong hoàn cảnh nào khi bắt đầu tìm kiếm giải pháp?',
      '', '',
      'Tâm lý người mua: sự kiện kích hoạt, nghi ngờ, tiêu chí thành công.',
      ['Trước đó họ từng mất tiền oan hoặc thất vọng với cách làm nào chưa?', 'Câu hỏi nghi ngờ đầu tiên họ đặt ra trước khi tin tưởng là gì?', 'Điều gì khiến họ trì hoãn?'], 0, false),
    v32Q_('Q18', S3, 'B2.N1', 18, 'hybrid', '', 'Channel & Influence Map',
      'Khi gặp vấn đề đó, nhóm khách hàng này thường tìm thông tin, đọc tài liệu hoặc hỏi ý kiến ai trước khi ra quyết định?',
      'Khi gặp vấn đề đó, nhóm khách hàng mục tiêu thường tìm thông tin, đọc tài liệu hoặc hỏi ý kiến ai trước khi ra quyết định?',
      'Họ hay đọc báo/group nào, nghe kênh gì, hay thường tham khảo ý kiến ai trong công ty?',
      'Bản đồ kênh: nhận biết – niềm tin – chuyển đổi.',
      ['Họ tìm kiếm bằng từ khóa nào?', 'Ai có ảnh hưởng đến quyết định?'], 15, false),
    v32Q_('Q19', S3, 'B2.N2', 19, 'hybrid', '', 'POV',
      'Trong ngành của anh chị, có quan điểm hoặc lời khuyên phổ biến nào đang khiến khách hàng hiểu sai và làm sai cách không?',
      'Trong ngành của anh chị, có quan điểm hoặc lời khuyên phổ biến nào đang khiến khách hàng hiểu sai và làm sai cách không?',
      'Anh chị có trải nghiệm hay số liệu thực tế nào chứng minh điều ngược lại không?',
      'Góc nhìn riêng có căn cứ, không công kích.',
      ['Quan điểm đó dựa trên dữ liệu hay trải nghiệm nào?', 'Trong trường hợp nào quan điểm đó không còn đúng?'], 20, true),
    v32Q_('Q20', S3, 'B2.N2', 20, 'hybrid', '', 'Edge',
      'Nhìn lại phản hồi của khách hàng cũ và những ca khó anh chị từng xử lý, điểm cụ thể nào trong cách làm khiến khách chọn anh chị thay vì các đơn vị lớn hơn?',
      'Nhìn lại phản hồi của khách hàng cũ và những ca khó anh chị từng xử lý, điểm cụ thể nào trong cách làm khiến khách chọn anh chị thay vì các đơn vị lớn hơn?',
      'Điểm khác biệt đó nằm ở khâu chẩn đoán vấn đề, tốc độ ra kết quả hay kinh nghiệm đặc thù nào mà bên khác khó sao chép?',
      'Lợi thế được khách xác nhận vs nhận định nội bộ.',
      ['Điểm khác biệt nào được khách hàng xác nhận?', 'Đối thủ có thể sao chép phần nào?'], 20, true),
    v32Q_('Q21', S3, 'B2.N2', 21, 'hybrid', '', 'Anti-positioning',
      'Có kiểu hình ảnh hoặc nhãn mác nào trong ngành mà anh chị tuyệt đối không muốn bị gắn vào khi xuất hiện trước công chúng?',
      'Có kiểu hình ảnh hoặc nhãn mác nào trong ngành mà anh chị tuyệt đối không muốn bị gắn vào khi xuất hiện trước công chúng?',
      'Trong lĩnh vực của mình, kiểu làm truyền thông nào khiến anh chị thấy phản cảm nhất? Vì sao?',
      'Định vị ngược: điều không nói, khách không muốn thu hút.',
      ['Có nhóm khách hàng nào không muốn thu hút?', 'Có lời hứa nào không nên đưa ra?'], 10, false),
    v32Q_('Q22', S3, 'B2.N3', 22, 'hybrid', '', 'Tuyên bố định vị',
      'Điền khuyết: "Tôi giúp [nhóm khách hàng cụ thể] thoát khỏi cảnh [nỗi đau lớn nhất] để đạt được [kết quả mong muốn] thông qua [cách làm khác biệt]." Hoặc: "Khác với cách làm thông thường là [quan điểm cũ], tôi giúp [nhóm khách hàng] đạt được [kết quả] bằng cách [phương pháp riêng]."',
      'Anh chị thử điền một trong hai khung: (1) "Tôi giúp [nhóm khách hàng cụ thể] thoát khỏi cảnh [nỗi đau lớn nhất] để đạt được [kết quả mong muốn] thông qua [cách làm khác biệt]." (2) "Khác với cách làm thông thường là [quan điểm cũ], tôi giúp [nhóm khách hàng] đạt được [kết quả] bằng cách [phương pháp riêng]."',
      'Nếu đọc câu vừa điền cho một người ngoài ngành nghe, họ có hình dung ra ngay công việc hằng ngày của anh chị không?',
      'Tuyên bố định vị có thể kiểm tra.',
      ['Nhóm khách hàng có đủ cụ thể không?', 'Kết quả có đo lường được không?', 'Cách làm khác biệt có bằng chứng không?', 'Có thể bị hiểu thành lời hứa quá mức không?'], 15, false),
    v32Q_('Q23A', S3, 'B2.N4', 23, 'hybrid', 'A', 'Mô hình kinh doanh',
      'Sản phẩm hoặc dịch vụ nào hiện đang mang lại biên lợi nhuận tốt nhất và gắn trực tiếp với chuyên môn cốt lõi của anh chị?',
      'Sản phẩm hoặc dịch vụ nào hiện đang mang lại biên lợi nhuận tốt nhất và gắn trực tiếp với chuyên môn cốt lõi của anh chị?',
      'Dịch vụ nào dễ chốt nhất khi khách đã tin tưởng? Có dịch vụ nào đang bán nhưng anh chị muốn thu gọn bớt không?',
      'Sản phẩm chủ lực, biên lợi nhuận, khả năng chuẩn hóa.',
      ['Doanh thu, chi phí trực tiếp và biên lợi nhuận?', 'Tỷ lệ khách quay lại / đến từ giới thiệu?'], 20, true),
    v32Q_('Q24A', S3, 'B2.N4', 24, 'hybrid', 'A', 'Mô hình kinh doanh',
      'Khi chuyển giao công việc cho đội ngũ triển khai, hiện có khâu nào anh chị vẫn phải trực tiếp nhảy vào xử lý hoặc chỉnh sửa nhiều nhất để đảm bảo chất lượng như lời hứa với khách?',
      'Khi chuyển giao công việc cho đội ngũ triển khai, hiện có khâu nào anh chị vẫn phải trực tiếp nhảy vào xử lý hoặc chỉnh sửa nhiều nhất?',
      'Nếu lượng khách tăng lên, khâu bàn giao nào cần chuẩn hóa quy trình đầu tiên để anh chị đỡ phải trực tiếp "chữa cháy"?',
      'Mức phụ thuộc vào Founder.',
      ['Có SOP, checklist và tiêu chuẩn chất lượng chưa?', 'Nhân sự nào có thể đảm nhận thay Founder?'], 15, false),
    v32Q_('Q25A', S3, 'B2.N4', 25, 'hybrid', 'A', 'Mô hình kinh doanh',
      'Giả sử tháng tới thương hiệu cá nhân mang về thêm 20–30 khách hàng chất lượng, quy trình hiện tại có đáp ứng kịp không?',
      'Giả sử tháng tới thương hiệu cá nhân mang về thêm 20–30 khách hàng chất lượng, quy trình hiện tại có đáp ứng kịp không?',
      'Nếu lượng khách tăng gấp đôi, khâu nào sẽ quá tải đầu tiên: khâu tư vấn chốt đơn hay khâu triển khai dịch vụ?',
      'Nút thắt cung ứng.',
      ['Năng lực cung ứng tối đa hiện tại?', 'Tỷ lệ lỗi, khiếu nại hoặc hoàn tiền?', 'Nút thắt nằm ở nhân sự, quy trình, vốn hay công nghệ?'], 15, false),
    v32Q_('Q23B', S3, 'B2.N4', 23, 'hybrid', 'B', 'Mô hình kinh doanh',
      'Trong 6 tháng tới, anh chị muốn chuyển hóa chuyên môn này thành hình thức tạo thu nhập nào (Tư vấn 1-1, Đào tạo, Dịch vụ trọn gói hay Sản phẩm số)?',
      'Trong 6 tháng tới, anh chị muốn chuyển hóa chuyên môn này thành hình thức tạo thu nhập nào (Tư vấn 1-1, Đào tạo, Dịch vụ trọn gói hay Sản phẩm số)?',
      'Với quỹ thời gian hiện tại, hình thức nào giúp tạo dòng tiền đầu tiên nhanh nhất mà không cần đầu tư vốn lớn?',
      'Hình thức thương mại hóa đầu tiên.',
      ['Đâu là phiên bản nhỏ nhất có thể bán và bàn giao?', 'Phạm vi dịch vụ có thể giới hạn ra sao?'], 15, false),
    v32Q_('Q24B', S3, 'B2.N4', 24, 'hybrid', 'B', 'Mô hình kinh doanh',
      'Đến thời điểm này, đã có ai từng sẵn sàng trả tiền cho lời khuyên hoặc sự hỗ trợ chuyên môn của anh chị chưa?',
      'Đến thời điểm này, đã có ai từng sẵn sàng trả tiền cho lời khuyên hoặc sự hỗ trợ chuyên môn của anh chị chưa?',
      'Nếu tuần tới anh chị mở một gói trải nghiệm thử cho 5 người đầu tiên, anh chị sẽ nhắn tin mời chính xác những ai?',
      'Tín hiệu trả tiền thật (không đánh đồng lời khen với giao dịch).',
      ['Đã có giao dịch thật hay mới chỉ là lời khen?', 'Có ai đã đặt lịch, đặt cọc hoặc yêu cầu báo giá?'], 15, true),
    v32Q_('Q25B', S3, 'B2.N4', 25, 'hybrid', 'B', 'Mô hình kinh doanh',
      'Nếu 5 người đó đồng ý mua gói thử nghiệm ngay tuần tới, anh chị đã sẵn sàng quy trình, thời gian và cam kết đầu ra tối thiểu để tự triển khai chưa?',
      'Nếu 5 người đồng ý mua gói thử nghiệm ngay tuần tới, anh chị đã sẵn sàng quy trình, thời gian và cam kết đầu ra tối thiểu để tự triển khai chưa?',
      'Khâu nào anh chị thấy thiếu tự tin nhất khi thu tiền lần đầu: định giá, đóng gói lời chào hàng hay bàn giao kết quả?',
      'Mức sẵn sàng bàn giao MVP.',
      ['Tiêu chí hoàn thành dịch vụ là gì?', 'Điều gì nằm ngoài phạm vi cam kết?'], 15, false)
  ];
}

/** Buổi 3 (câu 26–31) và Buổi 4 (câu 32–37) – V3.2 Phần X, XI. Dùng chung cho nhánh A/B. */
function getSeedQuestionsV32Growth_() {
  var S4 = V32_PORTAL_STAGE.SESSION3, S5 = V32_PORTAL_STAGE.SESSION4;
  return [
    // ===== BUỔI 3: CONTENT & ASSET ARCHITECTURE (V3.2 Phần X) =====
    v32Q_('Q26', S4, 'B3.N1', 26, 'hybrid', '', 'Trụ cột nội dung',
      'Có khoảng 5–10 câu hỏi nào mà khách hàng mới hầu như lúc nào cũng hỏi lặp đi lặp lại trước khi quyết định làm việc với anh chị?',
      'Anh chị liệt kê giúp 5–10 câu hỏi mà khách hàng mới hầu như lúc nào cũng hỏi lặp lại trước khi quyết định làm việc với anh chị.',
      'Thêm 3–5 sai lầm phổ biến khách thường tự làm rồi hỏng trước khi tìm tới anh chị (nếu có).',
      'Educational Pillars: chủ đề giáo dục theo từng giai đoạn hành trình (nhận biết · so sánh · cản trở mua).',
      ['Câu hỏi nào anh chị phải giải thích nhiều lần đến mức thuộc lòng?', 'Có 3–5 sai lầm phổ biến nào khách thường tự làm rồi hỏng trước khi tìm tới anh chị?',
        'Câu nào xuất hiện ở giai đoạn nhận biết, câu nào khi so sánh giải pháp?', 'Câu hỏi nào cản trở quyết định mua?'], 25, true),
    v32Q_('Q27', S4, 'B3.N1', 27, 'hybrid', '', 'Trụ cột nội dung',
      'Bên cạnh chuyên môn, những khía cạnh đời sống, hậu trường công việc hoặc câu chuyện vượt khó nào anh chị thấy thoải mái để chia sẻ với cộng đồng?',
      'Bên cạnh chuyên môn, những khía cạnh đời sống, hậu trường công việc hoặc câu chuyện vượt khó nào anh chị thấy thoải mái chia sẻ với cộng đồng?',
      'Ghi rõ luôn những chủ đề anh chị KHÔNG muốn chia sẻ (ranh giới riêng tư).',
      'Empathy & Lifestyle: câu chuyện thể hiện giá trị sống và cách làm nghề, kèm ranh giới riêng tư.',
      ['Đồng nghiệp thân thiết thường nhận xét tính cách ngoài đời của anh chị có điểm gì thú vị hoặc khác biệt so với lúc làm việc?',
        'Câu chuyện nào thể hiện giá trị sống? Câu chuyện nào thể hiện cách làm nghề?', 'Nội dung nào vượt qua ranh giới riêng tư?'], 20, false),
    v32Q_('Q28', S4, 'B3.N2', 28, 'hybrid', '', 'Lead Magnet',
      'Trong bộ tài liệu nội bộ anh chị đang dùng hàng ngày, có công cụ, checklist hay biểu mẫu nào có thể tách ra tặng để khách hàng dùng thử và thấy hiệu quả ngay không?',
      'Trong bộ tài liệu nội bộ anh chị đang dùng hàng ngày, có công cụ, checklist hay biểu mẫu nào có thể tách ra tặng để khách hàng dùng thử và thấy hiệu quả ngay không?',
      'Nếu tổ chức một buổi chia sẻ ngắn 30 phút hoặc tặng một tài liệu mẫu, anh chị sẽ chọn chủ đề nào thiết thực nhất?',
      'Lead Magnet: trải nghiệm dùng thử cho kết quả nhanh, tự dùng được, đúng nhóm khách mục tiêu.',
      ['Người dùng nhận được kết quả gì sau khi dùng?', 'Tài liệu có dễ sử dụng mà không cần hỗ trợ không?', 'Có phù hợp với nhóm khách hàng mục tiêu không?'], 20, true),
    v32Q_('Q29', S4, 'B3.N2', 29, 'hybrid', '', 'Product Bridge',
      'Sau khi dùng thử tài liệu hoặc tham gia buổi chia sẻ đó, khách hàng sẽ nhận ra tư duy làm việc của anh chị khác biệt ở điểm nào?',
      'Sau khi dùng thử tài liệu hoặc tham gia buổi chia sẻ đó, khách hàng sẽ nhận ra tư duy làm việc của anh chị khác biệt ở điểm nào?',
      'Dùng xong, khách hàng sẽ thấy mình còn thiếu mảnh ghép lớn nào mà chỉ dịch vụ chính của anh chị mới giải quyết trọn vẹn?',
      'Product Bridge trung lập: nối trải nghiệm thử với dịch vụ chính mà không ép bán.',
      ['Người dùng có thể tự giải quyết hoàn toàn vấn đề bằng tài liệu này không?', 'Nếu chưa, phần khó nhất còn lại là gì?',
        'Sản phẩm trả phí có thực sự cần thiết không?', 'Có dấu hiệu hành vi nào cho thấy người dùng muốn bước tiếp?'], 20, true),
    v32Q_('Q30', S4, 'B3.N3', 30, 'hybrid', '', 'Định dạng nội dung',
      'Khi giải thích một vấn đề phức tạp cho người thân hoặc đồng nghiệp, anh chị thấy tự nhiên nhất khi viết ra, nói trước ống kính, trò chuyện đối thoại hay vẽ sơ đồ trình bày?',
      'Khi giải thích một vấn đề phức tạp cho người thân hoặc đồng nghiệp, anh chị thấy tự nhiên nhất khi viết ra, nói trước ống kính, trò chuyện đối thoại hay vẽ sơ đồ trình bày?',
      'Giữa viết bài, quay video ngắn, làm podcast hay chia sẻ trực tiếp (webinar), hình thức nào giúp anh chị bộc lộ sự sắc bén rõ nhất?',
      'Content Format: định dạng sở trường, hợp hành vi khách, tạo bằng chứng chuyên môn, duy trì đều đặn được.',
      ['Định dạng nào phù hợp với hành vi của khách hàng?', 'Định dạng nào tạo được bằng chứng chuyên môn?', 'Định dạng nào có thể duy trì đều đặn?'], 10, false),
    v32Q_('Q31', S4, 'B3.N3', 31, 'hybrid', '', 'Kênh phân phối',
      'Với quỹ thời gian và nguồn lực hiện có, anh chị muốn chọn nền tảng nào làm kênh chính để xây dựng chiều sâu nội dung?',
      'Với quỹ thời gian và nguồn lực hiện có, anh chị muốn chọn nền tảng nào làm kênh chính để xây dựng chiều sâu nội dung?',
      'Nếu chỉ duy trì đều đặn 2 bài/tuần trên một kênh duy nhất trong 6 tháng tới, anh chị chọn kênh nào? Có 1–2 kênh phụ nào muốn tận dụng thêm không?',
      'Channel Strategy: kênh chính + kênh phụ, người vận hành và cách đo lường.',
      ['Kênh nào khách hàng mục tiêu thực sự sử dụng?', 'Kênh nào phù hợp với định dạng sở trường?',
        'Kênh nào có khả năng tạo cuộc trò chuyện hoặc chuyển đổi?', 'Ai chịu trách nhiệm vận hành và đo lường?'], 10, false),
    // ===== BUỔI 4: GROWTH REVIEW & THOUGHT LEADERSHIP (V3.2 Phần XI, sau 3–6 tháng) =====
    v32Q_('Q32', S5, 'B4.N1', 32, 'hybrid', '', 'Chất lượng tiếp cận',
      'Nhìn vào dữ liệu tin nhắn và khách hàng tiếp cận 3 tháng qua, những người mới tìm đến có hiểu đúng chuyên môn cốt lõi của anh chị không?',
      'Nhìn vào dữ liệu tin nhắn và khách hàng tiếp cận 3 tháng qua, những người mới tìm đến có hiểu đúng chuyên môn cốt lõi của anh chị không?',
      'Ước tính khoảng bao nhiêu phần trăm khách hỏi thăm quý vừa rồi đúng tệp mong muốn? Họ hay nhắc tới bài viết hay video cụ thể nào nhất khi mở lời?',
      'Quality of Reach: tỷ lệ đúng tệp và nội dung kéo khách – cần số liệu thống kê kênh, CRM, inbox.',
      ['Trong tổng số khách hỏi thăm quý vừa rồi, ước tính khoảng bao nhiêu phần trăm đúng tệp mình mong muốn?', 'Họ hay nhắc tới bài viết hay video cụ thể nào nhất khi mở lời?'], 20, true),
    v32Q_('Q33', S5, 'B4.N1', 33, 'hybrid', '', 'Niềm tin & phản đối',
      'Khách hàng mới có chủ động đề cập đến các nội dung anh chị đã chia sẻ không, và ở khâu tư vấn chốt đơn thì băn khoăn nào vẫn lặp lại nhiều nhất?',
      'Khách hàng mới có chủ động đề cập đến các nội dung anh chị đã chia sẻ không? Ở khâu tư vấn chốt đơn, băn khoăn nào vẫn lặp lại nhiều nhất?',
      'Các ca chưa chốt được thường rơi vào lý do nào nhiều nhất: mức phí, chưa tin vào kết quả, hay chưa đúng thời điểm?',
      'Trust & Objection: nội dung có làm ấm khách trước tư vấn không; phản đối còn lại.',
      ['Các ca chưa chốt được thường rơi vào lý do nào nhiều nhất: mức phí, chưa tin vào kết quả, hay chưa đúng thời điểm?'], 20, true),
    v32Q_('Q34', S5, 'B4.N2', 34, 'hybrid', '', 'Hiệu quả nội dung',
      'Đối chiếu bảng theo dõi chuyển đổi quý vừa qua, nhóm hoạt động nội dung nào đang mang lại khách hàng chất lượng nhất, và nhóm nào đang tốn nhiều công sức nhưng chưa ra kết quả tương xứng?',
      'Đối chiếu số liệu chuyển đổi quý vừa qua, nhóm nội dung nào đang mang lại khách hàng chất lượng nhất, và nhóm nào tốn nhiều công sức nhưng chưa ra kết quả tương xứng?',
      'Nếu tinh gọn 50% khối lượng sản xuất nội dung để dồn lực cho phần hiệu quả nhất, anh chị sẽ giữ lại mảng nào?',
      'Content Efficiency: giữ phần ra khách, cắt phần tốn công.',
      ['Nếu sắp tới mình tinh gọn 50% khối lượng sản xuất nội dung để dồn lực cho phần hiệu quả nhất, anh chị sẽ giữ lại mảng nào?'], 20, true),
    v32Q_('Q35', S5, 'B4.N3', 35, 'hybrid', '', 'Tài sản trí tuệ',
      'Từ những trường hợp thành công thực tế đã tích lũy, anh chị đã đúc kết được một quy trình, công thức hay phương pháp làm việc mang dấu ấn riêng chưa?',
      'Từ những trường hợp thành công thực tế đã tích lũy, anh chị đã đúc kết được một quy trình, công thức hay phương pháp làm việc mang dấu ấn riêng chưa?',
      'Nếu đặt một cái tên dễ nhớ cho quy trình 3–5 bước mà anh chị luôn áp dụng hiệu quả cho khách hàng, anh chị sẽ gọi tên nó là gì?',
      'Intellectual Property: phương pháp có tên, có bước, có ca thành công làm bằng chứng.',
      ['Nếu đặt một cái tên dễ nhớ cho quy trình 3–5 bước mà anh chị luôn áp dụng hiệu quả cho khách hàng, anh chị sẽ gọi tên nó là gì?'], 15, false),
    v32Q_('Q36', S5, 'B4.N3', 36, 'hybrid', '', 'Kiểm chứng dẫn dắt tư tưởng',
      'Ở giai đoạn hiện tại, đã bắt đầu có đồng nghiệp, học viên hoặc khách hàng nào trích dẫn lại câu nói hay áp dụng cách làm của anh chị vào công việc của họ chưa?',
      'Ở giai đoạn hiện tại, đã có đồng nghiệp, học viên hoặc khách hàng nào trích dẫn lại câu nói hay áp dụng cách làm của anh chị vào công việc của họ chưa?',
      'Có thuật ngữ, câu nói hay cách làm nào do anh chị khởi xướng đang được mọi người trong ngành nhắc lại không? (ghi kèm link/ảnh chụp nếu có)',
      'Thought Leadership Validation: bằng chứng bên thứ ba nhắc lại/áp dụng.',
      ['Có thuật ngữ, câu nói hay cách làm nào do anh chị khởi xướng đang được mọi người trong ngành nhắc lại không?'], 15, true),
    v32Q_('Q37', S5, 'B4.N3', 37, 'hybrid', '', 'Thiết kế hạng mục',
      'Ở chặng tiếp theo, anh chị mong muốn dẫn dắt cộng đồng trong lĩnh vực của mình thay đổi một thói quen hay tiêu chuẩn làm nghề nào?',
      'Ở chặng tiếp theo, anh chị mong muốn dẫn dắt cộng đồng trong lĩnh vực của mình thay đổi một thói quen hay tiêu chuẩn làm nghề nào?',
      'Khoảng 5 năm nữa, khi nhắc đến tên anh chị trong ngành, anh chị muốn đồng nghiệp và khách hàng nhớ đến đóng góp lớn nhất nào?',
      'Category Design: chuẩn mực mới muốn dẫn dắt và di sản 5 năm.',
      ['Khoảng 5 năm nữa, khi nhắc đến tên anh chị trong ngành, anh chị muốn đồng nghiệp và khách hàng nhớ đến đóng góp lớn nhất nào?'], 15, false)
  ];
}

/**
 * Specialized Module A – Solopreneur (V3.2 §20): 8 câu A1–A8 gắn vào Buổi 2 (Stage 3).
 * Dùng cho chuyên gia, freelancer, consultant, coach, người làm nghề độc lập.
 */
function getSeedQuestionsModuleA_() {
  var S3 = V32_PORTAL_STAGE.SESSION2;
  function maQ(code, order, output, qText, hint, goal) {
    return v32Q_(code, S3, 'MA', order, 'hybrid', '', output, qText, qText, hint || '', goal || '', [], 15, false);
  }
  return [
    maQ('A1', 201, 'Mô hình doanh thu Solopreneur',
      'Hiện tại, thu nhập của anh chị đến từ những nguồn nào và nguồn nào chiếm tỷ trọng lớn nhất?',
      'Ghi nhanh các nguồn thu và tỷ trọng ước tính (ví dụ: tư vấn 1-1 chiếm 70%, đào tạo 30%).',
      'Xác định cấu trúc thu nhập thực tế của Solopreneur.'),
    maQ('A2', 202, 'Bản đồ phụ thuộc Founder',
      'Nếu không trực tiếp làm việc trong một tháng, nguồn thu nào vẫn tiếp tục hoạt động?',
      'Nếu mọi nguồn thu đều dừng lại, ghi rõ thực trạng để thiết kế lộ trình giảm phụ thuộc.',
      'Đo mức độ phụ thuộc vào thời gian trực tiếp của Founder.'),
    maQ('A3', 203, 'Năng lực thương mại hóa cao nhất',
      'Công việc nào khách hàng sẵn sàng trả tiền cao nhất vì họ tin vào năng lực riêng của anh chị?',
      'Nêu rõ loại đầu việc, mức phí trung bình và lý do khách chấp nhận mức phí đó.',
      'Tìm điểm định giá cao nhất gắn với năng lực cốt lõi.'),
    maQ('A4', 204, 'Chuẩn hóa quy trình bàn giao',
      'Phần nào trong quy trình cung cấp dịch vụ đang lặp lại nhiều nhất?',
      'Ví dụ: khâu chẩn đoán ban đầu, tài liệu hướng dẫn, biểu mẫu hoặc câu hỏi thường gặp.',
      'Xác định phần có thể chuẩn hóa thành SOP/checklist.'),
    maQ('A5', 205, 'Đóng gói sản phẩm số & tài sản',
      'Có phần nào có thể chuyển thành tài liệu, khóa học, công cụ hoặc sản phẩm số không?',
      'Nêu ý tưởng cụ thể giúp tách thời gian khỏi doanh thu.',
      'Khả năng đóng gói chuyên môn thành tài sản lặp lại.'),
    maQ('A6', 206, 'Cơ chế định giá chuyên môn',
      'Mức giá hiện tại được xác định dựa trên chi phí, giá trị, thị trường hay thói quen?',
      'Chia sẻ cách anh chị đang báo giá và lần gần nhất điều chỉnh giá.',
      'Chẩn đoán nền tảng định giá và dư địa tối ưu biên lợi nhuận.'),
    maQ('A7', 207, 'Phân bổ quỹ thời gian',
      'Tỷ lệ thời gian dành cho chuyên môn, bán hàng, quản trị và nội dung hiện nay là bao nhiêu?',
      'Ước lượng % tổng thời gian làm việc mỗi tuần cho 4 nhóm việc trên.',
      'Nhận diện mất cân đối nguồn lực và rủi ro quá tải.'),
    maQ('A8', 208, 'Đòn bẩy tăng trưởng 50%',
      'Nếu tăng doanh thu 50% mà không tăng tương ứng số giờ làm việc, anh chị sẽ thay đổi điều gì?',
      'Ví dụ: tăng giá, chọn tệp khách cao hơn, đóng gói dịch vụ hoặc thuê hỗ trợ.',
      'Kiểm tra tư duy đòn bẩy và khả năng mở rộng của Solopreneur.')
  ];
}

/**
 * Specialized Module B – Founder SME (V3.2 §21): 10 câu B1–B10 gắn vào Buổi 2 (Stage 3).
 * Dùng cho nhà sáng lập hoặc chủ doanh nghiệp vừa và nhỏ.
 */
function getSeedQuestionsModuleB_() {
  var S3 = V32_PORTAL_STAGE.SESSION2;
  function mbQ(code, order, output, qText, hint, goal) {
    return v32Q_(code, S3, 'MB', order, 'hybrid', '', output, qText, qText, hint || '', goal || '', [], 15, false);
  }
  return [
    mbQ('B1', 211, 'Bài toán & khách hàng SME',
      'Doanh nghiệp đang giải quyết vấn đề gì và nhóm khách hàng chủ lực hiện tại là ai?',
      'Mô tả ngắn gọn ngành, quy mô khách hàng và bài toán chính doanh nghiệp đang xử lý.',
      'Gắn định vị Founder với thị trường cốt lõi của doanh nghiệp.'),
    mbQ('B2', 212, 'Cơ cấu doanh thu SME',
      'Doanh thu hiện đến từ những nhóm sản phẩm, dịch vụ hoặc phân khúc nào?',
      'Ước tính tỷ trọng từng nhóm sản phẩm/dịch vụ chủ lực.',
      'Xác định động lực doanh thu chính của SME.'),
    mbQ('B3', 213, 'Bản đồ nguồn khách hàng',
      'Ba nguồn khách hàng lớn nhất hiện nay là gì?',
      'Ví dụ: giới thiệu, mối quan hệ Founder, quảng cáo, đối tác hay tìm kiếm tự nhiên.',
      'Bản đồ nguồn khách và mức độ phụ thuộc vào từng kênh.'),
    mbQ('B4', 214, 'Động lực lựa chọn của khách',
      'Khách hàng chọn doanh nghiệp vì thương hiệu, sản phẩm, giá, quan hệ hay uy tín của Founder?',
      'Nếu có nhiều yếu tố, xếp thứ tự từ mạnh nhất đến yếu nhất.',
      'Phân tách vai trò uy tín Founder với thương hiệu công ty.'),
    mbQ('B5', 215, 'Bản đồ phụ thuộc Founder',
      'Nếu Founder không xuất hiện trong hoạt động bán hàng, doanh nghiệp có tiếp tục chốt được khách không?',
      'Ghi rõ tỷ lệ đơn hàng đội ngũ tự chốt được so với đơn cần Founder trực tiếp tham gia.',
      'Đo mức độ phụ thuộc bán hàng vào Founder.'),
    mbQ('B6', 216, 'Brand Relationship Map – Founder',
      'Đâu là phần chuyên môn hoặc quan điểm mà Founder cần đại diện trước công chúng?',
      'Xác định lãnh địa phát ngôn chiến lược của cá nhân Founder.',
      'Phân vai nội dung cho thương hiệu cá nhân Founder.'),
    mbQ('B7', 217, 'Brand Relationship Map – Doanh nghiệp',
      'Đâu là nội dung nên thuộc về thương hiệu doanh nghiệp thay vì thương hiệu cá nhân?',
      'Ví dụ: thông số kỹ thuật, chính sách hậu mãi, thông báo sản phẩm hoặc tuyển dụng đại trà.',
      'Tách ranh giới nội dung Founder Brand vs Corporate Brand.'),
    mbQ('B8', 218, 'Mục tiêu chiến lược THCN SME',
      'Founder muốn thương hiệu cá nhân hỗ trợ mục tiêu nào: bán hàng, tuyển dụng, đối tác, gọi vốn hay xây dựng uy tín ngành?',
      'Chọn tối đa 1–2 ưu tiên hàng đầu trong 6–12 tháng tới.',
      'Gắn KPI thương hiệu cá nhân với mục tiêu tăng trưởng tổ chức.'),
    mbQ('B9', 219, 'Năng lực đáp ứng vận hành',
      'Doanh nghiệp có đủ năng lực phục vụ nếu lượng khách hàng tăng đáng kể không?',
      'Nêu rõ điểm nghẽn có thể xảy ra trước tiên nếu nhu cầu tăng gấp đôi.',
      'Đánh giá rủi ro quá tải vận hành khi thương hiệu kéo thêm nhu cầu.'),
    mbQ('B10', 220, 'Rủi ro tách rời hình ảnh',
      'Có rủi ro nào nếu hình ảnh Founder và hình ảnh doanh nghiệp bị tách rời hoặc mâu thuẫn?',
      'Ví dụ: rủi ro uy tín cá nhân ảnh hưởng công ty, hoặc khách chỉ tin Founder không tin đội ngũ.',
      'Quản trị rủi ro gắn kết giữa Founder Brand và Corporate Brand.')
  ];
}

/**
 * Specialized Module C – Platform Founder (V3.2 §22): 12 câu C1–C12 gắn vào Buổi 2 (Stage 3).
 * Dùng cho nhà sáng lập nền tảng, cộng đồng, marketplace, SaaS hoặc sản phẩm công nghệ nhiều nhóm người dùng.
 */
function getSeedQuestionsModuleC_() {
  var S3 = V32_PORTAL_STAGE.SESSION2;
  function mcQ(code, order, output, qText, hint, goal) {
    return v32Q_(code, S3, 'MC', order, 'hybrid', '', output, qText, qText, hint || '', goal || '', [], 15, false);
  }
  return [
    mcQ('C1', 221, 'User Segment Map',
      'Nền tảng đang phục vụ những nhóm người dùng nào?',
      'Liệt kê rõ từng phía người dùng (ví dụ: người mua, người bán, nhà cung cấp, cộng tác viên).',
      'Xác định bản đồ các nhóm người dùng trong hệ sinh thái.'),
    mcQ('C2', 222, 'Problem–Solution Map',
      'Với từng nhóm, vấn đề quan trọng nhất mà nền tảng giải quyết là gì?',
      'Ghi rõ nỗi đau cốt lõi của từng nhóm người dùng chính.',
      'Gắn giá trị cốt lõi nền tảng với từng phân khúc.'),
    mcQ('C3', 223, 'Giải pháp thay thế hiện tại',
      'Người dùng hiện đang giải quyết vấn đề đó bằng cách nào nếu không có nền tảng?',
      'Ví dụ: làm thủ công, dùng Excel, nhóm Zalo hay thuê dịch vụ ngoài.',
      'Hiểu điểm chuẩn cạnh tranh thực tế trước khi chuyển đổi.'),
    mcQ('C4', 224, 'Động lực chuyển đổi nền tảng',
      'Vì sao họ chuyển từ giải pháp cũ sang nền tảng của anh chị?',
      'Nêu lợi ích vượt trội đã được người dùng xác nhận khi chuyển sang.',
      'Xác định lý do chuyển đổi thực tế (switching trigger).'),
    mcQ('C5', 225, 'Activation Hypothesis',
      'Hành động đầu tiên nào cho thấy người dùng đã thực sự nhận được giá trị?',
      'Xác định "Aha moment" đo lường được trên sản phẩm.',
      'Chốt chỉ số kích hoạt cốt lõi (Activation).'),
    mcQ('C6', 226, 'Tỷ lệ kích hoạt thực tế',
      'Tỷ lệ người đăng ký thực hiện hành động giá trị đầu tiên là bao nhiêu?',
      'Ghi con số thực tế từ dữ liệu sản phẩm hoặc ghi [chưa đo] nếu chưa có.',
      'Đo hiệu quả Activation bằng dữ liệu cứng.'),
    mcQ('C7', 227, 'Retention Hypothesis',
      'Người dùng có quay lại không? Tần suất và lý do quay lại?',
      'Nêu số liệu retention (tuần/tháng) và động lực khiến họ tiếp tục dùng.',
      'Đánh giá Product-Market Fit qua hành vi quay lại.'),
    mcQ('C8', 228, 'Ecosystem Value vs Payer',
      'Nhóm người dùng nào có khả năng trả tiền và nhóm nào tạo giá trị cho hệ sinh thái?',
      'Phân tách rõ bên trả phí và bên tạo thanh khoản/nội dung.',
      'Thiết kế cấu trúc hệ sinh thái bền vững.'),
    mcQ('C9', 229, 'Monetization Hypothesis',
      'Nền tảng kiếm tiền theo cách nào? Đâu là giả thuyết doanh thu quan trọng nhất?',
      'Ví dụ: subscription, phí giao dịch, freemium, B2B license.',
      'Làm rõ mô hình doanh thu và giả thuyết cần kiểm chứng.'),
    mcQ('C10', 230, 'Hiệu ứng mạng lưới',
      'Có dấu hiệu nào cho thấy giá trị nền tảng tăng lên khi số lượng người tham gia tăng?',
      'Nêu bằng chứng thực tế về hiệu ứng mạng lưới hoặc giới thiệu tự nhiên.',
      'Đánh giá lợi thế bảo vệ dài hạn (Network Effect).'),
    mcQ('C11', 231, 'Rào cản tăng trưởng nền tảng',
      'Rào cản lớn nhất khiến người dùng chưa tham gia hoặc chưa quay lại là gì?',
      'Ví dụ: thiếu niềm tin ban đầu, chi phí chuyển đổi, trải nghiệm phức tạp hay thiếu nguồn cung.',
      'Xác định nút thắt lớn nhất của tăng trưởng nền tảng.'),
    mcQ('C12', 232, 'Founder Narrative',
      'Founder cần xuất hiện với vai trò nào: chuyên gia, người kiến tạo hệ sinh thái, người dẫn dắt ngành hay người xây dựng niềm tin?',
      'Gắn vai trò xuất hiện của Founder với giai đoạn hiện tại của nền tảng.',
      'Định hình vai trò thương hiệu cá nhân Founder trong tăng trưởng nền tảng.')
  ];
}

/**
 * Specialized Module D – Personal Worldview & Vision Discovery (V3.2 §22A, Stage 3 SOP V1.5).
 * 18 câu D1–D18 (hỏi trực tiếp có điều kiện khi có tín hiệu phù hợp; không thuộc template v32 mặc định).
 */
function getSeedQuestionsModuleD_() {
  var S2 = V32_PORTAL_STAGE.SESSION1;
  function mdQ(code, group, order, output, qLive, probes) {
    return v32Q_(code, S2, group, order, 'live', '', output, qLive, '', '', '', probes, 0, false);
  }
  return [
    // Nhóm D1 – Life Experience & Formation: Trải nghiệm hình thành thế giới quan
    mdQ('D1', 'MD.D1', 101, 'Formation Timeline (D-01)',
      'Trong cuộc đời hoặc sự nghiệp, có trải nghiệm nào khiến anh chị thay đổi sâu sắc cách nhìn nhận về con người, xã hội hoặc thế giới xung quanh không?',
      ['Chuyện gì đã xảy ra?', 'Trước trải nghiệm đó, anh chị từng nghĩ như thế nào?', 'Điều gì khiến anh chị thay đổi nhận thức?', 'Sự thay đổi đó ảnh hưởng đến những quyết định sau này ra sao?']),
    mdQ('D2', 'MD.D1', 102, 'Formation Timeline (D-01)',
      'Có vấn đề nào trong xã hội hoặc lĩnh vực anh chị quan sát mà anh chị đã suy nghĩ, trăn trở trong nhiều năm?',
      ['Anh chị bắt đầu quan tâm đến nó từ khi nào?', 'Vì sao vấn đề này lại có ý nghĩa với anh chị?', 'Điều gì khiến anh chị chưa tìm được câu trả lời thỏa đáng?', 'Anh chị đã làm gì để tìm hiểu hoặc giải quyết?']),
    mdQ('D3', 'MD.D1', 103, 'Formation Timeline (D-01)',
      'Có thời điểm nào anh chị nhận ra một điều mà trước đây mình từng tin tưởng hóa ra không hoàn toàn đúng?',
      ['Niềm tin cũ là gì?', 'Điều gì khiến anh chị phải xem xét lại?', 'Anh chị đã thay đổi quan điểm đến mức nào?', 'Hiện tại còn điều gì anh chị vẫn chưa chắc chắn?']),
    // Nhóm D2 – Worldview & Perspective: Cách nhìn nhận thế giới
    mdQ('D4', 'MD.D2', 104, 'Worldview Map (D-02)',
      'Khi quan sát lĩnh vực hoặc xã hội mà anh chị đang quan tâm, có điều gì anh chị nhìn thấy khác với cách nhìn phổ biến của mọi người?',
      ['Cách nhìn phổ biến hiện nay là gì?', 'Anh chị nhìn nhận khác ở điểm nào?', 'Điều gì khiến anh chị có cách nhìn đó?', 'Có tình huống nào cho thấy cách nhìn của anh chị có giá trị?']),
    mdQ('D5', 'MD.D2', 105, 'Worldview Map (D-02)',
      'Theo anh chị, điều gì chi phối hành vi và lựa chọn của con người nhiều nhất?',
      ['Anh chị nhìn nhận vai trò của văn hóa, môi trường, giáo dục và công nghệ như thế nào?', 'Những yếu tố nào đang ảnh hưởng mạnh nhất đến con người hiện nay?', 'Điều gì trong nhận thức hoặc hành vi của con người cần được thay đổi?']),
    mdQ('D6', 'MD.D2', 106, 'Worldview Map (D-02)',
      'Nếu phải chọn một vấn đề mà anh chị cho rằng xã hội đang hiểu chưa đúng hoặc chưa nhìn đủ sâu, đó sẽ là vấn đề gì?',
      ['Xã hội đang nhìn vấn đề theo cách nào?', 'Theo anh chị, nguyên nhân gốc nằm ở đâu?', 'Những cách giải quyết hiện tại đang bỏ sót điều gì?', 'Anh chị có góc nhìn thay thế nào?']),
    // Nhóm D3 – Core Beliefs & Philosophy: Niềm tin, triết lý và nguyên tắc cốt lõi
    mdQ('D7', 'MD.D3', 107, 'Core Beliefs & Philosophy Map (D-03)',
      'Có điều gì anh chị tin tưởng sâu sắc về cuộc sống, con người hoặc lĩnh vực mình theo đuổi mà anh chị sẵn sàng bảo vệ quan điểm đó?',
      ['Niềm tin này hình thành từ đâu?', 'Anh chị có trải nghiệm nào củng cố niềm tin đó?', 'Có bằng chứng hoặc lập luận nào hỗ trợ?', 'Điều gì có thể khiến anh chị thay đổi niềm tin?']),
    mdQ('D8', 'MD.D3', 108, 'Core Beliefs & Philosophy Map (D-03)',
      'Có nguyên tắc nào anh chị sẽ không đánh đổi, kể cả khi phải từ bỏ một cơ hội lớn?',
      ['Vì sao nguyên tắc đó quan trọng?', 'Anh chị từng phải trả giá để giữ nguyên tắc đó chưa?', 'Trong thực tế, anh chị áp dụng nó như thế nào?']),
    mdQ('D9', 'MD.D3', 109, 'Core Beliefs & Philosophy Map (D-03)',
      'Có quan điểm nào anh chị cho rằng đúng về mặt lý tưởng nhưng khi triển khai thực tế lại rất khó thực hiện?',
      ['Mâu thuẫn nằm ở đâu?', 'Những lợi ích nào đang xung đột?', 'Anh chị ưu tiên điều gì khi phải lựa chọn?', 'Có giới hạn nào khiến anh chị phải điều chỉnh quan điểm?']),
    // Nhóm D4 – Future Vision & Aspiration: Tầm nhìn và tương lai mong muốn kiến tạo
    mdQ('D10', 'MD.D4', 110, 'Future Vision Map (D-04)',
      'Nếu có thể góp phần định hình tương lai của lĩnh vực mà anh chị theo đuổi, anh chị muốn tương lai đó sẽ như thế nào?',
      ['Điều gì sẽ khác so với hiện tại?', 'Con người sẽ suy nghĩ, hành động hoặc sống như thế nào?', 'Những giá trị nào sẽ được đề cao?', 'Những điều gì không còn tồn tại hoặc cần giảm bớt?']),
    mdQ('D11', 'MD.D4', 111, 'Future Vision Map (D-04)',
      'Nếu chỉ có thể tạo ra một thay đổi quan trọng nhất trong xã hội hoặc lĩnh vực của mình, anh chị sẽ chọn thay đổi điều gì?',
      ['Vì sao đây là thay đổi quan trọng nhất?', 'Ai sẽ được hưởng lợi?', 'Ai có thể phản đối hoặc chịu ảnh hưởng tiêu cực?', 'Thành công của sự thay đổi đó được nhận biết bằng điều gì?']),
    mdQ('D12', 'MD.D4', 112, 'Future Vision Map (D-04)',
      'Nếu 20–30 năm nữa nhìn lại hành trình của mình, anh chị mong muốn điều gì vẫn tiếp tục tồn tại và phát triển nhờ những gì mình đã đóng góp?',
      ['Đó là một tư tưởng, phương pháp, công trình, tổ chức hay cộng đồng?', 'Ai sẽ tiếp tục phát triển giá trị đó?', 'Vì sao nó đáng được duy trì qua nhiều thế hệ?']),
    // Nhóm D5 – Change Agenda & Influence: Chương trình thay đổi và phạm vi ảnh hưởng
    mdQ('D13', 'MD.D5', 113, 'Change & Influence Map (D-05)',
      'Anh chị muốn câu chuyện và tư tưởng của mình được hiểu bởi những nhóm người nào nhất? Tại sao?',
      ['Nhóm nào cần được thay đổi nhận thức trước?', 'Nhóm nào có khả năng tạo ra thay đổi thực tế?', 'Ai là người có quyền quyết định hoặc phân bổ nguồn lực?', 'Có nhóm đối tượng nào anh chị chưa nghĩ đến?']),
    mdQ('D14', 'MD.D5', 114, 'Change & Influence Map (D-05)',
      'Theo anh chị, cách nào có thể giúp tư tưởng của mình đi từ nhận thức đến hành động thực tế?',
      ['Thông qua giáo dục, truyền thông, thiết kế, công nghệ, sản phẩm hay chính sách?', 'Vai trò của anh chị trong quá trình đó là gì?', 'Những tổ chức hoặc cá nhân nào cần tham gia?', 'Điều gì có thể cản trở quá trình lan tỏa?']),
    mdQ('D15', 'MD.D5', 115, 'Change & Influence Map (D-05)',
      'Anh chị muốn tạo ảnh hưởng trong phạm vi nào: một cộng đồng, một ngành nghề, một quốc gia hay rộng hơn?',
      ['Vì sao lựa chọn phạm vi đó?', 'Điều kiện nào phải có để mở rộng?', 'Anh chị muốn ưu tiên chiều sâu hay độ phủ?', 'Có những giới hạn nguồn lực hoặc năng lực nào cần tính đến?']),
    // Nhóm D6 – Vision-to-Action & Reality Check: Khả năng hiện thực hóa tầm nhìn
    mdQ('D16', 'MD.D6', 116, 'Vision-to-Action Gap (D-06)',
      'Hiện tại anh chị đang có những năng lực, kinh nghiệm, dự án hoặc nguồn lực nào có thể đóng góp trực tiếp vào tầm nhìn này?',
      ['Những gì đã thực sự triển khai?', 'Những gì mới chỉ dừng ở ý tưởng?', 'Năng lực nào là lợi thế lõi?', 'Những năng lực nào còn thiếu?']),
    mdQ('D17', 'MD.D6', 117, 'Vision-to-Action Gap (D-06)',
      'Điều gì đang ngăn cản anh chị biến tầm nhìn này thành những kết quả cụ thể?',
      ['Thiếu tri thức, nguồn lực, con người, công nghệ hay khả năng kết nối?', 'Rào cản nào quan trọng nhất?', 'Anh chị đã thử giải quyết chưa?', 'Điều gì cần được ưu tiên?']),
    mdQ('D18', 'MD.D6', 118, 'Vision-to-Action Gap (D-06)',
      'Nếu phải bắt đầu ngay hôm nay với nguồn lực hiện có, anh chị sẽ chọn hành động hoặc dự án cụ thể nào để chứng minh rằng tầm nhìn này có thể bắt đầu trở thành hiện thực?',
      ['Kết quả đầu tiên cần đạt là gì?', 'Cần những ai tham gia?', 'Cần bao nhiêu thời gian và nguồn lực?', 'Bằng chứng nào cho thấy bước thử nghiệm thành công?'])
  ];
}

function getSeedTemplatesV5_() {
  var coreCodes = getSeedQuestionsV32_().map(function (q) { return q.code; });
  var modACodes = getSeedQuestionsModuleA_().map(function (q) { return q.code; });
  var modBCodes = getSeedQuestionsModuleB_().map(function (q) { return q.code; });
  var modCCodes = getSeedQuestionsModuleC_().map(function (q) { return q.code; });
  return [
    {
      template_id: 'v32',
      default_branch: '',
      codes: coreCodes.join('|'),
      description: 'V3.2 Universal Core — Bộ chẩn đoán chuẩn 37 câu gốc (4 phần: Chuẩn bị A/B · Khám phá & Chẩn đoán gộp Buổi 1–2 · Nội dung · Tăng trưởng).',
      stage_titles: V32_STAGE_TITLES
    },
    {
      template_id: 'v32-solo',
      default_branch: '',
      codes: coreCodes.concat(modACodes).join('|'),
      description: 'V3.2 + Module A (Solopreneur) — Dành cho chuyên gia, consultant, coach, người làm nghề độc lập (+8 câu A1–A8).',
      stage_titles: V32_STAGE_TITLES
    },
    {
      template_id: 'v32-sme',
      default_branch: 'A',
      codes: coreCodes.concat(modBCodes).join('|'),
      description: 'V3.2 + Module B (Founder SME) — Dành cho chủ doanh nghiệp vừa và nhỏ (+10 câu B1–B10, cố định nhánh A).',
      stage_titles: V32_STAGE_TITLES
    },
    {
      template_id: 'v32-platform',
      default_branch: 'A',
      codes: coreCodes.concat(modCCodes).join('|'),
      description: 'V3.2 + Module C (Platform Founder) — Dành cho nhà sáng lập sản phẩm/nền tảng/SaaS/cộng đồng (+12 câu C1–C12, cố định nhánh A).',
      stage_titles: V32_STAGE_TITLES
    }
  ];
}

function getSeedConfigV5_() {
  return [
    { key: 'default_template', value: 'v32', note: 'v5: template mặc định khi tạo khách mới' },
    { key: 'ai_paused', value: 'TRUE', note: 'TRUE = tạm ngừng AI, mọi bước do chuyên gia duyệt và thao tác · FALSE = bật lại AI' },
    { key: 'ai_mode', value: 'live', note: 'live = gọi Claude API thật · mock = AI giả lập (chạy thử, không tốn tiền)' },
    { key: 'ai_default_model', value: 'claude-opus-5-5', note: 'Model mặc định cho các bước AI (mỗi bước có thể đổi ở tab Pipelines)' },
    { key: 'ai_monthly_budget_usd', value: '30', note: 'Trần chi phí AI mỗi tháng (USD). Chạm trần thì AI dừng và báo trên màn Hôm nay' },
    { key: 'ai_anonymize', value: 'FALSE', note: 'TRUE = thay tên khách bằng mã khách trước khi gửi cho AI' },
    { key: 'ai_brand_instructions', value: '', note: 'Dán phần Instructions của Custom GPT "Solo Brand VSE" vào đây để AI giữ đúng giọng và phương pháp' },
    { key: 'ai_knowledge_doc_id', value: '', note: 'ID Google Doc tri thức bổ sung (tùy chọn) – nội dung được ghép vào tri thức nền của AI' },
    { key: 'ai_auto_run_brief', value: 'TRUE', note: 'Tự chạy Pre-call Brief ngay khi khách nộp phần Chuẩn bị' },
    { key: 'prework_reminder_hours', value: '48', note: 'Sau bao nhiêu giờ khách chưa nộp phần Chuẩn bị thì nhắc' },
    { key: 'notify_email_on_ai_done', value: 'TRUE', note: 'Gửi email cho chuyên gia khi AI chạy xong báo cáo' },
    { key: 'client_email_report', value: 'TRUE', note: 'Gửi email cho khách (nếu có địa chỉ) khi báo cáo chẩn đoán được duyệt' },
    { key: 'auto_export_doc', value: 'TRUE', note: 'TRUE = khi duyệt G2 tự xuất báo cáo ra Google Docs + PDF (thư mục THCN_AI_Data, chỉ chuyên gia thấy)' },
    { key: 'client_email_attach_pdf', value: 'TRUE', note: 'TRUE = email báo cáo gửi khách có đính kèm bản PDF' },
    // Phase 2 – Cửa vào (form đăng ký, thẩm định, thu phí chẩn đoán)
    { key: 'brand_name', value: 'Đào Thuận', note: 'Tên thương hiệu hiện trên form đăng ký và email gửi khách' },
    { key: 'lead_form_open', value: 'TRUE', note: 'FALSE = tạm đóng form đăng ký (dang-ky.html)' },
    { key: 'price_diagnosis', value: '2900000', note: 'Phí Expert Diagnostic (VNĐ, đã gồm VAT) – hiện trên form và mã QR' },
    { key: 'price_architecture', value: '29800000', note: 'Phí Expert System Architecture (VNĐ, đã gồm VAT) – chỉ hiển thị' },
    { key: 'price_personal', value: '500000000', note: 'Mức đầu tư dự kiến Personal Architecture (VNĐ, Private Advisory) – chỉ hiển thị' },
    { key: 'bank_bin', value: '', note: 'Mã ngân hàng VietQR (VD: 970436 = Vietcombank, 970422 = MB, 970407 = Techcombank). Để trống = không hiện QR' },
    { key: 'bank_account', value: '', note: 'Số tài khoản nhận phí chẩn đoán' },
    { key: 'bank_account_name', value: '', note: 'Tên chủ tài khoản (không dấu, viết hoa)' },
    { key: 'booking_url', value: '', note: 'Link đặt lịch (Google Calendar Appointment Schedule) gửi khách sau khi được duyệt' },
    { key: 'lead_email_enabled', value: 'TRUE', note: 'Gửi email tự động cho người đăng ký (cảm ơn, kết quả thẩm định, hướng dẫn thanh toán)' },
    { key: 'lead_auto_delay_min', value: '10', note: 'Khi AI tự quyết G1: chờ bao nhiêu phút trước khi gửi email cho khách (để kịp hoàn tác)' },
    { key: 'lead_pending_days', value: '7', note: 'Chờ khách bổ sung thông tin tối đa bao nhiêu ngày, quá hạn → Nurture' },
    { key: 'lead_nurture_days', value: '30', note: 'Nurture: hẹn đánh giá lại sau bao nhiêu ngày' }
  ];
}

function getSeedGatePolicyV5_() {
  return [
    { gate: 'G1', title: 'Thẩm định khách (Qualification)', mode: 'AUTO', auto_if: 'score>=6|score<=3 & confidence=HIGH', notify: 'TRUE', undo_hours: '24', note: 'AUTO: AI tự quyết khi điểm ≥6 (Qualified) hoặc ≤3 và tự tin cao; 4–5 điểm hoặc AI chưa chắc → anh chị bấm 1 chạm. ONE_TAP = luôn chờ anh chị' },
    { gate: 'G2', title: 'Duyệt & gửi báo cáo chẩn đoán', mode: 'ONE_TAP', auto_if: 'qa_pass', notify: 'TRUE', undo_hours: '24', note: 'AUTO = AI tự gửi báo cáo khi bước kiểm tra chất lượng đạt' },
    { gate: 'G3', title: 'Duyệt thiết kế giải pháp', mode: 'ONE_TAP', auto_if: '', notify: 'TRUE', undo_hours: '24', note: 'Phase 3' },
    { gate: 'G4', title: 'Báo giá & hợp đồng', mode: 'ONE_TAP', auto_if: '', notify: 'TRUE', undo_hours: '0', note: 'Phase 3 – cần khách ký + tiền về' },
    { gate: 'G6', title: 'Onboarding đủ điều kiện', mode: 'AUTO', auto_if: 'checklist_complete', notify: 'TRUE', undo_hours: '24', note: 'Phase 4' },
    { gate: 'G7', title: 'Nghiệm thu triển khai', mode: 'AUTO', auto_if: 'all_accepted', notify: 'TRUE', undo_hours: '24', note: 'Phase 4' },
    { gate: 'G8', title: 'Đánh giá & đóng dự án', mode: 'AUTO', auto_if: 'review_and_paid', notify: 'TRUE', undo_hours: '24', note: 'Phase 4' },
    { gate: 'G9', title: 'Kết thúc chăm sóc sau', mode: 'AUTO', auto_if: 'last_checkin_done', notify: 'FALSE', undo_hours: '24', note: 'Phase 4' }
  ];
}

// ==================== TRI THỨC NỀN CHO AI (Knowledge Pack, được cache) ====================
function getDefaultAiKnowledge_() {
  return [
    '# VAI TRÒ',
    'Đây là đội phân tích của một hệ thống tư vấn thương hiệu cá nhân (Expert First: chuyên gia, coach, consultant, trainer, người làm nghề độc lập).',
    'Nhiệm vụ: chuyển dữ liệu phỏng vấn thành chẩn đoán chiến lược có bằng chứng theo Interview & Diagnostic System V3.2 (IDS-REL-2026-001, gồm Universal Core + Modules A/B/C/D) và Stage 3 SOP V1.5 (CHG-S3-MODD-01, 14/12/2026).',
    'Câu hỏi gốc của hệ thống không phải "nên đăng nội dung gì" mà là: người này thực sự có năng lực gì, bằng chứng nào chứng minh, thị trường cần gì, năng lực nào thương mại hóa được, khác biệt nào bảo vệ được, mô hình kinh doanh nào phù hợp, hệ thống nội dung nào giúp khách nhận biết – tin tưởng – ra quyết định.',
    '',
    '# NGÔN NGỮ',
    '- Viết tiếng Việt tự nhiên, rõ, không sáo rỗng. Gọi khách hàng là "anh chị" hoặc theo xưng hô được cung cấp (ví dụ "chị Mai"). Tuyệt đối không dùng đại từ "b\u1ea1n".',
    '- Không phóng đại, không hứa kết quả. Không dùng tính từ chung chung (tận tâm, uy tín, chuyên nghiệp...) khi không có bằng chứng đi kèm.',
    '',
    '# HỆ THỐNG MÃ DỮ LIỆU V3.2 (bắt buộc)',
    '[F1] Fact có tài liệu xác nhận (hợp đồng, báo cáo, số liệu hệ thống).',
    '[F2] Fact do người trong cuộc thuật lại cụ thể nhưng chưa có tài liệu độc lập.',
    '[O] Quan sát trực tiếp của nhà tư vấn trong buổi gặp.',
    '[V] Voice of Customer – trích dẫn nguyên văn từ khách hàng/người liên quan.',
    '[A] Assumption – giả định chưa kiểm chứng.',
    '[G] Goal – mục tiêu mong muốn.',
    '[I] Inference – suy luận của nhà tư vấn/AI từ các dữ kiện.',
    '[R] Risk – yếu tố có thể làm chiến lược thất bại.',
    '[U] Unknown – dữ liệu còn thiếu.',
    'Mỗi dữ kiện quan trọng có: nguồn, mức tin cậy (Cao/Trung bình/Thấp), hành động tiếp theo (Giữ nguyên/Cần xác minh/Cần thử nghiệm/Loại khỏi kết luận).',
    'Lời kể của khách về chính mình mặc định là [F2] nếu cụ thể, [A] nếu chung chung; chỉ là [F1] khi có tài liệu/số liệu kiểm tra được.',
    '',
    '# EVIDENCE PINNING',
    'Nhận định chung chung ("tôi rất tận tâm", "khách rất thích tôi") không được ghi nhận như sự thật. Cần: tình huống cụ thể, thời điểm, người liên quan, vấn đề trước đó, việc đã trực tiếp làm, kết quả thay đổi, số liệu/tài liệu/người xác nhận.',
    '',
    '# QUY TẮC CHỐNG DẪN DẮT',
    'Không mặc định rằng: khách đã thất bại; chuyên gia chắc chắn có lợi thế; người mua chắc chắn trả tiền; lead magnet chắc chắn tạo nhu cầu; thị trường chắc chắn có vấn đề. Hỏi mở trước, đào sâu sau.',
    '',
    '# QUY TẮC AI (V3.2 §40)',
    '1. Không tự tạo số liệu, thành tích, lời chứng thực hoặc case study.',
    '2. Không biến suy luận thành sự thật đã xác minh.',
    '3. Mọi nội dung có dữ kiện phải truy xuất được nguồn (evidence_ids hoặc mã câu hỏi).',
    '4. Ghi rõ phần nào là dữ kiện (fact), suy luận (inference), giả thuyết (hypothesis), chưa biết (unknown).',
    '5. Không kết luận tính cách, động cơ hoặc phẩm chất con người từ vài câu trả lời.',
    '6. Kết luận không truy xuất được nguồn phải ghi là giả thuyết hoặc nhận định sơ bộ.',
    '',
    '# MÔ HÌNH CHẤM ĐIỂM (V3.2 §33–38)',
    'Thang 1–5: 1 Chưa có · 2 Yếu (có dấu hiệu, thiếu bằng chứng) · 3 Đạt nền tảng · 4 Tốt (bằng chứng rõ, lặp lại được) · 5 Rất mạnh (kết quả lặp lại, bên ngoài xác nhận, mở rộng được).',
    'Tám chiều và trọng số: capability 15% · evidence 15% · market_demand 15% · differentiation 15% · positioning 10% · business_model 15% · content_distribution 10% · operational_readiness 5%.',
    'Chống điểm giả: không cho 4–5 chỉ dựa trên sự tự tin của khách. Mỗi chiều có mức tin cậy Cao/Trung bình/Thấp; điểm cao + tin cậy thấp = "tiềm năng", không phải "đã xác thực".',
    'Cờ cảnh báo bắt buộc: năng lực mạnh nhưng không có bằng chứng; có người theo dõi nhưng không có khách phù hợp; có nhu cầu nhưng mô hình không có lợi nhuận; Founder là nút thắt vận hành; khác biệt nhưng không có giá trị thực tế; nội dung thu hút sai nhóm khách; có rủi ro pháp lý/đạo đức/bảo mật; dữ liệu không đủ để kết luận.',
    '',
    '# PRIORITY MATRIX (Stage 3 SOP)',
    'Mỗi vấn đề/cơ hội xét: Impact, Urgency, Evidence, Feasibility, Dependency/Risk → xếp P1 (làm ngay), P2 (làm sau khi P1 có kết quả), P3 (theo dõi).',
    '',
    '# TUYÊN BỐ ĐỊNH VỊ CÓ THỂ KIỂM TRA',
    '"Tôi giúp [ICP] giải quyết [vấn đề cụ thể] để đạt [kết quả], thông qua [phương pháp/quan điểm khác biệt được chứng minh]."',
    '',
    '# BÁO CÁO CHẨN ĐOÁN 8 PHẦN',
    '1 Executive Summary (hiện trạng, cơ hội, vấn đề lớn nhất, ưu tiên chiến lược) · 2 Capability & Evidence · 3 Market & ICP · 4 Positioning (POV, Edge, Anti-positioning, Positioning Statement) · 5 Business Model · 6 Content Architecture · 7 Validation & Roadmap (giả thuyết, thử nghiệm, KPI, lộ trình 90 ngày) · 8 Risk & Unknowns.',
    'Báo cáo cuối kèm 3 hướng đi cho khách: Tự triển khai · Tư vấn trọng tâm · Đồng hành (Done-With-You).',
    '',
    '# MODULE GIẢI PHÁP (tham chiếu cho đề xuất bước tiếp theo)',
    'M1 Identity, Expertise & Market Positioning · M2 Offer & Business Architecture · M3 Content & Trust System · M4 Sales & Growth System · M5 AI & Operations System.',
    '',
    '# MODULE D — PERSONAL WORLDVIEW & VISION DISCOVERY (Stage 3 V1.5 & V3.2 §22A)',
    'Module D là nhánh chuyên biệt khai phá thế giới quan, niềm tin, triết lý, tầm nhìn và khả năng hiện thực hóa tầm nhìn. Không thay thế Universal Core và không bắt buộc với mọi khách.',
    'Sáu tín hiệu kích hoạt: (1) có quan điểm riêng về vấn đề lớn trong ngành/xã hội; (2) muốn thay đổi nhận thức, hành vi hoặc tiêu chuẩn phổ biến; (3) muốn tạo ảnh hưởng tới nhiều nhóm đối tượng; (4) muốn kiến tạo trường phái/concept/mô hình/hệ sinh thái mới; (5) muốn kết nối đa lĩnh vực; (6) mục tiêu đóng góp dài hạn/di sản vượt lợi ích cá nhân. Không kích hoạt chỉ vì ngôn ngữ lớn lao.',
    'Thuộc tính mô tả bổ sung (KHÔNG thay thế 9 mã [F1..U]): SELF-REPORTED (khách tự thuật) · ASPIRATION (điều khách mong muốn, không ghi thành kết quả đã đạt) · HYPOTHESIS (giả thuyết tương lai/tác động) · UNKNOWN (chưa đủ dữ liệu xác minh).',
    'Kỹ thuật đào sâu 5 lớp: What · Why · Origin · Challenge · Action, kết hợp truy vấn đối lập. Không biến quan điểm cá nhân thành sự thật khách quan, không gán hệ tư tưởng khách chưa xác nhận.',
    'Bảy đầu ra có điều kiện: D-01 Formation Timeline · D-02 Worldview Map · D-03 Core Beliefs & Philosophy Map · D-04 Future Vision Map · D-05 Change & Influence Map · D-06 Vision-to-Action Gap · D-07 Thought Leadership Hypothesis (chỉ là giả thuyết chờ khách xác nhận). Thiếu dữ liệu ghi [U], không tạo bản đồ giả.',
    'Scoring riêng 6 chiều (1–5, hoặc 0 = [U] thiếu dữ liệu): Experience Depth · Worldview Clarity · Belief Coherence · Vision Clarity · Influence Logic · Execution Connection. TUYỆT ĐỐI không cộng vào điểm tổng 8 chiều V3.2 và không dùng để kết luận tư tưởng đúng hay khả năng tạo ảnh hưởng thực tế.',
    'Bảo mật & đồng thuận: không đưa câu chuyện riêng tư nhạy cảm vào báo cáo nếu không cần thiết hoặc vượt phạm vi đồng ý của khách.'
  ].join('\n');
}

// ==================== SCHEMA JSON CHO TỪNG BƯỚC AI ====================
function v5Obj_(props, required) {
  return { type: 'object', additionalProperties: false, required: required || Object.keys(props), properties: props };
}
function v5Str_() { return { type: 'string' }; }
function v5Arr_(items) { return { type: 'array', items: items }; }
function v5Enum_(vals) { return { type: 'string', enum: vals }; }

var V5_EVIDENCE_CODES = ['F1', 'F2', 'O', 'V', 'A', 'G', 'I', 'R', 'U'];
var V5_MODULE_D_DESCRIPTORS = ['SELF-REPORTED', 'ASPIRATION', 'HYPOTHESIS', 'UNKNOWN'];
var V5_CONFIDENCE = ['Cao', 'Trung bình', 'Thấp'];
var V5_SCORE_DIMENSIONS = [
  { key: 'capability', label: 'Năng lực chuyên môn', weight: 0.15 },
  { key: 'evidence', label: 'Bằng chứng & uy tín', weight: 0.15 },
  { key: 'market_demand', label: 'Nhu cầu thị trường', weight: 0.15 },
  { key: 'differentiation', label: 'Khác biệt', weight: 0.15 },
  { key: 'positioning', label: 'Độ rõ định vị', weight: 0.10 },
  { key: 'business_model', label: 'Khả năng thương mại hóa', weight: 0.15 },
  { key: 'content_distribution', label: 'Nội dung & phân phối', weight: 0.10 },
  { key: 'operational_readiness', label: 'Sẵn sàng vận hành', weight: 0.05 }
];
var V5_MODULE_D_DIMENSIONS = [
  { key: 'experience_depth', code: 'D1', label: 'Chiều sâu trải nghiệm (Experience Depth)' },
  { key: 'worldview_clarity', code: 'D2', label: 'Độ rõ thế giới quan (Worldview Clarity)' },
  { key: 'belief_coherence', code: 'D3', label: 'Tính nhất quán niềm tin (Belief Coherence)' },
  { key: 'vision_clarity', code: 'D4', label: 'Độ rõ tầm nhìn (Vision Clarity)' },
  { key: 'influence_logic', code: 'D5', label: 'Logic tạo ảnh hưởng (Influence Logic)' },
  { key: 'execution_connection', code: 'D6', label: 'Kết nối tầm nhìn – hành động (Execution Connection)' }
];

function v5SectionSchema_() {
  return v5Obj_({
    summary: v5Str_(),
    points: v5Arr_(v5Obj_({
      text: v5Str_(),
      kind: v5Enum_(['fact', 'inference', 'hypothesis', 'unknown']),
      evidence_ids: v5Arr_(v5Str_())
    }))
  });
}

function getV5StepSchemas_() {
  var sec = v5SectionSchema_();
  return {
    brief: v5Obj_({
      summary: v5Str_(),
      opening_note: v5Str_(),
      verify_questions: v5Arr_(v5Obj_({ question: v5Str_(), why: v5Str_() })),
      contradictions: v5Arr_(v5Str_()),
      deep_dive: v5Arr_(v5Obj_({ topic: v5Str_(), why: v5Str_(), probe: v5Str_() })),
      evidence_gaps: v5Arr_(v5Str_()),
      module_d_assessment: v5Obj_({
        status: v5Enum_(['unreviewed', 'signal', 'recommended', 'not_needed']),
        signals: v5Arr_(v5Str_()),
        rationale: v5Str_()
      })
    }),
    qualify: v5Obj_({
      summary: v5Str_(),
      main_need: v5Str_(),
      scores: v5Obj_({
        problem_fit: v5Obj_({ score: { type: 'integer' }, reason: v5Str_() }),
        significance: v5Obj_({ score: { type: 'integer' }, reason: v5Str_() }),
        readiness: v5Obj_({ score: { type: 'integer' }, reason: v5Str_() }),
        feasibility: v5Obj_({ score: { type: 'integer' }, reason: v5Str_() })
      }),
      suggested_outcome: v5Enum_(['QUALIFIED', 'NURTURE', 'DISQUALIFIED', 'PENDING_INFO']),
      confidence: v5Enum_(['HIGH', 'MEDIUM', 'LOW']),
      missing_questions: v5Arr_(v5Str_()),
      contradictions: v5Arr_(v5Str_())
    }),
    evidence: v5Obj_({
      items: v5Arr_(v5Obj_({
        claim: v5Str_(),
        code: v5Enum_(V5_EVIDENCE_CODES),
        descriptor: v5Enum_([''].concat(V5_MODULE_D_DESCRIPTORS)),
        source: v5Str_(),
        source_ref: v5Str_(),
        confidence: v5Enum_(V5_CONFIDENCE),
        missing: v5Str_(),
        next_action: v5Enum_(['Giữ nguyên', 'Cần xác minh', 'Cần thử nghiệm', 'Loại khỏi kết luận'])
      }))
    }),
    cases: v5Obj_({
      cases: v5Arr_(v5Obj_({
        title: v5Str_(), context: v5Str_(), problem: v5Str_(), actions: v5Str_(),
        result: v5Str_(), measurable: { type: 'boolean' }, evidence_note: v5Str_(), missing: v5Str_()
      }))
    }),
    synthesis: v5Obj_({
      capability_profile: sec, evidence_summary: sec, motivation_boundary: sec, icp: sec,
      customer_problems: sec, alternatives: sec, differentiation: sec, positioning: sec,
      business_model: sec, content_architecture: sec, validation_plan: sec, unknown_risk: sec,
      positioning_statements: v5Arr_(v5Str_())
    }),
    scoring: v5Obj_({
      dimensions: v5Arr_(v5Obj_({
        key: v5Enum_(V5_SCORE_DIMENSIONS.map(function (d) { return d.key; })),
        score: { type: 'integer', enum: [1, 2, 3, 4, 5] },
        confidence: v5Enum_(V5_CONFIDENCE),
        rationale: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      })),
      flags: v5Arr_(v5Obj_({ flag: v5Str_(), detail: v5Str_() })),
      priorities: v5Arr_(v5Obj_({
        item: v5Str_(), priority: v5Enum_(['P1', 'P2', 'P3']), impact: v5Str_(), urgency: v5Str_(),
        evidence: v5Str_(), feasibility: v5Str_(), dependency_risk: v5Str_()
      })),
      recommended_modules: v5Arr_(v5Obj_({ module: v5Enum_(['M1', 'M2', 'M3', 'M4', 'M5']), why: v5Str_() }))
    }),
    module_d: v5Obj_({
      activation_rationale: v5Str_(),
      d01_formation_timeline: v5Arr_(v5Obj_({
        event: v5Str_(), context: v5Str_(), before_view: v5Str_(), after_view: v5Str_(),
        action_impact: v5Str_(), source_confidence: v5Str_(), evidence_ids: v5Arr_(v5Str_())
      })),
      d02_worldview_map: v5Arr_(v5Obj_({
        dimension: v5Enum_(['Human', 'Society', 'Nature', 'Culture', 'Technology', 'Economy', 'Future']),
        perspective: v5Str_(), evidence_ids: v5Arr_(v5Str_())
      })),
      d03_core_beliefs: v5Arr_(v5Obj_({
        belief: v5Str_(), origin: v5Str_(), supporting_evidence: v5Str_(),
        counterpoint: v5Str_(), implication: v5Str_(), confidence: v5Enum_(V5_CONFIDENCE),
        evidence_ids: v5Arr_(v5Str_())
      })),
      d04_future_vision: v5Obj_({
        current_reality: v5Str_(), desired_future: v5Str_(), key_changes: v5Str_(),
        beneficiaries: v5Str_(), time_horizon: v5Str_(), desired_impact: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      }),
      d05_change_influence: v5Obj_({
        target_issue: v5Str_(), target_audiences: v5Str_(), decision_makers: v5Str_(),
        influence_mechanism: v5Str_(), stakeholders: v5Str_(), barriers_conflicts: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      }),
      d06_vision_to_action_gap: v5Obj_({
        current_capabilities: v5Str_(), existing_projects: v5Str_(), current_resources: v5Str_(),
        missing_capabilities: v5Str_(), needed_partnerships: v5Str_(), first_experiment: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      }),
      d07_thought_leadership_hypothesis: v5Obj_({
        central_idea: v5Str_(), core_problem: v5Str_(), distinctive_perspective: v5Str_(),
        future_narrative: v5Str_(), contribution: v5Str_(), confirmation_status: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      }),
      unknown_contradictions: v5Arr_(v5Str_()),
      module_d_scoring: v5Arr_(v5Obj_({
        key: v5Enum_(V5_MODULE_D_DIMENSIONS.map(function (d) { return d.key; })),
        score: { type: 'integer', enum: [0, 1, 2, 3, 4, 5] },
        confidence: v5Enum_(V5_CONFIDENCE),
        rationale: v5Str_(),
        evidence_ids: v5Arr_(v5Str_())
      })),
      section_markdown: v5Str_()
    }),
    report: v5Obj_({
      title: v5Str_(),
      parts: v5Arr_(v5Obj_({ no: { type: 'integer' }, title: v5Str_(), body_markdown: v5Str_() })),
      options_note: v5Str_()
    }),
    qa: v5Obj_({
      pass: { type: 'boolean' },
      issues: v5Arr_(v5Obj_({
        severity: v5Enum_(['high', 'medium', 'low']), part_no: { type: 'integer' }, issue: v5Str_(), fix: v5Str_()
      }))
    }),
    tag: v5Obj_({
      items: v5Arr_(v5Obj_({
        note_index: { type: 'integer' }, code: v5Enum_(V5_EVIDENCE_CODES),
        descriptor: v5Enum_([''].concat(V5_MODULE_D_DESCRIPTORS)),
        confidence: v5Enum_(V5_CONFIDENCE), needs_pinning: { type: 'boolean' }, pinning_question: v5Str_()
      }))
    })
  };
}

function getSeedPipelinesV5_() {
  var sc = getV5StepSchemas_();
  var M = 'claude-opus-5-5';
  function row(pid, no, key, title, deps, effort, maxTok, transport, kind, prompt) {
    return {
      pipeline_id: pid, step_no: no, step_key: key, title: title, depends_on: deps,
      model: M, effort: effort, max_tokens: maxTok, transport: transport, output_kind: kind,
      prompt: prompt, schema: JSON.stringify(sc[key]), active: true
    };
  }
  return [
    row('S3_BRIEF', 1, 'brief', 'Pre-call Brief (kiểm tra trước Buổi 1)', '', 'high', 16000, 'batch', 'artifact:brief',
      'Đọc dữ liệu Pre-work và mọi câu trả lời hiện có của khách. Lập Pre-call Brief cho nhà tư vấn trước Buổi 1:\n' +
      '- summary: 5–8 dòng về người này (chỉ dựa trên dữ liệu, ghi rõ chỗ là suy luận).\n' +
      '- opening_note: 2–3 câu gợi ý cách mở đầu buổi gặp tạo cảm giác an toàn, cá nhân hóa theo dữ liệu.\n' +
      '- verify_questions: các tuyên bố cần khách xác nhận/đưa bằng chứng (kèm lý do).\n' +
      '- contradictions: điểm mâu thuẫn hoặc chưa khớp giữa các câu trả lời.\n' +
      '- deep_dive: 3–6 chủ đề nên đào sâu trong Buổi 1 (câu 5–15), mỗi chủ đề có một câu hỏi mở không dẫn dắt.\n' +
      '- evidence_gaps: bằng chứng còn thiếu nên xin khách chuẩn bị.\n' +
      '- module_d_assessment: đánh giá tín hiệu Module D (Thế giới quan & tầm nhìn) theo Stage 3 V1.5. Dùng status = unreviewed (chưa đủ dữ liệu), signal (có tín hiệu cần làm rõ), recommended (đề xuất kích hoạt kèm tín hiệu cụ thể), hoặc not_needed. Không suy luận thế giới quan từ dữ liệu công khai đơn lẻ và không đề xuất kích hoạt chỉ vì ngôn ngữ lớn lao.'),
    row('S3_DIAGNOSIS', 1, 'evidence', 'Lập Evidence Log (gắn 9 mã)', '', 'high', 16000, 'batch', 'evidence',
      'Từ toàn bộ câu trả lời và ghi chú buổi gặp, trích ra các tuyên bố quan trọng và gắn mã V3.2.\n' +
      'Mỗi item: claim (một câu, giữ nguyên ý khách), code, descriptor (nếu là phát biểu thuộc thế giới quan/tầm nhìn thì gắn SELF-REPORTED / ASPIRATION / HYPOTHESIS / UNKNOWN; ngược lại để rỗng ""), source (Client / Khách hàng của client / Tài liệu / Quan sát), source_ref (mã câu hỏi hoặc ghi chú, ví dụ "Q07", "D1" hoặc "Ghi chú Buổi 1"), confidence, missing (cần gì để nâng độ tin cậy), next_action.\n' +
      'Bao phủ: năng lực, case/kết quả, lời khách nói (V), mục tiêu (G), giả định về thị trường (A), rủi ro (R), chỗ chưa biết (U) và dữ kiện Module D nếu có. Tối đa 45 item, ưu tiên điều quan trọng cho chiến lược.'),
    row('S3_DIAGNOSIS', 2, 'cases', 'Trích Case Study', '', 'medium', 12000, 'batch', 'json',
      'Trích các case study khách đã kể theo cấu trúc Bối cảnh – Vấn đề – Hành động – Kết quả. measurable = true chỉ khi kết quả có số liệu hoặc mốc kiểm tra được. evidence_note: bằng chứng hiện có; missing: còn thiếu gì. Không tự thêm chi tiết không có trong dữ liệu.'),
    row('S3_DIAGNOSIS', 3, 'synthesis', 'Strategic Synthesis (12 đầu ra)', 'evidence|cases', 'high', 24000, 'batch', 'json',
      'Dựa trên Evidence Log (dùng đúng evidence_id E-xxx đã cấp) và case study, lập 12 đầu ra Strategic Diagnosis (V3.2 §31): capability_profile, evidence_summary (Evidence Map), motivation_boundary, icp (bối cảnh, vai trò, nhu cầu, vấn đề cấp bách, hệ quả, giải pháp thay thế, quyền quyết định, khả năng chi trả, kênh, bằng chứng nhu cầu), customer_problems, alternatives (tự làm, thuê nội bộ, chuyên gia khác, công cụ, không làm gì), differentiation, positioning (POV, Edge, Anti-positioning), business_model, content_architecture, validation_plan (giả thuyết – thử nghiệm – chỉ số – ngưỡng – thời hạn), unknown_risk.\n' +
      'Mỗi point ghi kind và evidence_ids. Kết luận không có evidence_ids phải để kind = hypothesis hoặc unknown.\n' +
      'positioning_statements: 2–3 phiên bản tuyên bố định vị có thể kiểm tra.'),
    row('S3_DIAGNOSIS', 4, 'scoring', 'Chấm 8 chiều + Priority Matrix', 'evidence|synthesis', 'high', 12000, 'batch', 'json',
      'Chấm đủ 8 chiều (mỗi chiều đúng một lần) theo thang 1–5, kèm confidence, rationale ngắn và evidence_ids. Tuân thủ nguyên tắc chống điểm giả. Liệt kê mọi cờ cảnh báo bắt buộc đang xuất hiện (flags). Lập Priority Matrix 4–8 mục (P1/P2/P3). recommended_modules: module M1–M5 phù hợp nhất cho bước tiếp theo, kèm lý do (đây là đề xuất, người duyệt quyết định).'),
    row('S3_DIAGNOSIS', 5, 'module_d', 'Module D – Thế giới quan & tầm nhìn (D-01..D-07 + 6 chiều)', 'evidence', 'high', 20000, 'batch', 'json',
      'Thực hiện phân tích chuyên biệt Module D – Personal Worldview & Vision Discovery (Stage 3 SOP V1.5 & V3.2 §22A) dựa trên Evidence Log và ghi chú/câu trả lời D1–D18:\n' +
      '- Lập 7 đầu ra có điều kiện: d01_formation_timeline, d02_worldview_map (chỉ ghi các chiều có dữ liệu trong 7 chiều Human/Society/Nature/Culture/Technology/Economy/Future), d03_core_beliefs (có góc nhìn đối lập counterpoint), d04_future_vision, d05_change_influence, d06_vision_to_action_gap, d07_thought_leadership_hypothesis (ghi rõ là giả thuyết chờ khách xác nhận).\n' +
      '- Phần thiếu dữ liệu ghi [U], tuyệt đối không bịa hoặc tạo đầu ra giả.\n' +
      '- module_d_scoring: chấm đủ 6 chiều (experience_depth, worldview_clarity, belief_coherence, vision_clarity, influence_logic, execution_connection) theo thang 1–5, dùng 0 nếu thiếu dữ liệu ([U]). KHÔNG cộng vào điểm 8 chiều V3.2.\n' +
      '- section_markdown: viết tiểu mục "Worldview & Vision Synthesis" mạch lạc, phân biệt trải nghiệm tự thuật, dữ kiện kiểm chứng, khát vọng và giả thuyết; giữ kín câu chuyện riêng tư nhạy cảm không cần thiết.'),
    row('S3_DIAGNOSIS', 6, 'report', 'Viết Báo cáo chẩn đoán 8 phần', 'synthesis|scoring|module_d', 'high', 32000, 'batch', 'artifact:report',
      'Viết Báo cáo chẩn đoán gửi khách, đúng 8 phần (no 1..8) theo cấu trúc chuẩn. Giọng: chuyên gia tư vấn nói chuyện trực tiếp với khách, ấm áp nhưng thẳng thắn, gọi khách theo xưng hô được cung cấp.\n' +
      '- body_markdown dùng Markdown đơn giản (## tiêu đề phụ, gạch đầu dòng, **in đậm**, bảng nếu cần). Không chèn mã nội bộ của câu hỏi.\n' +
      '- Khi nêu dữ kiện quan trọng, ghi mã bằng chứng trong ngoặc vuông, ví dụ [E-003]. Phân biệt rõ điều đã có bằng chứng và điều là giả thuyết cần kiểm chứng.\n' +
      '- Phần 7 có lộ trình 90 ngày theo P1/P2/P3. Phần 8 liệt kê rủi ro, dữ liệu thiếu, quyết định chưa thể đưa ra.\n' +
      '- Nếu có kết quả bước module_d trong đầu vào: giữ nguyên 8 phần chính; phần Worldview & Vision Synthesis và bảng điểm riêng Module D được hệ thống ghép tiếp sau (không gộp điểm Module D vào 8 chiều).\n' +
      '- options_note: đoạn ngắn giới thiệu 3 hướng đi (Tự triển khai · Tư vấn trọng tâm · Đồng hành) phù hợp với khách này.\n' +
      'Nếu có danh sách lỗi QA từ lần trước, sửa hết các lỗi đó.'),
    row('S3_DIAGNOSIS', 7, 'qa', 'Kiểm tra chất lượng báo cáo', 'report|evidence', 'medium', 8000, 'batch', 'qa',
      'Kiểm tra Báo cáo chẩn đoán so với Evidence Log và dữ liệu gốc. Tìm: số liệu/thành tích/lời chứng thực không có trong dữ liệu (bịa), suy luận trình bày như sự thật, mã bằng chứng sai, thiếu phần trong 8 phần, lời hứa quá mức, xưng hô sai, nội dung vượt vùng cấm riêng tư của khách. Nếu có Module D: kiểm tra đã phân biệt trải nghiệm tự thuật/dữ kiện/khát vọng/giả thuyết, Thought Leadership Hypothesis ghi là giả thuyết, không cộng điểm Module D vào 8 chiều, và không đưa chi tiết riêng tư không cần thiết. severity high = phải sửa trước khi gửi khách. pass = true khi không còn lỗi high.'),
    (function () {
      var r = row('LEAD_QUALIFY', 1, 'qualify', 'Thẩm định lead (4 tiêu chí × 0–2)', '', 'medium', 6000, 'direct', 'lead',
        'Đọc form đăng ký của một người quan tâm dịch vụ (Stage 1–2 COS). Chấm 4 tiêu chí, mỗi tiêu chí 0–2 kèm căn cứ trích từ câu trả lời:\n' +
        '- problem_fit: vấn đề có nằm trong phạm vi xây dựng thương hiệu cá nhân / hệ thống kinh doanh chuyên gia? (0 ngoài phạm vi · 1 liên quan nhưng chưa rõ · 2 rõ và phù hợp)\n' +
        '- significance: vấn đề có ảnh hưởng đáng kể và người này nhận thức hệ quả? (0 nhỏ · 1 có nhưng chưa rõ mức độ · 2 đáng kể)\n' +
        '- readiness: có mục tiêu rõ và sẵn sàng bắt đầu? (0 chưa có ý định · 1 quan tâm nhưng thời điểm chưa rõ · 2 rõ và sẵn sàng)\n' +
        '- feasibility: có quyền quyết định, nguồn lực, điều kiện hợp tác? (0 thiếu điều kiện thiết yếu · 1 có một phần · 2 phù hợp)\n' +
        'Nguyên tắc Expert First: không hạ điểm chỉ vì người này không phải chuyên gia/coach/consultant. Không suy đoán điều không có trong dữ liệu; thiếu dữ liệu thì chấm thấp và ghi rõ.\n' +
        'summary: đúng 3 dòng trung tính về người này và nhu cầu. main_need: một câu.\n' +
        'suggested_outcome: QUALIFIED (tổng 6–8, không có khoảng trống nghiêm trọng) · NURTURE (có tiềm năng nhưng chưa đúng thời điểm) · DISQUALIFIED (nhu cầu ngoài phạm vi) · PENDING_INFO (thiếu dữ liệu trọng yếu nên chưa thể kết luận).\n' +
        'confidence: HIGH chỉ khi dữ liệu đủ rõ để người khác chấm ra cùng kết quả.\n' +
        'missing_questions: 1–3 câu hỏi mở, lịch sự (xưng anh chị) để hỏi thêm nếu cần; để trống nếu đủ dữ liệu. contradictions: chỗ mâu thuẫn nếu có.');
      r.model = 'claude-sonnet-5-5';
      return r;
    })(),
    row('LIVE_TAG', 1, 'tag', 'Gắn mã ghi chú buổi gặp', '', 'low', 4000, 'direct', 'tag',
      'Gắn mã V3.2 cho từng ghi chú được đánh số (note_index). Nếu ghi chú thuộc nội dung thế giới quan/tầm nhìn (Module D), gắn thêm descriptor (SELF-REPORTED / ASPIRATION / HYPOTHESIS / UNKNOWN), ngược lại để rỗng "". needs_pinning = true khi ghi chú là nhận định chung chung cần Evidence Pinning; khi đó pinning_question là câu hỏi tiếp theo nên hỏi ngay (mở, không dẫn dắt).')
  ];
}
