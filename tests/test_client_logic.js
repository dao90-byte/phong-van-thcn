/**
 * test_client_logic.js
 * Kiểm thử đơn vị cho docs/logic.js bằng JavaScriptCore (jsc).
 * Lệnh chạy: /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/test_client_logic.js
 */

load('docs/logic.js');
var Logic = THCNLogic;

var passed = 0;
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print('❌ FAIL: ' + msg);
  } else {
    passed++;
    print('✅ PASS: ' + msg);
  }
}

// 1. Detect Zalo / Messenger In-App Browser
assert(Logic.detectInAppBrowser('Mozilla/5.0 (iPhone) Zalo/24.10.01').isInApp === true &&
  Logic.detectInAppBrowser('Mozilla/5.0 (iPhone) Zalo/24.10.01').appName === 'Zalo',
  'Phát hiện chính xác Zalo In-App Browser');
assert(Logic.detectInAppBrowser('Mozilla/5.0 FBAN/MessengerForiOS').appName === 'Facebook / Messenger',
  'Phát hiện chính xác Facebook / Messenger WebView');
assert(Logic.detectInAppBrowser('Mozilla/5.0 (Macintosh) Chrome/130.0.0.0 Safari/537.36').isInApp === false,
  'Không báo nhầm trên Chrome thường');

// 2. Token Extraction (#k= priority + #demo + ?k= fallback)
var t1 = Logic.extractTokenFromLocation('#k=AbCdEf123456789012345678', '');
assert(t1.token === 'AbCdEf123456789012345678' && !t1.isDemo && !t1.fromQuery, 'Đọc token chuẩn từ #k=');
var t2 = Logic.extractTokenFromLocation('#demo', '');
assert(t2.isDemo === true, 'Nhận diện chế độ #demo');
var t3 = Logic.extractTokenFromLocation('', '?k=LegacyToken12345');
assert(t3.token === 'LegacyToken12345' && t3.fromQuery === true, 'Hỗ trợ fallback nếu mở link ?k= cũ');

// 2b. Root URL auto-routing to Command Center (admin.html)
assert(Logic.shouldRedirectToAdmin('', '', '') === true,
  'Mở thẳng trang chủ (không có token) -> chuyển ngay sang Trung tâm Điều khiển');
assert(Logic.shouldRedirectToAdmin('#k=AbCdEf123456789012345678', '', '') === false,
  'Khách mở link #k=... -> ở lại trang phỏng vấn, không chuyển sang admin');
assert(Logic.shouldRedirectToAdmin('', '?k=LegacyToken12345', '') === false,
  'Khách mở link ?k=... -> ở lại trang phỏng vấn, không chuyển sang admin');
assert(Logic.shouldRedirectToAdmin('', '', 'SavedSessionToken12345') === false,
  'Khách bấm F5 tải lại khi đã có sessionStorage token -> giữ nguyên phiên phỏng vấn');

// 3. Evidence Pinning False-Positive Prevention Tests (các case chốt trong bản v2!)
var vagueWords = ['rất tận tâm', 'khách rất thích', 'chuyên nghiệp', 'uy tín', 'chất lượng cao'];

// Case 1.4.1: Dán 2 link (min_words: 0, check_vague: false) -> KHÔNG báo ngắn
var r141 = Logic.evaluateEvidence({ min_words: 0, check_vague: false }, 'https://fb.com/a\nhttps://linkedin.com/in/a', vagueWords);
assert(r141.needsPrompt === false && r141.flags.length === 0,
  '1.4.1 (dán 2 link) KHÔNG báo lỗi ngan');

// Case 1.1.5: Quỹ thời gian 13 từ (min_words: 8, check_vague: false) -> KHÔNG báo ngắn
var r115 = Logic.evaluateEvidence({ min_words: 8, check_vague: false }, '4 giờ/tuần vào sáng thứ 7, làm một mình có 1 trợ lý', vagueWords);
assert(r115.needsPrompt === false,
  '1.1.5 (13 từ rõ ràng) KHÔNG báo lỗi ngan');

// Case 1.2.2: Tin nhắn khách khen có từ "rất tận tâm" (check_vague: false) -> KHÔNG báo mơ hồ
var r122 = Logic.evaluateEvidence({ min_words: 15, check_vague: false },
  'Khách nhắn: Em làm việc rất tận tâm và chuyên nghiệp, lần nào anh gặp sự cố cũng gọi em đầu tiên để nhờ xử lý', vagueWords);
