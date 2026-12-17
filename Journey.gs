/**
 * Journey.gs — v5 "COS Tự lái": máy trạng thái hành trình khách, Gate, việc cần làm (màn Hôm nay),
 * Evidence/Artifacts và lệnh nâng cấp dữ liệu v4 → v5. (Phase 0 + 1: trọng tâm Stage 3)
 *
 * Substate Stage 3:
 *   S3-PREWORK        Khách làm phần Chuẩn bị (cổng: phiên 1)
 *   S3-BRIEF          AI đang soạn Pre-call Brief
 *   S3-SESSION1       Sẵn sàng / đang Buổi 1 (cổng: phiên 2 mở để khách trả lời trước)
 *   S3-SESSION2       Sẵn sàng / đang Buổi 2 (cổng: phiên 3)
 *   S3-ANALYSIS       AI đang chạy chẩn đoán nhiều bước
 *   S3-REPORT-READY   Báo cáo xong, chờ G2
 *   S3-REPORT-SENT    G2 PASS, khách đã nhận báo cáo, chờ khách chọn hướng
 *   S3-HOLD           G2 HOLD – bổ sung dữ liệu rồi chạy lại
 *   S3-AI-ERROR       AI lỗi
 *   S3-WRITE          AI đang tạm ngừng: chờ chuyên gia tự viết báo cáo
 *   S4-RECEIVED       Khách chọn đi tiếp (Proceed) → Stage 4 (Phase 3)
 *   S3-SELF / S3-DEFER / S3-DECLINED   Các lựa chọn khác của khách
 *   LEGACY            Khách v4 cũ (bộ 39 câu) – vẫn chạy được AI chẩn đoán
 */

var JOURNEY_SUBSTATES = {
  'S3-PREWORK': { stage: 3, label: 'Khách đang làm phần Chuẩn bị', waiting: 'client' },
  'S3-BRIEF': { stage: 3, label: 'AI đang soạn Pre-call Brief', waiting: 'ai' },
  'S3-SESSION1': { stage: 3, label: 'Buổi 1 – Con người & năng lực', waiting: 'consultant' },
  'S3-SESSION2': { stage: 3, label: 'Buổi 2 – Khách hàng, định vị & kinh doanh', waiting: 'consultant' },
  'S3-ANALYSIS': { stage: 3, label: 'AI đang chẩn đoán nhiều bước', waiting: 'ai' },
  'S3-REPORT-READY': { stage: 3, label: 'Báo cáo chẩn đoán chờ duyệt (G2)', waiting: 'consultant' },
  'S3-REPORT-SENT': { stage: 3, label: 'Khách đã nhận báo cáo – chờ khách chọn hướng', waiting: 'client' },
  'S3-HOLD': { stage: 3, label: 'G2 tạm dừng – cần bổ sung dữ liệu', waiting: 'consultant' },
  'S3-AI-ERROR': { stage: 3, label: 'AI gặp lỗi', waiting: 'consultant' },
  'S3-WRITE': { stage: 3, label: 'Chờ anh chị viết báo cáo', waiting: 'consultant' },
  'S4-RECEIVED': { stage: 4, label: 'Khách đi tiếp – Thiết kế giải pháp (Stage 4)', waiting: 'consultant' },
  'S3-SELF': { stage: 9, label: 'Khách tự triển khai – chăm sóc sau', waiting: 'none' },
  'S3-DEFER': { stage: 3, label: 'Khách hoãn – hẹn nhắc lại', waiting: 'none' },
  'S3-DECLINED': { stage: 9, label: 'Khách từ chối – đóng hồ sơ', waiting: 'none' },
  'LEGACY': { stage: 3, label: 'Hồ sơ v4 – có thể chạy AI chẩn đoán', waiting: 'consultant' }
};

var COS_STAGE_NAMES = {
  1: 'Tiếp nhận', 2: 'Thẩm định', 3: 'Chẩn đoán', 4: 'Thiết kế giải pháp', 5: 'Đề xuất & Hợp đồng',
  6: 'Onboarding', 7: 'Triển khai', 8: 'Đánh giá & đóng', 9: 'Chăm sóc sau'
};

var CLIENT_DECISIONS = {
  PROCEED: { label: 'Đi tiếp cùng chuyên gia', substate: 'S4-RECEIVED' },
  SELF: { label: 'Tự triển khai', substate: 'S3-SELF' },
  DEFER: { label: 'Để sau', substate: 'S3-DEFER' },
  DECLINE: { label: 'Không tiếp tục', substate: 'S3-DECLINED' }
};

var MODULE_D_STATUSES = {
  unreviewed: 'Chưa xem xét',
  signal: 'Có tín hiệu',
  recommended: 'Đề xuất kích hoạt',
  active: 'Đã kích hoạt',
  not_needed: 'Không cần kích hoạt'
};

// ==================== ID ====================
function yymm_() {
  var d = new Date(Date.now() + VN_UTC_OFFSET_HOURS * 3600 * 1000);
  var y = String(d.getUTCFullYear()).slice(2);
  var m = d.getUTCMonth() + 1;
  return y + (m < 10 ? '0' : '') + m;
}

