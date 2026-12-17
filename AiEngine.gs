/**
 * AiEngine.gs — v5 Lớp AI: chạy pipeline nhiều bước bằng Claude API (HTTP thô qua UrlFetchApp).
 *
 * - Pipeline/bước khai báo ở tab Pipelines (model, effort, max_tokens, transport, prompt, schema JSON).
 * - transport = batch  : Message Batches API (rẻ 50%, không vướng giới hạn 60 giây của UrlFetch) → hỏi lại mỗi phút.
 *   transport = direct : gọi thẳng /v1/messages (dùng cho việc cần ngay như gắn mã ghi chú buổi gặp).
 *   Config ai_mode = mock: AI giả lập, không gọi mạng, không tốn tiền (dùng cho sandbox / chạy thử).
 * - Tri thức nền (Knowledge Pack + Instructions thương hiệu + Google Doc tùy chọn) đặt ở system và được cache.
 * - Đầu ra JSON theo schema (output_config.format) → ghi vào Evidence / Artifacts / AiSteps.
 * - Bước QA không đạt → viết lại báo cáo + kiểm tra lại đúng 1 lần.
 * - Theo dõi token + chi phí từng bước; chạm trần ngân sách tháng thì dừng.
 */

var AI_API_BASE = 'https://api.anthropic.com/v1';
var AI_API_VERSION = '2026-10-21';
var AI_FALLBACK_BETA = 'server-side-fallback-2026-07-01';
var AI_MAX_QA_RETRIES = 1;
var AI_PAUSED_MSG = 'AI đang tạm ngừng. Anh chị tự thao tác, hoặc bật lại AI ở mục Hệ thống.';

// Giá USD / 1 triệu token (đầu vào, đầu ra). Cache đọc = 0.1× đầu vào, cache ghi = 1.25× đầu vào, Batch = 50%.
var AI_PRICES = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.10, output: 0.50 }
};

// ==================== ĐỌC CẤU HÌNH PIPELINE ====================
function getPipelineSteps_(pipelineId) {
  var defModel = String(getConfigValue_('ai_default_model', 'claude-opus-5-5'));
  return readTabAsObjects_(TABS.PIPELINES).filter(function (r) {
    return String(r.pipeline_id || '').trim() === pipelineId && toBool_(r.active);
  }).map(function (r) {
    var schema = null;
    try { schema = JSON.parse(String(r.schema || '')); } catch (e) {}
    return {
      step_key: String(r.step_key || '').trim(),
      step_no: parseInt(r.step_no, 10) || 0,
      title: String(r.title || ''),
      depends_on: parsePipeList_(r.depends_on),
      model: String(r.model || '').trim() || defModel,
      effort: String(r.effort || 'medium').trim().toLowerCase(),
      max_tokens: parseInt(r.max_tokens, 10) || 8000,
      transport: String(r.transport || 'batch').trim().toLowerCase(),
      output_kind: String(r.output_kind || 'json').trim(),
      prompt: String(r.prompt || ''),
      schema: schema
    };
  }).sort(function (a, b) { return a.step_no - b.step_no; });
}

// ==================== LƯỢT CHẠY (AiRuns / AiSteps) ====================
function readAiRuns_(clientId) {
  return readTabAsObjects_(TABS.AI_RUNS).filter(function (r) {
    return !clientId || String(r.client_id || '').trim() === clientId;
  }).map(function (r) {
    return {
      run_id: String(r.run_id || ''), client_id: String(r.client_id || ''), pipeline: String(r.pipeline || ''),
      status: String(r.status || ''), requested_by: String(r.requested_by || ''),
      started_at: String(r.started_at || ''), finished_at: String(r.finished_at || ''),
      input_tokens: parseInt(r.input_tokens, 10) || 0, output_tokens: parseInt(r.output_tokens, 10) || 0,
      cost_usd: parseFloat(r.cost_usd) || 0, error: String(r.error || ''), qa_retries: parseInt(r.qa_retries, 10) || 0
    };
  });
}

function getAiRun_(runId) {
  return readAiRuns_('').filter(function (r) { return r.run_id === runId; })[0] || null;
}

function updateAiRun_(runId, patch) {
  var rec = { run_id: runId };
  Object.keys(patch).forEach(function (k) { rec[k] = patch[k]; });
  upsertRowByHeader_(TABS.AI_RUNS, rec, function (row) { return String(row.run_id || '') === runId; });
}

function readAiSteps_(runId) {
  return readTabAsObjects_(TABS.AI_STEPS).filter(function (s) {
    return !runId || String(s.run_id || '') === runId;
  }).map(function (s) {
    return {
      run_id: String(s.run_id || ''), step_key: String(s.step_key || ''), step_no: parseInt(s.step_no, 10) || 0,
      status: String(s.status || 'pending'), model: String(s.model || ''), effort: String(s.effort || ''),
      transport: String(s.transport || ''), batch_id: String(s.batch_id || ''), output: String(s.output || ''),
      error: String(s.error || ''), attempts: parseInt(s.attempts, 10) || 0,
      input_tokens: parseInt(s.input_tokens, 10) || 0, output_tokens: parseInt(s.output_tokens, 10) || 0,
      cache_read_tokens: parseInt(s.cache_read_tokens, 10) || 0, cost_usd: parseFloat(s.cost_usd) || 0,
      started_at: String(s.started_at || ''), finished_at: String(s.finished_at || '')
    };
  }).sort(function (a, b) { return a.step_no - b.step_no; });
}

function updateAiStep_(runId, stepKey, patch) {
  var rec = { run_id: runId, step_key: stepKey };
  Object.keys(patch).forEach(function (k) { rec[k] = patch[k]; });
  upsertRowByHeader_(TABS.AI_STEPS, rec, function (row) {
    return String(row.run_id || '') === runId && String(row.step_key || '') === stepKey;
  });
}

function getStepOutput_(step) {
  var txt = loadLargeText_(step.output);
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { return null; }
}

/** Tạo lượt chạy + các bước + việc cho động cơ. Không tạo trùng khi đã có lượt cùng loại đang chạy. */
function startAiRun_(clientId, pipelineId, requestedBy) {
  if (isAiPaused_()) throw new Error(AI_PAUSED_MSG);
  var active = readAiRuns_(clientId).filter(function (r) {
    return r.pipeline === pipelineId && (r.status === 'queued' || r.status === 'running');
  })[0];
  if (active) return active.run_id;

  var steps = getPipelineSteps_(pipelineId);
  if (!steps.length) throw new Error('Pipeline ' + pipelineId + ' chưa có bước nào (tab Pipelines). Hãy chạy Nâng cấp lên v5.');
  var runId = shortUid_('RUN');
  var now = nowIso_();
  appendRowByHeader_(TABS.AI_RUNS, {
    run_id: runId, client_id: clientId, pipeline: pipelineId, status: 'queued', requested_by: requestedBy || 'system',
    started_at: now, finished_at: '', input_tokens: 0, output_tokens: 0, cost_usd: 0, error: '', qa_retries: 0
  });
  var modDActive = pipelineId === 'S3_DIAGNOSIS' ? isModuleDActive_(clientId) : false;
  steps.forEach(function (s) {
    var skipModD = (pipelineId === 'S3_DIAGNOSIS' && s.step_key === 'module_d' && !modDActive);
    appendRowByHeader_(TABS.AI_STEPS, {
      run_id: runId, step_key: s.step_key, step_no: s.step_no, status: skipModD ? 'skipped' : 'pending', model: s.model, effort: s.effort,
      transport: s.transport, batch_id: '', output: '', error: '', attempts: 0, input_tokens: 0, output_tokens: 0,
      cache_read_tokens: 0, cost_usd: 0, started_at: '', finished_at: ''
    });
  });
  enqueueJob_(clientId, 'ai_run', { run_id: runId }, 0);
  logEvent_('INFO', 'AI_RUN_START', clientId, '', pipelineId + ' ' + runId + ' by ' + (requestedBy || 'system'));
  return runId;
}

