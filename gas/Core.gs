/**
 * Core.gs (v3)
 * Nền tảng lõi: Schema 7 tab + Dashboard, 3 vùng màu tab trực quan,
 * đọc/ghi an toàn theo tên header dòng 1, tách chuỗi bằng '|' (chống lỗi locale VN),
 * sinh token 24 ký tự SHA-256, thoát thẻ XML chống prompt injection, cache & rate-limit.
 */

var TABS = {
  DASHBOARD: 'Dashboard',
  QUESTIONS: 'Questions',
  TEMPLATES: 'Templates',
  CONFIG: 'Config',
  CLIENTS: 'Clients',
  RESPONSES: 'Responses',
  LIVE_NOTES: 'LiveNotes',
  STAGE_REVIEWS: 'StageReviews',
  EVENT_LOG: 'EventLog',
  // v5 – COS Tự lái
  PIPELINES: 'Pipelines',
  GATE_POLICY: 'GatePolicy',
  JOURNEY: 'Journey',
  GATES: 'Gates',
  JOBS: 'Jobs',
  EVIDENCE: 'Evidence',
  ARTIFACTS: 'Artifacts',
  AI_RUNS: 'AiRuns',
  AI_STEPS: 'AiSteps',
  // v5 Phase 2 – Cửa vào (Stage 1–2)
  LEADS: 'Leads'
};

// Thứ tự & màu sắc 3 vùng tab khoa học trong Google Sheets
var TAB_ORDER = [
  TABS.DASHBOARD,
  TABS.QUESTIONS,
  TABS.TEMPLATES,
  TABS.CONFIG,
  TABS.CLIENTS,
  TABS.RESPONSES,
  TABS.LIVE_NOTES,
  TABS.STAGE_REVIEWS,
  TABS.LEADS,
  TABS.PIPELINES,
  TABS.GATE_POLICY,
  TABS.JOURNEY,
  TABS.GATES,
  TABS.JOBS,
  TABS.EVIDENCE,
  TABS.ARTIFACTS,
  TABS.AI_RUNS,
  TABS.AI_STEPS,
  TABS.EVENT_LOG
];

var TAB_COLORS = {
  Dashboard: '#0F5257',     // Vùng 1: Vận hành hằng ngày (Xanh ngọc)
  Questions: '#B45309',     // Vùng 2: Cấu hình nghiệp vụ (Hổ phách)
  Templates: '#B45309',
  Config: '#B45309',
  Clients: '#78716C',       // Vùng 3: Kho dữ liệu thô (Xám)
  Responses: '#78716C',
  LiveNotes: '#78716C',
  StageReviews: '#78716C',
  Pipelines: '#B45309',
  GatePolicy: '#B45309',
  Journey: '#78716C',
  Gates: '#78716C',
  Jobs: '#78716C',
  Evidence: '#78716C',
  Artifacts: '#78716C',
  AiRuns: '#78716C',
  AiSteps: '#78716C',
  Leads: '#0F5257',
  EventLog: '#78716C'
};

var SCHEMAS = {
  Questions: [
    'code', 'stage', 'group', 'order', 'active', 'mode', 'branch', 'output',
    'question_live', 'question_self', 'self_hint', 'hidden_goal', 'probes',
    'min_words', 'check_vague'
  ],
  Templates: [
    'template_id', 'default_branch', 'codes', 'description', 'stage_titles'
  ],
  Clients: [
    'client_id', 'token', 'name', 'field', 'template', 'include', 'exclude',
    'branch', 'stages_open', 'stages_locked', 'show_probes', 'intro',
    'deadline', 'status', 'consent_at', 'consent_version', 'created_at',
    'salutation', 'email', 'phone', 'lead_id', 'project_id', 'format'
  ],
  Responses: [
    'client_id', 'round', 'stage', 'code', 'answer', 'answer_extra',
    'input_mode', 'word_count', 'flags', 'matched_vague', 'updated_at'
  ],
  LiveNotes: [
    'client_id', 'round', 'stage', 'code', 'tag', 'note', 'created_at'
  ],
  StageReviews: [
    'client_id', 'round', 'stage', 'submitted_at',
    'check_1', 'check_2', 'check_3', 'check_4',
    'review_note', 'approved_summary', 'edit_until'
  ],
  Config: [
    'key', 'value', 'note'
  ],
  EventLog: [
    'timestamp', 'level', 'event', 'client_id', 'stage', 'detail'
  ],
  // ===== v5 – COS Tự lái =====
  Pipelines: [
    'pipeline_id', 'step_no', 'step_key', 'title', 'depends_on', 'model', 'effort',
    'max_tokens', 'transport', 'output_kind', 'prompt', 'schema', 'active'
  ],
  GatePolicy: [
    'gate', 'title', 'mode', 'auto_if', 'notify', 'undo_hours', 'note'
  ],
  Journey: [
    'client_id', 'cos_stage', 'substate', 'autopilot', 'client_decision', 'due_at', 'updated_at', 'note',
    'module_d_status', 'module_d_rationale'
  ],
  Gates: [
    'gate_id', 'client_id', 'gate', 'decision', 'mode', 'decided_by', 'rationale',
    'evidence_ids', 'artifact_id', 'decided_at', 'undo_until', 'status'
  ],
  Jobs: [
    'job_id', 'client_id', 'type', 'payload', 'status', 'run_at', 'attempts',
    'last_error', 'created_at', 'updated_at'
  ],
  Evidence: [
    'evidence_id', 'client_id', 'claim', 'code', 'source', 'source_ref', 'confidence',
    'missing', 'next_action', 'origin', 'run_id', 'status', 'captured_at', 'descriptor'
  ],
  Artifacts: [
    'artifact_id', 'client_id', 'type', 'title', 'version', 'status', 'content',
    'data_json', 'run_id', 'created_at', 'updated_at', 'sent_at', 'doc_url', 'pdf_url', 'pdf_file_id'
  ],
  AiRuns: [
    'run_id', 'client_id', 'pipeline', 'status', 'requested_by', 'started_at',
    'finished_at', 'input_tokens', 'output_tokens', 'cost_usd', 'error', 'qa_retries'
  ],
  Leads: [
    'lead_id', 'token', 'created_at', 'updated_at', 'name', 'salutation', 'phone', 'email', 'field',
    'source', 'source_note', 'service', 'answers_json', 'status', 'score_json', 'score_total',
    'ai_outcome', 'ai_confidence', 'ai_summary', 'missing_json', 'extra_answers', 'decided_outcome',
    'decided_by', 'decided_at', 'undo_until', 'review_at', 'booked_at', 'pay_claimed_at', 'paid_at',
    'paid_amount', 'payment_ref', 'client_id', 'dup_of', 'history', 'format'
  ],
  AiSteps: [
    'run_id', 'step_key', 'step_no', 'status', 'model', 'effort', 'transport', 'batch_id',
    'output', 'error', 'attempts', 'input_tokens', 'output_tokens', 'cache_read_tokens',
    'cost_usd', 'started_at', 'finished_at'
  ]
};

// Các cột bắt buộc format Plain Text ('@') để Google Sheets không tự ép kiểu số/ngày tháng
var PLAIN_TEXT_COLUMNS = {
  Questions: ['code', 'group', 'branch', 'probes'],
  Templates: ['template_id', 'default_branch', 'codes'],
  Clients: ['client_id', 'token', 'template', 'include', 'exclude', 'branch', 'stages_open', 'stages_locked', 'deadline', 'consent_at', 'consent_version', 'created_at', 'salutation', 'phone', 'lead_id', 'project_id'],
  Responses: ['client_id', 'round', 'code', 'flags', 'matched_vague', 'updated_at'],
  LiveNotes: ['client_id', 'round', 'code', 'tag', 'created_at'],
  StageReviews: ['client_id', 'round', 'submitted_at', 'edit_until'],
  Config: ['key', 'value'],
  EventLog: ['timestamp', 'level', 'event', 'client_id'],
  Pipelines: ['pipeline_id', 'step_key', 'depends_on', 'model', 'effort', 'transport', 'output_kind'],
  GatePolicy: ['gate', 'mode', 'auto_if'],
  Journey: ['client_id', 'substate', 'due_at', 'updated_at', 'module_d_status'],
  Gates: ['gate_id', 'client_id', 'gate', 'evidence_ids', 'artifact_id', 'decided_at', 'undo_until'],
  Jobs: ['job_id', 'client_id', 'type', 'payload', 'run_at', 'created_at', 'updated_at'],
  Evidence: ['evidence_id', 'client_id', 'code', 'run_id', 'captured_at', 'descriptor'],
  Artifacts: ['artifact_id', 'client_id', 'type', 'run_id', 'created_at', 'updated_at', 'sent_at'],
  AiRuns: ['run_id', 'client_id', 'started_at', 'finished_at'],
  AiSteps: ['run_id', 'step_key', 'batch_id', 'started_at', 'finished_at'],
  Leads: ['lead_id', 'token', 'created_at', 'updated_at', 'phone', 'source', 'status', 'decided_at', 'undo_until',
    'review_at', 'booked_at', 'pay_claimed_at', 'paid_at', 'payment_ref', 'client_id', 'dup_of']
};

var DEFAULT_ROUND = 'R1';
var CACHE_TTL_SECONDS = 1800;
var CACHE_KEYS = {
  STATIC_BUNDLE: 'thcn_static_bundle_v3'
};

