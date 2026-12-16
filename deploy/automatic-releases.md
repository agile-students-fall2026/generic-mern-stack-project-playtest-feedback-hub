# Continuous deployment on the Droplet

The Droplet polls the public repository every five minutes. A release requires a completed, successful **push** run of [Build and test](../.github/workflows/ci.yml) for the exact tip of `master`. A PR check alone cannot deploy. The server builds the images one at a time, checks the branch again and verifies HTTPS, React routing and MongoDB connectivity. Container replacement can briefly interrupt service.

## Before enabling updates

Use a trusted review process for changes to `master`. Anyone who can land application code there can influence the running service and its database. The server keeps its own copy of the release script and systemd units, and checks the workflow, Compose file, Caddyfile and Docker build configuration against a locally approved SHA-256 manifest.

Follow the [deployment guide](README.md) for the Docker, network, DNS and Atlas requirements. Install Git, jq and curl on the Ubuntu host. Use a private database account scoped to this application. GitHub Actions needs no production credentials or SSH keys.

## Install from a reviewed checkout

Run as an administrator from the repository root. If updating a running installation, stop its timer first and wait for any active release to finish. Review and install these files again when changing the deployment policy.

```sh
set -eu
umask 077
install -d -m 700 /opt/playtest
touch /opt/playtest/paused
./deploy/approved-files.sh > /opt/playtest/approved.sha256.new
sha256sum --check /opt/playtest/approved.sha256.new
mv /opt/playtest/approved.sha256.new /opt/playtest/approved.sha256
install -m 700 deploy/release.sh /opt/playtest/
install -m 644 deploy/playtest-release.service deploy/playtest-release.timer /etc/systemd/system/
systemctl daemon-reload
cd /opt/playtest
test -d source.git || git init --bare source.git
```

On a fresh host, create `hostname` containing only the public DNS name and `api.env` containing the two required settings from the deployment guide. Use a private editor and mode 600. On an existing host, preserve both files, the release directories, the `current` and `previous` records and all Docker volumes.

## Verify and enable

Check the Actions run for the latest master commit. After deployment approval, start one release with the timer still off. A pending or failed check leaves the site unchanged and can return successfully without releasing anything.

```sh
cd /opt/playtest
test -s hostname && test -s api.env && test -s approved.sha256
rm -f paused
systemctl start playtest-release.service
journalctl -u playtest-release.service -n 30
cat current
```

Confirm that `current` matches the approved GitHub commit, verify the public app and health endpoint, then enable the timer.

```sh
systemctl enable --now playtest-release.timer
systemctl list-timers playtest-release.timer
```

For evidence of CD, verify a subsequent successful master push advances `current` without manual deployment. Record the Actions run, commit and corresponding successful service journal entry. Avoid publishing environment variables or private logs.

## Recovery

- Create `/opt/playtest/paused` to pause releases. The script checks this flag again after building.
- A failed activation pauses updates and restores the previous healthy containers if available. A failed first release stops the new services.
- Run `cd /opt/playtest && ./release.sh --rollback` to return to the previous release and pause. After fixing the cause, repeat the verification steps above.
- Application rollback does not restore database records or files. Back up data before incompatible changes. Check disk usage regularly and keep the current and previous images, certificates and uploads.
