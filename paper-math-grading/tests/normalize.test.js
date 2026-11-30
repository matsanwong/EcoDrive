'use strict';

var N = require('../src/core/normalize');

describe('正規化', function () {
  it('整數與負數', function () {
    assert.strictEqual(N.normalizeAnswer('-3').fraction.num, -3);
    assert.strictEqual(N.normalizeAnswer('42').kind, 'integer');
  });

  it('小數轉分數（非浮點直接比較）', function () {
    var r = N.normalizeAnswer('3.14');
    assert.ok(r.ok);
    assert.strictEqual(r.fraction.num, 157);
    assert.strictEqual(r.fraction.den, 50);
  });

  it('等值分數約簡', function () {
    var r = N.normalizeAnswer('2/4');
    assert.strictEqual(r.display, '1/2');
    assert.strictEqual(r.inputNum, 2);
    assert.strictEqual(r.inputDen, 4);
  });

  it('空白', function () {
    assert.strictEqual(N.normalizeAnswer('').kind, 'empty');
    assert.strictEqual(N.normalizeAnswer('   ').kind, 'empty');
  });

  it('未作答標記', function () {
    assert.strictEqual(N.normalizeAnswer('未作答').kind, 'unanswered');
  });

  it('不支援代數／步驟', function () {
    assert.ok(N.normalizeAnswer('x+1=10').unsupported);
    assert.ok(N.normalizeAnswer('步驟：3+6=9').unsupported);
  });

  it('單位抽出', function () {
    var r = N.normalizeAnswer('12cm');
    assert.strictEqual(r.fraction.num, 12);
    assert.strictEqual(r.unit, 'cm');
  });

  it('最簡判斷', function () {
    var a = N.normalizeAnswer('1/2');
    var b = N.normalizeAnswer('2/4');
    assert.ok(N.isSimplestFormInput(a));
    assert.ok(!N.isSimplestFormInput(b));
  });
});
