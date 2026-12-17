/**
 * Intake.gs — v5 Phase 2 "Cửa vào" (COS Stage 1–2, CJ-S1S2-01 V1.1.3)
 *
 *  Form đăng ký công khai (docs/dang-ky.html?src=FB_PAGE)
 *    → Lead L-YYMM-NNNN (gộp trùng theo SĐT/email, luôn lưu nguồn)
 *    → AI chấm 4 tiêu chí × 0–2 (Problem Fit, Significance, Readiness, Feasibility)
 *    → G1 theo GatePolicy: AUTO khi điểm ≥6 hoặc ≤3 và AI tự tin; còn lại chờ chuyên gia 1 chạm
 *    → Qualified: trang của khách hiện mã VietQR phí chẩn đoán + link đặt lịch
 *    → Tiền về (chuyên gia bấm "Đã nhận" hoặc webhook SePay) → tự tạo hồ sơ khách (template v32) + gửi link phần Chuẩn bị
 *
 * Trạng thái lead: NEW · AI_REVIEW · WAIT_DECISION · PENDING_INFO · QUALIFIED · PAY_CLAIMED · NURTURE · DISQUALIFIED · CONVERTED
 */

var LEAD_SOURCES = {
  FB_PROFILE: 'Facebook cá nhân',
  FB_PAGE: 'Facebook Page',
  WEBSITE: 'Website',
  ZALO: 'Zalo',
  REFERRAL: 'Giới thiệu',
  OTHER: 'Nguồn khác'
};

var LEAD_STATUS = {
  NEW: { label: 'Vừa nhận' },
  AI_REVIEW: { label: 'AI đang thẩm định' },
  WAIT_DECISION: { label: 'Chờ anh chị quyết định (G1)' },
  PENDING_INFO: { label: 'Chờ khách bổ sung thông tin' },
  QUALIFIED: { label: 'Đủ điều kiện – chờ thanh toán/đặt lịch' },
  PAY_CLAIMED: { label: 'Khách báo đã chuyển khoản – cần xác nhận' },
  NURTURE: { label: 'Nuôi dưỡng – hẹn đánh giá lại' },
  DISQUALIFIED: { label: 'Không phù hợp' },
  CONVERTED: { label: 'Đã thành khách (Stage 3)' }
};

var LEAD_SERVICES = {
  DIAGNOSTIC: 'Expert Diagnostic – Chẩn đoán chiến lược chuyên gia (90 phút 1:1)',
  ARCHITECTURE: 'Expert System Architecture – Thiết kế hệ thống chuyên gia (6 tuần)',
  PERSONAL: 'Personal Architecture – LIFECRAFT (Private Advisory)',
  UNSURE: 'Tôi muốn được tư vấn để lựa chọn hình thức phù hợp'
};

var LEAD_QUESTIONS = [
  { key: 'q1', label: 'Hiện tại anh chị đang làm công việc, kinh doanh hoặc hoạt động trong lĩnh vực nào?' },
  { key: 'q2', label: 'Anh chị đang mong muốn cải thiện hoặc đạt được điều gì trong công việc và hoạt động kinh doanh?' },
  { key: 'q3', label: 'Trở ngại lớn nhất khiến anh chị chưa đạt được điều đó là gì?' },
  { key: 'q4', label: 'Anh chị đã từng thử những giải pháp nào? Kết quả ra sao?' },
  { key: 'q5', label: 'Nếu tìm được giải pháp phù hợp, anh chị dự kiến khi nào có thể bắt đầu?' },
  { key: 'q6', label: 'Theo anh chị, đâu là những thế mạnh, kinh nghiệm hoặc giá trị khác biệt mà mình đang sở hữu?' },
  { key: 'q7', label: 'Trong 3–5 năm tới, anh chị mong muốn xây dựng hình ảnh và vị thế của mình như thế nào trong lĩnh vực đang hoạt động?' }
];

/** Hình thức phỏng vấn khách chọn trên form; chuyên gia vẫn đổi được khi duyệt. */
var LEAD_FORMATS = { online: 'Online', meet: 'Gặp trực tiếp' };

var LEAD_OPEN = ['NEW', 'AI_REVIEW', 'WAIT_DECISION', 'PENDING_INFO', 'QUALIFIED', 'PAY_CLAIMED', 'NURTURE'];

// ==================== ĐỌC / GHI ====================
function normalizePhone_(raw) {
  var d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.indexOf('+84') === 0) d = '0' + d.slice(3);
  else if (d.indexOf('84') === 0 && d.length >= 11) d = '0' + d.slice(2);
  d = d.replace(/\D/g, '');
  return d.length >= 9 ? d : '';
}

