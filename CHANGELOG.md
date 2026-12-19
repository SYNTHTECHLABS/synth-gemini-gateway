# Changelog — SYNTH.GEMINI GATEWAY

## [0.1.1] — 2026-12-19

### Fixed
- **Finishing the setup wizard now takes effect immediately.** The shared server core read the config only once at start, so after the wizard the app stayed in setup mode (all routes answered "Setup required") until a manual restart. Config is now re-read per request (a port change still needs a restart). New regression test `tests/setup-live.sh`, run in CI.
- Missing Gemini CLI now gives a clear message instead of `spawn gemini ENOENT`.
- README status now states what was actually tested.

## [0.1.0] — 2026-12-09 — DRAFT/BETA
First blueprint build, derived from the production `synth-gemini-gateway-v020` (v0.2.1), ported to `synth-kit.js` (the shared SYNTH standard).

### New/changed
- Server core from `synth-kit.js` (config/token/auth/HTTP/health/status/static).
- `/api/v1/health|status` as the standard; `/v1/ask`, `/v1/jobs`, `/v1/config`, `/v1/events`, `/v1/tests` kept as compatibility routes.
- **Token requirement** added on write endpoints (previously only localhost+origin).
- Job queue, stream-json parser, 429 cooldown, cancel carried over.
- Web dashboard (prompt/answer/jobs), CLI, installer, smoke test with fake CLI.

### Open
- Real Gemini device test (account/quota/model/web search), reboot/autostart, license/visibility.
