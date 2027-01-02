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
v=$(python3 -c 'import json;print(json.load(open("dist/manifest.json"))["version"])')
main=dist/luci-app-getlab-$v.apk
core=dist/getlab-core-$v.apk
lib=dist/luci-lib-getlab-$v.apk
ru=dist/luci-i18n-getlab-ru-$v.apk
old=dist/luci-app-getlab-0.2.0-r7.apk
oldru=dist/luci-i18n-getlab-ru-0.2.0-r7.apk
for path in "$old" "$oldru"; do
 if [[ ! -f $path ]]; then
  curl -fsSL --retry 3 "https://github.com/svgetm/luci-app-getlab/releases/download/v0.2.0-r7/$(basename "$path")" -o "$tmp/original.apk"
  mv "$tmp/original.apk" "$path"
 fi
done
echo "c5f624e6d8deaa560d2cbd973b9b5d7f4fe40a69764ff0ed0bc8950adb2d3a74  $old" | sha256sum -c -
echo "e9fef7dc1d2cfb9d40e0b883e5790aa99ea970fa6fb2d61cc106362ac6129732  $oldru" | sha256sum -c -
mkdir "$tmp/empty"
for dep in luci-base rpcd-mod-luci rpcd-mod-ucode ucode-mod-fs; do
 "$tool" mkpkg --info name:"$dep" --info version:1-r0 --info arch:noarch --files "$tmp/empty" --output "$tmp/$dep.apk"
done
init=(--initdb)
if (( EUID != 0 )); then init+=(--usermode); fi
newdb(){
 db=$tmp/$1
 mkdir -p "$db/etc/apk/cache"
 apk add "${init[@]}" "$tmp/"*.apk
}
reject(){
 if apk add "$@" > "$tmp/rejected" 2>&1; then echo "Unexpected success: $*";exit 1;fi
 grep -Eq 'unable to select|conflicts|breaks|required by' "$tmp/rejected"
}
verify(){
 apk info -W /usr/share/rpcd/ucode/getlab-core | grep -F "getlab-core-$v"
 apk info -W /www/luci-static/resources/getlab/common/ui.js | grep -F "luci-lib-getlab-$v"
 apk info -W /www/luci-static/resources/view/getlab/dashboard.js | grep -F "luci-app-getlab-$v"
 test ! -e "$db/usr/share/rpcd/ucode/getlab"
 test ! -e "$db/www/luci-static/resources/getlab/ui.js"
}
file=usr/lib/lua/luci/i18n/getlab.ru.lmo
newdb clean
reject "$main" "$lib"
test ! -e "$db/www"
apk add "$core" "$lib" "$main"
verify
apk add "$main"
apk info --repositories-file /dev/null -v -e luci-app-getlab | grep -Fx "luci-app-getlab-$v"
apk add "$ru"
test -f "$db/$file"
defaults=etc/uci-defaults/luci-i18n-getlab-ru
grep -F "uci set luci.languages.ru='Русский (Russian)'" "$db/$defaults"
# Exercise the packaged registration with a fake uci, never the host configuration.
mkdir "$tmp/bin"
printf '%s\n' '#!/bin/sh' 'echo "$*"' > "$tmp/bin/uci"
chmod 755 "$tmp/bin/uci"
"$tool" adbdump "$ru" | sed -n '/^  post-install: |$/,/^  post-upgrade: |$/p' |
 sed -e '1d;$d' -e 's/^    //' -e "s|^defaults=/|defaults=$db/|" > "$tmp/register"
PATH="$tmp/bin:$PATH" IPKG_INSTROOT= sh "$tmp/register" > "$tmp/log"
diff -u <(printf '%s\n' 'set luci.languages.ru=Русский (Russian)' 'commit luci') "$tmp/log"
[[ ! -e $db/$defaults ]]
python3 scripts/lmo.py modules/luci-app-getlab/po/ru/getlab.po "$tmp/expected"
cmp "$db/$file" "$tmp/expected"
apk del luci-i18n-getlab-ru
test ! -e "$db/$file"
verify
apk del luci-app-getlab
test ! -e "$db/www/luci-static/resources/view/getlab/dashboard.js"
apk del getlab-core luci-lib-getlab
test ! -e "$db/usr/share/rpcd/ucode/getlab-core"
newdb translated
apk add "$core" "$lib" "$main" "$ru"
verify
for lang in en ru; do
 newdb "upgrade-$lang"
 before=("$old")
 after=("$core" "$lib" "$main")
 if [[ $lang = ru ]];then before+=("$oldru");after+=("$ru");fi
 apk add "${before[@]}"
 reject "$core"
 test -f "$db/usr/share/rpcd/ucode/getlab"
 apk add "${after[@]}"
 verify
 if [[ $lang = ru ]];then apk info -W "/$file" | grep -F "luci-i18n-getlab-ru-$v";fi
 apk add "${after[@]}"
done
echo 'Original r7 upgrade, ownership, rollback on missing dependency and lifecycle OK'

# Exercise a revision-only app upgrade against the same library ABI.
newdb compatible
apk add "$core" "$lib" "$main"
next="${v%-r*}-r$((${v##*-r}+1))"
mkdir "$tmp/app"
"$tool" extract --allow-untrusted --destination "$tmp/app" "$main"
"$tool" mkpkg --info name:luci-app-getlab --info version:"$next" --info arch:noarch \
 --info "depends:getlab-core=$v luci-lib-getlab=$v rpcd-mod-luci" --files "$tmp/app" --output "$tmp/update.apk"
apk add "$tmp/update.apk"
apk info -v -e luci-app-getlab | grep -Fx "luci-app-getlab-$next"
reject "$ru"
apk info -v -e getlab-core | grep -Fx "getlab-core-$v"
