/* Hero (theme layer). Deferred, loaded AFTER motion.js; no libraries, no network requests, works from file://.
   It never touches a <video>, the clip buttons or anything site.js does.

   1. Opening: the hero's text is shown by hero.css's opening (CSS only). Here the hero's text elements are
      marked as shown for motion.js (mo-go mo-in mo-done), so it neither hides them nor splits the title into
      words; any input (wheel, touch, key, pointer) or any scroll ends the opening at once (th-hero-done),
      and so does a page that opens away from the top. The scroll cue's light runs on th-intro until its
      three runs are over (motion-boot.js drops mo-intro at 2.6 s); after an input it fades out (hero.css).
      If site.js has left the authors hidden (anonymous version, or site.js missing), th-no-authors drops
      the place hero.css keeps for them.
   2. Landing (wide screens with a fine pointer, page opened at the top, motion on): html.th-fly. While the
      reader scrolls the first screen, the cover's text leaves first, then the still lights up (a second,
      crisper copy fades in over it while the shade lifts), then the still (the hero video's opening frame without
      its overlays) shrinks into the video slot below the cover and fades out there, showing the real video in
      its slot (the video starts as soon as its slot is on screen, before the still fades). The pill above the
      slot fades in once the shrinking still has passed it. Only transform, opacity and clip-path are written;
      positions are measured on resize / load / fonts / ResizeObserver, never while scrolling; at most one
      write per frame, nothing once the still has landed (no work while idle). The picture may hang from the
      navigation's lower edge (hero.css); that drop is taken back while it shrinks. Not when hero.css is
      missing (the still is then not absolutely placed): no landing, nothing faded.
      Keyboard focus (:focus-visible) outside the cover, reduced motion switched on, or a narrower window end
      the landing; mouse clicks and in-page jumps (motion.js focuses the target section) do not. Keyboard focus
      on the cover's text while it is faded scrolls back to the top, so the focus can be seen. A page opened
      away from the top (restored position, #link) has no landing.
   3. Navigation: a solid pill at the right end, copied from the first link button of the page that has an
      address (#actions, built by site.js from #paper-meta); none when there is no such link.
   Safety: everything runs in try / catch; on an error every class, inline style and element added here is
   removed again, and the page is the static cover. */
