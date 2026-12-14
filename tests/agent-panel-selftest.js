#!/usr/bin/env node
'use strict';
// Checks the editor's «الوكيل» panel backend: agent messages stored as feedback kind=agent, the server launching the agent
// (dry-run command, a fake agent that succeeds/fails), one job per report, and that hosted (login) mode never launches anything.
// Starts throwaway servers on spare ports with temp data — the real dashboard and Claude are never touched.
// Usage: node tests/agent-panel-selftest.js
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-ag-'));
const procs = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function server(name, extra) {
  const dir = path.join(tmp, name), PORT = 3800 + Math.floor(Math.random() * 90) + procs.length * 100;
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  const env = Object.assign({}, process.env, { PORT, RB_DATA: path.join(dir, 'data'), RB_REPORTS: path.join(dir, 'reports'), RB_AGENT_DELAY: '100' }, extra);
  if (!extra.RB_NO_LOGIN) delete env.RB_NO_LOGIN;
  const p = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'inherit'] }); procs.push(p);
  let out = ''; p.stdout.setEncoding('utf8');
  await new Promise((ok) => p.stdout.on('data', (d) => { out += d; if (out.includes('http://')) ok(); }));
  let cookie = '';
  const req = async (method, u, body) => {
    const r = await fetch('http://127.0.0.1:' + PORT + u, { method, headers: Object.assign(body ? { 'Content-Type': 'application/json' } : {}, cookie ? { Cookie: cookie } : {}), body: body ? JSON.stringify(body) : undefined });
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; }
    return { code: r.status, body: j };
  };
  const pw = (out.match(/كلمة المرور : (\S+)/) || [])[1];      // hosted mode: first run prints the bootstrap admin password
  if (pw) assert.strictEqual((await req('POST', '/api/login', { username: 'admin', password: pw })).code, 200, 'login');
  const id = (await req('POST', '/api/reports', { version: 2, template: 'monthly', title: 'اختبار لوحة الوكيل', sections: [{ id: 'sec1', type: 'text', title: 'الملخص', content: '<p>نص</p>' }] })).body.id;
  assert(id, name + ': report created');
  const FB = '/api/reports/' + id + '/feedback';
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms; t += 100) { const f = (await req('GET', FB)).body; if (fn(f)) return f; await sleep(100); } throw new Error(name + ': timed out waiting for ' + String(fn).slice(0, 90)); };
  return { req, id, FB, until, log: path.join(dir, 'data', 'feedback', id + '.agent.log') };
}

