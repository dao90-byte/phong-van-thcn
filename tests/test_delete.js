/**
 * test_delete.js — Xóa khách / đăng ký (từng người, nhiều người) và báo đăng ký lại.
 * Chạy: jsc tests/test_delete.js
 */
load('tests/mock_gas.js');
['Core', 'SeedData', 'Setup', 'ClientApi', 'ExportEngine', 'CommandCenterApi', 'MenuAndBackup', 'SeedV5', 'Journey', 'Orchestrator', 'AiEngine', 'CommandCenterV5', 'Intake']
  .forEach(function (f) { load('gas/' + f + '.gs'); });

var passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; print('✅ PASS: ' + msg); } else { failed++; print('❌ FAIL: ' + msg); } }
function post(action, token, payload) { return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: action, token: token, payload: payload || {} }) } }).getContent()); }
function admin(action, payload, pin) { return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: 'admin:' + action, admin_pin: pin || '246810', payload: payload || {} }) } }).getContent()); }
function submit(name, phone, email) { return post('lead:submit', '', { name: name, phone: phone, email: email, answers: { q1: 'Luật sư', q2: 'Muốn thêm khách', q3: 'Chưa biết bắt đầu' } }); }
function snapLead(id) { return admin('ccLoadSnapshot').data.v5.leads.items.filter(function (l) { return l.lead_id === id; })[0]; }
/** Mọi dòng còn nhắc tới một mã trong toàn bộ bảng, trừ nhật ký. */
function traces(id) {
  return env.ss.getSheets().filter(function (s) { return s.getName() !== TABS.EVENT_LOG && s.getName() !== TABS.CONFIG; }).reduce(function (n, s) {
    return n + s._grid.filter(function (row) { return row.some(function (v) { return String(v).trim() === id; }); }).length;
  }, 0);
}
function others() { return JSON.stringify(env.ss.getSheets().filter(function (s) { return s.getName() !== TABS.EVENT_LOG; }).map(function (s) { return [s.getName(), s._grid.filter(function (r) { return r.indexOf(keep.client_id) !== -1; })]; })); }

var env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
upgradeToV5_();
env.propsStore[PROP_KEYS.WEB_APP_URL] = 'https://example.github.io/thcn/index.html';

// ==================== 1. Đăng ký lại phải được báo ====================
submit('Nguyễn Minh An', '0901234567', 'an@example.com');
var id = readLeads_()[0].lead_id;
assert(snapLead(id).resubmitted_at === '', 'Đăng ký lần đầu không bị ghi là đăng ký lại');
admin('ccLeadDecide', { lead_id: id, outcome: 'QUALIFIED' });
submit('Trần Văn Bình', '0901234567', '');
var re = snapLead(id);
assert(readLeads_().length === 1 && re.status === 'QUALIFIED' && Boolean(re.resubmitted_at), 'Trùng số với hồ sơ đã duyệt: gộp, giữ trạng thái, và báo đăng ký lại');
assert(re.resubmitted_name === 'Trần Văn Bình', 'Báo cả tên ghi lần này khi khác tên cũ');
submit('Lê Chi', '0909999999', '');
assert(admin('ccLoadSnapshot').data.v5.leads.items.length === 2, 'Người mới hẳn vẫn có dòng riêng');
assert(admin('ccLeadSeen', { lead_id: id }).ok && snapLead(id).resubmitted_at === '' && snapLead(id).status === 'QUALIFIED', 'Bấm Đã xem: hết báo, trạng thái giữ nguyên');
submit('Nguyễn Minh An', '0901234567', 'an@example.com');
assert(Boolean(snapLead(id).resubmitted_at) && snapLead(id).resubmitted_name === '', 'Gửi thêm lần nữa thì báo lại');
assert(leadResubmit_([{ at: 'a', note: 'G1 QUALIFIED bởi chuyên gia' }, { at: 'b', note: 'Đăng ký lại từ OTHER' }]).at === 'b', 'Dòng lịch sử ghi trước bản này vẫn được nhận ra');

