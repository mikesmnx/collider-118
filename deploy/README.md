# Collider 118 production

Push to `main` to update [Collider 118](https://collider-118.summonsense.com/).
To repeat a deployment, run **Deploy Collider 118** on `main` in GitHub Actions.
The workflow checks that the revision is still current before uploading.

The runner installs locked dependencies, runs the unit and Chrome tests,
and packages only the contents of `dist/`. The server validates the archive
checksum, file names and HTML references before switching the active release.
The runner then compares each live file to the build over HTTPS.

## Deployment access

Restrict the GitHub `production` environment to the branch `main`. Only the SSH
step uses its four secrets.

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | SSH destination |
| `HOST_KEY` | Independently verified SSH host key type and base64 public key |
| `DEPLOY_USER` | Account dedicated to this site |
| `DEPLOY_KEY` | Private Ed25519 key dedicated to this account |

Keep credentials outside the checkout. The administrator installs [publish.py](publish.py)
as a forced SSH command using [install.sh](install.sh), the public key in
`deploy.pub` and the account name as the first argument. The account can write
only to the site's releases directory within the web root.

The [nginx site](nginx/collider-118.summonsense.com) uses
`/var/www/collider-118.summonsense.com/current` pointing to `releases/current`.
The initial release lives in `releases/initial`. Certbot uses the separate
`acme/` webroot and [renewal hook](nginx/renew.sh). Changes to nginx, the hook
and the forced command require an administrator to install them separately.

## Rollback

The server keeps the five most recent automated releases and the initial build.
Wait for any deployment to finish. As an administrator, inspect the releases
and set `release` to the desired directory name and `DEPLOY_USER` to the site's
deployment account.

```sh
cd /var/www/collider-118.summonsense.com/releases
readlink current
ls -lt
test -f "$release/index.html" &&
  sudo -u "$DEPLOY_USER" ln -s "$release" .rollback &&
  sudo -u "$DEPLOY_USER" mv -Tf .rollback current
curl -fsS https://collider-118.summonsense.com/ | cmp - "$release/index.html"
```

Revert the affected change on `main` for a lasting fix. The next successful
deployment replaces a manual rollback.
