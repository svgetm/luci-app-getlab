#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for stamp in 1500000000 1750000000; do
 dir="$tmp/$stamp"
 mkdir "$dir"
 cp -R Makefile LICENSE NOTICE scripts modules "$dir/"
 find "$dir" -exec touch -d "@$stamp" {} +
 (cd "$dir" && GITHUB_OUTPUT= bash scripts/build.sh)
done
for stamp in 1500000000 1750000000; do
 dir="$tmp/$stamp/dist"
 cmp dist/manifest.json "$dir/manifest.json"
 cmp dist/current.txt "$dir/current.txt"
 while read -r pkg; do
  cmp "dist/$pkg" "$dir/$pkg"
  cmp "dist/$pkg.sha256" "$dir/$pkg.sha256"
  (cd "$dir" && sha256sum -c "$pkg.sha256")
 done < dist/current.txt
done
echo 'All APKs reproducible'
