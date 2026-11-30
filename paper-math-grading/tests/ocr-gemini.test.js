'use strict';

var Ocr = require('../src/adapters/ocrAdapter');
var Gemini = require('../src/adapters/geminiClient');
var Props = require('../src/adapters/propertiesAdapter');
var sample = require('../src/fixtures/sampleGeminiOcr');

describe('Gemini client 解析', function () {
  it('可解析標準 generateContent JSON（無信心分數）', function () {
    var n = Gemini.parseGenerateContentResponse(sample.apiResponse);
    assert.ok(n.parseOk);
    assert.strictEqual(n.answers.length, 8);
    assert.strictEqual(n.answers[0].rawAnswer, 'B');
    assert.ok(!('confidence' in n.answers[0]));
    assert.ok(!('信心' in n.answers[0]));
  });

  it('丟棄回傳中的 confidence／信心欄位', function () {
    var n = Gemini.parseGenerateContentResponse(sample.apiResponseWithForbiddenConfidence);
    assert.ok(n.parseOk);
    assert.strictEqual(n.answers[0].rawAnswer, 'B');
    assert.ok(!('confidence' in n.answers[0]));
    assert.ok(!('信心' in n.answers[0]));
    var s = JSON.stringify(n.answers[0]);
    assert.ok(s.indexOf('confidence') < 0);
    assert.ok(s.indexOf('信心') < 0);
  });

  it('壞 JSON 標 parseOk=false 且需覆核路徑', function () {
    var n = Gemini.parseGenerateContentResponse({
      candidates: [{ content: { parts: [{ text: '不是JSON' }] } }]
    });
    assert.ok(!n.parseOk);
    assert.strictEqual(n.answers.length, 0);
  });
});

describe('OCR adapter 與外部 AI 開關', function () {
  it('allowExternalAi=false 不呼叫 http、回傳 stub', function () {
    var called = 0;
    var props = Props.createMemory({
      PAPER_MATH_ALLOW_EXTERNAL_AI: 'false',
      PAPER_MATH_API_KEY: 'secret-should-not-be-used'
    });
    var r = Ocr.recognize({ fileId: 'f1', fileName: sample.fileName, base64: 'aaa' }, {
      props: props,
      httpPostJson: function () { called += 1; return sample.apiResponse; }
    });
    assert.strictEqual(called, 0);
    assert.ok(r.needsReview);
    assert.strictEqual(r.recognizedText, null);
    assert.ok(r.status === 'not_implemented' || r.status === 'external_ai_disabled');
  });

  it('allowExternalAi=true 時用注入 http 辨識合成卷', function () {
    var props = Props.createMemory({
      PAPER_MATH_ALLOW_EXTERNAL_AI: 'true',
      PAPER_MATH_API_KEY: 'test-key-not-real',
      PAPER_MATH_MODEL_NAME: 'gemini-2.0-flash'
    });
    var r = Ocr.recognizeWithGemini({
      fileId: 'f1',
      url: 'https://drive.google.com/file/d/f1/view',
      fileName: sample.fileName,
      mimeType: 'image/jpeg',
      base64: 'ZmFrZQ=='
    }, {
      props: props,
      httpPostJson: function (url, body) {
        assert.ok(url.indexOf('generativelanguage.googleapis.com') >= 0);
        assert.ok(url.indexOf('test-key-not-real') >= 0);
        assert.ok(body.contents[0].parts[1].inline_data.data === 'ZmFrZQ==');
        return sample.apiResponse;
      }
    });
    assert.strictEqual(r.status, 'ok');
    assert.strictEqual(r.answers.length, 8);
    assert.strictEqual(r.studentCodeHint, 'S-A01');
    assert.ok(r.recognizedText.indexOf('題1:B') >= 0);
    assert.ok(!r.needsReview);
  });

  it('公開設定不洩漏 API key', function () {
    var mem = Props.createMemory({
      PAPER_MATH_API_KEY: 'secret-xyz',
      PAPER_MATH_ALLOW_EXTERNAL_AI: 'true'
    });
    assert.strictEqual(mem.getAllPublic().PAPER_MATH_API_KEY, '***已設定***');
  });

  it('檔名可解析 HW 與學生代碼', function () {
    var h = Ocr.parseFileNameHints('HW-P4-FRACTION-001__S-A01.jpg');
    assert.strictEqual(h.homeworkIdHint, 'HW-P4-FRACTION-001');
    assert.strictEqual(h.studentCodeHint, 'S-A01');
  });
});
