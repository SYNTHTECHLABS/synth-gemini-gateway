#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.GEMINI GATEWAY — installer (idempotent, Termux/Android). The gemini-gateway/SYNTH.GEMINI GATEWAY placeholders are replaced by new-app.sh.
set -Eeuo pipefail
SLUG="gemini-gateway"; NAME="SYNTH.GEMINI GATEWAY"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENVP="SYNTH_$(echo "$SLUG" | tr 'a-z-' 'A-Z_')"
APP_DIR="$(eval echo \${${ENVP}_APP_DIR:-$HOME/synth/apps/$SLUG})"
BIN_DIR="$HOME/.local/bin"; START=0; [ "${1:-}" = "--start" ] && START=1
say(){ printf '  %s\n' "$*"; }
echo "== $NAME · installation =="
command -v node >/dev/null 2>&1 || { echo "ERROR: node missing (pkg install nodejs)"; exit 1; }
say "node: $(node -v)"
mkdir -p "$APP_DIR"
for d in src web scripts demo tests docs; do [ -d "$SRC/$d" ] && { mkdir -p "$APP_DIR/$d"; cp -R "$SRC/$d/." "$APP_DIR/$d/"; }; done
for f in synth-app.yaml config.example.json README.md BLUEPRINT.md SECURITY.md CHANGELOG.md THIRD_PARTY_NOTICES.md; do [ -f "$SRC/$f" ] && cp "$SRC/$f" "$APP_DIR/"; done
chmod +x "$APP_DIR/scripts/synth-$SLUG" 2>/dev/null || true
mkdir -p "$BIN_DIR"; ln -sf "$APP_DIR/scripts/synth-$SLUG" "$BIN_DIR/synth-$SLUG"
say "installed: $APP_DIR"; say "CLI: $BIN_DIR/synth-$SLUG"
node -e "require('$APP_DIR/src/server.js')" >/dev/null 2>&1 && say "syntax: OK" || { echo "ERROR: syntax"; exit 1; }
if [ "$START" = 1 ]; then "$APP_DIR/scripts/synth-$SLUG" start; else echo " → synth-$SLUG start  (then open the browser for setup)"; fi
