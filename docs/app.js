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
    'Thuận rất vui được đồng hành cùng anh chị trong hành trình khám phá và phát triển thương hiệu cá nhân.\n\n' +
    'Anh chị vui lòng dành khoảng 5–10 phút để chia sẻ một số thông tin cần thiết. Điều này giúp chúng ta có một buổi trao đổi sâu sắc và hiệu quả hơn.';

  var STAGE3_WELCOME_INTRO =
    'Chúng ta sẽ dành buổi trò chuyện này để cùng tìm hiểu rõ hơn về năng lực và định hướng phát triển của anh chị. ' +
    'Anh chị cứ thoải mái chia sẻ góc nhìn và trải nghiệm thực tế của mình, vì ở đây không có câu trả lời đúng hay sai, không có bất kì sự phán xét nào. ' +
    'Mục tiêu chung của chúng ta là làm rõ những giá trị anh chị đang có hoặc chưa được khám phá và chuyển hoá thành cơ hội để phát triển trong thời gian tới.';

  var RETURN_WELCOME_QUOTE = 'Hành trình vạn dặm bắt đầu từ một bước chân.';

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
    flushPromise: null, // đợt gửi lại đang chạy (nếu có)
    flushError: null,
    rejectedCodes: {}, // câu máy chủ không nhận (phần đã khóa, câu đã gỡ)
    retryTimer: null,
    retryCount: 0,
    submitting: false,
    syncChain: Promise.resolve(),
    inFlightCount: 0,
    speechSupported: false,
    wantVoiceActive: false,
    activeVoiceTarget: null, // { input, btn, label }
    voiceSession: null, // lượt thu đang mở, kể cả khi vừa bấm dừng và còn chờ kết quả cuối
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
      showError('!', 'Chưa cấu hình API_URL', 'Chuyên gia chưa dán đường dẫn Google Apps Script Web App vào file docs/config.js.');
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
      'viewWelcome', 'welcomeGreeting', 'welcomeIntro', 'welcomeIntroCta',
      'welcomeCount', 'welcomeDuration', 'welcomeDeadlineBox', 'welcomeDeadline',
      'welcomePrevSummary', 'welcomePrevSummaryBody',
      'drawerPrevSummary', 'drawerPrevSummaryBody',
      'consentNote', 'consentText', 'startBtn',
      'viewHub', 'hubBanner', 'hubOverallStat', 'hubChapters', 'hubToReviewBtn',
      'viewChapterDone', 'chapterDoneTitle', 'chapterDoneNote', 'chapterNextKicker', 'chapterNextTitle', 'chapterNextDesc', 'chapterNextBtn',
      'viewQuestion', 'qPartLabel', 'qPartTitle', 'qNav', 'pauseToast', 'lockedNotice', 'qTurn', 'qNumber', 'qOpening',
      'qContextEcho', 'qContextEchoLabel', 'qContextEchoText', 'qTitle', 'qNotes',
      'qHintBox', 'qHintText', 'qProbesBox', 'qProbesList',
      'answerTurn', 'choiceList', 'answerBox', 'answerBar', 'answerInput', 'voiceBtn', 'voiceBtnLabel', 'wordCountLabel', 'voiceStatus',
      'savedExtraLabel', 'evidenceBox', 'evidenceSaid', 'editAnswerBtn', 'evidenceQuestion', 'extraInput', 'extraVoiceBtn', 'extraVoiceBtnLabel',
      'skipEvidenceBtn',
      'savedExtraWrap', 'savedExtraInput', 'savedExtraToolbar', 'savedExtraVoiceBtn', 'savedExtraVoiceBtnLabel',
      'prevBtn', 'skipBtn', 'pauseBtn', 'reviewNav', 'reviewPrevBtn', 'reviewNextBtn', 'nextBtn',
      'viewBranch', 'branchABtn', 'branchBBtn',
      'viewReview', 'reviewTitle', 'reviewSub', 'reviewList', 'backFromReviewBtn', 'submitStageBtn', 'finishMissingBtn',
      'viewDone', 'doneTimestamp', 'doneMain', 'sendState', 'sendSpinner', 'sendTitle', 'sendText', 'sendActions', 'resendBtn', 'sendBackBtn', 'reopenReviewBtn',
      'doneKicker', 'doneBodyOnline', 'doneBodyMeet', 'doneEdit', 'doneEditUntil', 'doneEditBtn', 'doneActions',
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
    el.extraInput.addEventListener('input', onSavedExtraInput);
    el.editAnswerBtn.addEventListener('click', onEditAnswer);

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
    el.pauseBtn.addEventListener('click', onPauseInterview);
    el.reviewPrevBtn.addEventListener('click', function () { openReviewNeighbor(-1); });
    el.reviewNextBtn.addEventListener('click', function () { openReviewNeighbor(1); });
    el.nextBtn.addEventListener('click', onNextQuestion);
    if (el.hubToReviewBtn) {
      el.hubToReviewBtn.addEventListener('click', openReviewView);
    }

    // Lưu khẩn đa nền tảng khi khách đóng tab, chuyển app (iOS/Android) hoặc ẩn trình duyệt
    var leaveSentHash = '';
    function flushBeforeLeave() {
      if (!state.session) return;
      var q = getCurrentQuestion();
      if (!q || q.locked || el.viewQuestion.classList.contains('hidden')) return;

      var previous = state.responses[q.code];
      var rec = captureCurrentIntoState();
      var saved = JSON.parse(state.lastSavedHashByCode[q.code] || '["",""]');
      // Chưa gõ gì hoặc chữ không đổi so với bản đã lưu: giữ nguyên, không gửi đè
      if ((!rec.answer && !rec.answer_extra) || (saved[0] === rec.answer && saved[1] === rec.answer_extra)) {
        if (previous) state.responses[q.code] = previous;
        else delete state.responses[q.code];
        return;
      }

      saveDraftToLocalStorage(q.code);
      // visibilitychange và pagehide thường nổ liền nhau -> chỉ gửi một lần
      var sentHash = q.code + hashResponse(rec);
      if (sentHash === leaveSentHash) return;
      leaveSentHash = sentHash;
      sendAnswerBeacon(rec);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushBeforeLeave();
      else leaveSentHash = '';
    });
    window.addEventListener('pagehide', flushBeforeLeave);
    var lastWidth = window.innerWidth;
    window.addEventListener('resize', function () {
      // Bàn phím điện thoại chỉ đổi chiều cao: không kéo trang. Đổi độ rộng thì chữ xuống dòng lại, phải đặt lại vị trí.
      var widthChanged = window.innerWidth !== lastWidth;
      lastWidth = window.innerWidth;
      if (widthChanged && document.body.classList.contains('asking')) showFromQuestion();
      else fitAnswerBoxes();
    });

    el.skipEvidenceBtn.addEventListener('click', onSkipEvidence);

    el.branchABtn.addEventListener('click', function () { chooseBranch('A'); });
    el.branchBBtn.addEventListener('click', function () { chooseBranch('B'); });

    el.backFromReviewBtn.addEventListener('click', function () {
      if (isActiveStageSubmitted()) {
        if (state.session.report && !hasStageAfterReport()) {
          renderReportView();
        } else {
          showOnly('viewDone');
          updateHeaderProgress();
          window.scrollTo(0, 0);
        }
        return;
      }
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
    el.doneEditBtn.addEventListener('click', function () {
      Logic.closeExpiredStages(state.session, Date.now()); // trang để mở qua hạn
      if (isActiveStageLocked()) renderDoneExtras();
      else openReviewView();
    });
    el.sendBackBtn.addEventListener('click', function () { clearPendingSubmit(); openReviewView(); });
    el.resendBtn.addEventListener('click', function () { if (!state.submitting) sendStage(state.activeStage, state.session.round); });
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

    window.addEventListener('online', function () {
      var unsent = state.session && !state.submitting && !el.viewDone.classList.contains('hidden') && readPendingSubmit();
      if (unsent) sendStage(unsent.stage, unsent.round);
      else if (state.session) flushPendingQueue();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.session) {
        flushPendingQueue();
      }
    });
    window.addEventListener('beforeunload', function (e) {
      if (state.submitting || state.inFlightCount > 0 || state.pendingQueue.length > 0) {
        e.preventDefault();
        e.returnValue = 'Hệ thống đang lưu câu trả lời của anh chị. Vui lòng chờ vài giây trước khi đóng trang.';
        return e.returnValue;
      }
    });
    ['click', 'input', 'keydown'].forEach(function (type) {
      document.addEventListener(type, function () { state.touched = true; }, true);
    });
    window.addEventListener('pagehide', rememberSession);
    window.addEventListener('offline', function () { setSyncStatus('offline', 'Mất mạng, đã giữ trên máy'); });
  }

  // ==================== NETWORK / API LAYER ====================

  function callApi(action, payload, opts) {
    // Mạng chập chờn có thể treo mãi không trả lời: quá 45 giây thì coi như rớt để còn gửi lại
    var abort = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (abort) abort.abort(); }, 45000);
    return fetch(CFG.API_URL, {
      method: 'POST',
      signal: abort ? abort.signal : undefined,
      keepalive: Boolean(opts && opts.keepalive), // khách đóng trang ngay sau khi bấm gửi thì yêu cầu vẫn đi tiếp
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: action,
        token: state.token,
        payload: payload || {}
      })
    }).then(function (resp) { return resp.text(); }).catch(function () {
      throw new Error('Mạng đang yếu nên chưa kết nối được.');
    }).finally(function () { clearTimeout(timer); }).then(function (txt) {
      var data;
      try {
        data = JSON.parse(txt);
      } catch (err) {
        throw new Error('Hệ thống đang bận.');
      }
      if (!data || !data.ok) {
        var e = new Error((data && data.error) || 'Có lỗi xảy ra khi kết nối.');
        e.code = data && data.code;
        e.missing = (data && data.missing) || [];
        throw e;
      }
      return data.data;
    });
  }

  function loadLiveSession() {
    var remembered = readRememberedSession();
    if (remembered) {
      // Khách quay lại: hiện ngay bản lần trước, bản mới từ máy chủ ghép vào sau vài giây
      hydrateSession(remembered);
      state.touched = false;
      state.openedHashes = {};
      Object.keys(state.responses).forEach(function (code) { state.openedHashes[code] = hashResponse(state.responses[code]); });
      refreshRemembered([3000, 10000, 30000]);
      return;
    }
    showOnly('viewLoading');
    callApi('getSession', {})
      .then(function (sessionData) {
        hydrateSession(sessionData);
        rememberSession();
      })
      .catch(showLoadError);
  }

  function isFatalLoadError(err) {
    return Boolean(err) && (err.code === 'NOT_FOUND' || err.code === 'INVALID_TOKEN' || err.code === 'SESSION_CLOSED');
  }

  function showLoadError(err) {
    var fatal = isFatalLoadError(err);
    var closed = err.code === 'SESSION_CLOSED';
    if (fatal) {
      state.linkDead = true; // rời trang sau đó cũng không ghi lại bản nhớ
      forgetSession();
      try { sessionStorage.removeItem('thcn_active_token'); } catch (e) {}
    }
    var title = closed ? 'Phiên phỏng vấn đã đóng'
      : (fatal ? 'Đường link chưa đúng hoặc đã hết hạn' : 'Chưa kết nối được máy chủ');
    showError(closed ? '✓' : '!', title, err.message || 'Anh chị vui lòng kiểm tra kết nối mạng rồi thử lại.', { retry: !fatal, help: !closed });
  }

  // ==================== NHỚ PHIÊN TRÊN MÁY KHÁCH (mở lại là hiện ngay) ====================

  var REMEMBER_DAYS = 14;

  /** Không đưa mã link vào tên khóa, chỉ dùng số rút gọn của nó. */
  function rememberKey() {
    var h = 5381;
    for (var i = 0; i < state.token.length; i++) h = ((h * 33) ^ state.token.charCodeAt(i)) >>> 0;
    return 'thcn_session_' + h.toString(36);
  }

  /** Chỉ nhớ những câu máy chủ đã nhận; câu chưa gửi nằm trong bản nháp và hàng đợi như trước. */
  function rememberSession() {
    var s = state.session;
    if (!s || state.linkDead || !s.client.has_consented || s.needs_branch_choice || readPendingBranch()) return;
    var saved = {};
    Object.keys(state.responses).forEach(function (code) {
      var r = state.responses[code];
      if (state.lastSavedHashByCode[code] === hashResponse(r)) saved[code] = r;
    });
    try { localStorage.setItem(rememberKey(), JSON.stringify({ t: Date.now(), s: Object.assign({}, s, { responses: saved }) })); } catch (e) {}
  }

  function forgetSession() { try { localStorage.removeItem(rememberKey()); } catch (e) {} }

  function readRememberedSession() {
    try {
      var kept = JSON.parse(localStorage.getItem(rememberKey()));
      if (!kept || Date.now() - kept.t > REMEMBER_DAYS * 864e5 || !kept.s.client || !kept.s.questions.length) return null;
      // Còn việc dở dang từ lần trước thì lấy bản máy chủ trước rồi mới gửi tiếp
      var cid = kept.s.client.client_id;
      var unfinished = ['thcn_submit_pending_', 'thcn_branch_pending_', 'thcn_consent_pending_'].some(function (k) { return localStorage.getItem(k + cid); }) ||
        JSON.parse(localStorage.getItem('thcn_queue_' + cid) || '[]').length;
      return unfinished ? null : kept.s;
    } catch (e) {
      return null;
    }
  }

  function refreshRemembered(delays) {
    callApi('getSession', {}).then(function (fresh) {
      applyFresh(fresh);
      rememberSession();
    }).catch(function (err) {
      if (isFatalLoadError(err)) {
        stopVoiceIfRunning();
        showLoadError(err);
      } else if (delays.length) {
        setTimeout(function () { refreshRemembered(delays.slice(1)); }, delays[0]);
      }
    });
  }

  function sessionShape(s) {
    return JSON.stringify([s.client, s.round, s.needs_branch_choice, s.stage_titles, s.report, s.questions, s.submitted_stages, s.edit_until, s.approved_summaries]);
  }

  /** Ghép bản mới vào màn đang mở. Khách chưa chạm gì thì vẽ lại thoải mái; đang làm dở thì không được giật màn hay mất chữ. */
  function applyFresh(fresh) {
    Logic.closeExpiredStages(fresh, Date.now());
    var theirs = fresh.responses || {};
    function differs(code) { return hashResponse(state.responses[code] || {}) !== hashResponse(theirs[code] || {}); }
    var changed = Object.keys(Object.assign({}, state.responses, theirs)).filter(differs);
    if (!changed.length && sessionShape(fresh) === sessionShape(state.session)) return;
    if (!state.touched) { hydrateSession(fresh); return; }
    // Thuận vừa đổi hình thức online hoặc gặp trực tiếp: các phần được ghép lại nên phải dựng lại màn, bản nháp vẫn còn trên máy
    if ((fresh.client.format || 'meet') !== (state.session.client.format || 'meet') && !state.submitting) { hydrateSession(fresh); return; }

    // Khách vừa gửi bài hoặc đổi hướng trong lúc chờ: trạng thái trên máy mới hơn bản vừa tải
    if (state.submitting || state.submittedHere || readPendingBranch() || fresh.needs_branch_choice !== state.session.needs_branch_choice) return;
    var stage = state.activeStage;
    var lockedHere = state.session.client.stages_locked.indexOf(stage) !== -1;
    if (!lockedHere && fresh.client.stages_locked.indexOf(stage) !== -1) { onLockedElsewhere(stage); return; }
    if (lockedHere && fresh.client.stages_locked.indexOf(stage) === -1) { hydrateSession(fresh); return; } // Thuận vừa mở lại phần này

    var current = getCurrentQuestion() || {};
    changed.forEach(function (code) {
      var editedHere = hashResponse(state.responses[code] || {}) !== (state.openedHashes[code] || hashResponse({}));
      if (editedHere || !theirs[code]) return;
      if (code === current.code && !el.viewQuestion.classList.contains('hidden')) return; // đang xem hoặc đang gõ câu này
      state.responses[code] = Object.assign({}, theirs[code]);
      state.lastSavedHashByCode[code] = hashResponse(state.responses[code]);
    });
    state.session = fresh;
    var idx = fresh.questions.findIndex(function (q) { return q.code === current.code; });
    if (idx !== -1) state.currentIndex = idx;
    updateHeaderProgress();
    if (!el.viewHub.classList.contains('hidden')) openHubView('');
  }

  function hydrateSession(sessionData) {
    state.session = Logic.closeExpiredStages(sessionData, Date.now());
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
    restorePendingBranch();
    setupVoiceAvailability();
    personalizeStaticDom();
    renderPreviousSummaries();
    el.appHeader.classList.remove('hidden');
    updateHeaderProgress();

    var gate = getChapterGate();
    var showDoneScreen = isActiveStageSubmitted() && (isActiveStageLocked() || (gate ? gate.allDone : isOnlineFormat()));

    if (sessionData.report && sessionData.client.has_consented && !hasStageAfterReport()) {
      // Chuyên gia đã duyệt gửi báo cáo chẩn đoán -> mở thẳng báo cáo
      renderReportView();
    } else if (showDoneScreen) {
      // Đã nộp và khoá (hoặc đã nộp đủ mọi phần nhỏ) -> hiện màn cảm ơn
      setSendState('done', 'Đã ghi nhận lúc ' + formatTimeVi(sessionData.submitted_stages[String(state.activeStage)]));
      showOnly('viewDone');
      updateHeaderProgress();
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

    var unsent = readPendingSubmit();
    if (unsent && unsent.stage === state.activeStage && !isActiveStageLocked() && !sessionData.submitted_stages[String(unsent.stage)]) {
      // Lần trước khách đã bấm gửi nhưng đóng trang khi chưa gửi xong: gửi tiếp giúp khách
      sendStage(unsent.stage, unsent.round);
    } else {
      clearPendingSubmit();
      if (state.pendingQueue.length > 0 && navigator.onLine) flushPendingQueue();
    }
  }

  function findFirstUnansweredIndex(stage) {
    var qs = state.session.questions;
    for (var i = 0; i < qs.length; i++) {
      if (qs[i].stage !== stage || !isShownNow(qs[i])) continue;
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
    var stageQs = state.session.questions.filter(function (q) { return q.stage === state.activeStage && isShownNow(q); });
    var count = Logic.estimateStageTotal(stageQs.length, state.session.needs_branch_choice, Boolean(client.branch), state.session.pending_branch_count);
    var minMins = Math.max(5, round5(count * 1.5));
    var maxMins = Math.max(10, round5(count * 2.5));
    function round5(n) { return Math.round(n / 5) * 5; }

    // Bài online đã đọc lời mở đầu ở lần đầu; khách gặp trực tiếp chỉ gặp lời này khi sang Phần 2
    var showQuote = returning && (client.format === 'online' || state.activeStage !== 2);
    if (returning) {
      var opened = state.activeStage > 2 && isFreshlyOpenedStage() ? partLabel(state.activeStage) + ' đã mở. ' : '';
      el.welcomeGreeting.textContent = txt('Mến chào anh chị đã quay trở lại!');
      el.welcomeIntro.textContent = txt(showQuote ? RETURN_WELCOME_QUOTE : STAGE3_WELCOME_INTRO);
      el.welcomeIntroCta.textContent = txt(opened + 'Anh chị bấm vào bên dưới để tiếp tục hành trình anh chị nhé!');
      if (el.welcomePrevSummary) el.welcomePrevSummary.open = true;
    } else {
      el.welcomeGreeting.textContent = txt('Mến chào anh chị!');
      el.welcomeIntro.textContent = txt(client.intro || DEFAULT_WELCOME_INTRO);
      el.welcomeIntroCta.textContent = txt('Anh chị bấm vào bên dưới để bắt đầu hành trình anh chị nhé!');
    }
    el.welcomeIntro.classList.toggle('hero-intro--quote', showQuote);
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
    el.startBtn.textContent = returning ? 'Tiếp tục hành trình' : 'Đồng ý & Bắt đầu →';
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

  /** Câu tầm nhìn chỉ tính vào bài khi khách đã chọn chia sẻ ở câu lọc. */
  function isShownNow(q) { return Logic.isShown(q, state.responses); }

  // ==================== MICRO-CHAPTER HUB (CHIA PHẦN NHỎ THONG THẢ) ====================

  function getActiveStageChapters() {
    if (!state.session) return [];
    var stageQs = state.session.questions.filter(function (q) { return q.stage === state.activeStage && isShownNow(q); });
    return Logic.groupQuestionsIntoChapters(stageQs);
  }

  function findChapterForCode(code) {
    var chs = getActiveStageChapters();
    for (var i = 0; i < chs.length; i++) {
      for (var j = 0; j < chs[i].questions.length; j++) {
        if (chs[i].questions[j].code === code) {
          return { chapter: chs[i], posInChapter: j + 1 };
        }
      }
    }
    return null;
  }

  function isActiveStageLocked() {
    return state.session.client.stages_locked.indexOf(state.activeStage) !== -1;
  }

  function isActiveStageSubmitted() {
    return Boolean(state.session.submitted_stages && state.session.submitted_stages[String(state.activeStage)]);
  }

  /** Tiến độ các phần nhỏ của giai đoạn đang làm; null khi giai đoạn không chia phần hoặc đã khoá (chỉ xem). */
  function getChapterGate() {
    if (!state.session || isActiveStageLocked()) return null;
    var chs = getActiveStageChapters();
    return chs.length ? Logic.computeChapterProgress(chs, state.responses) : null;
  }

  /** Câu thuộc phần chưa mở khoá thì chưa hiện cho khách (mục lục, màn xem lại). */
  function isQuestionRevealed(q, gate) {
    if (!isShownNow(q)) return false;
    if (!gate || q.stage !== state.activeStage) return true;
    return gate.items.some(function (it) { return it.unlocked && it.chapter.questions.indexOf(q) !== -1; });
  }

  function needsBranchNow() {
    return Boolean(state.session.needs_branch_choice) && !state.session.client.branch;
  }

  function openChapter(ch) {
    state.returnToReviewMode = false;
    state.openedUnansweredFromReview = false;
    if (resumeFollowUp()) return;
    var target = ch.questions.filter(function (q) {
      var r = state.responses[q.code];
      return !(r && String(r.answer || '').trim());
    })[0] || ch.questions[0];
    openQuestionByIndex(state.session.questions.indexOf(target));
  }

  function openHubView(message) {
    stopVoiceIfRunning();
    var gate = getChapterGate();
    if (!gate) {
      openQuestionByIndex(findFirstUnansweredIndex(state.activeStage));
      return;
    }
    if (gate.allDone && needsBranchNow()) {
      showOnly('viewBranch');
      return;
    }
    el.hubBanner.textContent = txt(message || '');
    el.hubBanner.classList.toggle('hidden', !message);

    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    el.hubOverallStat.textContent = prog.answered + '/' + prog.total + ' câu';

    if (gate.allDone) {
      el.hubChapters.innerHTML = '<div class="hub-chapter-item is-done is-static">' +
        '<div class="hub-chapter-main">' +
          '<div class="hub-chapter-title">' + escapeHtml(txt('Anh chị đã hoàn thành cả ' + gate.items.length + ' phần')) + '</div>' +
          '<p class="hub-chapter-desc">' + escapeHtml(txt('Anh chị xem lại một lượt rồi bấm gửi nhé.')) + '</p>' +
        '</div></div>';
    } else {
      var cur = gate.items[gate.currentPos];
      var ch = cur.chapter;
      el.hubChapters.innerHTML = '<button type="button" class="hub-chapter-item is-next">' +
        '<div class="hub-chapter-main">' +
          '<div class="hub-chapter-kicker">Chặng ' + ch.index + '</div>' +
          '<div class="hub-chapter-title">' + escapeHtml(txt(ch.title)) + '</div>' +
          '<p class="hub-chapter-desc">' + escapeHtml(txt(ch.subtitle)) + '</p>' +
        '</div>' +
        '<div class="hub-chapter-foot">' +
          '<span class="hub-chapter-meta">' + (cur.answered > 0 ? 'Đã trả lời ' + cur.answered + '/' + cur.total + ' câu' : cur.total + ' câu, khoảng ' + ch.estMinutes + ' phút') + '</span>' +
          '<span class="hub-chapter-action">' + (cur.answered > 0 ? 'Làm tiếp →' : 'Bắt đầu →') + '</span>' +
        '</div>' +
      '</button>';
      el.hubChapters.querySelector('button').addEventListener('click', function () { openChapter(ch); });
    }

    el.hubToReviewBtn.textContent = 'Xem lại & Gửi cho ' + (CFG.CONSULTANT_NAME || 'Thuận') + ' →';
    el.hubToReviewBtn.classList.toggle('hidden', !gate.allDone);

    showOnly('viewHub');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openChapterDoneView(ch, next) {
    stopVoiceIfRunning();
    el.chapterDoneTitle.innerHTML = escapeHtml(txt('Anh chị đã hoàn thành')) + ' <strong>Chặng ' + ch.index + '</strong>';
    el.chapterDoneNote.textContent = txt(ch.doneNote);
    el.chapterNextKicker.textContent = 'Tiếp theo: Chặng ' + next.index;
    el.chapterNextTitle.textContent = txt(next.title);
    el.chapterNextDesc.textContent = txt(next.subtitle);
    el.chapterNextBtn.textContent = 'Tiếp tục Chặng ' + next.index + ' →';
    el.chapterNextBtn.onclick = function () { openChapter(next); };
    showOnly('viewChapterDone');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function onPauseInterview() {
    stopVoiceIfRunning();
    persistCurrentAnswer({ forceServer: true });
    if (getChapterGate()) {
      openHubView('Đã lưu phần anh chị vừa trả lời. Khi nào sẵn sàng, anh chị mở lại và trả lời tiếp nhé.');
    } else {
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
      return '<div>' +
        '<div class="prev-stage-title">' + escapeHtml(stageName(item.stage)) + '</div>' +
        '<div class="prev-stage-text">' + escapeHtml(item.summary) + '</div>' +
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

  /** Các câu cùng phần với câu đang mở: đúng phạm vi của dãy số chọn câu. */
  function getPartQuestions(q) {
    var info = findChapterForCode(q.code);
    if (info) return info.chapter.questions;
    return state.session.questions.filter(function (x) { return x.stage === q.stage && isShownNow(x); });
  }

  function renderTalkHeader(q) {
    var info = findChapterForCode(q.code);
    var list = getPartQuestions(q);
    var pos = list.indexOf(q) + 1;
    el.qPartLabel.textContent = info ? 'Chặng ' + info.chapter.index : stageName(q.stage);
    el.qPartTitle.textContent = info ? txt(info.chapter.title) : '';
    el.qNumber.textContent = 'Câu ' + pos;

    // Câu mở đầu mỗi phần có thêm một lời dẫn, như lúc bắt đầu một buổi gặp
    var resp = state.responses[q.code];
    var opening = pos === 1 && !q.locked && !state.returnToReviewMode && !(resp && String(resp.answer || '').trim());
    el.qOpening.textContent = opening ? txt('Mình bắt đầu nhé. Anh chị cứ kể tự nhiên, nhớ đến đâu nói đến đó.') : '';
    el.qOpening.classList.toggle('hidden', !opening);
    renderQuestionNav(q, list);
  }

  function renderQuestionNav(q, list) {
    el.qNav.classList.toggle('hidden', list.length < 2);
    el.qNav.innerHTML = list.map(function (x, i) {
      var r = state.responses[x.code];
      var done = Boolean(r && String(r.answer || '').trim());
      return '<button type="button" data-code="' + escapeHtml(x.code) + '" class="' + (x === q ? 'on' : (done ? 'asked' : '')) + '"' +
        (x === q ? ' aria-current="step"' : '') + ' aria-label="Câu ' + (i + 1) + (done ? ', đã trả lời' : ', chưa trả lời') + '">' + (i + 1) + '</button>';
    }).join('');
    Array.prototype.forEach.call(el.qNav.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-code');
        var idx = state.session.questions.findIndex(function (x) { return x.code === code; });
        if (idx === -1 || idx === state.currentIndex) return;
        jumpToQuestion(idx);
      });
    });
  }

  function jumpToQuestion(idx) {
    stopVoiceIfRunning();
    persistCurrentAnswer({ forceServer: false });
    if (state.returnToReviewMode) {
      var r = state.responses[state.session.questions[idx].code];
      state.openedUnansweredFromReview = !(r && String(r.answer || '').trim());
    }
    openQuestionByIndex(idx);
  }

  var EXTRA_PLACEHOLDER = 'Ví dụ: tháng 8 vừa rồi có 3 khách nhắn hỏi, doanh thu tăng 25%…';

  /** Bật / tắt lượt "Câu hỏi bổ sung": câu trả lời vừa rồi thu lại thành lời đã nói, nhường chỗ cho câu hỏi mới. */
  function setFollowUpMode(on) {
    var q = getCurrentQuestion();
    el.evidenceBox.classList.toggle('hidden', !on);
    el.qTurn.classList.toggle('is-past', on);
    el.answerTurn.classList.toggle('hidden', on);
    el.skipEvidenceBtn.classList.toggle('hidden', !on);
    if (on) {
      el.skipBtn.classList.add('hidden');
      el.reviewNav.classList.add('hidden');
      el.prevBtn.parentNode.classList.remove('hidden');
    } else if (q && !q.locked && !state.returnToReviewMode) {
      el.skipBtn.classList.remove('hidden');
    }
  }

  /** Câu chọn sẵn: hiện các lựa chọn thay cho ô gõ. Lựa chọn vẫn nằm trong ô trả lời nên lưu và gửi như mọi câu khác. */
  function renderChoices(q) {
    var choices = q.choices || [];
    el.choiceList.classList.toggle('hidden', !choices.length);
    el.answerBox.classList.toggle('hidden', choices.length > 0);
    el.choiceList.innerHTML = choices.map(function (c) {
      return '<label class="choice"><input type="radio" name="choice" value="' + escapeHtml(c) + '"' + (el.answerInput.value.trim() === c ? ' checked' : '') + (q.locked ? ' disabled' : '') + '><span>' + escapeHtml(c) + '</span></label>';
    }).join('');
    Array.prototype.forEach.call(el.choiceList.querySelectorAll('input'), function (input) {
      input.addEventListener('change', function () {
        el.answerInput.value = input.value;
        persistCurrentAnswer({ forceServer: false });
        // Lựa chọn có thể mở thêm hoặc bớt một chặng
        el.nextBtn.textContent = getNextButtonLabel();
      });
    });
  }

  function openQuestionByIndex(index) {
    stopVoiceIfRunning();
    // Kết quả nghe về muộn của câu trước không được ghi sang câu mới
    if (state.voiceSession) state.voiceSession.discard();
    el.voiceStatus.classList.add('hidden');
    var qs = state.session.questions;
    if (!qs.length) {
      if (state.session.needs_branch_choice) {
        showOnly('viewBranch');
        return;
      }
      showError('!', 'Chưa có câu hỏi đang mở', 'Chuyên gia chưa mở câu hỏi tự điền cho phiên này.');
      return;
    }

    var safeIndex = Math.max(0, Math.min(index, qs.length - 1));
    state.currentIndex = safeIndex;
    var q = qs[safeIndex];
    el.pauseToast.classList.add('hidden');
    renderTalkHeader(q);
    var resp = state.responses[q.code] || { answer: '', answer_extra: '', input_mode: 'go', flags: [], matched_vague: [] };

    state.usedVoiceOnCurrent = resp.input_mode === 'noi' || resp.input_mode === 'hon_hop';
    state.usedTypeOnCurrent = resp.input_mode === 'go' || resp.input_mode === 'hon_hop';

    renderContextEcho(q);
    var qParts = Logic.splitQuestion(txt(q.question_self));
    el.qTitle.textContent = qParts.main;
    el.qNotes.innerHTML = qParts.notes.map(function (n) { return '<p>' + escapeHtml(n) + '</p>'; }).join('');
    el.qNotes.classList.toggle('hidden', !qParts.notes.length);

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
    renderChoices(q);

    el.evidenceBox.classList.add('hidden');
    el.savedExtraLabel.textContent = 'Câu hỏi bổ sung' + (q.follow_up ? ': ' + txt(q.follow_up) : '');
    // Câu có câu hỏi bổ sung mà khách mở lại: hiện luôn ô đó, kể cả khi lần trước bỏ qua
    if (resp.answer_extra || (q.follow_up && resp.answer && !q.locked)) {
      el.savedExtraWrap.classList.remove('hidden');
      el.savedExtraToolbar.classList.toggle('hidden', Boolean(q.locked) || !state.speechSupported);
    } else {
      el.savedExtraWrap.classList.add('hidden');
    }

    if (q.locked) {
      el.lockedNotice.classList.remove('hidden');
      el.skipBtn.classList.add('hidden');
      el.answerInput.placeholder = '';
      el.prevBtn.textContent = state.returnToReviewMode ? '← Về trang xem lại' : '← Câu trước';
      el.prevBtn.disabled = !state.returnToReviewMode && safeIndex === 0;
      el.nextBtn.textContent = isLastQuestionInView() ? 'Tới câu hiện tại →' : 'Câu tiếp theo →';
    } else {
      el.lockedNotice.classList.add('hidden');
      el.skipBtn.classList.remove('hidden');
      if (state.speechSupported) {
        el.voiceBtn.classList.remove('hidden');
        el.extraVoiceBtn.classList.remove('hidden');
        el.savedExtraVoiceBtn.classList.remove('hidden');
      }
      el.prevBtn.textContent = state.returnToReviewMode ? '← Về trang xem lại' : '← Câu trước';
      el.prevBtn.disabled = !state.returnToReviewMode && safeIndex === 0;
      el.nextBtn.textContent = getNextButtonLabel();
    }

    el.answerBar.classList.toggle('hidden', Boolean(q.locked));
    setFollowUpMode(false);

    // Đang xem lại: thay "Tạm nghỉ" bằng cặp nút câu trước / câu tiếp theo để kiểm tra lần lượt từng câu
    el.pauseBtn.classList.toggle('hidden', state.returnToReviewMode || Boolean(q.locked));
    if (state.returnToReviewMode) el.skipBtn.classList.add('hidden');
    var answeredReview = state.returnToReviewMode && Boolean(String(resp.answer || '').trim());
    // Khi nút chính đã là "Lưu & Về trang xem lại" thì không lặp thêm nút quay về
    var hideBack = answeredReview && !q.locked && computeNextTarget().type !== 'question';
    el.prevBtn.classList.toggle('hidden', hideBack);
    var hasReviewPrev = state.returnToReviewMode && findReviewNeighbor(-1) !== -1;
    var hasReviewNext = state.returnToReviewMode && findReviewNeighbor(1) !== -1;
    el.reviewPrevBtn.classList.toggle('hidden', !hasReviewPrev);
    el.reviewNextBtn.classList.toggle('hidden', !hasReviewNext);
    el.reviewNav.classList.toggle('hidden', !hasReviewPrev && !hasReviewNext);
    el.prevBtn.parentNode.classList.toggle('hidden', hideBack && !hasReviewPrev && !hasReviewNext);
    // Phần đã khóa không có gì để lưu: chỉ cần cặp nút qua lại và nút quay về
    el.nextBtn.classList.toggle('hidden', state.returnToReviewMode && Boolean(q.locked));

    updateWordCountDisplay();
    updateHeaderProgress();
    showOnly('viewQuestion');
    showFromQuestion();
  }

  var TALK_GAP = 18;

  /** Phần trên cùng cần thấy: câu hỏi đang mở. Ở lượt hỏi bổ sung, câu hỏi cũ và lời vừa kể chỉ giữ lại khi còn đủ chỗ. */
  function getTalkAnchor() {
    if (el.evidenceBox.classList.contains('hidden')) return el.qTurn;
    var more = el.evidenceBox.querySelector('.ask-label');
    var used = el.viewQuestion.getBoundingClientRect().bottom - el.qTurn.getBoundingClientRect().top;
    return used + TALK_GAP <= window.innerHeight ? el.qTurn : more;
  }

  /** Màn hình bắt đầu ngay từ dòng "Câu …" (logo, tên chặng và dãy số nằm phía trên, kéo lên là thấy) để thấy cùng lúc câu hỏi, khung trả lời và nút sang câu, không phải kéo xuống. */
  function showFromQuestion() {
    var main = el.viewQuestion.parentNode;
    var q = getCurrentQuestion();
    main.style.minHeight = '';
    fitAnswerBoxes();
    if (q && q.locked) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    var pageTop = window.pageYOffset;
    var top = Math.max(0, Math.round(getTalkAnchor().getBoundingClientRect().top + pageTop - TALK_GAP));
    var mainTop = main.getBoundingClientRect().top + pageTop;
    // Trang phải đủ dài thì câu ngắn mới nằm đúng chỗ như câu dài
    main.style.minHeight = 'calc(100vh + ' + Math.ceil(top - mainTop) + 'px)';
    window.scrollTo({ top: top, behavior: 'instant' });
  }

  /** Bước kế tiếp theo phần nhỏ; null khi đang xem lại / giai đoạn không chia phần -> dùng điều hướng tuần tự cũ. */
  function computeChapterStep(assumeCurrentAnswered) {
    var q = getCurrentQuestion();
    if (!q || state.returnToReviewMode || q.stage !== state.activeStage || isActiveStageLocked()) return null;
    return Logic.findChapterStep({
      chapters: getActiveStageChapters(),
      responses: state.responses,
      code: q.code,
      needsBranch: needsBranchNow(),
      assumeCurrentAnswered: Boolean(assumeCurrentAnswered)
    });
  }

  function getNextButtonLabel() {
    var step = computeChapterStep(true);
    if (step) {
      if (step.type === 'finish') return 'Hoàn thành & Gửi cho ' + (CFG.CONSULTANT_NAME || 'Thuận') + ' →';
      if (step.type === 'chapterDone') return 'Hoàn thành Chặng ' + step.chapter.index + ' →';
      return 'Câu tiếp theo →';
    }
    var target = computeNextTarget();
    if (state.returnToReviewMode) {
      return target.type === 'question' ? 'Lưu & Tới câu chưa làm →' : 'Lưu & Về trang xem lại ✓';
    }
    if (target.type === 'review') return 'Lưu & Xem lại →';
    return 'Câu tiếp theo →';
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

  /**
   * Ô trả lời cao theo lời kể. Lúc đang trả lời, ô chỉ cao tới mức câu hỏi và nút sang câu vẫn nằm trong màn hình,
   * dài hơn thì cuộn trong ô. Lúc xem lại, hoặc khi có hai ô, thì hiện trọn câu.
   */
  function fitAnswerBoxes() {
    [el.answerInput, el.extraInput, el.savedExtraInput].forEach(function (box) {
      if (!box.offsetParent) return;
      var innerTop = box.scrollTop;
      box.style.minHeight = '';
      box.style.height = 'auto';
      var height = box.scrollHeight;
      var room = getAnswerRoom(box);
      box.style.overflowY = height > room ? 'auto' : '';
      if (height > room) box.style.minHeight = '0';
      box.style.height = Math.min(height, room) + 'px';
      box.scrollTop = innerTop;
    });
  }

  function getAnswerRoom(box) {
    var alone = box === el.extraInput || (box === el.answerInput && el.savedExtraWrap.classList.contains('hidden'));
    if (!alone || box.disabled || state.returnToReviewMode) return Infinity;
    var b = box.getBoundingClientRect();
    var above = b.top - getTalkAnchor().getBoundingClientRect().top;
    var below = el.viewQuestion.getBoundingClientRect().bottom - b.bottom;
    return Math.max(76, Math.floor(window.innerHeight - TALK_GAP - above - below - 12));
  }

  function updateWordCountDisplay() {
    fitAnswerBoxes();
    var combined = el.answerInput.value + ' ' + (el.savedExtraWrap.classList.contains('hidden') ? '' : el.savedExtraInput.value);
    var wc = Logic.countWords(combined);
    el.wordCountLabel.textContent = wc ? wc + ' từ' : '';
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

    // Câu có câu hỏi bổ sung: xét cả hai phần trả lời cùng lúc
    var evalResult = Logic.evaluateEvidence(q, q.follow_up && answer ? answer + ' ' + answerExtra : answer, state.session.config.vague_words);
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
      // Ô trống chưa từng lưu thì thôi; khách xóa câu đã lưu thì vẫn phải báo máy chủ xóa theo
      var savedBefore = JSON.parse(state.lastSavedHashByCode[q.code] || '["",""]');
      var queued = state.pendingQueue.some(function (x) { return x.code === q.code; });
      if (!savedBefore[0] && !savedBefore[1] && !queued) return Promise.resolve();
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
            rememberSession();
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
    var prev = state.currentIndex - 1;
    while (prev > 0 && !isShownNow(state.session.questions[prev])) prev--;
    openQuestionByIndex(prev);
  }

  /** Câu liền trước (-1) hoặc liền sau (1) trong danh sách của màn Xem lại; -1 khi không còn. */
  function findReviewNeighbor(dir) {
    var gate = getChapterGate();
    var qs = state.session.questions;
    for (var i = state.currentIndex + dir; i >= 0 && i < qs.length; i += dir) {
      if (qs[i].stage === state.activeStage && isQuestionRevealed(qs[i], gate)) return i;
    }
    return -1;
  }

  function openReviewNeighbor(dir) {
    var idx = findReviewNeighbor(dir);
    if (idx !== -1) {
      jumpToQuestion(idx);
      return;
    }
    stopVoiceIfRunning();
    persistCurrentAnswer({ forceServer: false });
    openReviewView();
  }

  function onSkipQuestion() {
    var q = getCurrentQuestion();
    if (!q || q.locked) return;
    persistCurrentAnswer({ forceServer: false, extraOverrides: { addFlag: 'lam_sau' } });
    var step = computeChapterStep(false);
    if (step && step.type === 'finish') {
      // "Làm sau" không bao giờ tự gửi bài, kể cả khi câu cuối đã có chữ
      openHubView('');
      return;
    }
    goForwardAfterCurrent();
  }

  /** Hỏi câu bổ sung ngay sau câu trả lời vừa rồi. */
  function showFollowUp(q, answer, question) {
    state.promptedCodes[q.code] = true;
    if (q.follow_up) markFollowPending(q.code);
    el.evidenceSaid.textContent = answer;
    el.evidenceQuestion.textContent = txt(question);
    el.extraInput.placeholder = q.follow_up ? el.answerInput.placeholder : EXTRA_PLACEHOLDER;
    el.extraInput.value = '';
    el.savedExtraWrap.classList.add('hidden');
    setFollowUpMode(true);
    el.nextBtn.textContent = getNextButtonLabel();
    el.extraInput.focus({ preventScroll: true });
    showFromQuestion();
  }

  // Khách tắt trang khi đang ở câu bổ sung: nhớ lại để lần sau mở đúng câu đó
  function followPendingKey() { return 'thcn_follow_pending_' + state.session.client.client_id; }
  function markFollowPending(code) {
    try {
      if (code) localStorage.setItem(followPendingKey(), code);
      else localStorage.removeItem(followPendingKey());
    } catch (e) {}
  }
  /** Mở lại câu bổ sung đang dở. Trả về true nếu có. */
  function resumeFollowUp() {
    var code = '';
    try { code = localStorage.getItem(followPendingKey()) || ''; } catch (e) {}
    if (!code) return false;
    markFollowPending('');
    var idx = state.session.questions.findIndex(function (x) { return x.code === code; });
    var q = state.session.questions[idx], rec = state.responses[code];
    if (!q || q.locked || !q.follow_up || !rec || !String(rec.answer || '').trim() || String(rec.answer_extra || '').trim()) return false;
    openQuestionByIndex(idx);
    showFollowUp(q, rec.answer, q.follow_up);
    return true;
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
      (!el.savedExtraWrap.classList.contains('hidden') && (Boolean(q.follow_up) || Boolean(el.savedExtraInput.value.trim())));

    // Kiểm tra đóng đinh bằng chứng (tối đa 1 lần / câu, chỉ khi chưa có bổ sung)
    // Đang rà lại câu đã trả lời thì không hỏi thêm nữa
    var rereading = state.returnToReviewMode && !state.openedUnansweredFromReview;
    if (answer && !rereading && !state.promptedCodes[q.code] && !hasExtraAlready) {
      var check = Logic.evaluateEvidence(q, answer, state.session.config.vague_words);
      if (q.follow_up || check.needsPrompt) {
        showFollowUp(q, answer, q.follow_up || Logic.buildFollowUpQuestion(check));
        // Lưu nền luôn câu trả lời chính trong lúc anh chị đọc nhắc bằng chứng
        persistCurrentAnswer({ forceServer: false });
        return;
      }
    }

    var evidenceOpen = !el.evidenceBox.classList.contains('hidden');
    var extraFromBox = evidenceOpen ? el.extraInput.value.trim() : '';
    if (evidenceOpen && extraFromBox) {
      el.savedExtraInput.value = extraFromBox;
      el.savedExtraWrap.classList.remove('hidden');
    }
    markFollowPending('');
    var skippedOpenEvidence = evidenceOpen && !extraFromBox && !q.follow_up;
    setFollowUpMode(false);

    // Lưu chạy nền (0ms lag) và chuyển ngay sang đích tiếp theo
    persistCurrentAnswer({
      forceServer: true,
      extraOverrides: skippedOpenEvidence ? { addFlag: 'bo_qua_nhac' } : null
    });
    goForwardAfterCurrent();
  }

  /** "Sửa" ở lượt hỏi thêm: quay lại ô trả lời chính, giữ nguyên phần vừa kể thêm (nếu có). */
  function onEditAnswer() {
    stopVoiceIfRunning();
    persistCurrentAnswer({ forceServer: false });
    openQuestionByIndex(state.currentIndex);
    el.answerInput.focus({ preventScroll: true });
  }

  function onSkipEvidence() {
    stopVoiceIfRunning();
    markFollowPending('');
    setFollowUpMode(false);
    // Chuyển trang tức thì (không chờ mạng), đồng bộ cờ bo_qua_nhac chạy nền
    persistCurrentAnswer({ forceServer: true, extraOverrides: (getCurrentQuestion() || {}).follow_up ? null : { addFlag: 'bo_qua_nhac' } });
    goForwardAfterCurrent();
  }

  function goForwardAfterCurrent() {
    var target = computeNextTarget();

    // Giai đoạn chia phần nhỏ: xong đủ câu của phần này mới mở phần kế tiếp, xong phần cuối thì gửi & hiện màn cảm ơn
    var step = computeChapterStep(false);
    if (step) {
      if (step.type === 'question') {
        openQuestionByIndex(state.session.questions.findIndex(function (q) { return q.code === step.code; }));
      } else if (step.type === 'chapterDone') {
        openChapterDoneView(step.chapter, step.next);
      } else if (step.type === 'finish') {
        onSubmitStage();
      } else if (step.type === 'pending') {
        openHubView('Chặng ' + step.chapter.index + ' còn ' + step.remaining + ' câu chưa trả lời. Anh chị hoàn thành nốt để mở chặng tiếp theo nhé.');
      } else {
        openHubView('');
      }
      return;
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

  /** Sau khi chọn nhánh có thêm câu mới: vào phần đang làm (nếu chia phần nhỏ) hoặc câu kế tiếp như thường. */
  function openAfterBranchChoice(prevCount) {
    var gate = getChapterGate();
    if (gate && !gate.allDone) openChapter(gate.items[gate.currentPos].chapter);
    else openQuestionByIndex(Math.min(prevCount, state.session.questions.length - 1));
  }

  /**
   * Hướng câu hỏi khách chọn phải tới máy chủ trước câu trả lời, nếu không máy chủ từ chối mọi câu của hướng đó.
   * Nên giữ lại trên máy cho tới khi máy chủ xác nhận.
   */
  function branchPendingKey() { return 'thcn_branch_pending_' + state.session.client.client_id; }
  function readPendingBranch() { try { return localStorage.getItem(branchPendingKey()) || ''; } catch (e) { return state.pendingBranch || ''; } }
  function markBranchPending(branch) {
    state.pendingBranch = branch;
    try {
      if (branch) localStorage.setItem(branchPendingKey(), branch);
      else localStorage.removeItem(branchPendingKey());
    } catch (e) {}
  }

  function syncPendingBranch() {
    var branch = readPendingBranch();
    if (!branch) return Promise.resolve();
    return callApi('setBranch', { branch: branch, round: state.session.round }).then(function (updatedSession) {
      markBranchPending('');
      if (!updatedSession || !Array.isArray(updatedSession.questions) || !updatedSession.questions.length) return;
      var curCode = (getCurrentQuestion() || {}).code;
      updatedSession.client.has_consented = updatedSession.client.has_consented || state.session.client.has_consented;
      state.session = updatedSession;
      Object.keys(updatedSession.responses || {}).forEach(function (code) {
        if (!state.responses[code]) state.responses[code] = updatedSession.responses[code];
      });
      var newIdx = state.session.questions.findIndex(function (q) { return q.code === curCode; });
      if (newIdx !== -1) state.currentIndex = newIdx;
      updateHeaderProgress();
    }, function (err) {
      if (err && (err.code === 'STAGE_LOCKED' || err.code === 'INVALID_BRANCH')) { markBranchPending(''); return; }
      throw err;
    });
  }

  function restorePendingBranch() {
    var branch = readPendingBranch();
    var preview = branch && state.session.branch_preview && state.session.branch_preview[branch];
    if (!preview || !state.session.needs_branch_choice) { markBranchPending(''); return; }
    state.session.client.branch = branch;
    state.session.needs_branch_choice = false;
    state.session.questions = preview.slice();
    restoreLocalDraftsAndQueue();
    state.syncChain = state.syncChain.then(syncPendingBranch).catch(scheduleRetry);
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
      openAfterBranchChoice(prevCount);

      markBranchPending(branch);
      state.inFlightCount++;
      setSyncStatus('saving', 'Đang lưu…');
      state.syncChain = state.syncChain.then(syncPendingBranch).catch(scheduleRetry).then(function () {
        state.inFlightCount = Math.max(0, state.inFlightCount - 1);
        if (state.inFlightCount === 0 && state.pendingQueue.length === 0 && !readPendingBranch()) setSyncStatus('saved', 'Đã lưu ✓');
      });
      return;
    }

    // Fallback khi chưa có danh sách dự phòng (VD: Buổi 2 chưa có branch_preview từ server)
    el.branchABtn.disabled = true;
    el.branchBBtn.disabled = true;
    setSyncStatus('saving', 'Đang mở câu hỏi…');

    callApi('setBranch', { branch: branch, round: state.session.round })
      .then(function (updatedSession) {
        el.branchABtn.disabled = false;
        el.branchBBtn.disabled = false;
        setSyncStatus('saved', 'Đã lưu ✓');

        state.session = updatedSession;
        state.returnToReviewMode = false;
        state.openedUnansweredFromReview = false;
        Object.keys(updatedSession.responses || {}).forEach(function (code) {
          if (!state.responses[code]) state.responses[code] = updatedSession.responses[code];
        });
        updateHeaderProgress();

        openAfterBranchChoice(prevCount);
      })
      .catch(function (err) {
        el.branchABtn.disabled = false;
        el.branchBBtn.disabled = false;
        setSyncStatus('offline', 'Chưa lưu được');
        alert(txt(err.message || 'Chưa mở được câu hỏi, anh chị vui lòng thử lại.'));
      });
  }

  // ==================== REVIEW & SUBMIT ====================

  /** Gom câu hỏi theo phần nhỏ (nếu có) để màn xem lại và mục lục cùng một cấu trúc. */
  function groupByChapter(questions) {
    var chs = getActiveStageChapters();
    if (!chs.length) return [{ title: '', questions: questions }];
    return chs.map(function (ch) {
      return {
        title: 'Chặng ' + ch.index + ': ' + ch.title,
        questions: ch.questions.filter(function (q) { return questions.indexOf(q) !== -1; })
      };
    }).filter(function (g) { return g.questions.length > 0; });
  }

  function openReviewView() {
    stopVoiceIfRunning();
    state.returnToReviewMode = false;
    state.openedUnansweredFromReview = false;

    var stage = state.activeStage;
    var gate = getChapterGate();
    var stageQs = state.session.questions.filter(function (q) { return q.stage === stage && isQuestionRevealed(q, gate); });
    var progress = Logic.computeStageProgress(state.session.questions, state.responses, stage);
    var isStageLocked = state.session.client.stages_locked.indexOf(stage) !== -1;

    el.reviewTitle.textContent = txt('Anh chị đã trả lời ' + progress.answered + '/' + progress.total + ' câu');
    var isSubmitted = isActiveStageSubmitted();
    el.backFromReviewBtn.textContent = isSubmitted ? '← Trở lại' : '← Sửa tiếp';
    el.reviewSub.textContent = txt(isStageLocked
      ? 'Phần này đã được chốt. Anh chị có thể xem lại câu trả lời của mình bất cứ lúc nào.'
      : isSubmitted && !progress.remaining
      ? 'Phần này đã được gửi. Nếu muốn bổ sung, anh chị chọn câu cần sửa rồi gửi lại nhé.'
      : gate && !gate.allDone
      ? 'Còn ' + progress.remaining + ' câu chưa trả lời. Anh chị hoàn thành nốt rồi gửi nhé.'
      : !progress.answered
      ? 'Anh chị trả lời ít nhất một câu rồi gửi nhé.'
      : progress.remaining > 0
      ? 'Còn ' + progress.remaining + ' câu chưa trả lời — có thể làm nốt ngay, hoặc gửi luôn phần đã chuẩn bị (những câu còn lại sẽ trao đổi trong buổi gặp).'
      : 'Tuyệt vời! Anh chị đã hoàn thành toàn bộ. Rà nhanh một lượt rồi bấm gửi nhé.');

    el.reviewList.innerHTML = groupByChapter(stageQs).map(function (group) {
      return (group.title ? '<h2 class="review-group-title">' + escapeHtml(txt(group.title)) + '</h2>' : '') +
        '<div class="review-list">' + group.questions.map(function (q) {
          var r = state.responses[q.code];
          var hasAns = Boolean(r && String(r.answer || '').trim());
          var extra = hasAns ? String(r.answer_extra || '').trim() : '';
          return '<button type="button" class="review-item' + (hasAns || isStageLocked ? '' : ' is-empty') + '" data-index="' + state.session.questions.indexOf(q) + '" data-unanswered="' + (hasAns ? '0' : '1') + '">' +
            '<span class="review-num">' + (stageQs.indexOf(q) + 1) + '</span>' +
            '<span class="review-item-main">' +
              '<span class="review-item-q">' + escapeHtml(txt(q.question_self)) + '</span>' +
              (hasAns
                ? '<span class="review-item-a">' + escapeHtml(String(r.answer).trim()) + '</span>'
                : '<span class="review-item-missing">Chưa trả lời</span>') +
              (extra ? '<span class="review-item-extra"><span class="review-item-extra-label">' + escapeHtml(q.follow_up ? txt(q.follow_up) : 'Dẫn chứng bổ sung') + '</span>' + escapeHtml(extra) + '</span>' : '') +
            '</span>' +
            '<span class="review-item-edit">' + (isStageLocked ? 'Xem' : (hasAns ? 'Sửa' : 'Trả lời')) + '</span>' +
          '</button>';
        }).join('') + '</div>';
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
    el.submitStageBtn.textContent = (progress.remaining > 0 ? 'Gửi luôn' : (isSubmitted ? 'Gửi lại cho ' : 'Gửi cho ') + consultant + ' →');
    el.submitStageBtn.classList.toggle('btn-primary', !(progress.remaining > 0) || isStageLocked);
    el.submitStageBtn.classList.toggle('btn-secondary', progress.remaining > 0 && !isStageLocked);
    // Giai đoạn chia phần nhỏ phải hoàn thành đủ mọi phần mới gửi được
    el.submitStageBtn.classList.toggle('hidden', isStageLocked || !progress.answered || Boolean(gate && !gate.allDone));
    // Đã có nút "Làm nốt" thì không cần thêm nút quay lại sửa
    el.backFromReviewBtn.classList.toggle('hidden', progress.remaining > 0 && !isStageLocked && !isSubmitted);
    el.finishMissingBtn.classList.toggle('hidden', !(progress.remaining > 0) || isStageLocked);
    el.finishMissingBtn.classList.toggle('btn-primary', progress.remaining > 0);
    el.finishMissingBtn.classList.toggle('btn-secondary', false);
    el.finishMissingBtn.textContent = 'Làm nốt ' + progress.remaining + ' câu →';

    showOnly('viewReview');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyLocks(locked) {
    state.session.client.stages_locked = locked;
    state.session.questions.forEach(function (q) { q.locked = locked.indexOf(q.stage) !== -1; });
    if (!el.viewReview.classList.contains('hidden')) openReviewView();
  }

  function submitPendingKey() { return 'thcn_submit_pending_' + state.session.client.client_id; }
  function readPendingSubmit() { try { return JSON.parse(localStorage.getItem(submitPendingKey())); } catch (e) { return null; } }
  function clearPendingSubmit() { try { localStorage.removeItem(submitPendingKey()); } catch (e) {} }

  function onSubmitStage() {
    if (state.submitting) return;
    sendStage(state.activeStage, state.session.round);
  }

  function isOnlineFormat() { return state.session.client.format === 'online'; }

  /**
   * Bài online: vừa gửi xong chỉ có lời cảm ơn. Khách quay lại trong hạn thì có thêm khung chỉnh sửa, hết hạn thì lại chỉ còn lời cảm ơn.
   * Khách gặp trực tiếp giữ nút xem lại câu trả lời như cũ.
   */
  function renderDoneExtras() {
    var online = isOnlineFormat();
    var until = online && !state.submittedHere && !isActiveStageLocked() && (state.session.edit_until || {})[String(state.activeStage)];
    el.doneKicker.textContent = online ? 'Buổi phỏng vấn đã hoàn thành!' : 'Đã tiếp nhận thông tin';
    el.doneBodyOnline.classList.toggle('hidden', !online);
    el.doneBodyMeet.classList.toggle('hidden', online);
    el.doneEdit.classList.toggle('hidden', !until);
    if (until) el.doneEditUntil.textContent = 'Có thể sửa câu trả lời ' + ('đến ' + formatDeadlineVi(until)).replace(/ /g, '\u00a0');
    el.doneTimestamp.classList.toggle('hidden', online);
    el.doneActions.classList.toggle('hidden', online);
  }

  /** kind: 'sending' | 'failed' | 'done'. Chỉ 'done' mới hiện lời cảm ơn. */
  function setSendState(kind, text) {
    el.sendState.classList.toggle('hidden', kind === 'done');
    el.doneMain.classList.toggle('hidden', kind !== 'done');
    el.sendSpinner.classList.toggle('hidden', kind !== 'sending');
    el.sendActions.classList.toggle('hidden', kind !== 'failed');
    if (kind === 'done') renderDoneExtras();
    el.sendTitle.textContent = kind === 'failed' ? 'Chưa gửi được' : 'Đang gửi câu trả lời';
    (kind === 'done' ? el.doneTimestamp : el.sendText).textContent = txt(text);
  }

  /**
   * Gửi theo đúng thứ tự: hướng câu hỏi → mọi câu còn chờ → xác nhận gửi.
   * Còn câu chưa tới máy chủ thì không xác nhận, vì gửi xong Phần 1 là khóa và câu thiếu sẽ không bổ sung được.
   */
  function sendStage(stage, round) {
    state.submitting = true;
    state.submittedHere = true;
    try { localStorage.setItem(submitPendingKey(), JSON.stringify({ stage: stage, round: round })); } catch (e) {}
    setSendState('sending', 'Anh chị giữ trang thêm vài giây nhé.');
    setSyncStatus('saving', 'Đang gửi…');
    showOnly('viewDone');
    updateHeaderProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    function answeredCodes() {
      return state.session.questions.filter(function (q) {
        var rec = state.responses[q.code];
        return q.stage === stage && rec && !state.rejectedCodes[q.code] && String(rec.answer || '').trim();
      }).map(function (q) { return q.code; });
    }
    function attempt(delays) {
      return state.syncChain.then(flushPendingQueue).then(function () {
        if (readPendingBranch() || state.pendingQueue.length) throw state.flushError || new Error('Mạng đang yếu nên chưa kết nối được.');
        return callApi('submitStage', { stage: stage, round: round, codes: answeredCodes() }, { keepalive: true });
      }).catch(function (err) {
        // Lần trước đã tới nơi nhưng mất phản hồi: phần đã khóa tức là đã nhận
        if (err.code === 'STAGE_LOCKED') {
          return callApi('getSession', {}).then(function (fresh) {
            var at = (fresh.submitted_stages || {})[String(stage)];
            if (!at) throw err;
            return { submitted_at: at, edit_until: (fresh.edit_until || {})[String(stage)], stages_locked: fresh.client.stages_locked };
          });
        }
        (err.missing || []).forEach(function (code) {
          var rec = state.responses[code];
          if (rec) state.pendingQueue = Logic.enqueuePendingSave(state.pendingQueue, Object.assign({}, rec, { code: code, round: round }));
        });
        if (err.code === 'EMPTY_STAGE' || err.code === 'INVALID_STAGE' || !delays.length) throw err;
        return new Promise(function (resolve) { setTimeout(resolve, delays[0]); }).then(function () { return attempt(delays.slice(1)); });
      });
    }

    attempt([1200, 4000]).then(function (res) {
      state.submitting = false;
      clearPendingSubmit();
      setSyncStatus('saved', 'Đã gửi ✓');
      state.session.submitted_stages = state.session.submitted_stages || {};
      state.session.submitted_stages[String(stage)] = res.submitted_at;
      state.session.edit_until = Object.assign({}, state.session.edit_until);
      if (res.edit_until) state.session.edit_until[String(stage)] = res.edit_until;
      setSendState('done', 'Đã ghi nhận lúc ' + formatTimeVi(res.submitted_at));
      if (Array.isArray(res.stages_locked)) applyLocks(res.stages_locked);
      rememberSession();
    }, function (err) {
      state.submitting = false;
      if (err.code === 'EMPTY_STAGE' || err.code === 'INVALID_STAGE') clearPendingSubmit();
      setSyncStatus('offline', 'Chưa gửi được');
      setSendState('failed', err.code ? err.message : (err.message || '') + ' Câu trả lời của anh chị vẫn được giữ trên máy này, anh chị bấm gửi lại nhé.');
    });
  }

  // ==================== DRAWER & PROGRESS ====================

  function updateHeaderProgress() {
    if (!state.session) return;
    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    var total = Logic.estimateStageTotal(prog.total, state.session.needs_branch_choice,
      Boolean(state.session.client && state.session.client.branch), state.session.pending_branch_count);
    // Ô tiến độ luôn nói một điều ở mọi màn; vị trí câu đã có trên dòng nhãn của câu hỏi
    el.progressPillText.textContent = 'Đã làm ' + prog.answered + '/' + Math.max(1, total);
    el.progressBarFill.style.width = (total > 0 ? Math.round((prog.answered / total) * 100) : 0) + '%';
  }

  function openDrawer() {
    if (!state.session) return;
    var prog = Logic.computeStageProgress(state.session.questions, state.responses, state.activeStage);
    el.drawerSummary.textContent = 'Đã làm ' + prog.answered + '/' + prog.total + ' câu';

    var gate = getChapterGate();
    el.drawerToReviewBtn.classList.toggle('hidden', Boolean(gate && !gate.allDone));

    var grouped = {};
    var stages = [];
    state.session.questions.forEach(function (q, idx) {
      if (!isQuestionRevealed(q, gate)) return;
      if (!grouped[q.stage]) {
        grouped[q.stage] = [];
        stages.push(q.stage);
      }
      grouped[q.stage].push({ q: q, idx: idx });
    });

    function drawerItemHtml(entry, pos) {
      var r = state.responses[entry.q.code];
      var hasAns = Boolean(r && String(r.answer || '').trim());
      var isSkipped = !hasAns && Boolean(r && r.flags && r.flags.indexOf('lam_sau') !== -1);
      var qText = txt(entry.q.question_self);
      return '<button class="drawer-item' + (hasAns ? ' done' : '') + (isSkipped ? ' skipped' : '') + (entry.idx === state.currentIndex ? ' active' : '') + '" data-idx="' + entry.idx + '" type="button">' +
        '<span class="drawer-item-status">' + (hasAns ? '✓' : pos) + '</span>' +
        '<span class="drawer-item-text">' + escapeHtml(qText.length > 74 ? qText.slice(0, 74) + '…' : qText) +
          (isSkipped ? '<span class="drawer-item-note">Để làm sau</span>' : '') + '</span>' +
        '</button>';
    }

    el.drawerBody.innerHTML = stages.map(function (s) {
      var locked = state.session.client.stages_locked.indexOf(s) !== -1;
      var entries = grouped[s];
      var groups = s === state.activeStage ? groupByChapter(entries.map(function (e) { return e.q; })) : [];
      var hasChapters = groups.length > 0 && Boolean(groups[0].title);
      var header = stages.length > 1 && !hasChapters
        ? '<div class="drawer-stage-label">' + escapeHtml(stageName(s)) + (locked ? ' (chỉ xem)' : '') + '</div>'
        : '';
      if (!hasChapters) {
        return header + entries.map(function (e, i) { return drawerItemHtml(e, i + 1); }).join('');
      }
      return groups.map(function (g) {
        return '<div class="drawer-stage-label">' + escapeHtml(txt(g.title)) + '</div>' + g.questions.map(function (q) {
          var i = entries.findIndex(function (e) { return e.q === q; });
          return drawerItemHtml(entries[i], i + 1);
        }).join('');
      }).join('');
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

    // Hỗ trợ Web Speech API trên Chrome, Edge, Safari macOS, iOS Safari 14.5+ và Android Chrome (trừ trình duyệt nhúng)
    state.speechSupported = Boolean(SpeechRecognition) && !inApp;

    // Luôn hiển thị nút "Bấm để nói" nhất quán trên mọi nền tảng
    el.voiceBtn.classList.remove('hidden');
    el.extraVoiceBtn.classList.remove('hidden');
    el.savedExtraVoiceBtn.classList.remove('hidden');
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

  /**
   * Mỗi lượt thu ghi = chữ có sẵn trong ô + phần vừa nghe được.
   * Khách sửa hoặc xóa chữ khi micro đang mở thì chữ đang có trong ô là gốc mới:
   * bỏ câu đang nghe dở (nó còn chứa đoạn vừa xóa) rồi nghe lại từ đầu.
   */
  function startVoiceSession(targetInput, targetBtn, targetLabel) {
    if (state.voiceSession) state.voiceSession.discard();
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var p = detectPlatformInfo();
    state.wantVoiceActive = true;
    state.activeVoiceTarget = { input: targetInput, btn: targetBtn, label: targetLabel };
    targetBtn.classList.add('recording');
    targetLabel.textContent = 'Đang nghe… Bấm để dừng';
    el.voiceStatus.classList.add('hidden');

    var baseText = targetInput.value.trim();
    var committedText = '';
    var lastWritten = targetInput.value;
    var current = null;
    var relaunchTimer = null;
    var session = { discard: discard };
    state.voiceSession = session;
    targetInput.addEventListener('input', onUserEdit);

    function isAlive() {
      return state.wantVoiceActive && state.voiceSession === session;
    }

    function dropRecognizer() {
      clearTimeout(relaunchTimer);
      var old = current;
      current = null;
      if (old) { try { old.abort(); } catch (e) {} }
    }

    function discard() {
      dropRecognizer();
      targetInput.removeEventListener('input', onUserEdit);
      if (state.voiceSession === session) state.voiceSession = null;
    }

    function onUserEdit() {
      dropRecognizer();
      baseText = targetInput.value.trim();
      committedText = '';
      lastWritten = targetInput.value;
      // Chờ khách sửa xong rồi mới nghe tiếp
      if (isAlive()) relaunchTimer = setTimeout(launchRecognizer, 400);
    }

    function launchRecognizer() {
      if (!isAlive() || current) return;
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
        if (rec !== current) return;
        if (targetInput.value !== lastWritten) { onUserEdit(); return; }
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
        lastWritten = targetInput.value;
        updateWordCountDisplay();
        targetInput.scrollTop = targetInput.scrollHeight;
      };

      rec.onerror = function (ev) {
        if (rec !== current) return;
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
        if (rec !== current) return;
        current = null;
        committedText += sessionFinal;
        sessionFinal = '';
        if (isAlive()) {
          relaunchTimer = setTimeout(launchRecognizer, 120);
          return;
        }
        discard();
        scheduleDualSave();
      };

      current = rec;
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
      state.activeVoiceTarget.label.textContent = 'Bấm để nói';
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
    scheduleRetry();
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

  /** Gửi lại các câu còn chờ. Luôn trả về đợt đang chạy, không mở hai đợt cùng lúc; lỗi được giữ ở state.flushError. */
  function flushPendingQueue() {
    if (state.flushPromise) return state.flushPromise;
    if ((!state.pendingQueue.length && !readPendingBranch()) || !navigator.onLine) return Promise.resolve();
    clearTimeout(state.retryTimer);
    state.flushError = null;
    setSyncStatus('saving', 'Đang lưu…');

    function settle(rec) {
      state.pendingQueue = Logic.dequeuePendingSave(state.pendingQueue, rec.code, rec.round);
      saveQueueToLocalStorage();
    }
    // Nối vào cùng một hàng với các lượt lưu thường, để bản cũ không bao giờ tới sau bản mới
    var lockedStage = 0;
    var chain = state.syncChain.then(syncPendingBranch);
    state.pendingQueue.map(function (x) { return x.code; }).forEach(function (code) {
      chain = chain.then(function () {
        var rec = state.pendingQueue.filter(function (x) { return x.code === code; })[0];
        if (!rec) return; // bản mới hơn đã lưu xong
        return callApi('saveAnswer', rec).then(function () {
          state.lastSavedHashByCode[rec.code] = hashResponse(rec);
          removeDraftFromLocalStorage(rec.code);
          settle(rec);
        }, function (err) {
          // Phần đã khóa hoặc câu không còn thuộc phiên: gửi lại mãi cũng không được, bỏ khỏi hàng chờ để không kẹt các câu sau
          if (err.code !== 'STAGE_LOCKED' && err.code !== 'FORBIDDEN_QUESTION') throw err;
          state.rejectedCodes[rec.code] = true;
          settle(rec);
          if (err.code === 'STAGE_LOCKED') lockedStage = rec.stage;
        });
      });
    });

    state.flushPromise = chain.then(function () {
      state.retryCount = 0;
      if (lockedStage && !state.submitting) { onLockedElsewhere(lockedStage); return; }
      setSyncStatus('saved', 'Đã lưu ✓');
    }, function (err) {
      state.flushError = err;
      scheduleRetry();
    }).then(function () { state.flushPromise = null; });
    state.syncChain = state.flushPromise;
    return state.flushPromise;
  }

  /** Phần này đã gửi từ một cửa sổ khác: tải lại để khách thấy đúng bản đã gửi, không để tưởng câu vừa gõ đã lưu. */
  function onLockedElsewhere(stage) {
    stopVoiceIfRunning();
    callApi('getSession', {}).then(function (fresh) {
      var until = (fresh.edit_until || {})[String(stage)];
      hydrateSession(fresh);
      alert(txt(until && Date.parse(until) <= Date.now()
        ? 'Đã hết 24 giờ chỉnh sửa nên câu vừa sửa chưa được lưu. Anh chị cần bổ sung thì nhắn Thuận nhé.'
        : partLabel(stage) + ' đã được gửi từ một cửa sổ khác nên không sửa thêm được. Anh chị cần bổ sung thì nhắn Thuận nhé.'));
    }, scheduleRetry);
  }

  /** Có mạng mà máy chủ bận: tự gửi lại, thưa dần, khách không phải làm gì. */
  function scheduleRetry() {
    setSyncStatus('offline', navigator.onLine ? 'Chưa lưu xong, đang thử lại' : 'Mất mạng, đã giữ trên máy');
    clearTimeout(state.retryTimer);
    state.retryTimer = setTimeout(flushPendingQueue, [4000, 10000, 30000, 60000][Math.min(state.retryCount++, 3)]);
  }

  // ==================== UTILITIES ====================

  function setSyncStatus(kind, text) {
    el.syncBadge.className = 'sync-badge sync-' + kind;
    el.syncBadge.textContent = text;
  }

  function stageName(stage) {
    return txt(Logic.stageTitle(state.session && state.session.stage_titles, stage));
  }

  /** Bài online gộp Phần 1 tới Phần 3 nên gọi bằng tên, tránh nhảy số từ bài phỏng vấn sang "Phần 4". */
  function partLabel(stage) {
    if (state.session.client.format !== 'online') return 'Phần ' + stage;
    return stage === 2 ? 'Bài phỏng vấn' : 'Phần ' + stageName(stage);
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
    btn.textContent = 'Đang ghi nhận…';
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
    ['viewLoading', 'viewError', 'viewWelcome', 'viewHub', 'viewChapterDone', 'viewQuestion', 'viewBranch', 'viewReview', 'viewDone', 'viewReport'].forEach(function (id) {
      if (el[id]) el[id].classList.toggle('hidden', id !== viewId);
    });
    if (viewId !== 'viewQuestion') el.viewQuestion.parentNode.style.minHeight = '';
    document.body.classList.toggle('asking', viewId === 'viewQuestion');
    document.body.classList.toggle('finished', viewId === 'viewDone');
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

  function formatDeadlineVi(iso) {
    var d = new Date(iso);
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' ngày ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1);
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
