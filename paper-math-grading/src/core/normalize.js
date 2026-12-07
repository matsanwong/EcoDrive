/**
 * 答案正規化（純 JS）：整數／小數／負數／分數；禁用 eval；禁浮點直接比較。
 */

var PaperMathNormalize = (typeof PaperMathNormalize !== 'undefined') ? PaperMathNormalize : {};

PaperMathNormalize.gcd = function (a, b) {
  a = a < 0 ? -a : a;
  b = b < 0 ? -b : b;
  while (b !== 0) {
    var t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
};

/**
 * @param {number} num
 * @param {number} den
 * @returns {{num:number, den:number, sign:number}}
 */
PaperMathNormalize.reduceFraction = function (num, den) {
  if (den === 0) return null;
  var sign = 1;
  if (num < 0) { sign *= -1; num = -num; }
  if (den < 0) { sign *= -1; den = -den; }
  var g = PaperMathNormalize.gcd(num, den);
  return { num: (num / g) * sign, den: den / g, sign: sign };
};

/**
 * 將小數字串轉為分數（字串運算，避免浮點誤差）。
 * @param {string} s 例如 "-3.50"
 */
PaperMathNormalize.decimalStringToFraction = function (s) {
  var m = /^([+-]?)(\d+)\.(\d+)$/.exec(s);
  if (!m) return null;
  var sign = m[1] === '-' ? -1 : 1;
  var whole = m[2];
  var frac = m[3];
  var den = Math.pow(10, frac.length);
  var num = parseInt(whole, 10) * den + parseInt(frac, 10);
  return PaperMathNormalize.reduceFraction(sign * num, den);
};

/**
 * @param {string} raw
 * @returns {{ok:boolean, kind?:string, reason?:string, display?:string, fraction?:object, choice?:string, unit?:string|null, unsupported?:boolean}}
 */
PaperMathNormalize.normalizeAnswer = function (raw) {
  if (raw == null) {
    return { ok: false, kind: 'empty', reason: '空白' };
  }
  var text = String(raw).replace(/\u3000/g, ' ').trim();
  if (text === '') {
    return { ok: false, kind: 'empty', reason: '空白' };
  }

  // 明確未作答標記
  var unansweredMarks = ['未作答', '冇作答', '不答', '/', '—', '-', 'N/A', 'n/a'];
  for (var i = 0; i < unansweredMarks.length; i++) {
    if (text === unansweredMarks[i]) {
      return { ok: false, kind: 'unanswered', reason: '未作答', display: text };
    }
  }

  // 選擇題：單字母 A-D / a-d
  var mc = /^[A-Da-d]$/.exec(text);
  if (mc) {
    return { ok: true, kind: 'choice', choice: text.toUpperCase(), display: text.toUpperCase(), unit: null };
  }

  // 偵測不支援：代數、複雜算式、單位換算語句、步驟
  if (/[a-zA-Z\u4e00-\u9fff]{2,}/.test(text) && !/^(cm|mm|m|kg|g|L|ml|°C|%)$/i.test(text)) {
    // 可能含單位或中文說明
  }
  if (/[=＋+\-*×÷\/].*[=＋+\-*×÷\/]/.test(text) || /步驟|先|然後|換算|約等於/.test(text)) {
    return { ok: false, kind: 'unsupported', unsupported: true, reason: '不支援的代數／複雜算式／步驟', display: text };
  }
  if (/[xyXY]\s*[=+\-]|√|π|sin|cos|tan/.test(text)) {
    return { ok: false, kind: 'unsupported', unsupported: true, reason: '不支援的代數／函數表達', display: text };
  }

  // 抽出單位（可選尾隨）
  var unit = null;
  var unitMatch = /\s*(cm|mm|m|kg|g|L|ml|°C|%)$/i.exec(text);
  var core = text;
  if (unitMatch) {
    unit = unitMatch[1];
    core = text.slice(0, unitMatch.index).trim();
  }

  // 帶分數 1 1/2 或 1又1/2
  var mixed = /^([+-]?)(\d+)\s*(?:又)?\s*(\d+)\s*\/\s*(\d+)$/.exec(core);
  if (mixed) {
    var mSign = mixed[1] === '-' ? -1 : 1;
    var wholeN = parseInt(mixed[2], 10);
    var n = parseInt(mixed[3], 10);
    var d = parseInt(mixed[4], 10);
    if (d === 0) {
      return { ok: false, kind: 'unsupported', unsupported: true, reason: '分母為零', display: text };
    }
    var frac = PaperMathNormalize.reduceFraction(mSign * (wholeN * d + n), d);
    return {
      ok: true,
      kind: 'fraction',
      fraction: frac,
      display: PaperMathNormalize.formatFraction(frac),
      unit: unit,
      wasMixed: true,
      originalCore: core
    };
  }

  // 分數 a/b
  var fracM = /^([+-]?)(\d+)\s*\/\s*(\d+)$/.exec(core);
  if (fracM) {
    var fSign = fracM[1] === '-' ? -1 : 1;
    var fn = parseInt(fracM[2], 10);
    var fd = parseInt(fracM[3], 10);
    if (fd === 0) {
      return { ok: false, kind: 'unsupported', unsupported: true, reason: '分母為零', display: text };
    }
    var fr = PaperMathNormalize.reduceFraction(fSign * fn, fd);
    var isAlreadySimplest = (PaperMathNormalize.gcd(fn, fd) === 1) && fd > 0;
    return {
      ok: true,
      kind: 'fraction',
      fraction: fr,
      display: PaperMathNormalize.formatFraction(fr),
      unit: unit,
      inputNum: fSign * fn,
      inputDen: fd,
      inputAlreadySimplest: isAlreadySimplest && (fracM[1] !== '+' ? true : true) && PaperMathNormalize.gcd(fn, fd) === 1,
      originalCore: core
    };
  }

  // 整數
  var intM = /^([+-]?)(\d+)$/.exec(core);
  if (intM) {
    var iv = parseInt((intM[1] || '') + intM[2], 10);
    var ifr = PaperMathNormalize.reduceFraction(iv, 1);
    return {
      ok: true,
      kind: 'integer',
      fraction: ifr,
      display: String(iv),
      unit: unit,
      originalCore: core
    };
  }

  // 小數
  var decM = /^([+-]?)(\d+)\.(\d+)$/.exec(core);
  if (decM) {
    var dfr = PaperMathNormalize.decimalStringToFraction((decM[1] || '') + decM[2] + '.' + decM[3]);
    if (!dfr) {
      return { ok: false, kind: 'unsupported', unsupported: true, reason: '無法正規化小數', display: text };
    }
    return {
      ok: true,
      kind: 'decimal',
      fraction: dfr,
      display: PaperMathNormalize.formatFraction(dfr),
      decimalLiteral: (decM[1] || '') + decM[2] + '.' + decM[3],
      unit: unit,
      originalCore: core
    };
  }

  return { ok: false, kind: 'unsupported', unsupported: true, reason: '無法判讀的輸入格式', display: text };
};

PaperMathNormalize.formatFraction = function (fr) {
  if (!fr) return '';
  if (fr.den === 1) return String(fr.num);
  return fr.num + '/' + fr.den;
};

/**
 * 判斷輸入分數是否已是最簡（相對於原始寫法）。
 */
PaperMathNormalize.isSimplestFormInput = function (normalized) {
  if (!normalized || !normalized.ok) return false;
  if (normalized.kind === 'integer') return true;
  if (normalized.kind === 'decimal') return true; // 小數不當作「最簡分數」失敗
  if (normalized.kind === 'fraction') {
    if (normalized.wasMixed) return false; // 帶分數通常要求化成假分數／最簡真分數時另議；本階段視為非最簡寫法若要求最簡
    if (normalized.inputNum == null) return true;
    var absN = Math.abs(normalized.inputNum);
    return PaperMathNormalize.gcd(absN, normalized.inputDen) === 1;
  }
  return false;
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathNormalize;
}
