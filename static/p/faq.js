var __dsB='https://cdn.jsdelivr.net/gh/denisovcharenko/blitz-ds@16f23cb14b84f0622b36a8b3e5cbe6310379d89b/dist/';
// FAQ, on top of global.js. Denys 07.12: the index on the left marks the group on screen, like the blog's contents list.
// Webflow's own .w--current drops out between the groups and lights the next one after a click, so the state is set here (.is-active).
(function () {
  var links = [].slice.call(document.querySelectorAll('.wp-name-qestions .item-qestions')), now = null, tick = false;
  var groups = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
  if (!links.length || groups.indexOf(null) >= 0) return;
  function set() {
    tick = false;
    var i = 0, line = innerHeight * .3;
    groups.forEach(function (g, n) { if (g.getBoundingClientRect().top <= line) i = n; });
    if (i === now) return; now = i;
    links.forEach(function (a, n) { a.classList.toggle('is-active', n === i); if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  function req() { if (!tick) { tick = true; requestAnimationFrame(set); } }
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); set();
})();
