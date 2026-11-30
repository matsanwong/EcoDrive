/**
 * 合成 Gemini 回覆（測試用；不含信心分數）
 * 對應 sampleHomework HW-P4-FRACTION-001、學生 S-A01（全對卷）
 */

var sampleGeminiOcr = {
  homeworkId: 'HW-P4-FRACTION-001',
  studentCode: 'S-A01',
  fileName: 'HW-P4-FRACTION-001__S-A01.jpg',
  /** 模擬 generateContent 成功回覆 */
  apiResponse: {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            studentCodeHint: 'S-A01',
            answers: [
              { questionId: '1', rawAnswer: 'B', needsReview: false },
              { questionId: '2', rawAnswer: '1/2', needsReview: false },
              { questionId: '3', rawAnswer: '1/2', needsReview: false },
              { questionId: '4', rawAnswer: '3.14', needsReview: false },
              { questionId: '5', rawAnswer: '-3', needsReview: false },
              { questionId: '6', rawAnswer: '12cm', needsReview: false },
              { questionId: '7', rawAnswer: '5', needsReview: false },
              { questionId: '8', rawAnswer: '9', needsReview: false }
            ]
          })
        }]
      }
    }]
  },
  /** 含需覆核題（步驟／無法判讀） */
  apiResponseNeedsReview: {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            studentCodeHint: 'S-B03',
            answers: [
              { questionId: '1', rawAnswer: 'B', needsReview: false },
              { questionId: '8', rawAnswer: '', needsReview: true, note: '步驟文字無法確定最終答案' }
            ]
          })
        }]
      }
    }]
  },
  /** 假信心分數應被丟棄 */
  apiResponseWithForbiddenConfidence: {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            answers: [
              { questionId: '1', rawAnswer: 'B', needsReview: false, confidence: 0.99, 信心: 0.99 }
            ]
          })
        }]
      }
    }]
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = sampleGeminiOcr;
}
