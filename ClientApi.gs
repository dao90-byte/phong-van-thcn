/**
 * ClientApi.gs (v3)
 * Endpoint công khai duy nhất của Google Apps Script Web App (phía khách hàng).
 * - Chỉ phục vụ 5 action phía khách (doPost text/plain JSON), không phơi API quản trị ra internet.
 * - Tự động gửi Email thông báo (kèm toàn bộ câu trả lời sạch) tới chuyên gia ngay khi khách bấm Nộp bài.
 */

function doGet() {
  return jsonResponse_({
    ok: true,
    data: {
      service: 'THCN Interview API',
      version: '4.0',
      note: 'Sử dụng POST text/plain với JSON payload.'
    }
  });
}

function doPost(e) {
  resetExecutionCache_();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, code: 'EMPTY_BODY', error: 'Thiếu nội dung yêu cầu.' });
    }

    var body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonResponse_({ ok: false, code: 'INVALID_JSON', error: 'Dữ liệu JSON không hợp lệ.' });
    }

    // v5: webhook SePay (biến động số dư) – URL <exec>?sepay=<bí mật>
    if (e.parameter && e.parameter.sepay) {
      return jsonResponse_(handleSepayWebhook_(String(e.parameter.sepay), body));
    }

    var action = String(body.action || '').trim();
    var payload = body.payload || {};

    // v5: form đăng ký công khai (Stage 1–2) – không cần token khách
    if (action.indexOf('lead:') === 0) {
      return jsonResponse_(dispatchLeadAction_(action.slice(5), String(body.token || '').trim(), payload));
    }

    if (action.indexOf('admin:') === 0) {
      var adminPin = String(body.admin_pin || '').trim();
      return jsonResponse_(dispatchAdminAction_(action.slice(6), adminPin, payload));
    }

    var token = String(body.token || '').trim();
    return jsonResponse_(dispatchClientAction_(action, token, payload));
  } catch (err) {
    logEvent_('ERROR', 'SERVER_ERROR', '', '', err && err.message ? err.message : String(err));
    return jsonResponse_({
      ok: false,
      code: 'SERVER_ERROR',
      error: err && err.message ? err.message : 'Lỗi máy chủ không xác định.'
    });
  }
}