function failAiRun_(runId, msg) {
  var run = getAiRun_(runId);
  if (!run || run.status === 'failed' || run.status === 'done') return;
  updateAiRun_(runId, { status: 'failed', finished_at: nowIso_(), error: String(msg || '').slice(0, 1000) });
  logEvent_('ERROR', 'AI_RUN_FAILED', run.client_id, '', run.pipeline + ': ' + msg);
  journeyOnEvent_(run.client_id, 'AI_RUN_FAILED', { pipeline: run.pipeline, run_id: runId, error: msg });
}

// ==================== TIẾN MỘT LƯỢT CHẠY ====================
/**
 * Gọi bởi job ai_run. Trả về { done: true } khi lượt chạy kết thúc, hoặc { done: false, delaySec } để hẹn lần sau.
 * Lỗi mạng/tạm thời → ném lỗi để động cơ tự thử lại (1/5/30 phút).
 */
function aiAdvanceRun_(runId) {
  var run = getAiRun_(runId);
  if (!run) return { done: true };
  if (run.status === 'done' || run.status === 'failed' || run.status === 'cancelled') return { done: true };
  if (isAiPaused_()) {
    // Dừng hẳn lượt đang dở (không để chạy tiếp ngầm rồi đè lên việc chuyên gia đã làm)
    updateAiRun_(runId, { status: 'cancelled', finished_at: nowIso_(), error: 'Dừng vì AI đang tạm ngừng' });
    logEvent_('INFO', 'AI_RUN_CANCELLED', run.client_id, '', run.pipeline + ' ' + runId);
    return { done: true };
  }

  var mode = String(getConfigValue_('ai_mode', 'live')).toLowerCase() === 'mock' ? 'mock' : 'live';
  if (mode === 'live' && !getAnthropicKey_()) {
    failAiRun_(runId, 'Chưa đặt khóa Claude API. Mở Google Sheet → menu ⚙️ Tư vấn THCN → Quản trị hệ thống → Đặt khóa Claude API (hoặc đặt ai_mode = mock để chạy thử).');
    return { done: true };
  }
  if (mode === 'live' && isAiBudgetExceeded_()) {
    failAiRun_(runId, 'Đã chạm trần ngân sách AI tháng này (Config ai_monthly_budget_usd). Tăng trần rồi bấm chạy lại.');
    return { done: true };
  }
  if (run.status === 'queued') updateAiRun_(runId, { status: 'running' });

  var defs = {};
  getPipelineSteps_(run.pipeline).forEach(function (d) { defs[d.step_key] = d; });
  var started = Date.now();
  var ctx = null;

  for (var loop = 0; loop < 12 && Date.now() - started < 200000; loop++) {
    var steps = readAiSteps_(runId);
    var byKey = {};
    steps.forEach(function (s) { byKey[s.step_key] = s; });

    var failed = steps.filter(function (s) { return s.status === 'failed'; })[0];
    if (failed) {
      failAiRun_(runId, 'Bước "' + failed.step_key + '" lỗi: ' + failed.error);
      return { done: true };
    }
    if (steps.every(function (s) { return s.status === 'done' || s.status === 'skipped'; })) {
      finalizeAiRun_(run, steps);
      return { done: true };
    }

    var progressed = false;

    // 1) Hỏi kết quả các batch đã gửi
    var batchIds = {};
    steps.forEach(function (s) { if (s.status === 'submitted' && s.batch_id) batchIds[s.batch_id] = true; });
    Object.keys(batchIds).forEach(function (bid) {
      var res = pollBatch_(bid);
      if (!res) return;
      if (!ctx) ctx = buildRunContext_(run);
      Object.keys(res).forEach(function (key) {
        if (!byKey[key] || byKey[key].status !== 'submitted') return;
        var r = res[key];
        if (r.error) updateAiStep_(runId, key, { status: 'failed', error: r.error, finished_at: nowIso_() });
        else handleStepMessage_(run, defs[key], r.message, 'batch', ctx);
        progressed = true;
      });
    });
    if (progressed) continue;

    // 2) Gửi các bước đã đủ phụ thuộc
    var ready = steps.filter(function (s) {
      if (s.status !== 'pending') return false;
      var d = defs[s.step_key];
      if (!d) return false;
      var depsOk = d.depends_on.every(function (dep) {
        return byKey[dep] && (byKey[dep].status === 'done' || byKey[dep].status === 'skipped');
      });
      if (!depsOk) return false;
      // Tương thích Sheet cũ: dòng report cũ có thể chưa có module_d trong depends_on
      if (s.step_key === 'report' && byKey.module_d && byKey.module_d.status !== 'done' && byKey.module_d.status !== 'skipped') {
        return false;
      }
      return true;
    });
    if (!ready.length) break;
    if (!ctx) ctx = buildRunContext_(run);

    var batchReqs = [];
    ready.forEach(function (s) {
      var d = defs[s.step_key];
      var params = buildStepParams_(run, d, byKey, ctx);
      updateAiStep_(runId, s.step_key, { started_at: nowIso_(), attempts: s.attempts + 1 });
      if (mode === 'mock') {
        handleStepOutput_(run, d, mockStepOutput_(d.step_key, ctx, byKey), { input_tokens: 0, output_tokens: 0 }, 'mock', ctx);
      } else if (d.transport === 'direct') {
        var msg = callClaudeDirect_(params);
        handleStepMessage_(run, d, msg, 'direct', ctx);
      } else {
        batchReqs.push({ custom_id: d.step_key, params: params });
      }
    });
    if (batchReqs.length) {
      var batchId = submitBatch_(batchReqs);
      batchReqs.forEach(function (r) {
        updateAiStep_(runId, r.custom_id, { status: 'submitted', batch_id: batchId });
      });
      return { done: false, delaySec: 60 };
    }
  }
  var still = readAiSteps_(runId).some(function (s) { return s.status === 'submitted'; });
  return { done: false, delaySec: still ? 60 : 5 };
}

function finalizeAiRun_(run, steps) {
  var tin = 0, tout = 0, cost = 0;
  steps.forEach(function (s) { tin += s.input_tokens; tout += s.output_tokens; cost += s.cost_usd; });
  var qaStep = steps.filter(function (s) { return s.step_key === 'qa'; })[0];
  var qa = qaStep ? getStepOutput_(qaStep) : null;
  updateAiRun_(run.run_id, {
    status: 'done', finished_at: nowIso_(), input_tokens: tin, output_tokens: tout,
    cost_usd: Math.round(cost * 10000) / 10000, error: ''
  });
  logEvent_('INFO', 'AI_RUN_DONE', run.client_id, '', run.pipeline + ' $' + cost.toFixed(4));
  journeyOnEvent_(run.client_id, 'AI_RUN_DONE', {
    pipeline: run.pipeline, run_id: run.run_id, qa_pass: qa ? !!qa.pass : true
  });
}

