/**
 * dang-ky-validation.js — Schema validation & CRM payload builder (thuần, kiểm thử độc lập).
 * Dùng chung cho trình duyệt (window.IntakeValidation) và bộ test jsc.
 */
(function (root) {
  'use strict';

  var PRONOUN_OPTIONS = [
    { value: 'anh', label: 'Anh' },
    { value: 'chị', label: 'Chị' },
    { value: 'khác', label: 'Khác' }
  ];

  var TIMELINE_OPTIONS = [
    'Có thể bắt đầu ngay.',
    'Trong vòng 1 tháng tới.',
    'Trong vòng 3 tháng tới.',
    'Trong vòng 6 tháng tới.',
    'Hiện tại tôi đang tìm hiểu.'
  ];

  var SERVICE_OPTIONS = [
    { value: 'DIAGNOSTIC', label: 'A. Expert Diagnostic – Chẩn đoán chiến lược chuyên gia (90 phút 1:1).' },
    { value: 'ARCHITECTURE', label: 'B. Expert System Architecture – Thiết kế hệ thống chuyên gia (6 tuần).' },
    { value: 'PERSONAL', label: 'C. Personal Architecture – LIFECRAFT (Private Advisory).' },
    { value: 'UNSURE', label: 'Tôi muốn được tư vấn để lựa chọn hình thức phù hợp.' }
  ];

  var FORMAT_OPTIONS = [
    { value: 'online', label: 'Online', desc: 'Anh chị trả lời trên đường link riêng, vào lúc thuận tiện.' },
    { value: 'meet', label: 'Gặp trực tiếp', desc: 'Anh chị trò chuyện 1:1 cùng Thuận theo lịch hẹn.' }
  ];

  var ALLOWED_PRONOUNS = ['anh', 'chị', 'khác'];
  var ALLOWED_SERVICES = ['DIAGNOSTIC', 'ARCHITECTURE', 'PERSONAL', 'UNSURE'];
  var ALLOWED_FORMATS = ['online', 'meet'];

  function trimStr(val) {
    return String(val === null || val === undefined ? '' : val).trim();
  }

  function isValidEmail(val) {
    var s = trimStr(val);
    if (!s) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
  }

  function isValidPhone(val) {
    var s = trimStr(val);
    if (!s) return true;
    if (!/^[+\d\s().-]+$/.test(s)) return false;
    var digits = s.replace(/\D/g, '');
    return digits.length >= 9 && digits.length <= 15;
  }

  function validateField(field, data) {
    var d = data || {};
    switch (field) {
      case 'full_name':
        return trimStr(d.full_name) ? '' : 'Anh chị vui lòng nhập họ và tên.';
      case 'preferred_pronoun':
        return ALLOWED_PRONOUNS.indexOf(trimStr(d.preferred_pronoun).toLowerCase()) !== -1
          ? ''
          : 'Anh chị vui lòng chọn cách xưng hô phù hợp.';
      case 'preferred_pronoun_other':
        if (trimStr(d.preferred_pronoun).toLowerCase() === 'khác') {
          return trimStr(d.preferred_pronoun_other)
            ? ''
            : 'Anh chị vui lòng ghi rõ cách xưng hô mong muốn.';
        }
        return '';
      case 'phone':
        if (trimStr(d.phone) && !isValidPhone(d.phone)) {
          return 'Số điện thoại chưa đúng định dạng (cần 9–15 chữ số).';
        }
        return '';
      case 'email':
        if (trimStr(d.email) && !isValidEmail(d.email)) {
          return 'Địa chỉ email chưa đúng định dạng.';
        }
        return '';
      case 'contact_method':
        return (trimStr(d.phone) || trimStr(d.email))
          ? ''
          : 'Anh chị vui lòng cung cấp ít nhất số điện thoại hoặc email.';
      case 'current_profession':
        return trimStr(d.current_profession) ? '' : 'Anh chị vui lòng chia sẻ công việc hoặc lĩnh vực hiện tại.';
      case 'desired_outcome':
        return trimStr(d.desired_outcome) ? '' : 'Anh chị vui lòng chia sẻ điều mong muốn cải thiện hoặc đạt được.';
      case 'main_obstacle':
        return trimStr(d.main_obstacle) ? '' : 'Anh chị vui lòng chia sẻ trở ngại lớn nhất hiện tại.';
      case 'previous_solutions':
        return '';
      case 'implementation_timeline':
        return TIMELINE_OPTIONS.indexOf(trimStr(d.implementation_timeline)) !== -1
          ? ''
          : 'Anh chị vui lòng chọn thời điểm dự kiến có thể bắt đầu.';
      case 'unique_strengths':
        return trimStr(d.unique_strengths) ? '' : 'Anh chị vui lòng chia sẻ thế mạnh, kinh nghiệm hoặc giá trị khác biệt.';
      case 'future_vision':
        return trimStr(d.future_vision) ? '' : 'Anh chị vui lòng chia sẻ hình ảnh và vị thế mong muốn trong 3–5 năm tới.';
      case 'interested_service':
        return ALLOWED_SERVICES.indexOf(trimStr(d.interested_service).toUpperCase()) !== -1
          ? ''
          : 'Anh chị vui lòng chọn hình thức quan tâm.';
      case 'interview_format':
        return ALLOWED_FORMATS.indexOf(trimStr(d.interview_format)) !== -1
          ? ''
          : 'Anh chị vui lòng chọn phỏng vấn online hoặc gặp trực tiếp.';
      case 'privacy_consent':
        return d.privacy_consent === true
          ? ''
          : 'Anh chị vui lòng xác nhận đồng ý bảo mật thông tin trước khi gửi.';
      default:
        return '';
    }
  }

  var STEP_FIELDS = [
    ['full_name', 'preferred_pronoun', 'preferred_pronoun_other', 'phone', 'email', 'contact_method'],
    ['current_profession', 'desired_outcome', 'main_obstacle', 'implementation_timeline'],
    ['unique_strengths', 'future_vision'],
    ['interested_service', 'interview_format'],
    ['privacy_consent']
  ];

  function validateFields(fields, data) {
    var errors = {};
    var firstField = '';
    fields.forEach(function (f) {
      var msg = validateField(f, data);
      if (msg) {
        errors[f] = msg;
        if (!firstField) firstField = f;
      }
    });
    return {
      ok: !firstField,
      errors: errors,
      firstField: firstField
    };
  }

  function validateStep(stepIndex, data) {
    var fields = STEP_FIELDS[stepIndex] || [];
    return validateFields(fields, data);
  }

  function validateAll(data) {
    var all = [];
    STEP_FIELDS.forEach(function (arr) { all = all.concat(arr); });
    return validateFields(all, data);
  }

  function buildCrmPayload(data, source, website) {
    var d = data || {};
    var fullName = trimStr(d.full_name);
    var rawPronoun = trimStr(d.preferred_pronoun).toLowerCase();
    var pronoun = rawPronoun === 'khác'
      ? (trimStr(d.preferred_pronoun_other) || 'khác')
      : rawPronoun;
    var phone = trimStr(d.phone);
    var email = trimStr(d.email);
    var svc = trimStr(d.interested_service).toUpperCase() || 'UNSURE';
    var q1 = trimStr(d.current_profession);
    var q2 = trimStr(d.desired_outcome);
    var q3 = trimStr(d.main_obstacle);
    var q4 = trimStr(d.previous_solutions);
    var q5 = trimStr(d.implementation_timeline);
    var q6 = trimStr(d.unique_strengths);
    var q7 = trimStr(d.future_vision);

    return {
      // Cấu trúc CRM chuẩn theo Master Specification
      full_name: fullName,
      preferred_pronoun: pronoun,
      phone: phone,
      email: email,
      current_profession: q1,
      desired_outcome: q2,
      main_obstacle: q3,
      previous_solutions: q4,
      implementation_timeline: q5,
      unique_strengths: q6,
      future_vision: q7,
      interested_service: svc,
      interview_format: trimStr(d.interview_format),
      privacy_consent: Boolean(d.privacy_consent),
      submitted_at: new Date().toISOString(),
      status: 'new',
      // Trường tương thích trực tiếp với gas/Intake.gs
      name: fullName,
      salutation: pronoun,
      service: svc,
      format: trimStr(d.interview_format),
      source: trimStr(source).toUpperCase() || 'OTHER',
      website: String(website || ''),
      answers: {
        q1: q1,
        q2: q2,
        q3: q3,
        q4: q4,
        q5: q5,
        q6: q6,
        q7: q7
      }
    };
  }

  root.IntakeValidation = {
    PRONOUN_OPTIONS: PRONOUN_OPTIONS,
    TIMELINE_OPTIONS: TIMELINE_OPTIONS,
    SERVICE_OPTIONS: SERVICE_OPTIONS,
    FORMAT_OPTIONS: FORMAT_OPTIONS,
    STEP_FIELDS: STEP_FIELDS,
    isValidEmail: isValidEmail,
    isValidPhone: isValidPhone,
    validateField: validateField,
    validateStep: validateStep,
    validateAll: validateAll,
    buildCrmPayload: buildCrmPayload
  };
})(typeof window !== 'undefined' ? window : this);
