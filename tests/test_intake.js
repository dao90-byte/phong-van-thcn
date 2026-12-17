/**
 * test_intake.js — Kiểm thử v5 Phase 2 "Cửa vào" (COS Stage 1–2):
 * form đăng ký công khai, gộp trùng, AI chấm 4 tiêu chí, G1 AUTO/1 chạm + hoàn tác, bổ sung thông tin,
 * VietQR, khách báo đã chuyển khoản, xác nhận tiền → tạo khách v32, webhook SePay, việc nền, Trung tâm.
 * Chạy: jsc tests/test_intake.js
 */

load('tests/mock_gas.js');
load('gas/Core.gs');
load('gas/SeedData.gs');
load('gas/Setup.gs');
load('gas/ClientApi.gs');
load('gas/ExportEngine.gs');
load('gas/CommandCenterApi.gs');
load('gas/MenuAndBackup.gs');
load('gas/SeedV5.gs');
load('gas/Journey.gs');
load('gas/Orchestrator.gs');
load('gas/AiEngine.gs');
load('gas/CommandCenterV5.gs');
load('gas/Intake.gs');

var passed = 0;
var failed = 0;
function assert(cond, msg) {
  if (!cond) { failed++; print('❌ FAIL: ' + msg); } else { passed++; print('✅ PASS: ' + msg); }
}
function post(body, params) {
  return JSON.parse(doPost({ parameter: params || {}, postData: { contents: JSON.stringify(body) } }).getContent());
}
function lead(action, token, payload) { return post({ action: 'lead:' + action, token: token || '', payload: payload || {} }); }
function callAdmin(action, payload) { return post({ action: 'admin:' + action, admin_pin: '246810', payload: payload || {} }); }
function setConfig(k, v) {
  upsertRowByHeader_(TABS.CONFIG, { key: k, value: v }, function (r) { return String(r.key || '').trim() === k; });
  clearStaticCache_();
}
function tickAll(n) {
  for (var i = 0; i < (n || 6); i++) {
    readJobs_().forEach(function (j) { if (j.status === 'queued') updateJob_(j.job_id, { run_at: '2000-01-01T00:00:00.000Z' }); });
    if (!runOrchestrator_(60000).processed) break;
  }
}
function tickNow() {
  // chỉ chạy các việc đã đến hạn (không kéo việc hẹn giờ về hiện tại)
  return runOrchestrator_(60000);
}
function expireUndo(leadId) { updateLead_(leadId, { undo_until: '2000-01-01T00:00:00.000Z' }); }
var LONG = 'Tôi là luật sư doanh nghiệp 8 năm, tư vấn M&A cho công ty vừa và nhỏ. Năm 2025 tôi xử lý 14 thương vụ nhưng khách chủ yếu đến từ giới thiệu, ' +
  'muốn xây kênh chuyên gia để chủ động nguồn khách và tăng phí tư vấn lên 30%.';

// ==================== 0. Chuẩn bị ====================
var env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
upgradeToV5_();
setConfig('ai_paused', 'FALSE'); // bộ này kiểm thử AI đang bật; luồng người duyệt ở test_ai_paused.js
setConfig('ai_mode', 'mock');
env.propsStore[PROP_KEYS.WEB_APP_URL] = 'https://example.github.io/thcn/index.html';
assert(Boolean(env.ss.getSheetByName('Leads')), 'Tạo tab Leads khi nâng cấp');
assert(getPipelineSteps_('LEAD_QUALIFY').length === 1 && getPipelineSteps_('LEAD_QUALIFY')[0].model === 'claude-sonnet-5-5',
  'Seed pipeline LEAD_QUALIFY (Sonnet 5.5, gọi trực tiếp)');
assert(getGatePolicy_('G1').mode === 'AUTO', 'GatePolicy G1 mặc định AUTO');

// ==================== 1. Form công khai ====================
var cfg = lead('config');
assert(cfg.ok && cfg.data.questions.length === 7 && cfg.data.price_diagnosis === 2900000 && cfg.data.price_architecture === 29800000 && cfg.data.price_personal === 500000000,
  'Cấu hình form: 7 câu hỏi + giá 3 giải pháp đồng hành hiện trước khi gửi');

var bad1 = lead('submit', '', { name: '', phone: '0901234567', answers: { q2: 'x' } });
var bad2 = lead('submit', '', { name: 'A', answers: { q2: 'x' } });
var bad3 = lead('submit', '', { name: 'A', phone: '0901234567', answers: {} });
assert(!bad1.ok && !bad2.ok && !bad3.ok, 'Từ chối form thiếu tên / thiếu SĐT+email / thiếu nhu cầu');

var bot = lead('submit', '', { name: 'Bot', phone: '0900000000', website: 'http://spam', answers: { q2: 'x' } });
assert(bot.ok && !bot.data.lead_token && readLeads_().length === 0, 'Bẫy bot (ô ẩn website) → giả vờ thành công, không ghi');