assert(r122.needsPrompt === false,
  '1.2.2 (trích tin nhắn có "rất tận tâm") KHÔNG báo mơ hồ oan');

// Case 2.2.2: Định vị loại trừ có từ phủ định "chuyên nghiệp" (check_vague: false) -> KHÔNG báo mơ hồ
var r222 = Logic.evaluateEvidence({ min_words: 15, check_vague: false },
  'Tôi tuyệt đối không muốn bị gắn mác kiểu chuyên gia hô khẩu hiệu thiếu chuyên nghiệp và hay lùa gà trên mạng xã hội', vagueWords);
assert(r222.needsPrompt === false,
  '2.2.2 (câu phủ định chứa "chuyên nghiệp") KHÔNG báo mơ hồ oan');

// Case 1.3.1: Nói chung chung không có số liệu (min_words: 15, check_vague: true) -> BÁO ĐÚNG ngan + mo_ho
var r131Bad = Logic.evaluateEvidence({ min_words: 15, check_vague: true }, 'Tôi làm việc rất tận tâm nên khách rất thích', vagueWords);
assert(r131Bad.needsPrompt === true &&
  r131Bad.flags.indexOf('ngan') !== -1 &&
  r131Bad.flags.indexOf('mo_ho') !== -1 &&
  r131Bad.matchedVague.length === 2,
  '1.3.1 chung chung, không số liệu -> bắt đúng cờ ngan + mo_ho và lưu đủ 2 cụm từ matchedVague');

assert(Logic.buildFollowUpQuestion(r131Bad).indexOf('“' + r131Bad.matchedVague[0] + '”') !== -1,
  'hỏi thêm: nhắc lại đúng cụm từ chung chung khách vừa nói');
assert(Logic.buildFollowUpQuestion({ matchedVague: [] }).indexOf('“') === -1,
  'hỏi thêm: câu ngắn thì hỏi rõ thêm, không trích dẫn gì');

// Case 1.3.1: Có từ "rất tận tâm" NHƯNG đã kèm số liệu cứng "40%" và đủ dài -> ngoại lệ số liệu hoạt động!
var r131Num = Logic.evaluateEvidence({ min_words: 15, check_vague: true },
  'Nhờ quy trình chăm sóc rất tận tâm nên phòng khám tăng 40% doanh thu trong 6 tháng qua và giữ chân được 120 khách cũ', vagueWords);
assert(r131Num.needsPrompt === false,
  '1.3.1 có cụm từ mơ hồ nhưng đã kèm con số định lượng (40%, 6 tháng, 120 khách) -> không làm phiền khách');

// Case 1.3.1: Có từ "uy tín" NHƯNG có dấu ngoặc kép trích dẫn nguyên văn -> ngoại lệ trích dẫn hoạt động!
var r131Quote = Logic.evaluateEvidence({ min_words: 15, check_vague: true },
  'Giám đốc công ty đối tác từng nhận xét công khai: "Đây là đơn vị uy tín nhất chúng tôi từng hợp tác trong ngành này"', vagueWords);
assert(r131Quote.needsPrompt === false,
  '1.3.1 có dấu ngoặc kép trích dẫn nguyên văn -> không báo mơ hồ oan');

// 4. Progress & Active Stage
assert(Logic.determineActiveStage([1, 2], [1]) === 2, 'Ưu tiên giai đoạn cao nhất đang mở và chưa khóa (GĐ2)');
assert(Logic.determineActiveStage([1], [1]) === 1, 'Nếu tất cả giai đoạn đều khóa vẫn trả về giai đoạn cao nhất');

var prog = Logic.computeStageProgress(
  [{ code: '1.1.2', stage: 1 }, { code: '1.1.3', stage: 1 }, { code: '2.1.1', stage: 2 }],
  { '1.1.2': { answer: 'ok' }, '1.1.3': { answer: '', flags: ['lam_sau'] } },
  1
);
assert(prog.total === 2 && prog.answered === 1 && prog.skipped === 1 && prog.percent === 50,
  'Tính tiến độ chính xác theo từng giai đoạn (1/2 = 50%, 1 làm sau)');

