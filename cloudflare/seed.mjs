// seed.mjs [uploads chosen reports (and their review notes) from this PC into the cloud app's storage, keeping their ids,
// so /evidence/<id>.html links still match]
// usage: SEED_URL=https://… SEED_TOKEN=… node seed.mjs <report id> [<report id> …]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { SEED_URL, SEED_TOKEN } = process.env;
const ids = process.argv.slice(2);
if (!SEED_URL || !SEED_TOKEN || !ids.length) { console.error('usage: SEED_URL=… SEED_TOKEN=… node seed.mjs <report id> …'); process.exit(2); }

const files = [];
const cfg = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
delete cfg.auth;                                                   // directory/login settings stay on this PC
files.push(['/app/config.json', Buffer.from(JSON.stringify(cfg, null, 2))]);
for (const f of ['css/tokens.css', 'css/report.css', 'css/deck.css', 'js/deck-present.js']) files.push([`/app/public/${f}`, readFileSync(join(ROOT, 'public', f))]);
for (const id of ids) {
  if (!/^[a-z0-9-]{3,40}$/.test(id)) throw new Error('bad id ' + id);
  // the cloud copy has one shared editor (the app's local admin), so hand it the report; the PC copy keeps its owner
  const rep = JSON.parse(readFileSync(join(ROOT, 'reports', `${id}.json`), 'utf8'));
  Object.assign(rep, { owner: 'admin', ownerName: 'إدارة الابتكار والتطوير', cloudCopyOf: rep.owner || '' });
  files.push([`/app/reports/${id}.json`, Buffer.from(JSON.stringify(rep, null, 2))]);
  const fb = join(ROOT, 'data', 'feedback', `${id}.json`);
  if (existsSync(fb)) files.push([`/app/data/feedback/${id}.json`, readFileSync(fb)]);
  const vd = join(ROOT, 'data', 'feedback', id);
  if (existsSync(vd)) for (const v of readdirSync(vd)) files.push([`/app/data/feedback/${id}/${v}`, readFileSync(join(vd, v))]);
}
let bad = 0;
for (const [path, body] of files) {
  const r = await fetch(`${SEED_URL}/__seed?path=${encodeURIComponent(path)}`, { method: 'PUT', headers: { 'x-seed-token': SEED_TOKEN }, body });
  console.log(r.status, path, body.length);
  if (r.status !== 200) bad++;
}
process.exit(bad ? 1 : 0);