env.sentEmails.length = 0;
var s1 = lead('submit', '', {
  name: 'Nguyễn Minh An', salutation: 'anh', phone: '+84 901 234 567', email: 'An@Example.com', source: 'fb_page', service: 'diagnostic',
  answers: { q1: 'Luật sư doanh nghiệp', q2: LONG, q3: 'Chưa biết bắt đầu từ đâu, nội dung rời rạc và không đều.', q4: 'Đã thử đăng Facebook 3 tháng, ít tương tác.', q5: 'Có thể bắt đầu ngay tháng này' }
});
assert(s1.ok && s1.data.lead_token.length >= 20 && s1.data.status === 'AI_REVIEW' && !s1.data.duplicate, 'Gửi form hợp lệ → trả mã hồ sơ, trạng thái AI_REVIEW');
var L1 = readLeads_()[0];
assert(/^L-\d{4}-0001$/.test(L1.lead_id), 'Mã lead dạng L-YYMM-NNNN (' + L1.lead_id + ')');
assert(L1.phone === '0901234567' && L1.email === 'an@example.com' && L1.source === 'FB_PAGE' && L1.service === 'DIAGNOSTIC',
  'Chuẩn hoá SĐT (+84→0), email chữ thường, lưu nguồn FB_PAGE và dịch vụ');
assert(readJobs_().some(function (j) { return j.type === 'lead_qualify' && j.client_id === L1.lead_id; }), 'Xếp việc AI thẩm định lead');
assert(env.sentEmails.some(function (m) { return m.to === 'an@example.com' && m.body.indexOf('dang-ky.html#l=') !== -1; }),
  'Email cảm ơn kèm link theo dõi hồ sơ');
assert(env.sentEmails.some(function (m) { return m.to === 'daothuan90@gmail.com' && /Lead mới/.test(m.subject); }), 'Báo chuyên gia có lead mới');

var st0 = lead('status', s1.data.lead_token);
assert(st0.ok && st0.data.status === 'AI_REVIEW' && st0.data.score_total === undefined && !st0.data.qr_url, 'Trang khách: đang xem xét, không lộ điểm số');
assert(!lead('status', 'sai-token-1234567890').ok, 'Mã hồ sơ sai → không mở được');

// Gộp trùng
var dupA = lead('submit', '', { name: 'An (lần 2)', phone: '0901 234 567', source: 'ZALO', answers: { q2: 'Muốn thêm khách' } });
assert(dupA.ok && dupA.data.duplicate && !dupA.data.lead_token && readLeads_().length === 1, 'Trùng SĐT → không tạo lead mới, không trả link (chỉ khớp 1 trường)');
var dupB = lead('submit', '', { name: 'An', phone: '0901234567', email: 'an@example.com', answers: { q2: 'Muốn thêm khách' } });
assert(dupB.data.duplicate && dupB.data.lead_token === s1.data.lead_token, 'Khớp cả SĐT và email → trả lại đúng hồ sơ cũ');
assert(getLead_(L1.lead_id).history.some(function (h) { return /Đăng ký lại từ ZALO/.test(h.note); }), 'Lịch sử lead ghi nhận lần đăng ký lại và nguồn');

// ==================== 2. AI chấm + G1 AUTO (điểm cao, tự tin) ====================
env.sentEmails.length = 0;
tickNow();
var L1b = getLead_(L1.lead_id);
assert(L1b.score_total >= 6 && L1b.ai_confidence === 'HIGH', 'AI (giả lập) chấm ' + L1b.score_total + '/8, tự tin cao');
assert(L1b.status === 'QUALIFIED' && L1b.decided_by === 'AI', 'G1 AUTO: AI tự quyết QUALIFIED');
var g1 = readGates_(L1.lead_id).filter(function (g) { return g.gate === 'G1'; })[0];
assert(g1 && g1.decision === 'PASS' && g1.mode === 'AUTO' && g1.undo_until, 'Ghi Gate G1 (PASS, AUTO, có hạn hoàn tác)');
assert(readAiRuns_(L1.lead_id).some(function (r) { return r.pipeline === 'LEAD_QUALIFY'; }), 'Ghi lượt AI LEAD_QUALIFY (theo dõi chi phí)');
assert(lead('status', s1.data.lead_token).data.status === 'AI_REVIEW', 'Trong thời gian hoàn tác, khách vẫn thấy "đang xem xét"');
assert(!env.sentEmails.some(function (m) { return m.to === 'an@example.com'; }), 'Chưa gửi email kết quả cho khách trong thời gian hoàn tác');
assert(env.sentEmails.some(function (m) { return /AI đã tự thẩm định/.test(m.subject); }), 'Báo chuyên gia: AI đã tự quyết, có thể hoàn tác');

