/**
 * 完整版批次管線：Drive 待批改 → OCR（Gemini）→ 確定性判分 → 寫入列 → 移至已批改
 * 純 JS；Drive／HTTP 由呼叫端注入。
 */

var PaperMathSchema = PaperMathSchema || (typeof require !== 'undefined' ? require('./schema') : null);
var PaperMathGrade = PaperMathGrade || (typeof require !== 'undefined' ? require('./grade') : null);
var PaperMathOcrAdapter = PaperMathOcrAdapter || (typeof require !== 'undefined' ? require('../adapters/ocrAdapter') : null);
var PaperMathDriveAdapter = PaperMathDriveAdapter || (typeof require !== 'undefined' ? require('../adapters/driveAdapter') : null);
var PaperMathRerun = PaperMathRerun || (typeof require !== 'undefined' ? require('./rerun') : null);

var PaperMathPipeline = (typeof PaperMathPipeline !== 'undefined') ? PaperMathPipeline : {};

/**
 * 將 OCR 結果轉成 batchSuggest entries
 */
PaperMathPipeline.ocrToEntries = function (ocr, homeworkId, studentCode, questionIds) {
  var entries = [];
  var byQ = {};
  (ocr.answers || []).forEach(function (a) {
    byQ[String(a.questionId)] = a;
  });
  var ids = questionIds && questionIds.length
    ? questionIds
    : Object.keys(byQ);
  for (var i = 0; i < ids.length; i++) {
    var qid = String(ids[i]);
    var a = byQ[qid];
    if (!a) {
      entries.push({
        homeworkId: homeworkId,
        studentCode: studentCode,
        questionId: qid,
        notEntered: true,
        rawAnswer: '',
        ocrNeedsReview: true
      });
      continue;
    }
    var entry = {
      homeworkId: homeworkId,
      studentCode: studentCode,
      questionId: qid,
      rawAnswer: a.rawAnswer || '',
      ocrNeedsReview: !!a.needsReview
    };
    if (a.needsReview && (!a.rawAnswer || !String(a.rawAnswer).trim())) {
      entry.unreadable = true;
    }
    entries.push(entry);
  }
  return entries;
};

/**
 * 為判分結果附加覆核用欄位（原圖／辨識／來源）
 */
PaperMathPipeline.attachOcrFields = function (gradedRows, ocr, fileMeta) {
  return (gradedRows || []).map(function (r) {
    var next = Object.assign({}, r);
    next.imageUrl = ocr.imageLocation || (fileMeta && fileMeta.url) || '';
    next.recognizedText = ocr.recognizedText || '';
    next.ocrNeedsReview = ocr.needsReview || r.suggestedStatus === PaperMathSchema.GRADE_STATUS.NEEDS_REVIEW ||
      r.suggestedStatus === PaperMathSchema.GRADE_STATUS.UNREADABLE;
    next.sourceFileId = (ocr.sourceFileId || (fileMeta && fileMeta.id) || '');
    next.sourceFileName = (ocr.sourceFileName || (fileMeta && fileMeta.name) || '');
    if (next.ocrNeedsReview && next.suggestedStatus !== PaperMathSchema.GRADE_STATUS.UNREADABLE &&
        next.suggestedStatus !== PaperMathSchema.GRADE_STATUS.NOT_ENTERED &&
        next.suggestedStatus !== PaperMathSchema.GRADE_STATUS.NEEDS_REVIEW) {
      // 保留建議結果，但覆核狀態維持待覆核（已由 suggest 預設 PENDING）
    }
    if (ocr.needsReview && !String(next.rawAnswer || '').trim() &&
        next.suggestedStatus !== PaperMathSchema.GRADE_STATUS.UNANSWERED) {
      // 已在 ocrToEntries 處理
    }
    return next;
  });
};

/**
 * 將記錄列轉成 Sheets 列陣列（依 RESPONSE_HEADERS）
 */
PaperMathPipeline.toResponseSheetRow = function (r) {
  return [
    r.recordKey || '',
    r.homeworkId || '',
    r.studentCode || '',
    r.questionId || '',
    r.inputStatus || '',
    r.rawAnswer == null ? '' : String(r.rawAnswer),
    r.normalized == null ? '' : String(r.normalized),
    r.suggestedStatus || '',
    r.suggestedScore == null ? '' : r.suggestedScore,
    r.reviewStatus || '',
    r.errorType || '',
    r.overrideScore == null ? '' : r.overrideScore,
    r.overrideReason || '',
    r.confirmedScore == null ? '' : r.confirmedScore,
    r.commentDraft || '',
    r.runId || '',
    r.updatedAt || '',
    r.imageUrl || '',
    r.recognizedText || '',
    r.ocrNeedsReview ? '是' : '否',
    r.sourceFileId || '',
    r.sourceFileName || ''
  ];
};

/**
 * 處理單一檔案
 * @returns {{ok:boolean, fileId:string, upserts:object[], sheetRows:any[][], moved:boolean, error?:string, ocr?:object}}
 */