// ==================== XỬ LÝ ĐẦU RA TỪNG BƯỚC ====================
function handleStepMessage_(run, def, message, transport, ctx) {
  var parsed;
  try {
    parsed = parseClaudeJson_(message, def.step_key);
  } catch (e) {
    updateAiStep_(run.run_id, def.step_key, { status: 'failed', error: e.message, finished_at: nowIso_() });
    return;
  }
  handleStepOutput_(run, def, parsed, (message && message.usage) || {}, transport, ctx);
}

function handleStepOutput_(run, def, out, usage, transport, ctx) {
  var stored = out;
  var kind = def.output_kind;
  if (kind === 'evidence') {
    var saved = replaceAiEvidence_(run.client_id, run.run_id, (out && out.items) || []);
    stored = { items: saved.map(function (e) {
      return {
        evidence_id: e.evidence_id, claim: e.claim, code: e.code, descriptor: e.descriptor || '',
        source: e.source, source_ref: e.source_ref, confidence: e.confidence, missing: e.missing, next_action: e.next_action
      };
    }) };
  } else if (kind === 'artifact:brief') {
    if (out && out.module_d_assessment && out.module_d_assessment.status) {
      var mdSt = String(out.module_d_assessment.status || '').trim();
      var jCur = getJourney_(run.client_id);
      var curMd = jCur ? (jCur.module_d_status || 'unreviewed') : 'unreviewed';
      if (curMd === 'unreviewed' && ['signal', 'recommended', 'not_needed'].indexOf(mdSt) !== -1) {
        var ratParts = [];
        if ((out.module_d_assessment.signals || []).length) ratParts.push(out.module_d_assessment.signals.join('; '));
        if (out.module_d_assessment.rationale) ratParts.push(out.module_d_assessment.rationale);
        try { setModuleD_(run.client_id, mdSt, ratParts.join(' — ')); } catch (e) {}
      }
    }
    createArtifact_(run.client_id, 'brief', 'Pre-call Brief – ' + ctx.displayName, deanonymize_(renderBriefMarkdown_(out), ctx), out, run.run_id);
  } else if (kind === 'artifact:report') {
    var runSteps = readAiSteps_(run.run_id);
    var scoringStep = runSteps.filter(function (s) { return s.step_key === 'scoring'; })[0];
    var scoring = scoringStep ? getStepOutput_(scoringStep) : null;
    var modDStep = runSteps.filter(function (s) { return s.step_key === 'module_d' && s.status === 'done'; })[0];
    var moduleD = modDStep ? getStepOutput_(modDStep) : null;
    var md = deanonymize_(renderReportMarkdown_(out, scoring, moduleD), ctx);
    createArtifact_(run.client_id, 'report', deanonymize_(String(out.title || 'Báo cáo chẩn đoán'), ctx), md,
      { report: out, scoring: scoring, weighted: computeWeightedScore_(scoring), module_d: moduleD || null }, run.run_id);
  }

  var cost = computeAiCost_(def.model, usage, transport === 'batch');
  updateAiStep_(run.run_id, def.step_key, {
    status: 'done', output: storeLargeText_(JSON.stringify(stored), run.run_id + '_' + def.step_key + '.json'),
    error: '', finished_at: nowIso_(),
    input_tokens: (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0),
    output_tokens: usage.output_tokens || 0, cache_read_tokens: usage.cache_read_input_tokens || 0,
    cost_usd: Math.round(cost * 10000) / 10000
  });

  // QA không đạt → viết lại báo cáo + kiểm tra lại (tối đa AI_MAX_QA_RETRIES lần)
  if (kind === 'qa' && out && out.pass === false) {
    var fresh = getAiRun_(run.run_id);
    if (fresh && fresh.qa_retries < AI_MAX_QA_RETRIES) {
      updateAiRun_(run.run_id, { qa_retries: fresh.qa_retries + 1 });
      ['report', 'qa'].forEach(function (k) {
        updateAiStep_(run.run_id, k, { status: 'pending', batch_id: '' });
      });
      ctx.qaIssues = (out.issues || []);
      PropertiesService.getScriptProperties().setProperty('THCN_QA_' + run.run_id, JSON.stringify(ctx.qaIssues).slice(0, 8000));
      logEvent_('INFO', 'AI_QA_RETRY', run.client_id, '', (out.issues || []).length + ' lỗi');
    }
  }
}

function parseClaudeJson_(message, stepKey) {
  if (!message) throw new Error('Không có phản hồi.');
  if (message.stop_reason === 'refusal') throw new Error('AI từ chối xử lý bước ' + stepKey + ' (refusal).');
  if (message.stop_reason === 'max_tokens') throw new Error('Bước ' + stepKey + ' vượt giới hạn độ dài (tăng max_tokens ở tab Pipelines).');
  var text = (message.content || []).filter(function (b) { return b.type === 'text'; })
    .map(function (b) { return b.text; }).join('');
  try {
    return JSON.parse(text);
  } catch (e) {
    var m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Đầu ra bước ' + stepKey + ' không phải JSON hợp lệ.');
  }
}

// ==================== DỰNG ĐẦU VÀO ====================
function buildRunContext_(run) {
  var anonymize = toBool_(getConfigValue_('ai_anonymize', 'FALSE'));
  var dossier = buildAiDossier_(run.client_id, anonymize);
  var qaIssues = [];
  try { qaIssues = JSON.parse(PropertiesService.getScriptProperties().getProperty('THCN_QA_' + run.run_id) || '[]'); } catch (e) {}
  return {
    knowledge: buildAiKnowledge_(),
    dossier: dossier.text,
    displayName: dossier.displayName,
    client: dossier.client,
    anonymize: anonymize,
    answered: dossier.answered,
    notes: dossier.notes,
    qaIssues: qaIssues
  };
}

function buildAiKnowledge_() {
  var parts = [getDefaultAiKnowledge_()];
  var brand = String(getConfigValue_('ai_brand_instructions', '')).trim();
  if (brand) parts.push('# HƯỚNG DẪN RIÊNG CỦA CHUYÊN GIA (ưu tiên khi không trái quy tắc bằng chứng)\n' + brand);
  var docId = String(getConfigValue_('ai_knowledge_doc_id', '')).trim();
  if (docId && typeof DocumentApp !== 'undefined') {
    try {
      parts.push('# TRI THỨC BỔ SUNG\n' + DocumentApp.openById(docId).getBody().getText().slice(0, 60000));
    } catch (e) {
      logEvent_('WARN', 'AI_KNOWLEDGE_DOC', '', '', e && e.message ? e.message : String(e));
    }
  }
  return parts.join('\n\n');
}

