#!/bin/bash
# Uso: tools/publish.sh file1 [file2...]
# Il token HA viene aggiunto dal segreto di rete dell'ambiente (HA_TOKEN_FILE opzionale).
# Fa scaricare a Home Assistant (integrazione Downloader, cartella www) i file
# del commit corrente da raw.githubusercontent.com in /config/www/casa/.
set -e
cd "$(dirname "$0")/.."
HA_URL=${HA_URL:-https://cpqkxpvcggfgshzqdylkk74yvyoyajwa.ui.nabu.casa}
AUTH=(); [ -n "$HA_TOKEN_FILE" ] && AUTH=(-H "Authorization: Bearer $(cat "$HA_TOKEN_FILE")")
SHA=$(git rev-parse HEAD)
for f in "$@"; do
  curl -s -o /dev/null -w "$f -> %{http_code}\n" -X POST "${AUTH[@]}" -H "Content-Type: application/json" \
    -d "{\"url\":\"https://raw.githubusercontent.com/giorgiopasto86/Nido/$SHA/$f\",\"subdir\":\"casa\",\"filename\":\"$f\",\"overwrite\":true}" \
    "$HA_URL/api/services/downloader/download_file"
done
for i in $(seq 1 30); do sleep 2; ok=1
  for f in "$@"; do curl -s "$HA_URL/local/casa/$f?x=$RANDOM$i" -o /tmp/.nido_chk; cmp -s /tmp/.nido_chk "$f" || ok=0; done
  [ $ok = 1 ] && { echo "VERIFICATO: file online identici al commit $SHA"; exit 0; }
done
echo "NON VERIFICATO"; exit 1
