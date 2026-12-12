/* Capability sketch at the start of section 01 (vanilla JS, no libraries, no network requests; works from file://).
   Loaded with defer AFTER motion.js; runs only when the motion layer is up (window.__moReady). It never touches a
   <video> or anything outside its block ([data-cx]).

   index.html already holds the final state (inline SVG with all labels, the composition strip, the four steps as a
   list, the tracker cards), which is what shows without JavaScript and with reduced motion. This file adds:
   - interaction (every mode): hovering, focusing or tapping a tracker card (or its name on the chart) isolates its
     shape and shows its strengths in words, taken from the hidden text alternative (#cx-alt-<tracker>);
     a tap (on a card or a name) keeps it until the next tap, Escape, or a tap elsewhere
   - the four steps, when motion is allowed:
       scroll  wide screens with a mouse: the block is pinned and the steps follow the scroll (step buttons scroll there)
       auto    elsewhere: plays once when the chart is in view, with step buttons and pause / replay
     both end in the final state (all four shapes, the example and the composition). Steps not on screen get
     hidden="until-found" where the browser supports it, so find in page reaches them and turns to that step
   Animated properties: transform, opacity, stroke-dashoffset, clip-path (see capability.css). Positions are measured
   on resize, never while scrolling; one passive scroll listener feeds one requestAnimationFrame.
   Same height before and after: until this file starts, capability.css already lays the block out as it will be
   animated (the run of the pinned stage, the row of the step buttons, one step at a time), so starting changes no
   height and a reload below the block lands where it was. If this file does not start (missing, too old a browser,
   or its set-up throws), .cx-off brings back the plain layout: set here, or by the small check in index.html's
   <head>, right after motion-boot.js (once the page is parsed, if window.__cxReady is not set). */