(function () {
  'use strict';
  var w = window, d = document, html = d.documentElement;
  var MQ_FLY = '(min-width: 960px) and (min-height: 620px) and (hover: hover) and (pointer: fine)';
  var MQ_REDUCE = '(prefers-reduced-motion: reduce)';
  var NAV_H = 52, LAND_GAP = 20;

  var has = function (c) { return html.classList.contains(c); };
  var mm = function (q) { return w.matchMedia ? w.matchMedia(q) : null; };
  var matches = function (q) { var m = mm(q); return !!(m && m.matches); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var listeners = [], added = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function off(t, type, fn, opt) {
    t.removeEventListener(type, fn, opt);
    listeners = listeners.filter(function (l) { return !(l[0] === t && l[1] === type && l[2] === fn); });
  }
  function docTop(e) { var y = 0; while (e) { y += e.offsetTop; e = e.offsetParent; } return y; }
  function docLeft(e) { var x = 0; while (e) { x += e.offsetLeft; e = e.offsetParent; } return x; }

  var stage = d.querySelector('.stage');
  var cover = stage && stage.querySelector('.th-cover');
  if (!stage || !cover) return;
  var title = cover.querySelector('.stage-title');
  var bd = cover.querySelector('.th-backdrop'), bdImg = bd && bd.querySelector('.th-backdrop-img');
  var lit = bd && bd.querySelector('.th-backdrop-lit');
  var shade = cover.querySelector('.th-shade'), cue = cover.querySelector('.th-cue');
  var clip = stage.querySelector('.hero-clip'), pill = stage.querySelector('.th-pill');

  /* ------------------------------------------------------------- 1. opening */
  function endIntro() { html.classList.add('th-hero-done'); }
  function setupIntro() {
    var shownEls = stage.querySelectorAll('.paper-title, .tldr, .actions, .authors, .hero-cap');
    for (var i = 0; i < shownEls.length; i++) shownEls[i].classList.add('mo-go', 'mo-in', 'mo-done');
    /* site.js (deferred, before this file) fills the authors and shows them; still hidden = none to show.
       A layout fix, not an effect: it stays even if this file fails later. */
    var au = d.getElementById('authors');
    if (au && au.hidden) html.classList.add('th-no-authors');
    if (opensAway()) { endIntro(); return; }
    if (!has('mo-intro')) return;
    /* the scroll cue's light: on until its runs are over (or until its fade-out after an input is done);
       not where the cue is not shown (phones, short covers) or motion is reduced: no animation would end it */
    if (cue && w.getComputedStyle(cue).display !== 'none' && !matches(MQ_REDUCE)) {
      html.classList.add('th-intro'); added.push([html, 'th-intro']);
      on(cue, 'animationend', function (ev) {
        if (ev.animationName === 'th-cue' || ev.animationName === 'th-cue-out') html.classList.remove('th-intro');
      });
    }
    /* parts of the cover that start below the first screen (phones) stand in place from the start */
    var vh = w.innerHeight || 800;
    var beats = cover.querySelectorAll('.th-t1, .th-t2, .tldr, .actions, .authors');
    for (var k = 0; k < beats.length; k++) {
      if (beats[k].getBoundingClientRect().top > vh - 24) { beats[k].classList.add('th-still'); added.push([beats[k], 'th-still']); }
    }
    var kinds = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    var opt = { capture: true, passive: true };
    var stop = function () {
      endIntro();
      kinds.forEach(function (k2) { off(w, k2, stop, opt); });
      off(w, 'scroll', stop, { passive: true });
    };
    kinds.forEach(function (k2) { on(w, k2, stop, opt); });
    on(w, 'scroll', stop, { passive: true });
  }

  /* ------------------------------------------------------------- 2. landing */
  var F = null; /* measured geometry and the last written state */
  function canFly() {
    return has('mo') && !!w.__moReady && matches(MQ_FLY) && !matches(MQ_REDUCE) &&
      !!(bd && bdImg && shade && clip && title) && typeof w.requestAnimationFrame === 'function' &&
      w.getComputedStyle(bd).position === 'absolute'; /* hero.css is in effect (static without it) */
  }
  function measure() {
    if (!F) return;
    var vw = html.clientWidth || w.innerWidth, vh = w.innerHeight;
    var top = docTop(clip), left = docLeft(clip), cw = clip.offsetWidth, ch = clip.offsetHeight;
    var anchor = pill && pill.offsetParent ? docTop(pill) : top;
    var R = parseFloat(w.getComputedStyle(clip).borderTopLeftRadius) || 0;
    /* the 16:9 window of the still at full screen, and how much "cover" enlarges the picture beyond it */
    var w0 = Math.min(vw, vh * 16 / 9), h0 = w0 * 9 / 16;
    F.vw = vw; F.vh = vh; F.top = top; F.left = left; F.cw = cw; F.ch = ch; F.R = R;
    F.pillTop = anchor; F.pillH = pill && pill.offsetParent ? pill.offsetHeight : 0;
    F.w0 = w0; F.h0 = h0; F.x0 = (vw - w0) / 2; F.y0 = (vh - h0) / 2;
    F.c = Math.max(vw / w0, vh / h0);
    /* the picture may start lower than centred (hero.css puts its top at the navigation's lower edge);
       D is that extra drop, taken back while the still lands */
    F.P = bdImg.offsetTop; F.D = F.P - (vh - F.c * h0) / 2;
    F.S = cw / w0;
    F.T = Math.max(1, anchor - NAV_H - LAND_GAP);
    F.last = -1;
    request();
  }
  var raf = 0;
  function request() { if (!raf && F) raf = w.requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    if (!F) return;
    try { write(w.pageYOffset || 0); } catch (err) { fail(err); }
  }
  function write(s) {
    var p = clamp(s / F.T, 0, 1);
    if (Math.abs(p - F.last) < 0.0005 && !(p === 1 && F.last !== 1) && !(p === 0 && F.last !== 0)) return;
    F.last = p;
    var p1 = clamp((p - 0.06) / 0.28, 0, 1);
    var pl = clamp((p1 - 0.4) / 0.6, 0, 1), to = clamp(1 - 1.6 * p1, 0, 1);
    var p2 = clamp((p - 0.36) / 0.64, 0, 1), e = easeInOut(p2);
    /* the cover's text leaves first (gone at p = .24); the shade lifts meanwhile (until .34), and the lit copy
       of the still fades in once the text is nearly gone (from p = .17 to .34), all before the still starts
       to move at .36 */
    if (lit) lit.style.opacity = pl > 0 ? pl.toFixed(3) : '';
    title.style.opacity = p1 > 0 ? to.toFixed(3) : '';
    title.style.transform = p1 > 0 ? 'translate3d(0,' + (-0.12 * F.vh * p1).toFixed(1) + 'px,0)' : '';
    title.style.pointerEvents = p1 > 0 && to <= 0 ? 'none' : ''; /* gone: it must not catch clicks over the still */
    if (cue) cue.style.opacity = p1 > 0 ? clamp(1 - 3 * p1, 0, 1).toFixed(3) : '';
    if (p >= 1) { /* landed: nothing fixed is left over the page */
      bd.style.visibility = 'hidden'; shade.style.visibility = 'hidden';
      if (pill) pill.style.opacity = '';
      return;
    }
    bd.style.visibility = ''; shade.style.visibility = p1 >= 1 ? 'hidden' : '';
    shade.style.opacity = p1 > 0 ? (1 - p1).toFixed(3) : '';
    if (e <= 0) {
      bd.style.transform = ''; bd.style.clipPath = ''; bd.style.opacity = ''; bdImg.style.transform = '';
      if (pill) pill.style.opacity = '0'; /* under the full-screen still anyway */
      return;
    }
    var sc = 1 + e * (F.S - 1);
    var rTop = F.top - s; /* the slot's top on the screen now */
    var tx = F.left - F.x0 * F.S, ty = rTop - F.y0 * F.S;
    bd.style.transform = 'translate3d(' + (e * tx).toFixed(2) + 'px,' + (e * ty).toFixed(2) + 'px,0) scale(' + sc.toFixed(5) + ')';
    var cTop = e * F.y0 + (1 - e) * Math.max(0, F.P);
    bd.style.clipPath = 'inset(' + cTop.toFixed(2) + 'px ' + (e * F.x0).toFixed(2) + 'px ' + (e * F.y0).toFixed(2) + 'px ' +
      (e * F.x0).toFixed(2) + 'px round ' + (e * F.R / sc).toFixed(2) + 'px)';
    bdImg.style.transform = 'translate3d(0,' + (-e * F.D).toFixed(2) + 'px,0) scale(' + (1 + e * (1 / F.c - 1)).toFixed(5) + ')';
    bd.style.opacity = p > 0.9 ? clamp(1 - (p - 0.9) / 0.1, 0, 1).toFixed(3) : '';
    /* the pill: hidden while the still is over it, fading in over the first 10 px once the still's top edge
       has passed its bottom (it ends 14 px below it), so it is never seen cut in half */
    if (pill) {
      var edge = e * ty + sc * cTop;
      pill.style.opacity = clamp((edge - (F.pillTop - s + F.pillH)) / 10, 0, 1).toFixed(3);
    }
  }
  function clearFly() {
    [title, cue, bd, bdImg, lit, shade, pill].forEach(function (e) {
      if (!e) return;
      ['opacity', 'transform', 'visibility', 'clip-path', 'pointer-events'].forEach(function (k) { e.style.removeProperty(k); });
    });
  }
  function stopFly() {
    if (!F) return;
    F = null;
    if (raf) { w.cancelAnimationFrame(raf); raf = 0; }
    html.classList.remove('th-fly');
    clearFly();
  }
  function opensAway() { /* restored scroll position, or a link to a place further down (#method ...) */
    var h = (w.location && w.location.hash) || '';
    return (w.pageYOffset || 0) > 0 || (h.length > 1 && h !== '#top');
  }
  function setupFly() {
    if (!canFly() || opensAway()) return;
    F = { last: -1 };
    html.classList.add('th-fly');
    measure();
    var queue = function () { if (F) { try { measure(); } catch (e) { fail(e); } } };
    on(w, 'scroll', request, { passive: true });
    on(w, 'resize', function () { if (!F) return; if (!matches(MQ_FLY)) stopFly(); else queue(); }, { passive: true });
    on(w, 'load', queue);
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(queue, function () {});
    if ('ResizeObserver' in w) {
      var ro = new w.ResizeObserver(function () { if (F) { try { measure(); } catch (e) { fail(e); } } });
      ro.observe(d.body);
      listeners.push([{ removeEventListener: function () { ro.disconnect(); } }, 'ro', null, null]);
    }
    /* keyboard focus below the cover while the still is still over the page: end the landing for this visit.
       Not for mouse clicks (no :focus-visible) and not for in-page jumps: motion.js focuses the target section
       (tabindex -1, which Tab never reaches), and its scroll carries the page past the landing anyway. */
    on(d, 'focusin', function (ev) {
      var t = ev.target;
      if (!F || !t || !t.closest || !t.getAttribute) return;
      if (t.closest('.mo-nav') || t.closest('.skip-link') || t.getAttribute('tabindex') === '-1') return;
      var kb = true;
      try { kb = t.matches(':focus-visible'); } catch (err) {}
      if (!kb) return;
      if (t.closest('.stage-title')) {
        /* on the cover's text while it is faded (or moved off screen): back to the top, where it is shown */
        if (F.last > 0.06) w.setTimeout(function () { if (F && title.contains(d.activeElement)) w.scrollTo(0, 0); }, 0);
        return;
      }
      if (F.last < 1) stopFly();
    });
    var mr = mm(MQ_REDUCE);
    if (mr && mr.addEventListener) {
      var onReduce = function (ev) { if (ev.matches) { stopFly(); endIntro(); } };
      mr.addEventListener('change', onReduce);
      listeners.push([mr, 'change', onReduce, undefined]);
    }
  }

  /* ------------------------------------------------------------- 3. navigation pill */
  function setupNavPill() {
    var navIn = d.querySelector('.mo-nav .mo-nav-in');
    if (!navIn || navIn.querySelector('.th-cta')) return;
    var src = d.querySelector('#actions a[href^="http"]');
    if (!src) return;
    var a = d.createElement('a');
    a.className = 'th-cta';
    a.href = src.getAttribute('href');
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = (src.textContent || '').replace(/\s+/g, ' ').trim();
    if (!a.textContent) return;
    navIn.appendChild(a);
    added.push([a, null]);
  }

  function fail(err) {
    try {
      stopFly();
      listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) {} });
      listeners = [];
      added.forEach(function (x) {
        if (x[1]) x[0].classList.remove(x[1]);
        else if (x[0].parentNode) x[0].parentNode.removeChild(x[0]);
      });
      added = [];
      endIntro();
    } catch (e2) {}
    if (w.console && console.warn) console.warn('hero.js:', err);
  }

  try {
    setupIntro();
    setupFly();
    setupNavPill();
  } catch (err) { fail(err); }
})();
