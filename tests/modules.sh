#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R modules Makefile LICENSE NOTICE scripts "$tmp/"
cd "$tmp"
bash scripts/build.sh --list
for mk in modules/*/Makefile; do
 name=$(basename "$(dirname "$mk")")
 bash scripts/build.sh "$name" >/dev/null
 python3 - "$name" <<'PY'
import sys,json,hashlib,pathlib
d=json.load(open('dist/manifest.json'))
seen=set()
for p in d['packages']:
 f=pathlib.Path('dist')/p['file']
 assert f.stat().st_size==p['size'] and hashlib.sha256(f.read_bytes()).hexdigest()==p['sha256']
 assert p['architecture']=='noarch' and set(p['internal'])<=seen
 assert p['version']==d['version']
 seen.add(p['name'])
assert sys.argv[1] in seen
if sys.argv[1]=='getlab-core': assert len(seen)==1
PY
 bash scripts/build.sh --clean
 test ! -f dist/manifest.json
done
# A module with only core as internal dependency must not pull in the web UI.
mkdir -p modules/sample/root/usr/share/rpcd/ucode
printf 'PKG_NAME:=sample\nTYPE:=service\nTITLE:=Sample\nDEPENDS:=sample\n' > modules/sample/Makefile
if bash scripts/build.sh --list 2>err; then exit 1;fi
grep -q CycleError err
sed -i 's/DEPENDS:=sample/DEPENDS:=getlab-core/' modules/sample/Makefile
touch modules/sample/root/usr/share/rpcd/ucode/getlab-core
if bash scripts/build.sh --list 2>err;then exit 1;fi
grep -q 'duplicate path' err
mv modules/sample/root/usr/share/rpcd/ucode/{getlab-core,sample}
bash scripts/build.sh sample >/dev/null
test "$(wc -l < dist/current.txt)" = 2
if grep -q '^luci-' dist/current.txt;then exit 1;fi
mkdir -p modules/sample/po/ru
printf 'DOMAIN:=getlab-example\n' >> modules/sample/Makefile
sed 's/msgctxt "getlab"/msgctxt "getlab-example"/' modules/luci-app-getlab/po/ru/getlab.po > modules/sample/po/ru/getlab-example.po
bash scripts/build.sh sample >/dev/null
grep -q '^luci-i18n-getlab-example-ru-' dist/current.txt
echo 'Graph, build isolation, manifest and collisions OK'
