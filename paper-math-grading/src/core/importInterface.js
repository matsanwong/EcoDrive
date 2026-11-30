/**
 * 預留：日後由備課系統工作紙／教師答案匯入。
 * 不假設現有備課 Docs／工作紙輸出已結構化。
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);

var PaperMathImport = (typeof PaperMathImport !== 'undefined') ? PaperMathImport : {};

/**
 * 匯入介面契約（本階段只提供介面與手動通過實作）。
 * @typedef {object} ImportResult
 * @property {boolean} ok
 * @property {string} sourceKind
 * @property {object[]} [questions]
 * @property {string[]} [warnings]
 * @property {string} [error]
 */

/**
 * 手動結構化題目通過（已是本系統 schema）。
 * @param {object[]} questions
 * @returns {ImportResult}
 */
PaperMathImport.fromManualQuestions = function (questions) {
  var warnings = [];
  var cleaned = [];
  for (var i = 0; i < (questions || []).length; i++) {
    var errs = PaperMathSchema.validateHomeworkQuestion(questions[i]);
    if (errs.length) {
      warnings.push('題目[' + i + ']：' + errs.join('；'));
      continue;
    }
    cleaned.push(questions[i]);
  }
  return {
    ok: warnings.length === 0,
    sourceKind: PaperMathSchema.ImportSourceKinds.MANUAL,
    questions: cleaned,
    warnings: warnings
  };
};

/**
 * 日後：從備課工作紙文件匯入（未實作）。
 * @returns {ImportResult}
 */
PaperMathImport.fromLessonPlanDoc = function (/* docId */) {
  return {
    ok: false,
    sourceKind: PaperMathSchema.ImportSourceKinds.LESSON_PLAN_DOC,
    questions: [],
    warnings: [],
    error: '尚未支援：備課工作紙尚未保證結構化答案；請以手動功課答案表輸入。介面已預留。'
  };
};

/**
 * 日後：從教師答案表匯入（未實作）。
 */
PaperMathImport.fromTeacherAnswerSheet = function (/* sheetId */) {
  return {
    ok: false,
    sourceKind: PaperMathSchema.ImportSourceKinds.TEACHER_ANSWER_SHEET,
    questions: [],
    warnings: [],
    error: '尚未支援：教師答案表匯入將於後續階段實作。介面已預留。'
  };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathImport;
}
