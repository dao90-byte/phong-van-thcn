/**
 * Orchestrator.gs — v5 động cơ tự lái: hàng đợi việc (tab Jobs) + nhịp chạy mỗi phút.
 *
 * Loại việc:
 *   ai_run            {run_id}   Tiến một lượt chạy AI nhiều bước (gửi bước đủ điều kiện, kiểm tra batch, chốt kết quả)
 *   submit_notify     {stage, round} Email báo chuyên gia khách vừa gửi một phần
 *   reminder_prework  {}         Nhắc khách làm phần Chuẩn bị nếu quá hạn
 *   send_report_email {gate_id}  Gửi email báo khách đã có báo cáo (sau G2), đính kèm PDF nếu bật
 *   export_doc        {artifact_id} Xuất báo cáo ra Google Docs + PDF (thư mục THCN_AI_Data)
 *
 * Trạng thái: queued → running → done | failed | cancelled. Lỗi thử lại sau 1 / 5 / 30 phút, quá 3 lần → failed
 * (hiện lên màn Hôm nay để bấm thử lại).
 */

var JOB_BACKOFF_SECONDS = [60, 300, 1800];
var JOB_MAX_ATTEMPTS = 3;
var TICK_BUDGET_MS_TRIGGER = 270 * 1000;
var TICK_BUDGET_MS_REQUEST = 20 * 1000;

function enqueueJob_(clientId, type, payload, delaySec) {
  var id = shortUid_('JB');
  var now = new Date();
  appendRowByHeader_(TABS.JOBS, {
    job_id: id,
    client_id: clientId || '',
    type: type,
    payload: JSON.stringify(payload || {}),
    status: 'queued',
    run_at: new Date(now.getTime() + Math.max(0, delaySec || 0) * 1000).toISOString(),
    attempts: 0,
    last_error: '',
    created_at: now.toISOString(),
    updated_at: now.toISOString()
  });
  return id;
}

function readJobs_() {
  return readTabAsObjects_(TABS.JOBS).map(function (j) {
    var payload = {};
    try { payload = JSON.parse(String(j.payload || '{}')); } catch (e) {}
    return {
      job_id: String(j.job_id || ''), client_id: String(j.client_id || ''), type: String(j.type || ''),
      payload: payload, status: String(j.status || 'queued'), run_at: String(j.run_at || ''),
      attempts: parseInt(j.attempts, 10) || 0, last_error: String(j.last_error || ''),
      created_at: String(j.created_at || ''), updated_at: String(j.updated_at || '')
    };
  });
}

function updateJob_(jobId, patch) {
  var rec = { job_id: jobId, updated_at: nowIso_() };
  Object.keys(patch).forEach(function (k) { rec[k] = patch[k]; });
  upsertRowByHeader_(TABS.JOBS, rec, function (row) { return String(row.job_id || '') === jobId; });
}

function cancelJobs_(clientId, type) {
  readJobs_().forEach(function (j) {
    if (j.client_id === clientId && j.type === type && j.status === 'queued') {
      updateJob_(j.job_id, { status: 'cancelled' });
    }
  });
}

function retryJob_(jobId) {
  updateJob_(jobId, { status: 'queued', attempts: 0, last_error: '', run_at: nowIso_() });
  return { ok: true };
}

/** Điểm vào cho trigger thời gian (mỗi phút). */
function orchestratorTick() {
  CacheService.getScriptCache().put('thcn_tick_alive', '1', 300);
  var stats = hasNoJobDue_() ? { processed: 0, idle: true } : runOrchestrator_(TICK_BUDGET_MS_TRIGGER);
  try { prepareSessions_(); } catch (e) { logEvent_('WARN', 'PREPARE_SESSION_FAILED', '', '', e && e.message ? e.message : String(e)); }
  return stats;
}

/**
 * Nhịp trước đã đọc hàng đợi, chưa có việc nào đến hạn và từ đó không ai thêm việc: khỏi mở Google Sheet.
 * Nhờ vậy nhịp rảnh chỉ tốn phần nhỏ của giây, không ăn hết hạn mức chạy nền mỗi ngày (90 phút với Gmail thường).
 * Dù vậy cứ 10 phút vẫn đọc lại một lần.
 */
var JOBS_PEEK_KEY = 'thcn_jobs_peek';
function hasNoJobDue_() {
  try {
    var cache = CacheService.getScriptCache();
    var peek = JSON.parse(cache.get(JOBS_PEEK_KEY) || 'null');
    if (!peek || Date.now() - peek.at > 10 * 60 * 1000) return false;
    if (peek.next && peek.next <= Date.now()) return false;
    return isFresh_(peek.at, cache.getAll([STAMP_PREFIX + 'jobs']), ['jobs']);
  } catch (e) {
    return false;
  }
}

/**
 * Chạy các việc đến hạn trong ngân sách thời gian. Trả về thống kê.
 * KHÔNG giữ script lock suốt nhịp (khách đang nộp bài cần lock đó) – dùng cờ chạy trong Script Properties
 * để hai nhịp không chồng nhau; cờ tự hết hạn sau 6 phút nếu nhịp trước bị ngắt giữa chừng.
 */
