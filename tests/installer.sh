#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for installer in install.sh scripts/install.sh scripts/deploy.ps1; do
 grep -F 'apk add --no-network' "$installer" > /dev/null
 if grep -F 'apk add --no-network' "$installer" | grep -vF -- '--allow-untrusted --repositories-file /dev/null'; then
  echo "Unexpected repository access in $installer" >&2
  exit 1
 fi
done
grep -Fq 'apk info --repositories-file /dev/null -L' scripts/deploy.ps1
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Both installers must remain standalone and share the same download logic.
for script in install.sh scripts/install.sh; do
 sh -n "$script"
 sed -n '/^download() {/,/^}/p; /^asset() {/,/^}/p' "$script" > "$tmp/$(dirname "$script" | tr . _).functions"
done
cmp "$tmp/_.functions" "$tmp/scripts.functions"
sed -e 's|^    \[ -f /etc/openwrt_release .*|    :|' -e 's|^    tmp=$(mktemp .*|    tmp=$(mktemp -d)|' install.sh > "$tmp/run"
cd "$tmp"
export TMPDIR="$tmp" LOG="$tmp/requests" PATH="$tmp:$PATH"
cat > apk <<'SH'
#!/bin/sh
echo "apk $*" >> "$LOG"
[ "$1" = info ] && [ "$3" != luci-i18n-getlab-ru ]
SH
cat > jsonfilter <<'SH'
#!/bin/sh
case "$4" in
 *@.tag_name) echo v1.2.3-r4 ;;
 *apk.sha256*) echo 11 ;;
 *apk*) echo 12 ;;
 *) exit 1 ;;
esac
SH
cat > wget <<'SH'
#!/bin/sh
echo "$*" >> "$LOG"
case "$*" in
 */latest) echo '{}' > "$4" ;;
 */assets/11)
  if [ "$MODE" = bad ]; then printf invalid; else printf payload; fi |
   sha256sum | sed 's/  -$/  luci-app-getlab-1.2.3-r4.apk/' > "$4" ;;
 */assets/12) echo timeout >&2; exit 1 ;;
 */download/v1.2.3-r4/luci-app-getlab-1.2.3-r4.apk) printf payload > "$4" ;;
 *) exit 1 ;;
esac
SH
printf '#!/bin/sh\nexit 0\n' > sleep
chmod +x apk jsonfilter wget sleep
MODE=ok sh run --check --en > out 2>err
grep -q 'Checksums OK' out
test "$(grep -c '/assets/12' "$LOG")" = 2
grep -q 'Accept: application/octet-stream' "$LOG"
grep -q 'trying direct' err
if MODE=bad sh run --check --en > out 2>err; then exit 1; fi
grep -q 'Checksum mismatch' err
if grep -q '^apk add' "$LOG"; then exit 1; fi
echo 'Installer retries, fallback, checksum rejection and check-only mode OK'
