/**
 * 判分與教師覆核流程（純 JS）
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);
var PaperMathCompare = PaperMathCompare || (typeof require !== 'undefined' ? require('./compare') : null);
var PaperMathComments = PaperMathComments || (typeof require !== 'undefined' ? require('./comments') : null);
var PaperMathRerun = PaperMathRerun || (typeof require !== 'undefined' ? require('./rerun') : null);

var PaperMathGrade = (typeof PaperMathGrade !== 'undefined') ? PaperMathGrade : {};

/**
 * 輸入狀態：尚未輸入／未作答／已輸入／無法判讀
 */
PaperMathGrade.resolveInputStatus = function (entry) {
  var AIS = PaperMathSchema.ANSWER_INPUT_STATUS;
  if (!entry || entry.notEntered === true || entry.inputStatus === AIS.NOT_ENTERED) {
    return AIS.NOT_ENTERED;
  }
  if (entry.unreadable === true || entry.inputStatus === AIS.UNREADABLE) {
    return AIS.UNREADABLE;
  }
  if (entry.unanswered === true || entry.inputStatus === AIS.UNANSWERED) {
    return AIS.UNANSWERED;
  }
  if (entry.rawAnswer == null || String(entry.rawAnswer).trim() === '') {
    // 空白：若教師明確標記未作答則未作答；否則若標記尚未輸入
    if (entry.explicitBlankAsUnanswered) return AIS.UNANSWERED;
    return AIS.UNANSWERED; // 已進入批改流程的空白作答視為未作答
  }
  return AIS.ENTERED;
};

/**
 * 建議判分（不含教師覆核確認）
 * @param {object} entry { homeworkId, studentCode, questionId, rawAnswer, notEntered?, unreadable?, unanswered? }
 * @param {object} question
 * @param {string} [runId]
 */
PaperMathGrade.suggestGrade = function (entry, question, runId) {
  var GS = PaperMathSchema.GRADE_STATUS;
  var RS = PaperMathSchema.REVIEW_STATUS;
  var AIS = PaperMathSchema.ANSWER_INPUT_STATUS;
  var inputStatus = PaperMathGrade.resolveInputStatus(entry);
  var recordKey = PaperMathRerun.makeRecordKey(entry.homeworkId, entry.studentCode, entry.questionId);

  var base = {
    recordKey: recordKey,
    homeworkId: entry.homeworkId,
    studentCode: entry.studentCode,
    questionId: entry.questionId,
    inputStatus: inputStatus,
    rawAnswer: entry.rawAnswer == null ? '' : String(entry.rawAnswer),
    normalized: null,
    suggestedStatus: null,
    suggestedScore: null,
    reviewStatus: RS.PENDING,
    errorType: null,
    overrideScore: null,
    overrideReason: null,
    confirmedScore: null,
    commentDraft: null,
    runId: runId || null,
    updatedAt: null
  };

  if (inputStatus === AIS.NOT_ENTERED) {
    base.suggestedStatus = GS.NOT_ENTERED;
    base.suggestedScore = null;
    base.commentDraft = PaperMathComments.draft({ status: GS.NOT_ENTERED, question: question });
    return base;
  }

  if (inputStatus === AIS.UNREADABLE) {
    base.suggestedStatus = GS.UNREADABLE;
    base.suggestedScore = null;
    base.needsTeacherReview = true;
    base.commentDraft = PaperMathComments.draft({ status: GS.UNREADABLE, question: question, raw: base.rawAnswer });
    return base;
  }

  if (inputStatus === AIS.UNANSWERED) {
    base.suggestedStatus = GS.UNANSWERED;
    base.suggestedScore = 0;
    base.normalized = null;
    base.errorType = '漏答';
    base.commentDraft = PaperMathComments.draft({ status: GS.UNANSWERED, question: question });
    return base;
  }

  var cmp = PaperMathCompare.compare(entry.rawAnswer, question);
  base.normalized = cmp.studentNormalized;
  base.suggestedStatus = cmp.status;
  base.suggestedScore = cmp.scoreSuggested;
  base.compareReason = cmp.reason;
  if (cmp.errorTypeHint) base.errorType = cmp.errorTypeHint;
  if (cmp.needsTeacherReview) base.needsTeacherReview = true;
  base.commentDraft = PaperMathComments.draft({
    status: cmp.status,
    question: question,
    raw: base.rawAnswer,
    normalized: base.normalized,
    reason: cmp.reason
  });
  return base;
};

/**
 * 教師直接記對／錯／未作答（仍待確認才正式入分）
 */
PaperMathGrade.teacherMark = function (existing, mark, opts) {
  var GS = PaperMathSchema.GRADE_STATUS;
  var RS = PaperMathSchema.REVIEW_STATUS;
  opts = opts || {};
  var next = Object.assign({}, existing);
  if (mark === 'correct' || mark === GS.CORRECT) {
    next.suggestedStatus = GS.CORRECT;
    next.suggestedScore = opts.fullMark != null ? Number(opts.fullMark) : (existing.suggestedScore != null ? existing.suggestedScore : 1);
  } else if (mark === 'incorrect' || mark === GS.INCORRECT) {
    next.suggestedStatus = GS.INCORRECT;
    next.suggestedScore = 0;
    if (opts.errorType) next.errorType = opts.errorType;
  } else if (mark === 'unanswered' || mark === GS.UNANSWERED) {
    next.suggestedStatus = GS.UNANSWERED;
    next.inputStatus = PaperMathSchema.ANSWER_INPUT_STATUS.UNANSWERED;
    next.suggestedScore = 0;
    next.errorType = '漏答';
  } else {
    throw new Error('不支援的教師標記：' + mark);
  }
  next.reviewStatus = RS.PENDING;
  next.confirmedScore = null;
  return next;
};

