#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.GEMINI GATEWAY — smoke test with a fake CLI (no real Gemini call).
# Covers: setup → token requirement → /v1/ask (fake returns SYNTH_GEMINI_OK) → status.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="$HERE/src/server.js"
TMP="$(mktemp -d "${TMPDIR:-$HOME/.cache}/gw-smoke.XXXXXX")"
export SYNTH_GEMINI_GATEWAY_CONFIG_DIR="$TMP/config"
export SYNTH_GEMINI_GATEWAY_DATA_DIR="$TMP/data"
PORT=$(node -e "const n=require('net');const s=n.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>console.log(p))})"); FAIL=0
pass(){ echo "  ✓ $*"; }; fail(){ echo "  ✗ $*"; FAIL=1; }
wait_port(){ for i in $(seq 1 30); do curl -s -m1 "http://127.0.0.1:$1/api/v1/health" >/dev/null 2>&1 && return 0; node -e "setTimeout(function(){},300)" 2>/dev/null; done; return 1; }

# create fake Gemini CLI (correct interpreter path for Termux/CI)
NODE="$(command -v node)"
mkdir -p "$TMP/bin"
cat > "$TMP/bin/gemini" <<EOF
#!$NODE
// Fake Gemini CLI: ignores the prompt, returns valid stream-json.
process.stdout.write(JSON.stringify({type:'init',model:'fake-model'})+'\n');
process.stdout.write(JSON.stringify({type:'message',role:'assistant',content:'SYNTH_GEMINI_OK'})+'\n');
process.stdout.write(JSON.stringify({type:'result',status:'success',stats:{tokens:1}})+'\n');
process.exit(0);
EOF
chmod +x "$TMP/bin/gemini"
export PATH="$TMP/bin:$PATH"

echo "== GEMINI GATEWAY Smoke =="; echo "tmp: $TMP"
SYNTH_GEMINI_GATEWAY_PORT=$PORT setsid nohup node "$SERVER" >"$TMP/s1.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "Start"; cat "$TMP/s1.log"; kill $SRV 2>/dev/null; exit 1; }
curl -s "http://127.0.0.1:$PORT/api/v1/health" | grep -q '"setup":true' && pass "Setup mode" || fail "setup flag"

R=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/setup" -H 'Content-Type: application/json' -d "{\"port\":$PORT,\"binary\":\"gemini\",\"model\":\"\",\"timeoutMs\":30000}")
TOKEN=$(echo "$R" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).token)}catch(e){console.log('')}})")
[ -n "$TOKEN" ] && pass "Setup token" || fail "no token"

kill $SRV 2>/dev/null; node -e "setTimeout(function(){},500)" 2>/dev/null
SYNTH_GEMINI_GATEWAY_PORT=$PORT PATH="$TMP/bin:$PATH" setsid nohup node "$SERVER" >"$TMP/s2.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "restart"; cat "$TMP/s2.log"; kill $SRV 2>/dev/null; exit 1; }
curl -s "http://127.0.0.1:$PORT/api/v1/health" | grep -q '"setup":false' && pass "Normal operation" || fail "not normal"

C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:$PORT/v1/ask" -H 'Content-Type: application/json' -d '{"prompt":"hi"}')
[ "$C" = "401" ] && pass "/v1/ask without token → 401" || fail "/v1/ask without token = $C"

A=$(curl -s -X POST "http://127.0.0.1:$PORT/v1/ask" -H "X-Synth-Token: $TOKEN" -H 'Content-Type: application/json' -d '{"prompt":"sag OK"}')
echo "$A" | grep -q '"ok":true' && echo "$A" | grep -q 'SYNTH_GEMINI_OK' && pass "/v1/ask returns answer (fake)" || fail "/v1/ask answer: $(echo "$A" | head -c 160)"

curl -s "http://127.0.0.1:$PORT/api/v1/status" | grep -q '"queue"' && pass "/api/v1/status ok" || fail "status"

kill $SRV 2>/dev/null; rm -rf "$TMP"
echo "========================"
[ "$FAIL" = 0 ] && { echo "ALL TESTS PASSED"; exit 0; } || { echo "FAILED"; exit 1; }
