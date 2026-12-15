/**
 * test_ai_paused.js — AI tạm ngừng (mặc định): người duyệt và thao tác toàn bộ luồng, không yêu cầu nào tới Claude.
 * Chạy: jsc tests/test_ai_paused.js
 */
load('tests/mock_gas.js');
['Core', 'SeedData', 'Setup', 'ClientApi', 'ExportEngine', 'CommandCenterApi', 'MenuAndBackup', 'SeedV5', 'Journey', 'Orchestrator', 'AiEngine', 'CommandCenterV5', 'Intake']
  .forEach(function (f) { load('gas/' + f + '.gs'); });

var passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; print('✅ PASS: ' + msg); } else { failed++; print('❌ FAIL: ' + msg); } }
function post(action, token, payload) { return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: action, token: token, payload: payload || {} }) } }).getContent()); }
function admin(action, payload) { return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: 'admin:' + action, admin_pin: '246810', payload: payload || {} }) } }).getContent()); }
function lead(action, token, payload) { return post('lead:' + action, token || '', payload); }
function setConfig(k, v) { upsertRowByHeader_(TABS.CONFIG, { key: k, value: v }, function (r) { return String(r.key || '').trim() === k; }); clearStaticCache_(); }
function tickAll() {
  for (var i = 0; i < 5; i++) {
    readJobs_().forEach(function (j) { if (j.status === 'queued') updateJob_(j.job_id, { run_at: '2000-01-01T00:00:00.000Z' }); });
    if (!runOrchestrator_(60000).processed) break;
  }
}
function sub(cid) { return (getJourney_(cid) || {}).substate || ''; }
function answer(token, stage) {
  post('getSession', token).data.questions.filter(function (q) { return q.stage === stage; }).forEach(function (q, i) {
    post('saveAnswer', token, { code: q.code, stage: stage, answer: 'Câu ' + (i + 1) + ': năm 2025 tôi giúp 12 khách tăng 30% doanh thu.' });
  });
}
function throws(fn) { try { fn(); return false; } catch (e) { return /tạm ngừng/.test(e.message); } }

var env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
upgradeToV5_();
env.propsStore[PROP_KEYS.WEB_APP_URL] = 'https://example.github.io/thcn/index.html';
env.propsStore[PROP_KEYS.ANTHROPIC_API_KEY] = 'sk-ant-test'; // có khóa thật vẫn không được gọi
setConfig('ai_mode', 'live');
var calls = 0;
this.__urlFetchHandler = function (url) { if (/anthropic/.test(url)) calls++; return { code: 500, body: '{}' }; };

// ==================== 1. Công tắc ====================
assert(isAiPaused_() && ccLoadSnapshot().v5.ai_paused === true, 'Mặc định AI tạm ngừng');
setConfig('ai_paused', '');
assert(isAiPaused_(), 'Ô cấu hình để trống vẫn là tạm ngừng');
setConfig('ai_paused', false);
assert(!isAiPaused_(), 'Ô đánh dấu FALSE của Google Sheet bật lại AI');
assert(getSeedConfigV5_().some(function (r) { return r.key === 'ai_paused' && r.value === 'TRUE'; }), 'Config có dòng ai_paused');
setConfig('ai_paused', 'TRUE');
assert(throws(function () { claudeFetch_('get', '/models'); }) && throws(function () { startAiRun_('C001', 'S3_BRIEF', 'x'); }) && throws(function () { aiTagLiveNotes_('C001', [{ index: 0, text: 'x' }]); }),
  'Chặn ở cả ba cửa: gọi Claude, tạo lượt chạy, gắn mã ghi chú');

