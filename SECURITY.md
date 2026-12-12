# Security — SYNTH.GEMINI GATEWAY

## Safeguards (implemented)
| Risk | Measure |
|---|---|
| Arbitrary command execution | **Binary allowlist** `gemini`/`synth-gemini` only; invoked as argv via `spawn`, no shell. |
| Unauthorized use | Write endpoints (`/v1/ask`, `/v1/config`, `/v1/tests`, cancel) require a **token** (`X-Synth-Token`, timing-safe). |
| CSRF from the browser | Origin check: only `127.0.0.1`/`localhost` on the app's own port. |
| Resource abuse | Prompt ≤ 30k, output ≤ 2 MB, queue ≤ 15, configurable timeout, SIGKILL grace period. |
| File side effects | Default mode `--approval-mode plan` (read-only). |
| API limit | 429/RESOURCE_EXHAUSTED detection → global cooldown instead of hammering on. |
| Secrets | The gateway stores **no** API keys; auth goes through the CLI/user account. Config (incl. token) 0600, outside the webroot. |

## Limits
- No TLS (pure loopback). No external access intended.
- Cloud usage of the CLI may incur costs/quotas — the user's responsibility; no quota circumvention.
- Token in the browser's localStorage (device = trust boundary).

## Before release
Secret scan including history; no real prompts/answers/logs in demos; Gemini CLI terms in THIRD_PARTY_NOTICES.
