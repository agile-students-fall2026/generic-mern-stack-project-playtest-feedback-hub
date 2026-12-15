# Verified releases on the Droplet

Install this **instead of** using the manual Compose checkout on a fresh host. Follow the DNS, Atlas, firewall and Docker prerequisites in [the deployment guide](README.md) first. Install Git, curl and jq. The server reads the public repository and the GitHub Actions API. No server SSH key, Atlas URI or JWT secret is stored in GitHub.

Enabling the timer delegates release authority to people who can update `master`. Require trusted review of application, workflow and Compose changes before merging. Keep a separate, reviewed copy of the deployment script and systemd units on the host. Refresh them manually when they change.

## First release

Run these steps as the administrator from the reviewed checkout on Ubuntu. Keep the deployment directory private. Use a dedicated database credential and keep its value out of command history.

```sh
install -d -m 700 /opt/playtest
install -m 700 deploy/release.sh /opt/playtest/
install -m 644 deploy/playtest-release.{service,timer} /etc/systemd/system/
cd /opt/playtest
git init --bare source.git
umask 077
printf '%s\n' 'your.public.hostname' > hostname
touch api.env
chmod 600 api.env
```

Replace the example hostname with the real DNS name. Use a private editor for `api.env` with the same two required settings as the manual deployment. Keep the same JWT secret across releases. Run `./release.sh` and verify **Live at** and the exact revision in `current`. A pending or failed CI check leaves the existing site alone. Run the public checks in the deployment guide before enabling automation.

```sh
systemctl daemon-reload
systemctl enable --now playtest-release.timer
systemctl list-timers playtest-release.timer
journalctl -u playtest-release.service -n 30
```

Every five minutes the host checks for a new master revision with a successful **push** run of `ci.yml`. It builds the two images serially, checks that master has not moved, and tests the local HTTPS endpoint using the public hostname. A brief interruption is possible while Compose replaces the containers. This is a single-server setup.

## Recovery

A failed activation pauses updates and restores the previous healthy revision if one exists. A failed first release stops the services. Investigate failures using the service journal. Docker logs and environment files may contain private information.

- To pause releases, create `/opt/playtest/paused`.
- For a manual rollback, run `cd /opt/playtest && ./release.sh --rollback`. It also pauses updates.
- To resume after fixing the cause, remove the pause marker and start `playtest-release.service`.
- Check `docker system df` and free disk regularly. Retain images and directories matching both `current` and `previous`. Never prune the uploads or certificate volumes.
- Rollback restores application containers. Database and uploaded files remain in place. Back them up before any incompatible schema change.
