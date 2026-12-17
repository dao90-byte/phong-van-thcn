/**
 * test_formats.js — Hai hình thức phỏng vấn trên cùng một hệ thống: online (một bài liền mạch) và gặp trực tiếp.
 * Chạy: jsc tests/test_formats.js
 */
load('tests/mock_gas.js');
['Core', 'SeedData', 'Setup', 'ClientApi', 'ExportEngine', 'CommandCenterApi', 'MenuAndBackup', 'SeedV5', 'Journey', 'Orchestrator', 'AiEngine', 'CommandCenterV5', 'Intake']
  .forEach(function (f) { load('gas/' + f + '.gs'); });

var passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; print('✅ PASS: ' + msg); } else { failed++; print('❌ FAIL: ' + msg); } }
function post(action, token, payload) {
  resetExecutionCache_();
  return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: action, token: token, payload: payload || {} }) } }).getContent());
}
function session(c) { return post('getSession', c.token).data; }
function sub(c) { return (getJourney_(c.client_id) || {}).substate; }
function client(c) { resetExecutionCache_(); return findClientById_(c.client_id); }
function answerAll(c) {
  var qs = session(c).questions.filter(function (q) { return !q.locked; });
  var bad = qs.filter(function (q) { return !post('saveAnswer', c.token, { code: q.code, answer: 'Trả lời ' + q.code, round: 'R1' }).ok; });
  return { codes: qs.map(function (q) { return q.code; }), bad: bad.length };
}
function has(list, x) { return list.indexOf(x) !== -1; }

var env = resetGasMock();
setupWorkbook(); setAdminPin_('246810'); upgradeToV5_();
upsertRowByHeader_(TABS.CONFIG, { key: 'booking_url', value: 'https://lich.example/thuan' }, function (r) { return r.key === 'booking_url'; });
if (typeof clearStaticCache_ === 'function') clearStaticCache_();

// ---------- Online: một bài liền mạch ----------
var on = ccCreateClient({ name: 'Khách Online', field: 'Tư vấn', format: 'online', email: 'on@example.com' });
var s = session(on);
assert(s.client.format === 'online' && s.client.stages_open.join() === '2' && !s.client.stages_locked.length, 'Online: khách chỉ thấy một phần duy nhất');
assert(s.needs_branch_choice && s.questions.length === 0, 'Online: hỏi hướng trước, chưa hiện câu nào');
function shownIn(list, answers) { return list.filter(function (q) { return isShown_(q, answers || {}); }); }
assert(s.pending_branch_count === 37 && shownIn(s.branch_preview.A).length === 37 && shownIn(s.branch_preview.B).length === 36, 'Online: 37 câu khi đã có doanh nghiệp, 36 câu khi mới bắt đầu, đủ cả câu trước đây chỉ hỏi trực tiếp');
assert(!/buổi gặp|buổi trao đổi|chuẩn bị trước/i.test(JSON.stringify([s.client.intro, s.stage_titles[2], s.branch_preview])), 'Online: không nhắc tới buổi gặp ở bất cứ đâu');
assert(/Chúng ta sẽ dành buổi trò chuyện này/.test(s.client.intro) && !/Chào mừng/.test(s.client.intro), 'Online: lời mở đầu mới, không lặp câu chào đã có ở tiêu đề');
ccUpdateClient({ client_id: on.client_id, intro: OLD_DEFAULT_INTROS[1] });
assert(session(on).client.intro === s.client.intro, 'Khách cũ đã lưu lời chào mặc định bản trước vẫn thấy lời mới');
ccUpdateClient({ client_id: on.client_id, intro: 'Lời nhắn riêng.' });
assert(session(on).client.intro === 'Lời nhắn riêng.', 'Lời nhắn riêng của chuyên gia được giữ nguyên');
ccUpdateClient({ client_id: on.client_id, intro: '' });
post('setBranch', on.token, { branch: 'A' });
s = session(on);
var codes = s.questions.map(function (q) { return q.code; });
assert(codes[0] === 'Q01A' && has(codes, 'Q12') && has(codes, 'Q17') && !s.questions.some(function (q) { return q.stage !== 2; }), 'Online: bắt đầu từ câu đầu tiên, có Q12 và Q17');
var q12 = s.questions.filter(function (q) { return q.code === 'Q12'; })[0];
assert(q12.mode === 'hybrid' && !/Pre-work|ảnh chụp/.test(q12.question_self) && q12.self_hint, 'Online: Q12 là bản tự trả lời');
function textOf(list, code) { return list.filter(function (q) { return q.code === code; })[0] || {}; }
assert(!has(codes, 'Q02A') && codes.indexOf('ON_XACNHAN') === codes.indexOf('Q09') + 1 && codes.indexOf('ON_BINHLUAN') === codes.indexOf('Q13') + 1 &&
  codes.indexOf('ON_DUYET') === codes.indexOf('Q13') + 2 && codes.slice(codes.indexOf('ON_NGANSACH')).join() === 'ON_NGANSACH,Q26,Q27,Q28,Q29,Q30,Q31' && codes.indexOf('ON_BAIHOC') === codes.indexOf('Q10') + 1 && codes.indexOf('ON_KHACHKHO') === codes.indexOf('Q18') + 1, 'Online: bỏ câu trùng, câu tách ra nằm đúng chỗ');