// 5. Offline Queue Dedup
var q = [];
q = Logic.enqueuePendingSave(q, { code: '1.1.2', round: 'R1', answer: 'v1' });
q = Logic.enqueuePendingSave(q, { code: '1.1.2', round: 'R1', answer: 'v2' });
q = Logic.enqueuePendingSave(q, { code: '1.1.3', round: 'R1', answer: 'a' });
assert(q.length === 2 && q[1].answer === 'a' && q[0].answer === 'v2',
  'Hàng đợi offline khử trùng theo (code, round), giữ bản mới nhất');
q = Logic.dequeuePendingSave(q, '1.1.2', 'R1');
assert(q.length === 1 && q[0].code === '1.1.3', 'dequeuePendingSave xóa đúng mục đã đồng bộ');

// 6. Smart Navigation from Review screen
var navQs = [
  { code: '1.1.2', stage: 1, locked: false },
  { code: '1.1.3', stage: 1, locked: false },
  { code: '1.1.4', stage: 1, locked: false },
  { code: '1.1.5', stage: 1, locked: false }
];
var navResp = {
  '1.1.2': { answer: 'đã trả lời' },
  '1.1.4': { answer: 'đã trả lời' }
};
// Mở câu chưa làm 1.1.3 (idx 1) từ màn Xem lại -> nhảy thẳng sang câu chưa làm kế tiếp 1.1.5 (idx 3), bỏ qua 1.1.4 đã làm!
var tNextUnans = Logic.findNextNavigationTarget({
  questions: navQs,
  responses: navResp,
  currentIndex: 1,
  activeStage: 1,
  returnToReviewMode: true,
  openedUnansweredFromReview: true
});
assert(tNextUnans.type === 'question' && tNextUnans.index === 3,
  'Từ màn Xem lại: xong câu chưa trả lời 1.1.3 -> nhảy thẳng sang câu chưa trả lời kế tiếp 1.1.5 (bỏ qua 1.1.4 đã làm)');

// Sau khi làm xong cả 1.1.3 và 1.1.5 -> không còn câu chưa làm nào -> quay thẳng về Review!
navResp['1.1.3'] = { answer: 'vừa điền' };
navResp['1.1.5'] = { answer: 'vừa điền' };
var tBackReview = Logic.findNextNavigationTarget({
  questions: navQs,
  responses: navResp,
  currentIndex: 3,
  activeStage: 1,
  returnToReviewMode: true,
  openedUnansweredFromReview: true
});
assert(tBackReview.type === 'review',
  'Từ màn Xem lại: xong câu chưa trả lời cuối cùng -> quay thẳng về màn Xem lại');

// Nếu mở câu ĐÃ trả lời (1.1.2) từ màn Xem lại để sửa trong khi 1.1.5 vẫn trống -> quay thẳng về Review!
delete navResp['1.1.5'];
var tEditAnswered = Logic.findNextNavigationTarget({
  questions: navQs,
  responses: navResp,
  currentIndex: 0,
  activeStage: 1,
  returnToReviewMode: true,
  openedUnansweredFromReview: false
});
assert(tEditAnswered.type === 'review',
  'Từ màn Xem lại: sửa câu đã trả lời 1.1.2 -> quay thẳng về màn Xem lại');

// ==================== v4.2: Bằng chứng cứng, xưng hô, ẩn mã câu, tiến độ trước khi chọn nhánh ====================
var caseQ = { min_words: 40, check_vague: true };
var richShort = 'Ca khó nhất: khách 52 tuổi mất 6 răng, sợ đau, 3 lần hủy hẹn. Tôi làm từng bước 4 tháng, giờ chị giới thiệu thêm 7 khách.';
assert(!Logic.evaluateEvidence(caseQ, richShort, []).needsPrompt,
  'v4.2: Câu có số liệu cụ thể và đạt >= 60% số từ tối thiểu không bị nhắc "khá ngắn" (hết báo động giả)');
assert(Logic.evaluateEvidence(caseQ, 'Có 3 khách.', []).needsPrompt,
  'v4.2: Câu quá ngắn dù có số vẫn được nhắc bổ sung bằng chứng');
assert(Logic.personalize('Anh chị hãy kể... của anh chị', 'chị') === 'Chị hãy kể... của chị' &&
  Logic.personalize('Anh chị', '') === 'Anh chị',
  'v4.2: personalize thay đúng xưng hô, không chọn thì giữ anh chị');
