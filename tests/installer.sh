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
export RELEASE="$PWD/dist"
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
 *@.tag_name) echo v0.2.0-r7 ;;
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
   sha256sum | sed 's/  -$/  luci-app-getlab-0.2.0-r7.apk/' > "$4" ;;
 */assets/12) echo timeout >&2; exit 1 ;;
 */download/v0.2.0-r7/luci-app-getlab-0.2.0-r7.apk) printf payload > "$4" ;;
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

cat > jsonfilter <<'PY'
#!/usr/bin/env python3
import sys,json,re,os
if sys.argv[2]=='release.json':
 if sys.argv[4]=='@.tag_name':print('v'+json.load(open(os.environ['RELEASE']+'/manifest.json'))['version'])
 sys.exit()
rows=[json.load(open(sys.argv[2]))]
for key in re.findall(r'[\w*]+',sys.argv[4]):
 rows=[v for row in rows for v in (row if key=='*' else [row[int(key) if key.isdigit() else key]])]
for row in rows: print(row)
PY
cat > wget <<'SH'
#!/bin/sh
case "$5" in
 */latest) echo '{}' > "$4";;
 *) cp "$RELEASE/$4" "$4";;
esac
SH
cat > apk <<'SH'
#!/bin/sh
echo "apk $*" >> "$LOG"
case "$1" in
 info) case "$3" in luci-app-getlab|luci-i18n-getlab-ru) exit 1;; esac ;;
esac
SH
chmod +x apk wget jsonfilter
sh run --help | grep -q modules
sh run --list 2>/dev/null | grep -q dashboard
sh run --check --modules dashboard --ru >out 2>err
grep -q 'luci-i18n-getlab-ru.*OK' out
sh run --check --en --all >out 2>err
if grep -q 'luci-i18n' out;then exit 1;fi
if sh run --check --modules dashboard,cooling >out 2>err;then exit 1;fi
sed 's/$(id -u)/0/' run > install
sh install --ru >out 2>err
test "$(grep -c '^apk add' "$LOG")" = 1
grep '^apk add' "$LOG" | grep 'getlab-core.*luci-lib-getlab.*luci-app-getlab.*luci-i18n'
echo 'Modular installer OK'

mkdir bad
cp "$RELEASE"/manifest.json* "$RELEASE"/*-$(python3 -c 'import json,os;print(json.load(open(os.environ["RELEASE"]+"/manifest.json"))["version"])').apk bad/
export RELEASE="$tmp/bad"
printf corruption >> "$RELEASE"/luci-i18n-getlab-ru-*.apk
if sh install --ru >out 2>err;then exit 1;fi
grep -q 'Checksum mismatch' err
sed -i 's@"file": "@"file": "../@' bad/manifest.json
(cd bad && sha256sum manifest.json > manifest.json.sha256)
if sh install --ru >out 2>err;then exit 1;fi
grep -q 'Invalid filename' err
test "$(grep -c '^apk add' "$LOG")" = 1
echo 'Corruption and traversal rejected before mutation'
