var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// Preise, on top of global.js
// ---------- Hero clip (Denys 07.12): a studio clip. The still (frame 0, preise.css) shows first; the clip loads behind the
// preloader / shutter and starts once the page shows. Portrait screens get the 9:16 file. Reduced motion / data saver: still only.
(function () {
  var bg = document.querySelector('.wrapper-hero-background.price');
  if (!bg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var tall = matchMedia('(max-aspect-ratio: 1/1)'), v = document.createElement('video'), started = false, seen = true;
  function src() { return __dsB+'client/video/price-hero-' + (tall.matches ? 'tall' : 'wide') + '.mp4'; }
  v.className = 'ds-pr-video'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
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