PaperMathPipeline.processOneFile = function (file, ctx) {
  ctx = ctx || {};
  var drive = ctx.drive;
  var questions = ctx.questions || [];
  var homeworkId = ctx.homeworkId;
  var runId = ctx.runId || ('run-' + Date.now());
  var existingRecords = ctx.existingRecords || [];
  var now = ctx.now || new Date().toISOString();

  if (!PaperMathDriveAdapter.isProcessableMime(file.mimeType)) {
    return { ok: false, fileId: file.id, upserts: [], sheetRows: [], moved: false, error: '不支援的檔案類型：' + file.mimeType };
  }

  var base64 = file.base64;
  if ((base64 == null || base64 === '') && drive && typeof drive.getFileBytesBase64 === 'function') {
    base64 = drive.getFileBytesBase64(file.id);
  }

  var imageRef = {
    fileId: file.id,
    url: file.url || ('https://drive.google.com/file/d/' + file.id + '/view'),
    mimeType: file.mimeType,
    base64: base64,
    fileName: file.name
  };

  var ocr = PaperMathOcrAdapter.recognize(imageRef, {
    props: ctx.props,
    example: ctx.example,
    httpPostJson: ctx.httpPostJson,
    modelName: ctx.modelName,
    homeworkId: homeworkId,
    expectedQuestionIds: questions.map(function (q) { return String(q.questionId); })
  });

  var hints = PaperMathOcrAdapter.parseFileNameHints(file.name);
  var studentCode = ocr.studentCodeHint || hints.studentCodeHint || ctx.defaultStudentCode;
  if (!studentCode) {
    studentCode = 'UNKNOWN';
    ocr.needsReview = true;
    ocr.note = (ocr.note || '') + ' 無法從檔名／辨識結果取得學生代碼；請教師覆核。';
  }
  var hwId = homeworkId || hints.homeworkIdHint;
  if (!hwId) {
    return { ok: false, fileId: file.id, upserts: [], sheetRows: [], moved: false, error: '缺少功課ID（請在檔名或批次參數提供）', ocr: ocr };
  }

  var qids = questions.map(function (q) { return String(q.questionId); });
  var entries = PaperMathPipeline.ocrToEntries(ocr, hwId, studentCode, qids);
  // 對 OCR 標 needsReview 且有文字的題：仍交 compare；若 compare 亦需覆核則保留
  entries = entries.map(function (e) {
    if (e.ocrNeedsReview && e.rawAnswer && String(e.rawAnswer).trim() && !e.unreadable) {
      // 有文字但仍標覆核：交由 compare；若屬不支援會變成 NEEDS_REVIEW
      return e;
    }
    return e;
  });

  var batch = PaperMathGrade.batchSuggest(entries, questions, existingRecords, runId, { force: !!ctx.force });
  var upserts = PaperMathPipeline.attachOcrFields(batch.upserts, ocr, file).map(function (r) {
    r.updatedAt = now;
    if (studentCode === 'UNKNOWN' || ocr.needsReview) {
      // 整份卷需留意：不自動確認
      if (r.reviewStatus == null) r.reviewStatus = PaperMathSchema.REVIEW_STATUS.PENDING;
    }
    return r;
  });

  var sheetRows = upserts.map(PaperMathPipeline.toResponseSheetRow);
  var moved = false;
  var moveError = null;
  if (ctx.moveOnSuccess !== false && drive && ctx.inboxId && ctx.outboxId) {
    try {
      drive.moveFile(file.id, ctx.inboxId, ctx.outboxId);
      moved = true;
    } catch (e) {
      moveError = e && e.message ? e.message : String(e);
    }
  }

  return {
    ok: true,
    fileId: file.id,
    fileName: file.name,
    studentCode: studentCode,
    homeworkId: hwId,
    upserts: upserts,
    sheetRows: sheetRows,
    moved: moved,
    moveError: moveError,
    ocr: ocr,
    skipped: batch.skipped,
    runId: runId
  };
};

/**
 * 處理待批改資料夾內所有可處理檔案
 */
PaperMathPipeline.processInbox = function (ctx) {
  var drive = ctx.drive;
  var inboxId = ctx.inboxId;
  var files = drive.listFiles(inboxId) || [];
  var results = [];
  var allUpserts = [];
  var allRows = [];
  for (var i = 0; i < files.length; i++) {
    var file = files[i];
    if (!PaperMathDriveAdapter.isProcessableMime(file.mimeType)) {
      results.push({ ok: false, fileId: file.id, fileName: file.name, error: '略過：不支援類型', moved: false });
      continue;
    }
    var one = PaperMathPipeline.processOneFile(file, ctx);
    results.push(one);
    if (one.ok) {
      allUpserts = allUpserts.concat(one.upserts);
      allRows = allRows.concat(one.sheetRows);
    }
  }
  // 去重（同一 recordKey 留最後）
  allUpserts = PaperMathRerun.dedupeUpserts(allUpserts);
  return {
    results: results,
    upserts: allUpserts,
    sheetRows: allUpserts.map(PaperMathPipeline.toResponseSheetRow),
    processed: results.filter(function (r) { return r.ok; }).length,
    failed: results.filter(function (r) { return !r.ok; }).length,
    moved: results.filter(function (r) { return r.moved; }).length
  };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathPipeline;
}
