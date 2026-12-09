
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