/** Hồ sơ khách gửi cho AI: mọi câu hỏi (cả câu trực tiếp) + câu trả lời + ghi chú buổi gặp. */
function buildAiDossier_(clientId, anonymize) {
  var client = findClientById_(clientId);
  if (!client) throw new Error('Không tìm thấy khách ' + clientId);
  var bundle = getStaticBundle_();
  var allStages = JSON.parse(JSON.stringify(client));
  var maxStage = getMaxStageForClient_(bundle, client);
  allStages.stages_open = [];
  for (var st = 1; st <= maxStage; st++) allStages.stages_open.push(st);
  allStages.stages_locked = [];
  // Câu thiếu chỉ tính trong phạm vi đang chẩn đoán: v32 = Chuẩn bị · Buổi 1 · Buổi 2, hoặc phần khách đã được mở.
  var openMax = client.stages_open.length ? Math.max.apply(null, client.stages_open) : 1;
  var missingMax = Math.max(isOnlineClient_(client) ? Math.max.apply(null, ONLINE_MERGED_STAGES) : isV32Client_(client) ? V32_DIAGNOSIS_MAX_STAGE : maxStage, openMax);
  var titles = buildStageTitlesMap_(bundle, client);
  var displayName = anonymize ? client.client_id : client.name;
  var interp = anonymize ? { name: client.client_id, field: client.field, salutation: client.salutation } : client;

  var resp = {};
  readTabAsObjects_(TABS.RESPONSES).forEach(function (r) {
    if (String(r.client_id || '').trim() !== clientId) return;
    if ((String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) !== DEFAULT_ROUND) return;
    resp[String(r.code || '').trim()] = r;
  });
  var answeredCodes = {};
  Object.keys(resp).forEach(function (code) { var text = String(resp[code].answer || '').trim(); if (text) answeredCodes[code] = text; });
  var resolved = resolveClientQuestions_(allStages, bundle, { includeLive: true, answered: answeredCodes });

  var j = getJourney_(clientId);
  var mdStatus = (j && j.module_d_status) || 'unreviewed';
  var mdLabel = (typeof MODULE_D_STATUSES !== 'undefined' && MODULE_D_STATUSES[mdStatus]) ? MODULE_D_STATUSES[mdStatus] : mdStatus;

  var lines = [];
  lines.push('Khách: ' + displayName + ' | Xưng hô: ' + (client.salutation || 'anh chị') + ' | Lĩnh vực: ' + (client.field || 'chưa rõ') +
    ' | Nhánh: ' + (resolved.effectiveBranch === 'A' ? 'A – đã có mô hình kinh doanh' : resolved.effectiveBranch === 'B' ? 'B – chưa có mô hình kinh doanh' : 'chưa chọn'));
  lines.push('Module D (Thế giới quan & tầm nhìn): ' + mdLabel + (j && j.module_d_rationale ? (' | Lý do: ' + j.module_d_rationale) : ''));
  lines.push('');
  var answered = [];
  var missing = [];
  var curStage = null;
  resolved.questions.forEach(function (q) {
    var r = resp[q.code];
    var ans = r ? String(r.answer || '').trim() : '';
    if (!ans) { if (q.stage <= missingMax) missing.push(q.code); return; }
    if (q.stage !== curStage) {
      curStage = q.stage;
      lines.push('## ' + (titles[q.stage] || ('Phần ' + q.stage)));
    }
    var qText = interpolateVars_(q.mode === 'live' ? (q.question_live || q.question_self) : (q.question_self || q.question_live), interp);
    lines.push('[' + q.code + '] ' + qText);
    lines.push('Trả lời: ' + ans);
    var extra = String(r.answer_extra || '').trim();
    if (extra) lines.push(extraLabel_(q, interp) + (q.self_follow ? '\nTrả lời: ' : ': ') + extra);
    var flags = parsePipeList_(r.flags);
    if (flags.length) lines.push('Hệ thống đánh dấu: ' + flags.join(', '));
    lines.push('');
    answered.push({ code: q.code, answer: ans });
  });
  if (missing.length) {
    lines.push('Câu chưa có trả lời (dữ liệu thiếu): ' + missing.join(', '));
    lines.push('');
  }

  // Câu hỏi Module D (D1–D18) đã ghi nhận (không liệt kê câu chưa hỏi vào danh sách thiếu)
  var modDAnswers = [];
  bundle.questions.forEach(function (q) {
    if (String(q.group || '').indexOf('MD.') !== 0) return;
    var r = resp[q.code];
    var ans = r ? String(r.answer || '').trim() : '';
    if (!ans) return;
    var qText = interpolateVars_(q.question_live || q.question_self, interp);
    var extra = String(r.answer_extra || '').trim();
    modDAnswers.push('[' + q.code + '] ' + qText + '\nTrả lời: ' + ans + (extra ? ('\nDẫn chứng bổ sung: ' + extra) : ''));
    answered.push({ code: q.code, answer: ans });
  });
  if (modDAnswers.length) {
    lines.push('## Module D – Khai phá thế giới quan & tầm nhìn');
    lines.push(modDAnswers.join('\n\n'));
    lines.push('');
  }

  var notes = [];
  readTabAsObjects_(TABS.LIVE_NOTES).forEach(function (n) {
    if (String(n.client_id || '').trim() !== clientId) return;
    var txt = String(n.note || '').trim();
    if (!txt) return;
    notes.push({ stage: parseInt(n.stage, 10) || 1, code: String(n.code || 'RAW'), tag: String(n.tag || ''), note: txt });
  });
  if (notes.length) {
    lines.push('## Ghi chú buổi gặp của nhà tư vấn');
    notes.forEach(function (n) {
      lines.push('- [' + (titles[n.stage] || ('Phần ' + n.stage)) + (n.code && n.code !== 'RAW' ? (' · ' + n.code) : '') +
        (n.tag && n.tag !== 'RAW' ? (' · ' + n.tag) : '') + '] ' + n.note);
    });
  }

  var text = lines.join('\n');
  if (anonymize && client.name) text = text.split(client.name).join(client.client_id);
  return { text: text, displayName: displayName, client: client, answered: answered, notes: notes };
}

function buildStepParams_(run, def, byKey, ctx) {
  var deps = [];
  var included = {};
  def.depends_on.forEach(function (k) {
    var s = byKey[k];
    if (!s || s.status !== 'done') return;
    var out = getStepOutput_(s);
    if (out) {
      deps.push('## Kết quả bước "' + k + '"\n' + JSON.stringify(out));
      included[k] = true;
    }
  });
  if ((def.step_key === 'report' || def.step_key === 'qa') && !included.module_d && byKey.module_d && byKey.module_d.status === 'done') {
    var mdOut = getStepOutput_(byKey.module_d);
    if (mdOut) deps.push('## Kết quả bước "module_d"\n' + JSON.stringify(mdOut));
  }
  if (def.step_key === 'report' && ctx.qaIssues && ctx.qaIssues.length) {
    deps.push('## Lỗi QA của bản trước (phải sửa hết)\n' + JSON.stringify(ctx.qaIssues));
  }
  var extraPrompt = '';
  if (def.step_key === 'qa' && byKey.module_d && byKey.module_d.status === 'done') {
    extraPrompt = '\n\nLưu ý QA Module D: kiểm tra đã phân biệt trải nghiệm tự thuật / dữ kiện / khát vọng / giả thuyết; Thought Leadership Hypothesis ghi là giả thuyết chờ xác nhận; điểm 6 chiều Module D tách riêng khỏi 8 chiều V3.2; không đưa chi tiết riêng tư nhạy cảm không cần thiết.';
  }
  var task = (deps.length ? ('# KẾT QUẢ CÁC BƯỚC TRƯỚC\n' + deps.join('\n\n') + '\n\n') : '') +
    '# NHIỆM VỤ: ' + def.title + '\n' + def.prompt + extraPrompt +
    '\n\nChỉ trả về JSON đúng schema được yêu cầu.';
  var params = {
    model: def.model,
    max_tokens: def.max_tokens,
    system: [{ type: 'text', text: ctx.knowledge, cache_control: { type: 'ephemeral' } }],
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: '# HỒ SƠ KHÁCH\n' + ctx.dossier, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: task }
      ]
    }],
    output_config: { effort: def.effort }
  };
  if (def.schema) params.output_config.format = { type: 'json_schema', schema: def.schema };
  return params;
}

