#!/bin/sh
set -eu
while true; do
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  tmp="/backups/billing-${stamp}.dump.tmp"
  if pg_dump -h db -U billing -d billing -Fc -f "$tmp"; then
    mv "$tmp" "/backups/billing-${stamp}.dump"
    echo "Backup completed: $stamp"
  else
    echo "Backup failed: $stamp" >&2
  fi
  sleep 86400
done