var PROP_KEYS = {
  WEB_APP_URL: 'THCN_CLIENT_APP_URL',
  BACKUP_FOLDER_ID: 'THCN_BACKUP_FOLDER_ID',
  ADMIN_PIN_HASH: 'THCN_ADMIN_PIN_HASH',
  ANTHROPIC_API_KEY: 'THCN_ANTHROPIC_API_KEY'
};

var STAGE_TITLES = {
  1: 'Chuẩn bị trước buổi gặp',
  2: 'Khám phá & Chẩn đoán chiến lược',
  3: 'Nội dung & tài sản',
  4: 'Rà soát tăng trưởng & dẫn dắt tư tưởng'
};

var STAGE_CHECKLIST_LABELS_V32 = {
  1: [
    'Đủ link kênh cá nhân/tài liệu nền và dấu ấn uy tín xác minh được (Q01A/Q01B)',
    'Kết quả nổi bật hoặc bài toán thực tế có số liệu trước/sau (Q02A/Q02B)',
    'Rõ quỹ thời gian hằng tuần và phần việc cần hỗ trợ (Q03A/Q03B)',
    'Nắm được gu nội dung tham chiếu và phong cách muốn tránh (Q04A/Q04B)'
  ],
  2: [
    'Tách bạch Sự thật [F1]/[F2] và Giả định [A], có Evidence Pinning cho case/lợi thế (Q07/Q08) & VoC (Q09)',
    'Rõ ranh giới riêng tư (Q11/Q13), KPI 6–12 tháng và ngân sách (Q15) & tín hiệu Module D (chấm riêng 6 chiều nếu bật)',
    'ICP & hành vi mua (Q16–Q18), POV, Edge, Anti-positioning & Tuyên bố định vị kiểm chứng được (Q19–Q22)',
    'Mô hình kinh doanh, dòng tiền & nút thắt cung ứng khớp quỹ thời gian (Q23–Q25) — đủ dữ kiện xét duyệt Gate G2'
  ],
  3: [
    'Trụ cột giáo dục & câu chuyện cá nhân bám sát định vị, đúng ranh giới (Q26–Q27)',
    'Lead Magnet & Product Bridge dẫn mượt về dịch vụ lõi, không ép bán (Q28–Q29)',
    'Định dạng & kênh phân phối vừa sức quỹ thời gian thực tế (Q30–Q31)',
    'Chốt được kế hoạch sản xuất thử 30 ngày đầu'
  ],
  4: [
    'Đo lường chất lượng tiếp cận và tỷ lệ đúng tệp mục tiêu (Q32)',
    'Xác định được điểm nghẽn niềm tin & phản đối thường gặp khi chốt (Q33)',
    'Tái phân bổ nguồn lực theo hiệu quả nội dung 80/20 (Q34)',
    'Có bước tiến rõ về tài sản trí tuệ (IP) & kiểm chứng dẫn dắt tư tưởng (Q35–Q37)'
  ]
};

var STAGE_CHECKLIST_LABELS = STAGE_CHECKLIST_LABELS_V32;

function getActiveSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function parsePipeList_(raw) {
  if (raw === null || raw === undefined) return [];
  var str = String(raw).trim();
  if (!str) return [];
  return str
    .split(/[|\n]+/)
    .map(function (item) { return item.trim(); })
    .filter(function (item) { return item.length > 0; });
}

function parseStageList_(raw) {
  var parts = parsePipeList_(raw);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var num = parseInt(parts[i], 10);
    if (!isNaN(num) && out.indexOf(num) === -1) {
      out.push(num);
    }
  }
  out.sort(function (a, b) { return a - b; });
  return out;
}

function toBool_(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  var s = String(val).trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'CO' || s === 'CÓ';
}

// ==================== BỘ NHỚ ĐỆM TRONG MỘT LƯỢT CHẠY ====================
/**
 * Mỗi lượt gọi Google Sheet mất khoảng 0,1–0,3 giây nên trong một lượt chạy, mỗi tab chỉ đọc một lần.
 * Để không bao giờ ghi theo dữ liệu cũ: xóa khi vừa giữ được khóa (scriptLock_), xóa tab vừa ghi,
 * và upsertRowByHeader_ luôn tự đọc lại Sheet trước khi ghi.
 */
var TAB_VALUES_ = {};
var BUNDLE_MEMO_ = null;
var BASE_URL_MEMO_ = null;

function resetTabCache_() { TAB_VALUES_ = {}; }

/** Gọi ở đầu mỗi yêu cầu (doPost) và mỗi nhịp của động cơ. */
function resetExecutionCache_() {
  resetTabCache_();
  BUNDLE_MEMO_ = null;
  BASE_URL_MEMO_ = null;
}

/** Khóa chung của hệ thống; giữ được khóa thì bỏ hết dữ liệu đã đọc trước đó. */
function scriptLock_() {
  var lock = LockService.getScriptLock();
  return {
    tryLock: function (ms) {
      var ok = lock.tryLock(ms);
      if (ok) resetTabCache_();
      return ok;
    },
    waitLock: function (ms) { lock.waitLock(ms); resetTabCache_(); },
    releaseLock: function () { lock.releaseLock(); }
  };
}

// ==================== DỮ LIỆU CHUẨN BỊ SẴN (không phải mở Google Sheet) ====================
/**
 * Riêng việc mở Google Sheet đã mất khoảng 2 giây, nên phiên của khách được chuẩn bị sẵn trong CacheService.
 * Mỗi lần ghi Sheet để lại một "dấu giờ"; bản chuẩn bị bắt đầu đọc trước dấu giờ đó thì coi như đã cũ và bị bỏ.
 * Khoảng đệm 3 giây bù lệch đồng hồ giữa các máy chủ Google.
 */
var STAMP_PREFIX = 'thcn_stamp_';
var STAMP_TTL_SECONDS = 21600;
var STAMP_SKEW_MS = 3000;
var SESSION_TABS = ['Clients', 'Responses', 'StageReviews', 'Artifacts', 'Journey'];

function putStamp_(name) {
  try { CacheService.getScriptCache().put(STAMP_PREFIX + name, String(Date.now()), STAMP_TTL_SECONDS); } catch (e) {}
}

/** Gọi sau khi đã ghi xong một dòng. clientId trống = không rõ của ai, bỏ bản chuẩn bị của mọi khách. */
function markChanged_(sheetName, clientId, isNew) {
  if (sheetName === TABS.JOBS) putStamp_('jobs');
  else if (SESSION_TABS.indexOf(sheetName) !== -1) putStamp_(clientId ? 'c_' + clientId : 'all');
  if (isNew && sheetName === TABS.CLIENTS) putStamp_('new'); // khách vừa tạo chưa có trong danh sách dựng sẵn
}

/** Bản đọc lúc readAt có còn đúng so với các dấu giờ không. */
function isFresh_(readAt, stamps, names) {
  return names.every(function (n) {
    var t = parseInt(stamps[STAMP_PREFIX + n] || '0', 10);
    return !t || readAt > t + STAMP_SKEW_MS;
  });
}

function readTabAsObjects_(sheetName) {
  var values = TAB_VALUES_[sheetName];
  if (!values) {
    var sheet = getActiveSpreadsheet_().getSheetByName(sheetName);
    if (!sheet) {
      throw new Error('Không tìm thấy tab: ' + sheetName + '. Hãy chạy mục "Nâng cấp / Kiểm tra cấu trúc Sheet" trong menu.');
    }
    values = TAB_VALUES_[sheetName] = sheet.getDataRange().getValues();
  }
  if (values.length < 2) return [];

  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowArr = values[r];
    var hasAny = false;
    var obj = { _rowIndex: r + 1 };
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = rowArr[c];
      if (val !== '' && val !== null && val !== undefined && val !== false) hasAny = true;
      obj[key] = val;
    }
    if (hasAny) rows.push(obj);
  }
  return rows;
}

function getTabHeaders_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return { headers: [], map: {} };
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    if (headers[i]) map[headers[i]] = i;
  }
  return { headers: headers, map: map };
}

function upsertRowByHeader_(sheetName, recordObj, matchFn) {
  var ss = getActiveSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Không tìm thấy tab: ' + sheetName);

  delete TAB_VALUES_[sheetName];
  var allValues = sheet.getDataRange().getValues();
  var headers = allValues[0].map(function (h) { return String(h).trim(); });
  var lastRow = allValues.length;
  var targetRowIndex = -1;
  var existingRowValues = null;

  if (lastRow >= 2 && typeof matchFn === 'function') {
    for (var r = 1; r < allValues.length; r++) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = allValues[r][c];
      }
      if (matchFn(obj)) {
        targetRowIndex = r + 1;
        existingRowValues = allValues[r];
        break;
      }
    }
  }

  var rowToWrite = [];
  for (var i = 0; i < headers.length; i++) {
    var colName = headers[i];
    if (Object.prototype.hasOwnProperty.call(recordObj, colName)) {
      rowToWrite.push(recordObj[colName]);
    } else if (existingRowValues) {
      rowToWrite.push(existingRowValues[i]);
    } else {
      rowToWrite.push('');
    }
  }

  var plainCols = PLAIN_TEXT_COLUMNS[sheetName] || [];
  var cidCol = headers.indexOf('client_id');
  var changedClient = cidCol === -1 ? '' : String(rowToWrite[cidCol] || '').trim();
  if (targetRowIndex > 0) {
    var updateRange = sheet.getRange(targetRowIndex, 1, 1, headers.length);
    updateRange.setValues([rowToWrite]);
    SpreadsheetApp.flush();
    markChanged_(sheetName, changedClient);
    return { action: 'updated', rowIndex: targetRowIndex };
  } else {
    var newRowIndex = Math.max(lastRow + 1, 2);
    // Hết dòng trống thì nối thêm, nếu không Google Sheet từ chối ghi và mọi câu trả lời sau đó đều hỏng
    var maxRows = sheet.getMaxRows();
    if (newRowIndex > maxRows) sheet.insertRowsAfter(maxRows, 200);
    var insertRange = sheet.getRange(newRowIndex, 1, 1, headers.length);
    applyPlainTextToRowRange_(insertRange, headers, plainCols);
    insertRange.setValues([rowToWrite]);
    SpreadsheetApp.flush();
    markChanged_(sheetName, changedClient, true);
    return { action: 'inserted', rowIndex: newRowIndex };
  }
}

