// Start-up queue (PageSpeed 22.12). The layer used to start in one go: about 0.7 s of blocked phone. tools/build-min.mjs wraps every
// top-level block of the layer in dsJob.add(), so the same blocks run in the same order, but the browser gets a breath between them.
// jQuery's ready (Webflow's sliders, menu, interactions) waits for the end of the queue, as it did when the layer was one task.
//   dsJob(fn)      -> a function that runs fn through the queue (for promise callbacks)
//   dsJob.add(fn)  -> queue fn; dsJob.steps(gen) -> run a generator now, piece by piece, before anything queued later
//   dsJob.after(fn)-> once every block has run and the document is parsed; dsJob.load(fn) -> the same, plus the window's load event
(function () {
  var q = [], on = false, idle = true, parsed = false, loaded = document.readyState === 'complete', open = false, late = [], ch = new MessageChannel(), jq = window.jQuery;
  function add(f) { q.push(f); kick(); }
  function kick() { if (!on) { on = true; ch.port2.postMessage(0); } }
  function safe(f) { try { return f(); } catch (e) { setTimeout(function () { throw e; }); } } // one broken block does not stop the rest
  function end() { // all blocks have run
    if (open || !parsed || q.length) return;
    open = true;
    late.splice(0).forEach(add); ready();
    if (jq && jq.holdReady) add(function () { jq.holdReady(false); });
  }
  ch.port1.onmessage = function () {
    var t = performance.now();
    while (q.length && performance.now() - t < 30) safe(q.shift());
    on = false;
    if (q.length) kick(); else end();
  };
  if (jq && jq.holdReady) jq.holdReady(true);
  var ready, drained = new Promise(function (r) { ready = r; });
  function job(f) { return function () { var a = arguments; add(function () { f.apply(null, a); }); }; }
  job.add = add;
  job.steps = function (g) { var it = g(); (function step() { var x = safe(function () { return it.next(); }); if (x && !x.done) { q.unshift(step); kick(); } })(); };
  job.after = function (f) { if (open) add(f); else late.push(f); };
  job.load = function (f) { job.after(function () { if (loaded) f(); else addEventListener('load', f); }); };
  job.drained = drained;
  window.dsJob = job;
  addEventListener('load', function () { loaded = true; });
  function dom() { parsed = true; kick(); }
  if (document.readyState === 'complete') dom(); else document.addEventListener('DOMContentLoaded', dom);
})();
// Webflow-only, runs before the layer: a DS block that lives in an HTML embed is moved out of its embed wrapper, so
// the page has the same structure as the preview (section head, reveals, rhythm, type roles, child selectors).
// Unwrapped: a whole section (.main-wrapper > .w-embed > section), or any DS-only block (.w-embed > [class*="ds-"]).
(function () {
  [].slice.call(document.querySelectorAll('.main-wrapper .w-embed')).forEach(function (w) {
    var s = w.firstElementChild;
    if (!s || w.children.length !== 1) return;
    var top = w.parentElement && w.parentElement.classList.contains('main-wrapper');
    if ((top && s.tagName === 'SECTION') || / ds-/.test(' ' + s.className)) w.replaceWith(s);
  });
})();
var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
/* Scroll-linked photo motion off the main thread (client 12.12: on a phone the image motion lagged unless the page was scrolled
   very slowly; it was computed in JS on every scroll frame). Where the browser has scroll timelines (Safari 26+, Chrome 115+)
   the motion is a CSS animation on the page's scroll: dsSda(frames) measures each frame once (and on resize / content change)
   and sets --ds-c0 (scroll position where the frame's top meets the screen bottom), --ds-c1 (where its bottom leaves the top)
   and --ds-vh; the CSS rules under .ds-sda do the rest. view() is not used: .page-wrapper is overflow:hidden (a scroll box), so
   a view timeline would never move. Returns false where unsupported or with reduced motion: the JS fallback then runs. */
(function () {
  var C = window.CSS, ok = !!(C && C.supports && C.supports('animation-timeline: scroll(root block)') && C.supports('animation-range: 0px 1px'))
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  var els = [], raf = 0, on = false;
  function measure() {
    raf = 0;
    var vh = innerHeight, y = scrollY;
    els.forEach(function (el) {
      var r = el.getBoundingClientRect(), t = r.top + y;
      el.style.setProperty('--ds-c0', (t - vh).toFixed(1) + 'px');
      el.style.setProperty('--ds-c1', (t + r.height).toFixed(1) + 'px');
      el.style.setProperty('--ds-vh', vh + 'px');
      el.classList.add('ds-sda');
    });
  }
  function req() { if (!raf) raf = requestAnimationFrame(measure); }
  window.dsSda = function (list) {
    if (!ok) return false;
    [].forEach.call(list && list.length !== undefined ? list : [list], function (el) { if (el && els.indexOf(el) < 0) els.push(el); });
    measure();
    if (!on) {
      on = true;
      addEventListener('resize', req); dsJob.load(req); document.addEventListener('ds-page-in', req);
      if (window.ResizeObserver) new ResizeObserver(req).observe(document.body); // content above loaded late: frames moved
    }
    return true;
  };
})();
// Behaviour of the global controls. Meant to move to Webflow's site-wide custom code.

/* A space next to a no-break space (Webflow copy has 588 of them, "Design, \u00a0professionelle"): where the line breaks at
   the plain space, the next line starts with the no-break space and sits one space further in (Denys 05.12, Über uns,
   Safari). Runs first, before any script splits the text into lines, words or letters. */
(function () {
  function run() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return /\u00a0/.test(n.data) && !n.parentNode.closest('script, style, textarea, pre, code') ? 1 : 3; }
    }), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function (t) { var d = t.data.replace(/[ \u00a0]*(?: \u00a0|\u00a0 )[ \u00a0]*/g, ' '); if (d !== t.data) t.data = d; });
    // Page titles flow on their own (Denys 05.12, Preise: "transparent<br>und fair" broke before "und fair"; the EN pages
    // have no such breaks): a hard break in a display title becomes a space
    // Denys 09.12: the same for every page H1 (home hero "Tattoo Studio in<br>Dresden<br>…" read as fragments on phones)
    [].slice.call(document.querySelectorAll('.hero-about-p br, .main-wrapper h1:not(.rich-article h1, .card-policy h1, .card-policy-red) br:not(.ds-h1-sub br), .section-hero .s-h1-new br')).forEach(function (br) {
      var a = br.previousSibling, b = br.nextSibling;
      var sp = !a || !b || (a.nodeType === 3 && /\s$/.test(a.data)) || (b.nodeType === 3 && /^\s/.test(b.data));
      if (!sp) br.parentNode.insertBefore(document.createTextNode(' '), br);
      br.remove();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

/* Denys 07.12 kopetzki T-K5: two colours in a heading, like kopetzki's "Think outside the courtroom": one word of a section
   heading in the accent red (#ea1010), at most one per section, never on a red background. The heading text is unchanged
   (the word only gets a span), so SEO is untouched. Runs before any script splits headings into lines.
   Webflow: wrap the word in a span with class "ds-accent-word" inside the heading. */
(function () {
  var MAP = [
    ['So funktioniert die Terminreservierung', 'Terminreservierung'], ['How appointment booking works', 'booking'],
    ['Tattoo Preise in Dresden', 'Preise'], ['Tattoo Prices in Dresden', 'Prices'],
    ['Unser Team – Tätowierer in Dresden', 'Team'], ['Our Team – Tattoo Artists in Dresden', 'Team'],
    ['Häufige Fragen zu Tattoos – FAQ', 'FAQ'], ['Frequently Asked Questions – FAQ', 'FAQ']
  ];
  function run() {
    var hs = document.querySelectorAll('.main-wrapper h2');
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], t = h.textContent.replace(/\s+/g, ' ').trim();
      for (var k = 0; k < MAP.length; k++) {
        if (t !== MAP[k][0] || h.querySelector('.ds-accent-word')) continue;
        var w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), n, word = MAP[k][1];
        while ((n = w.nextNode())) {
          var at = n.data.lastIndexOf(word);
          if (at < 0) continue;
          var mid = n.splitText(at); mid.splitText(word.length);
          var sp = document.createElement('span'); sp.className = 'ds-accent-word';
          mid.parentNode.insertBefore(sp, mid); sp.appendChild(mid);
          break;
        }
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
(function () {
  function isLight(el) {
    for (var e = el; e; e = e.parentElement) {
      var m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      if (!m) continue;
      var alpha = m.length > 3 ? +m[3] : 1;
      if (alpha === 0) continue;
      return (.2126 * m[0] + .7152 * m[1] + .0722 * m[2]) / 255 > .5;
    }
    return true; // the page background is white
  }

  // Outline buttons take their colour from the background they sit on.
  // A section with a photo background counts as dark. In Webflow this becomes a combo class.
  function markButtons() {
    document.querySelectorAll('section a.button').forEach(function (a) {
      var overPhoto = a.closest('.section-reviews, .section-case, .section-contact, .hero-about, .hero-serv-sub, .section.go, .section.cust-tattoo, .section.cards');
      a.classList.toggle('ds-on-light', !overPhoto && isLight(a.parentElement));
    });
  }

  // The fixed booking button hides while the page already shows another CTA or the form.
  function watchCtas() {
    var targets = document.querySelectorAll('section a.button, section a.button-case, .section-book');
    var visible = new Set();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visible.add(en.target); else visible.delete(en.target);
      });
      document.body.classList.toggle('ds-cta-quiet', visible.size > 0);
    });
    targets.forEach(function (t) {
      if (!t.closest('.fixed-button')) io.observe(t);
    });
  }

  // The contact dock fades only while a page button actually passes under it.
  function clearDock() {
    var dock = document.querySelector('.wrapper-close');
    if (!dock) return;
    var buttons = document.querySelectorAll('section a.button, section a.button-case');
    var io;
    function watch() {
      if (io) io.disconnect();
      var r = dock.getBoundingClientRect();
      var over = new Set();
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) over.add(en.target); else over.delete(en.target);
        });
        document.body.classList.toggle('ds-dock-clear', over.size > 0);
      }, { rootMargin: -(innerHeight - 140) + 'px 0px 0px ' + -(innerWidth - Math.max(r.width, 220) - 32) + 'px' });
      buttons.forEach(function (b) {
        if (!b.closest('.fixed-button')) io.observe(b);
      });
    }
    watch();
    addEventListener('resize', watch);
  }

  // Contact dock tooltips, like the settings dock's: the channel name above the dock, over the hovered icon
  function dockTips() {
    var dock = document.querySelector('.wrapper-close');
    if (!dock || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var en = /^\/en(\/|$)/.test(location.pathname);
    var L = { whatsapp: 'WhatsApp', tell: en ? 'Call' : 'Anrufen', mail: 'E-Mail', close: en ? 'Close' : 'Schließen' };
    var tip = document.createElement('div'); tip.className = 'ds-tip'; tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);
    Object.keys(L).forEach(function (k) {
      var el = dock.querySelector('.' + k);
      if (!el) return;
      el.addEventListener('mouseenter', function () { cur = el; tip.textContent = L[k]; tip.classList.add('is-on'); place(); });
      el.addEventListener('mouseleave', function () { if (cur === el) cur = null; tip.classList.remove('is-on'); });
    });
    // follows the dock top while the sentence unfolds above the icons
    var cur = null;
    function place() {
      if (!cur) return;
      var r = cur.getBoundingClientRect(), d = dock.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), innerWidth - w - 8) + 'px';
      tip.style.top = (d.top - tip.offsetHeight - 10) + 'px';
      requestAnimationFrame(place);
    }
  }

  // A closed contact card stays closed for the rest of the visit.
  function rememberContact() {
    var closed = false;
    try { closed = sessionStorage.getItem('ds-contact-closed') === '1'; } catch (e) {}
    if (closed) document.body.classList.add('ds-contact-closed');
    var btn = document.querySelector('.wrapper-close .close');
    if (!btn) return;
    btn.addEventListener('click', function () {
      document.body.classList.add('ds-contact-closing');
      setTimeout(function () { document.body.classList.add('ds-contact-closed'); }, 380);
      try { sessionStorage.setItem('ds-contact-closed', '1'); } catch (e) {}
    });
  }

  // "Mehr erfahren →": the typed arrow glyph is wrapped and drawn as a thin line arrow; the text itself stays
  function drawArrows() {
    document.querySelectorAll('.but-serv .text-size-24').forEach(function (el) {
      var t = el.lastChild;
      if (!t || t.nodeType !== 3 || !/→\s*$/.test(t.data)) return;
      var i = t.data.lastIndexOf('→');
      var arrow = t.splitText(i); arrow.splitText(1);
      var span = document.createElement('span'); span.className = 'ds-arr'; span.setAttribute('aria-hidden', 'true');
      arrow.replaceWith(span); span.appendChild(arrow);
    });
  }

  // Instagram block: each video tile opens the account, same link as the "Instagram ansehen" button
  function linkFollowTiles() {
    document.querySelectorAll('.cont-new.follow').forEach(function (block) {
      var link = block.querySelector('.wp-but-follow a[href]');
      if (!link) return;
      block.querySelectorAll('.cont-galery .wp-im-follow').forEach(function (tile) {
        tile.classList.add('ds-tile-link');
        tile.setAttribute('role', 'link');
        tile.setAttribute('tabindex', '0');
        tile.setAttribute('aria-label', link.textContent.trim());
        function open() { window.open(link.href, '_blank', 'noopener'); }
        tile.addEventListener('click', open);
        tile.addEventListener('keydown', function (e) { if (e.key === 'Enter') open(); });
      });
    });
  }

  // Landmarks for screen readers: Webflow ships the page as plain divs and sections
  function markLandmarks() {
    var main = document.querySelector('.main-wrapper');
    if (main && !main.getAttribute('role')) main.setAttribute('role', 'main');
    var foot = document.querySelector('.section-contact');
    if (foot && !foot.getAttribute('role')) foot.setAttribute('role', 'contentinfo');
  }

  // The first screen's picture should not wait in the lazy queue: it is the largest thing the visitor sees first
  function firstScreenEager() {
    var first = document.querySelector('.main-wrapper > :first-child');
    if (!first) return;
    first.querySelectorAll('img[loading="lazy"]').forEach(function (img, i) {
      if (i > 1) return;
      var r = img.getBoundingClientRect();
      if (r.top > window.innerHeight) return;
      img.loading = 'eager';
      img.setAttribute('fetchpriority', 'high');
    });
  }


  // Section tags "/  Preis  /": the typed slashes are wrapped and hidden; the word stays and gets a small marker
  function markLabels() {
    document.querySelectorAll('.capptalize-aa, .ub-eye').forEach(function (el) {
      if (!/^\s*\/.*\/\s*$/.test(el.textContent)) return;
      if (el.children.length) {
        // "/ <span>WORD</span> /": wrap the slashes in the outer text nodes, keep the inner element
        if (el.querySelector('*:not(span)')) return;
        Array.prototype.slice.call(el.childNodes).forEach(function (n) {
          if (n.nodeType !== 3 || n.data.indexOf('/') < 0) return;
          // only the slashes are hidden: "/ Instagram" in one text node keeps its word (it used to vanish)
          var frag = document.createDocumentFragment();
          n.data.split(/(\s*\/\s*)/).forEach(function (part) {
            if (!part) return;
            if (part.indexOf('/') < 0) { frag.appendChild(document.createTextNode(part)); return; }
            var sp = document.createElement('span'); sp.className = 'ds-slash'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = part; frag.appendChild(sp);
          });
          n.replaceWith(frag);
        });
        el.querySelectorAll('span:not(.ds-slash)').forEach(function (sp) { sp.classList.remove('text-color-black', 'text-color-white', 'text-color-red'); });
        el.classList.add('ds-label');
        if (!isLight(el.parentElement)) el.classList.add('ds-label-dark');
        return;
      }
      var t = el.textContent, a = t.indexOf('/'), b = t.lastIndexOf('/');
      el.textContent = '';
      function slash(s) { var sp = document.createElement('span'); sp.className = 'ds-slash'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = s; return sp; }
      el.appendChild(slash(t.slice(0, a + 1)));
      el.appendChild(document.createTextNode(t.slice(a + 1, b)));
      el.appendChild(slash(t.slice(b)));
      el.classList.add('ds-label');
      if (!isLight(el.parentElement)) el.classList.add('ds-label-dark');
    });
  }

  // Contact block: "/ADRESSE", "/ Instagram": the typed leading slash is wrapped and hidden like the section tags
  function markContact() {
    document.querySelectorAll('.section-contact .contact > p, .section-contact .link-contact, .wrapper-link-footer > a').forEach(function (el) {
      if (el.children.length || el.querySelector('.ds-slash')) return;
      var t = el.textContent, m = t.match(/^\s*\/\s*/);
      if (m) {
        el.textContent = '';
        var sp = document.createElement('span'); sp.className = 'ds-slash'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = m[0];
        el.appendChild(sp); el.appendChild(document.createTextNode(t.slice(m[0].length)));
      }
      if (el.tagName === 'P') el.classList.add('ds-label', 'ds-label-dark');
    });
  }

  // Current page in the header: Webflow marks it only on the published page it was built for, so it is set
  // here from the address: the menu item whose first path segment matches, and DE or ENG by the /en prefix.
  function markCurrent() {
    var segs = location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    var en = segs[0] === 'en'; if (en) segs.shift();
    var first = segs[0] || '';
    document.querySelectorAll('.header-2026 .link-nav[href], .header-2026 .link-lang[href]').forEach(function (a) {
      var h = a.getAttribute('href'); if (!h || h === '#') return;
      var u; try { u = new URL(h, location.href); } catch (e) { return; }
      if (u.origin !== location.origin) return;
      var hs = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
      var hen = hs[0] === 'en'; if (hen) hs.shift();
      // inside the Services panel only the page you are on is marked, not every sibling
      // FAQ panel links all point to /faq#section: only the section in the address counts, none without a hash
      var on = a.classList.contains('link-lang') ? hen === en : (hen === en && (a.closest('.w-dropdown-list') ? hs.join('/') === segs.join('/') && u.hash === location.hash : (hs[0] || '') === first));
      a.classList.toggle('ds-current', on);
      if (!on) a.classList.remove('w--current');
    });
    document.querySelectorAll('.header-2026 .drop-nav').forEach(function (d) {
      var t = d.querySelector('.w-dropdown-toggle');
      if (!t) return;
      var inSection = false;
      d.querySelectorAll('a[href]').forEach(function (a) {
        var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
        var hs = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean); var hen = hs[0] === 'en'; if (hen) hs.shift();
        if (u.origin === location.origin && hen === en && hs[0] && hs[0] === first) inSection = true;
      });
      t.classList.toggle('ds-current', inSection);
    });
  }

  function init() {
    markCurrent();
    addEventListener('hashchange', markCurrent);
    markLabels();
    markContact();
    markLandmarks();
    firstScreenEager();
    linkFollowTiles();
    drawArrows();
    markButtons();
    watchCtas();
    clearDock();
    rememberContact();
    dockTips();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Scrollbar width, so the CSS column grid measures the real content box
(function () {
  function set() { document.documentElement.style.setProperty('--sbw', (innerWidth - document.documentElement.clientWidth) + 'px'); }
  set();
  addEventListener('resize', set);
})();


// All-black site: colours drawn for a light ground are switched to their on-dark versions.
// 1) light cards and fields become dark surfaces; 2) dark text on a dark ground becomes white
// (greys become muted white); 3) dark hairlines become light hairlines. Red accents are left alone.
// Only classes are added: no text or markup changes. Remove this block to undo.
(function () {
  function rgb(c) { var m = c && c.match(/[\d.]+/g); return m ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] } : null; }
  function lum(o) { return (o.r * .299 + o.g * .587 + o.b * .114) / 255; }
  function red(o) { return o.r > 150 && o.g < 90 && o.b < 90; }
  function groundIsDark(el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      if (p.classList.contains('ds-dk-box')) return true; // just turned dark (its colour may still be transitioning)
      var s = getComputedStyle(p), o = rgb(s.backgroundColor);
      if (o && o.a > .5) return lum(o) < .3 || red(o);
      if (s.backgroundImage !== 'none') return true;
    }
    return true;
  }
  function* run() { // in steps of 150 elements: see dsJob
    var all = document.querySelectorAll('body *');
    var skip = '.header-2026, script, style, svg *, img, video, iframe, .ds-grid';
    // Reads and writes are batched (PageSpeed 22.12): every class added between two reads made the browser restyle and lay out again.
    var boxes = [], lines = [], hairs = [];
    // 1) light boxes
    for (var i = 0; i < all.length; i++) {
      if (i % 150 === 149) yield;
      var e = all[i]; if (e.matches(skip) || e.closest('.header-2026, .ti-widget, .ds-light')) continue;
      // icons, plus signs, buttons and checkboxes are white on purpose
      if (e.matches('[class*="arrow"], [class*="line-plus"], button, .button, [class*="button"], [class*="checkbox"], .w-slider-dot')) continue;
      var o = rgb(getComputedStyle(e).backgroundColor);
      if (o && o.a > .5 && lum(o) > .55 && !red(o)) boxes.push(e);
    }
    boxes.forEach(function (b) { b.classList.add('ds-dk-box'); });
    // 2) text and 3) lines, measured after the boxes turned dark
    for (var j = 0; j < all.length; j++) {
      if (j % 150 === 149) yield;
      var el = all[j]; if (el.matches(skip) || el.closest('.header-2026, .ti-widget, .ds-light')) continue; // .ds-light = blocks designed light on purpose // the reviews widget keeps its own light cards
      var s = getComputedStyle(el);
      var own = false;
      for (var k = 0; k < el.childNodes.length; k++) { var n = el.childNodes[k]; if (n.nodeType === 3 && n.data.trim()) { own = true; break; } }
      var t = rgb(s.color);
      if ((own || el.matches('input, textarea, select, a, button')) && t && !red(t) && lum(t) < .5 && groundIsDark(el)) {
        el.classList.add(lum(t) < .2 ? 'ds-dk-ink' : 'ds-dk-ink-muted');
      }
      var sides = ['Top', 'Right', 'Bottom', 'Left'];
      for (var q = 0; q < 4; q++) {
        var w = parseFloat(s['border' + sides[q] + 'Width']), bc = rgb(s['border' + sides[q] + 'Color']);
        if (w > 0 && bc && bc.a > .05 && !red(bc) && lum(bc) < .35 && groundIsDark(el)) { lines.push(el); break; }
      }
      var nb = 0; for (var q2 = 0; q2 < 4; q2++) if (parseFloat(s['border' + sides[q2] + 'Width']) > 0 && s['border' + sides[q2] + 'Style'] !== 'none') nb++;
      if (nb && nb < 4 && !el.matches('input, textarea, select, button, .w-button, [class*="button"]:not(.wp-drop-nav a)') && !red(rgb(s.borderTopColor) || rgb(s.borderBottomColor) || {r:0,g:0,b:0,a:0})) hairs.push(el);
    }
    lines.forEach(function (l) { l.classList.add('ds-dk-line'); });
    hairs.forEach(function (h) { h.classList.add('ds-hair'); });
  }
  dsJob.steps(run);
})();

