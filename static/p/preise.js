var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// Preise, on top of global.js
// ---------- Hero clip (Denys 24.12, Iryna): foam on the tattoo, cuts of her clip "02 bLITZ_1", 0.5 MB. To go back to the studio cuts: price-dark-* @29715c4 here, in preise.css and in dsload. The still (frame 0, preise.css) shows first; the clip is asked
// for only after the page has loaded and shows (PageSpeed), then fades in. Portrait screens get the 9:16 file. Reduced motion / data saver: still only.
(function () {
  var bg = document.querySelector('.wrapper-hero-background.price');
  if (!bg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var tall = matchMedia('(max-aspect-ratio: 1/1)'), v = document.createElement('video'), started = false, seen = true;
  function src() { return 'https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@2c27e7e1afff4cd5148a0a9ddc703b2ff1532478/dist/client/video/price-foam-' + (tall.matches ? 'tall' : 'wide') + '.mp4'; }
  v.className = 'ds-pr-video'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  v.addEventListener('playing', function () { v.classList.add('is-on'); });
  bg.insertBefore(v, bg.firstChild);
  function play() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function start() { if (started) return; started = true; v.src = src(); if (seen) play(); }
  dsJob.load(function () {
    if (document.documentElement.classList.contains('ds-shutter-in') || document.querySelector('div.ds-pre:not(.is-out)')) {
      document.addEventListener('ds-page-in', start, { once: true }); setTimeout(start, 8000);
    } else start();
  });
  if (tall.addEventListener) tall.addEventListener('change', function () { if (!started) return; v.classList.remove('is-on'); v.src = src(); if (seen) play(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (!started) return; if (seen) play(); else v.pause(); }).observe(bg);
})();
