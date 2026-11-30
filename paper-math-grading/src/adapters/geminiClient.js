/**
 * Gemini 多模態請求組裝與回覆解析（純 JS；不含 API key）。
 * 不捏造信心分數；無法可靠解析則標 needsReview。
 */

var PaperMathGeminiClient = (typeof PaperMathGeminiClient !== 'undefined') ? PaperMathGeminiClient : {};

PaperMathGeminiClient.DEFAULT_MODEL = 'gemini-2.0-flash';

PaperMathGeminiClient.SYSTEM_PROMPT =
  '你是香港小學數學功課作答辨識助手。只從圖像辨識「題號」與「學生答案文字」。' +
  '支援題型：選擇題（A/B/C/D）、數學數值短答（整數／小數／分數／帶單位）。' +
  '不要評分、不要解釋概念、不要輸出信心分數或 confidence。' +
  '若看不清、是步驟／方程式／代數／單位換算不確定，該題 needsReview=true 且 rawAnswer 可為空。' +
  '只回傳 JSON（不要 markdown 圍欄），格式：' +
  '{"studentCodeHint":"可選","answers":[{"questionId":"1","rawAnswer":"B","needsReview":false,"note":""}]}';

/**
 * 組裝 generateContent 請求體（inline base64 圖像）
 * @param {{mimeType:string, base64:string}} image
 * @param {{homeworkId?:string, expectedQuestionIds?:string[], studentCodeHint?:string}} [meta]
 */
PaperMathGeminiClient.buildRequestBody = function (image, meta) {
  meta = meta || {};
  var userBits = [];
  if (meta.homeworkId) userBits.push('功課ID：' + meta.homeworkId);
  if (meta.studentCodeHint) userBits.push('檔名提示學生代碼：' + meta.studentCodeHint);
  if (meta.expectedQuestionIds && meta.expectedQuestionIds.length) {
    userBits.push('預期題號：' + meta.expectedQuestionIds.join(','));
  }
  userBits.push('請辨識圖像中每題作答。');
  return {
    contents: [{
      role: 'user',
      parts: [
        { text: PaperMathGeminiClient.SYSTEM_PROMPT + '\n' + userBits.join('\n') },
        {
          inline_data: {
            mime_type: image.mimeType || 'image/jpeg',
            data: image.base64
          }
        }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };
};

/**
 * API URL（key 由呼叫端以 query 附加，勿寫入原始碼常數以外的秘密）
 */
PaperMathGeminiClient.buildEndpoint = function (modelName, apiKey) {
  var model = modelName || PaperMathGeminiClient.DEFAULT_MODEL;
  return 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey || '');
};

/**
 * 從模型原始文字抽出 JSON 物件
 * @param {string} text
 * @returns {object|null}
 */
PaperMathGeminiClient.extractJson = function (text) {
  if (text == null) return null;
  var s = String(text).trim();
  if (!s) return null;
  // 去掉偶發 markdown 圍欄
  var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch (e1) {
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch (e2) {
        return null;
      }
    }
    return null;
  }
};

/**
 * 正規化 answers 陣列；刻意丟棄 confidence／信心 欄位
 * @param {object} parsed
 * @returns {{studentCodeHint:string|null, answers:object[], parseOk:boolean, note:string}}
 */
PaperMathGeminiClient.normalizeParsedAnswers = function (parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return {
      studentCodeHint: null,
      answers: [],
      parseOk: false,
      note: '無法解析 Gemini 回傳 JSON；需教師覆核。'
    };
  }
  var rawList = parsed.answers || parsed.questions || parsed.items;
  if (!Array.isArray(rawList)) {
    return {
      studentCodeHint: parsed.studentCodeHint || parsed.studentCode || null,
      answers: [],
      parseOk: false,
      note: '回傳缺少 answers 陣列；需教師覆核。'
    };
  }
  var answers = [];
  for (var i = 0; i < rawList.length; i++) {
    var a = rawList[i] || {};
    var qid = a.questionId != null ? String(a.questionId) : (a.題號 != null ? String(a.題號) : '');
    var raw = a.rawAnswer != null ? a.rawAnswer : (a.answer != null ? a.answer : (a.作答 != null ? a.作答 : ''));
    var needs = a.needsReview === true || a.需覆核 === true || a.unreadable === true;
    if (!qid) {
      needs = true;
    }
    // 明確丟棄任何信心相關欄位，不轉發
    answers.push({
      questionId: qid || ('未知' + (i + 1)),
      rawAnswer: raw == null ? '' : String(raw),
      needsReview: !!needs,
      note: a.note || a.說明 || ''
    });
  }
  return {
    studentCodeHint: parsed.studentCodeHint || parsed.studentCode || null,
    answers: answers,
    parseOk: true,
    note: answers.length ? '已解析辨識結果（不含信心分數）。' : 'answers 為空；需教師覆核。'
  };
};

/**
 * 解析 generateContent HTTP 回覆
 * @param {object} apiResponse
 */
PaperMathGeminiClient.parseGenerateContentResponse = function (apiResponse) {
  if (!apiResponse || typeof apiResponse !== 'object') {
    return PaperMathGeminiClient.normalizeParsedAnswers(null);
  }
  if (apiResponse.error) {
    return {
      studentCodeHint: null,
      answers: [],
      parseOk: false,
      note: 'Gemini API 錯誤：' + (apiResponse.error.message || JSON.stringify(apiResponse.error))
    };
  }
  var text = '';
  try {
    var parts = apiResponse.candidates[0].content.parts;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].text) text += parts[i].text;
    }
  } catch (e) {
    return {
      studentCodeHint: null,
      answers: [],
      parseOk: false,
      note: 'Gemini 回覆缺少可讀文字；需教師覆核。'
    };
  }
  var parsed = PaperMathGeminiClient.extractJson(text);
  return PaperMathGeminiClient.normalizeParsedAnswers(parsed);
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathGeminiClient;
}