// Hoàn tác rồi chuyên gia quyết lại
var und = callAdmin('ccLeadUndo', { lead_id: L1.lead_id });
assert(und.ok && getLead_(L1.lead_id).status === 'WAIT_DECISION', 'Hoàn tác G1 → về chờ chuyên gia');
assert(readGates_(L1.lead_id).every(function (g) { return g.status === 'undone'; }), 'Gate G1 cũ đánh dấu undone');
assert(!readJobs_().some(function (j) { return j.client_id === L1.lead_id && j.type === 'lead_notify' && j.status === 'queued'; }), 'Huỷ email báo khách đã hẹn');

var dec = callAdmin('ccLeadDecide', { lead_id: L1.lead_id, outcome: 'QUALIFIED', rationale: 'Phù hợp Expert Diagnostic' });
assert(dec.ok && getLead_(L1.lead_id).decided_by === 'consultant', 'Chuyên gia quyết G1 một chạm');
env.sentEmails.length = 0;
tickNow();
assert(env.sentEmails.some(function (m) { return m.to === 'an@example.com' && /chẩn đoán/.test(m.subject) && m.body.indexOf('THCN' + L1.lead_id.replace(/-/g, '')) !== -1; }),
  'Chuyên gia quyết → email ngay: phí + nội dung chuyển khoản THCN<mã>');

// Trang khách: QR + đặt lịch
setConfig('bank_bin', '970436');
setConfig('bank_account', '0123456789');
setConfig('bank_account_name', 'DAO THUAN');
setConfig('booking_url', 'https://cal.example.com/dao-thuan');
expireUndo(L1.lead_id);
var st1 = lead('status', s1.data.lead_token).data;
assert(st1.status === 'QUALIFIED' && st1.price === 2900000 && st1.pay_code === 'THCN' + L1.lead_id.replace(/-/g, ''), 'Trang khách: QUALIFIED, giá, mã nội dung CK');
assert(st1.qr_url.indexOf('https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=2900000&addInfo=THCN') === 0 && st1.qr_url.indexOf('accountName=DAO%20THUAN') !== -1,
  'Mã VietQR đúng ngân hàng, số tiền, nội dung');
assert(st1.booking_url === 'https://cal.example.com/dao-thuan', 'Có link đặt lịch');

var bk = lead('markBooked', s1.data.lead_token);
assert(bk.ok && bk.data.booked, 'Khách bấm đặt lịch → ghi nhận');
env.sentEmails.length = 0;
var cp = lead('claimPaid', s1.data.lead_token);
assert(cp.ok && cp.data.status === 'PAY_CLAIMED' && getLead_(L1.lead_id).pay_claimed_at, 'Khách báo đã chuyển khoản → PAY_CLAIMED');
assert(env.sentEmails.some(function (m) { return /đã chuyển khoản/.test(m.subject); }), 'Báo chuyên gia kiểm tra tài khoản');

// Việc "Hôm nay" có lead
var snap = callAdmin('ccLoadSnapshot', {});
var v5 = snap.data && snap.data.v5;
assert(v5 && v5.leads && v5.leads.enabled && v5.leads.items.length === 1 && v5.leads.bank_ready && v5.leads.booking_ready, 'Snapshot Trung tâm có danh sách lead');
assert(v5.today.tasks.some(function (t) { return t.action === 'open_lead' && t.lead_id === L1.lead_id && /chuyển phí/.test(t.title); }), 'Hôm nay: việc xác nhận tiền của lead');
assert(v5.leads.form_url === 'https://example.github.io/thcn/dang-ky.html', 'Link form đăng ký suy ra từ địa chỉ cổng khách');

// Xác nhận tiền → tạo khách v32
env.sentEmails.length = 0;
var paid = callAdmin('ccLeadMarkPaid', { lead_id: L1.lead_id });
var L1c = getLead_(L1.lead_id);
var cl = findClientById_(L1c.client_id);
assert(paid.ok && L1c.status === 'CONVERTED' && cl && cl.template === 'v32', 'Đã nhận tiền → tạo khách template v32 (' + L1c.client_id + ')');
assert(cl.lead_id === L1.lead_id && cl.phone === '0901234567' && cl.salutation.toLowerCase() === 'anh', 'Khách mới mang lead_id, SĐT, xưng hô từ lead');
assert(getJourney_(cl.client_id) && getJourney_(cl.client_id).substate === 'S3-PREWORK', 'Hành trình khách mở ở S3-PREWORK');
tickNow();
assert(env.sentEmails.some(function (m) { return m.to === 'an@example.com' && /Chuẩn bị/.test(m.subject) && m.body.indexOf('#k=' + cl.token) !== -1; }),
  'Email chào mừng kèm link phần Chuẩn bị');
var st2 = lead('status', s1.data.lead_token).data;
assert(st2.status === 'CONVERTED' && st2.client_link.indexOf('#k=' + cl.token) !== -1, 'Trang lead chuyển thành nút "Bắt đầu phần Chuẩn bị"');
var again = callAdmin('ccLeadMarkPaid', { lead_id: L1.lead_id });
assert(again.ok && again.data.already && readTabAsObjects_(TABS.CLIENTS).filter(function (c) { return c.lead_id === L1.lead_id; }).length === 1,
  'Bấm "Đã nhận tiền" lần 2 → không tạo khách trùng');

