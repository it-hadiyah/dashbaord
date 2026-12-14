// agent-steps-selftest.js [stream-json line from Claude -> Arabic progress steps shown in the «الوكيل» panel]
'use strict';
const assert = require('assert');
const { agentSteps, addSteps } = require('../lib/agent-steps');
const ev = (content) => JSON.stringify({ type: 'assistant', message: { content } });
const texts = (a) => a.map((s) => s.text);

assert.deepStrictEqual(texts(agentSteps(ev([{ type: 'text', text: 'أقرأ قسم: الملخص التنفيذي\nthinking in english' }, { type: 'tool_use', name: 'mcp__hadiyah-reports__update_report', input: {} }]))),
  ['أقرأ قسم: الملخص التنفيذي', 'يحفظ التعديل في التقرير'], 'Arabic narration kept, English dropped, tool mapped');
assert.deepStrictEqual(texts(agentSteps(ev([{ type: 'tool_use', name: 'Bash', input: {} }]))), ['يفرّغ التسجيل الصوتي']);
assert.deepStrictEqual(agentSteps(ev([{ type: 'tool_use', name: 'WebFetch', input: {} }])), [], 'unknown tools are not shown');
assert.deepStrictEqual(agentSteps(ev([{ type: 'text', text: 'ع'.repeat(201) }])), [], 'long text is not a step');
assert.deepStrictEqual(agentSteps('not json'), []);
assert.deepStrictEqual(agentSteps(JSON.stringify({ type: 'user', message: { content: [] } })), []);
// Hussein's own line describes the step, so the generic tool step right after it is not repeated
const p = [];
addSteps(p, agentSteps(ev([{ type: 'text', text: 'أقرأ طلبك' }, { type: 'tool_use', name: 'mcp__x__get_feedback' }])));
addSteps(p, agentSteps(ev([{ type: 'tool_use', name: 'mcp__x__get_report' }])));
addSteps(p, agentSteps(ev([{ type: 'tool_use', name: 'mcp__x__get_report' }])));
assert.deepStrictEqual(texts(p), ['أقرأ طلبك', 'يفتح التقرير'], 'tool step after narration dropped; consecutive duplicates dropped');
console.log('PASS agent steps selftest');
