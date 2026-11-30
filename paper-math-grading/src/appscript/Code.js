/**
 * Apps Script 入口（完整版：Gemini OCR + Drive 進出夾 + 確定性判分）。
 * 預設不自動安裝時間觸發器；提供可手動安裝／移除的函式。
 * 勿在原始碼寫入 API key。
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('紙本數學批改')
    .addItem('初始化／對齊試算表結構', 'pmSetupSheets')
    .addItem('處理待批改資料夾（手動一批）', 'pmProcessInboxOnce')
    .addItem('重新計算全班統計（僅已確認）', 'pmRebuildClassStats')
    .addItem('開啟覆核檢視（選取列）', 'pmOpenReviewSidebar')
    .addSeparator()
    .addItem('顯示公開設定（不含秘密）', 'pmShowPublicConfig')
    .addItem('安裝每 10 分鐘觸發器（可選）', 'pmInstallInboxTrigger')
    .addItem('移除本專案時間觸發器', 'pmRemoveInboxTriggers')
    .addToUi();
}

function pmGetProps_() {
  return PropertiesService.getScriptProperties();
}

function pmGetSpreadsheet_() {
  var id = pmGetProps_().getProperty('PAPER_MATH_SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  return SpreadsheetApp.getActiveSpreadsheet();
}

function pmSetupSheets() {
  var ss = pmGetSpreadsheet_();
  var names = PaperMathSchema.SHEET_NAMES;
  pmEnsureSheet_(ss, names.HOMEWORK, PaperMathSchema.HOMEWORK_HEADERS);
  pmEnsureSheet_(ss, names.RESPONSES, PaperMathSchema.RESPONSE_HEADERS);
  pmEnsureSheet_(ss, names.CLASS_STATS, PaperMathSchema.STATS_HEADERS);
  pmEnsureSheet_(ss, names.SETTINGS, ['鍵', '值', '說明']);
  pmEnsureSheet_(ss, names.RUN_LOG, ['時間', '事件', '摘要']);
  SpreadsheetApp.getUi().alert('已對齊試算表結構（只補欄位標題，不清空既有資料；未安裝觸發器）。');
}

function pmEnsureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    return sh;
  }
  // 補齊缺欄：讀取第 1 列，於右側追加缺失標題
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var existing = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (c) {
    return String(c || '').trim();
  });
  var toAdd = [];
  for (var i = 0; i < headers.length; i++) {
    if (existing.indexOf(headers[i]) < 0) toAdd.push(headers[i]);
  }
  if (toAdd.length) {
    sh.getRange(1, existing.length + 1, 1, existing.length + toAdd.length).setValues([toAdd]);
  }
  return sh;
}

function pmResolveConfig_() {
  var props = pmGetProps_();
  var mem = {
    get: function (k) { return props.getProperty(k); }
  };
  return PaperMathPropertiesAdapter.resolveConfig(mem, {
    spreadsheetId: '11C8w5Y0eqxcn9YF5y-rnrvuWJNuDdu3BMY7AcRVAevU',
    driveFolderId: '1E-tzHPHZh3R67Ah3jxbPKJgu5yZrX53S',
    inboxFolderId: '1qwPfufctwy9bPXdgMHFJtB31diBwphRK',
    outboxFolderId: '1XCeX6WBvIHBkaJDpqlEJtvFsD3f3bnch',
    modelName: 'gemini-2.0-flash'
  });
}

function pmHttpPostJson_(url, body) {
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  var text = res.getContentText();
  try {
    return JSON.parse(text);
  } catch (e) {
    return { error: { message: '非 JSON 回覆 HTTP ' + res.getResponseCode(), raw: text.slice(0, 500) } };
  }
}

function pmCreateDriveBridge_() {
  return {
    listFiles: function (folderId) {
      var folder = DriveApp.getFolderById(folderId);
      var out = [];
      var it = folder.getFiles();
      while (it.hasNext()) {
        var f = it.next();
        out.push({
          id: f.getId(),
          name: f.getName(),
          mimeType: f.getMimeType(),
          url: f.getUrl(),
          base64: null
        });
      }
      return out;
    },
    getFileBytesBase64: function (fileId) {
      var blob = DriveApp.getFileById(fileId).getBlob();
      return Utilities.base64Encode(blob.getBytes());
    },
    moveFile: function (fileId, fromFolderId, toFolderId) {
      var file = DriveApp.getFileById(fileId);
      var from = DriveApp.getFolderById(fromFolderId);
      var to = DriveApp.getFolderById(toFolderId);
      to.addFile(file);
      from.removeFile(file);
      return { ok: true, fileId: fileId, parentId: toFolderId };
    }
  };
}

function pmReadHomeworkQuestions_(ss) {
  var sh = ss.getSheetByName(PaperMathSchema.SHEET_NAMES.HOMEWORK);
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getDataRange().getValues();
  var headers = values[0];
  var idx = {};
  headers.forEach(function (h, i) { idx[String(h)] = i; });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row[idx['功課ID']] && !row[idx['題號']]) continue;
    rows.push({
      homeworkId: String(row[idx['功課ID']] || ''),
      grade: String(row[idx['年級']] || ''),
      topic: String(row[idx['課題']] || ''),
      questionId: String(row[idx['題號']] || ''),
      questionType: String(row[idx['題型']] || ''),
      standardAnswer: String(row[idx['標準答案']] || ''),
      acceptableAnswers: String(row[idx['可接受答案']] || ''),
      fullMark: Number(row[idx['滿分']] || 1),
      learningFocus: String(row[idx['學習重點']] || ''),
      allowEquivalentFractions: String(row[idx['允許等值分數']] || '') === '是' || row[idx['允許等值分數']] === true,
      requireSimplestForm: String(row[idx['要求最簡分數']] || '') === '是' || row[idx['要求最簡分數']] === true,
      requireUnit: String(row[idx['要求單位']] || '') === '是' || row[idx['要求單位']] === true,
      unit: String(row[idx['單位']] || ''),
      decimalTolerance: row[idx['小數容許誤差']] === '' || row[idx['小數容許誤差']] == null ? '' : String(row[idx['小數容許誤差']])
    });
  }
  return rows;
}

function pmAppendResponseRows_(ss, sheetRows) {
  if (!sheetRows || !sheetRows.length) return 0;
  var sh = pmEnsureSheet_(ss, PaperMathSchema.SHEET_NAMES.RESPONSES, PaperMathSchema.RESPONSE_HEADERS);
  var start = sh.getLastRow() + 1;
  sh.getRange(start, 1, start + sheetRows.length - 1, sheetRows[0].length).setValues(sheetRows);
  return sheetRows.length;
}

function pmAppendLog_(ss, eventName, summary) {
  var sh = pmEnsureSheet_(ss, PaperMathSchema.SHEET_NAMES.RUN_LOG, ['時間', '事件', '摘要']);
  sh.appendRow([new Date().toISOString(), eventName, summary]);
}

/**
 * 手動處理「待批改」一輪（亦為時間觸發器呼叫的入口）
 */
