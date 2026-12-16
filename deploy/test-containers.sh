#!/usr/bin/env bash
# Run in a fresh checkout on a disposable Docker host with ports 80/443 free.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -e back-end/.env || -e .env ]]; then
  echo "Use a clean checkout without environment files." >&2
  exit 1
fi
umask 077
tmp=$(mktemp -d)
TEST_SECRET=$(openssl rand -hex 32)
RELEASE="check-$(openssl rand -hex 6)"
export SITE_HOST=localhost TEST_SECRET RELEASE
stack=(docker compose -p "hub-$RELEASE" -f compose.yaml -f deploy/compose.test.yaml)
cleanup() {
  "${stack[@]}" down -v --rmi local || true
  rm -f "$tmp"/{ca,index,headers,session}
  rmdir "$tmp"
}
trap cleanup EXIT

"${stack[@]}" up --build -d --wait --wait-timeout 120
"${stack[@]}" exec -T web cat /data/caddy/pki/authorities/local/root.crt > "$tmp/ca"
base=https://localhost
get() { curl --max-time 15 -fsS --cacert "$tmp/ca" "$@"; }
[[ $(curl -sS -o /dev/null -w '%{redirect_url}' http://localhost/projects) == "$base/projects" ]]
get "$base/api/health" | jq -e '.database == "connected"' >/dev/null
get "$base/" > "$tmp/index"
grep -q 'id="root"' "$tmp/index"
get "$base/projects" | cmp - "$tmp/index"

account='{"email":"test@example.com","password":"test-password"}'
get --json "$account" "$base/api/auth/register" > /dev/null
get -D "$tmp/headers" -c "$tmp/session" --json "$account" "$base/api/auth/login" > /dev/null
for flag in HttpOnly Secure SameSite=Strict; do
  grep -qi "^set-cookie:.*$flag" "$tmp/headers"
done
get -b "$tmp/session" "$base/api/auth/me" | jq -e '.user.email == "test@example.com"' >/dev/null
code=$(curl -sS --cacert "$tmp/ca" -o /dev/null -w '%{http_code}' --json "$account" "$base/api/auth/forgot-password")
[[ $code == 404 ]]

project=$(get -b "$tmp/session" --json '{"name":"Playtest","developer":"Owner"}' "$base/api/projects")
id=$(jq -er '.id' <<< "$project")
[[ $(jq -er '.qrPath' <<< "$project") == "/feedback?game=$id" ]]
get "$base/feedback?game=$id" | cmp - "$tmp/index"
feedback="$base/api/projects/$id/feedback"
image=$(get -F 'feedback=Test image' -F 'category=Art' -F 'images=@front-end/public/logo.png;type=image/png' "$feedback" | jq -er '.images[0]')
[[ $image == /uploads/*.png ]]

# Recreate both containers and verify the original certificate, session and data.
"${stack[@]}" up -d --no-deps --force-recreate --wait --wait-timeout 90 api web
get -b "$tmp/session" "$feedback" | jq -e --arg path "$image" '.[0].images[0] == $path' >/dev/null
get "$base$image" | cmp - front-end/public/logo.png
echo 'HTTPS, routing, account, QR link, guest submission and persistence passed.'
