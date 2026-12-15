/**
 * mock-backend.js — Sandbox cục bộ (KHÔNG dùng trên production).
 * Chạy chính các file gas/*.gs thật trong trình duyệt trên nền tests/mock_gas.js,
 * chặn fetch() tới API_URL và chuyển thẳng vào doPost(). Trạng thái "Google Sheet giả"
 * lưu trong localStorage để trang khách (index.html) và Trung tâm (admin.html) dùng chung.
 *
 * Mặc định PIN quản trị sandbox: 1234
 */
(function () {
  'use strict';

  var DB_KEY = 'thcn_sandbox_db_v1';
  var MAIL_KEY = 'thcn_sandbox_mail_v1';
  var LATENCY_MS = Number(localStorage.getItem('thcn_sandbox_latency') || 450);
  var env = null;

  function snapshotDb() {
    var sheets = env.ss.getSheets().map(function (s) {
      return { name: s.getName(), grid: JSON.parse(JSON.stringify(s._grid)) };
    });
    var props = {};
    Object.keys(env.propsStore).forEach(function (k) { props[k] = env.propsStore[k]; });
    localStorage.setItem(DB_KEY, JSON.stringify({ sheets: sheets, props: props }));
    if (env.sentEmails.length) {
      var mails = JSON.parse(localStorage.getItem(MAIL_KEY) || '[]');
      env.sentEmails.splice(0).forEach(function (m) { mails.push(Object.assign({ at: new Date().toISOString() }, m)); });
      localStorage.setItem(MAIL_KEY, JSON.stringify(mails));
    }
  }

  function restoreDb() {
    env = window.resetGasMock();
    var raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      window.setupWorkbook();
      window.setAdminPin_('1234');
      // v5: sandbox luôn dùng AI giả lập (không gọi Claude API thật, không tốn tiền)
      window.upsertRowByHeader_(window.TABS.CONFIG, { key: 'ai_mode', value: 'mock' }, function (r) { return String(r.key || '').trim() === 'ai_mode'; });
      window.clearStaticCache_();
      env.propsStore[window.PROP_KEYS.WEB_APP_URL] = location.origin + '/index.html';
      snapshotDb();
      return;
    }
    var db = JSON.parse(raw);
    var ss = env.ss;
    ss.deleteSheet(ss.getSheetByName('Sheet1'));
    db.sheets.forEach(function (s) {
      var sh = ss.insertSheet(s.name);
      s.grid.forEach(function (row) { sh._grid.push(row); });
    });
    Object.keys(db.props).forEach(function (k) { env.propsStore[k] = db.props[k]; });
  }

  function handle(bodyText) {
    restoreDb();
    var out = window.doPost({ postData: { contents: bodyText } });
    snapshotDb();
    return out.getContent();
  }

  var realFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    var api = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    if (String(url) !== api) return realFetch(url, opts);
    var body = (opts && opts.body) || '';
    return new Promise(function (resolve, reject) {
      if (localStorage.getItem('thcn_sandbox_offline') === '1') {
        setTimeout(function () { reject(new TypeError('Failed to fetch')); }, 200);
        return;
      }
      setTimeout(function () {
        try {
          var txt = handle(body);
          resolve(new Response(txt, { status: 200, headers: { 'Content-Type': 'application/json' } }));
        } catch (e) {
          reject(e);
        }
      }, LATENCY_MS);
    });
  };

  // Kênh gửi khi khách rời trang cũng phải đi vào DB giả, không bao giờ chạm hệ thống thật
  var realBeacon = navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null;
  var beaconLog = [];
  navigator.sendBeacon = function (url, data) {
    var api = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    if (String(url) !== api) return realBeacon ? realBeacon(url, data) : false;
    if (localStorage.getItem('thcn_sandbox_offline') === '1') return false;
    Promise.resolve(data && data.text ? data.text() : data).then(function (body) {
      beaconLog.push({ body: JSON.parse(body), result: JSON.parse(handle(body)) });
    });
    return true;
  };

  window.__THCN_SANDBOX__ = {
    beacons: beaconLog,
    reset: function () { localStorage.removeItem(DB_KEY); localStorage.removeItem(MAIL_KEY); },
    mails: function () { return JSON.parse(localStorage.getItem(MAIL_KEY) || '[]'); },
    db: function () { restoreDb(); return env; },
    call: function (action, token, payload) {
      return JSON.parse(handle(JSON.stringify({ action: action, token: token, payload: payload || {} })));
    },
    admin: function (fn, payload) {
      return JSON.parse(handle(JSON.stringify({ action: 'admin:' + fn, admin_pin: '1234', payload: payload || {} })));
    },
    /** Chạy một hàm GAS bất kỳ trên DB giả rồi lưu lại, VD: run(function(){ upsertRowByHeader_(...); }) */
    run: function (fn) {
      restoreDb();
      var out = fn(env);
      window.clearStaticCache_();
      snapshotDb();
      return out;
    },
    /** Giả lập webhook có query string (VD SePay): webhook({ sepay: '...' }, { id: 1, transferAmount: 2900000, content: '...' }) */
    webhook: function (params, body) {
      restoreDb();
      var out = window.doPost({ parameter: params || {}, postData: { contents: JSON.stringify(body || {}) } });
      snapshotDb();
      return JSON.parse(out.getContent());
    }
  };
})();
