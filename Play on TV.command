#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -d node_modules/ws || ! -d node_modules/three ]]; then
 npm ci --omit=dev || exit 1
fi
export PORT=${PORT:-4185}
node server.js &
gamepid=$!
trap 'kill "$gamepid" 2>/dev/null' EXIT
sleep 1
if kill -0 "$gamepid" 2>/dev/null; then
 open "http://localhost:$PORT/tv.html"
 wait "$gamepid"
fi
