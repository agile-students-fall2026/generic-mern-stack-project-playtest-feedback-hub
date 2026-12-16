#!/usr/bin/env bash
# Install a reviewed copy outside the repository. Run in /opt/playtest.
set -euo pipefail
umask 077
repo=agile-students-fall2026/generic-mern-stack-project-playtest-feedback-hub
exec 9>release.lock
flock -n 9 || exit 0
SITE_HOST=$(cat hostname)
[[ $SITE_HOST =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ && -s api.env ]] || exit 1
export SITE_HOST
current=$(cat current 2>/dev/null || true)
[[ -z $current || $current =~ ^[0-9a-f]{40}$ ]] || exit 1

# The administrator approves the CI definition and container configuration
# separately. A new application commit cannot introduce a host mount or
# replace the deployment command by editing its Compose file.
verify_policy() {
  (cd "$1" && sha256sum --check --strict --quiet ../../approved.sha256)
}

compose() {
  RELEASE=$1 docker compose -p playtest-hub -f "releases/$1/compose.yaml" "${@:2}"
}

activate() {
  local sha=$1
  compose "$sha" up -d --no-build --wait --wait-timeout 120 || return 1
  for attempt in {1..12}; do
    if curl -fsS --max-time 5 --resolve "$SITE_HOST:443:127.0.0.1" "https://$SITE_HOST/api/health" |
        jq -e '.status == "ok" and .database == "connected"' >/dev/null &&
       curl -fsS --max-time 5 --resolve "$SITE_HOST:443:127.0.0.1" "https://$SITE_HOST/projects" |
        grep -q 'id="root"'; then
      return 0
    fi
    if (( attempt < 12 )); then sleep 5; fi
  done
  return 1
}

if [[ $# -gt 1 || ( $# == 1 && $1 != --rollback ) ]]; then
  echo 'Usage: release.sh [--rollback]' >&2
  exit 2
fi
if [[ ${1:-} == --rollback ]]; then
  sha=$(cat previous)
  [[ $sha =~ ^[0-9a-f]{40}$ && -f releases/$sha/compose.yaml ]] || exit 1
  touch paused
else
  [[ ! -e paused ]] || { echo 'Automatic updates paused'; exit 0; }
  git --git-dir=source.git fetch --quiet --depth=1 "https://github.com/$repo.git" refs/heads/master
  sha=$(git --git-dir=source.git rev-parse --verify 'FETCH_HEAD^{commit}')
  [[ $sha != "$current" ]] || exit 0
  # Only a successful master push for this exact SHA is eligible.
  runs=$(curl -fsS --max-time 20 "https://api.github.com/repos/$repo/actions/workflows/ci.yml/runs?branch=master&event=push&head_sha=$sha&per_page=1")
  if ! jq -e --arg sha "$sha" --arg repo "$repo" '
    .workflow_runs[0] | .head_sha == $sha and .head_branch == "master" and
    .head_repository.full_name == $repo and .event == "push" and
    .status == "completed" and .conclusion == "success"
  ' <<< "$runs" >/dev/null; then
    echo "Waiting for successful CI on $sha"
    exit 0
  fi

  mkdir -p releases
  if [[ ! -d releases/$sha ]]; then
    stage=$(mktemp -d releases/stage.XXXXXX)
    trap 'rm -rf -- "$stage"' EXIT
    # Keep the staging directory private but let unprivileged image users read source.
    git --git-dir=source.git archive "$sha" compose.yaml .github/workflows/ci.yml \
      front-end/{.dockerignore,Dockerfile,Caddyfile,index.html,package.json,vite.config.js,public,src} \
      back-end/{.dockerignore,Dockerfile,package.json,app.js,db.js,env.js,server.js,data,models,routes} |
      (umask 022 && tar -x -C "$stage")
    [[ -z $(find "$stage" \( -type l -o -name '.env*' \) -print -quit) ]] || exit 1
    verify_policy "$stage"
    ln -s "$PWD/api.env" "$stage/back-end/.env"
    mv "$stage" "releases/$sha"
    trap - EXIT
  else
    verify_policy "releases/$sha"
  fi
  compose "$sha" config --quiet
  compose "$sha" --parallel 1 build
  latest=$(git ls-remote "https://github.com/$repo.git" refs/heads/master | cut -f1)
  [[ $latest == "$sha" ]] || { echo "Master changed during build. Waiting for the next check."; exit 0; }
  [[ ! -e paused ]] || { echo 'Paused during build'; exit 0; }
fi

if ! activate "$sha"; then
  touch paused
  echo "Release $sha failed. Automatic updates paused." >&2
  if [[ -n $current ]]; then
    activate "$current" || { echo 'Rollback failed. Check service logs.' >&2; exit 1; }
    echo "Restored $current" >&2
  else
    compose "$sha" stop
  fi
  exit 1
fi

if [[ -n $current ]]; then
  printf '%s\n' "$current" > previous.tmp
  mv previous.tmp previous
fi
printf '%s\n' "$sha" > current.tmp
mv current.tmp current
echo "Live at https://$SITE_HOST ($sha)"
