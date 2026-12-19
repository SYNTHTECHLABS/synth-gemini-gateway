#!/usr/bin/env node
'use strict';
/*
 * SYNTH.GEMINI GATEWAY — local HTTP interface for AI tasks (Gemini CLI).
 * Uses src/synth-kit.js (config/token/auth/HTTP/health/status/static).
 * Domain logic: job queue + argv spawn of the Gemini CLI + stream-json parser.
 * Default mode: --approval-mode plan (read-only; changes no files).
 * Compatible: POST /v1/ask (used by other pipelines).
 */
const { spawn } = require('child_process');
const { StringDecoder } = require('string_decoder');
const crypto = require('crypto');
const kit = require('./synth-kit');

const app = kit.create({ slug: 'gemini-gateway', name: 'SYNTH.GEMINI GATEWAY', version: '0.1.1', defaultPort: 4911, webDir: require('path').join(__dirname, '..', 'web') });

const DEFAULTS = { binary: 'gemini', model: '', timeoutMs: 90000 };
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
let quotaBlockedUntil = 0;

function cfgNow() { const c = app.loadConfig() || {}; return { binary: c.binary || DEFAULTS.binary, model: c.model || '', timeoutMs: Number(c.timeoutMs) || DEFAULTS.timeoutMs }; }
function validGwConfig(c) {
  if (!['gemini', 'synth-gemini'].includes(c.binary)) throw new Error('Binary must be gemini or synth-gemini');
  if (typeof c.model !== 'string' || c.model.length > 80 || !/^[\w.-]*$/.test(c.model)) throw new Error('Model invalid');
  if (!(Number.isFinite(c.timeoutMs) && c.timeoutMs >= 5000 && c.timeoutMs <= 600000)) throw new Error('timeoutMs 5000–600000');
  return { binary: c.binary, model: c.model, timeoutMs: c.timeoutMs };
}

// ---- Job queue ----
const jobs = new Map(); const queue = []; let active = null; let nextJob = 0;
const events = []; let seq = 0; const listeners = new Set();
function emit(type, detail, jobId) { const ev = { seq: ++seq, at: new Date().toISOString(), type, detail: String(detail || '').slice(0, 800), jobId: jobId || null }; events.push(ev); if (events.length > 300) events.shift(); for (const res of listeners) { try { res.write('data: ' + JSON.stringify(ev) + '\n\n'); } catch (e) {} } }

function makeJob(prompt, opts) {
  opts = opts || {};
  if (typeof prompt !== 'string' || prompt.length < 1 || prompt.length > 30000) throw new Error('Prompt required (max 30,000 characters)');
  if (queue.length >= 15) throw new Error('Queue full');
  const c = cfgNow();
  const j = { id: 'G-' + String(++nextJob).padStart(5, '0') + '-' + crypto.randomBytes(2).toString('hex'), kind: opts.kind || 'ask', prompt, createdAt: new Date().toISOString(), status: 'queued', stage: 'Queued', model: opts.model != null ? opts.model : c.model, binary: c.binary, timeoutMs: c.timeoutMs, tools: [], stdoutChars: 0, stderrChars: 0 };
  jobs.set(j.id, j);
  if (jobs.size > 100) { for (const [k, v] of jobs) { if (v.status !== 'running' && v.status !== 'queued') { jobs.delete(k); break; } } }
  queue.push(j); emit('QUEUED', j.kind + ' binary=' + j.binary + ' promptChars=' + prompt.length, j.id); pump();
  return j;
}
function info(j) { return { id: j.id, kind: j.kind, status: j.status, stage: j.stage, model: j.reportedModel || j.model || 'auto', createdAt: j.createdAt, elapsedMs: j.elapsedMs || null, tools: j.tools, error: j.error || null, response: j.status === 'success' ? j.response : null, stats: j.stats || null }; }
function complete(j, status, msg) { if (j.finished) return; j.finished = true; j.status = status; j.elapsedMs = Date.now() - (j.t0 || Date.now()); if (msg) j.error = String(msg).slice(0, 900); emit(status.toUpperCase(), j.error || ('elapsed=' + j.elapsedMs + 'ms'), j.id); if (j.resolve) j.resolve(j); }
function pump() { if (active || queue.length === 0) return; const j = queue.shift(); active = j; run(j).catch(e => { if (!j.finished) { j.t0 = j.t0 || Date.now(); complete(j, 'error', e.message); } }).finally(() => { active = null; pump(); }); }
function waitJob(j) { return new Promise(r => { j.resolve = r; if (j.finished) r(j); }); }
function stopTree(child) { try { process.kill(-child.pid, 'SIGTERM'); } catch (e) { try { child.kill('SIGTERM'); } catch (x) {} } setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch (e) {} }, 800); }