/** ID tăng dần dạng PREFIX-YYMM-NNNN dựa trên cột idCol của tab. */
function nextSeqId_(tabName, idCol, prefix, width) {
  var base = prefix + '-' + yymm_() + '-';
  var max = idFloor_(base);
  readTabAsObjects_(tabName).forEach(function (r) {
    var id = String(r[idCol] || '');
    if (id.indexOf(base) === 0) {
      var n = parseInt(id.slice(base.length), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  });
  var s = String(max + 1);
  while (s.length < (width || 4)) s = '0' + s;
  return base + s;
}

/** Phần ngẫu nhiên 6 ký tự: hai việc tạo trong cùng một phần nghìn giây trùng mã thì việc sau (ví dụ email báo cáo) sẽ không bao giờ chạy. */
function shortUid_(prefix) {
  return prefix + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 2176782336).toString(36).toUpperCase();
}

// ==================== CONFIG / POLICY ====================
function getConfigValue_(key, fallback) {
  var bundle = getStaticBundle_();
  var v = bundle.config[key];
  return (v === undefined || v === null || v === '') ? fallback : v;
}

/**
 * Công tắc tạm ngừng AI (Config ai_paused). Thiếu dòng cấu hình = đang tạm ngừng.
 * Khi tạm ngừng: không gọi Claude, không tự quyết Gate; mọi bước chuyển sang chuyên gia duyệt và thao tác.
 */
function isAiPaused_() {
  return String(getConfigValue_('ai_paused', 'TRUE')).trim().toUpperCase() !== 'FALSE'; // chỉ FALSE ghi rõ mới bật AI
}

/**
 * Khách đang dở ở bước của AI được xem như đang chờ chuyên gia. Chỉ đổi lúc đọc, không ghi đè Sheet,
 * nên bật lại AI là trạng thái gốc còn nguyên.
 */
var AI_SUBSTATE_TO_HUMAN = { 'S3-BRIEF': 'S3-SESSION1', 'S3-ANALYSIS': 'S3-WRITE', 'S3-AI-ERROR': 'S3-WRITE' };

function getGatePolicy_(gate) {
  var rows = readTabAsObjects_(TABS.GATE_POLICY);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].gate || '').trim().toUpperCase() === gate) {
      return {
        gate: gate,
        title: String(rows[i].title || gate),
        mode: String(rows[i].mode || 'ONE_TAP').trim().toUpperCase(),
        auto_if: String(rows[i].auto_if || '').trim(),
        notify: toBool_(rows[i].notify),
        undo_hours: parseFloat(rows[i].undo_hours) || 0
      };
    }
  }
  return { gate: gate, title: gate, mode: 'ONE_TAP', auto_if: '', notify: true, undo_hours: 24 };
}

// ==================== JOURNEY ====================
function readJourneyMap_() {
  var map = {};
  var paused = isAiPaused_();
  readTabAsObjects_(TABS.JOURNEY).forEach(function (r) {
    var cid = String(r.client_id || '').trim();
    if (!cid) return;
    var sub = String(r.substate || '').trim();
    map[cid] = {
      client_id: cid,
      cos_stage: parseInt(r.cos_stage, 10) || 3,
      substate: (paused && AI_SUBSTATE_TO_HUMAN[sub]) || sub,
      autopilot: toBool_(r.autopilot),
      client_decision: String(r.client_decision || '').trim(),
      due_at: String(r.due_at || '').trim(),
      updated_at: String(r.updated_at || '').trim(),
      note: String(r.note || ''),
      module_d_status: String(r.module_d_status || 'unreviewed').trim() || 'unreviewed',
      module_d_rationale: String(r.module_d_rationale || '').trim()
    };
  });
  return map;
}

function getJourney_(clientId) {
  return readJourneyMap_()[clientId] || null;
}

function setJourney_(clientId, patch) {
  var rec = { client_id: clientId, updated_at: nowIso_() };
  Object.keys(patch || {}).forEach(function (k) { rec[k] = patch[k]; });
  if (rec.substate && JOURNEY_SUBSTATES[rec.substate] && rec.cos_stage === undefined) {
    rec.cos_stage = JOURNEY_SUBSTATES[rec.substate].stage;
  }
  upsertRowByHeader_(TABS.JOURNEY, rec, function (row) {
    return String(row.client_id || '').trim() === clientId;
  });
  if (patch && patch.substate) {
    logEvent_('INFO', 'JOURNEY', clientId, rec.cos_stage || '', patch.substate);
  }
  return getJourney_(clientId);
}

function isV32Client_(client) {
  return Boolean(client && String(client.template || 'v32').trim().indexOf('v32') === 0);
}

function isModuleDActive_(clientId) {
  var j = getJourney_(clientId);
  return Boolean(j && j.module_d_status === 'active');
}

function setModuleD_(clientId, status, rationale) {
  var st = String(status || '').trim();
  if (!MODULE_D_STATUSES[st]) throw new Error('Trạng thái Module D không hợp lệ: ' + st);
  var client = findClientById_(clientId);
  if (!client) throw new Error('Không tìm thấy khách ' + clientId);
  ensureColumn_(TABS.JOURNEY, 'module_d_status');
  ensureColumn_(TABS.JOURNEY, 'module_d_rationale');
  var existing = getJourney_(clientId);
  var patch = { module_d_status: st };
  if (!existing) {
    patch.cos_stage = 3;
    patch.substate = isV32Client_(client) ? 'S3-PREWORK' : 'LEGACY';
    patch.autopilot = false;
  }
  if (rationale !== undefined) {
    patch.module_d_rationale = String(rationale || '').trim().slice(0, 2000);
  }
  var updated = setJourney_(clientId, patch);
  logEvent_('INFO', 'MODULE_D_STATUS', clientId, '3', st + (rationale ? (': ' + String(rationale).slice(0, 120)) : ''));
  return updated;
}

/** Thêm đủ các phần gốc của bài online vào danh sách phần. */
function mergeStages_(list) {
  return ONLINE_MERGED_STAGES.concat(list.filter(function (s) { return ONLINE_MERGED_STAGES.indexOf(s) === -1; })).sort(function (a, b) { return a - b; });
}

