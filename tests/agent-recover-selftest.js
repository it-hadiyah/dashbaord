#!/usr/bin/env node
'use strict';
// agent-recover-selftest.js [a server restart must not leave «الوكيل» messages stuck on «يعمل الوكيل»: they are re-queued and re-run]
// Throwaway server on a spare port with temp data, dry-run agent (Claude is never started).
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-rec-'));
const PORT = 3700 + Math.floor(Math.random() * 90);
const env = Object.assign({}, process.env, { PORT, RB_DATA: path.join(dir, 'data'), RB_REPORTS: path.join(dir, 'reports'), RB_NO_LOGIN: '1', RB_AGENT_DRY: '1', RB_AGENT_DELAY: '100' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let proc = null;

async function start() {
  proc = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; proc.stdout.setEncoding('utf8');
  await new Promise((ok) => proc.stdout.on('data', (d) => { out += d; if (out.includes('http://')) ok(); }));
}
const req = async (method, u, body) => (await fetch('http://127.0.0.1:' + PORT + u, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })).json();

(async () => {
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  await start();
  const id = (await req('POST', '/api/reports', { version: 2, template: 'monthly', title: 'اختبار الاستعادة', sections: [{ id: 's1', type: 'text', title: 'أ', content: '<p>ب</p>' }] })).id;
  const FB = '/api/reports/' + id + '/feedback', log = path.join(dir, 'data', 'feedback', id + '.agent.log');
  const c = await req('POST', FB, { comment: { kind: 'agent', sid: 's1', section: 'أ', text: 'غيّر شيئاً' } });
  for (let t = 0; t < 100 && (await req('GET', FB)).comments[0].status !== 'working'; t++) await sleep(100);
  assert.strictEqual((await req('GET', FB)).comments[0].status, 'working', 'message picked up');
  const runs = () => (fs.readFileSync(log, 'utf8').match(/comments=/g) || []).length;
  assert.strictEqual(runs(), 1);

  proc.kill(); await sleep(500);                 // the restart that interrupted Husam's messages
  await start();
  for (let t = 0; t < 100 && runs() < 2; t++) await sleep(100);
  assert.strictEqual(runs(), 2, 'interrupted message re-queued and run again after restart');
  const after = (await req('GET', FB)).comments.find((x) => x.id === c.id);
  assert(after.status === 'working' && !after.reply, 'status working again, no stale error reply');
  console.log('PASS agent recover selftest');
})().catch((e) => { console.error('FAIL', e.message); process.exitCode = 1; }).finally(() => { if (proc) proc.kill(); });
