<p align="left"><a href="https://synthtechlabs.github.io/"><img src="docs/logo.png" width="84" alt="SYNTH Tech Labs"></a></p>

# SYNTH.GEMINI GATEWAY

**Project page:** [synthtechlabs.github.io/projects/gemini-gateway](https://synthtechlabs.github.io/projects/gemini-gateway/) · **All SYNTH.UNIVERSE tools:** [synthtechlabs.github.io](https://synthtechlabs.github.io/) · **Help:** [support](https://synthtechlabs.github.io/support/)

**Local AI API Gateway** — one shared local HTTP interface for AI tasks across all your pipelines, instead of wiring every tool to the Gemini CLI separately.

> Part of **SYNTH.UNIVERSE** · Status: **ALPHA** — installed and set up through the SYNTH.CONTROL launcher on a Galaxy Fold 7 (Termux, Node 24); queue, status and error handling work. A real answer needs your own installed and signed-in Gemini CLI, which was not part of the test run. Screenshots to follow.

The **Gemini CLI must be installed and authenticated by the user** — it is not bundled with this project. The gateway **stores no API keys**; authentication lives entirely in the user's CLI login.

See [docs/GEMINI-CLI.md](docs/GEMINI-CLI.md) to install and authenticate the Gemini CLI.

## What it does
- `POST /v1/ask` takes a prompt, puts it in a **queue**, calls the **Gemini CLI**, and returns the answer as JSON.
- Web dashboard: submit a prompt, see the answer, jobs/queue, self-test, live events.
- **Default mode `--approval-mode plan`** → read-only, changes no files.
- Pure Node, **no npm dependencies**.

## Requirements
- Android + Termux, Node ≥ 18.
- **Gemini CLI** installed and authenticated by the user themselves (`gemini` or `synth-gemini` on PATH). Cloud usage may incur costs/quotas — that is the user's responsibility.

## Installation
```bash
bash install.sh
synth-gemini-gateway start
# Browser: http://127.0.0.1:4911/  → setup (binary, model, timeout, token)
```

## Usage
- Dashboard `http://127.0.0.1:4911/`.
- CLI: `synth-gemini-gateway start|stop|restart|status|doctor|logs`.
- API (token in header `X-Synth-Token` for write calls):
  ```
  POST /v1/ask        {prompt, async?, model?}
  POST /v1/tests      {test:"basic"}
  GET  /v1/jobs       GET /v1/jobs/:id      POST /v1/jobs/:id/cancel
  GET/POST /v1/config GET /v1/events (SSE)
  GET  /api/v1/health /api/v1/status
  ```

## Security
Loopback binding · token + origin check for write calls · binary **allowlist** (`gemini`/`synth-gemini`, no arbitrary command) · argv `spawn` without a shell · prompt limit 30k · output limit 2 MB · 429/quota detection with cooldown. Keys are **never** stored by the gateway — the CLI uses the user's own login. See [SECURITY.md](SECURITY.md).

## Tests
```bash
bash tests/smoke.sh   # fake CLI: setup→token→/v1/ask→status  (green)
```

## Limits
- No API-key management in the gateway (by design) — auth is handled by the CLI.
- The actual model name/availability depends on the installed CLI + the account.
- Autostart via Termux:Boot is opt-in.

<!-- credits -->
## Credits

SYNTH.GEMINI GATEWAY builds on the work of these projects. Thank you!

- [Termux](https://termux.dev/) — Termux contributors
- [Node.js](https://nodejs.org/) — OpenJS Foundation
- [Gemini CLI](https://github.com/google-gemini/gemini-cli) — Google

All credits: [synthtechlabs.github.io/credits/](https://synthtechlabs.github.io/credits/). Names and logos belong to their owners; this project is independent and not affiliated with them.
<!-- /credits -->

## License
`pending` — see BLUEPRINT.md.
