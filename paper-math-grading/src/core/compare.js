/**
 * 確定性答案比對（純 JS）。禁浮點直接比較；禁用 eval。
 */

var PaperMathNormalize = PaperMathNormalize || (typeof require !== 'undefined' ? require('./normalize') : null);
var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);

var PaperMathCompare = (typeof PaperMathCompare !== 'undefined') ? PaperMathCompare : {};

/**
 * 分數交叉相乘比較相等（整數運算）。
 */
PaperMathCompare.fractionsEqual = function (a, b) {
  if (!a || !b) return false;
  // a.num/a.den == b.num/b.den  => a.num * b.den == b.num * a.den
  return (a.num * b.den) === (b.num * a.den);
};

/**
 * 以「小數容許誤差」比較：把兩邊轉成以 10^scale 為分母的整數差。
 * tolerance 為字串如 "0.01"；用字串轉分數後比較 |student-answer| <= tol
 */
PaperMathCompare.withinTolerance = function (studentFr, answerFr, tolStr) {
  if (!tolStr && tolStr !== 0) return false;
  var tolNorm = PaperMathNormalize.normalizeAnswer(String(tolStr));
  if (!tolNorm.ok || !tolNorm.fraction) return false;
  var tol = tolNorm.fraction;
  // |s - a| = |s.num*a.den - a.num*s.den| / (s.den*a.den)
  var num = studentFr.num * answerFr.den - answerFr.num * studentFr.den;
  if (num < 0) num = -num;
  var den = studentFr.den * answerFr.den;
  // num/den <= tol.num/tol.den  => num * tol.den <= tol.num * den
  return (num * tol.den) <= (tol.num * den);
};

/**
 * @param {string} studentRaw
 * @param {object} question 功課題目設定
 * @returns {object}
 */
