// table-signs-selftest.js [checks the table «signs» option: + dark green, − / (…) dark red, chosen columns coloured by value, other numbers bold, text untouched]
// run: node tests/table-signs-selftest.js
const assert = require('assert');
const R = require('../public/shared/render.js');

const table = (signs) => ({ id: 't1', type: 'table', title: 'ت', visible: true, content: { headers: ['الجمعية', 'التغير', 'الإيراد', 'الفائض'], zebra: true, heat: false, signs,
  rows: [['هدية', '−25.4%', '151.39', '−75.58 [57]'], ['إكرام', '+25.7%', '125.73', '11.61'], ['عطاء', '(400)', 'سنة تأسيس', '0']] } });
const cells = (signs) => {
  const html = R.makeRenderer({ id: 'x1', title: 't', options: { arabicDigits: false }, sections: [] }, {}).body(table(signs));
  return [...html.matchAll(/<td(?: class="([^"]*)")?>(.*?)<\/td>/g)].map((m) => [m[2].replace(/<[^>]+>/g, ''), m[1] || '']);
};

const off = cells(false);
assert(off.every(([, k]) => k === ''), 'signs off: no colour classes');

const on = Object.fromEntries(cells([3]).map(([t, k]) => [t, k]));
assert.strictEqual(on['−25.4%'], 'sg-neg');
assert.strictEqual(on['+25.7%'], 'sg-pos');
assert.strictEqual(on['(400)'], 'sg-neg');
assert.strictEqual(on['151.39'], 'sg-num', 'unsigned number outside the chosen columns: bold only');
assert.strictEqual(on['11.61'], 'sg-pos', 'chosen column: positive value is green without a + sign');
assert.strictEqual(on['−75.58 [57]'], 'sg-neg', 'reference marker ignored');
assert.strictEqual(on['هدية'], '', 'text untouched');
assert.strictEqual(on['سنة تأسيس'], '');
assert.strictEqual(on['0'], 'sg-num', 'zero is neither green nor red');

const all = Object.fromEntries(cells(true).map(([t, k]) => [t, k]));
assert.strictEqual(all['11.61'], 'sg-num', 'signs:true colours only explicit signs');
console.log('table-signs selftest ok');
