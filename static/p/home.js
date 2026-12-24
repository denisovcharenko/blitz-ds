var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// Hero promises as a fact row: four items on the column grid, numbered, no motion.
// The items are moved, not copied, so the page text is unchanged.
(function () {
  function init() {
    var items = document.querySelectorAll('.section-hero .item-hero');
    if (!items.length) return;
    var row = document.createElement('div');
    row.className = 'ds-facts';
    items[0].parentNode.insertBefore(row, items[0]);
    items.forEach(function (item) {
      item.querySelectorAll('br').forEach(function (br) { br.replaceWith(' '); });
      row.appendChild(item);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Termin Reservierung as a step timeline: the line fills while the block scrolls past the middle of the screen,
// every step the line has reached is lit, the leading one is full strength. Without this script the steps stay as they are.
(function () {
  function init() {
    var root = document.querySelector('.section.gl-pad.dark .divtimeline');
    if (!root) return;
    var steps = Array.prototype.slice.call(root.querySelectorAll(':scope > .divstep'));
    if (steps.length < 2) return;

    var line = document.createElement('div');
    var fill = document.createElement('div');
    line.className = 'ds-tl-line';
    fill.className = 'ds-tl-fill';
    line.setAttribute('aria-hidden', 'true');
    line.appendChild(fill);
    root.appendChild(line);

    // The number already in each step's heading is shown on its marker; the heading copy stays for readers.
    var markers = steps.map(function (step, i) {
      var num = step.querySelector('.divstep__head > p:first-child');
      var m = document.createElement('div');
      m.className = 'ds-tl-marker';
      m.setAttribute('aria-hidden', 'true');
      m.textContent = num ? num.textContent.trim() : String(i + 1).padStart(2, '0');
      if (num) num.classList.add('ds-sr');
      step.insertBefore(m, step.firstChild);
      return m;
    });
    root.classList.add('ds-tl');

    var reduce = matchMedia('(prefers-reduced-motion: reduce)');
    var centers = [], top = 0, span = 0, current = -2;

    function measure() {
      var base = root.getBoundingClientRect().top;
      centers = markers.map(function (m) { var r = m.getBoundingClientRect(); return r.top + r.height / 2 - base; });
      top = centers[0];
      span = centers[centers.length - 1] - top;
      line.style.top = top + 'px';
      line.style.height = span + 'px';
    }

    function setCurrent(index) {
      if (index === current) return;
      current = index;
      steps.forEach(function (step, i) {
        step.setAttribute('data-status', index >= 0 && i <= index ? 'active' : 'inactive');
        step.toggleAttribute('data-current', i === index);
      });
    }

    function update() {
      if (reduce.matches) { fill.style.transform = 'scaleY(1)'; setCurrent(steps.length - 1); return; }
      var mark = innerHeight * 0.5 - root.getBoundingClientRect().top; // activation line, in the timeline's own coordinates
      var p = span > 0 ? Math.min(Math.max((mark - top) / span, 0), 1) : 1;
      fill.style.transform = 'scaleY(' + p + ')';
      var index = -1;
      centers.forEach(function (c, i) { if (mark + 0.5 >= c) index = i; });
      setCurrent(index);
    }

    var queued = false;
    function onScroll() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; update(); });
    }
    function refresh() { measure(); update(); }

    refresh();
    // the steps are dimmed only while the reader is near the block; before that the text stays at full strength
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { root.classList.toggle('ds-tl-on', es[es.length - 1].isIntersecting); }, { rootMargin: '60% 0px' }).observe(root);
    else root.classList.add('ds-tl-on');
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', refresh);
    dsJob.load(refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    if (reduce.addEventListener) reduce.addEventListener('change', refresh);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();


// EN hero: the address is plain text in the markup; make it the same map link as on the DE page
(function () {
  function init() {
    var el = document.querySelector('.section-hero .cont-hero-map > div.capptalize-aa');
    if (!el) return;
    var a = document.createElement('a');
    a.className = el.className;
    a.href = 'https://www.google.com/maps?ll=51.010576,13.692511&z=20&t=m&hl=uk&gl=PL&mapclient=embed&cid=1829539260246909949';
    a.target = '_blank';
    a.rel = 'noopener';
    while (el.firstChild) a.appendChild(el.firstChild);
    el.parentNode.replaceChild(a, el);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Home hero, trial: a looping tattoo close-up behind the hero text, over the existing photo (which stays as the
// poster / fallback). Muted, inline, no controls; skipped with reduced motion or data saver. Decorative only.
// On Webflow this becomes a native Background Video element (or the files hosted with the layer).
// 2026-11-12, trial 2: the user's own clip (hand tattooing the angel on the shoulder, ds/hero-ink.*). The first
// clip (hero-video.*) now runs behind the FAQ. Set VIDEO = false to go back to the photo.
(function () {
  var VIDEO = true; // client edit 11 (2026-12-02): the Leistungen clip runs in the home hero too; the preloader lands on its first frame (home.css)
  if (!VIDEO) return;
  var bg = document.querySelector('.section-hero .wrapper-hero-background');
  if (!bg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  // Locally the files sit in /_ds/; on Webflow next to this layer on jsDelivr (dist/media/), found from the
  // site-wide blitz-ds.js script tag so the pinned version is the same.
  var own = document.querySelector('script[src*="/blitz-ds@"][src$="/blitz-ds.js"]');
  var base = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname) ? '/_ds/' : 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/media/';
  if (!base) return;
  var v = document.createElement('video');
  v.className = 'ds-hero-video'; v.muted = true; v.loop = true; v.playsInline = true;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  // Denys 11.12: the studio clip (was on Über uns) runs here now, the ink clip moved to Über uns. Portrait screens get the 9:16 file.
  var tall = matchMedia('(max-aspect-ratio: 1/1)');
  function src(x) { return __dsB + 'client/video/about-hero-' + (tall.matches ? 'tall' : 'wide') + x; }
  v.preload = 'auto'; v.poster = src('-first.jpg'); // the clip itself (3 MB) is asked for in start(): the first screen loads without it (PageSpeed 22.12)
  if (tall.addEventListener) tall.addEventListener('change', function () { v.classList.remove('is-on'); v.poster = src('-first.jpg'); if (started) v.src = src('.mp4'); if (started && seen) play(); });
  v.addEventListener('playing', function () { v.classList.add('is-on'); setTimeout(function () { bg.classList.add('ds-clip-in'); }, 1250); }, { once: true });
  bg.insertBefore(v, bg.firstChild);
  // Denys 07.12: first the still (frame 0 of the clip), then the clip. It loads behind the preloader / shutter but starts only
  // once the page shows, so it fades in over the same picture. If it cannot play, the still simply stays.
  var started = false, seen = true;
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function start() { if (started) return; started = true; v.src = src('.mp4'); if (seen) play(); }
  if (document.documentElement.classList.contains('ds-shutter-in') || document.querySelector('div.ds-pre:not(.is-out)')) {
    document.addEventListener('ds-page-in', start, { once: true }); setTimeout(start, 8000);
  } else start();
  // pause when the hero is off screen
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (!started) return; if (seen) play(); else v.pause(); }).observe(bg);
})();

// Home FAQ: the tattoo close-up loop (same files as the old hero trial) as a dimmed background behind the questions.
// Muted, inline, no controls, plays only while the section is on screen; skipped with reduced motion or data saver.
(function () {
  var sec = document.querySelector('.section-faq');
  if (!sec || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  // Locally the files sit in /_ds/; on Webflow next to this layer on jsDelivr (dist/media/), found from the
  // site-wide blitz-ds.js script tag so the pinned version is the same.
  var own = document.querySelector('script[src*="/blitz-ds@"][src$="/blitz-ds.js"]');
  var base = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname) ? '/_ds/' : 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/media/';
  if (!base) return;
  var wrap = document.createElement('div');
  wrap.className = 'ds-faq-bg'; wrap.setAttribute('aria-hidden', 'true');
  var v = document.createElement('video');
  v.className = 'ds-faq-video'; v.muted = true; v.loop = true; v.playsInline = true;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  v.preload = 'metadata';
  function fill() { v.poster = base + 'hero-video-poster.jpg'; [['hero-video.mp4', 'video/mp4'], ['hero-video.webm', 'video/webm']].forEach(function (f) {
    var s = document.createElement('source'); s.src = base + f[0]; s.type = f[1]; v.appendChild(s);
  }); }
  // the files are asked for two screens ahead, not with the page (PageSpeed 22.12)
  var fio = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { fio.disconnect(); fill(); } }, { rootMargin: '200% 0px' });
  fio.observe(sec);
  v.addEventListener('playing', function () { v.classList.add('is-on'); });
  wrap.appendChild(v);
  sec.insertBefore(wrap, sec.firstChild);
  sec.classList.add('ds-has-faq-video');
  new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
  }, { rootMargin: '200px 0px' }).observe(sec);
})();

// Blocks 2 and 3 (Über uns slider, works slider): the photo frame opens from a thin line across its middle the first
// time it comes into view (after a reference video from the user, 2026-11-13). The photo inside settles from a
// slight zoom. Below the first screen only, once per page view; reduced motion skips it.
(function () {
  if (!window.dsMotion || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; }
  var masks = [].slice.call(document.querySelectorAll('.section-about-us .w-slider-mask, .section-case:is(.home, .eng) .w-slider-mask'))
    .filter(function (m) { return m.getBoundingClientRect().top > innerHeight; });
  if (!masks.length) return;
  window.dsMotion.then(function (g) {
    // Denys 07.12: the works slider is hidden behind the mosaic; GSAP re-inserts every hidden photo into the page to measure it
    // (1 s of blocked page during the preloader), so only sliders that are really shown
    masks = masks.filter(function (m) { return m.getClientRects().length; });
    masks.forEach(function (m) {
      m.style.clipPath = 'inset(50% 0% 50% 0%)';
      g.set(m.querySelectorAll('.wrapper-image-slide'), { scale: T('irZoom', 1.25), transformOrigin: '50% 50%' });
    });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var m = e.target.__dsMask, pics = m.querySelectorAll('.wrapper-image-slide'), d = T('irDur', 1.1);
        // one number (the gap above and below the middle, in %) written into clip-path every frame: tweening the
        // clip-path string directly goes wrong, the browser shortens 'inset(50% 0% 50% 0%)'
        var o = { v: 50 }, draw = function () { m.style.clipPath = 'inset(' + o.v + '% 0% ' + o.v + '% 0%)'; };
        g.timeline()
          .to(o, { v: 49.85, duration: .12, ease: 'power2.out', onUpdate: draw }) // the line, only a flash
          .to(o, { v: 0, duration: d, ease: 'expo.out', onUpdate: draw, onComplete: function () { m.style.clipPath = ''; } }) // opens at once, settles slowly
          .to(pics, { scale: 1, duration: d + .3, ease: 'expo.out', clearProps: 'transform,transformOrigin' }, '<');
      });
    }, { threshold: 0, rootMargin: '0px 0px -12% 0px' }); // starts as soon as the frame is in the screen (user: no wait)
    // watch the slider, not the clipped mask (a clipped box counts as out of view)
    masks.forEach(function (m) { var w = m.parentElement; w.__dsMask = m; io.observe(w); });
  });
})();

