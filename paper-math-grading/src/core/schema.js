/**
 * 紙本數學批改 — 資料結構常數與驗證（純 JS）
 * 香港繁體用語；不依賴 Apps Script 全域物件。
 */

var PaperMathSchema = (typeof PaperMathSchema !== 'undefined') ? PaperMathSchema : {};

PaperMathSchema.QUESTION_TYPES = {
  MC: '選擇題',
  NUMERIC: '數學數值短答'
};

PaperMathSchema.ANSWER_INPUT_STATUS = {
  NOT_ENTERED: '尚未輸入',
  UNANSWERED: '未作答',
  ENTERED: '已輸入',
  UNREADABLE: '無法判讀'
};

PaperMathSchema.GRADE_STATUS = {
  CORRECT: '正確',
  INCORRECT: '錯誤',
  UNANSWERED: '未作答',
  NOT_ENTERED: '尚未輸入',
  NEEDS_REVIEW: '需教師覆核',
  UNREADABLE: '無法判讀'
};

PaperMathSchema.REVIEW_STATUS = {
  PENDING: '待覆核',
  CONFIRMED: '已確認',
  RE_REVIEW: '須重新覆核'
};

PaperMathSchema.ERROR_TYPES = [
  '計算錯誤',
  '概念錯誤',
  '單位錯誤',
  '格式錯誤',
  '漏答',
  '其他'
];

PaperMathSchema.SHEET_NAMES = {
  HOMEWORK: '功課答案表',
  RESPONSES: '學生作答與批改',
  CLASS_STATS: '全班統計',
  SETTINGS: '系統設定',
  RUN_LOG: '執行日誌'
};

PaperMathSchema.HOMEWORK_HEADERS = [
  '功課ID',
  '年級',
  '課題',
  '題號',
  '題型',
  '標準答案',
  '可接受答案',
  '滿分',
  '學習重點',
  '允許等值分數',
  '要求最簡分數',
  '要求單位',
  '單位',
  '小數容許誤差'
];

PaperMathSchema.RESPONSE_HEADERS = [
  '記錄鍵',
  '功課ID',
  '合成學生代碼',
  '題號',
  '輸入狀態',
  '原始輸入',
  '正規化結果',
  '建議結果',
  '建議分數',
  '教師覆核狀態',
  '錯誤類型',
  '覆寫分數',
  '覆寫原因',
  '已確認得分',
  '評語草稿',
  '批次執行ID',
  '更新時間',
  '原圖連結',
  '辨識文字',
  'OCR需覆核',
  '來源檔案ID',
  '來源檔名'
];

/** Drive 進出夾顯示名稱（於交付根資料夾下建立） */
PaperMathSchema.DRIVE_FOLDER_LABELS = {
  INBOX: '待批改',
  OUTBOX: '已批改'
};

PaperMathSchema.STATS_HEADERS = [
  '功課ID',
  '題號',
  '學習重點',
  '已確認作答人數',
  '已確認正確人數',
  '已確認正確率',
  '待覆核人數',
  '未作答人數',
  '尚未輸入人數',
  '常見錯誤',
  '重教建議',
  '統計說明',
  '更新時間'
];

/**
 * @param {object} q
 * @returns {string[]}
 */
PaperMathSchema.validateHomeworkQuestion = function (q) {
  var errors = [];
  if (!q || typeof q !== 'object') return ['題目物件無效'];
  if (!q.homeworkId) errors.push('缺少功課ID');
  if (!q.questionId) errors.push('缺少題號');
  if (!q.questionType) errors.push('缺少題型');
  if (q.fullMark == null || Number(q.fullMark) < 0) errors.push('滿分無效');
  return errors;
};

/**
 * 預留：日後由備課系統工作紙／教師答案匯入的介面契約。
 * 不假設現有備課輸出已結構化。
 */
PaperMathSchema.ImportSourceKinds = {
  MANUAL: '手動輸入',
  LESSON_PLAN_DOC: '備課工作紙文件（日後）',
  TEACHER_ANSWER_SHEET: '教師答案表（日後）'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaperMathSchema;
}
