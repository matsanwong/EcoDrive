/**
 * OCR adapter — Gemini 多模態辨識（需 PAPER_MATH_ALLOW_EXTERNAL_AI=true）。
 * 不捏造信心分數；關閉外部 AI 時回傳 stub／明確錯誤。
 */

var PaperMathGeminiClient = PaperMathGeminiClient || (typeof require !== 'undefined' ? require('./geminiClient') : null);
var PaperMathPropertiesAdapter = PaperMathPropertiesAdapter || (typeof require !== 'undefined' ? require('./propertiesAdapter') : null);

var PaperMathOcrAdapter = (typeof PaperMathOcrAdapter !== 'undefined') ? PaperMathOcrAdapter : {};

/**
 * @typedef {object} OcrAnswer
 * @property {string} questionId
 * @property {string} rawAnswer
 * @property {boolean} needsReview
 * @property {string} [note]
 */

/**
 * @typedef {object} OcrResult
 * @property {string} imageLocation
 * @property {string|null} recognizedText
 * @property {boolean} needsReview
 * @property {string} status
 * @property {string} note
 * @property {OcrAnswer[]} [answers]
 * @property {string|null} [studentCodeHint]
 * // 刻意不含 confidence／信心分數
 */

PaperMathOcrAdapter.recognizeStub = function (imageRef) {
  var location = (imageRef && (imageRef.url || imageRef.fileId)) || '';
  return {
    imageLocation: location,
    recognizedText: null,
    needsReview: true,
    status: 'not_implemented',
    answers: [],
    studentCodeHint: null,
    note: 'OCR stub：未呼叫外部模型。已保留原圖位置；請教師手動輸入作答。不提供信心分數。'
  };
};

/**
 * 由檔名提示合成學生代碼／功課 ID：HW-xxx__S-A01.jpg 或 S-A01_HW-xxx.png
 */
PaperMathOcrAdapter.parseFileNameHints = function (fileName) {
  var name = String(fileName || '').replace(/\.[^.]+$/, '');
  var student = null;
  var homeworkId = null;
  var m1 = name.match(/^(HW-[A-Za-z0-9\-]+)__([A-Za-z0-9\-]+)$/);
  var m2 = name.match(/^([A-Za-z0-9\-]+)__(HW-[A-Za-z0-9\-]+)$/);
  var m3 = name.match(/(S-[A-Za-z0-9\-]+)/);
  var m4 = name.match(/(HW-[A-Za-z0-9\-]+)/);
  if (m1) {
    homeworkId = m1[1];
    student = m1[2];
  } else if (m2) {
    student = m2[1];
    homeworkId = m2[2];
  } else {
    if (m3) student = m3[1];
    if (m4) homeworkId = m4[1];
  }
  return { studentCodeHint: student, homeworkIdHint: homeworkId };
};

/**
 * 將 Gemini 解析結果轉成標準 OcrResult（合併為辨識文字摘要）
 */
PaperMathOcrAdapter.fromParsedAnswers = function (imageLocation, normalized, extras) {
  extras = extras || {};
  var answers = (normalized && normalized.answers) || [];
  var anyReview = !normalized || !normalized.parseOk;
  var lines = [];
  for (var i = 0; i < answers.length; i++) {
    var a = answers[i];
    if (a.needsReview) anyReview = true;
    lines.push('題' + a.questionId + ':' + (a.rawAnswer || '（空／待覆核）'));
  }
  if (!answers.length) anyReview = true;
  return {
    imageLocation: imageLocation || '',
    recognizedText: lines.length ? lines.join('；') : null,
    needsReview: anyReview,
    status: normalized && normalized.parseOk ? 'ok' : 'parse_failed',
    note: (normalized && normalized.note) || '',
    answers: answers,
    studentCodeHint: (normalized && normalized.studentCodeHint) || extras.studentCodeHint || null,
    sourceFileId: extras.sourceFileId || null,
    sourceFileName: extras.sourceFileName || null
  };
};

/**
 * 呼叫 Gemini 辨識（需 allowExternalAi + apiKey）。
 * @param {{fileId?:string, url?:string, mimeType?:string, base64?:string, fileName?:string}} imageRef
 * @param {{props?:object, example?:object, httpPostJson?:Function, modelName?:string, homeworkId?:string, expectedQuestionIds?:string[]}} options
 *   httpPostJson(url, body) → API JSON（Node 測試注入；Apps Script 用 UrlFetchApp）
 * @returns {OcrResult}
 */
