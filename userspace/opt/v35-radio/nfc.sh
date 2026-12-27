#!/bin/sh
# Replace only the judyp 3-0028 NFC transport, while idle. Keep original module loaded.
set -eu
dev=/sys/bus/i2c/devices/3-0028
native=/sys/bus/i2c/drivers/nxp-nci_i2c
patched=/sys/bus/i2c/drivers/v35-nci_i2c
driver(){ readlink -f "$dev/driver" || :; }
wait_link(){
 for step in 1 2 3 4 5; do test "$(driver)" = "$1" && return 0; sleep .2; done
 return 1
}
idle(){
 (cd /opt/v35-radio && python3 -B -c 'from contactless import Reader
with Reader() as r:
 if r.state()["powered"]:raise SystemExit("NFC in use")')
}
guard(){
 test "$(uname -r)" = 7.1.0-rc1-sdm845 &&
 grep -qa 'lg,judyp' /proc/device-tree/compatible &&
 test "$(cat "$dev/name")" = pn547 &&
 grep -qa 'nxp,pn547' "$dev/of_node/compatible"
}
case "${1:-}" in
 start)
  for s in $(seq 1 15); do test -e "$dev/driver" && break; sleep .33; done
  guard || exit 0
  test "$(driver)" = "$native" || exit 0
  idle
  test -d "$patched" || insmod /opt/v35-radio/v35nci.ko
  echo 3-0028 > "$native/unbind"
  if ! echo 3-0028 > "$patched/bind" || ! wait_link "$patched"; then
    echo 3-0028 > "$native/bind"; exit 1
  fi
 ;;
 stop)
  guard || exit 0
  if test "$(driver)" = "$patched"; then
   idle
   echo 3-0028 > "$patched/unbind"
   echo 3-0028 > "$native/bind"
   wait_link "$native"
  fi
  if test -d "$patched";then rmmod v35nci; fi
 ;;
 *) exit 2;;
esac