(function () {
  'use strict';

  var d = document, w = window, html = d.documentElement;
  var root = d.querySelector('[data-cx]');
  if (!root) return;
  if (!html.classList || !html.classList.contains('mo-js') || !w.__moReady || typeof WeakMap !== 'function') {
    if (root.classList) root.classList.add('cx-off');
    return;
  }

  /* ---------------------------------------------------------------- wording added by this file (English) */
  var T = {
    chips: 'Steps of the capability sketch',
    step: function (n, title) { return 'Step ' + n + ': ' + title; },
    pause: 'Pause the sketch', play: 'Play the sketch', replay: 'Replay the sketch',
    card: function (name) { return 'Show ' + name + ' on the sketch'; },
    pinned: function (touch) { return 'pinned \u00b7 ' + (touch ? 'tap' : 'click') + ' again to release'; }
  };
  var KEY = { 'SONIC': 'sonic', 'HERO-S': 'hero-s', 'GAC': 'gac', 'SceneBot': 'scenebot' };

  /* ---------------------------------------------------------------- timing */
  var MQ_SCROLL = '(min-width: 960px) and (min-height: 620px) and (hover: hover) and (pointer: fine)'; /* = html.mo-pin */
  var MQ_REDUCE = '(prefers-reduced-motion: reduce)';
  var MQ_ONE = '(max-width: 959px)'; /* one column (capability.css) */
  var NAV_H = 52;                 /* the motion layer's top navigation */
  var RUN = 1.3;                  /* scroll: pinned run, in screen heights (capability.css reserves 130vh before this starts) */
  var AT = [0.1, 0.48, 0.86];     /* scroll: steps 2, 3, 4 begin this far into the pinned run (screen heights; see starts) */
  var ENTER = 0.9;                /* scroll: step 1 begins when the block's top reaches 90 % of the screen */
  var HOLD = [3800, 5400, 7000];  /* auto: how long steps 1, 2, 3 stay before the next one (ms) */
  var REST = 2400;                /* auto: step 4 plays this long, then the block rests (replay button) */

  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var mm = function (q) { return w.matchMedia ? w.matchMedia(q) : null; };
  var matches = function (q) { var m = mm(q); return !!(m && m.matches); };
  var now = function () { return w.performance ? performance.now() : Date.now(); };
  function docTop(e) { var y = 0; while (e) { y += e.offsetTop; e = e.offsetParent; } return y; }

  var created = [], listeners = [], timers = [], observers = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function el(tag, cls, parent, before) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.insertBefore(e, before || null);
    created.push(e);
    return e;
  }
  function later(fn, ms) {
    var t = setTimeout(function () { var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); fn(); }, ms);
    timers.push(t);
    return t;
  }
  function clearLater(t) { if (!t) return; clearTimeout(t); var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }

  var stage, chart, beats, beatsOl, cards = [], shapes = {}, names = {}, tip, ctl = null, chips = [], btn = null;
  var mode = '', beat = -1;
  /* hidden="until-found" (find in page reveals the text and fires beforematch); elsewhere steps are only transparent */
  var UF = !!(d.body && 'onbeforematch' in d.body);

  /* ================================================================ set-up */
  function build() {
    stage = $('.cx-stage', root);
    chart = $('.cx-chart', root);
    beats = $$('.cx-beat', root);
    if (!stage || !chart || beats.length !== 4) throw new Error('capability block incomplete');
    beatsOl = beats[0].parentNode;
    $$('.cx-p', root).forEach(function (g) { shapes[g.getAttribute('data-t')] = g; });
    $$('.cx-nm', root).forEach(function (g) { names[g.getAttribute('data-t')] = g; });
    $$('.trackers > li', root).forEach(function (li) {
      var b = $('b', li), name = b ? b.textContent.replace(/\s+/g, ' ').trim() : '', key = KEY[name];
      if (!key) return;
      var hit = el('button', 'cx-hit', li);
      hit.type = 'button';
      hit.setAttribute('aria-pressed', 'false');
      hit.setAttribute('aria-label', T.card(name));
      if (d.getElementById('cx-alt-' + key)) hit.setAttribute('aria-describedby', 'cx-alt-' + key);
      cards.push({ li: li, key: key, hit: hit, name: name });
    });
    tip = el('div', 'cx-tip', $('.cx-fig', root) || chart);
    tip.setAttribute('aria-hidden', 'true');
    root.classList.add('cx-js');
  }

  /* step buttons (+ pause in auto mode); built only for the animated modes */
  function buildControls(withPlay) {
    removeControls();
    ctl = el('div', 'cx-ctl', stage, $('.cx-beats', stage));
    var g = el('div', 'cx-chips', ctl);
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', T.chips);
    chips = beats.map(function (li, i) {
      var title = ($('.cx-bt', li) || li).textContent.replace(/^\s*\d+/, '').replace(/\s+/g, ' ').trim();
      var c = el('button', 'cx-chip', g);
      c.type = 'button';
      c.setAttribute('aria-label', T.step(i + 1, title));
      c.innerHTML = '<span aria-hidden="true">' + (i + 1) + '</span><b aria-hidden="true"></b>';
      c.lastChild.textContent = li.getAttribute('data-chip') || title;
      var bx = $('.cx-bx', li);
      if (bx && bx.id) c.setAttribute('aria-describedby', bx.id); /* the step's text, also while it is hidden */
      c.addEventListener('click', function () { goTo(i + 1); });
      return c;
    });
    if (withPlay) {
      btn = el('button', 'cx-play', g);
      btn.type = 'button';
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/><path class="i-replay" d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';
      btn.addEventListener('click', togglePlay);
    }
    placeCtl();
  }
  function removeControls() {
    if (ctl && ctl.parentNode) ctl.parentNode.removeChild(ctl);
    ctl = null; chips = []; btn = null;
  }
  /* one column: the buttons sit between the step text and the chart (capability.css), so they also come after the
     text in the reading and Tab order; two columns: above the text. Moved only when the layout changes */
  function placeCtl() {
    if (!ctl) return;
    var next = matches(MQ_ONE) ? beatsOl.nextSibling : beatsOl;
    if (next === ctl || ctl.nextSibling === next) return;
    var f = ctl.contains(d.activeElement) ? d.activeElement : null;
    stage.insertBefore(ctl, next);
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }

  /* ================================================================ steps */
  var quickT = 0, nowRaf = 0;
  function quick(ms) { /* short transitions, no cascade, for a moment */
    root.classList.add('cx-quick');
    clearLater(quickT);
    quickT = later(function () { root.classList.remove('cx-quick'); quickT = 0; }, ms || 700);
  }
  function setBeat(n, how) { /* how: '' (animated), 'quick', 'now' (no transition) */
    if (n === beat && !how) return;
    if (how === 'now') {
      root.classList.add('cx-now');
      if (nowRaf) w.cancelAnimationFrame(nowRaf);
      nowRaf = w.requestAnimationFrame(function () { nowRaf = w.requestAnimationFrame(function () { nowRaf = 0; root.classList.remove('cx-now'); }); });
    } else if (how === 'quick' || (beat >= 0 && Math.abs(n - beat) > 1)) quick();
    beat = n;
    for (var i = 1; i <= 4; i++) root.classList.toggle('cx-b' + i, n >= i);
    var cur = Math.max(1, n);
    if (UF && mode !== 'static' && !beatsOl.style.minHeight) measureBeats();
    beats.forEach(function (li, i) {
      var onNow = i + 1 === cur;
      li.classList.toggle('is-on', onNow);
      /* only the step on screen takes keyboard focus */
      $$('a', li).forEach(function (a) { if (onNow || mode === 'static') a.removeAttribute('tabindex'); else a.setAttribute('tabindex', '-1'); });
      hideBeat(i, !onNow && mode !== 'static', how === 'now');
    });
    chips.forEach(function (c, i) {
      c.classList.toggle('is-on', i + 1 === cur);
      if (i + 1 === cur) c.setAttribute('aria-current', 'step'); else c.removeAttribute('aria-current');
    });
    dimCards();
  }
  /* a step that is not on screen gets hidden="until-found" once it has faded out (at once with 'now') */
  var hideT = [0, 0, 0, 0];
  function hideBeat(i, hide, at) {
    if (!UF) return;
    var li = beats[i];
    clearLater(hideT[i]); hideT[i] = 0;
    if (!hide) { if (li.hasAttribute('hidden')) li.removeAttribute('hidden'); return; }
    if (li.hasAttribute('hidden')) return;
    if (at) { li.setAttribute('hidden', 'until-found'); return; }
    hideT[i] = later(function () {
      hideT[i] = 0;
      if (mode !== 'static' && !li.classList.contains('is-on')) li.setAttribute('hidden', 'until-found');
    }, 420);
  }
  /* hidden steps take no room: keep the shared cell as tall as the tallest step (measured with all of them shown,
     in one task, so nothing is painted in between). Exact to the layout unit (1/64 px), so the cell is as tall as
     before this file started, whichever step shows */
  function measureBeats() {
    if (!UF) return;
    if (mode === 'static') { beatsOl.style.removeProperty('min-height'); return; }
    var hid = beats.filter(function (li) { return li.hasAttribute('hidden'); });
    hid.forEach(function (li) { li.removeAttribute('hidden'); });
    beatsOl.style.removeProperty('min-height');
    var h = 0;
    beats.forEach(function (li) { h = Math.max(h, li.getBoundingClientRect().height); });
    hid.forEach(function (li) { li.setAttribute('hidden', 'until-found'); });
    beatsOl.style.minHeight = (Math.ceil(h * 64 - 0.01) / 64) + 'px';
  }
  /* find in page (or a #:~:text= link) reached a hidden step: the browser has shown it; turn the sketch to it */
  var found = { n: 0, until: 0 };
  function jumpTo(y) { try { w.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { w.scrollTo(0, y); } }
  function foundBeat(n) {
    if (mode === 'scroll') {
      /* the browser then scrolls the match to the middle of the screen, which inside the pinned stage lands on another
         step's scroll range: hold this step for a moment and put the page back at its scroll position afterwards */
      found.n = n; found.until = now() + 700;
      setBeat(n, 'now');
      jumpTo(beatY(n));
      later(function () { if (mode === 'scroll' && found.n === n) jumpTo(beatY(n)); }, 160);
      later(function () { if (mode === 'scroll' && found.n === n) { jumpTo(beatY(n)); found.n = 0; } }, 520);
    } else if (mode === 'auto') {
      stopClock();
      P.seen = true; P.ended = false; P.paused = true; held = false; /* stays on the found step; the play button resumes */
      P.tau = START[n - 1] + 1;
      setBeat(n, 'now');
      runClock();
    }
  }
  function dimCards() {
    var t = isoKey();
    cards.forEach(function (c) {
      var dim = t ? c.key !== t
        : mode !== 'static' && (beat < 2 || (beat === 3 && (c.key === 'sonic' || c.key === 'hero-s')));
      c.li.classList.toggle('cx-dim', dim);
    });
  }

  /* ---------------------------------------------------------------- scroll mode */
  var M = { vh: 0, top: 0, pinY: 0, chartBot: Infinity }, rafS = 0;
  /* the pinned stage must fit under the navigation; measured in the animated layout (same in both modes) */
  function fitsNow() { measureBeats(); return stage.offsetHeight <= w.innerHeight - NAV_H - 24; }
  function measure() {
    M.vh = w.innerHeight;
    placeCtl();
    measureBeats();
    /* auto mode: where the chart ends, so that a jump past it (a #link further down) also leaves it finished */
    if (mode === 'auto') { M.chartBot = docTop(chart) + chart.offsetHeight; requestScroll(); return; }
    if (mode !== 'scroll') return;
    var H = stage.offsetHeight;
    M.top = NAV_H + Math.max(12, Math.round((M.vh - NAV_H - H) / 2));
    root.style.setProperty('--cx-top', M.top + 'px');
    root.style.setProperty('--cx-run', (RUN * 100) + 'vh'); /* exactly what capability.css reserved before */
    M.pinY = docTop(root) - M.top;
    requestScroll();
  }
  /* where steps 2, 3, 4 begin (scroll distance into the pinned run); step 1 lasts at least until the block's top
     has come up to just under the navigation, where a #capabilities link puts it */
  function starts() { var vh = M.vh; return [Math.max(AT[0] * vh, M.top - NAV_H + 30), AT[1] * vh, AT[2] * vh]; }
  function beatFromScroll() {
    var dd = (w.pageYOffset || html.scrollTop || 0) - M.pinY, S = starts();
    if (dd < M.top - ENTER * M.vh) return 0;
    for (var i = 0; i < 3; i++) if (dd < S[i]) return i + 1;
    return 4;
  }
  function requestScroll() { if (!rafS && (mode === 'scroll' || (mode === 'auto' && !P.ended))) rafS = w.requestAnimationFrame(onScrollFrame); }
  function onScrollFrame() {
    rafS = 0;
    if (mode === 'auto') { if (!P.ended && (w.pageYOffset || html.scrollTop || 0) > M.chartBot) finishNow(); return; }
    if (mode !== 'scroll') return;
    if (found.n && now() < found.until) return; /* just turned to a step found in page (see foundBeat) */
    var n = beatFromScroll();
    if (n === beat) return;
    /* the page scrolled to another step: a hover ends (the pinned stage keeps a card under a resting pointer, and the
       step must show all its shapes); a keyboard focus or a kept tracker stays */
    if (iso.hover) { iso.hover = null; applyIso(true); }
    setBeat(n);
  }
  function beatY(n) { return Math.max(0, Math.round(M.pinY + (n <= 1 ? 0 : starts()[n - 2] + 0.06 * M.vh))); }
  function scrollToBeat(n) {
    var y = beatY(n);
    try { w.scrollTo({ top: y, left: 0, behavior: 'smooth' }); } catch (e) { w.scrollTo(0, y); }
  }

  /* ---------------------------------------------------------------- auto mode */
  var P = { tau: 0, t0: 0, timer: 0, running: false, paused: false, ended: false, seen: false, vis: false };
  var START = [0, HOLD[0], HOLD[0] + HOLD[1], HOLD[0] + HOLD[1] + HOLD[2]], END = START[3] + REST;
  function beatAt(tau) { return tau >= START[3] ? 4 : tau >= START[2] ? 3 : tau >= START[1] ? 2 : 1; }
  function stopClock() {
    if (P.running) { P.tau += now() - P.t0; P.running = false; }
    clearLater(P.timer); P.timer = 0;
  }
  function runClock() {
    stopClock();
    if (mode !== 'auto' || !P.seen || !P.vis || P.paused || P.ended) { setBtn(); return; }
    var next = START.filter(function (s) { return s > P.tau + 1; })[0];
    if (next === undefined) next = END;
    P.running = true; P.t0 = now();
    P.timer = later(function () {
      P.running = false; P.timer = 0; P.tau = next;
      if (next >= END) { P.ended = true; setBtn(); return; }
      setBeat(beatAt(P.tau));
      runClock();
    }, Math.max(16, next - P.tau));
    setBtn();
  }
  function setBtn() {
    root.classList.toggle('is-paused', mode === 'auto' && P.paused && !P.ended);
    root.classList.toggle('is-ended', mode === 'auto' && P.ended);
    root.classList.toggle('is-playing', mode === 'auto' && P.running);
    if (btn) btn.setAttribute('aria-label', P.ended ? T.replay : P.paused ? T.play : T.pause);
  }
  function togglePlay() {
    if (P.ended) { /* replay from the empty chart */
      unpin();
      P.tau = 0; P.ended = false; P.paused = false; P.seen = true;
      setBeat(0, 'now');
      later(function () { setBeat(1); runClock(); }, 60);
      return;
    }
    P.paused = !P.paused;
    if (!P.paused) unpin(); /* playing again shows every shape */
    held = false;
    runClock();
  }
  function finishNow() { stopClock(); P.seen = true; P.ended = true; held = false; P.tau = END; setBeat(4, 'now'); setBtn(); }
  /* a tracker kept (tap / click / Enter on a card or a name) while the block plays by itself pauses it, the same way
     as the pause button (which then shows play); releasing it plays on, unless the reader had paused it already */
  var held = false;
  function pinTo(k) {
    iso.pin = k;
    if (mode === 'auto') {
      if (k && !held && !P.paused && !P.ended) { held = true; P.paused = true; runClock(); }
      else if (!k && held) { held = false; if (!P.ended) { P.paused = false; runClock(); } }
    } else held = false;
    applyIso();
  }
  function unpin() { held = false; if (iso.pin) { iso.pin = null; applyIso(); } }
  var seenIO = null;
  function watchAuto() {
    if (!('IntersectionObserver' in w)) { finishNow(); return; }
    seenIO = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (mode !== 'auto') return;
        var r = en.boundingClientRect;
        /* scrolled past (above the screen), seen or not: it rests in the final state, with the replay button */
        if (!en.isIntersecting && r.bottom < 0) { if (!P.ended) finishNow(); return; }
        P.vis = en.isIntersecting && en.intersectionRatio >= 0.3;
        if (!P.seen && en.isIntersecting && en.intersectionRatio >= 0.45) { P.seen = true; setBeat(1); }
      });
      runClock();
    }, { threshold: [0, 0.3, 0.45, 0.7] });
    seenIO.observe(chart);
    observers.push(seenIO);
  }

  /* ---------------------------------------------------------------- modes */
  /* the animated layout rules share their selector with the one used before this file starts, which needs :where() */
  var WHERE = false;
  try { WHERE = !!(w.CSS && CSS.supports && CSS.supports('selector(:where(a))')); } catch (e) {}
  function chooseMode() {
    if (!html.classList.contains('mo') || matches(MQ_REDUCE) || !WHERE) { setMode('static'); return; }
    if (mode !== 'scroll' && mode !== 'auto') setMode('auto'); /* animated layout first, then measure it */
    var want = matches(MQ_SCROLL) && fitsNow() ? 'scroll' : 'auto';
    if (want !== mode) setMode(want); else measure();
  }
  function setMode(m) {
    if (m === mode) return;
    var was = mode;
    stopClock();
    held = false;
    if (seenIO) { seenIO.disconnect(); observers.splice(observers.indexOf(seenIO), 1); seenIO = null; }
    root.classList.remove('cx-scroll', 'cx-auto', 'cx-static', 'is-paused', 'is-ended', 'is-playing');
    root.style.removeProperty('--cx-run'); root.style.removeProperty('--cx-top');
    mode = m;
    root.classList.add('cx-' + m);
    root.classList.toggle('cx-anim', m !== 'static');
    if (m === 'static') { removeControls(); setBeat(4, 'now'); measureBeats(); return; }
    buildControls(m === 'auto');
    if (m === 'scroll') {
      measure();
      var r = root.getBoundingClientRect(), onScreen = r.top < M.vh && r.bottom > 0;
      setBeat(beatFromScroll(), was && onScreen ? 'quick' : 'now');
    } else {
      var seenBefore = was && beat > 0;
      P.tau = 0; P.paused = false; P.ended = false; P.seen = false; P.vis = false;
      if (seenBefore) finishNow(); /* it was already shown (window resized): rest in the final state */
      else setBeat(0, 'now');
      measure();
      watchAuto();
    }
    setBtn();
  }
  function goTo(n) {
    if (mode === 'scroll') { scrollToBeat(n); return; }
    if (mode !== 'auto') return;
    stopClock();
    if (held) { P.paused = false; } /* a step button releases a kept tracker and plays on from that step */
    if (iso.pin) unpin();
    P.seen = true; P.ended = false;
    P.tau = START[n - 1] + 1;
    setBeat(n, 'quick');
    runClock();
  }

  /* ================================================================ isolation + tooltip */
  var iso = { hover: null, focus: null, pin: null };
  function isoKey() { return iso.hover || iso.focus || iso.pin; }
  var shownIso = null, shownPin = false, touchy = false;
  function applyIso(calm) { /* calm: no short-transition moment (a step is changing at the same time) */
    var t = isoKey(), pinned = !!t && t === iso.pin;
    /* pressed = kept by a tap / click / Enter; updated even when the same tracker is already shown (by focus or hover) */
    cards.forEach(function (c) {
      c.hit.setAttribute('aria-pressed', c.key === iso.pin ? 'true' : 'false');
      c.li.classList.toggle('is-pin', c.key === iso.pin);
    });
    if (t === shownIso && pinned === shownPin) return;
    var same = t === shownIso;
    shownIso = t; shownPin = pinned;
    if (!same) {
      if (!calm) quick(420);
      root.classList.toggle('is-iso', !!t);
      Object.keys(shapes).forEach(function (k) { shapes[k].classList.toggle('is-iso', k === t); });
      Object.keys(names).forEach(function (k) { names[k].classList.toggle('is-iso', k === t); });
      cards.forEach(function (c) { c.li.classList.toggle('is-iso', c.key === t); });
      dimCards();
    }
    if (t) {
      var c = cards.filter(function (x) { return x.key === t; })[0];
      var alt = d.getElementById('cx-alt-' + t);
      var txt = alt ? alt.textContent.replace(/\s+/g, ' ').trim() : '';
      var body = txt.indexOf(': ') > 0 ? txt.slice(txt.indexOf(': ') + 2) : txt;
      var parts = body.replace(/\.$/, '').split('; ');
      tip.innerHTML = '<b><i class="dot"></i></b>';
      tip.firstChild.appendChild(d.createTextNode(c ? c.name : t));
      tip.firstChild.firstChild.style.setProperty('--c', 'var(--' + t + ')');
      if (pinned) { var sm = d.createElement('small'); sm.textContent = T.pinned(touchy); tip.firstChild.appendChild(sm); }
      parts.forEach(function (p) { var s = d.createElement('span'); s.textContent = p.charAt(0).toUpperCase() + p.slice(1); tip.appendChild(s); });
      tip.classList.add('is-on');
    } else tip.classList.remove('is-on');
  }
  /* hover counts only once the mouse itself moves over a card or a name: content that slides under a resting
     pointer (the pinned stage while the page scrolls with the wheel) also gets pointerenter, which must not
     isolate a tracker. pointerleave still ends it */
  var lastPt = null;
  function realMove(e) {
    return !!(e.movementX || e.movementY) || (!!lastPt && (e.clientX !== lastPt.x || e.clientY !== lastPt.y));
  }
  function hoverIn(k) { return function (e) { if (e.pointerType === 'mouse' && iso.hover !== k && realMove(e)) { iso.hover = k; applyIso(); } }; }
  function hoverOut(k) { return function (e) { if (e.pointerType === 'mouse' && iso.hover === k) { iso.hover = null; applyIso(); } }; }
  function bindIso() {
    /* on the document, so it runs after the card / name listeners (the event bubbles up): they compare with the previous position */
    on(d, 'pointermove', function (e) { if (e.pointerType === 'mouse') lastPt = { x: e.clientX, y: e.clientY }; }, { passive: true });
    cards.forEach(function (c) {
      on(c.li, 'pointermove', hoverIn(c.key), { passive: true });
      on(c.li, 'pointerleave', hoverOut(c.key));
      on(c.hit, 'focus', function () {
        var fv = true;
        try { fv = c.hit.matches(':focus-visible'); } catch (err) {}
        if (fv) { iso.focus = c.key; applyIso(); }
      });
      on(c.hit, 'blur', function () { if (iso.focus === c.key) { iso.focus = null; applyIso(); } });
      on(c.hit, 'pointerdown', function (e) { touchy = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      on(c.hit, 'keydown', function () { touchy = false; });
      on(c.hit, 'click', function () {
        var k = iso.pin === c.key ? null : c.key;
        if (!k && iso.focus === c.key) iso.focus = null; /* a second press releases it */
        pinTo(k);
      });
    });
    Object.keys(names).forEach(function (k) {
      on(names[k], 'pointermove', hoverIn(k), { passive: true });
      on(names[k], 'pointerleave', hoverOut(k));
      on(names[k], 'pointerdown', function (e) { touchy = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      /* a click or tap on a name keeps it, like its card (names not drawn yet take no pointer events, see the CSS) */
      on(names[k], 'click', function () { pinTo(iso.pin === k ? null : k); });
    });
    /* find in page reaching a hidden step */
    beats.forEach(function (li, i) { on(li, 'beforematch', function () { foundBeat(i + 1); }); });
    on(d, 'keydown', function (e) {
      if (e.key === 'Escape' && (iso.pin || iso.focus)) { iso.focus = null; if (iso.pin) pinTo(null); else applyIso(); }
    });
    /* a press anywhere outside the block releases (pointerup: iOS sends no click for a tap on plain text) */
    on(d, 'pointerup', function (e) { if (iso.pin && e.button <= 0 && !root.contains(e.target)) pinTo(null); });
  }

  /* ================================================================ init, teardown */
  function teardown() {
    timers.slice().forEach(clearTimeout); timers = [];
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    observers.forEach(function (o) { o.disconnect(); });
    if (rafS) w.cancelAnimationFrame(rafS);
    if (nowRaf) w.cancelAnimationFrame(nowRaf);
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    ['cx-js', 'cx-anim', 'cx-scroll', 'cx-auto', 'cx-static', 'cx-quick', 'cx-now', 'cx-b1', 'cx-b2', 'cx-b3', 'cx-b4',
     'is-iso', 'is-paused', 'is-ended', 'is-playing'].forEach(function (c) { root.classList.remove(c); });
    $$('.is-on, .is-iso, .is-pin, .cx-dim', root).forEach(function (e) { e.classList.remove('is-on', 'is-iso', 'is-pin', 'cx-dim'); });
    $$('.cx-beat a[tabindex]', root).forEach(function (a) { a.removeAttribute('tabindex'); });
    $$('.cx-beat[hidden]', root).forEach(function (li) { li.removeAttribute('hidden'); });
    if (beatsOl) beatsOl.style.removeProperty('min-height');
    root.style.removeProperty('--cx-run'); root.style.removeProperty('--cx-top');
    root.classList.add('cx-off'); /* the plain final state (not the layout reserved before this file started) */
  }
  function init() {
    build();
    bindIso();
    M.vh = w.innerHeight;
    chooseMode();
    on(w, 'scroll', requestScroll, { passive: true });
    var queued = 0, full = false;
    /* a new window size, fonts or media query: choose the mode again; the page's height changing (images above
       loading, or this block switching modes): only measure again, so a mode change can never trigger another */
    var queue = function (all) {
      if (all !== false) full = true;
      if (queued) return;
      queued = w.requestAnimationFrame(function () { queued = 0; var f = full; full = false; if (f) chooseMode(); else measure(); });
    };
    on(w, 'resize', queue, { passive: true });
    on(w, 'load', queue);
    if ('ResizeObserver' in w) { var ro = new ResizeObserver(function () { queue(false); }); ro.observe(d.body); observers.push(ro); }
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(queue);
    var mr = mm(MQ_REDUCE);
    if (mr && mr.addEventListener) on(mr, 'change', queue);
    var mq = mm(MQ_SCROLL);
    if (mq && mq.addEventListener) on(mq, 'change', queue);
  }
  try { init(); w.__cxReady = true; }
  catch (err) {
    try { teardown(); } catch (e2) {}
    if (w.console && console.error) console.error('capability.js:', err);
  }
})();