assert(Logic.stripQuestionCodes('Nhóm khách hàng anh chị đã chọn ở câu 2.1.1:') === 'Nhóm khách hàng anh chị đã chọn ở trên:' &&
  Logic.stripQuestionCodes('Các câu 2.1.2, 2.1.3 tiếp theo sẽ xoay quanh nhóm này.') === 'Các câu tiếp theo sẽ xoay quanh nhóm này.' &&
  Logic.stripQuestionCodes('Nhóm khách hàng anh chị nêu ở 2.1.1 thường') === 'Nhóm khách hàng anh chị nêu ở trên thường',
  'v4.2: stripQuestionCodes ẩn mã câu nội bộ khỏi văn bản hiển thị cho khách');
assert(Logic.estimateStageTotal(5, true, false, 3) === 8 && Logic.estimateStageTotal(8, true, true, 3) === 8,
  'v4.2: estimateStageTotal tính trước số câu nhánh A/B để thanh tiến độ không nhảy lùi');
assert(Logic.formatVoiceSegment('đầu tiên tôi xây dựng kênh LinkedIn', '') === 'Đầu tiên tôi xây dựng kênh LinkedIn.',
  'voice: tự viết hoa chữ cái đầu tiếng Việt (đ -> Đ) và tự thêm dấu chấm cuối câu');
assert(Logic.formatVoiceSegment('sau đó mở rộng sang YouTube', 'Đầu tiên tôi xây dựng kênh LinkedIn.') === 'Sau đó mở rộng sang YouTube.',
  'voice: câu kế tiếp sau dấu chấm tự viết hoa và kết thúc bằng dấu chấm');
assert(Logic.formatVoiceSegment('tôi có nên mở rộng không?', 'Câu trước.') === 'Tôi có nên mở rộng không?',
  'voice: không thêm dấu chấm trùng nếu câu đã có dấu hỏi/chấm than/chấm');
var sampleMerged = [
  { code: 'Q05', group: 'B1.N1' }, { code: 'Q07', group: 'B1.N2' },
  { code: 'Q10', group: 'B1.N3' }, { code: 'Q15', group: 'B1.N4' },
  { code: 'Q16A', group: 'B2.N1' }, { code: 'Q19', group: 'B2.N2' },
  { code: 'Q23A', group: 'B2.N4' }
];
var chs = Logic.groupQuestionsIntoChapters(sampleMerged);
assert(chs.length === 4 && chs[0].questions.length === 2 && chs[3].questions[0].code === 'Q23A',
  'chapters: chia giai đoạn gộp Buổi 1+2 thành 4 phần nhỏ nhẹ nhàng cho khách');

var withContent = Logic.groupQuestionsIntoChapters(sampleMerged.concat([{ code: 'Q26', group: 'B3.N1' }, { code: 'Q31', group: 'B3.N3' }]));
assert(withContent.length === 5 && withContent[4].id === 'c5' && withContent[4].questions.length === 2, 'chapters: phần Nội dung là chặng cuối của bài online');
var ses24 = { client: { stages_locked: [] }, edit_until: { 2: '2026-12-18T08:00:00.000Z' }, questions: [{ stage: 2 }, { stage: 4 }] };
Logic.closeExpiredStages(ses24, Date.parse('2026-12-18T07:59:00.000Z'));
assert(!ses24.client.stages_locked.length && !ses24.questions[0].locked, 'Chưa hết 24 giờ: bài vẫn mở');
Logic.closeExpiredStages(ses24, Date.parse('2026-12-18T08:00:01.000Z'));
assert(ses24.client.stages_locked.join() === '2' && ses24.questions[0].locked && !ses24.questions[1].locked, 'Hết 24 giờ: chỉ khóa đúng bài đã gửi');

function answersFor(codes) {
  var m = {};
  codes.forEach(function (c) { m[c] = { answer: 'đã trả lời' }; });
  return m;
}
function stepFrom(code, codes, extra) {
  return Logic.findChapterStep(Object.assign({ chapters: chs, responses: answersFor(codes), code: code }, extra || {}));
}
var gate0 = Logic.computeChapterProgress(chs, {});
assert(gate0.currentPos === 0 && gate0.items.map(function (i) { return i.unlocked; }).join() === 'true,false,false,false',
  'gate: chưa trả lời gì thì chỉ mở Phần 1');