function applyPlainTextToRowRange_(rowRange, headers, plainCols) {
  if (!plainCols || plainCols.length === 0) return;
  var sheet = rowRange.getSheet();
  var rowNum = rowRange.getRow();
  // Cột đã ở dạng văn bản thì bỏ qua; cột Google Sheet không cho đổi (typed column) được nhớ lại để lần sau khỏi thử
  var cache = CacheService.getScriptCache();
  var typedKey = 'thcn_typed_cols_' + sheet.getName();
  var typed = String(cache.get(typedKey) || '').split('|');
  var formats = rowRange.getNumberFormats()[0];
  var colIndices = [];
  for (var c = 0; c < headers.length; c++) {
    if (plainCols.indexOf(headers[c]) !== -1 && formats[c] !== '@' && typed.indexOf(headers[c]) === -1) {
      colIndices.push(c + 1);
    }
  }
  if (colIndices.length === 0) return;

  // Gộp 1 lần + flush trong try để bắt lỗi typed column ngay tại chỗ (tránh lỗi bị dồn sang lần đọc/ghi kế tiếp)
  try {
    for (var i = 0; i < colIndices.length; i++) {
      sheet.getRange(rowNum, colIndices[i]).setNumberFormat('@');
    }
    SpreadsheetApp.flush();
  } catch (e) {
    // Fallback từng cột: giữ '@' cho các cột thường và bỏ qua an toàn cột typed column (Table / Dropdown / Date / Checkbox)
    for (var j = 0; j < colIndices.length; j++) {
      try {
        sheet.getRange(rowNum, colIndices[j]).setNumberFormat('@');
        SpreadsheetApp.flush();
      } catch (e2) {
        typed.push(headers[colIndices[j] - 1]);
      }
    }
    cache.put(typedKey, typed.filter(Boolean).join('|'), 21600);
  }
}

/** Xóa mọi dòng khớp điều kiện trong một tab (từ dưới lên, gộp các dòng liền nhau). Trả về số dòng đã xóa. */
function deleteRowsWhere_(sheetName, matchFn) {
  var sheet = getActiveSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) return 0;
  delete TAB_VALUES_[sheetName];
  var idx = readTabAsObjects_(sheetName).filter(matchFn).map(function (r) { return r._rowIndex; });
  if (!idx.length) return 0;
  // Google Sheets không cho xóa hết các dòng không cố định: luôn chừa sẵn dòng trống ở cuối
  if (sheet.getMaxRows() - idx.length < 3) sheet.insertRowsAfter(sheet.getMaxRows(), 10);
  for (var end = idx.length - 1; end >= 0;) {
    var start = end;
    while (start > 0 && idx[start - 1] === idx[start] - 1) start--;
    sheet.deleteRows(idx[start], end - start + 1);
    end = start - 1;
  }
  delete TAB_VALUES_[sheetName];
  SpreadsheetApp.flush();
  markChanged_(sheetName, '');
  return idx.length;
}

function appendRowByHeader_(sheetName, recordObj) {
  return upsertRowByHeader_(sheetName, recordObj, null);
}

function getStaticBundle_() {
  if (!BUNDLE_MEMO_) BUNDLE_MEMO_ = withOnlineExtras_(loadStaticBundle_());
  return BUNDLE_MEMO_;
}

function loadStaticBundle_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(CACHE_KEYS.STATIC_BUNDLE);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }

  var questions = readTabAsObjects_(TABS.QUESTIONS).map(function (q) {
    return {
      code: String(q.code || '').trim(),
      stage: parseInt(q.stage, 10) || 1,
      group: String(q.group || '').trim(),
      order: parseInt(q.order, 10) || 0,
      active: toBool_(q.active),
      mode: String(q.mode || 'self').trim().toLowerCase(),
      branch: String(q.branch || '').trim().toUpperCase(),
      output: String(q.output || '').trim(),
      question_live: String(q.question_live || '').trim(),
      question_self: String(q.question_self || '').trim(),
      self_hint: String(q.self_hint || '').trim(),
      hidden_goal: String(q.hidden_goal || '').trim(),
      probes: parsePipeList_(q.probes),
      min_words: parseInt(q.min_words, 10) || 0,
      check_vague: toBool_(q.check_vague)
    };
  });
  questions.sort(function (a, b) {
    if (a.stage !== b.stage) return a.stage - b.stage;
    return a.order - b.order;
  });

  var templatesMap = {};
  readTabAsObjects_(TABS.TEMPLATES).forEach(function (t) {
    var id = String(t.template_id || '').trim();
    if (!id) return;
    templatesMap[id] = {
      template_id: id,
      default_branch: String(t.default_branch || '').trim().toUpperCase(),
      codes: parsePipeList_(t.codes),
      description: String(t.description || '').trim(),
      stage_titles: parsePipeList_(t.stage_titles)
    };
  });

  var configMap = {};
  readTabAsObjects_(TABS.CONFIG).forEach(function (c) {
    var k = String(c.key || '').trim();
    if (k) configMap[k] = String(c.value === undefined || c.value === null ? '' : c.value);
  });

  var bundle = {
    questions: questions,
    templates: templatesMap,
    config: configMap
  };

  try {
    var serialized = JSON.stringify(bundle);
    if (serialized.length < 95000) {
      cache.put(CACHE_KEYS.STATIC_BUNDLE, serialized, CACHE_TTL_SECONDS);
    }
  } catch (e) {}
  return bundle;
}

function clearStaticCache_() {
  BUNDLE_MEMO_ = null;
  CacheService.getScriptCache().remove(CACHE_KEYS.STATIC_BUNDLE);
  putStamp_('all');
}

function generateSecureToken_(length) {
  var len = length || 24;
  var seed = Utilities.getUuid() + '|' + Utilities.getUuid() + '|' + Date.now() + '|' + Math.random();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
  var b64 = Utilities.base64EncodeWebSafe(digest).replace(/[=_-]/g, '');
  while (b64.length < len) {
    var extra = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + b64);
    b64 += Utilities.base64EncodeWebSafe(extra).replace(/[=_-]/g, '');
  }
  return b64.substring(0, len);
}

function escapeXmlTags_(text) {
  if (text === null || text === undefined) return '';
  return String(text).replace(/<\s*\//g, '<\\/');
}

function toBlockquote_(text) {
  var safe = escapeXmlTags_(text).trim();
  if (!safe) return '> *(chưa có nội dung)*';
  return safe
    .split(/\r?\n/)
    .map(function (line) { return '> ' + line; })
    .join('\n');
}

function interpolateVars_(text, client) {
  if (!text) return '';
  return String(text)
    .replace(/\{name\}/g, 'anh chị')
    .replace(/\{field\}/g, String((client && client.field) || 'lĩnh vực của anh chị'));
}

/**
 * Chuẩn hoá xưng hô của khách: 'anh' | 'chị' | '' (để chung "anh chị").
 */
function normalizeSalutation_(val) {
  var v = String(val || '').trim().toLowerCase();
  if (v === 'anh') return 'anh';
  if (v === 'chị' || v === 'chi') return 'chị';
  return '';
}

/**
 * Tên gọi thân mật theo văn hoá Việt: "chị Hà" (xưng hô + tên riêng = từ cuối của họ tên).
 * Chưa chọn xưng hô -> giữ nguyên họ tên đầy đủ.
 */
function buildAddressName_(client) {
  var name = String((client && client.name) || '').trim();
  var sal = normalizeSalutation_(client && client.salutation);
  if (!sal) return name;
  var parts = name.split(/\s+/).filter(Boolean);
  var given = parts.length ? parts[parts.length - 1] : '';
  return given ? (sal + ' ' + given) : sal;
}

/**
 * Thay "anh chị" chung chung bằng đúng xưng hô của khách (giữ chữ hoa đầu câu).
 */
function personalizeText_(text, client) {
  var s = String(text || '');
  var sal = normalizeSalutation_(client && client.salutation);
  if (!sal || !s) return s;
  var cap = sal.charAt(0).toUpperCase() + sal.slice(1);
  return s.replace(/Anh[ \/]chị/g, cap).replace(/anh[ \/]chị/g, sal);
}

/**
 * Định dạng mốc thời gian ISO (UTC) sang giờ Việt Nam "HH:mm dd/MM/yyyy" (UTC+7, không có giờ mùa hè).
 */
var VN_UTC_OFFSET_HOURS = 7;
function formatLocalTime_(iso) {
  var raw = String(iso || '').trim();
  if (!raw) return '';
  var ms = Date.parse(raw);
  if (isNaN(ms)) return raw;
  var d = new Date(ms + VN_UTC_OFFSET_HOURS * 3600 * 1000);
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ' ' +
    p2(d.getUTCDate()) + '/' + p2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
}

/**
 * Tự bổ sung cột còn thiếu ở dòng tiêu đề (an toàn với Sheet production chưa chạy "Nâng cấp cấu trúc").
 */
function ensureColumn_(sheetName, colName) {
  try {
    var sheet = getActiveSpreadsheet_().getSheetByName(sheetName);
    if (!sheet) return;
    var info = getTabHeaders_(sheet);
    if (Object.prototype.hasOwnProperty.call(info.map, colName)) return;
    sheet.getRange(1, info.headers.length + 1, 1, 1).setValues([[colName]]);
    delete TAB_VALUES_[sheetName];
  } catch (e) {}
}

function countWords_(text) {
  if (!text) return 0;
  var cleaned = String(text).trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function isRateLimited_() {
  var cache = CacheService.getScriptCache();
  var bucket = 'thcn_bad_token_' + Math.floor(Date.now() / 60000);
  return parseInt(cache.get(bucket) || '0', 10) >= 20;
}

function recordBadTokenAttempt_() {
  var cache = CacheService.getScriptCache();
  var bucket = 'thcn_bad_token_' + Math.floor(Date.now() / 60000);
  var count = parseInt(cache.get(bucket) || '0', 10) + 1;
  cache.put(bucket, String(count), 120);
}

function hashAdminPin_(pin) {
  var clean = String(pin === undefined || pin === null ? '' : pin).trim();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'thcn_admin_pin_v1|' + clean);
  return Utilities.base64EncodeWebSafe(digest).replace(/=+$/, '');
}

function constantTimeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

// Băm SHA-256 cài sẵn (để dùng ngay không cần vào Sheet cài tay; có thể đổi bất kỳ lúc nào qua menu Đặt mã PIN)
var DEFAULT_ADMIN_PIN_HASH = 'tg4kagh7PV-uNwjDKBLECgVwuGj7ZGCxHqTylLnhVx8';

function setAdminPin_(pin) {
  var clean = String(pin === undefined || pin === null ? '' : pin).trim();
  if (clean.length < 4) {
    throw new Error('Mã PIN cần tối thiểu 4 ký tự.');
  }
  var hashed = hashAdminPin_(clean);
  PropertiesService.getScriptProperties().setProperty(PROP_KEYS.ADMIN_PIN_HASH, hashed);
  return true;
}

function getStoredAdminPinHash_() {
  var fromProps = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.ADMIN_PIN_HASH);
  if (fromProps) return fromProps;
  return DEFAULT_ADMIN_PIN_HASH || '';
}