async function run(j) {
  j.status = 'running'; j.t0 = Date.now(); j.stage = 'CLI starting';
  if (Date.now() < quotaBlockedUntil) { complete(j, 'quota_exceeded', 'Paused due to API limit until ' + new Date(quotaBlockedUntil).toISOString()); return; }
  let child, text = '', stderr = '', buf = '', fatal = null, initSeen = false, resultSeen = false, failed = false;
  const dec = new StringDecoder('utf8');
  const args = ['--approval-mode', 'plan', '--output-format', 'stream-json'];
  if (j.model) args.push('--model', j.model); args.push('-p', j.prompt);
  emit('SPAWN', 'binary=' + j.binary + ' model=' + (j.model || 'auto'), j.id);
  try { child = spawn(j.binary, args, { env: Object.assign({}, process.env, { NO_COLOR: '1', CI: '1' }), stdio: ['ignore', 'pipe', 'pipe'], detached: true }); j.child = child; emit('PID', String(child.pid || '?'), j.id); }
  catch (e) { complete(j, 'error', 'CLI could not start: ' + e.message); return; }
  const timer = setTimeout(() => { if (j.finished) return; j.timedout = true; stopTree(child); complete(j, 'timeout', 'CLI timeout after ' + Math.floor(j.timeoutMs / 1000) + 's; init=' + initSeen); }, j.timeoutMs);

  function parseLine(s) {
    if (!s.trim()) return; let ev; try { ev = JSON.parse(s); } catch (e) { emit('OUTPUT', s.slice(0, 120), j.id); return; }
    if (ev.type === 'init') { initSeen = true; j.stage = 'Model connected'; if (ev.model) j.reportedModel = ev.model; emit('INIT', 'model=' + (ev.model || '?'), j.id); }
    else if (ev.type === 'message' && ev.role === 'assistant') { if (typeof ev.content === 'string') { text += ev.content; j.stage = 'Answer'; } }
    else if (ev.type === 'tool_use') { j.stage = 'Tool: ' + (ev.tool_name || '?'); j.tools.push(ev.tool_name || '?'); emit('TOOL_USE', ev.tool_name || '?', j.id); }
    else if (ev.type === 'error') { failed = true; fatal = ev.message || (ev.error && ev.error.message) || 'CLI error'; emit('CLI_ERROR', fatal, j.id); }
    else if (ev.type === 'result') { resultSeen = true; j.stats = ev.stats || null; if (ev.status === 'error') { failed = true; fatal = (ev.error && ev.error.message) || 'Result error'; } emit('RESULT', ev.status || '?', j.id); }
  }
  child.stdout.on('data', b => { j.stdoutChars += b.length; if (j.stdoutChars > 2000000) { try { child.kill(); } catch (e) {} fatal = 'Output over limit'; return; } buf += dec.write(b); let p; while ((p = buf.indexOf('\n')) !== -1) { parseLine(buf.slice(0, p)); buf = buf.slice(p + 1); } });
  child.stderr.on('data', b => { j.stderrChars += b.length; stderr = (stderr + b.toString('utf8')).slice(-5000); if (!j.quotaHit && /(status\s*429|RESOURCE_EXHAUSTED|exceeded your current quota)/i.test(stderr)) { j.quotaHit = true; quotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS; fatal = 'Google API 429 (quota/rate limit). Paused until ' + new Date(quotaBlockedUntil).toISOString(); emit('QUOTA', fatal, j.id); stopTree(child); } });
  child.on('error', e => { failed = true; fatal = (e && e.code === 'ENOENT') ? 'Gemini CLI not found ("' + (j.binary || 'gemini') + '"). Install it and sign in once in Termux, then retry. See README.' : 'CLI error: ' + e.message; });
  await new Promise(resolve => child.on('close', (code, signal) => {
    clearTimeout(timer); if (buf) parseLine(buf);
    emit('EXIT', 'code=' + code + ' init=' + initSeen + ' result=' + resultSeen + ' chars=' + text.length, j.id);
    if (!j.finished) {
      if (j.cancelled) complete(j, 'cancelled', 'Manually cancelled');
      else if (j.quotaHit) complete(j, 'quota_exceeded', fatal);
      else if (code !== 0 || failed || fatal) complete(j, 'error', fatal || ('Exit ' + code + '; ' + stderr.slice(0, 300)));
      else if (!text.trim()) complete(j, 'error', 'CLI finished without an answer');
      else if (j.kind === 'basic' && !text.includes('SYNTH_GEMINI_OK')) complete(j, 'error', 'Basic test: check word missing');
      else { j.response = text; complete(j, 'success'); }
    }
    resolve();
  }));
}

