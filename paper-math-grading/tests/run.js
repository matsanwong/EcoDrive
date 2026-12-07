#!/usr/bin/env node
'use strict';

var path = require('path');
var fs = require('fs');

var passed = 0;
var failed = 0;
var errors = [];

global.describe = function (name, fn) {
  console.log('\n▸ ' + name);
  fn();
};

global.it = function (name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed += 1;
    errors.push({ name: name, error: e });
    console.log('  ✗ ' + name);
    console.log('    ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n    ') : e));
  }
};

global.assert = {
  strictEqual: function (a, b, msg) {
    if (a !== b) throw new Error((msg || 'assert.strictEqual') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b));
  },
  ok: function (v, msg) {
    if (!v) throw new Error(msg || 'assert.ok failed');
  },
  deepEqual: function (a, b, msg) {
    var sa = JSON.stringify(a);
    var sb = JSON.stringify(b);
    if (sa !== sb) throw new Error((msg || 'assert.deepEqual') + ': ' + sa + ' !== ' + sb);
  },
  throws: function (fn, msg) {
    var threw = false;
    try { fn(); } catch (e) { threw = true; }
    if (!threw) throw new Error(msg || 'expected throw');
  }
};

var dir = __dirname;
var files = fs.readdirSync(dir).filter(function (f) {
  return f.endsWith('.test.js');
}).sort();

files.forEach(function (f) {
  require(path.join(dir, f));
});

console.log('\n========');
console.log('通過: ' + passed + '  失敗: ' + failed);
if (failed) {
  process.exitCode = 1;
} else {
  console.log('全部通過');
}
