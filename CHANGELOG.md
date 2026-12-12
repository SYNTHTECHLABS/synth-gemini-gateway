# Changelog — SYNTH.GEMINI GATEWAY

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
