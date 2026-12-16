#!/usr/bin/env bash
# Run from a reviewed checkout. Keep the resulting manifest on the host.
set -euo pipefail
cd "$(dirname "$0")/.."
sha256sum .github/workflows/ci.yml compose.yaml front-end/Caddyfile \
  front-end/{Dockerfile,.dockerignore} back-end/{Dockerfile,.dockerignore}