function runOrchestrator_(budgetMs) {
  var started = Date.now();
  var props = PropertiesService.getScriptProperties();
  var flag = parseInt(props.getProperty('THCN_TICK_RUNNING') || '0', 10);
  if (flag && started - flag < 6 * 60 * 1000) return { skipped: 'running', processed: 0 };
  props.setProperty('THCN_TICK_RUNNING', String(started));
  var stats = { processed: 0, done: 0, rescheduled: 0, failed: 0 };
  try {
    var guard = 0;
    var seen = {};
    while (Date.now() - started < budgetMs && guard < 50) {
      guard++;
      resetExecutionCache_(); // khách và chuyên gia có thể vừa ghi dữ liệu trong lúc việc trước đang chạy
      var nowMs = Date.now();
      var jobs = readJobs_();
      var due = jobs.filter(function (j) {
        return j.status === 'queued' && !seen[j.job_id] && (Date.parse(j.run_at) || 0) <= nowMs;
      });
      if (!due.length) {
        rememberJobsPeek_(jobs, nowMs);
        break;
      }
      due.sort(function (a, b) { return (Date.parse(a.run_at) || 0) - (Date.parse(b.run_at) || 0); });
      var job = due[0];
      seen[job.job_id] = true;
      stats.processed++;
      var outcome = executeJob_(job);
      stats[outcome] = (stats[outcome] || 0) + 1;
    }
  } finally {
    props.deleteProperty('THCN_TICK_RUNNING');
  }
  return stats;
}

function rememberJobsPeek_(jobs, readAt) {
  var next = 0;
  jobs.forEach(function (j) {
    if (j.status !== 'queued') return;
    var t = Date.parse(j.run_at) || 1; // việc đã chạy hụt trong nhịp này thì nhịp sau phải đọc lại
    if (!next || t < next) next = t;
  });
  try { CacheService.getScriptCache().put(JOBS_PEEK_KEY, JSON.stringify({ at: readAt, next: next }), 900); } catch (e) {}
}

/** Nhịp mỗi phút có đang chạy thật không (dấu hiệu trong 5 phút gần nhất). */
function isEngineAlive_() {
  return CacheService.getScriptCache().get('thcn_tick_alive') === '1';
}

function executeJob_(job) {
  updateJob_(job.job_id, { status: 'running' });
  try {
    var res = runJobHandler_(job) || { done: true };
    if (res.done) {
      updateJob_(job.job_id, { status: 'done', last_error: '' });
      return 'done';
    }
    updateJob_(job.job_id, {
      status: 'queued',
      run_at: new Date(Date.now() + (res.delaySec || 60) * 1000).toISOString()
    });
    return 'rescheduled';
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    var attempts = job.attempts + 1;
    if (attempts >= JOB_MAX_ATTEMPTS) {
      updateJob_(job.job_id, { status: 'failed', attempts: attempts, last_error: msg.slice(0, 1000) });
      logEvent_('ERROR', 'JOB_FAILED', job.client_id, '', job.type + ': ' + msg);
      onJobFailed_(job, msg);
      return 'failed';
    }
    updateJob_(job.job_id, {
      status: 'queued', attempts: attempts, last_error: msg.slice(0, 1000),
      run_at: new Date(Date.now() + JOB_BACKOFF_SECONDS[attempts - 1] * 1000).toISOString()
    });
    logEvent_('WARN', 'JOB_RETRY', job.client_id, '', job.type + ' lần ' + attempts + ': ' + msg);
    return 'rescheduled';
  }
}

function runJobHandler_(job) {
  switch (job.type) {
    case 'ai_run':
      return aiAdvanceRun_(job.payload.run_id);
    case 'submit_notify':
      return jobSubmitNotify_(job);
    case 'reminder_prework':
      return jobReminderPrework_(job);
    case 'send_report_email':
      return jobSendReportEmail_(job);
    case 'export_doc':
      exportArtifactToDoc_(job.payload.artifact_id);
      return { done: true };
    case 'lead_qualify':
      return runLeadQualify_(job.payload.lead_id || job.client_id);
    case 'lead_notify':
      return jobLeadNotify_(job);
    case 'lead_pending_timeout':
      return jobLeadPendingTimeout_(job);
    case 'lead_nurture_review':
      return jobLeadNurtureReview_(job);
    default:
      throw new Error('Loại việc không hỗ trợ: ' + job.type);
  }
}

function onJobFailed_(job, msg) {
  if (job.type === 'lead_qualify' && job.payload && job.payload.lead_id) {
    // AI lỗi hẳn → không để lead treo: chuyển chuyên gia quyết định
    try { updateLead_(job.payload.lead_id, { status: 'WAIT_DECISION', ai_summary: 'AI lỗi: ' + String(msg).slice(0, 200) }, 'AI thẩm định lỗi – chờ chuyên gia'); } catch (e) {}
  }
  if (job.type === 'ai_run' && job.payload && job.payload.run_id) {
    try { failAiRun_(job.payload.run_id, msg); } catch (e) {}
  }
}