// ==================== 2. Xóa khách ====================
var paid = admin('ccLeadMarkPaid', { lead_id: id }).data, cid = paid.client_id;
var keep = ccCreateClient({ name: 'Khách giữ lại', field: 'Y' }), c3 = ccCreateClient({ name: 'Khách ba', field: 'Z' }), c4 = ccCreateClient({ name: 'Khách bốn', field: 'T' });
[cid, keep.client_id, c3.client_id].forEach(function (x, i) {
  ['1.1', '1.2', '1.3'].forEach(function (code) { ccSaveResponse({ client_id: x, stage: 1, round: 'R1', code: code, answer: 'Trả lời ' + i, answer_extra: '', input_mode: 'go' }); });
  appendRowByHeader_(TABS.LIVE_NOTES, { client_id: x, round: 'R1', stage: 2, code: 'RAW', tag: 'RAW', note: 'ghi chú', created_at: nowIso_() });
  appendRowByHeader_(TABS.ARTIFACTS, { artifact_id: 'ART' + i, client_id: x, type: 'REPORT', title: 'Báo cáo', content: 'x' });
  appendRowByHeader_(TABS.AI_RUNS, { run_id: 'RUN' + i, client_id: x, status: 'done' });
  appendRowByHeader_(TABS.AI_STEPS, { run_id: 'RUN' + i, step_key: 'a', output: 'x' });
});
var token = findClientById_(cid).token;
assert(post('getSession', token).ok && traces(cid) > 6, 'Trước khi xóa: link khách chạy, có dữ liệu ở nhiều tab');
assert(!admin('ccDeleteRecords', { client_ids: [cid] }, '000000').ok && findClientById_(cid), 'Sai mã PIN thì không xóa được');
assert(!admin('ccDeleteRecords', {}).ok && !admin('ccDeleteRecords', { client_ids: ['C999'] }).ok, 'Không chọn ai, hoặc mã không có: báo lỗi');

var realCreate = DriveApp.createFolder;
DriveApp.createFolder = function () { throw new Error('Drive đầy'); };
assert(/Chưa xóa gì/.test(admin('ccDeleteRecords', { client_ids: [cid] }).error || '') && post('getSession', token).ok, 'Không lưu được bản dự phòng thì không xóa gì');
DriveApp.createFolder = realCreate;

var before = others();
var del = admin('ccDeleteRecords', { client_ids: [cid] });
assert(del.ok && del.data.lead_ids[0] === id, 'Xóa một khách, kèm đăng ký đã tạo ra khách đó');
assert(traces(cid) === 0 && traces(id) === 0 && readTabAsObjects_(TABS.AI_STEPS).length === 2, 'Không còn dòng nào của khách ở mọi tab');
assert(before === others(), 'Dữ liệu khách khác giữ nguyên từng dòng');
assert(!post('getSession', token).ok, 'Link của khách đã xóa ngừng hoạt động');
var dump = JSON.parse(DriveApp.getFileById(del.data.backup_file_id).getBlob().getDataAsString());
assert(dump.tabs.Clients[0].client_id === cid && dump.tabs.Responses.length === 3 && dump.tabs.Leads.length === 1, 'Bản dự phòng trong Drive đủ hồ sơ, câu trả lời, đăng ký');
assert(!admin('ccUpdateClient', { client_id: cid, name: 'X' }).ok && traces(cid) === 0, 'Cửa sổ cũ lưu hồ sơ đã xóa thì báo lỗi, không sinh dòng mới');

var del2 = admin('ccDeleteRecords', { client_ids: [c3.client_id, c4.client_id] });
assert(del2.ok && del2.data.deleted === 2 && ccLoadSnapshot().clients.every(function (c) { return [c3.client_id, c4.client_id].indexOf(c.client_id) === -1; }), 'Xóa nhiều khách cùng lúc');
assert(before === others(), 'Xóa nhiều khách cũng không đụng khách còn lại');
var next = ccCreateClient({ name: 'Khách mới', field: 'M' });
assert(parseInt(next.client_id.slice(1), 10) > parseInt(c4.client_id.slice(1), 10), 'Mã khách đã xóa không cấp lại cho người khác');

// ==================== 3. Xóa đăng ký ====================
var chi = readLeads_()[0];
assert(admin('ccDeleteRecords', { lead_ids: [chi.lead_id] }).ok && readLeads_().length === 0, 'Xóa đăng ký, kể cả khi là dòng cuối cùng');
var again = submit('Lê Chi', '0909999999', '');
assert(again.ok && !again.data.duplicate && readLeads_()[0].lead_id > chi.lead_id, 'Người đã xóa đăng ký lại thì vào như người mới, mã thanh toán khác mã cũ');
submit('Phạm Dung', '0908888888', '');
var dung = readLeads_()[1], dc = admin('ccLeadDecide', { lead_id: dung.lead_id, outcome: 'QUALIFIED' }) && admin('ccLeadMarkPaid', { lead_id: dung.lead_id }).data.client_id;
assert(admin('ccDeleteRecords', { lead_ids: [dung.lead_id] }).ok && findClientById_(dc), 'Xóa đăng ký thì hồ sơ khách vẫn còn');
assert(readTabAsObjects_(TABS.EVENT_LOG).some(function (e) { return e.event === 'RECORDS_DELETED'; }), 'Có ghi nhật ký xóa');

print('\n=== test_delete: ' + passed + ' đạt, ' + failed + ' lỗi ===');
if (failed) throw new Error('test_delete có lỗi');
