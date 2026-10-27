#!/usr/bin/env node
'use strict';
// End-to-end check of the review page + feedback API (notes, voice upload, agent resolve, delete).
// Starts its own server in no-login mode on a spare port with throwaway data/report folders — the real dashboard is untouched.
// Usage: node tests/feedback-selftest.js
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-fb-'));
const PORT = 3900 + Math.floor(Math.random() * 90), BASE = 'http://127.0.0.1:' + PORT;
const env = Object.assign({}, process.env, { PORT, RB_NO_LOGIN: '1', RB_DATA: path.join(tmp, 'data'), RB_REPORTS: path.join(tmp, 'reports') });
fs.mkdirSync(env.RB_DATA);
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
const req = async (method, p, body, type) => {
  const r = await fetch(BASE + p, { method, headers: body ? { 'Content-Type': type || 'application/json' } : {}, body: body && !type ? JSON.stringify(body) : body });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; }
  return { code: r.status, body: j };
};

srv.stdout.once('data', async () => {
  try {
    const made = await req('POST', '/api/reports', { version: 2, template: 'monthly', title: 'اختبار المراجعة', sections: [{ id: 'sec1', type: 'text', title: 'الملخص', content: '<p>نص فيه خطأ املائي</p>' }] });
    assert.strictEqual(made.code, 201, JSON.stringify(made.body)); const id = made.body.id, FB = '/api/reports/' + id + '/feedback';

    // agents (MCP) send sections without ids; the server must assign them, or notes can't anchor to a section
    const noIds = (await req('POST', '/api/reports', { version: 2, template: 'monthly', title: 'بلا معرّفات', sections: [{ type: 'text', title: 'أ', content: '<p>x</p>' }] })).body.id;
    assert(/^s[a-z0-9]+$/.test((await req('GET', '/api/reports/' + noIds)).body.sections[0].id), 'section id assigned');

    const page = await req('GET', '/review/' + id + '.html');
    assert(page.code === 200 && page.body.includes('/js/review.js') && page.body.includes('data-sid="sec1"'), 'review page');

    const c = (await req('POST', FB, { comment: { sid: 'sec1', section: 'الملخص', quote: 'املائي', text: 'صحّح: إملائي' } })).body;
    assert(c.id && c.status === 'open' && c.by, 'create note');
    const bad = await req('POST', FB + '/audio?cid=' + c.id, 'x', 'text/plain');
    assert.strictEqual(bad.code, 400, 'non-audio rejected');
    const up = await req('POST', FB + '/audio?cid=' + c.id, Buffer.from('fake-webm-bytes'), 'audio/webm;codecs=opus');
    assert(up.code === 200 && up.body.voice.length === 1, 'audio upload');
    assert.strictEqual(fs.readFileSync(path.join(env.RB_DATA, 'feedback', id, up.body.voice[0]), 'utf8'), 'fake-webm-bytes', 'audio on disk');
    assert.strictEqual((await req('GET', FB + '/audio/' + up.body.voice[0])).body, 'fake-webm-bytes', 'audio served');
    assert.strictEqual((await req('GET', FB + '/audio/..%2F..%2Fusers.json')).code, 404, 'no path traversal');
    assert.strictEqual((await req('POST', FB + '/audio?cid=nope', Buffer.from('x'), 'audio/webm')).code, 400, 'audio needs an existing note');

    assert((await req('POST', FB, { action: 'submit' })).body.submittedAt, 'submit');
    // the agent marks it applied — merge must keep the note text and voice
    const done = (await req('POST', FB, { comment: { id: c.id, status: 'applied', reply: 'صُحّحت الكلمة' } })).body;
    assert(done.status === 'applied' && done.text === 'صحّح: إملائي' && done.voice.length === 1, 'resolve merges');
    // Husam edits the note again -> back to open
    assert.strictEqual((await req('POST', FB, { comment: { id: c.id, text: 'وأيضاً العنوان' } })).body.status, 'open', 're-open on edit');
    // concurrent writes are serialised (no lost notes)
    await Promise.all([1, 2, 3, 4, 5].map((n) => req('POST', FB, { comment: { sid: 'sec1', text: 'n' + n } })));
    assert.strictEqual((await req('GET', FB)).body.comments.length, 6, 'no lost writes');

    await req('DELETE', FB + '?cid=' + c.id);
    assert(!fs.existsSync(path.join(env.RB_DATA, 'feedback', id, up.body.voice[0])), 'delete removes audio');
    assert.strictEqual((await req('GET', FB)).body.comments.length, 5, 'delete');
    assert.strictEqual((await req('GET', '/api/reports/zz-nope/feedback')).code, 404, 'unknown report');
    console.log('PASS feedback selftest');
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
  srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
});
