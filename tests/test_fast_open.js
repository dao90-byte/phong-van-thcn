/**
 * test_fast_open.js — Mở trang khách không cần mở Google Sheet, và không bao giờ trả dữ liệu cũ.
 * Chạy: jsc tests/test_fast_open.js
 */
load('tests/mock_gas.js');
['Core', 'SeedData', 'Setup', 'ClientApi', 'ExportEngine', 'CommandCenterApi', 'MenuAndBackup', 'SeedV5', 'Journey', 'Orchestrator', 'AiEngine', 'CommandCenterV5', 'Intake']
  .forEach(function (f) { load('gas/' + f + '.gs'); });

var passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; print('✅ PASS: ' + msg); } else { failed++; print('❌ FAIL: ' + msg); } }

// Đồng hồ giả để qua khoảng đệm 3 giây và hạn 10 phút mà không phải chờ
var realNow = Date.now, skew = 0;
Date.now = function () { return realNow() + skew; };
function later(sec) { skew += sec * 1000; }

var env = resetGasMock();
setupWorkbook(); setAdminPin_('246810'); upgradeToV5_();
var opened = 0, realSs = getActiveSpreadsheet_;
getActiveSpreadsheet_ = function () { opened++; return realSs(); };
function count(fn) { opened = 0; var out = fn(); return { out: out, opened: opened }; }
function post(action, token, payload) {
  return count(function () { return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: action, token: token, payload: payload || {} }) } }).getContent()); });
}
function open(c) { return post('getSession', c.token); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
/** Trả lời đúng = giống hệt khi dựng thẳng từ Sheet. */
function truth(c) { resetExecutionCache_(); return JSON.parse(JSON.stringify(handleGetSession_(findClientByToken_(c.token), {}))); }

var a = ccCreateClient({ name: 'Khách A', field: 'x', template: 'v32-sme' });
var b = ccCreateClient({ name: 'Khách B', field: 'x', template: 'v32-sme' });
later(10);

var r1 = open(a);
assert(r1.opened > 0 && r1.out.ok, 'Lần đầu chưa chuẩn bị: đọc Sheet như thường');
later(5);
var r2 = open(a);
assert(r2.opened === 0 && same(r2.out, r1.out), 'Lần sau: không mở Sheet, nội dung giống hệt');

later(60); orchestratorTick(); later(5);
assert(open(b).opened === 0, 'Nhịp tự động dựng sẵn: khách B mở lần đầu cũng không phải mở Sheet');

// ---------- Mọi thay đổi phải thấy ngay ----------
function fresh(label, who, change) {
  later(60); orchestratorTick(); later(5);
  var before = open(who);
  change();
  var now = open(who);
  assert(before.opened === 0 && same(now.out, truth(who)) && !same(now.out, before.out), label);
}
fresh('Khách ghi đồng ý → thấy ngay', a, function () { post('saveConsent', a.token, { consent_version: 'v1.0' }); });
fresh('Khách lưu câu trả lời → thấy ngay', a, function () { post('saveAnswer', a.token, { code: 'Q01A', answer: 'Câu một', round: 'R1' }); });
fresh('Chuyên gia sửa câu trả lời → khách thấy ngay', a, function () { ccSaveResponse({ client_id: a.client_id, stage: 1, round: 'R1', code: 'Q02A', answer: 'Sửa hộ' }); });
fresh('Khách gửi bài → thấy đã khóa ngay', a, function () { post('submitStage', a.token, { stage: 1, round: 'R1', codes: ['Q01A', 'Q02A'] }); });
fresh('Chuyên gia mở phần tiếp theo → khách thấy ngay', a, function () { ccCompleteAndOpenNextStage({ client_id: a.client_id, stage: 1, round: 'R1', next_stage: 2, approved_summary: 'Tóm tắt' }); });
fresh('Chuyên gia sửa tên khách → khách thấy ngay', b, function () { ccUpdateClient({ client_id: b.client_id, name: 'Khách B mới' }); });
fresh('Báo cáo được gửi → khách thấy ngay', a, function () {
  appendRowByHeader_(TABS.ARTIFACTS, { artifact_id: 'R_T', client_id: a.client_id, type: 'report', version: 1, title: 'Báo cáo', content: 'Nội dung', status: 'sent', sent_at: nowIso_(), created_at: nowIso_() });
});
fresh('Xóa dòng câu trả lời → khách thấy ngay', a, function () { deleteRowsWhere_(TABS.RESPONSES, function (r) { return r.client_id === a.client_id && r.code === 'Q02A'; }); });

// Sửa tay trong Google Sheet
later(60); orchestratorTick(); later(5);
env.ss.getSheetByName('Clients').getRange(3, getTabHeaders_(env.ss.getSheetByName('Clients')).map.name + 1, 1, 1).setValues([['Sửa tay']]);
assert(open(b).out.data.client.name === 'Khách B mới', 'Sửa tay mà chưa có tín hiệu: còn bản cũ (chờ tối đa khoảng 10 phút)');
onEdit();
assert(open(b).out.data.client.name === 'Sửa tay', 'Google báo có sửa tay (onEdit): thấy ngay');
later(60); orchestratorTick(); later(5);
env.ss.getSheetByName('Clients').getRange(3, getTabHeaders_(env.ss.getSheetByName('Clients')).map.name + 1, 1, 1).setValues([['Sửa tay 2']]);
later(660); orchestratorTick(); later(5);
assert(open(b).out.data.client.name === 'Sửa tay 2', 'Không có tín hiệu thì sau khoảng 10 phút tự đúng lại');

// Đọc và ghi chen nhau: bản đọc bắt đầu trước lúc ghi không bao giờ được dùng
var readAt = Date.now();
var old = truth(b);
post('saveAnswer', b.token, { code: 'Q01A', answer: 'Ghi chen ngang', round: 'R1' });
storePreparedSessions_([{ token: b.token, cid: b.client_id, out: old }], readAt);
later(30);
assert(open(b).out.data.responses.Q01A.answer === 'Ghi chen ngang', 'Đọc chen với ghi: không trả bản cũ');

// ---------- Khóa, đóng, sai mã ----------
later(60); orchestratorTick(); later(5);
ccUpdateClient({ client_id: b.client_id, status: 'closed' });
assert(open(b).out.code === 'SESSION_CLOSED', 'Đóng phiên: link dừng ngay');
assert(post('getSession', 'khong-co-ma-nay').out.code === 'NOT_FOUND', 'Mã sai vẫn bị từ chối');
later(60); orchestratorTick(); later(5);
deleteRowsWhere_(TABS.CLIENTS, function (r) { return r.client_id === a.client_id; });
assert(open(a).out.code === 'NOT_FOUND', 'Xóa khách: link dừng ngay');

// ---------- Nhịp tự động ----------
var d = ccCreateClient({ name: 'Khách D', field: 'x', template: 'v32-sme' });
for (var i = 0; i < 4; i++) { later(60); orchestratorTick(); }
later(60);
assert(count(orchestratorTick).opened === 0, 'Nhịp rảnh không mở Google Sheet');
later(5);
assert(open(d).opened === 0, 'Khách vừa tạo: mở lần đầu đã nhanh');
var ran = 0, realRun = runJobHandler_;
runJobHandler_ = function (j) { if (j.type === 'test_job') { ran++; return { done: true }; } return realRun(j); };
enqueueJob_(d.client_id, 'test_job', {}, 0);
later(1); orchestratorTick();
assert(ran === 1, 'Vừa có việc mới: nhịp kế tiếp chạy ngay');
updateJob_(enqueueJob_(d.client_id, 'test_job', {}, 0), { run_at: new Date(Date.now() + 300000).toISOString() });
later(60); orchestratorTick(); later(60); orchestratorTick();
assert(ran === 1, 'Việc hẹn 5 phút: chưa tới giờ thì chưa chạy');
later(240); orchestratorTick();
assert(ran === 2, 'Tới giờ hẹn thì chạy đúng nhịp đó');

print('FAST OPEN: ' + passed + ' passed, ' + failed + ' failed');
