'use strict';

var G = require('../src/core/grade');
var S = require('../src/core/stats');
var Ocr = require('../src/adapters/ocrAdapter');
var Props = require('../src/adapters/propertiesAdapter');
var Import = require('../src/core/importInterface');
var Logger = require('../src/adapters/loggerAdapter');
var hw = require('../src/fixtures/sampleHomework');
var resp = require('../src/fixtures/sampleResponses');
var Schema = require('../src/core/schema');

describe('合成示例整合（10×8）', function () {
  it('可批次判分並產出統計', function () {
    var entries = resp.toEntries();
    assert.strictEqual(entries.length, 80);
    var batch = G.batchSuggest(entries, hw.questions, [], 'integration-1', {});
    assert.ok(batch.upserts.length === 80);

    var needsReview = batch.upserts.filter(function (r) {
      return r.suggestedStatus === Schema.GRADE_STATUS.NEEDS_REVIEW;
    });
    assert.ok(needsReview.length >= 1, '應有待覆核（不支援輸入）');

    var unanswered = batch.upserts.filter(function (r) {
      return r.suggestedStatus === Schema.GRADE_STATUS.UNANSWERED;
    });
    assert.ok(unanswered.length >= 1);

    var confirmed = batch.upserts.map(function (r) {
      if (r.suggestedStatus === Schema.GRADE_STATUS.NEEDS_REVIEW ||
          r.suggestedStatus === Schema.GRADE_STATUS.NOT_ENTERED ||
          r.suggestedStatus === Schema.GRADE_STATUS.UNREADABLE) {
        return r;
      }
      return G.confirm(r);
    });

    var stats = S.buildClassStats(confirmed, hw.questions, hw.homeworkId);
    assert.strictEqual(stats.length, 8);
    stats.forEach(function (row) {
      assert.ok(row.denominatorNote.indexOf('已確認作答人數') !== -1);
    });
  });
});

describe('OCR stub 與設定／私隱', function () {
  it('OCR stub 不捏造信心分數', function () {
    var r = Ocr.recognizeStub({ fileId: 'abc123' });
    assert.strictEqual(r.recognizedText, null);
    assert.ok(r.needsReview);
    assert.ok(!('confidence' in r));
    assert.ok(!('信心' in r));
  });

  it('API key 不出現在公開設定', function () {
    var mem = Props.createMemory({
      PAPER_MATH_API_KEY: 'secret-should-not-leak',
      PAPER_MATH_SPREADSHEET_ID: 'sheet-demo'
    });
    var pub = mem.getAllPublic();
    assert.strictEqual(pub.PAPER_MATH_API_KEY, '***已設定***');
    var cfg = Props.resolveConfig(mem, { modelName: 'unused-phase1' });
    assert.ok(cfg.hasApiKey);
    assert.ok(!cfg.allowExternalAi);
  });

  it('日誌省略完整作答', function () {
    var log = Logger.createMemoryLogger();
    log.info('grade', { rawAnswer: '1/2', studentCode: 'S-A01', recordKey: 'k' });
    assert.strictEqual(log.lines()[0].meta.rawAnswer, '（已省略）');
  });

  it('備課匯入介面只預留', function () {
    var r = Import.fromLessonPlanDoc('doc-x');
    assert.ok(!r.ok);
    assert.ok(r.error.indexOf('尚未支援') !== -1);
  });
});
