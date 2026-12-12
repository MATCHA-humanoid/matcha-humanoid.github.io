/* Fig. 2 of the paper (system overview), section 02 (vanilla JS, no libraries, no network requests).
   12-09: the story below is switched off in init() (main session; the user wants only the poses of (a) to move).
   Loaded with defer after motion.js; runs only when the motion layer is up (window.__moReady). It touches nothing
   outside its figure ([data-fov]) and only its own four <video> loops.

   index.html holds the final state, which is the paper figure. This file adds:
   - a read-out on the value grid (every mode): pointer or touch over a cell names its tracker and start frame
   - the story, when motion is allowed: it plays once when the figure is in view, with step buttons and pause / replay:
       1 input    the four panels set up, left to right
       2 decide   a decision tick; the candidate window (last 3 s) goes to the value grid; the robot state comes round the
                  loop; the three inputs go into Q together; the four start-from-now values show magnified and the ring lands
                  on the best of them, HERO-S now (no earlier start is shown yet)
       3 rewind   the earlier starts sweep in right to left; the ring rides the running best to HERO-S 0.6 s back (each column
                  up to there is darker) and stays as lighter columns follow; the chosen start p_d slides back with it
       4 track    HERO-S runs from the chosen start; joint targets and PD gains flow to the G1 at 50 Hz; the robot state
                  goes back to the scheduler
     then it rests in the final state (replay button). Off screen it holds; scrolled past, it shows the final state.
   - the reference poses of (a) are four short loops (preload="none", poster = frame 0 = the paper still): during the
     story each comes alive once it has risen in, left to right; at rest they keep looping. A loop plays only while it
     is on screen; pausing the figure pauses them; one round button beside the poses pauses or plays all four (the
     whole pose row is its hit area). Reduced motion (or no IntersectionObserver): posters, the button plays them.
     If the browser refuses to play, the button shows play. For print: paused at frame 0.
   Animated properties: opacity, transform, stroke-dashoffset (see fov.css). If this file does not start, .fov-off
   (set here, or by the check in index.html's <head>) keeps the final state. */
