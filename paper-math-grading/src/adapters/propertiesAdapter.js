/**
 * 設定／秘密：ID、模型名不寫死；API key 只存 Script Properties。
 */

var PaperMathPropertiesAdapter = (typeof PaperMathPropertiesAdapter !== 'undefined') ? PaperMathPropertiesAdapter : {};

PaperMathPropertiesAdapter.KEYS = {
  SPREADSHEET_ID: 'PAPER_MATH_SPREADSHEET_ID',
  DRIVE_FOLDER_ID: 'PAPER_MATH_DRIVE_FOLDER_ID',
  INBOX_FOLDER_ID: 'PAPER_MATH_INBOX_FOLDER_ID',
  OUTBOX_FOLDER_ID: 'PAPER_MATH_OUTBOX_FOLDER_ID',
  MODEL_NAME: 'PAPER_MATH_MODEL_NAME',
  API_KEY: 'PAPER_MATH_API_KEY', // 只放 Script Properties，永不寫入原始碼
  RETENTION_DAYS: 'PAPER_MATH_RETENTION_DAYS',
  ALLOW_EXTERNAL_AI: 'PAPER_MATH_ALLOW_EXTERNAL_AI',
  DEFAULT_HOMEWORK_ID: 'PAPER_MATH_DEFAULT_HOMEWORK_ID'
};

/**
 * 記憶體／測試用
 */
PaperMathPropertiesAdapter.createMemory = function (initial) {
  var data = Object.assign({}, initial || {});
  return {
    get: function (key) { return data[key] != null ? String(data[key]) : null; },
    set: function (key, value) { data[key] = value; },
    getAllPublic: function () {
      var out = {};
      Object.keys(data).forEach(function (k) {
        if (k === PaperMathPropertiesAdapter.KEYS.API_KEY) {
          out[k] = data[k] ? '***已設定***' : '（未設定）';
        } else {
          out[k] = data[k];
        }
      });
      return out;
    }
  };
};

/**
 * 載入設定：缺值時用 settings.example 的非秘密預設說明，不寫死生產 ID。
 */
PaperMathPropertiesAdapter.resolveConfig = function (props, example) {
  example = example || {};
  var K = PaperMathPropertiesAdapter.KEYS;
  return {
    spreadsheetId: props.get(K.SPREADSHEET_ID) || example.spreadsheetId || null,
    driveFolderId: props.get(K.DRIVE_FOLDER_ID) || example.driveFolderId || null,
    inboxFolderId: props.get(K.INBOX_FOLDER_ID) || example.inboxFolderId || null,
    outboxFolderId: props.get(K.OUTBOX_FOLDER_ID) || example.outboxFolderId || null,
    modelName: props.get(K.MODEL_NAME) || example.modelName || null,
    hasApiKey: !!(props.get(K.API_KEY)),
    retentionDays: Number(props.get(K.RETENTION_DAYS) || example.retentionDays || 180),
    allowExternalAi: String(props.get(K.ALLOW_EXTERNAL_AI) || 'false') === 'true',
    defaultHomeworkId: props.get(K.DEFAULT_HOMEWORK_ID) || example.defaultHomeworkId || null,
    note: 'API key 永不寫入原始碼或試算表。allowExternalAi=true 時圖像會送校外（Gemini）。'
  };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathPropertiesAdapter;
}
