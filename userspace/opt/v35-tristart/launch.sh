#!/bin/sh
# systemd supplies the same unique ID to each phase of this service activation.
set -eu
activate=no
marker=/run/v35-tristart/ready
if [ -n "${INVOCATION_ID:-}" ] && [ -f "$marker" ] &&
   IFS= read -r token <"$marker" && [ "$token" = "$INVOCATION_ID" ]; then activate=yes; fi
case "$1:$activate" in
  start:yes) exec /opt/v35-tristart/v35-tricam ;;
  start:no) exec /usr/local/bin/v35-dualcamd ;;
  health:yes) exec /usr/sbin/python3 -I -B /opt/v35-tristart/tristart.py health ;;
  health:no) exit 0 ;;
  *) exit 2 ;;
esac
