// Webflow-only, runs before the layer: a DS block that lives in an HTML embed is moved out of its embed wrapper, so
// the page has the same structure as the preview (section head, reveals, rhythm, type roles, child selectors).
// Unwrapped: a whole section (.main-wrapper > .w-embed > section), or any DS-only block (.w-embed > [class*="ds-"]).
(function () {
  [].slice.call(document.querySelectorAll('.main-wrapper .w-embed')).forEach(function (w) {
    var s = w.firstElementChild;
    if (!s || w.children.length !== 1) return;
    var top = w.parentElement && w.parentElement.classList.contains('main-wrapper');
    if ((top && s.tagName === 'SECTION') || / ds-/.test(' ' + s.className)) w.replaceWith(s);
  });
})();
