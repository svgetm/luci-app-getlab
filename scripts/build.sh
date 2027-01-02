#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1704067200}"
[[ $SOURCE_DATE_EPOCH =~ ^[0-9]+$ ]] || exit 1
target=${1:---all}
case "$target" in
 --list) exec python3 scripts/packages.py plan "$target" ;;
 --clean)
  if [[ -f dist/current.txt ]]; then
   while read -r pkg; do
    [[ $pkg =~ ^[a-z0-9][a-z0-9.-]+\.apk$ ]] || exit 1
    rm -f -- "dist/$pkg" "dist/$pkg.sha256"
   done < dist/current.txt
  fi
  rm -f dist/current.txt dist/manifest.json dist/manifest.json.sha256
  exit ;;
esac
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
 diff -u <(tr ' ' '\n' <<< "$deps" | sed '/^$/d' | sort) <(sed -n 's/^    - //p' "$t/dump" | tr -d "'" | sort)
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


python3 scripts/packages.py plan "$target" > "$t/plan"
python3 scripts/packages.py rows "$t/plan" > "$t/rows"
while IFS='|' read -r name kind deps title source lang; do
 mkdir -p "$t/files"
 hooks=()
 if [[ $kind == language ]]; then
  domain=$(basename "$source" .po)
  tag=$(basename "$(dirname "$source")")
  label=$(awk -F '\t' -v tag="$tag" '$1==tag {print $3}' scripts/languages.tsv)
  label=${label:-$tag}
  [[ $label != *"'"* ]] || exit 1
  mkdir -p "$t/files/etc/uci-defaults" "$t/files/usr/lib/lua/luci/i18n"
  printf "uci set luci.languages.%s='%s' && uci commit luci\n" "${lang//-/_}" "$label" > "$t/files/etc/uci-defaults/$name"
  python3 scripts/lmo.py "$source" "$t/files/usr/lib/lua/luci/i18n/$domain.$lang.lmo"
  sed "s/@PACKAGE@/$name/g" scripts/i18n-postinst.sh > "$t/postinst"
  hooks=(--script post-install:"$t/postinst" --script post-upgrade:"$t/postinst")
 else
  dir=modules/$name
  if [[ -d $dir/root ]]; then cp -R "$dir/root/." "$t/files/"; fi
  if [[ -d $dir/htdocs ]]; then mkdir "$t/files/www"; cp -R "$dir/htdocs/." "$t/files/www/"; fi
  hook=scripts/refresh.sh
  if [[ $kind == core ]]; then hook=scripts/refresh-rpc.sh; fi
  for event in post-install post-upgrade post-deinstall; do hooks+=(--script "$event:$hook"); done
 fi
 find "$t/files" -type f -printf '%P\n' > "$t/expected"
 test -s "$t/expected"
 package "$name" "$deps" "$title" "${hooks[@]}"
done < "$t/rows"
cd dist
while read -r pkg; do
 cp "$t/$pkg" .
 sha256sum "$pkg" | tee "$pkg.sha256"
done < "$t/current"
cp "$t/current" current.txt
cd ..
python3 scripts/packages.py manifest "$t/plan"
