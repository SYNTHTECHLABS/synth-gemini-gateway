'use strict';
/*
 * synth-kit — shared, dependency-free server core for SYNTH.UNIVERSE apps.
 * Provides: paths (per slug), config+token, auth (token+origin), HTTP helpers,
 * setup mode, /api/v1/health & /api/v1/status, static web/ serving.
 * Each app supplies only its domain routes.
 *
 * Usage:
 *   const kit = require('./synth-kit');
 *   const app = kit.create({ slug:'gemini-gateway', name:'SYNTH.GEMINI GATEWAY', version:'0.1.0', defaultPort:4911, webDir:__dirname+'/../web' });
 *   app.serve({ status: async()=>({...}), onSetup:(body,cfg)=>({...}), routes: async(ctx)=>{ ...; return true|false } });
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

function create(opts) {
  const SLUG = opts.slug;
  const NAME = opts.name;
  const VERSION = opts.version || '0.1.0';
  const DEFAULT_PORT = opts.defaultPort || 3000;
  const WEB_DIR = opts.webDir || path.join(__dirname, '..', 'web');
  const ENV = s => 'SYNTH_' + SLUG.toUpperCase().replace(/[^A-Z0-9]/g, '_') + '_' + s;

  const HOME = os.homedir();
  const CONFIG_DIR = process.env[ENV('CONFIG_DIR')] || path.join(HOME, '.config', 'synth', SLUG);
  const DATA_DIR = process.env[ENV('DATA_DIR')] || path.join(HOME, '.local', 'share', 'synth', SLUG);
  const LOG_DIR = path.join(DATA_DIR, 'logs');
  const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
  for (const d of [CONFIG_DIR, DATA_DIR, LOG_DIR]) { try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); } catch (e) {} }

  const nowIso = () => new Date().toISOString();
  function readJson(file, fb) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fb; } }
  function writeJson(file, obj, mode) { const t = file + '.tmp'; fs.writeFileSync(t, JSON.stringify(obj, null, 2), { mode: mode || 0o600 }); fs.renameSync(t, file); }
  const loadConfig = () => readJson(CONFIG_FILE, null);
  const saveConfig = c => writeJson(CONFIG_FILE, c, 0o600);
  const makeToken = () => crypto.randomBytes(24).toString('hex');

  function json(res, code, obj) { const b = JSON.stringify(obj); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(b); }
  function sendFile(res, file, type) { try { const buf = fs.readFileSync(file); res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' }); res.end(buf); } catch (e) { json(res, 404, { ok: false, message: 'not found' }); } }
  function readBody(req, limit) { return new Promise(r => { let raw = '', n = 0; const max = limit || 512 * 1024; req.on('data', d => { n += d.length; if (n > max) req.destroy(); else raw += d; }); req.on('end', () => { try { r(JSON.parse(raw || '{}')); } catch (e) { r(null); } }); req.on('error', () => r(null)); }); }

  function tokenOk(provided, expected) { if (!provided || !expected) return false; const a = Buffer.from(String(provided)), b = Buffer.from(String(expected)); if (a.length !== b.length) return false; try { return crypto.timingSafeEqual(a, b); } catch (e) { return false; } }
  function originOk(req, port) { const o = req.headers.origin; if (!o) return true; try { const u = new URL(o); return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && String(u.port || '') === String(port); } catch (e) { return false; } }

  const MIME = { '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
  function serveAsset(res, pathname) { const rel = pathname.replace(/^\/web\//, '').replace(/\.\./g, ''); const f = path.join(WEB_DIR, rel); sendFile(res, f, MIME[path.extname(f).toLowerCase()] || 'application/octet-stream'); }

  function serve(appDef) {
    // Config is re-read on every request so finishing the setup wizard takes effect immediately (only a port change needs a restart).
    const bootCfg = loadConfig();
    const PORT = Number((bootCfg && bootCfg.port) || process.env[ENV('PORT')] || DEFAULT_PORT);
    const HOST = (bootCfg && bootCfg.bind) || '127.0.0.1';
    const bootSetup = !bootCfg || !bootCfg.token;

    const handler = async (req, res) => {
      const cfg = loadConfig();
      const setupMode = !cfg || !cfg.token;
      let u; try { u = new URL(req.url, 'http://' + HOST + ':' + PORT); } catch (e) { return json(res, 400, { ok: false }); }
      const p = u.pathname, method = req.method;

      if (method === 'GET' && p === '/api/v1/health')
        return json(res, 200, { ok: true, app: NAME, version: VERSION, setup: setupMode });

      if (setupMode) {
        if (method === 'GET' && (p === '/' || p === '/setup')) return sendFile(res, path.join(WEB_DIR, 'setup.html'), 'text/html; charset=utf-8');
        if (method === 'POST' && p === '/api/v1/setup') {
          if (!originOk(req, PORT)) return json(res, 403, { ok: false, message: 'Origin rejected' });
          const body = await readBody(req); if (!body) return json(res, 400, { ok: false, message: 'invalid body' });
          const token = makeToken();
          let newCfg = { schema: 'synth-' + SLUG + '-config/1', port: Number(body.port) || PORT, bind: '127.0.0.1', token, created: nowIso() };
          if (appDef.onSetup) { try { newCfg = Object.assign(newCfg, appDef.onSetup(body, newCfg) || {}); } catch (e) {} }
          saveConfig(newCfg);
          return json(res, 200, { ok: true, token, port: newCfg.port, message: 'Setup complete.' });
        }
        if (p.startsWith('/web/')) return serveAsset(res, p);
        return json(res, 503, { ok: false, message: 'Setup required. Open / in the browser.' });
      }

      // auth gate for mutating methods
      const requireAuth = () => {
        if (!originOk(req, PORT)) { json(res, 403, { ok: false, message: 'Origin rejected' }); return false; }
        const tok = req.headers['x-synth-token'] || u.searchParams.get('token');
        if (!tokenOk(tok, cfg.token)) { json(res, 401, { ok: false, message: 'Token missing or wrong' }); return false; }
        return true;
      };
      if (method !== 'GET' && !requireAuth()) return;

      if (method === 'GET' && p === '/') return sendFile(res, path.join(WEB_DIR, 'dashboard.html'), 'text/html; charset=utf-8');
      if (method === 'GET' && p === '/api/v1/status') { const s = appDef.status ? await appDef.status() : {}; return json(res, 200, Object.assign({ app: NAME, version: VERSION, time: nowIso() }, s)); }
      if (p.startsWith('/web/')) return serveAsset(res, p);

      // app's own routes
      if (appDef.routes) {
        const handled = await appDef.routes({ req, res, url: u, method, pathname: p, config: cfg, json, sendFile, readBody, LOG_DIR, DATA_DIR });
        if (handled) return;
      }
      return json(res, 404, { ok: false, message: 'not found' });
    };

    http.createServer(handler).listen(PORT, HOST, () => {
      console.log('=== ' + NAME + ' v' + VERSION + (bootSetup ? ' [SETUP]' : '') + ' === http://127.0.0.1:' + PORT + '/  (data: ' + DATA_DIR + ')');
    });
  }

  return { SLUG, NAME, VERSION, DEFAULT_PORT, HOME, CONFIG_DIR, DATA_DIR, LOG_DIR, CONFIG_FILE, WEB_DIR,
    nowIso, readJson, writeJson, loadConfig, saveConfig, makeToken, json, sendFile, readBody, tokenOk, originOk, serve };
}

module.exports = { create };
