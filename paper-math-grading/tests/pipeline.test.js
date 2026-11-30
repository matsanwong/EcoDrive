'use strict';

var Pipeline = require('../src/core/pipeline');
var Drive = require('../src/adapters/driveAdapter');
var Props = require('../src/adapters/propertiesAdapter');
var Schema = require('../src/core/schema');
var hw = require('../src/fixtures/sampleHomework');
var sample = require('../src/fixtures/sampleGeminiOcr');

describe('完整管線（合成 Gemini → 判分 → 移檔）', function () {
  it('處理待批改一檔並移至已批改', function () {
    var inbox = 'inbox-1';
    var outbox = 'outbox-1';
    var drive = Drive.createMemoryDrive({
      inboxId: inbox,
      outboxId: outbox,
      files: [{
        id: 'img-1',
        name: sample.fileName,
        mimeType: 'image/jpeg',
        parentId: inbox,
        base64: 'ZmFrZQ==',
        url: 'https://drive.google.com/file/d/img-1/view'
      }]
    });
    var props = Props.createMemory({
      PAPER_MATH_ALLOW_EXTERNAL_AI: 'true',
      PAPER_MATH_API_KEY: 'test-key'
    });
    var batch = Pipeline.processInbox({
      drive: drive,
      inboxId: inbox,
      outboxId: outbox,
      questions: hw.questions,
      homeworkId: hw.homeworkId,
      props: props,
      httpPostJson: function () { return sample.apiResponse; },
      runId: 'test-pipeline-1',
      moveOnSuccess: true
    });
    assert.strictEqual(batch.processed, 1);
    assert.strictEqual(batch.moved, 1);
    assert.strictEqual(batch.upserts.length, 8);
    assert.strictEqual(drive.listFiles(inbox).length, 0);
    assert.strictEqual(drive.listFiles(outbox).length, 1);
    var row = batch.upserts[0];
    assert.strictEqual(row.studentCode, 'S-A01');
    assert.strictEqual(row.suggestedStatus, Schema.GRADE_STATUS.CORRECT);
    assert.ok(row.imageUrl.indexOf('img-1') >= 0);
    assert.ok(row.recognizedText);
    assert.strictEqual(batch.sheetRows[0].length, Schema.RESPONSE_HEADERS.length);
  });

  it('外部 AI 關閉時仍可跑管線（stub OCR → 需覆核／尚未輸入）', function () {
    var inbox = 'inbox-2';
    var outbox = 'outbox-2';
    var drive = Drive.createMemoryDrive({
      inboxId: inbox,
      outboxId: outbox,
      files: [{
        id: 'img-2',
        name: 'HW-P4-FRACTION-001__S-B05.jpg',
        mimeType: 'image/png',
        parentId: inbox,
        base64: 'abc',
        url: 'https://drive.google.com/file/d/img-2/view'
      }]
    });
    var props = Props.createMemory({ PAPER_MATH_ALLOW_EXTERNAL_AI: 'false' });
    var called = 0;
    var batch = Pipeline.processInbox({
      drive: drive,
      inboxId: inbox,
      outboxId: outbox,
      questions: hw.questions,
      homeworkId: hw.homeworkId,
      props: props,
      httpPostJson: function () { called += 1; return sample.apiResponse; },
      runId: 'test-pipeline-stub'
    });
    assert.strictEqual(called, 0);
    assert.strictEqual(batch.processed, 1);
    assert.ok(batch.upserts.length === 8);
    batch.upserts.forEach(function (r) {
      assert.ok(
        r.suggestedStatus === Schema.GRADE_STATUS.NOT_ENTERED ||
        r.suggestedStatus === Schema.GRADE_STATUS.UNREADABLE ||
        r.ocrNeedsReview === true ||
        r.reviewStatus === Schema.REVIEW_STATUS.PENDING
      );
    });
  });

  it('需覆核合成回覆會標 OCR／判分覆核', function () {
    var ocr = require('../src/adapters/ocrAdapter').fromParsedAnswers(
      'url',
      require('../src/adapters/geminiClient').parseGenerateContentResponse(sample.apiResponseNeedsReview),
      { sourceFileId: 'x', sourceFileName: 'HW-P4-FRACTION-001__S-B03.jpg' }
    );
    assert.ok(ocr.needsReview);
    var entries = Pipeline.ocrToEntries(ocr, hw.homeworkId, 'S-B03', ['1', '8']);
    assert.strictEqual(entries.length, 2);
    assert.ok(entries[1].unreadable || entries[1].ocrNeedsReview);
  });
});
