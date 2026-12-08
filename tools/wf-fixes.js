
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
