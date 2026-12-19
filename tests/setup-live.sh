#!/data/data/com.termux/files/usr/bin/bash
# Regression test: finishing the setup wizard must take effect WITHOUT restarting the server.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SLUG="$(basename "$HERE" | sed 's/^synth-//')"
PFX="SYNTH_$(echo "$SLUG" | tr 'a-z-' 'A-Z_')"
SERVER="$HERE/src/server.js"; [ -f "$SERVER" ] || SERVER="$HERE/src/control-server.js"
BASE="${TMPDIR:-$HOME/.cache}"; mkdir -p "$BASE"
TMP="$(mktemp -d "$BASE/synth-setuplive.XXXXXX")"
PORT=$(node -e "const n=require('net');const s=n.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>console.log(p))})")
export "${PFX}_CONFIG_DIR=$TMP/config" "${PFX}_DATA_DIR=$TMP/data" "${PFX}_PORT=$PORT"
setsid nohup node "$SERVER" >"$TMP/s.log" 2>&1 < /dev/null & SRV=$!
for i in $(seq 1 30); do curl -s -m1 "http://127.0.0.1:$PORT/api/v1/health" >/dev/null 2>&1 && break; node -e "setTimeout(function(){},300)"; done
A=$(curl -s "http://127.0.0.1:$PORT/api/v1/health" | grep -c '"setup":true')
curl -s -X POST "http://127.0.0.1:$PORT/api/v1/setup" -H 'Content-Type: application/json' -d "{\"port\":$PORT}" >/dev/null
B=$(curl -s "http://127.0.0.1:$PORT/api/v1/health" | grep -c '"setup":false')
kill $SRV 2>/dev/null; rm -rf "$TMP"
if [ "$A" = 1 ] && [ "$B" = 1 ]; then echo "  ✓ setup takes effect without restart"; exit 0; else echo "  ✗ setup needs a restart (before=$A after=$B)"; exit 1; fi
