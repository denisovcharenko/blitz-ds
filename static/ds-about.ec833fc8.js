var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// The "Mehr über uns" texts start with a run of non-breaking spaces, once used as a visual indent.
// Only that whitespace goes: the words stay. In Webflow, delete those spaces in the Designer instead.
(function () {
  function init() {
    // Same habit in the Approach subheads: runs of spaces between the words become one.
    document.querySelectorAll('.item-approach h3').forEach(function (el) {
      el.childNodes.forEach(function (node) {
        if (node.nodeType === 3) node.textContent = node.textContent.replace(/[\s\u00a0]+/g, ' ');
      });
    });
    document.querySelectorAll('.wp-h-more h2, .wp-p-more-sec p').forEach(function (el) {
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (var node = walker.nextNode(); node; node = walker.nextNode()) {
        var text = node.textContent.replace(/^[\s ]+/, '');
        node.textContent = text;
        if (text) break;
      }
    });

    // Reviews: the live Google widget from Home, so both pages show the same reviews.
    // In Webflow: paste the Home embed into this block and delete the three static cards.
    var rev = document.querySelector('.cont-card-rev');
    if (rev && !rev.querySelector('.code-embed-2')) {
      var box = document.createElement('div');
      box.className = 'code-embed-2 w-embed w-script';
      var s = document.createElement('script');
      s.defer = true; s.async = true;
      s.src = 'https://cdn.trustindex.io/loader.js?9cc04a779377562b4a7644e65e6';
      box.appendChild(s);
      rev.insertBefore(box, rev.firstChild);
      rev.classList.add('has-google');
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* "Inside Blitz Tattoo Studio" (Denys 04.12, stronger 07.12): parallax inside the frames, like the Home mosaic. A frame
   (.wp-im-studio) never moves; its photo is taller and slides while --q runs 0 → 1. It starts once the row has come in
   (its top at 80% of the screen) and ends when the row has left. --s = the photo's own speed, so neighbours differ. */
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var g = document.querySelector('.cont-new.studio .grid-studio');
  var fr = g ? [].slice.call(g.querySelectorAll('.wp-im-studio')) : [];
  if (!fr.length) return;
  function T(k, d) { var o = window.dsTune; return o && typeof o[k] === 'number' ? o[k] : d; } // local settings panel only
  var SPEED = [1, .6, .9, .7, .7, 1, .6];
  fr.forEach(function (f, i) { f.style.setProperty('--s', SPEED[i % SPEED.length]); });
  g.classList.add('ds-st-px');
  var tick = false;
  function frame() {
    tick = false;
    var from = innerHeight * .8;
    g.style.setProperty('--px', T('stPx', 22) / 100);
    // read all, then write all
    fr.map(function (f) { var r = f.getBoundingClientRect(); return Math.max(0, Math.min(1, (from - r.top) / (from + r.height))); })
      .forEach(function (q, i) { fr[i].style.setProperty('--q', q.toFixed(4)); });
  }
  function req() { if (!tick) { tick = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); document.addEventListener('ds-tune', req); frame();
  if (window.ResizeObserver) new ResizeObserver(frame).observe(document.body); // content above loaded late: place the photos at once, not on the first scroll
})();

// ---------- Hero clip (Denys 07.12): the studio video. The still (frame 0, about.css) shows first; the clip loads behind the
// preloader / shutter and starts once the page shows. Portrait screens get the 9:16 file. Reduced motion / data saver: still only.
(function () {
  var bg = document.querySelector('.wrapper-hero-background.about');
  if (!bg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var tall = matchMedia('(max-aspect-ratio: 1/1)'), v = document.createElement('video'), started = false, seen = true;
  function src() { return __dsB+'client/video/about-hero-' + (tall.matches ? 'tall' : 'wide') + '.mp4'; }
  v.className = 'ds-ab-video'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  v.src = src();
  v.addEventListener('playing', function () { v.classList.add('is-on'); });
  bg.insertBefore(v, bg.firstChild);
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function start() { if (started) return; started = true; if (seen) play(); }
  if (document.documentElement.classList.contains('ds-shutter-in') || document.querySelector('div.ds-pre:not(.is-out)')) {
    document.addEventListener('ds-page-in', start, { once: true }); setTimeout(start, 8000);
  } else start();
  if (tall.addEventListener) tall.addEventListener('change', function () { v.classList.remove('is-on'); v.src = src(); if (started && seen) play(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (!started) return; if (seen) play(); else v.pause(); }).observe(bg);
})();