/**
 * 教師覆寫建議分數並記原因；確認後才算正式得分
 */
PaperMathGrade.overrideScore = function (existing, score, reason) {
  var RS = PaperMathSchema.REVIEW_STATUS;
  if (reason == null || String(reason).trim() === '') {
    throw new Error('覆寫分數必須寫明原因');
  }
  var next = Object.assign({}, existing);
  next.overrideScore = Number(score);
  next.overrideReason = String(reason).trim();
  next.reviewStatus = RS.PENDING;
  next.confirmedScore = null;
  return next;
};

/**
 * 教師確認：正式彙總用已確認得分
 */
PaperMathGrade.confirm = function (existing) {
  var RS = PaperMathSchema.REVIEW_STATUS;
  var next = Object.assign({}, existing);
  if (existing.overrideScore != null && existing.overrideScore !== '') {
    next.confirmedScore = Number(existing.overrideScore);
  } else if (existing.suggestedScore != null && existing.suggestedStatus !== PaperMathSchema.GRADE_STATUS.NEEDS_REVIEW &&
             existing.suggestedStatus !== PaperMathSchema.GRADE_STATUS.NOT_ENTERED &&
             existing.suggestedStatus !== PaperMathSchema.GRADE_STATUS.UNREADABLE) {
    next.confirmedScore = Number(existing.suggestedScore);
  } else if (existing.suggestedStatus === PaperMathSchema.GRADE_STATUS.NEEDS_REVIEW ||
             existing.suggestedStatus === PaperMathSchema.GRADE_STATUS.UNREADABLE ||
             existing.suggestedStatus === PaperMathSchema.GRADE_STATUS.NOT_ENTERED) {
    throw new Error('待覆核／尚未輸入／無法判讀的項目不可直接確認為正式得分；請先覆寫或標記');
  } else {
    next.confirmedScore = 0;
  }
  next.reviewStatus = RS.CONFIRMED;
  return next;
};

/**
 * 確認後改答案／分數 → 須重新覆核；已確認得分清空
 */
PaperMathGrade.invalidateAfterChange = function (existing, changes) {
  var RS = PaperMathSchema.REVIEW_STATUS;
  var next = Object.assign({}, existing, changes || {});
  next.reviewStatus = RS.RE_REVIEW;
  next.confirmedScore = null;
  return next;
};

/**
 * 批次建議判分；配合既有記錄做重跑去重合併
 * @param {object[]} entries
 * @param {object[]} questions
 * @param {object[]} existingRecords
 * @param {string} runId
 * @param {{force?:boolean}} options
 */
PaperMathGrade.batchSuggest = function (entries, questions, existingRecords, runId, options) {
  options = options || {};
  var qMap = {};
  for (var i = 0; i < questions.length; i++) {
    qMap[String(questions[i].questionId)] = questions[i];
  }
  var existingMap = PaperMathRerun.indexByKey(existingRecords || []);
  var upserts = [];
  var skipped = [];

  for (var j = 0; j < entries.length; j++) {
    var e = entries[j];
    var key = PaperMathRerun.makeRecordKey(e.homeworkId, e.studentCode, e.questionId);
    var prev = existingMap[key];
    if (prev && !options.force && PaperMathRerun.shouldSkipRerun(prev, e, runId)) {
      skipped.push({ recordKey: key, reason: '重跑略過：內容未變且已有記錄' });
      continue;
    }
    var q = qMap[String(e.questionId)];
    if (!q) {
      upserts.push({
        recordKey: key,
        homeworkId: e.homeworkId,
        studentCode: e.studentCode,
        questionId: e.questionId,
        suggestedStatus: PaperMathSchema.GRADE_STATUS.NEEDS_REVIEW,
        reviewStatus: PaperMathSchema.REVIEW_STATUS.PENDING,
        compareReason: '找不到對應題目',
        runId: runId,
        confirmedScore: null
      });
      continue;
    }
    var graded = PaperMathGrade.suggestGrade(e, q, runId);
    if (prev && prev.reviewStatus === PaperMathSchema.REVIEW_STATUS.CONFIRMED) {
      // 內容有變才會走到這裡；標記須重新覆核
      graded = PaperMathGrade.invalidateAfterChange(Object.assign({}, prev, graded), {
        rawAnswer: graded.rawAnswer,
        normalized: graded.normalized,
        suggestedStatus: graded.suggestedStatus,
        suggestedScore: graded.suggestedScore,
        commentDraft: graded.commentDraft,
        runId: runId
      });
    }
    upserts.push(graded);
  }

  return { upserts: upserts, skipped: skipped, runId: runId };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathGrade;
}
