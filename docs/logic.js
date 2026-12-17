/**
 * logic.js
 * Module nghiệp vụ thuần phía trình duyệt (tách biệt DOM để chạy kiểm thử tự động bằng JS engine).
 * Bao gồm: nhận diện Zalo/FB WebView, tách token từ #k=, đếm từ tiếng Việt,
 * kiểm tra đóng đinh bằng chứng theo từng câu (có ngoại lệ số liệu/trích dẫn),
 * điều hướng thông minh từ màn Xem lại, và quản lý hàng đợi lưu offline.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.THCNLogic = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Nhận diện trình duyệt nhúng trong Zalo, Facebook Messenger, Instagram, Line.
   */
  function detectInAppBrowser(userAgent) {
    var ua = String(userAgent || '');
    if (/Zalo/i.test(ua)) return { isInApp: true, appName: 'Zalo' };
    if (/FBAN|FBAV|Messenger/i.test(ua)) return { isInApp: true, appName: 'Facebook / Messenger' };
    if (/Instagram/i.test(ua)) return { isInApp: true, appName: 'Instagram' };
    if (/Line\//i.test(ua)) return { isInApp: true, appName: 'LINE' };
    return { isInApp: false, appName: '' };
  }

  /**
   * Đọc token an toàn từ hash fragment (#k=...) hoặc fallback (?k=... nếu lỡ dùng link cũ).
   * Trả về { token, isDemo, fromQuery }.
   */
  function extractTokenFromLocation(hashStr, searchStr) {
    var hash = String(hashStr || '').replace(/^#/, '');
    var search = String(searchStr || '').replace(/^\?/, '');

    if (hash === 'demo' || hash.indexOf('demo=1') !== -1) {
      return { token: '', isDemo: true, fromQuery: false };
    }

    var hashParams = parseSimpleParams(hash);
    if (hashParams.k) {
      return { token: hashParams.k.trim(), isDemo: false, fromQuery: false };
    }

    var queryParams = parseSimpleParams(search);
    if (queryParams.k) {
      return { token: queryParams.k.trim(), isDemo: false, fromQuery: true };
    }

    return { token: '', isDemo: false, fromQuery: false };
  }

  /**
   * Kiểm tra trang chủ có nên chuyển thẳng sang Trung tâm Điều khiển (admin.html) không.
   * Chỉ chuyển khi KHÔNG có token khách ở URL (#k=, ?k=) và KHÔNG có phiên khách đang mở trong sessionStorage.
   */
  function shouldRedirectToAdmin(hashStr, searchStr, storedToken) {
    var parsed = extractTokenFromLocation(hashStr, searchStr);
    if (parsed.token) return false;
    if (String(storedToken || '').trim()) return false;
    return true;
  }

  function parseSimpleParams(str) {
    var out = {};
    if (!str) return out;
    str.split('&').forEach(function (pair) {
      var idx = pair.indexOf('=');
      if (idx === -1) return;
      var k = decodeURIComponent(pair.slice(0, idx).trim());
      var v = decodeURIComponent(pair.slice(idx + 1).trim());
      if (k) out[k] = v;
    });
    return out;
  }

  /**
   * Đếm số từ chính xác cho văn bản tiếng Việt.
   */
  function countWords(text) {
    if (!text) return 0;
    var s = String(text).trim();
    if (!s) return 0;
    return s.split(/\s+/).filter(Boolean).length;
  }

  /**
   * Kiểm tra câu trả lời đã chứa chữ số định lượng hoặc trích dẫn nguyên văn chưa.
   */
  function hasHardEvidenceSignal(text) {
    var s = String(text || '');
    var hasNumber = /\d+/.test(s);
    var hasQuote = /["“”'«»]/.test(s);
    return hasNumber || hasQuote;
  }

  /**
   * Đánh giá đóng đinh bằng chứng cho 1 câu hỏi cụ thể theo cấu hình riêng của câu đó.
   * - question: { min_words, check_vague }
   * - answer: string
   * - vagueWords: string[]
   * Trả về { needsPrompt, flags, matchedVague, wordCount, reason }.
   */
  function evaluateEvidence(question, answer, vagueWords) {
    var text = String(answer || '').trim();
    var wc = countWords(text);
    var minWords = Number(question && question.min_words) || 0;
    var checkVague = Boolean(question && question.check_vague);
    var flags = [];
    var matchedVague = [];

    if (!text) {
      return {
        needsPrompt: false,
        flags: [],
        matchedVague: [],
        wordCount: 0,
        reason: ''
      };
    }

    // Câu ngắn nhưng đã có số liệu / trích dẫn và đạt >= 60% số từ tối thiểu -> đủ "bằng chứng cứng", không nhắc thừa
    var hardEvidenceEnough = hasHardEvidenceSignal(text) && wc >= Math.ceil(minWords * 0.6);
    if (minWords > 0 && wc < minWords && !hardEvidenceEnough) {
      flags.push('ngan');
    }

    if (checkVague && Array.isArray(vagueWords) && vagueWords.length > 0) {
      // Ngoại lệ: nếu anh chị đã đưa số liệu cụ thể hoặc trích dẫn nguyên văn -> không báo động giả
      if (!hasHardEvidenceSignal(text)) {
        var lower = text.toLowerCase();
        for (var i = 0; i < vagueWords.length; i++) {
          var phrase = String(vagueWords[i] || '').trim();
          if (!phrase) continue;
          if (lower.indexOf(phrase.toLowerCase()) !== -1) {
            matchedVague.push(phrase);
          }
        }
        if (matchedVague.length > 0) {
          flags.push('mo_ho');
        }
      }
    }

    var reason = '';
    if (flags.indexOf('mo_ho') !== -1 && flags.indexOf('ngan') !== -1) {
      reason = 'Câu trả lời hơi ngắn và có cụm từ còn khá chung chung ("' + matchedVague.slice(0, 2).join('", "') + '").';
    } else if (flags.indexOf('mo_ho') !== -1) {
      reason = 'Câu trả lời có cụm từ khá chung chung ("' + matchedVague.slice(0, 2).join('", "') + '").';
    } else if (flags.indexOf('ngan') !== -1) {
      reason = 'Câu trả lời hiện khá ngắn (' + wc + ' từ) nên có thể còn thiếu bối cảnh.';
    }

    return {
      needsPrompt: flags.length > 0,
      flags: flags,
      matchedVague: matchedVague,
      wordCount: wc,
      reason: reason
    };
  }

  /**
   * Câu Thuận hỏi thêm khi câu trả lời còn ngắn hoặc chung chung, viết như lời nói trong buổi gặp.
   * Có cụm từ chung chung thì nhắc lại đúng cụm khách vừa nói.
   */
  function buildFollowUpQuestion(check) {
    var phrase = check && check.matchedVague && check.matchedVague[0];
    if (phrase) {
      return 'Anh chị vừa nhắc “' + phrase + '”. Anh chị kể giúp Thuận một con số, một tình huống hoặc một câu nói nguyên văn cho thấy điều đó nhé?';
    }
    return 'Anh chị kể rõ thêm giúp Thuận được không? Một con số, một tình huống thực tế hoặc một câu nói nguyên văn là đủ.';
  }

  /** Câu tầm nhìn chỉ hiện khi khách đã chọn chia sẻ ở câu lọc. Trùng với isShown_ trong gas/Core.gs. */
  function isShown(q, responses) {
    if (!q || !q.show_if) return true;
    var r = responses && responses[q.show_if.code];
    return String((r && r.answer) || '').trim() === q.show_if.value;
  }

  /**
   * Tính tiến độ riêng cho giai đoạn đang làm (activeStage) để thanh tiến độ luôn khớp mẫu số.
   */
  function computeStageProgress(questions, responsesMap, activeStage) {
    var stageQs = (questions || []).filter(function (q) { return q.stage === activeStage && isShown(q, responsesMap); });
    var answered = 0;
    var skipped = 0;
    stageQs.forEach(function (q) {
      var r = responsesMap && responsesMap[q.code];
      if (r && String(r.answer || '').trim()) {
        answered++;
      } else if (r && Array.isArray(r.flags) && r.flags.indexOf('lam_sau') !== -1) {
        skipped++;
      }
    });
    return {
      total: stageQs.length,
      answered: answered,
      skipped: skipped,
      remaining: Math.max(stageQs.length - answered, 0),
      percent: stageQs.length > 0 ? Math.round((answered / stageQs.length) * 100) : 0
    };
  }

  /**
   * Chọn giai đoạn hoạt động mặc định: ưu tiên giai đoạn cao nhất đang mở và chưa bị khóa.
   */
  function determineActiveStage(stagesOpen, stagesLocked) {
    var open = Array.isArray(stagesOpen) ? stagesOpen.slice() : [1];
    var locked = Array.isArray(stagesLocked) ? stagesLocked : [];
    var unlocked = open.filter(function (s) { return locked.indexOf(s) === -1; });
    if (unlocked.length > 0) {
      return Math.max.apply(null, unlocked);
    }
    return open.length > 0 ? Math.max.apply(null, open) : 1;
  }

  /**
   * Bài online đã quá hạn tự sửa thì coi như đã khóa. Phiên có thể được dựng sẵn từ trước nên phải so lại với giờ hiện tại.
   */
  function closeExpiredStages(session, now) {
    var until = (session && session.edit_until) || {};
    Object.keys(until).forEach(function (s) {
      var st = Number(s);
      if (!(Date.parse(until[s]) <= now)) return;
      if (session.client.stages_locked.indexOf(st) === -1) session.client.stages_locked = session.client.stages_locked.concat(st);
      session.questions.forEach(function (q) { if (q.stage === st) q.locked = true; });
    });
    return session;
  }

  /**
   * Tìm chỉ số câu hỏi chưa trả lời kế tiếp trong cùng activeStage (quét vòng tròn, loại trừ excludeIndex).
   */
  function findNextUnansweredIndex(questions, responses, activeStage, excludeIndex) {
    var list = Array.isArray(questions) ? questions : [];
    var len = list.length;
    if (!len) return -1;
    var start = typeof excludeIndex === 'number' ? excludeIndex : -1;
    for (var offset = 1; offset <= len; offset++) {
      var idx = (start + offset) % len;
      if (idx === excludeIndex) continue;
      var q = list[idx];
      if (!q || q.stage !== activeStage || q.locked || !isShown(q, responses)) continue;
      var r = responses && responses[q.code];
      if (!r || !String(r.answer || '').trim()) {
        return idx;
      }
    }
    return -1;
  }

  /**
   * Xác định bước điều hướng kế tiếp:
   * - Khi đang mở câu từ màn Xem lại:
   *   + Nếu mở câu chưa trả lời: nhảy thẳng sang câu chưa trả lời tiếp theo; hết câu chưa trả lời thì quay về màn Xem lại.
   *   + Nếu mở câu đã trả lời (để sửa): quay thẳng về màn Xem lại.
   * - Khi đi tuần tự bình thường: sang câu kế tiếp, hoặc màn chọn nhánh (nếu cần), hoặc màn Xem lại.
   */
  function findNextNavigationTarget(opts) {
    var questions = (opts && opts.questions) || [];
    var responses = (opts && opts.responses) || {};
    var currentIndex = Number(opts && opts.currentIndex) || 0;
    var activeStage = Number(opts && opts.activeStage) || 1;
    var returnToReviewMode = Boolean(opts && opts.returnToReviewMode);
    var openedUnansweredFromReview = Boolean(opts && opts.openedUnansweredFromReview);
    var needsBranchChoice = Boolean(opts && opts.needsBranchChoice);
    var hasBranch = Boolean(opts && opts.hasBranch);

    if (returnToReviewMode) {
      if (openedUnansweredFromReview) {
        var nextUnanswered = findNextUnansweredIndex(questions, responses, activeStage, currentIndex);
        if (nextUnanswered !== -1) {
          return { type: 'question', index: nextUnanswered };
        }
      }
      if (needsBranchChoice && activeStage === 2 && !hasBranch) {
        return { type: 'branch' };
      }
      return { type: 'review' };
    }

    for (var next = currentIndex + 1; next < questions.length; next++) {
      if (isShown(questions[next], responses)) return { type: 'question', index: next };
    }
    if (needsBranchChoice && activeStage === 2 && !hasBranch) {
      return { type: 'branch' };
    }
    return { type: 'review' };
  }

  /**
   * Thay "anh chị" chung bằng đúng xưng hô của khách ('anh' | 'chị'), giữ chữ hoa đầu câu.
   */
  function personalize(text, salutation) {
    var s = String(text || '');
    var sal = String(salutation || '').trim().toLowerCase();
    if (sal !== 'anh' && sal !== 'chị') return s;
    var cap = sal.charAt(0).toUpperCase() + sal.slice(1);
    return s.replace(/Anh[ \/]chị/g, cap).replace(/anh[ \/]chị/g, sal);
  }

  /**
   * Bỏ mã câu nội bộ (VD: " ở câu 2.1.1", "(câu 1.1.5)") khỏi văn bản hiển thị cho khách.
   */
  function stripQuestionCodes(text) {
    var CODE = '\\d+\\.\\d+\\.\\d+[AB]?';
    return String(text || '')
      .replace(new RegExp('\\s*\\((?:câu\\s*)?' + CODE + '\\)', 'gi'), '')
      .replace(new RegExp('\\s+ở (?:câu )?' + CODE, 'gi'), ' ở trên')
      .replace(new RegExp('(câu)\\s+' + CODE + '(?:\\s*(?:,|và)\\s*' + CODE + ')*', 'gi'), '$1');
  }

  /**
   * Ước tính tổng số câu của giai đoạn khi khách CHƯA chọn nhánh A/B (tránh thanh tiến độ "5/5" rồi nhảy lùi "6/8").
   */
  function estimateStageTotal(currentTotal, needsBranchChoice, hasBranch, branchExtra) {
    var base = Number(currentTotal) || 0;
    if (needsBranchChoice && !hasBranch) return base + (Number(branchExtra) || 0);
    return base;
  }

  /**
   * Quản lý hàng đợi đồng bộ offline (pure array helpers).
   */
  function enqueuePendingSave(queue, item) {
    var list = Array.isArray(queue) ? queue.slice() : [];
    var filtered = list.filter(function (q) {
      return !(q.code === item.code && q.round === item.round);
    });
    filtered.push(item);
    return filtered;
  }

  function dequeuePendingSave(queue, code, round) {
    return (Array.isArray(queue) ? queue : []).filter(function (q) {
      return !(q.code === code && q.round === round);
    });
  }

  /**
   * Chuyển markdown đơn giản (tiêu đề, đậm/nghiêng, danh sách, bảng, đoạn) sang HTML an toàn.
   * Thoát HTML trước rồi mới định dạng → không chèn được thẻ lạ từ nội dung AI.
   */
  function renderMarkdown(md) {
    function esc(t) {
      return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function inline(t) {
      return esc(t)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    }
    function cells(line) {
      return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); });
    }
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [];
    var para = [];
    var list = null;
    function flushPara() {
      if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; }
    }
    function flushList() {
      if (list) { out.push('<' + list.tag + '>' + list.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + list.tag + '>'); list = null; }
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      var ul = line.match(/^\s*[-*•]\s+(.*)$/);
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (/^\s*\|.*\|\s*$/.test(line)) {
        flushPara(); flushList();
        var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i]); i++; }
        i--;
        var head = cells(rows[0]);
        var body = rows.slice(1).filter(function (r) { return !/^\s*\|[\s:|-]+\|\s*$/.test(r); });
        out.push('<div class="md-table"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + body.map(function (r) {
            return '<tr>' + cells(r).map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>');
      } else if (h) {
        flushPara(); flushList();
        var lv = Math.min(h[1].length + 1, 5);
        out.push('<h' + lv + '>' + inline(h[2]) + '</h' + lv + '>');
      } else if (ul || ol) {
        flushPara();
        var tag = ul ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flushList(); list = { tag: tag, items: [] }; }
        list.items.push((ul || ol)[1]);
      } else if (!line.trim()) {
        flushPara(); flushList();
      } else if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
        flushPara(); flushList();
        out.push('<hr>');
      } else {
        flushList();
        para.push(line.trim());
      }
    }
    flushPara(); flushList();
    return out.join('\n');
  }

  /**
   * Tách câu hỏi thành ý chính và phần dặn thêm để màn hình dễ đọc, giữ nguyên từng chữ:
   * - "Câu hỏi...? Lời dặn." -> main = câu hỏi, notes = [lời dặn]
   * - "Lời dẫn: (1) ... (2) ..." -> main = lời dẫn, notes = từng mục
   */
  function splitQuestion(text) {
    var t = String(text || '').trim();
    var framed = t.match(/^([\s\S]*?:)\s*(\(1\)\s[\s\S]*)$/);
    if (framed) return { main: framed[1], notes: framed[2].split(/\s+(?=\(\d\)\s)/) };
    var depth = 0;
    for (var i = 0; i < t.length; i++) {
      if (t[i] === '(') depth++;
      else if (t[i] === ')') depth--;
      else if (t[i] === '?' && depth <= 0) {
        var rest = t.slice(i + 1).trim();
        if (rest && rest.indexOf('?') === -1) return { main: t.slice(0, i + 1), notes: [rest] };
        break;
      }
    }
    return { main: t, notes: [] };
  }

  /** Tên phần hiển thị cho khách (theo template), mặc định "Phần N". */
  function stageTitle(titles, stage) {
    var t = titles && (titles[stage] || titles[String(stage)]);
    return t ? String(t) : ('Phần ' + stage);
  }

  /**
   * Chia danh sách câu hỏi trong 1 giai đoạn dài (VD: Stage 2 gộp Buổi 1 + Buổi 2)
   * thành các chặng nhỏ 3–6 câu (~5–7 phút/chặng) để khách hàng thong thả hoàn thành, không áp lực.
   * Trả về mảng chapter: [{ id, index, title, subtitle, questions, estMinutes }].
   */
  function groupQuestionsIntoChapters(stageQuestions) {
    var qs = Array.isArray(stageQuestions) ? stageQuestions : [];
    if (qs.length <= 6) return [];

    var defs = [
      // Chỉ có ở bài phỏng vấn online: 4 câu đầu nhập chung vào bài, không tách thành phần chuẩn bị riêng
      { id: 'c0', groups: ['PW'], title: 'Làm quen', subtitle: 'Kênh anh chị đang có, quỹ thời gian mỗi tuần và những người anh chị thích theo dõi.',
        doneNote: 'Cảm ơn anh chị. Thuận đã hình dung được điểm xuất phát, từ đây mình đi sâu hơn vào câu chuyện của anh chị.' },
      { id: 'c1', groups: ['B1.N1', 'B1.N2'], title: 'Con người & Hành trình', subtitle: 'Năng lực tự nhiên, câu chuyện nghề và những dấu ấn thực tế.',
        doneNote: 'Cảm ơn anh chị đã kể lại hành trình của mình. Những trải nghiệm thật này giúp Thuận hiểu đúng con người và thế mạnh của anh chị.' },
      { id: 'c2', groups: ['B1.N3', 'B1.N4'], title: 'Giá trị, Ranh giới & Mục tiêu', subtitle: 'Bài học nghề nghiệp, nguyên tắc sống và đích đến 6–12 tháng.',
        doneNote: 'Khi giá trị và mục tiêu đã rõ, những lựa chọn phía sau sẽ nhẹ nhàng hơn nhiều. Cảm ơn anh chị đã chia sẻ thẳng thắn.' },
      // Chỉ có khi khách chọn chia sẻ ở câu lọc cuối chặng trước
      { id: 'cv', groups: ['B1.TN'], title: 'Tầm nhìn & Điều muốn thay đổi', subtitle: 'Điều anh chị trăn trở, niềm tin riêng và thay đổi anh chị muốn góp phần tạo ra.',
        doneNote: 'Cảm ơn anh chị đã chia sẻ những điều ít khi được hỏi tới. Đây là phần làm nên chiều sâu của một thương hiệu cá nhân.' },
      { id: 'c3', groups: ['B2.N1', 'B2.N2', 'B2.N3'], title: 'Khách hàng & Góc nhìn Khác biệt', subtitle: 'Chân dung khách hàng lý tưởng, quan điểm riêng và tuyên bố định vị.',
        doneNote: 'Biết rõ mình muốn phục vụ ai và nhìn vấn đề khác ở đâu là nền tảng của định vị. Anh chị đã đi được một chặng rất quan trọng.' },
      { id: 'c4', groups: ['B2.N4', 'MA', 'MB', 'MC'], title: 'Mô hình Kinh doanh & Vận hành', subtitle: 'Sản phẩm chủ lực, quy trình bàn giao và năng lực đáp ứng.',
        doneNote: 'Cách anh chị đang làm việc và tạo ra giá trị giờ đã rõ hơn nhiều. Cảm ơn anh chị đã chia sẻ cụ thể.' },
      { id: 'c5', groups: ['B3.N1', 'B3.N2', 'B3.N3'], title: 'Nội dung & Kênh chia sẻ', subtitle: 'Điều khách hay hỏi, câu chuyện anh chị muốn kể và kênh hợp với mình.',
        doneNote: 'Cảm ơn anh chị. Những chất liệu này giúp Thuận hình dung được tiếng nói riêng của anh chị.' }
    ];

    var chapters = [];
    var used = {};
    defs.forEach(function (d) {
      var list = qs.filter(function (q) {
        var g = String(q.group || '').trim();
        return d.groups.indexOf(g) !== -1;
      });
      if (list.length > 0) {
        list.forEach(function (q) { used[q.code] = true; });
        chapters.push({
          id: d.id,
          index: chapters.length + 1,
          title: d.title,
          subtitle: d.subtitle,
          doneNote: d.doneNote,
          questions: list,
          estMinutes: Math.max(4, Math.round(list.length * 1.5))
        });
      }
    });

    var rest = qs.filter(function (q) { return !used[q.code]; });
    if (rest.length > 0) {
      chapters.push({
        id: 'c_extra',
        index: chapters.length + 1,
        title: 'Nội dung chuyên sâu bổ sung',
        subtitle: 'Các câu hỏi mở rộng theo đặc thù mô hình của anh chị.',
        doneNote: 'Cảm ơn anh chị đã dành thêm thời gian cho phần chuyên sâu này.',
        questions: rest,
        estMinutes: Math.max(4, Math.round(rest.length * 1.5))
      });
    }

    return chapters.length >= 2 ? chapters : [];
  }

  function hasAnswer(responses, code) {
    var r = responses && responses[code];
    return Boolean(r && String(r.answer || '').trim());
  }

  /**
   * Tiến độ từng phần nhỏ: chỉ mở phần kế tiếp khi mọi phần đứng trước đã trả lời đủ câu.
   * currentPos là vị trí phần đang làm (phần đầu tiên chưa xong), -1 khi đã xong tất cả.
   */
  function computeChapterProgress(chapters, responses) {
    var unlocked = true;
    var currentPos = -1;
    var items = (chapters || []).map(function (ch, pos) {
      var answered = ch.questions.filter(function (q) { return hasAnswer(responses, q.code); }).length;
      var done = answered >= ch.questions.length;
      var item = { chapter: ch, answered: answered, total: ch.questions.length, done: done, unlocked: unlocked };
      if (!done) {
        if (currentPos === -1) currentPos = pos;
        unlocked = false;
      }
      return item;
    });
    return { items: items, currentPos: currentPos, allDone: items.length > 0 && currentPos === -1 };
  }

  /**
   * Bước kế tiếp khi khách rời câu `code` trong chế độ chia phần nhỏ:
   * - question: sang câu sau trong cùng phần        - pending: hết phần nhưng còn câu bỏ trống
   * - chapterDone: xong phần, mở phần kế tiếp       - branch: cần chọn nhánh A/B để có đủ câu
   * - finish: xong câu cuối của phần cuối -> gửi    - summary: đã xong tất cả, đang sửa lại phần cũ
   */
  function findChapterStep(opts) {
    var chapters = (opts && opts.chapters) || [];
    var responses = Object.assign({}, (opts && opts.responses) || {});
    var code = opts && opts.code;
    if (opts && opts.assumeCurrentAnswered) responses[code] = { answer: 'x' };

    for (var i = 0; i < chapters.length; i++) {
      var codes = chapters[i].questions.map(function (q) { return q.code; });
      var pos = codes.indexOf(code);
      if (pos === -1) continue;
      if (pos < codes.length - 1) return { type: 'question', code: codes[pos + 1] };

      var progress = computeChapterProgress(chapters, responses);
      if (!progress.items[i].done) {
        return { type: 'pending', chapter: chapters[i], remaining: progress.items[i].total - progress.items[i].answered };
      }
      if (progress.currentPos !== -1) {
        return { type: 'chapterDone', chapter: chapters[i], next: chapters[progress.currentPos] };
      }
      if (opts.needsBranch) return { type: 'branch' };
      return { type: i === chapters.length - 1 ? 'finish' : 'summary' };
    }
    return null;
  }

  /**
   * Chuẩn hoá một lượt nói đã chốt (isFinal): tự viết hoa chữ cái đầu (chuẩn tiếng Việt)
   * khi bắt đầu câu mới và tự thêm dấu chấm "." cuối câu nếu chưa có dấu kết câu.
   */
  function formatVoiceSegment(segment, prevText) {
    var s = String(segment || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var prev = String(prevText || '').trim();
    var startsSentence = !prev || /[.!?…\n]$/.test(prev);
    if (startsSentence) {
      s = s.charAt(0).toLocaleUpperCase('vi-VN') + s.slice(1);
    }
    if (!/[.!?…,:;]$/.test(s)) {
      s += '.';
    }
    return s;
  }

  return {
    detectInAppBrowser: detectInAppBrowser,
    extractTokenFromLocation: extractTokenFromLocation,
    shouldRedirectToAdmin: shouldRedirectToAdmin,
    countWords: countWords,
    hasHardEvidenceSignal: hasHardEvidenceSignal,
    evaluateEvidence: evaluateEvidence,
    isShown: isShown,
    computeStageProgress: computeStageProgress,
    determineActiveStage: determineActiveStage,
    findNextUnansweredIndex: findNextUnansweredIndex,
    findNextNavigationTarget: findNextNavigationTarget,
    personalize: personalize,
    stripQuestionCodes: stripQuestionCodes,
    estimateStageTotal: estimateStageTotal,
    enqueuePendingSave: enqueuePendingSave,
    dequeuePendingSave: dequeuePendingSave,
    renderMarkdown: renderMarkdown,
    stageTitle: stageTitle,
    splitQuestion: splitQuestion,
    buildFollowUpQuestion: buildFollowUpQuestion,
    groupQuestionsIntoChapters: groupQuestionsIntoChapters,
    computeChapterProgress: computeChapterProgress,
    findChapterStep: findChapterStep,
    closeExpiredStages: closeExpiredStages,
    formatVoiceSegment: formatVoiceSegment
  };
}));
