/**
 * CommandCenterV5.gs — API quản trị v5 cho Trung tâm Điều khiển (qua doPost admin:<tên> + PIN).
 * Màn "Hôm nay", hành trình khách, AI & Báo cáo, Bằng chứng, Gate.
 */

function isV5Enabled_() {
  try {
    var ss = getActiveSpreadsheet_();
    return Boolean(ss.getSheetByName(TABS.JOURNEY) && ss.getSheetByName(TABS.JOBS) && ss.getSheetByName(TABS.AI_RUNS));
  } catch (e) {
    return false;
  }
}

/** Phần v5 nhúng vào ccLoadSnapshot: hành trình + việc hôm nay + trạng thái động cơ. */
function buildV5Snapshot_(clients) {
  if (!isV5Enabled_()) return { enabled: false };
  var journeyMap = readJourneyMap_();
  var runs = readAiRuns_('');
  var jobs = readJobs_();
  var today = buildTodayTasks_(clients, journeyMap, runs, jobs);
  var leads = { enabled: false, items: [] };
  try { leads = buildLeadsSnapshot_(); } catch (lErr) { logEvent_('ERROR', 'LEADS_SNAPSHOT', '', '', lErr && lErr.message ? lErr.message : String(lErr)); }
  if (leads.enabled) {
    today.tasks = buildLeadTasks_(leads.items).concat(today.tasks || []).sort(function (a, b) { return (a.priority || 0) - (b.priority || 0); });
  }
  var journey = {};
  Object.keys(journeyMap).forEach(function (cid) {
    var j = journeyMap[cid];
    var meta = JOURNEY_SUBSTATES[j.substate] || {};
    journey[cid] = {
      cos_stage: j.cos_stage, stage_name: COS_STAGE_NAMES[j.cos_stage] || '', substate: j.substate,
      label: (j.substate === 'LEGACY' && isAiPaused_()) ? 'Hồ sơ cũ' : (meta.label || j.substate), waiting: meta.waiting || '', autopilot: j.autopilot,
      client_decision: j.client_decision, updated_at: j.updated_at, note: j.note,
      module_d_status: j.module_d_status || 'unreviewed',
      module_d_rationale: j.module_d_rationale || ''
    };
  });
  return {
    enabled: true,
    journey: journey,
    today: today,
    ai_paused: isAiPaused_(),
    ai_mode: String(getConfigValue_('ai_mode', 'live')).toLowerCase(),
    has_key: Boolean(getAnthropicKey_()),
    engine_on: isOrchestratorInstalled_(),
    month_cost: getAiMonthCostUsd_(),
    budget: parseFloat(getConfigValue_('ai_monthly_budget_usd', '30')) || 0,
    queued_jobs: jobs.filter(function (j) { return j.status === 'queued' || j.status === 'running'; }).length,
    g2_mode: getGatePolicy_('G2').mode,
    g1_mode: getGatePolicy_('G1').mode,
    leads: leads
  };
}

function requireClient_(input) {
  var cid = String((input && input.client_id) || '').trim();
  if (!cid) throw new Error('Thiếu mã khách.');
  var c = findClientById_(cid);
  if (!c) throw new Error('Không tìm thấy khách ' + cid);
  return c;
}

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Hệ thống đang bận, anh chị bấm lại sau vài giây.');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

var CC_ALLOWED_EVENTS = ['SESSION1_DONE', 'SESSION2_DONE', 'RUN_DIAGNOSIS'];

function ccJourneyEvent(input) {
  var c = requireClient_(input);
  var ev = String(input.event || '').trim().toUpperCase();
  if (CC_ALLOWED_EVENTS.indexOf(ev) === -1) throw new Error('Thao tác không hỗ trợ: ' + ev);
  var j = withScriptLock_(function () {
    if (!getJourney_(c.client_id)) {
      setJourney_(c.client_id, { substate: isV32Client_(c) ? 'S3-PREWORK' : 'LEGACY', cos_stage: 3, autopilot: false });
    }
    return journeyOnEvent_(c.client_id, ev, { by: 'consultant' });
  });
  return { journey: j, client: serializeClientForUi_(findClientById_(c.client_id), getClientAppBaseUrl_()) };
}

