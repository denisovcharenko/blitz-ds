var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// Scar cover-up hero: the scar holds for a moment after the page opens, then the tattoo runs down the arm.
// Mouse over the photo shows the scar again, a tap switches. Reduced motion: the tattoo only (scar.css).
// The scar photo is the real one (natali_scar_img_0246) warped onto the tattoo photo: blitz-tools/scar-align.
(function () {
  var tat = document.querySelector('.ds-scar-tat'), box = tat && tat.parentElement, root = document.documentElement;
  if (!tat || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var played = false;
  function set(on) { tat.classList.toggle('is-on', on); }

  // Where the tattoo starts and ends on the wipe's line, for the part of the photo this screen shows (background-size: cover)
  var IW = 1086, IH = 1448, DX = .5934, DY = .8049, FROM = 480, TO = 1410;
  function measure() {
    var w = box.clientWidth, h = box.clientHeight, k = Math.max(w / IW, h / IH);
    if (!w || !h) return;
    var p = getComputedStyle(box).backgroundPosition.split(' ').map(function (v) { return /%$/.test(v) ? parseFloat(v) / 100 : .5; });
    var x = (w - IW * k) * p[0], y = (h - IH * k) * p[1], len = w * DX + h * DY;
    function at(t) { return (t * k + x * DX + y * DY) / len * 100; }
    tat.style.setProperty('--sp0', Math.max(0, at(FROM)).toFixed(2) + '%');
    tat.style.setProperty('--sp1', Math.min(112, at(TO) + 12).toFixed(2) + '%');
  }
  measure();
  addEventListener('resize', function () { tat.classList.remove('is-ready'); measure(); tat.offsetWidth; tat.classList.add('is-ready'); });
  tat.offsetWidth; tat.classList.add('is-ready');

  var started = false;
  function start() {
    if (started) return; started = true;
    var im = new Image(); im.src = __dsB+'client/natali/natali_scar_img_0248.webp';
    im.decode().catch(function () {}).then(function () { setTimeout(function () { if (!played) { played = true; set(true); } }, 1100); });
  }
  if (root.classList.contains('ds-pre') || root.classList.contains('ds-shutter-in') || document.querySelector('div.ds-pre')) {
    document.addEventListener('ds-page-in', start, { once: true });
    setTimeout(start, 8000);
  } else start();

  box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && played) set(false); });
  box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && played) set(true); });
  box.addEventListener('pointerdown', function (e) { box._touch = e.pointerType !== 'mouse'; });
  box.addEventListener('click', function () { if (box._touch) { played = true; set(!tat.classList.contains('is-on')); loop(); } });

  // Touch screens have no hover (Denys 09.12): after the first wipe the photo plays scar <-> tattoo on its own, slowly,
  // only while the hero is on screen. Tattoo holds 3.2 s, scar 1.6 s; the wipe itself uses the motion tokens (scar.css).
  var T, seen = true;
  function loop() {
    clearTimeout(T);
    if (!matchMedia('(hover: none)').matches) return;
    T = setTimeout(function () { if (played && seen) set(!tat.classList.contains('is-on')); loop(); }, tat.classList.contains('is-on') ? 3200 : 1600 + 1200);
  }
  if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }).observe(box);
  var first = setInterval(function () { if (played) { clearInterval(first); loop(); } }, 300);
})();