// Header over the hero: no bar, just the content on the photo. The bar comes back once the hero has scrolled away.
(function () {
  function init() {
    var hero = document.querySelector('.main-wrapper > :first-child');
    var bar = document.querySelector('.header-2026 .cont-header');
    if (!hero || !bar) return;
    var queued = false;
    function update() {
      queued = false;
      var overHero = hero.getBoundingClientRect().bottom > bar.getBoundingClientRect().bottom + 8;
      document.documentElement.classList.toggle('ds-over-hero', overHero);
    }
    function onScroll() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    update();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// GSAP for the site's motion: loaded once, with the "emphasized" ease from the design file.
// window.dsMotion resolves to gsap (or null if it could not load, then CSS transitions take over).
(function () {
  // Local copy next to this file (works offline); in Webflow the same two files come from cdnjs.
  var V = '3.13.0', base = /\/_ds\//.test((document.currentScript || {}).src || '') ? '/_ds/' : 'https://cdnjs.cloudflare.com/ajax/libs/gsap/' + V + '/';
  function load(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = src; s.async = false; s.onload = ok; s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  window.dsMotion = (window.gsap ? Promise.resolve() : load(base + 'gsap.min.js'))
    .then(function () { return window.CustomEase ? null : load(base + 'CustomEase.min.js'); })
    .then(function () { return window.SplitText ? null : load(base + 'SplitText.min.js').catch(function () {}); }) // hero heading reveal
    .then(function () {
      gsap.registerPlugin(CustomEase);
      CustomEase.create('emphasized', 'M0,0 C0.05,0 0.133333,0.06 0.166666,0.4 C0.208333,0.82 0.25,1 1,1');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) gsap.globalTimeline.timeScale(100);
      document.documentElement.classList.add('ds-gsap');
      return gsap;
    })
    .catch(function () { return null; })
    .then(function (g) { return dsJob.drained.then(function () { return g; }); }); // never before the last block of the layer has run
})();

// Header shrinks on scroll (desktop). Scrolling down past 80px: logo, menu and language fade out and the menu's glass
// flows into the small menu button; the CTA stays outside the glass and never moves. Scrolling up, hovering or clicking
// the menu button opens the full bar again. With GSAP the glass and the fades run as one timeline on the "emphasized"
// ease; without it the CSS transitions do the same, simpler.
(function () {
  function init() {
    var root = document.documentElement;
    var bar = document.querySelector('.header-2026 .cont-header');
    var group = bar && bar.querySelector('.cont-but-nav');
    var cta = group && group.querySelector('a.button');
    if (!bar || !group || !cta) return;
    var desk = matchMedia('(min-width: 992px)');
    var en = /^\/en(\/|$)/.test(location.pathname);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ds-menu-btn';
    btn.setAttribute('aria-label', en ? 'Open menu' : 'Menü öffnen');
    btn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 5h12M2 11h12"/></svg>';
    group.insertBefore(btn, cta);
    var logo = bar.querySelector('.cont-logo-links');
    var nav = bar.querySelector('.cont-nav-menu');
    var lang = bar.querySelector('.wp-lang');
    var G = null, tl = null, compactNow = false;

    // Both shapes of the glass, measured from parts that never move (menu and button are placed absolutely)
    function shapes() {
      group.style.setProperty('--ds-cta-w', cta.offsetWidth + 'px');
      var b = bar.getBoundingClientRect(), c = cta.getBoundingClientRect(), m = btn.getBoundingClientRect();
      var items = [].filter.call(bar.querySelectorAll('.wp-nav-menu > .wp-link-nav'), function (e) { return e.getBoundingClientRect().width > 0; });
      var full = { left: 0, right: 0, top: c.top - b.top, bottom: b.bottom - c.bottom };
      if (items.length) {
        var pad = parseFloat(getComputedStyle(root).fontSize) || 16; // 1rem, as the dropdown panel and the column offset (18px at 1920)
        full.left = (nav ? nav.getBoundingClientRect().left : items[0].getBoundingClientRect().left) - b.left - pad;
        full.right = b.right - items[items.length - 1].getBoundingClientRect().right - pad;
      }
      var small = { left: m.left - b.left, right: b.right - m.right, top: m.top - b.top, bottom: b.bottom - m.bottom };
      return { full: full, small: small };
    }
    function vars(r) {
      return { '--ds-hdr-left': Math.max(0, r.left) + 'px', '--ds-hdr-right': Math.max(0, r.right) + 'px',
               '--ds-hdr-top': Math.max(0, r.top) + 'px', '--ds-hdr-bottom': Math.max(0, r.bottom) + 'px' };
    }
    function setVars(v) { for (var k in v) bar.style.setProperty(k, v[k]); }

    // Instant placement: load, language switch, resize, fonts
    function snap() {
      if (tl) { tl.kill(); tl = null; }
      if (!desk.matches) {
        setVars(vars({ left: 0, right: 0, top: 0, bottom: 0 }));
        if (G) G.set([logo, nav, lang, btn].concat(links()), { clearProps: 'opacity,visibility,transform' });
        return;
      }
      var s = shapes(), v = vars(compactNow ? s.small : s.full);
      if (G) {
        G.set(bar, v);
        G.set([logo, nav, lang], { autoAlpha: compactNow ? 0 : 1 });
        G.set(links(), { clearProps: 'opacity,visibility,transform' }); // an open cut short never leaves the links hidden (Safari 04.12)
        G.set(btn, { autoAlpha: compactNow ? 1 : 0 });
      } else {
        bar.classList.add('ds-hdr-instant'); setVars(v); void bar.offsetWidth;
        requestAnimationFrame(function () { bar.classList.remove('ds-hdr-instant'); });
      }
    }

    function links() { return nav ? [].slice.call(nav.querySelectorAll('.wp-nav-menu > .wp-link-nav')) : []; }
    function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
    function animate(compact) {
      var s = shapes(), D = T('hdrDur', .75);
      if (!G) { setVars(vars(compact ? s.small : s.full)); return; } // CSS transition
      if (tl) tl.kill();
      var items = links();
      // the links are only ever hidden while an open is running: any interrupted run is reset first, and every run ends
      // with them back to their own CSS (Safari showed an empty menu after a quick scroll up/down, Denys 04.12)
      G.set(items, { clearProps: 'opacity,visibility,transform' });
      tl = G.timeline({ onComplete: function () { tl = null; G.set(items, { clearProps: 'opacity,visibility,transform' }); } });
      if (compact) {
        tl.to([lang, logo, nav], { autoAlpha: 0, duration: 0.22, ease: 'power1.out' }, 0)
          .to(bar, Object.assign(vars(s.small), { duration: D, ease: 'emphasized' }), 0.04)
          .to(btn, { autoAlpha: 1, duration: 0.3, ease: 'power2.out' }, 0.38);
      } else {
        // opening (Denys 04.12: "the expand is abrupt"): the glass opens on an in-out curve, a little longer than the close,
        // and the links fade in right to left only as the glass edge passes them, never ahead of it
        var DO = T('hdrOpenDur', .9);
        tl.to(btn, { autoAlpha: 0, duration: 0.2, ease: 'power1.out' }, 0)
          .to(bar, Object.assign(vars(s.full), { duration: DO, ease: 'power3.inOut' }), 0)
          .set(nav, { autoAlpha: 1 }, 0)
          .fromTo(items.slice().reverse(), { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.045, ease: 'power2.out', clearProps: 'opacity,visibility,transform' }, DO * 0.3)
          .to(logo, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, DO * 0.5)
          .to(lang, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, DO * 0.55);
      }
    }

    function set(compact, instant) {
      compact = !!compact;
      if (compact === compactNow && !instant) return;
      compactNow = compact;
      root.classList.toggle('ds-hdr-compact', compact);
      if (instant || !desk.matches) snap(); else animate(compact);
    }

    var openedAt = null, queued = false, leaveTimer = 0;
    var anchorY = scrollY, goingUp = false;
    function want() {
      var y = scrollY;
      if (y > anchorY + 8) { goingUp = false; anchorY = y; }
      else if (y < anchorY - 8) { goingUp = true; anchorY = y; }
      if (openedAt !== null && Math.abs(y - openedAt) > 160) openedAt = null;
      return desk.matches && y > 80 && !goingUp && openedAt === null;
    }
    function update() { queued = false; set(want()); }
    function onScroll() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    function open() { clearTimeout(leaveTimer); openedAt = scrollY; set(false); }
    btn.addEventListener('click', open);
    btn.addEventListener('mouseenter', open);
    bar.addEventListener('mouseenter', function () { clearTimeout(leaveTimer); });
    bar.addEventListener('mouseleave', function () {
      if (openedAt === null) return;
      leaveTimer = setTimeout(function () { openedAt = null; update(); }, 350);
    });

    set(want(), true);
    bar.classList.add('ds-hdr-ready'); // from here the measured glass replaces the menu's own (global.css, 07.12)
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', function () { set(want(), true); });
    if (document.fonts) document.fonts.ready.then(function () { snap(); });
    // the menu or the CTA changed width after the measure (late font, letter split): place the glass again, never mid-motion
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { if (tl) tl.eventCallback('onComplete', function () { tl = null; snap(); }); else snap(); });
      [bar.querySelector('.wp-nav-menu'), cta].forEach(function (e) { if (e) ro.observe(e); });
    }
    (window.dsMotion || Promise.resolve(null)).then(function (g) { if (g) { G = g; snap(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Dropdowns in the header: the panel eases in under the menu instead of popping
(function () {
  function init() {
    (window.dsMotion || Promise.resolve(null)).then(function (G) {
      if (!G) return;
      document.querySelectorAll('.header-2026 .drop-nav').forEach(function (d) {
        var list = d.querySelector('.w-dropdown-list');
        if (!list) return;
        new MutationObserver(function () {
          if (list.classList.contains('w--open')) {
            G.fromTo(list, { autoAlpha: 0, y: -6 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'emphasized', clearProps: 'transform,opacity,visibility' });
          }
        }).observe(list, { attributes: true, attributeFilter: ['class'] });
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// FAQ accordion: opening one question closes the one that was open (Webflow's own toggle does the motion)
(function () {
  function init() {
    var items = [].slice.call(document.querySelectorAll('.qestion[data-w-id]'));
    if (!items.length) return;
    var open = new Set();
    items.forEach(function (q) {
      var a = q.querySelector('.wrapper-qestion-answer');
      if (a && a.offsetHeight > 0) open.add(q);
      q.addEventListener('click', function (e) {
        if (!e.isTrusted) return; // our own clicks below
        if (open.has(q)) { open.delete(q); return; }
        open.forEach(function (o) {
          if (o !== q) { open.delete(o); o.click(); }
        });
        open.add(q);
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// The floating contact bar steps aside while the footer (contact block or legal row) is on screen
(function () {
  function init() {
    var t = [].slice.call(document.querySelectorAll('.section-contact, .page-wrapper > .footer'));
    if (!t.length || !('IntersectionObserver' in window)) return;
    var seen = new Set();
var io = new IntersectionObserver(function (es) {
es.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
document.documentElement.classList.toggle('ds-at-footer', seen.size > 0);
}, { rootMargin: '0px 0px -15% 0px' });
t.forEach(function (el) { io.observe(el); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
var html = document.documentElement;
var framed = false;
try { framed = window.self !== window.top && window.top.location.origin === location.origin; } catch (e) {}
// the local edit-log admin (/_review/) shows whole pages in its frame: header and footer stay (Denys, 2026-12-04)
try { if (framed && /^\/_review\//.test(window.top.location.pathname)) framed = false; } catch (e) {}
if (framed) {
html.classList.add('ds-in-panel');
var base = document.createElement('base'); base.target = '_top'; document.head.appendChild(base);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') window.top.postMessage('ds-panel-close', location.origin); });
return;
}
var panel = null, lastFocus = null, prevTitle = '', G = null;
if (window.dsMotion) window.dsMotion.then(function (g) { G = g; });
var en = /^\/en(\/|$)/.test(location.pathname);
function build(href) {
var root = document.createElement('div');
root.className = 'ds-panel';
root.setAttribute('role', 'dialog');
root.setAttribute('aria-modal', 'true');
root.innerHTML = '<div class="ds-panel__veil"></div><div class="ds-panel__sheet">' +
'<button type="button" class="ds-panel__close" aria-label="' + (en ? 'Close' : 'Schließen') + '">' +
'<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="1.5"/></svg></button>' +
'<iframe class="ds-panel__frame" title=""></iframe></div>';
var frame = root.querySelector('iframe');
frame.addEventListener('load', function () {
root.classList.add('is-ready');
try { if (frame.contentDocument && frame.contentDocument.title) document.title = frame.contentDocument.title; } catch (e) {}
});
frame.src = href;
root.querySelector('.ds-panel__veil').addEventListener('click', function () { close(true); });
root.querySelector('.ds-panel__close').addEventListener('click', function () { close(true); });
return root;
}
// Blog: arrows step through the articles in the order of the cards (user, 2026-11-13, after Noho's journal)
function steps(root, href) {
var list = [].map.call(document.querySelectorAll('.page-bl .card-blog a.button-case[href]'), function (a) { return a.getAttribute('href'); });
var at = list.indexOf(href);
if (at < 0 || list.length < 2) return;
var nav = document.createElement('div');
nav.className = 'ds-panel__nav';
nav.innerHTML = ['prev', 'next'].map(function (d) {
return '<button type="button" class="ds-panel__step ds-panel__step--' + d + '" aria-label="' +
(d === 'prev' ? (en ? 'Previous article' : 'Vorheriger Artikel') : (en ? 'Next article' : 'Nächster Artikel')) + '"></button>';
}).join('');
root.querySelector('.ds-panel__sheet').appendChild(nav);
var frame = root.querySelector('iframe');
function go(d) {
at = (at + d + list.length) % list.length;
var next = list[at];
root.classList.remove('is-ready'); // the frame fades out, the load handler fades the new article in
setTimeout(function () { frame.src = next; }, 250);
try { history.replaceState({ dsPanel: next }, '', next); } catch (e) {}
}
nav.querySelector('.ds-panel__step--prev').addEventListener('click', function () { go(-1); });
nav.querySelector('.ds-panel__step--next').addEventListener('click', function () { go(1); });
root.__dsStep = go;
}
function open(href, half) {
if (panel) return;
lastFocus = document.activeElement;
prevTitle = document.title;
panel = build(href);
if (half) { panel.classList.add('ds-panel--half'); steps(panel, href); } // blog articles: half the screen, the list stays in view (user, 2026-11-13)
else if (/\/iryna\/?$/.test(href.split(/[?#]/)[0])) panel.classList.add('ds-panel--short'); // Iryna: a short profile with no works, so a narrower sheet (user, 2026-11-19)
document.body.appendChild(panel);
html.classList.add('ds-panel-open');
try { history.pushState({ dsPanel: href }, '', href); } catch (e) {}
var sheet = panel.querySelector('.ds-panel__sheet'), veil = panel.querySelector('.ds-panel__veil');
if (G) {
G.fromTo(veil, { autoAlpha: 0 }, { autoAlpha: 1, duration: .4, ease: 'power1.out' });
G.fromTo(sheet, { xPercent: 100 }, { xPercent: 0, duration: (window.dsTune && window.dsTune.sheetDur) || .75, ease: 'emphasized' });
}
panel.querySelector('.ds-panel__close').focus();
}
function close(viaUi) {
if (!panel) return;
var p = panel; panel = null;
html.classList.remove('ds-panel-open');
document.title = prevTitle;
if (viaUi && history.state && history.state.dsPanel) { try { history.back(); } catch (e) {} }
var done = function () { if (p.parentNode) p.parentNode.removeChild(p); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); };
if (G) {
G.to(p.querySelector('.ds-panel__veil'), { autoAlpha: 0, duration: .35, ease: 'power1.in' });
G.to(p.querySelector('.ds-panel__sheet'), { xPercent: 100, duration: .5, ease: 'power3.in', onComplete: done });
} else done();
}
document.addEventListener('click', function (e) {
if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
var a = e.target.closest && e.target.closest('a[href]');
if (!a || a.origin !== location.origin) return;
var artist = /^(\/en)?\/(iryna|luis|natali|ulyana)$/;
var here = location.pathname.replace(/\/+$/, '');
if (!(/card-crew/.test(a.className) || (a.closest('.page-bl .card-blog') && window.self === window.top) || (artist.test(a.pathname.replace(/\/+$/, '')) && a.closest('.main-wrapper') && window.self === window.top && !artist.test(here)))) return;
e.preventDefault();
open(a.getAttribute('href'), !!a.closest('.page-bl .card-blog'));
});
document.addEventListener('keydown', function (e) {
if (e.key === 'Escape' && panel) close(true);
else if (panel && panel.__dsStep && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) panel.__dsStep(e.key === 'ArrowLeft' ? -1 : 1);
});
window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data === 'ds-panel-close') close(true); });
window.addEventListener('popstate', function () { if (panel) close(false); });
})();
(function () {
function run() {
if (document.querySelector('.section-hero') || ![].some.call(document.querySelectorAll('link[href*="inner.css"], style'), function (n) { return n.tagName === 'LINK' || n.textContent.indexOf('inner.css') > -1; })) return; // home has the scale already
if (!window.matchMedia('(min-width: 992px)').matches) return;
/* Denys 06.12 fluid V1 (round 2): the thresholds were fixed px (44 / 24 / 19.5), measured on a 1440 window. Section headings
   are set in vw (4.38vw, the artist heading 4vw), so below ~1100 they fell under 44px and were styled as card titles
   (Tattoo-Stile tip block broke at 992-1004, "Tätowierer, die diesen Service anbieten" was 26px at 992-1099); and the
   root grows above 1440 (18px at 1920), so 33px card titles became 44px "h2s" there. Now the heading threshold follows
   the window below 1128 (3.9vw: a 4vw heading stays a heading down to 992) and all three follow the root size above it,
   so an element gets the class it has at 1440 at every desktop width. At 1440 nothing changes. */
var RS = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
var T_H2 = Math.min(44, .039 * window.innerWidth) * RS, T_CARD = 24 * RS, T_SUB = 19.5 * RS;
var els = document.querySelectorAll('.main-wrapper *');
var picks = [];
for (var i = 0; i < els.length; i++) {
var e = els[i];
if (e.closest('.section-contact, .ti-widget, .w-embed:not(:has(> section)), form, script, style, svg, .ds-grid')) continue;
var own = false;
for (var k = 0; k < e.childNodes.length; k++) { var n = e.childNodes[k]; if (n.nodeType === 3 && n.data.trim()) { own = true; break; } }
if (!own) continue;
var s = getComputedStyle(e), fs = parseFloat(s.fontSize), cls = [];
if (fs >= T_H2) cls.push('ds-t-h2');
else if (fs >= T_CARD) { cls.push('ds-t-card'); if (e.textContent.trim().length > 110) cls.push('ds-t-long'); } // a paragraph set large is a statement, not a title
else if (fs >= T_SUB) cls.push('ds-t-sub');
else if (parseInt(s.fontWeight, 10) >= 600) cls.push('ds-t-w');
if (s.fontStyle === 'italic') cls.push('ds-t-roman');
if (cls.length) picks.push([e, cls]);
}
picks.forEach(function (p) { p[1].forEach(function (c) { p[0].classList.add(c); }); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
(function () {
function run() {
if (document.querySelector('.section-hero') || ![].some.call(document.querySelectorAll('link[href*="inner.css"], style'), function (n) { return n.tagName === 'LINK' || n.textContent.indexOf('inner.css') > -1; })) return;
if (!window.matchMedia('(min-width: 992px)').matches) return;
var secs = document.querySelectorAll('.main-wrapper > section, .main-wrapper > .section');
var later = [];
for (var i = 0; i < secs.length; i++) {
var s = secs[i];
if (i === 0 || /hero|section-contact/.test(s.className)) continue; // page heroes keep their own composition
if (s.querySelector('.wp-h-more')) continue; // SEO "more" block: tag stays above its heading (Denys, 04.12), see about.css
var label = s.querySelector('.ds-label'), head = null, hs = s.querySelectorAll('.ds-t-h2');
for (var j = 0; j < hs.length; j++) { var q = hs[j].getBoundingClientRect(); if (q.width > 0 && q.height > 0 && q.left >= 0 && q.top >= s.getBoundingClientRect().top - 1 && (getComputedStyle(hs[j]).visibility !== 'hidden' || hs[j].matches('html.ds-hx .main-wrapper :is(h1, .hero-about-p)'))) { head = hs[j]; break; } } // hidden only until the heading reveal still counts
if (!label || !head) continue;
var lr = label.getBoundingClientRect(), hr = head.getBoundingClientRect();
if (hr.left - lr.left > 100 || lr.top > hr.bottom) continue; // already side by side, or the tag belongs to something lower
var lca = label.parentElement;
while (lca && !lca.contains(head)) lca = lca.parentElement;
if (!lca || !s.contains(lca)) continue;
if (lca.getBoundingClientRect().width < s.getBoundingClientRect().width * .6) continue; // a narrow side column keeps tag over heading
var a = label, b = head;
while (a.parentElement !== lca) a = a.parentElement;
while (b.parentElement !== lca) b = b.parentElement;
if (a === b) continue;
while (getComputedStyle(b).display === 'contents' && b !== head) { var nb = null; for (var c = 0; c < b.children.length; c++) if (b.children[c].contains(head)) nb = b.children[c]; if (!nb) break; b = nb; }
lca.classList.add('ds-sec-head');
// classes instead of :has(*) / section:has(...) in the CSS: those restyled the whole page on every DOM insertion (PageSpeed 22.12)
var cols = lca.closest('section'); if (cols && cols.querySelector('.cont-process, .ds-ap-grid')) cols.classList.add('ds-cols');
var leaf = function (t) { [].forEach.call(t.querySelectorAll('p, div'), function (e) { if (!e.firstElementChild) e.classList.add('ds-leaf'); }); };
var hb = head; while (hb !== b && getComputedStyle(hb).display === 'inline') hb = hb.parentElement; // an inline heading span: measure its line box
var hcs = getComputedStyle(hb), hfs = parseFloat(hcs.fontSize), hlh = parseFloat(hcs.lineHeight) || hfs * 1.2;
lca.style.setProperty('--ds-capline', (hlh / 2 - .36 * hfs).toFixed(2) + 'px'); // cap line of this heading (edit 54), see global.css
a.classList.add('ds-sec-tag');
b.classList.add('ds-sec-title'); leaf(b);
var prev = b, whole = '';
var hid = lca.querySelectorAll('h1, h2, h3');
for (var w = 0; w < hid.length; w++) if (!hid[w].getClientRects().length) whole += ' ' + hid[w].textContent.replace(/\s+/g, ' ');
for (var n = b.nextElementSibling; n; n = n.nextElementSibling) {
var t = n.matches('.ds-t-h2') ? n : n.querySelector('.ds-t-h2');
if (!(t && t.getBoundingClientRect().width > 0 && whole.indexOf(n.textContent.replace(/\s+/g, ' ').trim()) > -1 && n.getBoundingClientRect().top - prev.getBoundingClientRect().bottom < 40)) break;
n.classList.add('ds-sec-title'); leaf(n);
var pull = n.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
if (pull > 0) n.style.setProperty('--sec-pull', pull + 'px');
prev = n;
}
var sl = head.getBoundingClientRect().left - (parseFloat(getComputedStyle(b).marginLeft) || 0) - lca.getBoundingClientRect().left;
if (sl > 1) a.style.setProperty('--sec-left', sl + 'px');
// layout positions (offsetTop), not the drawn ones: a heading still sliding in on its reveal would shift the tag (edit 54)
(function (a, head, lca, label) {
  var oy = function (el) { var y = 0; for (var n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
  var fix = function () { a.style.setProperty('--sec-top', (oy(head) - oy(lca) - (oy(label) - oy(a))) + 'px'); };
  fix(); later.push(fix); // measured again once fonts and late wrappers have settled
})(a, hb, lca, label);
}
var again = function () { later.forEach(function (f) { f(); }); };
if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
dsJob.load(function () { again(); setTimeout(again, 600); });
window.addEventListener('resize', again);
}
dsJob.after(run);
})();
(function () {
var root = document.documentElement, on = null;
function upd() { var v = window.scrollY < window.innerHeight * .6; if (v !== on) { on = v; root.classList.toggle('ds-at-top', v); } }
window.addEventListener('scroll', upd, { passive: true });
window.addEventListener('resize', upd);
upd();
})();
(function () {
var inFrame = window.self !== window.top;
var path = location.pathname.replace(/\/+$/, '') || '/';
var en = /^\/en(\/|$)/.test(path);
var segs = path.split('/').filter(Boolean); if (en) segs.shift();
function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
ready(function () {
document.querySelectorAll('.link-lang[href]').forEach(function (a) {
var toEn = /^\/en\/?$/.test(a.getAttribute('href'));
var k = document.querySelector('link[rel="alternate"][hreflang="' + (toEn ? 'en' : 'de') + '"]');
if (!k) return;
try { a.setAttribute('href', new URL(k.getAttribute('href'), location.href).pathname); } catch (e) {}
});
});
ready(function () {
document.querySelectorAll('.card-team').forEach(function (t) {
var a = t.querySelector('a[href="#"]'), h = t.querySelector('h3, .text-card-crew');
var m = h && h.textContent.trim().toLowerCase().match(/^(iryna|luis|natal[yi]|ulyana)/);
if (a && m) a.setAttribute('href', (en ? '/en/' : '/') + m[1].replace('nataly', 'natali'));
});
});
ready(function () {
if (inFrame) return;
var KEY = 'ds-back', st = null;
try { st = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
document.addEventListener('click', function (e) {
var a = e.target.closest && e.target.closest('a[href]');
if (!a || a.target === '_blank' || a.origin !== location.origin || a.classList.contains('ds-back')) return;
var to = a.pathname.replace(/\/+$/, '') || '/';
if (to === path) return;
try {
if (a.closest('.main-wrapper')) sessionStorage.setItem(KEY, JSON.stringify({ from: path, to: to }));
else sessionStorage.removeItem(KEY); // menu and footer links start a fresh visit
} catch (e2) {}
}, true);
var parent = null, label = null;
if (segs.length > 1 && /^(leistungen|services)$/.test(segs[0])) { parent = en ? '/en/services' : '/leistungen'; label = en ? 'All services' : 'Alle Leistungen'; }
else if (segs.length > 1 && segs[0] === 'blog' && !en) { parent = '/blog'; label = 'Blog'; }
else if (segs.length === 1 && /^(iryna|luis|natali|ulyana)$/.test(segs[0])) { parent = en ? '/en/about-us' : '/uber-uns'; label = 'Team'; }
var fromLink = !!(st && st.to === path && st.from && st.from !== path);
if (!parent && !fromLink) return;
var b = document.createElement('a');
b.className = 'ds-back';
b.href = fromLink ? st.from : parent;
b.textContent = fromLink && st.from !== parent ? (en ? 'Back' : 'Zurück') : label;
b.addEventListener('click', function (e) {
if (fromLink && history.length > 1 && document.referrer && new URL(document.referrer).pathname.replace(/\/+$/, '') === st.from.replace(/\/+$/, '')) { e.preventDefault(); history.back(); }
});
document.body.appendChild(b);
});
ready(function () {
var cards = document.querySelectorAll('.card-trust');
if (!cards.length) return;
cards.forEach(function (c) {
var w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), n, hits = [];
while ((n = w.nextNode())) if (n.data.indexOf('★') > -1) hits.push(n);
hits.forEach(function (t) {
var i = t.data.indexOf('★'), rest = t.splitText(i); rest.splitText(1);
var sp = document.createElement('span'); sp.className = 'ds-star';
rest.parentNode.insertBefore(sp, rest); sp.appendChild(rest);
});
});
var rev = document.querySelector('.section.reviews a[href*="google."]');
cards.forEach(function (c) {
if (rev && /google/i.test(c.textContent)) {
c.classList.add('ds-trust-link'); c.setAttribute('role', 'link'); c.tabIndex = 0;
var go = function () { window.open(rev.href, '_blank', 'noopener'); };
c.addEventListener('click', go);
c.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
}
});
var team = [], seen = {};
document.querySelectorAll('.card-team').forEach(function (t) {
var a = t.querySelector('a[href]'), img = t.querySelector('.bg-card-team img');
if (!a || !img || seen[a.getAttribute('href')]) return;
seen[a.getAttribute('href')] = 1; var nm = t.querySelector('h2, h3, h4, .hero-about-p, [class*="name"]');
team.push([a.getAttribute('href'), img.currentSrc || img.src, nm && nm.textContent.trim() || a.getAttribute('href').split('/').pop()]);
});
var artists = null;
cards.forEach(function (c) { if (!artists && /künstler|artists/i.test(c.textContent)) artists = c; });
var num = artists && artists.querySelector('.hero-about-p');
if (num && team.length) {
var box = document.createElement('span'); box.className = 'ds-faces';
team.forEach(function (m) {
var a = document.createElement('a'); a.href = m[0]; a.setAttribute('aria-label', m[2]);
var im = document.createElement('img'); im.src = m[1]; im.alt = ''; im.loading = 'lazy';
a.appendChild(im); box.appendChild(a);
});
num.appendChild(box); artists.classList.add('ds-trust-faces');
}
});
ready(function () {
if (!document.querySelector('.hero-serv-sub')) return;
document.querySelectorAll('.card-team').forEach(function (c) {
var a = c.querySelector('a[href$="/natali"]'), img = c.querySelector('.bg-card-team img');
if (!a || !img) return;
img.removeAttribute('srcset'); img.removeAttribute('sizes');
img.src = __dsB+'client/photo/dsc05006-2.webp'; // client edit 29 (2026-12-02): the new photo of Natali; on Webflow the uploaded asset
});
});
(function () {
var EASE = 'cubic-bezier(.22, 1, .36, 1)', veil = null, clone = null, src = null, busy = false, openY = 0;
function ok(img) {
if (!img || img.tagName !== 'IMG' || !img.complete || !img.naturalWidth) return false;
if (!img.closest('.main-wrapper') || img.closest('a[href], button, .ds-ba, .card-team, .ds-ap-card, .ds-ap-pic, .ub, .cont-new.follow, .example-wp, .section-contact, .ti-widget, .ds-faces, .slider.two-slides, .ub, .ds-lb-cell, .w-embed, [class*="hero-background"], [class*="hero-bg"], .header-2026')) return false;
if (/\.svg(\?|$)/i.test(img.currentSrc || img.src)) return false;
var r = img.getBoundingClientRect();
return r.width >= 160 && r.height >= 160;
}
function rectOf(el) { var r = el.getBoundingClientRect(); return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }; }
function open(img) {
if (clone || busy) return;
busy = true; src = img; openY = window.scrollY;
veil = document.createElement('div'); veil.className = 'ds-zoom'; veil.setAttribute('role', 'dialog'); veil.setAttribute('aria-modal', 'true');
clone = img.cloneNode(false); clone.className = 'ds-zoom__img'; clone.removeAttribute('loading'); clone.removeAttribute('style');
if (clone.hasAttribute('srcset')) clone.sizes = '100vw';
var pad = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * .05);
var mw = window.innerWidth - pad * 2, mh = window.innerHeight - pad * 2, ar = img.naturalWidth / img.naturalHeight;
var w = mw, h = w / ar; if (h > mh) { h = mh; w = h * ar; }
var to = { left: (window.innerWidth - w) / 2 + 'px', top: (window.innerHeight - h) / 2 + 'px', width: w + 'px', height: h + 'px' };
var from = rectOf(img);
for (var k in from) clone.style[k] = from[k];
document.body.appendChild(veil); document.body.appendChild(clone);
img.style.visibility = 'hidden';
requestAnimationFrame(function () { veil.classList.add('is-open'); });
var an = clone.animate([from, to], { duration: 550, easing: EASE, fill: 'forwards' });
an.onfinish = function () { for (var k in to) clone.style[k] = to[k]; an.cancel(); busy = false; };
veil.addEventListener('click', close); clone.addEventListener('click', close);
document.addEventListener('keydown', onKey); window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', close);
}
function close() {
if (!clone || busy) return;
busy = true;
document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', close);
veil.classList.remove('is-open');
src.style.visibility = 'hidden';
var s = src; s.style.visibility = ''; var to = rectOf(s); s.style.visibility = 'hidden';
var an = clone.animate([rectOf(clone), to], { duration: 450, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' });
an.onfinish = function () { s.style.visibility = ''; clone.remove(); veil.remove(); clone = veil = src = null; busy = false; };
}
function onKey(e) { if (e.key === 'Escape') close(); }
function onScroll() { if (Math.abs(window.scrollY - openY) > 2) close(); }
document.addEventListener('click', function (e) {
if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
var img = e.target.closest && e.target.closest('img');
if (!img && e.target.querySelector) { var only = e.target.querySelectorAll(':scope > img'); if (only.length === 1) img = only[0]; }
if (!ok(img)) return;
e.preventDefault(); open(img);
});
document.addEventListener('mouseover', function (e) {
var img = e.target.tagName === 'IMG' ? e.target : null;
if (img && !img.classList.contains('ds-zoomable') && ok(img)) img.classList.add('ds-zoomable');
});
})();
})();
(function () {
function run() {
document.querySelectorAll('.cont-new.follow').forEach(function (b) {
var link = b.querySelector('a[href*="instagram.com"]'); if (!link) return;
b.querySelectorAll('.wp-im-follow').forEach(function (w) {
w.classList.add('ds-follow-link'); w.setAttribute('role', 'link'); w.tabIndex = 0;
var go = function () { window.open(link.href, '_blank', 'noopener'); };
w.addEventListener('click', go);
w.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
});
});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
(function () {
function build() {
document.querySelectorAll('.cont-exmp').forEach(function (box) {
if (box.querySelector('.arrow-exmpl, .ds-masonry')) return;
var items = [].slice.call(box.querySelectorAll(':scope > .wp-exmp > .wp-im-exmp')).filter(function (w) { return w.querySelector('img'); });
if (items.length < 4) return;
var list = document.createElement('div');
list.className = 'ds-masonry';
items.forEach(function (w) { var im = w.querySelector('img'); im.loading = 'eager'; list.appendChild(w); });
box.querySelectorAll(':scope > .wp-exmp').forEach(function (p) { if (!p.children.length) p.remove(); });
box.appendChild(list);
box.classList.add('ds-has-masonry');
var layout = function () {
var cs = getComputedStyle(list), cols = parseInt(cs.getPropertyValue('--m-col')) || 4, gap = parseFloat(cs.columnGap) || 16;
if (cols < 2) { list.style.height = ''; items.forEach(function (el) { el.style.cssText = ''; }); list.classList.remove('ds-even'); return; }
var w = (list.clientWidth - (cols - 1) * gap) / cols, h = Array(cols).fill(0), col = h.map(function () { return []; }), ready = true;
list.classList.remove('ds-even');
items.forEach(function (el) {
el.style.position = 'absolute'; el.style.width = w + 'px'; el.style.removeProperty('height');
var i = h.indexOf(Math.min.apply(null, h)), im = el.querySelector('img');
if (!im.naturalWidth) ready = false;
el.style.left = i * (w + gap) + 'px'; el.style.top = h[i] + 'px';
var eh = im.naturalWidth ? w * im.naturalHeight / im.naturalWidth : el.offsetHeight;
col[i].push([el, eh]);
h[i] += eh + gap;
});
var end = Math.max.apply(null, h) - gap;
// all columns end on one line (Denys 24.12): the difference is shared by the photos of each column, every photo loses or gains about 1 %.
// Only when every photo is loaded and the change stays under 6 %, so no tattoo is cut
if (ready) {
var goal = Math.round(h.reduce(function (a, b) { return a + b; }, 0) / cols - gap);
var k = col.map(function (c, i) { var gaps = (c.length - 1) * gap; return c.length ? (goal - gaps) / (h[i] - gap - gaps) : 0; });
if (k.every(function (x) { return Math.abs(x - 1) < .06; })) {
col.forEach(function (c, i) {
var y = 0;
c.forEach(function (it) { var eh = it[1] * k[i]; it[0].style.top = y + 'px'; it[0].style.setProperty('height', eh + 'px', 'important'); y += eh + gap; });
});
list.classList.add('ds-even');
end = goal;
}
}
list.style.height = Math.max(0, end) + 'px';
};
var t; var later = function () { clearTimeout(t); t = setTimeout(layout, 60); };
layout();
items.forEach(function (el) { var im = el.querySelector('img'); if (!im.complete) { im.addEventListener('load', later, { once: true }); im.addEventListener('error', later, { once: true }); } });
window.addEventListener('resize', later);
});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
(function () {
var GROUPS = [
{ cell: '.ub-w', grid: true },
{ cell: '.cont-new.studio .grid-studio > .wp-im-studio', grid: true },
{ cell: '.ds-mos > figure', grid: true },
{ cell: '.section-case:is(.home, .eng) .slider-case .w-slide img', grid: false },
{ cell: '.slider.about.w-slider .w-slide img', grid: false },
{ cell: '.cont-new.exmpl .slider-case .w-slide img', grid: false }, // Echte Projekte: a tap opens the project photos to page through (Denys 04.12)
{ cell: '.ds-masonry > .wp-im-exmp', grid: true },
{ cell: '.cont-galery .wp-im-gal', grid: true },
{ cell: '.section.over-hide .card-serv.shop .bg-card-studio', grid: true },
{ cell: '.section.over-hide .card-top', grid: true }
];
function init() {
if (document.querySelector('.ds-lb')) return;
var groups = GROUPS.map(function (g) {
var cells = [].slice.call(document.querySelectorAll(g.cell)).filter(function (c) { return c.tagName === 'IMG' || c.querySelector('img'); });
cells.forEach(function (c) { c.classList.add('ds-lb-cell'); });
return { cells: cells, imgs: cells.map(function (c) { return c.tagName === 'IMG' ? c : c.querySelector('img'); }), grid: g.grid };
}).filter(function (g) { return g.cells.length; });
if (!groups.length) return;
var en = /^\/en(\/|$)/.test(location.pathname);
var EASE = 'cubic-bezier(.45,0,.55,1)', DUR0 = 600;
function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
var DUR = DUR0; document.addEventListener('ds-tune', function () { DUR = T('lbDur', DUR0); }); DUR = T('lbDur', DUR0);
var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var lb = document.createElement('div');
lb.className = 'ds-lb';
lb.setAttribute('role', 'dialog');
lb.setAttribute('aria-modal', 'true');
lb.innerHTML =
'<img class="ds-lb__img" alt="">' +
'<div class="ds-lb__nav">' +
'<div class="ds-lb__col is-start"><p class="ds-lb__text"><span data-lb-cur>01</span> / <span data-lb-tot></span></p></div>' +
'<div class="ds-lb__col is-center">' +
'<button type="button" class="ds-lb__btn" data-lb-prev><span class="ds-lb__dot"></span><span class="ds-lb__text">' + (en ? 'Prev' : 'Zurück') + '</span></button>' +
'<button type="button" class="ds-lb__btn" data-lb-next><span class="ds-lb__text">' + (en ? 'Next' : 'Weiter') + '</span><span class="ds-lb__dot"></span></button>' +
'</div>' +
'<div class="ds-lb__col is-end"><button type="button" class="ds-lb__btn" data-lb-close><span class="ds-lb__text">' + (en ? 'Close' : 'Schließen') + '</span></button></div>' +
'</div>';
document.body.appendChild(lb);
var im = lb.querySelector('.ds-lb__img');
im.addEventListener('load', function () { if (open && !busy && G) place(target(idx)); }); // real size known: fit the whole photo
var cur = lb.querySelector('[data-lb-cur]'), tot = lb.querySelector('[data-lb-tot]');
var pad = function (n) { return (n < 10 ? '0' : '') + n; };
var G = null, open = false, busy = false, idx = 0, start = 0, hidden = null;
function srcOf(i) { return G.imgs[i].currentSrc || G.imgs[i].src; }
function target(i) {
// a lazy photo that has not loaded yet has no size: then take the size of the opened copy (or its own ratio once it loads),
// never a guessed 4:5 frame, which cropped landscape photos (client edit 2, 2026-12-02)
var ok = im.complete && im.naturalWidth && (im.currentSrc || im.src) === srcOf(i);
var nw = G.imgs[i].naturalWidth || (ok ? im.naturalWidth : 0) || 4, nh = G.imgs[i].naturalHeight || (ok ? im.naturalHeight : 0) || 5;
var top = 80, bottom = 96, side = 32;
var bw = innerWidth - 2 * side, bh = innerHeight - top - bottom;
var s = Math.min(bw / nw, bh / nh), w = nw * s, h = nh * s;
return { left: (innerWidth - w) / 2, top: top + (bh - h) / 2, width: w, height: h };
}
function place(r) { im.style.left = r.left + 'px'; im.style.top = r.top + 'px'; im.style.width = r.width + 'px'; im.style.height = r.height + 'px'; }
function frame(r, rad) { return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: rad }; }
function radius(c) { var r = getComputedStyle(c).borderTopLeftRadius; return r && r !== '0px' ? r : '4.762px'; }
function inView(r) { return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0; }
function setCounter() { cur.textContent = pad(idx + 1); }
function show(i) {
if (!open || busy) return;
idx = (i + G.imgs.length) % G.imgs.length;
setCounter();
var go = function () { im.src = srcOf(idx); im.alt = G.imgs[idx].alt || ''; place(target(idx)); im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); };
if (reduce) { go(); return; }
busy = true;
im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in' }).onfinish = function () { go(); busy = false; };
}
function openAt(g, i) {
if (open || busy) return;
G = g; open = true; busy = true; idx = start = i; setCounter(); tot.textContent = pad(G.imgs.length);
var cell = G.cells[i], from = cell.getBoundingClientRect(), to = target(i), rad = radius(cell);
im.src = srcOf(i); im.alt = G.imgs[i].alt || '';
place(to);
lb.classList.add('is-on'); document.documentElement.classList.add('ds-lb-open');
hidden = cell; cell.style.visibility = 'hidden';
if (G.grid) G.cells.forEach(function (c) { if (c !== cell) c.classList.add('ds-lb-dim'); });
void lb.offsetWidth;
lb.classList.add('is-open');
var done = function () { busy = false; if (im.complete && im.naturalWidth) place(target(idx)); };
if (reduce) { done(); return; }
im.animate([frame(from, rad), frame(to, '4.762px')], { duration: DUR, easing: EASE }).onfinish = done;
}
function close() {
if (!open || busy) return;
busy = true;
var back = G.grid || idx === start;
var cell = G.cells[back ? idx : start], to = cell.getBoundingClientRect(), from = target(idx);
lb.classList.remove('is-open');
G.cells.forEach(function (c) { c.classList.remove('ds-lb-dim'); });
if (hidden && hidden !== cell) hidden.style.visibility = '';
cell.style.visibility = 'hidden';
var end = function () {
cell.style.visibility = ''; hidden = null;
lb.classList.remove('is-on'); im.removeAttribute('src'); document.documentElement.classList.remove('ds-lb-open');
open = false; busy = false;
};
if (reduce) { end(); return; }
var a = back && inView(to)
? im.animate([frame(from, '4.762px'), frame(to, radius(cell))], { duration: DUR, easing: EASE, fill: 'forwards' })
: im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out', fill: 'forwards' });
a.onfinish = function () { end(); a.cancel(); };
}
document.addEventListener('click', function (e) {
if (!e.target.closest || e.button !== 0) return;
for (var k = 0; k < groups.length; k++) {
var g = groups[k];
for (var j = 0; j < g.cells.length; j++) {
if (g.cells[j] === e.target || g.cells[j].contains(e.target)) {
e.preventDefault(); e.stopImmediatePropagation();
openAt(g, j); return;
}
}
}
}, true);
lb.querySelector('[data-lb-prev]').addEventListener('click', function () { show(idx - 1); });
lb.querySelector('[data-lb-next]').addEventListener('click', function () { show(idx + 1); });
lb.querySelector('[data-lb-close]').addEventListener('click', close);
lb.addEventListener('click', function (e) { if (!e.target.closest('.ds-lb__img, .ds-lb__btn')) close(); });
document.addEventListener('keydown', function (e) {
if (!open) return;
if (e.key === 'Escape') close();
else if (e.key === 'ArrowRight') show(idx + 1);
else if (e.key === 'ArrowLeft') show(idx - 1);
});
var x0 = 0;
lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', function (e) { var d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) show(idx + (d < 0 ? 1 : -1)); });
['wheel', 'touchmove'].forEach(function (t) { lb.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
window.addEventListener('resize', function () { if (open && !busy) place(target(idx)); });
}
dsJob.after(init); dsJob.load(init); // waits for page scripts that build cells (home mosaic)
})();
(function () {
if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
var SETS = [
{ card: '.card-team', link: 'a.button', btn: 'a.button' },
{ card: 'a.card-serv-new', link: null, btn: '.but-serv' }
];
function init() {
var tag = document.createElement('div');
tag.className = 'ds-cursor';
tag.setAttribute('aria-hidden', 'true');
tag.innerHTML = '<span class="ds-cursor__t"></span>';
document.body.appendChild(tag);
var txt = tag.firstChild, x = 0, y = 0, cx = 0, cy = 0, on = false, raf = 0;
document.documentElement.classList.add('ds-cursor-cards');
function labelOf(card, set) {
if (card.__dsLabel) return card.__dsLabel;
var b = card.querySelector(set.btn);
var t = b ? b.textContent.replace(/[→↗›>]/g, '').replace(/\s+/g, ' ').trim() : '';
return (card.__dsLabel = t);
}
function find(el) {
for (var i = 0; i < SETS.length; i++) {
var c = el.closest && el.closest(SETS[i].card);
if (c && c.closest('.section.offer')) return null; // Leistungen list: no hover label (client edit 32, 2026-12-02), the photos move on scroll instead
if (c && c.closest('.main-wrapper')) return { card: c, set: SETS[i] };
}
return null;
}
function tick() {
cx += (x - cx) * .14; cy += (y - cy) * .14; // softer follow (Denys 2026-12-04: no abrupt motion)
tag.style.transform = 'translate3d(' + (cx + 18) + 'px,' + (cy + 18) + 'px,0)';
raf = (on || Math.abs(x - cx) + Math.abs(y - cy) > .5) ? requestAnimationFrame(tick) : 0;
}
document.addEventListener('mousemove', function (e) {
x = e.clientX; y = e.clientY;
var hit = find(e.target), t = hit && labelOf(hit.card, hit.set);
if (t) {
if (!on) { cx = x; cy = y; }
txt.textContent = t; on = true; tag.classList.add('is-on');
} else if (on) { on = false; tag.classList.remove('is-on'); }
if (!raf) raf = requestAnimationFrame(tick);
}, { passive: true });
document.addEventListener('mouseleave', function () { on = false; tag.classList.remove('is-on'); });
window.addEventListener('scroll', function () { if (on) { on = false; tag.classList.remove('is-on'); } }, { passive: true });
document.addEventListener('click', function () { on = false; tag.classList.remove('is-on'); }, true);
document.addEventListener('click', function (e) {
if (e.defaultPrevented || e.button !== 0 || (e.target.closest && e.target.closest('a, button'))) return;
var hit = find(e.target);
if (!hit || !hit.set.link) return;
var a = hit.card.querySelector(hit.set.link);
if (a) a.click();
});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
function init() {
var host = document.querySelector('.header-2026 .cont-nav-menu');
if (!host || host.querySelector('.ds-ft-icons')) return;
var S = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"';
var icons = [
['wa.me', 'WhatsApp', '<svg ' + S + ' fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.6 20.4l1.2-4.1a8.4 8.4 0 1 1 3.1 3z"/><path d="M9.2 7.9c-.4 0-.9.5-.9 1.3 0 2.6 3.4 6 6 6 .8 0 1.3-.5 1.3-.9v-.8l-1.8-.8-.9.8c-1.1-.4-2.1-1.4-2.5-2.5l.8-.9-.8-1.8z" fill="currentColor" stroke="none"/></svg>'],
['instagram.com', 'Instagram', '<svg ' + S + ' fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.9"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>'],
['facebook.com', 'Facebook', '<svg ' + S + ' fill="currentColor"><path d="M13.4 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.7v3h2.6V21z"/></svg>'],
['youtube.com', 'YouTube', '<svg ' + S + ' fill="currentColor"><path fill-rule="evenodd" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z"/></svg>'],
['tiktok.com', 'TikTok', '<svg ' + S + ' fill="currentColor"><path d="M16.3 3c.3 2.3 1.6 3.7 3.9 3.9v3.1a7 7 0 0 1-3.9-1.2v6.1a5.7 5.7 0 1 1-5.7-5.7l.6.1v3.2l-.6-.1a2.5 2.5 0 1 0 2.5 2.5V3z"/></svg>']
];
var links = Array.prototype.slice.call(document.querySelectorAll('.section-contact .link-contact:not(.hidden)'));
var row = document.createElement('div');
row.className = 'ds-ft-icons';
icons.forEach(function (ic) {
var src = links.filter(function (a) { return a.href.indexOf(ic[0]) > -1; })[0];
if (!src) return;
var a = document.createElement('a');
a.href = src.href; a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-label', ic[1]);
a.innerHTML = ic[2];
row.appendChild(a);
});
if (row.children.length) host.appendChild(row);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
function init() {
var sec = document.querySelector('.main-wrapper > .section-contact:last-child');
if (!sec || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
var wrap = document.createElement('div');
wrap.className = 'ds-fpar';
sec.parentNode.insertBefore(wrap, sec);
wrap.appendChild(sec);
sec.classList.add('ds-fpar__inner');
// moving the section aborts the map iframe's first load (some browsers then show a broken page): a fresh copy of it loads instead,
// two screens before the footer comes up (PageSpeed 22.12: Google's map is ~0.5 MB of script and nobody sees it at the top).
// A new element, not a new src: a changed src would add a step to the Back button.
[].forEach.call(sec.querySelectorAll('iframe[src]'), function (f) {
if (!f.title) f.title = /^\/en(\/|$)/.test(location.pathname) ? 'Map: Blitz Tattoo Studio Dresden' : 'Karte: Blitz Tattoo Studio Dresden'; // before the copy
var c = f.cloneNode(false); c.removeAttribute('loading'); f.removeAttribute('src');
var go = function () { f.replaceWith(c); };
if (!window.IntersectionObserver) return go();
var io;
function near(margin) {
if (io) io.disconnect();
io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); removeEventListener('scroll', first); go(); } }, { rootMargin: margin });
io.observe(wrap);
}
// before the first scroll only a footer that is already on the screen counts: on a short page (Shop) two screens reach it at once
function first() { near('200% 0px'); }
near('0px'); addEventListener('scroll', first, { passive: true, once: true });
});
var dark = document.createElement('div');
dark.className = 'ds-fpar__dark';
wrap.appendChild(dark);
var ticking = false;
function update() {
ticking = false;
var r = wrap.getBoundingClientRect(), vh = innerHeight;
var top = r.top + scrollY, max = document.documentElement.scrollHeight - vh;
var start = Math.max(0, top - vh), end = Math.min(top, max);
var p = end > start ? (scrollY - start) / (end - start) : 1;
p = Math.max(0, Math.min(1, p));
var pad = parseFloat(getComputedStyle(sec).paddingTop) || 0;
var shift = Math.min(sec.offsetHeight * .25, pad);
sec.style.transform = 'translate3d(0,' + (-shift * (1 - p)).toFixed(1) + 'px,0)';
dark.style.opacity = (.5 * (1 - p)).toFixed(3);
}
var req = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
window.addEventListener('scroll', req, { passive: true });
window.addEventListener('resize', req);
req(); // measured with the next frame, not in the middle of the start-up
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
var DE = (document.documentElement.lang || '').toLowerCase().indexOf('de') === 0;
var T = DE
? { req: 'Bitte ausfüllen', name: 'Mindestens 2 Zeichen', mail: 'Bitte gültige E-Mail eingeben', tel: 'Bitte gültige Telefonnummer eingeben' }
: { req: 'Please fill this in', name: 'At least 2 characters', mail: 'Please enter a valid email', tel: 'Please enter a valid phone number' };
function kind(inp) {
var n = (inp.name || '').toLowerCase();
if (inp.type === 'email' || /mail/.test(n)) return 'mail';
if (inp.type === 'tel' || /number|phone|tel/.test(n)) return 'tel';
return 'name';
}
function check(inp) {
var v = inp.value.trim(), k = kind(inp);
if (!v) return inp.required ? T.req : '';
if (k === 'mail' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return T.mail;
if (k === 'tel' && (!/^[+\d\s()\/.-]+$/.test(v) || v.replace(/\D/g, '').length < 6)) return T.tel;
if (k === 'name' && v.length < 2) return T.name;
return '';
}
function init() {
document.querySelectorAll('.main-wrapper form.normal-form').forEach(function (form) {
if (form.__dsFv) return;
form.__dsFv = true;
form.setAttribute('novalidate', '');
var fields = [].slice.call(form.querySelectorAll('input.filed[required], textarea.filed[required]')).map(function (inp) {
var wrap = document.createElement('span');
wrap.className = 'ds-fv';
inp.parentNode.insertBefore(wrap, inp);
wrap.appendChild(inp);
wrap.insertAdjacentHTML('beforeend', '<span class="ds-fv__ico" aria-hidden="true"></span>');
var msg = document.createElement('span');
msg.className = 'ds-fv__msg';
msg.id = (inp.id || 'f' + Math.random().toString(36).slice(2)) + '-err';
msg.setAttribute('aria-live', 'polite');
wrap.parentNode.insertBefore(msg, wrap.nextSibling);
var f = { inp: inp, wrap: wrap, msg: msg, started: false };
var run = function () {
var e = check(inp);
wrap.classList.toggle('is-error', !!e);
wrap.classList.toggle('is-ok', !e && !!inp.value.trim());
msg.textContent = e;
msg.classList.toggle('is-on', !!e);
if (e) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', msg.id); }
else inp.removeAttribute('aria-invalid');
return !e;
};
f.run = run;
inp.addEventListener('blur', function () { if (inp.value.trim()) f.started = true; if (f.started) run(); });
inp.addEventListener('input', function () { if (f.started) run(); });
return f;
});
var validate = function () {
var bad = null;
fields.forEach(function (f) { f.started = true; if (!f.run() && !bad) bad = f; });
if (bad) {
bad.inp.focus({ preventScroll: true });
var r = bad.wrap.getBoundingClientRect();
if (r.top < 120 || r.bottom > innerHeight) scrollBy({ top: r.top - innerHeight / 3, behavior: 'smooth' });
}
return !bad;
};
window.addEventListener('submit', function (e) {
if (e.target !== form) return;
if (!validate()) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
/* Webflow keeps the submit button disabled until the Turnstile check has loaded, and a disabled
   button gets no click or submit, so the errors never showed. Pointer events still reach it. */
var sub = form.querySelector('[type=submit]');
if (sub) document.addEventListener('pointerup', function (e) { if (e.target === sub && sub.disabled) validate(); }, true);
form.addEventListener('keydown', function (e) { if (e.key === 'Enter' && sub && sub.disabled && e.target.matches('input')) { e.preventDefault(); validate(); } });
});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
function slug(t) {
return t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}
function init() {
var art = document.querySelector('.section.article .rich-article');
if (!art) return;
var hs = [].slice.call(art.querySelectorAll('h2, h3')).filter(function (h) { return h.textContent.trim(); });
if (art.querySelectorAll('h2').length < 3) return;
var DE = (document.documentElement.lang || '').toLowerCase().indexOf('de') === 0;
var sec = art.closest('.section.article');
var nav = document.createElement('nav');
nav.className = 'ds-toc';
nav.setAttribute('aria-label', DE ? 'Inhalt' : 'Contents');
var inner = '<div class="ds-toc__in"><div class="ds-toc__title">' + (DE ? 'Inhalt' : 'Contents') + '</div><ol class="ds-toc__list">';
var used = {};
hs.forEach(function (h, i) {
if (!h.id) { var s = slug(h.textContent) || 'section-' + (i + 1); while (used[s] || document.getElementById(s)) s += '-' + (i + 1); h.id = s; }
used[h.id] = 1;
inner += '<li class="ds-toc__item' + (h.tagName === 'H3' ? ' is-sub' : '') + '"><a class="ds-toc__link" href="#' + h.id + '"></a></li>';
});
nav.innerHTML = inner + '</ol></div>';
var links = [].slice.call(nav.querySelectorAll('.ds-toc__link'));
links.forEach(function (a, i) { a.textContent = hs[i].textContent.trim(); });
sec.appendChild(nav);
document.documentElement.classList.add('ds-has-toc');
var OFF = 110;
links.forEach(function (a, i) {
a.addEventListener('click', function (e) {
e.preventDefault(); e.stopPropagation(); // Webflow's own hash scroll would land the heading under the header
var y = hs[i].getBoundingClientRect().top + scrollY - OFF + 1;
if (window.dsScrollTo) window.dsScrollTo(y); else scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
history.replaceState(null, '', '#' + hs[i].id);
});
});
var cur = -1, ticking = false;
function update() {
ticking = false;
var k = -1;
for (var i = 0; i < hs.length; i++) { if (hs[i].getBoundingClientRect().top - OFF - 40 <= 0) k = i; else break; }
if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && art.getBoundingClientRect().bottom < innerHeight) k = hs.length - 1;
if (k === cur) return;
if (cur > -1) links[cur].classList.remove('is-active');
if (k > -1) {
links[k].classList.add('is-active');
var box = nav.firstChild, lt = links[k].offsetTop, lh = links[k].offsetHeight;
if (lt < box.scrollTop || lt + lh > box.scrollTop + box.clientHeight - 32) box.scrollTo({ top: Math.max(0, lt - box.clientHeight / 3), behavior: 'smooth' });
}
cur = k;
}
addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
update();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
(function () {
var y = String(new Date().getFullYear());
document.querySelectorAll('.footer .capptalize-aa').forEach(function (el) {
if (el.children.length) return;
var t = el.textContent, n = t.replace(/(©\s*)\d{4}/, '$1' + y);
if (n !== t) el.textContent = n;
});
})();
(function () {
function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
var KEY = 'ds-shutter', N = 10, root = document.documentElement;
var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function store(v) { try { v ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); } catch (e) {} }
if (reduce) { root.classList.remove('ds-shutter-in'); store(false); return; }
var wrap = document.createElement('div');
wrap.className = 'ds-shutter';
wrap.setAttribute('aria-hidden', 'true');
for (var i = 0; i < N; i++) wrap.appendChild(document.createElement('i'));
document.body.appendChild(wrap);
var bands = wrap.children, busy = false;
var OPEN = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
function page() { return document.querySelector('.main-wrapper'); }
function reveal(g) {
store(false);
if (!g) { root.classList.remove('ds-shutter-in'); document.dispatchEvent(new Event('ds-page-in')); return; }
g.set(bands, { yPercent: 0, clipPath: OPEN });
wrap.classList.add('is-on');
root.classList.remove('ds-shutter-in');
var tl = g.timeline({ onComplete: function () { wrap.classList.remove('is-on'); g.set(page(), { clearProps: 'transform' }); } });
// Safari draws a band clipped to (almost) nothing as a 1px red line, and expo.out spends its long tail there:
// each band is hidden as soon as its clip has passed its top edge (98% of the way = 56% of the time on expo.out)
g.set(bands, { visibility: 'visible' });
tl.to(bands, { duration: T('shInDur', .75), ease: 'expo.out', yPercent: -50, clipPath: 'polygon(0% 0%, 100% 0%, 100% -2%, 0% -2%)', stagger: { amount: T('shStagger', .3), from: 'end', onUpdate: function () { if (this.progress() > .58) this.targets()[0].style.visibility = 'hidden'; } } }, 0);
if (page()) tl.from(page(), { y: T('shPageIn', 20) + 'vh', duration: T('shInDur', .75) + .05, ease: 'expo.out' }, 0);
tl.add(function () { document.dispatchEvent(new Event('ds-page-in')); }, .15); // hero heading reveal
}
function cover(g, href) {
busy = true;
store(true);
wrap.classList.add('is-on');
g.set(bands, { yPercent: 50, clipPath: 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)' });
var tl = g.timeline({ onComplete: function () { location.href = href; } });
// same on the way in: a band shows only once it has grown, not as a hairline while it waits for its turn
g.set(bands, { visibility: 'hidden' });
tl.to(bands, { duration: T('shOutDur', .5), ease: 'power3.in', yPercent: 0, clipPath: OPEN, stagger: { amount: T('shStagger', .3), from: 'end', onUpdate: function () { if (this.progress() > .15) this.targets()[0].style.visibility = 'visible'; } } }, 0);
if (page()) tl.to(page(), { y: -T('shPageOut', 15) + 'vh', duration: T('shOutDur', .5) + .25, ease: 'power3.in' }, 0);
}
function internal(a, e) {
if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
if (a.target && a.target !== '_self') return false;
if (a.hasAttribute('download') || a.matches('.w-dropdown-toggle') || a.closest('[data-no-transition], .w-lightbox')) return false;
var raw = a.getAttribute('href') || '';
if (!raw || raw.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(raw)) return false;
var u = new URL(a.href, location.href);
if (u.origin !== location.origin) return false;
if (u.pathname === location.pathname && u.search === location.search) return false; // same page or an anchor on it
return true;
}
(window.dsMotion || Promise.resolve(null)).then(function (g) {
if (root.classList.contains('ds-shutter-in')) reveal(g);
if (!g) return;
document.addEventListener('click', function (e) {
var a = e.target.closest && e.target.closest('a[href]');
if (!a || busy || !internal(a, e)) return;
e.preventDefault();
cover(g, a.href);
});
});
addEventListener('pageshow', function (e) {
if (!e.persisted) return;
busy = false; store(false);
root.classList.remove('ds-shutter-in');
wrap.classList.remove('is-on');
for (var j = 0; j < bands.length; j++) bands[j].style.visibility = ''; // inline visible would beat the hidden wrap
if (window.gsap) gsap.set(page(), { clearProps: 'transform' });
});
})();
// The page's hero photo: the first hero background that carries an image, or (Denys 07.12, desktop home) whose ::before does
// (the still with faded edges): then the photo's box is the ::before's. { el, cs, box, url } or null.
window.dsHeroPhoto = function () {
  var found = null;
  [].slice.call(document.querySelectorAll('.main-wrapper .wrapper-hero-background')).some(function (el) {
    var cs = getComputedStyle(el), r = el.getBoundingClientRect(), box = null, b;
    if (cs.display === 'none') return false;
    if (/url\(/.test(cs.backgroundImage) && r.height > 0) box = r;
    else {
      b = getComputedStyle(el, '::before');
      var w = parseFloat(b.width), h = parseFloat(b.height);
      if (/url\(/.test(b.backgroundImage) && w > 0 && h > 0) { box = { left: r.left + (parseFloat(b.left) || 0), top: r.top + (parseFloat(b.top) || 0), width: w, height: h }; cs = b; }
    }
    if (!box) return false;
    found = { el: el, cs: cs, box: box, url: (cs.backgroundImage.match(/url\((["']?)(.*?)\1\)/) || [])[2] }; // file names can hold ( )
    return true;
  });
  return found;
};

// Slow network (Denys 24.12, seamless first screen): when the page shows (preloader or shutter gone) before its hero photo has
// arrived, the photo fades in once it is there instead of popping up.
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('ds-pre') && !root.classList.contains('ds-shutter-in')) return;
  var ph = window.dsHeroPhoto();
  if (!ph || !ph.el.animate) return;
  var here = false, im = new Image(); im.src = ph.url;
  var ready = (im.decode ? im.decode().catch(function () {}) : Promise.resolve()).then(function () { here = true; });
  document.addEventListener('ds-page-in', function () {
    if (here) return;
    ph.el.style.setProperty('opacity', '0', 'important');
    ready.then(function () { ph.el.style.removeProperty('opacity'); ph.el.animate([{ opacity: 0 }, {}], { duration: 800, easing: 'cubic-bezier(.25, 1, .5, 1)' }); });
  }, { once: true });
})();

// Preloader (first page of a visit): the style photos turn in as a wheel, burst across the screen and gather into
// one deck. The card left on top is this page's own hero photo: it grows into exactly the place the hero photo has
// on the page, and the page appears around it. Pages without a hero photo end on the deck clearing away.
// Once per session; the early head snippet adds html.ds-pre before first paint (never together with the shutter).
// ?preloader replays it, ?preloader=hold keeps it for inspection (window.dsPre is the timeline).
(function () {
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var root = document.documentElement;
  if (!root.classList.contains('ds-pre')) return;
  function done() { try { sessionStorage.setItem('ds-pre', '1'); } catch (e) {} }
  var quick = root.classList.contains('ds-pre-quick'); // reload in the same visit: the last frame only, 1 s
  var dir = 'https://cdn.prod.website-files.com/67ab1cdc35957b3f4f5c5836/';
  var files = ['6a5df6c54c16d0eedf07e3ba_Frame 2072750302 (2)', '6a36778d99c7e95731dbb352_Frame 2072750303', '6a5df6c58b206768fa16ad9b_Frame 2072750463 (1)',
    '6a5df6c5a1bc2e0e5273d34c_Frame 2072750464 (1)', '6a36778d461b70ebca28a698_Frame 2072750306', '6a5df6c5891ff56ef567d613_Frame 2072750466 (1)',
    '6a5df6c67f9c26a5e000d65e_Frame 2072750467 (1)', '6a5df6c54db14d9418918d51_Frame 2072750468 (1)', '6a36778e99c333882d5555a4_Frame 2072750310',
    '6a5df6c7d035020513ec727f_Frame 2072750470 (1)', '6a36778e040dcc1b9f37a4f0_Frame 2072750312', '6a36778eeee401aaf119a6e3_Frame 2072750313',
    '6a5df7605ac4b1774d8b1729_Frame 2072750473', '6a5df76270aaa092e09dc71b_Frame 2072750474', '6a36778e59c3fcd384ead7dc_Frame 2072750316'];

  var photo = window.dsHeroPhoto(), heroEl = photo && photo.el, heroCs = photo && photo.cs, heroBox = photo && photo.box;

  var wrap = document.createElement('div'); wrap.className = 'ds-pre'; wrap.setAttribute('aria-hidden', 'true');
  // a still copy of the hero background with its ::before and ::after, placed relative to the photo's box
  function twin(el, box) {
    var KEEP = ['background-image', 'background-position', 'background-size', 'background-repeat', 'background-color', 'background-blend-mode', 'filter', 'opacity', 'mix-blend-mode',
      '-webkit-mask-image', '-webkit-mask-size', '-webkit-mask-position', '-webkit-mask-repeat', '-webkit-mask-composite', 'mask-image', 'mask-size', 'mask-position', 'mask-repeat', 'mask-composite'];
    function copy(cs, x, y, w, h) {
      var d = document.createElement('div');
      KEEP.forEach(function (k) { var v = cs.getPropertyValue(k); if (v) d.style.setProperty(k, v); });
      d.style.position = 'absolute'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.width = w + 'px'; d.style.height = h + 'px';
      return d;
    }
    var r = el.getBoundingClientRect(), t = copy(getComputedStyle(el), r.left - box.left, r.top - box.top, r.width, r.height);
    t.style.isolation = 'isolate'; t.style.overflow = 'hidden';
    ['::before', '::after'].forEach(function (p) {
      var c = getComputedStyle(el, p);
      if (c.content === 'none' || c.display === 'none') return;
      var d = copy(c, parseFloat(c.left) || 0, parseFloat(c.top) || 0, parseFloat(c.width) || 0, parseFloat(c.height) || 0);
      d.style.zIndex = c.zIndex; t.appendChild(d);
    });
    return t;
  }
  function tile() { var t = document.createElement('div'); t.className = 'ds-pre__tile'; wrap.appendChild(t); return t; }
  var tiles = files.map(function (f) {
    var t = tile(), im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.fetchPriority = 'low'; im.src = encodeURI(dir + f + '-p-500.webp'); // after the page's own pictures
    t.appendChild(im); return t;
  });
  var hero = null, heroReady = Promise.resolve();
  if (heroEl) {
    // the card is a window onto the hero photo at its final size: it opens up around the photo's subject
    hero = tile(); hero.classList.add('is-hero');
    var heroImg = document.createElement('div'); heroImg.className = 'ds-pre__hero'; hero.appendChild(heroImg);
    var hr = heroBox;
    var url = photo.url, look = 'background-image:url("' + url + '");background-position:' + heroCs.backgroundPosition + ';background-size:' + heroCs.backgroundSize;
    heroImg.style.cssText = 'width:' + hr.width + 'px;height:' + hr.height + 'px;' + look;
    // subject guess from the photo's own alignment: 100% 30% (pushed right, a bit up) puts it right of centre, upper half
    var bp = heroCs.backgroundPosition.split(' ').map(function (v) { return /%$/.test(v) ? parseFloat(v) / 100 : .5; });
    var fx = hr.width * (.25 + .5 * bp[0]), fy = hr.height * (.25 + .5 * (bp[1] == null ? .5 : bp[1]));
    var hi = new Image(); hi.src = url;
    heroReady = hi.decode ? hi.decode().catch(function () {}) : Promise.resolve();
  }
  var deck = hero ? tiles.concat(hero) : tiles; // the hero card is the last one: on top of the deck
  var N = deck.length;
  // The same hero photo at its real size and place, shown through a card-sized window that opens to the full photo.
  // Two copies lie in it (Denys 24.12, seamless first screen): the clean photo of the card, and the photo exactly as the page
  // shows it (its darkening filter, faded edges and both gradient veils, read from the page's own styles). While the window
  // opens the clean one turns into the page's one, so there is nothing left to jump when the overlay goes.
  var full = null;
  if (hero) {
    full = document.createElement('div'); full.className = 'ds-pre__full';
    full.style.cssText = 'left:' + hr.left + 'px;top:' + hr.top + 'px;width:' + hr.width + 'px;height:' + hr.height + 'px';
    var fullImg = document.createElement('div'); fullImg.className = 'ds-pre__fullimg';
    var clean = document.createElement('div'), final = document.createElement('div');
    clean.className = final.className = 'ds-pre__look'; clean.style.cssText = look; final.style.opacity = '.001'; // drawn from the start, so it is ready when it fades in
    fullImg.appendChild(clean); fullImg.appendChild(final); final.appendChild(twin(heroEl, hr));
    full.appendChild(fullImg); wrap.appendChild(full);
  }
  document.body.appendChild(wrap);
  var ended = false;
  function finish(soft) { // soft: the show is cut short (slow network, busy phone): the page fades in instead of a hard cut
    if (ended) return;
    ended = true; window.dsPreEnd = Math.round(performance.now()); done(); clearTimeout(safety);
    function drop() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    if (soft !== true) drop();
    else { wrap.classList.add('is-soft'); wrap.getBoundingClientRect(); wrap.style.opacity = '0'; setTimeout(drop, 500); }
    root.classList.remove('ds-pre', 'ds-pre-quick');
    if (!shown) page();
  }
  var shown = false;
  function page() { shown = true; wrap.classList.add('is-out'); document.dispatchEvent(new Event('ds-page-in')); }
  var safety = /[?&]preloader=hold/.test(location.search) ? 0 : setTimeout(function () { if (window.dsPre) window.dsPre.kill(); finish(true); }, Math.max(300, (quick ? 1400 : 3800) - performance.now())); // never trap the page behind it: 4 s from the start of the page load at most

  // Paper: one static paper-shader frame (the red offer card's look) becomes an image every photo is "printed" on.
  // Made in the background; the photos take it on as soon as it exists (a soft fade), never wait for it.
  (function paper() {
    return; // (2026-11-19) no paper on the preloader cards: user, and it kept the page busy past the 4 s budget
    var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
    var src = local ? '/_ds/paper-shaders.js' : 'https://cdn.jsdelivr.net/npm/@paper-design/shaders@0.0.82/+esm';
    import(src).then(function (P) {
      var noise = P.getShaderNoiseTexture();
      return (noise.decode ? noise.decode() : Promise.resolve()).then(function () {
        var box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:-2000px;top:0;width:480px;height:640px;pointer-events:none';
        document.body.appendChild(box);
        var C = P.getShaderColorFromString;
        var m = new P.ShaderMount(box, P.paperTextureFragmentShader, {
          u_isImage: false, u_imageAspectRatio: .75, u_blending: 0, u_distortion: 0, u_clip: false,
          u_colorBack: C('#00000000'), u_colorPaper: C('#ffffff03'), u_colorShadow: C('#b3b3b3b3'), u_noiseTexture: noise,
          u_fit: P.ShaderFitOptions.cover, u_rotation: 0, u_offsetX: 0, u_offsetY: 0, u_originX: .5, u_originY: .5, u_worldWidth: 0, u_worldHeight: 0,
          u_scale: 1.6, u_angle: 360, u_seed: 806, u_roughness: .9, u_roughnessSize: .13, u_roughnessRows: .25, u_fiber: .72, u_fiberSize: .93,
          u_folds: .72, u_foldSizeX: .39, u_foldSizeY: .7, u_foldOffsetX: .4, u_foldOffsetY: .78, u_wrinkles: .76, u_wrinkleSize: .36,
          u_crumples: 0, u_crumpleCount: 11, u_drops: .68
        }, { preserveDrawingBuffer: true, premultipliedAlpha: false }, 0, 0);
        return new Promise(function (r) { setTimeout(r, 120); }).then(function () {
          var cv = box.querySelector('canvas'), data = cv && cv.toDataURL('image/png');
          try { m.dispose && m.dispose(); } catch (e) {}
          box.remove();
          if (!data || data.length < 2000) return;
          wrap.style.setProperty('--pre-paper', 'url("' + data + '")'); wrap.classList.add('has-paper'); // the hero card's overlay
          var pi = new Image(); pi.src = data;
          return (pi.decode ? pi.decode() : Promise.resolve()).then(function () { tiles.forEach(function (t) { bake(t, pi); }); });
        });
      });
    }).catch(function () {});
  })();

  // one photo + the paper, multiplied once into a canvas that takes the photo's place: the same look as a blend,
  // but nothing is mixed while the cards move
  function bake(t, paperImg) {
    var im = t.firstChild;
    if (!im || im.tagName !== 'IMG' || !im.complete || !im.naturalWidth) return;
    var W = 480, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var cx = cv.getContext('2d'), k = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    var dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    try {
      cx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
      cx.globalCompositeOperation = 'multiply'; cx.globalAlpha = .9;
      cx.drawImage(paperImg, 0, 0, W, H);
    } catch (e) { return; }
    t.replaceChild(cv, im);
  }

  var loaded = Promise.all(tiles.map(function (t) {
    var im = t.firstChild; return im.decode ? im.decode().catch(function () {}) : Promise.resolve();
  }).concat(heroReady));
  if (quick) {
    // the final frame, standing still: the deck squared up in the middle, this page's photo on top; then it fades
    var qw = Math.max(110, Math.min(Math.min(innerWidth, innerHeight) * .22, 240)), qh = qw * 4 / 3;
    wrap.classList.add('is-quick');
    deck.forEach(function (t, i) {
      t.style.cssText = 'opacity:1;width:' + qw + 'px;height:' + qh + 'px;z-index:' + (i + 1) +
        ';transform:translate(-50%,-50%) rotate(' + (i === deck.length - 1 ? 0 : (Math.random() * 14 - 7).toFixed(2)) + 'deg)';
    });
    if (hero) heroImg.style.transform = 'translate(' + (qw / 2 - fx).toFixed(1) + 'px,' + (qh / 2 - fy).toFixed(1) + 'px)';
    root.classList.remove('ds-pre');
    setTimeout(function () { finish(true); }, 600);
    return;
  }
  var wait = new Promise(function (r) { setTimeout(r, 800); }); // slow network: start with what has arrived
  // (Denys 07.12) but never without the hero photo the show ends on: wait for it as long as a full show still fits
  var heroWait = Promise.race([heroReady, new Promise(function (r) { setTimeout(r, Math.max(0, 2300 - performance.now())); })]);
  Promise.all([window.dsMotion || Promise.resolve(null), Promise.race([loaded, wait]), heroWait]).then(function (res) {
    var g = res[0];
    if (!g || performance.now() > 2400) { finish(true); return; } // too late for a full show: just open the page
    var vw = innerWidth, vh = innerHeight;
    var w0 = Math.max(110, Math.min(Math.min(vw, vh) * .22, 240)), h0 = w0 * 4 / 3;
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    g.set(deck, { xPercent: -50, yPercent: -50, width: w0, height: h0, x: 0, y: 0, opacity: 0, force3D: true, zIndex: function (i) { return i + 1; } });
    root.classList.remove('ds-pre'); // the overlay itself covers from here
    var tl = g.timeline({ onComplete: finish });
    tl.timeScale(T('preSpeed', 1));
    var CAP = Math.min(3.6, (3650 - performance.now()) / 1000); // what is left of the 4 s budget (with a margin for a busy main thread)
    window.dsPre = tl; // inspection handle
    // Every phase starts before the last one has settled, so the motion never stops: one long breath, not steps.

    // 1-3 as ONE motion per card (no hand-overs between tweens, so no speed jumps): a wheel that keeps turning,
    // blended smoothly into the burst, blended into the deck. Every blend has zero speed at its ends.
    var R = w0 * .95, inOut = g.parseEase('expo.inOut'), p2 = g.parseEase('power2.inOut'), p3 = g.parseEase('power3.out');
    var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
    var span = function (t, a, d) { return clamp((t - a) / d); };
    var lerp = function (a, b, k) { return a + (b - a) * k; };
    var wrapDeg = function (d) { return ((d + 180) % 360 + 360) % 360 - 180; };
    var cards = deck.map(function (t, i) {
      return { t: t, i: i, jit: rnd(-8, 8), bx: rnd(-.42, .42) * vw, by: rnd(-.36, .36) * vh, br: rnd(-18, 18),
        b0: 1.15 + Math.random() * .1, g0: 1.85 + i * .028, sr: i === N - 1 ? 0 : rnd(-7, 7) };
    });
    var END = 1.85 + (N - 1) * .028 + .9; // the hero card (last) lands
    var clock = { t: 0 };
    function frame() {
      var T0 = clock.t;
      cards.forEach(function (c) {
        var i = c.i;
        var op = p3(span(T0, (N - 1 - i) * .012, .5)); // appear: all together, rising a little
        var p = inOut(span(T0, .15, 1.3));            // wheel opening
        var a = (i / N) * Math.PI * 2 - (1 - p) * 1.4 + T0 * .35; // keeps turning slowly: the cards never stand still
        var wx = Math.cos(a) * R * p, wy = Math.sin(a) * R * p + (1 - op) * h0 * .12;
        var wr = lerp(c.jit, wrapDeg(a * 180 / Math.PI + 90), p), ws = .78 + .22 * p;
        var k1 = p2(span(T0, c.b0, .75));              // into the burst
        var k2 = inOut(span(T0, c.g0, .9));            // into the deck
        var k3 = p2(span(T0, c.g0 + .65, .45));        // squaring up as it lands
        var x = lerp(lerp(wx, c.bx, k1), 0, k2), y = lerp(lerp(wy, c.by, k1), 0, k2);
        var rot = lerp(lerp(wr, c.br, k1), c.sr * (1 - k3), k2), sc = lerp(lerp(ws, .55, k1), 1, k2);
        c.t.style.opacity = op;
        c.t.style.transform = 'translate(-50%,-50%) translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')';
      });
    }
    frame();
    tl.to(clock, { t: END, duration: END, ease: 'none', onUpdate: frame });

    if (hero) {
      // 4. the window opens: the hero card hands over to the full photo (same pixels, same place) and its window
      //    grows to the photo's whole box; the deck below fades, the paper comes off as it lands
      // The window (outer box) is scaled, the photo inside counter-scaled: only transforms, no clip-path repaints.
      var r = hr, rad = parseFloat(getComputedStyle(hero).borderTopLeftRadius) || 4;
      var S0 = { x: vw / 2 - w0 / 2, y: vh / 2 - h0 / 2, w: w0, h: h0 }; // the card's place on screen
      var I0 = { x: vw / 2 - fx, y: vh / 2 - fy };                     // where the photo sits behind the card
      g.set(heroImg, { x: w0 / 2 - fx, y: h0 / 2 - fy });
      var open = { p: 0 };
      var reveal = function () {
        var e = open.p;
        var ox = lerp(S0.x, r.left, e), oy = lerp(S0.y, r.top, e), sx = lerp(S0.w, r.width, e) / r.width, sy = lerp(S0.h, r.height, e) / r.height;
        var ix = lerp(I0.x, r.left, e), iy = lerp(I0.y, r.top, e), rr = rad * (1 - e);
        full.style.transform = 'translate3d(' + (ox - r.left).toFixed(2) + 'px,' + (oy - r.top).toFixed(2) + 'px,0) scale(' + sx.toFixed(5) + ',' + sy.toFixed(5) + ')';
        full.style.borderRadius = (rr / sx).toFixed(2) + 'px / ' + (rr / sy).toFixed(2) + 'px'; // stays round, not stretched
        final.style.opacity = Math.max(.001, clamp(e / .6)).toFixed(3); clean.style.opacity = clamp((1 - e) / .4).toFixed(3); // one after the other: no dip in brightness
        fullImg.style.transform = 'translate3d(' + ((ix - ox) / sx).toFixed(2) + 'px,' + ((iy - oy) / sy).toFixed(2) + 'px,0) scale(' + (1 / sx).toFixed(5) + ',' + (1 / sy).toFixed(5) + ')';
      };
      reveal();
      full.style.visibility = 'visible'; full.style.opacity = '.001'; // painted now at card size (LCP), shown at the hand-over
      tl.add(function () { hero.classList.add('is-clean'); }, '-=.5'); // the paper comes off while the deck settles
      tl.add(function () { full.style.opacity = '1'; hero.style.visibility = 'hidden'; }, '-=.05');
      tl.to(tiles, { duration: .35, opacity: 0, ease: 'power1.in' }, '<');
      tl.to(open, { p: 1, duration: 1.1, ease: 'expo.inOut', onUpdate: reveal }, '<');
      // 5. the page appears around it: the whole overlay fades as one picture. Its photo is the page's photo by now, so
      //    only the menu and the text come up, the photo stands still
      wrap.classList.add('is-seam');
      tl.add(page, '-=.15');
      tl.to(wrap, { duration: .55, opacity: 0, ease: 'power1.inOut' }, '<');
    } else {
      // no hero photo here: the deck lifts away and the overlay fades
      tl.to(deck, { duration: .7, ease: 'expo.in', y: -vh * .6, opacity: 0, stagger: .015 }, '-=.1');
      tl.add(page, '-=.35');
      tl.to({}, { duration: .5 }); // let the overlay's fade (CSS) finish before it is removed
    }
    // SEO rule: the whole first-visit preloader never runs longer than CAP seconds
    if (tl.duration() / tl.timeScale() > CAP) tl.timeScale(tl.duration() / CAP);
  });
})();

/* Club-Karte hero (Denys 12.12): the old Webflow layout split the title, "Club" top-left and "Karte" bottom-right at
   another size. One title now, in one place, at the page-title size: the second word joins the first, its element goes.
   EN keeps its SEO h1 ("Club Card", hidden in Webflow): it takes the first word's place, the visible word copies go. */
(function () {
  var hero = document.querySelector('.main-wrapper .section-card .container-hero-text.hidden-m');
  if (!hero) return;
  var a = hero.querySelector('.wrapper-club-main-text > .s-h1'), b = hero.querySelector('.part-2-card > .s-h1');
  if (!a || !b) return;
  var t = a.textContent.trim() + ' ' + b.textContent.trim(), h = hero.querySelector('h1');
  if (h && h !== a) { h.className = a.className; a.replaceWith(h); }
  else h = a;
  h.textContent = t;
  h.classList.add('ds-club-title');
  b.remove();
})();

// Hero heading: masked line reveal (Osmo "Masked Text Reveal", GSAP SplitText: lines slide up out of their own mask).
// Plays once the page shows: after the preloader hands over, after the shutter opens, or straight away.
// The heading's text stays as it is for SEO; SplitText keeps it readable for screen readers (aria-label on the h1).
/* Hero titles built from separate Webflow parts (Über uns "Tattoo Studio in / Dresden / für individuelle / Tattoos / mit Charakter",
   Preise "Tattoo Preise Dresden - / transparent und fair"): each part sat on its own line, so the title read as fragments on phones
   (Denys 09.12). The parts become one paragraph that wraps on its own and balanced; each part keeps its classes. The SEO h1 is
   separate and untouched. Runs before the title is split into lines for the reveal. */
(function () {
  [].slice.call(document.querySelectorAll('.main-wrapper .cont-hero-text-ab')).forEach(function (box) {
    var parts = [].slice.call(box.querySelectorAll('.hero-about-p, .text-hero-about')).filter(function (el) {
      return el.offsetParent !== null && !el.parentNode.closest('.hero-about-p, .text-hero-about');
    });
    if (parts.length < 2) return;
    var one = document.createElement('p');
    one.className = parts[0].className + ' ds-hero-one';
    var cs0 = getComputedStyle(parts[0]); // the title keeps the exact type the parts had in their rows
    ['fontSize', 'lineHeight', 'letterSpacing', 'fontWeight'].forEach(function (k) { one.style[k] = cs0[k]; });
    parts.forEach(function (el, i) {
      var s = document.createElement('span');
      s.className = el.className + ' ds-hero-part'; // its own colour rules keep applying
      s.style.fontSize = s.style.lineHeight = s.style.letterSpacing = s.style.fontWeight = 'inherit';
      while (el.firstChild) s.appendChild(el.firstChild);
      [].slice.call(s.querySelectorAll('br')).forEach(function (br) { br.replaceWith(' '); });
      if (i) one.appendChild(document.createTextNode(' '));
      one.appendChild(s);
    });
    var row = parts[0]; while (row.parentNode !== box) row = row.parentNode;
    box.insertBefore(one, row);
    parts.forEach(function (el) {
      var p = el.parentNode; el.remove();
      while (p && p !== box && !p.children.length && !p.textContent.trim()) { var up = p.parentNode; p.remove(); p = up; }
    });
  });
})();

(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { root.classList.remove('ds-hx'); return; }
  // the hero title: the big h1, or on most inner pages the .hero-about-p parts (white + red line) of one title
  var hs = [].slice.call(document.querySelectorAll('.main-wrapper :is(h1, .hero-about-p)')).filter(function (el) {
    if (el.closest('.hero-shop, .card-trust')) return false; // the shop's heading runs as a marquee; stat numbers are not titles
    var r = el.getBoundingClientRect();
    // top of the PAGE, not of the screen: a reload restores the scroll position, and the numbers further down must not count
    return r.height && r.top + scrollY < innerHeight && parseFloat(getComputedStyle(el).fontSize) >= 36;
  }).filter(function (el, i, a) { return !a.some(function (o) { return o !== el && o.contains(el); }); }).slice(0, 3);
  function show() { root.classList.remove('ds-hx'); }
  if (!hs.length) { show(); return; }
  hs.forEach(function (el) {
    el.setAttribute('data-split', 'heading');
    // a <br> the CSS hides (EN artist names) would still become a line break once split: make it a space
    [].slice.call(el.querySelectorAll('br')).forEach(function (br) { if (getComputedStyle(br).display === 'none') br.replaceWith(' '); });
  });
  // the page is still covered: wait for the hand-over (the preloader / shutter dispatch 'ds-page-in')
  var covered = root.classList.contains('ds-pre') || root.classList.contains('ds-shutter-in');
  var go = new Promise(function (r) {
    if (!covered) return r();
    document.addEventListener('ds-page-in', r, { once: true });
    setTimeout(r, 8000);
  });
  var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([window.dsMotion || Promise.resolve(null), fonts]).then(function (res) {
    var g = res[0];
    if (!g || !window.SplitText) { show(); return; }
    g.registerPlugin(SplitText);
    go.then(function () {
      var offset = 0; // the parts of one title continue the same line stagger
      hs.forEach(function (h) {
        var played = false, delay = offset;
        var split = SplitText.create(h, {
          // whole lines stay readable text, so only real headings carry the title as a label (it is not allowed on a plain div or p)
          aria: /^H[1-6]$/.test(h.tagName) ? 'auto' : 'none',
          type: 'lines', mask: 'lines', autoSplit: true, linesClass: 'ds-split-line', // not 'line': the site has a 1px .line divider
          onSplit: function (instance) {
            show();
            if (played) return; // a re-split on resize keeps the text in place
            played = true;
            return g.from(instance.lines, { yPercent: 125, duration: .8, stagger: .08, ease: 'expo.out', delay: delay });
          }
        });
        offset += split.lines.length * .08;
      });
    });
  });
})();
(function () {
// Home: .section-reviews; Über uns: the same widget in .cont-card-rev, its "all reviews" link a direct child
var sec = document.querySelector('.section-reviews') || document.querySelector('.cont-card-rev');
var link = sec && sec.querySelector('.wrapper-button-review > a, .cont-card-rev > a.button');
if (!link) return;
function place() {
var slot = sec.querySelector('.ti-widget .ti-header-write-btn-container');
if (!slot) return false;
if (link.parentNode !== slot) {
slot.classList.add('ds-rev-actions');
slot.insertBefore(link, slot.firstChild);
var wr = sec.querySelector('.wrapper-button-review'); if (wr) wr.classList.add('ds-moved');
document.dispatchEvent(new CustomEvent('ds-rev-placed'));
}
return true;
}
if (place()) return;
var mo = new MutationObserver(function () { if (place()) mo.disconnect(); });
mo.observe(sec, { childList: true, subtree: true });
})();

// Queued scroll reveal (Osmo "Queued Scroll Reveal"): list items fade and rise in one after another as they
// come in. Groups are found by their existing classes (no Webflow attributes); hero, headings and blocks with
// their own motion are left out. GSAP animation as given; the "once on enter" trigger is a light scroll check
// instead of ScrollTrigger (same start: top of the item at the bottom of the screen), so no extra library loads.
(function () {
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ITEMS = ['.grid-studio:not(:has(.card-serv.shop)) > *', '.grid-serv:not(.ds-rv) > .card-serv-new', '.grid-price > *',
    '.cont-process > .card-process', '.wp-im-gal', '.faq > .qestion', '.list-approach > .item-approach', '.card-top',
    '.w-dyn-item:has(> .card-blog)', '.wp-info-contact > .item-info-contact',
    '.container-crew-hero > *', '.wrapper-card-price > *', '.wrapper-card-promotion > *', '.main-contact > .contact', '.section-contact .wrapper-contact-links', '.ds-bento > *', '.ds-ticket', '.ds-ask > *', '.ds-gift > *'].join(', '); // + Home cards
  (window.dsMotion || Promise.resolve(null)).then(function (g) {
    if (!g) return;
    // only items still below the screen; whatever is visible on load stays as it is
    var items = [].slice.call(document.querySelectorAll(ITEMS)).filter(function (el) {
      var r = el.getBoundingClientRect(); return r.width > 0 && r.top > innerHeight;
    });
    if (!items.length) return;
    var queue = [], isRunning = false;
    // Denys 07.12 (dark photos on Portfolio): an item's own CSS transition (lightbox photos: opacity .5s) restarted on every GSAP
    // frame and held the fade back, so it is off until the reveal is done. In Webflow: no opacity transition on revealed items.
    // all reads first (font size, GSAP's transform cache), then all writes: one layout instead of one per item (PageSpeed 22.12)
    var dist = items.map(function (item) { g.getProperty(item, 'y'); return T('rvY', 4) * parseFloat(getComputedStyle(item).fontSize); }); // Distance (em)
    items.forEach(function (item, i) { item.setAttribute('data-ds-rv', ''); g.set(item, { transition: 'none', autoAlpha: 0, y: dist[i] }); });
    // "Once on enter", like ScrollTrigger's onEnter: an item counts once its top has passed the start line,
    // also when a jump (anchor link, End key, reload mid-page) skips it past the screen in one go
    var pending = items.slice(), raf = 0;
    function check() {
      raf = 0;
      var line = innerHeight * (1 - T('rvOffset', 0) / 100); // Reveal offset (0 = top of the item at the screen bottom)
      pending = pending.filter(function (item) {
        var r = item.getBoundingClientRect();
        if (r.top >= line) return true;
        // jumped past (anchor link, FAQ side menu, End key): shown at once, so the queue does not hold back what is on
        // screen (edit 49: after a jump to "Cover Up" its questions waited behind every skipped one)
        if (r.bottom <= 0) { item.removeAttribute('data-ds-rv'); g.set(item, { autoAlpha: 1, y: '0em', clearProps: 'opacity,visibility,transform,transition' }); return false; }
        queue.push(item);
        if (queue.length > T('rvMax', 12)) reveal(queue.shift()); // Max queue length
        if (!isRunning) { isRunning = true; g.delayedCall(T('rvDelay', .1), revealNext); } // Delay
        return false;
      });
      if (!pending.length) { removeEventListener('scroll', kick); removeEventListener('resize', kick); }
    }
    function kick() { if (!raf) raf = requestAnimationFrame(check); }
    window.dsRevealKick = kick; // Groß / Klein / Liste switch: cards the new layout brings into view fade in from the queue (Denys 12.12)
    addEventListener('scroll', kick, { passive: true }); addEventListener('resize', kick);
    function reveal(item) {
      var d = T('rvDur', 1.2);
      item.removeAttribute('data-ds-rv');
      var fade = item.matches('.wp-im-gal') ? d / 2 : d; // gallery photos on black: half the time, so a quick scroll never shows dark tiles
      g.to(item, { autoAlpha: 1, duration: fade, ease: 'power1.out', clearProps: 'opacity, visibility' });
      g.to(item, { y: '0em', duration: d, ease: 'expo.out', clearProps: 'transform,transition' }); // no spaces: GSAP skips names after one
    }
    function revealNext() {
      var item = queue.shift();
      // items a fast scroll has already carried above the screen are shown at once and cost no stagger step (edit 49)
      while (item && item.getBoundingClientRect().bottom <= 0) { item.removeAttribute('data-ds-rv'); g.set(item, { autoAlpha: 1, y: '0em', clearProps: 'opacity,visibility,transform,transition' }); item = queue.shift(); }
      if (!item) { isRunning = false; return; }
      reveal(item);
      g.delayedCall(T('rvStagger', .075), revealNext); // Stagger
    }
  });
})();

// Shop, "Find your style": the section's own Buy Now (WhatsApp, at the bottom of the grid) is repeated at the
// right of the heading, built like the header button (label + arrow tile). Same link and label as the original,
// which stays where it is.
(function () {
  var src = document.querySelector('.cont-new .wp-but-buy > a[href]');
  var head = src && src.closest('.cont-new').querySelector('.wp-text-sec');
  if (!head || head.querySelector('.ds-buy')) return;
  // QA 43: an exact copy of the bottom button (white label + red arrow tile), not a header-style button.
  var a = src.cloneNode(true);
  a.classList.add('ds-buy'); a.rel = 'noopener';
  head.appendChild(a); head.classList.add('ds-has-buy');
})();

// Shop: the title runs as a marquee (Osmo "CSS marquee": CSS animation, JS sets the speed, duplicates the
// line and pauses it off screen). The real <h1> stays the first item; the copies are aria-hidden.
(function () {
  var h = document.querySelector('.section.hero-shop h1');
  if (!h || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var PX_PER_S = T('mqSpeed', 75);
  var box = document.createElement('div'); box.className = 'ds-mq';
  h.parentNode.insertBefore(box, h);
  function item(node) {
    var it = document.createElement('div'); it.className = 'ds-mq__item';
    var mark = document.createElement('span'); mark.className = 'ds-mq__mark'; mark.setAttribute('aria-hidden', 'true');
    it.appendChild(node); it.appendChild(mark); return it;
  }
  function copy() {
    var c = document.createElement('div'); c.className = h.className + ' ds-mq__copy';
    c.setAttribute('aria-hidden', 'true'); c.setAttribute('data-nosnippet', ''); c.innerHTML = h.innerHTML; return c;
  }
  var lists = [];
  for (var l = 0; l < 2; l++) {
    var list = document.createElement('div'); list.className = 'ds-mq__list';
    if (l) list.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) list.appendChild(item(l === 0 && i === 0 ? h : copy()));
    box.appendChild(list); lists.push(list);
  }
  // Each list must be at least as wide as the screen, or its end shows before the next one arrives (a gap on
  // wide screens): copies are added until it is. The two lists stay identical, so the loop has no seam.
  function fill() {
    var guard = 0;
    while (lists[0].offsetWidth < box.offsetWidth + lists[0].lastChild.offsetWidth && guard++ < 20) {
      lists.forEach(function (x) { x.appendChild(item(copy())); });
    }
  }
  var lastW = 0;
  function speed() {
    fill();
    var w = lists[0].offsetWidth; if (!w) return;
    // only when the length really changed: resetting the duration mid-run makes the line jump
    if (Math.abs(w - lastW) < 1 && !speed.force) return; lastW = w; speed.force = false;
    lists.forEach(function (x) { x.style.animationDuration = (w / PX_PER_S) + 's'; });
  }
  speed(); window.addEventListener('resize', speed);
  document.addEventListener('ds-tune', function () { PX_PER_S = T('mqSpeed', 75); speed.force = true; speed(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(speed);
  new IntersectionObserver(function (es) {
    es.forEach(function (e) { lists.forEach(function (x) { x.style.animationPlayState = e.isIntersecting ? 'running' : 'paused'; }); });
  }).observe(box);
  document.documentElement.classList.add('ds-has-mq');
})();


// Shop hero: the merch set is four product photos placed as in the Figma composition. Scrolling down, each
// piece leaves the set and lands on its own card in "Find your style" (tee, cap, bag, pen), where the card's
// photo takes over; scrolling back up returns them to the set. Decorative (aria-hidden).
(function () {
  var host = document.querySelector('.section.hero-shop .cont-hero-text');
  if (!host) return;
  // the flat set image is asked for only where it is shown (shop.css): it was downloaded, 155 KB, on every visit and then replaced
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { host.classList.add('ds-flat-set'); return; }
  // Phones and tablets (client 12.12: the pieces jerked at a normal touch scroll). The layer was fixed to the screen and moved from
  // JS, which always runs a frame or more behind the native touch scroll. On touch / under 992 px the layer now lies on the page
  // (DOC): between two JS frames the pieces travel with the page itself, JS only adds the flight. Size changes are a scale, not
  // a width (no layout per frame), and each card's object-fit is read once. Desktop (mouse, >= 992 px) is unchanged.
  var DOC = window.matchMedia('(max-width: 991px), (hover: none)').matches;
  // Photos are matched to the cards by the file name after the asset id (the uuid): asset ids differ per site.
  // id, centre x/y and width as share of the 1705 x 1645 frame, angle (deg), image aspect; back to front
  var P = [
    ['6a5fa36a53b86b1305e7d8ee_bfd68d6c-1f2b-4912-9b96-630c90200c89', .7944, .4657, .4164, -80.81, 1536 / 1024],
    ['6a5fa36a3d1d44384e59729a_d7c1e2c0-f488-459a-818c-2e16288462f3', .4823, .5, .7355, -23.03, 1],
    ['6a5fa36984f25c4ed3f221c6_1109a354-9370-44a4-b11e-f61f1e518be1', .6710, .5515, .6581, 0, 1122 / 1402],
    ['6a5fa36a1635bdb3e9f7e65e_a8eae842-6d3f-4139-86c9-fa558a3c0651', .4088, .7551, .3144, 0, 1122 / 1402]
  ];
  var tiles = [].slice.call(document.querySelectorAll('.card-serv.shop .bg-card-studio'));
  function tileFor(id) {
    for (var i = 0; i < tiles.length; i++) { var im = tiles[i].querySelector('img'); if (im && (im.getAttribute('src') || '').indexOf(id.split('_')[1]) > -1) return tiles[i]; }
    return null;
  }
  var set = document.createElement('div'); set.className = 'ds-set'; set.setAttribute('aria-hidden', 'true');
  var fly = document.createElement('div'); fly.className = 'ds-fly'; fly.setAttribute('aria-hidden', 'true');
  var pieces = P.map(function (p, i) {
    var tile = tileFor(p[0]), src = tile && tile.querySelector('img');
    if (!src) return null; // the card is gone: the piece stays out
    var im = document.createElement('img'); im.className = 'ds-fly__p'; im.alt = ''; im.decoding = 'async';
    im.sizes = '(max-width: 767px) 90vw, 45vw'; im.fetchPriority = 'high'; // before the address: or a second size loads first
    if (src.getAttribute('srcset')) im.srcset = src.getAttribute('srcset'); im.src = src.getAttribute('src');
    fly.appendChild(im);
    return { el: im, x: p[1], y: p[2], w: p[3], r: p[4], a: p[5], tile: tile, lag: [0, .04, .08, .12][i], arc: i === 0 };
  }).filter(Boolean);
  if (pieces.length < P.length) { fly.innerHTML = ''; host.classList.add('ds-flat-set'); return; } // the flat set image
  host.appendChild(set); document.body.appendChild(fly); host.classList.add('ds-has-set');
  if (DOC) {
    fly.classList.add('ds-fly--doc');
    var docH = function () { fly.style.height = '0px'; fly.style.height = document.documentElement.scrollHeight + 'px'; };
    docH(); dsJob.load(docH); addEventListener('resize', docH);
    if (window.ResizeObserver) new ResizeObserver(function () { requestAnimationFrame(docH); }).observe(document.body);
  }
  function TN(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  // Entrance: the set opens larger than the Figma frame and the pieces come in one by one (tee, bag, cap, pen).
  // From the first pixel of scroll each piece heads for its card and shrinks to the card's size on the way.
  var ORDER = [3, 0, 1, 2]; // entrance slot per piece (P is back to front: pen, tee, bag, cap)
  pieces.forEach(function (p, i) { p.slot = ORDER[i]; p.el.style.opacity = '0'; });
  // under the first-visit curtain nobody sees the entrance: the set stands there at once, so the page's main picture is painted earlier
  var t0 = 0, introDone = document.documentElement.classList.contains('ds-pre'), OX = .018, OY = -.018;
  function startIntro() { if (!t0) { t0 = performance.now() + 150; kick(); } }
  // ease-out: the pieces start moving with the first scroll and settle softly onto their cards
  function ease(t) { return 1 - Math.pow(1 - t, 2.2); }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  var raf = 0;
  function frame() {
    raf = 0;
    var S = set.getBoundingClientRect(), vh = innerHeight, y = window.scrollY;
    // the set at rest is drawn larger than its frame (phones less, so it stays inside the screen)
    var k = TN('shopZoom', innerWidth < 768 ? 1.2 : 1.43);
    var scx = S.left + S.width / 2, scy = S.top + S.height / 2;
    var now = performance.now(), dur = TN('shopInDur', .4) * 1000, gap = TN('shopInStagger', .23) * 1000, pending = false;
    pieces.forEach(function (p) {
      // OX/OY: the pieces' visible outline (alpha bounds, rotations included) sits a little left and low in the
      // Figma frame; shifting by that centres what you actually see
      var cx0 = scx + (p.x - .5 + OX) * S.width * k, cy0 = scy + (p.y - .5 + OY) * S.height * k, w0 = p.w * S.width * k;
      // entrance: rise in and settle, one piece after another
      var a = introDone ? 1 : t0 ? clamp((now - t0 - p.slot * gap) / dur) : 0;
      if (a < 1) pending = true;
      var ea = 1 - Math.pow(1 - a, 4), lift = (1 - ea) * S.height * .08, grow = .9 + .1 * ea;
      p.el.style.opacity = a >= 1 ? '' : Math.min(1, a * 1.8).toFixed(3);
      var t = 0, lin = 0, cx1 = cx0, cy1 = cy0, w1 = w0;
      if (p.tile) {
        var T = p.tile.getBoundingClientRect();
        cx1 = T.left + T.width / 2; cy1 = T.top + T.height / 2;
        var im = p.tile.querySelector('img'), cs = im && (DOC ? (p.cs || (p.cs = getComputedStyle(im))) : getComputedStyle(im));
        if (cs && cs.objectFit === 'contain') { // as the card shows it: contain inside the image's padding
          var bw = T.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bh = T.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
          w1 = p.a > bw / bh ? bw : bh * p.a;
        } else w1 = p.a > T.width / T.height ? T.height * p.a : T.width; // object-fit: cover
        var end = Math.max(1, cy1 + y - vh * .55); // done when the card's middle is a bit above the screen middle
        lin = clamp((y / end - p.lag) / (1 - p.lag)); t = ease(lin);
      }
      var cx, cy, w, h, r;
      if (p.arc && p.tile) {
        // The pen does not cross the screen: it leaves the set up and to the right, off screen, still upright;
        // then, once its card is coming up, it slides in from beyond the left edge just above the card and
        // lies down onto it, its top tipping over from left to right.
        // On a phone the pen's card sits right under the hero, so the exit gets at least a third of a screen of
        // scroll, and the slide-in only starts once the pen is gone (it used to skip the exit and never show in the set).
        var cyDoc = cy1 + y, aEnd = Math.max(vh * .3, Math.min(end * .5, cyDoc - vh * 1.05));
        var bs = Math.max(aEnd, cyDoc - vh), be = Math.max(bs + vh * .3, cyDoc - vh * .55); // card middle: screen bottom -> 55%
        var ta = clamp(y / aEnd), tb = y <= bs ? 0 : clamp((y - bs) / (be - bs));
        if (tb > 0) {
          var e = 1 - Math.pow(1 - tb, 3); // ease-out: arrives softly
          var bx = -w1 * .55, by = cy1 - T.height * .85;
          cx = bx + (cx1 - bx) * e; cy = by + (cy1 - by) * e; w = w1; r = -55 * (1 - e);
          t = tb;
        } else {
          var ea = ta * ta * ta; // ease-in: picks up speed as it leaves
          var ox = innerWidth + w0 * .4, oy = -w0 * .7;
          cx = cx0 + (ox - cx0) * ea; cy = cy0 + (oy - cy0) * ea; w = w0; r = p.r + 12 * ea;
          t = ta >= 1 ? .5 : ta * .5;
        }
        h = w / p.a;
        p.tile.classList.toggle('ds-await', tb < 1);
        p.el.hidden = tb >= 1 || (ta >= 1 && tb <= 0);
        if (p.el.hidden) return;
      } else {
        var landed = t >= 1;
        if (p.tile) p.tile.classList.toggle('ds-await', !landed);
        p.el.hidden = landed;
        if (landed) return;
        cx = cx0 + (cx1 - cx0) * t; cy = cy0 + (cy1 - cy0) * t; w = w0 + (w1 - w0) * t; h = w / p.a; r = p.r * (1 - t);
      }
      var home = t <= 0;
      if (DOC) {
        // page coordinates; the box keeps one width (the set size) and the size change is a scale about its centre
        if (!p.bw || Math.abs(p.bw - w0) > 1) { p.bw = w0; p.el.style.width = w0.toFixed(1) + 'px'; }
        var bh = p.bw / p.a;
        p.el.style.setProperty('--t', t.toFixed(3));
        p.el.style.transform = 'translate3d(' + (cx - p.bw / 2).toFixed(1) + 'px,' + (cy - bh / 2 + lift + y).toFixed(1) + 'px,0) rotate(' + r.toFixed(2) + 'deg) scale(' + (w / p.bw * grow).toFixed(4) + ')';
        if (home) p.el.style.setProperty('--t', '0');
        return;
      }
      p.el.style.width = w.toFixed(1) + 'px';
      p.el.style.setProperty('--t', t.toFixed(3));
      p.el.style.transform = 'translate3d(' + (cx - w / 2).toFixed(1) + 'px,' + (cy - h / 2 + lift).toFixed(1) + 'px,0) rotate(' + r.toFixed(2) + 'deg)' + (grow < 1 ? ' scale(' + grow.toFixed(4) + ')' : '');
      if (home) p.el.style.setProperty('--t', '0');
    });
    if (t0 && !pending) introDone = true;
    if (t0 && pending) kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  frame();
  // start once the photos are ready (or after a short wait), so they do not pop in half-loaded
  Promise.all(pieces.map(function (p) { return p.el.decode ? p.el.decode().catch(function () {}) : null; })).then(startIntro);
  setTimeout(startIntro, 1500);
  document.addEventListener('ds-tune', kick);
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
  dsJob.load(kick);
})();

// Shop hero: image trail following the cursor (Osmo "Image Trail Following Cursor"), with the shop's other
// products, the ones not in the central set. Desktop pointer only, active while the hero is on screen; the
// photos are the "Find your style" card images, decorative (aria-hidden). GSAP animation as given.
(function () {
  var host = document.querySelector('.section.hero-shop .cont-hero-text');
  if (!host || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var SET = ['bfd68d6c-1f2b-4912-9b96-630c90200c89', 'd7c1e2c0-f488-459a-818c-2e16288462f3', '1109a354-9370-44a4-b11e-f61f1e518be1', 'a8eae842-6d3f-4139-86c9-fa558a3c0651'];
  var srcs = [].slice.call(document.querySelectorAll('.card-serv.shop .bg-card-studio img')).filter(function (im) {
    var s = im.getAttribute('src') || ''; return s && !SET.some(function (u) { return s.indexOf(u) > -1; });
  });
  if (srcs.length < 2) return;
  (window.dsMotion || Promise.resolve(null)).then(function (gsap) {
    if (!gsap) return;
    var wrap = document.createElement('div'); wrap.className = 'ds-trail'; wrap.setAttribute('aria-hidden', 'true');
    var trailImages = srcs.map(function (src) {
      var it = document.createElement('div'); it.className = 'ds-trail__item';
      var im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy';
      im.src = src.getAttribute('src'); if (src.getAttribute('srcset')) { im.srcset = src.getAttribute('srcset'); im.sizes = '16em'; }
      it.appendChild(im); wrap.appendChild(it); return it;
    });
    host.appendChild(wrap);
    var state = { trailInterval: null, globalIndex: 0, last: { x: 0, y: 0 }, trailImageTimestamps: new Map(), isActive: false };

    // like the frames of the central set, no two photos the same size: each appearance gets its own scale,
    // never too close to the one before (16em is the base size in shop.css)
    var lastK = 1;
    function size() {
      var lo = T('trailMin', .45), hi = T('trailMax', 1.5), k;
      for (var i = 0; i < 6; i++) { k = lo + Math.random() * (hi - lo); if (Math.abs(k - lastK) > (hi - lo) * .25) break; }
      lastK = k; return k;
    }
    function activate(trailImage, x, y) {
      if (!trailImage) return;
      var k = size();
      trailImage.style.width = trailImage.style.height = (16 * k).toFixed(2) + 'em';
      var rect = trailImage.getBoundingClientRect();
      Object.assign(trailImage.style, { left: (x - rect.width / 2) + 'px', top: (y - rect.height / 2) + 'px', zIndex: state.globalIndex, display: 'block' });
      state.trailImageTimestamps.set(trailImage, Date.now());
      gsap.fromTo(trailImage, { autoAlpha: 0, scale: 0.8 }, { scale: 1, autoAlpha: 1, duration: 0.2, overwrite: true });
      state.last = { x: x, y: y };
    }
    function fadeOutTrailImage(trailImage) {
      if (!trailImage) return;
      gsap.to(trailImage, { opacity: 0, scale: 0.2, duration: 0.8, ease: 'expo.out', onComplete: function () { gsap.set(trailImage, { autoAlpha: 0 }); } });
    }
    function handleOnMove(e) {
      if (!state.isActive) return;
      var r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (Math.hypot(x - state.last.x, y - state.last.y) > innerWidth / T('trailDist', 15)) { // Move distance
        var n = trailImages.length, len = Math.min(T('trailLen', 8), n - 1); // Trail length
        var lead = trailImages[state.globalIndex % n];
        var tail = state.globalIndex >= len ? trailImages[(state.globalIndex - len) % n] : null;
        activate(lead, x, y);
        fadeOutTrailImage(tail);
        state.globalIndex++;
      }
    }
    function cleanupTrailImages() {
      var now = Date.now();
      state.trailImageTimestamps.forEach(function (t, img) {
        if (now - t > T('trailStop', 350)) { fadeOutTrailImage(img); state.trailImageTimestamps.delete(img); } // Stop duration (ms)
      });
    }
    function startTrail() {
      if (state.isActive || innerWidth < 992) return;
      state.isActive = true;
      host.addEventListener('mousemove', handleOnMove);
      state.trailInterval = setInterval(cleanupTrailImages, 100);
    }
    function stopTrail() {
      if (!state.isActive) return;
      state.isActive = false;
      host.removeEventListener('mousemove', handleOnMove);
      clearInterval(state.trailInterval); state.trailInterval = null;
      trailImages.forEach(fadeOutTrailImage);
      state.trailImageTimestamps.clear();
    }
    // like the ScrollTrigger "top bottom" to "bottom top": listen only while the hero is on screen
    new IntersectionObserver(function (es) { es[0].isIntersecting ? startTrail() : stopTrail(); }).observe(host);
    addEventListener('resize', function () { if (innerWidth < 992) stopTrail(); else if (host.getBoundingClientRect().bottom > 0) startTrail(); });
  });
})();

// Tattoo-Stile hero: the style photos from the grid below sit on a slowly turning globe on the right
// (Osmo Globe Gallery, adapted: built from the cards' own images, no new markup in Webflow). Scrolling speeds it
// up and it eases back to idle. Decorative (aria-hidden). Paused off screen; still with reduced motion.
(function () {
  var host = document.querySelector('.section.hero-styles');
  if (!host) return;
  var src = [].slice.call(document.querySelectorAll('.grid-studio .card-serv img')).filter(function (im) {
    return !/\.svg(\?|$)/i.test(im.getAttribute('src') || '');
  });
  if (src.length < 6) return;
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  if (T('stileFx', 2) !== 1) return; // variant 1; the flip wall below is the default

  var root = document.createElement('div'); root.className = 'ds-globe'; root.setAttribute('aria-hidden', 'true');
  var list = document.createElement('div'); list.className = 'ds-globe__list'; root.appendChild(list);
  var items = src.map(function (im, i) {
    var it = document.createElement('div'); it.className = 'ds-globe__item';
    var f = document.createElement('img'); f.alt = ''; f.decoding = 'async'; f.draggable = false; f.loading = i < 8 ? 'eager' : 'lazy';
    f.src = im.getAttribute('src'); if (im.getAttribute('srcset')) { f.srcset = im.getAttribute('srcset'); f.sizes = '12vw'; }
    it.appendChild(f); list.appendChild(it); return it;
  });
  host.insertBefore(root, host.firstChild);

  var rows = 7, columns = 18;
  var latitude = 58, staggerRows = true, taper = true;
  var direction = 'left';
  var scrollBoost = 0.05, maxBoost = 80, boostIn = 4, boostOut = 1.2;
  var edgeOpacity = 0.2, fadeZone = 0.35;
  var toRadians = Math.PI / 180;
  var band = latitude * toRadians;
  var rowStep = (2 * band) / rows;
  var columnStep = (2 * Math.PI) / columns;
  var rowLatitudes = Array.from({ length: rows }, function (_, row) { return band - rowStep * (row + 0.5); });
  var spinDirection = direction === 'right' ? 1 : -1;
  var cards = [], radius = 0, halfHeight = 0, spin = 0, boost = 0, scrollDistance = 0, lastScroll = window.scrollY;
  var inView = true, motionAllowed = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tilt, tiltAngle, sinTilt, cosTilt, cameraDistance, idleSpeed, backOpacity;
  function readTune() {
    tilt = T('globeTilt', 0); cameraDistance = T('globeCam', 4); idleSpeed = T('globeSpeed', 8); backOpacity = T('globeBack', 0.1);
    tiltAngle = tilt * toRadians; sinTilt = Math.sin(-tiltAngle); cosTilt = Math.cos(-tiltAngle);
  }
  readTune();

  function distribute() {
    var seed = 2024;
    var random = function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    var shuffled = function () {
      var deck = items.map(function (_, i) { return i; });
      for (var index = deck.length - 1; index > 0; index--) {
        var swap = Math.floor(random() * (index + 1)); var t = deck[index]; deck[index] = deck[swap]; deck[swap] = t;
      }
      return deck;
    };
    var order = [], deck = [];
    for (var slot = 0; slot < rows * columns; slot++) {
      var row = Math.floor(slot / columns), column = slot % columns, neighbours = new Set();
      if (column > 0) neighbours.add(order[slot - 1]);
      if (column === columns - 1) neighbours.add(order[slot - column]);
      if (row > 0) [-1, 0, 1].forEach(function (shift) { neighbours.add(order[(row - 1) * columns + ((column + shift + columns) % columns)]); });
      var pick = deck.findIndex(function (i) { return !neighbours.has(i); });
      if (pick < 0) { deck.push.apply(deck, shuffled()); pick = deck.findIndex(function (i) { return !neighbours.has(i); }); }
      order.push(deck.splice(Math.max(pick, 0), 1)[0]);
    }
    return order;
  }
  function facing(normalZ) {
    return (cameraDistance * normalZ - 1) / Math.sqrt(1 + cameraDistance * cameraDistance - 2 * cameraDistance * normalZ);
  }
  function ease(value) {
    var p = Math.min(Math.max(value / Math.max(fadeZone, 0.001), 0), 1);
    return p * p * (3 - 2 * p);
  }
  function peaks() {
    cards.forEach(function (c) {
      c.frontPeak = Math.max(facing(Math.cos(c.lat - tiltAngle)), 0.001);
      c.backPeak = Math.max(-facing(-Math.cos(c.lat + tiltAngle)), 0.001);
    });
  }
  function build() {
    var placed = new Set();
    cards = distribute().map(function (index, slot) {
      var item = items[index], element = item;
      if (placed.has(item)) { element = item.cloneNode(true); list.appendChild(element); }
      placed.add(item);
      var row = Math.floor(slot / columns), column = slot % columns, lat = rowLatitudes[row];
      return { element: element, row: row, lat: lat,
        longitude: columnStep * (column + (staggerRows && row % 2 ? 0.5 : 0)),
        sinLatitude: Math.sin(lat), cosLatitude: Math.cos(lat) };
    });
    items.forEach(function (item) { if (!placed.has(item)) item.style.display = 'none'; });
    peaks();
  }
  function layout() {
    var ls = getComputedStyle(list);
    var columnGap = parseFloat(ls.columnGap) || 0, rowGap = parseFloat(ls.rowGap) || 0;
    radius = list.offsetWidth / 2;
    halfHeight = Math.max(radius * Math.tan(rowStep / 2) - rowGap / 2, 0);
    var rowHalfWidths = rowLatitudes.map(function (rl) {
      var wl = taper ? rl : rowLatitudes[0];
      return Math.max(radius * Math.cos(wl) * Math.tan(columnStep / 2) - columnGap / 2, 0);
    });
    list.style.perspective = (radius * cameraDistance) + 'px';
    cards.forEach(function (card) {
      card.halfWidth = rowHalfWidths[card.row];
      card.element.style.width = (card.halfWidth * 2) + 'px';
      card.element.style.height = (halfHeight * 2) + 'px';
    });
  }
  function render() {
    cards.forEach(function (card) {
      var element = card.element, sinLatitude = card.sinLatitude, cosLatitude = card.cosLatitude;
      var theta = card.longitude + spin, sinTheta = Math.sin(theta), cosTheta = Math.cos(theta);
      var normalX = sinTheta * cosLatitude;
      var normalY = -cosTilt * sinLatitude - sinTilt * cosTheta * cosLatitude;
      var normalZ = cosTilt * cosTheta * cosLatitude - sinTilt * sinLatitude;
      var cf = facing(normalZ);
      var opacity = cf < 0
        ? edgeOpacity + (backOpacity - edgeOpacity) * ease(-cf / card.backPeak)
        : edgeOpacity + (1 - edgeOpacity) * ease(cf / card.frontPeak);
      var visibility = opacity > 0 ? 'visible' : 'hidden';
      var zIndex = Math.round((normalZ + 1) * 1000);
      if (card.visibility !== visibility) { element.style.visibility = visibility; card.visibility = visibility; }
      if (opacity <= 0) return;
      if (card.zIndex !== zIndex) { element.style.zIndex = zIndex; card.zIndex = zIndex; }
      element.style.opacity = opacity;
      element.style.transform = 'matrix3d(' + cosTheta + ',' + (sinTilt * sinTheta) + ',' + (-cosTilt * sinTheta) + ',0,' +
        (sinTheta * sinLatitude) + ',' + (cosTilt * cosLatitude - sinTilt * cosTheta * sinLatitude) + ',' + (sinTilt * cosLatitude + cosTilt * cosTheta * sinLatitude) + ',0,' +
        normalX + ',' + normalY + ',' + normalZ + ',0,' +
        (radius * normalX - card.halfWidth) + ',' + (radius * normalY - halfHeight) + ',' + (radius * normalZ) + ',1)';
    });
  }

  build();
  layout(); render();
  root.setAttribute('data-status', 'active');
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('is-in'); }); });

  window.addEventListener('scroll', function () {
    var y = window.scrollY; scrollDistance += Math.abs(y - lastScroll); lastScroll = y;
  }, { passive: true });
  // Desktop: the globe fits the hero's own height (below the nav), so it never spills out of the section
  function fit() {
    if (innerWidth < 992) { root.style.removeProperty('--globe'); return; }
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    root.style.setProperty('--globe', Math.max(Math.min(innerWidth * .46, host.clientHeight - 7 * rem, 50 * rem), 280) + 'px');
  }
  fit();
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () { layout(); render(); }).observe(list);
    new ResizeObserver(fit).observe(host);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { inView = e[0].isIntersecting; }).observe(root);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function (e) { motionAllowed = !e.matches; });
  document.addEventListener('ds-tune', function () { readTune(); peaks(); layout(); render(); });

  var last = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    var seconds = last ? Math.min(now - last, 100) / 1000 : 0; last = now;
    var scrollSpeed = seconds ? scrollDistance / seconds : 0; scrollDistance = 0;
    if (!motionAllowed || !inView || !seconds) return;
    var target = Math.min(scrollSpeed * scrollBoost, maxBoost);
    var rate = target > boost ? boostIn : boostOut;
    boost += (target - boost) * (1 - Math.exp(-rate * seconds));
    spin += spinDirection * (idleSpeed + boost) * seconds * toRadians;
    render();
  }
  requestAnimationFrame(tick);
})();

// Tattoo-Stile hero, variant 2 (default): a 3×3 wall of the style photos. Each tile turns over on its vertical
// axis at its own moment and comes back with another photo from the grid below. Decorative (aria-hidden).
// Paused off screen; with reduced motion the wall stays still. Panel: stileFx 1 = globe, 2 = this wall.
(function () {
  return; // (2026-11-19) replaced by the style index below (user chose variant A)
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  if (T('stileFx', 2) !== 2) return;
  var host = document.querySelector('.section.hero-styles');
  if (!host) return;
  var src = [].slice.call(document.querySelectorAll('.grid-studio .card-serv img')).filter(function (im) {
    return !/\.svg(\?|$)/i.test(im.getAttribute('src') || '');
  }).map(function (im) { return { src: im.getAttribute('src'), srcset: im.getAttribute('srcset') }; });
  if (src.length < 10) return;
  var N = innerWidth >= 992 ? 12 : 9, next = 0; // desktop: 3 × 4 fills the hero's height, phones: 3 × 3
  function take() { var s = src[next % src.length]; next++; return s; }
  function face(cls) {
    var f = document.createElement('div'); f.className = 'ds-flip__face ' + cls;
    var im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.draggable = false;
    f.appendChild(im); return f;
  }
  function put(f, s) { var im = f.firstChild; if (s.srcset) { im.srcset = s.srcset; im.sizes = '16vw'; } im.src = s.src; }

  var root = document.createElement('div'); root.className = 'ds-flip' + (N === 12 ? ' is-4' : ''); root.setAttribute('aria-hidden', 'true');
  var tiles = [];
  for (var i = 0; i < N; i++) {
    var cell = document.createElement('div'); cell.className = 'ds-flip__cell';
    var card = document.createElement('div'); card.className = 'ds-flip__card';
    var a = face('is-front'), b = face('is-back');
    put(a, take()); put(b, take()); // both sides carry a photo from the start (a turn never shows an empty back)
    card.appendChild(a); card.appendChild(b); cell.appendChild(card); root.appendChild(cell);
    tiles.push({ card: card, faces: [a, b], up: 0, turn: 0, at: 0 });
  }
  host.insertBefore(root, host.firstChild);

  // Desktop: the wall fits the hero's own height (below the nav)
  function fit() {
    if (innerWidth < 992) { root.style.removeProperty('--flip'); return; }
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    // the wall is ~780px tall on desktop (3:4, so 585px wide), less on short screens
    var hgt = Math.min(780, host.clientHeight - 6.5 * rem, innerWidth * .42 / .75);
    root.style.setProperty('--flip', Math.max(hgt * .75, 260) + 'px');
  }
  fit();
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(host);
  // entrance: once the page shows (after the preloader / shutter), the tiles rise and turn in, in a diagonal wave
  tiles.forEach(function (t, i) { t.card.parentNode.style.setProperty('--d', (((i % 3) + Math.floor(i / 3)) * .12) + 's'); });
  var covered = document.documentElement.classList.contains('ds-pre') || document.documentElement.classList.contains('ds-shutter-in');
  var started = false;
  function enter() {
    if (started) return; started = true;
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('is-in'); }); });
    requestAnimationFrame(tick);
  }
  if (covered) { document.addEventListener('ds-page-in', enter, { once: true }); setTimeout(enter, 8000); } else enter();

  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var inView = true, now = 0;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { inView = e[0].isIntersecting; }).observe(root);
  function gap() { return (T('flipPause', 2.4) * (0.5 + Math.random())) * 1000; }
  // first turns roll across the wall in a diagonal wave, after that each tile keeps its own rhythm
  tiles.forEach(function (t, i) { t.at = 1800 + ((i % 3) + Math.floor(i / 3)) * 240; }); // right as each tile has settled from the entrance
  // Each card turns by a small spring/inertia model (no CSS transition), so the cursor can throw it:
  // the faster the cursor crosses a card, the more turns it spins before it settles on a face.
  // Every time a face turns away it takes the next photo, so a fast spin shuffles through the styles.
  tiles.forEach(function (t) { t.ang = 0; t.vel = 0; t.target = 0; t.free = false; t.k = 14; t.vis = 0; t.card.style.transition = 'none'; });
  function flip(t) { t.target = Math.round(t.ang / 180) * 180 + 180; t.free = false; t.k = 14 * 1.3 / T('flipDur', 1.3); }
  function step(t, dt) {
    if (t.free) {
      t.vel *= Math.exp(-2.2 * dt); t.ang += t.vel * dt;
      if (Math.abs(t.vel) < 260) { // slowed down: land on the next face in the direction it turns
        t.target = (t.vel >= 0 ? Math.ceil(t.ang / 180 + .15) : Math.floor(t.ang / 180 - .15)) * 180; t.free = false; t.k = 40;
      }
    } else {
      var k = t.k, c = 2 * Math.sqrt(k) * .92;
      t.vel += (k * (t.target - t.ang) - c * t.vel) * dt; t.ang += t.vel * dt;
      if (Math.abs(t.target - t.ang) < .05 && Math.abs(t.vel) < .5) { t.ang = t.target; t.vel = 0; }
    }
    var vis = Math.floor((((t.ang + 90) % 360) + 360) % 360 / 180); // 0 front, 1 back
    if (vis !== t.vis) { t.vis = vis; put(t.faces[1 - vis], take()); } // the side now facing away gets the next photo
    t.card.style.transform = 'rotateY(' + t.ang.toFixed(2) + 'deg)';
  }
  // cursor: a crossing hands its sideways speed to the card under it (fine pointers only)
  var px = 0, pt = 0, over = -1;
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', function (e) {
    var ts = e.timeStamp, dx = e.clientX - px, dtm = ts - pt; px = e.clientX; pt = ts;
    if (!started || !inView || reduce.matches || !dtm || dtm > 120) { over = -1; return; }
    var hit = -1;
    for (var i = 0; i < tiles.length; i++) {
      var r = tiles[i].card.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { hit = i; break; }
    }
    var vx = dx / dtm; // px per ms
    if (hit < 0 || Math.abs(vx) < .08) { over = hit; return; }
    var t = tiles[hit], imp = vx * T('flipSpin', 90); // deg/s per px/ms
    imp = Math.max(-3200, Math.min(3200, imp));
    if (hit !== over || Math.sign(imp) !== Math.sign(t.vel) || Math.abs(imp) > Math.abs(t.vel)) {
      t.vel = Math.sign(imp) === Math.sign(t.vel) ? Math.max(Math.abs(t.vel), Math.abs(imp)) * Math.sign(imp) : t.vel * .3 + imp;
      if (Math.abs(t.vel) < 300) t.vel = 300 * Math.sign(imp); // even a slow pass turns it over once
      t.free = true;
    }
    t.at = now + 1500 + gap(); // the wall's own rhythm leaves a touched card alone for a while
    over = hit;
  }, { passive: true });
  var last = 0;
  function tick(ts) {
    requestAnimationFrame(tick);
    var dt = last ? Math.min(ts - last, 100) : 0; last = ts;
    if (!inView || reduce.matches || document.hidden) return;
    now += dt;
    tiles.forEach(function (t) {
      if (now >= t.at && !t.free && Math.abs(t.target - t.ang) < 1) { flip(t); t.at = now + T('flipDur', 1.3) * 1000 + gap(); }
      step(t, dt / 1000);
    });
  }
})();

// Home shop block: "Branded Merch by Blitz" runs left behind the shop's products drifting right.
// Decorative (aria-hidden). The product photos are the shop's CMS images; locally they come from the mirror.
(function () {
  var host = document.querySelector('.cont-new.shop');
  if (!host) return;
  // Locally the photos come from the mirror; on Webflow from this layer's own host (jsDelivr, dist/img/<uuid>.webp),
  // so the strip does not depend on one site's asset ids.
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  var own = document.querySelector('script[src*="/blitz-ds@"][src$="/blitz-ds.js"]');
  var hostImg = 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/img/';
  if (!local && !hostImg) return;
  // Four pieces only: Blitz tee, cap, bag, pen
  var IDS = ['6a5fa36a3d1d44384e59729a_d7c1e2c0-f488-459a-818c-2e16288462f3', 
    '6a5fa36a1635bdb3e9f7e65e_a8eae842-6d3f-4139-86c9-fa558a3c0651', '6a5fa36984f25c4ed3f221c6_1109a354-9370-44a4-b11e-f61f1e518be1',
    '6a5fa36a53b86b1305e7d8ee_bfd68d6c-1f2b-4912-9b96-630c90200c89'];
  var RATIO = { d7c1e2c0: '1 / 1', a8eae842: '1122 / 1402', '1109a354': '1122 / 1402', bfd68d6c: '1536 / 1024' };
  var imgDir = 'https://cdn.prod.website-files.com/67ab1cdc35957b3f4f5c5836/';
  var stage = document.createElement('div'); stage.className = 'ds-hm'; stage.setAttribute('aria-hidden', 'true'); stage.setAttribute('data-nosnippet', '');
  var lists = [];
  function row(cls, fill) {
    var r = document.createElement('div'); r.className = 'ds-hm__row ' + cls;
    for (var l = 0; l < 3; l++) { var list = document.createElement('div'); list.className = 'ds-hm__list'; fill(list); r.appendChild(list); lists.push(list); }
    stage.appendChild(r);
  }
  row('ds-hm__text', function (list) {
    for (var i = 0; i < 3; i++) {
      var w = document.createElement('div'); w.className = 'ds-hm__word';
      w.innerHTML = '<span>Branded Merch <em>by Blitz</em></span><i></i>'; list.appendChild(w);
    }
  });
  row('ds-hm__goods', function (list) {
    IDS.forEach(function (id) {
      var it = document.createElement('div'); it.className = 'ds-hm__item' + (id.indexOf('bfd68d6c-1f2b-4912-9b96-630c90200c89') > -1 ? ' is-small' : ''); // the pen
      var im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      if (local) { im.src = imgDir + id + '-p-500.webp'; im.srcset = imgDir + id + '-p-500.webp 500w, ' + imgDir + id + '-p-800.webp 800w'; }
      else im.src = hostImg + id.split('_')[1] + '.webp';
      im.sizes = '(max-width: 767px) 55vw, 24vw';
      im.style.aspectRatio = RATIO[id.split('_')[1].slice(0, 8)]; // full width before the photo loads, so nothing shifts when it does (Denys 2026-12-07)
      it.appendChild(im); list.appendChild(it);
    });
  });
  host.appendChild(stage);
  // Phones and tablets (Denys 22.12: on a fast swipe the products jerked). There each scrolled pixel used to move the row .8 px
  // from JS, so one late frame was a jump. Now the slow drift and the wave are CSS animations (home.css, .ds-hm--touch: the browser
  // runs them, also while JS is busy) and JS only adds a push with inertia on top: the harder the swipe, the faster the row; it picks
  // up speed quickly, never above a top speed, and runs out slowly after the finger. It works with speed, not position, so a late
  // frame can only pause the push, never make it jump. No layout reads per frame, and no JS at all once the push has run out.
  if (window.matchMedia('(max-width: 991px), (hover: none)').matches) { inertia(); return; }
  function inertia() {
    function K(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
    var text = stage.children[0], goods = stage.children[1], wT = 0, wG = 0, xT = 0, xG = 0;
    for (var n = 0; n < 2; n++) text.appendChild(text.firstChild.cloneNode(true)); // five lines of text cover any touch screen; before the animations start, so all run in step
    stage.classList.add('ds-hm--touch');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // stands still
    function mod(v, m) { return ((v % m) + m) % m; }
    function draw() { // the lists are identical, so a whole list width more or less looks the same
      if (wG) goods.style.transform = 'translate3d(' + (mod(xG, wG) - 2 * wG).toFixed(2) + 'px,-50%,0)';
      if (wT) text.style.transform = 'translate3d(' + (-mod(xT, wT)).toFixed(2) + 'px,-50%,0)';
    }
    function size() {
      wT = text.firstChild.getBoundingClientRect().width; wG = goods.firstChild.getBoundingClientRect().width;
      draw();
    }
    size(); addEventListener('resize', size);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
    // The drift follows the last scroll direction (Denys 23.12: on a slow scroll up the products almost stood still, the drift to
    // the right ate the small push to the left). The CSS animations are played backwards; 200 rounds in, so they never reach their start.
    var DRIFT = { goods: 30, text: 36 }, dir = 1; // px per second, about what home.css gives
    var runs = [].slice.call(stage.querySelectorAll('.ds-hm__list')).map(function (l) { return l.getAnimations && l.getAnimations()[0]; }).filter(Boolean);
    runs.forEach(function (a) { var d = a.effect.getComputedTiming().duration; a.currentTime = (a.currentTime || 0) + d * 200; });
    function turn(to) {
      if (!runs.length) return; // no Web Animations: the drift keeps its way
      pushG += 2 * DRIFT.goods * dir; pushT += 2 * DRIFT.text * dir; // same speed before and after the turn: no jerk
      dir = to; runs.forEach(function (a) { a.updatePlaybackRate(dir); });
    }
    var pushG = 0, pushT = 0, lastY = 0, back = 0, last = 0, raf = 0, on = false; // push: px per second, + = the way the row drifts at first
    function ease(push, want, f) {
      var faster = want * push >= 0 && Math.abs(want) > Math.abs(push);
      var tau = faster ? K('hmAttack', .1) : want * push < 0 ? K('hmTurn', .2) : K('hmRelease', .9); // seconds
      return push + (want - push) * (1 - Math.exp(-f / tau));
    }
    function step(t) {
      var y = Math.max(0, window.scrollY), dt = Math.max(.001, (t - last) / 1000), dy = y - lastY; last = t; lastY = y;
      // 8 px the other way turn the drift (a trembling finger does not)
      if (dy * dir < 0) { back += Math.abs(dy); if (back > 8) { back = 0; turn(-dir); } } else if (dy) back = 0;
      // the swipe's speed; a late frame gives its average, not a spike. A slow scroll carries the row almost 1:1, a hard one less and less
      var v = dy / dt * K('hmGain', 1), want = v / (1 + Math.abs(v) / K('hmMax', 1100));
      var f = Math.min(dt, .034); // a late frame counts as two at most
      pushG = ease(pushG, want, f); pushT = ease(pushT, want * K('hmTitle', .5), f);
      xG += pushG * f; xT += pushT * f;
      draw();
      raf = on && (Math.abs(pushG) > 2 || Math.abs(pushT) > 2 || dy) ? requestAnimationFrame(step) : 0;
      if (!raf) pushG = pushT = 0;
    }
    function wake() { if (on && !raf) { last = performance.now(); lastY = Math.max(0, window.scrollY); raf = requestAnimationFrame(step); } }
    addEventListener('scroll', wake, { passive: true });
    new IntersectionObserver(function (es) {
      on = es[es.length - 1].isIntersecting; stage.classList.toggle('is-on', on); wake();
    }, { rootMargin: '25% 0px' }).observe(stage);
    preload();
  }
  // Motion (after Osmo "Marquee with Scroll Direction"): each row drifts on its own, scrolling through the
  // block carries the products across their whole range (the title half as far), and scrolling up turns the
  // drift around. Title runs left, products right.
  var rows = [
    { el: stage.children[0], sign: -1, drift: 40, travel: .5, x: 0, w: 0 },
    { el: stage.children[1], sign: 1, drift: 30, travel: 1, x: 0, w: 0 }
  ];
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  function tune() {
    rows[0].drift = T('hmTitleDrift', 40); rows[0].travel = T('hmTitleTravel', .5);
    rows[1].drift = T('hmGoodsDrift', 30); rows[1].travel = T('hmGoodsTravel', 1);
    WAVE_Y = T('hmWaveY', .25); PER_WAVE = T('hmPerWave', 10); WAVE_TRAVEL = T('hmWaveTravel', .25);
  }
  // Wave (after Osmo "Wavy Marquee"): each product rides a sine by its place on screen; the wave rolls a
  // quarter as fast as the row travels.
  var WAVE_Y = .25, PER_WAVE = 10, WAVE_TRAVEL = .25, waveLen = 1, goods = [];
  function measure() {
    rows.forEach(function (r) { r.w = r.el.firstChild.getBoundingClientRect().width; });
    goods = [].map.call(rows[1].el.querySelectorAll('.ds-hm__item'), function (it, i) { // x = place inside its own list
      return { el: it, list: Math.floor(i / IDS.length), x: it.getBoundingClientRect().left - it.parentNode.getBoundingClientRect().left, w: it.offsetWidth, h: it.offsetHeight };
    });
    var first = goods.slice(0, IDS.length), avg = first.reduce(function (a, g) { return a + g.w; }, 0) / Math.max(1, first.length);
    waveLen = Math.max(stage.offsetWidth, avg * PER_WAVE) * (innerWidth < 768 ? .75 : 1);
  }
  tune(); measure(); window.addEventListener('resize', measure);
  document.addEventListener('ds-tune', function () { tune(); measure(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  stage.querySelectorAll('img').forEach(function (im) { im.addEventListener('load', measure); });
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dir = 1, lastY = window.scrollY, last = 0, on = false, raf = 0;
  function progress() {
    var r = stage.getBoundingClientRect(), vh = window.innerHeight;
    return Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
  }
  function frame(t) {
    var dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
    var y = window.scrollY; if (y !== lastY) { dir = y > lastY ? 1 : -1; lastY = y; }
    var p = progress();
    rows.forEach(function (r) {
      if (!r.w) return;
      if (!reduce) r.x += r.sign * dir * r.drift * dt;
      var x = r.x + r.sign * p * r.w * r.travel;
      var total = x;
      // Each of the three lists runs from -w to 2w and only then goes back to the start, off screen. (All three used to snap
      // back together, so a product in view was swapped for its copy, which sat elsewhere on the wave: the jump.)
      var at = [].map.call(r.el.children, function (c, i) {
        var a = (((x + (i + 1) * r.w) % (3 * r.w)) + 3 * r.w) % (3 * r.w) - r.w;
        c.style.transform = 'translate3d(' + (a - i * r.w).toFixed(2) + 'px,0,0)';
        return a;
      });
      if (r === rows[1] && !reduce) {
        var roll = total / waveLen * Math.PI * 2 * WAVE_TRAVEL, vw = stage.offsetWidth;
        goods.forEach(function (g) {
          var gx = g.x + at[g.list];
          if (gx + g.w < -80 || gx > vw + 80) return; // 80: its shadow
          var y = Math.sin(gx / waveLen * Math.PI * 2 + roll) * g.h * WAVE_Y;
          g.el.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
        });
      }
    });
    raf = on ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(function (es) {
    on = es[0].isIntersecting;
    if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }, { rootMargin: '25% 0px' }).observe(stage); // starts before it shows, so every product comes in already on its wave
  raf = requestAnimationFrame(frame);
  preload();
  // all the photos, also the copies waiting beside the screen, load one screen ahead: none pops in while it drifts
  function preload() {
    var near = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      near.disconnect(); stage.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; });
    }, { rootMargin: '100% 0px' });
    near.observe(stage);
  }
})();

// Gift voucher photo: scroll progress for the "grow on scroll" effect (service.css draws it from --p).
// 0 when the block's top enters the lower part of the screen, 1 when its middle reaches the screen's middle;
// the value eases toward the scroll position each frame, like a short scrub.
(function () {
  var box = document.querySelector('.cont-new.centr > .wp-im-gift');
  if (!box || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var host = box.parentNode, cur = -1, target = 0, raf = 0;
  function measure() {
    var r = host.getBoundingClientRect(), vh = innerHeight;
    var start = vh * .9, end = vh * .5 - r.height / 2; // top position at p = 0 and at p = 1
    target = Math.max(0, Math.min(1, (start - r.top) / (start - end)));
  }
  function frame() {
    raf = 0;
    cur = cur < 0 ? target : cur + (target - cur) * .18;
    if (Math.abs(target - cur) < .001) cur = target;
    box.style.setProperty('--p', cur.toFixed(4));
    if (cur !== target) raf = requestAnimationFrame(frame);
  }
  function update() { measure(); if (!raf) raf = requestAnimationFrame(frame); }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

// Gift voucher + Club card: start offset of the crisp hero mark (::after). The zoom shift --pat-zoom-x/y is a %
// of the pattern layer (140% of the card), which a transform on ::after cannot express, so it is set here in px.
(function () {
  var cards = document.querySelectorAll('.cont-new.cards > .cont-text-card');
  if (!cards.length) return;
  function set() {
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], cs = getComputedStyle(c);
      var x = parseFloat(cs.getPropertyValue('--pat-zoom-x')) || 0, y = parseFloat(cs.getPropertyValue('--pat-zoom-y')) || 0;
      c.style.setProperty('--pat-dx', (-x / 100 * 1.4 * c.offsetWidth).toFixed(1) + 'px');
      c.style.setProperty('--pat-dy', (-y / 100 * 1.4 * c.offsetHeight).toFixed(1) + 'px');
    }
  }
  set();
  if (window.ResizeObserver) { var ro = new ResizeObserver(set); for (var j = 0; j < cards.length; j++) ro.observe(cards[j]); }
  else window.addEventListener('resize', set);
  document.addEventListener('ds-paper-update', set);
})();

// Gift voucher + Club card (and the offer cards): paper texture. One static WebGL draw per card (speed 0, no animation loop),
// settings read from the card's --paper-* CSS variables. Re-reads them on a 'ds-paper-update' event (local panel).
(function () {
  // + the "Angebote & Aktionen" cards (paper only, no pattern; user, 2026-11-13)
  // (price cards dropped again 2026-11-19: the user wants the photos without paper)
  var cards = document.querySelectorAll('.cont-new.cards > .cont-text-card'); // offers + price cards: no paper (user, 2026-11-19)
  if (!cards.length) return;
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  var url = local ? '/_ds/paper-shaders.js' : 'https://cdn.jsdelivr.net/npm/@paper-design/shaders@0.0.82/+esm';
  var NUM = ['angle', 'seed', 'scale', 'roughness', 'roughness-size', 'roughness-rows', 'fiber', 'fiber-size', 'folds',
    'fold-size-x', 'fold-size-y', 'fold-offset-x', 'fold-offset-y', 'wrinkles', 'wrinkle-size', 'crumples', 'crumple-count', 'drops'];
  function camel(s) { return s.replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); }); }
  import(url).then(function (P) {
    var noise = P.getShaderNoiseTexture();
    return (noise.decode ? noise.decode() : Promise.resolve()).then(function () { return [P, noise]; });
  }).then(function (r) {
    var P = r[0], noise = r[1], mounts = [];
    function uniforms(card) {
      var cs = getComputedStyle(card), v = function (n) { return cs.getPropertyValue('--paper-' + n).trim(); };
      var u = {
        u_isImage: false, u_imageAspectRatio: card.offsetWidth / Math.max(1, card.offsetHeight), u_blending: 0, u_distortion: 0, u_clip: false,
        u_colorBack: P.getShaderColorFromString(v('color-back') || '#00000000'),
        u_colorPaper: P.getShaderColorFromString(v('color-paper') || '#ffffff'),
        u_colorShadow: P.getShaderColorFromString(v('color-shadow') || '#b3b3b3'),
        u_noiseTexture: noise,
        u_fit: P.ShaderFitOptions.cover, u_rotation: 0, u_offsetX: 0, u_offsetY: 0, u_originX: .5, u_originY: .5,
        u_worldWidth: 0, u_worldHeight: 0
      };
      NUM.forEach(function (n) { u['u_' + camel(n)] = parseFloat(v(n)) || 0; });
      return { on: v('on') !== '0', u: u };
    }
    cards.forEach(function (card, i) {
      var box = document.createElement('div');
      box.className = 'ds-paper';
      box.setAttribute('aria-hidden', 'true');
      card.insertBefore(box, card.firstChild);
      var c = uniforms(card);
      box.hidden = !c.on;
      try { mounts[i] = new P.ShaderMount(box, P.paperTextureFragmentShader, c.u, undefined, 0, 0); }
      catch (e) { box.remove(); }
    });
    document.addEventListener('ds-paper-update', function () {
      cards.forEach(function (card, i) {
        if (!mounts[i]) return;
        var c = uniforms(card);
        mounts[i].parentElement.hidden = !c.on;
        mounts[i].setUniforms(c.u);
      });
    });
  }).catch(function () {});
})();

// Link hover: masked letter roll (after Osmo "Masked Text Reveal", GSAP SplitText). On hover the letters slide up
// out of their mask one after another and the same letters come up from below. The second copy is each letter's own
// text-shadow, so the text is not doubled in the page (SEO, screen readers); SplitText keeps an aria-label.
// Desktop pointer only; with reduced motion nothing is split.
(function () {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SEL = '.link-nav, .link-lang, .link-contact, footer a, .footer a, a.button, a.button-case';
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([window.dsMotion || Promise.resolve(null), fonts]).then(function (res) {
    if (!res[0] || !window.SplitText) return;
    res[0].registerPlugin(SplitText);
    // Batched (2026-11-19): splitting each link and reading its styles in turn forced a layout per link (2 s of
    // blocked main thread on the home page). Now: all splits first (writes), then one pass of reads, then the
    // writes; and only when the browser is idle, so it never holds up the first seconds of the page.
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 200); };
    function roll(list) {
      var seen = new Set(), spans = [];
      [].slice.call(list).forEach(function (a) {
        if (seen.has(a) || a.closest('.ds-roll, [data-split], .w-richtext, .ds-mq, .ds-hm')) return;
        seen.add(a);
        var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null), n, texts = [];
        while ((n = w.nextNode())) if (n.data.trim() && !n.parentNode.closest('svg, script, style, .ds-slash')) texts.push(n);
        if (!texts.length || a.textContent.trim().length > 48) return; // long text links (addresses, cards) keep their own look
        texts.forEach(function (t) {
          var span = document.createElement('span'); span.className = 'ds-roll';
          t.parentNode.insertBefore(span, t); span.appendChild(t);
          spans.push(span);
        });
        a.classList.add('ds-roll-link');
      });
      spans.forEach(function (span) {
        // a bare "/" between DE and EN is decoration: hidden from screen readers, not labelled
        SplitText.create(span, { type: 'words, chars', wordsClass: 'ds-roll__w', charsClass: 'ds-roll__c', aria: /[\p{L}\p{N}]/u.test(span.textContent) ? 'auto' : 'hidden' });
      });
      // one read pass
      var info = spans.map(function (span) {
        var cs = getComputedStyle(span), lh = parseFloat(cs.lineHeight);
        var fs = parseFloat(cs.fontSize) || 16;
        // the line the text sits in (often tighter than the 1.2em mask): the mask is centred on it, not hung from its top,
        // so the label stays optically centred in every browser (Safari showed it low)
        var plh = parseFloat(getComputedStyle(span.parentNode).lineHeight) || fs * 1.2;
        // in em: a button whose type changes later (moved into the review widget, a media query) keeps its mask in step
        return { cap: cs.textTransform === 'capitalize', lh: (lh || fs * 1.2) / fs, pl: plh / fs };
      });
      // one write pass
      spans.forEach(function (span, k) {
        // capitalize would see every split letter as a new word and set them all in capitals: only first letters keep it
        if (info[k].cap) span.classList.add('ds-roll--cap');
        var cs = span.querySelectorAll('.ds-roll__c');
        for (var i = 0; i < cs.length; i++) cs[i].style.setProperty('--i', i);
        // the copy sits exactly one line below: the line height in px of this text
        span.style.setProperty('--roll', info[k].lh.toFixed(3) + 'em');
        span.style.setProperty('--roll-m', ((info[k].pl - info[k].lh) / 2).toFixed(3) + 'em');
      });
    }
    // Denys 07.12: one go blocked the page for 1.2 s, right in the preloader. Now it starts after the page has opened
    // and takes a few links at a time, whenever the browser is idle.
    function begin() {
      var all = [].slice.call(document.querySelectorAll(SEL));
      (function next() { roll(all.splice(0, 4)); if (all.length) idle(next, { timeout: 500 }); })();
      // "Eine Bewertung schreiben" comes later, with the Google reviews widget: the same roll as "Alle Bewertungen" beside it (Denys 06.12)
      var late = function () { var b = document.querySelectorAll('.ds-rev-actions > .ti-header-write-btn:not(.ds-roll-link)'); if (b.length) roll(b); };
      late(); document.addEventListener('ds-rev-placed', late);
    }
    var begun = false, go = function () { if (!begun) { begun = true; idle(begin, { timeout: 3000 }); } };
    if (document.documentElement.classList.contains('ds-pre') || document.querySelector('div.ds-pre')) {
      document.addEventListener('ds-page-in', function () { setTimeout(go, 1500); }, { once: true }); setTimeout(go, 8000);
    } else go();
    document.documentElement.style.setProperty('--roll-dur', T('rollDur', .5) + 's');
    document.documentElement.style.setProperty('--roll-stagger', T('rollStagger', .015) + 's');
  });
})();

// Blog index as colour cards (user, 2026-11-13; after a magazine card: title, excerpt, date, "read" link):
// - the card's date (Webflow Text Block .ds-blog-date bound to the post's "Created On") is reformatted per language;
// - one paper-shader frame is baked into an image once and laid over every card (20 WebGL canvases would hit the
//   browser's context limit);
// - the article opens in the side sheet, like the artists (see the panel IIFE).
(function () {
  if (!document.querySelector('.page-bl .card-blog')) return;
  var en = /^\/en(\/|$)/.test(location.pathname);
  function dates() {
    document.querySelectorAll('.page-bl .ds-blog-date:not([data-ds-d])').forEach(function (el) {
      var t = Date.parse(el.textContent.trim());
      el.setAttribute('data-ds-d', '1');
      if (isNaN(t)) return;
      var d = new Date(t);
      el.textContent = d.toLocaleDateString(en ? 'en-US' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
    });
  }
  dates();
  dsJob.after(dates);
  dsJob.load(dates);

  return; // (2026-11-19) no paper on the blog cards: user
  var list = document.querySelector('.page-bl .cms-list') || document.querySelector('.page-bl');
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  var src = local ? '/_ds/paper-shaders.js' : 'https://cdn.jsdelivr.net/npm/@paper-design/shaders@0.0.82/+esm';
  import(src).then(function (P) {
    var noise = P.getShaderNoiseTexture();
    return (noise.decode ? noise.decode() : Promise.resolve()).then(function () {
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-3000px;top:0;width:900px;height:560px;pointer-events:none';
      document.body.appendChild(box);
      var C = P.getShaderColorFromString;
      var m = new P.ShaderMount(box, P.paperTextureFragmentShader, {
        u_isImage: false, u_imageAspectRatio: 900 / 560, u_blending: 0, u_distortion: 0, u_clip: false,
        u_colorBack: C('#00000000'), u_colorPaper: C('#ffffff03'), u_colorShadow: C('#b3b3b3b3'), u_noiseTexture: noise,
        u_fit: P.ShaderFitOptions.cover, u_rotation: 0, u_offsetX: 0, u_offsetY: 0, u_originX: .5, u_originY: .5, u_worldWidth: 0, u_worldHeight: 0,
        u_scale: 2.4, u_angle: 360, u_seed: 806, u_roughness: .9, u_roughnessSize: .13, u_roughnessRows: .25, u_fiber: .72, u_fiberSize: .93,
        u_folds: .72, u_foldSizeX: .39, u_foldSizeY: .7, u_foldOffsetX: .4, u_foldOffsetY: .78, u_wrinkles: .76, u_wrinkleSize: .36,
        u_crumples: 0, u_crumpleCount: 11, u_drops: .68
      }, { preserveDrawingBuffer: true, premultipliedAlpha: false }, 0, 0);
      return new Promise(function (r) { setTimeout(r, 120); }).then(function () {
        var cv = box.querySelector('canvas');
        if (!cv) { box.remove(); return; }
        // the shader canvas is drawn at device resolution: copy it down to a small image first
        var sm = document.createElement('canvas'); sm.width = 900; sm.height = 560;
        sm.getContext('2d').drawImage(cv, 0, 0, sm.width, sm.height);
        try { m.dispose && m.dispose(); } catch (e) {}
        box.remove();
        sm.toBlob(function (blob) {
          if (!blob || blob.size < 1000) return;
          // a style rule, not an inline variable: the list's style attribute gets rewritten by the reveal code
          var st = document.createElement('style');
          st.textContent = '.page-bl .cms-list{--blog-paper:url("' + URL.createObjectURL(blob) + '")}';
          document.head.appendChild(st);
          list.classList.add('has-paper');
        }, 'image/webp', .85);
      });
    });
  }).catch(function () {});
})();

/* Price table: wrap "80 €" of "ab 80 €" in a span so CSS can colour it (text itself unchanged) */
(function () {
  function run() {
    document.querySelectorAll('.grid-price .text-color-red').forEach(function (el) {
      if (el.querySelector('.ds-price-n') || el.children.length) return;
      var t = el.textContent, m = t.match(/\d[\d.,\s]*\d|\d/);
      if (!m) return;
      var a = t.slice(0, m.index), b = t.slice(m.index + m[0].length), n = document.createElement('span');
      n.className = 'ds-price-n'; n.textContent = m[0] + b; /* number and currency red, "ab" white */
      el.textContent = ''; el.append(a, n);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

/* price page: video bubble — no video yet, so a click only says it is coming */
(function () {
  var b = document.querySelector('.ds-pvid'); if (!b) return;
  var upd = function () { b.classList.toggle('is-on', window.scrollY > window.innerHeight * .7); };
  window.addEventListener('scroll', upd, { passive: true }); upd();
  b.addEventListener('click', function () {
    var s = b.querySelector('.ds-pvid-t small'); if (!s || b.dataset.done) return;
    b.dataset.done = 1; s.textContent = b.getAttribute('data-soon');
  });
})();
// (2026-11-19) price calendars removed: the chosen variant is 12 "Hell" without calendars.



// Tattoo-Stile hero: style index (user, 2026-11-19: variant A). The style names from the grid below as a list with
// Osmo's directional hover; the active style's photo beside it, cycling on its own. Decorative (aria-hidden).
(function () {
  var v = 'a';
  var host = document.querySelector('.section.hero-styles');
  if (!host) return;
  var old = host.querySelector('.ds-flip'); if (old) old.remove();
  var items = [].slice.call(document.querySelectorAll('.grid-studio .card-serv')).map(function (c) {
    var im = [].filter.call(c.querySelectorAll('img'), function (i) { return !/\.svg(\?|$)/i.test(i.getAttribute('src') || ''); })[0];
    var h = c.querySelector('h3');
    return im && h ? { name: h.textContent.trim(), src: im.getAttribute('src'), srcset: im.getAttribute('srcset') } : null;
  }).filter(Boolean);
  if (items.length < 8) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function img(it, sizes) { var i = document.createElement('img'); i.alt = ''; i.decoding = 'async'; i.draggable = false; if (it.srcset) { i.srcset = it.srcset; i.sizes = sizes || '20vw'; } i.src = it.src; return i; }
  function el(tag, cls) { var e = document.createElement(tag); e.className = cls; return e; }
  var root = el('div', 'ds-hv ds-hv--' + v); root.setAttribute('aria-hidden', 'true');
  host.classList.add('ds-hv-on', 'ds-hv-on--' + v);
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  if (v === 'a') { // index: names on the right, the active style's photo beside them
    var pic = el('div', 'ds-hv__pic'), list = el('ol', 'ds-hv__list'), imgs = [];
    items.forEach(function (it, i) {
      var li = el('li', 'ds-hv__row'); li.setAttribute('data-directional-hover-item', '');
      li.innerHTML = '<div data-directional-hover-tile class="ds-hv__tile-bg"></div><span class="ds-hv__n">' + pad(i + 1) + '</span><span class="ds-hv__t"></span>';
      li.lastChild.textContent = it.name; list.appendChild(li);
      var im = img(it, '24vw'); pic.appendChild(im); imgs.push(im);
      li.addEventListener('pointerenter', function () { hold = true; set(i); });
    });
    list.addEventListener('pointerleave', function () { hold = false; });
    root.appendChild(pic); root.appendChild(list);
    // Osmo "Directional List Hover" (type y): the red tile comes in from the edge the cursor crossed and leaves the same way
    list.setAttribute('data-directional-hover', ''); list.setAttribute('data-type', 'y');
    (function initDirectionalListHover() {
      var directionMap = { top: 'translateY(-102%)', bottom: 'translateY(102%)', left: 'translateX(-102%)', right: 'translateX(102%)' }; // 102: no 1px sliver at the row's edge
      var type = list.getAttribute('data-type') || 'all';
      [].forEach.call(list.querySelectorAll('[data-directional-hover-item]'), function (item) {
        var tile = item.querySelector('[data-directional-hover-tile]');
        if (!tile) return;
        item.addEventListener('mouseenter', function (e) {
          var dir = getDirection(e, item, type);
          tile.style.transition = 'none';
          tile.style.transform = directionMap[dir] || 'translate(0, 0)';
          void tile.offsetHeight;
          tile.style.transition = '';
          tile.style.transform = 'translate(0%, 0%)';
          item.setAttribute('data-status', 'enter-' + dir);
        });
        item.addEventListener('mouseleave', function (e) {
          var dir = getDirection(e, item, type);
          item.setAttribute('data-status', 'leave-' + dir);
          tile.style.transform = directionMap[dir] || 'translate(0, 0)';
        });
      });
      function getDirection(event, el, type) {
        var r = el.getBoundingClientRect(), x = event.clientX - r.left, y = event.clientY - r.top, w = r.width, h = r.height;
        if (type === 'y') return y < h / 2 ? 'top' : 'bottom';
        if (type === 'x') return x < w / 2 ? 'left' : 'right';
        var d = { top: y, right: w - x, bottom: h - y, left: x };
        return Object.keys(d).reduce(function (a, b) { return d[a] < d[b] ? a : b; });
      }
    })();
    var cur = -1, hold = false;
    function set(i) {
      if (i === cur) return;
      if (cur > -1) { list.children[cur].classList.remove('is-on'); imgs[cur].classList.remove('is-on'); }
      cur = i; list.children[i].classList.add('is-on'); imgs[i].classList.add('is-on');
      pic.style.setProperty('--y', list.children[i].offsetTop + list.children[i].offsetHeight / 2 + 'px');
    }
    set(0);
    if (!reduce) setInterval(function () { if (!hold) set((cur + 1) % items.length); }, 1800);
  }

  host.insertBefore(root, host.firstChild);
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('is-in'); }); });
})();


// Prices by size (S / M / L / XL): Osmo "Image Preview Cursor Follower" (user, 2026-11-19). Hovering a row shows a
// tattoo of that size from the client's photos in a card that follows the cursor; the photo slides in from below or
// above depending on the direction. The table has two columns (sizes | prices), so the row is found from the
// pointer's height. Desktop pointers only; the cards on phones stay as they are. Decorative (aria-hidden).
(function () {
  var collection = document.querySelector('.cont-price > .grid-price.hidden-m');
  if (!collection || !matchMedia('(hover: hover) and (min-width: 992px)').matches) return;
  var sizes = [].slice.call(collection.querySelectorAll('.wp-info-price.size'));
  var costs = [].slice.call(collection.querySelectorAll('.wp-info-price.cost'));
  if (sizes.length !== 4) return;
  var en = /^\/en(\/|$)/.test(location.pathname);
  var PICS = [
    [__dsB+'client/natali/natali_other_img_1690.webp', en ? 'Small tattoo, 2 to 3 cm' : 'Kleines Tattoo, 2 bis 3 cm'],
    [__dsB+'client/natali/natali_other_img_8688.webp', en ? 'Medium tattoo on the forearm' : 'Mittelgroßes Tattoo am Unterarm'],
    [__dsB+'client/natali/natali_other_img_4751.webp', en ? 'Large colour tattoo on the shoulder' : 'Großes Farbtattoo auf der Schulter'],
    [__dsB+'client/cases/case12.webp', en ? 'Extra large tattoo across the back' : 'Sehr großes Tattoo über den Rücken']
  ];
  var wrap = collection.parentElement;
  wrap.setAttribute('data-follower-wrap', '');
  collection.setAttribute('data-follower-collection', '');
  sizes.forEach(function (cell, i) {
    cell.setAttribute('data-follower-item', '');
    var v = document.createElement('div'); v.className = 'preview-item__visual'; v.setAttribute('data-follower-visual', ''); v.setAttribute('aria-hidden', 'true');
    var im = document.createElement('img'); im.className = 'preview-item__visual-img'; im.src = PICS[i][0]; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
    v.appendChild(im); cell.appendChild(v);
  });
  var follower = document.createElement('div'); follower.className = 'preview-follower'; follower.setAttribute('data-follower-cursor', ''); follower.setAttribute('aria-hidden', 'true');
  var followerInner = document.createElement('div'); followerInner.className = 'preview-follower__inner'; followerInner.setAttribute('data-follower-cursor-inner', '');
  follower.appendChild(followerInner); wrap.appendChild(follower);
  // preload, so the first hover never shows an empty card
  PICS.forEach(function (p) { var i = new Image(); i.src = p[0]; });

  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  (window.gsap ? Promise.resolve() : load(local ? '/_ds/gsap.min.js' : 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js')).then(initPreviewFollower).catch(function () {});

  function initPreviewFollower() {
    var gsap = window.gsap;
    var prevIndex = null;
    var firstEntry = true;
    var offset = 100; // The animation distance in %
    var duration = 0.5; // The animation duration of all visual transforms
    var ease = 'power2.inOut';
    gsap.set(follower, { xPercent: -50, yPercent: -50 });
    var xTo = gsap.quickTo(follower, 'x', { duration: 0.6, ease: 'power3' });
    var yTo = gsap.quickTo(follower, 'y', { duration: 0.6, ease: 'power3' });
    window.addEventListener('mousemove', function (e) { xTo(e.clientX); yTo(e.clientY); });

    function enter(index) {
      var forward = prevIndex === null || index > prevIndex;
      prevIndex = index;
      follower.querySelectorAll('[data-follower-visual]').forEach(function (el) {
        gsap.killTweensOf(el);
        gsap.to(el, { yPercent: forward ? -offset : offset, duration: duration, ease: ease, overwrite: 'auto', onComplete: function () { el.remove(); } });
      });
      var visual = sizes[index].querySelector('[data-follower-visual]');
      if (!visual) return;
      var clone = visual.cloneNode(true);
      followerInner.appendChild(clone);
      if (!firstEntry) {
        gsap.fromTo(clone, { yPercent: forward ? offset : -offset }, { yPercent: 0, duration: duration, ease: ease, overwrite: 'auto' });
      } else {
        firstEntry = false;
      }
    }
    // the row under the pointer (both columns), marked for the dimming of the other rows
    var cur = -1;
    function rowAt(y) {
      for (var i = 0; i < sizes.length; i++) { var r = sizes[i].getBoundingClientRect(); if (y >= r.top && y < r.bottom) return i; }
      return -1;
    }
    function mark(i) {
      sizes.concat(costs).forEach(function (c) { c.classList.remove('is-hover'); });
      if (i > -1) { sizes[i].classList.add('is-hover'); if (costs[i]) costs[i].classList.add('is-hover'); }
      collection.classList.toggle('has-hover', i > -1);
    }
    collection.addEventListener('mousemove', function (e) {
      var i = rowAt(e.clientY);
      if (i === cur) return;
      if (i === -1) { leaveItem(); } else enter(i);
      cur = i; mark(i);
    });
    function leaveItem() {
      var el = follower.querySelector('[data-follower-visual]');
      if (!el) return;
      gsap.killTweensOf(el);
      gsap.to(el, { yPercent: -offset, duration: duration, ease: ease, overwrite: 'auto', onComplete: function () { el.remove(); } });
    }
    collection.addEventListener('mouseleave', function () {
      follower.querySelectorAll('[data-follower-visual]').forEach(function (el) {
        gsap.killTweensOf(el);
        gsap.delayedCall(duration, function () { el.remove(); });
      });
      firstEntry = true;
      prevIndex = null;
      cur = -1; mark(-1);
    });
  }
})();

// A link to a section (/#book, /kontakt#book, /faq#preise, #book ...) ends exactly on it (client 24.12: "Projekt bewerten lassen" opened
// above the form, in Safari). The browser jumps once, while the page is still being put together and may be sliding in; whatever
// changes height above the section afterwards moves it away, and Safari does not correct that. The place is kept until the page has
// settled, and let go at the visitor's first own move. A reload or "back" keeps the browser's own position.
(function () {
  if (window.self !== window.top) return;
  function top(el) { // place in the page without transforms: the page slides in and blocks reveal while this is measured
    var y = 0, m = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    for (var n = el; n; n = n.offsetParent) y += n.offsetTop;
    return Math.max(0, y - m);
  }
  var release = null, MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  function hold(el) {
    if (release) release();
    var ro = null, quiet = 0, last = 0;
    function align() {
      var y = Math.min(top(el), document.documentElement.scrollHeight - innerHeight);
      if (Math.abs(scrollY - y) < 1) return;
      scrollTo({ top: y, behavior: 'instant' }); // not through Lenis: it skips a move to the place it believes it is at; it follows this one by itself
    }
    function changed() { align(); clearTimeout(quiet); if (document.readyState === 'complete') quiet = setTimeout(end, 2500); }
    function loaded() { changed(); last = setTimeout(end, 8000); }
    function end() {
      if (release !== end) return;
      release = null; clearTimeout(quiet); clearTimeout(last);
      if (ro) ro.disconnect();
      removeEventListener('load', loaded); removeEventListener('scroll', align); document.removeEventListener('ds-page-in', changed);
      MOVES.forEach(function (t) { removeEventListener(t, end, true); });
    }
    release = end;
    MOVES.forEach(function (t) { addEventListener(t, end, { capture: true, passive: true }); });
    addEventListener('scroll', align, { passive: true }); // Safari jumps to the section a second time while the page is still sliding in, and misses
    document.addEventListener('ds-page-in', changed);
    if (window.ResizeObserver) { ro = new ResizeObserver(changed); ro.observe(document.body); }
    align();
    if (document.readyState === 'complete') loaded(); else addEventListener('load', loaded);
  }
  function target() { try { return document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { return null; } }
  window.dsAnchor = { top: top, hold: hold, drop: function () { if (release) release(); } };
  var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  var t = location.hash.length > 1 && (!nav || nav.type === 'navigate') && target();
  if (t) hold(t);
})();

// Smooth scroll like the Domani site (user, 2026-11-19): Lenis 1.3.27, duration 1.2 with an exponential ease-out on the
// wheel, touch stays native. In-page links travel with an in-out ease, 1.2 s growing with distance up to 2.4 s.
// Paused while the page itself must not scroll: preloader (html.ds-pre), side sheet (html.ds-panel-open), open menu.
// Layers that scroll on their own (side sheet, menu, article contents, lightboxes) keep their native scroll.
// Off with reduced motion. Webflow: one script from jsDelivr, nothing else to set up.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.self !== window.top) return; // the article opened inside the side sheet scrolls natively
  var html = document.documentElement;
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  var s = document.createElement('script');
  s.src = local ? '/_ds/lenis.min.js' : 'https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.min.js';
  s.async = true;
  s.onload = function () {
    if (!window.Lenis) return;
    var l = new window.Lenis({
      duration: 1.2,
      smoothWheel: true,
      touchMultiplier: 2,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      autoRaf: true,
      prevent: function (node) {
        return !!(node.closest && node.closest('.ds-panel, .w-nav-overlay, .ds-toc__in, .ds-lb, .ds-zoom, .ds-set, [data-lenis-prevent]'));
      }
    });
    window.dsLenis = l;
    var inOutQuart = function (t) { return t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; };
    window.dsScrollTo = function (y, done) {
      y = Math.max(0, y);
      l.start();
      l.scrollTo(y, { duration: Math.min(2.4, 1.2 + Math.abs(y - scrollY) / 6000), easing: inOutQuart, force: true, onComplete: done });
    };
    // pause while something holds the page still
    var header = document.querySelector('.header-2026');
    function sync() {
      var hold = html.classList.contains('ds-pre') || html.classList.contains('ds-panel-open') ||
        !!(header && header.querySelector('.burger.w--open'));
      if (hold) l.stop(); else l.start();
    }
    var mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    if (header) mo.observe(header, { attributes: true, attributeFilter: ['class'], subtree: true });
    sync();
    // in-page links (#id) take the same travel; runs before Webflow's own hash scroll
    window.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if (!a || a.closest('.ds-toc') || a.target === '_blank') return;
      var u = new URL(a.href, location.href);
      if (u.pathname !== location.pathname || u.search !== location.search || u.hash.length < 2) return;
      var t = document.getElementById(decodeURIComponent(u.hash.slice(1)));
      if (!t) return;
      e.preventDefault(); e.stopPropagation();
      // Denys 12.12: a link in the open phone menu (FAQ sections while on FAQ) has to close the menu first;
      // stopping the click kept Webflow from closing it, and the locked page could not scroll, so the tap did nothing
      var burger = a.closest('.w-nav-menu') && document.querySelector('.header-2026 .w-nav-button.w--open');
      function go() {
        window.dsAnchor.drop();
        window.dsScrollTo(window.dsAnchor.top(t), function () { window.dsAnchor.hold(t); }); // photos that loaded on the way may have moved it
      }
      if (burger) { burger.click(); setTimeout(go, 60); } else go(); // the page unlocks once the menu has let go of it
      history.replaceState(null, '', u.hash);
      try { dispatchEvent(new HashChangeEvent('hashchange')); } catch (er) {} // the menu marks the current FAQ section on hashchange
    }, true);
  };
  document.head.appendChild(s);
})();


// Photo card grids (About Us "Our Services", Tattoo Styles): Large / Small / List switch, Osmo "Layout Grid Flip" and
// "List/Grid Toggle" (user, 2026-11-19: on every grid built like this). The cards and their text stay in the HTML as
// they are; the script only wraps each grid and adds the buttons (labels per language).
// GSAP Flip 3.13 comes from jsDelivr (the local GSAP is 3.13 too); without it the buttons still switch, just without motion.
(function () {
  var lists = [].filter.call(document.querySelectorAll('.grid-studio._3-column, .grid-studio.gap-mob-10'), function (l) {
    return !l.closest('[data-layout-group]') && l.querySelectorAll(':scope > a.card-serv .bg-card-studio').length >= 8;
  });
  if (!lists.length) return;
  var de = !/^\/en(\/|$)/.test(location.pathname);
  lists.forEach(function (list) {
  var group = list.parentElement;
  group.setAttribute('data-layout-group', ''); group.setAttribute('data-layout-status', 'large');
  var grid = document.createElement('div'); grid.setAttribute('data-layout-grid', ''); grid.className = 'layout-grid';
  var collection = document.createElement('div'); collection.setAttribute('data-layout-grid-collection', ''); collection.className = 'layout-grid__collection';
  list.parentNode.insertBefore(grid, list); grid.appendChild(collection); collection.appendChild(list);
  list.setAttribute('data-layout-grid-list', '');
  [].forEach.call(list.children, function (c) {
    c.setAttribute('data-layout-grid-item', '');
    var h = c.querySelector('h3'); if (h) { h.setAttribute('data-layout-grid-item-title', ''); h.setAttribute('data-list-grid-fade', ''); }
    // List view (Osmo "List/Grid Toggle"): the photo glides, the texts fade
    var m = c.querySelector('.bg-card-studio'); if (m) m.setAttribute('data-list-grid-flip', '');
    var n = c.querySelector('.numb'); if (n) n.setAttribute('data-list-grid-fade', '');
    var d = c.querySelector('.wp-p-card-st'); if (d) d.setAttribute('data-list-grid-fade', '');
    var ln = document.createElement('div'); ln.className = 'list-grid__line'; ln.setAttribute('data-list-grid-fade', 'list'); ln.setAttribute('aria-hidden', 'true'); c.appendChild(ln);
  });
  var bar = document.createElement('div'); bar.className = 'layout-buttons';
  bar.innerHTML =
    '<button type="button" data-layout-button="large" class="layout-btn is--active"><svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 12 12" fill="none" class="layout-btn__icon" aria-hidden="true"><rect x="1" y="1" width="3.33333" height="3.33333" fill="currentColor"></rect><rect x="1" y="7.60791" width="3.33333" height="3.33333" fill="currentColor"></rect><rect x="7.66797" y="1" width="3.33333" height="3.33333" fill="currentColor"></rect><rect x="7.66797" y="7.60791" width="3.33333" height="3.33333" fill="currentColor"></rect></svg><span class="layout-btn__label">' + (de ? 'Groß' : 'Large') + '</span></button>' +
    '<button type="button" data-layout-button="small" class="layout-btn"><svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 12 12" fill="none" class="layout-btn__icon" aria-hidden="true"><rect x="1" y="1" width="2.5" height="2.5" fill="currentColor"></rect><rect x="4.75" y="1" width="2.5" height="2.5" fill="currentColor"></rect><rect x="8.5" y="1" width="2.5" height="2.5" fill="currentColor"></rect><rect x="1" y="4.75" width="2.5" height="2.5" fill="currentColor"></rect><rect x="4.75" y="4.75" width="2.5" height="2.5" fill="currentColor"></rect><rect x="8.5" y="4.75" width="2.5" height="2.5" fill="currentColor"></rect><rect x="1" y="8.5" width="2.5" height="2.5" fill="currentColor"></rect><rect x="4.75" y="8.5" width="2.5" height="2.5" fill="currentColor"></rect><rect x="8.5" y="8.5" width="2.5" height="2.5" fill="currentColor"></rect></svg><span class="layout-btn__label">' + (de ? 'Klein' : 'Small') + '</span></button>' +
    '<button type="button" data-layout-button="list" class="layout-btn"><svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 12 12" fill="none" class="layout-btn__icon" aria-hidden="true"><rect x="1" y="1.5" width="2.5" height="2" fill="currentColor"></rect><rect x="4.75" y="2" width="6.25" height="1" fill="currentColor"></rect><rect x="1" y="5" width="2.5" height="2" fill="currentColor"></rect><rect x="4.75" y="5.5" width="6.25" height="1" fill="currentColor"></rect><rect x="1" y="8.5" width="2.5" height="2" fill="currentColor"></rect><rect x="4.75" y="9" width="6.25" height="1" fill="currentColor"></rect></svg><span class="layout-btn__label">' + (de ? 'Liste' : 'List') + '</span></button>';
  group.insertBefore(bar, grid);
  });

  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
  (window.gsap ? Promise.resolve() : load(local ? '/_ds/gsap.min.js' : 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js'))
    .then(function () { return window.Flip ? null : load(local ? '/_ds/Flip.min.js' : 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/Flip.min.js'); })
    .catch(function () {})
    .then(initGridLayoutFlip);

  // List view switch, Webflow build (Denys 09.12: "List" felt slow): a hand-made FLIP on the 20 photos with the Web
  // Animations API. Positions are read in two batches only (before / after the switch): GSAP Flip on 100 elements
  // forced ~850 full-page style recalcs in Chrome (the :has() rules), freezing the page ~10 s. Texts hide at once and
  // fade back in at 0.32 s; the photos glide 0.5 s (expo.inOut).
  var listAnims = [], listTimer = 0;
  function listGridSwitch(root, view, setButtons) {
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var EASE = "cubic-bezier(.87, 0, .13, 1)", DUR = 500, FADE_AT = 320;
    var fadeTargets = [].slice.call(root.querySelectorAll("[data-list-grid-fade]"));
    var flipElements = [].slice.call(root.querySelectorAll("[data-list-grid-flip]"));
    listAnims.forEach(function (a) { try { a.finish(); } catch (e) {} }); listAnims = []; clearTimeout(listTimer);
    if (window.gsap) window.gsap.killTweensOf(fadeTargets.concat(flipElements));
    var showTexts = function () {
      fadeTargets.forEach(function (el) { el.style.removeProperty("opacity"); el.style.removeProperty("visibility"); });
    };
    var done = function () { if (window.dsLenis && window.dsLenis.resize) window.dsLenis.resize(); };
    // read: first positions and corner radii (one style pass)
    var first = flipElements.map(function (el) { return el.getBoundingClientRect(); });
    var r0 = flipElements.map(function (el) { return parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0; });
    // write: hide the texts, switch the view
    fadeTargets.forEach(function (el) { el.style.opacity = "0"; });
    root.setAttribute("data-layout-status", view); setButtons();
    if (reduceMotion) { showTexts(); done(); return null; }
    // read: last positions (one style pass)
    var last = flipElements.map(function (el) { return el.getBoundingClientRect(); });
    var r1 = flipElements.map(function (el) { return parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0; });
    // write: play
    flipElements.forEach(function (el, i) {
      var a = first[i], b = last[i];
      if (!b.width || !b.height) return;
      var sx = a.width / b.width, sy = a.height / b.height, dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(sx - 1) < .005 && Math.abs(sy - 1) < .005) return;
      listAnims.push(el.animate([
        { transformOrigin: "0 0", transform: "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")", borderRadius: (r0[i] / sx) + "px / " + (r0[i] / sy) + "px" },
        { transformOrigin: "0 0", transform: "none", borderRadius: r1[i] + "px" }
      ], { duration: DUR, easing: EASE }));
    });
    listTimer = setTimeout(function () {
      showTexts();
      fadeTargets.forEach(function (el, i) {
        listAnims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: Math.min(i, 20) * 5, easing: "ease-out", fill: "backwards" }));
      });
      setTimeout(done, DUR - FADE_AT + 50);
    }, FADE_AT);
    return {
      progress: function () { clearTimeout(listTimer); listAnims.forEach(function (a) { try { a.finish(); } catch (e) {} }); showTexts(); return this; },
      kill: function () { listAnims = []; }
    };
  }
  function initGridLayoutFlip() {
    // the list-only line starts hidden (Osmo: fade targets not shown in the start view)
    var lines = document.querySelectorAll('[data-list-grid-fade="list"]');
    if (window.gsap && lines.length) window.gsap.set(lines, { autoAlpha: 0 });
    var gsap = window.gsap, Flip = window.Flip;
    if (gsap && Flip) gsap.registerPlugin(Flip);
    var groups = document.querySelectorAll("[data-layout-group]");
    var ACTIVE_CLASS = "is--active";
    [].forEach.call(groups, function (group) {
      var activeTween = null;
      var buttons = group.querySelectorAll("[data-layout-button]");
      var grid = group.querySelector("[data-layout-grid]");
      var collection = group.querySelector("[data-layout-grid-collection]");
      if (!buttons.length || !grid || !collection) return;
      [].forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", String(b.classList.contains(ACTIVE_CLASS))); });
      [].forEach.call(buttons, function (btn) {
        btn.addEventListener("click", function () {
          var targetLayout = btn.getAttribute("data-layout-button");
          var currentLayout = group.getAttribute("data-layout-status");
          if (currentLayout === targetLayout) return;
          if (activeTween) { var running = activeTween; activeTween = null; running.progress(1); running.kill(); } // finish a running switch first
          // a stopped Flip leaves the cards pinned (absolute, fixed size): hand them back to the grid
          // cards still waiting for their scroll reveal (data-ds-rv) keep its inline opacity / transform: stripping them
          // made the reveal start from GSAP's cached 4em with no fade, so after a switch the photos jumped (Denys 12.12)
          [].forEach.call(grid.querySelectorAll("[data-layout-grid-item]:not([data-ds-rv])"), function (it) {
            ["position", "top", "left", "width", "height", "max-width", "max-height", "min-width", "min-height", "grid-area", "padding", "transition", "transform", "translate", "rotate", "scale"].forEach(function (p) { it.style.removeProperty(p); });
          });
          if (gsap) gsap.set(collection, { clearProps: "height" }); group.removeAttribute("data-transitioning");
          // cards Webflow has not revealed yet (they wait for their scroll-in) show at once: in the other layout they
          // move into view and would otherwise leave holes
          [].forEach.call(grid.querySelectorAll("[data-layout-grid-item]:not([data-ds-rv])"), function (it) {
            var cs = getComputedStyle(it);
            if (cs.visibility === "hidden" || +cs.opacity < 1) { it.style.opacity = "1"; it.style.visibility = "visible"; it.style.transform = "none"; }
          });
          function setButtons() {
            [].forEach.call(buttons, function (b) { var on = b === btn; b.classList.toggle(ACTIVE_CLASS, on); b.setAttribute("aria-pressed", String(on)); });
          }
          // every switch (Groß / Klein / Liste) takes the light FLIP: GSAP Flip on the cards froze Chrome (Denys 09.12)
          activeTween = listGridSwitch(group, targetLayout, setButtons);
          // the new layout moves waiting cards up into view: they fade in through the queued reveal, as on first scroll
          if (window.dsRevealKick) window.dsRevealKick();
          return;
          if (!gsap || !Flip || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            group.setAttribute("data-layout-status", targetLayout); setButtons();
            if (window.dsLenis && window.dsLenis.resize) window.dsLenis.resize();
            return;
          }
          var items = grid.querySelectorAll("[data-layout-grid-item]");
          var state = Flip.getState(items, { simple: true });
          collection.getBoundingClientRect();
          var prevH = collection.offsetHeight;
          group.setAttribute("data-layout-status", targetLayout); setButtons();
          collection.getBoundingClientRect();
          var nextH = collection.offsetHeight;
          gsap.set(collection, { height: prevH });
          var tl = gsap.timeline({
            onStart: function () { group.setAttribute("data-transitioning", "true"); },
            onInterrupt: function () { group.removeAttribute("data-transitioning"); gsap.set(collection, { clearProps: "height" }); },
            onComplete: function () {
              group.removeAttribute("data-transitioning"); gsap.set(collection, { clearProps: "height" });
              if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
              if (window.dsLenis && window.dsLenis.resize) window.dsLenis.resize();
              activeTween = null;
            }
          });
          tl.add(Flip.from(state, {
            duration: 0.65, ease: "power4.inOut", absolute: true, nested: true, prune: true,
            stagger: targetLayout === "large" ? { each: 0.03, from: "end" } : { each: 0.03, from: "start" }
          }), 0).to(collection, { height: nextH, duration: 0.65, ease: "power4.inOut" }, 0);
          activeTween = tl;
        });
      });
    });
  }
})();

// Portfolio gallery drift removed (Denys 2026-12-07: the middle column slid against its neighbours). portfolio.css staggers the rows.

// Final call block (client edit 50, 2026-12-02; Ira 11.12: "nothing over the text, and not the same picture on every page").
// Each page gets its own client photo, matched to the page where possible and never one the page already shows.
// Desktop: the photo on the right from column 9, the text left of it. Below 992 px: the photo is a band ABOVE the text
// (global.css .ds-go-vid, "Ira 11.12"), so no letter sits on the picture. In Webflow: an Image in a Div per page.
(function () {
  var sec = document.querySelector('.section.go');
  if (!sec) return;
  var base = (typeof __dsB !== 'undefined') ? __dsB + 'client/' : '/_client/';
  // path (DE and EN slug) -> [file, focus point]
  var PICS = {
    '': ['natali/natali_other_img_4751.webp', '52% 64%'], 'en': ['natali/natali_other_img_4751.webp', '52% 64%'],
    'uber-uns': ['cases/case15.webp', '50% 45%'], 'en/about-us': ['cases/case15.webp', '50% 45%'],
    // client 24.12: samurai and butterfly from her new works, uploaded to Webflow (a full address is used as it is)
    'leistungen': ['https://cdn.prod.website-files.com/6af4aa809d5f6ede210ed0fb/6b2d513a6c83cbee27e31321_nataly-samurai-pagode-45.webp', '50% 50%', null, [.04, .97, .5]],
    'en/services': ['https://cdn.prod.website-files.com/6af4aa809d5f6ede210ed0fb/6b2d513a6c83cbee27e31321_nataly-samurai-pagode-45.webp', '50% 50%', null, [.04, .97, .5]],
    'leistungen/custom-tattoo': ['cases/case03.webp', '50% 40%'], 'en/services/custom-design': ['cases/case03.webp', '50% 40%'],
    'leistungen/erstberatung': ['natali/natali_other_img_2192.webp', '50% 45%'], 'en/services/consultation': ['natali/natali_other_img_2192.webp', '50% 45%'],
    'leistungen/cover-up': ['natali/natali_main_img_7945.webp', '50% 35%'], 'en/services/cover-up': ['natali/natali_main_img_7945.webp', '50% 35%'],
    'leistungen/narben-cover-up': ['cases/case06.webp', '50% 45%'], 'en/services/scar-cover-up': ['cases/case06.webp', '50% 45%'],
    'leistungen/tattoo-auffrischen': ['natali/natali_main_img_5428.webp', '50% 50%'], 'en/services/touch-up': ['natali/natali_main_img_5428.webp', '50% 50%'],
    'leistungen/tattoo-ausbildung': ['cases/case04.webp', '50% 45%'], 'en/services/tattoo-training': ['cases/case04.webp', '50% 45%'],
    'leistungen/geschenkgutschein': ['natali/natali_main_img_4468.webp', '50% 45%'], 'en/services/gift-voucher': ['natali/natali_main_img_4468.webp', '50% 45%'],
    'leistungen/walk-in-day': ['natali/natali_other_img_8906.webp', '50% 45%'], 'en/services/walk-in': ['natali/natali_other_img_8906.webp', '50% 45%'],
    // third value = where the top of the head is, as a share of the photo's height: the crop is then computed for the frame
    // (Denys 15.12: head never cut, ~25px of skin above it, as much of the tattoo below as fits)
    'tattoo-stile': ['https://cdn.prod.website-files.com/6af4aa809d5f6ede210ed0fb/6b2d513aedf4f83b3b52aab4_nataly-schmetterling-buchtext.webp', '50% 50%', null, [.33, .65, .5]],
    'en/tattoo-style': ['https://cdn.prod.website-files.com/6af4aa809d5f6ede210ed0fb/6b2d513aedf4f83b3b52aab4_nataly-schmetterling-buchtext.webp', '50% 50%', null, [.33, .65, .5]],
    'portfolio': ['natali/natali_main_dsc05133.webp', '63% 31%'], 'en/portfolio': ['natali/natali_main_dsc05133.webp', '63% 31%'],
    'faq': ['natali/natali_other_img_8688.webp', '50% 45%'], 'en/faq': ['natali/natali_other_img_8688.webp', '50% 45%'],
    // fourth value = the whole tattoo as shares of the photo: top, bottom, middle across. The photo is then sized so all of it fits
    // (Denys 24.12: the tiger on Preise was cut at the bottom)
    'preise': ['cases/case11.webp', '50% 0%', null, [.195, .85, .455]], 'en/price': ['cases/case11.webp', '50% 0%', null, [.195, .85, .455]]
  };
  var key = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\/index\.html$/, '');
  var pic = PICS[key] || PICS[key.indexOf('en/') === 0 || key === 'en' ? 'en' : ''];
  var box = document.createElement('div'); box.className = 'ds-go-vid'; box.setAttribute('aria-hidden', 'true');
  var im = document.createElement('img'); im.src = /^https:/.test(pic[0]) ? pic[0] : base + pic[0]; im.alt = ''; im.loading = 'lazy'; im.className = 'is-on';
  im.style.objectPosition = pic[1];
  box.appendChild(im); sec.insertBefore(box, sec.firstChild); sec.classList.add('ds-go-video');
  if (pic[2] != null) {
    // Head anchor: the photo is cover-fitted, then scaled 1.2 about its centre (CSS). Put the head top PAD px under the frame
    // top, unless that would lift the photo's bottom edge into the frame; then it sits as low as the photo allows.
    var PAD = 25, fit = function () {
      var W = box.clientWidth, H = box.clientHeight, iw = im.naturalWidth, ih = im.naturalHeight;
      if (!W || !H || !iw || !ih) return;
      var c = Math.max(W / iw, H / ih), k = 1.2;
      var y = (PAD - H / 2) / k + H / 2 - pic[2] * ih * c;           // object-position y (px) that puts the head at PAD
      var yMin = (H / 2) / k + H / 2 - ih * c + 12;                    // keeps the photo's bottom 12px+ past the frame
      im.style.objectPosition = '50% ' + Math.min(0, Math.max(y, yMin)).toFixed(1) + 'px';
    };
    if (im.complete && im.naturalWidth) fit(); else im.addEventListener('load', fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box); else addEventListener('resize', fit);
  }
  if (pic[3]) {
    // Whole tattoo in view: instead of cover + scale 1.2 the photo gets its own size, just tall enough for the frame, with the
    // tattoo's top PAD px under the frame top. On a wide screen the frame starts further right, so its side fade moves along.
    var fitAll = function () {
      box.style.left = '';
      var W = box.clientWidth, H = box.clientHeight, iw = im.naturalWidth, ih = im.naturalHeight, t = pic[3], pad = 25;
      if (!W || !H || !iw || !ih) return;
      var r = ih / iw, wide = innerWidth > 991;
      // the photo's lower edge stays under the frame's while the block is mid-screen; further off the bottom fade is black there
      var min = wide ? (H - pad) / (1 - t[0] - .02) : H * 1.22;
      var h = Math.max(min, wide ? Math.min(W * r, (H * .9 - pad) / (t[1] - t[0])) : W * r), w = h / r;
      if (w < W) { box.style.left = (box.offsetLeft + W - w).toFixed(1) + 'px'; W = w; }
      var st = im.style, x = Math.min(0, Math.max(W - w, W / 2 - t[2] * w));
      st.position = 'absolute'; st.maxWidth = 'none'; st.width = w.toFixed(1) + 'px'; st.height = h.toFixed(1) + 'px';
      // a tattoo smaller than the frame stands in its middle, not at its top (Denys 28.12, butterfly); 7 % spare above for the drift
      var top = pad - t[0] * h;
      if ((t[1] - t[0]) * h < H * .6) top = Math.max(top, Math.min(-.075 * h, H * .47 - (t[0] + t[1]) / 2 * h));
      st.left = x.toFixed(1) + 'px'; st.top = top.toFixed(1) + 'px';
      st.setProperty('scale', '1', 'important');
    };
    if (im.complete && im.naturalWidth) fitAll(); else im.addEventListener('load', fitAll);
    if (window.ResizeObserver) new ResizeObserver(fitAll).observe(sec); else addEventListener('resize', fitAll);
  }
  // Parallax (Denys 11.12, every block of this kind): the photo, scaled 1.2 in CSS, drifts inside its own frame while the
  // block is on screen, like the gallery photos. One rAF per scroll, only "translate" is written. Off for reduced motion.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  im.classList.add('ds-go-px');
  if (window.dsSda && dsSda(box)) return; // Safari 26+/Chrome: CSS scroll timeline (wf-fixes.css), off the main thread (client 12.12)
  var ticking = false, AMT = 7; // % of the photo's own height each way (the 1.2 scale leaves ~8.3 %)
  function frame() {
    ticking = false;
    var r = box.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh) return;
    var p = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);
    p = Math.max(-1, Math.min(1, p));
    im.style.translate = '0 ' + (-p * AMT).toFixed(2) + '%';
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', req, { passive: true });
  window.addEventListener('resize', req);
  frame();
})();


// Gallery parallax like the Domani site (Denys 2026-12-04, "Portfolio parallax jumps"): each photo moves inside its own frame
// while the frame is on screen; the photo is scaled 1.25 so the frame never shows an edge. One rAF per scroll.
// The old Webflow scroll interaction and the reveal both wrote "transform" on the same cells and fought each other (the jump);
// the cells' transform is now switched off in CSS and the motion runs on the image's own "translate".
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cells = [].slice.call(document.querySelectorAll('.section.galery .wp-im-gal'));
  if (!cells.length) return;
  document.documentElement.classList.add('ds-gal-px');
  if (window.dsSda && dsSda(cells)) return; // CSS scroll timeline (portfolio.css), off the main thread
  var ticking = false, AMT = .1;
  function frame() {
    ticking = false;
    var vh = innerHeight;
    cells.forEach(function (c) {
      var r = c.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))); // 0 entering at the bottom, 1 leaving at the top
      c.style.setProperty('--px', ((.5 - p) * 2 * AMT * r.height).toFixed(1) + 'px');
    });
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); frame();
  // A cell has no height until its photo has loaded: place the photo right then, not on the first scroll, or it jumps
  // (Denys 2026-12-07). Off-screen cells are placed too, so every photo comes in where it belongs.
  if (window.ResizeObserver) { var ro = new ResizeObserver(frame); cells.forEach(function (c) { ro.observe(c); }); ro.observe(document.body); }
})();



/* Kontakt "Schreib uns": the studio photo moves slower than the page (parallax), ±12 % of the block height. */
(function () {
  var im = document.querySelector('#book > .cont-new.form > .wp-im-form');
  if (!im || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.dsSda && dsSda(im)) return; // CSS scroll timeline (kontakt.css), off the main thread
  var tick = false;
  function frame() {
    tick = false;
    var r = im.getBoundingClientRect(), vh = innerHeight;
    var p = Math.max(0, Math.min(1, (vh - r.top) / (vh + r.height))); // 0 entering at the bottom, 1 leaving at the top
    im.style.setProperty('--py', ((p - .5) * -.24 * r.height).toFixed(1) + 'px');
  }
  function req() { if (!tick) { tick = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); frame();
  if (window.ResizeObserver) new ResizeObserver(frame).observe(document.body); // content loaded late: place it at once, not on the first scroll (Denys 2026-12-07)
})();

/* a <br> the CSS hides (the first element in a heading or paragraph) must not glue two words together
   ("Künstler<br>hinter" read "Künstlerhinter"): give it a space when the text has none on either side */
(function () {
  function run() {
    [].slice.call(document.querySelectorAll('.main-wrapper :is(h1, h2, h3, h4, p) > br:first-child')).forEach(function (br) {
      var a = br.previousSibling, b = br.nextSibling;
      if (!a || !b || a.nodeType !== 3 || !/\S$/.test(a.data) || (b.nodeType === 3 && /^\s/.test(b.data))) return;
      br.parentNode.insertBefore(document.createTextNode(' '), br);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

/* Background clips in Safari (Denys 04.12, "the video didn't start"): the H.264 mp4 is listed first everywhere now (Safari's
   WebM path is the unreliable one), and if Safari still refuses to start a muted clip (Low Power Mode, autoplay settings)
   the first tap, click or key on the page starts every clip that is on screen. */
(function () {
  function kick() {
    [].slice.call(document.querySelectorAll('video')).forEach(function (v) {
      if (!v.paused || !v.muted) return;
      var r = v.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || !r.width) return;
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    });
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { addEventListener(t, kick, { once: true, passive: true }); });
})();

/* Single buttons (Denys 04.12): a button whose arrow tile is hidden ("Mehr über unser Studio", KONTAKT, "Alle Bewertungen")
   is one piece, so all four corners are rounded; only a label with a visible arrow tile beside it keeps the square inner
   bottom corner. Marked here because the hidden tile is still in the markup. */
(function () {
  var sel = ':is(.main-wrapper, .header-2026) a:is(.button, .button-case)';
  function mark() {
    [].slice.call(document.querySelectorAll(sel)).forEach(function (a) {
      var t = a.querySelector(':scope > :is(.button-arrow, .button-arrow-fixed, .button-arrow-case, .arrow-but)');
      a.classList.toggle('ds-btn-single', !t || !t.getBoundingClientRect().width);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark); else mark();
  dsJob.load(mark); addEventListener('resize', function () { clearTimeout(mark.t); mark.t = setTimeout(mark, 150); });
})();

/* Button labels optically centred in every engine (Denys 04.12, Safari showed them low): where the glyphs sit inside a line
   box depends on how each browser reads the font's ascent/descent. The engine itself measures the font here (canvas metrics)
   and every button label is nudged so the middle of its capitals sits on the middle of the button. */
(function () {
  var cv = document.createElement('canvas').getContext('2d'), cache = {};
  function dy(cs) {
    var f = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    if (f in cache) return cache[f];
    cv.font = f;
    var m = cv.measureText('H'), fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent, cap = m.actualBoundingBoxAscent;
    if (!(fa > 0) || !(cap > 0)) return (cache[f] = 0);
    // in a line box the content area (ascent + descent) is centred; the capitals' middle sits (fa - fd - cap) / 2 below the box middle
    return (cache[f] = (fa - fd - cap) / 2 / parseFloat(cs.fontSize));
  }
  function run() {
    [].slice.call(document.querySelectorAll(':is(.main-wrapper, .header-2026) :is(a.button, a.button-case) :is(.main-button, .main-button-case, .main-button-case-dark, .wp-text-but) > div')).forEach(function (el) {
      var v = dy(getComputedStyle(el));
      el.style.setProperty('--ds-cap-dy', (-v).toFixed(3) + 'em');
      el.classList.add('ds-cap-c');
    });
  }
  // Off (Denys 05.12, "the text in the button jumps"): it moved every label after the fonts loaded and again 3.2 s later.
  // Labels are centred by CSS now, from the first paint (global.css, "Button labels centred by CSS").
  if (false) (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { run(); setTimeout(run, 3200); });
})();

/* Denys 06.12 fluid T17: a separator dot never starts a line ("Anfrage · Beratung · Termin · Tattoo" on Leistungen broke
   before "·" at 390, so line 2 began with the dot). The space before each middle dot becomes a no-break space, so every
   "Word ·" pair stays together and the line breaks after the dot. The words are unchanged (a no-break space reads as a
   space for people and search engines). Runs before any script splits text into lines or words.
   Webflow: type the space before "·" as a no-break space (Option+Space / Shift+Space) in the heading. */
(function () {
  function run() {
    var root = document.querySelector('.main-wrapper') || document.body;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return / ·/.test(n.data) && !n.parentNode.closest('script, style, textarea, pre, code') ? 1 : 3; }
    }), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function (t) { t.data = t.data.replace(/ +·/g, ' ·'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

/* Denys 07.12 kopetzki T-K8: the big footer words "blitz" / "tattoo" come in letter by letter, rising from under their
   baseline, when the footer scrolls into view (kopetzki's footer logo). Motion tokens: --dur-in 1.2s, --e-out, --stagger.
   The word stays one word for screen readers (aria-label on the word, letters aria-hidden). Reduced motion: no animation.
   Webflow: split the two words into letter spans (or GSAP SplitText chars) + an Interaction "while scrolling into view". */
(function () {
  function run() {
    var words = document.querySelectorAll('.section-contact :is(.s-h1-contact, .s-h1.contact)');
    if (!words.length || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var i0 = 0;
    [].forEach.call(words, function (w) {
      var t = w.textContent.trim();
      if (!t || w.querySelector('.ds-ftl')) return;
      w.setAttribute('role', 'img'); w.setAttribute('aria-label', t); w.textContent = ''; // a name is only allowed on an element with a role
      for (var i = 0; i < t.length; i++) {
        var s = document.createElement('span'); s.className = 'ds-ftl'; s.setAttribute('aria-hidden', 'true');
        s.style.setProperty('--i', i0++); s.textContent = t[i]; w.appendChild(s);
      }
      w.classList.add('ds-ft-split');
    });
    var sec = document.querySelector('.section-contact');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { sec.classList.add('ds-ft-in'); io.disconnect(); } });
    }, { threshold: 0, rootMargin: '0px 0px -15% 0px' });
    io.observe(words[0]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();


// "Echte Projekte" slider (client edit 27, Denys 07.12): old and new photos mixed, another order on every visit. Three sets (Natalie's
// new photos, the client's cases, the old Webflow photos) are each shuffled, then spread evenly, so one set never runs in a row;
// the first photo is always a new one. Runs before Webflow starts the slider. Webflow: keep the file names (natali_…, case01 …).
(function () {
  var mask = document.querySelector('.cont-new.exmpl .slider-case .w-slider-mask');
  if (!mask) return;
  var sets = [[], [], []], start = [0, .4, .5];
  [].forEach.call(mask.querySelectorAll('.w-slide'), function (s) {
    var im = s.querySelector('img'), src = im ? im.getAttribute('src') || '' : '';
    sets[/natali_/.test(src) ? 0 : /case\d\d/.test(src) ? 1 : 2].push(s);
  });
  var all = [];
  sets.forEach(function (a, k) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    a.forEach(function (s, n) { all.push({ s: s, at: (n + start[k]) / a.length }); });
  });
  all.sort(function (a, b) { return a.at - b.at; });
  var end = mask.querySelector('.w-slide:last-of-type ~ :not(.w-slide)');
  all.forEach(function (x) { mask.insertBefore(x.s, end); });
})();

// Club-Karte benefit cards below 992px (client via Denys 12.12): no running row; a swipe row (club.css) with
// prev/next arrows that step one card. The loop copies Webflow added (same text as an earlier card) are marked
// .ds-rail-dup and hidden there. Above 991px nothing changes.
(function () {
  var row = document.querySelector('.section-club .stroke');
  if (!row) return;
  var seen = {}, cards = [];
  [].forEach.call(row.children, function (c) {
    if (!c.classList.contains('card-stroke')) return;
    var k = c.textContent.replace(/\s+/g, ' ').trim();
    if (seen[k]) { c.classList.add('ds-rail-dup'); c.setAttribute('aria-hidden', 'true'); } else { seen[k] = 1; cards.push(c); }
  });
  if (cards.length < 2) return;
  var en = /^\/en(\/|$)/.test(location.pathname);
  var nav = document.createElement('div');
  nav.className = 'ds-rail-nav';
  nav.innerHTML = ['prev', 'next'].map(function (d) {
    return '<button type="button" class="ds-panel__step ds-panel__step--' + d + '" aria-label="' +
      (d === 'prev' ? (en ? 'Previous' : 'Zurück') : (en ? 'Next' : 'Weiter')) + '"></button>';
  }).join('');
  row.parentNode.insertBefore(nav, row.nextSibling);
  var bp = nav.firstChild, bn = nav.lastChild;
  function at() { // index of the card that sits at the gutter now
    var pad = parseFloat(getComputedStyle(row).paddingLeft) || 0, x = row.getBoundingClientRect().left + pad, best = 0, d = 1e9;
    cards.forEach(function (c, i) { var v = Math.abs(c.getBoundingClientRect().left - x); if (v < d) { d = v; best = i; } });
    return best;
  }
  function upd() {
    var max = row.scrollWidth - row.clientWidth;
    bp.disabled = row.scrollLeft <= 2;
    bn.disabled = row.scrollLeft >= max - 2;
  }
  function go(d) {
    var i = Math.max(0, Math.min(cards.length - 1, at() + d));
    var pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    row.scrollTo({ left: row.scrollLeft + cards[i].getBoundingClientRect().left - row.getBoundingClientRect().left - pad, behavior: 'smooth' });
  }
  bp.addEventListener('click', function () { go(-1); });
  bn.addEventListener('click', function () { go(1); });
  var t = 0;
  row.addEventListener('scroll', function () { if (!t) t = requestAnimationFrame(function () { t = 0; upd(); }); }, { passive: true });
  addEventListener('resize', upd);
  upd();
})();

// Training packages + club cards (Denys 12.12): their red fill is the class .is-on, not :hover, so touch gets the same state.
// Mouse: on while the pointer is over the card. Touch/pen: a tap turns the card red (others go back), a second tap,
// a tap outside or scrolling the card off screen turns it back. Same .4s sheet animation both ways (global.css).
(function () {
  var cards = [].slice.call(document.querySelectorAll('.ds-tier, .section-club .card-stroke'));
  if (!cards.length) return;
  function set(el, on) { if (el.classList.contains('is-on') !== on) { el.classList.toggle('is-on', on); dispatchEvent(new Event('ds-cardon')); } }
  var down = null;
  cards.forEach(function (el) {
    el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') set(el, true); });
    el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') set(el, false); });
    el.addEventListener('pointerdown', function (e) { down = e.pointerType === 'mouse' ? null : { el: el, x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', function (e) {
      if (!down || down.el !== el || Math.abs(e.clientX - down.x) > 10 || Math.abs(e.clientY - down.y) > 10) return; // a swipe is a scroll, not a tap
      var on = !el.classList.contains('is-on');
      cards.forEach(function (c) { if (c !== el) set(c, false); });
      set(el, on); down = null;
    });
  });
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' && !e.target.closest('.ds-tier, .section-club .card-stroke')) cards.forEach(function (c) { set(c, false); });
  }, { passive: true });
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (!x.isIntersecting) set(x.target, false); }); });
    cards.forEach(function (el) { io.observe(el); });
  }
})();

// Booking button over a red card (Denys 08.12): html gets ds-over-red, global.css turns the button black
(function () {
  var b = document.querySelector('.header-2026 a.button.hidden-m'), t = 0;
  var red = document.querySelectorAll('.card-promotion-red, .page-bl .cms-list > .w-dyn-item:nth-child(3n + 2) .card-blog');
  var hov = document.querySelectorAll('.ds-tier, .section-club .card-stroke'); // red only under the mouse
  if (!b || !(red.length + hov.length)) return;
  function check() {
    t = 0;
    var r = b.getBoundingClientRect();
    function over(el) { var c = el.getBoundingClientRect(); return r.width > 0 && c.top < r.bottom && c.bottom > r.top && c.left < r.right && c.right > r.left; }
    var on = [].some.call(red, over) || [].some.call(hov, function (el) { return el.classList.contains('is-on') && over(el); });
    document.documentElement.classList.toggle('ds-over-red', on);
  }
  function req() { if (!t) t = requestAnimationFrame(check); }
  addEventListener('ds-cardon', req);
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); req();
})();

// Webflow-only: FAQ items added through the API have no Webflow interaction (no data-w-id).
// Same open/close as the Designer interaction (measured on the preview 08.12): 300 ms, ease (.25,.46,.45,.94),
// header turns white, white title swaps for the red one, "+" turns into a red "-".
(function () {
  function init() {
    [].slice.call(document.querySelectorAll('.qestion:not([data-w-id])')).forEach(function (q) {
      var head = q.querySelector('.wrapper-qestion'), box = q.querySelector('.wrapper-qestion-answer');
      if (!head || !box || q.__dsFaq) return;
      q.__dsFaq = 1;
      var t1 = q.querySelector('.my-qestion'), t2 = q.querySelector('.main-qestion'),
          h = q.querySelector('.line-plus'), v = q.querySelector('.line-plus-vertical'),
          line = q.querySelector('.down-line'), open = false, E = 'cubic-bezier(.25,.46,.45,.94)', T = '300ms ' + E;
      box.style.overflow = 'hidden';
      head.style.transition = 'background-color ' + T + ', color ' + T;
      if (v) v.style.transition = 'transform ' + T + ', background-color ' + T;
      if (line) line.style.transition = 'border-color ' + T;
      head.style.cursor = 'pointer';
      head.addEventListener('click', function () {
        open = !open;
        var from = box.offsetHeight, to = open ? box.scrollHeight : 0;
        box.style.transition = 'none'; box.style.height = from + 'px'; box.offsetHeight;
        box.style.transition = 'height ' + T; box.style.height = to + 'px';
        if (open) box.addEventListener('transitionend', function f() { box.removeEventListener('transitionend', f); if (open) box.style.height = 'auto'; });
        head.style.backgroundColor = open ? '#fff' : 'rgba(0,0,0,0)';
        head.style.color = open ? 'var(--red, #ea1010)' : '';
        if (t1) t1.style.display = open ? 'none' : 'block';
        if (t2) t2.style.display = open ? 'block' : 'none';
        if (h) { h.style.transition = 'opacity ' + (open ? '100ms ' : '300ms ') + E; h.style.opacity = open ? '0' : '1'; }
        if (v) { v.style.transform = open ? 'rotate(90deg)' : 'rotate(0deg)'; v.style.backgroundColor = open ? 'var(--red, #ea1010)' : '#fff'; }
        if (line) line.style.borderColor = open ? 'transparent' : 'rgba(255,255,255,.3)';
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Webflow-only: on the TEST site the blog card dates come out with German month names ("8. Dezember 2026"),
// which Date.parse can't read, so dates() left them unformatted. Map the month to English, then format per language
// like the preview does.
(function () {
  if (!document.querySelector('.page-bl .card-blog')) return;
  var en = /^\/en(\/|$)/.test(location.pathname);
  var M = { januar: 'January', februar: 'February', 'märz': 'March', maerz: 'March', april: 'April', mai: 'May', juni: 'June',
            juli: 'July', august: 'August', september: 'September', oktober: 'October', november: 'November', dezember: 'December' };
  function fix() {
    document.querySelectorAll('.page-bl .ds-blog-date:not([data-ds-d2])').forEach(function (el) {
      var s = el.textContent.trim();
      if (!s) return;
      var t = Date.parse(s);
      if (isNaN(t)) {
        // "27. Oktober 2026" or Webflow's "Oktober 27, 2026"
        var m = s.match(/^(\d{1,2})\.?\s+([A-Za-zäÄ]+)\s+(\d{4})$/), day, mon, yr;
        if (m) { day = m[1]; mon = m[2]; yr = m[3]; }
        else if ((m = s.match(/^([A-Za-zäÄ]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/))) { day = m[2]; mon = m[1]; yr = m[3]; }
        if (!mon || !M[mon.toLowerCase()]) return;
        t = Date.parse(M[mon.toLowerCase()] + ' ' + day + ', ' + yr);
        if (isNaN(t)) return;
      } else if (el.getAttribute('data-ds-d')) { el.setAttribute('data-ds-d2', '1'); return; }
      el.setAttribute('data-ds-d', '1'); el.setAttribute('data-ds-d2', '1');
      el.textContent = new Date(t).toLocaleDateString(en ? 'en-US' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
    });
  }
  fix();
  dsJob.after(fix);
  dsJob.load(fix);
})();

/* Footer credit "website by OD" (Denys 09.12, from his artakia footer): OD mark right of the copyright; on a mouse a small
   label follows the cursor over it and scrambles in. No GSAP here, so position and scramble are plain rAF. */
(function () {
  var OD = '<svg class="ds-od-logo" viewBox="0 0 170 150" aria-hidden="true"><path d="M85 0C96.16 0 107.22 1.94 117.53 5.71C127.84 9.48 137.21 15 145.1 21.97C153 28.93 159.26 37.2 163.53 46.3C167.8 55.4 170 65.15 170 75C170 84.85 167.8 94.6 163.53 103.7C159.26 112.8 153 121.07 145.1 128.03C137.21 135 127.84 140.52 117.53 144.29C107.22 148.06 96.16 150 85 150C171.42 137.34 171.42 12.66 85 0Z" fill="currentColor"/><path d="M85 0C73.84 0 62.78 1.94 52.47 5.71C42.16 9.48 32.79 15 24.9 21.97C17 28.93 10.74 37.2 6.47 46.3C2.2 55.4 0 65.15 0 75C0 84.85 2.2 94.6 6.47 103.7C10.74 112.8 17 121.07 24.9 128.03C32.79 135 42.16 140.52 52.47 144.29C62.78 148.06 73.84 150 85 150L85 0Z" fill="currentColor"/></svg>';
  function add() {
    document.querySelectorAll('.container-footer:not(.mobile) > .capptalize-aa, .container-footer.mobile .wrapper-link-footer > div').forEach(function (c) {
      // two footer rows: desktop (>=992) and .mobile (<992); each gets its own mark, level with its copyright line
      var row = c.closest('.container-footer'); if (!row || row.querySelector('.ds-od')) return;
      row.classList.add('ds-ft-credit');
      var a = document.createElement('a');
      a.className = 'ds-od'; a.href = 'https://t.me/den1design'; a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-label', 'Website by OD');
      a.setAttribute('data-cursor-text', 'website by OD'); a.innerHTML = '<span class="ds-od-by">Website by</span>' + OD; row.appendChild(a);
      var cs = getComputedStyle(c), by = a.firstChild; // label in the same type as the (c) line beside it
      ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'textTransform'].forEach(function (k) { by.style[k] = cs[k]; });
      function place() {
        if (!c.offsetParent) return;
        a.style.top = (c.getBoundingClientRect().top - row.getBoundingClientRect().top + (c.offsetHeight - a.offsetHeight) / 2).toFixed(1) + 'px';
      }
      place(); addEventListener('resize', place); dsJob.load(place);
      if (window.ResizeObserver) { var ro = new ResizeObserver(place); ro.observe(c); ro.observe(row); }
    });
    cursor();
  }
  var made = false;
  function cursor() {
    if (made || !document.querySelector('.ds-od') || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    made = true;
    var sc = document.createElement('div'); sc.className = 'ds-sc'; sc.setAttribute('aria-hidden', 'true');
    sc.innerHTML = '<div class="ds-sc-in"><span class="ds-sc-t"></span><svg viewBox="0 0 22 39" fill="none" class="ds-sc-ch"><path d="M1.875 36.875L19.375 19.375L1.875 1.875" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
    document.body.appendChild(sc);
    var t = sc.querySelector('.ds-sc-t'), mx = 0, my = 0, x = 0, y = 0, cur = null, run = 0, CH = 'XYZxy#&@0$€£';
    function scramble(to) {
      var id = ++run, n = 0, len = Math.max(to.length, t.textContent.length), steps = 18;
      (function step() {
        if (id !== run) return;
        var k = n / steps, out = '';
        for (var i = 0; i < len; i++) out += i < Math.floor(k * len) ? (to[i] || '') : (i < to.length ? CH[(Math.random() * CH.length) | 0] : '');
        t.textContent = out;
        if (n++ < steps) requestAnimationFrame(step); else t.textContent = to;
      })();
    }
    function over() {
      var el = document.elementFromPoint(mx, my), h = el && el.closest('[data-cursor-text]');
      if (h !== cur) { cur = h; sc.classList.toggle('is-on', !!h); scramble(h ? h.getAttribute('data-cursor-text') : ''); }
    }
    (function loop() { x += (mx - x) * .22; y += (my - y) * .22; sc.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; requestAnimationFrame(loop); })();
    addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; over(); }, { passive: true });
    addEventListener('scroll', over, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  dsJob.load(add);
})();

/* Studio photo sliders (Denys 09.12): the photos drift a little while the page scrolls, inside their frame
   (the img is scaled 1.12 in wf-fixes.css, so ±5% of the frame height never shows an edge). One rAF per scroll, translate only. */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var boxes, tick = false;
  function frame() {
    tick = false;
    var vh = innerHeight;
    boxes.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var p = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);
      s.style.setProperty('--ds-plx', (Math.max(-1, Math.min(1, p)) * r.height * -.05).toFixed(1) + 'px');
    });
  }
  function req() { if (!tick) { tick = true; requestAnimationFrame(frame); } }
  function init() {
    boxes = [].slice.call(document.querySelectorAll('.slider.about'));
    if (!boxes.length || (window.dsSda && dsSda(boxes))) return; // CSS scroll timeline (wf-fixes.css), off the main thread
    addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); frame();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Speed (Denys 09.12): warm the next page while the red cover plays. On hover / touch of an internal link, and at the
   click itself, the next page's HTML is requested in the background, so it is usually there when the cover ends. */
(function () {
  var done = {}, rl = document.createElement('link').relList, pf = rl && rl.supports && rl.supports('prefetch');
  function warm(a) {
    if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    var k = u.pathname + u.search; if (done[k]) return; done[k] = 1;
    if (pf) { var l = document.createElement('link'); l.rel = 'prefetch'; l.href = k; document.head.appendChild(l); }
    else if (window.fetch) fetch(k, { credentials: 'same-origin' }).catch(function () {});
  }
  function on(e) { var a = e.target && e.target.closest && e.target.closest('a[href]'); if (a) warm(a); }
  document.addEventListener('pointerover', on, { passive: true });
  document.addEventListener('touchstart', on, { passive: true });
  document.addEventListener('focusin', on);
  document.addEventListener('pointerdown', on, { passive: true });
})();

/* Walk-in Day (Denys 11.12): hero background = the client's Walk-in reel, muted, looping, inline (iOS).
   Portrait screens get the vertical 720p file, landscape a centre crop; the poster = first frame, also set as the
   CSS background, so the swap is seamless and Low Power Mode / reduced motion simply keep the still. */
(function () {
  var bg = document.querySelector('.wrapper-hero-background.serv-sub.walk-in');
  if (!bg || bg.querySelector('video')) return;
  var B = 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@3bc4c90f12adf3e66ab296083cac6e3f4a0b9f24/dist/media/', mm = window.matchMedia, pt = mm('(orientation: portrait)'), rm = mm('(prefers-reduced-motion: reduce)');
  var v = document.createElement('video');
  v.className = 'ds-hero-video';
  v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
  ['muted', 'playsinline', 'webkit-playsinline', 'loop', 'disablepictureinpicture', 'disableremoteplayback'].forEach(function (a) { v.setAttribute(a, ''); });
  v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
  if (!rm.matches) v.setAttribute('autoplay', '');
  function play() { if (rm.matches) return; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function pick() {
    var k = pt.matches ? 'v' : 'h'; if (v.getAttribute('data-k') === k) return;
    v.setAttribute('data-k', k); v.classList.remove('is-on'); v.poster = B + 'walkin-' + k + '.webp'; v.src = B + 'walkin-' + k + '.mp4'; play();
  }
  v.addEventListener('playing', function () { v.classList.add('is-on'); });
  if (getComputedStyle(bg).position === 'static') bg.style.position = 'relative';
  // The reel is 5 MB: it starts once the page itself is loaded and shown, the still (its first frame) holds the place until then
  var on = false;
  function start() { if (on) return; on = true; pick(); bg.appendChild(v); }
  dsJob.load(function () {
    if (!document.documentElement.classList.contains('ds-shutter-in') && !document.querySelector('div.ds-pre:not(.is-out)')) return start();
    document.addEventListener('ds-page-in', start, { once: true }); setTimeout(start, 8000);
  });
  if (pt.addEventListener) pt.addEventListener('change', function () { if (on) pick(); }); else if (pt.addListener) pt.addListener(function () { if (on) pick(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (!on) return; if (e[0].isIntersecting) play(); else v.pause(); }).observe(bg);
  document.addEventListener('visibilitychange', function () { if (on && !document.hidden) play(); });
})();

// Groß / Klein / Liste below 992px (Denys 12.12): Klein is hidden there (same grid as Groß, only without descriptions).
// If the page is narrowed to <992 while Klein is on, switch that grid back to Groß.
(function () {
  var mq = window.matchMedia('(max-width: 991px)');
  function fix() {
    if (!mq.matches) return;
    [].forEach.call(document.querySelectorAll('[data-layout-group][data-layout-status="small"]'), function (g) {
      var b = g.querySelector('[data-layout-button="large"]'); if (b) b.click();
    });
  }
  if (mq.addEventListener) mq.addEventListener('change', fix); else if (mq.addListener) mq.addListener(fix);
})();

// Denys 12.12: the open phone menu is marked on <html> as .ds-nav-open (set the moment Webflow flips the burger's w--open).
// The menu CSS used :has(.burger.w--open) on html/header, and every open/close then restyled the whole page (~1000 elements)
// two or three times, which stalled the close on iPhone. A class on <html> restyles only the elements its rules name.
(function () {
  var html = document.documentElement;
  var burgers = document.querySelectorAll('.header-2026 .w-nav-button');
  if (!burgers.length) return;
  function sync() {
    var open = false;
    for (var i = 0; i < burgers.length; i++) if (burgers[i].classList.contains('w--open')) open = true;
    if (html.classList.contains('ds-nav-open') !== open) html.classList.toggle('ds-nav-open', open);
  }
  var mo = new MutationObserver(sync);
  for (var i = 0; i < burgers.length; i++) mo.observe(burgers[i], { attributes: true, attributeFilter: ['class'] });
  sync();
})();

/* Call with Iryna 15.12: whole cards as links, DE + EN.
   - Home price cards (Volle Sitzung / Mittelgroße / Kleine Tattoos) → Preise.
   - Process steps «Anfrage · Beratung · Termin · Tattoo» (every page with the block): Anfrage → booking form,
     Beratung → Erstberatung, Termin → WhatsApp (form if none), Tattoo → Portfolio.
   A click on a real link inside the card keeps that link; Enter/Space open it from the keyboard. */
(function () {
  var en = /^\/en(\/|$)/.test(location.pathname);
  function link(el, href, label) {
    if (!el || !href || el.closest('a')) return;
    el.setAttribute('data-ds-href', href); el.setAttribute('role', 'link'); el.setAttribute('tabindex', '0');
    if (label) el.setAttribute('aria-label', label);
    function go() { if (/^https?:/.test(href) && href.indexOf(location.origin) !== 0) window.open(href, '_blank', 'noopener'); else location.href = href; }
    el.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; go(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  }
  var price = en ? '/en/price' : '/preise';
  document.querySelectorAll('#price .wrapper-card-price > [class^="card-price"]').forEach(function (c) {
    link(c, price); // its own text is its name
  });
  var wa = document.querySelector('a[href*="wa.me/"]');
  var form = document.getElementById('book') ? '#book' : (en ? '/en/contact#book' : '/kontakt#book');
  var to = [form, en ? '/en/services/consultation' : '/leistungen/erstberatung', wa ? wa.href : form, en ? '/en/portfolio' : '/portfolio'];
  document.querySelectorAll('.cont-text-proc').forEach(function (box) {
    var steps = box.querySelectorAll(':scope > .item-proc');
    if (steps.length !== 4) return;
    steps.forEach(function (s, i) { var h = s.querySelector('h3'); link(s, to[i]); /* its own text is its name */ });
  });
})();

// Section photos set as CSS backgrounds have no lazy loading of their own: wf-fixes.css holds them back until .ds-near,
// added here two screens ahead (PageSpeed 22.12). Same list of blocks in both places.
(function () {
  var els = [].slice.call(document.querySelectorAll('.section-price :is(.card-price, .card-price-small, .card-price-small-g, .card-price-small-second), .section-crew :is(.card-crew, .card-crew-marketer, .card-crew-third), .cont-new.shop'));
  if (!els.length) return;
  if (!window.IntersectionObserver) { els.forEach(function (e) { e.classList.add('ds-near'); }); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target.classList.add('ds-near'); } });
  }, { rootMargin: '200% 100%' });
  els.forEach(function (e) { io.observe(e); });
})();

/* Accessibility (Denys 22.12): names for things that only had a picture, a generic label or none. Nothing here changes the look. */
(function () {
  var en = /^\/en(\/|$)/.test(location.pathname);
  function all(s, f) { [].forEach.call(document.querySelectorAll(s), f); }
  all('iframe[src*="google.com/maps"]:not([title])', function (f) { f.title = en ? 'Map: Blitz Tattoo Studio Dresden' : 'Karte: Blitz Tattoo Studio Dresden'; });
  // the three quick-contact icons were all called "social link", on the DE Club-Karte page nothing at all
  all('a[aria-label="social link"], a.whatsapp:not([aria-label]), a.tell:not([aria-label]), a.mail:not([aria-label])', function (a) {
    if (!a.getAttribute('aria-label') && a.textContent.trim()) return;
    var h = a.getAttribute('href') || '';
    var n = /wa\.me|whatsapp/.test(h) ? 'WhatsApp' : /^tel:/.test(h) ? (en ? 'Call us' : 'Anrufen') : /^mailto:/.test(h) ? 'E-Mail' : '';
    if (n) a.setAttribute('aria-label', n);
  });
  all('a[aria-label$="back to hero"], a.fixed-arrow:not([aria-label])', function (a) { a.setAttribute('aria-label', en ? 'Back to top' : 'Nach oben'); });
  // the page's footer landmark is the red bar outside <main>; the contact block inside <main> is a named region
  all('.page-wrapper > .footer:not([role])', function (f) { f.setAttribute('role', 'contentinfo'); });
  all('.section-contact[role="contentinfo"]', function (s) { s.setAttribute('role', 'region'); s.setAttribute('aria-label', en ? 'Contact' : 'Kontakt'); });
  // the EN logo link has no text and an empty alt
  all('a.brand:not([aria-label])', function (a) { var i = a.querySelector('img'); if (!a.textContent.trim() && !(i && i.alt)) a.setAttribute('aria-label', 'Blitz Tattoo – ' + (en ? 'Home' : 'Startseite')); });
  // home: the line under the page title comes straight after the h1, so it is a second-level heading
  all('h3.text-size-m-22.s-h3', function (h) { h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); });
  // section titles hidden in Webflow: without them the outline jumps from h1 to h3. After the layout scripts, which look for hidden titles
  dsJob.after(function () { all('.main-wrapper h2.hidden', function (h) { if (h.textContent.trim()) h.classList.add('ds-sr'); }); });
  // Webflow names every lightbox link "open lightbox"; a link with its own text goes by that text
  function box() { all('a.w-lightbox[aria-label="open lightbox"]', function (a) { if (a.textContent.trim()) a.removeAttribute('aria-label'); }); }
  if (window.jQuery) jQuery(function () { setTimeout(box); }); // after Webflow's own ready
  dsJob.load(box);
})();

// Voucher cards -> message form (Denys 24.12): /kontakt?karte=gutschein#book writes the chosen card into the message field.
// The parameter then leaves the address, so links to #book on this page stay in-page links. A text already there is never replaced.
(function () {
  var m = /[?&]karte=(gutschein|deposit)(?=&|$)/.exec(location.search);
  if (!m) return;
  var en = /^\/en(\/|$)/.test(location.pathname);
  var f = document.querySelector('#book form [name="Enter-a-few-words-about-your-future-tattoo"]');
  if (f && !f.value) f.value = m[1] === 'gutschein'
    ? (en ? 'Order a gift voucher, amount in €: ' : 'Gutschein bestellen, Betrag in €: ')
    : (en ? 'Order a prepaid card, amount in €: ' : 'Depositkarte bestellen, Betrag in €: ');
  history.replaceState(history.state, '', location.pathname + location.hash);
})();