function ccDecideGate(input) {
  var c = requireClient_(input);
  return withScriptLock_(function () {
    return decideGate_({
      client_id: c.client_id, gate: input.gate || 'G2', decision: input.decision, rationale: input.rationale || '',
      decided_by: 'consultant', mode: 'ONE_TAP'
    });
  });
}

function ccUndoGate(input) {
  return withScriptLock_(function () { return undoGate_(input || {}); });
}

function ccRecordClientDecision(input) {
  var c = requireClient_(input);
  return withScriptLock_(function () {
    return journeyOnEvent_(c.client_id, 'CLIENT_DECISION', { decision: String(input.decision || '').toUpperCase(), by: 'consultant' });
  });
}

function ccSetAutopilot(input) {
  var c = requireClient_(input);
  return withScriptLock_(function () {
    return setJourney_(c.client_id, { autopilot: Boolean(input.autopilot) });
  });
}

function ccSetModuleD(input) {
  var c = requireClient_(input);
  var status = String(input.status || '').trim();
  var rationale = input.rationale === undefined ? undefined : String(input.rationale || '');
  return withScriptLock_(function () {
    return { journey: setModuleD_(c.client_id, status, rationale) };
  });
}

function ccTagLiveNotes(input) {
  var c = requireClient_(input);
  var notes = Array.isArray(input.notes) ? input.notes.slice(0, 40) : [];
  return { items: aiTagLiveNotes_(c.client_id, notes) };
}

function ccRunTickNow() {
  return runOrchestrator_(TICK_BUDGET_MS_REQUEST);
}

function ccRetryJob(input) {
  var id = String((input && input.job_id) || '').trim();
  if (!id) throw new Error('Thiếu mã việc.');
  return retryJob_(id);
}

function ccGetAiView(input) {
  var c = requireClient_(input);
  return buildAiView_(c.client_id);
}

function ccSaveEvidence(input) {
  requireClient_(input);
  return withScriptLock_(function () { return saveEvidence_(input); });
}

/** Xuất (lại) báo cáo/brief mới nhất ra Google Docs + PDF ngay lập tức. */
function ccExportReportDoc(input) {
  var c = requireClient_(input);
  var type = String(input.type || 'report');
  var art = input.artifact_id
    ? readArtifacts_(c.client_id).filter(function (a) { return a.artifact_id === String(input.artifact_id); })[0]
    : getLatestArtifact_(c.client_id, type);
  if (!art) throw new Error('Khách này chưa có ' + (type === 'brief' ? 'bản Brief' : 'báo cáo') + ' để xuất.');
  return exportArtifactToDoc_(art.artifact_id);
}

/** Bật / tạm ngừng AI từ mục Hệ thống của Trung tâm. */
function ccSetAiPaused(input) {
  var paused = !(input && input.paused === false);
  return withScriptLock_(function () {
    upsertRowByHeader_(TABS.CONFIG, {
      key: 'ai_paused', value: paused ? 'TRUE' : 'FALSE', note: 'TRUE = tạm ngừng AI, mọi bước do chuyên gia duyệt và thao tác · FALSE = bật lại AI'
    }, function (r) { return String(r.key || '').trim() === 'ai_paused'; });
    clearStaticCache_();
    logEvent_('INFO', 'AI_PAUSED', '', '', String(paused));
    return { ai_paused: paused };
  });
}

/** Trạng thái được phép soạn báo cáo bằng tay (sau khi khách đã chọn hướng thì không mở lại). */
var CC_REPORT_EDIT_STATES = ['S3-WRITE', 'S3-HOLD', 'S3-REPORT-READY', 'S3-REPORT-SENT', 'LEGACY'];

/**
 * Chuyên gia tự viết báo cáo. input: { client_id, title, content, ready }
 * ready = true → chuyển sang bước chờ duyệt; vẫn phải bấm duyệt thì khách mới nhận được.
 */
