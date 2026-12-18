/**
 * dang-ky.js — Hệ thống tiếp nhận khách hàng (Personal Brand Intake Form — COS Stage 1–2)
 * ĐÀO THUẬN | PERSONAL BRAND ARCHITECTURE (Apple Porcelain Minimalism + OKLCH)
 *
 * Cấu trúc component tách biệt:
 *   BrandHeader · HeroSection · ContactSection · CurrentSituationSection
 *   BrandDirectionSection · ServiceSelectionSection · PrivacySection · SuccessPage · StatusView
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var V = window.IntakeValidation;
  var STORE_KEY = 'thcn_lead_token';

  var state = {
    touched: {},
    submittedOnce: false,
    submitting: false,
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
    }).catch(function () {
      throw new Error('Mạng đang yếu nên chưa kết nối được. Anh chị thử lại giúp Thuận nhé.');
    }).then(function (r) {
      if (!r.ok) throw new Error('Kết nối máy chủ không thành công.');
      return r.json();
    }).then(function (res) {
      if (!res || !res.ok) {
        var err = new Error((res && res.error) || 'Đã xảy ra lỗi khi gửi thông tin. Anh chị vui lòng thử lại.');
        err.fromServer = true;
        throw err;
      }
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
      '<a class="brand-logo-link" href="dang-ky.html" aria-label="Đào Thuận — Personal Brand Architecture">' +
      '<img class="brand-logo" src="logo-dao-thuan.svg" alt="Đào Thuận — Strategic Thinking &amp; Execution">' +
      '</a>' +
      (stored
        ? '<a class="brand-return-link" href="#l=' + encodeURIComponent(stored) + '">Xem hồ sơ đã gửi</a>'
        : '<span class="brand-tag">PERSONAL BRAND ARCHITECTURE</span>') +
      '</header>';
  }

  function renderHeroSection() {
    return '<section class="hero">' +
      '<div class="hero-inner">' +
      '<div class="hero-top">' +
      '<div class="hero-eyebrow-row"><span class="hero-rule" aria-hidden="true"></span><p class="hero-eyebrow">Kết nối cùng Đào Thuận</p></div>' +
      '</div>' +
      '<h1 class="hero-title">Khởi đầu hành trình <span class="hero-title__line">thương hiệu cá nhân</span></h1>' +
      '<div class="hero-divider" aria-hidden="true"></div>' +
      '<div class="hero-intro">' +
      '<p class="hero-greeting">Mến chào anh chị,</p>' +
      '<p>Đào Thuận rất vui khi anh chị ghé thăm và dành thời gian kết nối.</p>' +
      '<p>Một thương hiệu cá nhân có giá trị không chỉ bắt đầu từ cách chúng ta xuất hiện trước công chúng, mà còn từ việc thấu hiểu chính mình: năng lực, trải nghiệm, thế giới quan, những giá trị theo đuổi và con đường muốn xây dựng trong tương lai.</p>' +
      '<p>Thông qua một vài thông tin dưới đây, Thuận mong muốn hiểu hơn về anh chị, từ đó có sự chuẩn bị tốt nhất cho buổi trao đổi chuyên sâu nếu chúng ta có cơ hội đồng hành.</p>' +
      '<p class="hero-closing">Anh chị vui lòng dành vài phút hoàn thành biểu mẫu giúp Thuận nhé!</p>' +
      '</div>' +
      '<div class="hero-footer">' +
      '<span class="hero-meta hero-meta--full"><span class="hero-meta__dot" aria-hidden="true"></span>THỜI GIAN HOÀN THÀNH: 5–7 PHÚT</span>' +
      '<span class="hero-sign-mark">ĐÀO THUẬN</span>' +
      '</div>' +
      '</div>' +
      '</section>';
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
    var cls = 'radio-group' + (opts.inline ? ' radio-group--inline' : '') + (opts.pair ? ' radio-group--pair' : '');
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
          '<span class="radio-text">' + esc(lab) + (o.desc ? '<span class="radio-desc">' + esc(o.desc) + '</span>' : '') + '</span>' +
          '</label>';
      }).join('') +
      '</div>' +
      '<p class="field-error" id="err_' + esc(opts.name) + '" role="alert"></p>' +
      (opts.extraHtml || '') +
      '</div>';
  }

  function renderContactSection() {
    var otherInput = '<div class="field pronoun-other-wrap hidden" id="pronounOtherWrap" data-field="preferred_pronoun_other">' +
      '<input class="field-input" type="text" id="fPronounOther" name="preferred_pronoun_other" placeholder="Nhập cách xưng hô mong muốn (VD: Cô, Chú, Em, Thầy...)" aria-label="Cách xưng hô khác" aria-describedby="err_preferred_pronoun_other">' +
      '<p class="field-error" id="err_preferred_pronoun_other" role="alert"></p>' +
      '</div>';

    return '<section class="form-section form-module" id="sec-01">' +
      '<div class="section-head">' +
      '<h2 class="section-heading">Thông tin kết nối</h2>' +
      '<p class="section-desc">Những thông tin cơ bản để Thuận có thể liên hệ và trao đổi với anh chị.</p>' +
      '</div>' +
      '<div class="field" data-field="full_name">' +
      '<label class="field-label" for="fFullName">Họ và tên<span class="field-req" aria-hidden="true">*</span></label>' +
      '<input class="field-input" type="text" id="fFullName" name="full_name" autocomplete="name" placeholder="Nhập họ và tên" required aria-required="true" aria-describedby="err_full_name">' +
      '<p class="field-error" id="err_full_name" role="alert"></p>' +
      '</div>' +
      renderRadioGroup({
        name: 'preferred_pronoun',
        label: 'Anh chị muốn Thuận xưng hô như thế nào?',
        options: V.PRONOUN_OPTIONS,
        inline: true,
        extraHtml: otherInput
      }) +
      '<div class="field-grid-2">' +
      '<div class="field" data-field="phone">' +
      '<label class="field-label" for="fPhone">Số điện thoại / Zalo</label>' +
      '<input class="field-input" type="tel" id="fPhone" name="phone" autocomplete="tel" inputmode="tel" placeholder="Nhập số điện thoại" aria-describedby="err_phone err_contact_method">' +
      '<p class="field-error" id="err_phone" role="alert"></p>' +
      '</div>' +
      '<div class="field" data-field="email">' +
      '<label class="field-label" for="fEmail">Email</label>' +
      '<input class="field-input" type="email" id="fEmail" name="email" autocomplete="email" placeholder="Nhập email" aria-describedby="err_email err_contact_method">' +
      '<p class="field-error" id="err_email" role="alert"></p>' +
      '</div>' +
      '</div>' +
      '<div class="field" data-field="contact_method" style="margin-top:4px">' +
      '<p class="field-error" id="err_contact_method" role="alert"></p>' +
      '</div>' +
      '</section>';
  }

  function renderCurrentSituationSection() {
    return '<section class="form-section form-module" id="sec-02">' +
      '<div class="section-head">' +
      '<h2 class="section-heading">Bối cảnh và mục tiêu hiện tại</h2>' +
      '<p class="section-desc">Thuận muốn hiểu hơn về công việc, hoạt động kinh doanh và những điều anh chị đang mong muốn thay đổi.</p>' +
      '</div>' +
      renderTextAreaField({
        id: 'fQ1', name: 'current_profession', required: true,
        label: '1. Hiện tại anh chị đang làm công việc, kinh doanh hoặc hoạt động trong lĩnh vực nào?',
        placeholder: 'Chia sẻ về nghề nghiệp, chuyên môn, lĩnh vực kinh doanh hoặc vai trò hiện tại...'
      }) +
      renderTextAreaField({
        id: 'fQ2', name: 'desired_outcome', required: true,
        label: '2. Anh chị đang mong muốn cải thiện hoặc đạt được điều gì trong công việc và hoạt động kinh doanh?',
        placeholder: 'Điều anh chị muốn thay đổi hoặc đạt được...'
      }) +
      renderTextAreaField({
        id: 'fQ3', name: 'main_obstacle', required: true,
        label: '3. Trở ngại lớn nhất khiến anh chị chưa đạt được điều đó là gì?',
        placeholder: 'Chia sẻ khó khăn lớn nhất hiện tại...'
      }) +
      renderTextAreaField({
        id: 'fQ4', name: 'previous_solutions', required: false,
        label: '4. Anh chị đã từng thử những giải pháp nào? Kết quả ra sao?',
        placeholder: 'Những cách anh chị đã thực hiện và kết quả...'
      }) +
      renderRadioGroup({
        name: 'implementation_timeline',
        label: '5. Nếu tìm được giải pháp phù hợp, anh chị dự kiến khi nào có thể bắt đầu?',
        options: V.TIMELINE_OPTIONS,
        inline: false
      }) +
      '</section>';
  }

  function renderBrandDirectionSection() {
    return '<section class="form-section form-module" id="sec-03">' +
      '<div class="section-head">' +
      '<h2 class="section-heading">Bản sắc và định hướng thương hiệu</h2>' +
      '<p class="section-desc">Đây là phần giúp Thuận hiểu không chỉ anh chị đang làm gì, mà còn hiểu những giá trị và tiềm năng có thể phát triển thành một thương hiệu cá nhân khác biệt.</p>' +
      '</div>' +
      renderTextAreaField({
        id: 'fQ6', name: 'unique_strengths', required: true,
        label: '6. Theo anh chị, đâu là những thế mạnh, kinh nghiệm hoặc giá trị khác biệt mà mình đang sở hữu?',
        placeholder: 'Năng lực chuyên môn, kinh nghiệm thực tiễn, thành tựu, những trải nghiệm đặc biệt, phương pháp làm việc hoặc góc nhìn riêng về lĩnh vực của mình...'
      }) +
      renderTextAreaField({
        id: 'fQ7', name: 'future_vision', required: true,
        label: '7. Trong 3–5 năm tới, anh chị mong muốn xây dựng hình ảnh và vị thế của mình như thế nào trong lĩnh vực đang hoạt động?',
        placeholder: 'Anh chị muốn được mọi người nhớ đến như một người như thế nào? Muốn tạo ra những giá trị gì? Muốn có tầm ảnh hưởng hoặc đóng góp ra sao?'
      }) +
      '</section>';
  }

  function formatPriceParts(n) {
    return {
      amount: String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
      currency: 'VNĐ'
    };
  }

  function renderServiceItem(item) {
    var checkSvg = '<svg class="service-card__check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    if (typeof item === 'string') {
      return '<li>' + checkSvg + '<span>' + esc(item) + '</span></li>';
    }
    return '<li>' + checkSvg + '<span><strong class="service-card__item-lead">' + esc(item.lead) + ':</strong> ' + esc(item.text) + '</span></li>';
  }

  function renderSelectableServiceCard(opts) {
    var tierCls = ' service-card--navy' + (opts.flagship ? ' service-card--flagship' : '');
    var outcomeHtml = opts.outcome
      ? '<div class="service-card__callout"><strong>' + esc(opts.outcome.label) + ':</strong> ' + esc(opts.outcome.text) + '</div>'
      : '';
    return '<label class="service-card' + tierCls + '" for="' + esc(opts.id) + '">' +
      '<input type="radio" id="' + esc(opts.id) + '" name="interested_service" value="' + esc(opts.value) + '">' +
      '<div class="service-card__top">' +
      '<span class="service-card__eyebrow">' + esc(opts.eyebrow) + '</span>' +
      '<span class="service-card__duration">' + esc(opts.duration) + '</span>' +
      '</div>' +
      '<div class="service-card__brand-block">' +
      '<h3 class="service-card__title service-card__title--brand">' + esc(opts.brandName) + '</h3>' +
      '<p class="service-card__sub-en">' + esc(opts.subEn) + '</p>' +
      '<p class="service-card__tagline-sm">' + esc(opts.tagline) + '</p>' +
      '</div>' +
      '<div class="service-card__price-row">' +
      '<span class="service-card__price">' + esc(opts.priceParts.amount) + '</span>' +
      '<span class="service-card__currency">' + esc(opts.priceParts.currency) + '</span>' +
      '</div>' +
      '<p class="service-card__format">' + esc(opts.format) + '</p>' +
      '<div class="service-card__divider" aria-hidden="true"></div>' +
      '<p class="service-card__desc">' + esc(opts.desc) + '</p>' +
      '<p class="service-card__list-label">' + esc(opts.listLabel) + '</p>' +
      '<ul class="service-card__list">' +
      opts.deliverables.map(renderServiceItem).join('') +
      '</ul>' +
      outcomeHtml +
      '<span class="service-card__cta" data-cta-default="Chọn hình thức này" data-cta-selected="✓ Đã chọn hình thức này">Chọn hình thức này</span>' +
      '</label>';
  }

  function renderPersonalArchitectureCard(priceParts) {
    var pillars = [
      {
        num: '01.',
        name: 'VITALITY',
        en: 'THE FOUNDATION OF LIFE',
        vi: 'Nền tảng thể chất và sức khỏe',
        desc: 'Xây dựng nền tảng sức khỏe, thể lực, thói quen sinh hoạt và năng lượng sống.'
      },
      {
        num: '02.',
        name: 'PRESENCE',
        en: 'THE ART OF SELF-PRESENTATION',
        vi: 'Diện mạo và phong thái cá nhân',
        desc: 'Hoàn thiện hình ảnh, phong cách, trang phục, diện mạo và cách hiện diện trước người khác.'
      },
      {
        num: '03.',
        name: 'INNER CLARITY',
        en: 'THE ARCHITECTURE OF THE MIND',
        vi: 'Thanh lọc tâm trí, sáng tỏ nội tâm',
        desc: 'Rèn luyện khả năng quan sát bản thân, quản trị cảm xúc, giải phóng sự rối nhiễu và tổ chức tư duy.'
      },
      {
        num: '04.',
        name: 'LIFE COMPASS',
        en: 'THE PRINCIPLES OF LIVING',
        vi: 'La bàn định hướng cuộc đời',
        desc: 'Ứng dụng phương pháp 5 trụ cột cuộc đời của Đào Thuận để nhìn nhận, cân bằng và định hướng những phương diện quan trọng trong đời sống.'
      },
      {
        num: '05.',
        name: 'VALUE ARCHITECTURE',
        en: 'THE SYSTEM OF WORK AND VALUE',
        vi: 'Kiến trúc sự nghiệp và giá trị cá nhân',
        desc: 'Thiết kế thương hiệu cá nhân, định vị chuyên môn, sản phẩm, mô hình kinh doanh, hệ thống nội dung, phát triển khách hàng và ứng dụng AI.'
      }
    ];
    return '<label class="service-card service-card--navy service-card--private" for="svc_personal">' +
      '<input type="radio" id="svc_personal" name="interested_service" value="PERSONAL">' +
      '<div class="service-card__private-head">' +
      '<div class="service-card__private-title-wrap">' +
      '<div class="service-card__top service-card__top--inline">' +
      '<span class="service-card__eyebrow">03 · PRIVATE ADVISORY</span>' +
      '</div>' +
      '<div class="service-card__brand-block service-card__brand-block--private">' +
      '<h3 class="service-card__title service-card__title--lifecraft">LIFECRAFT</h3>' +
      '<p class="service-card__subtitle-en">The Art of Designing Your Life</p>' +
      '<p class="service-card__tagline">Kiến tạo cuộc đời có chủ đích.</p>' +
      '</div>' +
      '</div>' +
      '<div class="service-card__private-price-wrap">' +
      '<span class="service-card__price-caption">Mức đầu tư dự kiến</span>' +
      '<div class="service-card__price-row service-card__price-row--private">' +
      '<span class="service-card__price">' + esc(priceParts.amount) + '</span>' +
      '<span class="service-card__currency">' + esc(priceParts.currency) + '</span>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="service-card__divider" aria-hidden="true"></div>' +
      '<p class="service-card__desc">Dành cho anh chị mong muốn đầu tư sâu vào sự phát triển toàn diện của bản thân, không chỉ ở hình ảnh và sự nghiệp mà còn củng cố những nền tảng bên trong tạo nên chiều sâu của thương hiệu và chất lượng cuộc sống.</p>' +
      '<p class="service-card__list-label">Các phương diện tư vấn dự kiến:</p>' +
      '<div class="lifecraft-pillars">' +
      pillars.map(function (p) {
        return '<div class="lifecraft-pillar">' +
          '<div class="lifecraft-pillar__head">' +
          '<span class="lifecraft-pillar__num">' + esc(p.num) + '</span>' +
          '<span class="lifecraft-pillar__name">' + esc(p.name) + '</span>' +
          '</div>' +
          '<p class="lifecraft-pillar__en">' + esc(p.en) + '</p>' +
          '<p class="lifecraft-pillar__vi">' + esc(p.vi) + '</p>' +
          '<p class="lifecraft-pillar__desc">' + esc(p.desc) + '</p>' +
          '</div>';
      }).join('') +
      '</div>' +
      '<div class="service-card__callout service-card__callout--private">' +
      '<strong>Hình thức:</strong> Tư vấn cá nhân hóa, phối hợp chuyên gia theo từng lĩnh vực và thiết kế giải pháp theo nhu cầu thực tế.' +
      '</div>' +
      '<p class="service-card__advisory-note">Mức đầu tư dự kiến: ' + esc(priceParts.amount) + ' ' + esc(priceParts.currency) + '. Đây là chương trình tư vấn riêng, tiếp nhận theo hồ sơ. Phạm vi, điều kiện triển khai và mức phí chính thức sẽ được xác nhận sau khi trao đổi. Việc đăng ký quan tâm không phát sinh nghĩa vụ thanh toán.</p>' +
      '<div class="service-card__private-foot">' +
      '<span class="service-card__cta" data-cta-default="Đăng ký quan tâm theo hồ sơ" data-cta-selected="✓ Đã chọn chương trình này">Đăng ký quan tâm theo hồ sơ</span>' +
      '</div>' +
      '</label>';
  }

  function renderServiceSelectionSection(cfg) {
    var priceDiag = formatPriceParts((cfg && cfg.price_diagnosis) || 2900000);
    var priceArch = formatPriceParts((cfg && cfg.price_architecture) || 29800000);
    var pricePers = formatPriceParts((cfg && cfg.price_personal) || 500000000);
    return '<section class="form-section form-module" id="sec-04">' +
      '<div class="section-head">' +
      '<h2 class="section-heading">Giải pháp đồng hành</h2>' +
      '<p class="section-desc section-desc--lead">Biến chuyên môn thành hệ thống định vị rõ nét, thu hút đúng khách hàng và dễ dàng mở rộng.</p>' +
      '</div>' +
      '<div class="field" data-field="interested_service" role="radiogroup" aria-label="Chọn giải pháp đồng hành" aria-describedby="err_interested_service">' +
      '<div class="service-grid">' +
      renderSelectableServiceCard({
        id: 'svc_diagnostic',
        value: 'DIAGNOSTIC',
        flagship: false,
        eyebrow: '01 · ENTRY PROGRAM',
        brandName: 'CLARITY',
        subEn: 'THE POWER OF KNOWING YOURSELF',
        tagline: 'Thấu hiểu bản thân – Khai mở hướng đi.',
        priceParts: priceDiag,
        duration: '90 PHÚT · 1:1',
        format: '90 phút làm việc chuyên sâu 1:1.',
        desc: 'Dành cho anh chị đang muốn nhìn rõ vị thế hiện tại của thương hiệu cá nhân, chỉ đúng những vấn đề khiến mình làm nhiều mà chưa ra kết quả, và xác định hướng đi phù hợp nhất cho giai đoạn tới.',
        listLabel: 'Đầu ra:',
        deliverables: [
          'Hồ sơ đánh giá hiện trạng.',
          'Bản đồ điểm nghẽn và cơ hội.',
          '3 ưu tiên chiến lược cần tập trung.'
        ]
      }) +
      renderSelectableServiceCard({
        id: 'svc_architecture',
        value: 'ARCHITECTURE',
        flagship: true,
        eyebrow: '02 · CORE PROGRAM',
        brandName: 'BLUEPRINT',
        subEn: 'BUILD YOUR EXPERT BUSINESS',
        tagline: 'Kiến tạo mô hình kinh doanh chuyên gia.',
        priceParts: priceArch,
        duration: '6 TUẦN',
        format: 'Chương trình đồng hành trong 6 tuần.',
        desc: 'Dành cho anh chị muốn đồng hành xây dựng trọn vẹn từ định vị thương hiệu cá nhân đến hệ thống kinh doanh bền vững.',
        listLabel: 'Phạm vi đồng hành:',
        deliverables: [
          'Định vị thương hiệu cá nhân.',
          'Thiết kế sản phẩm, dịch vụ và lời đề nghị giá trị.',
          'Xây dựng chiến lược nội dung.',
          'Thiết kế hệ thống tiếp cận và chuyển đổi khách hàng.'
        ],
        outcome: {
          label: 'Đầu ra',
          text: 'Full Business System Blueprint – Bản thiết kế tổng thể hệ thống kinh doanh chuyên gia.'
        }
      }) +
      '</div>' +
      renderPersonalArchitectureCard(pricePers) +
      '<label class="service-card service-card--consult" for="svc_unsure">' +
      '<input type="radio" id="svc_unsure" name="interested_service" value="UNSURE">' +
      '<div class="service-card__wide-main">' +
      '<div class="service-card__wide-copy">' +
      '<p class="service-card__wide-kicker">TƯ VẤN LỰA CHỌN</p>' +
      '<p class="service-card__wide-title">Tôi muốn được tư vấn để lựa chọn hình thức phù hợp.</p>' +
      '<p class="service-card__wide-sub">Thuận sẽ đọc kỹ thông tin của anh chị và đề xuất hình thức đồng hành phù hợp nhất.</p>' +
      '</div>' +
      '</div>' +
      '<span class="service-card__cta" data-cta-default="Chọn mục này" data-cta-selected="✓ Đã chọn">Chọn mục này</span>' +
      '</label>' +
      '<p class="field-error" id="err_interested_service" role="alert"></p>' +
      '</div>' +
      '<div class="format-pick">' +
      renderRadioGroup({
        name: 'interview_format',
        label: 'Anh chị muốn phỏng vấn theo hình thức nào?',
        options: V.FORMAT_OPTIONS,
        pair: true
      }) +
      '</div>' +
      '<p class="service-footer-note">Anh chị chỉ thực hiện thanh toán sau khi Thuận đã trao đổi và xác nhận mức độ phù hợp của nhu cầu.</p>' +
      '</section>';
  }

  function renderPrivacySection() {
    return '<section class="form-section form-module" id="sec-05">' +
      '<div class="section-head">' +
      '<h2 class="section-heading">Xác nhận và bảo mật</h2>' +
      '</div>' +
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

  function renderSuccessPage(format) {
    return '<div class="success-wrap">' +
      '<div class="success-brand">' +
      '<img class="brand-logo" src="logo-dao-thuan.svg" alt="Đào Thuận — Strategic Thinking &amp; Execution">' +
      '</div>' +
      '<article class="success-screen">' +
      '<div class="success-hero">' +
      '<p class="success-kicker">ĐÃ TIẾP NHẬN THÔNG TIN</p>' +
      '<h1 class="success-title">THANK YOU!</h1>' +
      '<div class="success-ornament" aria-hidden="true"><span></span></div>' +
      '</div>' +
      '<div class="success-content">' +
      '<div class="success-body">' +
      '<p class="success-lead">Cảm ơn anh chị đã dành thời gian chia sẻ những thông tin về bản thân, công việc và định hướng tương lai.</p>' +
      '<p>Thuận đã nhận được thông tin đăng ký của anh chị.</p>' +
      '<p>Thuận sẽ trực tiếp xem xét và đánh giá nhu cầu để hiểu rõ hơn về tình hình hiện tại cũng như những mong muốn của anh chị.</p>' +
      '<p>Nếu nhận thấy có sự phù hợp, Thuận sẽ chủ động liên hệ để trao đổi thêm và ' + (format === 'online' ? 'gửi anh chị đường link phỏng vấn online' : 'thống nhất thời gian cho buổi phỏng vấn chuyên sâu') + '.</p>' +
      '<p>Thuận tin rằng mỗi người đều có những giá trị riêng đáng được khám phá, phát triển và lan tỏa.</p>' +
      '<p class="success-wish">Hy vọng chúng ta sẽ có cơ hội gặp gỡ và đồng hành cùng nhau trên hành trình kiến tạo thương hiệu cá nhân.</p>' +
      '</div>' +
      '<div class="success-sign">' +
      '<div>' +
      '<p class="success-sign__regards">Thân mến,</p>' +
      '<p class="success-sign__name">ĐÀO THUẬN</p>' +
      '</div>' +
      '<div class="success-footer">PERSONAL BRAND ARCHITECTURE</div>' +
      '</div>' +
      '</div>' +
      '</article>' +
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
      preferred_pronoun_other: val('preferred_pronoun_other'),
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
      interview_format: radio('interview_format'),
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
      if ((state.touched.phone && state.touched.email) || state.submittedOnce || data.phone.trim() || data.email.trim()) {
        showFieldError('contact_method', V.validateField('contact_method', data));
      }
      return;
    }
    showFieldError(field, V.validateField(field, data));
  }

  function syncPronounOtherVisibility(shouldFocus) {
    var wrap = $('pronounOtherWrap');
    var input = $('fPronounOther');
    if (!wrap) return;
    var checked = document.querySelector('input[name="preferred_pronoun"]:checked');
    var isOther = Boolean(checked && checked.value === 'khác');
    wrap.classList.toggle('hidden', !isOther);
    if (!isOther) {
      showFieldError('preferred_pronoun_other', '');
    } else if (shouldFocus && input) {
      input.focus();
    }
  }

  function syncServiceCardButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('label.service-card'), function (card) {
      var radio = card.querySelector('input[name="interested_service"]');
      var cta = card.querySelector('.service-card__cta');
      var checked = Boolean(radio && radio.checked);
      card.classList.toggle('is-selected', checked);
      if (cta) {
        cta.textContent = checked ? cta.getAttribute('data-cta-selected') : cta.getAttribute('data-cta-default');
      }
    });
  }

  // Trình duyệt mới tự giãn ô bằng CSS (field-sizing), không phải tính lại ở mỗi phím gõ
  var CSS_SIZES_FIELDS = Boolean(window.CSS && CSS.supports && CSS.supports('field-sizing', 'content'));

  function autoExpandTextarea(ta) {
    if (CSS_SIZES_FIELDS) return;
    var pageTop = window.pageYOffset;
    ta.style.height = 'auto';
    ta.style.height = Math.max(108, ta.scrollHeight + ta.offsetHeight - ta.clientHeight) + 'px';
    // Lúc ô co lại để đo, trang ngắn đi và có thể bị kéo lên: trả về đúng chỗ khách đang gõ
    if (window.pageYOffset !== pageTop) window.scrollTo({ top: pageTop, behavior: 'instant' });
  }

  // ==================== MOUNT & EVENTS ====================

  function mountForm(cfg) {
    state.config = cfg || {};
    if (cfg && cfg.open === false) {
      showMessage('<h1>Biểu mẫu kết nối đang tạm đóng</h1><p>Thuận hiện đang kín lịch trao đổi chuyên sâu. Anh chị vui lòng quay lại sau hoặc nhắn trực tiếp qua kênh liên hệ chính thức.</p>');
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
    showView('formView');
    restoreDraft();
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
      });
      el.addEventListener('input', function () {
        if (state.touched[name] || state.submittedOnce) {
          validateSingleOnInteract(name);
        }
      });
    });

    // Ngăn trình duyệt tự cuộn nhảy lên đầu thẻ khi bấm chọn các thẻ dịch vụ cao
    Array.prototype.forEach.call(form.querySelectorAll('label.service-card'), function (card) {
      card.addEventListener('click', function (ev) {
        var radio = card.querySelector('input[type="radio"]');
        if (!radio || ev.target === radio) return; // chọn bằng bàn phím: để trình duyệt tự xử lý
        ev.preventDefault();
        if (!radio.checked) {
          radio.checked = true;
          radio.dispatchEvent(new Event('change', { bubbles: true }));
        }
        try { radio.focus({ preventScroll: true }); } catch (e) {}
      });
    });

    Array.prototype.forEach.call(form.querySelectorAll('input[type=radio]'), function (r) {
      r.addEventListener('change', function () {
        var name = r.getAttribute('name');
        Array.prototype.forEach.call(form.querySelectorAll('input[name="' + name + '"]'), function (other) {
          var card = other.closest('.radio-card');
          if (card) card.classList.toggle('is-selected', other.checked);
        });
        if (name === 'preferred_pronoun') syncPronounOtherVisibility(true);
        if (name === 'interested_service') syncServiceCardButtons();
        state.touched[name] = true;
        validateSingleOnInteract(name);
      });
    });

    var consent = $('fConsent');
    if (consent) {
      consent.addEventListener('change', function () {
        state.touched.privacy_consent = true;
        validateSingleOnInteract('privacy_consent');
      });
    }

    form.addEventListener('submit', onFormSubmit);
    form.oninput = form.onchange = function () { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); };
    window.onpagehide = saveDraft;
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
      state.sent = true;
      writeStore(DRAFT_KEY, null);
      if (resp && resp.lead_token) {
        try { localStorage.setItem(STORE_KEY, resp.lead_token); } catch (e) {}
      }
      // SCREEN 02 — Success Page độc lập, chỉ hiện sau khi backend xác nhận đã lưu thành công
      $('successView').innerHTML = renderSuccessPage(data.interview_format);
      showView('successView');
    }).catch(function (e) {
      state.submitting = false;
      btn.disabled = false;
      btn.textContent = 'GỬI THÔNG TIN KẾT NỐI';
      if (globalErr) {
        globalErr.textContent = e && e.fromServer ? e.message : 'Mạng đang yếu nên chưa gửi được. Thông tin anh chị đã nhập vẫn còn, anh chị bấm gửi lại nhé.';
        globalErr.classList.remove('hidden');
      }
    });
  }

  // ==================== STATUS VIEW (#l=<token>) ====================

  function loadStatus(token, quiet) {
    clearTimeout(pollTimer);
    $('statusHeaderSlot').innerHTML = renderBrandHeader(false);
    api('status', token).then(function (v) { renderStatus(token, v); }).catch(function (e) {
      // Lượt tự cập nhật bị rớt mạng: giữ nguyên trang đang xem, lát nữa thử lại
      if (quiet && !e.fromServer) { pollTimer = setTimeout(function () { loadStatus(token, true); }, 30000); return; }
      showMessage('<h1>Không mở được hồ sơ</h1><p>' + esc(e.message) + '</p><a class="btn btn--secondary" href="dang-ky.html">Quay lại biểu mẫu kết nối</a>');
    });
  }

  function renderStatus(token, v) {
    var who = v.salutation === 'anh' || v.salutation === 'chị' ? v.salutation : 'anh chị';
    var Who = who.charAt(0).toUpperCase() + who.slice(1);
    var title = 'Chào ' + who + ' ' + v.name;
    var html = '';
    var stErr = $('stErr');
    stErr.textContent = '';
    stErr.classList.add('hidden');
    clearTimeout(pollTimer);

    if (v.status === 'AI_REVIEW') {
      html = '<div class="status-card"><span class="status-badge">Đang xem xét</span><p>Thuận đã nhận thông tin và đang xem xét kỹ để đề xuất bước phù hợp nhất cho ' + who + '.</p>' +
        '<p class="muted">Trang này tự cập nhật. ' + Who + (v.has_email === false ? ' có thể đóng trang và quay lại bằng đúng đường link này, Thuận cũng sẽ nhắn qua Zalo khi có kết quả.' : ' cũng sẽ nhận email khi có kết quả, có thể đóng trang và quay lại bằng đúng đường link này.') + '</p></div>';
      if (pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token, true); }, 20000); }
    } else if (v.status === 'PENDING_INFO') {
      html = '<div class="status-card"><span class="status-badge status-badge--warn">Cần bổ sung thông tin</span><p>Để đánh giá chính xác hơn, ' + who + ' vui lòng chia sẻ thêm vài thông tin ngắn:</p>' +
        (v.questions || []).map(function (q, i) {
          return '<div class="field"><label class="field-label" for="m' + i + '">' + esc(q) + '</label><textarea class="field-textarea" id="m' + i + '" data-q="' + esc(q) + '" rows="3"></textarea></div>';
        }).join('') + '<button class="btn" id="moreBtn">GỬI THÔNG TIN BỔ SUNG</button></div>';
    } else if (v.status === 'QUALIFIED' || v.status === 'PAY_CLAIMED') {
      var onl = v.format === 'online';
      title = Who + ' ' + v.name + (onl ? ' phù hợp với Expert Diagnostic' : ' phù hợp với buổi chẩn đoán 1:1');
      var bank = v.bank || {};
      var payBlock = v.qr_url ? '<img class="status-qr" src="' + esc(v.qr_url) + '" alt="Mã QR chuyển khoản">' : '';
      html = '<div class="status-card"><p>Nhu cầu ' + who + ' chia sẻ phù hợp với <strong>Expert Diagnostic</strong>' + (onl ? ' theo hình thức phỏng vấn online: ' + who + ' trả lời qua một đường link riêng, chia thành từng chặng ngắn. Sau đó, ' : ' – buổi chẩn đoán chuyên sâu 1:1 trong 90 phút. Sau buổi, ') + who +
        ' nhận hồ sơ đánh giá hiện trạng, bản đồ điểm nghẽn và 3 ưu tiên chiến lược.</p>' +
        '<ol class="status-steps"><li>Chuyển phí chẩn đoán <strong>' + vnd(v.price) + '</strong> (đã bao gồm VAT).</li>' +
        (v.booking_url ? '<li>Chọn lịch buổi trao đổi.</li>' : '') +
        '<li>Nhận link ' + (onl ? 'phỏng vấn online' : 'phần Chuẩn bị') + ' ngay sau khi xác nhận phí.</li></ol></div>' +
        '<div class="status-card"><h2>Thông tin thanh toán</h2>' + payBlock +
        '<dl class="status-kv">' +
        (bank.account ? '<dt>Số tài khoản</dt><dd>' + esc(bank.account) + ' <button type="button" class="copy-btn" data-copy="' + esc(bank.account) + '">Chép</button></dd>' : '') +
        (bank.name ? '<dt>Chủ tài khoản</dt><dd>' + esc(bank.name) + '</dd>' : '') +
        '<dt>Số tiền</dt><dd>' + vnd(v.price) + '</dd>' +
        '<dt>Nội dung</dt><dd>' + esc(v.pay_code) + ' <button type="button" class="copy-btn" data-copy="' + esc(v.pay_code) + '">Chép</button></dd></dl>' +
        (!v.qr_url && !bank.account ? '<p class="muted" style="margin-top:12px">Thuận sẽ gửi thông tin tài khoản qua Zalo/email. Khi chuyển khoản, ' + who + ' ghi đúng nội dung ở trên.</p>' : '') +
        (v.status === 'PAY_CLAIMED'
          ? '<p style="margin-top:16px"><span class="status-badge status-badge--warn">Đang xác nhận khoản chuyển</span></p><p class="muted">Ngay khi xác nhận, ' + who + ' sẽ nhận link ' + (onl ? 'phỏng vấn online' : 'phần Chuẩn bị') + ' qua ' + (v.has_email === false ? 'Zalo' : 'email') + '.</p>'
          : '<button type="button" class="btn btn--secondary" id="paidBtn" style="margin-top:16px">TÔI ĐÃ CHUYỂN KHOẢN</button>') +
        '</div>' +
        (v.booking_url ? '<div class="status-card"><h2>Đặt lịch buổi gặp</h2>' + (v.booked ? '<p><span class="status-badge status-badge--ok">Đã chọn lịch</span></p>' : '') +
          '<a class="btn" id="bookBtn" target="_blank" rel="noopener" href="' + esc(v.booking_url) + '">' + (v.booked ? 'XEM / ĐỔI LỊCH' : 'CHỌN LỊCH') + '</a></div>' : '');
      if (v.status === 'PAY_CLAIMED' && pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token, true); }, 30000); }
    } else if (v.status === 'CONVERTED' && v.format === 'online') {
      title = 'Chào mừng ' + who + ' ' + v.name;
      html = '<div class="status-card"><span class="status-badge status-badge--ok">Đã xác nhận phí</span><p>Bài phỏng vấn online của ' + who + ' đã sẵn sàng. Bài chia thành từng chặng ngắn, ' + who + ' nghỉ giữa chừng rồi làm tiếp lúc nào cũng được.</p>' +
        (v.client_link ? '<a class="btn" href="' + esc(v.client_link) + '">BẮT ĐẦU PHỎNG VẤN</a>' : '<p class="muted">Link phỏng vấn đã được gửi qua email.</p>') + '</div>';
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
        $('stErr').textContent = 'Anh chị vui lòng trả lời ít nhất một câu.';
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
      paid.textContent = 'ĐANG GHI NHẬN...';
      api('claimPaid', token).then(function (v) { pollCount = 0; renderStatus(token, v); })
        .catch(function (e) {
          $('stErr').textContent = e.message;
          $('stErr').classList.remove('hidden');
          paid.disabled = false;
          paid.textContent = 'TÔI ĐÃ CHUYỂN KHOẢN';
        });
    });
    var book = $('bookBtn');
    if (book) book.addEventListener('click', function () { api('markBooked', token).catch(function () {}); });
  }

  // ==================== BOOT ====================

  function boot() {
    var token = hashToken();
    if (token) { loadStatus(token); return; }
    // Hiện biểu mẫu ngay bằng giá đã biết, máy chủ trả lời sau thì chỉ cập nhật chỗ khác đi
    var known = readStore(CFG_KEY) || {};
    mountForm(known.open === false ? {} : known);
    api('config').then(function (cfg) {
      writeStore(CFG_KEY, cfg);
      if (cfg && cfg.open === false) mountForm(cfg);
      else applyPrices(cfg);
    }).catch(function () {});
  }

  function applyPrices(cfg) {
    state.config = cfg || {};
    [['svc_diagnostic', 'price_diagnosis'], ['svc_architecture', 'price_architecture'], ['svc_personal', 'price_personal']].forEach(function (x) {
      var radio = $(x[0]), el = radio && radio.parentNode.querySelector('.service-card__price');
      if (el && cfg && cfg[x[1]]) el.textContent = formatPriceParts(cfg[x[1]]).amount;
    });
  }

  // ==================== GIỮ NHÁP BIỂU MẪU ====================
  // Biểu mẫu mất 5–7 phút: khách lỡ tải lại trang hoặc chuyển qua ứng dụng khác thì chữ vẫn còn.
  var CFG_KEY = 'thcn_lead_config_v1';
  var DRAFT_KEY = 'thcn_lead_draft_v1';
  var draftTimer = null;

  function readStore(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function writeStore(k, v) {
    try {
      if (v) localStorage.setItem(k, JSON.stringify(v));
      else localStorage.removeItem(k);
    } catch (e) {}
  }
  function saveDraft() {
    clearTimeout(draftTimer);
    if ($('leadForm') && !state.sent) writeStore(DRAFT_KEY, { at: Date.now(), data: readFormData() });
  }
  function restoreDraft() {
    var d = readStore(DRAFT_KEY), form = $('leadForm');
    if (!d || !d.data || Date.now() - d.at > 7 * 86400000) return;
    Object.keys(d.data).forEach(function (name) {
      if (name === 'privacy_consent' || !d.data[name]) return; // khách tự đánh dấu đồng ý mỗi lần
      Array.prototype.forEach.call(form.querySelectorAll('[name="' + name + '"]'), function (node) {
        if (node.type === 'radio') {
          node.checked = node.value === d.data[name];
          var card = node.closest('.radio-card');
          if (card) card.classList.toggle('is-selected', node.checked);
        } else {
          node.value = d.data[name];
          if (node.tagName === 'TEXTAREA') autoExpandTextarea(node);
        }
      });
    });
    syncPronounOtherVisibility(false);
    syncServiceCardButtons();
  }

  window.addEventListener('hashchange', function () { pollCount = 0; boot(); });
  boot();
})();
