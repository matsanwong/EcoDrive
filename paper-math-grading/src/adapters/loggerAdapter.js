/**
 * 日誌：避免完整作答／個人資料。
 */

var PaperMathLogger = (typeof PaperMathLogger !== 'undefined') ? PaperMathLogger : {};

PaperMathLogger.createMemoryLogger = function () {
  var lines = [];
  return {
    info: function (event, meta) {
      lines.push({ level: 'info', event: event, meta: PaperMathLogger.sanitize(meta), at: new Date().toISOString() });
    },
    warn: function (event, meta) {
      lines.push({ level: 'warn', event: event, meta: PaperMathLogger.sanitize(meta), at: new Date().toISOString() });
    },
    error: function (event, meta) {
      lines.push({ level: 'error', event: event, meta: PaperMathLogger.sanitize(meta), at: new Date().toISOString() });
    },
    lines: function () { return lines.slice(); }
  };
};

/**
 * 移除／截斷可能含完整作答或個人資料的欄位
 */
PaperMathLogger.sanitize = function (meta) {
  if (!meta || typeof meta !== 'object') return meta;
  var out = {};
  var deny = {
    rawAnswer: true,
    answer: true,
    studentName: true,
    parentEmail: true,
    email: true,
    phone: true,
    apiKey: true,
    PAPER_MATH_API_KEY: true
  };
  Object.keys(meta).forEach(function (k) {
    if (deny[k]) {
      out[k] = '（已省略）';
      return;
    }
    if (k === 'rawAnswers' || k === 'responses') {
      out[k] = '（已省略列表）';
      return;
    }
    var v = meta[k];
    if (typeof v === 'string' && v.length > 80) {
      out[k] = v.slice(0, 40) + '…（已截斷）';
    } else {
      out[k] = v;
    }
  });
  return out;
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathLogger;
}