function dispatchAdminAction_(adminAction, adminPin, payload) {
  if (isAdminRateLimited_()) {
    return { ok: false, code: 'RATE_LIMITED', error: 'Nhập sai mã PIN quá nhiều lần. Anh chị vui lòng thử lại sau 5 phút.' };
  }

  if (!hasAdminPin_()) {
    return {
      ok: false,
      code: 'ADMIN_PIN_NOT_SET',
      error: 'Chưa cài đặt mã PIN Trung tâm Web. Anh chị mở Google Sheet → menu ⚙️ Tư vấn THCN → Quản trị hệ thống → Đặt mã PIN Trung tâm Web (chỉ cần cài 1 lần).'
    };
  }

  if (!adminPin || !verifyAdminPin_(adminPin)) {
    recordBadAdminAttempt_();
    logEvent_('WARN', 'ADMIN_BAD_PIN', '', '', 'action=' + adminAction);
    return { ok: false, code: 'INVALID_PIN', error: 'Mã PIN không đúng. Anh chị vui lòng kiểm tra lại.' };
  }

  try {
    switch (adminAction) {
      case 'ccLoadSnapshot':
        return { ok: true, data: ccLoadSnapshot() };
      case 'ccCreateClient':
        return { ok: true, data: ccCreateClient(payload) };
      case 'ccUpdateClient':
        return { ok: true, data: ccUpdateClient(payload) };
      case 'ccSaveResponse':
        return { ok: true, data: ccSaveResponse(payload) };
      case 'ccSaveLiveNotes':
        return { ok: true, data: ccSaveLiveNotes(payload) };
      case 'ccSaveStageReview':
        return { ok: true, data: ccSaveStageReview(payload) };
      case 'ccCompleteAndOpenNextStage':
        return { ok: true, data: ccCompleteAndOpenNextStage(payload) };
      case 'ccReopenAnswers':
        return { ok: true, data: ccReopenAnswers(payload) };
      default:
        var v5 = dispatchAdminV5_(adminAction, payload);
        if (v5 !== undefined) return { ok: true, data: v5 };
        return { ok: false, code: 'UNKNOWN_ADMIN_ACTION', error: 'Hành động quản trị không được hỗ trợ.' };
    }
  } catch (err) {
    logEvent_('ERROR', 'ADMIN_ERROR', '', '', adminAction + ': ' + (err && err.message ? err.message : String(err)));
    return {
      ok: false,
      code: 'ADMIN_ERROR',
      error: err && err.message ? err.message : 'Lỗi xử lý thao tác quản trị.'
    };
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function dispatchClientAction_(action, token, payload) {
  if (!token || token.length < 8) {
    recordBadTokenAttempt_();
    return { ok: false, code: 'INVALID_TOKEN', error: 'Liên kết phỏng vấn không hợp lệ.' };
  }

  if (isRateLimited_()) {
    return { ok: false, code: 'RATE_LIMITED', error: 'Hệ thống đang tạm giới hạn truy cập. Anh chị vui lòng thử lại sau 1 phút.' };
  }

  var isDefaultRound = !payload || !payload.round || String(payload.round).trim() === DEFAULT_ROUND;
  if (action === 'getSession' && isDefaultRound) {
    var ready = readPreparedSession_(token);
    if (ready) return ready;
  }
  var readAt = Date.now();

  var client = findClientByToken_(token);
  if (!client) {
    recordBadTokenAttempt_();
    return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hồ sơ phỏng vấn. Anh chị vui lòng kiểm tra lại đường link.' };
  }

  if (String(client.status || '').trim().toLowerCase() === 'closed') {
    return { ok: false, code: 'SESSION_CLOSED', error: 'Phiên phỏng vấn này đã đóng. Nếu anh chị cần mở lại, vui lòng nhắn cho chuyên gia.' };
  }

  switch (action) {
    case 'getSession':
      var session = handleGetSession_(client, payload);
      if (isDefaultRound) storePreparedSessions_([{ token: token, cid: client.client_id, out: session }], readAt);
      return session;
    case 'saveConsent':
      return handleSaveConsent_(client, payload);
    case 'setBranch':
      return handleSetBranch_(client, payload);
    case 'saveAnswer':
      return handleSaveAnswer_(client, payload);
    case 'submitStage':
      return handleSubmitStage_(client, payload);
    case 'recordDecision':
      return handleRecordDecision_(client, payload);
    default:
      return { ok: false, code: 'UNKNOWN_ACTION', error: 'Hành động không được hỗ trợ.' };
  }
}

// ==================== PHIÊN CHUẨN BỊ SẴN ====================
var SESSION_CACHE_PREFIX = 'thcn_session_v26_';
var SESSION_TTL_SECONDS = 1500;         // 25 phút
var SESSION_REFRESH_MS = 10 * 60 * 1000; // quá 10 phút thì nhịp tự động dựng lại, phòng khi có người xóa dòng thẳng trong Sheet
var SESSION_PREPARE_MAX = 40;

function readPreparedSession_(token) {
  try {
    var cache = CacheService.getScriptCache();
    var raw = cache.get(SESSION_CACHE_PREFIX + token);
    if (!raw) return null;
    var entry = JSON.parse(raw);
    var names = ['all', 'c_' + entry.cid];
    var stamps = cache.getAll(names.map(function (n) { return STAMP_PREFIX + n; }));
    return isFresh_(entry.at, stamps, names) ? entry.out : null;
  } catch (e) {
    return null;
  }
}

/** readAt: thời điểm TRƯỚC khi bắt đầu đọc Sheet. Phiên quá lớn (trên 100 KB) thì bỏ qua, khách vẫn mở được theo cách thường. */
function storePreparedSessions_(items, readAt) {
  var cache = CacheService.getScriptCache();
  items.forEach(function (it) {
    if (!it.out || !it.out.ok) return;
    try {
      cache.put(SESSION_CACHE_PREFIX + it.token, JSON.stringify({ at: readAt, cid: it.cid, out: it.out }), SESSION_TTL_SECONDS);
    } catch (e) {}
  });
}

/**
 * Nhịp tự động gọi mỗi phút: dựng sẵn phiên cho khách đang hoạt động, chỉ làm lại khách vừa có thay đổi.
 * Danh sách khách được nhớ lại nên khi không có gì đổi thì không mở Google Sheet. Trả về số phiên vừa dựng.
 */
function prepareSessions_() {
  var cache = CacheService.getScriptCache();
  var listKey = 'thcn_session_list';
  var list = null, only = null;
  try { list = JSON.parse(cache.get(listKey) || 'null'); } catch (e) {}
  if (list && Date.now() - list.at < SESSION_REFRESH_MS) {
    var cids = Object.keys(list.built);
    var stamps = cache.getAll(['all', 'new'].concat(cids.map(function (c) { return 'c_' + c; })).map(function (n) { return STAMP_PREFIX + n; }));
    if (isFresh_(list.at, stamps, ['all', 'new'])) {
      only = cids.filter(function (c) { return !isFresh_(list.built[c], stamps, ['c_' + c]); });
      if (!only.length) return 0;
    }
  }

  resetExecutionCache_();
  var readAt = Date.now();
  var clients = readTabAsObjects_(TABS.CLIENTS).map(normalizeClient_).filter(function (c) {
    return c.client_id && c.token.length >= 8 && c.status !== 'closed';
  }).slice(-SESSION_PREPARE_MAX);
  var next = only ? list : { at: readAt, built: {} };
  (only || []).forEach(function (c) { delete next.built[c]; });
  var todo = only ? clients.filter(function (c) { return only.indexOf(c.client_id) !== -1; }) : clients;
  storePreparedSessions_(todo.map(function (c) {
    next.built[c.client_id] = readAt;
    try {
      return { token: c.token, cid: c.client_id, out: handleGetSession_(c, {}) };
    } catch (e) {
      return {}; // một hồ sơ lỗi không được làm hỏng phần của khách khác
    }
  }), readAt);
  cache.put(listKey, JSON.stringify(next), SESSION_TTL_SECONDS);
  return todo.length;
}

function handleGetSession_(client, payload) {
  var round = String((payload && payload.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  var bundle = getStaticBundle_();
  var resolved = resolveClientQuestions_(client, bundle, { includeLive: false });
  var online = isOnlineClient_(client);
  var openStages = portalOpenStages_(client);
  var lockedStages = portalClosedStages_(client, round);
  var editUntil = onlineEditUntil_(client, round);
  portalLockedStages_(client).forEach(function (s) { delete editUntil[s]; });

  var mapClientQuestion_ = function (q) {
    var stage = portalStage_(client, q.stage);
    return {
      code: q.code,
      stage: stage,
      group: q.group,
      order: q.order,
      mode: q.mode,
      branch: q.branch,
      output: q.output,
      question_self: interpolateVars_(q.question_self || q.question_live, client),
      self_hint: interpolateVars_(q.self_hint, client),
      follow_up: interpolateVars_(q.self_follow, client),
      probes: client.show_probes ? q.probes : [],
      min_words: q.min_words,
      check_vague: q.check_vague,
      choices: q.choices || null,
      show_if: q.show_if || null,
      locked: lockedStages.indexOf(stage) !== -1
    };
  };
  var safeQuestions = resolved.questions.map(mapClientQuestion_);
  var branchPreview = null;
  var pendingBranchCount = resolved.pendingBranchCount || 0;
  if (resolved.needsBranchChoice) {
    var clientA = Object.assign({}, client, { branch: 'A' });
    var clientB = Object.assign({}, client, { branch: 'B' });
    branchPreview = {
      A: resolveClientQuestions_(clientA, bundle, { includeLive: false }).questions.map(mapClientQuestion_),
      B: resolveClientQuestions_(clientB, bundle, { includeLive: false }).questions.map(mapClientQuestion_)
    };
    // Bài online: hỏi hướng trước rồi mới vào câu đầu tiên, không để câu chọn hướng chen giữa bài
    if (online) {
      pendingBranchCount = Math.max.apply(null, ['A', 'B'].map(function (b) {
        return branchPreview[b].filter(function (q) { return isShown_(q, {}); }).length;
      }));
      safeQuestions = [];
    }
  }

  var responsesMap = {};
  var allowedCodes = {};
  safeQuestions.forEach(function (q) { allowedCodes[q.code] = true; });

  readTabAsObjects_(TABS.RESPONSES).forEach(function (r) {
    if (String(r.client_id || '').trim() !== client.client_id) return;
    var rowRound = String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
    if (rowRound !== round) return;
    var code = String(r.code || '').trim();
    if (!allowedCodes[code]) return;
    responsesMap[code] = {
      code: code,
      stage: portalStage_(client, parseInt(r.stage, 10) || 1),
      answer: String(r.answer || ''),
      answer_extra: String(r.answer_extra || ''),
      input_mode: String(r.input_mode || 'go'),
      word_count: parseInt(r.word_count, 10) || 0,
      flags: parsePipeList_(r.flags),
      matched_vague: parsePipeList_(r.matched_vague),
      updated_at: String(r.updated_at || '')
    };
  });

  var submittedStages = {};
  var approvedSummaries = [];
  readTabAsObjects_(TABS.STAGE_REVIEWS).forEach(function (sr) {
    if (String(sr.client_id || '').trim() !== client.client_id) return;
    var rowRound = String(sr.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
    var stNum = parseInt(sr.stage, 10) || 1;
    if (portalStage_(client, stNum) !== stNum) return; // khách online không có Phần 1, Phần 3 riêng
    if (rowRound === round && String(sr.submitted_at || '').trim()) {
      submittedStages[String(stNum)] = String(sr.submitted_at).trim();
    }
    var sumTxt = String(sr.approved_summary || '').trim();
    if (sumTxt && client.stages_locked.indexOf(stNum) !== -1) {
      approvedSummaries.push({ stage: stNum, round: rowRound, summary: sumTxt });
    }
  });
  approvedSummaries.sort(function (a, b) { return a.stage - b.stage; });

  var currentConsentVersion = bundle.config.consent_version || 'v1.0';
  var hasConsented = Boolean(client.consent_at) && client.consent_version === currentConsentVersion;

  return {
    ok: true,
    data: {
      client: {
        client_id: client.client_id,
        name: client.name,
        salutation: client.salutation || '',
        address_name: buildAddressName_(client),
        field: client.field,
        branch: resolved.effectiveBranch,
        format: client.format,
        stages_open: openStages,
        stages_locked: lockedStages,
        intro: personalizeText_(interpolateVars_(clientIntro_(client), client), client),
        deadline: client.deadline,
        has_consented: hasConsented,
        consent_at: client.consent_at
      },
      round: round,
      needs_branch_choice: resolved.needsBranchChoice,
      pending_branch_count: pendingBranchCount,
      branch_preview: branchPreview,
      stage_titles: online ? Object.assign(buildStageTitlesMap_(bundle, client), { 2: ONLINE_STAGE_TITLE }) : buildStageTitlesMap_(bundle, client),
      report: buildClientReportView_(client),
      questions: safeQuestions,
      responses: responsesMap,
      submitted_stages: submittedStages,
      edit_until: editUntil,
      approved_summaries: approvedSummaries,
      config: {
        vague_words: parsePipeList_(bundle.config.vague_words),
        consent_version: currentConsentVersion,
        consent_text: bundle.config.consent_text || ''
      }
    }
  };
}

/** Lời chào mặc định theo hình thức. Lời nhắn riêng chuyên gia đã viết thì giữ nguyên. */
var DEFAULT_INTRO_MEET = 'Thuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\n\nAnh chị vui lòng dành khoảng 5–10 phút để chia sẻ một số thông tin cần thiết. Điều này giúp chúng ta có một buổi trao đổi sâu sắc và hiệu quả hơn.';
var DEFAULT_INTRO_ONLINE = 'Thuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\n\nChúng ta sẽ dành buổi trò chuyện này để cùng tìm hiểu rõ hơn về năng lực và định hướng phát triển của anh chị. Anh chị cứ thoải mái chia sẻ góc nhìn và trải nghiệm thực tế của mình, vì ở đây không có câu trả lời đúng hay sai, không có bất kì sự phán xét nào. Mục tiêu chung của chúng ta là làm rõ những giá trị anh chị đang có hoặc chưa được khám phá và chuyển hoá thành cơ hội để phát triển trong thời gian tới.';
// Lời chào mặc định các bản trước, đã lưu sẵn trong tab Clients: coi như mặc định để khách cũ cũng thấy lời mới
var OLD_DEFAULT_INTROS = [
  'Chào mừng anh chị!\n\nThuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\nAnh chị vui lòng dành khoảng 5–10 phút để chia sẻ một số thông tin cần thiết. Điều này giúp chúng ta có một buổi trao đổi sâu sắc và hiệu quả hơn.',
  'Chào mừng anh chị!\n\nThuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\nĐây là buổi phỏng vấn online dành riêng cho anh chị, chia thành từng chặng ngắn. Anh chị trả lời theo nhịp của mình, nghỉ giữa chừng lúc nào cũng được.'
];

function defaultIntro_(format) { return format === 'online' ? DEFAULT_INTRO_ONLINE : DEFAULT_INTRO_MEET; }

function clientIntro_(client) {
  var own = String(client.intro || '').trim().replace(/nh\/chị/g, 'nh chị');
  return !own || [DEFAULT_INTRO_MEET, DEFAULT_INTRO_ONLINE].concat(OLD_DEFAULT_INTROS).indexOf(own) !== -1 ? defaultIntro_(isOnlineClient_(client) ? 'online' : 'meet') : own;
}

function handleSaveConsent_(client, payload) {
  var bundle = getStaticBundle_();
  var version = String((payload && payload.consent_version) || bundle.config.consent_version || 'v1.0').trim();
  var ts = nowIso_();

  var lock = scriptLock_();
  if (!lock.tryLock(10000)) {
    return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang bận, anh chị vui lòng thử lại sau vài giây.' };
  }
  try {
    upsertRowByHeader_(TABS.CLIENTS, {
      consent_at: ts,
      consent_version: version
    }, function (row) {
      return String(row.client_id || '').trim() === client.client_id;
    });
  } finally {
    lock.releaseLock();
  }

  return { ok: true, data: { consent_at: ts, consent_version: version } };
}

function handleSetBranch_(client, payload) {
  var branch = String((payload && payload.branch) || '').trim().toUpperCase();
  if (branch !== 'A' && branch !== 'B') {
    return { ok: false, code: 'INVALID_BRANCH', error: 'Nhánh không hợp lệ (chỉ nhận A hoặc B).' };
  }

  // Đã gửi một phần có câu hỏi theo hướng thì không đổi hướng được nữa, nếu không câu trả lời đã gửi sẽ biến mất
  var hasBranched = client.branch && client.branch !== branch && client.stages_locked.some(function (st) {
    return resolveClientQuestions_(client, getStaticBundle_(), { stageFilter: st }).questions.some(function (q) { return q.branch; });
  });
  if (client.stages_locked.indexOf(2) !== -1 || hasBranched) {
    return { ok: false, code: 'STAGE_LOCKED', error: 'Phần này đã gửi, không đổi hướng được nữa. Anh chị nhắn cho chuyên gia nếu cần chỉnh.' };
  }

  var lock = scriptLock_();
  if (!lock.tryLock(10000)) {
    return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang bận, anh chị vui lòng thử lại.' };
  }
  try {
    upsertRowByHeader_(TABS.CLIENTS, { branch: branch }, function (row) {
      return String(row.client_id || '').trim() === client.client_id;
    });
  } finally {
    lock.releaseLock();
  }

  client.branch = branch;
  return handleGetSession_(client, payload);
}

function handleSaveAnswer_(client, payload) {
  var code = String((payload && payload.code) || '').trim();
  var round = String((payload && payload.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;
  if (!code) {
    return { ok: false, code: 'MISSING_CODE', error: 'Thiếu mã câu hỏi.' };
  }

  var bundle = getStaticBundle_();
  var resolved = resolveClientQuestions_(client, bundle, { includeLive: false });
  var targetQuestion = null;
  for (var i = 0; i < resolved.questions.length; i++) {
    if (resolved.questions[i].code === code) {
      targetQuestion = resolved.questions[i];
      break;
    }
  }

  if (!targetQuestion) {
    return { ok: false, code: 'FORBIDDEN_QUESTION', error: 'Câu hỏi này không thuộc phiên phỏng vấn hiện tại.' };
  }

  if (portalClosedStages_(client, round).indexOf(portalStage_(client, targetQuestion.stage)) !== -1) {
    return { ok: false, code: 'STAGE_LOCKED', error: 'Phần này đã được khóa, chỉ được xem lại.' };
  }

  var answer = String(payload.answer === undefined || payload.answer === null ? '' : payload.answer).trim();
  var answerExtra = String(payload.answer_extra === undefined || payload.answer_extra === null ? '' : payload.answer_extra).trim();
  var inputMode = String(payload.input_mode || 'go').trim().toLowerCase();
  if (['go', 'noi', 'hon_hop'].indexOf(inputMode) === -1) inputMode = 'go';

  var flagsArr = Array.isArray(payload.flags) ? payload.flags : parsePipeList_(payload.flags);
  var matchedVagueArr = Array.isArray(payload.matched_vague) ? payload.matched_vague : parsePipeList_(payload.matched_vague);
  var wordCount = countWords_(answer + (answerExtra ? ' ' + answerExtra : ''));
  var ts = nowIso_();

  var record = {
    client_id: client.client_id,
    round: round,
    stage: targetQuestion.stage,
    code: code,
    answer: answer,
    answer_extra: answerExtra,
    input_mode: inputMode,
    word_count: wordCount,
    flags: flagsArr.join('|'),
    matched_vague: matchedVagueArr.join('|'),
    updated_at: ts
  };

  var lock = scriptLock_();
  if (!lock.tryLock(10000)) {
    logEvent_('WARN', 'LOCK_TIMEOUT', client.client_id, targetQuestion.stage, 'saveAnswer:' + code);
    return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang xử lý nhiều yêu cầu, câu trả lời được giữ trên máy và sẽ tự gửi lại.' };
  }
  try {
    upsertRowByHeader_(TABS.RESPONSES, record, function (row) {
      return String(row.client_id || '').trim() === client.client_id &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === round &&
        String(row.code || '').trim() === code;
    });
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    data: { code: code, round: round, word_count: wordCount, updated_at: ts }
  };
}

function handleSubmitStage_(client, payload) {
  var stage = parseInt(payload && payload.stage, 10);
  var round = String((payload && payload.round) || DEFAULT_ROUND).trim() || DEFAULT_ROUND;

  if (isNaN(stage) || portalOpenStages_(client).indexOf(stage) === -1) {
    return { ok: false, code: 'INVALID_STAGE', error: 'Phần này vừa được cập nhật. Anh chị tải lại trang rồi gửi lại nhé.' };
  }
  if (portalClosedStages_(client, round).indexOf(stage) !== -1) {
    return { ok: false, code: 'STAGE_LOCKED', error: 'Phần này đã được khóa.' };
  }

  var ts = nowIso_();
  var online = isOnlineClient_(client);
  var editUntil = online ? onlineEditUntil_(client, round)[stage] || editDeadline_(Date.now()) : '';
  if (online) ensureColumn_(TABS.STAGE_REVIEWS, 'edit_until');
  var notifyJobId = '';
  var lock = scriptLock_();
  if (!lock.tryLock(10000)) {
    logEvent_('WARN', 'LOCK_TIMEOUT', client.client_id, stage, 'submitStage');
    return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang bận, anh chị vui lòng bấm gửi lại.' };
  }
  try {
    // Gửi xong Phần 1 là khóa, nên phải chắc mọi câu khách đã viết đều nằm trong Sheet trước khi nhận
    var savedCodes = {};
    readTabAsObjects_(TABS.RESPONSES).forEach(function (r) {
      if (String(r.client_id || '').trim() !== client.client_id || portalStage_(client, parseInt(r.stage, 10)) !== stage) return;
      if ((String(r.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) !== round) return;
      if (String(r.answer || '').trim()) savedCodes[String(r.code || '').trim()] = true;
    });
    var missing = (Array.isArray(payload.codes) ? payload.codes : []).map(String).filter(function (c) { return !savedCodes[c]; });
    if (missing.length) {
      return { ok: false, code: 'MISSING_ANSWERS', error: 'Còn ' + missing.length + ' câu trả lời chưa lưu xong. Anh chị giữ trang và bấm gửi lại sau vài giây.', missing: missing };
    }
    if (!Object.keys(savedCodes).length) {
      return { ok: false, code: 'EMPTY_STAGE', error: 'Chưa có câu trả lời nào. Anh chị trả lời ít nhất một câu rồi gửi nhé.' };
    }
    upsertRowByHeader_(TABS.STAGE_REVIEWS, Object.assign({
      client_id: client.client_id,
      round: round,
      stage: stage,
      submitted_at: ts
    }, online ? { edit_until: editUntil } : {}), function (row) {
      return String(row.client_id || '').trim() === client.client_id &&
        (String(row.round || DEFAULT_ROUND).trim() || DEFAULT_ROUND) === round &&
        parseInt(row.stage, 10) === stage;
    });

    // v5: báo cho máy trạng thái hành trình (khóa Phần 1, chuyển sang lượt chuyên gia…). Lỗi ở đây không chặn việc nộp bài.
    try {
      if (round === DEFAULT_ROUND) journeyOnEvent_(client.client_id, 'PORTAL_SUBMITTED', { stage: stage });
    } catch (jErr) {
      logEvent_('ERROR', 'JOURNEY_ERROR', client.client_id, stage, jErr && jErr.message ? jErr.message : String(jErr));
    }

    // Email cho chuyên gia đi qua hàng đợi (nhịp mỗi phút): khách không phải chờ, gửi lỗi thì tự thử lại
    try {
      notifyJobId = enqueueJob_(client.client_id, 'submit_notify', { stage: stage, round: round }, 0);
    } catch (qErr) {
      logEvent_('ERROR', 'EMAIL_FAILED', client.client_id, stage, qErr && qErr.message ? qErr.message : String(qErr));
    }
  } finally {
    lock.releaseLock();
  }
  logEvent_('INFO', 'STAGE_SUBMITTED', client.client_id, stage, Object.keys(savedCodes).length + ' câu');
  // Nhịp tự động chưa bật hoặc đang dừng thì hàng đợi không ai chạy: gửi ngay tại đây
  if (!notifyJobId || !isEngineAlive_()) {
    try {
      sendSubmitNotificationEmail_(client, stage, round);
      if (notifyJobId) updateJob_(notifyJobId, { status: 'done' });
    } catch (mErr) {
      logEvent_('ERROR', 'EMAIL_FAILED', client.client_id, stage, mErr && mErr.message ? mErr.message : String(mErr));
    }
  }

  return {
    ok: true,
    data: {
      stage: stage, round: round, submitted_at: ts, edit_until: editUntil,
      stages_locked: portalLockedStages_(findClientById_(client.client_id) || client)
    }
  };
}

/** Việc trong hàng đợi: email báo chuyên gia khách vừa gửi một phần, kèm toàn bộ câu trả lời. */
function jobSubmitNotify_(job) {
  var client = findClientById_(job.client_id);
  if (client) sendSubmitNotificationEmail_(client, job.payload.stage, job.payload.round || DEFAULT_ROUND);
  return { done: true };
}

/** Tên từng phần theo template (v32: Chuẩn bị / Buổi 1 / Buổi 2); mặc định "Giai đoạn N". */
function buildStageTitlesMap_(bundle, client) {
  var out = {};
  Object.keys(STAGE_TITLES).forEach(function (k) { out[k] = STAGE_TITLES[k]; });
  var tpl = bundle.templates[client.template];
  if (tpl && tpl.stage_titles && tpl.stage_titles.length) {
    tpl.stage_titles.forEach(function (t, i) { out[i + 1] = t; });
  }
  return out;
}

/** Số phần tối đa của khách: 4 (mặc định) hoặc theo số tên phần của template (v32: 5). */
function getMaxStageForClient_(bundle, client) {
  var tpl = bundle && client ? bundle.templates[client.template] : null;
  var n = tpl && tpl.stage_titles ? tpl.stage_titles.length : 0;
  return Math.max(4, n);
}

/** Báo cáo chẩn đoán đã qua G2 (status = sent) để khách đọc ngay trên link của mình. */
function buildClientReportView_(client) {
  try {
    // Bản mới nhất ĐÃ GỬI: chuyên gia đang soạn bản sau thì khách vẫn đọc được bản trước
    var rep = readArtifacts_(client.client_id).filter(function (a) { return a.type === 'report' && a.status === 'sent'; })
      .sort(function (a, b) { return b.version - a.version; })[0];
    if (!rep) return null;
    var j = getJourney_(client.client_id) || {};
    return {
      title: personalizeText_(rep.title, client),
      content: personalizeText_(rep.content, client),
      sent_at: rep.sent_at,
      // Các phần sau phạm vi này (v32: Buổi 3, Buổi 4) khách vẫn trả lời tiếp như thường
      scope_max_stage: isV32Client_(client) ? V32_DIAGNOSIS_MAX_STAGE : 4,
      decision: j.client_decision || '',
      options: Object.keys(CLIENT_DECISIONS).map(function (k) {
        return { key: k, label: CLIENT_DECISIONS[k].label };
      })
    };
  } catch (e) {
    return null;
  }
}

function handleRecordDecision_(client, payload) {
  var decision = String((payload && payload.decision) || '').trim().toUpperCase();
  if (!CLIENT_DECISIONS[decision]) return { ok: false, code: 'INVALID_DECISION', error: 'Lựa chọn không hợp lệ.' };
  var view = buildClientReportView_(client);
  if (!view) return { ok: false, code: 'NO_REPORT', error: 'Chưa có báo cáo để chọn hướng.' };
  var lock = scriptLock_();
  if (!lock.tryLock(10000)) return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang bận, anh chị vui lòng bấm lại.' };
  try {
    journeyOnEvent_(client.client_id, 'CLIENT_DECISION', { decision: decision, by: 'client' });
  } finally {
    lock.releaseLock();
  }
  logEvent_('INFO', 'CLIENT_DECISION', client.client_id, '', decision);
  notifyConsultant_(client, 'Khách đã chọn hướng sau báo cáo',
    client.name + ' chọn: ' + CLIENT_DECISIONS[decision].label + '.');
  return { ok: true, data: { decision: decision, label: CLIENT_DECISIONS[decision].label } };
}

/**
 * Link mở thẳng hồ sơ khách trên Trung tâm Điều khiển Web (admin.html#c=C001&s=1).
 */
function buildAdminDeepLink_(clientId, stage) {
  var base = getClientAppBaseUrl_();
  if (!base) return '';
  var root = String(base).replace(/#.*$/, '').replace(/[^\/]*$/, '');
  return root + 'admin.html#c=' + encodeURIComponent(clientId) + (stage ? ('&s=' + stage) : '');
}

function sendSubmitNotificationEmail_(client, stage, round) {
  var bundle = getStaticBundle_();
  var shouldNotify = bundle.config.notify_email_on_submit === undefined
    ? true
    : toBool_(bundle.config.notify_email_on_submit);
  if (!shouldNotify) return false;
  if (typeof MailApp === 'undefined' || typeof MailApp.sendEmail !== 'function') return false;

  var ownerEmail = '';
  try {
    ownerEmail = Session.getEffectiveUser().getEmail();
  } catch (e) {}
  if (!ownerEmail) return false;

  var ssUrl = '';
  try {
    ssUrl = getActiveSpreadsheet_().getUrl();
  } catch (e) {}

  var cleanText = buildCleanAnswersText_(client.client_id, stage, round, { anonymize: false });
  var adminUrl = buildAdminDeepLink_(client.client_id, stage);
  var what = isOnlineClient_(client) && stage === ONLINE_STAGE ? 'bài phỏng vấn online' : 'Phần ' + stage;
  var subject = '[THCN] Khách ' + client.name + ' (' + client.client_id + ') đã gửi ' + what;
  var body = [
    'Khách hàng ' + client.name + ' (' + client.client_id + ' – ' + (client.field || 'Chưa rõ') + ') vừa gửi ' + what + '.',
    adminUrl ? ('Mở thẳng hồ sơ khách trên Trung tâm Điều khiển: ' + adminUrl) : '',
    ssUrl ? ('Mở Google Sheet: ' + ssUrl) : '',
    '',
    '============================================================',
    cleanText
  ].join('\n');

  MailApp.sendEmail(ownerEmail, subject, body);
  return true;
}