function pmProcessInboxOnce() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    Logger.log('其他程序正在執行，略過本輪。');
    return;
  }
  try {
    var cfg = pmResolveConfig_();
    if (!cfg.inboxFolderId || !cfg.outboxFolderId) {
      SpreadsheetApp.getUi().alert('請先在 Script Properties 設定 PAPER_MATH_INBOX_FOLDER_ID／OUTBOX_FOLDER_ID。');
      return;
    }
    if (cfg.allowExternalAi && !cfg.hasApiKey) {
      SpreadsheetApp.getUi().alert('已允許外部 AI，但未設定 PAPER_MATH_API_KEY。');
      return;
    }
    if (cfg.allowExternalAi) {
      // 私隱：圖像會送校外
      Logger.log('警告：PAPER_MATH_ALLOW_EXTERNAL_AI=true，待批改圖像將送往 Gemini（校外）。');
    }
    var ss = pmGetSpreadsheet_();
    var questions = pmReadHomeworkQuestions_(ss);
    var hwId = cfg.defaultHomeworkId || (questions[0] && questions[0].homeworkId);
    var props = pmGetProps_();
    var mem = {
      get: function (k) { return props.getProperty(k); }
    };
    var batch = PaperMathPipeline.processInbox({
      drive: pmCreateDriveBridge_(),
      inboxId: cfg.inboxFolderId,
      outboxId: cfg.outboxFolderId,
      questions: questions.filter(function (q) { return !hwId || q.homeworkId === hwId; }),
      homeworkId: hwId,
      props: mem,
      httpPostJson: pmHttpPostJson_,
      modelName: cfg.modelName,
      runId: 'gas-' + Utilities.getUuid(),
      moveOnSuccess: true
    });
    var n = pmAppendResponseRows_(ss, batch.sheetRows);
    pmAppendLog_(ss, '處理待批改',
      '成功檔案 ' + batch.processed + '、失敗 ' + batch.failed + '、已移至已批改 ' + batch.moved +
      '、寫入作答列 ' + n + '；allowExternalAi=' + cfg.allowExternalAi);
    try {
      SpreadsheetApp.getUi().alert(
        '本輪完成。\n處理成功：' + batch.processed +
        '\n失敗／略過：' + batch.failed +
        '\n已移至已批改：' + batch.moved +
        '\n寫入列數：' + n +
        (cfg.allowExternalAi ? '\n\n注意：已啟用外部 AI，圖像可能已送校外（Gemini）。' : '\n\n外部 AI 未啟用（未送校外）。')
      );
    } catch (uiErr) {
      // 觸發器執行時無 UI
    }
  } finally {
    lock.releaseLock();
  }
}