// ==================== 2. Đăng ký mới: chuyên gia duyệt ====================
env.sentEmails.length = 0;
var s = lead('submit', '', { name: 'Nguyễn Minh An', salutation: 'anh', phone: '0901234567', email: 'an@example.com', answers: { q1: 'Luật sư', q2: 'Muốn có thêm khách chủ động trong năm 2026, hiện 14 thương vụ mỗi năm.', q3: 'Chưa biết bắt đầu' } });
var L = readLeads_()[0];
assert(s.ok && L.status === 'WAIT_DECISION', 'Đăng ký mới vào thẳng hàng chờ chuyên gia duyệt');
assert(!readJobs_().some(function (j) { return j.type === 'lead_qualify'; }), 'Không xếp việc cho AI đọc đăng ký');
assert(!env.sentEmails.some(function (m) { return /AI/.test((m.subject || '') + (m.body || '')); }), 'Email báo đăng ký mới không nhắc tới AI');
assert(lead('status', s.data.lead_token).data.status === 'AI_REVIEW', 'Khách vẫn thấy hồ sơ đang được xem xét');
assert(ccLoadSnapshot().v5.today.tasks.some(function (t) { return t.lead_id === L.lead_id && t.title === 'Duyệt đăng ký mới'; }), 'Việc duyệt hiện ở màn Hôm nay');
tickAll();
assert(getLead_(L.lead_id).status === 'WAIT_DECISION' && !getLead_(L.lead_id).decided_by, 'Động cơ chạy mà không tự quyết thay');
assert(!admin('ccLeadRequalify', { lead_id: L.lead_id }).ok, 'Không cho AI chấm lại');
admin('ccLeadDecide', { lead_id: L.lead_id, outcome: 'PENDING_INFO', questions: ['Anh muốn bắt đầu khi nào?'] });
var st = lead('status', s.data.lead_token).data;
assert(st.status === 'PENDING_INFO', 'Chuyên gia hỏi thêm, khách thấy câu hỏi');
lead('answer', s.data.lead_token, { answers: ['Tháng 1'] });
if (getLead_(L.lead_id).status === 'PENDING_INFO') lead('answerMore', s.data.lead_token, { answers: ['Tháng 1'] });
var dec = admin('ccLeadDecide', { lead_id: L.lead_id, outcome: 'QUALIFIED' });
assert(dec.ok && getLead_(L.lead_id).status === 'QUALIFIED' && getLead_(L.lead_id).decided_by === 'consultant', 'Chuyên gia duyệt đăng ký');
var paid = admin('ccLeadMarkPaid', { lead_id: L.lead_id });
assert(paid.ok && getLead_(L.lead_id).status === 'CONVERTED', 'Xác nhận tiền → tạo hồ sơ khách');

// Hồ sơ đang dở ở bước AI trước khi tạm ngừng
updateLead_(L.lead_id, { status: 'AI_REVIEW' });
enqueueJob_(L.lead_id, 'lead_qualify', { lead_id: L.lead_id }, 0);
assert(getLead_(L.lead_id).status === 'WAIT_DECISION', 'Đăng ký kẹt ở bước AI được đọc thành chờ duyệt');
tickAll();
assert(!readJobs_().some(function (j) { return j.type === 'lead_qualify' && j.status !== 'done'; }), 'Việc AI tồn đọng được dọn, không báo lỗi');

