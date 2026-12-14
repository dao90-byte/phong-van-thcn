/**
 * dang-ky.js — Hệ thống tiếp nhận khách hàng (Personal Brand Intake Form — COS Stage 1–2)
 * ĐÀO THUẬN | PERSONAL BRAND ARCHITECTURE
 *
 * Cấu trúc component tách biệt:
 *   BrandHeader · HeroSection · FormProgress · ContactSection · CurrentSituationSection
 *   BrandDirectionSection · ServiceSelectionSection · PrivacySection · SuccessPage · StatusView
 *
 * Routing:
 *   dang-ky.html?src=FB_PAGE  → Screen 01 (Form 5 phần) → Screen 02 (Success Page sau khi backend lưu)
 *   dang-ky.html#l=<token>    → Status View (khách quay lại xem kết quả thẩm định / QR / lịch / Pre-work)
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var V = window.IntakeValidation;
  var STORE_KEY = 'thcn_lead_token';
  var MOBILE_BP = 640;

  var SECTIONS = [
    { id: 'sec-01', num: '01', shortLabel: 'Thông tin kết nối' },
    { id: 'sec-02', num: '02', shortLabel: 'Bối cảnh và mục tiêu' },
    { id: 'sec-03', num: '03', shortLabel: 'Bản sắc và định hướng' },
    { id: 'sec-04', num: '04', shortLabel: 'Giải pháp quan tâm' },
    { id: 'sec-05', num: '05', shortLabel: 'Xác nhận' }
  ];

  var state = {
    currentStep: 0,
    touched: {},
    submittedOnce: false,
    submitting: false,
    isMobile: false,
    config: {}
  };

  var pollTimer = null;
  var pollCount = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function vnd(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' VNĐ';
  }
  function showView(id) {
    ['formView', 'successView', 'statusView', 'msgView'].forEach(function (v) {
      var el = $(v);
      if (el) el.classList.toggle('hidden', v !== id);
    });
    window.scrollTo(0, 0);
  }
  function showMessage(html) {
    $('msgView').innerHTML = '<div class="msg-box">' + html + '</div>';
    showView('msgView');
  }

  function api(action, token, payload) {
    if (!CFG.API_URL) return Promise.reject(new Error('Chưa cấu hình máy chủ tiếp nhận dữ liệu.'));
    return fetch(CFG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'lead:' + action, token: token || '', payload: payload || {} })
    }).then(function (r) {
      if (!r.ok) throw new Error('Kết nối máy chủ không thành công.');
      return r.json();
    }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || 'Đã xảy ra lỗi khi gửi thông tin. Anh/chị vui lòng thử lại.');
      return res.data;
    });
  }

  function hashToken() {
    var m = String(window.location.hash || '').match(/[#&]l=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function sourceCode() {
    var m = String(window.location.search || '').match(/[?&]src=([^&]+)/i);
    return m ? decodeURIComponent(m[1]).toUpperCase() : 'OTHER';
  }

  // ==================== COMPONENTS ====================

  function renderBrandHeader(showReturnLink) {
    var stored = '';
    if (showReturnLink) {
      try { stored = localStorage.getItem(STORE_KEY) || ''; } catch (e) {}
    }
    return '<header class="brand-header">' +
      '<div class="brand-wordmark">' +
      '<span class="brand-name">ĐÀO THUẬN</span>' +
      '<span class="brand-tagline">PERSONAL BRAND ARCHITECTURE</span>' +
      '</div>' +
      (stored ? '<a class="brand-return-link" href="#l=' + encodeURIComponent(stored) + '">Xem hồ sơ đã gửi</a>' : '') +
      '</header>';
  }

  function renderHeroSection() {
    return '<section class="hero">' +
      '<div class="hero-visual" aria-hidden="true">' +
      '<div class="hero-visual__plane-a"></div>' +
      '<div class="hero-visual__plane-b"></div>' +
      '<div class="hero-visual__line"></div>' +
      '<span class="hero-visual__mark">ARCHITECTURE · STRATEGY · IDENTITY</span>' +
      '</div>' +
      '<p class="hero-subtitle">Kết nối cùng Đào Thuận</p>' +
      '<h1 class="hero-title">Khởi đầu hành trình thương hiệu cá nhân</h1>' +
      '<div class="hero-intro">' +
      '<p>Mến chào anh chị,</p>' +
      '<p>Đào Thuận rất vui khi anh chị ghé thăm và dành thời gian kết nối.</p>' +
      '<p>Một thương hiệu cá nhân có giá trị không chỉ bắt đầu từ cách chúng ta xuất hiện trước công chúng, mà còn từ việc thấu hiểu chính mình: năng lực, trải nghiệm, thế giới quan, những giá trị theo đuổi và con đường muốn xây dựng trong tương lai.</p>' +
      '<p>Thông qua một vài thông tin dưới đây, Thuận mong muốn hiểu hơn về anh chị, từ đó có sự chuẩn bị tốt nhất cho buổi trao đổi chuyên sâu nếu chúng ta có cơ hội đồng hành.</p>' +
      '<p>Anh chị vui lòng dành khoảng 5–7 phút để hoàn thành biểu mẫu nhé.</p>' +
      '</div>' +
      '<div class="hero-meta">THỜI GIAN HOÀN THÀNH: 5–7 PHÚT</div>' +
      '</section>';
  }

  function renderFormProgress() {
    var active = SECTIONS[state.currentStep] || SECTIONS[0];
    return '<div class="mobile-step-head">' +
      '<span>Phần ' + active.num + ' / 05</span>' +
      '<span>' + esc(active.shortLabel) + '</span>' +
      '</div>' +
      '<ol class="progress-list">' +
      SECTIONS.map(function (s, idx) {
        var cls = 'progress-btn' + (idx === state.currentStep ? ' is-active' : '');
        return '<li class="progress-item">' +
          '<button type="button" class="' + cls + '" data-step-jump="' + idx + '" aria-label="Phần ' + s.num + ': ' + esc(s.shortLabel) + '">' +
          '<span class="progress-num">' + s.num + '</span>' +
          '<span class="progress-label">' + esc(s.shortLabel) + '</span>' +
          '</button></li>';
      }).join('') +
      '</ol>';
  }

  function renderTextAreaField(opts) {
    var reqMark = opts.required ? '<span class="field-req" aria-hidden="true">*</span>' : '<span class="field-opt">(Không bắt buộc)</span>';
    return '<div class="field" data-field="' + esc(opts.name) + '">' +
      '<label class="field-label" for="' + esc(opts.id) + '">' + esc(opts.label) + reqMark + '</label>' +
      '<textarea class="field-textarea" id="' + esc(opts.id) + '" name="' + esc(opts.name) + '" rows="3" placeholder="' + esc(opts.placeholder) + '"' +
      (opts.required ? ' required aria-required="true"' : '') + ' aria-describedby="err_' + esc(opts.name) + '"></textarea>' +
      '<p class="field-error" id="err_' + esc(opts.name) + '" role="alert"></p>' +
      '</div>';
  }

  function renderRadioGroup(opts) {
    var cls = 'radio-group' + (opts.inline ? ' radio-group--inline' : '');
    return '<div class="field" data-field="' + esc(opts.name) + '">' +
      '<span class="field-label" id="lbl_' + esc(opts.name) + '">' + esc(opts.label) + '<span class="field-req" aria-hidden="true">*</span></span>' +
      '<div class="' + cls + '" role="radiogroup" aria-labelledby="lbl_' + esc(opts.name) + '" aria-describedby="err_' + esc(opts.name) + '">' +
      opts.options.map(function (o, i) {
        var val = typeof o === 'string' ? o : o.value;
        var lab = typeof o === 'string' ? o : o.label;
        var rid = opts.name + '_' + i;
        return '<label class="radio-card" for="' + esc(rid) + '">' +
          '<input type="radio" id="' + esc(rid) + '" name="' + esc(opts.name) + '" value="' + esc(val) + '">' +
          '<span class="radio-dot" aria-hidden="true"></span>' +
          '<span class="radio-text">' + esc(lab) + '</span>' +
          '</label>';
      }).join('') +
      '</div>' +
      '<p class="field-error" id="err_' + esc(opts.name) + '" role="alert"></p>' +
      '</div>';
  }

  function renderContactSection() {
    return '<section class="form-section" id="sec-01" data-step="0">' +
      '<h2 class="section-heading">01 — THÔNG TIN KẾT NỐI</h2>' +
      '<p class="section-desc">Những thông tin cơ bản để Thuận có thể liên hệ và trao đổi với anh chị.</p>' +
      '<div class="field" data-field="full_name">' +
      '<label class="field-label" for="fFullName">Họ và tên<span class="field-req" aria-hidden="true">*</span></label>' +
      '<input class="field-input" type="text" id="fFullName" name="full_name" autocomplete="name" placeholder="Nhập họ và tên" required aria-required="true" aria-describedby="err_full_name">' +
      '<p class="field-error" id="err_full_name" role="alert"></p>' +
      '</div>' +
      renderRadioGroup({
        name: 'preferred_pronoun',
        label: 'Anh/chị muốn Thuận xưng hô như thế nào?',
        options: V.PRONOUN_OPTIONS,
        inline: true
      }) +
      '<div class="field-grid-2">' +
      '<div class="field" data-field="phone">' +
      '<label class="field-label" for="fPhone">Số điện thoại / Zalo</label>' +
      '<input class="field-input" type="tel" id="fPhone" name="phone" autocomplete="tel" inputmode="tel" placeholder="Nhập số điện thoại" aria-describedby="err_phone contactHelper">' +
      '<p class="field-error" id="err_phone" role="alert"></p>' +
      '</div>' +
      '<div class="field" data-field="email">' +
      '<label class="field-label" for="fEmail">Email</label>' +
      '<input class="field-input" type="email" id="fEmail" name="email" autocomplete="email" placeholder="Nhập email" aria-describedby="err_email contactHelper">' +
      '<p class="field-error" id="err_email" role="alert"></p>' +
      '</div>' +
      '</div>' +
      '<div class="field" data-field="contact_method" style="margin-top:8px">' +
      '<p class="field-helper" id="contactHelper" style="margin-top:0">Anh/chị vui lòng cung cấp ít nhất một trong hai thông tin liên hệ.</p>' +
      '<p class="field-error" id="err_contact_method" role="alert"></p>' +
      '</div>' +
      '</section>';
  }

  function renderCurrentSituationSection() {
    return '<section class="form-section" id="sec-02" data-step="1">' +
      '<h2 class="section-heading">02 — BỐI CẢNH VÀ MỤC TIÊU HIỆN TẠI</h2>' +
      '<p class="section-desc">Thuận muốn hiểu hơn về công việc, hoạt động kinh doanh và những điều anh chị đang mong muốn thay đổi.</p>' +
      renderTextAreaField({
        id: 'fQ1', name: 'current_profession', required: true,
        label: '1. Hiện tại anh/chị đang làm công việc, kinh doanh hoặc hoạt động trong lĩnh vực nào?',
        placeholder: 'Chia sẻ về nghề nghiệp, chuyên môn, lĩnh vực kinh doanh hoặc vai trò hiện tại...'
      }) +
      renderTextAreaField({
        id: 'fQ2', name: 'desired_outcome', required: true,
        label: '2. Anh/chị đang mong muốn cải thiện hoặc đạt được điều gì trong công việc và hoạt động kinh doanh?',
        placeholder: 'Điều anh/chị muốn thay đổi hoặc đạt được...'
      }) +
      renderTextAreaField({
        id: 'fQ3', name: 'main_obstacle', required: true,
        label: '3. Trở ngại lớn nhất khiến anh/chị chưa đạt được điều đó là gì?',
        placeholder: 'Chia sẻ khó khăn lớn nhất hiện tại...'
      }) +
      renderTextAreaField({
        id: 'fQ4', name: 'previous_solutions', required: false,
        label: '4. Anh/chị đã từng thử những giải pháp nào? Kết quả ra sao?',
        placeholder: 'Những cách anh/chị đã thực hiện và kết quả...'
      }) +
      renderRadioGroup({
        name: 'implementation_timeline',
        label: '5. Nếu tìm được giải pháp phù hợp, anh/chị dự kiến khi nào có thể bắt đầu?',
        options: V.TIMELINE_OPTIONS,
        inline: false
      }) +
      '</section>';
  }

  function renderBrandDirectionSection() {
    return '<section class="form-section" id="sec-03" data-step="2">' +
      '<h2 class="section-heading">03 — BẢN SẮC VÀ ĐỊNH HƯỚNG THƯƠNG HIỆU</h2>' +
      '<p class="section-desc">Đây là phần giúp Thuận hiểu không chỉ anh chị đang làm gì, mà còn hiểu những giá trị và tiềm năng có thể phát triển thành một thương hiệu cá nhân khác biệt.</p>' +
      renderTextAreaField({
        id: 'fQ6', name: 'unique_strengths', required: true,
        label: '6. Theo anh/chị, đâu là những thế mạnh, kinh nghiệm hoặc giá trị khác biệt mà mình đang sở hữu?',
        placeholder: 'Năng lực chuyên môn, kinh nghiệm thực tiễn, thành tựu, những trải nghiệm đặc biệt, phương pháp làm việc hoặc góc nhìn riêng về lĩnh vực của mình...'
      }) +
      renderTextAreaField({
        id: 'fQ7', name: 'future_vision', required: true,
        label: '7. Trong 3–5 năm tới, anh/chị mong muốn xây dựng hình ảnh và vị thế của mình như thế nào trong lĩnh vực đang hoạt động?',
        placeholder: 'Anh/chị muốn được mọi người nhớ đến như một người như thế nào? Muốn tạo ra những giá trị gì? Muốn có tầm ảnh hưởng hoặc đóng góp ra sao?'
      }) +
      '</section>';
  }

  function renderServiceCard(opts) {
    return '<article class="service-card">' +
      '<p class="service-card__eyebrow">' + esc(opts.eyebrow) + '</p>' +
      '<h3 class="service-card__title">' + esc(opts.title) + '</h3>' +
      '<div class="service-card__price-row">' +
      '<span class="service-card__price">' + esc(opts.price) + '</span>' +
      '<span class="service-card__duration">' + esc(opts.duration) + '</span>' +
      '</div>' +
      '<p class="service-card__desc">' + esc(opts.desc) + '</p>' +
      '<ul class="service-card__list">' +
      opts.deliverables.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') +
      '</ul>' +
      '</article>';
  }

  function renderServiceSelectionSection(cfg) {
    var priceDiag = vnd((cfg && cfg.price_diagnosis) || 2900000);
    var priceArch = vnd((cfg && cfg.price_architecture) || 29800000);
    return '<section class="form-section" id="sec-04" data-step="3">' +
      '<h2 class="section-heading">04 — GIẢI PHÁP ANH/CHỊ QUAN TÂM</h2>' +
      '<p class="section-desc">Thuận hiện có hai hình thức làm việc để phù hợp với những giai đoạn và mức độ nhu cầu khác nhau.</p>' +
      '<div class="service-grid">' +
      renderServiceCard({
        eyebrow: 'EXPERT DIAGNOSTIC',
        title: 'Chẩn đoán chuyên sâu 1:1',
        price: priceDiag,
        duration: '90 PHÚT',
        desc: 'Một buổi làm việc chuyên sâu nhằm đánh giá hiện trạng và xác định hướng phát triển.',
        deliverables: [
          'Hồ sơ đánh giá hiện trạng.',
          'Bản đồ những điểm nghẽn cần giải quyết.',
          '3 ưu tiên chiến lược cần tập trung.'
        ]
      }) +
      renderServiceCard({
        eyebrow: 'EXPERT SYSTEM ARCHITECTURE',
        title: 'Đồng hành thiết kế hệ thống chuyên gia',
        price: priceArch,
        duration: '6 TUẦN',
        desc: 'Chương trình đồng hành nhằm thiết kế hệ thống thương hiệu và kinh doanh chuyên gia.',
        deliverables: [
          'Định vị thương hiệu cá nhân.',
          'Thiết kế lời đề nghị giá trị và mô hình cung cấp dịch vụ.',
          'Chiến lược nội dung.',
          'Hệ thống kênh tiếp cận khách hàng.'
        ]
      }) +
      '</div>' +
      renderRadioGroup({
        name: 'interested_service',
        label: 'Anh/chị quan tâm đến hình thức nào dưới đây?',
        options: V.SERVICE_OPTIONS,
        inline: false
      }) +
      '<p class="service-footer-note">Mức phí đã bao gồm VAT. Anh/chị chỉ thực hiện thanh toán sau khi Thuận đã trao đổi và xác nhận mức độ phù hợp của nhu cầu.</p>' +
      '</section>';
  }

  function renderPrivacySection() {
    return '<section class="form-section" id="sec-05" data-step="4">' +
      '<h2 class="section-heading">05 — XÁC NHẬN VÀ BẢO MẬT</h2>' +
      '<div class="field" data-field="privacy_consent">' +
      '<label class="consent-box" for="fConsent">' +
      '<input type="checkbox" id="fConsent" name="privacy_consent" aria-required="true" aria-describedby="err_privacy_consent">' +
      '<span class="consent-text">' +
      '<p>Tôi đồng ý để Đào Thuận sử dụng những thông tin đã cung cấp nhằm tìm hiểu nhu cầu, đánh giá mức độ phù hợp và liên hệ trao đổi về các giải pháp liên quan.</p>' +
      '<p>Thông tin của tôi được bảo mật và không chia sẻ cho bên thứ ba, trừ trường hợp pháp luật có quy định khác.</p>' +
      '</span>' +
      '</label>' +
      '<p class="field-error" id="err_privacy_consent" role="alert"></p>' +
      '</div>' +
      '<div class="submit-wrap">' +
      '<button type="submit" class="btn" id="submitBtn">GỬI THÔNG TIN KẾT NỐI</button>' +
      '<p class="form-global-error hidden" id="formErr" role="alert"></p>' +
      '</div>' +
      '</section>';
  }

  function renderSuccessPage() {
    return '<div class="success-screen">' +
      '<div class="success-icon" aria-hidden="true">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' +
      '</div>' +
      '<h1 class="success-title">CẢM ƠN ANH CHỊ ĐÃ KẾT NỐI!</h1>' +
      '<div class="success-body">' +
      '<p>Mến chào anh chị,</p>' +
      '<p>Cảm ơn anh chị đã dành thời gian chia sẻ những thông tin về bản thân, công việc và định hướng tương lai.</p>' +
      '<p>Thuận đã nhận được thông tin đăng ký của anh chị.</p>' +
      '<p>Thuận sẽ trực tiếp xem xét và đánh giá nhu cầu để hiểu rõ hơn về tình hình hiện tại cũng như những mong muốn của anh chị.</p>' +
      '<p>Nếu nhận thấy có sự phù hợp, Thuận sẽ chủ động liên hệ để trao đổi thêm và thống nhất thời gian cho buổi phỏng vấn chuyên sâu.</p>' +
      '<p>Thuận tin rằng mỗi người đều có những giá trị riêng đáng được khám phá, phát triển và lan tỏa.</p>' +
      '<p>Hy vọng chúng ta sẽ có cơ hội gặp gỡ và đồng hành cùng nhau trên hành trình kiến tạo thương hiệu cá nhân.</p>' +
      '</div>' +
      '<div class="success-sign">' +
      '<p class="success-sign__regards">Thân mến,</p>' +
      '<p class="success-sign__name">ĐÀO THUẬN</p>' +
      '</div>' +
      '<div class="success-footer">PERSONAL BRAND ARCHITECTURE</div>' +
      '</div>';
  }

  // ==================== FORM DATA & VALIDATION UI ====================

  function readFormData() {
    var form = $('leadForm');
    if (!form) return {};
    function val(name) {
      var el = form.querySelector('[name="' + name + '"]');
      return el ? el.value : '';
    }
    function radio(name) {
      var el = form.querySelector('input[name="' + name + '"]:checked');
      return el ? el.value : '';
    }
    var consent = $('fConsent');
    return {
      full_name: val('full_name'),
      preferred_pronoun: radio('preferred_pronoun'),
      phone: val('phone'),
      email: val('email'),
      current_profession: val('current_profession'),
      desired_outcome: val('desired_outcome'),
      main_obstacle: val('main_obstacle'),
      previous_solutions: val('previous_solutions'),
      implementation_timeline: radio('implementation_timeline'),
      unique_strengths: val('unique_strengths'),
      future_vision: val('future_vision'),
      interested_service: radio('interested_service'),
      privacy_consent: Boolean(consent && consent.checked)
    };
  }

  function showFieldError(field, msg) {
    var wrap = document.querySelector('[data-field="' + field + '"]');
    var errEl = $('err_' + field);
    if (wrap) wrap.classList.toggle('has-error', Boolean(msg));
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.classList.toggle('is-visible', Boolean(msg));
    }
    var input = wrap ? wrap.querySelector('input, textarea') : null;
    if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  function applyValidationResult(res, fieldsToClear) {
    (fieldsToClear || []).forEach(function (f) {
      showFieldError(f, res.errors[f] || '');
    });
    Object.keys(res.errors).forEach(function (f) {
      showFieldError(f, res.errors[f]);
    });
  }

  function focusAndScrollToField(field) {
    if (!field) return;
    var targetField = field === 'contact_method' ? 'phone' : field;
    var wrap = document.querySelector('[data-field="' + targetField + '"]') || document.querySelector('[data-field="' + field + '"]');
    if (!wrap) return;
    if (state.isMobile) {
      var sec = wrap.closest('.form-section');
      if (sec) {
        var idx = parseInt(sec.getAttribute('data-step'), 10);
        if (!isNaN(idx) && idx !== state.currentStep) goToStep(idx, true);
      }
    }
    wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var focusable = wrap.querySelector('input, textarea');
    if (focusable) {
      setTimeout(function () {
        try { focusable.focus({ preventScroll: true }); } catch (e) { focusable.focus(); }
      }, 220);
    }
  }

  function validateSingleOnInteract(field) {
    var data = readFormData();
    if (field === 'phone' || field === 'email') {
      showFieldError('phone', V.validateField('phone', data));
      showFieldError('email', V.validateField('email', data));
      if (state.touched.phone && state.touched.email || state.submittedOnce || data.phone.trim() || data.email.trim()) {
        showFieldError('contact_method', V.validateField('contact_method', data));
      }
      return;
    }
    showFieldError(field, V.validateField(field, data));
  }

  function autoExpandTextarea(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(104, ta.scrollHeight) + 'px';
  }

  // ==================== DESKTOP PROGRESS & MOBILE 5-STEP ====================

  function syncViewportMode() {
    var nowMobile = window.innerWidth <= MOBILE_BP;
    state.isMobile = nowMobile;
    var surface = $('formSurface');
    if (surface) surface.classList.toggle('is-mobile-wizard', nowMobile);
    updateStepVisibility();
    updateProgressUI();
  }

  function updateStepVisibility() {
    var secs = document.querySelectorAll('#leadForm .form-section');
    Array.prototype.forEach.call(secs, function (sec, idx) {
      sec.classList.toggle('is-step-current', idx === state.currentStep);
    });
    renderStepNav();
  }

  function renderStepNav() {
    var nav = $('stepNav');
    if (!nav) return;
    var idx = state.currentStep;
    var isFirst = idx === 0;
    var isLast = idx === SECTIONS.length - 1;
    nav.classList.toggle('is-first-step', isFirst || isLast);
    if (isLast) {
      nav.innerHTML = '<button type="button" class="btn btn--secondary" id="prevStepBtn">Quay lại phần trước</button>';
    } else if (isFirst) {
      nav.innerHTML = '<button type="button" class="btn" id="nextStepBtn">Tiếp tục →</button>';
    } else {
      nav.innerHTML = '<button type="button" class="btn btn--secondary" id="prevStepBtn">← Quay lại</button>' +
        '<button type="button" class="btn" id="nextStepBtn">Tiếp tục →</button>';
    }
    var prev = $('prevStepBtn');
    var next = $('nextStepBtn');
    if (prev) prev.addEventListener('click', function () { goToStep(Math.max(0, state.currentStep - 1), true); });
    if (next) next.addEventListener('click', function () {
      var data = readFormData();
      var res = V.validateStep(state.currentStep, data);
      applyValidationResult(res, V.STEP_FIELDS[state.currentStep]);
      if (!res.ok) { focusAndScrollToField(res.firstField); return; }
      goToStep(Math.min(SECTIONS.length - 1, state.currentStep + 1), true);
    });
  }

  function goToStep(idx, scrollTop) {
    state.currentStep = Math.max(0, Math.min(SECTIONS.length - 1, idx));
    updateStepVisibility();
    updateProgressUI();
    if (scrollTop) {
      var bar = $('progressSlot');
      if (bar) bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function updateProgressUI() {
    var slot = $('progressSlot');
    if (!slot) return;
    var data = readFormData();
    slot.innerHTML = renderFormProgress();
    Array.prototype.forEach.call(slot.querySelectorAll('[data-step-jump]'), function (btn) {
      var idx = parseInt(btn.getAttribute('data-step-jump'), 10);
      var stepOk = V.validateStep(idx, data).ok;
      if (stepOk && idx !== state.currentStep) btn.classList.add('is-done');
      btn.addEventListener('click', function () {
        if (state.isMobile) {
          if (idx > state.currentStep) {
            var curRes = V.validateStep(state.currentStep, readFormData());
            applyValidationResult(curRes, V.STEP_FIELDS[state.currentStep]);
            if (!curRes.ok) { focusAndScrollToField(curRes.firstField); return; }
          }
          goToStep(idx, true);
        } else {
          state.currentStep = idx;
          updateProgressUI();
          var target = $(SECTIONS[idx].id);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  function bindScrollSpy() {
    if (typeof IntersectionObserver === 'undefined') return;
    var secs = document.querySelectorAll('#leadForm .form-section');
    var obs = new IntersectionObserver(function (entries) {
      if (state.isMobile) return;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var idx = parseInt(entry.target.getAttribute('data-step'), 10);
          if (!isNaN(idx) && idx !== state.currentStep) {
            state.currentStep = idx;
            updateProgressUI();
          }
        }
      });
    }, { rootMargin: '-25% 0px -60% 0px', threshold: 0 });
    Array.prototype.forEach.call(secs, function (sec) { obs.observe(sec); });
  }

  // ==================== MOUNT & EVENTS ====================

  function mountForm(cfg) {
    state.config = cfg || {};
    if (cfg && cfg.open === false) {
      showMessage('<h1>Biểu mẫu kết nối đang tạm đóng</h1><p>Thuận hiện đang kín lịch trao đổi chuyên sâu. Anh/chị vui lòng quay lại sau hoặc nhắn trực tiếp qua kênh liên hệ chính thức.</p>');
      return;
    }

    $('brandHeaderSlot').innerHTML = renderBrandHeader(true);
    $('heroSlot').innerHTML = renderHeroSection();
    $('sec01Slot').innerHTML = renderContactSection();
    $('sec02Slot').innerHTML = renderCurrentSituationSection();
    $('sec03Slot').innerHTML = renderBrandDirectionSection();
    $('sec04Slot').innerHTML = renderServiceSelectionSection(cfg);
    $('sec05Slot').innerHTML = renderPrivacySection();

    bindFormEvents();
    syncViewportMode();
    bindScrollSpy();
    showView('formView');
  }

  function bindFormEvents() {
    var form = $('leadForm');
    if (!form) return;

    Array.prototype.forEach.call(form.querySelectorAll('textarea'), function (ta) {
      ta.addEventListener('input', function () { autoExpandTextarea(ta); });
    });

    Array.prototype.forEach.call(form.querySelectorAll('input[type=text], input[type=tel], input[type=email], textarea'), function (el) {
      var name = el.getAttribute('name');
      if (!name || name === 'website') return;
      el.addEventListener('blur', function () {
        state.touched[name] = true;
        validateSingleOnInteract(name);
        updateProgressUI();
      });
      el.addEventListener('input', function () {
        if (state.touched[name] || state.submittedOnce) {
          validateSingleOnInteract(name);
        }
      });
    });

    Array.prototype.forEach.call(form.querySelectorAll('input[type=radio]'), function (r) {
      r.addEventListener('change', function () {
        var name = r.getAttribute('name');
        Array.prototype.forEach.call(form.querySelectorAll('input[name="' + name + '"]'), function (other) {
          var card = other.closest('.radio-card');
          if (card) card.classList.toggle('is-selected', other.checked);
        });
        state.touched[name] = true;
        validateSingleOnInteract(name);
        updateProgressUI();
      });
    });

    var consent = $('fConsent');
    if (consent) {
      consent.addEventListener('change', function () {
        state.touched.privacy_consent = true;
        validateSingleOnInteract('privacy_consent');
        updateProgressUI();
      });
    }

    form.addEventListener('submit', onFormSubmit);
    window.addEventListener('resize', syncViewportMode);
  }

  function onFormSubmit(ev) {
    ev.preventDefault();
    if (state.submitting) return;
    state.submittedOnce = true;

    var globalErr = $('formErr');
    if (globalErr) { globalErr.textContent = ''; globalErr.classList.add('hidden'); }

    var data = readFormData();
    var res = V.validateAll(data);
    var allFields = [];
    V.STEP_FIELDS.forEach(function (arr) { allFields = allFields.concat(arr); });
    applyValidationResult(res, allFields);

    if (!res.ok) {
      focusAndScrollToField(res.firstField);
      return;
    }

    var btn = $('submitBtn');
    state.submitting = true;
    btn.disabled = true;
    btn.textContent = 'ĐANG GỬI THÔNG TIN...';

    var payload = V.buildCrmPayload(data, sourceCode(), $('fWebsite').value);

    api('submit', '', payload).then(function (resp) {
      state.submitting = false;
      if (resp && resp.lead_token) {
        try { localStorage.setItem(STORE_KEY, resp.lead_token); } catch (e) {}
      }
      // SCREEN 02 — Success Page độc lập, chỉ hiện sau khi backend xác nhận đã lưu thành công
      $('successView').innerHTML = renderSuccessPage();
      showView('successView');
    }).catch(function () {
      state.submitting = false;
      btn.disabled = false;
      btn.textContent = 'GỬI THÔNG TIN KẾT NỐI';
      if (globalErr) {
        globalErr.textContent = 'Đã xảy ra lỗi khi gửi thông tin. Anh/chị vui lòng thử lại.';
        globalErr.classList.remove('hidden');
      }
    });
  }

  // ==================== STATUS VIEW (#l=<token>) ====================

  function loadStatus(token) {
    clearTimeout(pollTimer);
    $('statusHeaderSlot').innerHTML = renderBrandHeader(false);
    api('status', token).then(function (v) { renderStatus(token, v); }).catch(function (e) {
      showMessage('<h1>Không mở được hồ sơ</h1><p>' + esc(e.message) + '</p><a class="btn btn--secondary" href="dang-ky.html">Quay lại biểu mẫu kết nối</a>');
    });
  }

  function renderStatus(token, v) {
    var who = v.salutation === 'anh' || v.salutation === 'chị' ? v.salutation : 'anh/chị';
    var Who = who.charAt(0).toUpperCase() + who.slice(1);
    var title = 'Chào ' + who + ' ' + v.name;
    var html = '';
    var stErr = $('stErr');
    stErr.textContent = '';
    stErr.classList.add('hidden');
    clearTimeout(pollTimer);

    if (v.status === 'AI_REVIEW') {
      html = '<div class="status-card"><span class="status-badge">Đang xem xét</span><p>Thuận đã nhận thông tin và đang xem xét kỹ để đề xuất bước phù hợp nhất cho ' + who + '.</p>' +
        '<p class="muted">Trang này tự cập nhật. ' + Who + ' cũng sẽ nhận email khi có kết quả – có thể đóng trang và quay lại bằng đúng đường link này.</p></div>';
      if (pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token); }, 20000); }
    } else if (v.status === 'PENDING_INFO') {
      html = '<div class="status-card"><span class="status-badge status-badge--warn">Cần bổ sung thông tin</span><p>Để đánh giá chính xác hơn, ' + who + ' vui lòng chia sẻ thêm vài thông tin ngắn:</p>' +
        (v.questions || []).map(function (q, i) {
          return '<div class="field"><label class="field-label" for="m' + i + '">' + esc(q) + '</label><textarea class="field-textarea" id="m' + i + '" data-q="' + esc(q) + '" rows="3"></textarea></div>';
        }).join('') + '<button class="btn" id="moreBtn">GỬI THÔNG TIN BỔ SUNG</button></div>';
    } else if (v.status === 'QUALIFIED' || v.status === 'PAY_CLAIMED') {
      title = Who + ' ' + v.name + ' phù hợp với buổi chẩn đoán 1:1';
      var bank = v.bank || {};
      var payBlock = v.qr_url ? '<img class="status-qr" src="' + esc(v.qr_url) + '" alt="Mã QR chuyển khoản">' : '';
      html = '<div class="status-card"><p>Nhu cầu ' + who + ' chia sẻ phù hợp với <strong>Expert Diagnostic</strong> – buổi chẩn đoán chuyên sâu 1:1 trong 90 phút. Sau buổi, ' + who +
        ' nhận hồ sơ đánh giá hiện trạng, bản đồ điểm nghẽn và 3 ưu tiên chiến lược.</p>' +
        '<ol class="status-steps"><li>Chuyển phí chẩn đoán <strong>' + vnd(v.price) + '</strong> (đã bao gồm VAT).</li>' +
        (v.booking_url ? '<li>Chọn lịch buổi trao đổi.</li>' : '') +
        '<li>Nhận link phần Chuẩn bị ngay sau khi xác nhận phí.</li></ol></div>' +
        '<div class="status-card"><h2>Thông tin thanh toán</h2>' + payBlock +
        '<dl class="status-kv">' +
        (bank.account ? '<dt>Số tài khoản</dt><dd>' + esc(bank.account) + ' <button type="button" class="copy-btn" data-copy="' + esc(bank.account) + '">Chép</button></dd>' : '') +
        (bank.name ? '<dt>Chủ tài khoản</dt><dd>' + esc(bank.name) + '</dd>' : '') +
        '<dt>Số tiền</dt><dd>' + vnd(v.price) + '</dd>' +
        '<dt>Nội dung</dt><dd>' + esc(v.pay_code) + ' <button type="button" class="copy-btn" data-copy="' + esc(v.pay_code) + '">Chép</button></dd></dl>' +
        (!v.qr_url && !bank.account ? '<p class="muted" style="margin-top:12px">Thuận sẽ gửi thông tin tài khoản qua Zalo/email. Khi chuyển khoản, ' + who + ' ghi đúng nội dung ở trên.</p>' : '') +
        (v.status === 'PAY_CLAIMED'
          ? '<p style="margin-top:16px"><span class="status-badge status-badge--warn">Đang xác nhận khoản chuyển</span></p><p class="muted">Ngay khi xác nhận, hệ thống sẽ gửi email kèm link phần Chuẩn bị.</p>'
          : '<button type="button" class="btn btn--secondary" id="paidBtn" style="margin-top:16px">TÔI ĐÃ CHUYỂN KHOẢN</button>') +
        '</div>' +
        (v.booking_url ? '<div class="status-card"><h2>Đặt lịch buổi gặp</h2>' + (v.booked ? '<p><span class="status-badge status-badge--ok">Đã chọn lịch</span></p>' : '') +
          '<a class="btn" id="bookBtn" target="_blank" rel="noopener" href="' + esc(v.booking_url) + '">' + (v.booked ? 'XEM / ĐỔI LỊCH' : 'CHỌN LỊCH') + '</a></div>' : '');
      if (v.status === 'PAY_CLAIMED' && pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token); }, 30000); }
    } else if (v.status === 'CONVERTED') {
      title = 'Chào mừng ' + who + ' ' + v.name;
      html = '<div class="status-card"><span class="status-badge status-badge--ok">Đã xác nhận phí</span><p>Bước tiếp theo là phần Chuẩn bị (khoảng 15 phút) để buổi gặp đi thẳng vào điều quan trọng nhất với ' + who + '.</p>' +
        (v.client_link ? '<a class="btn" href="' + esc(v.client_link) + '">BẮT ĐẦU PHẦN CHUẨN BỊ</a>' : '<p class="muted">Link phần Chuẩn bị đã được gửi qua email.</p>') +
        (v.booking_url && !v.booked ? '<a class="btn btn--secondary" style="margin-top:10px" target="_blank" rel="noopener" href="' + esc(v.booking_url) + '" id="bookBtn">CHỌN LỊCH BUỔI GẶP</a>' : '') + '</div>';
    } else if (v.status === 'NURTURE') {
      html = '<div class="status-card"><p>Cảm ơn ' + who + ' đã chia sẻ. Ở thời điểm này, bước phù hợp nhất là ' + who + ' tiếp tục làm rõ mục tiêu và thời điểm bắt đầu. ' +
        'Thuận sẽ gửi một vài nội dung hữu ích và liên hệ lại khi phù hợp.</p><p class="muted">Nếu muốn bắt đầu sớm hơn, ' + who + ' chỉ cần trả lời email đã nhận.</p></div>';
    } else if (v.status === 'DISQUALIFIED') {
      html = '<div class="status-card"><p>Cảm ơn ' + who + ' đã tin tưởng chia sẻ. Sau khi xem kỹ, nhu cầu hiện tại của ' + who +
        ' nằm ngoài phạm vi Thuận đang làm tốt nhất, nên chưa thể nhận đồng hành lúc này. Chúc ' + who + ' sớm tìm được giải pháp phù hợp.</p></div>';
    } else {
      html = '<div class="status-card"><p>Hồ sơ đang được xử lý.</p></div>';
    }

    $('stTitle').textContent = title;
    $('stBody').innerHTML = html;
    showView('statusView');
    bindStatusEvents(token);
  }

  function bindStatusEvents(token) {
    Array.prototype.forEach.call(document.querySelectorAll('.copy-btn'), function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-copy');
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject())
          .then(function () { b.textContent = 'Đã chép'; })
          .catch(function () { window.prompt('Chép nội dung:', t); });
      });
    });
    var more = $('moreBtn');
    if (more) more.addEventListener('click', function () {
      var items = Array.prototype.map.call(document.querySelectorAll('#stBody textarea'), function (t) {
        return { q: t.getAttribute('data-q'), a: t.value.trim() };
      }).filter(function (x) { return x.a; });
      if (!items.length) {
        $('stErr').textContent = 'Anh/chị vui lòng trả lời ít nhất một câu.';
        $('stErr').classList.remove('hidden');
        return;
      }
      more.disabled = true;
      more.textContent = 'ĐANG GỬI THÔNG TIN...';
      api('answerMore', token, { answers: items }).then(function (v) { pollCount = 0; renderStatus(token, v); })
        .catch(function (e) {
          $('stErr').textContent = e.message;
          $('stErr').classList.remove('hidden');
          more.disabled = false;
          more.textContent = 'GỬI THÔNG TIN BỔ SUNG';
        });
    });
    var paid = $('paidBtn');
    if (paid) paid.addEventListener('click', function () {
      paid.disabled = true;
      api('claimPaid', token).then(function (v) { pollCount = 0; renderStatus(token, v); })
        .catch(function (e) {
          $('stErr').textContent = e.message;
          $('stErr').classList.remove('hidden');
          paid.disabled = false;
        });
    });
    var book = $('bookBtn');
    if (book) book.addEventListener('click', function () { api('markBooked', token).catch(function () {}); });
  }

  // ==================== BOOT ====================

  function boot() {
    var token = hashToken();
    if (token) { loadStatus(token); return; }
    api('config').then(mountForm).catch(function () { mountForm({}); });
  }

  window.addEventListener('hashchange', function () { pollCount = 0; boot(); });
  boot();
})();
