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
    'salutation', 'email', 'phone', 'lead_id', 'project_id'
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
    'review_note', 'approved_summary'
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
    'paid_amount', 'payment_ref', 'client_id', 'dup_of', 'history'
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
  StageReviews: ['client_id', 'round', 'submitted_at'],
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
    'Rõ quỹ thời gian hằng tuần, nguồn lực đội ngũ và ngân sách (Q03A/Q03B)',
    'Nắm được gu nội dung tham chiếu và phong cách muốn tránh (Q04A/Q04B)'
  ],
  2: [
    'Tách bạch Sự thật [F1]/[F2] và Giả định [A], có Evidence Pinning cho case/lợi thế (Q07/Q08) & VoC (Q09)',
    'Rõ ranh giới riêng tư (Q11/Q13), KPI 6–12 tháng (Q15) & tín hiệu Module D (chấm riêng 6 chiều nếu bật)',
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
  if (!BUNDLE_MEMO_) BUNDLE_MEMO_ = loadStaticBundle_();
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
    project_id: String(raw.project_id || '').trim()
  };
}

/**
 * Lọc danh sách câu hỏi áp dụng cho 1 khách cụ thể.
 * - options.includeLive: true cho Export/CommandCenter, FALSE (mặc định) cho trang khách.
 * - options.stageFilter: số giai đoạn cụ thể (1..4), bỏ trống sẽ lọc theo stages_open.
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
  var needsBranchChoice = false;
  var hasBranchA = false;
  var hasBranchB = false;
  var branchCount = { A: 0, B: 0 };

  var matched = [];
  bundle.questions.forEach(function (q) {
    if (!q.active) return;
    if (!codeSet[q.code]) return;
    if (openStages.indexOf(q.stage) === -1) return;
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

  return {
    questions: matched,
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
