#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.GEMINI GATEWAY — update (code backup + rollback on syntax error; user data untouched).
set -Eeuo pipefail
SLUG="gemini-gateway"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENVP="SYNTH_$(echo "$SLUG" | tr 'a-z-' 'A-Z_')"
APP_DIR="$(eval echo \${${ENVP}_APP_DIR:-$HOME/synth/apps/$SLUG})"
[ -d "$APP_DIR" ] || { echo "Not installed."; exit 1; }
BK="$APP_DIR/../$SLUG.backup-$(date +%Y%m%d-%H%M%S)"; cp -R "$APP_DIR" "$BK"; echo "Backup: $BK"
WAS=0; "$APP_DIR/scripts/synth-$SLUG" status 2>/dev/null | grep -q RUNNING && { WAS=1; "$APP_DIR/scripts/synth-$SLUG" stop; }
for d in src web scripts demo tests docs; do [ -d "$SRC/$d" ] && { rm -rf "$APP_DIR/$d"; mkdir -p "$APP_DIR/$d"; cp -R "$SRC/$d/." "$APP_DIR/$d/"; }; done
for f in synth-app.yaml config.example.json README.md BLUEPRINT.md SECURITY.md CHANGELOG.md THIRD_PARTY_NOTICES.md; do [ -f "$SRC/$f" ] && cp "$SRC/$f" "$APP_DIR/"; done
chmod +x "$APP_DIR/scripts/synth-$SLUG" 2>/dev/null || true
if node -e "require('$APP_DIR/src/server.js')" >/dev/null 2>&1; then echo "Update OK."; else echo "ERROR → rollback"; rm -rf "$APP_DIR"; mv "$BK" "$APP_DIR"; fi
[ "$WAS" = 1 ] && "$APP_DIR/scripts/synth-$SLUG" start || true