resetExecutionCache_();
var both = ['A', 'B'].map(function (b) { return resolveClientQuestions_(Object.assign({}, client(on), { branch: b }), getStaticBundle_(), {}).questions; });
both = both[0].concat(both[1]);
function marks(t) { return (String(t || '').match(/\?/g) || []).length; }
var wrong = both.filter(function (q) { return marks(q.question_self) > 1 || marks(q.self_follow) > 1 || marks(q.self_hint) > 0; }).map(function (q) { return q.code; });
assert(!wrong.length, 'Online: câu chính một ý, câu bổ sung một ý, gợi ý không phải câu hỏi ' + wrong.join());
assert(both.every(function (q) { return q.online_only || ONLINE_QUESTION_TEXT[q.code]; }), 'Online: mọi câu đều có lời riêng');
assert(/Cái giá phải trả/.test(textOf(s.questions, 'Q10').follow_up) && /trả phí thấp nhất/.test(textOf(s.questions, 'ON_KHACHKHO').question_self), 'Online: có cái giá sau cú vấp và nhóm khách tốn công trả phí thấp');
assert(textOf(s.questions, 'Q08').follow_up && !textOf(s.questions, 'ON_NGANSACH').follow_up, 'Online: trang khách nhận câu hỏi bổ sung');
// Câu lọc và nhánh tầm nhìn
var vis = s.questions.filter(function (q) { return q.show_if; }).map(function (q) { return q.code; });
assert(vis.length === 11 && codes.indexOf('ON_TAMNHIN') === codes.indexOf('Q15') + 1 && codes.indexOf(vis[0]) === codes.indexOf('Q15') + 2 && codes.indexOf('Q16A') === codes.indexOf(vis[10]) + 1, 'Tầm nhìn: câu lọc ngay sau mục tiêu, 11 câu tầm nhìn đứng trước phần khách hàng');
assert(textOf(s.questions, 'ON_TAMNHIN').choices.length === 2 && vis.every(function (c) { return textOf(s.questions, c).follow_up; }), 'Tầm nhìn: câu lọc có hai lựa chọn, câu nào cũng có câu hỏi bổ sung');
function progressOf(c) { resetExecutionCache_(); return buildCleanAnswersText_(c.client_id, 2, 'R1').match(/Tiến độ tự điền: (\S+)/)[1]; }
post('saveAnswer', on.token, { code: 'ON_TAMNHIN', answer: VISION_CHOICES[1], round: 'R1' });
assert(progressOf(on) === '1/37' && !/ON_TRANTRO/.test(buildCleanAnswersText_(on.client_id, 2, 'R1')), 'Tầm nhìn: chọn tập trung công việc thì không tính 11 câu');
post('saveAnswer', on.token, { code: 'ON_TAMNHIN', answer: VISION_CHOICES[0], round: 'R1' });
assert(progressOf(on) === '1/48', 'Tầm nhìn: chọn chia sẻ thì bài có 48 câu');
post('saveAnswer', on.token, { code: 'ON_TRANTRO', answer: 'Điều trăn trở riêng', round: 'R1' });
var dossier = function (c) { resetExecutionCache_(); var d = buildAiDossier_(c.client_id, false); return d.text || d; };
assert(/Điều trăn trở riêng/.test(buildCleanAnswersText_(on.client_id, 2, 'R1')) && /Điều trăn trở riêng/.test(dossier(on)), 'Tầm nhìn: bản xuất và hồ sơ có câu trả lời');
post('saveAnswer', on.token, { code: 'ON_TAMNHIN', answer: VISION_CHOICES[1], round: 'R1' });
assert(progressOf(on) === '1/37' && !/Điều trăn trở riêng/.test(dossier(on)) && session(on).responses.ON_TRANTRO.answer === 'Điều trăn trở riêng', 'Tầm nhìn: khách đổi ý thì không đưa vào bản xuất, câu đã viết vẫn còn');
post('saveAnswer', on.token, { code: 'ON_TAMNHIN', answer: VISION_CHOICES[0], round: 'R1' });
var keepChoice = post; post = function (a, t, p) { return keepChoice(a, t, a === 'saveAnswer' && p.code === 'ON_TAMNHIN' ? Object.assign({}, p, { answer: VISION_CHOICES[0] }) : p); };
var res = answerAll(on);
post = keepChoice;
assert(res.codes.length === 48 && res.bad === 0 && progressOf(on) === '48/48', 'Online: lưu được đủ 48 câu khi khách chọn chia sẻ');
post('saveAnswer', on.token, { code: 'Q08', answer: 'Ca khó', answer_extra: 'Làm ngược quy trình', round: 'R1' });
assert(/Câu hỏi bổ sung: Ở ca đó[^\n]*\nTrả lời: Làm ngược quy trình/.test(buildCleanAnswersText_(on.client_id, 2, 'R1')), 'Online: bản xuất ghi đủ câu hỏi bổ sung và câu trả lời');
var raw = readTabAsObjects_(TABS.RESPONSES).filter(function (r) { return r.client_id === on.client_id; });
assert(raw.filter(function (r) { return Number(r.stage) === 1; }).length === 3, 'Dữ liệu vẫn lưu theo phần gốc');
assert(sub(on) === 'S3-PREWORK', 'Online: chưa gửi thì vẫn là lượt của khách');
assert(post('submitStage', on.token, { stage: 1, round: 'R1', codes: ['Q01A'] }).code === 'INVALID_STAGE', 'Online: không gửi riêng Phần 1 được');
var sent = post('submitStage', on.token, { stage: 2, round: 'R1', codes: res.codes });
assert(sent.ok && !sent.data.stages_locked.length && sub(on) === 'S3-SESSION2', 'Online: gửi một lần, chuyển ngay sang lượt chuyên gia');
assert(session(on).submitted_stages['2'] && post('saveAnswer', on.token, { code: 'Q01A', answer: 'Bổ sung', round: 'R1' }).ok, 'Online: gửi rồi vẫn bổ sung được khi chuyên gia hỏi thêm');
runOrchestrator_(60000);
var mail = env.sentEmails.filter(function (m) { return /bài phỏng vấn online/.test(m.subject); })[0];
assert(mail && /\[Q01A\]/.test(mail.body) && /\[Q25A\]/.test(mail.body) && /\[ON_NGANSACH\] Ngân sách/.test(mail.body), 'Online: email báo có đủ câu trả lời của cả bài');
journeyOnEvent_(on.client_id, 'SESSION2_DONE', {});
s = session(on);
assert(s.client.stages_locked.join() === '2' && s.questions.every(function (q) { return q.locked; }) && sub(on) === 'S3-WRITE', 'Online: chốt bài thì khóa hết, sang bước báo cáo');
assert(client(on).stages_locked.join() === '1,2,3' && session(on).client.stages_open.join() === '2', 'Online: chốt bài là khóa cả ba phần gốc, chưa tự mở Phần 4');
ccUpdateClient({ client_id: on.client_id, stages_open: [1, 2, 3, 4] });
s = session(on);
assert(s.client.stages_open.join() === '2,4' && s.questions.filter(function (q) { return q.stage === 4 && !q.locked; }).length === 6, 'Online: chuyên gia mở Phần 4 thì khách làm tiếp 6 câu');
assert(buildAllStagesAnswersText_(on.client_id, 'R1').split('[Q01A]').length === 2, 'Online: bản xuất không lặp câu');

