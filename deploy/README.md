# Deploy Playtest Feedback Hub

Use one Ubuntu 24.04 DigitalOcean Droplet for both services. Caddy serves the React build, routes `/api` and `/uploads` to Express, and obtains HTTPS certificates. Atlas stays external. Only ports 80 and 443 are published by Compose.

## Before opening the site

1. In a disposable checkout with Docker Engine and Compose v2.24.4 or later, curl, jq, OpenSSL and Bash, run `./deploy/test-containers.sh`. This test needs ports 80 and 443 and an isolated Docker host. It uses its own MongoDB and a private test CA, then removes the test volumes.
2. Use an SSH key for the server. Allow TCP 80 and 443 publicly and restrict SSH to administrators. Point one public DNS name to the Droplet. Remove any stale IPv6 record. Add the Droplet's outbound IP to the Atlas access list and use a database user scoped to this app.
3. Install Docker Engine with the Compose plugin. Keep secrets outside Git and Docker build contexts. Never paste a rendered Compose configuration or the environment into a PR or build log.

## Local password recovery demo

The demo returns the reset link directly to the browser. Both token endpoints are disabled in production, and signed-in password changes remain available. For a local demo with test accounts only, set `NODE_ENV=development` on the API and `VITE_DEMO_RECOVERY=true` when starting Vite.

## Manual deployment

Use a clean checkout of the reviewed revision. In its root create `.env` with one line, `SITE_HOST=your.public.hostname`, with no protocol or path. Create `back-end/.env` with `MONGODB_URI` and a deployment-specific `JWT_SECRET` generated from at least 32 random bytes. Restrict both files to the deployer (mode 600). The API container fixes its port and production mode.

```sh
docker compose config --quiet
docker compose --parallel 1 build
docker compose up -d --wait --wait-timeout 120
docker compose ps
```

On a small host, build one service at a time. A healthy web container only confirms that Caddy started. Check the public HTTPS certificate and verify that `/api/health` reports a connected database. Open a project QR link from a phone, submit guest feedback with a screenshot and check the owner's inbox. Refresh a deep link. Add the verified public URL to the repository README and course submission.

## Operations

Named volumes retain uploaded images and certificates across container recreation. Preserve the project name and volumes on updates. Back up the uploads volume separately from Atlas before destroying the server. A volume on the Droplet does not survive its destruction. Monitor disk usage and billing during grading. Powering off a Droplet still incurs charges.
