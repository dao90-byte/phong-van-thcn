/**
 * app.js
 * Điều khiển giao diện Trang tự phỏng vấn phía khách hàng (GitHub Pages).
 * - Đọc token từ #k= (lưu tạm sessionStorage để F5 không mất phiên) và ẩn khỏi thanh địa chỉ.
 * - Phát hiện Zalo/Messenger In-App Browser để cảnh báo sớm.
 * - Lưu lạc quan (optimistic): chuyển câu tức thì (0ms), đẩy server chạy nền theo hàng đợi tuần tự + chống mất chữ localStorage.
 * - Nút nói thành chữ cho cả ô trả lời chính lẫn ô dẫn chứng bổ sung.
 * - Điều hướng thông minh từ màn Xem lại: hoàn thành câu chưa trả lời sẽ chuyển thẳng sang câu chưa trả lời kế tiếp hoặc quay về màn Xem lại.
 */
(function () {
  'use strict';

  var Logic = window.THCNLogic;
  var CFG = window.APP_CONFIG || {};

  var DEFAULT_WELCOME_INTRO =
    'Chào mừng anh chị!\n\n' +
    'Thuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\n' +
    'Anh chị vui lòng dành khoảng 5–10 phút để chia sẻ một số thông tin cần thiết. Điều này giúp chúng ta có một buổi trao đổi sâu sắc và hiệu quả hơn.';

  // Bộ câu Pre-work V3.2 dự phòng giúp chuyển nhánh 0ms tức thì ngay cả trước khi server trả về branch_preview
  var V32_PREWORK_PREVIEW = {
    A: [
      { code: 'Q01A', stage: 1, group: 'PW', order: 1, mode: 'self', branch: 'A', output: 'Hồ sơ dữ liệu nền',
        question_self: 'Anh chị cung cấp các link kênh cá nhân, website, bài viết hoặc phỏng vấn công khai tiêu biểu nhất. Có dấu ấn uy tín nào (giải thưởng, chứng nhận, dự án lớn) chưa xuất hiện công khai mà anh chị muốn bổ sung không?',
        self_hint: 'Ngoài ra, có khách hàng cũ nào sẵn sàng xác nhận chất lượng làm việc của anh chị khi cần không?',
        probes: [], min_words: 0, check_vague: false, locked: false },
      { code: 'Q02A', stage: 1, group: 'PW', order: 2, mode: 'self', branch: 'A', output: 'Kho bằng chứng thô',
        question_self: 'Đâu là 2–3 kết quả công việc hoặc dự án cụ thể mà anh chị tâm đắc nhất từng tạo ra cho doanh nghiệp hoặc khách hàng?',
        self_hint: 'Anh chị ghi nhanh con số trước và sau khi có sự tham gia của mình (có thể ước lượng và bổ sung báo cáo chi tiết sau).',
        probes: [], min_words: 25, check_vague: true, locked: false },
      { code: 'Q03A', stage: 1, group: 'PW', order: 3, mode: 'self', branch: 'A', output: 'Mức độ sẵn sàng',
        question_self: 'Mỗi tuần, anh chị có thể dành trực tiếp khoảng bao nhiêu thời gian cho việc chia sẻ thông tin hoặc ghi hình cùng đội ngũ?',
        self_hint: 'Anh chị muốn tự thực hiện nội dung hay cần đội ngũ hỗ trợ trọn gói (viết/quay dựng/đăng bài)? Ngân sách dự kiến hằng tháng khoảng bao nhiêu?',
        probes: [], min_words: 10, check_vague: false, locked: false },
      { code: 'Q04A', stage: 1, group: 'PW', order: 4, mode: 'self', branch: 'A', output: 'Gu nội dung',
        question_self: 'Anh chị thường thích đọc hoặc theo dõi 2–3 nhân vật nào trên mạng xã hội mỗi tuần (trong hoặc ngoài ngành)?',
        self_hint: 'Điểm gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút, và có phong cách nào ở họ mà anh chị không muốn áp dụng cho mình?',
        probes: [], min_words: 0, check_vague: false, locked: false }
    ],
    B: [
      { code: 'Q01B', stage: 1, group: 'PW', order: 1, mode: 'self', branch: 'B', output: 'Hồ sơ dữ liệu nền',
        question_self: 'Anh chị gửi giúp link trang cá nhân chính (Facebook/LinkedIn) và chia sẻ nhanh 1–2 cột mốc công việc hoặc kỹ năng khiến anh chị tự hào nhất đến hiện tại nhé?',
        self_hint: 'Không cần thành tích quá lớn — chỉ cần là công việc hoặc dự án nội bộ mà đồng nghiệp/cấp trên luôn tin tưởng giao cho anh chị.',
        probes: [], min_words: 0, check_vague: false, locked: false },
      { code: 'Q02B', stage: 1, group: 'PW', order: 2, mode: 'self', branch: 'B', output: 'Kho bằng chứng thô',
        question_self: 'Đâu là 2–3 bài toán thực tế khó nhằn nhất mà anh chị từng tự tay giải quyết thành công cho công ty hoặc hỗ trợ người khác vượt qua?',
        self_hint: 'Lúc đó vấn đề ban đầu là gì và kết quả sau khi anh chị xử lý thay đổi ra sao?',
        probes: [], min_words: 25, check_vague: true, locked: false },
      { code: 'Q03B', stage: 1, group: 'PW', order: 3, mode: 'self', branch: 'B', output: 'Mức độ sẵn sàng',
        question_self: 'Với lịch làm việc hiện tại, mỗi tuần anh chị có thể dành bao nhiêu giờ cho việc xây dựng nội dung và chuẩn bị sản phẩm chuyên môn đầu tiên?',
        self_hint: 'Anh chị dự định tự viết/quay là chính hay có ngân sách thuê hỗ trợ từng phần? Ngân sách dự kiến hằng tháng (nếu có) khoảng bao nhiêu?',
        probes: [], min_words: 10, check_vague: false, locked: false },
      { code: 'Q04B', stage: 1, group: 'PW', order: 4, mode: 'self', branch: 'B', output: 'Gu nội dung',
        question_self: 'Anh chị thường thích đọc hoặc theo dõi 2–3 người làm nội dung nào mỗi tuần (trong hoặc ngoài ngành)?',
        self_hint: 'Điểm gì ở cách họ chia sẻ khiến anh chị thấy cuốn hút, và có phong cách nào ở họ mà anh chị không muốn áp dụng cho mình?',
        probes: [], min_words: 0, check_vague: false, locked: false }
    ]
  };

  var state = {
    token: '',
    session: null,
    activeStage: 1,
    currentIndex: 0,
    returnToReviewMode: false,
    openedUnansweredFromReview: false,
    responses: {}, // code -> { answer, answer_extra, input_mode, flags, matched_vague, updated_at }
    promptedCodes: {}, // Mỗi câu chỉ hiện nhắc đóng đinh bằng chứng tối đa 1 lần
    pendingQueue: [],
    isFlushing: false,
    syncChain: Promise.resolve(),
    inFlightCount: 0,
    speechSupported: false,
    wantVoiceActive: false,
    activeVoiceTarget: null, // { input, btn, label }
    recognition: null,
    usedVoiceOnCurrent: false,
    usedTypeOnCurrent: false,
    localDraftTimer: null,
    serverDebounceTimer: null,
    lastSavedHashByCode: {}
  };

  var el = {};

  function $(id) { return document.getElementById(id); }

  function init() {
    cacheDom();
    bindEvents();

    if (CFG.BRAND_NAME) {
      el.brandTitle.textContent = CFG.BRAND_NAME;
      document.title = CFG.BRAND_NAME;
    }

    // 1. Kiểm tra Zalo / Messenger WebView
    var inApp = Logic.detectInAppBrowser(navigator.userAgent);
    if (inApp.isInApp) {
      el.inAppName.textContent = inApp.appName;
      el.inAppBanner.classList.remove('hidden');
    }

    // 2. Lấy token từ #k= (và giữ tạm trong sessionStorage để F5 tải lại không bị mất phiên)
    var parsed = Logic.extractTokenFromLocation(window.location.hash, window.location.search);
    var apiConfigured = Boolean(CFG.API_URL && String(CFG.API_URL).trim());

    var effectiveToken = parsed.token;
    if (!effectiveToken) {
      try {
        effectiveToken = sessionStorage.getItem('thcn_active_token') || '';
      } catch (e) {}
    }

    if (!effectiveToken) {
      window.location.replace('admin.html');
      return;
    }

    if (!apiConfigured) {
      showError('⚙️', 'Chưa cấu hình API_URL', 'Chuyên gia chưa dán đường dẫn Google Apps Script Web App vào file docs/config.js.');
      return;
    }

    state.token = effectiveToken;
    try {
      sessionStorage.setItem('thcn_active_token', effectiveToken);
      localStorage.setItem('thcn_last_token', effectiveToken);
    } catch (e) {}
    // Giữ nguyên #k=<token> trên thanh địa chỉ (hash fragment không gửi qua HTTP Referer)
    // để khi khách tắt trình duyệt / mở lại tab trên iOS, Android, macOS, Windows không bao giờ mất phiên
    try {
      if (!window.location.hash || window.location.hash.indexOf('k=') === -1) {
        window.history.replaceState(null, '', window.location.pathname + '#k=' + encodeURIComponent(effectiveToken));
      }
    } catch (e) {}

    loadLiveSession();
  }

  function cacheDom() {
    [
      'inAppBanner', 'inAppName', 'dismissInAppBtn',
      'appHeader', 'brandTitle', 'syncBadge', 'drawerTrigger', 'progressPillText', 'progressBarFill',
      'viewLoading', 'viewError', 'errorIcon', 'errorTitle', 'errorMessage', 'retryBtn', 'errorHelp',
      'viewWelcome', 'welcomeGreeting', 'welcomeIntro',
      'welcomeCount', 'welcomeDuration', 'welcomeDeadlineBox', 'welcomeDeadline',
      'welcomePrevSummary', 'welcomePrevSummaryBody',
      'drawerPrevSummary', 'drawerPrevSummaryBody',
      'consentNote', 'consentText', 'startBtn',
      'viewHub', 'hubBanner', 'hubTitle', 'hubSubtitle', 'hubOverallStat', 'hubChapters', 'hubToReviewBtn',
      'viewQuestion', 'qChapterBar', 'backToHubBtn', 'qChapterLabel', 'pauseToast', 'lockedNotice',
      'qContextEcho', 'qContextEchoLabel', 'qContextEchoText', 'qTitle',
      'qHintBox', 'qHintText', 'qProbesBox', 'qProbesList',
      'answerInput', 'voiceBtn', 'voiceBtnLabel', 'mobileMicTip', 'wordCountLabel', 'voiceStatus',
      'evidenceBox', 'evidenceReason', 'extraInput', 'extraVoiceBtn', 'extraVoiceBtnLabel', 'extraMobileMicTip',
      'skipEvidenceBtn',
      'savedExtraWrap', 'savedExtraInput', 'savedExtraToolbar', 'savedExtraVoiceBtn', 'savedExtraVoiceBtnLabel',
      'prevBtn', 'skipBtn', 'pauseBtn', 'nextBtn',
      'viewBranch', 'branchABtn', 'branchBBtn',
      'viewReview', 'reviewEyebrow', 'reviewTitle', 'reviewSub', 'reviewList', 'backFromReviewBtn', 'submitStageBtn', 'finishMissingBtn',
      'viewDone', 'doneMessage', 'doneTimestamp', 'reopenReviewBtn',
      'viewReport', 'reportTitle', 'reportMeta', 'reportBody', 'reportDecisionBtns', 'reportDecisionDone', 'reportToAnswersBtn', 'reportPrintBtn', 'reportContinueBtn', 'welcomeReportBtn',
      'drawerBackdrop', 'questionDrawer', 'drawerSummary', 'closeDrawerBtn', 'drawerBody', 'drawerToReviewBtn'
    ].forEach(function (id) { el[id] = $(id); });
  }

  function bindEvents() {
    el.dismissInAppBtn.addEventListener('click', function () { el.inAppBanner.classList.add('hidden'); });

    el.startBtn.addEventListener('click', onStartInterview);
    el.retryBtn.addEventListener('click', function () {
      el.appHeader.classList.remove('hidden');
      loadLiveSession();
    });

    el.answerInput.addEventListener('input', onAnswerInput);
    el.savedExtraInput.addEventListener('input', onSavedExtraInput);

    el.voiceBtn.addEventListener('click', function () {
      toggleVoiceFor(el.answerInput, el.voiceBtn, el.voiceBtnLabel);
    });
    el.extraVoiceBtn.addEventListener('click', function () {
      toggleVoiceFor(el.extraInput, el.extraVoiceBtn, el.extraVoiceBtnLabel);
    });
    el.savedExtraVoiceBtn.addEventListener('click', function () {
      toggleVoiceFor(el.savedExtraInput, el.savedExtraVoiceBtn, el.savedExtraVoiceBtnLabel);
    });

    el.prevBtn.addEventListener('click', onPrevQuestion);
    el.skipBtn.addEventListener('click', onSkipQuestion);
    if (el.pauseBtn) el.pauseBtn.addEventListener('click', onPauseInterview);
    el.nextBtn.addEventListener('click', onNextQuestion);
    if (el.backToHubBtn) {
      el.backToHubBtn.addEventListener('click', function () {
        persistCurrentAnswer({ forceServer: true });
        openHubView('');
      });
    }
    if (el.hubToReviewBtn) {
      el.hubToReviewBtn.addEventListener('click', openReviewView);
    }

    // Lưu khẩn đa nền tảng khi khách đóng tab, chuyển app (iOS/Android) hoặc ẩn trình duyệt
    function flushBeforeLeave() {
      if (!state.session) return;
      var q = getCurrentQuestion();
      if (q && !q.locked && !el.viewQuestion.classList.contains('hidden')) {
        var rec = buildCurrentAnswerRecord();
        if (rec) {
          state.responses[q.code] = rec;
          saveDraftToLocalStorage(q.code);
          saveDraftToIdb(q.code, rec);
          sendAnswerBeacon(rec);
        }
      }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushBeforeLeave();
    });
    window.addEventListener('pagehide', flushBeforeLeave);

    el.skipEvidenceBtn.addEventListener('click', onSkipEvidence);

    el.branchABtn.addEventListener('click', function () { chooseBranch('A'); });
    el.branchBBtn.addEventListener('click', function () { chooseBranch('B'); });

    el.backFromReviewBtn.addEventListener('click', function () {
      state.returnToReviewMode = false;
      state.openedUnansweredFromReview = false;
      openQuestionByIndex(state.currentIndex);
    });
    el.submitStageBtn.addEventListener('click', onSubmitStage);
    el.finishMissingBtn.addEventListener('click', function () {
      var idx = Logic.findNextUnansweredIndex(state.session.questions, state.responses, state.activeStage, -1);
      if (idx === -1) return;
      state.returnToReviewMode = true;
      state.openedUnansweredFromReview = true;
      openQuestionByIndex(idx);
    });
    el.reopenReviewBtn.addEventListener('click', openReviewView);
    el.reportToAnswersBtn.addEventListener('click', openReviewView);
    el.reportPrintBtn.addEventListener('click', function () { window.print(); });
    el.reportContinueBtn.addEventListener('click', function () {
      if (isFreshlyOpenedStage()) renderWelcomeScreen({ returning: true });
      else openQuestionByIndex(findFirstUnansweredIndex(state.activeStage));
    });
    el.welcomeReportBtn.addEventListener('click', renderReportView);
    el.reportDecisionBtns.addEventListener('click', onDecisionClick);

    el.drawerTrigger.addEventListener('click', openDrawer);
    el.closeDrawerBtn.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);
    el.drawerToReviewBtn.addEventListener('click', function () {
      closeDrawer();
      persistCurrentAnswer({ forceServer: false });
      openReviewView();
    });

    window.addEventListener('online', function () { flushPendingQueue(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        flushPendingQueue();
      }
    });
    window.addEventListener('beforeunload', function (e) {
      if (state.inFlightCount > 0 || state.pendingQueue.length > 0) {
        e.preventDefault();
        e.returnValue = 'Hệ thống đang lưu câu trả lời của anh chị. Vui lòng chờ vài giây trước khi đóng trang.';
        return e.returnValue;
      }
    });
    window.addEventListener('offline', function () { setSyncStatus('offline', 'Mất mạng – đang lưu trên máy'); });
  }

  // ==================== NETWORK / API LAYER ====================

  function callApi(action, payload) {
    return fetch(CFG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: action,
        token: state.token,
        payload: payload || {}
      })
    }).then(function (resp) {
      return resp.text().then(function (txt) {
        var data;
        try {
          data = JSON.parse(txt);
        } catch (err) {
          throw new Error('Máy chủ trả về dữ liệu không hợp lệ (có thể quá tải hoặc chưa cấp quyền Web App).');
        }
        if (!data || !data.ok) {
          var e = new Error((data && data.error) || 'Có lỗi xảy ra khi kết nối.');
          e.code = data && data.code;
          throw e;
        }
        return data.data;
      });
    });
  }

  function loadLiveSession() {
    showOnly('viewLoading');
    callApi('getSession', {})
      .then(function (sessionData) {
        hydrateSession(sessionData);
      })
      .catch(function (err) {
        if (err && (err.code === 'NOT_FOUND' || err.code === 'INVALID_TOKEN' || err.code === 'SESSION_CLOSED')) {
          try { sessionStorage.removeItem('thcn_active_token'); } catch (e) {}
        }
        var fatal = err && (err.code === 'NOT_FOUND' || err.code === 'INVALID_TOKEN' || err.code === 'SESSION_CLOSED');
        var icon = err.code === 'SESSION_CLOSED' ? '✅' : (fatal ? '🔒' : '📶');
        var title = err.code === 'SESSION_CLOSED' ? 'Phiên phỏng vấn đã đóng'
          : (fatal ? 'Đường link chưa đúng hoặc đã hết hạn' : 'Chưa kết nối được máy chủ');
        showError(icon, title, err.message || 'Anh chị vui lòng kiểm tra kết nối mạng rồi thử lại.', {
          retry: !fatal,
          help: err.code !== 'SESSION_CLOSED'
        });
      });
  }

  function hydrateSession(sessionData) {
    state.session = sessionData;
    state.activeStage = Logic.determineActiveStage(
      sessionData.client.stages_open,
      sessionData.client.stages_locked
    );
    state.returnToReviewMode = false;
    state.openedUnansweredFromReview = false;

    // Hợp nhất câu trả lời từ server với bản nháp localStorage (ưu tiên bản mới hơn)
    state.responses = {};
    var serverResponses = sessionData.responses || {};
    Object.keys(serverResponses).forEach(function (code) {
      state.responses[code] = Object.assign({}, serverResponses[code]);
      state.lastSavedHashByCode[code] = hashResponse(state.responses[code]);
    });

    restoreLocalDraftsAndQueue();
    restoreDraftsFromIdb(function () {
      updateHeaderProgress();
      if (!el.viewHub.classList.contains('hidden')) openHubView('');
    });
    restorePendingConsent();
    setupVoiceAvailability();
    personalizeStaticDom();
    renderPreviousSummaries();
    el.appHeader.classList.remove('hidden');
    updateHeaderProgress();

    var isLockedAndSubmitted = sessionData.client.stages_locked.indexOf(state.activeStage) !== -1 &&
      Boolean(sessionData.submitted_stages && sessionData.submitted_stages[String(state.activeStage)]);

    if (sessionData.report && sessionData.client.has_consented && !hasStageAfterReport()) {
      // Chuyên gia đã duyệt gửi báo cáo chẩn đoán -> mở thẳng báo cáo
      renderReportView();
    } else if (isLockedAndSubmitted) {
      // Giai đoạn hiện tại đã nộp & khoá (đang chờ Thuận duyệt mở phần tiếp theo) -> hiện màn xác nhận hoàn tất
      var consultantName = CFG.CONSULTANT_NAME || 'Thuận';
      el.doneMessage.textContent = 'Cảm ơn ' + getAddressName() + '! Phần chuẩn bị đã được gởi tới ' + consultantName + '.';
      el.doneTimestamp.textContent = 'Đã ghi nhận lúc ' + formatTimeVi(sessionData.submitted_stages[String(state.activeStage)]);
      showOnly('viewDone');
    } else if (!sessionData.client.has_consented) {
      renderWelcomeScreen({ returning: false });
    } else if (isFreshlyOpenedStage()) {
      // Giai đoạn mới vừa mở trên đúng link cũ -> chào lại + tóm tắt đã chốt, 1 chạm để tiếp tục
      renderWelcomeScreen({ returning: true });
    } else if (getActiveStageChapters().length > 0) {
      openHubView('');
    } else {
      openQuestionByIndex(findFirstUnansweredIndex(state.activeStage));
    }

    if (state.pendingQueue.length > 0 && navigator.onLine) {
      flushPendingQueue();
    }
  }

  function findFirstUnansweredIndex(stage) {
    var qs = state.session.questions;
    for (var i = 0; i < qs.length; i++) {
      if (qs[i].stage !== stage) continue;
      var r = state.responses[qs[i].code];
      if (!r || !String(r.answer || '').trim()) {
        return i;
      }
    }
    for (var j = 0; j < qs.length; j++) {
      if (qs[j].stage === stage) return j;
    }
    return 0;
  }

  // ==================== WELCOME & CONSENT ====================

  function getAddressName() {
    var c = (state.session && state.session.client) || {};
    return c.address_name || c.name || 'anh chị';
  }

  function txt(s) {
    var sal = state.session && state.session.client && state.session.client.salutation;
    return Logic.personalize(Logic.stripQuestionCodes(s), sal);
  }

  /**
   * Cá nhân hoá 1 lần toàn bộ chữ tĩnh trên trang ("anh chị" -> "chị") khi đã biết xưng hô của khách.
   */
  function personalizeStaticDom() {
    var sal = state.session && state.session.client && state.session.client.salutation;
    if (!sal) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      if (/anh[ \/]chị/i.test(node.nodeValue)) node.nodeValue = Logic.personalize(node.nodeValue, sal);
    }
    Array.prototype.forEach.call(document.querySelectorAll('[placeholder]'), function (n) {
      n.setAttribute('placeholder', Logic.personalize(n.getAttribute('placeholder'), sal));
    });
  }

  function isFreshlyOpenedStage() {
    if (state.activeStage <= 1) return false;
    if (state.session.client.stages_locked.indexOf(state.activeStage) !== -1) return false;
    var seenKey = 'thcn_stage_seen_' + state.session.client.client_id + '_' + state.activeStage;
    try { if (localStorage.getItem(seenKey)) return false; } catch (e) {}
    return Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage).answered === 0;
  }

  function renderWelcomeScreen(opts) {
    var returning = Boolean(opts && opts.returning);
    state.welcomeReturning = returning;
    var client = state.session.client;
    var stageQs = state.session.questions.filter(function (q) { return q.stage === state.activeStage; });
    var count = Logic.estimateStageTotal(stageQs.length, state.session.needs_branch_choice, Boolean(client.branch), state.session.pending_branch_count);
    var minMins = Math.max(10, count * 2);
    var maxMins = Math.max(15, count * 3);
    var addr = getAddressName();

    if (returning) {
      el.welcomeGreeting.textContent = 'Chào mừng ' + addr + ' quay lại';
      el.welcomeIntro.textContent = txt('Phần chuẩn bị tiếp theo đã được mở ngay trên đường link này. Những điểm hai bên đã thống nhất nằm ở bên dưới để anh chị tiện xem lại trước khi trả lời.');
      if (el.welcomePrevSummary) el.welcomePrevSummary.open = true;
    } else {
      el.welcomeGreeting.textContent = 'Xin chào ' + addr;
      el.welcomeIntro.textContent = txt(client.intro || DEFAULT_WELCOME_INTRO);
    }
    el.welcomeCount.textContent = count + ' câu';
    el.welcomeDuration.textContent = minMins + '–' + maxMins + ' phút';
    if (client.deadline) {
      el.welcomeDeadline.textContent = client.deadline;
      el.welcomeDeadlineBox.classList.remove('hidden');
    } else {
      el.welcomeDeadlineBox.classList.add('hidden');
    }
    var consent = state.session.config.consent_text ||
      'Tôi đồng ý cung cấp thông tin này cho quá trình tư vấn thương hiệu cá nhân. Dữ liệu chỉ phục vụ cho dự án tư vấn của tôi.';
    el.consentText.textContent = consent;
    el.consentNote.classList.toggle('hidden', returning);
    el.startBtn.disabled = false;
    el.startBtn.textContent = returning ? 'Tiếp tục trả lời →' : 'Đồng ý & Bắt đầu →';
    el.welcomeReportBtn.classList.toggle('hidden', !(state.session.report && client.has_consented));

    showOnly('viewWelcome');
    window.scrollTo(0, 0);
  }

  /**
   * 1 chạm "Đồng ý & Bắt đầu": mở câu hỏi ngay (0ms), ghi nhận đồng ý chạy nền theo chuỗi đồng bộ tuần tự.
   */
  function onStartInterview() {
    var client = state.session.client;
    try { localStorage.setItem('thcn_stage_seen_' + client.client_id + '_' + state.activeStage, '1'); } catch (e) {}

    if (!client.has_consented) {
      client.has_consented = true;
      markConsentPending(true);
      syncConsentInBackground();
    }
    if (getActiveStageChapters().length > 0) {
      openHubView('');
    } else {
      openQuestionByIndex(findFirstUnansweredIndex(state.activeStage));
    }
  }

  // ==================== MICRO-CHAPTER HUB (CHIA PHẦN NHỎ THONG THẢ) ====================

  function getActiveStageChapters() {
    if (!state.session) return [];
    var stageQs = state.session.questions.filter(function (q) { return q.stage === state.activeStage; });
    return Logic.groupQuestionsIntoChapters(stageQs);
  }

  function findChapterForCode(code) {
    var chs = getActiveStageChapters();
    for (var i = 0; i < chs.length; i++) {
      for (var j = 0; j < chs[i].questions.length; j++) {
        if (chs[i].questions[j].code === code) {
          return { chapter: chs[i], posInChapter: j + 1, totalChapters: chs.length };
        }
      }
    }
    return null;
  }

  function openHubView(celebrationMsg) {
    stopVoiceIfRunning();
    var chs = getActiveStageChapters();
    if (!chs.length) {
      openQuestionByIndex(findFirstUnansweredIndex(state.activeStage));
      return;
    }
    if (celebrationMsg) {
      el.hubBanner.textContent = txt(celebrationMsg);
      el.hubBanner.classList.remove('hidden');
    } else {
      el.hubBanner.classList.add('hidden');
    }

    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    el.hubOverallStat.textContent = prog.answered + '/' + prog.total + ' câu';

    var firstIncompleteFound = false;
    el.hubChapters.innerHTML = chs.map(function (ch) {
      var ansCount = 0;
      var firstUnansGlobalIdx = -1;
      var firstGlobalIdx = -1;
      ch.questions.forEach(function (q) {
        var gIdx = state.session.questions.indexOf(q);
        if (firstGlobalIdx === -1) firstGlobalIdx = gIdx;
        var r = state.responses[q.code];
        if (r && String(r.answer || '').trim()) {
          ansCount++;
        } else if (firstUnansGlobalIdx === -1) {
          firstUnansGlobalIdx = gIdx;
        }
      });
      var isDone = ansCount >= ch.questions.length;
      var isNext = !isDone && !firstIncompleteFound;
      if (isNext) firstIncompleteFound = true;
      var targetIdx = firstUnansGlobalIdx !== -1 ? firstUnansGlobalIdx : firstGlobalIdx;
      var actionLabel = isDone ? 'Hoàn thành ✓' : (ansCount > 0 ? 'Làm tiếp →' : 'Bắt đầu →');

      return '<button type="button" class="hub-chapter-item' + (isDone ? ' is-done' : '') + (isNext ? ' is-next' : '') + '" data-hub-idx="' + targetIdx + '">' +
        '<div class="hub-chapter-main">' +
          '<div class="hub-chapter-kicker">Phần ' + ch.index + '/' + chs.length + ' · ~' + ch.estMinutes + ' phút</div>' +
          '<div class="hub-chapter-title">' + escapeHtml(txt(ch.title)) + '</div>' +
          '<p class="hub-chapter-desc">' + escapeHtml(txt(ch.subtitle)) + '</p>' +
          '<div class="hub-chapter-meta">Đã trả lời ' + ansCount + '/' + ch.questions.length + ' câu</div>' +
        '</div>' +
        '<span class="hub-chapter-action">' + actionLabel + '</span>' +
      '</button>';
    }).join('');

    Array.prototype.forEach.call(el.hubChapters.querySelectorAll('[data-hub-idx]'), function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-hub-idx'), 10);
        state.returnToReviewMode = false;
        state.openedUnansweredFromReview = false;
        openQuestionByIndex(idx);
      });
    });

    var consultant = CFG.CONSULTANT_NAME || 'Thuận';
    var allDone = prog.total > 0 && prog.answered >= prog.total;
    el.hubToReviewBtn.textContent = allDone ? ('Xem lại & Gửi cho ' + consultant + ' →') : ('Xem lại bài đã điền (' + prog.answered + '/' + prog.total + ')');
    el.hubToReviewBtn.classList.toggle('btn-primary', allDone);
    el.hubToReviewBtn.classList.toggle('btn-secondary', !allDone);

    showOnly('viewHub');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function onPauseInterview() {
    stopVoiceIfRunning();
    persistCurrentAnswer({ forceServer: true });
    if (el.pauseToast) {
      el.pauseToast.classList.remove('hidden');
      el.pauseToast.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    setSyncStatus('saved', 'Đã lưu an toàn ✓');
  }

  function consentPendingKey() {
    return 'thcn_consent_pending_' + state.session.client.client_id;
  }

  function markConsentPending(on) {
    try {
      if (on) localStorage.setItem(consentPendingKey(), state.session.config.consent_version || '1');
      else localStorage.removeItem(consentPendingKey());
    } catch (e) {}
  }

  function syncConsentInBackground() {
    state.syncChain = state.syncChain.then(function () {
      return callApi('saveConsent', { consent_version: state.session.config.consent_version })
        .then(function () { markConsentPending(false); })
        .catch(function () { /* giữ cờ chờ, tự gửi lại ở lần mở trang / có mạng kế tiếp */ });
    });
  }

  function restorePendingConsent() {
    var pending = '';
    try { pending = localStorage.getItem(consentPendingKey()) || ''; } catch (e) {}
    if (!pending) return;
    if (state.session.client.has_consented) {
      markConsentPending(false);
      return;
    }
    state.session.client.has_consented = true;
    syncConsentInBackground();
  }

  function renderPreviousSummaries() {
    var list = (state.session && state.session.approved_summaries) || [];
    var prev = list.filter(function (item) { return item.stage < state.activeStage && item.summary; });
    if (!prev.length) {
      if (el.welcomePrevSummary) el.welcomePrevSummary.classList.add('hidden');
      if (el.drawerPrevSummary) el.drawerPrevSummary.classList.add('hidden');
      return;
    }
    var html = prev.map(function (item) {
      return '<div class="prev-sum-item">' +
        '<div class="prev-sum-title">' + escapeHtml(stageName(item.stage)) + '</div>' +
        '<div class="prev-sum-text">' + escapeHtml(item.summary).replace(/\n/g, '<br>') + '</div>' +
      '</div>';
    }).join('');
    if (el.welcomePrevSummary && el.welcomePrevSummaryBody) {
      el.welcomePrevSummaryBody.innerHTML = html;
      el.welcomePrevSummary.classList.remove('hidden');
    }
    if (el.drawerPrevSummary && el.drawerPrevSummaryBody) {
      el.drawerPrevSummaryBody.innerHTML = html;
      el.drawerPrevSummary.classList.remove('hidden');
    }
  }

  function renderContextEcho(q) {
    if (!el.qContextEcho) return;
    var refMap = {
      '2.1.2': { ref: '2.1.1', label: 'Nhóm khách hàng anh chị đã chọn ở trên:' },
      '2.1.3': { ref: '2.1.1', label: 'Nhóm khách hàng anh chị đã chọn ở trên:' },
      '3.2.2': { ref: '3.2.1', label: 'Tài sản trải nghiệm thử anh chị đã nêu ở trên:' }
    };
    var cfg = refMap[q.code];
    var refResp = cfg ? state.responses[cfg.ref] : null;
    var refText = refResp && String(refResp.answer || '').trim();
    if (cfg && refText) {
      el.qContextEchoLabel.textContent = txt(cfg.label);
      el.qContextEchoText.textContent = refText.length > 260 ? (refText.slice(0, 260) + '...') : refText;
      el.qContextEcho.classList.remove('hidden');
    } else {
      el.qContextEcho.classList.add('hidden');
    }
  }

  // ==================== QUESTION VIEW ====================

  function getCurrentQuestion() {
    if (!state.session || !state.session.questions.length) return null;
    return state.session.questions[state.currentIndex] || null;
  }

  function openQuestionByIndex(index) {
    stopVoiceIfRunning();
    el.voiceStatus.classList.add('hidden');
    var qs = state.session.questions;
    if (!qs.length) {
      if (state.session.needs_branch_choice) {
        showOnly('viewBranch');
        return;
      }
      showError('📋', 'Chưa có câu hỏi đang mở', 'Chuyên gia chưa mở câu hỏi tự điền cho phiên này.');
      return;
    }

    var safeIndex = Math.max(0, Math.min(index, qs.length - 1));
    state.currentIndex = safeIndex;
    var q = qs[safeIndex];
    if (el.pauseToast) el.pauseToast.classList.add('hidden');
    var chInfo = findChapterForCode(q.code);
    if (el.qChapterBar) {
      if (chInfo) {
        el.qChapterLabel.textContent = 'Phần ' + chInfo.chapter.index + '/' + chInfo.totalChapters + ' · ' +
          txt(chInfo.chapter.title) + ' · Câu ' + chInfo.posInChapter + '/' + chInfo.chapter.questions.length;
        el.qChapterBar.classList.remove('hidden');
      } else {
        el.qChapterBar.classList.add('hidden');
      }
    }
    var resp = state.responses[q.code] || { answer: '', answer_extra: '', input_mode: 'go', flags: [], matched_vague: [] };

    state.usedVoiceOnCurrent = resp.input_mode === 'noi' || resp.input_mode === 'hon_hop';
    state.usedTypeOnCurrent = resp.input_mode === 'go' || resp.input_mode === 'hon_hop';

    renderContextEcho(q);
    el.qTitle.textContent = txt(q.question_self);

    if (q.self_hint) {
      el.qHintText.textContent = txt(q.self_hint);
      el.qHintBox.classList.remove('hidden');
    } else {
      el.qHintBox.classList.add('hidden');
    }

    if (q.probes && q.probes.length > 0) {
      el.qProbesList.innerHTML = q.probes.map(function (p) { return '<li>' + escapeHtml(txt(p)) + '</li>'; }).join('');
      el.qProbesBox.open = false;
      el.qProbesBox.classList.remove('hidden');
    } else {
      el.qProbesBox.classList.add('hidden');
    }

    el.answerInput.value = resp.answer || '';
    el.answerInput.disabled = Boolean(q.locked);
    el.extraInput.value = resp.answer_extra || '';
    el.savedExtraInput.value = resp.answer_extra || '';
    el.savedExtraInput.disabled = Boolean(q.locked);

    el.evidenceBox.classList.add('hidden');
    if (resp.answer_extra) {
      el.savedExtraWrap.classList.remove('hidden');
      el.savedExtraToolbar.classList.toggle('hidden', Boolean(q.locked) || !state.speechSupported);
    } else {
      el.savedExtraWrap.classList.add('hidden');
    }

    if (q.locked) {
      el.lockedNotice.classList.remove('hidden');
      el.skipBtn.classList.add('hidden');
      el.voiceBtn.classList.add('hidden');
      el.mobileMicTip.classList.add('hidden');
      el.prevBtn.textContent = state.returnToReviewMode ? '← Về trang xem lại' : '← Câu trước';
      el.prevBtn.disabled = !state.returnToReviewMode && safeIndex === 0;
      el.nextBtn.textContent = isLastQuestionInView() ? 'Tới câu hiện tại →' : 'Xem câu tiếp →';
    } else {
      el.lockedNotice.classList.add('hidden');
      el.skipBtn.classList.remove('hidden');
      el.mobileMicTip.classList.remove('hidden');
      if (state.speechSupported) {
        el.voiceBtn.classList.remove('hidden');
        el.extraVoiceBtn.classList.remove('hidden');
        el.savedExtraVoiceBtn.classList.remove('hidden');
      }
      el.prevBtn.textContent = state.returnToReviewMode ? '← Về trang xem lại' : '← Câu trước';
      el.prevBtn.disabled = !state.returnToReviewMode && safeIndex === 0;
      el.nextBtn.textContent = getNextButtonLabel();
    }

    updateWordCountDisplay();
    updateHeaderProgress();
    showOnly('viewQuestion');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function getNextButtonLabel() {
    var target = computeNextTarget();
    if (state.returnToReviewMode) {
      return target.type === 'question' ? 'Lưu & Tới câu chưa làm →' : 'Lưu & Về trang xem lại ✓';
    }
    if (target.type === 'review') return 'Lưu & Xem lại →';
    return 'Lưu & Tiếp →';
  }

  function computeNextTarget() {
    return Logic.findNextNavigationTarget({
      questions: state.session ? state.session.questions : [],
      responses: state.responses,
      currentIndex: state.currentIndex,
      activeStage: state.activeStage,
      returnToReviewMode: state.returnToReviewMode,
      openedUnansweredFromReview: state.openedUnansweredFromReview,
      needsBranchChoice: Boolean(state.session && state.session.needs_branch_choice),
      hasBranch: Boolean(state.session && state.session.client && state.session.client.branch)
    });
  }

  function isLastQuestionInView() {
    return state.currentIndex >= state.session.questions.length - 1;
  }

  function onAnswerInput() {
    state.usedTypeOnCurrent = true;
    updateWordCountDisplay();
    scheduleDualSave();
  }

  function onSavedExtraInput() {
    updateWordCountDisplay();
    scheduleDualSave();
  }

  function updateWordCountDisplay() {
    var combined = el.answerInput.value + ' ' + (el.savedExtraWrap.classList.contains('hidden') ? '' : el.savedExtraInput.value);
    var wc = Logic.countWords(combined);
    el.wordCountLabel.textContent = wc + ' từ';
  }

  function scheduleDualSave() {
    var q = getCurrentQuestion();
    if (!q || q.locked) return;

    clearTimeout(state.localDraftTimer);
    state.localDraftTimer = setTimeout(function () {
      captureCurrentIntoState();
      saveDraftToLocalStorage(q.code);
      updateHeaderProgress();
    }, 600);

    clearTimeout(state.serverDebounceTimer);
    state.serverDebounceTimer = setTimeout(function () {
      persistCurrentAnswer({ forceServer: false });
    }, 5000);
  }

  function captureCurrentIntoState(extraOverrides) {
    var q = getCurrentQuestion();
    if (!q) return null;
    var existing = state.responses[q.code] || {};
    var answer = el.answerInput.value.trim();
    var answerExtra = !el.evidenceBox.classList.contains('hidden')
      ? el.extraInput.value.trim()
      : (!el.savedExtraWrap.classList.contains('hidden') ? el.savedExtraInput.value.trim() : (existing.answer_extra || ''));

    var inputMode = 'go';
    if (state.usedVoiceOnCurrent && state.usedTypeOnCurrent) inputMode = 'hon_hop';
    else if (state.usedVoiceOnCurrent) inputMode = 'noi';

    var evalResult = Logic.evaluateEvidence(q, answer, state.session.config.vague_words);
    var flags = evalResult.flags.slice();
    if (existing.flags && existing.flags.indexOf('bo_qua_nhac') !== -1 && flags.indexOf('bo_qua_nhac') === -1) {
      flags.push('bo_qua_nhac');
    }
    if (extraOverrides && extraOverrides.addFlag && flags.indexOf(extraOverrides.addFlag) === -1) {
      flags.push(extraOverrides.addFlag);
    }
    if (answer) {
      flags = flags.filter(function (f) { return f !== 'lam_sau'; });
    }

    var record = {
      code: q.code,
      round: state.session.round,
      stage: q.stage,
      answer: answer,
      answer_extra: answerExtra,
      input_mode: inputMode,
      word_count: Logic.countWords(answer + ' ' + answerExtra),
      flags: flags,
      matched_vague: evalResult.matchedVague,
      updated_at: new Date().toISOString()
    };

    state.responses[q.code] = record;
    return record;
  }

  /**
   * Lưu lạc quan (Optimistic Save):
   * - Ghi ngay vào state + localStorage (0ms) để UI chuyển trang không bị trễ.
   * - Đẩy tác vụ gửi server vào chuỗi tuần tự chạy nền (`state.syncChain`).
   */
  function persistCurrentAnswer(opts) {
    var options = opts || {};
    var q = getCurrentQuestion();
    if (!q || q.locked) return Promise.resolve();

    clearTimeout(state.localDraftTimer);
    clearTimeout(state.serverDebounceTimer);

    var record = captureCurrentIntoState(options.extraOverrides);
    saveDraftToLocalStorage(q.code);
    updateHeaderProgress();

    if (!record.answer && !record.answer_extra && record.flags.indexOf('lam_sau') === -1) {
      return Promise.resolve();
    }

    var h = hashResponse(record);
    if (!options.forceServer && state.lastSavedHashByCode[q.code] === h) {
      return Promise.resolve();
    }

    if (!navigator.onLine) {
      queueOfflineSave(record);
      return Promise.resolve();
    }

    // Chạy nền tuần tự để không chặn chuyển màn hình và giảm xung đột LockService
    var snapshot = Object.assign({}, record);
    state.inFlightCount++;
    setSyncStatus('saving', 'Đang lưu...');

    state.syncChain = state.syncChain.then(function () {
      return callApi('saveAnswer', snapshot)
        .then(function () {
          state.lastSavedHashByCode[snapshot.code] = h;
          // Chỉ xóa nháp local nếu không có bản mới hơn vừa gõ sau đó
          var latest = state.responses[snapshot.code];
          if (!latest || hashResponse(latest) === h) {
            removeDraftFromLocalStorage(snapshot.code);
          }
          state.pendingQueue = Logic.dequeuePendingSave(state.pendingQueue, snapshot.code, snapshot.round);
          saveQueueToLocalStorage();
        })
        .catch(function () {
          queueOfflineSave(snapshot);
        })
        .finally(function () {
          state.inFlightCount = Math.max(0, state.inFlightCount - 1);
          if (state.inFlightCount === 0 && state.pendingQueue.length === 0) {
            setSyncStatus('saved', 'Đã lưu ✓');
          }
        });
    });

    return state.syncChain;
  }

  // ==================== NAVIGATION & EVIDENCE PINNING ====================

  function onPrevQuestion() {
    persistCurrentAnswer({ forceServer: false });
    if (state.returnToReviewMode) {
      openReviewView();
      return;
    }
    openQuestionByIndex(state.currentIndex - 1);
  }

  function onSkipQuestion() {
    var q = getCurrentQuestion();
    if (!q || q.locked) return;
    persistCurrentAnswer({ forceServer: false, extraOverrides: { addFlag: 'lam_sau' } });
    goForwardAfterCurrent();
  }

  function onNextQuestion() {
    stopVoiceIfRunning();
    var q = getCurrentQuestion();
    if (!q) return;

    if (q.locked) {
      goForwardAfterCurrent();
      return;
    }

    var answer = el.answerInput.value.trim();
    var existing = state.responses[q.code] || {};
    var hasExtraAlready = Boolean(existing.answer_extra && existing.answer_extra.trim()) ||
      (!el.savedExtraWrap.classList.contains('hidden') && Boolean(el.savedExtraInput.value.trim()));

    // Kiểm tra đóng đinh bằng chứng (tối đa 1 lần / câu, chỉ khi chưa có bổ sung)
    if (answer && !state.promptedCodes[q.code] && !hasExtraAlready) {
      var check = Logic.evaluateEvidence(q, answer, state.session.config.vague_words);
      if (check.needsPrompt) {
        state.promptedCodes[q.code] = true;
        el.evidenceReason.textContent = check.reason;
        el.extraInput.value = '';
        el.evidenceReason.textContent = txt(check.reason);
        el.evidenceBox.classList.remove('hidden');
        el.nextBtn.textContent = 'Lưu & Tiếp →';
        // Lưu nền luôn câu trả lời chính trong lúc anh chị đọc nhắc bằng chứng
        persistCurrentAnswer({ forceServer: false });
        el.extraInput.focus();
        el.evidenceBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
    }

    var evidenceOpen = !el.evidenceBox.classList.contains('hidden');
    var extraFromBox = evidenceOpen ? el.extraInput.value.trim() : '';
    if (evidenceOpen && extraFromBox) {
      el.savedExtraInput.value = extraFromBox;
      el.savedExtraWrap.classList.remove('hidden');
    }
    var skippedOpenEvidence = evidenceOpen && !extraFromBox;
    el.evidenceBox.classList.add('hidden');

    // Lưu chạy nền (0ms lag) và chuyển ngay sang đích tiếp theo
    persistCurrentAnswer({
      forceServer: true,
      extraOverrides: skippedOpenEvidence ? { addFlag: 'bo_qua_nhac' } : null
    });
    goForwardAfterCurrent();
  }

  function onSkipEvidence() {
    stopVoiceIfRunning();
    el.evidenceBox.classList.add('hidden');
    // Chuyển trang tức thì (không chờ mạng), đồng bộ cờ bo_qua_nhac chạy nền
    persistCurrentAnswer({ forceServer: true, extraOverrides: { addFlag: 'bo_qua_nhac' } });
    goForwardAfterCurrent();
  }

  function goForwardAfterCurrent() {
    var curQ = getCurrentQuestion();
    var target = computeNextTarget();

    // Khi hoàn thành câu cuối cùng của 1 phần nhỏ (Micro-Chapter), nhẹ nhàng đưa khách về màn Tổng quan để nghỉ hoặc chọn phần tiếp
    if (curQ && !state.returnToReviewMode && target.type === 'question') {
      var curCh = findChapterForCode(curQ.code);
      var nextQ = state.session.questions[target.index];
      var nextCh = nextQ ? findChapterForCode(nextQ.code) : null;
      if (curCh && nextCh && curCh.chapter.id !== nextCh.chapter.id) {
        openHubView('Tuyệt vời! Anh chị đã đi hết Phần ' + curCh.chapter.index + ' (' + curCh.chapter.title + '). Anh chị có thể nghỉ tay, tắt trang bất cứ lúc nào hoặc chọn tiếp Phần ' + nextCh.chapter.index + ' khi thấy thoải mái.');
        return;
      }
    }

    if (target.type === 'question') {
      openQuestionByIndex(target.index);
      return;
    }
    if (target.type === 'branch') {
      showOnly('viewBranch');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    openReviewView();
  }

  function chooseBranch(branch) {
    var prevCount = state.session.questions.length;
    var preloaded = (state.session.branch_preview && state.session.branch_preview[branch]) ||
      (state.activeStage === 1 && prevCount === 0 ? V32_PREWORK_PREVIEW[branch] : null);

    if (preloaded && preloaded.length > 0) {
      // Phản hồi 0ms tức thì: hiển thị ngay bộ câu hỏi của nhánh đã chọn, đồng bộ setBranch chạy nền tuần tự trước mọi saveAnswer
      state.session.client.branch = branch;
      state.session.needs_branch_choice = false;
      state.session.questions = preloaded.slice();
      state.returnToReviewMode = false;
      state.openedUnansweredFromReview = false;
      updateHeaderProgress();
      openQuestionByIndex(Math.min(prevCount, state.session.questions.length - 1));

      state.inFlightCount++;
      setSyncStatus('saving', 'Đang lưu nhánh ' + branch + '...');
      state.syncChain = state.syncChain.then(function () {
        return callApi('setBranch', { branch: branch, round: state.session.round })
          .then(function (updatedSession) {
            if (updatedSession && Array.isArray(updatedSession.questions) && updatedSession.questions.length) {
              var curCode = (getCurrentQuestion() || {}).code;
              state.session = updatedSession;
              Object.keys(updatedSession.responses || {}).forEach(function (code) {
                if (!state.responses[code]) state.responses[code] = updatedSession.responses[code];
              });
              if (curCode) {
                var newIdx = state.session.questions.findIndex(function (q) { return q.code === curCode; });
                if (newIdx !== -1) state.currentIndex = newIdx;
              }
              updateHeaderProgress();
            }
          })
          .catch(function () {
            // Sẽ thử lại khi gửi tiếp hoặc tải lại
          })
          .finally(function () {
            state.inFlightCount = Math.max(0, state.inFlightCount - 1);
            if (state.inFlightCount === 0 && state.pendingQueue.length === 0) {
              setSyncStatus('saved', 'Đã lưu nhánh ' + branch + ' ✓');
            }
          });
      });
      return;
    }

    // Fallback khi chưa có danh sách dự phòng (VD: Buổi 2 chưa có branch_preview từ server)
    el.branchABtn.disabled = true;
    el.branchBBtn.disabled = true;
    setSyncStatus('saving', 'Đang mở nhánh ' + branch + '...');

    callApi('setBranch', { branch: branch, round: state.session.round })
      .then(function (updatedSession) {
        el.branchABtn.disabled = false;
        el.branchBBtn.disabled = false;
        setSyncStatus('saved', 'Đã lưu nhánh ' + branch + ' ✓');

        state.session = updatedSession;
        state.returnToReviewMode = false;
        state.openedUnansweredFromReview = false;
        Object.keys(updatedSession.responses || {}).forEach(function (code) {
          if (!state.responses[code]) state.responses[code] = updatedSession.responses[code];
        });
        updateHeaderProgress();

        openQuestionByIndex(Math.min(prevCount, state.session.questions.length - 1));
      })
      .catch(function (err) {
        el.branchABtn.disabled = false;
        el.branchBBtn.disabled = false;
        alert(err.message || 'Không thể lưu nhánh, anh chị vui lòng thử lại.');
      });
  }

  // ==================== REVIEW & SUBMIT ====================

  function openReviewView() {
    stopVoiceIfRunning();
    state.returnToReviewMode = false;
    state.openedUnansweredFromReview = false;

    var stage = state.activeStage;
    var stageQs = state.session.questions.filter(function (q) { return q.stage === stage; });
    var progress = Logic.computeStageProgress(state.session.questions, state.responses, stage);
    var isStageLocked = state.session.client.stages_locked.indexOf(stage) !== -1;

    el.reviewEyebrow.textContent = 'XEM LẠI TRƯỚC KHI GỬI';
    el.reviewTitle.textContent = txt('Anh chị đã trả lời ' + progress.answered + '/' + progress.total + ' câu');
    el.reviewSub.textContent = txt(progress.remaining > 0
      ? 'Còn ' + progress.remaining + ' câu chưa trả lời — có thể làm nốt ngay, hoặc gửi luôn phần đã chuẩn bị (những câu còn lại sẽ trao đổi trong buổi gặp).'
      : 'Tuyệt vời! Anh chị đã hoàn thành toàn bộ. Rà nhanh một lượt rồi bấm Gửi cho chuyên gia nhé.');

    el.reviewList.innerHTML = stageQs.map(function (q) {
      var globalIdx = state.session.questions.indexOf(q);
      var r = state.responses[q.code];
      var hasAns = Boolean(r && String(r.answer || '').trim());
      var badge = hasAns
        ? '<span class="badge" style="background:var(--success-bg);color:var(--success);">Đã trả lời (' + Logic.countWords(r.answer) + ' từ)</span>'
        : '<span class="badge" style="background:var(--amber-bg);color:var(--amber);">Chưa trả lời</span>';
      var preview = hasAns
        ? '<span class="review-item-a">' + escapeHtml(r.answer) + (r.answer_extra ? '\n[Bổ sung]: ' + escapeHtml(r.answer_extra) : '') + '</span>'
        : '<span class="review-item-a review-empty">Chạm để trả lời câu này →</span>';
      var pos = stageQs.indexOf(q) + 1;

      return '<button type="button" class="review-item' + (hasAns ? '' : ' is-empty') + '" data-index="' + globalIdx + '" data-unanswered="' + (hasAns ? '0' : '1') + '">' +
        '<span class="review-item-head"><span class="review-num">Câu ' + pos + '</span>' + badge + '</span>' +
        '<span class="review-item-q">' + escapeHtml(txt(q.question_self)) + '</span>' +
        preview +
        '</button>';
    }).join('');

    Array.prototype.forEach.call(el.reviewList.querySelectorAll('.review-item'), function (node) {
      node.addEventListener('click', function () {
        state.returnToReviewMode = true;
        state.openedUnansweredFromReview = node.getAttribute('data-unanswered') === '1';
        openQuestionByIndex(parseInt(node.getAttribute('data-index'), 10));
      });
    });

    var consultant = CFG.CONSULTANT_NAME || 'Thuận';
    el.submitStageBtn.disabled = isStageLocked;
    el.submitStageBtn.textContent = isStageLocked ? 'Phần này đã được khóa'
      : (progress.remaining > 0 ? 'Gửi luôn' : 'Gửi cho ' + consultant + ' →');
    el.submitStageBtn.classList.toggle('btn-primary', !(progress.remaining > 0) || isStageLocked);
    el.submitStageBtn.classList.toggle('btn-secondary', progress.remaining > 0 && !isStageLocked);
    el.finishMissingBtn.classList.toggle('hidden', !(progress.remaining > 0) || isStageLocked);
    el.finishMissingBtn.classList.toggle('btn-primary', progress.remaining > 0);
    el.finishMissingBtn.classList.toggle('btn-secondary', false);
    el.finishMissingBtn.textContent = 'Làm nốt ' + progress.remaining + ' câu →';

    showOnly('viewReview');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function onSubmitStage() {
    var stageToSubmit = state.activeStage;
    var roundToSubmit = state.session.round;
    var consultantName = CFG.CONSULTANT_NAME || 'Thuận';

    // Phản hồi 0ms tức thì: chuyển ngay sang màn xác nhận, đồng bộ lưu & gửi xác nhận chạy nền
    el.doneMessage.textContent = 'Cảm ơn ' + getAddressName() + '! Phần chuẩn bị đã được gởi tới ' + consultantName + '.';
    el.doneTimestamp.textContent = 'Đang đồng bộ xác nhận với hệ thống…';
    setSyncStatus('saving', 'Đang gửi xác nhận...');
    showOnly('viewDone');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    function sendSubmitOnce() {
      return state.syncChain
        .then(function () { return flushPendingQueue(); })
        .then(function () {
          return callApi('submitStage', { stage: stageToSubmit, round: roundToSubmit });
        });
    }

    sendSubmitOnce()
      .catch(function () {
        // Thử lại tự động 1 lần nếu có sự cố mạng tạm thời
        return new Promise(function (resolve) { setTimeout(resolve, 1200); }).then(sendSubmitOnce);
      })
      .then(function (res) {
        setSyncStatus('saved', 'Đã gửi ✓');
        el.doneTimestamp.textContent = 'Đã ghi nhận lúc ' + formatTimeVi(res.submitted_at);
      })
      .catch(function (err) {
        setSyncStatus('offline', 'Chưa đồng bộ xong');
        el.doneTimestamp.textContent = 'Kết nối tạm gián đoạn — anh chị vui lòng bấm "Xem lại câu trả lời" và bấm Gửi lại giúp Thuận nhé.';
        alert((err && err.message) || 'Chưa đồng bộ được xác nhận nộp bài do mạng yếu. Câu trả lời của anh chị vẫn được lưu an toàn, anh chị thử bấm gửi lại nhé.');
      });
  }

  // ==================== DRAWER & PROGRESS ====================

  function updateHeaderProgress() {
    if (!state.session) return;
    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    var stageQs = state.session.questions.filter(function (q) { return q.stage === state.activeStage; });
    var curQ = getCurrentQuestion();
    var posInStage = curQ && curQ.stage === state.activeStage ? (stageQs.indexOf(curQ) + 1) : Math.max(1, prog.answered);

    var total = Logic.estimateStageTotal(prog.total, state.session.needs_branch_choice,
      Boolean(state.session.client && state.session.client.branch), state.session.pending_branch_count);
    var onSummaryView = !el.viewReview.classList.contains('hidden') || !el.viewDone.classList.contains('hidden') || !el.viewHub.classList.contains('hidden');
    var chInfo = curQ ? findChapterForCode(curQ.code) : null;
    if (onSummaryView) {
      el.progressPillText.textContent = 'Đã làm ' + prog.answered + '/' + Math.max(1, total);
    } else if (chInfo) {
      el.progressPillText.textContent = 'Phần ' + chInfo.chapter.index + ' · Câu ' + chInfo.posInChapter + '/' + chInfo.chapter.questions.length;
    } else {
      el.progressPillText.textContent = 'Câu ' + Math.max(1, posInStage) + '/' + Math.max(1, total);
    }
    el.progressBarFill.style.width = (total > 0 ? Math.round((prog.answered / total) * 100) : 0) + '%';
  }

  function openDrawer() {
    if (!state.session) return;
    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    el.drawerSummary.textContent = 'Đã làm ' + prog.answered + '/' + prog.total + ' câu';

    var grouped = {};
    var stages = [];
    state.session.questions.forEach(function (q, idx) {
      if (!grouped[q.stage]) {
        grouped[q.stage] = [];
        stages.push(q.stage);
      }
      grouped[q.stage].push({ q: q, idx: idx });
    });

    el.drawerBody.innerHTML = stages.map(function (s) {
      var locked = state.session.client.stages_locked.indexOf(s) !== -1;
      var header = stages.length > 1
        ? '<div class="drawer-stage-title">' + escapeHtml(stageName(s)) + (locked ? ' · 🔒 Chỉ xem' : '') + '</div>'
        : '';
      var items = grouped[s].map(function (entry) {
        var r = state.responses[entry.q.code];
        var hasAns = r && String(r.answer || '').trim();
        var isSkipped = !hasAns && r && r.flags && r.flags.indexOf('lam_sau') !== -1;
        var icon = entry.q.locked ? '🔒' : (hasAns ? '✓' : (isSkipped ? '⏳' : '○'));
        var color = hasAns ? 'color:var(--success);font-weight:700;' : (isSkipped ? 'color:var(--amber);' : 'color:var(--ink-muted);');
        var isCurrent = entry.idx === state.currentIndex ? ' current' : '';
        var qText = txt(entry.q.question_self);
        var shortText = qText.length > 74 ? qText.slice(0, 74) + '…' : qText;

        return '<button class="drawer-item' + isCurrent + '" data-idx="' + entry.idx + '" type="button">' +
          '<span class="drawer-status" style="' + color + '">' + icon + '</span>' +
          '<span class="drawer-item-text">' + escapeHtml(shortText) + '</span>' +
          '</button>';
      }).join('');
      return header + items;
    }).join('');

    Array.prototype.forEach.call(el.drawerBody.querySelectorAll('.drawer-item'), function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-idx'), 10);
        closeDrawer();
        state.returnToReviewMode = false;
        state.openedUnansweredFromReview = false;
        persistCurrentAnswer({ forceServer: false });
        openQuestionByIndex(idx);
      });
    });

    el.drawerBackdrop.classList.remove('hidden');
    el.questionDrawer.classList.remove('hidden');
  }

  function closeDrawer() {
    el.drawerBackdrop.classList.add('hidden');
    el.questionDrawer.classList.add('hidden');
  }

  // ==================== VOICE (ĐA NỀN TẢNG: CHROME, EDGE, SAFARI MAC/IOS, ANDROID + HƯỚNG DẪN DICTATION HỆ THỐNG) ====================

  function detectPlatformInfo() {
    var ua = String(navigator.userAgent || '');
    var isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isAndroid = /Android/i.test(ua);
    var isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;
    var isWin = /Windows/i.test(ua);
    var isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua);
    var isMobile = isIOS || isAndroid;
    return { isIOS: isIOS, isAndroid: isAndroid, isMac: isMac, isWin: isWin, isSafari: isSafari, isMobile: isMobile };
  }

  function getOsDictationTip() {
    var p = detectPlatformInfo();
    if (p.isIOS || p.isAndroid) {
      return 'Trên điện thoại, anh chị chạm vào ô trả lời rồi bấm biểu tượng micro trên bàn phím để nói thành chữ nhanh và chuẩn tiếng Việt nhất.';
    }
    if (p.isMac) {
      return 'Trên máy Mac, anh chị chạm vào ô trả lời rồi bấm phím Fn 2 lần (hoặc chọn Sửa → Bắt đầu đọc chính tả) để nói thành chữ ngay trên mọi trình duyệt.';
    }
    if (p.isWin) {
      return 'Trên Windows, anh chị chạm vào ô trả lời rồi bấm tổ hợp phím Win + H để bật nhập giọng nói hệ thống ngay trên mọi trình duyệt.';
    }
    return 'Anh chị có thể mở trang bằng Chrome/Safari hoặc dùng tính năng nhập giọng nói tích hợp trên bàn phím thiết bị.';
  }

  function setupVoiceAvailability() {
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var inApp = Logic.detectInAppBrowser(navigator.userAgent).isInApp;
    var p = detectPlatformInfo();

    // Hỗ trợ Web Speech API trên Chrome, Edge, Safari macOS, iOS Safari 14.5+ và Android Chrome (trừ trình duyệt nhúng)
    state.speechSupported = Boolean(SpeechRecognition) && !inApp;

    // Luôn hiển thị nút "Nói thành chữ" nhất quán trên mọi nền tảng
    el.voiceBtn.classList.remove('hidden');
    el.extraVoiceBtn.classList.remove('hidden');
    el.savedExtraVoiceBtn.classList.remove('hidden');

    var shortTip = p.isMobile
      ? 'Hoặc bấm micro trên bàn phím điện thoại'
      : (p.isMac ? 'Hoặc bấm phím Fn 2 lần để đọc chính tả' : (p.isWin ? 'Hoặc bấm Win + H để đọc chính tả' : 'Hỗ trợ nói thành chữ'));
    el.mobileMicTip.textContent = shortTip;
    el.extraMobileMicTip.textContent = shortTip;
  }

  function toggleVoiceFor(targetInput, targetBtn, targetLabel) {
    if (state.activeVoiceTarget && state.activeVoiceTarget.btn === targetBtn) {
      state.wantVoiceActive = false;
      stopVoiceIfRunning();
      return;
    }

    if (state.activeVoiceTarget) {
      state.wantVoiceActive = false;
      stopVoiceIfRunning();
    }

    if (!state.speechSupported) {
      el.voiceStatus.textContent = txt(getOsDictationTip());
      el.voiceStatus.classList.remove('hidden');
      targetInput.focus();
      return;
    }

    startVoiceSession(targetInput, targetBtn, targetLabel);
  }

  function startVoiceSession(targetInput, targetBtn, targetLabel) {
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var p = detectPlatformInfo();
    state.wantVoiceActive = true;
    state.activeVoiceTarget = { input: targetInput, btn: targetBtn, label: targetLabel };
    targetBtn.classList.add('recording');
    targetLabel.textContent = 'Đang nghe… (Bấm để dừng)';
    el.voiceStatus.classList.add('hidden');

    var baseText = targetInput.value.trim();
    var committedText = '';

    function launchRecognizer() {
      if (!state.wantVoiceActive) return;
      var rec = new SpeechRecognition();
      rec.lang = 'vi-VN';
      rec.continuous = !p.isSafari && !p.isMobile;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      var sessionFinal = '';

      rec.onstart = function () {
        state.usedVoiceOnCurrent = true;
      };

      rec.onresult = function (event) {
        var interim = '';
        for (var i = event.resultIndex; i < event.results.length; i++) {
          var t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            var prevAll = [baseText, (committedText + sessionFinal).trim()].filter(Boolean).join(' ');
            var formatted = Logic.formatVoiceSegment(t, prevAll);
            if (formatted) sessionFinal += formatted + ' ';
          } else {
            interim += t;
          }
        }
        var combined = [baseText, (committedText + sessionFinal + interim).trim()].filter(Boolean).join(' ');
        targetInput.value = combined;
        updateWordCountDisplay();
      };

      rec.onerror = function (ev) {
        var code = (ev && ev.error) || 'unknown';
        if (code === 'no-speech' && state.wantVoiceActive) {
          return;
        }
        state.wantVoiceActive = false;
        var msg = '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          msg = 'Trình duyệt chưa được cấp quyền micro. Anh chị hãy cho phép Micro trên thanh địa chỉ, hoặc dùng cách nhanh sau: ' + getOsDictationTip();
        } else if (code === 'audio-capture') {
          msg = 'Chưa tìm thấy micro trên thiết bị. Anh chị kiểm tra lại cài đặt âm thanh hoặc gõ trực tiếp nhé.';
        } else if (code === 'network') {
          msg = 'Trình duyệt này đang chặn dịch vụ nhận diện giọng nói trực tuyến. ' + getOsDictationTip();
        } else {
          msg = 'Chưa thu được giọng nói trên trình duyệt này. ' + getOsDictationTip();
        }
        el.voiceStatus.textContent = txt(msg);
        el.voiceStatus.classList.remove('hidden');
        stopVoiceIfRunning();
      };

      rec.onend = function () {
        if (sessionFinal) {
          committedText += sessionFinal;
          sessionFinal = '';
        }
        if (state.wantVoiceActive && state.activeVoiceTarget && state.activeVoiceTarget.btn === targetBtn) {
          try {
            setTimeout(launchRecognizer, 120);
            return;
          } catch (e) {}
        }
        resetVoiceButtonState();
        if (targetInput === el.answerInput || targetInput === el.savedExtraInput) {
          scheduleDualSave();
        }
      };

      state.recognition = rec;
      try {
        rec.start();
      } catch (e) {
        state.wantVoiceActive = false;
        el.voiceStatus.textContent = txt('Chưa khởi động được micro trên trình duyệt này. ' + getOsDictationTip());
        el.voiceStatus.classList.remove('hidden');
        stopVoiceIfRunning();
      }
    }

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && !p.isIOS) {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(function (stream) {
          try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          launchRecognizer();
        })
        .catch(function () {
          state.wantVoiceActive = false;
          el.voiceStatus.textContent = txt('Trình duyệt chưa được cấp quyền micro. Anh chị hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để bật Micro, hoặc dùng cách nhanh: ' + getOsDictationTip());
          el.voiceStatus.classList.remove('hidden');
          stopVoiceIfRunning();
        });
    } else {
      launchRecognizer();
    }
  }

  function resetVoiceButtonState() {
    state.wantVoiceActive = false;
    if (state.activeVoiceTarget) {
      state.activeVoiceTarget.btn.classList.remove('recording');
      state.activeVoiceTarget.label.textContent = 'Nói thành chữ';
      state.activeVoiceTarget = null;
    }
  }

  function stopVoiceIfRunning() {
    state.wantVoiceActive = false;
    if (state.recognition && state.activeVoiceTarget) {
      try { state.recognition.stop(); } catch (e) {}
    }
    resetVoiceButtonState();
  }

  // ==================== LOCAL STORAGE & OFFLINE QUEUE ====================

  function draftStorageKey(code) {
    var cid = state.session ? state.session.client.client_id : 'anon';
    var rd = state.session ? state.session.round : 'R1';
    return 'thcn_draft_' + cid + '_' + rd + '_' + code;
  }

  function queueStorageKey() {
    var cid = state.session ? state.session.client.client_id : 'anon';
    return 'thcn_queue_' + cid;
  }

  function saveDraftToLocalStorage(code) {
    try {
      var rec = state.responses[code];
      if (rec) {
        localStorage.setItem(draftStorageKey(code), JSON.stringify(rec));
        saveDraftToIdb(code, rec);
      }
    } catch (e) {}
  }

  function removeDraftFromLocalStorage(code) {
    try { localStorage.removeItem(draftStorageKey(code)); } catch (e) {}
    removeDraftFromIdb(code);
  }

  // Lớp dự phòng IndexedDB (chống mất nháp trên iOS Safari / WebView khi localStorage bị hạn chế)
  function openIdb(cb) {
    try {
      if (!window.indexedDB) return;
      var req = window.indexedDB.open('thcn_backup_db', 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
      };
      req.onsuccess = function () { cb(req.result); };
    } catch (e) {}
  }

  function saveDraftToIdb(code, rec) {
    openIdb(function (db) {
      try {
        var tx = db.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').put(rec, draftStorageKey(code));
      } catch (e) {}
    });
  }

  function removeDraftFromIdb(code) {
    openIdb(function (db) {
      try {
        var tx = db.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').delete(draftStorageKey(code));
      } catch (e) {}
    });
  }

  function restoreDraftsFromIdb(onMerged) {
    if (!state.session) return;
    openIdb(function (db) {
      try {
        var tx = db.transaction('drafts', 'readonly');
        var store = tx.objectStore('drafts');
        var mergedAny = false;
        state.session.questions.forEach(function (q) {
          if (q.locked) return;
          var key = draftStorageKey(q.code);
          var getReq = store.get(key);
          getReq.onsuccess = function () {
            var draft = getReq.result;
            if (!draft || !draft.answer) return;
            var cur = state.responses[q.code];
            if (!cur || !cur.updated_at || (draft.updated_at && draft.updated_at > cur.updated_at)) {
              state.responses[q.code] = draft;
              queueOfflineSave(draft);
              mergedAny = true;
            }
          };
        });
        tx.oncomplete = function () {
          if (mergedAny) {
            if (onMerged) onMerged();
            if (navigator.onLine) flushPendingQueue();
          }
        };
      } catch (e) {}
    });
  }

  function sendAnswerBeacon(record) {
    try {
      if (!CFG.API_URL || !state.token || !record) return;
      var payload = JSON.stringify({
        action: 'saveAnswer',
        token: state.token,
        payload: record
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(CFG.API_URL, new Blob([payload], { type: 'text/plain' }));
      } else {
        fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: payload, keepalive: true });
      }
    } catch (e) {}
  }

  function saveQueueToLocalStorage() {
    try { localStorage.setItem(queueStorageKey(), JSON.stringify(state.pendingQueue)); } catch (e) {}
  }

  function queueOfflineSave(record) {
    state.pendingQueue = Logic.enqueuePendingSave(state.pendingQueue, record);
    saveQueueToLocalStorage();
    setSyncStatus('offline', 'Chờ mạng (' + state.pendingQueue.length + ' câu) — giữ trang để tự gửi');
  }

  function restoreLocalDraftsAndQueue() {
    try {
      var qRaw = localStorage.getItem(queueStorageKey());
      state.pendingQueue = qRaw ? JSON.parse(qRaw) : [];
    } catch (e) {
      state.pendingQueue = [];
    }

    state.session.questions.forEach(function (q) {
      if (q.locked) return;
      try {
        var raw = localStorage.getItem(draftStorageKey(q.code));
        if (!raw) return;
        var draft = JSON.parse(raw);
        var serverRec = state.responses[q.code];
        if (!serverRec || !serverRec.updated_at || (draft.updated_at && draft.updated_at > serverRec.updated_at)) {
          state.responses[q.code] = draft;
        }
      } catch (e) {}
    });
  }

  function flushPendingQueue() {
    if (state.isFlushing || !state.pendingQueue.length || !navigator.onLine) {
      return Promise.resolve();
    }
    state.isFlushing = true;
    setSyncStatus('saving', 'Đang đồng bộ ' + state.pendingQueue.length + ' câu...');

    var items = state.pendingQueue.slice();
    var chain = Promise.resolve();
    items.forEach(function (rec) {
      chain = chain.then(function () {
        return callApi('saveAnswer', rec).then(function () {
          state.lastSavedHashByCode[rec.code] = hashResponse(rec);
          removeDraftFromLocalStorage(rec.code);
          state.pendingQueue = Logic.dequeuePendingSave(state.pendingQueue, rec.code, rec.round);
          saveQueueToLocalStorage();
        });
      });
    });

    return chain.then(function () {
      state.isFlushing = false;
      setSyncStatus('saved', 'Đã đồng bộ tất cả ✓');
    }).catch(function () {
      state.isFlushing = false;
      setSyncStatus('offline', 'Chờ mạng (' + state.pendingQueue.length + ' câu)');
    });
  }

  // ==================== UTILITIES ====================

  function setSyncStatus(kind, text) {
    el.syncBadge.className = 'sync-badge sync-' + kind;
    el.syncBadge.textContent = text;
  }

  function stageName(stage) {
    return txt(Logic.stageTitle(state.session && state.session.stage_titles, stage));
  }

  // ==================== BÁO CÁO CHẨN ĐOÁN & LỰA CHỌN CỦA KHÁCH ====================

  /** Có phần mới (vd: Buổi 3) đang mở, chưa khóa, nằm sau phạm vi báo cáo → ưu tiên cho khách trả lời tiếp. */
  function hasStageAfterReport() {
    var rep = state.session && state.session.report;
    if (!rep) return false;
    var scope = parseInt(rep.scope_max_stage, 10) || 4;
    var st = state.activeStage;
    if (st <= scope) return false;
    if (state.session.client.stages_locked.indexOf(st) !== -1) return false;
    return state.session.questions.some(function (q) { return q.stage === st; });
  }

  function renderReportView() {
    var rep = state.session.report;
    var showContinue = hasStageAfterReport();
    el.reportContinueBtn.classList.toggle('hidden', !showContinue);
    if (showContinue) el.reportContinueBtn.textContent = 'Tiếp tục: ' + stageName(state.activeStage) + ' →';
    el.reportTitle.textContent = txt(rep.title || 'Báo cáo chẩn đoán');
    el.reportMeta.textContent = rep.sent_at ? ('Gửi lúc ' + formatTimeVi(rep.sent_at)) : '';
    el.reportBody.innerHTML = Logic.renderMarkdown(rep.content || '');
    renderDecisionButtons();
    showOnly('viewReport');
    window.scrollTo({ top: 0 });
  }

  function renderDecisionButtons() {
    var rep = state.session.report;
    var chosen = rep.decision || '';
    el.reportDecisionBtns.innerHTML = (rep.options || []).map(function (o) {
      return '<button type="button" class="btn ' + (o.key === chosen ? 'btn-primary' : 'btn-secondary') +
        ' decision-btn" data-decision="' + escapeHtml(o.key) + '">' + escapeHtml(txt(o.label)) + '</button>';
    }).join('');
    var label = '';
    (rep.options || []).forEach(function (o) { if (o.key === chosen) label = o.label; });
    el.reportDecisionDone.classList.toggle('hidden', !chosen);
    el.reportDecisionDone.textContent = chosen ? ('Đã ghi nhận: ' + txt(label) + '. Có thể đổi lựa chọn bất cứ lúc nào.') : '';
  }

  function onDecisionClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-decision]') : null;
    if (!btn) return;
    var key = btn.getAttribute('data-decision');
    Array.prototype.forEach.call(el.reportDecisionBtns.querySelectorAll('button'), function (b) { b.disabled = true; });
    callApi('recordDecision', { decision: key })
      .then(function () {
        state.session.report.decision = key;
        renderDecisionButtons();
      })
      .catch(function (err) {
        renderDecisionButtons();
        alert(err.message || 'Chưa ghi nhận được lựa chọn, anh chị vui lòng bấm lại.');
      });
  }

  function showOnly(viewId) {
    ['viewLoading', 'viewError', 'viewWelcome', 'viewHub', 'viewQuestion', 'viewBranch', 'viewReview', 'viewDone', 'viewReport'].forEach(function (id) {
      if (el[id]) el[id].classList.toggle('hidden', id !== viewId);
    });
    document.body.classList.toggle('printing-report', viewId === 'viewReport');
  }

  function showError(icon, title, message, opts) {
    var o = opts || {};
    el.appHeader.classList.add('hidden');
    el.errorIcon.textContent = icon;
    el.errorTitle.textContent = title;
    el.errorMessage.textContent = message;
    el.retryBtn.classList.toggle('hidden', !o.retry);
    el.errorHelp.classList.toggle('hidden', !o.help);
    showOnly('viewError');
  }

  function hashResponse(r) {
    return JSON.stringify([r.answer || '', r.answer_extra || '', r.input_mode || '', r.flags || []]);
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function formatTimeVi(iso) {
    try {
      return new Date(iso).toLocaleString('vi-VN');
    } catch (e) {
      return iso || '';
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
