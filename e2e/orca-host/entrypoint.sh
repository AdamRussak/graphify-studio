#!/bin/sh
# Starts headless orca inside the remote-runtime container.
# The published host port equals ORCA_PORT, and --pairing-address is loopback
# so the pairing URL the runner receives points at 127.0.0.1, not the bridge.
set -eu

REPO=/home/dev/repo
if [ "${WITH_GRAPH:-true}" != "true" ]; then
  rm -f "${REPO}/graphify-out/graph.json"
fi

mkdir -p "${ORCA_USER_DATA_PATH:-/var/lib/orca-e2e}"
PORT="${ORCA_PORT:-6768}"

# A pty keeps Node from block-buffering the ready JSON when stdout is a pipe.
exec script -q -e -c \
  "exec /usr/local/bin/orca serve --bind 0.0.0.0 --refuse-public --port ${PORT} --pairing-address 127.0.0.1 --json" \
  /dev/null