// ==================== 3. Thiếu thông tin → PENDING_INFO → bổ sung → chấm lại ====================
var s2 = lead('submit', '', { name: 'Trần Thu', salutation: 'chị', email: 'thu@example.com', source: 'WEBSITE', answers: { q2: 'Muốn nổi tiếng' } });
var L2 = getLead_(readLeads_().filter(function (l) { return l.email === 'thu@example.com'; })[0].lead_id);
env.sentEmails.length = 0;
tickNow();
var L2b = getLead_(L2.lead_id);
assert(L2b.status === 'PENDING_INFO' && L2b.missing.length >= 1, 'Trả lời quá ngắn → PENDING_INFO, có câu hỏi bổ sung');
assert(env.sentEmails.some(function (m) { return m.to === 'thu@example.com' && /Bổ sung/.test(m.subject); }), 'Tự gửi email hỏi bổ sung (không cần G1)');
assert(readJobs_().some(function (j) { return j.client_id === L2.lead_id && j.type === 'lead_pending_timeout' && j.status === 'queued'; }), 'Hẹn 7 ngày chờ bổ sung');
var st3 = lead('status', s2.data.lead_token).data;
assert(st3.status === 'PENDING_INFO' && st3.questions.length >= 1, 'Trang khách hiện câu hỏi bổ sung');
var am = lead('answerMore', s2.data.lead_token, { answers: [{ q: st3.questions[0], a: LONG + ' Có thể bắt đầu ngay tuần sau.' }] });
assert(am.ok && getLead_(L2.lead_id).status === 'AI_REVIEW', 'Khách bổ sung → quay lại AI thẩm định');
assert(!readJobs_().some(function (j) { return j.client_id === L2.lead_id && j.type === 'lead_pending_timeout' && j.status === 'queued'; }), 'Huỷ hẹn quá hạn khi khách đã bổ sung');
tickNow();
assert(getLead_(L2.lead_id).status !== 'AI_REVIEW' && getLead_(L2.lead_id).extra_answers.length === 1, 'AI chấm lại có tính phần bổ sung');

// Quá hạn bổ sung → Nurture
var s3 = lead('submit', '', { name: 'Lê Hà', phone: '0912000111', answers: { q3: 'Không rõ' } });
var L3 = readLeads_().filter(function (l) { return l.phone === '0912000111'; })[0];
tickNow();
assert(getLead_(L3.lead_id).status === 'PENDING_INFO', 'Lead thứ ba chờ bổ sung');
tickAll(3);
var L3b = getLead_(L3.lead_id);
assert(L3b.status === 'NURTURE' && L3b.review_at, 'Quá 7 ngày không bổ sung → Nurture, có ngày đánh giá lại');

// ==================== 4. Vùng xám → chờ chuyên gia; DISQUALIFIED; G1 = ONE_TAP ====================
applyLeadQualification_(L3.lead_id, { summary: 'x', scores: { problem_fit: { score: 2 }, significance: { score: 1 }, readiness: { score: 1 }, feasibility: { score: 1 } }, suggested_outcome: 'NURTURE', confidence: 'HIGH' });
assert(getLead_(L3.lead_id).status === 'WAIT_DECISION', 'Điểm 5/8 (vùng xám 4–5) → chờ chuyên gia dù AI tự tin');
applyLeadQualification_(L3.lead_id, { summary: 'x', scores: { problem_fit: { score: 9 }, significance: { score: -3 }, readiness: { score: '2' }, feasibility: { score: null } }, suggested_outcome: 'QUALIFIED', confidence: 'MEDIUM' });
var L3c = getLead_(L3.lead_id);
assert(L3c.score_total === 4 && L3c.scores.problem_fit.score === 2 && L3c.scores.significance.score === 0, 'Điểm AI được kẹp 0–2 và cộng lại đúng');
assert(L3c.status === 'WAIT_DECISION', 'Độ tự tin trung bình → chờ chuyên gia');
var tasks = buildV5Snapshot_([]).today.tasks;
assert(tasks.some(function (t) { return t.lead_id === L3.lead_id && /G1/.test(t.title); }), 'Hôm nay: việc "Thẩm định lead (G1)"');
callAdmin('ccLeadDecide', { lead_id: L3.lead_id, outcome: 'DISQUALIFIED', rationale: 'Ngoài phạm vi' });
env.sentEmails.length = 0;
tickNow();
assert(getLead_(L3.lead_id).status === 'DISQUALIFIED' && env.sentEmails.length === 0, 'Lead không có email → không gửi, không lỗi');