/* Works block → mosaic (variant 26). Built from the Webflow slider images, which stay in the DOM (hidden) for SEO.
   Runs at script time (before DOMContentLoaded) so the global lightbox picks up `.ds-mos > figure`. */
(function () {
  var sec = document.querySelector('.section-case:is(.home, .eng)');
  if (!sec || sec.querySelector('.ds-mos')) return;
  var imgs = [].slice.call(sec.querySelectorAll('.slider-case .w-slide img'));
  if (imgs.length < 9) return;
  // Ira's newest works first (edit 16, call 2026-12-02): picked by file name, so a reordered slider keeps them;
  // The last two replace the raccoon and the monkey (client 24.12).
  // a name that is missing falls back to the earlier pick (slide index).
  var PICK = ['natali_main_img_8582', 'natali_other_img_3794', 'natali_other_img_7654', 'natali_main_dsc05133',
              'natali_main_img_5428', 'natali_other_img_3407', 'nataly-himmelstor-treppe-home', 'blitz-frauengesichter-bauch-home'];
  var OLD = [9, 21, 22, 19, 20, 14, 10, 13];
  PICK = PICK.map(function (name, i) {
    for (var k = 0; k < imgs.length; k++) if ((imgs[k].getAttribute('src') || '').indexOf(name) > -1) return k;
    return OLD[i];
  });
  var AREA = ['1/1/3/3', '1/3/2/4', '1/4/2/5', '1/5/3/7', '2/3/4/5', '3/1/4/2', '3/2/4/3', '3/5/4/6'];
  var more = sec.querySelector('.wrapper-work-button > a.button');
  var m = document.createElement('div');
  m.className = 'ds-mos';
  PICK.forEach(function (n, i) {
    var src = imgs[n] || imgs[i], f = document.createElement('figure'), im = document.createElement('img');
    im.loading = 'lazy'; im.decoding = 'async'; im.alt = src.alt || ''; im.setAttribute('sizes', '(max-width: 767px) 50vw, 34vw'); // before the address: or the full-width file loads first and is thrown away
    if (src.getAttribute('srcset')) im.setAttribute('srcset', src.getAttribute('srcset')); im.src = src.getAttribute('src');
    f.style.gridArea = AREA[i]; f.appendChild(im); m.appendChild(f);
  });
  if (more) {
    var go = document.createElement('a');
    go.className = 'ds-mos-go'; go.href = more.getAttribute('href');
    if (more.target) go.target = more.target;
    go.innerHTML = '<span>' + (more.textContent || '').trim() + '</span><i aria-hidden="true">↗</i>';
    m.appendChild(go);
  }
  // deterministic scatter so the layout doesn't jump between visits
  var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 - .5; }
  [].forEach.call(m.children, function (c) {
    c.style.setProperty('--dx', Math.round(rnd() * 700)); c.style.setProperty('--dy', Math.round(rnd() * 420)); c.style.setProperty('--r', Math.round(rnd() * 40));
  });
  sec.querySelector('.container-case').appendChild(m);
  sec.classList.add('ds-mos-on');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { m.style.setProperty('--p', 1); return; }
  // Parallax inside the frames (Denys 07.12), only once the tiles have settled (--p = 1): --q runs 0 → 1 from that moment until the
  // mosaic has left the screen, and each photo slides in its own fixed frame. --s = the tile's own speed, so neighbours differ.
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var SPEED = [1, .6, .9, .7, 1, .6, 1, .8];
  [].forEach.call(m.querySelectorAll('figure'), function (f, i) { f.style.setProperty('--s', SPEED[i % SPEED.length]); });
  m.classList.add('ds-mos-px');
  // Photos load a screen and a half ahead and are decoded before they arrive, so none pops in mid-motion (client 12.12, phone lag).
  var imgsM = [].slice.call(m.querySelectorAll('img'));
  function warm() { imgsM.forEach(function (im) { im.loading = 'eager'; if (im.decode) im.decode().catch(function () {}); }); }
  if ('IntersectionObserver' in window) {
    var wio = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { wio.disconnect(); warm(); } }, { rootMargin: '0px 0px 150% 0px' });
    wio.observe(m);
  } else warm();
  // Client 12.12: on a phone the tiles lagged behind a normal-speed scroll (the motion was computed on the main thread every
  // frame). Where the browser has scroll timelines (Safari 26+, Chrome) the same motion runs in CSS on the compositor (home.css
  // ".ds-sda", dsSda in blitz-ds.js): same ranges as below, nothing to compute per frame.
  if (window.dsSda && dsSda(m)) return;
  var tick = 0, near = true;
  function upd() {
    tick = 0;
    var r = m.getBoundingClientRect(), k = innerWidth < 768 ? .4 : 1;
    var p = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight * .6))); // whole once its top is at 40% of the screen (was 15%; user, 2026-11-19: "трішки раніше")
    var from = innerHeight * .4, q = Math.max(0, Math.min(1, (from - r.top) / (from + r.height)));
    m.style.setProperty('--p', p.toFixed(3)); m.style.setProperty('--q', q.toFixed(4));
  }
  function setup() { m.style.setProperty('--k', innerWidth < 768 ? .4 : 1); m.style.setProperty('--px', T('mosPx', 22) / 100); upd(); }
  // older browsers: work only while the mosaic is near the screen
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { near = es[0].isIntersecting; if (near) upd(); }, { rootMargin: '25% 0px' }).observe(m);
  addEventListener('scroll', function () { if (near && !tick) { tick = 1; requestAnimationFrame(upd); } }, { passive: true });
  addEventListener('resize', setup); document.addEventListener('ds-tune', setup); setup();
  if (window.ResizeObserver) new ResizeObserver(upd).observe(document.body); // content above loaded late: place it at once, not on the first scroll
})();

/* Home services block: cursor tilt (desktop, hover devices only). The flip itself is CSS. */
(function () {
  if (!window.matchMedia('(hover: hover)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  [].forEach.call(document.querySelectorAll('.ds-hsv-c'), function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.classList.add('is-mv');
      c.style.setProperty('--ry', ((x - .5) * 12).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
      c.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    });
    c.addEventListener('pointerleave', function () { c.classList.remove('is-mv'); c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
})();