function ccSaveReportDraft(input) {
  var c = requireClient_(input);
  var content = String(input.content || '').trim();
  if (!content) throw new Error('Báo cáo chưa có nội dung.');
  var title = String(input.title || '').trim() || ('Báo cáo chẩn đoán – ' + c.name);
  return withScriptLock_(function () {
    var j = getJourney_(c.client_id) || { substate: 'LEGACY' };
    if (CC_REPORT_EDIT_STATES.indexOf(j.substate) === -1) throw new Error('Khách chưa tới bước báo cáo, hoặc đã chọn hướng đi tiếp.');
    var cur = getLatestArtifact_(c.client_id, 'report');
    var id;
    if (cur && cur.status === 'draft') {
      id = cur.artifact_id;
      updateArtifact_(id, { title: title, content: content, data_json: cur.content === content ? cur.data_json : '' });
    } else {
      id = createArtifact_(c.client_id, 'report', title, content, null, '');
    }
    var next = input.ready ? 'S3-REPORT-READY' : (j.substate === 'S3-HOLD' ? 'S3-HOLD' : 'S3-WRITE');
    if (next !== j.substate) setJourney_(c.client_id, { substate: next, note: '' });
    logEvent_('INFO', 'REPORT_DRAFT', c.client_id, '', id + (input.ready ? ' ready' : ''));
    return { artifact_id: id, substate: next };
  });
}

// ==================== XÓA KHÁCH & ĐĂNG KÝ ====================
var ID_FLOOR_PROP = 'THCN_ID_FLOOR';
var DELETED_FOLDER_NAME = 'THCN_Khach_da_xoa';

/** Số lớn nhất từng bị xóa của một loại mã: mã cũ không bao giờ cấp lại cho người khác (mã thanh toán, bản nháp trên máy khách). */
function idFloor_(base) {
  var map = parseJsonSafe_(PropertiesService.getScriptProperties().getProperty(ID_FLOOR_PROP), {}) || {};
  return parseInt(map[base], 10) || 0;
}

function raiseIdFloor_(ids) {
  var props = PropertiesService.getScriptProperties();
  var map = parseJsonSafe_(props.getProperty(ID_FLOOR_PROP), {}) || {};
  ids.forEach(function (id) {
    var m = String(id).match(/^(.*?)(\d+)$/);
    if (m) map[m[1]] = Math.max(parseInt(map[m[1]], 10) || 0, parseInt(m[2], 10));
  });
  props.setProperty(ID_FLOOR_PROP, JSON.stringify(map));
}

function getDeletedFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('THCN_DELETED_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  var folder = DriveApp.createFolder(DELETED_FOLDER_NAME);
  props.setProperty('THCN_DELETED_FOLDER_ID', folder.getId());
  return folder;
}

/**
 * Xóa khách và/hoặc đăng ký cùng mọi dữ liệu liên quan. input: { client_ids: [], lead_ids: [] }
 * Trước khi xóa, ghi toàn bộ các dòng ra một tệp JSON trong Drive; ghi tệp lỗi thì dừng, chưa xóa gì.
 * Xóa khách thì xóa luôn đăng ký đã tạo ra khách đó. Tab gốc (Clients, Leads) xóa sau cùng để lỗi giữa chừng vẫn xóa lại được.
 */
