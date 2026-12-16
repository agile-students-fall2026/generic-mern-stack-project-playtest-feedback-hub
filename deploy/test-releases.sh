#!/usr/bin/env bash
# Exercise the installed release script against a local Git remote, without
# connecting to production, needing credentials or starting Docker containers.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp"/{bin,host,repo}
cp deploy/release.sh "$tmp/host/"
./deploy/approved-files.sh > "$tmp/host/approved.sha256"
git ls-files -z -- .github/workflows/ci.yml compose.yaml front-end back-end |
  tar --null -T - -cf - | tar -x -C "$tmp/repo"
git init -q -b master "$tmp/repo"
git init -q --bare "$tmp/host/source.git"

# Only rewrite the fixed upstream URL for these child processes.
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0="url.file://$tmp/repo.insteadOf"
export GIT_CONFIG_VALUE_0=https://github.com/agile-students-fall2026/generic-mern-stack-project-playtest-feedback-hub.git
export PATH="$tmp/bin:$PATH"
cat > "$tmp/bin/curl" <<'CURL'
#!/usr/bin/env bash
case "$*" in
  *api.github.com*) cat runs.json ;;
  */api/health) echo '{"status":"ok","database":"connected"}' ;;
  */projects) echo '<div id="root"></div>' ;;
  *) exit 1 ;;
esac
CURL
cat > "$tmp/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
case " $* " in
  *" build "*) echo "$RELEASE" >> builds ;;
  *" up "*)
    echo "$RELEASE" >> activations
    [[ $RELEASE != "${FAIL_RELEASE:-}" ]] ;;
esac
DOCKER
chmod +x "$tmp/bin/"*
cd "$tmp/host"
echo localhost > hostname
echo "fixture" > api.env
commit() {
  git -C ../repo add .
  git -C ../repo -c user.name=Test -c user.email=test@example.com commit --allow-empty -qm fixture
  git -C ../repo rev-parse HEAD
}
result() {
  jq -n --arg sha "$1" --arg outcome "$2" '{
    workflow_runs: [{head_sha: $sha, head_branch:"master", event:"push",
      head_repository:{full_name:"agile-students-fall2026/generic-mern-stack-project-playtest-feedback-hub"},
      status:"completed", conclusion:$outcome}]}' > runs.json
}

first=$(commit)
result "$first" failure
./release.sh
result "unrelated" success
./release.sh
[[ ! -e builds && ! -e current ]]
result "$first" success
./release.sh
./release.sh
[[ $(cat current) == "$first" && $(wc -l < builds) == 1 ]]
[[ ! -f releases/$first/back-end/deleteFeedback.js ]]
second=$(commit)
result "$second" success
FAIL_RELEASE="$second" ./release.sh && exit 1
[[ -f paused && $(cat current) == "$first" && $(tail -1 activations) == "$first" ]]
./release.sh
[[ $(wc -l < builds) == 2 ]]
rm paused
./release.sh
[[ $(cat current) == "$second" && $(cat previous) == "$first" ]]
./release.sh --rollback
[[ $(cat current) == "$first" && -e paused ]]
rm paused
echo '# changed compose policy' >> ../repo/compose.yaml
third=$(commit)
result "$third" success
./release.sh && exit 1
[[ $(wc -l < builds) == 3 && $(cat current) == "$first" ]]
echo 'CI gating, idempotence, pause, automatic and manual rollback, and policy checks passed.'
