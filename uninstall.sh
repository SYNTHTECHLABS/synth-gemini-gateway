#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.GEMINI GATEWAY — uninstall (program only; --purge also deletes user data).
set -Eeuo pipefail
SLUG="gemini-gateway"
ENVP="SYNTH_$(echo "$SLUG" | tr 'a-z-' 'A-Z_')"
APP_DIR="$(eval echo \${${ENVP}_APP_DIR:-$HOME/synth/apps/$SLUG})"
DATA_DIR="$(eval echo \${${ENVP}_DATA_DIR:-$HOME/.local/share/synth/$SLUG})"
CONFIG_DIR="$(eval echo \${${ENVP}_CONFIG_DIR:-$HOME/.config/synth/$SLUG})"
BIN="$HOME/.local/bin/synth-$SLUG"; PURGE=0; [ "${1:-}" = "--purge" ] && PURGE=1
[ -x "$APP_DIR/scripts/synth-$SLUG" ] && "$APP_DIR/scripts/synth-$SLUG" stop 2>/dev/null || true
rm -f "$BIN"; rm -rf "$APP_DIR"; echo "Program removed: $APP_DIR"
if [ "$PURGE" = 1 ]; then rm -rf "$DATA_DIR" "$CONFIG_DIR"; echo "User data removed."; else echo "User data kept: $DATA_DIR , $CONFIG_DIR (--purge deletes it)"; fi