/** Mở/khóa phiên trên cổng khách (stages_open / stages_locked trong tab Clients). */
function setPortalStages_(client, openList, lockedList) {
  upsertRowByHeader_(TABS.CLIENTS, {
    client_id: client.client_id,
    stages_open: openList.join('|'),
    stages_locked: lockedList.join('|')
  }, function (row) { return String(row.client_id || '').trim() === client.client_id; });
}

/**
 * Trung tâm điều phối sự kiện → chuyển trạng thái + tạo việc cho động cơ.
 * Sự kiện: CLIENT_CREATED, PORTAL_SUBMITTED{stage}, SESSION1_DONE, SESSION2_DONE, RUN_DIAGNOSIS,
 *          AI_RUN_DONE{pipeline, run_id}, AI_RUN_FAILED{pipeline, error}, GATE_DECIDED{gate, decision},
 *          GATE_UNDONE{gate}, CLIENT_DECISION{decision}
 */
function journeyOnEvent_(clientId, event, data) {
  data = data || {};
  var client = findClientById_(clientId);
  if (!client) return null;
  var j = getJourney_(clientId) || { substate: isV32Client_(client) ? 'S3-PREWORK' : 'LEGACY', autopilot: false };
  var sub = j.substate;
  var v32 = isV32Client_(client);
  var P = V32_PORTAL_STAGE;

  switch (event) {
    case 'CLIENT_CREATED':
      setJourney_(clientId, { substate: v32 ? 'S3-PREWORK' : 'LEGACY', cos_stage: 3, autopilot: false });
      if (v32) {
        var hrs = parseFloat(getConfigValue_('prework_reminder_hours', '48')) || 48;
        enqueueJob_(clientId, 'reminder_prework', {}, hrs * 3600);
      }
      return getJourney_(clientId);

    case 'PORTAL_SUBMITTED':
      // Khách online gửi một lần cả Phần 1 và Phần 2: tới lượt chuyên gia đọc bài
      if (isOnlineClient_(client)) {
        return parseInt(data.stage, 10) === P.DISCOVERY && ['S3-PREWORK', 'S3-BRIEF', 'S3-SESSION1'].indexOf(sub) !== -1
          ? setJourney_(clientId, { substate: 'S3-SESSION2' }) : j;
      }
      if (v32 && parseInt(data.stage, 10) === P.PREWORK && sub === 'S3-PREWORK') {
        // Khoá Pre-work chờ chuyên gia duyệt; TUYỆT ĐỐI KHÔNG tự mở phần Khám phá & Chẩn đoán (Stage 2)
        setPortalStages_(client, [P.PREWORK], [P.PREWORK]);
        if (!isAiPaused_() && toBool_(getConfigValue_('ai_auto_run_brief', 'TRUE'))) {
          startAiRun_(clientId, 'S3_BRIEF', 'system');
          return setJourney_(clientId, { substate: 'S3-BRIEF' });
        }
        return setJourney_(clientId, { substate: 'S3-SESSION1' });
      }
      return j;

    case 'SESSION1_DONE':
      if (v32 && !isOnlineClient_(client)) setPortalStages_(client, [P.PREWORK, P.DISCOVERY], [P.PREWORK]);
      return setJourney_(clientId, { substate: 'S3-SESSION2' });

    case 'SESSION2_DONE':
    case 'RUN_DIAGNOSIS':
      if (isOnlineClient_(client)) {
        // Bài online gồm Phần 1 tới 3: chốt một lần là khóa cả ba, phần mở sau giữ nguyên
        setPortalStages_(client, mergeStages_(client.stages_open), mergeStages_(client.stages_locked));
      } else if (v32) {
        // Phần 2 hỏi trong buổi gặp thì chưa từng hiện trên link: chốt xong vẫn để ẩn
        var shown = client.stages_open.indexOf(P.DISCOVERY) !== -1;
        setPortalStages_(client, shown ? [P.PREWORK, P.DISCOVERY] : [P.PREWORK], [P.PREWORK, P.DISCOVERY]);
      }
      if (isAiPaused_()) return setJourney_(clientId, { substate: 'S3-WRITE', note: '' });
      startAiRun_(clientId, 'S3_DIAGNOSIS', data.by || 'consultant');
      return setJourney_(clientId, { substate: 'S3-ANALYSIS' });

    case 'AI_RUN_DONE':
      if (data.pipeline === 'S3_BRIEF') {
        return (sub === 'S3-BRIEF') ? setJourney_(clientId, { substate: 'S3-SESSION1' }) : j;
      }
      if (data.pipeline === 'S3_DIAGNOSIS') {
        setJourney_(clientId, { substate: 'S3-REPORT-READY' });
        notifyConsultant_(client, 'Báo cáo chẩn đoán đã sẵn sàng để duyệt',
          'AI đã chạy xong chẩn đoán cho ' + client.name + '. Mở Trung tâm → Hôm nay để đọc và duyệt (G2).');
        maybeAutoGate_(clientId, 'G2', { qa_pass: !!data.qa_pass, run_id: data.run_id });
        return getJourney_(clientId);
      }
      return j;

    case 'AI_RUN_FAILED':
      if (data.pipeline === 'S3_BRIEF') return setJourney_(clientId, { substate: 'S3-SESSION1', note: 'Brief lỗi: ' + (data.error || '') });
      return setJourney_(clientId, { substate: 'S3-AI-ERROR', note: String(data.error || '').slice(0, 500) });

    case 'GATE_DECIDED':
      if (data.gate === 'G2') {
        if (data.decision === 'HOLD') return setJourney_(clientId, { substate: 'S3-HOLD', note: data.rationale || '' });
        return setJourney_(clientId, { substate: 'S3-REPORT-SENT' });
      }
      return j;

    case 'GATE_UNDONE':
      if (data.gate === 'G2') return setJourney_(clientId, { substate: 'S3-REPORT-READY' });
      return j;

    case 'CLIENT_DECISION':
      var d = CLIENT_DECISIONS[data.decision];
      if (!d) throw new Error('Lựa chọn không hợp lệ.');
      return setJourney_(clientId, { substate: d.substate, client_decision: data.decision });

    default:
      throw new Error('Sự kiện hành trình không hỗ trợ: ' + event);
  }
}