// ---------- Online: 24 giờ tự chỉnh sửa ----------
var ed = ccCreateClient({ name: 'Khách Sửa', field: 'x', format: 'online' });
post('setBranch', ed.token, { branch: 'B' });
function save(c, code, text) { return post('saveAnswer', c.token, { code: code, answer: text, round: 'R1' }); }
function setUntil(c, ms) { resetExecutionCache_(); upsertRowByHeader_(TABS.STAGE_REVIEWS, { client_id: c.client_id, stage: 2, edit_until: ms === null ? '' : new Date(ms).toISOString() }, function (r) { return r.client_id === c.client_id && Number(r.stage) === 2; }); }
save(ed, 'Q26', 'Câu khách hay hỏi');
assert(!Object.keys(session(ed).edit_until).length, 'Chưa gửi thì chưa có hạn chỉnh sửa');
var s1 = post('submitStage', ed.token, { stage: 2, round: 'R1', codes: ['Q26'] }).data, hours = (Date.parse(s1.edit_until) - Date.parse(s1.submitted_at)) / 3600000;
assert(Math.abs(hours - 24) < 0.01 && session(ed).edit_until['2'] === s1.edit_until && !session(ed).client.stages_locked.length, 'Gửi xong: khách sửa được đúng 24 giờ');
setUntil(ed, Date.now() + 3600000);
assert(save(ed, 'Q26', 'Sửa lại').ok, 'Trong hạn: sửa được câu của Phần 3');
var s2 = post('submitStage', ed.token, { stage: 2, round: 'R1', codes: ['Q26'] }).data;
assert(Date.parse(s2.edit_until) - Date.now() < 3700000, 'Gửi lại không kéo dài hạn chỉnh sửa');
setUntil(ed, Date.now() - 1000);
s = session(ed);
assert(s.client.stages_locked.join() === '2' && s.questions.every(function (q) { return q.locked; }) && s.submitted_stages['2'], 'Hết hạn: bài khóa lại, vẫn ghi nhận đã gửi');
assert(save(ed, 'Q26', 'Muộn').code === 'STAGE_LOCKED' && post('submitStage', ed.token, { stage: 2, round: 'R1', codes: ['Q26'] }).code === 'STAGE_LOCKED', 'Hết hạn: không lưu, không gửi lại được');
assert(sub(ed) === 'S3-SESSION2' && !client(ed).stages_locked.length, 'Hết hạn sửa không tự chốt bài thay chuyên gia');
assert(post('admin:ccReopenAnswers', '', {}).ok === false, 'Mở lại cần mã PIN quản trị');
ccReopenAnswers({ client_id: ed.client_id, stage: 2 });
assert(save(ed, 'Q26', 'Bổ sung thêm').ok && Date.parse(session(ed).edit_until['2']) - Date.now() > 23 * 3600000, 'Chuyên gia hỏi thêm: mở lại 24 giờ');
setUntil(ed, null);
assert(Math.abs(Date.parse(session(ed).edit_until['2']) - Date.parse(s2.submitted_at) - 86400000) < 5000, 'Bài gửi trước khi có cột hạn: tính 24 giờ từ lúc gửi');
setUntil(ed, Date.now() - 1000);
ccUpdateClient({ client_id: ed.client_id, stages_open: [1, 2, 3, 4] });
s = session(ed);
assert(s.client.stages_open.join() === '2,4' && s.client.stages_locked.join() === '2' && save(ed, 'Q32', 'Phần 4').ok, 'Hết hạn bài đầu mà mở Phần 4: khách trả lời Phần 4 bình thường');
ccUpdateClient({ client_id: ed.client_id, stages_locked: [1, 2, 3] });
assert(!session(ed).edit_until['2'] && save(ed, 'Q26', 'x').code === 'STAGE_LOCKED', 'Chuyên gia đã chốt thì không còn khung chỉnh sửa');
ccUpdateClient({ client_id: ed.client_id, stages_locked: [] });
assert(save(ed, 'Q26', 'Được mở khóa').ok, 'Chuyên gia mở khóa lại trong Hồ sơ: khách sửa được tiếp');
var nx = ccCreateClient({ name: 'Khách Nối', field: 'x', format: 'online' });
var opened = ccCompleteAndOpenNextStage({ client_id: nx.client_id, stage: 2, round: 'R1' });
assert(opened.opened_stage === 4 && opened.stages_locked.join() === '1,2,3', 'Duyệt bài online và mở tiếp thì sang thẳng Phần 4');
var mod = ccCreateClient({ name: 'Khách Solo', field: 'x', format: 'online', template: 'v32-solo' });
post('setBranch', mod.token, { branch: 'A' });
codes = session(mod).questions.map(function (q) { return q.code; });
assert(has(codes, 'A1') && codes.indexOf('A1') < codes.indexOf('Q26'), 'Câu chuyên sâu đứng trước phần Nội dung');