PaperMathCompare.compare = function (studentRaw, question) {
  var GS = PaperMathSchema.GRADE_STATUS;
  var student = PaperMathNormalize.normalizeAnswer(studentRaw);

  if (!student.ok && student.kind === 'empty') {
    return {
      status: GS.UNANSWERED,
      studentNormalized: null,
      raw: studentRaw == null ? '' : String(studentRaw),
      reason: '空白視為未作答',
      scoreSuggested: 0
    };
  }
  if (!student.ok && student.kind === 'unanswered') {
    return {
      status: GS.UNANSWERED,
      studentNormalized: student.display || null,
      raw: String(studentRaw),
      reason: '明確標示未作答',
      scoreSuggested: 0
    };
  }
  if (!student.ok && (student.unsupported || student.kind === 'unsupported')) {
    return {
      status: GS.NEEDS_REVIEW,
      studentNormalized: student.display || null,
      raw: String(studentRaw),
      reason: student.reason || '無法判讀',
      scoreSuggested: null,
      needsTeacherReview: true
    };
  }

  var fullMark = Number(question.fullMark != null ? question.fullMark : 1);
  var acceptList = PaperMathCompare.parseAcceptable(question.acceptableAnswers);
  var standardList = [String(question.standardAnswer)].concat(acceptList);

  // 選擇題
  if (question.questionType === PaperMathSchema.QUESTION_TYPES.MC || question.questionType === '選擇題') {
    var want = String(question.standardAnswer).trim().toUpperCase();
    var got = student.choice || (student.display || '').toUpperCase();
    var mcOk = got === want;
    if (!mcOk) {
      for (var ai = 0; ai < acceptList.length; ai++) {
        if (got === String(acceptList[ai]).trim().toUpperCase()) { mcOk = true; break; }
      }
    }
    return {
      status: mcOk ? GS.CORRECT : GS.INCORRECT,
      studentNormalized: got,
      raw: String(studentRaw),
      reason: mcOk ? '選擇題相符' : '選擇題不相符',
      scoreSuggested: mcOk ? fullMark : 0
    };
  }

  // 單位要求
  var requireUnit = PaperMathCompare.isTruthy(question.requireUnit);
  var expectedUnit = question.unit ? String(question.unit) : null;
  if (requireUnit) {
    if (!student.unit) {
      return {
        status: GS.INCORRECT,
        studentNormalized: student.display,
        raw: String(studentRaw),
        reason: '欠單位',
        scoreSuggested: 0,
        errorTypeHint: '單位錯誤'
      };
    }
    if (expectedUnit && student.unit.toLowerCase() !== expectedUnit.toLowerCase()) {
      // 單位不同且本階段不做換算
      return {
        status: GS.NEEDS_REVIEW,
        studentNormalized: student.display + (student.unit ? student.unit : ''),
        raw: String(studentRaw),
        reason: '單位不同；本階段不支援單位換算，需教師覆核',
        scoreSuggested: null,
        needsTeacherReview: true,
        errorTypeHint: '單位錯誤'
      };
    }
  }

  // 最簡分數要求
  var requireSimplest = PaperMathCompare.isTruthy(question.requireSimplestForm);
  var allowEquiv = question.allowEquivalentFractions == null
    ? true
    : PaperMathCompare.isTruthy(question.allowEquivalentFractions);

  var matched = false;
  var matchedAsEquivalent = false;
  var answerNorms = [];

  for (var i = 0; i < standardList.length; i++) {
    var ansNorm = PaperMathNormalize.normalizeAnswer(standardList[i]);
    answerNorms.push(ansNorm);
    if (!ansNorm.ok) continue;

    if (student.kind === 'choice' || ansNorm.kind === 'choice') {
      if (student.display === ansNorm.display) { matched = true; break; }
      continue;
    }

    if (!student.fraction || !ansNorm.fraction) continue;

    var equal = PaperMathCompare.fractionsEqual(student.fraction, ansNorm.fraction);
    if (!equal && question.decimalTolerance != null && String(question.decimalTolerance) !== '') {
      equal = PaperMathCompare.withinTolerance(student.fraction, ansNorm.fraction, question.decimalTolerance);
    }

    if (equal) {
      // 若兩邊約簡後相同，但學生輸入不是最簡，且要求最簡
      if (requireSimplest && student.kind === 'fraction' && !PaperMathNormalize.isSimplestFormInput(student)) {
        return {
          status: GS.INCORRECT,
          studentNormalized: student.display,
          raw: String(studentRaw),
          reason: '數值等值但未化至最簡分數',
          scoreSuggested: 0,
          errorTypeHint: '格式錯誤',
          equivalentButNotSimplest: true
        };
      }
      if (!allowEquiv && student.kind === 'fraction' && ansNorm.kind === 'fraction') {
        // 不允許等值：要求寫法與標準答案字面一致（約簡後顯示相同且輸入已是該形式）
        var stdDisplay = PaperMathNormalize.formatFraction(ansNorm.fraction);
        if (String(standardList[i]).replace(/\s/g, '') !== student.originalCore.replace(/\s/g, '') &&
            student.display !== String(standardList[i]).trim()) {
          // 若標準已是最簡，學生寫等值非最簡寫法
          if (student.display === stdDisplay && PaperMathNormalize.isSimplestFormInput(student)) {
            matched = true;
            break;
          }
          matchedAsEquivalent = true;
          continue;
        }
      }
      matched = true;
      break;
    }
  }

  if (!matched && matchedAsEquivalent && !allowEquiv) {
    return {
      status: GS.INCORRECT,
      studentNormalized: student.display,
      raw: String(studentRaw),
      reason: '等值但不接受等值分數寫法',
      scoreSuggested: 0,
      errorTypeHint: '格式錯誤'
    };
  }

  if (matched) {
    return {
      status: GS.CORRECT,
      studentNormalized: student.display + (student.unit ? student.unit : ''),
      raw: String(studentRaw),
      reason: '確定性比對相符',
      scoreSuggested: fullMark
    };
  }

  return {
    status: GS.INCORRECT,
    studentNormalized: student.display + (student.unit ? student.unit : ''),
    raw: String(studentRaw),
    reason: '與標準／可接受答案不符',
    scoreSuggested: 0
  };
};

PaperMathCompare.parseAcceptable = function (v) {
  if (v == null || v === '') return [];
  if (Array.isArray(v)) return v.map(String);
  return String(v).split(/[,，;；]/).map(function (s) { return s.trim(); }).filter(Boolean);
};

PaperMathCompare.isTruthy = function (v) {
  if (v === true || v === 1 || v === '1') return true;
  if (v === false || v === 0 || v === '0' || v == null || v === '') return false;
  var s = String(v).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === 'y' || s === '是' || s === '✓';
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathCompare;
}
