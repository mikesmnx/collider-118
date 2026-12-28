#!/bin/sh
set -eu
if [ "$RENEWED_LINEAGE" = /etc/letsencrypt/live/collider-118.summonsense.com ]; then
    /usr/sbin/nginx -t && /usr/bin/systemctl reload nginx
fi