function notifyConsultant_(client, subject, body) {
  try {
    if (!toBool_(getConfigValue_('notify_email_on_ai_done', 'TRUE'))) return;
    var to = '';
    try { to = Session.getEffectiveUser().getEmail(); } catch (e) {}
    if (!to) return;
    var link = buildAdminDeepLink_(client.client_id, 1);
    MailApp.sendEmail(to, '[THCN] ' + subject + ' – ' + client.name, body + (link ? '\n\nMở hồ sơ: ' + link : ''));
  } catch (e) {
    logEvent_('WARN', 'NOTIFY_FAILED', client.client_id, '', e && e.message ? e.message : String(e));
  }
}

// ==================== GATES ====================
function readGates_(clientId) {
  return readTabAsObjects_(TABS.GATES).filter(function (g) {
    return !clientId || String(g.client_id || '').trim() === clientId;
  }).map(function (g) {
    return {
      gate_id: String(g.gate_id || ''), client_id: String(g.client_id || ''), gate: String(g.gate || ''),
      decision: String(g.decision || ''), mode: String(g.mode || ''), decided_by: String(g.decided_by || ''),
      rationale: String(g.rationale || ''), evidence_ids: String(g.evidence_ids || ''),
      artifact_id: String(g.artifact_id || ''), decided_at: String(g.decided_at || ''),
      undo_until: String(g.undo_until || ''), status: String(g.status || 'active')
    };
  });
}

/**
 * Ghi quyết định Gate và thực thi hệ quả.
 * input: { client_id, gate, decision: PASS|CONDITIONAL|HOLD, rationale, decided_by, mode }
 */
function decideGate_(input) {
  var clientId = String(input.client_id || '').trim();
  var gate = String(input.gate || '').trim().toUpperCase();
  var decision = String(input.decision || '').trim().toUpperCase();
  if (['PASS', 'CONDITIONAL', 'HOLD'].indexOf(decision) === -1) throw new Error('Quyết định Gate không hợp lệ.');
  var client = findClientById_(clientId);
  if (!client) throw new Error('Không tìm thấy khách ' + clientId);
  var policy = getGatePolicy_(gate);
  var now = new Date();
  var undoUntil = policy.undo_hours > 0 ? new Date(now.getTime() + policy.undo_hours * 3600 * 1000).toISOString() : '';
  var artifactId = '';

  if (gate === 'G2') {
    var report = getLatestArtifact_(clientId, 'report');
    if (!report && decision !== 'HOLD') throw new Error('Chưa có báo cáo chẩn đoán để duyệt.');
    if (report) {
      artifactId = report.artifact_id;
      if (decision !== 'HOLD') {
        updateArtifact_(report.artifact_id, { status: 'sent', sent_at: now.toISOString() });
      }
    }
  }

  var gateId = shortUid_('GT');
  appendRowByHeader_(TABS.GATES, {
    gate_id: gateId, client_id: clientId, gate: gate, decision: decision,
    mode: input.mode || 'ONE_TAP', decided_by: input.decided_by || 'consultant',
    rationale: String(input.rationale || '').slice(0, 4000), evidence_ids: input.evidence_ids || '',
    artifact_id: artifactId, decided_at: now.toISOString(), undo_until: undoUntil, status: 'active'
  });
  logEvent_('INFO', 'GATE_' + gate, clientId, '', decision + ' by ' + (input.decided_by || 'consultant'));
  journeyOnEvent_(clientId, 'GATE_DECIDED', { gate: gate, decision: decision, rationale: input.rationale });

  if (gate === 'G2' && decision !== 'HOLD') {
    // Bản Google Docs + PDF cho chuyên gia (chạy nền, không chặn màn hình)
    if (artifactId && toBool_(getConfigValue_('auto_export_doc', 'TRUE'))) {
      enqueueJob_(clientId, 'export_doc', { artifact_id: artifactId }, 0);
    }
    // Email cho khách chạy qua hàng đợi (đợi hết thời gian hoàn tác nếu có)
    enqueueJob_(clientId, 'send_report_email', { gate_id: gateId }, policy.undo_hours > 0 ? Math.min(policy.undo_hours, 1) * 3600 : 0);
  }
  return { gate_id: gateId, decision: decision, undo_until: undoUntil };
}

