/**
 * CommandCenterApi.gs (v3.1)
 * API nội bộ tốc độ cao cho Trung tâm Điều khiển (chỉ chạy qua google.script.run trong Google Sheets).
 * - ccLoadSnapshot(): Đọc mỗi tab ĐÚNG 1 LẦN (4 lượt đọc Sheet khi cache nóng), nhúng thẳng vào HTML khi mở
 *   để mở màn hình tức thì, chuyển khách/chuyển giai đoạn 0ms và Copy 1-click tức thì trên trình duyệt.
 * - Các hàm ghi trả về bản ghi đã cập nhật để UI đồng bộ ngay tại chỗ không cần tải lại toàn bộ Sheet.
 */

var CC_CONFIG_KEYS = [
  'zalo_invite_template',
  'zalo_next_stage_template',
  'prompt_preread_s1', 'prompt_eval_s1',
  'prompt_preread_s2', 'prompt_eval_s2',
  'prompt_preread_s3', 'prompt_eval_s3',
  'prompt_preread_s4', 'prompt_eval_s4',
  'prompt_preread_s5', 'prompt_eval_s5'
];

function serializeClientForUi_(c, baseUrl) {
  return {
    client_id: c.client_id,
    token: c.token,
    name: c.name,
    field: c.field,
    template: c.template,
    include: c.include,
    exclude: c.exclude,
    branch: c.branch,
    stages_open: c.stages_open,
    stages_locked: c.stages_locked,
    show_probes: c.show_probes,
    intro: clientIntro_(c),
    deadline: c.deadline,
    status: c.status,
    consent_at: c.consent_at,
    created_at: c.created_at,
    salutation: c.salutation || '',
    email: c.email || '',
    phone: c.phone || '',
    format: c.format,
    link: buildClientLink_(c.token, baseUrl)
  };
}

/**
 * Tải toàn bộ dữ liệu Command Center trong ĐÚNG 1 LƯỢT ĐỌC duy nhất (nhúng thẳng vào HTML khi mở).
 */
