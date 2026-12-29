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
valid_name() {
    case "$1" in ''|[!a-z0-9]*|*[!a-z0-9._-]*) fail "Invalid name";; esac
}
field() {
    jsonfilter -i manifest.json -e "@.packages[$1].$2"
}
resolve() {
    local pkg idx dep children ext
    pkg=$1
    valid_name "$pkg"
    [ ! -f "done-$pkg" ] || return 0
    [ ! -f "active-$pkg" ] || fail "Dependency cycle"
    : > "active-$pkg"
    idx=$(awk -v name="$pkg" '$0==name {print NR-1}' names)
    case "$idx" in ''|*[!0-9]*) fail "Unknown or duplicate package: $pkg";; esac
    [ "$(field "$idx" name)" = "$pkg" ] || fail "Invalid package index"
    [ "$(field "$idx" version)" = "$version" ] || fail "Package version mismatch"
    [ "$(field "$idx" architecture)" = noarch ] || fail "Unexpected architecture"
    [ "$(field "$idx" file)" = "$pkg-$version.apk" ] || fail "Invalid filename"
    children=$(field "$idx" 'internal[*]' || true)
    for dep in $children; do resolve "$dep"; done
    ext=$(field "$idx" 'external[*]' || true)
    for dep in $ext; do
        valid_name "$dep"
        installed "$dep" || fail "Missing dependency: $dep"
    done
    echo "$idx" >> queue
    : > "done-$pkg"
}
modular() {
    if [ -n "${GETLAB_PIN_HASH:-}" ]; then
        printf '%s  manifest.json\n' "$GETLAB_PIN_HASH" > manifest.json.sha256
    else
        asset manifest.json.sha256
    fi
    read -r hash entry < manifest.json.sha256 || fail "Invalid manifest checksum"
    case "$hash" in *[!0-9a-f]*) fail "Invalid checksum";; esac
    [ "$entry" = manifest.json ] && [ "${#hash}" = 64 ] || fail "Invalid checksum record"
    asset manifest.json
    printf '%s  manifest.json\n' "$hash" | sha256sum -c - || fail "Manifest mismatch"
    [ "$(jsonfilter -i manifest.json -e '@.version')" = "$version" ] || fail "Version mismatch"
    jsonfilter -i manifest.json -e '@.packages[*].name' > names || fail "Invalid manifest"
    : > apps
    : > translations
    i=0
    while read -r pkg; do
        valid_name "$pkg"
        kind=$(field "$i" type)
        case "$kind" in
            app) key=$(field "$i" module); valid_name "$key"; echo "$key $pkg" >> apps ;;
            language)
                parent=$(field "$i" parent); valid_name "$parent"
                if [ "$(field "$i" language)" = "$lang" ]; then echo "$parent $pkg" >> translations; fi ;;
        esac
        i=$((i+1))
    done < names
    if [ "$list" = 1 ]; then cat apps; return; fi
    if [ "$all" = 1 ]; then modules=$(awk '{print $1}' apps); else
        case "$modules" in ''|,*|*,|*,,*|*[!a-z0-9_,-]*) fail "Invalid module list";; esac
        modules=$(echo "$modules" | tr ',' ' ')
    fi
    for key in $modules; do
        pkg=$(awk -v k="$key" '$1==k {print $2}' apps)
        [ -n "$pkg" ] || fail "Unknown module: $key"
        resolve "$pkg"
    done
    # Keep installed modules compatible when a shared dependency changes.
    while read -r key pkg; do
        if installed "$pkg"; then resolve "$pkg"; fi
    done < apps
    while read -r parent pkg; do
        if [ -f "done-$parent" ]; then resolve "$pkg"; fi
    done < translations
    set --
    while read -r idx; do
        pkg=$(field "$idx" name)
        file="$pkg-$version.apk"
        hash=$(field "$idx" sha256)
        case "$hash" in *[!0-9a-f]*) fail 'Invalid hash';; esac
        [ "${#hash}" = 64 ] || fail 'Invalid hash length'
        if [ "$check" = 0 ] && apk info --repositories-file /dev/null -v -e "$pkg" 2>/dev/null | grep -Fxq "$pkg-$version"; then continue; fi
        asset "$file"
        printf '%s  %s\n' "$hash" "$file" | sha256sum -c - || fail "Checksum mismatch: $file"
        set -- "$@" "./$file"
    done < queue
    if [ "$check" = 1 ]; then echo 'Checksums OK. No changes made.'; return; fi
    if [ "$#" = 0 ]; then echo 'Already up to date'; return; fi
    apk add --no-network --allow-untrusted --repositories-file /dev/null "$@"
}
main() {
    lang=auto
    check=0
    set -f
    list=0 all=0 modules=dashboard
    while [ "$#" -gt 0 ]; do
        option=$1; shift
        case "$option" in
            --list) list=1; check=1 ;;
            --all) all=1 ;;
            --modules) [ "$#" -gt 0 ] || fail "Missing module list"; modules=$1; shift ;;
            --ru) lang=ru ;;
            --en) lang=en ;;
            --check) check=1 ;;
            --help) echo 'Usage: sh install.sh [--ru | --en] [--check] [--list | --all | --modules dashboard]'; return 0 ;;
            *) fail "Unknown option: $option" ;;
        esac
    done
    [ -f /etc/openwrt_release ] || fail 'OpenWrt required'
    for tool in apk wget sha256sum jsonfilter mktemp; do
        command -v "$tool" >/dev/null || fail "Missing command: $tool"
    done
    [ "$check" = 1 ] || [ "$(id -u)" = 0 ] || fail 'Run as root'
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
    repo=${GETLAB_PIN_REPO:-svgetm/luci-app-getlab}
    case "$repo" in *[!a-zA-Z0-9_./-]*|*..*) fail 'Invalid repository';; esac
    printf '%s\n' "$repo" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' || fail 'Invalid repository'
    api="https://api.github.com/repos/$repo/releases"
    endpoint=latest
    if [ -n "${GETLAB_PIN_VERSION:-}" ]; then
        case "$GETLAB_PIN_VERSION" in *[!0-9r.-]*) fail 'Invalid pin';; esac
        endpoint=tags/v$GETLAB_PIN_VERSION
        case "${GETLAB_PIN_HASH:-}" in ''|*[!0-9a-f]*) fail 'Invalid pin digest';; esac
        [ "${#GETLAB_PIN_HASH}" = 64 ] || fail 'Invalid digest length'
    fi
    download release.json "$api/$endpoint" || fail 'Cannot fetch latest GitHub release'
    tag=$(jsonfilter -i release.json -e '@.tag_name') || fail 'Cannot read release tag'
    case "$tag" in *[!0-9vr.-]*) fail 'Invalid release tag';; esac
    printf '%s\n' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+-r[0-9]+$' || fail 'Unsupported release tag'
    version=${tag#v}
    [ "$version" = "${GETLAB_PIN_VERSION:-$version}" ] || fail 'Unexpected tag'
    base="https://github.com/$repo/releases/download/$tag"
    echo "GetLab $version ($lang)"
    case "$version" in
        0.1.*|0.2.*)
            if [ "$list" = 1 ]; then echo dashboard; return; fi
            [ "$modules" = dashboard ] || fail 'Unknown legacy module'
            for dep in luci-base rpcd-mod-luci rpcd-mod-ucode ucode-mod-fs; do
                installed "$dep" || fail "Missing dependency: $dep"
            done ;;
        *) modular; return ;;
    esac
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