function ccDeleteRecords(input) {
  function ids(v) {
    return (Array.isArray(v) ? v : []).map(function (x) { return String(x || '').trim(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  }
  var clientIds = ids(input && input.client_ids);
  var leadIds = ids(input && input.lead_ids);
  if (!clientIds.length && !leadIds.length) throw new Error('Chưa chọn ai để xóa.');
  if (clientIds.length + leadIds.length > 100) throw new Error('Mỗi lần xóa tối đa 100 người.');

  return withScriptLock_(function () {
    function has(arr, v) { return arr.indexOf(String(v === undefined || v === null ? '' : v).trim()) !== -1; }
    var ss = getActiveSpreadsheet_();
    var hasLeads = Boolean(ss.getSheetByName(TABS.LEADS));
    if (hasLeads) {
      readTabAsObjects_(TABS.LEADS).forEach(function (l) {
        var lid = String(l.lead_id || '').trim();
        if (lid && has(clientIds, l.client_id) && !has(leadIds, lid)) leadIds.push(lid);
      });
    }
    var owners = clientIds.concat(leadIds);
    function byOwner(r) { return has(owners, r.client_id); }
    var runIds = ss.getSheetByName(TABS.AI_RUNS) ? readTabAsObjects_(TABS.AI_RUNS).filter(byOwner).map(function (r) { return String(r.run_id || '').trim(); }).filter(Boolean) : [];
    var plan = [
      [TABS.RESPONSES, byOwner], [TABS.LIVE_NOTES, byOwner], [TABS.STAGE_REVIEWS, byOwner], [TABS.JOBS, byOwner],
      [TABS.GATES, byOwner], [TABS.EVIDENCE, byOwner], [TABS.ARTIFACTS, byOwner],
      [TABS.AI_STEPS, function (r) { return has(runIds, r.run_id); }], [TABS.AI_RUNS, byOwner], [TABS.JOURNEY, byOwner],
      [TABS.LEADS, function (r) { return has(leadIds, r.lead_id); }],
      [TABS.CLIENTS, function (r) { return has(clientIds, r.client_id); }]
    ].filter(function (p) { return p[0] && ss.getSheetByName(p[0]); });

    var dump = {}, driveIds = [];
    plan.forEach(function (p) {
      dump[p[0]] = readTabAsObjects_(p[0]).filter(p[1]).map(function (r) {
        delete r._rowIndex;
        if (r.pdf_file_id) driveIds.push(String(r.pdf_file_id));
        var doc = String(r.doc_url || '').match(/\/d\/([\w-]+)/);
        if (doc) driveIds.push(doc[1]);
        [r.content, r.data_json, r.output].forEach(function (v) { if (String(v || '').indexOf('drive:') === 0) driveIds.push(String(v).slice(6)); });
        return r;
      });
    });
    var found = dump[TABS.CLIENTS].length + (hasLeads ? dump[TABS.LEADS].length : 0);
    if (!found) throw new Error('Không còn thấy ' + owners.join(', ') + ' trong hệ thống.');

    var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd_HHmmss');
    var file;
    try {
      file = getDeletedFolder_().createFile('Da_xoa_' + stamp + '.json', JSON.stringify({ deleted_at: nowIso_(), tabs: dump }, null, 1), 'application/json');
    } catch (e) {
      throw new Error('Chưa xóa gì vì không lưu được bản dự phòng vào Drive: ' + (e && e.message ? e.message : e));
    }

    raiseIdFloor_(owners);
    plan.forEach(function (p) { deleteRowsWhere_(p[0], p[1]); });
    // Báo cáo và tệp AI của khách chuyển vào thùng rác Drive (Google giữ 30 ngày)
    driveIds.forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} });
    logEvent_('WARN', 'RECORDS_DELETED', '', '', owners.join(', ') + ' | ' + file.getId());
    return { client_ids: clientIds, lead_ids: leadIds, deleted: found, backup_file_id: file.getId() };
  });
}

function ccUpgradeV5() {
  return upgradeToV5_();
}

/** Bảng chuyển các hành động v5 cho dispatchAdminAction_. Trả về undefined nếu không phải hành động v5. */
function dispatchAdminV5_(action, payload) {
  switch (action) {
    case 'ccJourneyEvent': return ccJourneyEvent(payload);
    case 'ccDecideGate': return ccDecideGate(payload);
    case 'ccUndoGate': return ccUndoGate(payload);
    case 'ccRecordClientDecision': return ccRecordClientDecision(payload);
    case 'ccSetAutopilot': return ccSetAutopilot(payload);
    case 'ccSetModuleD': return ccSetModuleD(payload);
    case 'ccTagLiveNotes': return ccTagLiveNotes(payload);
    case 'ccRunTickNow': return ccRunTickNow();
    case 'ccRetryJob': return ccRetryJob(payload);
    case 'ccGetAiView': return ccGetAiView(payload);
    case 'ccSaveEvidence': return ccSaveEvidence(payload);
    case 'ccExportReportDoc': return ccExportReportDoc(payload);
    case 'ccSaveReportDraft': return ccSaveReportDraft(payload);
    case 'ccSetAiPaused': return ccSetAiPaused(payload);
    case 'ccUpgradeV5': return ccUpgradeV5();
    case 'ccLeadDecide': return ccLeadDecide(payload);
    case 'ccLeadUndo': return ccLeadUndo(payload);
    case 'ccLeadMarkPaid': return ccLeadMarkPaid(payload);
    case 'ccLeadSeen': return ccLeadSeen(payload);
    case 'ccDeleteRecords': return ccDeleteRecords(payload);
    case 'ccLeadRequalify': return ccLeadRequalify(payload);
    case 'ccCreateLead': return ccCreateLead(payload);
    case 'ccListLeads': return buildLeadsSnapshot_();
    default: return undefined;
  }
}