function ccLoadSnapshot() {
  var snap = readWorkbookSnapshot_();
  var bundle = snap.bundle;

  var configSubset = {};
  CC_CONFIG_KEYS.forEach(function (k) {
    if (bundle.config[k] !== undefined) configSubset[k] = bundle.config[k];
  });

  var responsesByClient = {};
  snap.responses.forEach(function (r) {
    var cid = String(r.client_id || '').trim();
    var code = String(r.code || '').trim();
    if (!cid || !code) return;
    if (!responsesByClient[cid]) responsesByClient[cid] = [];
    responsesByClient[cid].push({
      round: String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND,
      stage: parseInt(r.stage, 10) || 1,
      code: code,
      answer: String(r.answer || ''),
      answer_extra: String(r.answer_extra || ''),
      input_mode: String(r.input_mode || 'go'),
      word_count: parseInt(r.word_count, 10) || 0,
      flags: parsePipeList_(r.flags),
      matched_vague: parsePipeList_(r.matched_vague),
      updated_at: String(r.updated_at || '')
    });
  });

  var notesByClient = {};
  snap.liveNotes.forEach(function (n) {
    var cid = String(n.client_id || '').trim();
    if (!cid) return;
    if (!notesByClient[cid]) notesByClient[cid] = [];
    notesByClient[cid].push({
      round: String(n.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND,
      stage: parseInt(n.stage, 10) || 1,
      code: String(n.code || 'RAW').trim() || 'RAW',
      tag: String(n.tag || 'RAW').trim().toUpperCase() || 'RAW',
      note: String(n.note || ''),
      created_at: String(n.created_at || '')
    });
  });

  var reviewsByClient = {};
  snap.stageReviews.forEach(function (sr) {
    var cid = String(sr.client_id || '').trim();
    if (!cid) return;
    if (!reviewsByClient[cid]) reviewsByClient[cid] = [];
    reviewsByClient[cid].push({
      round: String(sr.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND,
      stage: parseInt(sr.stage, 10) || 1,
      submitted_at: String(sr.submitted_at || '').trim(),
      check_1: toBool_(sr.check_1),
      check_2: toBool_(sr.check_2),
      check_3: toBool_(sr.check_3),
      check_4: toBool_(sr.check_4),
      review_note: String(sr.review_note || ''),
      approved_summary: String(sr.approved_summary || ''),
      edit_until: String(sr.edit_until || '').trim()
    });
  });

  var clients = snap.clients.map(function (c) {
    return serializeClientForUi_(c, snap.baseUrl);
  });

  var activeQuestions = bundle.questions.filter(function (q) { return q.active; });

  return {
    baseUrl: snap.baseUrl,
    clients: clients,
    questions: activeQuestions,
    onlineText: ONLINE_QUESTION_TEXT,
    onlineSkip: ONLINE_SKIP_CODES,
    meetText: meetTexts_(),
    meetProbes: MEET_EXTRA_PROBES,
    templates: bundle.templates,
    config: configSubset,
    responsesByClient: responsesByClient,
    notesByClient: notesByClient,
    reviewsByClient: reviewsByClient,
    checklistLabels: STAGE_CHECKLIST_LABELS,
    checklistLabelsV32: STAGE_CHECKLIST_LABELS_V32,
    v5: buildV5Snapshot_(snap.clients),
    loadedAt: nowIso_()
  };
}

/**
 * Tương thích ngược & dùng cho kiểm thử: đọc 1 lượt duy nhất qua readWorkbookSnapshot_().
 */
function ccBootstrap() {
  var snap = readWorkbookSnapshot_();
  var bundle = snap.bundle;

  var respByClient = {};
  snap.responses.forEach(function (r) {
    var cid = String(r.client_id || '').trim();
    if (!cid) return;
    if (!respByClient[cid]) respByClient[cid] = [];
    respByClient[cid].push(r);
  });

  var revByClient = {};
  snap.stageReviews.forEach(function (sr) {
    var cid = String(sr.client_id || '').trim();
    if (!cid) return;
    if (!revByClient[cid]) revByClient[cid] = {};
    var st = parseInt(sr.stage, 10) || 1;
    if (String(sr.submitted_at || '').trim()) {
      revByClient[cid][st] = String(sr.submitted_at).trim();
    }
  });

  var clients = snap.clients.map(function (c) {
    var unlocked = c.stages_open.filter(function (s) { return c.stages_locked.indexOf(s) === -1; });
    var activeStage = unlocked.length > 0
      ? Math.max.apply(null, unlocked)
      : (c.stages_open.length > 0 ? Math.max.apply(null, c.stages_open) : 1);
    activeStage = portalStage_(c, activeStage);

    var resolved = resolveClientQuestions_(c, bundle, { includeLive: false, stageFilter: activeStage });
    var allowedMap = {};
    var cResps = respByClient[c.client_id] || [];
    var given = {};
    cResps.forEach(function (r) { given[String(r.code || '').trim()] = String(r.answer || '').trim(); });
    var shownQs = resolved.questions.filter(function (q) { return isShown_(q, given); });
    shownQs.forEach(function (q) { allowedMap[q.code] = true; });
    var answeredActive = 0;
    var flagsActive = 0;
    var latestUpdate = '';

    cResps.forEach(function (r) {
      var code = String(r.code || '').trim();
      var upd = String(r.updated_at || '').trim();
      if (upd && upd > latestUpdate) latestUpdate = upd;
      if (allowedMap[code]) {
        if (String(r.answer || '').trim()) answeredActive++;
        if (parsePipeList_(r.flags).length > 0) flagsActive++;
      }
    });

    var submittedMap = revByClient[c.client_id] || {};
    var isSubmittedActive = Boolean(submittedMap[activeStage]);
    var badge = 'not_started';
    if (c.status === 'closed') badge = 'closed';
    else if (isSubmittedActive) badge = 'submitted';
    else if (answeredActive > 0) badge = 'in_progress';

    return {
      client_id: c.client_id,
      name: c.name,
      field: c.field,
      template: c.template,
      branch: resolved.effectiveBranch,
      stages_open: c.stages_open,
      stages_locked: c.stages_locked,
      active_stage: activeStage,
      status: c.status,
      deadline: c.deadline,
      answered: answeredActive,
      total: shownQs.length,
      flags: flagsActive,
      submitted_stages: submittedMap,
      badge: badge,
      latest_update: latestUpdate,
      link: buildClientLink_(c.token, snap.baseUrl)
    };
  });

  var priority = { submitted: 0, in_progress: 1, not_started: 2, closed: 3 };
  clients.sort(function (a, b) {
    if (priority[a.badge] !== priority[b.badge]) return priority[a.badge] - priority[b.badge];
    if (a.latest_update !== b.latest_update) return a.latest_update < b.latest_update ? 1 : -1;
    return a.client_id < b.client_id ? 1 : -1;
  });

  var templates = Object.keys(bundle.templates).map(function (id) { return bundle.templates[id]; });

  return {
    baseUrl: snap.baseUrl,
    clients: clients,
    templates: templates,
    checklistLabels: STAGE_CHECKLIST_LABELS
  };
}

/**
 * Tải trọn gói Workspace 1 khách trong ĐÚNG 1 LƯỢT ĐỌC (dùng chung snapshot & ctx cho cả 4 bản xuất).
 */
function ccGetClientWorkspace(clientId, stage, round, anonymize) {
  var stageNum = parseInt(stage, 10) || 1;
  var roundStr = String(round || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  var anon = Boolean(anonymize);
  var snap = readWorkbookSnapshot_();
  var ctx = collectClientStageData_(clientId, stageNum, roundStr, snap);
  var client = ctx.client;

  var groups = ctx.outputOrder.map(function (outName) {
    var items = ctx.byOutput[outName].map(function (q) {
      var r = ctx.stageResponses[q.code] || null;
      return {
        code: q.code,
        mode: q.mode,
        question: interpolateVars_(q.question_self || q.question_live, client),
        question_live: interpolateVars_(q.question_live, client),
        hidden_goal: q.hidden_goal,
        answer: r ? String(r.answer || '') : '',
        answer_extra: r ? String(r.answer_extra || '') : '',
        input_mode: r ? String(r.input_mode || 'go') : '',
        word_count: r ? (parseInt(r.word_count, 10) || 0) : 0,
        flags: r ? parsePipeList_(r.flags) : [],
        matched_vague: r ? parsePipeList_(r.matched_vague) : [],
        updated_at: r ? String(r.updated_at || '') : ''
      };
    });
    return { output: outName, items: items };
  });

  var notesList = [];
  ctx.rawNotes.forEach(function (n) {
    notesList.push({ code: 'RAW', tag: 'RAW', note: String(n.note || ''), created_at: String(n.created_at || '') });
  });
  Object.keys(ctx.notesByCode).forEach(function (code) {
    ctx.notesByCode[code].forEach(function (n) {
      notesList.push({
        code: code,
        tag: String(n.tag || 'RAW').toUpperCase(),
        note: String(n.note || ''),
        created_at: String(n.created_at || '')
      });
    });
  });

  var review = ctx.currentReview ? {
    submitted_at: String(ctx.currentReview.submitted_at || ''),
    check_1: toBool_(ctx.currentReview.check_1),
    check_2: toBool_(ctx.currentReview.check_2),
    check_3: toBool_(ctx.currentReview.check_3),
    check_4: toBool_(ctx.currentReview.check_4),
    review_note: String(ctx.currentReview.review_note || ''),
    approved_summary: String(ctx.currentReview.approved_summary || '')
  } : {
    submitted_at: '',
    check_1: false, check_2: false, check_3: false, check_4: false,
    review_note: '', approved_summary: ''
  };

  var stageQuestionsBrief = ctx.resolved.questions.map(function (q) {
    return {
      code: q.code,
      mode: q.mode,
      label: q.code + ' [' + q.mode + '] – ' + interpolateVars_(q.question_live || q.question_self, client).slice(0, 62)
    };
  });

  var nextStage = Math.min(nextStageOf_(client, stageNum), 4);

  return {
    client: {
      client_id: client.client_id,
      name: client.name,
      field: client.field,
      template: client.template,
      branch: ctx.resolved.effectiveBranch,
      include: client.include.join('|'),
      exclude: client.exclude.join('|'),
      stages_open: client.stages_open,
      stages_locked: client.stages_locked,
      show_probes: client.show_probes,
      intro: clientIntro_(client),
      deadline: client.deadline,
      status: client.status,
      consent_at: client.consent_at,
      link: buildClientLink_(client.token, snap.baseUrl)
    },
    stage: stageNum,
    round: roundStr,
    stats: {
      done: ctx.doneCount,
      total: ctx.selfEligible.length,
      flags: ctx.flagCount,
      voice: ctx.voiceCount,
      type: ctx.typeCount
    },
    groups: groups,
    stageQuestions: stageQuestionsBrief,
    liveNotes: notesList,
    review: review,
    checklistLabels: STAGE_CHECKLIST_LABELS[stageNum] || STAGE_CHECKLIST_LABELS[2],
    preloadedCopy: {
      cleanAnswers: buildCleanAnswersText_(client.client_id, stageNum, roundStr, { anonymize: anon, ctx: ctx }),
      allStagesAnswers: buildAllStagesAnswersText_(client.client_id, roundStr, { anonymize: anon, snapshot: snap }),
      prereadLlm: buildPrereadMarkdown_(client.client_id, stageNum, roundStr, { anonymize: anon, ctx: ctx }),
      evalLlm: buildEvalMarkdown_(client.client_id, stageNum, roundStr, { anonymize: anon, ctx: ctx }),
      zaloInvite: buildZaloMessage_(client, 'invite', nextStage, ctx.bundle.config, snap.baseUrl),
      zaloNextStage: buildZaloMessage_(client, 'next_stage', nextStage, ctx.bundle.config, snap.baseUrl)
    }
  };
}

function generateNextClientId_() {
  var clients = readTabAsObjects_(TABS.CLIENTS);
  var maxNum = idFloor_('C');
  clients.forEach(function (c) {
    var m = String(c.client_id || '').match(/(\d+)$/);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  var next = maxNum + 1;
  return 'C' + (next < 10 ? '00' : (next < 100 ? '0' : '')) + next;
}

function ccCreateClient(input) {
  var name = String((input && input.name) || '').trim();
  var field = String((input && input.field) || '').trim();
  if (!name) throw new Error('Vui lòng nhập tên khách hàng.');

  var bundle = getStaticBundle_();
  var defaultTpl = String(bundle.config.default_template || '').trim();
  if (!defaultTpl || !bundle.templates[defaultTpl]) defaultTpl = 'v32';
  var templateId = String((input && input.template) || defaultTpl).trim();
  var tpl = bundle.templates[templateId];
  if (!tpl) throw new Error('Template không tồn tại: ' + templateId);

  var baseUrl = getClientAppBaseUrl_();
  var token = generateSecureToken_(24);
  var format = normalizeFormat_(input && input.format);
  if (templateId.indexOf('v32') !== 0) format = 'meet'; // bài online chỉ có ở bộ câu hỏi V3.2
  var defaultIntro = String((input && input.intro) || '').trim() || defaultIntro_(format);

  var record;
  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    var clientId = generateNextClientId_();
    record = {
      client_id: clientId,
      token: token,
      name: name,
      field: field,
      template: templateId,
      include: '',
      exclude: '',
      branch: tpl.default_branch || '',
      stages_open: String((input && input.stages_open) || (format === 'online' ? ONLINE_MERGED_STAGES.join('|') : '1')).trim(),
      stages_locked: '',
      show_probes: false,
      intro: defaultIntro,
      deadline: String((input && input.deadline) || '').trim(),
      status: 'active',
      consent_at: '',
      consent_version: '',
      created_at: nowIso_(),
      salutation: normalizeSalutation_(input && input.salutation),
      email: String((input && input.email) || '').trim(),
      phone: String((input && input.phone) || '').trim(),
      format: format
    };
    ensureColumn_(TABS.CLIENTS, 'salutation');
    ensureColumn_(TABS.CLIENTS, 'email');
    ensureColumn_(TABS.CLIENTS, 'phone');
    ensureColumn_(TABS.CLIENTS, 'format');
    appendRowByHeader_(TABS.CLIENTS, record);
  } finally {
    lock.releaseLock();
  }

  // v5: mở hành trình Stage 3 (hẹn nhắc khách làm phần Chuẩn bị)
  try {
    if (getActiveSpreadsheet_().getSheetByName(TABS.JOURNEY)) journeyOnEvent_(record.client_id, 'CLIENT_CREATED', {});
  } catch (jErr) {
    logEvent_('ERROR', 'JOURNEY_ERROR', record.client_id, '', jErr && jErr.message ? jErr.message : String(jErr));
  }

  var normalized = normalizeClient_(record);
  var uiClient = serializeClientForUi_(normalized, baseUrl);
  return {
    client_id: normalized.client_id,
    token: token,
    branch: record.branch,
    link: uiClient.link,
    hasBaseUrl: Boolean(baseUrl),
    zaloInvite: buildZaloMessage_(normalized, 'invite', 2, bundle.config, baseUrl),
    client: uiClient
  };
}

function ccUpdateClient(input) {
  var clientId = String((input && input.client_id) || '').trim();
  if (!clientId) throw new Error('Thiếu mã khách hàng.');
  var before = findClientById_(clientId);
  if (!before) throw new Error('Khách ' + clientId + ' không còn trong hệ thống.');

  var patch = {};
  if (input.name !== undefined) patch.name = String(input.name).trim();
  if (input.field !== undefined) patch.field = String(input.field).trim();
  if (input.deadline !== undefined) patch.deadline = String(input.deadline).trim();
  if (input.intro !== undefined) patch.intro = String(input.intro).trim();
  if (input.salutation !== undefined) patch.salutation = normalizeSalutation_(input.salutation);
  if (input.email !== undefined) patch.email = String(input.email).trim();
  if (input.phone !== undefined) patch.phone = String(input.phone).trim();
  if (input.include !== undefined) patch.include = parsePipeList_(input.include).join('|');
  if (input.exclude !== undefined) patch.exclude = parsePipeList_(input.exclude).join('|');
  if (input.show_probes !== undefined) patch.show_probes = Boolean(input.show_probes);
  if (input.branch !== undefined) {
    var b = String(input.branch || '').trim().toUpperCase();
    patch.branch = (b === 'A' || b === 'B') ? b : '';
  }
  if (input.stages_open !== undefined) {
    var openArr = Array.isArray(input.stages_open) ? input.stages_open : parseStageList_(input.stages_open);
    patch.stages_open = openArr.join('|');
  }
  if (input.stages_locked !== undefined) {
    var lockArr = Array.isArray(input.stages_locked) ? input.stages_locked : parseStageList_(input.stages_locked);
    patch.stages_locked = lockArr.join('|');
  }
  if (input.status !== undefined) {
    var stVal = String(input.status).trim().toLowerCase();
    patch.status = (stVal === 'closed' || stVal === 'archived') ? stVal : 'active';
  }

  var substate = '';
  if (input.format !== undefined && normalizeFormat_(input.format) !== before.format) {
    if (normalizeFormat_(input.format) === 'online' && !isV32Client_(before)) throw new Error('Phỏng vấn online chỉ dùng được với bộ câu hỏi V3.2.');
    substate = applyFormatChange_(before, patch, normalizeFormat_(input.format));
    ensureColumn_(TABS.CLIENTS, 'format');
  }

  if (patch.salutation !== undefined) ensureColumn_(TABS.CLIENTS, 'salutation');
  if (patch.email !== undefined) ensureColumn_(TABS.CLIENTS, 'email');
  if (patch.phone !== undefined) ensureColumn_(TABS.CLIENTS, 'phone');

  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    upsertRowByHeader_(TABS.CLIENTS, patch, function (row) {
      return String(row.client_id || '').trim() === clientId;
    });
  } finally {
    lock.releaseLock();
  }

  if (substate) setJourney_(clientId, { substate: substate });
  // Chuyên gia mở khóa lại một phần khách online đã gửi: tính lại hạn tự sửa từ bây giờ
  if (patch.stages_locked !== undefined && isOnlineClient_(before)) {
    var still = parseStageList_(patch.stages_locked);
    portalLockedStages_(before).forEach(function (s) {
      if (still.indexOf(s) === -1 && onlineEditUntil_(before, DEFAULT_ROUND)[s]) ccReopenAnswers({ client_id: clientId, stage: s });
    });
  }

  var updated = findClientById_(clientId);
  return {
    ok: true,
    client_id: clientId,
    client: updated ? serializeClientForUi_(updated, getClientAppBaseUrl_()) : null
  };
}

/**
 * Đổi hình thức giữa chừng: câu trả lời giữ nguyên, chỉ chỉnh phần nào hiện trên link.
 * Đã chốt Phần 2 thì không còn gì để chỉnh. Trả về trạng thái hành trình mới (rỗng nếu giữ nguyên).
 */
function applyFormatChange_(client, patch, format) {
  patch.format = format;
  var open = patch.stages_open === undefined ? client.stages_open.slice() : parseStageList_(patch.stages_open);
  var locked = patch.stages_locked === undefined ? client.stages_locked.slice() : parseStageList_(patch.stages_locked);
  if (!isV32Client_(client) || locked.indexOf(2) !== -1) return '';

  var j = getJourney_(client.client_id);
  var early = Boolean(j) && ['S3-PREWORK', 'S3-BRIEF', 'S3-SESSION1', 'S3-SESSION2'].indexOf(j.substate) !== -1;
  var sentPart2 = readTabAsObjects_(TABS.STAGE_REVIEWS).some(function (r) {
    return String(r.client_id || '').trim() === client.client_id && parseInt(r.stage, 10) === 2 &&
      (String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === DEFAULT_ROUND && String(r.submitted_at || '').trim();
  });
  // Phần 3 nằm sẵn trong bài online; gặp trực tiếp thì chuyên gia mở riêng sau
  var later = open.filter(function (s) { return ONLINE_MERGED_STAGES.indexOf(s) === -1; });
  var sub = '';
  if (format === 'online') {
    open = mergeStages_(later);
    locked = locked.filter(function (s) { return s !== 1; });
    sub = sentPart2 ? 'S3-SESSION2' : 'S3-PREWORK';
  } else if (sentPart2) {
    open = [1, 2].concat(later);
    if (locked.indexOf(1) === -1) locked.unshift(1);
    sub = 'S3-SESSION2';
  } else {
    open = [1].concat(later);
    locked = locked.filter(function (s) { return s !== 1; });
    sub = 'S3-PREWORK';
  }
  patch.stages_open = open.join('|');
  patch.stages_locked = locked.join('|');
  return early && j.substate !== sub ? sub : '';
}

function ccSaveLiveNotes(input) {
  var clientId = String((input && input.client_id) || '').trim();
  var stageNum = parseInt(input && input.stage, 10) || 1;
  var roundStr = String((input && input.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  var mode = String((input && input.mode) || 'raw').trim();
  var text = String((input && input.text) || '').trim();
  var code = String((input && input.code) || 'RAW').trim();
  var explicitTag = String((input && input.tag) || '').trim().toUpperCase();
  // F/A/G/Q (v4) + 9 mã V3.2 (F1 F2 O V A G I R U) cho Live Copilot
  var allowedTags = ['F', 'A', 'G', 'Q', 'PREP', 'RAW'].concat(typeof V5_EVIDENCE_CODES !== 'undefined' ? V5_EVIDENCE_CODES : []);
  if (allowedTags.indexOf(explicitTag) === -1) explicitTag = '';

  if (!clientId) throw new Error('Vui lòng chọn khách hàng.');
  if (!text) throw new Error('Vui lòng nhập nội dung ghi chú.');

  var rowsToAdd = [];
  var ts = nowIso_();
  var isPrep = code.toUpperCase() === 'PREP' || explicitTag === 'PREP';

  if (isPrep) {
    var prepRec = {
      client_id: clientId,
      round: roundStr,
      stage: stageNum,
      code: 'PREP',
      tag: 'PREP',
      note: text,
      created_at: ts
    };
    var prepLock = scriptLock_();
    prepLock.waitLock(10000);
    try {
      upsertRowByHeader_(TABS.LIVE_NOTES, prepRec, function (row) {
        return String(row.client_id || '').trim() === clientId &&
          (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === roundStr &&
          parseInt(row.stage, 10) === stageNum &&
          String(row.code || '').trim().toUpperCase() === 'PREP';
      });
    } finally {
      prepLock.releaseLock();
    }
    return {
      added: 1,
      isPrep: true,
      notes: [{
        round: prepRec.round,
        stage: prepRec.stage,
        code: prepRec.code,
        tag: prepRec.tag,
        note: prepRec.note,
        created_at: prepRec.created_at
      }]
    };
  }

  if (mode === 'raw' || code.toUpperCase() === 'RAW') {
    rowsToAdd.push({
      client_id: clientId,
      round: roundStr,
      stage: stageNum,
      code: 'RAW',
      tag: explicitTag || 'RAW',
      note: text,
      created_at: ts
    });
  } else {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    lines.forEach(function (line) {
      var tag = explicitTag || 'RAW';
      var content = line;
      var m = line.match(/^([fagqFAGQ])\s*[:：]\s*(.+)$/);
      if (m) {
        tag = m[1].toUpperCase();
        content = m[2].trim();
      }
      rowsToAdd.push({
        client_id: clientId,
        round: roundStr,
        stage: stageNum,
        code: code,
        tag: tag,
        note: content,
        created_at: ts
      });
    });
  }

  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    rowsToAdd.forEach(function (rec) {
      appendRowByHeader_(TABS.LIVE_NOTES, rec);
    });
  } finally {
    lock.releaseLock();
  }

  return {
    added: rowsToAdd.length,
    notes: rowsToAdd.map(function (n) {
      return {
        round: n.round,
        stage: n.stage,
        code: n.code,
        tag: n.tag,
        note: n.note,
        created_at: n.created_at
      };
    })
  };
}

/**
 * Cho phép chuyên gia chỉnh sửa trực tiếp câu trả lời của khách hoặc ghi nhận câu trả lời
 * trong buổi phỏng vấn trực tiếp ngay tại Trung tâm Điều khiển.
 */
function ccSaveResponse(input) {
  var clientId = String((input && input.client_id) || '').trim();
  var code = String((input && input.code) || '').trim();
  var roundStr = String((input && input.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  if (!clientId) throw new Error('Thiếu mã khách hàng.');
  if (!code) throw new Error('Thiếu mã câu hỏi.');

  var bundle = getStaticBundle_();
  var targetQ = null;
  for (var i = 0; i < bundle.questions.length; i++) {
    if (bundle.questions[i].code === code) {
      targetQ = bundle.questions[i];
      break;
    }
  }
  var stageNum = targetQ ? targetQ.stage : (parseInt(input && input.stage, 10) || 1);

  var answer = String((input && input.answer !== undefined && input.answer !== null) ? input.answer : '').trim();
  var answerExtra = String((input && input.answer_extra !== undefined && input.answer_extra !== null) ? input.answer_extra : '').trim();
  var inputMode = String((input && input.input_mode) || 'go').trim().toLowerCase();
  if (['go', 'noi', 'hon_hop'].indexOf(inputMode) === -1) inputMode = 'go';

  var wordCount = countWords_(answer + (answerExtra ? ' ' + answerExtra : ''));
  var ts = nowIso_();

  var record = {
    client_id: clientId,
    round: roundStr,
    stage: stageNum,
    code: code,
    answer: answer,
    answer_extra: answerExtra,
    input_mode: inputMode,
    word_count: wordCount,
    flags: '',
    matched_vague: '',
    updated_at: ts
  };

  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    upsertRowByHeader_(TABS.RESPONSES, record, function (row) {
      return String(row.client_id || '').trim() === clientId &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === roundStr &&
        String(row.code || '').trim() === code;
    });
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    response: {
      round: roundStr,
      stage: stageNum,
      code: code,
      answer: answer,
      answer_extra: answerExtra,
      input_mode: inputMode,
      word_count: wordCount,
      flags: [],
      matched_vague: [],
      updated_at: ts
    }
  };
}

function ccSaveStageReview(input) {
  var clientId = String((input && input.client_id) || '').trim();
  var stageNum = parseInt(input && input.stage, 10) || 1;
  var roundStr = String((input && input.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  if (!clientId) throw new Error('Vui lòng chọn khách hàng.');

  var record = {
    client_id: clientId,
    round: roundStr,
    stage: stageNum,
    check_1: Boolean(input.check_1),
    check_2: Boolean(input.check_2),
    check_3: Boolean(input.check_3),
    check_4: Boolean(input.check_4),
    review_note: String(input.review_note || '').trim(),
    approved_summary: String(input.approved_summary || '').trim()
  };

  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    upsertRowByHeader_(TABS.STAGE_REVIEWS, record, function (row) {
      return String(row.client_id || '').trim() === clientId &&
        parseInt(row.stage, 10) === stageNum &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === roundStr;
    });
  } finally {
    lock.releaseLock();
  }

  return { ok: true, review: record };
}

/** Cho khách online sửa tiếp bài đã gửi thêm ONLINE_EDIT_HOURS giờ, tính từ bây giờ. */
function ccReopenAnswers(input) {
  var clientId = String((input && input.client_id) || '').trim();
  var stageNum = parseInt(input && input.stage, 10) || ONLINE_STAGE;
  var roundStr = String((input && input.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  var client = findClientById_(clientId);
  if (!client) throw new Error('Không tìm thấy khách hàng: ' + clientId);
  if (!onlineEditUntil_(client, roundStr)[stageNum]) throw new Error('Khách chưa gửi bài này nên chưa cần mở lại.');
  var until = editDeadline_(Date.now());
  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    ensureColumn_(TABS.STAGE_REVIEWS, 'edit_until');
    upsertRowByHeader_(TABS.STAGE_REVIEWS, { client_id: clientId, round: roundStr, stage: stageNum, edit_until: until }, function (row) {
      return String(row.client_id || '').trim() === clientId && parseInt(row.stage, 10) === stageNum &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === roundStr;
    });
  } finally {
    lock.releaseLock();
  }
  logEvent_('INFO', 'ANSWERS_REOPENED', clientId, stageNum, until);
  return { ok: true, client_id: clientId, stage: stageNum, round: roundStr, edit_until: until };
}

function ccCompleteAndOpenNextStage(input) {
  var clientId = String((input && input.client_id) || '').trim();
  var stageNum = parseInt(input && input.stage, 10) || 1;
  var roundStr = String((input && input.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  if (!clientId) throw new Error('Thiếu mã khách hàng.');

  var client = findClientById_(clientId);
  if (!client) throw new Error('Không tìm thấy khách hàng: ' + clientId);

  var maxStage = getMaxStageForClient_(getStaticBundle_(), client);
  var nextStage = Math.min(nextStageOf_(client, stageNum), maxStage);
  // Khách gặp trực tiếp: duyệt Phần 1 xong thì Phần 2 hỏi trong buổi gặp, không hiện trên link
  var keepClosed = input.open_next === false;
  var newOpen = client.stages_open.slice();
  if (newOpen.indexOf(stageNum) === -1) newOpen.push(stageNum);
  if (!keepClosed && stageNum < maxStage && newOpen.indexOf(nextStage) === -1) newOpen.push(nextStage);
  newOpen.sort(function (a, b) { return a - b; });

  var newLocked = client.stages_locked.slice();
  if (newLocked.indexOf(stageNum) === -1) newLocked.push(stageNum);
  if (isOnlineClient_(client) && stageNum === ONLINE_STAGE) newLocked = mergeStages_(newLocked);
  newLocked.sort(function (a, b) { return a - b; });

  var reviewRecord = {
    client_id: clientId,
    round: roundStr,
    stage: stageNum,
    check_1: Boolean(input.check_1),
    check_2: Boolean(input.check_2),
    check_3: Boolean(input.check_3),
    check_4: Boolean(input.check_4),
    review_note: String(input.review_note || '').trim(),
    approved_summary: String(input.approved_summary || '').trim()
  };

  var lock = scriptLock_();
  lock.waitLock(10000);
  try {
    upsertRowByHeader_(TABS.STAGE_REVIEWS, reviewRecord, function (row) {
      return String(row.client_id || '').trim() === clientId &&
        parseInt(row.stage, 10) === stageNum &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === roundStr;
    });
    upsertRowByHeader_(TABS.CLIENTS, {
      stages_open: newOpen.join('|'),
      stages_locked: newLocked.join('|')
    }, function (row) {
      return String(row.client_id || '').trim() === clientId;
    });
  } finally {
    lock.releaseLock();
  }

  // Duyệt Phần 1 cũng là mở Phần 2 trên hành trình, để màn Hôm nay không nhắc lại việc đã làm
  try {
    if (stageNum === V32_PORTAL_STAGE.PREWORK && isV32Client_(client) && roundStr === DEFAULT_ROUND) {
      var jny = getJourney_(clientId);
      if (jny && ['S3-PREWORK', 'S3-BRIEF', 'S3-SESSION1'].indexOf(jny.substate) !== -1) setJourney_(clientId, { substate: 'S3-SESSION2' });
    }
  } catch (jErr) {
    logEvent_('ERROR', 'JOURNEY_ERROR', clientId, stageNum, jErr && jErr.message ? jErr.message : String(jErr));
  }

  var bundle = getStaticBundle_();
  var baseUrl = getClientAppBaseUrl_();
  return {
    ok: true,
    locked_stage: stageNum,
    opened_stage: stageNum < maxStage && !keepClosed ? nextStage : null,
    stages_open: newOpen,
    stages_locked: newLocked,
    review: reviewRecord,
    zaloNextStage: buildZaloMessage_(client, 'next_stage', nextStage, bundle.config, baseUrl)
  };
}
