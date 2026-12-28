#!/usr/bin/env python3
"""Webflow-hosted layer (Denys 09.12): CSS/JS go to Webflow Assets (same CDN as the site), media stay on jsDelivr
pinned to MEDIA_SHA so their URLs do not change on every publish.
  prep  -> wfdist/<name>.<hash8>.<ext> + wfdist/manifest.json (md5 for create_asset)
  boot  -> wfdist/boot.<hash8>.js from wfdist/uploaded.json {file: assetUrl}; prints SRI
"""
import hashlib, json, os, re, sys, base64, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist'); OUT = os.path.join(ROOT, 'wfdist')
SITE = '6af4aa809d5f6ede210ed0fb'
MEDIA_SHA = os.environ.get('MEDIA_SHA', '16f23cb14b84f0622b36a8b3e5cbe6310379d89b')
MB = 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@%s/dist/' % MEDIA_SHA
FILES = ['blitz-ds.css', 'wf-fixes.css', 'blitz-ds.js'] + ['pages/' + f for f in sorted(os.listdir(os.path.join(DIST, 'pages')))]

def css(s, in_pages):
    def fix(m):
        q, u = m.group(1), m.group(2)
        if re.match(r'(data:|https?:|#|/)', u): return m.group(0)
        p = os.path.normpath(os.path.join('pages' if in_pages else '', u)).replace('\\', '/')
        return 'url(%s%s%s%s)' % (q, MB, p, q)
    return re.sub(r'url\(\s*(["\']?)([^)"\']+)\1\s*\)', fix, s)

def js(s):
    s = re.sub(r"own \? own\.src\.replace\(/blitz-ds\\\.js\$/, '(\w+/)'\) : ''", lambda m: "'%s%s'" % (MB, m.group(1)), s)
    return re.sub(r"var __dsB=\(\(document\.currentScript\|\|\{\}\)\.src\|\|''\)\.replace\(/\[\^/\]\*\$/,''\)\+'(\.\./)?';",
                  "var __dsB='%s';" % MB, s)

def prep():
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    man = {}
    for f in FILES:
        s = open(os.path.join(DIST, f), encoding='utf-8').read()
        s = css(s, f.startswith('pages/')) if f.endswith('.css') else js(s)
        b = s.encode('utf-8'); h = hashlib.md5(b).hexdigest()
        stem, ext = os.path.splitext(os.path.basename(f))
        name = 'ds-%s.%s%s' % (stem, h[:8], ext)
        open(os.path.join(OUT, name), 'wb').write(b)
        man[f] = {'name': name, 'md5': h, 'type': 'text/css' if ext == '.css' else 'application/javascript'}
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    left = [m for m in man.values()]
    for f, m in man.items(): print(f, m['name'], m['md5'])

def boot():
    man = json.load(open(os.path.join(OUT, 'manifest.json')))
    up = json.load(open(os.path.join(OUT, 'uploaded.json')))  # name -> asset url
    U = {f: up[m['name']] for f, m in man.items()}
    src = open(os.path.join(DIST, 'boot.js'), encoding='utf-8').read()
    # same logic as boot.js; only the URL builder changes: B+'x' -> U['x']
    m = 'var U=%s;' % json.dumps(U, separators=(',', ':'))
    src = src.replace("var B=((document.currentScript||{}).src||'').replace(/[^/]*$/,''),d=document", m + "var d=document", 1)
    src = src.replace("'<link rel=\"stylesheet\" href=\"'+B+'blitz-ds.css\">'", "'<link rel=\"stylesheet\" href=\"'+U['blitz-ds.css']+'\">'")
    src = src.replace("href=\"'+B+'pages/'+x+'\">'", "href=\"'+U['pages/'+x]+'\">'")
    src = src.replace("href=\"'+B+'wf-fixes.css\">'", "href=\"'+U['wf-fixes.css']+'\">'")
    src = src.replace("src=\"'+B+'blitz-ds.js\" defer>", "src=\"'+U['blitz-ds.js']+'\" defer>")
    src = src.replace("src=\"'+B+'pages/'+x+'\" defer>", "src=\"'+U['pages/'+x]+'\" defer>")
    assert '+B+' not in src and 'var B=' not in src, 'boot rewrite failed'
    b = src.encode('utf-8'); h = hashlib.md5(b).hexdigest()
    name = 'ds-boot.%s.js' % h[:8]; open(os.path.join(OUT, name), 'wb').write(b)
    print(name, h, 'sha384-' + base64.b64encode(hashlib.sha384(b).digest()).decode(), len(b))

if __name__ == '__main__':
    {'prep': prep, 'boot': boot}[sys.argv[1]]()