function jobReminderPrework_(job) {
  var client = findClientById_(job.client_id);
  var j = getJourney_(job.client_id);
  if (!client || !j || j.substate !== 'S3-PREWORK') return { done: true };
  if (!client.email) {
    logEvent_('INFO', 'REMINDER_SKIPPED', client.client_id, '', 'Không có email khách – nhắc thủ công qua Zalo');
    return { done: true };
  }
  var link = buildClientLink_(client.token, getClientAppBaseUrl_());
  var who = (client.salutation || 'Anh chị');
  if (isOnlineClient_(client)) {
    MailApp.sendEmail(client.email,
      'Nhắc nhẹ: bài phỏng vấn online',
      'Chào ' + who + ' ' + client.name + ',\n\n' +
      'Bài phỏng vấn online chia thành từng chặng ngắn, ' + who.toLowerCase() + ' làm dần lúc nào tiện cũng được. Những câu đã trả lời vẫn được lưu.\n' +
      (link ? ('Mở tại đây: ' + link + '\n') : '') + '\nTrân trọng.');
    logEvent_('INFO', 'REMINDER_SENT', client.client_id, '', 'online');
    return { done: true };
  }
  MailApp.sendEmail(client.email,
    'Nhắc nhẹ: phần Chuẩn bị trước buổi gặp',
    'Chào ' + who + ' ' + client.name + ',\n\n' +
    'Phần Chuẩn bị (khoảng 15 phút) giúp buổi gặp tập trung đúng vào điều quan trọng nhất của ' + who.toLowerCase() + '.\n' +
    (link ? ('Mở tại đây: ' + link + '\n') : '') + '\nTrân trọng.');
  logEvent_('INFO', 'REMINDER_SENT', client.client_id, '', 'prework');
  return { done: true };
}

function jobSendReportEmail_(job) {
  var gateId = job.payload && job.payload.gate_id;
  var g = readGates_(job.client_id).filter(function (x) { return x.gate_id === gateId; })[0];
  if (!g || g.status !== 'active') return { done: true };
  if (!toBool_(getConfigValue_('client_email_report', 'TRUE'))) return { done: true };
  var client = findClientById_(job.client_id);
  if (!client || !client.email) return { done: true };
  var link = buildClientLink_(client.token, getClientAppBaseUrl_());
  var who = (client.salutation || 'Anh chị');
  var options = {};
  var attachNote = '';
  if (g.artifact_id && toBool_(getConfigValue_('client_email_attach_pdf', 'TRUE'))) {
    try {
      var pdf = getReportPdfBlob_(g.artifact_id);
      if (pdf) { options.attachments = [pdf]; attachNote = 'Bản PDF được đính kèm trong email này để tiện lưu lại.\n'; }
    } catch (e) {
      logEvent_('WARN', 'REPORT_PDF_ATTACH', client.client_id, '', e && e.message ? e.message : String(e));
    }
  }
  MailApp.sendEmail(client.email,
    'Báo cáo chẩn đoán thương hiệu cá nhân đã sẵn sàng',
    'Chào ' + who + ' ' + client.name + ',\n\n' +
    'Báo cáo chẩn đoán của ' + who.toLowerCase() + ' đã sẵn sàng. ' +
    'Sau khi đọc, ' + who.toLowerCase() + ' có thể chọn hướng đi tiếp ngay trên cùng trang.\n' +
    attachNote +
    (link ? ('Xem báo cáo: ' + link + '\n') : '') + '\nTrân trọng.', options);
  logEvent_('INFO', 'REPORT_EMAILED', client.client_id, '', gateId);
  return { done: true };
}

/** PDF của báo cáo để đính kèm email: dùng bản đã xuất, chưa có thì xuất ngay. */
function getReportPdfBlob_(artifactId) {
  var art = readArtifacts_('').filter(function (a) { return a.artifact_id === artifactId; })[0];
  if (!art) return null;
  var fileId = art.pdf_file_id;
  if (!fileId) fileId = exportArtifactToDoc_(artifactId).pdf_file_id;
  return fileId ? DriveApp.getFileById(fileId).getBlob() : null;
}

// ==================== TRIGGER ====================
function installOrchestratorTrigger() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'orchestratorTick';
  });
  if (exists) return { installed: false, message: 'Động cơ tự lái đã bật sẵn.' };
  ScriptApp.newTrigger('orchestratorTick').timeBased().everyMinutes(1).create();
  return { installed: true, message: 'Đã bật động cơ tự lái (chạy mỗi phút).' };
}

function isOrchestratorInstalled_() {
  try {
    return ScriptApp.getProjectTriggers().some(function (t) {
      return t.getHandlerFunction() === 'orchestratorTick';
    });
  } catch (e) {
    return false;
  }
}