function hasAdminPin_() {
  return Boolean(getStoredAdminPinHash_());
}

function verifyAdminPin_(pin) {
  var stored = getStoredAdminPinHash_();
  if (!stored) return false;
  var clean = String(pin === undefined || pin === null ? '' : pin).trim();
  if (!clean) return false;
  return constantTimeEqual_(hashAdminPin_(clean), stored);
}

function isAdminRateLimited_() {
  var cache = CacheService.getScriptCache();
  var bucket = 'thcn_bad_admin_pin_' + Math.floor(Date.now() / 300000);
  return parseInt(cache.get(bucket) || '0', 10) >= 10;
}

function recordBadAdminAttempt_() {
  var cache = CacheService.getScriptCache();
  var bucket = 'thcn_bad_admin_pin_' + Math.floor(Date.now() / 300000);
  var count = parseInt(cache.get(bucket) || '0', 10) + 1;
  cache.put(bucket, String(count), 360);
}

function nowIso_() {
  return new Date().toISOString();
}

function findClientByToken_(token) {
  var clients = readTabAsObjects_(TABS.CLIENTS);
  for (var i = 0; i < clients.length; i++) {
    if (String(clients[i].token || '').trim() === token) {
      return normalizeClient_(clients[i]);
    }
  }
  return null;
}

function findClientById_(clientId) {
  var clients = readTabAsObjects_(TABS.CLIENTS);
  for (var i = 0; i < clients.length; i++) {
    if (String(clients[i].client_id || '').trim() === String(clientId).trim()) {
      return normalizeClient_(clients[i]);
    }
  }
  return null;
}

function normalizeClient_(raw) {
  return {
    _rowIndex: raw._rowIndex,
    client_id: String(raw.client_id || '').trim(),
    token: String(raw.token || '').trim(),
    name: String(raw.name || '').trim(),
    field: String(raw.field || '').trim(),
    template: String(raw.template || 'v32').trim(),
    include: parsePipeList_(raw.include),
    exclude: parsePipeList_(raw.exclude),
    branch: String(raw.branch || '').trim().toUpperCase(),
    stages_open: parseStageList_(raw.stages_open),
    stages_locked: parseStageList_(raw.stages_locked),
    show_probes: toBool_(raw.show_probes),
    intro: String(raw.intro || '').trim(),
    deadline: String(raw.deadline || '').trim(),
    status: String(raw.status || 'active').trim().toLowerCase(),
    consent_at: String(raw.consent_at || '').trim(),
    consent_version: String(raw.consent_version || '').trim(),
    created_at: String(raw.created_at || '').trim(),
    salutation: normalizeSalutation_(raw.salutation),
    email: String(raw.email || '').trim(),
    phone: String(raw.phone || '').trim(),
    lead_id: String(raw.lead_id || '').trim(),
    project_id: String(raw.project_id || '').trim(),
    format: normalizeFormat_(raw.format)
  };
}

// ==================== HÌNH THỨC: ONLINE HOẶC GẶP TRỰC TIẾP ====================
/**
 * Một bộ câu hỏi, một hồ sơ, hai cách làm:
 * - 'meet'   (mặc định): khách trả lời Phần 1 trên link, Phần 2 chuyên gia hỏi trong buổi gặp.
 * - 'online': khách trả lời Phần 1 và Phần 2 liền một mạch trên link, gửi một lần.
 * Dữ liệu luôn lưu theo phần gốc (1, 2). Chỉ lúc hiển thị cho khách online mới ghép Phần 1 vào Phần 2,
 * nên đổi hình thức giữa chừng không mất câu trả lời nào.
 */
var ONLINE_STAGE = 2;
/** Các phần gốc gộp thành một bài online: Chuẩn bị, Khám phá & Chẩn đoán, Nội dung. Phần 4 chuyên gia mở sau. */
var ONLINE_MERGED_STAGES = [1, 2, 3];
/** Gửi bài xong, khách online tự sửa câu trả lời được trong chừng này giờ. */
var ONLINE_EDIT_HOURS = 24;
var ONLINE_STAGE_TITLE = 'Phỏng vấn online';

/**
 * Lời câu hỏi riêng cho bài online: khách tự trả lời một mình, không có người ngồi cạnh để ngắt ý.
 * - question: câu chính, chỉ hỏi một ý.
 * - follow: câu hỏi bổ sung, đào sâu đúng ý vừa hỏi; hiện sau khi khách trả lời câu chính, trả lời nằm ở cột answer_extra.
 * - hint: gợi ý cách trả lời, không phải một câu hỏi khác.
 * - probes: thay các gợi ý hỏi sâu trong Sheet khi chúng trùng với câu mới. short_ok: trả lời ngắn cũng được, không hỏi dồn.
 * Ý thuộc chuyện khác thì tách thành câu riêng trong ONLINE_EXTRA_QUESTIONS, không nhét vào follow hay hint.
 * Dùng thay chữ trong Sheet khi khách làm online. Bản gặp trực tiếp chỉ dùng lời này cho các câu trong MEET_REWRITE_CODES, còn lại lấy từ Sheet.
 */