function undoGate_(input) {
  var gateId = String(input.gate_id || '').trim();
  var g = readGates_('').filter(function (x) { return x.gate_id === gateId; })[0];
  if (!g) throw new Error('Không tìm thấy quyết định Gate.');
  if (g.status !== 'active') throw new Error('Quyết định này đã được hoàn tác.');
  if (!g.undo_until || Date.parse(g.undo_until) < Date.now()) throw new Error('Đã quá thời hạn hoàn tác.');
  upsertRowByHeader_(TABS.GATES, { gate_id: gateId, status: 'undone' }, function (row) {
    return String(row.gate_id || '') === gateId;
  });
  if (g.artifact_id && g.gate === 'G2') updateArtifact_(g.artifact_id, { status: 'draft', sent_at: '' });
  cancelJobs_(g.client_id, 'send_report_email');
  journeyOnEvent_(g.client_id, 'GATE_UNDONE', { gate: g.gate });
  logEvent_('INFO', 'GATE_UNDO', g.client_id, '', g.gate);
  return { ok: true };
}

/** Gate AUTO: nếu chính sách cho phép và điều kiện đạt → AI quyết luôn; không thì để 1 chạm. */
function maybeAutoGate_(clientId, gate, facts) {
  if (isAiPaused_()) return false;
  var policy = getGatePolicy_(gate);
  var j = getJourney_(clientId);
  var autopilot = j && j.autopilot;
  if (policy.mode !== 'AUTO' && !autopilot) return false;
  var cond = policy.auto_if;
  var ok = true;
  if (cond === 'qa_pass') ok = !!(facts && facts.qa_pass);
  if (!ok) {
    logEvent_('INFO', 'GATE_AUTO_SKIPPED', clientId, '', gate + ': điều kiện ' + cond + ' chưa đạt');
    return false;
  }
  decideGate_({
    client_id: clientId, gate: gate, decision: 'PASS', mode: 'AUTO', decided_by: 'AI',
    rationale: 'Tự động theo GatePolicy (' + (cond || 'không điều kiện') + ')' + (autopilot ? ' · Tự lái hoàn toàn' : '')
  });
  return true;
}

// ==================== EVIDENCE ====================
function normalizeDescriptor_(val) {
  var v = String(val || '').trim().toUpperCase();
  return (typeof V5_MODULE_D_DESCRIPTORS !== 'undefined' && V5_MODULE_D_DESCRIPTORS.indexOf(v) !== -1) ? v : '';
}

function readEvidence_(clientId) {
  return readTabAsObjects_(TABS.EVIDENCE).filter(function (e) {
    return String(e.client_id || '').trim() === clientId && String(e.status || 'active') !== 'rejected';
  }).map(function (e) {
    return {
      evidence_id: String(e.evidence_id || ''), claim: String(e.claim || ''), code: String(e.code || ''),
      descriptor: normalizeDescriptor_(e.descriptor),
      source: String(e.source || ''), source_ref: String(e.source_ref || ''), confidence: String(e.confidence || ''),
      missing: String(e.missing || ''), next_action: String(e.next_action || ''), origin: String(e.origin || ''),
      run_id: String(e.run_id || ''), status: String(e.status || 'active'), captured_at: String(e.captured_at || '')
    };
  });
}

/** Thay toàn bộ evidence do AI tạo cho khách bằng bộ mới (giữ evidence do người nhập). Trả về danh sách đã ghi. */
function replaceAiEvidence_(clientId, runId, items) {
  ensureColumn_(TABS.EVIDENCE, 'descriptor');
  var sheet = getActiveSpreadsheet_().getSheetByName(TABS.EVIDENCE);
  var existing = readTabAsObjects_(TABS.EVIDENCE);
  // Đánh dấu bản AI cũ là 'superseded' (không xóa dòng để giữ lịch sử)
  existing.forEach(function (e) {
    if (String(e.client_id || '').trim() === clientId && String(e.origin || '') === 'ai' && String(e.status || 'active') === 'active') {
      upsertRowByHeader_(TABS.EVIDENCE, { evidence_id: e.evidence_id, client_id: clientId, status: 'superseded' }, function (row) {
        return String(row.evidence_id || '') === String(e.evidence_id) && String(row.client_id || '').trim() === clientId;
      });
    }
  });
  var maxN = 0;
  existing.forEach(function (e) {
    if (String(e.client_id || '').trim() !== clientId) return;
    var n = parseInt(String(e.evidence_id || '').replace(/^E-/, ''), 10);
    if (!isNaN(n) && n > maxN) maxN = n;
  });
  var now = nowIso_();
  var out = [];
  (items || []).forEach(function (it) {
    maxN++;
    var id = 'E-' + (maxN < 10 ? '00' : maxN < 100 ? '0' : '') + maxN;
    var rec = {
      evidence_id: id, client_id: clientId, claim: String(it.claim || ''), code: String(it.code || 'U'),
      descriptor: normalizeDescriptor_(it.descriptor),
      source: String(it.source || ''), source_ref: String(it.source_ref || ''), confidence: String(it.confidence || ''),
      missing: String(it.missing || ''), next_action: String(it.next_action || ''), origin: 'ai',
      run_id: runId, status: 'active', captured_at: now
    };
    appendRowByHeader_(TABS.EVIDENCE, rec);
    out.push(rec);
  });
  void sheet;
  return out;
}

function saveEvidence_(input) {
  var clientId = String(input.client_id || '').trim();
  if (!clientId) throw new Error('Thiếu mã khách.');
  ensureColumn_(TABS.EVIDENCE, 'descriptor');
  var id = String(input.evidence_id || '').trim();
  if (!id) {
    var maxN = 0;
    readTabAsObjects_(TABS.EVIDENCE).forEach(function (e) {
      if (String(e.client_id || '').trim() !== clientId) return;
      var n = parseInt(String(e.evidence_id || '').replace(/^E-/, ''), 10);
      if (!isNaN(n) && n > maxN) maxN = n;
    });
    maxN++;
    id = 'E-' + (maxN < 10 ? '00' : maxN < 100 ? '0' : '') + maxN;
  }
  var rec = { evidence_id: id, client_id: clientId };
  ['claim', 'code', 'source', 'source_ref', 'confidence', 'missing', 'next_action', 'status'].forEach(function (k) {
    if (input[k] !== undefined) rec[k] = String(input[k]);
  });
  if (input.descriptor !== undefined) rec.descriptor = normalizeDescriptor_(input.descriptor);
  if (!input.evidence_id) { rec.origin = 'human'; rec.captured_at = nowIso_(); rec.status = rec.status || 'active'; }
  upsertRowByHeader_(TABS.EVIDENCE, rec, function (row) {
    return String(row.evidence_id || '') === id && String(row.client_id || '').trim() === clientId;
  });
  return rec;
}