setConfig('lead_auto_delay_min', '10');
upsertRowByHeader_(TABS.GATE_POLICY, { gate: 'G1', mode: 'ONE_TAP' }, function (r) { return String(r.gate || '') === 'G1'; });
clearStaticCache_();
var s4 = lead('submit', '', { name: 'Phạm Quang', phone: '0988777666', answers: { q1: 'Bác sĩ nha khoa', q2: LONG, q3: LONG, q5: 'bắt đầu ngay' } });
var L4 = readLeads_().filter(function (l) { return l.phone === '0988777666'; })[0];
tickNow();
assert(getLead_(L4.lead_id).status === 'WAIT_DECISION', 'GatePolicy G1 = ONE_TAP → mọi lead chờ chuyên gia');

// Lead nhập tay (khách nhắn qua Zalo)
var man = callAdmin('ccCreateLead', { name: 'Võ Lan', phone: '0977000222', source: 'ZALO', need: 'Muốn xây thương hiệu chuyên gia tài chính' });
assert(man.ok && man.data.lead_id && getLead_(man.data.lead_id).source === 'ZALO' && getLead_(man.data.lead_id).source_note === 'Nhập tay', 'Chuyên gia nhập lead tay (nguồn ZALO)');
var rq = callAdmin('ccLeadRequalify', { lead_id: L4.lead_id });
assert(rq.ok && getLead_(L4.lead_id).status === 'AI_REVIEW', 'Chuyên gia yêu cầu AI chấm lại');

// ==================== 5. AI thật (Claude API giả lập) + không có khóa ====================
setConfig('ai_mode', 'live');
tickNow();
assert(getLead_(L4.lead_id).status === 'WAIT_DECISION' && /chưa đặt khóa/.test(getLead_(L4.lead_id).ai_summary), 'Chưa đặt khóa Claude → không chặn lead, chuyển chuyên gia');

env.propsStore[PROP_KEYS.ANTHROPIC_API_KEY] = 'sk-ant-test';
var sent = null;
__urlFetchHandler = function (url, opts) {
  sent = JSON.parse(opts.payload);
  return { body: { stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 }, content: [{ type: 'text', text: JSON.stringify({
    summary: 'Luật sư M&A, cần kênh chuyên gia.', main_need: 'Chủ động nguồn khách',
    scores: { problem_fit: { score: 2, reason: 'a' }, significance: { score: 2, reason: 'b' }, readiness: { score: 2, reason: 'c' }, feasibility: { score: 1, reason: 'd' } },
    suggested_outcome: 'QUALIFIED', confidence: 'HIGH', missing_questions: [], contradictions: [] }) }] } };
};
callAdmin('ccLeadRequalify', { lead_id: L4.lead_id });
tickNow();
assert(sent && sent.model === 'claude-sonnet-5-5' && sent.output_config.format.type === 'json_schema' && /FORM ĐĂNG KÝ/.test(sent.messages[0].content),
  'Gọi Claude Sonnet 5.5 với schema qualify và nội dung form');
assert(getLead_(L4.lead_id).score_total === 7 && getLead_(L4.lead_id).status === 'WAIT_DECISION', 'AI thật chấm 7/8; G1 ONE_TAP nên vẫn chờ chuyên gia');
assert(readAiRuns_(L4.lead_id).some(function (r) { return r.cost_usd > 0; }), 'Ghi chi phí lượt AI thật');

// ==================== 6. Webhook SePay ====================
setConfig('ai_mode', 'mock');
callAdmin('ccLeadDecide', { lead_id: L4.lead_id, outcome: 'QUALIFIED' });
var setup = setupSepaySecret_();
assert(setup.secret.length >= 30 && setup.webhook_url.indexOf('?sepay=' + setup.secret) !== -1, 'Tạo bí mật webhook SePay + URL để dán');
var code4 = leadPaymentCode_(L4.lead_id);
var wBad = post({ id: 1, transferType: 'in', transferAmount: 2900000, content: code4 }, { sepay: 'sai' });
assert(wBad.success === false && getLead_(L4.lead_id).status === 'QUALIFIED', 'Sai bí mật → từ chối');
var wLow = post({ id: 91, transferType: 'in', transferAmount: 1000000, content: 'CK ' + code4 }, { sepay: setup.secret });
assert(wLow.matched && !wLow.converted && getLead_(L4.lead_id).status === 'QUALIFIED', 'Chuyển thiếu tiền → không tạo khách, báo chuyên gia');
var wOk = post({ id: 92, transferType: 'in', transferAmount: 2900000, content: 'MBVCB.123 ' + code4.toLowerCase().replace('thcn', 'thcn ') + ' chuyen khoan' }, { sepay: setup.secret });
var L4c = getLead_(L4.lead_id);
assert(wOk.success && wOk.converted && L4c.status === 'CONVERTED' && L4c.payment_ref === '92' && findClientById_(L4c.client_id), 'Tiền về đủ (nội dung có khoảng trắng/chữ thường) → tự tạo khách');
var wDup = post({ id: 92, transferType: 'in', transferAmount: 2900000, content: code4 }, { sepay: setup.secret });
assert(wDup.duplicate && readTabAsObjects_(TABS.CLIENTS).filter(function (c) { return c.lead_id === L4.lead_id; }).length === 1, 'Webhook gửi lại cùng giao dịch → không tạo trùng');
var wOther = post({ id: 93, transferType: 'in', transferAmount: 500000, content: 'tien nha' }, { sepay: setup.secret });
assert(wOther.success && !wOther.matched, 'Giao dịch không mã → bỏ qua');

