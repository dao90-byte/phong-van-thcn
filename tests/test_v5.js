/**
 * test_v5.js — Kiểm thử v5 "COS tự lái": hành trình Stage 3, động cơ Jobs, AI giả lập (mock),
 * AI thật qua Claude API giả lập (UrlFetchApp), Gate G2 + hoàn tác, lựa chọn của khách, ngân sách, văn bản dài.
 * Chạy: jsc tests/test_v5.js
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
function callPost(action, token, payload) {
  return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: action, token: token, payload: payload || {} }) } }).getContent());
}
function callAdmin(action, payload) {
  return JSON.parse(doPost({ postData: { contents: JSON.stringify({ action: 'admin:' + action, admin_pin: '246810', payload: payload || {} }) } }).getContent());
}
function setConfig(k, v) {
  upsertRowByHeader_(TABS.CONFIG, { key: k, value: v }, function (r) { return String(r.key || '').trim() === k; });
  clearStaticCache_();
}
function forceDue() {
  readJobs_().forEach(function (j) {
    if (j.status === 'queued') updateJob_(j.job_id, { run_at: '2000-01-01T00:00:00.000Z' });
  });
}
function tickAll(n) {
  var total = 0;
  for (var i = 0; i < (n || 6); i++) {
    forceDue();
    var st = runOrchestrator_(60000);
    total += st.processed || 0;
    if (!st.processed) break;
  }
  return total;
}
function sub(cid) { var j = getJourney_(cid); return j ? j.substate : ''; }
function answerStage(token, stage, text) {
  var s = callPost('getSession', token, {});
  s.data.questions.filter(function (q) { return q.stage === stage; }).forEach(function (q, i) {
    callPost('saveAnswer', token, { code: q.code, stage: stage, answer: text + ' câu ' + (i + 1) + ': năm 2025 tôi giúp 12 khách tăng 30% doanh thu.' });
  });
}

// ==================== 1. Khởi tạo V3.2 + 4 Specialized Modules (A/B/C/D) ====================
var env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
var soloClient = ccCreateClient({ name: 'Khách Solo', field: 'Luật', template: 'v32-solo' });
var up1 = upgradeToV5_();
var up2 = upgradeToV5_();
assert(up1.journeyCreated === 0 && up2.journeyCreated === 0,
  'Khách tạo sau khi đã có tab Journey được gắn hành trình ngay khi tạo (không cần nâng cấp lại)');
assert(sub(soloClient.client_id) === 'S3-PREWORK', 'Khách template v32-solo → hành trình S3-PREWORK');
['Journey', 'Jobs', 'AiRuns', 'AiSteps', 'Evidence', 'Artifacts', 'Gates', 'Pipelines', 'GatePolicy'].forEach(function (t) {
  assert(Boolean(env.ss.getSheetByName(t)), 'Tạo tab ' + t);
});
assert(getPipelineSteps_('S3_DIAGNOSIS').length === 7 && getPipelineSteps_('S3_BRIEF').length === 1 && getPipelineSteps_('LIVE_TAG').length === 1,
  'Seed Pipelines: S3_DIAGNOSIS 7 bước (gồm module_d), S3_BRIEF 1 bước, LIVE_TAG 1 bước');
assert(setupWorkbook().pipelinesAdded === 0, 'Seed Pipelines idempotent (khóa ghép pipeline_id/step_key)');
var schemaOk = getPipelineSteps_('S3_DIAGNOSIS').every(function (s) {
  return s.schema && s.schema.type === 'object' && s.schema.additionalProperties === false && s.model === 'claude-opus-5-5';
});
assert(schemaOk, 'Mỗi bước có schema JSON (additionalProperties:false) và model claude-opus-5-5');

// Khách tạo trước khi có tab Journey → upgradeToV5_ gắn hành trình S3-PREWORK
var env0 = resetGasMock();
setupWorkbook();
env0.ss.deleteSheet && env0.ss.deleteSheet(env0.ss.getSheetByName('Journey'));
var preJourney = !env0.ss.getSheetByName('Journey');
if (preJourney) {
  var old = ccCreateClient({ name: 'Trước nâng cấp', field: 'Y khoa', template: 'v32' });
  var upOld = upgradeToV5_();
  assert(upOld.journeyCreated === 1 && sub(old.client_id) === 'S3-PREWORK', 'upgradeToV5_ gắn hành trình S3-PREWORK cho khách V3.2 có sẵn');
}

// ==================== 2. Khách mới mặc định V3.2 + cổng khách ====================
env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
setConfig('ai_mode', 'mock');
var c = ccCreateClient({ name: 'Nguyễn Thu Hà', field: 'Coaching lãnh đạo', salutation: 'chị', email: 'ha@example.com' });
var cid = c.client_id;
var tok = c.token;
assert(findClientById_(cid).template === 'v32', 'Khách mới mặc định template v32 (Config default_template)');
assert(sub(cid) === 'S3-PREWORK', 'Khách mới → S3-PREWORK');
assert(readJobs_().some(function (j) { return j.type === 'reminder_prework' && j.client_id === cid; }), 'Hẹn việc nhắc phần Chuẩn bị');
var sess = callPost('getSession', tok, {});
assert(sess.ok && sess.data.stage_titles[1] === 'Chuẩn bị trước buổi gặp' && sess.data.stage_titles[2].indexOf('Khám phá') === 0,
  'Cổng khách nhận tên phần theo template v32 (4 phần gộp Buổi 1+2)');
assert(sess.data.questions.every(function (q) { return q.stage === 1; }), 'Cổng khách chỉ thấy phần Chuẩn bị');
assert(sess.data.report === null, 'Chưa có báo cáo → report = null');
callPost('saveConsent', tok, { consent_version: 'v3.2' });
callPost('setBranch', tok, { branch: 'A' });
answerStage(tok, 1, 'Chuẩn bị');
var subRes = callPost('submitStage', tok, { stage: 1 });
assert(subRes.ok, 'Khách nộp phần Chuẩn bị');
var cAfter = findClientById_(cid);
assert(sub(cid) === 'S3-BRIEF' && cAfter.stages_open.join() === '1' && cAfter.stages_locked.join() === '1',
  'Nộp Chuẩn bị → AI soạn Brief, khóa Chuẩn bị chờ chuyên gia duyệt (KHÔNG tự mở phần 2)');
assert(readAiRuns_(cid).some(function (r) { return r.pipeline === 'S3_BRIEF' && r.status === 'queued'; }), 'Tạo lượt chạy S3_BRIEF');

// ==================== 3. Động cơ + AI giả lập ====================
tickAll(4);
var brief = getLatestArtifact_(cid, 'brief');
assert(brief && brief.content.indexOf('## Tóm tắt') === 0, 'AI giả lập soạn Pre-call Brief (Artifacts)');
assert(sub(cid) === 'S3-SESSION1', 'Brief xong → S3-SESSION1');
var reminderJob = readJobs_().filter(function (j) { return j.type === 'reminder_prework'; })[0];
assert(reminderJob.status === 'done' && !env.sentEmails.some(function (m) { return m.subject.indexOf('Nhắc nhẹ') !== -1; }),
  'Việc nhắc chạy nhưng không gửi vì khách đã nộp');

var ev1 = callAdmin('ccJourneyEvent', { client_id: cid, event: 'SESSION1_DONE' });
cAfter = findClientById_(cid);
assert(ev1.ok && sub(cid) === 'S3-SESSION2' && cAfter.stages_open.join() === '1,2' && cAfter.stages_locked.join() === '1',
  'Chuyên gia duyệt mở phần Khám phá & Chẩn đoán (gộp Buổi 1+2) → stages_open = 1,2');
ccSaveLiveNotes({ client_id: cid, stage: 2, round: 'R1', mode: 'raw', text: 'Khách kể ca chuyển đổi đội sales 2024, tăng 40% chốt đơn.' });
var ev2 = callAdmin('ccJourneyEvent', { client_id: cid, event: 'SESSION2_DONE' });
assert(ev2.ok && sub(cid) === 'S3-ANALYSIS', 'Xong Buổi 2 → AI chẩn đoán (S3-ANALYSIS)');
var mailsBefore = env.sentEmails.length;
tickAll(6);
var runD = readAiRuns_(cid).filter(function (r) { return r.pipeline === 'S3_DIAGNOSIS'; })[0];
assert(runD && runD.status === 'done', 'Pipeline S3_DIAGNOSIS chạy xong 6 bước');
var runDSteps = readAiSteps_(runD.run_id);
assert(runDSteps.every(function (s) { return s.status === 'done' || s.status === 'skipped'; }) &&
  runDSteps.filter(function (s) { return s.step_key === 'module_d'; })[0].status === 'skipped' &&
  runDSteps.filter(function (s) { return s.step_key !== 'module_d'; }).every(function (s) { return s.status === 'done'; }),
  'Khách chưa bật Module D: bước module_d tự skipped, 6 bước còn lại done');
var evs = readEvidence_(cid).filter(function (e) { return e.status === 'active'; });
assert(evs.length >= 2 && evs[0].evidence_id === 'E-001' && V5_EVIDENCE_CODES.indexOf(evs[0].code) !== -1,
  'Evidence Log đánh số E-001… với mã V3.2');
var rep = getLatestArtifact_(cid, 'report');
assert(rep && rep.status === 'draft' && rep.content.indexOf('## 1. Executive Summary') === 0 &&
  rep.content.indexOf('Bảng điểm sẵn sàng') !== -1 &&
  rep.content.indexOf('Worldview & Vision Synthesis') === -1 &&
  rep.content.indexOf('Worldview & Vision Diagnostic Profile') === -1,
  'Báo cáo 8 phần + bảng điểm 8 chiều (bản nháp, không lẫn Module D khi chưa bật)');
var repData = JSON.parse(rep.data_json);
assert(typeof repData.weighted === 'number' && repData.weighted > 0 && repData.weighted <= 5, 'Điểm tổng có trọng số tính trong code');
assert(sub(cid) === 'S3-REPORT-READY', 'Báo cáo xong → chờ G2 (ONE_TAP mặc định)');
assert(env.sentEmails.length > mailsBefore && env.sentEmails[env.sentEmails.length - 1].subject.indexOf('Báo cáo chẩn đoán đã sẵn sàng') !== -1,
  'Email báo chuyên gia khi báo cáo sẵn sàng');

var snap = ccLoadSnapshot();
assert(snap.v5.enabled && snap.v5.ai_mode === 'mock' && snap.v5.journey[cid].substate === 'S3-REPORT-READY',
  'Snapshot có phần v5 (hành trình, chế độ AI)');
assert(snap.v5.today.tasks.some(function (t) { return t.client_id === cid && t.action === 'review_report'; }),
  'Màn Hôm nay có việc "Đọc & duyệt báo cáo"');
var aiView = callAdmin('ccGetAiView', { client_id: cid });
assert(aiView.ok && aiView.data.report && aiView.data.brief && aiView.data.evidence.length === evs.length && aiView.data.qa && aiView.data.qa.pass === true,
  'ccGetAiView trả báo cáo, brief, evidence, kết quả QA');

// ==================== 4. G2 + hoàn tác + email khách + khách chọn hướng ====================
var g = callAdmin('ccDecideGate', { client_id: cid, gate: 'G2', decision: 'PASS', rationale: 'Đã đọc kỹ' });
assert(g.ok && sub(cid) === 'S3-REPORT-SENT' && getLatestArtifact_(cid, 'report').status === 'sent', 'G2 PASS → gửi báo cáo cho khách');
var s2 = callPost('getSession', tok, {});
assert(s2.data.report && s2.data.report.content.indexOf('Executive Summary') !== -1 && s2.data.report.options.length === 4,
  'Cổng khách thấy báo cáo + 4 lựa chọn');
var undo = callAdmin('ccUndoGate', { gate_id: g.data.gate_id });
assert(undo.ok && sub(cid) === 'S3-REPORT-READY' && callPost('getSession', tok, {}).data.report === null, 'Hoàn tác G2 → thu hồi báo cáo');
assert(readJobs_().filter(function (j) { return j.type === 'send_report_email'; }).every(function (j) { return j.status === 'cancelled'; }),
  'Hoàn tác hủy email gửi khách đang chờ');
var undoAgain = callAdmin('ccUndoGate', { gate_id: g.data.gate_id });
assert(!undoAgain.ok, 'Không hoàn tác lần 2');
var g2 = callAdmin('ccDecideGate', { client_id: cid, gate: 'G2', decision: 'PASS' });
tickAll(2);
assert(env.sentEmails.some(function (m) { return m.to === 'ha@example.com' && m.subject.indexOf('Báo cáo chẩn đoán') !== -1; }),
  'Email báo khách khi báo cáo được duyệt (sau thời gian chờ hoàn tác)');
// Xuất Google Docs + PDF (tự động khi G2 PASS) + đính kèm PDF vào email khách
var repArt = getLatestArtifact_(cid, 'report');
assert(readJobs_().some(function (j) { return j.type === 'export_doc' && j.client_id === cid && j.status === 'done'; }),
  'G2 PASS → việc export_doc chạy xong');
assert(/docs\.google\.com\/document\/d\//.test(repArt.doc_url) && /drive\.google\.com\/file\/d\//.test(repArt.pdf_url) && repArt.pdf_file_id,
  'Báo cáo có link Google Docs + PDF trong tab Artifacts');
var docObj = __docs[docIdFromUrl_(repArt.doc_url)];
var docEls = docObj.getBody()._els.filter(function (e) { return !e.removed; });
assert(docObj._saved && docEls.some(function (e) { return e.heading === 'H1' || e.heading === 'H2'; }) && docEls.some(function (e) { return e.kind === 'list'; }),
  'Doc dựng từ markdown: có tiêu đề, danh sách');
assert(docEls.every(function (e) { return String(e.text || '').indexOf('**') === -1 && !/^#+\s/.test(String(e.text || '')); }),
  'Doc không còn ký hiệu markdown thô (**, #)');
var mailRep = env.sentEmails.filter(function (m) { return m.to === 'ha@example.com' && m.subject.indexOf('Báo cáo chẩn đoán') !== -1; }).pop();
assert(mailRep && mailRep.options.attachments && mailRep.options.attachments.length === 1 && /\.pdf$/.test(mailRep.options.attachments[0].getName()),
  'Email báo cáo gửi khách có đính kèm PDF');
var oldPdfId = repArt.pdf_file_id;
var reExp = callAdmin('ccExportReportDoc', { client_id: cid });
assert(reExp.ok && reExp.data.pdf_file_id !== oldPdfId && DriveApp.getFileById(oldPdfId)._trashed === true,
  'Xuất lại → bản mới, bản PDF cũ vào thùng rác');
var briefExp = callAdmin('ccExportReportDoc', { client_id: cid, type: 'brief' });
assert(briefExp.ok && briefExp.data.doc_url && callAdmin('ccGetAiView', { client_id: cid }).data.brief.doc_url === briefExp.data.doc_url,
  'Xuất Brief ra Docs; ccGetAiView trả link');
assert(callAdmin('ccGetAiView', { client_id: cid }).data.brief.data && Array.isArray(callAdmin('ccGetAiView', { client_id: cid }).data.brief.data.verify_questions),
  'ccGetAiView trả dữ liệu Brief có cấu trúc (câu cần xác minh) cho Live Copilot');
var noRep = ccCreateClient({ name: 'Chưa Báo Cáo', field: 'Y tế' });
assert(!callAdmin('ccExportReportDoc', { client_id: noRep.client_id }).ok, 'Chưa có báo cáo → báo lỗi rõ, không tạo file');

// Live Copilot: ghi chú gắn mã V3.2
var copNote = callAdmin('ccSaveLiveNotes', { client_id: cid, stage: 2, round: 'R1', mode: 'coded', code: 'Q05', tag: 'V', text: 'Khách nói: "chị ấy luôn trả lời trong 2 giờ"' });
assert(copNote.ok && copNote.data.notes[0].tag === 'V' && copNote.data.notes[0].code === 'Q05', 'Ghi chú Copilot lưu mã V3.2 (V) gắn câu Q05');
var badTag = callAdmin('ccSaveLiveNotes', { client_id: cid, stage: 2, round: 'R1', mode: 'raw', tag: 'XX', text: 'abc' });
assert(badTag.ok && badTag.data.notes[0].tag === 'RAW', 'Mã lạ → RAW');
var pinEv = callAdmin('ccSaveEvidence', { client_id: cid, claim: 'Khách nói: "chị ấy luôn trả lời trong 2 giờ"', code: 'V', source: 'Buổi gặp', source_ref: 'Q05', confidence: 'Trung bình', next_action: 'Giữ nguyên' });
assert(pinEv.ok && readEvidence_(cid).some(function (e) { return e.evidence_id === pinEv.data.evidence_id && e.origin === 'human'; }),
  'Ghi chú → Bằng chứng (origin human, không bị AI chạy lại xóa)');

var badDec = callPost('recordDecision', tok, { decision: 'XYZ' });
assert(!badDec.ok, 'Từ chối lựa chọn không hợp lệ');
var dec = callPost('recordDecision', tok, { decision: 'PROCEED' });
assert(dec.ok && sub(cid) === 'S4-RECEIVED' && getJourney_(cid).client_decision === 'PROCEED', 'Khách chọn Đi tiếp → S4-RECEIVED');
assert(callPost('getSession', tok, {}).data.report.decision === 'PROCEED', 'Cổng khách nhớ lựa chọn');
var hold = decideGate_({ client_id: cid, gate: 'G2', decision: 'HOLD', rationale: 'Thiếu VoC' });
assert(sub(cid) === 'S3-HOLD', 'G2 HOLD → S3-HOLD');

// ==================== 5. Copilot gắn mã ghi chú (mock) ====================
var tag = callAdmin('ccTagLiveNotes', { client_id: cid, notes: [{ index: 1, text: 'Tôi rất tận tâm' }, { index: 2, text: 'Năm 2024 doanh thu tăng 35% nhờ quy trình mới cho 8 khách doanh nghiệp' }] });
assert(tag.ok && tag.data.items.length === 2 && tag.data.items[0].needs_pinning === true && tag.data.items[1].code === 'F2',
  'Gắn mã ghi chú: nhận định chung chung cần Evidence Pinning, có số liệu → F2');

// ==================== 5b. Bộ V3.2 đủ 5 phần (Q26–Q37) ====================
var seedCodes = getSeedQuestionsV32_().map(function (q) { return q.code; });
['Q26', 'Q27', 'Q28', 'Q29', 'Q30', 'Q31', 'Q32', 'Q33', 'Q34', 'Q35', 'Q36', 'Q37'].forEach(function (code) {
  assert(seedCodes.indexOf(code) !== -1, 'Bộ V3.2 có ' + code);
});
assert(getSeedQuestionsV32_().filter(function (q) { return q.stage === 3; }).length === 6 &&
  getSeedQuestionsV32_().filter(function (q) { return q.stage === 4; }).length === 6, 'Nội dung (phần 3) 6 câu, Tăng trưởng (phần 4) 6 câu');
var sess5 = callPost('getSession', tok, {});
assert(sess5.data.stage_titles[3].indexOf('Nội dung') === 0 && sess5.data.stage_titles[4].indexOf('Rà soát') === 0, 'Cổng khách có tên phần Nội dung & Rà soát');
assert(sess5.data.report && sess5.data.report.scope_max_stage === 2, 'Báo cáo cho cổng khách ghi phạm vi (v32: tới phần 2 gộp Buổi 1–2) để phần 3–4 vẫn trả lời được');
var dos = buildAiDossier_(cid, false);
assert(dos.text.indexOf('Q26') === -1 && dos.text.indexOf('Q37') === -1, 'Hồ sơ chẩn đoán Stage 3 không liệt kê Q26–Q37 là "thiếu"');
var c3 = callAdmin('ccCompleteAndOpenNextStage', { client_id: cid, stage: 3 });
assert(c3.ok && c3.data.opened_stage === 4 && findClientById_(cid).stages_open.indexOf(4) !== -1, 'v32: chốt phần 3 → mở phần 4');
var c4 = callAdmin('ccCompleteAndOpenNextStage', { client_id: cid, stage: 4 });
assert(c4.ok && c4.data.opened_stage === null, 'v32: phần 4 là phần cuối');
var solo4 = ccCreateClient({ name: 'Solo Module A', field: 'Luật', template: 'v32-solo' });
var soloSess = handleGetSession_(findClientById_(solo4.client_id), {});
assert(soloSess.ok && solo4.client.template === 'v32-solo' &&
  resolveClientQuestions_(findClientById_(solo4.client_id), getStaticBundle_(), { stageFilter: 2, includeLive: true }).questions.some(function (q) { return q.code === 'A1'; }),
  'Template v32-solo kèm 8 câu Module A (A1–A8) ở phần Khám phá & Chẩn đoán (stage 2)');
// Sheet đã có template v32 bản cũ 3 phần → setup nâng 1 lần sang 4 phần mới, không đụng lần 2
upsertRowByHeader_(TABS.TEMPLATES, {
  codes: getSeedQuestionsV32_().filter(function (q) { return q.stage <= 2; }).map(function (q) { return q.code; }).join('|'),
  stage_titles: 'Chuẩn bị trước buổi gặp|Buổi 1 – Con người & năng lực|Buổi 2 – Khách hàng, định vị & kinh doanh'
}, function (r) { return String(r.template_id) === 'v32'; });
var upA = setupWorkbook();
var tplRow = readTabAsObjects_(TABS.TEMPLATES).filter(function (r) { return String(r.template_id) === 'v32'; })[0];
assert(upA.v32TemplateUpgraded === true && parsePipeList_(tplRow.stage_titles).length === 4 && parsePipeList_(tplRow.codes).indexOf('Q37') !== -1,
  'Nâng template v32 cũ sang 4 phần chuẩn (gộp Buổi 1+2 + Q26–Q37)');
assert(setupWorkbook().v32TemplateUpgraded === false, 'Nâng template v32 chỉ chạy 1 lần');

// ==================== 6. AI thật qua Claude API giả lập (Batch) + QA thử lại ====================
env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
setConfig('ai_mode', 'live');
var noKeyClient = ccCreateClient({ name: 'Chưa Có Khóa', field: 'Tài chính', template: 'v32' });
callAdmin('ccJourneyEvent', { client_id: noKeyClient.client_id, event: 'RUN_DIAGNOSIS' });
tickAll(2);
assert(sub(noKeyClient.client_id) === 'S3-AI-ERROR' && getJourney_(noKeyClient.client_id).note.indexOf('khóa Claude API') !== -1,
  'Chưa đặt khóa API → AI lỗi rõ ràng, không treo');
assert(ccLoadSnapshot().v5.today.tasks.some(function (t) { return t.client_id === noKeyClient.client_id && t.tone === 'red'; }),
  'Lỗi AI hiện trên màn Hôm nay');

env.propsStore[PROP_KEYS.ANTHROPIC_API_KEY] = 'sk-ant-test';
var live = ccCreateClient({ name: 'Lê Minh Quân', field: 'Kiến trúc', template: 'v32', salutation: 'anh' });
var lid = live.client_id;
ccSaveResponse && ccSaveResponse({ client_id: lid, round: 'R1', stage: 1, code: 'Q01A', answer: 'Tôi thiết kế 20 công trình nhà phố, 5 năm kinh nghiệm.' });

var api = { batches: {}, seq: 0, posts: [], qaCalls: 0 };
var fakeCtx = { client: { salutation: 'anh' }, displayName: 'Lê Minh Quân', answered: [{ code: 'Q', answer: 'Tôi thiết kế 20 công trình' }] };
function fakeMessage(key) {
  var out = mockStepOutput_(key, fakeCtx, {});
  if (key === 'qa') { api.qaCalls++; if (api.qaCalls === 1) out = { pass: false, issues: [{ severity: 'high', part_no: 2, issue: 'Số liệu không có nguồn', fix: 'Bỏ số liệu' }] }; }
  return { type: 'message', role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }],
    usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 } };
}
__urlFetchHandler = function (url, opts) {
  if (opts.headers['x-api-key'] !== 'sk-ant-test' || opts.headers['anthropic-version'] !== '2026-10-21') return { code: 401, body: { error: { message: 'bad headers' } } };
  if (/\/messages\/batches$/.test(url) && opts.method === 'post') {
    var body = JSON.parse(opts.payload);
    api.posts.push(body);
    var id = 'msgbatch_' + (++api.seq);
    api.batches[id] = body.requests.map(function (r) { return r.custom_id; });
    return { body: { id: id, processing_status: 'in_progress' } };
  }
  var m = url.match(/\/messages\/batches\/(msgbatch_\d+)$/);
  if (m) return { body: { id: m[1], processing_status: 'ended', results_url: 'https://api.anthropic.com/v1/messages/batches/' + m[1] + '/results' } };
  var r = url.match(/\/messages\/batches\/(msgbatch_\d+)\/results$/);
  if (r) return { body: api.batches[r[1]].map(function (k) { return JSON.stringify({ custom_id: k, result: { type: 'succeeded', message: fakeMessage(k) } }); }).join('\n') };
  return { code: 404, body: { error: { message: 'not found ' + url } } };
};
callAdmin('ccJourneyEvent', { client_id: lid, event: 'RUN_DIAGNOSIS' });
tickAll(20);
var lrun = readAiRuns_(lid).filter(function (r) { return r.pipeline === 'S3_DIAGNOSIS'; })[0];
assert(lrun.status === 'done', 'Pipeline chạy xong qua Message Batches API');
var first = api.posts[0];
assert(first.requests.length === 2 && first.requests.map(function (r) { return r.custom_id; }).sort().join() === 'cases,evidence',
  'Gom 2 bước độc lập (evidence, cases) vào cùng một batch');
var p0 = first.requests[0].params;
assert(p0.model === 'claude-opus-5-5' && p0.output_config.format.type === 'json_schema' && p0.output_config.effort &&
  p0.system[0].cache_control && p0.fallbacks === undefined && p0.temperature === undefined,
  'Request: model, effort, json_schema, cache tri thức nền; không gửi fallbacks trong batch, không temperature');
assert(p0.messages[0].content[0].text.indexOf('Lê Minh Quân') !== -1, 'Hồ sơ khách có trong đầu vào AI');
assert(lrun.qa_retries === 1 && api.qaCalls === 2, 'QA không đạt → viết lại báo cáo + kiểm tra lại đúng 1 lần');
assert(getLatestArtifact_(lid, 'report').version === 2, 'Báo cáo bản 2 sau khi sửa lỗi QA');
var reportReq = api.posts.filter(function (b) { return b.requests.some(function (r) { return r.custom_id === 'report'; }); });
assert(reportReq.length === 2 && JSON.stringify(reportReq[1]).indexOf('Số liệu không có nguồn') !== -1, 'Lần viết lại có danh sách lỗi QA');
assert(lrun.cost_usd > 0 && lrun.input_tokens > 0, 'Ghi token + chi phí (giá Batch giảm 50%)');
var expectStep = computeAiCost_('claude-opus-5-5', { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 2000 }, true);
assert(Math.abs(expectStep - (1000 * 4 + 2000 * 0.4 + 500 * 20) / 1e6 * 0.5) < 1e-9, 'Công thức chi phí: đầu vào, cache đọc 10%, đầu ra, batch 50%');
assert(sub(lid) === 'S3-REPORT-READY', 'Khách LEGACY chạy AI chẩn đoán → chờ G2');

// Gọi trực tiếp (Copilot) bật fallback
__urlFetchHandler = function (url, opts) {
  var b = JSON.parse(opts.payload);
  api.direct = { headers: opts.headers, body: b };
  return { body: { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ items: [{ note_index: 1, code: 'O', confidence: 'Cao', needs_pinning: false, pinning_question: '' }] }) }], usage: { input_tokens: 10, output_tokens: 5 } } };
};
var t2 = aiTagLiveNotes_(lid, [{ index: 1, text: 'Quan sát: khách nói rất tự tin' }]);
assert(t2.length === 1 && api.direct.body.fallbacks === 'default' && api.direct.headers['anthropic-beta'] === 'server-side-fallback-2026-07-01',
  'Gọi trực tiếp có fallbacks:"default" + beta header');

// Từ chối (refusal) → lỗi rõ ràng
__urlFetchHandler = function () { return { body: { stop_reason: 'refusal', content: [], usage: {} } }; };
var refusalErr = '';
try { aiTagLiveNotes_(lid, [{ index: 1, text: 'x' }]); } catch (e) { refusalErr = e.message; }
assert(refusalErr.indexOf('refusal') !== -1, 'stop_reason refusal → báo lỗi, không đọc nội dung');

// Lỗi tạm thời (529) → động cơ thử lại có giãn cách
__urlFetchHandler = function () { return { code: 529, body: { error: { message: 'overloaded' } } }; };
var retryClient = ccCreateClient({ name: 'Thử Lại', field: 'Y', template: 'v32' });
callAdmin('ccJourneyEvent', { client_id: retryClient.client_id, event: 'RUN_DIAGNOSIS' });
forceDue();
runOrchestrator_(60000);
var rj = readJobs_().filter(function (j) { return j.client_id === retryClient.client_id && j.type === 'ai_run'; })[0];
assert(rj.status === 'queued' && rj.attempts === 1 && Date.parse(rj.run_at) > Date.now() + 30000 && rj.last_error.indexOf('529') !== -1,
  'Lỗi 529 → xếp lại sau 1 phút, ghi lỗi');
tickAll(5);
rj = readJobs_().filter(function (j) { return j.job_id === rj.job_id; })[0];
assert(rj.status === 'failed' && sub(retryClient.client_id) === 'S3-AI-ERROR', 'Quá 3 lần → failed + hành trình báo lỗi');
var rr = callAdmin('ccRetryJob', { job_id: rj.job_id });
assert(rr.ok && readJobs_().filter(function (j) { return j.job_id === rj.job_id; })[0].status === 'queued', 'Bấm thử lại việc lỗi');

// ==================== 7. Gate AUTO + ngân sách + văn bản dài + trigger ====================
env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
setConfig('ai_mode', 'mock');
upsertRowByHeader_(TABS.GATE_POLICY, { gate: 'G2', mode: 'AUTO' }, function (r) { return String(r.gate) === 'G2'; });
var au = ccCreateClient({ name: 'Tự Động', field: 'Marketing', template: 'v32' });
callAdmin('ccJourneyEvent', { client_id: au.client_id, event: 'RUN_DIAGNOSIS' });
tickAll(6);
var autoGate = readGates_(au.client_id)[0];
assert(autoGate && autoGate.decided_by === 'AI' && autoGate.mode === 'AUTO' && sub(au.client_id) === 'S3-REPORT-SENT',
  'GatePolicy G2 = AUTO + QA đạt → AI tự duyệt gửi báo cáo (vẫn hoàn tác được)');
assert(autoGate.undo_until && Date.parse(autoGate.undo_until) > Date.now(), 'Quyết định AUTO có hạn hoàn tác');

setConfig('ai_mode', 'live');
env.propsStore[PROP_KEYS.ANTHROPIC_API_KEY] = 'sk-ant-test';
setConfig('ai_monthly_budget_usd', '0.0001');
appendRowByHeader_(TABS.AI_STEPS, { run_id: 'RUN-OLD', step_key: 'x', status: 'done', cost_usd: 5, finished_at: nowIso_() });
var bud = ccCreateClient({ name: 'Ngân Sách', field: 'HR', template: 'v32' });
callAdmin('ccJourneyEvent', { client_id: bud.client_id, event: 'RUN_DIAGNOSIS' });
tickAll(2);
assert(sub(bud.client_id) === 'S3-AI-ERROR' && getJourney_(bud.client_id).note.indexOf('ngân sách') !== -1, 'Chạm trần ngân sách tháng → dừng AI, báo rõ');

var big = new Array(60001).join('x');
var stored = storeLargeText_(big, 'big.txt');
assert(stored.indexOf('drive:') === 0 && loadLargeText_(stored).length === 60000, 'Văn bản > 45.000 ký tự lưu sang Drive và đọc lại đủ');

var inst1 = installOrchestratorTrigger();
var inst2 = installOrchestratorTrigger();
assert(inst1.installed && !inst2.installed && isOrchestratorInstalled_(), 'Bật động cơ mỗi phút (không tạo trùng trigger)');
env.propsStore.THCN_TICK_RUNNING = String(Date.now());
assert(runOrchestrator_(1000).skipped === 'running', 'Hai nhịp không chạy chồng nhau');

// ==================== 8. Stage 3 V1.5 — Module D (Personal Worldview & Vision Discovery) ====================
env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
setConfig('ai_mode', 'mock');

// 8.1 Seed 18 câu D1–D18 + cache STATIC_BUNDLE < 95KB + không lọt ra cổng khách
var mdSeed = getSeedQuestionsModuleD_();
assert(mdSeed.length === 18 && mdSeed[0].code === 'D1' && mdSeed[17].code === 'D18' &&
  mdSeed.every(function (q) { return q.mode === 'live' && q.stage === 2 && q.group.indexOf('MD.D') === 0; }),
  'Module D seed đủ 18 câu D1–D18 (6 nhóm MD.D1..MD.D6, mode live, Buổi 1)');
var bundleCheck = getStaticBundle_();
var mdGroups = {};
bundleCheck.questions.filter(function (q) { return q.group.indexOf('MD.') === 0; }).forEach(function (q) { mdGroups[q.group] = true; });
assert(Object.keys(mdGroups).length === 6 && JSON.stringify(bundleCheck).length < 95000,
  'STATIC_BUNDLE chứa đủ 6 nhóm Module D và nhỏ hơn 95.000 bytes (' + JSON.stringify(bundleCheck).length + ')');
assert(setupWorkbook().questionsAdded === 0, 'Seed Module D idempotent');

var mdClient = ccCreateClient({ name: 'Trần Minh Triết', field: 'Kiến trúc & Đô thị', salutation: 'anh', email: 'triet@example.com' });
var mdCid = mdClient.client_id;
var mdTok = mdClient.token;
var mdSess = callPost('getSession', mdTok, {});
assert(!mdSess.data.questions.some(function (q) { return /^D\d+$/.test(q.code); }),
  'Câu hỏi Module D (D1–D18) không lọt ra cổng tự điền của khách');

// 8.2 Trạng thái Module D qua ccSetModuleD + snapshot + từ chối trạng thái sai
var badMd = callAdmin('ccSetModuleD', { client_id: mdCid, status: 'invalid_state' });
assert(!badMd.ok, 'Từ chối trạng thái Module D không hợp lệ');
var setSig = callAdmin('ccSetModuleD', { client_id: mdCid, status: 'recommended', rationale: 'Muốn thay đổi tiêu chuẩn thiết kế đô thị' });
assert(setSig.ok && setSig.data.journey.module_d_status === 'recommended' &&
  ccLoadSnapshot().v5.journey[mdCid].module_d_status === 'recommended',
  'ccSetModuleD cập nhật trạng thái & lý do vào Journey + snapshot');

// 8.3 Tự gợi ý Module D khi chạy S3_BRIEF nếu đang unreviewed
var mdBriefClient = ccCreateClient({ name: 'Phạm Hải Đăng', field: 'Giáo dục', salutation: 'anh' });
callPost('saveConsent', mdBriefClient.token, { consent_version: 'v1.0' });
callPost('setBranch', mdBriefClient.token, { branch: 'A' });
answerStage(mdBriefClient.token, 1, 'Chuẩn bị');
callPost('submitStage', mdBriefClient.token, { stage: 1 });
tickAll(4);
assert(getJourney_(mdBriefClient.client_id).module_d_status === 'signal' &&
  getLatestArtifact_(mdBriefClient.client_id, 'brief').content.indexOf('Đánh giá tín hiệu Module D') !== -1,
  'S3_BRIEF tự đánh giá tín hiệu Module D khi đang unreviewed (không tự bật active)');

// 8.4 Thuộc tính mô tả (descriptor) lưu cùng mã gốc [F1..U]
var descEv = callAdmin('ccSaveEvidence', {
  client_id: mdCid, claim: 'Muốn xây dựng hệ sinh thái thiết kế bền vững trong 10 năm tới',
  code: 'G', descriptor: 'ASPIRATION', source: 'Buổi 1', source_ref: 'D10', confidence: 'Trung bình', next_action: 'Cần xác minh'
});
assert(descEv.ok && descEv.data.descriptor === 'ASPIRATION' &&
  readEvidence_(mdCid).some(function (e) { return e.evidence_id === descEv.data.evidence_id && e.code === 'G' && e.descriptor === 'ASPIRATION'; }),
  'ccSaveEvidence lưu thuộc tính mô tả ASPIRATION cùng mã gốc G');
var aiRepEv = replaceAiEvidence_(mdCid, 'RUN-TEST', [
  { claim: 'Trải nghiệm năm 2018 thay đổi cách nhìn', code: 'F2', descriptor: 'SELF-REPORTED', source: 'Client', source_ref: 'D1', confidence: 'Trung bình', missing: '', next_action: 'Giữ nguyên' },
  { claim: 'Chưa rõ đối tác triển khai', code: 'U', descriptor: 'UNKNOWN', source: 'Quan sát', source_ref: 'D16', confidence: 'Thấp', missing: 'Hỏi thêm', next_action: 'Cần xác minh' }
]);
assert(aiRepEv.length === 2 && aiRepEv[0].descriptor === 'SELF-REPORTED' && aiRepEv[1].descriptor === 'UNKNOWN',
  'replaceAiEvidence_ lưu đúng descriptor Module D');

// 8.5 Kích hoạt Module D → Dossier + S3_DIAGNOSIS (mock) + Báo cáo có phần riêng & 6 chiều tách biệt
callAdmin('ccSetModuleD', { client_id: mdCid, status: 'active', rationale: 'Có tầm nhìn thay đổi ngành rõ ràng' });
ccSaveResponse({ client_id: mdCid, round: 'R1', stage: 2, code: 'D1', answer: 'Năm 2019 chuyển hướng sang kiến trúc xanh sau dự án tại Đà Nẵng.' });
var mdDos = buildAiDossier_(mdCid, false);
assert(mdDos.text.indexOf('Module D (Thế giới quan & tầm nhìn): Đã kích hoạt') !== -1 &&
  mdDos.text.indexOf('[D1]') !== -1 && mdDos.text.indexOf('D18') === -1,
  'buildAiDossier_ đưa trạng thái & câu D1 đã trả lời vào hồ sơ, không liệt kê D2–D18 chưa hỏi là "thiếu"');

callAdmin('ccJourneyEvent', { client_id: mdCid, event: 'RUN_DIAGNOSIS' });
tickAll(6);
var mdRun = readAiRuns_(mdCid).filter(function (r) { return r.pipeline === 'S3_DIAGNOSIS'; })[0];
var mdSteps = readAiSteps_(mdRun.run_id);
assert(mdRun.status === 'done' && mdSteps.filter(function (s) { return s.step_key === 'module_d'; })[0].status === 'done',
  'Khi Module D active: bước module_d chạy xong (không skipped)');
var mdRep = getLatestArtifact_(mdCid, 'report');
var mdRepData = JSON.parse(mdRep.data_json);
var pureWeighted = computeWeightedScore_(mdRepData.scoring);
assert(mdRep.content.indexOf('## 1. Executive Summary') === 0 &&
  mdRep.content.indexOf('## Worldview & Vision Synthesis (Module D)') !== -1 &&
  mdRep.content.indexOf('## Bảng điểm sẵn sàng thương hiệu') !== -1 &&
  mdRep.content.indexOf('## Worldview & Vision Diagnostic Profile (Module D — chấm riêng)') !== -1 &&
  mdRep.content.indexOf('[U] Chưa đủ dữ liệu') !== -1 &&
  mdRepData.weighted === pureWeighted &&
  mdRepData.module_d && mdRepData.module_d.module_d_scoring.length === 6,
  'Báo cáo khi bật Module D có Worldview & Vision Synthesis + 6 chiều riêng ([U] cho điểm 0) và không cộng vào điểm tổng 8 chiều');
var mdView = callAdmin('ccGetAiView', { client_id: mdCid });
assert(mdView.ok && mdView.data.module_d && mdView.data.module_d.status === 'active' &&
  mdView.data.module_d.data && mdView.data.module_d.data.d07_thought_leadership_hypothesis,
  'ccGetAiView trả trạng thái & dữ liệu Module D');

// 8.6 Claude Batch API thật (mock UrlFetchApp) với Module D active: synthesis + module_d chạy song song, report nhận kết quả module_d
setConfig('ai_mode', 'live');
env.propsStore[PROP_KEYS.ANTHROPIC_API_KEY] = 'sk-ant-test';
var mdLive = ccCreateClient({ name: 'Nguyễn Văn Tầm', field: 'Giáo dục sáng tạo', salutation: 'anh' });
callAdmin('ccSetModuleD', { client_id: mdLive.client_id, status: 'active', rationale: 'Tư tưởng cải cách phương pháp học' });
var mdApi = { batches: {}, seq: 0, posts: [] };
var mdFakeCtx = { client: { salutation: 'anh' }, displayName: 'Nguyễn Văn Tầm', answered: [{ code: 'D1', answer: 'Trải nghiệm dạy học vùng cao' }] };
__urlFetchHandler = function (url, opts) {
  if (/\/messages\/batches$/.test(url) && opts.method === 'post') {
    var body = JSON.parse(opts.payload);
    mdApi.posts.push(body);
    var bid = 'mdbatch_' + (++mdApi.seq);
    mdApi.batches[bid] = body.requests.map(function (r) { return r.custom_id; });
    return { body: { id: bid, processing_status: 'in_progress' } };
  }
  var m = url.match(/\/messages\/batches\/(mdbatch_\d+)$/);
  if (m) return { body: { id: m[1], processing_status: 'ended', results_url: 'https://api.anthropic.com/v1/messages/batches/' + m[1] + '/results' } };
  var r = url.match(/\/messages\/batches\/(mdbatch_\d+)\/results$/);
  if (r) return { body: mdApi.batches[r[1]].map(function (k) {
    return JSON.stringify({ custom_id: k, result: { type: 'succeeded', message: {
      type: 'message', role: 'assistant', stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(mockStepOutput_(k, mdFakeCtx, {})) }],
      usage: { input_tokens: 500, output_tokens: 300, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 }
    } } });
  }).join('\n') };
  return { code: 404, body: { error: { message: 'not found' } } };
};
callAdmin('ccJourneyEvent', { client_id: mdLive.client_id, event: 'RUN_DIAGNOSIS' });
tickAll(20);
var mdLiveRun = readAiRuns_(mdLive.client_id).filter(function (r) { return r.pipeline === 'S3_DIAGNOSIS'; })[0];
var hasParallelModD = mdApi.posts.some(function (b) {
  var ids = b.requests.map(function (r) { return r.custom_id; });
  return ids.indexOf('synthesis') !== -1 && ids.indexOf('module_d') !== -1;
});
var mdReportBatch = mdApi.posts.filter(function (b) { return b.requests.some(function (r) { return r.custom_id === 'report'; }); })[0];
var mdReportReq = mdReportBatch && mdReportBatch.requests.filter(function (r) { return r.custom_id === 'report'; })[0];
var mdReportPromptText = mdReportReq ? JSON.stringify(mdReportReq.params.messages) : '';
assert(mdLiveRun.status === 'done' && hasParallelModD &&
  mdReportPromptText.indexOf('d07_thought_leadership_hypothesis') !== -1 &&
  mdReportPromptText.indexOf('activation_rationale') !== -1,
  'Batch API thật: synthesis & module_d chạy song song cùng batch và report nhận kết quả module_d');

// ==================== 9. Căn chỉnh COS / V3.2 & kiểm tra cấu trúc CommandCenter / admin ====================
env = resetGasMock();
setupWorkbook();
setAdminPin_('246810');
setConfig('ai_paused', 'FALSE'); // các kịch bản dưới đây kiểm thử AI đang bật
setConfig('ai_mode', 'mock');

// 9.1 STAGE_CHECKLIST_LABELS (1..4) bảo toàn & STAGE_CHECKLIST_LABELS_V32 (1..5) hợp lệ
var legacyChecklistOk = [1, 2, 3, 4].every(function (s) {
  var arr = STAGE_CHECKLIST_LABELS[s];
  return Array.isArray(arr) && arr.length === 4 && arr.every(function (x) { return typeof x === 'string' && x.trim().length > 0; });
});
assert(STAGE_CHECKLIST_LABELS === STAGE_CHECKLIST_LABELS_V32 &&
  JSON.stringify(STAGE_CHECKLIST_LABELS).indexOf('1.1.5') === -1,
  'STAGE_CHECKLIST_LABELS thống nhất hoàn toàn với chuẩn V3.2 (0 dấu vết 1.1.5 MECE cũ)');

var v32ChecklistOk = typeof STAGE_CHECKLIST_LABELS_V32 === 'object' &&
  [1, 2, 3, 4].every(function (s) {
    var arr = STAGE_CHECKLIST_LABELS_V32[s];
    return Array.isArray(arr) && arr.length === 4 && arr.every(function (x) { return typeof x === 'string' && x.trim().length > 0; });
  });
assert(v32ChecklistOk &&
  STAGE_CHECKLIST_LABELS_V32[1].join(' ').indexOf('Q03A') !== -1 &&
  STAGE_CHECKLIST_LABELS_V32[2].join(' ').indexOf('Q15') !== -1 &&
  STAGE_CHECKLIST_LABELS_V32[2].join(' ').indexOf('G2') !== -1 &&
  STAGE_CHECKLIST_LABELS_V32[3].join(' ').indexOf('Q26') !== -1 &&
  STAGE_CHECKLIST_LABELS_V32[4].join(' ').indexOf('Q32') !== -1,
  'STAGE_CHECKLIST_LABELS_V32 đủ 4 phần chuẩn (Chuẩn bị · Khám phá & Chẩn đoán · Nội dung · Tăng trưởng)');

var snapV32 = ccLoadSnapshot();
assert(snapV32.checklistLabels && snapV32.checklistLabels[1].length === 4 && snapV32.checklistLabels[4].length === 4 &&
  snapV32.checklistLabelsV32 && snapV32.checklistLabelsV32[1].length === 4 && snapV32.checklistLabelsV32[4].length === 4 &&
  JSON.stringify(snapV32.checklistLabelsV32) === JSON.stringify(STAGE_CHECKLIST_LABELS_V32),
  'ccLoadSnapshot() trả về checklistLabels & checklistLabelsV32 đồng nhất 4 giai đoạn V3.2');

// 9.2 COS_STAGE_NAMES[5] & buildTodayTasks_ S4-RECEIVED
assert(COS_STAGE_NAMES[5] === 'Đề xuất & Hợp đồng',
  'COS_STAGE_NAMES[5] chuẩn hóa thành "Đề xuất & Hợp đồng"');

var s4Client = ccCreateClient({ name: 'Trần Gia Huy', field: 'Tư vấn chiến lược', salutation: 'anh' });
callAdmin('ccRecordClientDecision', { client_id: s4Client.client_id, decision: 'PROCEED' });
var s4Tasks = buildTodayTasks_([findClientById_(s4Client.client_id)], readJourneyMap_(), [], []).tasks;
var s4Task = s4Tasks.filter(function (t) { return t.client_id === s4Client.client_id && t.substate === 'S4-RECEIVED'; })[0];
assert(s4Task &&
  s4Task.title.indexOf('Phase 3') === -1 &&
  s4Task.sub.indexOf('Phase 3') === -1 &&
  s4Task.sub.indexOf('tạm làm thủ công') === -1,
  'buildTodayTasks_ cho S4-RECEIVED không còn chuỗi "Phase 3" hay "tạm làm thủ công"');

// 9.3 ExportEngine.gs (buildMarkdownExport_) v32 anchor, checklist & anonymize
var expClientA = ccCreateClient({ name: 'Lê Minh Tâm', field: 'Huấn luyện điều hành', salutation: 'chị' });
ccUpdateClient({ client_id: expClientA.client_id, branch: 'A', stages_open: [1, 2, 3, 4, 5] });
ccSaveResponse({ client_id: expClientA.client_id, round: 'R1', stage: 1, code: 'Q03A', answer: '6 giờ mỗi tuần, có 1 trợ lý nội dung.' });
ccSaveResponse({ client_id: expClientA.client_id, round: 'R1', stage: 2, code: 'Q15', answer: 'Mục tiêu 20 khách B2B trả phí trong 6 tháng.' });

function extractAnchorBlock(md) {
  var m = String(md || '').match(/<tom_tat_gd_truoc>([\s\S]*?)<\/tom_tat_gd_truoc>/);
  return m ? m[1] : '';
}

var evalS2 = buildEvalMarkdown_(expClientA.client_id, 2, 'R1', { anonymize: true });
var anchorS2 = extractAnchorBlock(evalS2);
assert(anchorS2.indexOf('[Q03A]: 6 giờ mỗi tuần') !== -1 &&
  anchorS2.indexOf('[Q15]') === -1 &&
  anchorS2.indexOf('[1.1.3]') === -1 &&
  anchorS2.indexOf('[1.1.5]') === -1,
  'ExportEngine v32 Buổi 1 (stage 2): neo Q03A từ Chuẩn bị, không liệt kê thiếu Q15 hay 1.1.x');
assert(evalS2.indexOf('(Q01A/Q01B, Q12)') !== -1 && evalS2.indexOf('(1.4.1)') === -1,
  'ExportEngine v32 ẩn danh dùng gợi ý (Q01A/Q01B, Q12) thay cho (1.4.1)');
assert(evalS2.indexOf(STAGE_CHECKLIST_LABELS_V32[2][0]) !== -1 &&
  evalS2.indexOf('1.1.5') === -1,
  'ExportEngine v32 Buổi 1 (stage 2) dùng STAGE_CHECKLIST_LABELS_V32[2]');

var evalS3 = buildEvalMarkdown_(expClientA.client_id, 3, 'R1', {});
var anchorS3 = extractAnchorBlock(evalS3);
assert(anchorS3.indexOf('[Q03A]: 6 giờ mỗi tuần') !== -1 &&
  anchorS3.indexOf('[Q15]: Mục tiêu 20 khách B2B') !== -1,
  'ExportEngine v32 Buổi 2 (stage 3): neo đủ cả Q03A lẫn Q15');

var evalS4 = buildEvalMarkdown_(expClientA.client_id, 4, 'R1', {});
assert(evalS4.indexOf(STAGE_CHECKLIST_LABELS_V32[4][0]) !== -1,
  'ExportEngine v32 Tăng trưởng (stage 4) dùng STAGE_CHECKLIST_LABELS_V32[4]');

// Nhánh B (không truyền branch, tự phát hiện Q03B có câu trả lời)
var expClientB = ccCreateClient({ name: 'Phạm Hoàng Nam', field: 'Tài chính doanh nghiệp', salutation: 'anh' });
ccSaveResponse({ client_id: expClientB.client_id, round: 'R1', stage: 1, code: 'Q03B', answer: '4 giờ cuối tuần, tự làm toàn bộ.' });
var anchorB2 = extractAnchorBlock(buildPrereadMarkdown_(expClientB.client_id, 2, 'R1', {}));
assert(anchorB2.indexOf('[Q03B]: 4 giờ cuối tuần') !== -1 && anchorB2.indexOf('[Q15]') === -1,
  'ExportEngine v32 tự nhận diện Q03B trên stage 2 khi có dữ liệu nhánh B');

// Khách chuyên biệt Module B (v32-sme) dùng chung chuẩn V3.2 (Q03A/Q15, checklist V3.2 & (Q01A/Q01B, Q12))
var smeExp = ccCreateClient({ name: 'Khách SME', field: 'Luật', template: 'v32-sme' });
var evalSme2 = buildEvalMarkdown_(smeExp.client_id, 2, 'R1', { anonymize: true });
var anchorSme2 = extractAnchorBlock(evalSme2);
assert(anchorSme2.indexOf('[Q03A]') !== -1 &&
  evalSme2.indexOf(STAGE_CHECKLIST_LABELS_V32[2][0]) !== -1 &&
  evalSme2.indexOf('(Q01A/Q01B, Q12)') !== -1,
  'ExportEngine thống nhất chuẩn V3.2 (neo Q03A, checklist V3.2 và Q01A/Q01B, Q12) cho mọi template V3.2');

// 9.4 Bất biến cấu trúc gas/CommandCenter.html & docs/admin.html
var ccHtml = readFile('gas/CommandCenter.html');
var adminHtml = readFile('docs/admin.html');

assert(!/bạn/i.test(ccHtml) && !/bạn/i.test(adminHtml),
  'CommandCenter.html & docs/admin.html: tuyệt đối 0 chữ "bạn"');

// Mỗi màn hình một việc: 4 mục điều hướng, 5 tab trong hồ sơ khách
var navKeys = ['today', 'leads', 'clients', 'system'];
assert(navKeys.every(function (k) { return ccHtml.indexOf('data-act="screen" data-arg="' + k + '"') !== -1 && adminHtml.indexOf('data-act="screen" data-arg="' + k + '"') !== -1; }),
  'Điều hướng có đủ 4 mục: Hôm nay, Đăng ký mới, Khách hàng, Hệ thống');
assert(["'overview'", "'answers'", "'meet'", "'report'", "'profile'"].every(function (t) { return /var TABS = \[.*\];/.exec(ccHtml)[0].indexOf(t) !== -1; }),
  'Hồ sơ khách có đúng 5 tab: Tổng quan, Câu trả lời, Buổi gặp, Báo cáo, Hồ sơ');
assert(/TAB_ALIAS = \{[^}]*review[^}]*copilot[^}]*notes[^}]*settings[^}]*\}/.test(ccHtml), 'Tên tab của bản cũ vẫn mở đúng chỗ');

// Nút nào trên giao diện cũng có xử lý, form nào cũng có nơi nhận
var uiJs = ccHtml.slice(ccHtml.indexOf('// ==================== 1. TRẠNG THÁI'));
var usedActs = {};
(ccHtml.match(/data-act="([a-z-]+)"/g) || []).forEach(function (m) { usedActs[m.slice(10, -1)] = 1; });
(uiJs.match(/act: '([a-z-]+)'/g) || []).forEach(function (m) { usedActs[m.slice(6, -1)] = 1; });
(uiJs.match(/segHtml\('([a-z-]+)'/g) || []).forEach(function (m) { usedActs[m.slice(9, -1)] = 1; });
var lostActs = Object.keys(usedActs).filter(function (k) { return !new RegExp("(^|\\n)\\s+'?" + k + "'?: (function|closeModal)").test(uiJs); });
assert(Object.keys(usedActs).length > 40 && !lostActs.length, 'Mọi nút đều có xử lý' + (lostActs.length ? ' – thiếu: ' + lostActs.join(', ') : ''));
var lostForms = (ccHtml.match(/data-form="([a-z-]+)"/g) || []).map(function (m) { return m.slice(11, -1); }).filter(function (k) { return !new RegExp("\\n\\s+'?" + k + "'?: function \\(").test(uiJs); });
assert(!lostForms.length, 'Mọi biểu mẫu đều có nơi nhận' + (lostForms.length ? ' – thiếu: ' + lostForms.join(', ') : ''));

var gradMatches = ccHtml.match(/<linearGradient[^>]*\bid=["']([^"']+)["']/g) || [];
var gradIds = {};
var dupGrad = false;
gradMatches.forEach(function (tag) {
  var m = tag.match(/\bid=["']([^"']+)["']/);
  if (m) {
    if (gradIds[m[1]]) dupGrad = true;
    gradIds[m[1]] = true;
  }
});
assert(gradMatches.length >= 2 && !dupGrad,
  'SVG logo nhúng trong CommandCenter.html dùng ID linearGradient duy nhất (' + gradMatches.length + ' gradient)');

var hasQ6Q7Labels = /LEAD_QUESTION_LABELS[\s\S]{0,1400}\bq6\b[\s\S]{0,500}\bq7\b/.test(ccHtml);
assert(hasQ6Q7Labels, 'LEAD_QUESTION_LABELS trong CommandCenter.html có đủ q6 và q7');

var hasV32AnchorsUi = ['Q03A', 'Q03B', 'Q11', 'Q13', 'Q15', 'Q22', 'checklistLabelsV32'].every(function (tok) {
  return ccHtml.indexOf(tok) !== -1;
});
assert(hasV32AnchorsUi, 'CommandCenter.html xử lý đủ Strategic Anchors v32 (Q03A/Q03B, Q11, Q13, Q15, Q22) và checklistLabelsV32');

assert(ccHtml.indexOf('oklch(') !== -1 && ccHtml.indexOf('Montserrat') !== -1 && ccHtml.indexOf('Be Vietnam Pro') !== -1,
  'CommandCenter.html sử dụng hệ thống thiết kế OKLCH + Montserrat + Be Vietnam Pro');

assert(ccHtml.indexOf('  <base target="_top">') !== -1 &&
  ccHtml.indexOf('<script id="thcn-bootstrap" type="application/json"><?!= initialSnapshotJson ?></script>') !== -1 &&
  adminHtml.indexOf('<?!=') === -1 && adminHtml.indexOf('initialSnapshotJson') === -1 &&
  adminHtml.indexOf('favicon-dt.svg') !== -1,
  'Marker đồng bộ CommandCenter.html ↔ docs/admin.html (favicon-dt.svg) nguyên vẹn');

print('');
print('==============================');
print('GAS v5 TESTS: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) throw new Error('GAS v5 test suite failed with ' + failed + ' failures');
