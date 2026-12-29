#!/bin/sh
set -eu
[ "$#" -eq 3 ] || [ "$#" -eq 5 ] || {
 echo 'Usage: sh install.sh OWNER/REPO VERSION SHA256 [LANGUAGE LANGUAGE_SHA256]' >&2
 exit 1
}
# Modular releases use the adjacent manifest-aware bootstrap with a pinned digest.
case "$2" in
 0.1.*|0.2.*) ;;
 *)
  [ "$#" = 3 ] || { echo 'Pass the manifest digest only' >&2; exit 1; }
  export GETLAB_PIN_REPO="$1" GETLAB_PIN_VERSION="$2" GETLAB_PIN_HASH="$3"
  exec sh "$(dirname "$0")/../install.sh" ;;
esac
repo=$1
v=$2
case "$*" in *'
'*) exit 1;; esac
printf '%s\n' "$repo" | grep -Eq '^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$'
printf '%s\n' "$v" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+-r[0-9]+$'
test -f /etc/openwrt_release
command -v apk >/dev/null
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
download() {
    target=$1
    shift
    for attempt in 1 2; do
        if wget -T 15 -O "$target" "$@" 2>wget.log && [ -s "$target" ]; then
            return 0
        fi
        printf 'GetLab: %s failed (attempt %s/2)\n' "$target" "$attempt" >&2
        sed 's/?.*/?[redacted]/' wget.log >&2
        if [ "$attempt" = 1 ]; then sleep 1; fi
    done
    return 1
}
asset() {
    asset_id=$(jsonfilter -i release.json -e "@.assets[@.name=\"$1\"].id" 2>/dev/null || true)
    case "$asset_id" in
        ''|*[!0-9]*) echo "GetLab: no unique asset ID for $1" >&2 ;;
        *)
            if download "$1" --header='Accept: application/octet-stream' "$api/assets/$asset_id"; then
                return 0
            fi ;;
    esac
    echo "GetLab: trying direct release URL for $1" >&2
    download "$1" "$base/$1" || { echo "GetLab: cannot download $1 from $base" >&2; exit 1; }
}
api="https://api.github.com/repos/$repo/releases"
base="https://github.com/$repo/releases/download/v$v"
if command -v jsonfilter >/dev/null; then
 download release.json "$api/tags/v$v" || : > release.json
fi
fetch() {
 printf '%s\n' "$2" | grep -Eq '^[a-f0-9]{64}$'
 asset "$1"
 echo "$2  $1" | sha256sum -c -
}
main=luci-app-getlab-$v.apk
fetch "$main" "$3"
if [ "$#" -eq 5 ]; then
 printf '%s\n' "$4" | grep -Eq '^[a-z]{2,3}(-[a-z0-9]+)*$'
 translation=luci-i18n-getlab-$4-$v.apk
 fetch "$translation" "$5"
fi
if [ "$#" -eq 5 ] && apk info --repositories-file /dev/null -e "luci-i18n-getlab-$4"; then
 apk add --no-network --allow-untrusted --repositories-file /dev/null "./$main" "./$translation"
 exit 0
fi
apk add --no-network --allow-untrusted --repositories-file /dev/null "./$main"
if [ "$#" -eq 5 ]; then
 apk add --no-network --allow-untrusted --repositories-file /dev/null "./$translation"
fi