// ==================== ARTIFACTS ====================
function readArtifacts_(clientId) {
  return readTabAsObjects_(TABS.ARTIFACTS).filter(function (a) {
    return !clientId || String(a.client_id || '').trim() === clientId;
  }).map(function (a) {
    return {
      artifact_id: String(a.artifact_id || ''), client_id: String(a.client_id || ''), type: String(a.type || ''),
      title: String(a.title || ''), version: parseInt(a.version, 10) || 1, status: String(a.status || 'draft'),
      content: loadLargeText_(String(a.content || '')), data_json: loadLargeText_(String(a.data_json || '')),
      run_id: String(a.run_id || ''), created_at: String(a.created_at || ''), updated_at: String(a.updated_at || ''),
      sent_at: String(a.sent_at || ''), doc_url: String(a.doc_url || ''), pdf_url: String(a.pdf_url || ''),
      pdf_file_id: String(a.pdf_file_id || '')
    };
  });
}

function getLatestArtifact_(clientId, type) {
  var list = readArtifacts_(clientId).filter(function (a) { return a.type === type && a.status !== 'superseded'; });
  list.sort(function (a, b) { return b.version - a.version; });
  return list[0] || null;
}

function createArtifact_(clientId, type, title, content, dataObj, runId) {
  var prev = readArtifacts_(clientId).filter(function (a) { return a.type === type; });
  var version = 1;
  prev.forEach(function (a) {
    if (a.version >= version) version = a.version + 1;
    if (a.status === 'draft') updateArtifact_(a.artifact_id, { status: 'superseded' });
  });
  var id = shortUid_('AR');
  var now = nowIso_();
  appendRowByHeader_(TABS.ARTIFACTS, {
    artifact_id: id, client_id: clientId, type: type, title: title, version: version, status: 'draft',
    content: storeLargeText_(content, id + '_content.md'),
    data_json: storeLargeText_(dataObj ? JSON.stringify(dataObj) : '', id + '_data.json'),
    run_id: runId || '', created_at: now, updated_at: now, sent_at: ''
  });
  return id;
}

function updateArtifact_(artifactId, patch) {
  var rec = { artifact_id: artifactId, updated_at: nowIso_() };
  Object.keys(patch).forEach(function (k) {
    rec[k] = (k === 'content' || k === 'data_json') ? storeLargeText_(patch[k], artifactId + '_' + k) : patch[k];
  });
  upsertRowByHeader_(TABS.ARTIFACTS, rec, function (row) { return String(row.artifact_id || '') === artifactId; });
}

// ==================== XUẤT GOOGLE DOCS + PDF ====================
/**
 * Dựng Google Doc từ nội dung markdown của artifact (tiêu đề, danh sách, bảng, chữ đậm), lưu vào thư mục
 * THCN_AI_Data, xuất thêm bản PDF. Ghi doc_url / pdf_url / pdf_file_id vào tab Artifacts.
 * File chỉ chủ Sheet thấy (không tự chia sẻ). Gọi lại sẽ tạo bản mới, đánh dấu bản cũ vào thùng rác.
 */
function exportArtifactToDoc_(artifactId) {
  var art = readArtifacts_('').filter(function (a) { return a.artifact_id === artifactId; })[0];
  if (!art) throw new Error('Không tìm thấy tài liệu ' + artifactId);
  if (!art.content) throw new Error('Tài liệu chưa có nội dung để xuất.');
  var client = findClientById_(art.client_id);
  var name = (art.title || 'Báo cáo') + ' – ' + (client ? client.name : art.client_id) + ' (v' + art.version + ')';
  var folder = getOrCreateAiFolder_();

  var doc = DocumentApp.create(name);
  renderMarkdownToDocBody_(doc.getBody(), art.content);
  doc.saveAndClose();
  var docFile = DriveApp.getFileById(doc.getId());
  try { docFile.moveTo(folder); } catch (e) {}

  var pdfBlob = docFile.getAs('application/pdf');
  pdfBlob.setName(name + '.pdf');
  var pdfFile = folder.createFile(pdfBlob);

  // Bản xuất cũ của cùng tài liệu → thùng rác (khôi phục được trong 30 ngày)
  [art.doc_url ? docIdFromUrl_(art.doc_url) : '', art.pdf_file_id].forEach(function (oldId) {
    if (!oldId) return;
    try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e) {}
  });

  var out = { doc_url: doc.getUrl(), pdf_url: pdfFile.getUrl(), pdf_file_id: pdfFile.getId() };
  updateArtifact_(art.artifact_id, out);
  logEvent_('INFO', 'ARTIFACT_EXPORTED', art.client_id, '', art.type + ' v' + art.version);
  return out;
}

