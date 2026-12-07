/**
 * dang-ky.js — Cửa vào công khai (COS Stage 1–2).
 *  dang-ky.html?src=FB_PAGE      → form đăng ký (nguồn lưu theo src)
 *  dang-ky.html#l=<mã hồ sơ>     → trang trạng thái của khách: chờ thẩm định · bổ sung thông tin · QR thanh toán + đặt lịch · bắt đầu phần Chuẩn bị
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var STORE_KEY = 'thcn_lead_token';
  var DEFAULT_QUESTIONS = [
    { key: 'q1', label: 'Hiện tại anh/chị đang làm công việc, kinh doanh hoặc hoạt động trong lĩnh vực nào?' },
    { key: 'q2', label: 'Anh/chị đang muốn cải thiện điều gì trong công việc hoặc hoạt động kinh doanh của mình?' },
    { key: 'q3', label: 'Trở ngại lớn nhất khiến anh/chị chưa đạt được điều đó là gì?' },
    { key: 'q4', label: 'Anh/chị đã thử những giải pháp nào? Kết quả ra sao?' },
    { key: 'q5', label: 'Nếu tìm được giải pháp phù hợp, anh/chị dự kiến khi nào có thể bắt đầu?' }
  ];
  var SERVICE_DESC = {
    DIAGNOSTIC: 'Buổi 1:1 trong 90 phút. Anh/chị nhận hồ sơ hiện trạng, bản đồ điểm nghẽn và 3 ưu tiên chiến lược.',
    ARCHITECTURE: 'Đồng hành 6 tuần thiết kế hệ thống chuyên gia: định vị, lời đề nghị, nội dung và kênh.',
    UNSURE: 'Chuyên gia đọc thông tin rồi tư vấn lựa chọn phù hợp.'
  };
  var pollTimer = null;
  var pollCount = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function vnd(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ'; }
  function show(id) {
    ['formView', 'statusView', 'msgView'].forEach(function (v) { $(v).classList.toggle('hidden', v !== id); });
    window.scrollTo(0, 0);
  }
  function message(html) { $('msgView').innerHTML = html; show('msgView'); }

  function api(action, token, payload) {
    if (!CFG.API_URL) return Promise.reject(new Error('Chưa cấu hình máy chủ.'));
    return fetch(CFG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'lead:' + action, token: token || '', payload: payload || {} })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || 'Có lỗi xảy ra, anh/chị vui lòng thử lại.');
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

  // ==================== FORM ====================
  function renderForm(cfg) {
    if (cfg.brand) { $('brand').textContent = cfg.brand; document.title = 'Đăng ký tư vấn – ' + cfg.brand; }
    if (cfg.open === false) {
      message('<h1>Form đăng ký đang tạm đóng</h1><p class="lead">Chuyên gia đang kín lịch. Anh/chị vui lòng quay lại sau hoặc nhắn trực tiếp qua Zalo/Facebook.</p>');
      return;
    }
    var qs = (cfg.questions && cfg.questions.length) ? cfg.questions : DEFAULT_QUESTIONS;
    $('qList').innerHTML = qs.map(function (q, i) {
      return '<div class="field"><label for="f_' + esc(q.key) + '">' + (i + 1) + '. ' + esc(q.label) + '</label>' +
        '<textarea id="f_' + esc(q.key) + '" data-q="' + esc(q.key) + '" rows="3"></textarea></div>';
    }).join('');
    var price = { DIAGNOSTIC: cfg.price_diagnosis || 2900000, ARCHITECTURE: cfg.price_architecture || 29800000 };
    var svcs = (cfg.services && cfg.services.length) ? cfg.services : [
      { key: 'DIAGNOSTIC', label: 'Expert Diagnostic – Chẩn đoán 1:1 (90 phút)' },
      { key: 'ARCHITECTURE', label: 'Expert System Architecture – Đồng hành 6 tuần' },
      { key: 'UNSURE', label: 'Cả hai / cần tư vấn lựa chọn' }
    ];
    $('svcList').innerHTML = svcs.map(function (s) {
      return '<label class="svc"><input type="radio" name="service" value="' + esc(s.key) + '"' + (s.key === 'DIAGNOSTIC' ? ' checked' : '') + '>' +
        '<b>' + esc(s.label) + '</b>' + (price[s.key] ? '<span class="price">' + vnd(price[s.key]) + '</span>' : '') +
        '<span class="desc">' + esc(SERVICE_DESC[s.key] || '') + '</span></label>';
    }).join('');
    var stored = '';
    try { stored = localStorage.getItem(STORE_KEY) || ''; } catch (e) {}
    if (stored) {
      var p = document.createElement('p');
      p.className = 'muted';
      p.innerHTML = 'Anh/chị đã đăng ký trước đó? <a href="#l=' + encodeURIComponent(stored) + '">Xem hồ sơ đã gửi</a>';
      $('formView').insertBefore(p, $('leadForm'));
    }
    show('formView');
  }

  function submitForm(ev) {
    ev.preventDefault();
    var err = $('formErr');
    err.textContent = '';
    var answers = {};
    Array.prototype.forEach.call(document.querySelectorAll('#qList textarea'), function (t) { answers[t.getAttribute('data-q')] = t.value.trim(); });
    var sal = document.querySelector('input[name=salutation]:checked');
    var svc = document.querySelector('input[name=service]:checked');
    var payload = {
      name: $('fName').value.trim(), phone: $('fPhone').value.trim(), email: $('fEmail').value.trim(),
      salutation: sal ? sal.value : '', service: svc ? svc.value : 'UNSURE', source: sourceCode(),
      website: $('fWebsite').value, answers: answers
    };
    if (!payload.name) { err.textContent = 'Anh/chị vui lòng nhập họ tên.'; $('fName').focus(); return; }
    if (!payload.phone && !payload.email) { err.textContent = 'Anh/chị vui lòng để lại số điện thoại hoặc email.'; $('fPhone').focus(); return; }
    if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) { err.textContent = 'Email chưa đúng định dạng.'; $('fEmail').focus(); return; }
    if (!answers.q2 && !answers.q3) { err.textContent = 'Anh/chị vui lòng chia sẻ điều muốn cải thiện hoặc trở ngại hiện tại (câu 2 hoặc 3).'; return; }
    if (!$('fConsent').checked) { err.textContent = 'Anh/chị vui lòng đánh dấu đồng ý để chuyên gia liên hệ lại.'; return; }
    var btn = $('submitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Đang gửi…';
    api('submit', '', payload).then(function (data) {
      if (data.lead_token) {
        try { localStorage.setItem(STORE_KEY, data.lead_token); } catch (e) {}
        window.location.hash = 'l=' + encodeURIComponent(data.lead_token);
        loadStatus(data.lead_token);
      } else {
        message('<h1>Đã nhận thông tin</h1><p class="lead">Cảm ơn anh/chị. Chuyên gia đã có thông tin trước đó của anh/chị và sẽ liên hệ lại sớm qua số điện thoại hoặc email đã để lại.</p>');
      }
    }).catch(function (e) {
      err.textContent = e.message;
      btn.disabled = false;
      btn.textContent = 'Gửi đăng ký';
    });
  }

  // ==================== TRANG TRẠNG THÁI ====================
  function loadStatus(token) {
    clearTimeout(pollTimer);
    api('status', token).then(function (v) { renderStatus(token, v); }).catch(function (e) {
      message('<h1>Không mở được hồ sơ</h1><p class="lead">' + esc(e.message) + '</p><a class="btn ghost" href="dang-ky.html">Đăng ký mới</a>');
    });
  }

  function renderStatus(token, v) {
    if (v.brand) $('brand').textContent = v.brand;
    var who = v.salutation === 'anh' || v.salutation === 'chị' ? v.salutation : 'anh/chị';
    var Who = who.charAt(0).toUpperCase() + who.slice(1);
    var title = 'Chào ' + who + ' ' + v.name;
    var html = '';
    $('stErr').textContent = '';
    clearTimeout(pollTimer);

    if (v.status === 'AI_REVIEW') {
      html = '<div class="card"><span class="badge">Đang xem xét</span><p>Chuyên gia đã nhận thông tin và đang đọc kỹ để đề xuất bước phù hợp nhất cho ' + who + '.</p>' +
        '<p class="muted">Trang này tự cập nhật. ' + Who + ' cũng sẽ nhận email khi có kết quả – có thể đóng trang và quay lại bằng đúng đường link này.</p></div>';
      if (pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token); }, 20000); }
    } else if (v.status === 'PENDING_INFO') {
      html = '<div class="card"><span class="badge amber">Cần bổ sung</span><p>Để tư vấn đúng hơn, ' + who + ' trả lời giúp vài câu ngắn:</p>' +
        (v.questions || []).map(function (q, i) {
          return '<div class="field"><label for="m' + i + '">' + esc(q) + '</label><textarea id="m' + i + '" data-q="' + esc(q) + '" rows="3"></textarea></div>';
        }).join('') + '<button class="btn" id="moreBtn">Gửi bổ sung</button></div>';
    } else if (v.status === 'QUALIFIED' || v.status === 'PAY_CLAIMED') {
      title = Who + ' ' + v.name + ' phù hợp với buổi chẩn đoán';
      var bank = v.bank || {};
      var payBlock = v.qr_url
        ? '<img class="qr" src="' + esc(v.qr_url) + '" alt="Mã QR chuyển khoản">'
        : '';
      html = '<div class="card"><p>Nhu cầu ' + who + ' chia sẻ phù hợp với <b>Expert Diagnostic</b> – buổi chẩn đoán 1:1 trong 90 phút. Sau buổi, ' + who +
        ' nhận hồ sơ hiện trạng, bản đồ điểm nghẽn và 3 ưu tiên chiến lược.</p>' +
        '<ol class="steps"><li>Chuyển phí chẩn đoán <b>' + vnd(v.price) + '</b> (đã gồm VAT).</li>' +
        (v.booking_url ? '<li>Chọn lịch buổi gặp.</li>' : '') +
        '<li>Nhận link phần Chuẩn bị (khoảng 15 phút) ngay sau khi xác nhận phí.</li></ol></div>' +
        '<div class="card"><h2>Thanh toán</h2>' + payBlock +
        '<dl class="kv">' +
        (bank.account ? '<dt>Số tài khoản</dt><dd>' + esc(bank.account) + ' <button class="copy" data-copy="' + esc(bank.account) + '">Chép</button></dd>' : '') +
        (bank.name ? '<dt>Chủ tài khoản</dt><dd>' + esc(bank.name) + '</dd>' : '') +
        '<dt>Số tiền</dt><dd>' + vnd(v.price) + '</dd>' +
        '<dt>Nội dung</dt><dd>' + esc(v.pay_code) + ' <button class="copy" data-copy="' + esc(v.pay_code) + '">Chép</button></dd></dl>' +
        (!v.qr_url && !bank.account ? '<p class="muted">Chuyên gia sẽ gửi thông tin tài khoản qua Zalo/email. Khi chuyển khoản, ' + who + ' ghi đúng nội dung ở trên.</p>' : '') +
        (v.status === 'PAY_CLAIMED'
          ? '<p><span class="badge amber">Đang xác nhận khoản chuyển</span></p><p class="muted">Ngay khi xác nhận, hệ thống gửi email kèm link phần Chuẩn bị.</p>'
          : '<button class="btn ghost" id="paidBtn" style="margin-top:12px">Tôi đã chuyển khoản</button>') +
        '</div>' +
        (v.booking_url ? '<div class="card"><h2>Đặt lịch buổi gặp</h2>' + (v.booked ? '<p><span class="badge ok">Đã chọn lịch</span></p>' : '') +
          '<a class="btn" id="bookBtn" target="_blank" rel="noopener" href="' + esc(v.booking_url) + '">' + (v.booked ? 'Xem / đổi lịch' : 'Chọn lịch') + '</a></div>' : '');
      if (v.status === 'PAY_CLAIMED' && pollCount < 30) { pollCount++; pollTimer = setTimeout(function () { loadStatus(token); }, 30000); }
    } else if (v.status === 'CONVERTED') {
      title = 'Chào mừng ' + who + ' ' + v.name;
      html = '<div class="card"><span class="badge ok">Đã xác nhận phí</span><p>Bước tiếp theo là phần Chuẩn bị (khoảng 15 phút) để buổi gặp đi thẳng vào điều quan trọng nhất với ' + who + '.</p>' +
        (v.client_link ? '<a class="btn" href="' + esc(v.client_link) + '">Bắt đầu phần Chuẩn bị</a>' : '<p class="muted">Link phần Chuẩn bị đã gửi qua email.</p>') +
        (v.booking_url && !v.booked ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(v.booking_url) + '" id="bookBtn">Chọn lịch buổi gặp</a>' : '') + '</div>';
    } else if (v.status === 'NURTURE') {
      html = '<div class="card"><p>Cảm ơn ' + who + ' đã chia sẻ. Ở thời điểm này, bước phù hợp nhất là ' + who + ' tiếp tục làm rõ mục tiêu và thời điểm bắt đầu. ' +
        'Chuyên gia sẽ gửi một vài nội dung hữu ích và liên hệ lại khi phù hợp.</p><p class="muted">Nếu muốn bắt đầu sớm hơn, ' + who + ' chỉ cần trả lời email đã nhận.</p></div>';
    } else if (v.status === 'DISQUALIFIED') {
      html = '<div class="card"><p>Cảm ơn ' + who + ' đã tin tưởng chia sẻ. Sau khi xem kỹ, nhu cầu hiện tại của ' + who +
        ' nằm ngoài phạm vi chuyên gia đang làm tốt nhất, nên chưa thể nhận đồng hành lúc này. Chúc ' + who + ' sớm tìm được giải pháp phù hợp.</p></div>';
    } else {
      html = '<div class="card"><p>Hồ sơ đang được xử lý.</p></div>';
    }
    $('stTitle').textContent = title;
    $('stBody').innerHTML = html;
    show('statusView');
    bindStatus(token);
  }

  function bindStatus(token) {
    Array.prototype.forEach.call(document.querySelectorAll('.copy'), function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-copy');
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'Đã chép'; }).catch(function () { window.prompt('Chép nội dung:', t); });
      });
    });
    var more = $('moreBtn');
    if (more) more.addEventListener('click', function () {
      var items = Array.prototype.map.call(document.querySelectorAll('#stBody textarea'), function (t) { return { q: t.getAttribute('data-q'), a: t.value.trim() }; })
        .filter(function (x) { return x.a; });
      if (!items.length) { $('stErr').textContent = 'Anh/chị vui lòng trả lời ít nhất một câu.'; return; }
      more.disabled = true;
      more.innerHTML = '<span class="spin"></span>Đang gửi…';
      api('answerMore', token, { answers: items }).then(function (v) { pollCount = 0; renderStatus(token, v); })
        .catch(function (e) { $('stErr').textContent = e.message; more.disabled = false; more.textContent = 'Gửi bổ sung'; });
    });
    var paid = $('paidBtn');
    if (paid) paid.addEventListener('click', function () {
      paid.disabled = true;
      api('claimPaid', token).then(function (v) { pollCount = 0; renderStatus(token, v); })
        .catch(function (e) { $('stErr').textContent = e.message; paid.disabled = false; });
    });
    var book = $('bookBtn');
    if (book) book.addEventListener('click', function () { api('markBooked', token).catch(function () {}); });
  }

  // ==================== KHỞI ĐỘNG ====================
  function boot() {
    var token = hashToken();
    if (token) { loadStatus(token); return; }
    api('config').then(renderForm).catch(function () { renderForm({}); });
  }

  $('leadForm').addEventListener('submit', submitForm);
  window.addEventListener('hashchange', function () { pollCount = 0; boot(); });
  boot();
})();
