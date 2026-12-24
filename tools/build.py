#!/usr/bin/env python3
"""Build dist/ from the local Blitz copy (blitz-local/site).

    python3 -I tools/build.py <path to blitz-local/site> <version, e.g. v0.2.0>

What it does
- dist/blitz-ds.css  = _ds/ds.css + type.css + global.css           (every page, <head>)
- dist/blitz-ds.js   = _ds/global.js without preview-only blocks     (every page, <head>, defer)
- dist/pages/*.css|js = the per-page files                           (only the pages that use them)
- dist/media/  = videos/images that live in _ds/ (hero videos, footer, reviews, shop hero)
- dist/client/ = every /_client/ file the CSS, JS or pages refer to
- Local paths (/_client/, /_ds/<media>, /_assets/cdn.prod.website-files.com/) become absolute
  jsDelivr / Webflow CDN URLs pinned to <version>.
- Never shipped: toggle.js, settings-panel.js, pattern-panel.js, *.before-*, styleguide, _review,
  and every block in global.js that only runs on localhost / LAN preview hosts.
"""
import re, shutil, sys
from pathlib import Path

SITE = Path(sys.argv[1]).resolve()
VER = sys.argv[2] if len(sys.argv) > 2 else "rel"
DS = SITE / "_ds"
ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
BASE = f"https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@{VER}/dist/"
WF_CDN = "https://cdn.prod.website-files.com/"
MEDIA_EXT = (".mp4", ".webm", ".jpg", ".jpeg", ".png", ".webp", ".svg")
PAGE_FILES = ["about", "artist", "blog", "club", "faq", "home", "inner", "kontakt", "legal",
              "leistungen", "portfolio", "post", "preise", "scar", "service", "shop", "stile"]
LOCAL_GUARD = re.compile(r"if \(!\s*/\^\(localhost")

used_client = set()


def rewrite(text, kind="css", depth=0):
    """CSS: urls relative to the file. JS: prefixed with __dsB, the dist/ root found from the script's own src."""
    text = _rewrite(text)
    if kind == "css":
        text = text.replace(BASE, "../" * depth)
    else:
        text = re.sub(r"(['\"])" + re.escape(BASE), lambda m: "__dsB+" + m.group(1), text)
        if BASE in text:
            raise SystemExit("unquoted CDN path left in JS")
        # files that only exist locally were swapped for a Webflow-side hook (window.dsX); we host them, so use them
        text = re.sub(r"local \? (__dsB\+'[^']+') : \(window\.\w+ \|\| ''\)", r"\1", text)
        text = JS_HEAD.format(up="../" * depth) + text
    return text


JS_HEAD = "var __dsB=((document.currentScript||{{}}).src||'').replace(/[^/]*$/,'')+'{up}';\n"


_ASSET_NAMES = None


def asset_names():
    """Webflow asset id -> file name, from the image URLs in the local pages. The TEST site is a copy with new asset
    ids, so a CSS rule keyed by id (img[src*="<id>"]) must also match the file name, which stays the same."""
    global _ASSET_NAMES
    if _ASSET_NAMES is None:
        _ASSET_NAMES = {}
        pat = re.compile(r"([0-9a-f]{24})_([^\"'\s?/]+?)(?:-p-\d+)?\.(?:webp|jpe?g|png|avif|gif|svg)")
        for page in SITE.rglob("*.html"):
            for i, n in pat.findall(page.read_text(encoding="utf-8", errors="ignore")):
                _ASSET_NAMES.setdefault(i, n)
    return _ASSET_NAMES


def by_file_name(text):
    def sub(m):
        name = asset_names().get(m.group(2))
        if not name:
            return m.group(0)
        return ':is([src*="%s"], [src*="_%s."])' % (m.group(2), name)
    text = re.sub(r'\[src\*=(["\'])([0-9a-f]{24})\1\]', sub, text)
    # rules keyed by a local folder path ([src*="photo/22."]) never match a Webflow asset URL (.../<id>_22.webp):
    # also match the file name after the asset id
    return re.sub(r'(?<!:is\()\[src\*=(["\'])(?:/?_?client/)?(?:[\w-]+/)+([\w.-]+?\.)\1\]',
                  lambda m: ':is(%s, [src*="_%s"])' % (m.group(0), m.group(2)), text)


def _rewrite(text):
    text = by_file_name(text)
    # attribute selectors match the served URL, which ends in .../dist/client/...: keep them path-independent
    text = re.sub(r'(\[src\*=["\'])/_client/', r'\1/client/', text)
    def client(m):
        used_client.add(m.group(1))
        return BASE + "client/" + m.group(1)
    text = re.sub(r"/_client/([A-Za-z0-9_./-]+\.(?:webp|jpg|jpeg|png|mp4|webm))", client, text)
    # dir prefixes used by JS that builds file names ('/_client/video/price-hero-' + ...)
    text = re.sub(r"(['\"])/_client/", lambda m: m.group(1) + BASE + "client/", text)
    text = re.sub(r"/_ds/([A-Za-z0-9_-]+\.(?:webp|jpg|jpeg|png|mp4|webm))",
                  lambda m: BASE + "media/" + m.group(1), text)
    text = text.replace("/_assets/cdn.prod.website-files.com/", WF_CDN)
    # images edited in the preview under their live file name: the live CDN still serves the old file, so serve
    # the edited copy from wf-upload/ (same name)
    for f in (ROOT / "wf-upload").iterdir():
        text = re.sub(re.escape(WF_CDN) + r"[0-9a-f]{24}/[0-9a-f]{24}_" + re.escape(f.name),
                      BASE + "../wf-upload/" + f.name, text)
    return text


