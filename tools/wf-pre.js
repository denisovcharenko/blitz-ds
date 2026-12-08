// Webflow-only, runs before the layer: a DS section that lives in an HTML embed (.main-wrapper > .w-embed > section)
// is moved out of its embed wrapper, so the page has the same structure as the preview (section head, reveals, rhythm).
(function () {
  [].slice.call(document.querySelectorAll('.main-wrapper > .w-embed')).forEach(function (w) {
    var s = w.firstElementChild;
    if (s && s.tagName === 'SECTION' && w.children.length === 1) w.replaceWith(s);
  });
})();