// ==================== 3. Khách: duyệt Phần 1 → buổi gặp → viết tay → duyệt gửi ====================
var c = ccCreateClient({ name: 'Nguyễn Thu Hà', field: 'Coaching', salutation: 'chị', email: 'ha@example.com' }), cid = c.client_id;
post('saveConsent', c.token, { consent_version: 'v3.2' });
post('setBranch', c.token, { branch: 'A' });
answer(c.token, 1);
assert(!admin('ccSaveReportDraft', { client_id: cid, content: 'x' }).ok, 'Chưa tới bước báo cáo thì không soạn được');
post('submitStage', c.token, { stage: 1 });
assert(sub(cid) === 'S3-SESSION1' && !readAiRuns_(cid).length, 'Khách gửi Phần 1 → chờ chuyên gia duyệt, AI không chạy');
assert(findClientById_(cid).stages_open.join() === '1', 'Phần 2 chưa tự mở');
var ap = admin('ccCompleteAndOpenNextStage', { client_id: cid, stage: 1 });
assert(ap.ok && sub(cid) === 'S3-SESSION2' && findClientById_(cid).stages_open.join() === '1,2', 'Duyệt Phần 1 → Phần 2 mở và hành trình đi theo');
assert(admin('ccJourneyEvent', { client_id: cid, event: 'SESSION2_DONE' }).ok && sub(cid) === 'S3-WRITE' && !readAiRuns_(cid).length, 'Xong buổi gặp → chờ viết báo cáo, AI không chạy');
assert(ccLoadSnapshot().v5.today.tasks.some(function (t) { return t.client_id === cid && t.title === 'Viết báo cáo chẩn đoán'; }), 'Việc viết báo cáo hiện ở màn Hôm nay');
assert(!admin('ccSaveReportDraft', { client_id: cid, content: '  ' }).ok, 'Không lưu báo cáo rỗng');
var d1 = admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: '## 1. Tóm tắt\n\nBản đầu' });
var d2 = admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: '## 1. Tóm tắt\n\nBản hai', ready: true });
assert(d1.ok && d2.ok && d1.data.artifact_id === d2.data.artifact_id && readArtifacts_(cid).length === 1, 'Lưu nhiều lần vẫn là một bản nháp');
assert(sub(cid) === 'S3-REPORT-READY' && post('getSession', c.token).data.report === null, 'Viết xong vẫn phải duyệt, khách chưa thấy');
setJourney_(cid, { autopilot: true });
assert(maybeAutoGate_(cid, 'G2', { qa_pass: true }) === false && sub(cid) === 'S3-REPORT-READY', 'Tự lái bị tắt: không tự gửi báo cáo');
admin('ccDecideGate', { client_id: cid, decision: 'HOLD', rationale: 'Thiếu số liệu' });
admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: 'Bản ba' });
assert(sub(cid) === 'S3-HOLD' && getJourney_(cid).note === 'Thiếu số liệu', 'Lưu nháp khi tạm dừng vẫn giữ lý do');
admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: 'Bản ba', ready: true });
admin('ccDecideGate', { client_id: cid, decision: 'PASS' });
assert(sub(cid) === 'S3-REPORT-SENT' && post('getSession', c.token).data.report.content === 'Bản ba', 'Duyệt → khách đọc được báo cáo');
admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: 'Bản bốn' });
assert(post('getSession', c.token).data.report.content === 'Bản ba', 'Đang soạn bản mới thì khách vẫn đọc bản đã gửi');
admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: 'Bản bốn', ready: true });
admin('ccDecideGate', { client_id: cid, decision: 'PASS' });
assert(post('getSession', c.token).data.report.content === 'Bản bốn', 'Duyệt bản mới → khách đọc bản mới');

// ==================== 4. Lượt AI dở dang & bật lại ====================
var c2 = ccCreateClient({ name: 'Trần Lan', field: 'Y khoa' }).client_id;
setConfig('ai_paused', 'FALSE');
startAiRun_(c2, 'S3_DIAGNOSIS', 'x');
setJourney_(c2, { substate: 'S3-ANALYSIS' });
setConfig('ai_paused', 'TRUE');
assert(sub(c2) === 'S3-WRITE', 'Khách đang chờ AI được chuyển cho chuyên gia viết');
tickAll();
assert(readAiRuns_(c2)[0].status === 'cancelled' && sub(c2) === 'S3-WRITE', 'Lượt AI dở dang dừng hẳn');
assert(!ccLoadSnapshot().v5.today.tasks.some(function (t) { return /AI/.test(t.title + t.sub); }), 'Màn Hôm nay không còn việc nhắc tới AI');
assert(calls === 0, 'Không một yêu cầu nào tới Claude');
assert(admin('ccSetAiPaused', { paused: false }).ok && !isAiPaused_() && admin('ccSetAiPaused', { paused: true }).ok && isAiPaused_(), 'Bật và tạm ngừng lại từ Trung tâm');

print('');
print('==============================');
print('AI PAUSED TESTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) throw new Error('AI paused test suite failed with ' + failed + ' failures');
