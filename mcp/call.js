#!/usr/bin/env node
'use strict';
// One MCP tool call from the shell, for agents that can't load the MCP natively (Bash-only subagents, Codex, Hermes).
// Usage: node mcp/call.js <tool> [args.json]      e.g. node mcp/call.js create_report report.json  (file = {"report": {...}})
// Same env as server.js (RB_URL, RB_USER, RB_PASS). Prints the tool's JSON result; exit 1 on a tool error.
const { spawn } = require('child_process');
const fs = require('fs');
const [name, file] = process.argv.slice(2);
if (!name) { console.error('Usage: node mcp/call.js <tool> [args.json]'); process.exit(2); }
const args = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const p = spawn(process.execPath, [require('path').join(__dirname, 'server.js')], { env: process.env, stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '';
p.stdout.setEncoding('utf8');
p.stdout.on('data', (d) => {
  buf += d; const i = buf.indexOf('\n'); if (i < 0) return;
  const r = JSON.parse(buf.slice(0, i)); p.kill();
  if (r.error) { console.error(r.error.message); process.exit(1); }
  console.log(r.result.content[0].text); process.exitCode = r.result.isError ? 1 : 0;
});
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n');