function deanonymize_(text, ctx) {
  var s = String(text || '');
  if (ctx && ctx.anonymize && ctx.client && ctx.client.name) s = s.split(ctx.client.client_id).join(ctx.client.name);
  return s;
}

// ==================== GỌI CLAUDE API ====================
function getAnthropicKey_() {
  return PropertiesService.getScriptProperties().getProperty(PROP_KEYS.ANTHROPIC_API_KEY) || '';
}

function claudeHeaders_(withFallback) {
  var h = { 'x-api-key': getAnthropicKey_(), 'anthropic-version': AI_API_VERSION };
  if (withFallback) h['anthropic-beta'] = AI_FALLBACK_BETA;
  return h;
}

function claudeFetch_(method, path, body, withFallback) {
  if (isAiPaused_()) throw new Error(AI_PAUSED_MSG); // chốt chặn cuối: không yêu cầu nào tới Claude khi đang tạm ngừng
  var opts = { method: method, headers: claudeHeaders_(withFallback), muteHttpExceptions: true };
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  var url = path.indexOf('http') === 0 ? path : (AI_API_BASE + path);
  var resp = UrlFetchApp.fetch(url, opts);
  var code = resp.getResponseCode();
  var text = resp.getContentText();
  if (code >= 200 && code < 300) return text;
  var msg = text;
  try { var j = JSON.parse(text); msg = (j.error && j.error.message) || text; } catch (e) {}
  var err = new Error('Claude API ' + code + ': ' + String(msg).slice(0, 400));
  err.httpCode = code;
  throw err;
}

/** Gọi thẳng /v1/messages (bật fallback phía máy chủ khi model từ chối). */
function callClaudeDirect_(params) {
  var body = JSON.parse(JSON.stringify(params));
  body.fallbacks = 'default';
  return JSON.parse(claudeFetch_('post', '/messages', body, true));
}

/** Gửi nhiều bước trong một Message Batch. Trả về batch_id. */
function submitBatch_(requests) {
  var res = JSON.parse(claudeFetch_('post', '/messages/batches', { requests: requests }, false));
  return res.id;
}

/** Trả về null nếu batch chưa xong; ngược lại { custom_id: { message } | { error } }. */
function pollBatch_(batchId) {
  var b = JSON.parse(claudeFetch_('get', '/messages/batches/' + batchId, null, false));
  if (b.processing_status !== 'ended') return null;
  var out = {};
  if (!b.results_url) return out;
  String(claudeFetch_('get', b.results_url, null, false)).split('\n').forEach(function (line) {
    if (!line.trim()) return;
    var r;
    try { r = JSON.parse(line); } catch (e) { return; }
    var res = r.result || {};
    if (res.type === 'succeeded') out[r.custom_id] = { message: res.message };
    else out[r.custom_id] = { error: 'Batch ' + (res.type || 'lỗi') + (res.error && res.error.error ? (': ' + res.error.error.message) : '') };
  });
  return out;
}

// ==================== CHI PHÍ & NGÂN SÁCH ====================
function computeAiCost_(model, usage, isBatch) {
  var p = AI_PRICES[model];
  if (!p) {
    var key = Object.keys(AI_PRICES).filter(function (k) { return String(model).indexOf(k.replace(/-\d+-\d+$/, '')) === 0; })[0];
    p = AI_PRICES[key] || AI_PRICES['claude-opus-5-5'];
  }
  var u = usage || {};
  var cost = ((u.input_tokens || 0) * p.input + (u.cache_read_input_tokens || 0) * p.input * 0.1 +
    (u.cache_creation_input_tokens || 0) * p.input * 1.25 + (u.output_tokens || 0) * p.output) / 1e6;
  return isBatch ? cost * 0.5 : cost;
}

function getAiMonthCostUsd_() {
  var ym = new Date(Date.now() + VN_UTC_OFFSET_HOURS * 3600 * 1000).toISOString().slice(0, 7);
  var total = 0;
  function inMonth(t) {
    return t && !isNaN(Date.parse(t)) && new Date(Date.parse(t) + VN_UTC_OFFSET_HOURS * 3600 * 1000).toISOString().slice(0, 7) === ym;
  }
  // Bước pipeline tính theo AiSteps (kể cả lượt đang chạy); gắn mã ghi chú (LIVE_TAG) chỉ có ở AiRuns
  readAiSteps_('').forEach(function (s) { if (inMonth(s.finished_at || s.started_at)) total += s.cost_usd; });
  readAiRuns_('').forEach(function (r) { if (r.pipeline === 'LIVE_TAG' && inMonth(r.started_at)) total += r.cost_usd; });
  return Math.round(total * 100) / 100;
}

function isAiBudgetExceeded_() {
  var budget = parseFloat(getConfigValue_('ai_monthly_budget_usd', '30'));
  if (!budget || budget <= 0) return false;
  return getAiMonthCostUsd_() >= budget;
}

// ==================== HIỂN THỊ (Markdown) ====================
function computeWeightedScore_(scoring) {
  if (!scoring || !scoring.dimensions) return null;
  var byKey = {};
  scoring.dimensions.forEach(function (d) { byKey[d.key] = d; });
  var total = 0, wsum = 0;
  V5_SCORE_DIMENSIONS.forEach(function (dim) {
    var d = byKey[dim.key];
    if (!d) return;
    total += (parseInt(d.score, 10) || 0) * dim.weight;
    wsum += dim.weight;
  });
  return wsum ? Math.round((total / wsum) * 100) / 100 : null;
}

function renderBriefMarkdown_(b) {
  b = b || {};
  var md = [];
  md.push('## Tóm tắt\n' + (b.summary || ''));
  if (b.opening_note) md.push('## Gợi ý mở đầu buổi gặp\n' + b.opening_note);
  if ((b.verify_questions || []).length) md.push('## Cần khách xác nhận\n' + b.verify_questions.map(function (q) {
    return '- **' + q.question + '** — ' + q.why;
  }).join('\n'));
  if ((b.contradictions || []).length) md.push('## Điểm chưa khớp\n' + b.contradictions.map(function (x) { return '- ' + x; }).join('\n'));
  if ((b.deep_dive || []).length) md.push('## Nên đào sâu trong buổi gặp\n' + b.deep_dive.map(function (d) {
    return '- **' + d.topic + '**: ' + d.why + '\n  Câu hỏi gợi ý: ' + d.probe;
  }).join('\n'));
  if ((b.evidence_gaps || []).length) md.push('## Bằng chứng nên xin thêm\n' + b.evidence_gaps.map(function (x) { return '- ' + x; }).join('\n'));
  if (b.module_d_assessment && b.module_d_assessment.status) {
    var a = b.module_d_assessment;
    var stLabel = (typeof MODULE_D_STATUSES !== 'undefined' && MODULE_D_STATUSES[a.status]) ? MODULE_D_STATUSES[a.status] : a.status;
    var parts = ['Trạng thái gợi ý: **' + stLabel + '**'];
    if ((a.signals || []).length) parts.push('Tín hiệu ghi nhận:\n' + a.signals.map(function (s) { return '- ' + s; }).join('\n'));
    if (a.rationale) parts.push('Lý do: ' + a.rationale);
    md.push('## Đánh giá tín hiệu Module D (Thế giới quan & tầm nhìn)\n' + parts.join('\n\n'));
  }
  return md.join('\n\n');
}