function docIdFromUrl_(url) {
  var m = String(url || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

/** Markdown tối giản → thân Google Doc. Hỗ trợ #/##/###, - * 1., bảng |…|, > trích dẫn, **đậm**. */
function renderMarkdownToDocBody_(body, md) {
  var H = DocumentApp.ParagraphHeading;
  var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  var tableRows = [];
  var first = true;

  function put(par) {
    // Thân Doc mới luôn có sẵn 1 đoạn rỗng: dùng nó cho dòng đầu để không thừa dòng trống
    if (first) {
      first = false;
      try {
        var p0 = body.getChild(0);
        if (p0 && p0.asText && p0.asText().getText() === '' && body.getNumChildren() > 1) p0.removeFromParent();
      } catch (e) {}
    }
    return par;
  }
  function inline(el, raw) {
    var plain = '';
    var spans = [];
    var re = /\*\*([^*]+)\*\*/g;
    var last = 0, m;
    while ((m = re.exec(raw)) !== null) {
      plain += raw.slice(last, m.index);
      spans.push([plain.length, plain.length + m[1].length - 1]);
      plain += m[1];
      last = m.index + m[0].length;
    }
    plain += raw.slice(last);
    plain = plain.replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1$2').replace(/`([^`]+)`/g, '$1');
    el.setText(plain);
    if (spans.length) {
      var t = el.editAsText();
      spans.forEach(function (sp) { if (sp[1] >= sp[0] && sp[1] < plain.length) t.setBold(sp[0], sp[1], true); });
    }
    return el;
  }
  function flushTable() {
    if (!tableRows.length) return;
    var cells = tableRows.map(function (r) { return r.map(function (c) { return c.replace(/\*\*/g, ''); }); });
    var width = cells.reduce(function (w, r) { return Math.max(w, r.length); }, 0);
    cells = cells.map(function (r) { while (r.length < width) r.push(''); return r; });
    var table = put(body.appendTable(cells));
    try {
      for (var c = 0; c < width; c++) table.getRow(0).getCell(c).editAsText().setBold(true);
    } catch (e) {}
    tableRows = [];
  }

  lines.forEach(function (line) {
    var t = line.trim();
    if (/^\|.*\|$/.test(t)) {
      if (/^\|[\s:|-]+\|$/.test(t)) return; // dòng kẻ |---|---|
      tableRows.push(t.slice(1, -1).split('|').map(function (c) { return c.trim(); }));
      return;
    }
    flushTable();
    if (!t) return;
    var m;
    if ((m = t.match(/^(#{1,3})\s+(.*)$/))) {
      var lvl = m[1].length;
      inline(put(body.appendParagraph('')), m[2]).setHeading(lvl === 1 ? H.HEADING1 : lvl === 2 ? H.HEADING2 : H.HEADING3);
    } else if ((m = t.match(/^[-*+]\s+(.*)$/))) {
      inline(put(body.appendListItem('')), m[1]).setGlyphType(DocumentApp.GlyphType.BULLET);
    } else if ((m = t.match(/^\d+[.)]\s+(.*)$/))) {
      inline(put(body.appendListItem('')), m[1]).setGlyphType(DocumentApp.GlyphType.NUMBER);
    } else if ((m = t.match(/^>\s?(.*)$/))) {
      var q = inline(put(body.appendParagraph('')), m[1]);
      try { q.editAsText().setItalic(true); q.setIndentStart(24); } catch (e) {}
    } else if (/^(-{3,}|\*{3,})$/.test(t)) {
      put(body.appendHorizontalRule ? body.appendHorizontalRule() : body.appendParagraph(''));
    } else {
      inline(put(body.appendParagraph('')), t);
    }
  });
  flushTable();
}

// ==================== VĂN BẢN DÀI (> giới hạn 50.000 ký tự/ô của Google Sheets) ====================
var CELL_SAFE_LIMIT = 45000;

function storeLargeText_(text, fileName) {
  var s = String(text || '');
  if (s.length <= CELL_SAFE_LIMIT) return s;
  var folder = getOrCreateAiFolder_();
  var file = folder.createFile(fileName, s, 'text/plain');
  return 'drive:' + file.getId();
}

function loadLargeText_(cellValue) {
  var s = String(cellValue || '');
  if (s.indexOf('drive:') !== 0) return s;
  try {
    return DriveApp.getFileById(s.slice(6)).getBlob().getDataAsString();
  } catch (e) {
    return '';
  }
}

function getOrCreateAiFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('THCN_AI_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  var folder = DriveApp.createFolder('THCN_AI_Data');
  props.setProperty('THCN_AI_FOLDER_ID', folder.getId());
  return folder;
}

// ==================== VIỆC CẦN LÀM (MÀN HÔM NAY) ====================
/**
 * Tính danh sách việc cho chuyên gia từ Journey + AiRuns + Jobs (không cần tab riêng).
 * Mỗi việc: { client_id, name, kind, priority, title, sub, action, tone }
 */
function buildTodayTasks_(clients, journeyMap, runs, jobs) {
  var tasks = [];
  var running = [];
  var nowMs = Date.now();
  var paused = isAiPaused_();
  var reminderHrs = parseFloat(getConfigValue_('prework_reminder_hours', '48')) || 48;
  var runsByClient = {};
  (runs || []).forEach(function (r) {
    if (!runsByClient[r.client_id]) runsByClient[r.client_id] = [];
    runsByClient[r.client_id].push(r);
  });

  clients.forEach(function (c) {
    if (c.status === 'closed') return;
    var j = journeyMap[c.client_id];
    if (!j) return;
    var who = (c.salutation ? c.salutation + ' ' : '') + c.name;
    var sub = j.substate;
    function add(priority, title, subTxt, action, tone) {
      tasks.push({ client_id: c.client_id, name: c.name, who: who, priority: priority, title: title, sub: subTxt || '', action: action, tone: tone || 'accent', substate: sub });
    }
    if (sub === 'S3-REPORT-READY') add(1, 'Đọc & duyệt báo cáo chẩn đoán', (paused ? 'Báo cáo đã viết xong. ' : 'AI đã viết xong. ') + 'Duyệt là báo cáo được gửi cho khách.', 'review_report', 'accent');
    else if (sub === 'S3-WRITE') add(1, 'Viết báo cáo chẩn đoán', (isOnlineClient_(c) ? 'Đã chốt bài phỏng vấn online. ' : 'Buổi gặp đã xong. ') + 'Viết báo cáo rồi duyệt gửi khách.', 'open_ai', 'accent');
    else if (sub === 'S3-AI-ERROR') add(0, 'AI gặp lỗi khi chẩn đoán', j.note || 'Bấm để xem lỗi và chạy lại.', 'open_ai', 'red');
    else if (sub === 'S3-HOLD') add(2, paused ? 'Sửa báo cáo đang tạm dừng' : 'Bổ sung dữ liệu rồi chạy lại AI', j.note || 'Báo cáo đang tạm dừng (G2 HOLD).', 'open_ai', 'amber');
    else if (sub === 'S3-SESSION1' && paused) add(1, 'Duyệt Phần 1 và mở Phần 2', 'Đọc câu trả lời Phần 1, duyệt xong thì Phần 2 mở trên link của khách.', 'open_session', 'accent');
    else if (sub === 'S3-SESSION1') add(2, 'Buổi 1 – Brief đã sẵn sàng', 'Mở Copilot để dẫn buổi gặp. Xong buổi bấm "Xong Buổi 1".', 'open_session', 'accent');
    else if (sub === 'S3-SESSION2' && isOnlineClient_(c)) add(2, 'Đọc bài phỏng vấn online', 'Cần hỏi thêm thì nhắn khách, xong chốt bài để viết báo cáo.', 'open_session', 'accent');
    else if (sub === 'S3-SESSION2') add(2, 'Buổi 2 – Khách hàng, định vị & kinh doanh', paused ? 'Xong buổi bấm "Xong buổi gặp" để chuyển sang viết báo cáo.' : 'Xong buổi bấm "Xong Buổi 2" để AI chẩn đoán.', 'open_session', 'accent');
    else if (sub === 'S3-REPORT-SENT') add(3, 'Ghi lựa chọn của khách sau báo cáo', 'Khách có thể tự chọn trên link; hoặc anh chị ghi thay.', 'open_ai', 'accent');
    else if (sub === 'S4-RECEIVED') add(3, 'Khách đi tiếp – chuẩn bị thiết kế giải pháp', 'Khách đã xác nhận đi tiếp – chuẩn bị thiết kế giải pháp & chọn module (Stage 4).', 'open_ai', 'green');
    else if (sub === 'LEGACY') {
      var hasRun = (runsByClient[c.client_id] || []).some(function (r) { return r.pipeline === 'S3_DIAGNOSIS'; });
      if (!paused && !hasRun && c.status === 'submitted') add(4, 'Hồ sơ cũ đã nộp – có thể chạy AI chẩn đoán', 'Bấm để AI lập báo cáo từ câu trả lời hiện có.', 'open_ai', 'accent');
    } else if (sub === 'S3-PREWORK') {
      var created = Date.parse(c.created_at || '') || nowMs;
      if (nowMs - created > reminderHrs * 3600 * 1000) add(3, isOnlineClient_(c) ? 'Nhắc khách làm bài phỏng vấn' : 'Nhắc khách làm phần Chuẩn bị', 'Đã quá ' + reminderHrs + ' giờ chưa nộp.', 'nudge', 'amber');
    }
    if (sub === 'S3-BRIEF' || sub === 'S3-ANALYSIS') {
      running.push({ client_id: c.client_id, who: who, title: JOURNEY_SUBSTATES[sub].label });
    }
  });

  (jobs || []).forEach(function (job) {
    if (job.status !== 'failed') return;
    var c = clients.filter(function (x) { return x.client_id === job.client_id; })[0];
    tasks.push({
      client_id: job.client_id, name: c ? c.name : job.client_id, who: c ? c.name : job.client_id, priority: 0,
      title: 'Việc tự động bị lỗi: ' + job.type, sub: job.last_error || '', action: 'retry_job', job_id: job.job_id, tone: 'red'
    });
  });

  tasks.sort(function (a, b) { return a.priority - b.priority; });
  return { tasks: tasks, running: running };
}

// ==================== NÂNG CẤP v4 → v5 ====================
/**
 * Chạy an toàn nhiều lần: tạo tab/cột mới (qua setupWorkbook), nạp seed v5, tạo Journey cho khách chưa có.
 * Khách v4 (template cũ) → LEGACY; khách template v32 → S3-PREWORK.
 */
function upgradeToV5_() {
  var setup = setupWorkbook();
  var journeyMap = readJourneyMap_();
  var created = 0;
  readTabAsObjects_(TABS.CLIENTS).map(normalizeClient_).forEach(function (c) {
    if (!c.client_id || journeyMap[c.client_id]) return;
    setJourney_(c.client_id, {
      cos_stage: 3,
      substate: isV32Client_(c) ? 'S3-PREWORK' : 'LEGACY',
      autopilot: false
    });
    created++;
  });
  logEvent_('INFO', 'UPGRADE_V5', '', '', 'journey_created=' + created);
  return { setup: setup, journeyCreated: created };
}
