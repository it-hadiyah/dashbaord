'use strict';
// shim-http.js [stands in for node:http: server.js calls http.createServer(handler).listen(); here the handler is kept
// and the Durable Object calls it with a request/response pair built from each Cloudflare request]
let handler = null;
exports.createServer = (h) => {
  handler = h;
  return { listen(...a) { const cb = a.find((x) => typeof x === 'function'); if (cb) cb(); return this; }, on() { return this; }, close() {} };
};
exports.getHandler = () => handler;
exports.STATUS_CODES = {};