function renderReportMarkdown_(rep, scoring, moduleD) {
  rep = rep || {};
  var md = [];
  (rep.parts || []).slice().sort(function (a, b) { return (a.no || 0) - (b.no || 0); }).forEach(function (p) {
    md.push('## ' + p.no + '. ' + p.title + '\n\n' + (p.body_markdown || ''));
  });
  if (moduleD && moduleD.section_markdown) {
    var synthMd = String(moduleD.section_markdown || '').trim();
    if (synthMd.indexOf('giả thuyết') === -1 && moduleD.d07_thought_leadership_hypothesis) {
      synthMd += '\n\n*Lưu ý: Thought Leadership Hypothesis là giả thuyết chiến lược từ dữ liệu khám phá, cần được anh chị phản hồi và xác nhận trước khi dùng chính thức.*';
    }
    md.push('## Worldview & Vision Synthesis (Module D)\n\n' + synthMd);
  }
  if (scoring && scoring.dimensions && scoring.dimensions.length) {
    var labels = {};
    V5_SCORE_DIMENSIONS.forEach(function (d) { labels[d.key] = d.label + ' (' + Math.round(d.weight * 100) + '%)'; });
    var rows = ['| Chiều đánh giá | Điểm (1–5) | Mức tin cậy | Nhận xét |', '|---|---|---|---|'];
    V5_SCORE_DIMENSIONS.forEach(function (dim) {
      var d = scoring.dimensions.filter(function (x) { return x.key === dim.key; })[0];
      if (!d) return;
      rows.push('| ' + labels[dim.key] + ' | ' + d.score + ' | ' + d.confidence + ' | ' + String(d.rationale || '').replace(/\|/g, '/').replace(/\n/g, ' ') + ' |');
    });
    var w = computeWeightedScore_(scoring);
    md.push('## Bảng điểm sẵn sàng thương hiệu\n\n' + rows.join('\n') + (w !== null ? ('\n\n**Điểm tổng có trọng số: ' + w.toFixed(2) + ' / 5.** Điểm cao đi kèm mức tin cậy thấp là tiềm năng cần kiểm chứng, chưa phải kết luận.') : ''));
  }
  if (moduleD && moduleD.module_d_scoring && moduleD.module_d_scoring.length) {
    var mdRows = ['| Chiều đánh giá Module D | Điểm (1–5) | Mức tin cậy | Nhận xét |', '|---|---|---|---|'];
    V5_MODULE_D_DIMENSIONS.forEach(function (dim) {
      var d = moduleD.module_d_scoring.filter(function (x) { return x.key === dim.key; })[0];
      if (!d) return;
      var scTxt = (!d.score || d.score === 0) ? '[U] Chưa đủ dữ liệu' : String(d.score);
      mdRows.push('| ' + dim.label + ' | ' + scTxt + ' | ' + d.confidence + ' | ' + String(d.rationale || '').replace(/\|/g, '/').replace(/\n/g, ' ') + ' |');
    });
    md.push('## Worldview & Vision Diagnostic Profile (Module D — chấm riêng)\n\n' + mdRows.join('\n') +
      '\n\n*Lưu ý: Bảng đánh giá 6 chiều của Module D được báo cáo tách biệt, không cộng vào điểm tổng thể 8 chiều và không dùng để kết luận tư tưởng đúng hay khả năng tạo ảnh hưởng thực tế.*');
  }
  if (rep.options_note) md.push('## Ba hướng đi tiếp\n\n' + rep.options_note);
  return md.join('\n\n');
}