(async () => {
  // 1) local mode, dry run: message stored as kind=agent with section + quote, server marks it working and logs the command
  const a = await server('dry', { RB_NO_LOGIN: '1', RB_AGENT_DRY: '1' });
  const note = (await a.req('POST', a.FB, { comment: { sid: 'sec1', section: 'الملخص', text: 'ملاحظة مراجعة عادية' } })).body;
  const c = (await a.req('POST', a.FB, { comment: { kind: 'agent', sid: 'sec1', section: 'الملخص', quote: 'نص', text: 'غيّر العنوان إلى: الخلاصة' } })).body;
  assert(c.kind === 'agent' && c.sid === 'sec1' && c.quote === 'نص' && c.status === 'open', 'agent message stored');
  const f = await a.until((x) => x.comments.find((y) => y.id === c.id).status === 'working');
  assert(f.agent.auto === true, 'local mode reports auto-apply');
  assert.strictEqual(f.comments.find((y) => y.id === note.id).status, 'open', 'review-page note does not trigger the agent');
  assert(!('kind' in f.comments.find((y) => y.id === note.id)), 'review note has no kind');
  const cmd = JSON.parse(fs.readFileSync(a.log, 'utf8').split('\n').find((l) => l.startsWith('$ ')).slice(2));
  assert(/claude(\.exe)?$/.test(cmd[0]), 'runs claude: ' + cmd[0]);
  for (const k of ['-p', '--agent', 'hussein', '--permission-mode', 'dontAsk', '--strict-mcp-config', 'mcp__hadiyah-reports__update_report', 'mcp__hadiyah-reports__resolve_feedback']) assert(cmd.includes(k), 'command has ' + k);
  assert(!cmd.includes('--dangerously-skip-permissions') && !cmd.some((x) => x.includes('الخلاصة')), 'no skip-permissions, no user text in argv');
  const mcp = JSON.parse(cmd[cmd.indexOf('--mcp-config') + 1]).mcpServers['hadiyah-reports'];
  assert(mcp.args[0].endsWith(path.join('mcp', 'server.js')) && !mcp.env.RB_USER, 'MCP config points at this dashboard, no password');
  console.log('  ok dry-run:', cmd.slice(0, 4).join(' '), '…');

  // 2) local mode, fake agent (node script in place of claude): applies normal messages, fails on "fail"; {id} reaches it
  const fake = `const id=process.argv[1],B='http://127.0.0.1:'+process.env.PORT+'/api/reports/'+id+'/feedback';(async()=>{const f=await (await fetch(B)).json();for(const c of f.comments.filter(c=>c.status==='working')){if(c.text.includes('fail'))process.exit(3);await fetch(B,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({comment:{id:c.id,status:'applied',reply:'تم: '+c.text}})});}})()`;
  const cfg = path.join(tmp, 'config.json');
  fs.writeFileSync(cfg, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8')), { agent: { command: process.execPath, args: ['-e', fake, '{id}'] } })));
  const b = await server('fake', { RB_NO_LOGIN: '1', RB_CONFIG: cfg });
  const ok1 = (await b.req('POST', b.FB, { comment: { kind: 'agent', sid: 'sec1', text: 'أول' } })).body;
  const done = await b.until((x) => x.comments.find((y) => y.id === ok1.id).status === 'applied');
  assert.strictEqual(done.comments.find((y) => y.id === ok1.id).reply, 'تم: أول', 'agent resolved it');
  const bad = (await b.req('POST', b.FB, { comment: { kind: 'agent', sid: 'sec1', text: 'fail please' } })).body;
  const back = await b.until((x) => { const y = x.comments.find((z) => z.id === bad.id); return y.status === 'open' && y.reply; });
  assert(/رمز الخروج 3/.test(back.comments.find((y) => y.id === bad.id).reply), 'failure reverts to open with the reason');
  assert(/exit 0/.test(fs.readFileSync(b.log, 'utf8')) && /رمز الخروج 3/.test(fs.readFileSync(b.log, 'utf8')), 'runs logged');
  // retry (Husam re-sends the same text) → runs again; one job at a time: two quick messages end up applied
  const q1 = (await b.req('POST', b.FB, { comment: { kind: 'agent', sid: 'sec1', text: 'ثانٍ' } })).body;
  await sleep(150);
  const q2 = (await b.req('POST', b.FB, { comment: { kind: 'agent', sid: 'sec1', text: 'ثالث' } })).body;
  await b.until((x) => [q1.id, q2.id].every((i) => x.comments.find((y) => y.id === i).status === 'applied'));
  console.log('  ok fake agent: applied, failure reverted, queued messages applied');

  // 3) hosted (login) mode: nothing is ever launched, the message stays open
  const h = await server('hosted', { RB_AGENT_DRY: '1' });
  const hc = (await h.req('POST', h.FB, { comment: { kind: 'agent', sid: 'sec1', text: 'غيّر' } })).body;
  assert.strictEqual(hc.kind, 'agent', 'hosted: stored');
  await sleep(800);
  const hf = (await h.req('GET', h.FB)).body;
  assert(hf.comments[0].status === 'open' && hf.agent.auto === false && !fs.existsSync(h.log), 'hosted: no launch, stays open');
  console.log('  ok hosted mode never launches');
  console.log('PASS agent panel selftest');
})().catch((e) => { console.error('FAIL', e.message); process.exitCode = 1; })
  .finally(() => { procs.forEach((p) => p.kill()); if (!process.env.KEEP) setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 300); else console.log(tmp); });