var ONLINE_QUESTION_TEXT = {
  Q01A: {
    question: 'Anh chị gửi giúp các link kênh cá nhân, website, bài viết hoặc phỏng vấn công khai tiêu biểu nhất của mình nhé.',
    follow: 'Ngoài những gì đã công khai, anh chị có giải thưởng, chứng nhận hay dự án lớn nào muốn bổ sung không?'
  },
  Q01B: {
    question: 'Anh chị gửi giúp link trang cá nhân đang dùng nhiều nhất nhé.',
    hint: 'Facebook, LinkedIn hoặc kênh khác đều được. Chưa có kênh nào thì anh chị ghi "chưa có".',
    follow: ''
  },
  Q03A: {
    question: 'Mỗi tuần anh chị dành được khoảng bao nhiêu giờ để làm nội dung?',
    follow: 'Với quỹ thời gian đó, phần nào anh chị muốn tự làm và phần nào cần người hỗ trợ?'
  },
  Q03B: {
    question: 'Mỗi tuần anh chị dành được khoảng bao nhiêu giờ để làm nội dung?',
    follow: 'Với quỹ thời gian đó, phần nào anh chị muốn tự làm và phần nào cần người hỗ trợ?'
  },
  Q04A: {
    question: 'Anh chị thường thích theo dõi 2–3 nhân vật nào trên mạng xã hội, trong hoặc ngoài ngành?',
    follow: 'Điều gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút?'
  },
  Q04B: {
    question: 'Anh chị thường thích theo dõi 2–3 nhân vật nào trên mạng xã hội, trong hoặc ngoài ngành?',
    follow: 'Điều gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút?'
  },
  Q05: {
    question: 'Khi đồng nghiệp hoặc người quen gặp khó khăn, họ thường tìm đến anh chị để nhờ gỡ rối việc gì nhất?',
    follow: 'Lần gần nhất có người nhờ như vậy, họ đã hỏi anh chị câu gì?'
  },
  Q06: {
    question: 'Cơ duyên hoặc khoảnh khắc nào đã đưa anh chị đến với lĩnh vực hiện tại?',
    follow: 'Để theo đuổi con đường này, anh chị đã phải vượt qua hoặc đánh đổi điều gì?'
  },
  Q07: {
    question: 'Anh chị kể một trường hợp khách hàng hoặc dự án tiêu biểu nhất mà mình từng trực tiếp xử lý: lúc đầu họ gặp khó khăn gì và anh chị đã gỡ ra sao?',
    hint: 'Chưa có khách thì anh chị kể một việc ở công ty hoặc một lần giúp người quen.',
    follow: 'Sau đó kết quả thay đổi thế nào, có con số trước và sau nào không?'
  },
  Q08: {
    question: 'Đâu là ca khó nhất mà người khác chưa xử lý được nhưng anh chị đã gỡ được?',
    hint: 'Chưa có khách thì anh chị kể một việc ở công ty.',
    follow: 'Ở ca đó, anh chị đã làm khác người trước ở điểm nào?'
  },
  Q09: {
    question: 'Trong lời cảm ơn hoặc lời giới thiệu gần nhất, khách hàng hoặc đồng nghiệp đã dùng những từ nào để mô tả về anh chị?',
    hint: 'Anh chị mở lại tin nhắn rồi chép nguyên văn giúp nhé.',
    follow: 'Trong những từ đó, anh chị muốn được nhớ tới bằng từ nào nhất?'
  },
  Q10: {
    question: 'Đâu là trải nghiệm chưa như ý hoặc cú vấp nghề nghiệp lớn nhất của anh chị?',
    follow: 'Cái giá phải trả lúc đó là gì?'
  },
  Q11: {
    question: 'Có nguyên tắc cốt lõi nào mà nếu khách hàng hoặc đối tác đi ngược lại, anh chị sẵn sàng từ chối hợp tác dù cơ hội đó rất lớn?',
    follow: 'Anh chị đã từng từ chối khách hàng hoặc hợp đồng nào vì nguyên tắc này chưa?'
  },
  Q12: {
    question: 'Điều giá trị nhất nào về anh chị mà người xem trên mạng hiện chưa thấy được?',
    hint: 'Có trang cá nhân thì anh chị mở xem lại một lượt rồi trả lời nhé.',
    follow: 'Có nội dung nào trên mạng dễ khiến người xem hiểu nhầm về anh chị không?',
    probes: ['Nội dung nào phản ánh đúng nhất năng lực hiện tại?', 'Kiểu thể hiện nào khiến anh chị thấy thiếu tự nhiên nhất?']
  },
  Q13: {
    question: 'Để giữ sự bình yên cho cá nhân và gia đình, có giới hạn riêng tư nào anh chị tuyệt đối không muốn đưa lên mạng xã hội?',
    hint: 'Có thể là hình ảnh con cái, chuyện gia đình, thu nhập, quan điểm cá nhân.',
    follow: 'Có chủ đề nào chia sẻ được nhưng cần hỏi ý anh chị trước không?'
  },
  Q14: {
    question: 'Trong khoảng 3 tháng gần đây, tình huống nào khiến anh chị quyết định phải làm thương hiệu cá nhân ngay lúc này?',
    follow: 'Nếu để thêm một năm nữa mới làm, anh chị thấy mình sẽ bỏ lỡ cơ hội hoặc khoản doanh thu nào?'
  },
  Q15: {
    question: 'Sau 6 đến 12 tháng tới, kết quả cụ thể nào sẽ khiến anh chị thấy việc đầu tư lần này hoàn toàn xứng đáng?',
    hint: 'Anh chị ghi con số hiện tại và con số muốn đạt nếu có.',
    follow: 'Nếu chỉ được chọn một ưu tiên, anh chị chọn điều nào: nhiều người biết tới, được giới chuyên môn nể trọng, hay có thêm khách hàng trả phí cao?'
  },
  Q16A: {
    question: 'Trong số những người anh chị có thể hỗ trợ, nhóm khách hàng nào đang gặp vấn đề cấp bách nhất?',
    hint: 'Mô tả càng cụ thể càng tốt: vai trò, ngành, quy mô.',
    follow: 'Trong nhóm đó, ai là người sẵn sàng chi trả xứng đáng nhất để giải quyết vấn đề?'
  },
  Q16B: {
    question: 'Trong các mối quan hệ xung quanh, nhóm người nào hay than phiền nhất về vấn đề mà anh chị có thể giúp giải quyết?',
    hint: 'Mô tả càng cụ thể càng tốt: họ là ai, đang than phiền chuyện gì.',
    follow: 'Trong số đó, ai đang chịu áp lực lớn nhất nếu không giải quyết sớm?'
  },
  Q17: {
    question: 'Chuyện gì thường xảy ra khiến nhóm khách hàng đó phải bắt đầu đi tìm giải pháp?',
    hint: 'Chưa có khách thì anh chị kể về người mà mình muốn phục vụ.',
    follow: 'Trước khi tìm đến anh chị, họ thường đã thử cách nào mà chưa ổn?'
  },
  Q18: {
    question: 'Trước khi ra quyết định, họ thường tìm thông tin ở đâu hoặc hỏi ý kiến ai?',
    hint: 'Có thể là một nhóm Facebook, một kênh, một tờ báo hoặc một người trong công ty.',
    follow: 'Điều gì thường khiến họ còn chần chừ?'
  },
  Q19: {
    question: 'Trong ngành của anh chị, lời khuyên phổ biến nào đang khiến khách hàng hiểu sai hoặc làm sai?',
    follow: 'Trải nghiệm hoặc số liệu nào cho anh chị thấy điều ngược lại mới đúng?'
  },
  Q20: {
    question: 'Điều gì trong cách làm của anh chị khiến khách chọn anh chị thay vì một bên khác?',
    hint: 'Chưa có khách thì anh chị nghĩ tới lý do người quen tìm đến mình.',
    follow: 'Trong những điều đó, phần nào bên khác khó sao chép nhất?'
  },
  Q21: {
    question: 'Có kiểu hình ảnh hoặc nhãn mác nào trong ngành mà anh chị tuyệt đối không muốn bị gắn vào?',
    follow: 'Kiểu làm truyền thông nào trong ngành khiến anh chị thấy phản cảm nhất, vì sao?'
  },
  Q22: {
    question: 'Nếu chỉ nói một câu, anh chị đang giúp ai, giải quyết vấn đề gì và đạt được kết quả gì?',
    follow: 'Nếu kể lại câu đó cho một người ngoài ngành, anh chị sẽ nói thế nào để họ hiểu ngay?'
  },
  Q23A: {
    question: 'Trong các sản phẩm hoặc dịch vụ gắn với chuyên môn cốt lõi, cái nào đang mang lại lợi nhuận tốt nhất cho anh chị?',
    follow: 'Có dịch vụ nào đang bán nhưng anh chị muốn thu gọn bớt không?'
  },
  Q24A: {
    question: 'Khi giao việc cho đội ngũ, khâu nào anh chị vẫn phải trực tiếp xử lý hoặc chỉnh sửa nhiều nhất?',
    hint: 'Làm một mình thì anh chị kể khâu tốn thời gian nhất.',
    follow: 'Khâu đó đã có quy trình hoặc tiêu chuẩn viết sẵn chưa?'
  },
  Q25A: {
    question: 'Nếu tháng tới có thêm 20–30 khách hàng, quy trình hiện tại có đáp ứng kịp không?',
    follow: 'Lúc đó khâu nào sẽ quá tải đầu tiên?'
  },
  Q23B: {
    question: 'Trong 6 tháng tới, anh chị muốn tạo thu nhập từ chuyên môn của mình bằng hình thức nào?',
    hint: 'Có thể là tư vấn 1-1, đào tạo, dịch vụ trọn gói hoặc sản phẩm số.',
    follow: 'Với quỹ thời gian hiện tại, anh chị dự kiến khi nào có khoản thu đầu tiên từ hình thức đó?'
  },
  Q24B: {
    question: 'Đã có ai thật sự trả tiền cho lời khuyên hoặc sự hỗ trợ chuyên môn của anh chị chưa?',
    follow: 'Theo anh chị, điều gì khiến họ đồng ý trả, hoặc còn chưa trả?'
  },
  Q25B: {
    question: 'Nếu tuần tới anh chị mở một gói thử nghiệm cho 5 người đầu tiên, anh chị sẽ mời những ai?',
    follow: 'Nếu cả 5 người đồng ý, khâu nào anh chị thấy thiếu tự tin nhất: định giá, chào hàng hay bàn giao kết quả?'
  },
  // Phần Nội dung và phần Tăng trưởng: dùng chung cho online và gặp trực tiếp
  Q26: {
    question: 'Khách mới thường hỏi đi hỏi lại những câu nào trước khi quyết định làm việc với anh chị?',
    hint: 'Anh chị ghi khoảng 5–10 câu, càng giống lời khách càng tốt.',
    follow: 'Câu nào anh chị phải giải thích kỹ nhất thì khách mới hiểu?',
    probes: ['Câu nào xuất hiện ở giai đoạn nhận biết, câu nào khi so sánh giải pháp?', 'Câu hỏi nào cản trở quyết định mua?', 'Có sai lầm phổ biến nào khách thường tự làm rồi hỏng trước khi tìm tới anh chị?']
  },
  Q27: {
    question: 'Ngoài chuyên môn, anh chị thấy thoải mái chia sẻ những chuyện gì về đời sống hoặc hậu trường công việc?',
    follow: 'Đồng nghiệp thân thiết thấy anh chị ngoài đời khác lúc làm việc ở điểm nào?',
    probes: ['Câu chuyện nào thể hiện giá trị sống? Câu chuyện nào thể hiện cách làm nghề?', 'Nội dung nào vượt qua ranh giới riêng tư?']
  },
  Q28: {
    question: 'Trong tài liệu anh chị đang dùng hằng ngày, có công cụ, checklist hay biểu mẫu nào tặng được cho khách dùng thử không?',
    follow: 'Nếu mở một buổi chia sẻ 30 phút, anh chị chọn chủ đề nào?'
  },
  Q29: {
    question: 'Sau khi dùng tài liệu hoặc nghe buổi chia sẻ đó, khách tự giải quyết được tới đâu?',
    follow: 'Phần nào họ vẫn cần anh chị đồng hành?',
    probes: ['Sản phẩm trả phí có thực sự cần thiết không?', 'Có dấu hiệu hành vi nào cho thấy người dùng muốn bước tiếp?']
  },
  Q30: {
    question: 'Khi giải thích một vấn đề phức tạp, anh chị thấy tự nhiên nhất khi viết, nói trước ống kính, trò chuyện hay vẽ sơ đồ?',
    follow: 'Cách nào anh chị có thể làm đều mỗi tuần?',
    probes: ['Định dạng nào phù hợp với hành vi của khách hàng?', 'Định dạng nào tạo được bằng chứng chuyên môn?']
  },
  Q31: {
    question: 'Nếu chỉ chọn một kênh để đăng đều trong 6 tháng tới, anh chị chọn kênh nào?',
    follow: 'Vì sao anh chị tin khách hàng của mình có mặt ở kênh đó?',
    probes: ['Kênh nào phù hợp với định dạng sở trường?', 'Có 1–2 kênh phụ nào muốn tận dụng thêm không?', 'Ai chịu trách nhiệm vận hành và đo lường?']
  },
  Q32: {
    question: 'Trong 3 tháng qua, những người mới tìm đến có hiểu đúng chuyên môn cốt lõi của anh chị không?',
    hint: 'Anh chị ước lượng bằng phần trăm cũng được.',
    follow: 'Khi mở lời, họ hay nhắc tới bài viết hoặc video nào nhất?',
    probes: ['Khoảng bao nhiêu phần trăm người hỏi thăm là đúng nhóm khách mong muốn?']
  },
  Q33: {
    question: 'Khi tư vấn, băn khoăn nào của khách vẫn lặp lại nhiều nhất?',
    follow: 'Khách chưa chốt thường vì lý do nào: mức phí, chưa tin kết quả hay chưa đúng thời điểm?',
    probes: ['Nội dung đã chia sẻ có giúp khách bớt băn khoăn trước buổi tư vấn không?']
  },
  Q34: {
    question: 'Nhóm nội dung nào đang mang lại khách hàng chất lượng nhất?',
    follow: 'Nhóm nào tốn nhiều công nhưng chưa ra kết quả tương xứng?',
    probes: ['Nếu tinh gọn 50% khối lượng nội dung để dồn lực cho phần hiệu quả nhất, anh chị giữ lại mảng nào?']
  },
  Q35: {
    question: 'Những ca thành công của anh chị thường đi qua các bước chung nào?',
    follow: 'Nếu đặt một cái tên dễ nhớ cho cách làm đó, anh chị gọi là gì?',
    probes: ['Bước nào là dấu ấn riêng mà bên khác không có?']
  },
  Q36: {
    question: 'Đã có đồng nghiệp, học viên hoặc khách hàng nào nhắc lại câu nói hay áp dụng cách làm của anh chị chưa?',
    hint: 'Có link hoặc ảnh chụp thì anh chị gửi kèm nhé.',
    short_ok: true
  },
  Q37: {
    question: 'Anh chị mong cộng đồng trong ngành thay đổi thói quen hay tiêu chuẩn làm nghề nào?',
    follow: '5 năm nữa, anh chị muốn được nhớ đến vì đóng góp lớn nhất nào?',
    probes: ['Vì sao thay đổi đó quan trọng với anh chị?']
  }
};

