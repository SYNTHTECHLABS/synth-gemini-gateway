# Installing and authenticating the Gemini CLI

SYNTH.GEMINI GATEWAY does **not** talk to Google directly and stores **no API
keys**. It is a safe local wrapper that runs the **Gemini CLI** you install and
sign in to yourself. If the CLI is not present and authenticated, the gateway
has nothing to call.

The gateway invokes the CLI like this (read-only, no file changes):

```
gemini --approval-mode plan --output-format stream-json [--model <model>] -p "<your prompt>"
```

So three things must be true on this device:
1. a `gemini` binary is on the `PATH`,
2. it is signed in / authorized, and
3. your CLI version understands `--approval-mode plan` and
   `--output-format stream-json`.

---

## 1. Install the Gemini CLI (Termux)

You need Node.js first (the gateway needs it too):

```bash
pkg install nodejs
```

Then install the official Gemini CLI globally (follow Google's current
instructions for the exact package name/version):

```bash
npm install -g @google/gemini-cli
```

Check it is on the `PATH`:

```bash
which gemini
gemini --version
```

> The gateway only accepts the binary name `gemini` or `synth-gemini`
> (set in **Settings**). If you install under a different name, create a
> `synth-gemini` wrapper on your `PATH` that calls it.

---

## 2. Authenticate

Sign in once, the way Google's CLI documents it — typically either:

- an interactive Google sign-in (OAuth) the first time you run `gemini`, or
- an API key exported in your shell, e.g. in `~/.bashrc`:
  ```bash
  export GEMINI_API_KEY="…your key…"
  ```

Whichever you use, the credential lives in **the CLI's own config / your
environment** — never in this gateway. The gateway's `.gitignore` and setup do
not read, copy or store it.

---

## 3. Verify the CLI works on its own

Before starting the gateway, confirm the exact command the gateway uses:

```bash
gemini --approval-mode plan --output-format stream-json -p "say hello in one word"
```

You should get streaming JSON output and a clean exit. If this fails
(not found, not authorized, unknown flag), fix it here first — the gateway
cannot fix CLI setup for you; it only queues and runs this command.

---

## 4. Point the gateway at it

In the gateway **Setup / Settings**:

- **binary**: `gemini` (or `synth-gemini`)
- **model**: leave empty for the CLI default, or set one (e.g. a specific
  Gemini model your account can use)
- **timeout**: default 90 s; raise it for long prompts

The gateway always runs in **plan mode** (`--approval-mode plan`), which is
read-only — it will not let the model modify files. A 429 from the API triggers
an automatic cool-down; the queue holds at most 15 jobs.

---

## Troubleshooting

- **`binary must be gemini or synth-gemini`** → the Settings value is something
  else; use one of those two names (wrap your binary as `synth-gemini` if needed).
- **Job fails immediately with "not found"** → `gemini` is not on the `PATH` for
  the user running the gateway. Re-check `which gemini`.
- **Auth errors** → run the verify command in Section 3 directly; the problem is
  in the CLI's sign-in, not the gateway.
- **Unknown-flag errors** → your CLI version is too old/new for
  `--output-format stream-json`; update it per Google's docs.
