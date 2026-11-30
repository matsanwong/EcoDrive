/**
 * 重跑去重：穩定記錄鍵；內容未變則不重複寫入。
 */

var PaperMathRerun = (typeof PaperMathRerun !== 'undefined') ? PaperMathRerun : {};

PaperMathRerun.makeRecordKey = function (homeworkId, studentCode, questionId) {
  return [String(homeworkId || ''), String(studentCode || ''), String(questionId || '')].join('::');
};

PaperMathRerun.indexByKey = function (records) {
  var map = {};
  for (var i = 0; i < (records || []).length; i++) {
    var r = records[i];
    var key = r.recordKey || PaperMathRerun.makeRecordKey(r.homeworkId, r.studentCode, r.questionId);
    map[key] = r;
  }
  return map;
};

/**
 * 正規化比較用的作答內容指紋（entry 旗標與已存 inputStatus 須一致）
 */
PaperMathRerun.contentFingerprint = function (entry) {
  var raw = entry.rawAnswer == null ? '' : String(entry.rawAnswer);
  var status = entry.inputStatus || '';
  if (entry.notEntered) status = '尚未輸入';
  else if (entry.unanswered) status = '未作答';
  else if (entry.unreadable) status = '無法判讀';
  else if (!status) {
    status = String(raw).trim() === '' ? '未作答' : '已輸入';
  }
  return raw + '##' + status;
};

/**
 * 若既有記錄內容指紋相同，則略過重跑寫入（即使 runId 不同）。
 * 若 force 由上層處理。教師已確認且內容相同 → 略過以保護確認狀態。
 */
PaperMathRerun.shouldSkipRerun = function (existing, entry, runId) {
  if (!existing) return false;
  var prevFp = existing.contentFingerprint || PaperMathRerun.contentFingerprint({
    rawAnswer: existing.rawAnswer,
    notEntered: existing.inputStatus === '尚未輸入',
    unanswered: existing.inputStatus === '未作答',
    unreadable: existing.inputStatus === '無法判讀',
    inputStatus: existing.inputStatus
  });
  var nextFp = PaperMathRerun.contentFingerprint(entry);
  if (prevFp === nextFp) {
    // 同一次 runId 重複呼叫也略過
    return true;
  }
  return false;
};

/**
 * 合併批次寫入計劃：同一 recordKey 只保留最後一筆 upsert
 */
PaperMathRerun.dedupeUpserts = function (upserts) {
  var map = {};
  var order = [];
  for (var i = 0; i < (upserts || []).length; i++) {
    var u = upserts[i];
    var key = u.recordKey || PaperMathRerun.makeRecordKey(u.homeworkId, u.studentCode, u.questionId);
    if (!map[key]) order.push(key);
    map[key] = u;
  }
  return order.map(function (k) { return map[k]; });
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathRerun;
}