const TEST_PROMPTS = { basic: 'Reply with only the word SYNTH_GEMINI_OK.' };

function categorize(j) { return j.status === 'success' ? { ok: true, model: j.reportedModel || j.model || 'auto', response: j.response, stats: j.stats || {}, elapsedMs: j.elapsedMs, jobId: j.id, tools: j.tools } : { ok: false, error: j.error || j.status, status: j.status, jobId: j.id, elapsedMs: j.elapsedMs }; }

const APP_DEF = {
  onSetup(body) { // set defaults at setup
    const c = { binary: ['gemini', 'synth-gemini'].includes(body.binary) ? body.binary : 'gemini', model: typeof body.model === 'string' ? body.model : '', timeoutMs: Number(body.timeoutMs) || DEFAULTS.timeoutMs };
    try { return validGwConfig(c); } catch (e) { return DEFAULTS; }
  },
  async status() {
    const c = cfgNow();
    return { config: c, queue: queue.length, active: active ? info(active) : null, quotaUntil: Date.now() < quotaBlockedUntil ? new Date(quotaBlockedUntil).toISOString() : null, recent: events.slice(-12), jobs: Array.from(jobs.values()).slice(-10).reverse().map(info) };
  },
  async routes(ctx) {
    const { req, res, method, pathname, url, json, readBody } = ctx;

    // SSE-Events (GET)
    if (method === 'GET' && pathname === '/v1/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(': connected\n\n'); listeners.add(res);
      for (const ev of events.slice(-40)) res.write('data: ' + JSON.stringify(ev) + '\n\n');
      const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) {} }, 15000);
      req.on('close', () => { clearInterval(hb); listeners.delete(res); });
      return true;
    }
    // compat aliases + read access
    if (method === 'GET' && (pathname === '/v1/status')) { json(res, 200, await this.status()); return true; }
    if (method === 'GET' && pathname === '/v1/config') { json(res, 200, { ok: true, config: cfgNow() }); return true; }
    if (method === 'GET' && pathname === '/v1/jobs') { json(res, 200, { ok: true, jobs: Array.from(jobs.values()).slice(-30).reverse().map(info) }); return true; }
    if (method === 'GET' && /^\/v1\/jobs\/G-[\w-]+$/.test(pathname)) { const j = jobs.get(pathname.split('/').pop()); json(res, j ? 200 : 404, j ? { ok: true, job: info(j) } : { ok: false, message: 'Job not found' }); return true; }

    // mutating (token already checked by the kit)
    if (method === 'POST' && pathname === '/v1/config') { const d = await readBody(req) || {}; try { const merged = validGwConfig(Object.assign({}, cfgNow(), d)); const full = Object.assign({}, app.loadConfig(), merged); app.saveConfig(full); json(res, 200, { ok: true, config: merged }); } catch (e) { json(res, 400, { ok: false, message: e.message }); } return true; }
    if (method === 'POST' && pathname === '/v1/ask') { const d = await readBody(req) || {}; try { const j = makeJob(d.prompt || '', { kind: 'ask', model: d.model }); if (d.async === true) { json(res, 202, { ok: true, jobId: j.id, status: 'queued' }); return true; } const out = await waitJob(j); json(res, out.status === 'success' ? 200 : out.status === 'quota_exceeded' ? 429 : 504, categorize(out)); } catch (e) { json(res, 400, { ok: false, message: e.message }); } return true; }
    if (method === 'POST' && pathname === '/v1/tests') { const d = await readBody(req) || {}; if (d.test !== 'basic') { json(res, 400, { ok: false, message: 'Test must be basic' }); return true; } const j = makeJob(TEST_PROMPTS.basic, { kind: 'basic' }); json(res, 202, { ok: true, jobId: j.id }); return true; }
    if (method === 'POST' && /^\/v1\/jobs\/G-[\w-]+\/cancel$/.test(pathname)) { const id = pathname.split('/')[3]; const j = jobs.get(id); if (!j) { json(res, 404, { ok: false, message: 'unknown' }); return true; } if (j.status === 'queued') { const n = queue.indexOf(j); if (n >= 0) queue.splice(n, 1); j.t0 = Date.now(); complete(j, 'cancelled', 'cancelled before start'); } else if (j.status === 'running') { j.cancelled = true; if (j.child) stopTree(j.child); } json(res, 200, { ok: true, status: j.status }); return true; }

    return false;
  }
};

if (require.main === module) app.serve(APP_DEF);
module.exports = { APP_DEF };