// ==================== 7. Form đóng, rate limit, chống lỗi ====================
setConfig('lead_form_open', 'FALSE');
assert(lead('config').data.open === false && lead('submit', '', { name: 'X', phone: '0911111111', answers: { q2: 'y' } }).code === 'FORM_CLOSED', 'Đóng form → từ chối đăng ký mới');
setConfig('lead_form_open', 'TRUE');
var limited = false;
for (var i = 0; i < 14; i++) {
  var r = lead('submit', '', { name: 'Spam ' + i, phone: '09300000' + (10 + i), answers: { q2: 'y' } });
  if (r.code === 'RATE_LIMITED') limited = true;
}
assert(limited, 'Giới hạn số lượt gửi form mỗi phút');
assert(lead('nope').code === 'UNKNOWN_ACTION', 'Hành động lead không hỗ trợ → báo lỗi rõ');
var noLeadTab = resetGasMock();
setupWorkbook();
assert(buildLeadsSnapshot_().enabled === true, 'Workbook mới (setup) đã có tab Leads');

// ==================== 8. Form 7 câu, CRM payload & dang-ky-validation.js ====================
load('docs/dang-ky-validation.js');
var V = IntakeValidation;
var validData = {
  full_name: 'Nguyễn Minh Quân',
  preferred_pronoun: 'khác',
  preferred_pronoun_other: 'Cô',
  phone: '0912 345 678',
  email: 'quan@example.com',
  current_profession: 'Kiến trúc sư độc lập',
  desired_outcome: 'Xây dựng định vị chuyên gia rõ ràng',
  main_obstacle: 'Thiếu hệ thống nội dung và thông điệp nhất quán',
  previous_solutions: 'Đăng bài tự phát trên Facebook',
  implementation_timeline: 'Có thể bắt đầu ngay.',
  unique_strengths: '12 năm thiết kế công trình xanh và tư duy hệ thống',
  future_vision: 'Trở thành chuyên gia dẫn dắt tư duy kiến trúc bền vững tại Việt Nam',
  interested_service: 'DIAGNOSTIC',
  interview_format: 'online',
  privacy_consent: true
};
assert(V.validateAll(validData).ok === true, 'IntakeValidation: dữ liệu hợp lệ đủ 7 câu pass toàn bộ');
assert(!V.validateAll(Object.assign({}, validData, { full_name: '   ' })).ok, 'IntakeValidation: từ chối chuỗi chỉ chứa khoảng trắng');
assert(!V.validateStep(0, Object.assign({}, validData, { preferred_pronoun: 'khác', preferred_pronoun_other: '   ' })).ok, 'IntakeValidation: chọn Khác phải nhập cách xưng hô cụ thể');
assert(!V.validateStep(0, Object.assign({}, validData, { phone: '', email: '' })).ok, 'IntakeValidation: bắt buộc ít nhất SĐT hoặc Email');
assert(V.validateStep(0, Object.assign({}, validData, { phone: '', email: 'quan@example.com' })).ok, 'IntakeValidation: chỉ nhập Email vẫn hợp lệ');
assert(V.validateStep(0, Object.assign({}, validData, { phone: '0912345678', email: '' })).ok, 'IntakeValidation: chỉ nhập SĐT vẫn hợp lệ');
assert(!V.validateStep(0, Object.assign({}, validData, { email: 'sai-dinh-dang' })).ok, 'IntakeValidation: chặn Email sai định dạng');
assert(!V.validateStep(0, Object.assign({}, validData, { phone: '123' })).ok, 'IntakeValidation: chặn SĐT quá ngắn');
assert(!V.validateStep(1, Object.assign({}, validData, { implementation_timeline: '' })).ok, 'IntakeValidation: bắt buộc chọn mốc thời gian Q5');
assert(!V.validateStep(2, Object.assign({}, validData, { unique_strengths: '' })).ok, 'IntakeValidation: bắt buộc Q6');
assert(!V.validateStep(2, Object.assign({}, validData, { future_vision: '   ' })).ok, 'IntakeValidation: bắt buộc Q7');
assert(V.validateStep(3, Object.assign({}, validData, { interested_service: 'PERSONAL' })).ok, 'IntakeValidation: chấp nhận gói PERSONAL (Personal Architecture)');
assert(!V.validateStep(3, Object.assign({}, validData, { interested_service: '' })).ok, 'IntakeValidation: bắt buộc chọn dịch vụ');
assert(V.validateStep(3, Object.assign({}, validData, { interview_format: 'meet' })).ok && !V.validateStep(3, Object.assign({}, validData, { interview_format: '' })).ok, 'IntakeValidation: bắt buộc chọn online hoặc gặp trực tiếp');
assert(!V.validateStep(4, Object.assign({}, validData, { privacy_consent: false })).ok, 'IntakeValidation: bắt buộc đồng ý bảo mật');