def strip_preview(js):
    """Drop top-level IIFEs that return early unless the host is localhost / LAN (preview tools)."""
    lines = js.split("\n")
    out, i, dropped = [], 0, 0
    while i < len(lines):
        if lines[i].startswith("(function"):
            j = i
            while j < len(lines) and not lines[j].startswith("})("):
                j += 1
            block = lines[i:j + 1]
            head = "\n".join(block[:4])
            if (LOCAL_GUARD.search(head) and "return" in head) or "get('dsf')" in head:
                # also drop the comment lines right above it
                while out and out[-1].startswith(("//", "/*", "   ")) and not out[-1].startswith("    "):
                    out.pop()
                dropped += 1
                i = j + 1
                continue
            out.extend(block)
            i = j + 1
            continue
        out.append(lines[i])
        i += 1
    return "\n".join(out), dropped


GRID_TOGGLE = re.compile(r"// Column grid overlay:.*?\n\}\)\(\);\n", re.S)  # preview only: never on Webflow (Denys 08.12)


def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    (DIST / "pages").mkdir(parents=True)
    css = "\n".join((DS / f).read_text(encoding="utf-8") for f in ("ds.css", "type.css", "global.css"))
    # Denys 09.12: two-part buttons keep the cut inner corners on phones too (drop the old phone-only 4px rule if the preview still has it)
    css = css.replace(":is(.header-2026, .main-wrapper) :is(a.button, a.button-case) > div:is(div, #ds-x) { border-radius: 4px !important; }", "")
    (DIST / "blitz-ds.css").write_text(rewrite(css, "css", 0) + "\n.ds-grid{display:none!important}\n" + (Path(__file__).with_name("global-styles-embed.css")).read_text(encoding="utf-8"), encoding="utf-8")
    js, dropped = strip_preview((DS / "global.js").read_text(encoding="utf-8"))
    # Webflow: DS sections that only exist as an HTML embed (.w-embed > section) still get the type roles (ds-t-*),
    # as they do in the preview where they are plain HTML
    SKIP = "if (e.closest('.section-contact, .ti-widget, .w-embed, form,"
    if js.count(SKIP) != 1:
        raise SystemExit("type-role skip line not found: check global.js")
    js = js.replace(SKIP, "if (e.closest('.section-contact, .ti-widget, .w-embed:not(:has(> section)), form,")
    js, n = GRID_TOGGLE.subn("", js)
    if n != 1:
        raise SystemExit("grid toggle block not found: check global.js")
    (DIST / "blitz-ds.js").write_text((Path(__file__).with_name("wf-pre.js")).read_text(encoding="utf-8") + rewrite(js, "js", 0) + (Path(__file__).with_name("wf-fixes.js")).read_text(encoding="utf-8"), encoding="utf-8")
    for name in PAGE_FILES:
        for ext in (".css", ".js"):
            src = DS / (name + ext)
            if src.exists():
                out = rewrite(src.read_text(encoding="utf-8"), ext[1:], 1)
                if name == "leistungen" and ext == ".js":
                    # Webflow images carry a srcset of the tattoo photo: the cloned scar photo must drop it, or it shows the tattoo again
                    OLD = "scar.alt = ''; scar.setAttribute('aria-hidden', 'true');"
                    if out.count(OLD) != 1:
                        raise SystemExit("scar clone line not found: check leistungen.js")
                    out = out.replace(OLD, "scar.alt = ''; scar.removeAttribute('srcset'); scar.removeAttribute('sizes'); scar.setAttribute('aria-hidden', 'true');")
                (DIST / "pages" / (name + ext)).write_text(out, encoding="utf-8")
    # boot.js: the one script Webflow loads (sync, in <head>); it writes every other tag for the page
    shutil.copy2(Path(__file__).with_name("boot.js"), DIST / "boot.js")
    # Home merch marquee photos: global.js reads them from dist/img/<uuid>.webp next to blitz-ds.js
    shutil.copytree(Path(__file__).parent.parent / "assets" / "img", DIST / "img")
    shutil.copy(Path(__file__).with_name("wf-fixes.css"), DIST / "wf-fixes.css")
    # media from _ds
    (DIST / "media").mkdir()
    for f in DS.iterdir():
        if f.suffix.lower() in MEDIA_EXT and ".before-" not in f.name:
            shutil.copy2(f, DIST / "media" / f.name)
    # client files referenced by pages too (markup moves to Webflow, files stay on the CDN)
    for page in SITE.rglob("index.html"):
        rel = page.relative_to(SITE).parts[0]
        if rel.startswith("_") or rel == "styleguide":
            continue
        for m in re.finditer(r"/_client/([A-Za-z0-9_./-]+\.(?:webp|jpg|jpeg|png|mp4|webm))", page.read_text(encoding="utf-8")):
            used_client.add(m.group(1))
    # JS builds some names at runtime: ship whole video folder
    for f in (SITE / "_client" / "video").glob("*"):
        used_client.add("video/" + f.name)
    missing = []
    for rel in sorted(used_client):
        src = SITE / "_client" / rel
        if not src.exists():
            missing.append(rel); continue
        dst = DIST / "client" / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    left = []
    for f in DIST.rglob("*"):
        if f.suffix in (".css", ".js"):
            t = f.read_text(encoding="utf-8")
            for pat in ("/_client/", "/_assets/", "settings-panel", "pattern-panel"):
                if pat in t:
                    left.append(f"{f.relative_to(DIST)}: {pat}")
    print(f"{VER}: dropped {dropped} preview blocks, {len(used_client) - len(missing)} client files, missing {missing}")
    print("left local refs:", left or "none")


main()
