/**
 * 規則式評語草稿（本階段不呼叫外部 AI）。
 * 證據不足時只描述作答表現，不斷言概念誤解。
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);

var PaperMathComments = (typeof PaperMathComments !== 'undefined') ? PaperMathComments : {};

/**
 * @param {{status:string, question?:object, raw?:string, normalized?:string, reason?:string, errorType?:string}} ctx
 * @returns {string}
 */
PaperMathComments.draft = function (ctx) {
  var GS = PaperMathSchema.GRADE_STATUS;
  var focus = (ctx.question && ctx.question.learningFocus) ? String(ctx.question.learningFocus) : '';
  var qid = (ctx.question && ctx.question.questionId) ? String(ctx.question.questionId) : '';

  switch (ctx.status) {
    case GS.CORRECT:
      return PaperMathComments._join([
        qid ? ('第' + qid + '題正確。') : '答對了。',
        focus ? ('已掌握「' + focus + '」相關要求。') : ''
      ]);
    case GS.INCORRECT:
      if (ctx.errorType === '單位錯誤' || (ctx.reason && ctx.reason.indexOf('單位') !== -1)) {
        return PaperMathComments._join([
          qid ? ('第' + qid + '題未得分。') : '本題未得分。',
          '作答表現：單位方面與題目要求不符。',
          '請核對題目要求的單位後再作答。'
        ]);
      }
      if (ctx.reason && ctx.reason.indexOf('最簡') !== -1) {
        return PaperMathComments._join([
          qid ? ('第' + qid + '題未得分。') : '本題未得分。',
          '作答表現：分數未化至最簡。',
          focus ? ('請複習「' + focus + '」中有關最簡分數的要求。') : '請把分數化至最簡再提交。'
        ]);
      }
      return PaperMathComments._join([
        qid ? ('第' + qid + '題未得分。') : '本題未得分。',
        '作答表現：與標準答案不符。',
        // 不断言概念误解
        focus ? ('建議對照「' + focus + '」相關練習再試。') : '建議覆核計算步驟後再試。'
      ]);
    case GS.UNANSWERED:
      return PaperMathComments._join([
        qid ? ('第' + qid + '題未作答。') : '本題未作答。',
        '系統記錄為漏答；未對概念掌握作判斷。'
      ]);
    case GS.NOT_ENTERED:
      return '尚未輸入作答；暫不評語。';
    case GS.UNREADABLE:
      return PaperMathComments._join([
        '無法判讀作答內容。',
        '請教師核對原稿後再評分；系統不猜測分數。'
      ]);
    case GS.NEEDS_REVIEW:
      return PaperMathComments._join([
        qid ? ('第' + qid + '題需教師覆核。') : '本題需教師覆核。',
        ctx.reason ? ('原因：' + ctx.reason + '。') : '輸入超出本階段自動判分範圍。',
        '系統不猜測分數；請教師覆核後確認或覆寫。'
      ]);
    default:
      return '待教師覆核。';
  }
};

PaperMathComments._join = function (parts) {
  return parts.filter(Boolean).join('');
};

/**
 * 全班重教建議（規則式）：依題目錯誤模式描述表現，不斷言個別學生概念誤解。
 */
PaperMathComments.reteachSuggestion = function (stat) {
  if (!stat) return '';
  var focus = stat.learningFocus || '';
  var rate = stat.confirmedCorrectRate;
  var pending = stat.pendingReviewCount || 0;
  var parts = [];

  if (pending > 0) {
    parts.push('尚有 ' + pending + ' 份待覆核，正式正確率僅按已確認作答計算。');
  }
  if (rate == null) {
    parts.push('未有已確認作答，暫不提出重教建議。');
    return parts.join('');
  }
  if (rate < 0.5) {
    parts.push(focus
      ? ('已確認正確率偏低，建議全班重溫「' + focus + '」。')
      : '已確認正確率偏低，建議全班重溫相關課題。');
  } else if (rate < 0.8) {
    parts.push(focus
      ? ('部分學生於「' + focus + '」仍需加強；可安排小組練習。')
      : '部分學生仍需加強；可安排小組練習。');
  } else {
    parts.push(focus
      ? ('整體於「' + focus + '」表現理想；可進行延伸題。')
      : '整體表現理想；可進行延伸題。');
  }

  if (stat.commonErrors && stat.commonErrors.length) {
    parts.push('常見錯誤類型：' + stat.commonErrors.join('、') + '（僅描述作答表現分類，非診斷個別概念）。');
  }
  return parts.join('');
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathComments;
}