var gate1 = Logic.computeChapterProgress(chs, answersFor(['Q05', 'Q07']));
assert(gate1.currentPos === 1 && gate1.items[1].unlocked && !gate1.items[2].unlocked,
  'gate: xong Phần 1 thì chỉ mở thêm Phần 2');
var gateGap = Logic.computeChapterProgress(chs, answersFor(['Q05', 'Q10', 'Q15']));
assert(gateGap.currentPos === 0 && !gateGap.items[1].unlocked,
  'gate: Phần 1 còn thiếu câu thì Phần 2 vẫn khoá dù đã có câu trả lời cũ');
assert(stepFrom('Q05', ['Q05']).code === 'Q07', 'gate: trong phần thì sang câu kế tiếp');
var pend = stepFrom('Q07', ['Q07']);
assert(pend.type === 'pending' && pend.remaining === 1, 'gate: hết phần mà còn câu bỏ trống thì không mở phần sau');
var doneStep = stepFrom('Q07', ['Q05', 'Q07']);
assert(doneStep.type === 'chapterDone' && doneStep.chapter.index === 1 && doneStep.next.index === 2 && Boolean(doneStep.chapter.doneNote),
  'gate: xong Phần 1 hiện lời chúc mừng và mời sang Phần 2');
var allCodes = sampleMerged.map(function (q) { return q.code; });
assert(stepFrom('Q23A', allCodes).type === 'finish', 'gate: xong câu cuối của phần cuối thì gửi');
assert(stepFrom('Q23A', allCodes.slice(0, -1), { assumeCurrentAnswered: true }).type === 'finish' &&
  stepFrom('Q23A', allCodes.slice(0, -1)).type === 'pending', 'gate: bỏ trống câu cuối thì không gửi');
assert(stepFrom('Q07', allCodes).type === 'summary', 'gate: sửa lại phần cũ khi đã xong hết thì không tự gửi');
assert(stepFrom('Q23A', allCodes, { needsBranch: true }).type === 'branch', 'gate: thiếu nhánh A/B thì hỏi nhánh trước khi gửi');

var sp1 = Logic.splitQuestion('Họ dùng từ nào (VD: ai?) để tả anh? Anh chép nguyên văn giúp nhé.');
assert(sp1.main === 'Họ dùng từ nào (VD: ai?) để tả anh?' && sp1.notes.join() === 'Anh chép nguyên văn giúp nhé.', 'câu hỏi: tách lời dặn khỏi ý chính');
var sp2 = Logic.splitQuestion('Anh điền một khung: (1) "Tôi giúp A." (2) "Khác với B."');
assert(sp2.main === 'Anh điền một khung:' && sp2.notes.length === 2, 'câu hỏi: mỗi khung mẫu nằm một dòng');
assert(Logic.splitQuestion('Anh cung cấp link. Có gì muốn bổ sung không?').notes.length === 0, 'câu hỏi: không tách khi ý hỏi nằm cuối');

// Câu tầm nhìn chỉ hiện khi khách chọn chia sẻ ở câu lọc
var gateQ = [{ code: 'F', stage: 2 }, { code: 'V1', stage: 2, show_if: { code: 'F', value: 'Có' } }, { code: 'N', stage: 2 }];
var yes = { F: { answer: 'Có' } }, no = { F: { answer: 'Không' } };
assert(Logic.computeStageProgress(gateQ, yes, 2).total === 3 && Logic.computeStageProgress(gateQ, no, 2).total === 2, 'tầm nhìn: tiến độ đổi theo lựa chọn');
assert(Logic.findNextNavigationTarget({ questions: gateQ, responses: no, currentIndex: 0, activeStage: 2 }).index === 2 &&
  Logic.findNextNavigationTarget({ questions: gateQ, responses: yes, currentIndex: 0, activeStage: 2 }).index === 1, 'tầm nhìn: không chọn thì bỏ qua khi bấm tiếp');
assert(Logic.findNextUnansweredIndex(gateQ, { F: { answer: 'Không' }, N: { answer: 'x' } }, 2, -1) === -1, 'tầm nhìn: không tính là câu bỏ trống');

print('\n==============================');
print('CLIENT LOGIC TESTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) {
  throw new Error('Client logic test suite failed with ' + failed + ' failures');
}