/** Câu không hỏi trong bài online: trùng ý với Q07 và Q08. */
var ONLINE_SKIP_CODES = ['Q02A', 'Q02B'];

/** Câu chỉ có trong bài online: ý vốn nằm trong gợi ý của câu khác nhưng là một chuyện riêng. Không nằm trong Sheet; câu trả lời vẫn lưu ở tab Responses. */
var ONLINE_EXTRA_QUESTIONS = [
  { code: 'ON_XACNHAN', after: 'Q09', group: 'B1.N2', output: 'Kho bằng chứng thô',
    question: 'Trong số khách hàng hoặc đồng nghiệp cũ, ai sẵn sàng xác nhận chất lượng làm việc của anh chị khi cần?',
    goal: 'Nguồn xác minh độc lập.' },
  { code: 'ON_BAIHOC', after: 'Q10', group: 'B1.N3', output: 'Bài học nghề nghiệp',
    question: 'Sau cú vấp đó, nguyên tắc làm việc của anh chị đã thay đổi thế nào?',
    goal: 'Nguyên tắc hình thành từ thất bại.' },
  { code: 'ON_BINHLUAN', after: 'Q13', group: 'B1.N3', output: 'Ranh giới riêng tư & phong cách',
    question: 'Khi gặp bình luận trái chiều trên mạng, anh chị thường xử lý thế nào?',
    goal: 'Cách ứng xử trước công chúng.' },
  { code: 'ON_DUYET', after: 'ON_BINHLUAN', group: 'B1.N3', output: 'Ranh giới riêng tư & phong cách',
    question: 'Nếu một bài viết đúng khoảng 80% ý nhưng câu chữ hơi khác thói quen, anh chị duyệt đăng luôn hay muốn chỉnh từng chữ?',
    follow: 'Phần nào anh chị luôn muốn tự xem trước khi bài được đăng?',
    goal: 'Phong cách và mức tham gia duyệt nội dung.' },
  { code: 'ON_KHACHKHO', after: 'Q18', group: 'B2.N1', branch: 'A', output: 'ICP Hypothesis',
    question: 'Trong các khách hàng từng làm việc cùng, nhóm nào tốn công chăm sóc nhất nhưng trả phí thấp nhất?',
    follow: 'Anh chị có muốn tiếp tục thu hút nhóm này không?',
    goal: 'Nhóm khách không nên ưu tiên.' },
  { code: 'ON_NGANSACH', after: 'Q25B', group: 'B2.N4', output: 'Mức độ sẵn sàng',
    question: 'Ngân sách anh chị dự kiến mỗi tháng cho thương hiệu cá nhân khoảng bao nhiêu?',
    hint: 'Ước lượng một khoảng là đủ. Chưa định ngân sách thì anh chị ghi "chưa có" nhé.',
    goal: 'Năng lực đầu tư hằng tháng.' }
];

/**
 * Câu của bản gặp trực tiếp dùng chung lời với bài online: 3 câu khách tự điền trước (Q01, Q03, Q04) 10 câu hỏi trong buổi gặp, và cả phần Nội dung, phần Tăng trưởng.
 * Các câu còn lại của bản gặp trực tiếp lấy từ Sheet như cũ.
 */
var MEET_REWRITE_CODES = ['Q01A', 'Q01B', 'Q03A', 'Q03B', 'Q04A', 'Q04B', 'Q08', 'Q10', 'Q12', 'Q16A', 'Q16B', 'Q17', 'Q20', 'Q22', 'Q25B',
  'Q26', 'Q27', 'Q28', 'Q29', 'Q30', 'Q31', 'Q32', 'Q33', 'Q34', 'Q35', 'Q36', 'Q37'];

/** Câu có lời riêng cho buổi gặp: khách đã kể 2–3 kết quả ở câu tự điền (Q02) nên ở đây chỉ chọn một để đào sâu. */
var MEET_QUESTION_TEXT = {
  Q07: {
    question: 'Trong các kết quả anh chị đã gửi trước, mình chọn một trường hợp tiêu biểu nhất: lúc đầu họ gặp khó khăn gì và anh chị đã gỡ ra sao?',
    follow: 'Sau đó kết quả thay đổi thế nào, có con số trước và sau nào không?',
    probes: ['Đâu là phần anh chị trực tiếp làm, đâu là phần của đội ngũ?', 'Kết quả nào đo được, kết quả nào chỉ là cảm nhận?', 'Có tài liệu nào có thể xác minh?']
  }
};

/** Ý không còn nằm trong lời câu hỏi, chuyển sang "Gợi ý hỏi sâu" của câu liên quan trong buổi gặp để không mất. */
var MEET_EXTRA_PROBES = {
  Q09: ['Trong số khách hàng hoặc đồng nghiệp cũ, ai sẵn sàng xác nhận chất lượng làm việc khi cần?'],
  Q10: ['Sau cú vấp đó, nguyên tắc làm việc đã thay đổi thế nào?'],
  Q12: ['Mở ảnh chụp trang cá nhân của khách để cùng xem.'],
  Q13: ['Khi gặp bình luận trái chiều trên mạng, anh chị thường xử lý thế nào?', 'Nếu một bài viết đúng khoảng 80% ý nhưng câu chữ hơi khác thói quen, anh chị duyệt đăng luôn hay muốn chỉnh từng chữ?'],
  Q15: ['Ngân sách dự kiến mỗi tháng cho thương hiệu cá nhân khoảng bao nhiêu?'],
  Q16A: ['Nhóm khách nào tốn công chăm sóc nhất nhưng trả phí thấp nhất?'],
  Q25B: ['Quy trình, thời gian và cam kết đầu ra đã sẵn sàng tới đâu?']
};

