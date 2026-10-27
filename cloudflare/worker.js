// worker.js [runs the reports app (server.js, unchanged) on Cloudflare behind one shared password:
//   1. password gate: a salted SHA-256 of the password is the Worker secret GATE_HASH; the browser keeps a cookie
//   2. static files (public/) come straight from Workers Assets
//   3. everything else goes to one Durable Object that hosts server.js; its files live in the object's SQLite (shim-fs.js)
// Admin settings, password change, logout and AI assist are switched off here: everyone with the password edits as one user.]
import { DurableObject } from 'cloudflare:workers';
import { EventEmitter } from 'node:events';
import LOGIN from './login.html';

const SALT = 'hadiyah-reports-cloud:';
const COOKIE = 'hr_gate';
const BLOCKED = [/^\/admin\.html$/, /^\/api\/admin\//, /^\/api\/me\/password$/, /^\/api\/logout$/, /^\/api\/ai\//];
const APP_PATHS = /^\/(api|reports|review|s|decks)\//;                   // server.js routes; the rest is static

const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const cookieToken = (env) => sha(env.GATE_HASH + ':cookie');            // the cookie never carries the password hash itself
const safeNext = (n) => (/^\/[^/\\]/.test(n || '') ? n : '/dashboard.html');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const gatePage = (bad, next) => new Response(LOGIN.replace('__ERR__', bad ? 'block' : 'none').replace('__NEXT__', esc(next)), {
  status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/__seed') {                                    // one-off data upload; only while SEED_TOKEN is set
      if (!env.SEED_TOKEN || request.headers.get('x-seed-token') !== env.SEED_TOKEN) return new Response('forbidden', { status: 403 });
      return env.APP.get(env.APP.idFromName('main')).fetch(request);
    }
    if (url.pathname === '/__gate' && request.method === 'POST') {
      const f = await request.formData();
      const next = safeNext(String(f.get('next') || ''));
      if (!env.GATE_HASH || (await sha(SALT + String(f.get('p') || '').trim().toLowerCase())) !== env.GATE_HASH) return gatePage(true, next);
      return new Response(null, { status: 303, headers: { location: next, 'set-cookie': `${COOKIE}=${await cookieToken(env)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` } });
    }
    const c = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`));
    if (!env.GATE_HASH || !c || c[1] !== (await cookieToken(env))) return gatePage(false, url.pathname + url.search);
    if (url.pathname === '/') return Response.redirect(url.origin + '/dashboard.html', 302);
    if (BLOCKED.some((r) => r.test(url.pathname))) return new Response('غير متاح في النسخة السحابية', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    let res;
    if ((request.method === 'GET' || request.method === 'HEAD') && !APP_PATHS.test(url.pathname)) {
      res = await env.ASSETS.fetch(request);
      if (res.status === 404) res = null;
    }
    if (!res) res = await env.APP.get(env.APP.idFromName('main')).fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex');
    return out;
  },
};

export class App extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const fs = require('./shim-fs.js');
    fs.bind(ctx.storage.sql);
    Object.assign(process.env, { RB_NO_LOGIN: '1', RB_DATA: '/app/data', RB_REPORTS: '/app/reports', RB_DECKS: '/app/decks', RB_CONFIG: '/app/config.json' });
    require('../server.js');                                           // registers its handler with shim-http.js
    this.handler = require('./shim-http.js').getHandler();
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/__seed') {                                    // PUT raw bytes to ?path=/app/...
      const p = url.searchParams.get('path') || '';
      if (!/^\/app\/[\w./-]+$/.test(p) || p.includes('..')) return new Response('bad path', { status: 400 });
      const fs = require('./shim-fs.js');
      fs.mkdirSync(p.replace(/\/[^/]+$/, ''));
      fs.writeFileSync(p, Buffer.from(await request.arrayBuffer()));
      return new Response('ok ' + p);
    }
    const body = request.method === 'GET' || request.method === 'HEAD' ? Buffer.alloc(0) : Buffer.from(await request.arrayBuffer());
    return new Promise((resolve) => {
      // node-style request: body is emitted once server.js attaches its 'end' listener (readBody attaches data, then end)
      const req = new EventEmitter();
      Object.assign(req, { method: request.method, url: url.pathname + url.search, headers: Object.fromEntries([...request.headers].map(([k, v]) => [k.toLowerCase(), v])),
        socket: { remoteAddress: request.headers.get('cf-connecting-ip') || '' }, destroy() {} });
      const on = req.on.bind(req);
      req.on = (ev, fn) => { on(ev, fn); if (ev === 'end' && !req._sent) { req._sent = true; setTimeout(() => { if (body.length) req.emit('data', body); req.emit('end'); }, 0); } return req; };
      const chunks = [], h = new Headers();
      const set = (k, v) => { h.delete(k); [].concat(v).forEach((x) => h.append(k, String(x))); };
      const res = {
        statusCode: 200, headersSent: false,
        setHeader: set, getHeader: (k) => h.get(k), removeHeader: (k) => h.delete(k),
        writeHead(code, a, b) { this.statusCode = code; const o = typeof a === 'object' && a ? a : b; if (o) for (const [k, v] of Object.entries(o)) set(k, v); this.headersSent = true; return this; },
        write(x) { if (x != null) chunks.push(Buffer.isBuffer(x) ? x : Buffer.from(String(x))); return true; },
        end(x) {
          this.write(x);
          const noBody = [204, 304].includes(this.statusCode) || request.method === 'HEAD';
          resolve(new Response(noBody ? null : Buffer.concat(chunks), { status: this.statusCode, headers: h }));
        },
      };
      Promise.resolve(this.handler(req, res)).catch((e) => resolve(new Response('خطأ في الخادم: ' + (e && e.message), { status: 500 })));
    });
  }
}