(function () {
  'use strict';

  var d = document, w = window, html = d.documentElement;
  var root = d.querySelector('[data-fov]');
  if (!root) return;
  if (!html.classList || !html.classList.contains('mo-js') || !w.__moReady) {
    if (root.classList) root.classList.add('fov-off');
    return;
  }

  var T = {
    chips: 'Steps of the system overview',
    names: ['Input', 'Decide', 'Rewind', 'Track'],
    step: function (n, s) { return 'Step ' + n + ': ' + s; },
    pause: 'Pause the system overview', play: 'Play the system overview', replay: 'Replay the system overview',
    lpause: 'Pause the reference poses', lplay: 'Play the reference poses'
  };
  var START = [0, 2400, 5900, 8300], END = 11500;
  var LOOP_AT = [900, 1080, 1260, 1440]; /* ms on the clock: each pose starts to move once (a) has risen in, left to right */
  var RUN = [9300, 11200];          /* 50 Hz pulses on the joint-target arrow (ms on the clock) */
  var BACK = 10000;                 /* the robot state goes back to the scheduler */
  var MQ_REDUCE = '(prefers-reduced-motion: reduce)';

  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var now = function () { return w.performance ? performance.now() : Date.now(); };
  var timers = [], listeners = [], observers = [], created = [];
  function on(t, ty, fn, o) { t.addEventListener(ty, fn, o); listeners.push([t, ty, fn, o]); }
  function later(fn, ms) {
    var t = setTimeout(function () { var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); fn(); }, ms);
    timers.push(t); return t;
  }
  function clearLater(t) { if (!t) return; clearTimeout(t); var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }
  function el(tag, cls, parent) { var e = d.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); created.push(e); return e; }
  var cl = function (c, onOff) { root.classList.toggle(c, !!onOff); };

  var cv, ctl, chips = [], btn = null, tip, stepName = null;
  var mode = '', beat = -1;

  /* ================================================================ steps */
  var quickT = 0, nowRaf = 0;
  function setBeat(n, how) {
    if (how === 'now') {
      cl('fov-now', true);
      if (nowRaf) w.cancelAnimationFrame(nowRaf);
      nowRaf = w.requestAnimationFrame(function () { nowRaf = w.requestAnimationFrame(function () { nowRaf = 0; cl('fov-now', false); }); });
    } else if (how === 'quick') {
      cl('fov-quick', true);
      clearLater(quickT);
      quickT = later(function () { quickT = 0; cl('fov-quick', false); }, 650);
    }
    beat = n;
    for (var i = 1; i <= 4; i++) cl('fov-b' + i, n >= i);
    if (stepName) stepName.textContent = T.names[Math.max(1, n) - 1];
    chips.forEach(function (c, i) {
      var cur = i + 1 === Math.max(1, n);
      c.classList.toggle('is-on', cur);
      if (cur) c.setAttribute('aria-current', 'step'); else c.removeAttribute('aria-current');
    });
  }

  /* ================================================================ clock (plays once, pauses, holds off screen) */
  var P = { tau: 0, t0: 0, timer: 0, running: false, paused: false, ended: false, seen: false, vis: false };
  var EVENTS = [];
  START.slice(1).forEach(function (t, i) { EVENTS.push([t, function () { setBeat(i + 2); }]); });
  EVENTS.push([RUN[0], function () { cl('fov-run', true); }]);
  EVENTS.push([BACK, function () { cl('fov-back', true); }]);
  EVENTS.push([RUN[1], function () { cl('fov-run', false); }]);
  LOOP_AT.forEach(function (t, i) { EVENTS.push([t, function () { reachLoop(i, true); }]); });
  EVENTS.push([END, function () { P.ended = true; cl('fov-run', false); cl('fov-back', false); cl('is-hold', false); setBtn(); }]);
  EVENTS.sort(function (a, b) { return a[0] - b[0]; });
  /* paused or held off screen: the running CSS transitions hold too (keyframe animations hold through fov.css) */
  var frozen = [];
  function liveTransitions() {
    if (!root.getAnimations || typeof w.CSSTransition !== 'function') return [];
    try { return root.getAnimations({ subtree: true }).filter(function (a) { return a instanceof w.CSSTransition; }); } catch (e) { return []; }
  }
  function setFrozen(yes) {
    if (yes) {
      if (frozen.length) return;
      frozen = liveTransitions().filter(function (a) { return a.playState === 'running'; });
      frozen.forEach(function (a) { try { a.pause(); } catch (e) {} });
    } else if (frozen.length) {
      var f = frozen; frozen = [];
      f.forEach(function (a) { try { if (a.playState === 'paused') a.play(); } catch (e) {} });
    }
  }
  function flushFrozen() { /* before a jump: what was held ends where it was going */
    var f = frozen; frozen = [];
    f.forEach(function (a) { try { if (a.playState === 'paused') a.finish(); } catch (e) {} });
  }
  function stopClock() {
    if (P.running) { P.tau += now() - P.t0; P.running = false; }
    clearLater(P.timer); P.timer = 0;
  }
  function runClock() {
    stopClock();
    var go = mode === 'auto' && P.seen && P.vis && !P.paused && !P.ended;
    cl('is-hold', mode === 'auto' && P.seen && !P.ended && !go);
    setFrozen(mode === 'auto' && P.seen && !P.ended && !go);
    if (!go) { setBtn(); return; }
    var nx = null;
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i][0] > P.tau + 0.5) { nx = EVENTS[i]; break; }
    if (!nx) { P.ended = true; setBtn(); return; }
    var nd = need(nx[0]);
    if (nd && !V[nd]) { setBtn(); return; } /* the panel of the next step is not in view yet: wait (what plays now finishes) */
    P.running = true; P.t0 = now();
    P.timer = later(function () {
      P.running = false; P.timer = 0; P.tau = nx[0];
      nx[1]();
      runClock();
    }, Math.max(16, nx[0] - P.tau));
    setBtn();
  }
  function setBtn() {
    var was = figPaused;
    figPaused = mode === 'auto' && P.paused && !P.ended;
    if (was !== figPaused) syncLoops();
    cl('is-paused', mode === 'auto' && P.paused && !P.ended);
    cl('is-ended', mode === 'auto' && P.ended);
    if (btn) btn.setAttribute('aria-label', P.ended ? T.replay : P.paused ? T.play : T.pause);
  }
  /* the transient classes that belong to a clock time (used when jumping) */
  function transients(tau) {
    cl('fov-run', tau >= RUN[0] && tau < RUN[1]);
    cl('fov-back', tau >= BACK && tau < END);
    LOOP_AT.forEach(function (t, i) { reachLoop(i, tau >= t); });
  }
  function beatAt(tau) { return tau >= START[3] ? 4 : tau >= START[2] ? 3 : tau >= START[1] ? 2 : 1; }
  function finishNow() {
    stopClock();
    flushFrozen();
    P.seen = true; P.ended = true; P.tau = END;
    cl('fov-run', false); cl('fov-back', false); cl('is-hold', false);
    setBeat(4, 'now'); setBtn();
    LOOP_AT.forEach(function (t, i) { reachLoop(i, true); });
  }
  function togglePlay() {
    if (P.ended) {
      flushFrozen();
      P.tau = 0; P.ended = false; P.paused = false; P.seen = true;
      lpUser = null;
      transients(0);
      setBeat(0, 'now');
      later(function () { setBeat(1); runClock(); }, 60);
      return;
    }
    P.paused = !P.paused;
    runClock();
  }
  function goTo(n) {
    if (mode !== 'auto') return;
    stopClock();
    flushFrozen();
    P.seen = true; P.ended = false; P.paused = false;
    P.tau = START[n - 1];
    transients(P.tau);
    setBtn();
    /* the step's own entrance plays again: from the state just before it, quickly, then the step as usual */
    setBeat(n - 1, 'quick');
    later(function () { cl('fov-quick', false); setBeat(n); runClock(); }, 380);
  }

  /* ================================================================ loops (the four reference poses of (a)) */
  /* o: { v: <video>, wrap, vis: on screen, reached: the story has brought it in }. lpUser: null (default) | true | false */
  var LP = [], lpUser = null, autoLoops = false, figPaused = false, lpBtn = null, lpBox = null, lpOn = null, lpShown = null;
  var ariaSet = [], roleWas = null, printing = false;
  function reachedLoop(o) { return mode !== 'auto' || o.reached; }
  function loopsOn() { return lpUser !== null ? lpUser : autoLoops && !figPaused; } /* what the reader or the figure asks for */
  function playLoop(o) {
    var p;
    var refused = function () { lpUser = false; syncLoops(); };
    try { p = o.v.play(); } catch (e) { refused(); return; }
    if (p && typeof p.catch === 'function') p.catch(function (err) { if (err && err.name === 'AbortError') return; refused(); });
  }
  function syncLoops() {
    if (!LP.length) return;
    var want = loopsOn() && !printing;
    LP.forEach(function (o) {
      if (want && o.vis && reachedLoop(o)) { if (o.v.paused) playLoop(o); }
      else if (!o.v.paused) o.v.pause();
    });
    if (lpBtn) {
      var shown = LP.some(reachedLoop), onNow = loopsOn();
      if (lpOn !== onNow) { lpOn = onNow; lpBtn.classList.toggle('is-pl', onNow); lpBtn.setAttribute('aria-label', onNow ? T.lpause : T.lplay); }
      if (lpShown !== shown) { lpShown = shown; lpBtn.classList.toggle('is-shown', shown); }
    }
  }
  function toFrame0(o) { /* back to frame 0, which is its poster (the paper still), paused */
    if (!o.v.paused) o.v.pause();
    try { if (o.v.readyState > 0 && o.v.currentTime > 0) o.v.currentTime = 0; } catch (e) {}
  }
  function reachLoop(i, yes) {
    var o = LP[i];
    if (!o || o.reached === yes) return;
    o.reached = yes;
    if (!yes) toFrame0(o);
    syncLoops();
  }
  function buildLoops() {
    var hasIO = 'IntersectionObserver' in w;
    $$('.fov-vw', root).forEach(function (wrap) {
      var v = $('video', wrap);
      if (!v || typeof v.play !== 'function') return; /* a copy that shows posters only */
      v.muted = true; /* some browsers autoplay only when the property, not just the attribute, is set */
      LP.push({ v: v, wrap: wrap, vis: !hasIO, reached: false });
      /* the poster image over the loop (there for no JavaScript, where the browser would draw video controls) goes once it plays */
      on(v, 'playing', function () { wrap.classList.add('is-live'); });
    });
    if (!LP.length) return;
    autoLoops = mode === 'auto';
    /* one button for the four loops, in a box that takes panel (a)'s box in every layout (fov.css): the pose row is its
       hit area, its round badge sits left of the first pose. The canvas becomes a group (its label stays) and its
       drawing is hidden from assistive tech, so that the button can be reached. */
    lpBox = el('div', 'fov-p fov-pau', cv);
    lpBtn = el('button', 'fov-lp', lpBox);
    lpBtn.type = 'button';
    lpBtn.innerHTML = '<span class="fov-lg" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path class="i-pause" d="M9.25 7.5v9M14.75 7.5v9"/><path class="i-play" d="M9.5 7.2v9.6l7.6-4.8z"/></svg></span>';
    on(lpBtn, 'click', function () { lpUser = !loopsOn(); syncLoops(); });
    roleWas = cv.getAttribute('role');
    cv.setAttribute('role', 'group');
    Array.prototype.forEach.call(cv.children, function (k) {
      if (k !== lpBox && !k.hasAttribute('aria-hidden')) { k.setAttribute('aria-hidden', 'true'); ariaSet.push(k); }
    });
    if (hasIO) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          for (var i = 0; i < LP.length; i++) if (LP[i].wrap === en.target) LP[i].vis = en.isIntersecting && en.intersectionRatio >= 0.2;
        });
        syncLoops();
      }, { threshold: [0, 0.2, 0.5] });
      LP.forEach(function (o) { io.observe(o.wrap); });
      observers.push(io);
    }
    on(w, 'beforeprint', function () { printing = true; LP.forEach(toFrame0); });
    on(w, 'afterprint', function () { printing = false; syncLoops(); });
    syncLoops();
  }
  function warmLoops() { /* the story has started: let the loops load before they are reached */
    LP.forEach(function (o) { if (o.v.preload !== 'auto') o.v.preload = 'auto'; });
  }

  /* ================================================================ controls */
  function buildControls() {
    ctl = $('.fov-ctl', root);
    if (!ctl) throw new Error('fov: no .fov-ctl');
    btn = el('button', 'fov-play', ctl);
    btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/><path class="i-replay" d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';
    btn.addEventListener('click', togglePlay);
    var g = el('div', 'fov-chips', ctl);
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', T.chips);
    chips = T.names.map(function (nm, i) {
      var c = el('button', 'fov-chip', g);
      c.type = 'button';
      c.setAttribute('aria-label', T.step(i + 1, nm));
      c.innerHTML = '<span aria-hidden="true">' + (i + 1) + '</span><b aria-hidden="true"></b>';
      c.lastChild.textContent = nm;
      c.addEventListener('click', function () { goTo(i + 1); });
      return c;
    });
    stepName = el('span', 'fov-stepname', ctl); /* phones: the pills show numbers, this the current step's name */
    stepName.setAttribute('aria-hidden', 'true');
  }

  /* ================================================================ read-out on the value grid */
  var NAMES = ['SONIC', 'GAC', 'SceneBot', 'HERO-S'];
  var hideTip = function () {};
  function bindReadout() {
    tip = $('.fov-tip', root);
    var offs = [];
    hideTip = function () {
      if (tip) tip.classList.remove('is-on');
      offs.forEach(function (f) { f(); });
    };
    $$('.fov-hit', root).forEach(function (hit) {
      var svg = hit.ownerSVGElement, rd = $('.fov-rd', svg), rc = rd && rd.firstChild;
      var x0 = +hit.getAttribute('data-x0'), pitch = +hit.getAttribute('data-pitch'), rh = +hit.getAttribute('data-rh');
      var rows = hit.getAttribute('data-rows').split(',').map(Number);
      var labs = $$('.fov-rl', svg), hv = null;
      var cw = pitch * 0.82;
      if (!rd || !tip || !svg.getScreenCTM) return;
      function off() { rd.classList.remove('is-on'); if (hv) { hv.classList.remove('is-hv'); hv = null; } }
      offs.push(off);
      function show(e) {
        var m = svg.getScreenCTM();
        if (!m) return;
        var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
        var q = p.matrixTransform(m.inverse());
        var c = Math.max(0, Math.min(30, Math.round((q.x - x0 - cw / 2) / pitch)));
        /* while the story runs, only what is drawn has a read-out: nothing before Decide, the now column during it */
        if (mode === 'auto' && beat >= 0 && (beat < 2 || (beat === 2 && c !== 30))) { hideTip(); return; }
        var r = 0, best = Infinity;
        rows.forEach(function (y, i) { var dd = Math.abs(q.y - y); if (dd < best) { best = dd; r = i; } });
        rc.setAttribute('x', x0 + c * pitch - 1.5); rc.setAttribute('y', rows[r] - rh / 2 - 1.5);
        rd.classList.add('is-on');
        if (hv !== labs[r]) { if (hv) hv.classList.remove('is-hv'); hv = labs[r] || null; if (hv) hv.classList.add('is-hv'); }
        tip.classList.toggle('is-touch', e.pointerType === 'touch');
        var back = (30 - c) / 10;
        tip.innerHTML = '';
        tip.appendChild(d.createTextNode(NAMES[r] + ' '));
        var i_ = d.createElement('i');
        i_.textContent = back === 0 ? 'start now' : 'start ' + back.toFixed(1) + ' s back';
        tip.appendChild(i_);
        var cvr = cv.getBoundingClientRect();
        var cx = (x0 + c * pitch + cw / 2) * m.a + m.e, cy = (rows[r] - rh / 2) * m.d + m.f;
        tip.style.left = Math.max(70, Math.min(cvr.width - 70, cx - cvr.left)) + 'px';
        tip.style.top = (cy - cvr.top) + 'px';
        tip.classList.add('is-on');
      }
      /* a mouse leaving hides it; a finger lifting (or turning into a scroll) does not: it stays until the next tap
         elsewhere or until the grid leaves the screen */
      function hide(e) { if (e && e.pointerType === 'touch') return; hideTip(); }
      on(hit, 'pointermove', show, { passive: true });
      on(hit, 'pointerdown', show, { passive: true });
      on(hit, 'pointerleave', hide);
      on(hit, 'pointercancel', hide);
    });
    on(d, 'pointerdown', function (e) {
      var t = e.target;
      if (tip && !(t && t.classList && t.classList.contains('fov-hit'))) hideTip();
    }, { passive: true });
    var pb = $('.fov-pb', root);
    if (pb && 'IntersectionObserver' in w) {
      var tio = new IntersectionObserver(function (es) { if (!es[es.length - 1].isIntersecting) hideTip(); }, { threshold: 0 });
      tio.observe(pb);
      observers.push(tio);
    }
  }

  /* ================================================================ modes */
  /* what is on screen: the canvas (play / hold), and the panels a step needs (tall layouts show them one by one):
     the story starts once panel (a) is in view, steps 2-3 wait for panel (b), step 4 for panel (c) */
  var V = { cv: false, a: false, b: false, c: false };
  function need(t) { return t >= START[3] ? 'c' : t >= START[1] ? 'b' : null; }
  function watch() {
    if (!('IntersectionObserver' in w)) { finishNow(); return; }
    var th = []; for (var i = 0; i <= 20; i++) th.push(i / 20);
    var parts = [[cv, 'cv'], [$('.fov-pa', root), 'a'], [$('.fov-pb', root), 'b'], [$('.fov-pc', root), 'c']];
    var keyOf = new WeakMap();
    parts.forEach(function (p) { if (p[0]) keyOf.set(p[0], p[1]); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (mode !== 'auto') return;
        var k = keyOf.get(en.target), r = en.boundingClientRect, vh = w.innerHeight || 800;
        if (k === 'cv' && !en.isIntersecting && r.bottom < 0) { if (!P.ended) finishNow(); return; } /* scrolled past: the final state */
        var full = Math.min(r.height, vh), shown = en.isIntersecting ? en.intersectionRect.height : 0;
        V[k] = shown >= (k === 'cv' ? 0.2 : k === 'a' ? 0.6 : 0.45) * full;
      });
      P.vis = V.cv;
      if (!P.seen && V.cv && V.a) { P.seen = true; warmLoops(); setBeat(1); }
      runClock();
    }, { threshold: th });
    parts.forEach(function (p) { if (p[0]) io.observe(p[0]); });
    observers.push(io);
  }
  function init() {
    cv = $('.fov-cv', root);
    if (!cv || !$('.fov-ring', root)) throw new Error('fov: figure incomplete');
    root.classList.add('fov-js');
    bindReadout();
    var WHERE = false;
    try { WHERE = !!(w.CSS && CSS.supports && CSS.supports('selector(:where(a))')); } catch (e) {}
    var reduce = w.matchMedia && w.matchMedia(MQ_REDUCE).matches;
    /* main session 12-09: no story (user: only the poses of (a) should move). The figure stands in its final state, the paper
       figure; the four pose loops play while on screen (their button pauses them), except with reduced motion (posters, the
       button plays them) */
    mode = 'static'; root.classList.add('fov-static'); buildLoops();
    if (html.classList.contains('mo') && !reduce && ('IntersectionObserver' in w)) {
      autoLoops = true; syncLoops();
      var mr0 = w.matchMedia && w.matchMedia(MQ_REDUCE);
      if (mr0 && mr0.addEventListener) on(mr0, 'change', function () { autoLoops = !mr0.matches; lpUser = null; syncLoops(); });
    }
    return;
    mode = 'auto';
    buildControls();
    buildLoops();
    root.classList.add('fov-anim');
    /* on screen or above it already (a reload mid-page, a #link): rest in the final state, replay at hand */
    var r = cv.getBoundingClientRect();
    if (r.top < (w.innerHeight || 800) * 0.85) finishNow();
    else { setBeat(0, 'now'); setBtn(); }
    watch();
    var mr = w.matchMedia && w.matchMedia(MQ_REDUCE);
    if (mr && mr.addEventListener) on(mr, 'change', function () { if (mr.matches) { finishNow(); autoLoops = false; lpUser = null; syncLoops(); } });
  }
  function teardown() {
    timers.slice().forEach(clearTimeout); timers = [];
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    observers.forEach(function (o) { o.disconnect(); });
    if (nowRaf) w.cancelAnimationFrame(nowRaf);
    LP.forEach(function (o) { try { toFrame0(o); } catch (e) {} });
    ariaSet.forEach(function (k) { k.removeAttribute('aria-hidden'); });
    if (roleWas !== null && cv) cv.setAttribute('role', roleWas);
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    $$('.fov-vw', root).forEach(function (k) { k.classList.toggle('is-live', false); });
    ['fov-js', 'fov-anim', 'fov-static', 'fov-quick', 'fov-now', 'fov-b1', 'fov-b2', 'fov-b3', 'fov-b4', 'fov-run', 'fov-back',
     'is-paused', 'is-ended', 'is-hold'].forEach(function (c) { root.classList.remove(c); });
    root.classList.add('fov-off');
  }
  try { init(); w.__fovReady = true; }
  catch (err) {
    try { teardown(); } catch (e2) {}
    if (w.console && console.error) console.error('fov.js:', err);
  }
})();