// ---------- Gặp trực tiếp ----------
var me = ccCreateClient({ name: 'Khách Gặp', field: 'Tư vấn', format: 'meet' });
s = session(me);
assert(s.client.format === 'meet' && s.client.stages_open.join() === '1' && s.pending_branch_count === 4, 'Gặp trực tiếp: khách chỉ có 4 câu chuẩn bị');
post('setBranch', me.token, { branch: 'A' });
res = answerAll(me);
post('submitStage', me.token, { stage: 1, round: 'R1', codes: res.codes });
assert(res.codes.length === 4 && sub(me) === 'S3-SESSION1' && !Object.keys(session(me).edit_until).length, 'Gặp trực tiếp: gửi xong chờ duyệt, không có hạn 24 giờ');
var meetQs = session(me).questions, all2 = resolveClientQuestions_(client(me), getStaticBundle_(), { includeLive: true, stageFilter: 2 }).questions;
assert(['Q01A', 'Q03A', 'Q04A'].every(function (c) { return textOf(meetQs, c).question_self === ONLINE_QUESTION_TEXT[c].question && textOf(meetQs, c).follow_up; }), 'Gặp trực tiếp: 3 câu tự điền dùng lời mới, có câu hỏi bổ sung');
var seed = {}; getStaticBundle_().questions.forEach(function (q) { seed[q.code] = q; });
assert(textOf(meetQs, 'Q02A').question_self === seed.Q02A.question_self && !textOf(meetQs, 'Q02A').follow_up, 'Gặp trực tiếp: câu 2 giữ nguyên');
var bAll = resolveClientQuestions_(Object.assign({}, client(me), { branch: 'B' }), getStaticBundle_(), { includeLive: true, stageFilter: 2 }).questions;
var changed = all2.concat(bAll).filter(function (q) { return q.question_live !== seed[q.code].question_live; }).map(function (q) { return q.code; }).filter(function (c, i, l) { return l.indexOf(c) === i; }).sort().join();
assert(changed === 'Q07,Q08,Q10,Q12,Q16A,Q16B,Q17,Q20,Q22,Q25B' && textOf(all2, 'Q17').mode === 'live' && all2.length === 21, 'Gặp trực tiếp: trong buổi gặp chỉ đổi đúng 10 câu đã duyệt ' + changed);
assert(/xác nhận/.test(textOf(all2, 'Q09').probes.join()) && /Ngân sách/.test(textOf(all2, 'Q15').probes.join()) && seed.Q15.probes.length === textOf(all2, 'Q15').probes.length - 1, 'Gặp trực tiếp: ngân sách và người xác nhận nằm trong gợi ý hỏi sâu');
assert(/đã gửi trước/.test(textOf(all2, 'Q07').question_live) && !/\(/.test(textOf(all2, 'Q12').question_live + textOf(all2, 'Q08').question_live) && /trả phí thấp nhất/.test(textOf(all2, 'Q16A').probes.join()) && /trái chiều.*80%/.test(textOf(all2, 'Q13').probes.join()), 'Gặp trực tiếp: lời nhắc không lẫn vào câu hỏi, gợi ý hỏi sâu đủ ý');
var grow = { online: {}, meet: {} };
['online', 'meet'].forEach(function (f) { [3, 4].forEach(function (st) {
  resolveClientQuestions_(Object.assign({}, client(me), { format: f }), getStaticBundle_(), { includeLive: true, stageFilter: st }).questions.forEach(function (q) { grow[f][q.code] = q; });
}); });
assert(Object.keys(grow.meet).length === 12 && Object.keys(grow.meet).every(function (c) {
  var a = grow.meet[c], b = grow.online[c];
  return b && a.question_self === b.question_self && a.question_self === ONLINE_QUESTION_TEXT[c].question && a.self_follow === b.self_follow && !/\?/.test(a.self_hint) && a.probes.indexOf(a.self_follow) === -1;
}), 'Phần Nội dung, Tăng trưởng: hai hình thức chung lời, gợi ý không chứa câu hỏi');
assert(Object.keys(grow.meet).filter(function (c) { return !grow.meet[c].self_follow; }).join() === 'Q36' && grow.meet.Q36.min_words === 0, 'Câu 36 trả lời ngắn cũng được, 11 câu kia có câu hỏi bổ sung');
assert(Object.keys(ONLINE_QUESTION_TEXT).every(function (c) { return !/\?/.test(ONLINE_QUESTION_TEXT[c].hint || ''); }), 'Mọi gợi ý chỉ hướng dẫn cách trả lời');
assert(!/ON_/.test(buildAllStagesAnswersText_(me.client_id, 'R1')), 'Gặp trực tiếp: không có câu riêng của bài online');
var t = ccCompleteAndOpenNextStage({ client_id: me.client_id, stage: 1, round: 'R1', open_next: false });
assert(t.opened_stage === null && sub(me) === 'S3-SESSION2' && session(me).questions.length === 4, 'Gặp trực tiếp: duyệt xong, Phần 2 không hiện trên link');
ccSaveResponse({ client_id: me.client_id, stage: 2, round: 'R1', code: 'Q12', answer: 'Ghi trong buổi gặp' });
journeyOnEvent_(me.client_id, 'SESSION2_DONE', {});
assert(session(me).questions.length === 4 && client(me).stages_locked.join() === '1,2', 'Gặp trực tiếp: chốt buổi gặp, khách vẫn không thấy phần ghi chép');
assert(/Ghi trong buổi gặp/.test(buildAllStagesAnswersText_(me.client_id, 'R1')), 'Gặp trực tiếp: bản xuất có câu ghi trong buổi gặp');
var m2 = ccCreateClient({ name: 'Khách cũ', field: 'x' });
assert(client(m2).format === 'meet' && ccCompleteAndOpenNextStage({ client_id: m2.client_id, stage: 1, round: 'R1' }).opened_stage === 2, 'Không chọn hình thức: giữ đúng cách cũ');

// ---------- Đổi giữa chừng ----------
var sw = ccCreateClient({ name: 'Khách Đổi', field: 'x', format: 'meet' });
post('setBranch', sw.token, { branch: 'A' });
res = answerAll(sw);
post('submitStage', sw.token, { stage: 1, round: 'R1', codes: res.codes });
ccUpdateClient({ client_id: sw.client_id, format: 'online', stages_open: [1], stages_locked: [1] });
s = session(sw);
assert(shownIn(s.questions).length === 37 && Object.keys(s.responses).length === 3 && !s.questions[0].locked && !s.submitted_stages['2'] && sub(sw) === 'S3-PREWORK', 'Đổi sang online: giữ 4 câu đã trả lời, mở tiếp phần còn lại');
assert(/\[Q02A\][^\n]*\nTrả lời: Trả lời Q02A/.test(buildCleanAnswersText_(sw.client_id, 2, 'R1')) && /Trả lời Q02A/.test(buildAiDossier_(sw.client_id, false).text || buildAiDossier_(sw.client_id, false)), 'Đổi sang online: câu 2 đã trả lời vẫn tới chuyên gia');
assert(/Tiến độ tự điền: 3\/37/.test(buildCleanAnswersText_(sw.client_id, 2, 'R1')), 'Đổi sang online: tiến độ chỉ tính 37 câu của bài');
assert(post('saveAnswer', sw.token, { code: 'ON_NGANSACH', answer: '10 triệu', round: 'R1' }).ok, 'Online: lưu được câu ngân sách');
post('saveAnswer', sw.token, { code: 'Q05', answer: 'Đã trả lời online', round: 'R1' });
ccUpdateClient({ client_id: sw.client_id, format: 'meet' });
s = session(sw);
assert(s.questions.length === 4 && s.client.stages_open.join() === '1' && s.submitted_stages['1'] &&
  readTabAsObjects_(TABS.RESPONSES).some(function (r) { return r.client_id === sw.client_id && r.code === 'Q05' && r.answer; }), 'Đổi lại gặp trực tiếp: câu đã trả lời online vẫn còn cho buổi gặp');
assert(!session(sw).questions.some(function (q) { return /^ON_/.test(q.code); }) && /10 triệu/.test(buildCleanAnswersText_(sw.client_id, 2, 'R1')), 'Đổi lại gặp trực tiếp: khách không thấy câu online, chuyên gia vẫn đọc được');
ccUpdateClient({ client_id: on.client_id, format: 'meet' });
assert(client(on).stages_open.join() === '1,2,3,4' && client(on).stages_locked.join() === '1,2,3', 'Đã chốt rồi thì đổi hình thức không động tới phần nào');
ccUpdateClient({ client_id: me.client_id, name: 'Tên mới', format: 'meet' });
assert(client(me).stages_open.join() === '1', 'Lưu hồ sơ mà không đổi hình thức: không mở thêm gì');

// ---------- Từ đăng ký ----------
function lead(name, phone, email) { return ccCreateLead({ name: name, phone: phone, email: email, need: 'Cần tư vấn thương hiệu', source: 'ZALO' }).lead_id; }
var l1 = lead('Lê Online', '0901112223', 'le@example.com');
ccLeadDecide({ lead_id: l1, outcome: 'QUALIFIED', format: 'online' });
runOrchestrator_(60000);
mail = env.sentEmails.filter(function (m) { return m.to === 'le@example.com'; }).pop();
assert(mail && /phỏng vấn online/.test(mail.body) && !/lịch hẹn|90 phút/.test(mail.body), 'Đăng ký online: email mời không nhắc lịch hẹn');
var view = buildLeadPublicView_(getLead_(l1));
assert(view.format === 'online' && !view.booking_url, 'Đăng ký online: trang thanh toán không có nút đặt lịch');
var paid = ccLeadMarkPaid({ lead_id: l1 });
assert(client(paid).format === 'online' && client(paid).stages_open.join() === '1,2,3', 'Đăng ký online: nhận tiền xong tạo đúng hồ sơ online');
mail = env.sentEmails.filter(function (m) { return m.to === 'le@example.com'; }).pop();
assert(/Bài phỏng vấn online/.test(mail.body) && !/buổi gặp|Chuẩn bị/.test(mail.subject + mail.body), 'Đăng ký online: email chào không nhắc buổi gặp');
// ---------- Khách tự chọn hình thức trên form ----------
function form(name, phone, email, fmt) { return dispatchLeadAction_('submit', '', { name: name, phone: phone, email: email, source: 'WEBSITE', format: fmt, answers: { q2: 'Muốn rõ định vị' } }); }
function byMail(m) { return readLeads_().filter(function (l) { return l.email === m; })[0]; }
form('Ngô Chọn', '0907770001', 'chon@example.com', 'online');
assert(byMail('chon@example.com').format === 'online' && buildLeadsSnapshot_().items.filter(function (l) { return l.email === 'chon@example.com'; })[0].format === 'online', 'Form: lựa chọn online vào hồ sơ đăng ký và hiện trong admin');
form('Ngô Chọn', '0907770001', 'chon@example.com', 'meet');
assert(byMail('chon@example.com').format === 'meet', 'Form: chưa duyệt mà đăng ký lại thì theo lựa chọn mới');
ccLeadDecide({ lead_id: byMail('chon@example.com').lead_id, outcome: 'QUALIFIED' });
assert(byMail('chon@example.com').format === 'meet', 'Form: duyệt mà không đổi thì giữ lựa chọn của khách');
form('Ngô Chọn Hai', '0907770001', 'chon@example.com', 'online');
var rs = buildLeadsSnapshot_().items.filter(function (l) { return l.email === 'chon@example.com'; })[0];
assert(rs.format === 'meet' && rs.resubmitted_format === 'Online' && rs.resubmitted_name === 'Ngô Chọn Hai', 'Form: đã mời thanh toán thì chỉ báo lựa chọn mới, không tự đổi');
var won = ccLeadMarkPaid({ lead_id: rs.lead_id });
assert(client(won).format === 'meet' && client(won).stages_open.join() === '1', 'Form: nhận tiền xong tạo hồ sơ đúng hình thức');
form('Đỗ Cũ', '0907770002', 'cu@example.com');
form('Đỗ Lạ', '0907770003', 'la@example.com', 'abc');
assert(byMail('cu@example.com').format === '' && byMail('la@example.com').format === '', 'Form: thiếu hoặc sai hình thức thì để trống cho chuyên gia chọn');
var l2 = lead('Trần Gặp', '0904445556', 'tran@example.com');
ccLeadDecide({ lead_id: l2, outcome: 'QUALIFIED', format: 'meet' });
paid = ccLeadMarkPaid({ lead_id: l2, format: 'online' });
assert(client(paid).format === 'online', 'Đổi ý lúc xác nhận tiền: theo lựa chọn sau cùng');
env.sentEmails.length = 0;
jobReminderPrework_({ client_id: paid.client_id });
assert(env.sentEmails.length === 1 && /phỏng vấn online/.test(env.sentEmails[0].subject) && !/buổi gặp/.test(env.sentEmails[0].body), 'Email nhắc đúng hình thức');

// ---------- Sheet thật chưa có cột mới ----------
env = resetGasMock(); setupWorkbook(); setAdminPin_('246810'); upgradeToV5_();
[TABS.CLIENTS, TABS.LEADS].forEach(function (n) {
  var sh = getActiveSpreadsheet_().getSheetByName(n), h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], i = h.indexOf('format');
  sh.getRange(1, i + 1, 1, 1).setValues([['']]);
});
resetExecutionCache_();
var fresh = ccCreateClient({ name: 'Cột mới', field: 'x', format: 'online' });
assert(client(fresh).format === 'online', 'Sheet chưa có cột hình thức: tự thêm cột rồi ghi');

print('\n==============================\nFORMATS TESTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed) throw new Error('Có kiểm thử lỗi');
