#!/usr/bin/env python3
"""Static head tags for the Webflow TEST site (Denys 09.12, Safari speed): no document.write, so the browser's
preload scanner sees every file. Each file is content-hashed in static/ and pinned to the commit that added it,
so a publish never changes the URL of a file that did not change.
  stage        copy new hashed files from wfdist/ (wf_host.py prep) into static/
  pin <sha>    record <sha> for files in static/ that have no pin yet (run after commit + push)
  head <path>  print the head block for a published path (e.g. / , /en/price , /leistungen/cover-up)
"""
import json, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ST = os.path.join(ROOT, 'static'); WF = os.path.join(ROOT, 'wfdist'); PINS = os.path.join(ST, 'pins.json')
CDN = 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@%s/static/%s'
def pins(): return json.load(open(PINS)) if os.path.exists(PINS) else {}

def stage():
    os.makedirs(ST, exist_ok=True)
    for f in os.listdir(WF):
        if f.startswith('ds-') and not os.path.exists(os.path.join(ST, f)):
            shutil.copy(os.path.join(WF, f), ST); print('new', f)

def pin(sha):
    p = pins()
    for f in sorted(os.listdir(ST)):
        if f.startswith('ds-') and f not in p: p[f] = sha; print('pin', f, sha[:7])
    json.dump(p, open(PINS, 'w'), indent=1, sort_keys=True)

def files_for(path):  # same routing as dist/boot.js
    e = re.sub(r'^/en(?=/|$)', '', path.rstrip('/')) or '/'
    R = lambda r: re.search(r, e); P = '(leistungen|services)'
    if e == '/': return ['home.css'], ['home.js']
    c, j = ['inner.css'], []
    if R(r'^/(blog|blog-en)/.'): c.append('post.css')
    elif R(r'^/blog$'): c.append('blog.css')
    elif R(r'^/faq$'): c.append('faq.css'); j = ['faq.js']
    elif R(r'^/(impressum|policies)$'): c.append('legal.css')
    elif R(r'^/(iryna|luis|natali|ulyana)$'): c.append('artist.css')
    elif R(r'^/(kontakt|contact)$'): c.append('kontakt.css')
    elif R('^/' + P + '$'): c.append('leistungen.css'); j = ['leistungen.js']
    elif R(r'^/portfolio$'): c.append('portfolio.css')
    elif R(r'^/(preise|price)$'): c.append('preise.css'); j = ['preise.js']
    elif R(r'^/shop$'): c.append('shop.css')
    elif R(r'^/(tattoo-stile|tattoo-style)$'): c.append('stile.css')
    elif R(r'^/(uber-uns|about-us)$'): c.append('about.css'); j = ['about.js']
    elif R('^/' + P + '/(club-karte|club-card)$'): c.append('club.css')
    elif R('^/' + P + '/(narben-cover-up|scar-cover-up)$'): c += ['service.css', 'scar.css']; j = ['leistungen.js', 'scar.js']
    elif R('^/' + P + '/.'): c.append('service.css'); j = ['leistungen.js']
    return c, j

def url(src):
    man = json.load(open(os.path.join(WF, 'manifest.json'))); n = man[src]['name']; return CDN % (pins()[n], n)

def head(path):
    c, j = files_for(path)
    boot = open(os.path.join(ROOT, 'dist', 'boot.js'), encoding='utf-8').read().split('\n')
    early = boot[1].replace('\r', '')  # the html class lines (preloader / page cover), must run before first paint
    o = ['<!-- blitz-ds start -->', '<link rel="preconnect" href="https://cdn.jsdelivr.net">', '<link rel="preconnect" href="https://cdnjs.cloudflare.com">',
         '<script>(function(){var h=document.documentElement;' + early + '})();</script>',
         '<link rel="stylesheet" href="%s">' % url('blitz-ds.css')]
    o += ['<link rel="stylesheet" href="%s">' % url('pages/' + x) for x in c]
    o += ['<link rel="stylesheet" href="%s">' % url('wf-fixes.css'), '<script src="%s" defer></script>' % url('blitz-ds.js')]
    o += ['<script src="%s" defer></script>' % url('pages/' + x) for x in j]
    o.append('<!-- blitz-ds end -->')
    return '\n'.join(o)

if __name__ == '__main__':
    a = sys.argv[1]
    if a == 'stage': stage()
    elif a == 'pin': pin(sys.argv[2])
    elif a == 'head': print(head(sys.argv[2]))

def site():
    """One site-head block: the shared files as static tags (the preload scanner sees them), the page's own files
    from an inline map (no boot.js round trip)."""
    man = json.load(open(os.path.join(WF, 'manifest.json')))
    U = {k: url(k) for k in man}
    boot = open(os.path.join(ROOT, 'dist', 'boot.js'), encoding='utf-8').read().replace('\r', '').split('\n')
    early, route = boot[1], boot[2] + '\n' + boot[3] + '\n' + boot[4]
    js = ("(function(){var d=document,h=d.documentElement;" + early + "\n" + route + "\n"
          "var U=" + json.dumps({k[6:]: v for k, v in U.items() if k.startswith('pages/')}, separators=(',', ':')) + ",o='';"
          "c.forEach(function(x){o+='<link rel=\"stylesheet\" href=\"'+U[x]+'\">'});"
          "o+='<link rel=\"stylesheet\" href=\"" + U['wf-fixes.css'] + "\">';"
          "j.forEach(function(x){o+='<script src=\"'+U[x]+'\" defer><\\/script>'});d.write(o)})();")
    o = ['<!-- blitz-ds start -->', '<link rel="preconnect" href="https://cdn.jsdelivr.net">',
         '<link rel="preconnect" href="https://cdnjs.cloudflare.com">',
         '<link rel="stylesheet" href="%s">' % U['blitz-ds.css'],
         '<script src="%s" defer></script>' % U['blitz-ds.js'],
         '<script>' + js + '</script>', '<!-- blitz-ds end -->']
    return '\n'.join(o)
if __name__ == '__main__' and sys.argv[1] == 'site': print(site())
