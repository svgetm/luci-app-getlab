#!/bin/sh
# GetLab bootstrap for OpenWrt. The last line starts the installer.
set -eu
fail() { printf 'GetLab: %s\n' "$*" >&2; exit 1; }
installed() { apk info -e "$1" >/dev/null 2>&1; }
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
fetch_package() {
    file="$1-$version.apk"
    asset "$file.sha256"
    read -r hash entry < "$file.sha256" || fail "Invalid checksum file for $file"
    case "$hash" in *[!0-9a-f]*|'') fail "Invalid SHA-256 for $file";; esac
    [ "${#hash}" = 64 ] && [ "$entry" = "$file" ] || fail "Invalid checksum record for $file"
    asset "$file"
    printf '%s  %s\n' "$hash" "$file" | sha256sum -c - || fail "Checksum mismatch for $file"
}
main() {
    lang=auto
    check=0
    for option in "$@"; do
        case "$option" in
            --ru) lang=ru ;;
            --en) lang=en ;;
            --check) check=1 ;;
            --help) echo 'Usage: sh install.sh [--ru | --en] [--check]'; return 0 ;;
            *) fail "Unknown option: $option" ;;
        esac
    done
    [ -f /etc/openwrt_release ] || fail 'OpenWrt required'
    for tool in apk wget sha256sum jsonfilter mktemp; do
        command -v "$tool" >/dev/null || fail "Missing command: $tool"
    done
    [ "$check" = 1 ] || [ "$(id -u)" = 0 ] || fail 'Run as root'
    for dep in luci-base rpcd-mod-luci rpcd-mod-ucode ucode-mod-fs; do
        installed "$dep" || fail "Missing dependency. Install first: apk add $dep"
    done
    app=luci-app-getlab
    ru=luci-i18n-getlab-ru
    if installed "$ru"; then
        [ "$lang" != en ] || fail "Remove the translation first: apk del $ru"
        lang=ru
    elif [ "$lang" = auto ]; then
        lang=en
        case "$(uci -q get luci.main.lang 2>/dev/null || true)" in
            ru|ru-*|ru_*) lang=ru ;;
            auto|'') if installed luci-i18n-base-ru; then lang=ru; fi ;;
        esac
    fi
    umask 077
    tmp=$(mktemp -d /tmp/getlab.XXXXXX)
    trap 'rm -rf "$tmp"' EXIT
    trap 'exit 1' HUP INT TERM
    cd "$tmp"
    repo=svgetm/luci-app-getlab
    api="https://api.github.com/repos/$repo/releases"
    download release.json "$api/latest" || fail 'Cannot fetch latest GitHub release'
    tag=$(jsonfilter -i release.json -e '@.tag_name') || fail 'Cannot read release tag'
    case "$tag" in *[!0-9vr.-]*) fail 'Invalid release tag';; esac
    printf '%s\n' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+-r[0-9]+$' || fail 'Unsupported release tag'
    version=${tag#v}
    base="https://github.com/$repo/releases/download/$tag"
    echo "GetLab $version ($lang)"
    fetch_package "$app"
    mainfile="./$app-$version.apk"
    if [ "$lang" = ru ]; then
        fetch_package "$ru"
        langfile="./$ru-$version.apk"
    fi
    if [ "$check" = 1 ]; then echo 'Checksums OK. No changes made.'; return 0; fi
    if [ "$lang" = ru ] && installed "$ru"; then
        apk add --no-network --allow-untrusted --repositories-file /dev/null "$mainfile" "$langfile"
    else
        apk add --no-network --allow-untrusted --repositories-file /dev/null "$mainfile"
        if [ "$lang" = ru ]; then apk add --no-network --allow-untrusted --repositories-file /dev/null "$langfile"; fi
    fi
    echo 'Open LuCI > GetLab. Refresh with Ctrl+F5.'
}
main "$@"
