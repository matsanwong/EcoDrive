/**
 * Sheets 批次寫入 adapter：正式環境接 SpreadsheetApp；測試用記憶體實作。
 * 處理並行與中途失敗：批次原子性以「計劃 → 寫入 → 確認」描述；失敗可重試未完成鍵。
 */

var PaperMathRerun = PaperMathRerun || (typeof require !== 'undefined' ? require('../core/rerun') : null);
var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('../core/schema') : null);

var PaperMathSheetsAdapter = (typeof PaperMathSheetsAdapter !== 'undefined') ? PaperMathSheetsAdapter : {};

/**
 * 記憶體實作（Node 測試／本機演示）
 */
PaperMathSheetsAdapter.createMemoryStore = function () {
  var store = {
    sheets: {},
    /** @type {object[]} */
    writeLog: []
  };

  store.ensureSheet = function (name, headers) {
    if (!store.sheets[name]) {
      store.sheets[name] = { headers: headers || [], rows: [] };
    }
    return store.sheets[name];
  };

  /**
   * 批次 upsert：以 recordKey 去重；中途失敗時回傳已寫／未寫。
   * @param {string} sheetName
   * @param {object[]} rows
   * @param {{failAfter?:number}} [sim]
   */
  store.batchUpsertByKey = function (sheetName, rows, sim) {
    var sheet = store.ensureSheet(sheetName, PaperMathSchema.RESPONSE_HEADERS);
    var index = {};
    for (var i = 0; i < sheet.rows.length; i++) {
      index[sheet.rows[i].recordKey] = i;
    }
    var written = [];
    var pending = PaperMathRerun.dedupeUpserts(rows);
    var failed = [];
    for (var j = 0; j < pending.length; j++) {
      if (sim && sim.failAfter != null && j >= sim.failAfter) {
        failed = pending.slice(j);
        break;
      }
      var row = Object.assign({}, pending[j], {
        contentFingerprint: PaperMathRerun.contentFingerprint({
          rawAnswer: pending[j].rawAnswer,
          inputStatus: pending[j].inputStatus
        }),
        updatedAt: pending[j].updatedAt || new Date().toISOString()
      });
      if (index[row.recordKey] != null) {
        sheet.rows[index[row.recordKey]] = row;
      } else {
        index[row.recordKey] = sheet.rows.length;
        sheet.rows.push(row);
      }
      written.push(row.recordKey);
      store.writeLog.push({ op: 'upsert', sheet: sheetName, key: row.recordKey });
    }
    return {
      ok: failed.length === 0,
      writtenKeys: written,
      failedRows: failed,
      message: failed.length ? '批次中途失敗；已寫入可重試剩餘列' : '批次完成'
    };
  };

  store.replaceSheetRows = function (sheetName, headers, rows) {
    store.sheets[sheetName] = { headers: headers || [], rows: rows.slice() };
    store.writeLog.push({ op: 'replace', sheet: sheetName, count: rows.length });
    return { ok: true, count: rows.length };
  };

  store.listRows = function (sheetName) {
    return (store.sheets[sheetName] && store.sheets[sheetName].rows) ? store.sheets[sheetName].rows.slice() : [];
  };

  return store;
};

/**
 * Apps Script 實作說明（實際綁定見 appscript/Code.js）：
 * - 讀取整表 → 記憶體合併 → setValues 一次寫回（減少 API 呼叫）
 * - 並行：以 ScriptLock 保護寫入
 * - 中途失敗：記錄 runId + 未完成 keys，允許重跑（重跑去重由 core/rerun 處理）
 */
PaperMathSheetsAdapter.designNotes = {
  batchWrite: '讀取—合併—一次寫回',
  concurrency: 'ScriptLock.tryLock',
  partialFailure: '回傳 failedRows；重跑略過已成功且內容未變的 recordKey',
  noDuplicateOnRerun: true
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathSheetsAdapter;
}
