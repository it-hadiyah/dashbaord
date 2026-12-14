// filename-selftest.js [PDF / Word / PowerPoint / HTML save name = «YYYYMMDD العنوان» from public/shared/filename.js]
'use strict';
const assert = require('assert');
const { docFileName } = require('../public/shared/filename.js');
const d = new Date(2026, 9, 21);   // 21 Oct 2026, local time

assert.strictEqual(docFileName('حضور جمعيات خدمة ضيوف الرحمن في الإعلان الرقمي وأيام التبرع', d), '20261021 حضور جمعيات خدمة ضيوف الرحمن في الإعلان الرقمي وأيام التبرع');
assert.strictEqual(docFileName('التقرير: الربع الثالث', d), '20261021 التقرير الربع الثالث', 'colon removed, one space');
assert.strictEqual(docFileName('a\\b/c*d?"e<f>g|h', d), '20261021 a b c d e f g h', 'Windows-forbidden characters removed');
assert.strictEqual(docFileName('  عنوان.  ', d), '20261021 عنوان', 'trailing dots/spaces trimmed');
assert.strictEqual(docFileName('', d), '20261021 تقرير', 'empty title falls back');
assert.strictEqual(docFileName('ع'.repeat(300), d).length, 9 + 120, 'title capped at 120 chars');
assert.strictEqual(docFileName('x', new Date(2026, 0, 5)), '20260105 x', 'month/day zero-padded');
assert.match(docFileName('x'), /^\d{8} x$/, 'defaults to today');
console.log('filename-selftest: OK');
