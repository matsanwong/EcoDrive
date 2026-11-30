/**
 * 合成學生作答：10 名 × 8 題（正確／錯誤／漏答／待覆核）
 * 只用合成代碼，不用真名。
 */

var sampleResponses = {
  homeworkId: 'HW-P4-FRACTION-001',
  students: [
    'S-A01', 'S-A02', 'S-A03', 'S-A04', 'S-A05',
    'S-B01', 'S-B02', 'S-B03', 'S-B04', 'S-B05'
  ],
  /**
   * answers[studentCode][questionId] = raw | { rawAnswer, unanswered?, notEntered?, unreadable? }
   */
  answers: {
    'S-A01': {
      '1': 'B',
      '2': '1/2',
      '3': '1/2',
      '4': '3.14',
      '5': '-3',
      '6': '12cm',
      '7': '5',
      '8': '9'
    },
    'S-A02': {
      '1': 'B',
      '2': '2/4',
      '3': '2/4',
      '4': '3.141',
      '5': '-3',
      '6': '12',
      '7': '5',
      '8': '8'
    },
    'S-A03': {
      '1': 'A',
      '2': '1/3',
      '3': '1/2',
      '4': '3.00',
      '5': '3',
      '6': '12cm',
      '7': { unanswered: true, rawAnswer: '' },
      '8': '9'
    },
    'S-A04': {
      '1': 'B',
      '2': '1/2',
      '3': '3/6',
      '4': '3.14',
      '5': '-3',
      '6': '12mm',
      '7': '5',
      '8': 'x+1=10'
    },
    'S-A05': {
      '1': 'C',
      '2': '1/2',
      '3': '1/2',
      '4': '3.14',
      '5': '-3',
      '6': '12cm',
      '7': '4',
      '8': { notEntered: true }
    },
    'S-B01': {
      '1': 'B',
      '2': '4/8',
      '3': '1/2',
      '4': '3.15',
      '5': '-3',
      '6': '12cm',
      '7': '5',
      '8': '9'
    },
    'S-B02': {
      '1': 'B',
      '2': '1/2',
      '3': '1/2',
      '4': '3.14',
      '5': '-2',
      '6': '12cm',
      '7': '5',
      '8': { unreadable: true, rawAnswer: '（墨水模糊）' }
    },
    'S-B03': {
      '1': 'B',
      '2': '1/2',
      '3': '1/2',
      '4': '3.14',
      '5': '-3',
      '6': '0.12m',
      '7': '5',
      '8': '步驟：3+6=9'
    },
    'S-B04': {
      '1': 'D',
      '2': '',
      '3': '2/4',
      '4': '3.14',
      '5': '-3',
      '6': '12cm',
      '7': '6',
      '8': '9'
    },
    'S-B05': {
      '1': 'B',
      '2': '1/2',
      '3': '1/2',
      '4': '3.14',
      '5': '-3',
      '6': '12cm',
      '7': '5',
      '8': '9'
    }
  }
};

/**
 * 展開為 batchSuggest 用的 entry 列表
 */
sampleResponses.toEntries = function () {
  var entries = [];
  var hw = sampleResponses.homeworkId;
  sampleResponses.students.forEach(function (code) {
    var row = sampleResponses.answers[code];
    Object.keys(row).forEach(function (qid) {
      var cell = row[qid];
      if (cell != null && typeof cell === 'object') {
        entries.push(Object.assign({
          homeworkId: hw,
          studentCode: code,
          questionId: qid
        }, cell));
      } else {
        entries.push({
          homeworkId: hw,
          studentCode: code,
          questionId: qid,
          rawAnswer: cell
        });
      }
    });
  });
  return entries;
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = sampleResponses;
}
