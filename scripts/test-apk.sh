#!/usr/bin/env bash
# No network or maintainer scripts in the disposable apk database.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
archive="${XDG_CACHE_HOME:-$HOME/.cache}/getlab/apk-tools-static-3.0.15-r0.apk"
echo "3c82b5702b799eae126d4d4f5a794fa46e17d98d35512ef19f104593102994ca  $archive" | sha256sum -c -
tar --warning=no-unknown-keyword -xzf "$archive" -C "$tmp" sbin/apk.static
tool="$tmp/sbin/apk.static"
db=$tmp/db
mkdir -p "$db/etc/apk/cache"
apk() {
 local opts=()
 if [[ $1 != info ]]; then opts+=(--no-scripts); fi
 if [[ $1 == add ]]; then opts+=(--repositories-file /dev/null); fi
 "$tool" --root "$db" --no-network "${opts[@]}" --allow-untrusted "$@"
}
main=$(head -1 dist/current.txt)
version=${main#luci-app-getlab-}
ru=luci-i18n-getlab-ru-${version}
file=usr/lib/lua/luci/i18n/getlab.ru.lmo
defaults=etc/uci-defaults/luci-i18n-getlab-ru
deps=$(sed -n 's/^LUCI_DEPENDS:=//p' Makefile)
mkdir "$tmp/empty"
for dep in ${deps//+/}; do
 "$tool" mkpkg --info name:"$dep" --info version:1-r0 --info arch:noarch \
  --files "$tmp/empty" --output "$tmp/$dep.apk"
done
init=(--initdb)
if (( EUID != 0 )); then init+=(--usermode); fi
apk add "${init[@]}" "$tmp/"*.apk
# CI starts without historical build artifacts. Recreate r4's file ownership there.
old=dist/luci-app-getlab-0.1.0-r4.apk
if [[ -f $old ]]; then
 echo "044b4cba05e93de486383790301c050b1b8c3b0e9e6214fcc2ab7c89d1dd9521  $old" | sha256sum -c -
else
 old=$tmp/luci-app-getlab-0.1.0-r4.apk
 mkdir -p "$tmp/legacy/${file%/*}"
 python3 scripts/lmo.py po/ru/getlab.po "$tmp/legacy/$file"
 "$tool" mkpkg --info name:luci-app-getlab --info version:0.1.0-r4 --info arch:noarch \
  --files "$tmp/legacy" --output "$old"
fi
apk add "$old"
apk info -W "/$file" | grep -F luci-app-getlab-0.1.0-r4
if apk add "dist/$ru" > "$tmp/rejected" 2>&1; then exit 1; fi
grep -F 'luci-app-getlab>=0.1.0-r6' "$tmp/rejected"
apk add "dist/$main"
[[ ! -e $db/$file ]]
apk info -e luci-app-getlab
apk add "dist/$ru"
apk info -W "/$file" | grep -F luci-i18n-getlab-ru
grep -F "uci set luci.languages.ru='Русский (Russian)'" "$db/$defaults"
# Exercise the packaged registration with a fake uci, never the host configuration.
mkdir "$tmp/bin"
printf '%s\n' '#!/bin/sh' 'echo "$*"' > "$tmp/bin/uci"
chmod 755 "$tmp/bin/uci"
"$tool" adbdump "dist/$ru" | sed -n '/^  post-install: |$/,/^  post-upgrade: |$/p' |
 sed -e '1d;$d' -e 's/^    //' -e "s|^defaults=/|defaults=$db/|" > "$tmp/register"
PATH="$tmp/bin:$PATH" IPKG_INSTROOT= sh "$tmp/register" > "$tmp/log"
diff -u <(printf '%s\n' 'set luci.languages.ru=Русский (Russian)' 'commit luci') "$tmp/log"
[[ ! -e $db/$defaults ]]
python3 scripts/lmo.py po/ru/getlab.po "$tmp/expected"
cmp "$db/$file" "$tmp/expected"
apk del luci-i18n-getlab-ru
[[ ! -e $db/$file && ! -e $db/$defaults ]]
apk info -e luci-app-getlab
cmp "$db/www/luci-static/resources/view/getlab/dashboard.js" htdocs/luci-static/resources/view/getlab/dashboard.js
apk add "dist/$ru"
apk info -W "/$file" | grep -F luci-i18n-getlab-ru
echo 'Migration, independent removal and reinstall OK'
# Exercise both sides of the r5/r6 compatibility boundary, including clean CI.
db=$tmp/db5
mkdir -p "$db/etc/apk/cache"
apk add "${init[@]}" "$tmp/"*.apk
base5=dist/luci-app-getlab-0.1.0-r5.apk
ru5=dist/luci-i18n-getlab-ru-0.1.0-r5.apk
if [[ ! -f $base5 || ! -f $ru5 ]]; then
 base5=$tmp/luci-app-getlab-0.1.0-r5.apk
 ru5=$tmp/luci-i18n-getlab-ru-0.1.0-r5.apk
 mkdir -p "$tmp/ru5/${file%/*}"
 echo legacy > "$tmp/ru5/$file"
 "$tool" mkpkg --info name:luci-app-getlab --info version:0.1.0-r5 --info arch:noarch --files "$tmp/empty" --output "$base5"
 "$tool" mkpkg --info name:luci-i18n-getlab-ru --info version:0.1.0-r5 --info arch:noarch \
  --info 'depends:luci-app-getlab>=0.1.0-r5' --files "$tmp/ru5" --output "$ru5"
fi
apk add "$base5"
if apk add "dist/$ru" > "$tmp/rejected" 2>&1; then exit 1; fi
apk add "$ru5"
if apk add "dist/$main" > "$tmp/rejected" 2>&1; then exit 1; fi
apk info -W "/$file" | grep -F luci-i18n-getlab-ru-0.1.0-r5
apk add "dist/$main" "dist/$ru"
cmp "$db/$file" "$tmp/expected"
apk info -W "/$file" | grep -F "${ru%.apk}"
echo 'r5 pair upgraded atomically'

# The previous release is optional on clean CI runners.
if [[ -f dist/luci-app-getlab-0.1.0-r6.apk && -f dist/luci-i18n-getlab-ru-0.1.0-r6.apk ]]; then
 db=$tmp/db6
 mkdir -p "$db/etc/apk/cache"
 apk add "${init[@]}" "$tmp/"*.apk dist/luci-app-getlab-0.1.0-r6.apk dist/luci-i18n-getlab-ru-0.1.0-r6.apk
 apk add "dist/$main" "dist/$ru"
 cmp "$db/$file" "$tmp/expected"
 apk info -W /www/luci-static/resources/getlab/widgets/traffic.js | grep -F "${main%.apk}"
 echo 'r6 dashboard and catalog upgraded'
fi
