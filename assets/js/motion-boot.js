/* Motion layer, part 1 of 2. Loaded in <head> WITHOUT defer: it is tiny and runs before the first paint.
   It only puts classes on <html>, so that the hidden start states in motion.css are in place before anything
   is painted (no flash, no layout shift). Everything else is done by assets/js/motion.js (deferred, after site.js).

     mo-js     JavaScript runs: the top navigation, the method explainer and the flow line are built
     mo        reveal effects are on (IntersectionObserver present, reduced motion not requested)
     mo-fx     wide screen with a fine pointer: soft glow behind the hero clip
     mo-pin    wide, tall screen with a fine pointer: the hero stays while the real-robot band slides over it
     mo-intro  fresh visit at the top of the page (no #hash, not a reload): the hero opening plays
   (Opened at a #hash, motion.js itself puts the reader on that section at once; see landOnHash there.)

   Safety: once the document is parsed, motion.js must have set window.__moReady. If it has not (file missing,
   blocked, or an error), every class is removed again and the plain page shows. */
(function () {
  'use strict';
  var w = window, d = document, h = d.documentElement;
  if (!h.classList || !w.matchMedia || !w.requestAnimationFrame || !('IntersectionObserver' in w)) return;
  var mm = function (q) { return w.matchMedia(q).matches; };
  var ALL = ['mo-js', 'mo', 'mo-fx', 'mo-pin', 'mo-intro'];
  h.classList.add('mo-js');
  if (!mm('(prefers-reduced-motion: reduce)')) {
    h.classList.add('mo');
    if (mm('(min-width: 960px) and (min-height: 560px) and (hover: hover) and (pointer: fine)')) h.classList.add('mo-fx');
    if (mm('(min-width: 960px) and (min-height: 620px) and (hover: hover) and (pointer: fine)')) h.classList.add('mo-pin');
    var nav = w.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (!location.hash && (!nav || nav.type === 'navigate')) h.classList.add('mo-intro');
  }
  var checked = false;
  function check() {
    if (checked) return;
    checked = true;
    if (!w.__moReady) ALL.forEach(function (c) { h.classList.remove(c); });
  }
  /* deferred scripts run before DOMContentLoaded, so by then motion.js has run (or never will) */
  d.addEventListener('DOMContentLoaded', function () { setTimeout(check, 0); });
  w.addEventListener('load', check);
})();
