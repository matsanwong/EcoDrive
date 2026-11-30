/**
 * 全班統計：分母清楚；待覆核不得冒充已確認。
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);
var PaperMathComments = PaperMathComments || (typeof require !== 'undefined' ? require('./comments') : null);

var PaperMathStats = (typeof PaperMathStats !== 'undefined') ? PaperMathStats : {};

/**
 * @param {object[]} records 作答批改記錄
 * @param {object[]} questions
 * @param {string} homeworkId
 * @returns {object[]} 每題一列統計
 */
PaperMathStats.buildClassStats = function (records, questions, homeworkId) {
  var RS = PaperMathSchema.REVIEW_STATUS;
  var GS = PaperMathSchema.GRADE_STATUS;
  var byQ = {};

  for (var i = 0; i < (questions || []).length; i++) {
    var q = questions[i];
    if (homeworkId && q.homeworkId && String(q.homeworkId) !== String(homeworkId)) continue;
    byQ[String(q.questionId)] = {
      homeworkId: homeworkId || q.homeworkId,
      questionId: q.questionId,
      learningFocus: q.learningFocus || '',
      confirmedAnsweredCount: 0,
      confirmedCorrectCount: 0,
      pendingReviewCount: 0,
      unansweredCount: 0,
      notEnteredCount: 0,
      unreadableCount: 0,
      errorCounts: {},
      confirmedCorrectRate: null,
      commonErrors: [],
      reteachSuggestion: '',
      denominatorNote: ''
    };
  }

  for (var j = 0; j < (records || []).length; j++) {
    var r = records[j];
    if (homeworkId && String(r.homeworkId) !== String(homeworkId)) continue;
    var slot = byQ[String(r.questionId)];
    if (!slot) {
      slot = byQ[String(r.questionId)] = {
        homeworkId: r.homeworkId,
        questionId: r.questionId,
        learningFocus: '',
        confirmedAnsweredCount: 0,
        confirmedCorrectCount: 0,
        pendingReviewCount: 0,
        unansweredCount: 0,
        notEnteredCount: 0,
        unreadableCount: 0,
        errorCounts: {},
        confirmedCorrectRate: null,
        commonErrors: [],
        reteachSuggestion: '',
        denominatorNote: ''
      };
    }

    var isPending = r.reviewStatus === RS.PENDING || r.reviewStatus === RS.RE_REVIEW;
    var isConfirmed = r.reviewStatus === RS.CONFIRMED;

    if (r.suggestedStatus === GS.NOT_ENTERED || r.inputStatus === PaperMathSchema.ANSWER_INPUT_STATUS.NOT_ENTERED) {
      slot.notEnteredCount += 1;
      if (isPending) slot.pendingReviewCount += 1;
      continue;
    }
    if (r.suggestedStatus === GS.UNREADABLE || r.inputStatus === PaperMathSchema.ANSWER_INPUT_STATUS.UNREADABLE) {
      slot.unreadableCount += 1;
      slot.pendingReviewCount += 1;
      continue;
    }
    if (r.suggestedStatus === GS.NEEDS_REVIEW || isPending && !isConfirmed) {
      // 待覆核：計入待覆核，不計入已確認正確率分母
      if (!isConfirmed) {
        slot.pendingReviewCount += 1;
        if (r.suggestedStatus === GS.UNANSWERED) slot.unansweredCount += 1;
        continue;
      }
    }

    if (isConfirmed) {
      if (r.suggestedStatus === GS.UNANSWERED) {
        slot.unansweredCount += 1;
        // 已確認的未作答：計入已確認作答人數（作答＝已處理），正確率分母包含，正確＝否
        slot.confirmedAnsweredCount += 1;
      } else {
        slot.confirmedAnsweredCount += 1;
        var score = r.confirmedScore;
        var full = 1;
        // 正確：已確認得分 > 0 且狀態為正確，或得分等於題目滿分
        if (r.suggestedStatus === GS.CORRECT || (score != null && Number(score) > 0 && r.overrideScore == null) ||
            (r.overrideScore != null && Number(r.confirmedScore) > 0 && r.suggestedStatus === GS.CORRECT)) {
          slot.confirmedCorrectCount += 1;
        } else if (Number(score) > 0 && r.suggestedStatus !== GS.INCORRECT && r.suggestedStatus !== GS.UNANSWERED) {
          slot.confirmedCorrectCount += 1;
        } else if (r.suggestedStatus === GS.CORRECT) {
          slot.confirmedCorrectCount += 1;
        }
        if (r.suggestedStatus === GS.INCORRECT && r.errorType) {
          slot.errorCounts[r.errorType] = (slot.errorCounts[r.errorType] || 0) + 1;
        }
      }
    } else {
      slot.pendingReviewCount += 1;
      if (r.suggestedStatus === GS.UNANSWERED) slot.unansweredCount += 1;
    }
  }

  var out = [];
  Object.keys(byQ).forEach(function (qid) {
    var s = byQ[qid];
    if (s.confirmedAnsweredCount > 0) {
      s.confirmedCorrectRate = s.confirmedCorrectCount / s.confirmedAnsweredCount;
    } else {
      s.confirmedCorrectRate = null;
    }
    s.commonErrors = PaperMathStats._topErrors(s.errorCounts, 3);
    s.denominatorNote =
      '正確率分母＝已確認作答人數（' + s.confirmedAnsweredCount +
      '）；待覆核（' + s.pendingReviewCount +
      '）不計入已確認正確率。尚未輸入（' + s.notEnteredCount + '）亦不計入。';
    s.reteachSuggestion = PaperMathComments.reteachSuggestion(s);
    // 序列化比率為字串方便 Sheets
    s.confirmedCorrectRateDisplay = s.confirmedCorrectRate == null
      ? '（未有已確認作答）'
      : (Math.round(s.confirmedCorrectRate * 1000) / 10) + '%';
    out.push(s);
  });

  out.sort(function (a, b) {
    return String(a.questionId).localeCompare(String(b.questionId), 'zh-Hant', { numeric: true });
  });
  return out;
};

PaperMathStats._topErrors = function (counts, n) {
  var arr = [];
  Object.keys(counts || {}).forEach(function (k) {
    arr.push({ type: k, count: counts[k] });
  });
  arr.sort(function (a, b) { return b.count - a.count; });
  return arr.slice(0, n || 3).map(function (x) { return x.type + '×' + x.count; });
};

/**
 * 個別學生逐題結果摘要（已確認得分／待覆核分開）
 */
PaperMathStats.studentSummary = function (records, studentCode, homeworkId) {
  var RS = PaperMathSchema.REVIEW_STATUS;
  var items = [];
  var confirmedTotal = 0;
  var pendingCount = 0;
  for (var i = 0; i < (records || []).length; i++) {
    var r = records[i];
    if (String(r.studentCode) !== String(studentCode)) continue;
    if (homeworkId && String(r.homeworkId) !== String(homeworkId)) continue;
    var row = {
      questionId: r.questionId,
      suggestedStatus: r.suggestedStatus,
      reviewStatus: r.reviewStatus,
      confirmedScore: r.confirmedScore,
      commentDraft: r.commentDraft
    };
    if (r.reviewStatus === RS.CONFIRMED) {
      confirmedTotal += Number(r.confirmedScore || 0);
    } else {
      pendingCount += 1;
    }
    items.push(row);
  }
  return {
    studentCode: studentCode,
    homeworkId: homeworkId,
    items: items,
    confirmedScoreTotal: confirmedTotal,
    pendingReviewCount: pendingCount,
    note: '已確認得分合計不含待覆核題目。'
  };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathStats;
}