function normalizeEmail_(raw) {
  var e = String(raw || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

function parseJsonSafe_(raw, fallback) {
  try { var v = JSON.parse(String(raw || '')); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; }
}

/** Trạng thái lead chờ xét: AI đang chạy thì AI đọc trước, tạm ngừng thì thẳng tới chuyên gia. */
function leadReviewStatus_() {
  return isAiPaused_() ? 'WAIT_DECISION' : 'AI_REVIEW';
}

function readLeads_() {
  var paused = isAiPaused_();
  return readTabAsObjects_(TABS.LEADS).filter(function (r) { return String(r.lead_id || '').trim(); }).map(function (r) {
    return {
      lead_id: String(r.lead_id || '').trim(), token: String(r.token || '').trim(),
      created_at: String(r.created_at || ''), updated_at: String(r.updated_at || ''),
      name: String(r.name || '').trim(), salutation: String(r.salutation || '').trim(),
      phone: String(r.phone || '').trim(), email: String(r.email || '').trim(), field: String(r.field || '').trim(),
      source: String(r.source || 'OTHER').trim(), source_note: String(r.source_note || ''), service: String(r.service || ''),
      answers: parseJsonSafe_(r.answers_json, {}),
      status: paused && ['', 'NEW', 'AI_REVIEW'].indexOf(String(r.status || '').trim()) !== -1 ? 'WAIT_DECISION' : String(r.status || 'NEW').trim(),
      scores: parseJsonSafe_(r.score_json, null), score_total: r.score_total === '' || r.score_total === undefined ? null : parseInt(r.score_total, 10),
      ai_outcome: String(r.ai_outcome || ''), ai_confidence: String(r.ai_confidence || ''), ai_summary: String(r.ai_summary || ''),
      missing: parseJsonSafe_(r.missing_json, []), extra_answers: parseJsonSafe_(r.extra_answers, []),
      decided_outcome: String(r.decided_outcome || ''), decided_by: String(r.decided_by || ''), decided_at: String(r.decided_at || ''),
      undo_until: String(r.undo_until || ''), review_at: String(r.review_at || ''), booked_at: String(r.booked_at || ''),
      pay_claimed_at: String(r.pay_claimed_at || ''), paid_at: String(r.paid_at || ''), paid_amount: String(r.paid_amount || ''),
      payment_ref: String(r.payment_ref || ''), client_id: String(r.client_id || ''), dup_of: String(r.dup_of || ''),
      format: String(r.format || '').trim().toLowerCase(),
      history: parseJsonSafe_(r.history, [])
    };
  });
}

function getLead_(leadId) {
  return readLeads_().filter(function (l) { return l.lead_id === leadId; })[0] || null;
}

function findLeadByToken_(token) {
  if (!token || token.length < 12) return null;
  return readLeads_().filter(function (l) { return l.token === token; })[0] || null;
}

function updateLead_(leadId, patch, historyNote) {
  var rec = { lead_id: leadId, updated_at: nowIso_() };
  Object.keys(patch || {}).forEach(function (k) {
    var v = patch[k];
    if (k === 'answers' || k === 'scores' || k === 'missing' || k === 'extra_answers') {
      rec[{ answers: 'answers_json', scores: 'score_json', missing: 'missing_json', extra_answers: 'extra_answers' }[k]] = JSON.stringify(v || (k === 'answers' ? {} : []));
    } else {
      rec[k] = v;
    }
  });
  if (historyNote) {
    var cur = getLead_(leadId);
    var hist = (cur && cur.history) || [];
    hist.push({ at: nowIso_(), note: String(historyNote).slice(0, 300) });
    rec.history = JSON.stringify(hist.slice(-40));
  }
  upsertRowByHeader_(TABS.LEADS, rec, function (row) { return String(row.lead_id || '').trim() === leadId; });
}

function leadWho_(lead) {
  var s = String(lead.salutation || '').toLowerCase();
  return (s === 'anh' || s === 'chị' ? s : 'anh chị');
}

function leadPublicBase_() {
  var base = getClientAppBaseUrl_();
  if (!base) return '';
  return String(base).replace(/#.*$/, '').replace(/[^\/]*$/, '');
}

function buildLeadLink_(token) {
  var root = leadPublicBase_();
  return root ? (root + 'dang-ky.html#l=' + token) : '';
}

/** Mã nội dung chuyển khoản: THCN + lead_id bỏ gạch (VD: THCNL26120007). */
function leadPaymentCode_(leadId) {
  return 'THCN' + String(leadId || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function buildVietQrUrl_(amount, info) {
  var bin = String(getConfigValue_('bank_bin', '')).trim();
  var acc = String(getConfigValue_('bank_account', '')).trim();
  if (!bin || !acc) return '';
  var name = String(getConfigValue_('bank_account_name', '')).trim();
  return 'https://img.vietqr.io/image/' + encodeURIComponent(bin) + '-' + encodeURIComponent(acc) + '-compact2.png' +
    '?amount=' + encodeURIComponent(String(amount)) + '&addInfo=' + encodeURIComponent(info) +
    (name ? ('&accountName=' + encodeURIComponent(name)) : '');
}

// ==================== ĐIỂM VÀO CÔNG KHAI ====================
/** doPost action 'lead:<tên>' – không cần token khách. */
function dispatchLeadAction_(name, token, payload) {
  try {
    switch (name) {
      case 'config':
        return { ok: true, data: buildLeadFormConfig_() };
      case 'submit':
        return handleLeadSubmit_(payload || {});
      case 'status':
      case 'answerMore':
      case 'claimPaid':
      case 'markBooked':
        var lead = findLeadByToken_(token);
        if (!lead) {
          recordBadTokenAttempt_();
          return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hồ sơ đăng ký. Anh chị vui lòng kiểm tra lại đường link.' };
        }
        if (name === 'status') return { ok: true, data: buildLeadPublicView_(lead) };
        if (name === 'answerMore') return handleLeadAnswerMore_(lead, payload || {});
        if (name === 'claimPaid') return handleLeadClaimPaid_(lead);
        return handleLeadMarkBooked_(lead);
      default:
        return { ok: false, code: 'UNKNOWN_ACTION', error: 'Hành động không được hỗ trợ.' };
    }
  } catch (err) {
    logEvent_('ERROR', 'LEAD_ERROR', '', '', name + ': ' + (err && err.message ? err.message : String(err)));
    return { ok: false, code: 'SERVER_ERROR', error: 'Hệ thống đang bận, anh chị vui lòng thử lại sau ít phút.' };
  }
}

function buildLeadFormConfig_() {
  return {
    open: toBool_(getConfigValue_('lead_form_open', 'TRUE')),
    brand: String(getConfigValue_('brand_name', '')),
    price_diagnosis: parseInt(getConfigValue_('price_diagnosis', '2900000'), 10) || 0,
    price_architecture: parseInt(getConfigValue_('price_architecture', '29800000'), 10) || 0,
    price_personal: parseInt(getConfigValue_('price_personal', '500000000'), 10) || 0,
    questions: LEAD_QUESTIONS,
    services: Object.keys(LEAD_SERVICES).map(function (k) { return { key: k, label: LEAD_SERVICES[k] }; }),
    sources: Object.keys(LEAD_SOURCES)
  };
}

function isLeadSubmitRateLimited_() {
  var cache = CacheService.getScriptCache();
  var bucket = 'thcn_lead_submit_' + Math.floor(Date.now() / 60000);
  var n = parseInt(cache.get(bucket) || '0', 10) + 1;
  cache.put(bucket, String(n), 120);
  return n > 12;
}

function handleLeadSubmit_(p) {
  if (!toBool_(getConfigValue_('lead_form_open', 'TRUE'))) {
    return { ok: false, code: 'FORM_CLOSED', error: 'Form đăng ký đang tạm đóng. Anh chị vui lòng quay lại sau.' };
  }
  // Bẫy bot: ô ẩn "website" phải để trống
  if (String(p.website || '').trim()) return { ok: true, data: { lead_token: '', status: 'NEW', duplicate: false } };
  if (isLeadSubmitRateLimited_()) {
    return { ok: false, code: 'RATE_LIMITED', error: 'Hệ thống đang nhận nhiều đăng ký, anh chị vui lòng thử lại sau 1 phút.' };
  }
  var name = String(p.name || p.full_name || '').trim().slice(0, 120);
  var phone = normalizePhone_(p.phone);
  var email = normalizeEmail_(p.email);
  if (!name) return { ok: false, code: 'INVALID', error: 'Anh chị vui lòng nhập họ tên.' };
  if (!phone && !email) return { ok: false, code: 'INVALID', error: 'Anh chị vui lòng để lại số điện thoại hoặc email để chuyên gia liên hệ.' };
  var crmFieldMap = {
    q1: 'current_profession',
    q2: 'desired_outcome',
    q3: 'main_obstacle',
    q4: 'previous_solutions',
    q5: 'implementation_timeline',
    q6: 'unique_strengths',
    q7: 'future_vision'
  };
  var answers = {};
  LEAD_QUESTIONS.forEach(function (q) {
    var val = (p.answers && p.answers[q.key] !== undefined && p.answers[q.key] !== '')
      ? p.answers[q.key]
      : (p[crmFieldMap[q.key]] || '');
    answers[q.key] = String(val || '').trim().slice(0, 3000);
  });
  if (!answers.q2 && !answers.q3) return { ok: false, code: 'INVALID', error: 'Anh chị vui lòng chia sẻ điều muốn cải thiện hoặc trở ngại hiện tại.' };
  var source = String(p.source || '').trim().toUpperCase();
  if (!LEAD_SOURCES[source]) source = 'OTHER';
  var rawSvc = String(p.service || p.interested_service || '').trim().toUpperCase();
  var service = LEAD_SERVICES[rawSvc] ? rawSvc : 'UNSURE';
  var format = String(p.format || p.interview_format || '').trim().toLowerCase();
  if (!LEAD_FORMATS[format]) format = '';
  var salRaw = String(p.salutation !== undefined ? p.salutation : (p.preferred_pronoun || '')).trim();
  var salLower = salRaw.toLowerCase();
  var sal = (salLower === 'anh' || salLower === 'chị') ? salLower : salRaw.slice(0, 30);

  var lock = scriptLock_();
  if (!lock.tryLock(15000)) return { ok: false, code: 'LOCK_TIMEOUT', error: 'Hệ thống đang bận, anh chị vui lòng bấm gửi lại.' };
  var mails = []; // gửi sau khi nhả khóa, để khách khác đang lưu câu trả lời không phải chờ email
  try {
    if (format) ensureColumn_(TABS.LEADS, 'format');
    // Trùng chắc chắn theo SĐT/email → không tạo hồ sơ mới, gắn tương tác vào lead cũ (CJ-S1S2 §2.5)
    var dup = readLeads_().filter(function (l) {
      return (phone && normalizePhone_(l.phone) === phone) || (email && normalizeEmail_(l.email) === email);
    })[0];
    if (dup) {
      var patch = { answers: mergeAnswers_(dup.answers, answers) };
      if (!dup.email && email) patch.email = email;
      if (!dup.phone && phone) patch.phone = phone;
      var reopen = ['NURTURE', 'DISQUALIFIED', 'PENDING_INFO', 'NEW'].indexOf(dup.status) !== -1;
      if (reopen) patch.status = leadReviewStatus_();
      // Hồ sơ chưa duyệt thì theo lựa chọn mới; đã mời thanh toán thì chỉ ghi lại để chuyên gia quyết
      var newFormat = format && format !== dup.format;
      if (newFormat && (reopen || ['WAIT_DECISION', 'AI_REVIEW'].indexOf(dup.status) !== -1)) patch.format = format;
      updateLead_(dup.lead_id, patch, 'Đăng ký lại từ ' + source + (newFormat ? ', chọn ' + LEAD_FORMATS[format] : '') + (reopen ? ' → thẩm định lại' : '') + (name !== dup.name ? ', lần này ghi tên ' + name : ''));
      if (reopen && !isAiPaused_()) enqueueJob_(dup.lead_id, 'lead_qualify', { lead_id: dup.lead_id }, 0);
      mails.push(function () { notifyConsultantLead_(dup, 'Lead đăng ký lại', name + ' vừa gửi form lần nữa (' + LEAD_SOURCES[source] + ').'); });
      logEvent_('INFO', 'LEAD_DUPLICATE', dup.lead_id, '', source);
      // Chỉ trả lại link cũ khi khớp cả SĐT lẫn email (tránh người khác xem hồ sơ chỉ bằng một số điện thoại)
      var sameOwner = phone && email && normalizePhone_(dup.phone) === phone && normalizeEmail_(dup.email) === email;
      return { ok: true, data: { lead_token: sameOwner ? dup.token : '', status: reopen ? 'AI_REVIEW' : dup.status, duplicate: true } };
    }

    // Đã là khách cũ (Clients) → vẫn tạo lead để không mất tín hiệu, đánh dấu dup_of
    var existingClient = readTabAsObjects_(TABS.CLIENTS).map(normalizeClient_).filter(function (c) {
      return (phone && normalizePhone_(c.phone) === phone) || (email && normalizeEmail_(c.email) === email);
    })[0];

    var leadId = nextSeqId_(TABS.LEADS, 'lead_id', 'L', 4);
    var token = generateSecureToken_(24);
    var now = nowIso_();
    appendRowByHeader_(TABS.LEADS, {
      lead_id: leadId, token: token, created_at: now, updated_at: now, name: name, salutation: sal,
      phone: phone, email: email, field: answers.q1.slice(0, 200), source: source, format: format,
      source_note: String(p.source_note || '').trim().slice(0, 200), service: service,
      answers_json: JSON.stringify(answers), status: leadReviewStatus_(), score_json: '', score_total: '',
      ai_outcome: '', ai_confidence: '', ai_summary: '', missing_json: '[]', extra_answers: '[]',
      dup_of: existingClient ? existingClient.client_id : '',
      history: JSON.stringify([{ at: now, note: 'Nhận đăng ký từ ' + LEAD_SOURCES[source] }])
    });
    if (!isAiPaused_()) enqueueJob_(leadId, 'lead_qualify', { lead_id: leadId }, 0);
    logEvent_('INFO', 'LEAD_CREATED', leadId, '', source);
    var lead = getLead_(leadId);
    mails.push(function () { sendLeadEmail_(lead, 'thanks'); });
    mails.push(function () { notifyConsultantLead_(lead, 'Lead mới', name + ' (' + LEAD_SOURCES[source] + ') vừa đăng ký' + (format ? ', chọn phỏng vấn ' + LEAD_FORMATS[format].toLowerCase() : '') + '. ' + (isAiPaused_() ? 'Hồ sơ đang chờ anh chị duyệt.' : 'AI đang thẩm định.') +
      (existingClient ? ('\nLưu ý: trùng thông tin với khách cũ ' + existingClient.client_id + '.') : '')); });
    return { ok: true, data: { lead_token: token, status: 'AI_REVIEW', duplicate: false } };
  } finally {
    lock.releaseLock();
    mails.forEach(function (send) { send(); });
  }
}

function mergeAnswers_(oldA, newA) {
  var out = {};
  LEAD_QUESTIONS.forEach(function (q) {
    var a = String((oldA && oldA[q.key]) || '').trim();
    var b = String((newA && newA[q.key]) || '').trim();
    out[q.key] = b && b !== a ? (a ? (a + '\n[Bổ sung] ' + b) : b) : a;
  });
  return out;
}

/** Thông tin khách được xem trên trang của mình – không lộ điểm số hay ghi chú nội bộ. */
function buildLeadPublicView_(lead) {
  var price = parseInt(getConfigValue_('price_diagnosis', '2900000'), 10) || 0;
  var view = {
    lead_id: lead.lead_id, name: lead.name, salutation: leadWho_(lead), status: lead.status, has_email: Boolean(lead.email),
    brand: String(getConfigValue_('brand_name', '')), service: LEAD_SERVICES[lead.service] || '',
    questions: [], booking_url: '', qr_url: '', pay_code: '', price: 0, paid: Boolean(lead.paid_at),
    pay_claimed: Boolean(lead.pay_claimed_at), booked: Boolean(lead.booked_at), client_link: '', format: normalizeFormat_(lead.format)
  };
  var publicStatus = lead.status;
  // Quyết định AI còn trong thời gian hoàn tác → khách vẫn thấy "đang xem xét"
  if (lead.decided_by === 'AI' && lead.undo_until && Date.parse(lead.undo_until) > Date.now()) publicStatus = 'AI_REVIEW';
  if (publicStatus === 'WAIT_DECISION' || publicStatus === 'NEW') publicStatus = 'AI_REVIEW';
  view.status = publicStatus;
  if (publicStatus === 'PENDING_INFO') view.questions = (lead.missing || []).slice(0, 5);
  if (publicStatus === 'QUALIFIED' || publicStatus === 'PAY_CLAIMED') {
    view.price = price;
    view.pay_code = leadPaymentCode_(lead.lead_id);
    view.qr_url = buildVietQrUrl_(price, view.pay_code);
    view.bank = {
      bin: String(getConfigValue_('bank_bin', '')), account: String(getConfigValue_('bank_account', '')),
      name: String(getConfigValue_('bank_account_name', ''))
    };
    if (view.format !== 'online') view.booking_url = String(getConfigValue_('booking_url', ''));
  }
  if (publicStatus === 'CONVERTED' && lead.client_id) {
    var c = findClientById_(lead.client_id);
    if (c) {
      view.client_link = buildClientLink_(c.token, getClientAppBaseUrl_());
      view.format = c.format;
    }
    if (view.format !== 'online') view.booking_url = String(getConfigValue_('booking_url', ''));
  }
  return view;
}

function handleLeadAnswerMore_(lead, p) {
  if (lead.status !== 'PENDING_INFO') return { ok: false, code: 'NOT_PENDING', error: 'Hồ sơ không cần bổ sung thêm.' };
  var items = Array.isArray(p.answers) ? p.answers : [];
  var clean = items.map(function (a) {
    return { q: String((a && a.q) || '').slice(0, 300), a: String((a && a.a) || '').trim().slice(0, 3000) };
  }).filter(function (a) { return a.a; });
  if (!clean.length) return { ok: false, code: 'INVALID', error: 'Anh chị vui lòng trả lời ít nhất một câu.' };
  var extra = (lead.extra_answers || []).concat(clean.map(function (a) { a.at = nowIso_(); return a; }));
  updateLead_(lead.lead_id, { extra_answers: extra, status: leadReviewStatus_() }, 'Khách bổ sung ' + clean.length + ' câu trả lời');
  cancelJobs_(lead.lead_id, 'lead_pending_timeout');
  if (isAiPaused_()) notifyConsultantLead_(lead, 'Khách đã bổ sung thông tin', lead.name + ' vừa trả lời thêm ' + clean.length + ' câu. Hồ sơ đang chờ anh chị duyệt.');
  else enqueueJob_(lead.lead_id, 'lead_qualify', { lead_id: lead.lead_id }, 0);
  return { ok: true, data: buildLeadPublicView_(getLead_(lead.lead_id)) };
}

function handleLeadClaimPaid_(lead) {
  if (lead.status !== 'QUALIFIED' && lead.status !== 'PAY_CLAIMED') return { ok: false, code: 'INVALID_STATE', error: 'Hồ sơ chưa ở bước thanh toán.' };
  if (lead.status === 'QUALIFIED') {
    updateLead_(lead.lead_id, { status: 'PAY_CLAIMED', pay_claimed_at: nowIso_() }, 'Khách báo đã chuyển khoản');
    notifyConsultantLead_(lead, 'Khách báo đã chuyển khoản', lead.name + ' báo đã chuyển phí chẩn đoán. Nội dung CK: ' +
      leadPaymentCode_(lead.lead_id) + '. Kiểm tra tài khoản rồi bấm "Đã nhận tiền" trên Trung tâm.');
  }
  return { ok: true, data: buildLeadPublicView_(getLead_(lead.lead_id)) };
}

function handleLeadMarkBooked_(lead) {
  if (!lead.booked_at) updateLead_(lead.lead_id, { booked_at: nowIso_() }, 'Khách báo đã đặt lịch');
  return { ok: true, data: buildLeadPublicView_(getLead_(lead.lead_id)) };
}

// ==================== AI THẨM ĐỊNH + G1 ====================
function buildLeadDossier_(lead) {
  var lines = [];
  lines.push('Họ tên: ' + lead.name + ' | Xưng hô: ' + leadWho_(lead) + ' | Nguồn: ' + (LEAD_SOURCES[lead.source] || lead.source));
  lines.push('Dịch vụ quan tâm: ' + (LEAD_SERVICES[lead.service] || 'chưa chọn'));
  lines.push('');
  LEAD_QUESTIONS.forEach(function (q, i) {
    lines.push((i + 1) + '. ' + q.label);
    lines.push('Trả lời: ' + (String(lead.answers[q.key] || '').trim() || '(để trống)'));
  });
  if ((lead.extra_answers || []).length) {
    lines.push('');
    lines.push('## Thông tin bổ sung');
    lead.extra_answers.forEach(function (x) { lines.push('Hỏi: ' + x.q); lines.push('Trả lời: ' + x.a); });
  }
  return lines.join('\n');
}

function leadQualifyMock_(lead) {
  var txt = LEAD_QUESTIONS.map(function (q) { return String(lead.answers[q.key] || ''); }).join(' ') +
    ' ' + (lead.extra_answers || []).map(function (x) { return x.a; }).join(' ');
  var len = txt.replace(/\s+/g, ' ').trim().length;
  var soon = /ngay|tuần|tháng này|sớm|bắt đầu|1 tháng|tháng tới/i.test(String(lead.answers.q5 || ''));
  var s = function (v) { return { score: v, reason: '[Giả lập] chấm theo độ dài và mức cụ thể của câu trả lời.' }; };
  var fit = len > 120 ? 2 : len > 40 ? 1 : 0;
  var scores = { problem_fit: s(fit), significance: s(len > 200 ? 2 : 1), readiness: s(soon ? 2 : (lead.answers.q5 ? 1 : 0)), feasibility: s(len > 160 ? 2 : 1) };
  var total = fit + scores.significance.score + scores.readiness.score + scores.feasibility.score;
  var pending = len < 40;
  return {
    summary: '[Giả lập] ' + lead.name + ' – ' + (lead.answers.q1 || 'chưa rõ lĩnh vực') + '\nMuốn: ' + (lead.answers.q2 || '?') + '\nTrở ngại: ' + (lead.answers.q3 || '?'),
    main_need: String(lead.answers.q2 || lead.answers.q3 || '').slice(0, 160),
    scores: scores,
    suggested_outcome: pending ? 'PENDING_INFO' : (total >= 6 ? 'QUALIFIED' : total <= 3 ? 'NURTURE' : 'NURTURE'),
    confidence: pending ? 'LOW' : (total >= 6 || total <= 3 ? 'HIGH' : 'MEDIUM'),
    missing_questions: pending ? ['Anh chị có thể chia sẻ cụ thể hơn về công việc hiện tại và kết quả mong muốn trong 3–6 tháng tới không?'] : [],
    contradictions: []
  };
}

function runLeadQualify_(leadId) {
  var lead = getLead_(leadId);
  if (!lead) return { done: true };
  if (isAiPaused_()) {
    // readLeads_ đã đổi AI_REVIEW → WAIT_DECISION khi đọc; ghi lại để hồ sơ không kẹt khi bật AI sau này
    if (lead.status === 'WAIT_DECISION') updateLead_(leadId, { status: 'WAIT_DECISION' }, 'AI tạm ngừng – chờ chuyên gia duyệt');
    return { done: true };
  }
  if (['AI_REVIEW', 'NEW'].indexOf(lead.status) === -1) return { done: true };
  var mode = String(getConfigValue_('ai_mode', 'live')).toLowerCase() === 'mock' ? 'mock' : 'live';
  var out, usage = {}, model = 'mock';
  if (mode === 'mock') {
    out = leadQualifyMock_(lead);
  } else {
    var def = getPipelineSteps_('LEAD_QUALIFY')[0];
    if (!def) throw new Error('Thiếu pipeline LEAD_QUALIFY (tab Pipelines). Chạy lại Nâng cấp lên v5.');
    if (!getAnthropicKey_() || isAiBudgetExceeded_()) {
      // Không có AI → không chặn lead: chuyển chuyên gia tự chấm
      updateLead_(leadId, { status: 'WAIT_DECISION', ai_summary: 'AI chưa chạy (' + (!getAnthropicKey_() ? 'chưa đặt khóa Claude API' : 'chạm trần ngân sách') + '). Anh chị đọc form và quyết định.' }, 'AI không chạy được – chờ chuyên gia');
      return { done: true };
    }
    model = def.model;
    var msg = callClaudeDirect_({
      model: def.model, max_tokens: def.max_tokens,
      system: [{ type: 'text', text: buildAiKnowledge_(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: '# FORM ĐĂNG KÝ\n' + buildLeadDossier_(lead) + '\n\n# NHIỆM VỤ\n' + def.prompt + '\n\nChỉ trả về JSON đúng schema.' }],
      output_config: { effort: def.effort, format: { type: 'json_schema', schema: def.schema } }
    });
    out = parseClaudeJson_(msg, 'qualify');
    usage = msg.usage || {};
  }
  var cost = computeAiCost_(model, usage, false);
  appendRowByHeader_(TABS.AI_RUNS, {
    run_id: shortUid_('RUN'), client_id: leadId, pipeline: 'LEAD_QUALIFY', status: 'done', requested_by: 'system',
    started_at: nowIso_(), finished_at: nowIso_(), input_tokens: (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0),
    output_tokens: usage.output_tokens || 0, cost_usd: Math.round(cost * 10000) / 10000, error: '', qa_retries: 0
  });
  applyLeadQualification_(leadId, out || {});
  return { done: true };
}

function clampScore_(v) {
  var n = parseInt(v, 10);
  return isNaN(n) ? 0 : Math.max(0, Math.min(2, n));
}

function applyLeadQualification_(leadId, out) {
  var sc = out.scores || {};
  var scores = {};
  var total = 0;
  ['problem_fit', 'significance', 'readiness', 'feasibility'].forEach(function (k) {
    var v = clampScore_(sc[k] && sc[k].score);
    scores[k] = { score: v, reason: String((sc[k] && sc[k].reason) || '') };
    total += v;
  });
  var suggested = String(out.suggested_outcome || '').toUpperCase();
  var conf = String(out.confidence || 'LOW').toUpperCase();
  var missing = (out.missing_questions || []).map(String).filter(Boolean).slice(0, 3);
  updateLead_(leadId, {
    scores: scores, score_total: total, ai_outcome: suggested, ai_confidence: conf,
    ai_summary: String(out.summary || '').slice(0, 1500), missing: missing
  }, 'AI chấm ' + total + '/8 → gợi ý ' + suggested + ' (' + conf + ')');

  // Thiếu dữ liệu trọng yếu → tự hỏi bổ sung (không phải quyết định cuối nên không cần G1)
  if (suggested === 'PENDING_INFO' && missing.length) {
    var days = parseFloat(getConfigValue_('lead_pending_days', '7')) || 7;
    updateLead_(leadId, { status: 'PENDING_INFO' }, 'Hỏi khách bổ sung thông tin');
    enqueueJob_(leadId, 'lead_notify', { lead_id: leadId, kind: 'pending' }, 0);
    enqueueJob_(leadId, 'lead_pending_timeout', { lead_id: leadId }, days * 86400);
    return;
  }

  var policy = getGatePolicy_('G1');
  var outcome = total >= 6 ? 'QUALIFIED' : (suggested === 'DISQUALIFIED' ? 'DISQUALIFIED' : 'NURTURE');
  var autoOk = policy.mode === 'AUTO' && conf === 'HIGH' && (total >= 6 || total <= 3) &&
    !(total >= 6 && suggested !== 'QUALIFIED');
  if (autoOk) {
    decideLead_({ lead_id: leadId, outcome: outcome, rationale: 'AI tự quyết theo GatePolicy G1: ' + total + '/8, tự tin cao.', decided_by: 'AI' });
    return;
  }
  updateLead_(leadId, { status: 'WAIT_DECISION' }, 'Chờ chuyên gia quyết định G1');
  var lead = getLead_(leadId);
  notifyConsultantLead_(lead, 'Lead cần anh chị quyết định', lead.name + ': AI chấm ' + total + '/8, gợi ý ' + suggested +
    ' (độ tự tin ' + conf + ').\n' + (lead.ai_summary || ''));
}

/**
 * Quyết định G1. input: { lead_id, outcome: QUALIFIED|NURTURE|DISQUALIFIED|PENDING_INFO, rationale, decided_by, questions[] }
 * Email cho khách chạy qua hàng đợi; AI tự quyết thì chờ lead_auto_delay_min phút để kịp hoàn tác.
 */
function decideLead_(input) {
  var lead = getLead_(String(input.lead_id || ''));
  if (!lead) throw new Error('Không tìm thấy lead.');
  if (lead.status === 'CONVERTED') throw new Error('Lead đã thành khách, không đổi kết quả thẩm định.');
  var outcome = String(input.outcome || '').toUpperCase();
  if (['QUALIFIED', 'NURTURE', 'DISQUALIFIED', 'PENDING_INFO'].indexOf(outcome) === -1) throw new Error('Kết quả thẩm định không hợp lệ.');
  var by = input.decided_by || 'consultant';
  // Bấm hai lần hoặc hai cửa sổ cùng duyệt: kết quả giống hệt thì trả lại quyết định cũ, không gửi email lần nữa
  if (by === 'consultant' && lead.decided_by === by && lead.status === outcome && outcome !== 'PENDING_INFO') {
    var last = readGates_(lead.lead_id).filter(function (g) { return g.gate === 'G1' && g.status === 'active'; }).pop();
    if (last) return { lead_id: lead.lead_id, status: outcome, undo_until: lead.undo_until, gate_id: last.gate_id, repeated: true };
  }
  var isAi = by === 'AI';
  var delayMin = isAi ? (parseFloat(getConfigValue_('lead_auto_delay_min', '10')) || 0) : 0;
  var undoUntil = new Date(Date.now() + Math.max(delayMin, isAi ? 0 : 5) * 60000).toISOString();
  var now = nowIso_();
  var patch = { status: outcome, decided_outcome: outcome, decided_by: by, decided_at: now, undo_until: undoUntil };
  if (outcome === 'NURTURE') {
    var nd = parseFloat(getConfigValue_('lead_nurture_days', '30')) || 30;
    patch.review_at = new Date(Date.now() + nd * 86400000).toISOString();
  }
  if (outcome === 'PENDING_INFO') {
    var qs = (input.questions || []).map(String).filter(Boolean);
    if (qs.length) patch.missing = qs.slice(0, 5);
    else if (!(lead.missing || []).length) patch.missing = ['Anh chị có thể chia sẻ cụ thể hơn về tình hình hiện tại và kết quả mong muốn không?'];
  }
  if (outcome === 'QUALIFIED' && input.format) {
    ensureColumn_(TABS.LEADS, 'format');
    patch.format = normalizeFormat_(input.format);
  }
  updateLead_(lead.lead_id, patch, 'G1 ' + outcome + ' bởi ' + (isAi ? 'AI' : 'chuyên gia') + (input.rationale ? (': ' + input.rationale) : ''));
  var gateId = shortUid_('GT');
  appendRowByHeader_(TABS.GATES, {
    gate_id: gateId, client_id: lead.lead_id, gate: 'G1', decision: outcome === 'QUALIFIED' ? 'PASS' : 'HOLD',
    mode: isAi ? 'AUTO' : 'ONE_TAP', decided_by: by, rationale: String(input.rationale || outcome).slice(0, 4000),
    evidence_ids: '', artifact_id: '', decided_at: now, undo_until: undoUntil, status: 'active'
  });
  cancelJobs_(lead.lead_id, 'lead_notify');
  var kind = { QUALIFIED: 'qualified', NURTURE: 'nurture', DISQUALIFIED: 'disqualified', PENDING_INFO: 'pending' }[outcome];
  enqueueJob_(lead.lead_id, 'lead_notify', { lead_id: lead.lead_id, kind: kind, gate_id: gateId }, delayMin * 60);
  if (outcome === 'PENDING_INFO') {
    cancelJobs_(lead.lead_id, 'lead_pending_timeout');
    enqueueJob_(lead.lead_id, 'lead_pending_timeout', { lead_id: lead.lead_id }, (parseFloat(getConfigValue_('lead_pending_days', '7')) || 7) * 86400);
  }
  if (outcome === 'NURTURE') {
    enqueueJob_(lead.lead_id, 'lead_nurture_review', { lead_id: lead.lead_id }, (parseFloat(getConfigValue_('lead_nurture_days', '30')) || 30) * 86400);
  }
  if (isAi) {
    notifyConsultantLead_(getLead_(lead.lead_id), 'AI đã tự thẩm định lead', lead.name + ' → ' + LEAD_STATUS[outcome].label +
      '. Email báo khách sẽ gửi sau ' + delayMin + ' phút; anh chị có thể hoàn tác trên Trung tâm trước thời điểm đó.');
  }
  logEvent_('INFO', 'GATE_G1', lead.lead_id, '', outcome + ' by ' + by);
  return { lead_id: lead.lead_id, status: outcome, undo_until: undoUntil, gate_id: gateId };
}

function undoLeadDecision_(leadId) {
  var lead = getLead_(leadId);
  if (!lead) throw new Error('Không tìm thấy lead.');
  if (!lead.undo_until || Date.parse(lead.undo_until) < Date.now()) throw new Error('Đã quá thời hạn hoàn tác.');
  if (['QUALIFIED', 'NURTURE', 'DISQUALIFIED', 'PENDING_INFO'].indexOf(lead.status) === -1) throw new Error('Không có quyết định để hoàn tác.');
  cancelJobs_(leadId, 'lead_notify');
  cancelJobs_(leadId, 'lead_pending_timeout');
  cancelJobs_(leadId, 'lead_nurture_review');
  readGates_(leadId).forEach(function (g) {
    if (g.gate === 'G1' && g.status === 'active') {
      upsertRowByHeader_(TABS.GATES, { gate_id: g.gate_id, status: 'undone' }, function (row) { return String(row.gate_id || '') === g.gate_id; });
    }
  });
  updateLead_(leadId, { status: 'WAIT_DECISION', decided_outcome: '', decided_by: '', decided_at: '', undo_until: '', review_at: '' }, 'Hoàn tác quyết định G1');
  return { lead_id: leadId, status: 'WAIT_DECISION' };
}

// ==================== THANH TOÁN → TẠO HỒ SƠ KHÁCH ====================
/** Xác nhận đã nhận phí chẩn đoán → tạo khách template v32 (Stage 3, S3-PREWORK) + gửi link phần Chuẩn bị. */
function markLeadPaid_(leadId, info) {
  var lead = getLead_(leadId);
  if (!lead) throw new Error('Không tìm thấy lead.');
  if (lead.status === 'CONVERTED' && lead.client_id) return { lead_id: leadId, client_id: lead.client_id, already: true };
  if (['QUALIFIED', 'PAY_CLAIMED', 'WAIT_DECISION', 'NURTURE', 'PENDING_INFO'].indexOf(lead.status) === -1) {
    throw new Error('Lead đang ở trạng thái "' + (LEAD_STATUS[lead.status] || {}).label + '" – không xác nhận thanh toán được.');
  }
  info = info || {};
  var amount = info.amount || parseInt(getConfigValue_('price_diagnosis', '2900000'), 10) || 0;
  var format = normalizeFormat_(info.format || lead.format);
  var created = ccCreateClient({
    format: format,
    name: lead.name, field: lead.field || String(lead.answers.q1 || '').slice(0, 200), salutation: lead.salutation,
    email: lead.email, phone: lead.phone, lead_id: lead.lead_id
  });
  var cid = created.client_id;
  upsertRowByHeader_(TABS.CLIENTS, { lead_id: lead.lead_id }, function (row) { return String(row.client_id || '').trim() === cid; });
  updateLead_(leadId, {
    status: 'CONVERTED', client_id: cid, paid_at: nowIso_(), paid_amount: amount,
    payment_ref: String(info.ref || '').slice(0, 120)
  }, 'Đã nhận ' + amount + 'đ' + (info.via ? (' qua ' + info.via) : '') + ' → tạo khách ' + cid);
  cancelJobs_(leadId, 'lead_notify');
  // Gửi ngay (không chờ nhịp động cơ): khách vừa trả tiền cần nhận link phần Chuẩn bị tức thì
  sendLeadEmail_(getLead_(leadId), 'welcome');
  logEvent_('INFO', 'LEAD_CONVERTED', leadId, '', cid);
  return { lead_id: leadId, client_id: cid, link: created.link || '' };
}

/**
 * Webhook SePay (biến động số dư). URL: <exec>?sepay=<bí mật trong Script Properties THCN_SEPAY_SECRET>.
 * Khớp nội dung chuyển khoản chứa mã THCNLyymmnnnn và số tiền ≥ phí chẩn đoán. Chống ghi trùng theo mã giao dịch.
 */
function handleSepayWebhook_(secret, body) {
  var expected = PropertiesService.getScriptProperties().getProperty('THCN_SEPAY_SECRET') || '';
  if (!expected || secret !== expected) {
    logEvent_('WARN', 'SEPAY_BAD_SECRET', '', '', '');
    return { success: false };
  }
  body = body || {};
  if (String(body.transferType || 'in').toLowerCase() !== 'in') return { success: true, matched: false };
  var content = String(body.content || body.description || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var amount = parseInt(body.transferAmount || body.amount || 0, 10) || 0;
  var ref = String(body.id || body.referenceCode || '');
  var price = parseInt(getConfigValue_('price_diagnosis', '2900000'), 10) || 0;
  var leads = readLeads_();
  if (ref && leads.some(function (l) { return l.payment_ref === ref; })) return { success: true, matched: true, duplicate: true };
  var lead = leads.filter(function (l) {
    return content.indexOf(leadPaymentCode_(l.lead_id)) !== -1 && l.status !== 'CONVERTED';
  })[0];
  if (!lead) {
    logEvent_('INFO', 'SEPAY_UNMATCHED', '', '', amount + 'đ · ' + content.slice(0, 60));
    return { success: true, matched: false };
  }
  if (amount < price) {
    updateLead_(lead.lead_id, { payment_ref: ref }, 'SePay: nhận ' + amount + 'đ (thiếu so với ' + price + 'đ) – cần kiểm tra');
    notifyConsultantLead_(lead, 'Tiền về chưa đủ', lead.name + ' chuyển ' + amount + 'đ, phí là ' + price + 'đ.');
    return { success: true, matched: true, converted: false };
  }
  var lock = scriptLock_();
  if (!lock.tryLock(20000)) return { success: false };
  try {
    var res = markLeadPaid_(lead.lead_id, { amount: amount, ref: ref, via: 'SePay' });
    notifyConsultantLead_(getLead_(lead.lead_id), 'Tiền về – đã tạo khách', lead.name + ' đã chuyển ' + amount + 'đ. Hệ thống tạo khách ' + res.client_id + ' và gửi link phỏng vấn.');
    return { success: true, matched: true, converted: true };
  } finally {
    lock.releaseLock();
  }
}

// ==================== VIỆC NỀN (Orchestrator) ====================
function jobLeadNotify_(job) {
  var lead = getLead_(job.payload && job.payload.lead_id);
  if (!lead) return { done: true };
  var kind = job.payload.kind;
  var expect = { qualified: ['QUALIFIED', 'PAY_CLAIMED'], nurture: ['NURTURE'], disqualified: ['DISQUALIFIED'], pending: ['PENDING_INFO'], welcome: ['CONVERTED'] }[kind] || [];
  if (expect.indexOf(lead.status) === -1) return { done: true }; // đã hoàn tác hoặc đổi kết quả
  sendLeadEmail_(lead, kind);
  return { done: true };
}

function jobLeadPendingTimeout_(job) {
  var lead = getLead_(job.payload && job.payload.lead_id);
  if (!lead || lead.status !== 'PENDING_INFO') return { done: true };
  var nd = parseFloat(getConfigValue_('lead_nurture_days', '30')) || 30;
  updateLead_(lead.lead_id, { status: 'NURTURE', review_at: new Date(Date.now() + nd * 86400000).toISOString() }, 'Quá hạn bổ sung thông tin → Nurture');
  return { done: true };
}

function jobLeadNurtureReview_(job) {
  var lead = getLead_(job.payload && job.payload.lead_id);
  if (!lead || lead.status !== 'NURTURE') return { done: true };
  notifyConsultantLead_(lead, 'Đến hạn đánh giá lại lead', lead.name + ' đã ở trạng thái Nuôi dưỡng ' + (getConfigValue_('lead_nurture_days', '30')) + ' ngày.');
  return { done: true };
}

// ==================== EMAIL ====================
function sendLeadEmail_(lead, kind) {
  if (!lead || !lead.email) return false;
  if (!toBool_(getConfigValue_('lead_email_enabled', 'TRUE'))) return false;
  var who = leadWho_(lead);
  var Who = who.charAt(0).toUpperCase() + who.slice(1);
  var brand = String(getConfigValue_('brand_name', '')).trim();
  var sign = '\n\nTrân trọng,\n' + (brand || 'Chuyên gia');
  var link = buildLeadLink_(lead.token);
  var subject, body;
  if (kind === 'thanks') {
    subject = 'Đã nhận đăng ký của ' + who;
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nCảm ơn ' + who + ' đã chia sẻ. Chuyên gia sẽ đọc kỹ thông tin và phản hồi sớm.' +
      (link ? ('\nTheo dõi hồ sơ tại: ' + link) : '');
  } else if (kind === 'qualified') {
    var price = parseInt(getConfigValue_('price_diagnosis', '2900000'), 10) || 0;
    subject = 'Bước tiếp theo: buổi chẩn đoán thương hiệu cá nhân';
    var onl = lead.format === 'online';
    if (onl) subject = 'Bước tiếp theo: phỏng vấn online về thương hiệu cá nhân';
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nNhu cầu ' + who + ' chia sẻ phù hợp với ' +
      (onl ? 'Expert Diagnostic theo hình thức phỏng vấn online: ' + who + ' trả lời qua một đường link riêng, chia thành từng chặng ngắn. ' : 'buổi Expert Diagnostic (1:1, 90 phút). ') +
      (onl ? 'Sau đó, ' : 'Sau buổi, ') + who + ' nhận hồ sơ hiện trạng, bản đồ điểm nghẽn và 3 ưu tiên chiến lược.\n' +
      'Phí: ' + formatVnd_(price) + ' (đã gồm VAT). Nội dung chuyển khoản: ' + leadPaymentCode_(lead.lead_id) + '\n' +
      (link ? ((onl ? 'Mã QR thanh toán: ' : 'Mã QR thanh toán và lịch hẹn: ') + link + '\n') : '');
  } else if (kind === 'pending') {
    subject = 'Bổ sung một chút thông tin để chuyên gia tư vấn đúng hơn';
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nĐể đề xuất đúng bước tiếp theo, ' + who + ' trả lời giúp vài câu ngắn:\n- ' +
      (lead.missing || []).join('\n- ') + (link ? ('\n\nTrả lời tại: ' + link) : '');
  } else if (kind === 'nurture') {
    subject = 'Cảm ơn ' + who + ' đã quan tâm';
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nCảm ơn ' + who + ' đã chia sẻ. Ở thời điểm này, bước phù hợp nhất là ' + who +
      ' tiếp tục làm rõ mục tiêu và thời điểm bắt đầu. Chuyên gia sẽ gửi một vài nội dung hữu ích và liên hệ lại khi phù hợp.' +
      '\nNếu ' + who + ' muốn bắt đầu sớm hơn, chỉ cần trả lời email này.';
  } else if (kind === 'disqualified') {
    subject = 'Phản hồi đăng ký của ' + who;
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nCảm ơn ' + who + ' đã tin tưởng chia sẻ. Sau khi xem kỹ, nhu cầu hiện tại của ' + who +
      ' nằm ngoài phạm vi dịch vụ chuyên gia đang làm tốt nhất, nên chưa thể nhận đồng hành lúc này. Chúc ' + who + ' sớm tìm được giải pháp phù hợp.';
  } else if (kind === 'welcome') {
    var c = lead.client_id ? findClientById_(lead.client_id) : null;
    var clink = c ? buildClientLink_(c.token, getClientAppBaseUrl_()) : '';
    var booking = String(getConfigValue_('booking_url', ''));
    subject = 'Đã nhận phí – mời ' + who + ' làm phần Chuẩn bị (15 phút)';
    body = 'Chào ' + who + ' ' + lead.name + ',\n\nĐã nhận phí chẩn đoán. Cảm ơn ' + who + '!\n' +
      'Bước 1 – Phần Chuẩn bị (khoảng 15 phút) giúp buổi gặp đi thẳng vào điều quan trọng nhất' + (clink ? (': ' + clink) : '.') + '\n' +
      (booking && !lead.booked_at ? ('Bước 2 – Chọn lịch buổi gặp: ' + booking + '\n') : '') +
      'Đường link này dùng cho cả hành trình, ' + who + ' lưu lại giúp nhé.';
    if (c && isOnlineClient_(c)) {
      subject = 'Đã nhận phí – mời ' + who + ' bắt đầu phỏng vấn online';
      body = 'Chào ' + who + ' ' + lead.name + ',\n\nĐã nhận phí chẩn đoán. Cảm ơn ' + who + '!\n' +
        'Bài phỏng vấn online của ' + who + ' ở đây' + (clink ? (': ' + clink) : '.') + '\n' +
        'Bài chia thành từng chặng ngắn, câu trả lời tự lưu nên ' + who + ' nghỉ giữa chừng rồi làm tiếp lúc nào cũng được.\n' +
        'Đường link này dùng cho cả hành trình, ' + who + ' lưu lại giúp nhé.';
    }
  } else {
    return false;
  }
  try {
    MailApp.sendEmail(lead.email, (brand ? ('[' + brand + '] ') : '') + subject, body + sign);
    logEvent_('INFO', 'LEAD_EMAIL', lead.lead_id, '', kind);
    return true;
  } catch (e) {
    logEvent_('WARN', 'LEAD_EMAIL_FAILED', lead.lead_id, '', kind + ': ' + (e && e.message ? e.message : String(e)));
    return false;
  }
}

function formatVnd_(n) {
  return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
}

function notifyConsultantLead_(lead, subject, body) {
  try {
    if (!toBool_(getConfigValue_('notify_email_on_ai_done', 'TRUE'))) return;
    var to = '';
    try { to = Session.getEffectiveUser().getEmail(); } catch (e) {}
    if (!to || !lead) return;
    var root = leadPublicBase_();
    MailApp.sendEmail(to, '[THCN] ' + subject + ' – ' + lead.name, body + (root ? ('\n\nMở Trung tâm: ' + root + 'admin.html#lead=' + encodeURIComponent(lead.lead_id)) : ''));
  } catch (e) {
    logEvent_('WARN', 'NOTIFY_FAILED', lead ? lead.lead_id : '', '', e && e.message ? e.message : String(e));
  }
}

// ==================== TRUNG TÂM (admin) ====================
/**
 * Lần đăng ký lại gần nhất mà chuyên gia chưa xử lý (rỗng nếu không có). Form gửi trùng SĐT/email được gộp vào hồ sơ cũ,
 * nên phải báo riêng: nếu không, hồ sơ đã duyệt vẫn nằm im và chuyên gia không biết có người vừa đăng ký.
 */
function leadResubmit_(history) {
  for (var i = (history || []).length - 1; i >= 0; i--) {
    var note = String(history[i].note || '');
    if (note.indexOf('Đăng ký lại từ ') === 0) {
      return { at: String(history[i].at || ''), format: (note.match(/, chọn (Online|Gặp trực tiếp)/) || [])[1] || '', name: (note.match(/, lần này ghi tên (.+)$/) || [])[1] || '' };
    }
    if (/^(G1 |Hoàn tác|Đã xem|Đã nhận )/.test(note)) break;
  }
  return { at: '', name: '', format: '' };
}

function buildLeadsSnapshot_() {
  try {
    if (!getActiveSpreadsheet_().getSheetByName(TABS.LEADS)) return { enabled: false, items: [] };
  } catch (e) {
    return { enabled: false, items: [] };
  }
  var items = readLeads_().map(function (l) {
    l.resubmit = leadResubmit_(l.history);
    l.sort_at = l.resubmit.at || l.created_at;
    return l;
  }).sort(function (a, b) { return String(b.sort_at).localeCompare(String(a.sort_at)); }).slice(0, 300).map(function (l) {
    return {
      resubmitted_at: l.resubmit.at, resubmitted_name: l.resubmit.name, resubmitted_format: l.resubmit.format,
      lead_id: l.lead_id, name: l.name, salutation: l.salutation, phone: l.phone, email: l.email, field: l.field,
      source: l.source, source_label: LEAD_SOURCES[l.source] || l.source, source_note: l.source_note,
      service: l.service, service_label: LEAD_SERVICES[l.service] || '', answers: l.answers, extra_answers: l.extra_answers,
      status: l.status, status_label: (LEAD_STATUS[l.status] || {}).label || l.status,
      scores: l.scores, score_total: l.score_total, ai_outcome: l.ai_outcome, ai_confidence: l.ai_confidence,
      ai_summary: l.ai_summary, missing: l.missing, decided_by: l.decided_by, decided_at: l.decided_at,
      undo_until: l.undo_until, review_at: l.review_at, booked_at: l.booked_at, pay_claimed_at: l.pay_claimed_at,
      format: l.format, paid_at: l.paid_at, client_id: l.client_id, dup_of: l.dup_of, created_at: l.created_at,
      link: buildLeadLink_(l.token), pay_code: leadPaymentCode_(l.lead_id), history: (l.history || []).slice(-8)
    };
  });
  var root = leadPublicBase_();
  return {
    enabled: true,
    items: items,
    form_url: root ? (root + 'dang-ky.html') : '',
    sources: Object.keys(LEAD_SOURCES).map(function (k) { return { key: k, label: LEAD_SOURCES[k] }; }),
    sepay_on: Boolean(PropertiesService.getScriptProperties().getProperty('THCN_SEPAY_SECRET')),
    bank_ready: Boolean(String(getConfigValue_('bank_bin', '')).trim() && String(getConfigValue_('bank_account', '')).trim()),
    booking_ready: Boolean(String(getConfigValue_('booking_url', '')).trim())
  };
}

function buildLeadTasks_(leads) {
  var tasks = [];
  var paused = isAiPaused_();
  (leads || []).forEach(function (l) {
    function add(priority, title, sub, tone) {
      tasks.push({ client_id: l.lead_id, lead_id: l.lead_id, name: l.name, who: l.name, priority: priority, title: title, sub: sub || '', action: 'open_lead', tone: tone || 'accent' });
    }
    if (l.status === 'WAIT_DECISION' && paused) add(1, 'Duyệt đăng ký mới', l.service_label || 'Đọc thông tin rồi chọn cách phản hồi.', 'accent');
    else if (l.status === 'WAIT_DECISION') add(1, 'Thẩm định lead (G1)', (l.score_total !== null ? ('AI chấm ' + l.score_total + '/8 · gợi ý ' + (l.ai_outcome || '?') + '. ') : '') + (l.ai_summary || '').split('\n')[0], 'accent');
    else if (l.status === 'PAY_CLAIMED') add(0, 'Khách báo đã chuyển phí chẩn đoán', 'Kiểm tra tài khoản (nội dung ' + leadPaymentCode_(l.lead_id) + ') rồi bấm "Đã nhận tiền".', 'amber');
    else if (l.status === 'NURTURE' && l.review_at && Date.parse(l.review_at) <= Date.now()) add(4, 'Đến hạn đánh giá lại lead', 'Nuôi dưỡng từ ' + (l.decided_at || '').slice(0, 10), 'amber');
    else if (l.decided_by === 'AI' && l.undo_until && Date.parse(l.undo_until) > Date.now()) add(2, 'AI vừa tự thẩm định: ' + (LEAD_STATUS[l.status] || {}).label, 'Có thể hoàn tác trước khi khách nhận email.', 'green');
  });
  return tasks;
}

function requireLead_(input) {
  var id = String((input && input.lead_id) || '').trim();
  if (!id) throw new Error('Thiếu mã lead.');
  var l = getLead_(id);
  if (!l) throw new Error('Không tìm thấy lead ' + id);
  return l;
}

function ccLeadDecide(input) {
  var l = requireLead_(input);
  return withScriptLock_(function () {
    return decideLead_({ lead_id: l.lead_id, outcome: input.outcome, rationale: input.rationale || '', decided_by: 'consultant', format: input.format || '', questions: input.questions || [] });
  });
}

function ccLeadUndo(input) {
  var l = requireLead_(input);
  return withScriptLock_(function () { return undoLeadDecision_(l.lead_id); });
}

/** Chuyên gia đã đọc lần đăng ký lại: bỏ khỏi danh sách cần duyệt, giữ nguyên trạng thái hồ sơ. */
function ccLeadSeen(input) {
  var l = requireLead_(input);
  return withScriptLock_(function () {
    updateLead_(l.lead_id, {}, 'Đã xem lần đăng ký lại');
    return { lead_id: l.lead_id };
  });
}

function ccLeadMarkPaid(input) {
  var l = requireLead_(input);
  return withScriptLock_(function () {
    return markLeadPaid_(l.lead_id, { amount: parseInt(input.amount, 10) || 0, ref: input.ref || '', via: 'chuyên gia xác nhận', format: input.format || '' });
  });
}

function ccLeadRequalify(input) {
  var l = requireLead_(input);
  if (l.status === 'CONVERTED') throw new Error('Lead đã thành khách.');
  if (isAiPaused_()) throw new Error(AI_PAUSED_MSG);
  updateLead_(l.lead_id, { status: 'AI_REVIEW' }, 'Chuyên gia yêu cầu AI chấm lại');
  enqueueJob_(l.lead_id, 'lead_qualify', { lead_id: l.lead_id }, 0);
  return { lead_id: l.lead_id, status: 'AI_REVIEW' };
}

/** Nhập lead thủ công (manual fallback khi khách nhắn qua Zalo/Facebook). */
function ccCreateLead(input) {
  var answers = input.answers || {};
  if (!answers.q2 && !answers.q3 && input.need) answers.q2 = String(input.need);
  var res = handleLeadSubmit_({
    name: input.name, phone: input.phone, email: input.email, salutation: input.salutation,
    source: input.source || 'OTHER', source_note: input.source_note || 'Nhập tay', service: input.service || 'UNSURE', format: input.format || '',
    answers: answers
  });
  if (!res.ok) throw new Error(res.error);
  var lead = readLeads_().filter(function (l) { return l.token && l.token === res.data.lead_token; })[0];
  return { lead_id: lead ? lead.lead_id : '', status: res.data.status, duplicate: res.data.duplicate };
}

/** Tạo bí mật webhook SePay; trả về URL để dán vào SePay → Webhooks. */
function setupSepaySecret_() {
  var secret = generateSecureToken_(32);
  PropertiesService.getScriptProperties().setProperty('THCN_SEPAY_SECRET', secret);
  var url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  return { secret: secret, webhook_url: (url || '<URL /exec của Web App>') + '?sepay=' + secret };
}
