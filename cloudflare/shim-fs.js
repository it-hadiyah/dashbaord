'use strict';
// shim-fs.js [the subset of node:fs the reports app uses, backed by the Durable Object's SQLite storage, so reports,
// feedback and voice notes survive restarts. Files are split into 1 MB chunks (SQLite values are capped at 2 MB).]
const P = require('path').posix;
const CHUNK = 1024 * 1024;
let sql = null;

function bind(s) {
  sql = s;
  sql.exec('CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, size INTEGER NOT NULL, mtime INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS chunks (path TEXT NOT NULL, i INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (path, i))');
  sql.exec('CREATE TABLE IF NOT EXISTS dirs (path TEXT PRIMARY KEY)');
}
const norm = (p) => (P.normalize(String(p).replace(/\\/g, '/')).replace(/\/+$/, '') || '/');
const enoent = (p) => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: 'ENOENT', errno: -2, path: p });
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const one = (q, ...a) => { const r = sql.exec(q, ...a).toArray(); return r[0] || null; };
const encOf = (o) => (typeof o === 'string' ? o : o && o.encoding) || null;
const toBuf = (d, o) => (Buffer.isBuffer(d) ? d : d instanceof Uint8Array ? Buffer.from(d) : Buffer.from(String(d), encOf(o) || 'utf8'));

function isDir(p) {
  return p === '/' || !!one('SELECT 1 AS x FROM dirs WHERE path = ?', p) || !!one('SELECT 1 AS x FROM files WHERE path LIKE ? ESCAPE \'\\\' LIMIT 1', p.replace(/[\\%_]/g, '\\$&') + '/%');
}
function readFileSync(p, o) {
  p = norm(p);
  if (!one('SELECT 1 AS x FROM files WHERE path = ?', p)) throw enoent(p);
  const b = Buffer.concat(sql.exec('SELECT data FROM chunks WHERE path = ? ORDER BY i', p).toArray().map((r) => Buffer.from(new Uint8Array(r.data))));
  const e = encOf(o);
  return e ? b.toString(e) : b;
}
function writeFileSync(p, d, o) {
  p = norm(p);
  const b = toBuf(d, o);
  sql.exec('DELETE FROM chunks WHERE path = ?', p);
  for (let i = 0, k = 0; i < b.length || k === 0; i += CHUNK, k++) sql.exec('INSERT INTO chunks (path, i, data) VALUES (?, ?, ?)', p, k, ab(b.subarray(i, i + CHUNK)));
  sql.exec('INSERT OR REPLACE INTO files (path, size, mtime) VALUES (?, ?, ?)', p, b.length, Date.now());
}
function appendFileSync(p, d, o) {
  let old = Buffer.alloc(0);
  try { old = readFileSync(p); } catch (e) { /* new file */ }
  writeFileSync(p, Buffer.concat([old, toBuf(d, o)]));
}
function existsSync(p) { p = norm(p); return !!one('SELECT 1 AS x FROM files WHERE path = ?', p) || isDir(p); }
function mkdirSync(p) { p = norm(p); for (let q = p; q !== '/' && q !== '.'; q = P.dirname(q)) sql.exec('INSERT OR IGNORE INTO dirs (path) VALUES (?)', q); }
function statSync(p) {
  p = norm(p);
  const f = one('SELECT size, mtime FROM files WHERE path = ?', p);
  if (f) return { size: f.size, mtimeMs: f.mtime, mtime: new Date(f.mtime), isFile: () => true, isDirectory: () => false };
  if (isDir(p)) return { size: 0, mtimeMs: 0, mtime: new Date(0), isFile: () => false, isDirectory: () => true };
  throw enoent(p);
}
function renameSync(a, b) {
  a = norm(a); b = norm(b);
  if (!one('SELECT 1 AS x FROM files WHERE path = ?', a)) throw enoent(a);
  sql.exec('DELETE FROM chunks WHERE path = ?', b); sql.exec('DELETE FROM files WHERE path = ?', b);
  sql.exec('UPDATE chunks SET path = ? WHERE path = ?', b, a); sql.exec('UPDATE files SET path = ?, mtime = ? WHERE path = ?', b, Date.now(), a);
}
function unlinkSync(p) {
  p = norm(p);
  if (!one('SELECT 1 AS x FROM files WHERE path = ?', p)) throw enoent(p);
  sql.exec('DELETE FROM chunks WHERE path = ?', p); sql.exec('DELETE FROM files WHERE path = ?', p);
}
function readdirSync(d) {
  d = norm(d);
  if (!isDir(d)) throw enoent(d);
  const pre = d === '/' ? '/' : d + '/', names = new Set();
  for (const r of sql.exec('SELECT path FROM files WHERE substr(path, 1, ?) = ?', pre.length, pre).toArray()) names.add(r.path.slice(pre.length).split('/')[0]);
  for (const r of sql.exec('SELECT path FROM dirs WHERE substr(path, 1, ?) = ?', pre.length, pre).toArray()) names.add(r.path.slice(pre.length).split('/')[0]);
  return [...names].filter(Boolean).sort();
}

// callback + promise forms, all on top of the synchronous ones (SQLite storage in a Durable Object is synchronous)
const cb = (fn) => (...a) => { const done = typeof a[a.length - 1] === 'function' ? a.pop() : () => {}; let r, err = null; try { r = fn(...a); } catch (e) { err = e; } queueMicrotask(() => done(err, r)); };
const pr = (fn) => async (...a) => fn(...a);
const promises = { readFile: pr(readFileSync), writeFile: pr(writeFileSync), appendFile: pr(appendFileSync), rename: pr(renameSync), unlink: pr(unlinkSync), readdir: pr(readdirSync), stat: pr(statSync), mkdir: pr(mkdirSync) };

module.exports = {
  bind, promises, readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, statSync, renameSync, unlinkSync, readdirSync,
  readFile: cb(readFileSync), writeFile: cb(writeFileSync), appendFile: cb(appendFileSync), rename: cb(renameSync), unlink: cb(unlinkSync), readdir: cb(readdirSync), stat: cb(statSync), mkdir: cb(mkdirSync),
};