/** Câu lọc ở cuối phần mục tiêu. Khách chọn "Có" thì mở thêm chặng tầm nhìn, chọn "Hiện tại" thì đi thẳng tới phần khách hàng. */
var VISION_CODE = 'ON_TAMNHIN';
var VISION_CHOICES = ['Có, tôi muốn chia sẻ', 'Hiện tại tôi tập trung vào công việc'];
var VISION_GROUP = 'B1.TN';
[
  { code: VISION_CODE, group: 'B1.N4', choices: VISION_CHOICES,
    question: 'Ngoài công việc và thu nhập, anh chị có điều gì muốn thay đổi cho ngành nghề hoặc xã hội không?',
    goal: 'Lọc: khách có tầm nhìn vượt ra ngoài việc kinh doanh hay chưa.' },
  { code: 'ON_TRANTRO',
    question: 'Trong ngành hoặc ngoài xã hội, điều gì khiến anh chị trăn trở nhiều năm mà vẫn chưa thấy ai giải quyết ổn thỏa?',
    follow: 'Ai đang chịu thiệt nhiều nhất vì điều đó?',
    goal: 'Vấn đề lớn mà khách thật sự quan tâm.' },
  { code: 'ON_CHUYENBIEN',
    question: 'Trải nghiệm nào đã thay đổi cách anh chị nhìn về con người, về nghề hoặc về cuộc sống?',
    hint: 'Một lần gặp gỡ, một biến cố hay một chuyến đi đều được.',
    follow: 'Trước trải nghiệm đó, anh chị từng nghĩ khác thế nào?',
    goal: 'Gốc rễ của thế giới quan.' },
  { code: 'ON_NIEMTIN',
    question: 'Điều gì anh chị vẫn tin, dù nhiều người trong ngành chưa đồng ý?',
    hint: 'Ở đây là niềm tin về con người, về nghề hoặc về cuộc sống, không cần là kiến thức chuyên môn.',
    follow: 'Niềm tin đó thể hiện thế nào trong cách anh chị làm việc hằng ngày?',
    goal: 'Niềm tin sâu và mức nhất quán với hành động.' },
  { code: 'ON_LYTUONG',
    question: 'Điều gì anh chị thấy rất đúng về lý tưởng, nhưng lại khó làm trong thực tế?',
    follow: 'Khi buộc phải chọn giữa lý tưởng và thực tế, anh chị ưu tiên điều gì?',
    goal: 'Độ chín của tư tưởng khi va chạm thực tế.' },
  { code: 'ON_THAYDOI',
    question: 'Trong 5 đến 10 năm tới, nếu chỉ được tạo ra một thay đổi, anh chị muốn đó là thay đổi gì?',
    follow: 'Dấu hiệu nào sẽ cho anh chị biết thay đổi đó đã thành sự thật?',
    goal: 'Tầm nhìn cụ thể, có dấu hiệu nhận biết.' },
  { code: 'ON_CHOAI',
    question: 'Anh chị muốn thay đổi đó đến với ai trước tiên?',
    follow: 'Vì sao anh chị chọn nhóm người này trước?',
    goal: 'Nhóm người và phạm vi ảnh hưởng.' },
  { code: 'ON_DELAI',
    question: 'Nhiều năm sau nhìn lại, anh chị mong điều gì vẫn tiếp tục nhờ những gì mình đã đóng góp?',
    hint: 'Có thể là một cách làm, một cộng đồng, một tổ chức hoặc một cách nghĩ.',
    follow: 'Anh chị mong ai sẽ tiếp nối điều đó?',
    goal: 'Di sản khách muốn để lại.' },
  { code: 'ON_LANTOA',
    question: 'Anh chị muốn dùng cách nào để mọi người không chỉ đồng tình mà còn bắt tay vào làm?',
    hint: 'Ví dụ: giảng dạy, viết sách, làm sản phẩm, xây cộng đồng.',
    follow: 'Trong cách đó, anh chị muốn trực tiếp đảm nhận vai trò gì?',
    goal: 'Con đường đưa tư tưởng thành hành động.' },
  { code: 'ON_DALAM',
    question: 'Anh chị đã làm việc gì, dù nhỏ, để góp phần tạo ra thay đổi đó?',
    hint: 'Chưa làm gì thì anh chị ghi "chưa có" nhé.',
    follow: 'Việc đó đã mang lại điều gì cho những người xung quanh?',
    goal: 'Hành động thật đứng sau tầm nhìn.' },
  { code: 'ON_DANGCAN',
    question: 'Điều gì đang cản anh chị đi tiếp trên con đường này?',
    follow: 'Nếu có thêm một người đồng hành, anh chị mong người đó giúp việc gì nhất?',
    goal: 'Rào cản và nguồn lực còn thiếu.' },
  { code: 'ON_VIECDAU',
    question: 'Với những gì đang có, việc đầu tiên anh chị có thể làm là gì?',
    follow: 'Anh chị muốn bắt đầu việc đó vào khoảng thời gian nào?',
    goal: 'Bước đầu tiên nối tầm nhìn với hành động.' }
].forEach(function (x, i, list) {
  ONLINE_EXTRA_QUESTIONS.push(Object.assign({ group: VISION_GROUP, output: 'Thế giới quan & tầm nhìn', after: i ? list[i - 1].code : 'Q15' }, x,
    i ? { show_if: { code: VISION_CODE, value: VISION_CHOICES[0] } } : {}));
});

/** Câu chỉ hiện khi khách đã chọn đúng câu trả lời ở câu lọc. answers: {mã câu: câu trả lời}. Trùng với isShown trong docs/logic.js. */
function isShown_(q, answers) {
  return !q.show_if || String((answers && answers[q.show_if.code]) || '').trim() === q.show_if.value;
}

/** Ghép câu riêng của bài online vào ngân hàng câu hỏi, đúng sau câu gốc mà nó tách ra. */
function withOnlineExtras_(bundle) {
  ONLINE_EXTRA_QUESTIONS.forEach(function (x) {
    var codes = bundle.questions.map(function (q) { return q.code; });
    var at = codes.indexOf(x.after);
    if (at === -1 || codes.indexOf(x.code) !== -1) return;
    bundle.questions.splice(at + 1, 0, {
      code: x.code, stage: ONLINE_STAGE, group: x.group, order: bundle.questions[at].order, active: true,
      mode: 'hybrid', branch: x.branch || '', output: x.output, question_live: x.question, question_self: x.question, self_hint: x.hint || '', self_follow: x.follow || '',
      hidden_goal: x.goal, probes: [], min_words: 0, check_vague: false, online_only: true, choices: x.choices || null, show_if: x.show_if || null
    });
  });
  return bundle;
}

function normalizeFormat_(val) {
  return String(val || '').trim().toLowerCase() === 'online' ? 'online' : 'meet';
}

function isOnlineClient_(client) {
  return Boolean(client) && client.format === 'online' && String(client.template || '').indexOf('v32') === 0;
}

/** Phần mà khách nhìn thấy ứng với phần lưu trong Sheet. */
function portalStage_(client, stage) {
  return isOnlineClient_(client) && ONLINE_MERGED_STAGES.indexOf(stage) !== -1 ? ONLINE_STAGE : stage;
}

/** Danh sách phần đang mở như khách nhìn thấy. */
function portalOpenStages_(client) {
  var out = [];
  client.stages_open.forEach(function (s) {
    var p = portalStage_(client, s);
    if (out.indexOf(p) === -1) out.push(p);
  });
  return out;
}

/** Danh sách phần đã khóa như khách nhìn thấy: bài online chỉ khóa khi Phần 2 khóa. */
function portalLockedStages_(client) {
  return isOnlineClient_(client)
    ? client.stages_locked.filter(function (s) { return s === ONLINE_STAGE || ONLINE_MERGED_STAGES.indexOf(s) === -1; })
    : client.stages_locked;
}

/** Phần kế tiếp sau một phần: bài online đã gồm Phần 1 tới 3 nên sau đó là Phần 4. */
function nextStageOf_(client, stage) {
  return portalStage_(client, stage) === ONLINE_STAGE && isOnlineClient_(client) ? Math.max.apply(null, ONLINE_MERGED_STAGES) + 1 : stage + 1;
}

function editDeadline_(fromMs) {
  return new Date(fromMs + ONLINE_EDIT_HOURS * 3600 * 1000).toISOString();
}

/** Hạn tự sửa của từng phần khách online đã gửi: {phần: giờ ISO}. Gửi lại không kéo dài hạn, chỉ chuyên gia mở lại được. */
function onlineEditUntil_(client, round) {
  var out = {};
  if (!isOnlineClient_(client)) return out;
  readTabAsObjects_(TABS.STAGE_REVIEWS).forEach(function (r) {
    var sent = String(r.submitted_at || '').trim(), st = parseInt(r.stage, 10);
    if (String(r.client_id || '').trim() !== client.client_id || !sent || portalStage_(client, st) !== st) return;
    if ((String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) !== round) return;
    out[st] = String(r.edit_until || '').trim() || editDeadline_(Date.parse(sent));
  });
  return out;
}

/** Phần khách không sửa được nữa: chuyên gia đã khóa, hoặc bài online đã quá hạn tự sửa. */
function portalClosedStages_(client, round) {
  var closed = portalLockedStages_(client).slice();
  var until = onlineEditUntil_(client, round);
  Object.keys(until).forEach(function (s) {
    if (Date.parse(until[s]) <= Date.now() && closed.indexOf(Number(s)) === -1) closed.push(Number(s));
  });
  return closed;
}