PaperMathOcrAdapter.recognizeWithGemini = function (imageRef, options) {
  options = options || {};
  var location = (imageRef && (imageRef.url || imageRef.fileId)) || '';
  var hints = PaperMathOcrAdapter.parseFileNameHints(imageRef && imageRef.fileName);
  var props = options.props || (PaperMathPropertiesAdapter && PaperMathPropertiesAdapter.createMemory({}));
  var cfg = PaperMathPropertiesAdapter.resolveConfig(props, options.example || {});

  if (!cfg.allowExternalAi) {
    var stub = PaperMathOcrAdapter.recognizeStub(imageRef);
    stub.status = 'external_ai_disabled';
    stub.note = 'PAPER_MATH_ALLOW_EXTERNAL_AI 未啟用；不送圖像出校、不呼叫 Gemini。' + stub.note;
    stub.studentCodeHint = hints.studentCodeHint;
    stub.sourceFileId = imageRef && imageRef.fileId;
    stub.sourceFileName = imageRef && imageRef.fileName;
    return stub;
  }
  if (!cfg.hasApiKey) {
    return {
      imageLocation: location,
      recognizedText: null,
      needsReview: true,
      status: 'missing_api_key',
      note: '已允許外部 AI，但 Script Properties 未設定 PAPER_MATH_API_KEY。',
      answers: [],
      studentCodeHint: hints.studentCodeHint,
      sourceFileId: imageRef && imageRef.fileId,
      sourceFileName: imageRef && imageRef.fileName
    };
  }
  if (!imageRef || !imageRef.base64) {
    return {
      imageLocation: location,
      recognizedText: null,
      needsReview: true,
      status: 'missing_image_bytes',
      note: '缺少圖像 base64；無法呼叫 Gemini。',
      answers: [],
      studentCodeHint: hints.studentCodeHint,
      sourceFileId: imageRef && imageRef.fileId,
      sourceFileName: imageRef && imageRef.fileName
    };
  }
  if (typeof options.httpPostJson !== 'function') {
    return {
      imageLocation: location,
      recognizedText: null,
      needsReview: true,
      status: 'missing_http_transport',
      note: '未提供 httpPostJson 傳輸層（Apps Script 應注入 UrlFetchApp 包裝）。',
      answers: [],
      studentCodeHint: hints.studentCodeHint,
      sourceFileId: imageRef && imageRef.fileId,
      sourceFileName: imageRef && imageRef.fileName
    };
  }

  var apiKey = props.get(PaperMathPropertiesAdapter.KEYS.API_KEY);
  var model = options.modelName || cfg.modelName || PaperMathGeminiClient.DEFAULT_MODEL;
  var body = PaperMathGeminiClient.buildRequestBody(
    { mimeType: imageRef.mimeType || 'image/jpeg', base64: imageRef.base64 },
    {
      homeworkId: options.homeworkId || hints.homeworkIdHint,
      expectedQuestionIds: options.expectedQuestionIds,
      studentCodeHint: hints.studentCodeHint
    }
  );
  var url = PaperMathGeminiClient.buildEndpoint(model, apiKey);
  var apiResponse;
  try {
    apiResponse = options.httpPostJson(url, body);
  } catch (e) {
    return {
      imageLocation: location,
      recognizedText: null,
      needsReview: true,
      status: 'http_error',
      note: '呼叫 Gemini 失敗：' + (e && e.message ? e.message : String(e)) + '（圖像可能已送出校外，請查 Gemini／網路日誌。）',
      answers: [],
      studentCodeHint: hints.studentCodeHint,
      sourceFileId: imageRef && imageRef.fileId,
      sourceFileName: imageRef && imageRef.fileName
    };
  }
  var normalized = PaperMathGeminiClient.parseGenerateContentResponse(apiResponse);
  return PaperMathOcrAdapter.fromParsedAnswers(location, normalized, {
    studentCodeHint: hints.studentCodeHint,
    sourceFileId: imageRef.fileId,
    sourceFileName: imageRef.fileName
  });
};

/**
 * 統一入口：依設定決定 stub 或 Gemini
 */
PaperMathOcrAdapter.recognize = function (imageRef, options) {
  options = options || {};
  var props = options.props || PaperMathPropertiesAdapter.createMemory({});
  var cfg = PaperMathPropertiesAdapter.resolveConfig(props, options.example || {});
  if (cfg.allowExternalAi) {
    return PaperMathOcrAdapter.recognizeWithGemini(imageRef, options);
  }
  return PaperMathOcrAdapter.recognizeStub(imageRef);
};

PaperMathOcrAdapter.contract = {
  input: 'imageRef: { fileId?, url?, mimeType?, base64?, fileName? }',
  output: ['imageLocation', 'recognizedText', 'needsReview', 'status', 'note', 'answers', 'studentCodeHint'],
  forbidden: ['捏造信心分數', '在 allowExternalAi=false 時送圖出校'],
  privacy: 'allowExternalAi=true 時，功課圖像會送往 Google Gemini（校外）'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathOcrAdapter;
}
