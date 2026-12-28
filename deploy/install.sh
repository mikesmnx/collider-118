#!/bin/bash
# One-time installation on the nginx host, run from a directory containing
# publish.py and the public half of the GitHub environment key (deploy.pub).
set -euo pipefail
site=/var/www/collider-118.summonsense.com
home=/var/lib/collider-118
account=${1:?Pass the dedicated deployment username as the first argument}
[[ $account =~ ^[a-z_][a-z0-9_-]{0,30}$ ]]
[[ $EUID == 0 && $(readlink "$site/current") == releases/current ]]
[[ -f "$site/releases/initial/index.html" && $(readlink "$site/releases/current") == initial ]]
[[ ! -e "$home" && ! -e /usr/local/bin/collider-118-publish ]]
ssh-keygen -lf deploy.pub
read -r type key _ < deploy.pub
[[ $type == ssh-ed25519 && $key =~ ^[A-Za-z0-9+/=]+$ ]]

useradd --system --user-group --home-dir "$home" --no-create-home --shell /bin/sh "$account"
install -d -o root -g root -m 755 "$home" "$home/.ssh"
install -o root -g root -m 755 publish.py /usr/local/bin/collider-118-publish
printf 'restrict,command="/usr/bin/timeout 120 /usr/local/bin/collider-118-publish" %s %s\n' \
    "$type" "$key" > "$home/.ssh/authorized_keys"
chmod 644 "$home/.ssh/authorized_keys"

# Keep ACME challenges, the SSH configuration, and the outer web root root-owned.
chown "$account:$account" "$site/releases"
sudo -u www-data test -r "$site/current/index.html"
sudo -u "$account" test -w "$site/releases"
echo "Collider 118 deployment account ready"
