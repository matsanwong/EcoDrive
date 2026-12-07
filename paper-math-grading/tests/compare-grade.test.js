'use strict';

var C = require('../src/core/compare');
var G = require('../src/core/grade');
var Schema = require('../src/core/schema');

var baseQ = {
  homeworkId: 'HW1',
  questionId: '2',
  questionType: '數學數值短答',
  standardAnswer: '1/2',
  fullMark: 1,
  allowEquivalentFractions: true,
  requireSimplestForm: false,
  learningFocus: '等值分數'
};

describe('確定性比對', function () {
  it('等值分數可接受', function () {
    var r = C.compare('2/4', baseQ);
    assert.strictEqual(r.status, Schema.GRADE_STATUS.CORRECT);
  });

  it('最簡分數要求：等值但未最簡 → 錯', function () {
    var q = Object.assign({}, baseQ, { requireSimplestForm: true, learningFocus: '最簡分數' });
    var r = C.compare('2/4', q);
    assert.strictEqual(r.status, Schema.GRADE_STATUS.INCORRECT);
    assert.ok(r.equivalentButNotSimplest);
  });

  it('小數精度容許誤差', function () {
    var q = {
      questionType: '數學數值短答',
      standardAnswer: '3.14',
      fullMark: 1,
      decimalTolerance: '0.01'
    };
    assert.strictEqual(C.compare('3.141', q).status, Schema.GRADE_STATUS.CORRECT);
    assert.strictEqual(C.compare('3.00', q).status, Schema.GRADE_STATUS.INCORRECT);
  });

  it('負數', function () {
    var q = { questionType: '數學數值短答', standardAnswer: '-3', fullMark: 1 };
    assert.strictEqual(C.compare('-3', q).status, Schema.GRADE_STATUS.CORRECT);
    assert.strictEqual(C.compare('3', q).status, Schema.GRADE_STATUS.INCORRECT);
  });

  it('單位要求', function () {
    var q = {
      questionType: '數學數值短答',
      standardAnswer: '12',
      fullMark: 1,
      requireUnit: true,
      unit: 'cm'
    };
    assert.strictEqual(C.compare('12cm', q).status, Schema.GRADE_STATUS.CORRECT);
    assert.strictEqual(C.compare('12', q).status, Schema.GRADE_STATUS.INCORRECT);
    assert.strictEqual(C.compare('12mm', q).status, Schema.GRADE_STATUS.NEEDS_REVIEW);
  });

  it('空白／未作答', function () {
    assert.strictEqual(C.compare('', baseQ).status, Schema.GRADE_STATUS.UNANSWERED);
    assert.strictEqual(C.compare('未作答', baseQ).status, Schema.GRADE_STATUS.UNANSWERED);
  });

  it('不支援輸入 → 需教師覆核，不猜分', function () {
    var r = C.compare('x+1=10', baseQ);
    assert.strictEqual(r.status, Schema.GRADE_STATUS.NEEDS_REVIEW);
    assert.strictEqual(r.scoreSuggested, null);
  });

  it('選擇題', function () {
    var q = { questionType: '選擇題', standardAnswer: 'B', fullMark: 1 };
    assert.strictEqual(C.compare('b', q).status, Schema.GRADE_STATUS.CORRECT);
    assert.strictEqual(C.compare('A', q).status, Schema.GRADE_STATUS.INCORRECT);
  });
});

describe('教師覆寫與重新覆核', function () {
  it('覆寫須寫原因；確認後改動須重新覆核', function () {
    var entry = { homeworkId: 'HW1', studentCode: 'S-A01', questionId: '2', rawAnswer: '1/3' };
    var g = G.suggestGrade(entry, baseQ, 'run-1');
    assert.strictEqual(g.suggestedStatus, Schema.GRADE_STATUS.INCORRECT);
    assert.throws(function () { G.overrideScore(g, 1, ''); });
    var ov = G.overrideScore(g, 1, '步驟正確，只是約簡筆誤');
    assert.strictEqual(ov.overrideScore, 1);
    var conf = G.confirm(ov);
    assert.strictEqual(conf.reviewStatus, Schema.REVIEW_STATUS.CONFIRMED);
    assert.strictEqual(conf.confirmedScore, 1);
    var again = G.invalidateAfterChange(conf, { rawAnswer: '1/4', suggestedStatus: Schema.GRADE_STATUS.INCORRECT });
    assert.strictEqual(again.reviewStatus, Schema.REVIEW_STATUS.RE_REVIEW);
    assert.strictEqual(again.confirmedScore, null);
  });

  it('教師直接記對／錯／未作答', function () {
    var g = G.suggestGrade({ homeworkId: 'HW1', studentCode: 'S', questionId: '1', rawAnswer: 'A' }, {
      questionType: '選擇題', standardAnswer: 'B', fullMark: 1, questionId: '1'
    }, 'r');
    var m = G.teacherMark(g, 'correct', { fullMark: 1 });
    assert.strictEqual(m.suggestedStatus, Schema.GRADE_STATUS.CORRECT);
    assert.strictEqual(m.reviewStatus, Schema.REVIEW_STATUS.PENDING);
  });

  it('尚未輸入與無法判讀分開', function () {
    var a = G.suggestGrade({ homeworkId: 'HW1', studentCode: 'S', questionId: '8', notEntered: true }, baseQ, 'r');
    var b = G.suggestGrade({ homeworkId: 'HW1', studentCode: 'S', questionId: '8', unreadable: true, rawAnswer: '模糊' }, baseQ, 'r');
    assert.strictEqual(a.suggestedStatus, Schema.GRADE_STATUS.NOT_ENTERED);
    assert.strictEqual(b.suggestedStatus, Schema.GRADE_STATUS.UNREADABLE);
  });
});
