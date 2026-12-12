# BLUEPRINT — SYNTH.GEMINI GATEWAY

## In short
A local mediator between your pipelines and the Gemini CLI: one HTTP endpoint (`/v1/ask`) with a queue, status, and web UI. Target audience: anyone who uses AI across several tools and doesn't want to bind each one to the CLI separately.

## Problem / benefit
Coupling every pipeline to the Gemini CLI individually is error-prone (timeouts, parallel runs, quotas). The gateway serializes requests in a queue, detects 429/quota, delivers uniform JSON answers, and shows the history.

## Architecture
```
Pipeline/Browser ──HTTP(+Token)──► server.js (uses synth-kit.js)
                                      ├─ Config ~/.config/synth/gemini-gateway/config.json (binary,model,timeout,token;0600)
                                      ├─ Queue (max 15) ─► spawn(binary, --approval-mode plan --output-format stream-json -p …)
                                      └─ stream-json parser → {ok,response,model,stats}
```
The server core (config/token/auth/HTTP/health/status/static) comes from `synth-kit.js` (the shared SYNTH.UNIVERSE standard); only the Gemini-specific logic lives here.

## API
See README. `/v1/*` are compatibility paths (other pipelines use `/v1/ask`); `/api/v1/health|status` are the SYNTH standard. Write calls (POST/PUT) require a token + local origin.

## Data flow of a job
`queued → running (spawn CLI) → stream-json (init/message/tool_use/result) → success|error|timeout|quota_exceeded`. Prompt ≤ 30k characters, output ≤ 2 MB, timeout configurable (5–600 s).

## Tested
- `tests/smoke.sh` with a **fake CLI** (replaces `gemini` via PATH, returns valid stream-json): setup → token requirement (401) → `/v1/ask` → answer `SYNTH_GEMINI_OK` → status. **green (2026-12-09)**.
- Open: a real Gemini run on the device (account/quota/model), web-search tool, cancel under load, reboot/autostart.

## Limits / security
No key management (auth = CLI/user account). Default mode changes no files (`plan`). The binary allowlist prevents arbitrary commands. Details in SECURITY.md.

## License
`pending`. MIT/Apache-2.0 to be reviewed for our own (dependency-free) code; the Gemini CLI is an **external** dependency with its own terms and is not bundled.
