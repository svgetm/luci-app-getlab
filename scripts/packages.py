"""Read the declarative subset of module Makefiles. Never execute package metadata."""
import hashlib
import json
import re
import sys
from pathlib import Path
from graphlib import TopologicalSorter

def fields(path):
    return dict(re.findall(r'^([A-Z_]+):=(.*)$', path.read_text(), re.M))

def check(value, pattern=r'[a-z0-9][a-z0-9._-]*'):
    if not re.fullmatch(pattern, value):
        raise SystemExit('Invalid package metadata: '+repr(value))
    return value

def plan(target):
    root = fields(Path('Makefile'))
    version = check(root['PKG_VERSION']+'-r'+root['PKG_RELEASE'],r'\d+\.\d+\.\d+-r\d+')
    packages, owners, apps = {}, {}, set()
    def add(name, kind, deps, module, title, language='', parent=''):
        check(name)
        if name in packages or not title or '\t' in title:
            raise SystemExit('Duplicate or invalid package '+name)
        packages[name] = dict(name=name, type=kind, version=version, architecture='noarch',
            file=f'{name}-{version}.apk', dependencies=deps, module=module, title=title)
        if language:
            for legal in ['LICENSE','NOTICE']:
                claim(f'usr/share/licenses/{name}/{legal}',name)
            packages[name].update(language=language, parent=parent)

    def claim(path, owner):
        if any(path.startswith(old+'/') or old.startswith(path+'/') for old in owners):
            raise SystemExit('File/directory collision '+path)
        if path in owners or re.search(r'(^|/)(\.|preview|tests?|docs/)|\.(cjs|md|map)$',path,re.I):
            raise SystemExit(f'Forbidden or duplicate path {path} in {owner}')
        owners[path] = owner

    aliases = {r[0]:r[1] for line in Path('scripts/languages.tsv').read_text().splitlines()
               if len(r:=line.split('\t'))==3}
    for mk in sorted(Path('modules').glob('*/Makefile')):
        d, m = mk.parent, fields(mk)
        name = check(m['PKG_NAME'])
        if not m['TITLE'].strip() or '|' in m['TITLE'] or name != d.name:
            raise SystemExit('Directory mismatch '+name)
        kind = check(m['TYPE'], 'app|core|library|service')
        module = check(m['MODULE']) if kind=='app' else ''
        if module and module in apps:
            raise SystemExit('Duplicate module '+module)
        apps.add(module)
        deps = [check(x) for x in m['DEPENDS'].split()]
        deps += ['!'+check(x,r'[a-z0-9.-]+<[0-9.]+') for x in m.get('CONFLICTS','').split()]
        add(name,kind,deps,module,m['TITLE'])
        for legal in ['LICENSE','NOTICE']:
            claim(f'usr/share/licenses/{name}/{legal}',name)
        for tree,prefix in [('root',''),('htdocs','www/')]:
            for path in (d/tree).rglob('*'):
                if path.is_symlink():
                    raise SystemExit('Symlink '+str(path))
                if path.is_file():
                    claim(prefix+str(path.relative_to(d/tree)),name)
        for po in sorted(d.glob('po/*/*.po')):
            tag = po.parent.name
            if tag=='templates':
                continue
            check(tag,r'[a-z]{2,3}([_-][a-zA-Z0-9]+)*')
            lang = check(aliases.get(tag,tag.lower().replace('_','-')))
            domain = check(m['DOMAIN'])
            if po.stem!=domain:
                raise SystemExit('Unexpected PO domain')
            pkg = f'luci-i18n-{domain}-{lang}'
            add(pkg,'language',[name],module,'Translation for '+name+' - '+lang,lang,name)
            packages[pkg]['source']=str(po)
            claim('etc/uci-defaults/'+pkg,pkg)
            claim(f'usr/lib/lua/luci/i18n/{domain}.{lang}.lmo',pkg)
    graph = {n:[x for x in p['dependencies'] if x in packages] for n,p in packages.items()}
    if not packages:
        raise SystemExit('No modules')
    for n,p in packages.items():
        for dep in p['dependencies']:
            if dep.startswith(('getlab-','luci-lib-getlab','luci-app-getlab')) and dep not in packages:
                raise SystemExit('Missing module '+dep)
        p['internal']=graph[n]
        p['dependencies']=[x+'='+version if x in packages else x for x in p['dependencies']]
        p['external']=[x for x in p['dependencies'] if not x.startswith('!') and '=' not in x]
    order=list(TopologicalSorter(graph).static_order())
    if target=='--list':
        print('\n'.join(order))
        sys.exit()
    if target!='--all' and target not in graph:
        raise SystemExit('Unknown target '+target)
    selected=set(order if target=='--all' else [target])
    for n in reversed(order):
        if n in selected:
            selected.update(graph[n])
    for n in order:
        if packages[n].get('parent') in selected:
            selected.add(n)
    return dict(version=version,packages=[packages[n] for n in order if n in selected])

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

if __name__=='__main__':
    command,arg=sys.argv[1:]
    if command=='plan':
        data=plan(arg)
        print(json.dumps(data))
    else:
        data=json.loads(Path(arg).read_text())
        for p in data['packages']:
            if command=='rows':
                print('|'.join([p['name'],p['type'],' '.join(p['dependencies']),p['title'],p.get('source',''),p.get('language','')]))
            else:
                p.pop('source',None)
                path=Path('dist')/p['file']
                p.update(size=path.stat().st_size,sha256=digest(path))
        if command=='manifest':
            path=Path('dist/manifest.json')
            path.write_text(json.dumps(data,indent=2)+'\n')
            Path('dist/manifest.json.sha256').write_text(digest(path)+'  manifest.json\n')