/** Câu dùng cho bài online: có lời riêng thì dùng lời riêng, câu chỉ hỏi trực tiếp thành câu tự trả lời. */
function onlineQuestion_(q) {
  var alt = ONLINE_QUESTION_TEXT[q.code];
  if (!alt) return q;
  return Object.assign(withText_(q, alt), { mode: q.mode === 'live' ? 'hybrid' : q.mode });
}

/** Thay lời của một câu bằng lời khai báo trong ONLINE_QUESTION_TEXT hoặc MEET_QUESTION_TEXT. */
function withText_(q, alt) {
  return Object.assign({}, q, { question_self: alt.question, question_live: alt.question, self_hint: alt.hint || '', self_follow: alt.follow || '', probes: alt.probes || q.probes },
    alt.short_ok ? { min_words: 0, check_vague: false } : {});
}

/** {mã câu: lời mới} của bản gặp trực tiếp. */
function meetTexts_() {
  var out = Object.assign({}, MEET_QUESTION_TEXT);
  MEET_REWRITE_CODES.forEach(function (code) { out[code] = ONLINE_QUESTION_TEXT[code]; });
  return out;
}

/** Câu dùng cho bản gặp trực tiếp: vài câu dùng lời mới, cách hỏi (tự điền hay hỏi trực tiếp) giữ nguyên. */
function meetQuestion_(q) {
  var alt = MEET_QUESTION_TEXT[q.code] || (MEET_REWRITE_CODES.indexOf(q.code) !== -1 && ONLINE_QUESTION_TEXT[q.code]);
  var extra = MEET_EXTRA_PROBES[q.code];
  var out = alt ? withText_(q, alt) : q;
  return extra ? Object.assign({}, out, { probes: out.probes.concat(extra) }) : out;
}

/** Nhãn đứng trước phần khách kể thêm trong các bản xuất: có câu hỏi bổ sung thì ghi rõ câu đã hỏi. */
function extraLabel_(q, client) {
  return q.self_follow ? 'Câu hỏi bổ sung: ' + interpolateVars_(q.self_follow, client) : 'Dẫn chứng bổ sung';
}

/** Câu không thuộc hình thức của khách (khách đổi hình thức giữa chừng thì có thể đã trả lời rồi). */
function offFormat_(q, online) {
  return online ? ONLINE_SKIP_CODES.indexOf(q.code) !== -1 : Boolean(q.online_only);
}

/**
 * Lọc danh sách câu hỏi áp dụng cho 1 khách cụ thể.
 * - options.includeLive: true cho Export/CommandCenter, FALSE (mặc định) cho trang khách.
 * - options.stageFilter: số giai đoạn cụ thể (1..4), bỏ trống sẽ lọc theo stages_open.
 * - options.answered: {mã câu: câu trả lời}. Có truyền vào thì bỏ các câu tầm nhìn khách không mở. Câu không thuộc hình thức của khách nhưng đã có trả lời thì vẫn đưa vào cuối, gắn kept.
 */
function resolveClientQuestions_(client, bundle, options) {
  var opts = options || {};
  var includeLive = !!opts.includeLive;
  var stageFilter = opts.stageFilter ? parseInt(opts.stageFilter, 10) : null;

  var tpl = bundle.templates[client.template] || bundle.templates['v32'] || { codes: [], default_branch: '' };
  var codeSet = {};
  tpl.codes.forEach(function (c) { codeSet[c] = true; });
  client.include.forEach(function (c) { codeSet[c] = true; });
  client.exclude.forEach(function (c) { delete codeSet[c]; });

  var effectiveBranch = client.branch || tpl.default_branch || '';
  var openStages = stageFilter ? [stageFilter] : client.stages_open;
  var online = isOnlineClient_(client);
  if (online && (openStages.indexOf(ONLINE_STAGE) !== -1 || (!stageFilter && openStages.some(function (s) { return ONLINE_MERGED_STAGES.indexOf(s) !== -1; })))) {
    openStages = openStages.concat(ONLINE_MERGED_STAGES);
  }
  var needsBranchChoice = false;
  var hasBranchA = false;
  var hasBranchB = false;
  var branchCount = { A: 0, B: 0 };

  var matched = [];
  var kept = [];
  bundle.questions.forEach(function (q) {
    if (!q.active) return;
    if (q.online_only ? (!isV32Client_(client) || client.exclude.indexOf(q.code) !== -1) : !codeSet[q.code]) return;
    if (openStages.indexOf(q.stage) === -1) return;
    if (opts.answered && !isShown_(q, opts.answered)) return;
    if (offFormat_(q, online)) {
      if (opts.answered && opts.answered[q.code] && (!q.branch || !effectiveBranch || q.branch === effectiveBranch)) kept.push(Object.assign({}, q, { kept: true }));
      return;
    }
    if (online) q = onlineQuestion_(q);
    else if (isV32Client_(client)) q = meetQuestion_(q);
    if (!includeLive && q.mode === 'live') return;

    if (q.branch === 'A') hasBranchA = true;
    if (q.branch === 'B') hasBranchB = true;
    if (q.branch === 'A' || q.branch === 'B') branchCount[q.branch]++;

    if (q.branch) {
      if (!effectiveBranch) {
        needsBranchChoice = true;
        return;
      }
      if (q.branch !== effectiveBranch) return;
    }

    matched.push(q);
  });

  if (!effectiveBranch && !(hasBranchA && hasBranchB)) {
    needsBranchChoice = false;
  }

  // Bài online nối nhiều phần gốc: câu chuyên sâu của Phần 2 phải đứng trước câu của Phần 3
  if (online) matched = [1, 2, 3, 4, 5].reduce(function (out, st) { return out.concat(matched.filter(function (q) { return q.stage === st; })); }, []);

  return {
    questions: matched.concat(kept),
    effectiveBranch: effectiveBranch,
    needsBranchChoice: needsBranchChoice,
    pendingBranchCount: needsBranchChoice ? Math.max(branchCount.A, branchCount.B) : 0
  };
}

function getClientAppBaseUrl_() {
  if (BASE_URL_MEMO_ === null) BASE_URL_MEMO_ = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.WEB_APP_URL) || '';
  return BASE_URL_MEMO_;
}

function buildClientLink_(token, preloadedBaseUrl) {
  var baseUrl = (preloadedBaseUrl !== undefined && preloadedBaseUrl !== null)
    ? String(preloadedBaseUrl)
    : getClientAppBaseUrl_();
  return baseUrl ? (baseUrl + '#k=' + token) : ('#k=' + token);
}

/**
 * Đọc trọn bộ dữ liệu vận hành trong ĐÚNG 1 LƯỢT DUY NHẤT (1 lần/tab) để tránh lặp RPC Google Sheets.
 * - Questions/Templates/Config lấy từ CacheService (0 lượt đọc Sheet khi cache nóng)
 * - Clients/Responses/LiveNotes/StageReviews đọc đúng 1 lần mỗi tab.
 */
function readWorkbookSnapshot_() {
  var bundle = getStaticBundle_();
  var baseUrl = getClientAppBaseUrl_();
  var clients = readTabAsObjects_(TABS.CLIENTS).map(normalizeClient_);
  var responses = readTabAsObjects_(TABS.RESPONSES);
  var liveNotes = readTabAsObjects_(TABS.LIVE_NOTES);
  var stageReviews = readTabAsObjects_(TABS.STAGE_REVIEWS);

  var clientMap = {};
  clients.forEach(function (c) {
    if (c.client_id) clientMap[c.client_id] = c;
  });

  return {
    bundle: bundle,
    baseUrl: baseUrl,
    clients: clients,
    clientMap: clientMap,
    responses: responses,
    liveNotes: liveNotes,
    stageReviews: stageReviews
  };
}

/**
 * Chuyển đối tượng thành chuỗi JSON an toàn để nhúng trực tiếp vào thẻ <script type="application/json">.
 */
function safeJsonForHtml_(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

var EVENT_LOG_MAX_ROWS = 2000;

/**
 * Ghi nhật ký sự kiện / sự cố vào tab EventLog (append-only, tự dọn giữ tối đa 2.000 dòng).
 * Luôn bọc try/catch để tuyệt đối không làm gián đoạn luồng chính của khách hàng.
 */
function logEvent_(level, eventName, clientId, stage, detail) {
  try {
    var ss = getActiveSpreadsheet_();
    if (!ss) return;
    var sheet = ss.getSheetByName(TABS.EVENT_LOG);
    if (!sheet) {
      sheet = ss.insertSheet(TABS.EVENT_LOG);
      sheet.getRange(1, 1, 1, SCHEMAS.EventLog.length).setValues([SCHEMAS.EventLog]);
      sheet.setFrozenRows(1);
    }
    var row = [
      nowIso_(),
      String(level || 'INFO').toUpperCase(),
      String(eventName || 'EVENT'),
      String(clientId || ''),
      stage !== undefined && stage !== null && stage !== '' ? String(stage) : '',
      String(detail || '').slice(0, 500)
    ];
    sheet.appendRow(row); // tự nối thêm dòng khi tab đã đầy
    delete TAB_VALUES_[TABS.EVENT_LOG];
    var lastRow = sheet.getLastRow();
    if (lastRow > EVENT_LOG_MAX_ROWS + 1 && typeof sheet.deleteRows === 'function') {
      sheet.deleteRows(2, Math.min(200, lastRow - EVENT_LOG_MAX_ROWS - 1));
    }
  } catch (e) {}
}
