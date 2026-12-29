#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1704067200}"
[[ $SOURCE_DATE_EPOCH =~ ^[0-9]+$ ]] || exit 1
# Linux builder. Only the packaging tool is specific to the build host.
[[ $(uname -m) == x86_64 ]] || { echo "Use an x86_64 Linux runner for this build script"; exit 1; }
cache="${XDG_CACHE_HOME:-$HOME/.cache}/getlab"
mkdir -p "$cache"
tool=apk-tools-static-3.0.15-r0.apk
digest=3c82b5702b799eae126d4d4f5a794fa46e17d98d35512ef19f104593102994ca
archive="$cache/$tool"
if [[ ! -f "$archive" ]]; then
 curl -fsSL --retry 3 "https://dl-cdn.alpinelinux.org/alpine/v3.23/main/x86_64/$tool" -o "$archive.part"
 mv "$archive.part" "$archive"
fi
echo "$digest  $archive" | sha256sum -c -
v="$(sed -n 's/^PKG_VERSION:=//p' Makefile)-r$(sed -n 's/^PKG_RELEASE:=//p' Makefile)"
[[ $v =~ ^[0-9]+\.[0-9]+\.[0-9]+-r[0-9]+$ ]] || exit 1
license=$(sed -n 's/^PKG_LICENSE:=//p' Makefile)
license_file=$(sed -n 's/^PKG_LICENSE_FILES:=//p' Makefile)
[[ -n $license && $license_file == LICENSE ]]
deps=$(sed -n 's/^LUCI_DEPENDS:=//p' Makefile)
[[ $deps =~ ^\+[a-z0-9._-]+(\ \+[a-z0-9._-]+)*$ ]] || exit 1
deps=${deps//+/}
context=$(sed -n 's/^GETLAB_CONTEXT_VERSION:=//p' Makefile)
deps="$deps !luci-i18n-getlab-ru<$context"

t="$(mktemp -d)"
trap 'rm -rf "$t"' EXIT
tar --warning=no-unknown-keyword -xzf "$archive" -C "$t" sbin/apk.static
apk="$t/sbin/apk.static"
mkdir -p "$t/meta/etc" dist
# Resolve the builder UID/GID to root only inside the APK metadata.
echo "root:x:$(id -u):$(id -g)::/:/bin/sh" > "$t/meta/etc/passwd"
echo "root:x:$(id -g):" > "$t/meta/etc/group"

package() (
 local name=$1 deps=$2 description=$3 pkg="$1-$v.apk"
 shift 3
 local legal="usr/share/licenses/$name"
 mkdir -p "$t/files/$legal"
 cp "$license_file" NOTICE "$t/files/$legal/"
 printf '%s\n' "$legal/LICENSE" "$legal/NOTICE" >> "$t/expected"
 local hooks=("$@")
 [[ -z $(find "$t/files" ! -type d ! -type f -print -quit) ]]
 find "$t/files" -exec touch -d "@$SOURCE_DATE_EPOCH" {} +
 find "$t/files" -type d -exec chmod 755 {} +
 find "$t/files" -type f -exec chmod 644 {} +
 "$apk" --root "$t/meta" mkpkg \
  --info "name:$name" --info "version:$v" --info arch:noarch --info "license:$license" \
  --info "description:$description" --info "depends:$deps" \
  --files "$t/files" "${hooks[@]}" --output "$t/$pkg"
 "$apk" verify --allow-untrusted "$t/$pkg"
 "$apk" adbdump "$t/$pkg" > "$t/dump"
 grep -q '^  arch: noarch$' "$t/dump"
 if grep -E '(user|group): ' "$t/dump" | grep -v ': root$'; then exit 1; fi
 grep -Fx "  license: $license" "$t/dump"
 grep -Fx "  version: $v" "$t/dump"
 grep -Fx "  name: $name" "$t/dump"
 diff -u <(tr ' ' '\n' <<< "$deps" | sort) <(sed -n 's/^    - //p' "$t/dump" | tr -d "'" | sort)
 mkdir "$t/check"
 "$apk" extract --allow-untrusted --destination "$t/check" "$t/$pkg"
 cmp "$license_file" "$t/check/$legal/LICENSE"
 cmp NOTICE "$t/check/$legal/NOTICE"
 diff -r "$t/files" "$t/check"
 if grep -rlaE 'Demo ISP|Demo Optic|BPI-R4 Pro 8X|preview.js' "$t/check"; then
  echo 'Unexpected preview content' >&2
  exit 1
 fi
 diff -u <(sort "$t/expected") <(find "$t/check" -type f -printf '%P\n' | sort)
 count=$(wc -l < "$t/expected")
 [[ $(grep -c 'mode: 0644$' "$t/dump") == "$count" ]]
 [[ $(grep -c "mtime: $SOURCE_DATE_EPOCH$" "$t/dump") == "$count" ]]
 [[ $(grep -c 'mode: 0755$' "$t/dump") == $(find "$t/files" -type d | wc -l) ]]
 echo "$pkg" >> "$t/current"
 mv "$t/files" "$t/$name.files"
 mv "$t/check" "$t/$name.check"
)

mkdir -p "$t/files/www"
cp -R htdocs/. "$t/files/www/"
cp -R root/. "$t/files/"
cat > "$t/expected" <<'FILES'
usr/share/luci/menu.d/luci-app-getlab.json
usr/share/rpcd/acl.d/luci-app-getlab.json
usr/share/rpcd/ucode/getlab
www/luci-static/resources/view/getlab/dashboard.js
www/luci-static/resources/getlab/optional.js
www/luci-static/resources/getlab/data.js
www/luci-static/resources/getlab/model.js
www/luci-static/resources/getlab/optics.js
www/luci-static/resources/getlab/ui.js
www/luci-static/resources/getlab/panel.js
www/luci-static/resources/getlab/dashboard.css
www/luci-static/resources/getlab/widgets/device.js
www/luci-static/resources/getlab/widgets/overview.js
www/luci-static/resources/getlab/widgets/ports.js
www/luci-static/resources/getlab/widgets/optical.js
www/luci-static/resources/getlab/widgets/sensors.js
www/luci-static/resources/getlab/widgets/traffic.js
FILES
package luci-app-getlab "$deps" 'GetLab dashboard for LuCI' \
 --script post-install:scripts/refresh.sh --script post-upgrade:scripts/refresh.sh \
 --script post-deinstall:scripts/refresh.sh

# LuCI language tags, aliases and display names from openwrt-25.12/luci.mk.
shopt -s nullglob
for dir in po/*/; do
 tag=$(basename "$dir")
 [[ $tag != templates ]] || continue
 sources=("$dir"*.po)
 (( ${#sources[@]} )) || continue
 [[ $tag =~ ^[a-z]{2,3}([_-][a-zA-Z0-9]+)*$ ]] || exit 1
 entry=$(awk -F '\t' -v tag="$tag" '$1==tag {print $0}' scripts/languages.tsv)
 if [[ -n $entry ]]; then
  IFS=$'\t' read -r _ lang label <<< "$entry"
 else
  lang=${tag,,}
  lang=${lang//_/-}
  label=$tag
 fi
 [[ $lang =~ ^[a-z]{2,3}(-[a-z0-9]+)*$ && $label != *"'"* ]] || exit 1
 name=luci-i18n-getlab-$lang
 [[ ! -e "$t/$name-$v.apk" ]] || { echo "Duplicate language: $lang" >&2; exit 1; }
 defaults=etc/uci-defaults/$name
 catalog=usr/lib/lua/luci/i18n
 mkdir -p "$t/files/$catalog" "$t/files/etc/uci-defaults"
 printf "uci set luci.languages.%s='%s' && uci commit luci\n" "${lang//-/_}" "$label" > "$t/files/$defaults"
 echo "$defaults" > "$t/expected"
 for source in "${sources[@]}"; do
  domain=$(basename "$source" .po)
  [[ $domain =~ ^[a-zA-Z0-9_-]+$ ]] || exit 1
  file="$catalog/$domain.$lang.lmo"
  python3 scripts/lmo.py "$source" "$t/files/$file"
  echo "$file" >> "$t/expected"
 done
 sed "s/@PACKAGE@/$name/g" scripts/i18n-postinst.sh > "$t/postinst"
 # r4 owned getlab.ru.lmo. Require the split layout before adding translations.
 package "$name" "luci-app-getlab>=$context" "Translation for luci-app-getlab - $label" \
  --script post-install:"$t/postinst" --script post-upgrade:"$t/postinst"
done

cd dist
while read -r pkg; do
 cp "$t/$pkg" .
 sha256sum "$pkg" | tee "$pkg.sha256"
done < "$t/current"
cp "$t/current" current.txt
