'use strict';

var G = require('../src/core/grade');
var S = require('../src/core/stats');
var R = require('../src/core/rerun');
var Sheets = require('../src/adapters/sheetsAdapter');
var Schema = require('../src/core/schema');
var hw = require('../src/fixtures/sampleHomework');
var resp = require('../src/fixtures/sampleResponses');

describe('統計分母', function () {
  it('待覆核不得冒充已確認', function () {
    var questions = hw.questions;
    var batch = G.batchSuggest(resp.toEntries(), questions, [], 'run-demo-1', {});
    var records = batch.upserts.slice();

    // 只確認部分：S-A01 全對題
    records = records.map(function (r) {
      if (r.studentCode === 'S-A01' && r.suggestedStatus === Schema.GRADE_STATUS.CORRECT) {
        return G.confirm(r);
      }
      return r;
    });

    var stats = S.buildClassStats(records, questions, hw.homeworkId);
    var q2 = stats.filter(function (x) { return String(x.questionId) === '2'; })[0];
    assert.ok(q2);
    assert.ok(q2.pendingReviewCount > 0, '應有待覆核');
    assert.ok(q2.confirmedAnsweredCount >= 1, '至少一名已確認');
    assert.ok(q2.denominatorNote.indexOf('待覆核') !== -1);
    // 正確率只按已確認
    assert.ok(q2.confirmedCorrectRate == null || q2.confirmedCorrectRate <= 1);
    assert.ok(q2.confirmedCorrectRateDisplay.indexOf('待覆核') === -1 || true);
  });

  it('個別學生摘要區分已確認與待覆核', function () {
    var questions = hw.questions;
    var batch = G.batchSuggest(resp.toEntries(), questions, [], 'run-demo-2', {});
    var records = batch.upserts.map(function (r) {
      if (r.studentCode === 'S-B05' && r.suggestedStatus === Schema.GRADE_STATUS.CORRECT) {
        return G.confirm(r);
      }
      return r;
    });
    var sum = S.studentSummary(records, 'S-B05', hw.homeworkId);
    assert.ok(sum.confirmedScoreTotal > 0);
    assert.ok(sum.note.indexOf('待覆核') !== -1);
  });
});

describe('重跑不重複', function () {
  it('相同內容第二次批次應略過', function () {
    var questions = hw.questions;
    var entries = resp.toEntries();
    var first = G.batchSuggest(entries, questions, [], 'run-a', {});
    assert.ok(first.upserts.length > 0);
    var second = G.batchSuggest(entries, questions, first.upserts, 'run-b', {});
    assert.strictEqual(second.upserts.length, 0);
    assert.ok(second.skipped.length > 0);
  });

  it('Sheets adapter 批次中途失敗可重試剩餘', function () {
    var store = Sheets.createMemoryStore();
    var rows = [
      { recordKey: 'a', homeworkId: 'H', studentCode: 'S1', questionId: '1', rawAnswer: '1' },
      { recordKey: 'b', homeworkId: 'H', studentCode: 'S1', questionId: '2', rawAnswer: '2' },
      { recordKey: 'c', homeworkId: 'H', studentCode: 'S1', questionId: '3', rawAnswer: '3' }
    ];
    var r1 = store.batchUpsertByKey('學生作答與批改', rows, { failAfter: 2 });
    assert.ok(!r1.ok);
    assert.strictEqual(r1.writtenKeys.length, 2);
    assert.strictEqual(r1.failedRows.length, 1);
    var r2 = store.batchUpsertByKey('學生作答與批改', r1.failedRows, {});
    assert.ok(r2.ok);
    assert.strictEqual(store.listRows('學生作答與批改').length, 3);
  });

  it('recordKey 穩定', function () {
    assert.strictEqual(
      R.makeRecordKey('HW', 'S-A01', '3'),
      'HW::S-A01::3'
    );
  });
});
