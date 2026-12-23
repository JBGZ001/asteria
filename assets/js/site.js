/* 视口进入时的轻量渐显；不引入任何第三方依赖。 */
(function () {
  "use strict";

  var nodes = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (!nodes.length) return;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    nodes.forEach(function (el) { el.classList.add("is-in"); });
    return;
  }

  nodes.forEach(function (el) {
    var siblings = Array.prototype.slice.call(el.parentNode.children).filter(function (n) {
      return n.classList && n.classList.contains("reveal");
    });
    var index = siblings.indexOf(el);
    if (index > 0) el.style.setProperty("--delay", Math.min(index * 90, 360) + "ms");
  });

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

  nodes.forEach(function (el) { observer.observe(el); });
}());
