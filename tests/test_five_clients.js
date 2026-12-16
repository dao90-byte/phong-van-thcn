/**
 * test_five_clients.js — Mô phỏng 5 khách đi trọn đường: đăng ký → duyệt → Phần 1 → Phần 2 → báo cáo → Phần 3 → Phần 4.
 * Mỗi khách một kiểu dùng khác nhau. Đếm luôn số lượt gọi Google Sheet của từng thao tác (mỗi lượt ~0,1–0,3 giây thật).
 * Chạy: jsc tests/test_five_clients.js
 */
load('tests/mock_gas.js');
['Core', 'SeedData', 'Setup', 'ClientApi', 'ExportEngine', 'CommandCenterApi', 'MenuAndBackup', 'SeedV5', 'Journey', 'Orchestrator', 'AiEngine', 'CommandCenterV5', 'Intake']
  .forEach(function (f) { load('gas/' + f + '.gs'); });

var passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; print('✅ PASS: ' + msg); } else { failed++; print('❌ FAIL: ' + msg); } }

// ---------- Đếm lượt gọi Google Sheet ----------
var calls = 0, cost = {};
function countCalls(sheet) {
  if (sheet._counted) return sheet;
  sheet._counted = true;
  // Hai hàm này là một lượt gọi trên Google thật, dù bản giả lập gọi lồng nhiều hàm khác
  ['getDataRange', 'appendRow'].forEach(function (k) { var f = sheet[k]; sheet[k] = function () { var n = calls; var r = f.apply(sheet, arguments); calls = k === 'appendRow' ? n + 1 : n; return r; }; });
  ['getLastRow', 'getLastColumn', 'getMaxRows', 'insertRowsAfter', 'deleteRows'].forEach(function (k) { var f = sheet[k]; sheet[k] = function () { calls++; return f.apply(sheet, arguments); }; });
  var gr = sheet.getRange;
  sheet.getRange = function () {
    var r = gr.apply(sheet, arguments);
    ['getValues', 'setValues', 'setNumberFormat', 'getNumberFormats'].forEach(function (k) { var f = r[k]; r[k] = function () { calls++; return f.apply(r, arguments); }; });
    return r;
  };
  return sheet;
}
/** Mỗi lần gọi doPost trên máy chủ thật là một tiến trình mới: xóa bộ nhớ đệm trong tiến trình. */
function request(body) {
  if (typeof resetExecutionCache_ === 'function') resetExecutionCache_();
  var from = calls;
  var out = JSON.parse(doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  var k = body.action;
  cost[k] = Math.max(cost[k] || 0, calls - from);
  return out;
}
function post(action, token, payload) { return request({ action: action, token: token, payload: payload || {} }); }
function admin(action, payload) { return request({ action: 'admin:' + action, admin_pin: '246810', payload: payload || {} }); }
function tickAll() {
  for (var i = 0; i < 5; i++) {
    readJobs_().forEach(function (j) { if (j.status === 'queued' && /notify|email/.test(j.type)) updateJob_(j.job_id, { run_at: '2000-01-01T00:00:00.000Z' }); });
    if (!runOrchestrator_(60000).processed) break;
  }
}
function sub(cid) { return (getJourney_(cid) || {}).substate || ''; }
function mails(re) { return env.sentEmails.filter(function (m) { return re.test((m.subject || '') + ' ' + (m.body || '')) ; }); }
function todayOf(cid) { return admin('ccLoadSnapshot').data.v5.today.tasks.filter(function (t) { return t.client_id === cid; }).map(function (t) { return t.title; }).join(' | '); }

var env = resetGasMock();

(function () {
  var seen = {}, dup = 0;
  for (var i = 0; i < 200; i++) { var id = shortUid_('JB'); if (seen[id]) dup++; seen[id] = true; }
  assert(dup === 0, 'Tạo 200 mã liên tiếp không trùng mã nào');
})();
setupWorkbook();
setAdminPin_('246810');
upgradeToV5_();
env.propsStore[PROP_KEYS.WEB_APP_URL] = 'https://example.github.io/thcn/index.html';
env.ss.getSheets().forEach(countCalls);
[[CacheService, 'getScriptCache', ['get', 'put']], [PropertiesService, 'getScriptProperties', ['getProperty', 'setProperty']]].forEach(function (x) {
  var make = x[0][x[1]];
  x[0][x[1]] = function () {
    var o = make();
    x[2].forEach(function (k) { var f = o[k]; o[k] = function () { calls++; return f.apply(o, arguments); }; });
    return o;
  };
});
(function () { var f = MailApp.sendEmail; MailApp.sendEmail = function () { calls += 3; return f.apply(MailApp, arguments); }; })();

var LONG = 'Năm 2025 tôi giúp 12 khách tăng 30% doanh thu trong 6 tháng, có hợp đồng và phản hồi bằng văn bản kèm theo.';
var PEOPLE = [
  { name: 'Nguyễn Thu Hà', salutation: 'chị', phone: '0901000001', email: 'ha@example.com', branch: 'A', text: LONG, decision: 'PROCEED' },
  { name: 'Trần Quốc Bảo', salutation: 'anh', phone: '0901000002', email: '', branch: 'B', text: 'Cũng ổn', decision: 'SELF' },
  { name: 'Lê Mai', salutation: '', phone: '', email: 'mai@example.com', branch: 'A', text: LONG, gaps: true, decision: 'PROCEED' },
  { name: 'Phạm Đức', salutation: 'anh', phone: '0901000004', email: 'duc@example.com', branch: 'B', text: LONG, ask: true, decision: 'PROCEED' },
  { name: 'Võ Ngọc Anh', salutation: 'chị', phone: '0901000005', email: 'anh@example.com', branch: 'A', text: 'Dòng một\nDòng hai <b>"nháy"</b> & 100%', changeBranch: true, decision: 'DEFER' }
];

PEOPLE.forEach(function (p) {
  var tag = p.name + ': ';
  // ==================== Đăng ký → duyệt → nhận tiền ====================
  var s = post('lead:submit', '', { name: p.name, salutation: p.salutation, phone: p.phone, email: p.email, answers: { q1: 'Nghề ' + p.name, q2: 'Có thêm khách', q3: 'Chưa rõ định vị' } });
  var lead = readLeads_().filter(function (l) { return l.name === p.name; })[0];
  assert(s.ok && lead, tag + 'đăng ký thành công');
  if (p.ask) {
    admin('ccLeadDecide', { lead_id: lead.lead_id, outcome: 'PENDING_INFO', questions: ['Khi nào bắt đầu?'] });
    assert(post('lead:status', s.data.lead_token).data.questions.length === 1, tag + 'khách thấy câu hỏi thêm');
    assert(post('lead:answerMore', s.data.lead_token, { answers: [{ q: 'Khi nào bắt đầu?', a: 'Tháng 1' }] }).ok, tag + 'khách trả lời thêm');
  }
  env.sentEmails.length = 0;
  var d1 = admin('ccLeadDecide', { lead_id: lead.lead_id, outcome: 'QUALIFIED' });
  var d2 = admin('ccLeadDecide', { lead_id: lead.lead_id, outcome: 'QUALIFIED' });
  tickAll();
  assert(d1.ok && d2.ok && readGates_(lead.lead_id).filter(function (g) { return g.status === 'active' && g.decision === 'PASS'; }).length === 1, tag + 'bấm duyệt hai lần chỉ tính một lần');
  assert(!p.email || env.sentEmails.filter(function (m) { return m.to === p.email; }).length === 1, tag + 'khách chỉ nhận một email mời');
  var pay = admin('ccLeadMarkPaid', { lead_id: lead.lead_id }), pay2 = admin('ccLeadMarkPaid', { lead_id: lead.lead_id });
  assert(pay.ok && readTabAsObjects_(TABS.CLIENTS).filter(function (c) { return c.lead_id === lead.lead_id; }).length === 1, tag + 'bấm nhận tiền hai lần chỉ tạo một khách');
  var cid = pay.data.client_id, token = findClientById_(cid).token;

  // ==================== Phần 1 ====================
  function open() { return post('getSession', token).data; }
  function fill(stage, skip) {
    open().questions.filter(function (q) { return q.stage === stage; }).forEach(function (q, i) {
      if (skip && i % 3 === 0) return;
      var r = post('saveAnswer', token, { code: q.code, stage: stage, answer: p.text });
      if (!r.ok) throw new Error(tag + q.code + ' ' + r.code);
    });
  }
  var ses = open();
  assert(ses.client.stages_open.join() === '1' && ses.needs_branch_choice, tag + 'mở link thấy Phần 1, chờ chọn hướng');
  assert(!post('submitStage', token, { stage: 1 }).ok && sub(cid) === 'S3-PREWORK', tag + 'chưa trả lời câu nào thì không gửi được Phần 1');
  post('saveConsent', token, { consent_version: ses.config.consent_version });
  if (p.changeBranch) { post('setBranch', token, { branch: 'B' }); fill(1); }
  post('setBranch', token, { branch: p.branch });
  fill(1, p.gaps);
  env.sentEmails.length = 0;
  var miss = post('submitStage', token, { stage: 1, codes: ['Q_CHUA_LUU'] });
  assert(miss.code === 'MISSING_ANSWERS' && miss.missing[0] === 'Q_CHUA_LUU' && sub(cid) === 'S3-PREWORK', tag + 'còn câu chưa lưu xong thì chưa nhận bài, chưa khóa');
  assert(post('submitStage', token, { stage: 1 }).ok && sub(cid) === 'S3-SESSION1', tag + 'gửi Phần 1');
  tickAll();
  assert(mails(/Phần 1|Giai đoạn 1/).length === 1, tag + 'chuyên gia nhận một email báo khách đã gửi');
  assert(open().questions.every(function (q) { return q.stage !== 1 || q.locked; }) && !post('submitStage', token, { stage: 2 }).ok, tag + 'Phần 1 khóa, Phần 2 chưa mở');
  assert(!post('setBranch', token, { branch: p.branch === 'A' ? 'B' : 'A' }).ok, tag + 'đã gửi Phần 1 thì không đổi hướng được');
  assert(/Duyệt Phần 1/.test(todayOf(cid)), tag + 'Hôm nay nhắc duyệt Phần 1');

  // ==================== Phần 2 ====================
  admin('ccCompleteAndOpenNextStage', { client_id: cid, stage: 1 });
  ses = open();
  var q2 = ses.questions.filter(function (q) { return q.stage === 2; });
  assert(q2.length >= 15 && !ses.needs_branch_choice, tag + 'Phần 2 mở ' + q2.length + ' câu');
  fill(2);
  assert(post('submitStage', token, { stage: 2 }).ok, tag + 'gửi Phần 2');
  admin('ccSaveLiveNotes', { client_id: cid, stage: 2, round: 'R1', text: '[A] ghi chú buổi gặp' });
  admin('ccJourneyEvent', { client_id: cid, event: 'SESSION2_DONE' });
  assert(sub(cid) === 'S3-WRITE', tag + 'xong buổi gặp, chờ viết báo cáo');

  // ==================== Báo cáo ====================
  admin('ccSaveReportDraft', { client_id: cid, title: 'Báo cáo', content: '## Tóm tắt\n\nNội dung', ready: true });
  env.sentEmails.length = 0;
  var g = admin('ccDecideGate', { client_id: cid, decision: 'PASS' });
  tickAll();
  assert(g.ok && open().report, tag + 'khách đọc được báo cáo');
  assert(env.sentEmails.filter(function (m) { return m.to === p.email; }).length === (p.email ? 1 : 0), tag + 'email báo cáo đúng số lượng');
  assert(post('recordDecision', token, { decision: p.decision }).ok && open().report.decision === p.decision, tag + 'khách chọn ' + p.decision);
  if (p.decision !== 'PROCEED') {
    post('recordDecision', token, { decision: 'PROCEED' });
    assert(sub(cid) === 'S4-RECEIVED', tag + 'đổi ý đi tiếp được ghi nhận');
  }

  // ==================== Phần 3, Phần 4 ====================
  [3, 4].forEach(function (st) {
    admin('ccCompleteAndOpenNextStage', { client_id: cid, stage: st - 1 });
    var o = open(), qs = o.questions.filter(function (q) { return q.stage === st && !q.locked; });
    assert(o.client.stages_open.indexOf(st) !== -1 && qs.length > 0, tag + 'Phần ' + st + ' mở ' + qs.length + ' câu');
    assert(!post('submitStage', token, { stage: st }).ok, tag + 'Phần ' + st + ' trống thì không gửi được');
    fill(st);
    assert(post('submitStage', token, { stage: st }).ok && Boolean(open().submitted_stages[st]), tag + 'gửi Phần ' + st);
  });
  admin('ccCompleteAndOpenNextStage', { client_id: cid, stage: 4 });
  var end = open();
  assert(end.questions.every(function (q) { return q.locked; }) && end.report, tag + 'duyệt Phần 4: mọi phần chỉ xem, báo cáo vẫn đọc được');
  p.cid = cid;
});

// ==================== Không lẫn dữ liệu ====================
var snap = admin('ccLoadSnapshot').data;
assert(snap.clients.length === 5 && new Set(PEOPLE.map(function (p) { return p.cid; })).size === 5, 'Đủ 5 khách, mã không trùng');
PEOPLE.forEach(function (p) {
  var rs = snap.responsesByClient[p.cid];
  assert(rs.every(function (r) { return r.answer === p.text; }) && rs.length === new Set(rs.map(function (r) { return r.code; })).size, p.name + ': ' + rs.length + ' câu trả lời nguyên văn, không lặp, không lẫn khách khác');
});
assert(!readJobs_().some(function (j) { return j.status === 'failed'; }), 'Không việc tự động nào bị lỗi');
var errs = readTabAsObjects_(TABS.EVENT_LOG).filter(function (e) { return e.level === 'ERROR'; });
assert(!errs.length, 'Nhật ký không có lỗi' + (errs.length ? ': ' + errs[0].event + ' ' + errs[0].detail : ''));

print('');
print('Số lượt gọi Google Sheet nhiều nhất cho một thao tác:');
Object.keys(cost).forEach(function (k) { print('  ' + k + ': ' + cost[k]); });
print('==============================');
print('FIVE CLIENTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) throw new Error('Five clients suite failed with ' + failed + ' failures');