// ==================== GẮN MÃ GHI CHÚ BUỔI GẶP (Copilot, gọi trực tiếp) ====================
/** notes: [{ index, text }] → [{ note_index, code, confidence, needs_pinning, pinning_question }] */
function aiTagLiveNotes_(clientId, notes) {
  if (!notes || !notes.length) return [];
  if (isAiPaused_()) throw new Error(AI_PAUSED_MSG);
  var def = getPipelineSteps_('LIVE_TAG')[0];
  if (!def) throw new Error('Thiếu pipeline LIVE_TAG (tab Pipelines). Hãy chạy Nâng cấp lên v5.');
  var mode = String(getConfigValue_('ai_mode', 'live')).toLowerCase() === 'mock' ? 'mock' : 'live';
  var list = notes.map(function (n) { return '[' + n.index + '] ' + String(n.text || '').slice(0, 1500); }).join('\n');
  var out, usage = {};
  if (mode === 'mock') {
    out = { items: notes.map(function (n) {
      var t = String(n.text || '');
      var hasNum = /\d/.test(t);
      var vague = t.length < 60 && !hasNum;
      return { note_index: n.index, code: hasNum ? 'F2' : (/"|“/.test(t) ? 'V' : 'O'),
        descriptor: /tầm nhìn|di sản|thế giới|muốn thay đổi/i.test(t) ? 'ASPIRATION' : '',
        confidence: hasNum ? 'Trung bình' : 'Thấp',
        needs_pinning: vague, pinning_question: vague ? 'Anh chị kể một lần cụ thể gần đây nhất: lúc đó là ai, vấn đề gì, anh chị đã làm gì và kết quả ra sao?' : '' };
    }) };
  } else {
    if (!getAnthropicKey_()) throw new Error('Chưa đặt khóa Claude API (menu ⚙️ → Đặt khóa Claude API).');
    if (isAiBudgetExceeded_()) throw new Error('Đã chạm trần ngân sách AI tháng này.');
    var params = {
      model: def.model, max_tokens: def.max_tokens,
      system: [{ type: 'text', text: buildAiKnowledge_(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: '# GHI CHÚ BUỔI GẶP\n' + list + '\n\n# NHIỆM VỤ\n' + def.prompt + '\n\nChỉ trả về JSON đúng schema.' }],
      output_config: { effort: def.effort, format: { type: 'json_schema', schema: def.schema } }
    };
    var msg = callClaudeDirect_(params);
    out = parseClaudeJson_(msg, 'tag');
    usage = msg.usage || {};
  }
  var cost = computeAiCost_(def.model, usage, false);
  var runId = shortUid_('RUN');
  appendRowByHeader_(TABS.AI_RUNS, {
    run_id: runId, client_id: clientId, pipeline: 'LIVE_TAG', status: 'done', requested_by: 'consultant',
    started_at: nowIso_(), finished_at: nowIso_(), input_tokens: (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0),
    output_tokens: usage.output_tokens || 0, cost_usd: Math.round(cost * 10000) / 10000, error: '', qa_retries: 0
  });
  return (out && out.items) || [];
}

// ==================== AI GIẢ LẬP (ai_mode = mock) ====================
function mockStepOutput_(stepKey, ctx, byKey) {
  var who = (ctx.client.salutation || 'Anh chị') + ' ' + ctx.displayName;
  var ans = ctx.answered || [];
  function pick(i) { return ans[i] ? ans[i].answer.slice(0, 160) : 'Chưa có dữ liệu'; }
  function sec(summary) {
    return { summary: summary, points: [{ text: '[Bản giả lập] ' + summary, kind: ans.length ? 'inference' : 'unknown', evidence_ids: ans.length ? ['E-001'] : [] }] };
  }
  switch (stepKey) {
    case 'brief':
      return {
        summary: '[Bản giả lập] ' + who + ' đã trả lời ' + ans.length + ' câu. Điểm nổi bật: ' + pick(0),
        opening_note: 'Mở đầu bằng việc cảm ơn ' + who + ' đã chuẩn bị kỹ và hỏi về trải nghiệm gần nhất.',
        verify_questions: [{ question: 'Kết quả cụ thể nhất gần đây là gì, đo bằng gì?', why: 'Các câu trả lời chưa có số liệu kiểm tra được.' }],
        contradictions: [],
        deep_dive: [{ topic: 'Năng lực cốt lõi', why: 'Cần bằng chứng cụ thể', probe: 'Kể lại một lần gần đây nhất mà khách hàng nói “nhờ anh chị mà…”?' }],
        evidence_gaps: ['Số liệu kết quả của 1–2 khách gần nhất'],
        module_d_assessment: {
          status: 'signal',
          signals: ['Cần làm rõ thêm quan điểm và mục tiêu tạo ảnh hưởng dài hạn sau phần Universal Core'],
          rationale: '[Bản giả lập] Chưa kích hoạt vội — kiểm tra thêm ở Buổi 1.'
        }
      };
    case 'evidence':
      var items = ans.slice(0, 10).map(function (a) {
        var hasNum = /\d/.test(a.answer);
        var isModD = /^D\d+$/.test(a.code);
        return { claim: a.answer.slice(0, 200), code: hasNum ? 'F2' : 'A',
          descriptor: isModD ? 'SELF-REPORTED' : '',
          source: 'Client', source_ref: a.code,
          confidence: hasNum ? 'Trung bình' : 'Thấp', missing: hasNum ? 'Tài liệu xác nhận' : 'Ví dụ cụ thể + số liệu',
          next_action: 'Cần xác minh' };
      });
      items.push({ claim: 'Chưa có lời nguyên văn của khách hàng cuối', code: 'U', descriptor: 'UNKNOWN', source: 'Quan sát', source_ref: 'Toàn hồ sơ',
        confidence: 'Thấp', missing: 'Phỏng vấn 3–5 khách hàng', next_action: 'Cần thử nghiệm' });
      return { items: items };
    case 'cases':
      return { cases: ans.length ? [{ title: 'Case giả lập', context: pick(0), problem: pick(1), actions: pick(2), result: pick(3),
        measurable: false, evidence_note: 'Lời kể của khách', missing: 'Số liệu trước/sau' }] : [] };
    case 'synthesis':
      return {
        capability_profile: sec('Năng lực cốt lõi cần thêm bằng chứng.'), evidence_summary: sec('Phần lớn dữ kiện ở mức F2/A.'),
        motivation_boundary: sec('Động lực rõ, ranh giới cần xác nhận.'), icp: sec('ICP sơ bộ theo dữ liệu Buổi 2.'),
        customer_problems: sec('Vấn đề khách hàng cần VoC.'), alternatives: sec('Khách đang có các lựa chọn thay thế phổ biến.'),
        differentiation: sec('Khác biệt chưa được kiểm chứng.'), positioning: sec('POV đang hình thành.'),
        business_model: sec('Mô hình hiện tại phụ thuộc thời gian cá nhân.'), content_architecture: sec('Ba trụ nội dung đề xuất.'),
        validation_plan: sec('Hai thử nghiệm 30 ngày.'), unknown_risk: sec('Thiếu dữ liệu khách hàng cuối.'),
        positioning_statements: ['Tôi giúp [ICP] giải quyết [vấn đề] để đạt [kết quả], thông qua [phương pháp].']
      };
    case 'scoring':
      return {
        dimensions: V5_SCORE_DIMENSIONS.map(function (d, i) {
          return { key: d.key, score: 2 + (i % 3), confidence: 'Trung bình', rationale: '[Bản giả lập] cần thêm bằng chứng', evidence_ids: ['E-001'] };
        }),
        flags: [{ flag: 'Dữ liệu không đủ để kết luận', detail: 'Bản giả lập – chưa chạy AI thật' }],
        priorities: [
          { item: 'Thu thập bằng chứng kết quả', priority: 'P1', impact: 'Cao', urgency: 'Cao', evidence: 'E-001', feasibility: 'Cao', dependency_risk: 'Thấp' },
          { item: 'Phỏng vấn 3 khách hàng', priority: 'P2', impact: 'Cao', urgency: 'Trung bình', evidence: 'E-002', feasibility: 'Trung bình', dependency_risk: 'Thấp' }
        ],
        recommended_modules: [{ module: 'M1', why: 'Định vị chưa rõ' }]
      };
    case 'module_d':
      return {
        activation_rationale: '[Bản giả lập] Kích hoạt Module D theo tín hiệu tầm nhìn và tư tưởng chuyên môn.',
        d01_formation_timeline: [{
          event: 'Bước ngoặt nghề nghiệp được ' + who + ' tự thuật', context: 'Buổi 1 – Module D',
          before_view: 'Tập trung kỹ thuật chuyên môn đơn lẻ', after_view: 'Nhìn nhận vấn đề ở cấp độ hệ thống và con người',
          action_impact: 'Thay đổi cách làm việc với khách hàng', source_confidence: 'SELF-REPORTED · Trung bình', evidence_ids: ['E-001']
        }],
        d02_worldview_map: [{ dimension: 'Society', perspective: '[Bản giả lập] Cần chuyển từ giải quyết triệu chứng sang nâng chuẩn nhận thức', evidence_ids: ['E-001'] }],
        d03_core_beliefs: [{
          belief: 'Giá trị bền vững phải đi kèm bằng chứng thực tế', origin: 'Trải nghiệm làm nghề',
          supporting_evidence: 'Case thực tế từ hồ sơ', counterpoint: 'Thị trường ngắn hạn dễ chạy theo kết quả nhanh',
          implication: 'Ưu tiên chiều sâu thay vì số lượng', confidence: 'Trung bình', evidence_ids: ['E-001']
        }],
        d04_future_vision: {
          current_reality: 'Thị trường còn nhiều cách làm thiếu chuẩn mực', desired_future: 'Chuẩn hóa tư duy và thực hành nghề nghiệp',
          key_changes: 'Minh bạch bằng chứng và năng lực thật', beneficiaries: 'Người làm nghề và khách hàng cuối',
          time_horizon: '5–10 năm', desired_impact: 'Nâng chuẩn ngành [ASPIRATION]', evidence_ids: ['E-001']
        },
        d05_change_influence: {
          target_issue: 'Khoảng trống giữa lời hứa và năng lực thật', target_audiences: 'Chuyên gia và người ra quyết định',
          decision_makers: 'Founder / lãnh đạo tổ chức', influence_mechanism: 'Đào tạo, tài liệu chuẩn hóa và cộng đồng thực hành',
          stakeholders: 'Khách hàng, đối tác, cộng đồng ngành', barriers_conflicts: 'Áp lực tăng trưởng ngắn hạn', evidence_ids: ['E-001']
        },
        d06_vision_to_action_gap: {
          current_capabilities: 'Chuyên môn cốt lõi và kinh nghiệm thực tế', existing_projects: 'Các dự án tư vấn hiện hữu',
          current_resources: 'Thời gian và mạng lưới khách hàng hiện tại', missing_capabilities: 'Hệ thống đo lường và tài sản tri thức đóng gói',
          needed_partnerships: 'Đối tác truyền thông/đào tạo [U]', first_experiment: 'Thử nghiệm 1 nhóm nhỏ 5–10 người trong 60 ngày', evidence_ids: ['E-001']
        },
        d07_thought_leadership_hypothesis: {
          central_idea: 'Kết nối chiều sâu chuyên môn với hệ thống vận hành có bằng chứng',
          core_problem: 'Lệch pha giữa hình ảnh truyền thông và năng lực thật',
          distinctive_perspective: 'Lấy bằng chứng và cấu trúc làm gốc thay vì phô trương',
          future_narrative: 'Xây chuẩn nghề minh bạch và bền vững',
          contribution: 'Khung thực hành kiểm chứng được', confirmation_status: 'Giả thuyết — chờ anh chị xác nhận', evidence_ids: ['E-001']
        },
        unknown_contradictions: ['[U] Chưa có dữ liệu định lượng về khả năng mở rộng phạm vi ảnh hưởng'],
        module_d_scoring: V5_MODULE_D_DIMENSIONS.map(function (d, i) {
          return {
            key: d.key,
            score: i === 4 ? 0 : (2 + (i % 3)),
            confidence: i === 4 ? 'Thấp' : 'Trung bình',
            rationale: i === 4 ? '[U] Chưa đủ dữ liệu để đánh giá cơ chế tạo ảnh hưởng' : '[Bản giả lập] Ghi nhận theo dữ liệu tự thuật, cần xác minh thêm',
            evidence_ids: i === 4 ? [] : ['E-001']
          };
        }),
        section_markdown: '**[Bản giả lập] Trải nghiệm & thế giới quan:** ' + who + ' chia sẻ bước ngoặt tự thuật (`SELF-REPORTED`) hướng tới chuẩn hóa thực hành ngành.\n\n' +
          '**Tầm nhìn & khoảng cách thực thi:** Mong muốn tạo ảnh hưởng dài hạn (`ASPIRATION`), cần thử nghiệm trên nhóm nhỏ để thu hẹp khoảng cách nguồn lực.\n\n' +
          '**Thought Leadership Hypothesis (giả thuyết chờ xác nhận):** Định hướng xây dựng chuẩn mực nghề nghiệp dựa trên bằng chứng thực tế.'
      };
    case 'report':
      var titles = ['Executive Summary', 'Năng lực & Bằng chứng', 'Thị trường & Khách hàng mục tiêu', 'Định vị', 'Mô hình kinh doanh',
        'Kiến trúc nội dung', 'Kiểm chứng & Lộ trình 90 ngày', 'Rủi ro & Điều chưa biết'];
      return {
        title: 'Báo cáo chẩn đoán thương hiệu cá nhân – ' + ctx.displayName,
        parts: titles.map(function (t, i) {
          return { no: i + 1, title: t, body_markdown: '**[Bản giả lập]** Nội dung phần ' + (i + 1) + ' dành cho ' + who + '.\n\n- Dữ kiện chính: ' + pick(i) + ' [E-00' + Math.min(i + 1, 9) + ']\n- Điều cần kiểm chứng: số liệu kết quả.' };
        }),
        options_note: 'Ba hướng đi: Tự triển khai theo lộ trình · Tư vấn trọng tâm 4 buổi · Đồng hành 3 tháng.'
      };
    case 'qa':
      return { pass: true, issues: [] };
    default:
      return {};
  }
}

// ==================== DỮ LIỆU CHO GIAO DIỆN ====================
function buildAiView_(clientId) {
  var runs = readAiRuns_(clientId).sort(function (a, b) { return String(b.started_at).localeCompare(String(a.started_at)); });
  var latestByPipe = {};
  runs.forEach(function (r) { if (!latestByPipe[r.pipeline] && r.pipeline !== 'LIVE_TAG') latestByPipe[r.pipeline] = r; });
  var stepsByRun = {};
  Object.keys(latestByPipe).forEach(function (p) {
    var rid = latestByPipe[p].run_id;
    stepsByRun[rid] = readAiSteps_(rid).map(function (s) {
      return { step_key: s.step_key, step_no: s.step_no, status: s.status, error: s.error, cost_usd: s.cost_usd, finished_at: s.finished_at };
    });
  });
  var report = getLatestArtifact_(clientId, 'report');
  var brief = getLatestArtifact_(clientId, 'brief');
  var j = getJourney_(clientId);
  var reportData = null;
  if (report && report.data_json) { try { reportData = JSON.parse(report.data_json); } catch (e) {} }
  return {
    runs: runs.slice(0, 20),
    latest: latestByPipe,
    steps: stepsByRun,
    module_d: {
      status: j ? (j.module_d_status || 'unreviewed') : 'unreviewed',
      rationale: j ? (j.module_d_rationale || '') : '',
      data: reportData ? (reportData.module_d || null) : null
    },
    report: report ? {
      artifact_id: report.artifact_id, title: report.title, version: report.version, status: report.status,
      content: report.content, sent_at: report.sent_at, created_at: report.created_at,
      doc_url: report.doc_url, pdf_url: report.pdf_url,
      weighted: reportData ? reportData.weighted : null,
      flags: reportData && reportData.scoring ? (reportData.scoring.flags || []) : [],
      priorities: reportData && reportData.scoring ? (reportData.scoring.priorities || []) : [],
      modules: reportData && reportData.scoring ? (reportData.scoring.recommended_modules || []) : []
    } : null,
    brief: brief ? {
      artifact_id: brief.artifact_id, title: brief.title, content: brief.content, created_at: brief.created_at,
      doc_url: brief.doc_url, pdf_url: brief.pdf_url,
      data: (function () { try { return brief.data_json ? JSON.parse(brief.data_json) : null; } catch (e) { return null; } })()
    } : null,
    gates: readGates_(clientId).sort(function (a, b) { return String(b.decided_at).localeCompare(String(a.decided_at)); }),
    evidence: readEvidence_(clientId).filter(function (e) { return e.status === 'active'; }),
    qa: (function () {
      var r = latestByPipe.S3_DIAGNOSIS;
      if (!r) return null;
      var q = readAiSteps_(r.run_id).filter(function (s) { return s.step_key === 'qa' && s.status === 'done'; })[0];
      return q ? getStepOutput_(q) : null;
    })()
  };
}
