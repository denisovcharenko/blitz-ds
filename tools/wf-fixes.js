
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
  document.addEventListener('DOMContentLoaded', fix);
  window.addEventListener('load', fix);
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
      place(); addEventListener('resize', place); addEventListener('load', place);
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
  addEventListener('load', add);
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
    if (!boxes.length) return;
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

/* NOTE: copy also placed in blitz-ds.js before the hero split (order matters) */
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
  pick(); bg.appendChild(v);
  if (pt.addEventListener) pt.addEventListener('change', pick); else if (pt.addListener) pt.addListener(pick);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (e[0].isIntersecting) play(); else v.pause(); }).observe(bg);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) play(); });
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

/* NOTE: copy also placed in blitz-ds.js before the hero split (order matters) */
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