function pmRebuildClassStats() {
  SpreadsheetApp.getUi().alert(
    '請確認「學生作答與批改」中「已確認」列後，可於 Node 或後續版本重算統計。\n' +
    '全班統計只把「已確認」計入正式正確率；待覆核不會冒充已確認。'
  );
}

function pmShowPublicConfig() {
  var cfg = pmResolveConfig_();
  var lines = [
    'spreadsheetId=' + cfg.spreadsheetId,
    'driveFolderId=' + cfg.driveFolderId,
    'inboxFolderId=' + cfg.inboxFolderId,
    'outboxFolderId=' + cfg.outboxFolderId,
    'modelName=' + cfg.modelName,
    'allowExternalAi=' + cfg.allowExternalAi,
    'hasApiKey=' + (cfg.hasApiKey ? '***已設定***' : '（未設定）'),
    'defaultHomeworkId=' + cfg.defaultHomeworkId,
    '',
    cfg.note
  ];
  SpreadsheetApp.getUi().alert(lines.join('\n'));
}

/** 可選：教師自行安裝；預設不在生產自動安裝 */
function pmInstallInboxTrigger() {
  pmRemoveInboxTriggers();
  ScriptApp.newTrigger('pmProcessInboxOnce').timeBased().everyMinutes(10).create();
  SpreadsheetApp.getUi().alert('已安裝每 10 分鐘觸發器（呼叫 pmProcessInboxOnce）。可隨時用選單移除。');
}

function pmRemoveInboxTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  var n = 0;
  for (var i = 0; i < triggers.length; i++) {
    var t = triggers[i];
    if (t.getHandlerFunction() === 'pmProcessInboxOnce') {
      ScriptApp.deleteTrigger(t);
      n++;
    }
  }
  try {
    SpreadsheetApp.getUi().alert('已移除觸發器數量：' + n);
  } catch (e) {
    Logger.log('已移除觸發器數量：' + n);
  }
}

function pmOpenReviewSidebar() {
  var html = HtmlService.createHtmlOutputFromFile('src/appscript/Review')
    .setTitle('紙本數學批改 — 覆核');
  SpreadsheetApp.getUi().showSidebar(html);
}

/** 供 Review.html 讀取目前選取列（學生作答與批改） */
function pmGetSelectedReviewRows() {
  var ss = pmGetSpreadsheet_();
  var sh = ss.getSheetByName(PaperMathSchema.SHEET_NAMES.RESPONSES);
  if (!sh) return { ok: false, error: '找不到學生作答與批改' };
  var range = sh.getActiveRange();
  if (!range) return { ok: false, error: '請先選取資料列' };
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var values = range.getValues();
  // 若選取含標題列，略過
  var startRow = range.getRow();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    if (startRow + i === 1) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[String(headers[c])] = values[i][c];
    }
    rows.push({
      recordKey: obj['記錄鍵'],
      studentCode: obj['合成學生代碼'],
      questionId: obj['題號'],
      rawAnswer: obj['原始輸入'],
      recognizedText: obj['辨識文字'],
      suggestedStatus: obj['建議結果'],
      suggestedScore: obj['建議分數'],
      reviewStatus: obj['教師覆核狀態'],
      commentDraft: obj['評語草稿'],
      imageUrl: obj['原圖連結'],
      ocrNeedsReview: obj['OCR需覆核'],
      sourceFileName: obj['來源檔名']
    });
  }
  return { ok: true, rows: rows };
}
