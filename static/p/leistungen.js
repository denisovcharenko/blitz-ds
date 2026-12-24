var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// Leistungen: the card descriptions carry hard line breaks typed for the old card width.
// Each break becomes a space; the words stay. In Webflow, delete those breaks in the Designer instead.
(function () {
  function init() {
    document.querySelectorAll('.card-serv-new .text-size-16 br').forEach(function (br) {
      br.replaceWith(document.createTextNode(' '));
    });
  }

  // Related-services row: pinned while the page scrolls, the cards travel left instead of down. Desktop only.
  function pinRows() {
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    document.querySelectorAll('.grid-serv.page-tst').forEach(function (row) {
      var stage = row.parentElement, sec = stage.closest('.section');
      if (!sec || row.children.length < 4) return;
      row.classList.add('ds-hrow'); stage.classList.add('ds-hstage'); sec.classList.add('ds-hsec');
      var dist = 0;
      function size() {
        var last = row.lastElementChild;
        dist = Math.max(0, last.offsetLeft + last.offsetWidth - row.clientWidth);
        sec.style.height = 'calc(100vh + ' + dist + 'px)';
        move();
      }
      // Eased toward the scroll target every frame, so wheel steps glide instead of jumping
      var cur = 0, raf = 0, ease = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : .14;
      function target() { return Math.min(1, Math.max(0, -sec.getBoundingClientRect().top / (dist || 1))) * dist; }
      function frame() {
        var t = target();
        cur += (t - cur) * ease;
        if (Math.abs(t - cur) < .3) cur = t;
        row.style.transform = 'translate3d(' + (-cur).toFixed(2) + 'px,0,0)';
        raf = cur === t ? 0 : requestAnimationFrame(frame);
      }
      function move() { if (!raf) raf = requestAnimationFrame(frame); }
      row.style.position = 'relative';
      size();
      cur = target(); row.style.transform = 'translate3d(' + (-cur) + 'px,0,0)';
      window.addEventListener('scroll', move, { passive: true });
      window.addEventListener('resize', size);
    });
  }
  function start() { init(); pinRows(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Leistungen / Services hero, trial: the user's clip (hand tattooing an angel) loops behind the hero text, over the
// existing photo (which stays as the poster / fallback). Muted, inline, no controls; skipped with reduced motion or
// data saver. Decorative only. On Webflow this becomes a native Background Video element (or files hosted with the layer).
(function () {
  var VIDEO = false; // Denys 07.12: the photo (img_7413, studio) instead of the clip; true brings the clip back
  if (!VIDEO) return;
  var bg = document.querySelector('.section.hero-serv .wrapper-hero-background');
  if (!bg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  // Locally the files sit in /_ds/; on Webflow next to this layer on jsDelivr (dist/media/), found from the
  // site-wide blitz-ds.js script tag so the pinned version is the same.
  var own = document.querySelector('script[src*="/blitz-ds@"][src$="/blitz-ds.js"]');
  var base = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname) ? '/_ds/' : 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/media/';
  if (!base) return;
  var v = document.createElement('video');
  v.className = 'ds-hero-video'; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  v.preload = 'auto'; v.poster = base + 'hero-ink-poster.jpg';
  [['hero-ink.mp4', 'video/mp4'], ['hero-ink.webm', 'video/webm']].forEach(function (f) {
    var s = document.createElement('source'); s.src = base + f[0]; s.type = f[1]; v.appendChild(s);
  });
  v.addEventListener('playing', function () { v.classList.add('is-on'); }, { once: true });
  bg.insertBefore(v, bg.firstChild);
  bg.classList.add('ds-has-video');
  var p = v.play(); if (p && p.catch) p.catch(function () {});
  new IntersectionObserver(function (e) {
    if (e[0].isIntersecting) { var q = v.play(); if (q && q.catch) q.catch(function () {}); } else v.pause();
  }).observe(bg);
})();

/* /leistungen offer grid: reveal each row once as it scrolls in (CSS in leistungen.css). */
(function () {
  var grid = document.querySelector('.section.offer .grid-serv');
  if (!grid || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  grid.classList.add('ds-rv');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -12% 0px' });
  [].forEach.call(grid.children, function (c) { io.observe(c); });
})();

/* Scar cover-up card (Denys 07.12): the hover of that page's hero. The scar photo lies under the tattoo photo; on hover the tattoo
   wipes off along the arm and comes back on leaving (inner.css). Runs before the drift below, so both photos drift together. */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var touch = !matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.querySelectorAll('.card-serv-new:is([href*="narben-cover-up"], [href*="scar-cover-up"]) .bg-card-serv').forEach(function (box) {
    var tat = box.querySelector('img[src*="natali_scar_img_0248"]');
    if (!tat) return;
    var scar = tat.cloneNode(false);
    scar.alt = ''; scar.removeAttribute('srcset'); scar.removeAttribute('sizes'); scar.setAttribute('aria-hidden', 'true'); scar.src = __dsB+'client/natali/natali_scar_aligned_before.webp';
    scar.classList.add('ds-scar-under'); box.insertBefore(scar, tat);
    // where the tattoo starts and ends on the wipe's line, for the part of the photo the card shows (as in scar.js)
    var IW = 1086, IH = 1448, DX = .5934, DY = .8049, FROM = 480, TO = 1410;
    function measure() {
      var w = tat.offsetWidth, h = tat.offsetHeight, k = Math.max(w / IW, h / IH);
      if (!w || !h) return;
      var p = getComputedStyle(tat).objectPosition.split(' ').map(function (v) { return /%$/.test(v) ? parseFloat(v) / 100 : .5; });
      var x = (w - IW * k) * p[0], y = (h - IH * k) * p[1], len = w * DX + h * DY;
      function at(t) { return (t * k + x * DX + y * DY) / len * 100; }
      box.style.setProperty('--sp0', Math.max(0, at(FROM)).toFixed(2) + '%');
      box.style.setProperty('--sp1', Math.min(112, at(TO) + 12).toFixed(2) + '%');
    }
    function ready() { measure(); box.classList.add('ds-scar-card'); if (touch) cycle(); }
    // Touch screens have no hover (Denys 09.12): while the card is on screen it shows the scar and the tattoo in turn
    // (tattoo 3.2 s, scar 1.6 s), the same wipe as the mouse hover
    function cycle() {
      var seen = false, T;
      if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: .4 }).observe(box); else seen = true;
      (function tick() {
        var scarOn = box.classList.contains('is-scar');
        T = setTimeout(function () { if (seen) box.classList.toggle('is-scar'); tick(); }, scarOn ? 1600 + 1200 : 3200);
      })();
    }
    if (window.ResizeObserver) new ResizeObserver(measure).observe(tat); else addEventListener('resize', measure);
    // the hover waits for the scar photo, so it never uncovers an empty frame
    if (scar.complete && scar.naturalWidth) ready(); else scar.addEventListener('load', ready, { once: true });
  });
})();

/* Leistungen list (client edit 32, 2026-12-02): each card photo drifts inside its frame while the page scrolls. */
(function () {
  var imgs = [].slice.call(document.querySelectorAll('.section.offer .card-serv-new .bg-card-serv img'));
  if (!imgs.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.dsSda && dsSda(imgs.map(function (im) { return im.parentElement; }))) return; // CSS scroll timeline (leistungen.css), off the main thread
  var ticking = false;
  function frame() {
    ticking = false;
    var vh = innerHeight;
    imgs.forEach(function (im) {
      var box = im.parentElement.getBoundingClientRect();
      var p = (box.top + box.height / 2 - vh / 2) / (vh / 2 + box.height / 2); // -1 … 1 across the screen
      im.style.setProperty('--py', (Math.max(-1, Math.min(1, p)) * box.height * -.1).toFixed(1) + 'px');
    });
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); frame();
  if (window.ResizeObserver) new ResizeObserver(frame).observe(document.body); // content loaded late: place it at once, not on the first scroll (Denys 2026-12-07)
})();

// Training page (Denys 07.12): while the red offer is under the header, html gets ds-over-offer (service.css turns the red booking button black)
(function () {
  var offer = document.querySelector('.ds-offer'), io;
  if (!offer || !window.IntersectionObserver) return;
  function watch() {
    if (io) io.disconnect();
    io = new IntersectionObserver(function (es) {
      document.documentElement.classList.toggle('ds-over-offer', es[es.length - 1].isIntersecting);
    }, { rootMargin: '-20px 0px ' + (62 - window.innerHeight) + 'px 0px' }); // the band the button stands in
    io.observe(offer);
  }
  watch(); window.addEventListener('resize', watch);
})();

// Before / after pairs (client 24.12; service.css): the divider follows the mouse or the finger, arrow keys move it too. Touch: a sideways
// drag moves it, an up/down one scrolls the page (touch-action: pan-y). Each card shows "before" first and opens to the middle once, on screen.
(function () {
  var en = /^\/en(\/|$)/.test(location.pathname), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var T = en ? ['Before', 'After', 'Compare before and after'] : ['Vorher', 'Nachher', 'Vorher und nachher vergleichen'];
  document.querySelectorAll('.cont-exmp > .wp-exmp').forEach(function (card, n) {
    var arrow = card.querySelector(':scope > .arrow-exmpl'), pics = card.querySelectorAll(':scope > .wp-im-exmp');
    if (!arrow || pics.length !== 2) return;
    pics.forEach(function (p, i) {
      var t = document.createElement('span'), img = p.querySelector('img');
      t.className = 'ds-ba-tag'; t.textContent = T[i]; p.appendChild(t);
      if (img && img.srcset) img.sizes = Math.ceil(img.getBoundingClientRect().width || card.clientWidth) + 'px'; // Webflow asks for the full screen's width
    });
    var range = document.createElement('input'), line = document.createElement('div');
    range.type = 'range'; range.min = 0; range.max = 100; range.value = 50; range.className = 'ds-ba-range'; range.setAttribute('aria-label', T[2]);
    line.className = 'ds-ba-line';
    line.innerHTML = '<span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M7.5 5.5 3 10l4.5 4.5M12.5 5.5 17 10l-4.5 4.5"/></svg></span>';
    card.appendChild(range); card.appendChild(line);

    var now = 50, goal = 50, raf = 0, touched = false;
    function paint() { card.style.setProperty('--p', now.toFixed(2) + '%'); }
    function step() {
      now += (goal - now) * .3;
      if (Math.abs(goal - now) < .1) now = goal;
      paint(); raf = now === goal ? 0 : requestAnimationFrame(step);
    }
    function to(v) { touched = true; goal = Math.max(0, Math.min(100, v)); range.value = Math.round(goal); if (calm) { now = goal; paint(); } else if (!raf) raf = requestAnimationFrame(step); }
    function at(e) { var r = card.getBoundingClientRect(); to((e.clientX - r.left) / r.width * 100); }
    range.addEventListener('input', function () { to(+range.value); });

    var id = null, x0, y0, drag;
    card.addEventListener('pointerdown', function (e) {
      if (e.button || id !== null) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; drag = e.pointerType === 'mouse';
      if (drag) { e.preventDefault(); card.setPointerCapture(id); card.classList.add('ds-ba-on'); at(e); }
    });
    card.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0);
      if (!drag && dx > 4 && dx > dy) { drag = true; card.classList.add('ds-ba-on'); } // a finger may be starting a scroll: wait for it to go sideways
      if (drag) at(e);
    });
    function end(e) { if (e.pointerId !== id) return; id = null; card.classList.remove('ds-ba-on'); if (e.type === 'pointerup') at(e); } // a tap moves it as well
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
    card.addEventListener('dragstart', function (e) { e.preventDefault(); });

    if (calm || !window.IntersectionObserver || card.getBoundingClientRect().top < innerHeight) return;
    now = 100; paint();
    var io = new IntersectionObserver(function (es) {
      if (!es[es.length - 1].isIntersecting) return;
      io.disconnect();
      var t0 = 0, wait = (n % 4) * 120;
      requestAnimationFrame(function open(t) {
        if (touched) return;
        t0 = t0 || t;
        var k = Math.max(0, Math.min(1, (t - t0 - wait) / 1200));
        now = 100 - 50 * (1 - Math.pow(1 - k, 4)); paint();
        if (k < 1) requestAnimationFrame(open);
      });
    }, { threshold: .5 });
    io.observe(card);
  });
})();

// Erstberatung / Consultation, the five large words: the row nearest the middle of the screen is lit, the rest wait in the
// dark. Only while the block is on screen, so at rest all text keeps its full contrast.
(function () {
  var list = document.querySelector('.ds-ask');
  if (!list || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var rows = [].slice.call(list.children), on = null, raf = 0, seen = false;
  function paint() {
    raf = 0;
    var mid = innerHeight / 2, best = null, d = Infinity;
    rows.forEach(function (r) { var b = r.getBoundingClientRect(), k = Math.abs((b.top + b.bottom) / 2 - mid); if (k < d) { d = k; best = r; } });
    if (best === on) return;
    if (on) on.classList.remove('is-on');
    (on = best).classList.add('is-on');
  }
  function kick() { if (seen && !raf) raf = requestAnimationFrame(paint); }
  new IntersectionObserver(function (e) {
    seen = e[e.length - 1].isIntersecting;
    list.classList.toggle('is-live', seen);
    kick();
  }, { rootMargin: '-15% 0px' }).observe(list);
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
})();