var crmPayload = V.buildCrmPayload(validData, 'WEBSITE', '');
assert(crmPayload.full_name === 'Nguyễn Minh Quân' && crmPayload.preferred_pronoun === 'Cô' && crmPayload.salutation === 'Cô' &&
  crmPayload.unique_strengths === validData.unique_strengths && crmPayload.future_vision === validData.future_vision &&
  crmPayload.format === 'online' && crmPayload.status === 'new' && crmPayload.answers.q6 === validData.unique_strengths && crmPayload.answers.q7 === validData.future_vision,
  'buildCrmPayload tạo đúng object CRM chuẩn, gán xưng hô Khác cụ thể và trường tương thích Intake.gs');

// Gửi thẳng CRM payload vào backend Intake.gs (không cần truyền trường cũ name/answers)
var crmOnly = {
  full_name: 'Lê Hoàng Anh',
  preferred_pronoun: 'Cô',
  email: 'hoanganh@example.com',
  current_profession: 'Chuyên gia đào tạo lãnh đạo',
  desired_outcome: 'Chuẩn hóa hệ thống thương hiệu cá nhân',
  main_obstacle: 'Chưa đóng gói được phương pháp riêng',
  previous_solutions: 'Tự viết bài',
  implementation_timeline: 'Trong vòng 1 tháng tới.',
  unique_strengths: '15 năm đào tạo cấp quản lý',
  future_vision: 'Xây dựng học viện lãnh đạo thực chiến',
  interested_service: 'ARCHITECTURE',
  privacy_consent: true,
  source: 'WEBSITE'
};
var crmSub = lead('submit', '', crmOnly);
var crmLead = readLeads_().filter(function (l) { return l.email === 'hoanganh@example.com'; })[0];
assert(crmSub.ok && crmLead && crmLead.salutation === 'Cô' &&
  crmLead.answers.q6 === crmOnly.unique_strengths && crmLead.answers.q7 === crmOnly.future_vision &&
  crmLead.service === 'ARCHITECTURE',
  'Backend Intake.gs tiếp nhận chuẩn CRM payload (7 câu q1–q7, xưng hô tùy chỉnh, dịch vụ)');

// ==================== 9. Căn chỉnh LEAD_SERVICES (V1.1.3) & bảo toàn q6/q7 khi tạo/tải/cập nhật ====================
resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_mode', 'mock');

assert(LEAD_SERVICES.DIAGNOSTIC === 'Expert Diagnostic – Chẩn đoán chiến lược chuyên gia (90 phút 1:1)' &&
  LEAD_SERVICES.ARCHITECTURE === 'Expert System Architecture – Thiết kế hệ thống chuyên gia (6 tuần)' &&
  LEAD_SERVICES.PERSONAL === 'Personal Architecture – LIFECRAFT (Private Advisory)' &&
  LEAD_SERVICES.UNSURE === 'Tôi muốn được tư vấn để lựa chọn hình thức phù hợp',
  'LEAD_SERVICES khớp bộ 4 lựa chọn giải pháp đồng hành (DIAGNOSTIC, ARCHITECTURE, PERSONAL, UNSURE)');

var cfgAligned = lead('config');
var svcMap = {};
(cfgAligned.data.services || []).forEach(function (s) { svcMap[s.key] = s.label; });
assert(svcMap.DIAGNOSTIC === LEAD_SERVICES.DIAGNOSTIC &&
  svcMap.ARCHITECTURE === LEAD_SERVICES.ARCHITECTURE &&
  svcMap.PERSONAL === LEAD_SERVICES.PERSONAL &&
  svcMap.UNSURE === LEAD_SERVICES.UNSURE,
  'lead:config trả về đủ 4 nhãn dịch vụ chuẩn hóa');
assert(LEAD_QUESTIONS.some(function (q) { return q.key === 'q6'; }) &&
  LEAD_QUESTIONS.some(function (q) { return q.key === 'q7'; }),
  'LEAD_QUESTIONS chứa đủ q6 và q7');

var subQ67 = lead('submit', '', {
  name: 'Đặng Bảo Ngọc',
  salutation: 'chị',
  phone: '0909888777',
  email: 'ngoc@example.com',
  source: 'WEBSITE',
  service: 'DIAGNOSTIC',
  answers: {
    q1: 'Chuyên gia tâm lý tổ chức',
    q2: LONG,
    q3: 'Thông điệp còn tản mạn giữa các kênh',
    q4: 'Đã viết blog 6 tháng',
    q5: 'Trong tháng này',
    q6: '10 năm tư vấn chuyển hóa văn hóa cho 25 doanh nghiệp',
    q7: 'Trở thành cố vấn tin cậy hàng đầu về văn hóa lãnh đạo tại Việt Nam'
  }
});
assert(subQ67.ok, 'Tạo lead có đủ q6/q7 qua form công khai');
var lQ67 = readLeads_().filter(function (l) { return l.email === 'ngoc@example.com'; })[0];
assert(lQ67 && lQ67.service === 'DIAGNOSTIC' &&
  lQ67.answers.q6 === '10 năm tư vấn chuyển hóa văn hóa cho 25 doanh nghiệp' &&
  lQ67.answers.q7 === 'Trở thành cố vấn tin cậy hàng đầu về văn hóa lãnh đạo tại Việt Nam',
  'readLeads_ bảo toàn nguyên vẹn q6, q7 và service DIAGNOSTIC');

var snapLeads1 = buildLeadsSnapshot_().items.filter(function (it) { return it.lead_id === lQ67.lead_id; })[0];
assert(snapLeads1 && snapLeads1.service_label === LEAD_SERVICES.DIAGNOSTIC &&
  snapLeads1.answers.q6 === lQ67.answers.q6 && snapLeads1.answers.q7 === lQ67.answers.q7,
  'buildLeadsSnapshot_ tải về đủ q6, q7 và service_label cho Trung tâm');
var dosQ67 = buildLeadDossier_(lQ67);
assert(dosQ67.indexOf(lQ67.answers.q6) !== -1 && dosQ67.indexOf(lQ67.answers.q7) !== -1,
  'buildLeadDossier_ đưa đủ q6 và q7 vào hồ sơ AI thẩm định');

// Gửi trùng bổ sung q7 (bỏ trống q6) → mergeAnswers_ giữ nguyên q6 và gộp q7
var dupQ7 = lead('submit', '', {
  name: 'Đặng Bảo Ngọc',
  phone: '0909888777',
  email: 'ngoc@example.com',
  answers: {
    q2: LONG,
    q7: 'Xuất bản sách chuyên khảo trong năm thứ 3'
  }
});
var lQ67AfterDup = getLead_(lQ67.lead_id);
assert(dupQ7.ok && dupQ7.data.duplicate &&
  lQ67AfterDup.answers.q6 === lQ67.answers.q6 &&
  lQ67AfterDup.answers.q7.indexOf('[Bổ sung] Xuất bản sách chuyên khảo trong năm thứ 3') !== -1,
  'Gộp trùng lead bảo toàn q6 cũ và nối phần bổ sung cho q7');

// Cập nhật trực tiếp qua updateLead_ vẫn giữ q6/q7
var updatedAnswers = Object.assign({}, lQ67AfterDup.answers, { q6: lQ67AfterDup.answers.q6 + ' (đã kiểm chứng)' });
updateLead_(lQ67.lead_id, { answers: updatedAnswers }, 'Bổ sung q6');
var lQ67Updated = getLead_(lQ67.lead_id);
assert(lQ67Updated.answers.q6.indexOf('(đã kiểm chứng)') !== -1 &&
  lQ67Updated.answers.q7 === lQ67AfterDup.answers.q7,
  'updateLead_ cập nhật q6 và bảo toàn q7');

// Nhập tay qua ccCreateLead: bảo toàn q6/q7 + fallback dịch vụ lạ về UNSURE
var manQ67 = callAdmin('ccCreateLead', {
  name: 'Trịnh Quốc Hưng',
  phone: '0977111333',
  source: 'ZALO',
  service: 'INVALID_SERVICE',
  answers: {
    q1: 'Cố vấn M&A',
    q2: LONG,
    q6: 'Từng trực tiếp chốt 18 thương vụ xuyên biên giới',
    q7: 'Dẫn dắt cộng đồng nhà sáng lập chuẩn bị thoái vốn'
  }
});
var manLead = manQ67.ok && manQ67.data && getLead_(manQ67.data.lead_id);
var manSnap = manLead && buildLeadsSnapshot_().items.filter(function (it) { return it.lead_id === manLead.lead_id; })[0];
assert(manLead && manLead.service === 'UNSURE' &&
  manSnap && manSnap.service_label === LEAD_SERVICES.UNSURE &&
  manLead.answers.q6 === 'Từng trực tiếp chốt 18 thương vụ xuyên biên giới' &&
  manLead.answers.q7 === 'Dẫn dắt cộng đồng nhà sáng lập chuẩn bị thoái vốn',
  'ccCreateLead bảo toàn q6/q7 và chuẩn hóa service không hợp lệ về UNSURE');

print('');
print('==============================');
print('INTAKE TESTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) throw new Error('Intake test suite failed with ' + failed + ' failures');
