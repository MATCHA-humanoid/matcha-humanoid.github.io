/* Fig. 3 of the paper, drawn natively (section 03, #composition; vanilla JS, no libraries, no network requests).
   Loaded with defer after motion.js. It never touches anything outside its <figure data-fcp>.

   index.html already holds the complete final state (see fcp.css). This file adds:
   - read-outs (every mode): hovering or tapping a bar, a segment or a weight shows its tracker / name and its
     time span, read from the markup (data-n, data-s: the paper's episode files, steps / 50 Hz)
   - the story, when motion is allowed (html.mo, motion.js up, no reduced motion), played once when the rows of the
     shown layout are in view: the rows and the axis set up; a playhead sweeps the 41.28 s run at an even pace; both
     bars fill behind it in the tracker colours (the moving track uncovers each label with its colour); the hard
     switch stops dead at 27.4 s (cross, "falls at 27.4 s"); each snapshot's veil lifts and its connector draws when
     the playhead reaches its time; then the figure rests in the final state. On phones the playhead waits at 20.0 s
     until the second timeline is in view. Pause / replay button. Nothing runs while the figure is off screen.
   - the snapshot loops (one <video> per snapshot and layout, preload="none", poster = the paper still = frame 0):
     each plays only while it is on screen and, during the story, once the playhead has reached its time (from
     frame 0, so the still comes alive in place); pausing the figure pauses them; a click or tap on a loop pauses
     or plays it (a button over the frame: "Pause the clip: dance"). Reduced motion (or no IntersectionObserver):
     posters with a play badge, a click plays the loop. If the browser refuses to play, the play badge shows.
   Animated: transform, opacity, stroke-dashoffset (classes, fcp.css) and the transforms of the playhead and of
   the two empty tracks (here, in px, from widths measured on resize, never while scrolling).
   If set-up throws, everything it added is removed: the final state stays. Only global: window.__fcpReady. */
(function () {
  'use strict';

  var d = document, w = window, html = d.documentElement;
  var root = d.querySelector('[data-fcp]');
  if (!root || !root.classList || !root.querySelector) return;

  var T = { pause: 'Pause the figure', play: 'Play the figure', replay: 'Play the figure again', lpause: 'Pause the clip: ', lplay: 'Play the clip: ' };
  var ROW = { m: 'MATCHA', h: 'hard switch', s: 'segment', w: 'weight' };
  var MQ_N = '(max-width: 540px)', MQ_REDUCE = '(prefers-reduced-motion: reduce)';
  var T_END = 41.28;          /* s, MATCHA's run (2064 steps at 50 Hz) */
  var T_HS = 27.42;           /* s, the hard switch's bar ends (last step 1370 = falls at 27.4 s) */
  var SETUP = 1200;           /* ms: rows and axis set up before the playhead starts */
  var SWEEP = 9200;           /* ms: the whole run, at an even pace */
  var TAIL = 900;             /* ms: the playhead fades, the dimmed rows come back */

  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var mm = function (q) { return w.matchMedia ? w.matchMedia(q) : null; };
  var matches = function (q) { var m = mm(q); return !!(m && m.matches); };
  var num = function (e, a) { return parseFloat(e.getAttribute(a)); };

  var created = [], listeners = [], observers = [], timers = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function el(tag, cls, parent) { var e = d.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); created.push(e); return e; }
  function later(fn, ms) { var t = setTimeout(function () { var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); fn(); }, ms); timers.push(t); return t; }

  var board = $('.fcp-board', root);
  var lays = [], lay = null, tip = null, btns = [];
  var animate = false;
  var LP = [], autoLoops = false; /* the loops; whether they play by themselves */

  /* ================================================================ set-up */
  function readLayout(le) {
    var L = { el: le, blocks: [], events: [], cur: [], k: 0 };
    $$('.fcp-blk', le).forEach(function (be) {
      var B = { el: be, t0: num(be, 'data-t0'), t1: num(be, 'data-t1'), W: 0, rows: {} };
      ['m', 'h', 's', 'w'].forEach(function (r) { B.rows[r] = $('.fcp-p-' + r, be); });
      B.axis = $('.fcp-p-a', be);
      B.covM = $('.fcp-p-m .fcp-cov', be);
      B.covH = $('.fcp-p-h .fcp-cov', be);
      L.blocks.push(B);
      $$('.fcp-tile[data-t], .fcp-c[data-t], .fcp-fall[data-t]', be).forEach(function (e) {
        L.events.push({ t: num(e, 'data-t'), e: e, c: 'is-on', lp: e.classList.contains('fcp-tile') });
      });
      if (B.covH && B.t0 < T_HS && T_HS <= B.t1) L.events.push({ t: T_HS, e: B.covH, c: 'is-gone' });
      $$('.fcp-sl, .fcp-wk', be).forEach(function (e) { L.cur.push({ a: num(e, 'data-a'), b: num(e, 'data-b'), e: e, on: false }); });
    });
    L.events.sort(function (a, b) { return a.t - b.t; });
    if (!L.blocks.length) throw new Error('fcp: layout without blocks');
    /* two timelines (phones): the playhead waits at the end of the first until the second one's rows are in view */
    if (L.blocks.length > 1) L.gate = { t: L.blocks[1].t0, rows: $('.fcp-rows', L.blocks[1].el), r: 0 };
    return L;
  }
  function build() {
    if (!board) throw new Error('fcp: no board');
    lays = $$('.fcp-lay', root).map(readLayout);
    if (lays.length !== 2) throw new Error('fcp: two layouts expected');
    tip = el('div', 'fcp-tip', board);
    tip.setAttribute('aria-hidden', 'true');
    root.classList.add('fcp-js');
  }
  function pickLayout() { lay = lays[matches(MQ_N) ? 1 : 0]; }
  function measure() {
    lays.forEach(function (L) {
      L.blocks.forEach(function (B) {
        B.W = B.rows.m ? B.rows.m.getBoundingClientRect().width : 0;
        if (B.pill) B.ph2 = B.pill.offsetWidth / 2;
        if (B.ph && B.rows.m && B.rows.h && B.axis && B.W) {
          /* the line through the two bars (from .45 em above MATCHA), the stub across the axis down to the read-out */
          var em = parseFloat(w.getComputedStyle(B.el).fontSize) || 12;
          var mT = B.rows.m.offsetTop, mB = mT + B.rows.m.offsetHeight, hB = B.rows.h.offsetTop + B.rows.h.offsetHeight;
          var aT = B.axis.offsetTop, pT = B.pw.offsetTop;
          var put = function (e, top, h) { e.style.top = top.toFixed(1) + 'px'; e.style.height = Math.max(0, h).toFixed(1) + 'px'; };
          put(B.phM, mT - .45 * em, mB - mT + .45 * em);
          put(B.phH, mB, hB - mB);
          put(B.phS, aT - .32 * em, pT - aT + .32 * em);
          B.tks = $$('.fcp-tk', B.axis).map(function (e) { return { e: e, x: parseFloat(e.style.left) / 100 * B.W, hw: e.offsetWidth / 2, u: e.classList.contains('is-under') }; });
        }
      });
    });
  }

  /* ================================================================ the story */
  var P = { tau: 0, raf: 0, last: 0, playing: false, paused: false, ended: false, seen: false, vis: false, phase: '', armed: false, hold: false, gen: 0 };

  function buildPlayheads() {
    lays.forEach(function (L) {
      L.blocks.forEach(function (B) {
        var rows = $('.fcp-rows', B.el);
        if (B.t0 < T_HS && T_HS <= B.t1) L.fell = B; /* from the fall on, the line runs through the MATCHA bar only */
        B.phw = el('div', 'fcp-phw', rows);
        B.phw.setAttribute('aria-hidden', 'true');
        B.ph = el('i', 'fcp-ph', B.phw);
        B.phM = el('i', 'fcp-ph-m', B.ph);
        B.phH = el('i', 'fcp-ph-h', B.ph);
        B.phS = el('i', 'fcp-ph-s', B.ph);
        B.pw = el('span', 'fcp-pw', B.phw);
        B.pill = el('span', 'fcp-pill', B.pw);
        /* the episode time as rolling digits (transforms only: no layout while it counts) */
        var strip = function (cs) { return '<span class="fcp-dg"><span class="fcp-ds">' + cs.map(function (c) { return '<i>' + c + '</i>'; }).join('') + '</span></span>'; };
        var D = '0123456789'.split('');
        B.pill.innerHTML = strip([' ', '1', '2', '3', '4']) + strip(D) + '<span class="fcp-dp">.</span>' + strip(D) + '<span class="fcp-su"> s</span>';
        B.dg = $$('.fcp-ds', B.pill);
        B.dk = [-1, -1, -1];
      });
    });
    btns = lays.map(function () {
      var b = el('button', 'fcp-play', board);
      b.type = 'button';
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/><path class="i-replay" d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';
      b.addEventListener('click', toggle);
      return b;
    });
    /* each layout has its own button (only the shown one is in the tab order: the other layout is display: none) */
    lays.forEach(function (L, i) {
      L.btn = btns[i];
      if (L.fell) { L.events.push({ t: T_HS, e: L.fell.phw, c: 'is-fell' }); L.events.sort(function (a, b) { return a.t - b.t; }); }
    });
    syncButtons();
  }
  function syncButtons() {
    if (!btns.length) return;
    btns.forEach(function (b, i) {
      b.style.display = lays[i] === lay ? '' : 'none';
      b.setAttribute('aria-label', P.ended ? T.replay : (P.paused || !P.playing) ? T.play : T.pause);
    });
    root.classList.toggle('is-paused', !P.ended && (P.paused || !P.playing));
    root.classList.toggle('is-ended', P.ended);
  }

  /* the episode time shown at clock time tau (ms) */
  function epTime(tau) { return Math.max(0, Math.min(T_END, (tau - SETUP) / SWEEP * T_END)); }

  /* draw layout L at episode time t: the two empty tracks, the playhead, the read-out, the reached elements */
  function draw(L, t, at) {
    L.blocks.forEach(function (B) {
      var span = B.t1 - B.t0, p = Math.max(0, Math.min(1, (t - B.t0) / span));
      var ph = Math.max(0, Math.min(1, (Math.min(t, T_HS) - B.t0) / span));
      /* the track is 1 px wider than the bar on each side (fcp.css): it leaves the bar entirely at p = 1 */
      if (B.covM) B.covM.style.transform = 'translate3d(' + (p * (B.W + 2)).toFixed(1) + 'px,0,0)';
      if (B.covH) B.covH.style.transform = 'translate3d(' + (ph * (B.W + 2)).toFixed(1) + 'px,0,0)';
      if (B.ph) {
        var here = t >= B.t0 && (t < B.t1 || (B.t1 >= T_END - 1e-6 && t <= B.t1)) && P.phase === 'sweep';
        if (here !== B.here) { B.here = here; B.phw.classList.toggle('is-here', here); }
        B.ph.style.transform = 'translate3d(' + (p * B.W).toFixed(1) + 'px,0,0)';
        var x = Math.min(B.W + 6 - (B.ph2 || 20), p * B.W); /* the read-out stays on the board at the end of the run */
        B.pw.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
        /* the read-out takes the place of the tick numerals it passes */
        if (B.tks) B.tks.forEach(function (k) {
          var u = here && !at && Math.abs(k.x - x) < (B.ph2 || 20) + k.hw + 4;
          if (u !== k.u) { k.u = u; k.e.classList.toggle('is-under', u); }
        });
        var v = Math.round(t * 10), k = [Math.floor(v / 100), Math.floor(v / 10) % 10, v % 10];
        for (var i = 0; i < 3; i++) if (k[i] !== B.dk[i]) { B.dk[i] = k[i]; B.dg[i].style.transform = 'translate3d(0,' + (-k[i]) + 'em,0)'; }
      }
    });
    /* elements reached by the playhead (forward only; a reset starts the list again) */
    var lp = false;
    while (L.k < L.events.length && L.events[L.k].t <= t + 1e-9) { L.events[L.k].e.classList.add(L.events[L.k].c); if (L.events[L.k].lp) lp = true; L.k++; }
    if (lp) syncLoops(); /* a snapshot was reached: its loop starts (from frame 0) */
    L.cur.forEach(function (c) {
      var onNow = !at && P.phase === 'sweep' && t >= c.a && t < c.b;
      if (onNow !== c.on) { c.on = onNow; c.e.classList.toggle('is-cur', onNow); }
    });
  }
  function resetLayout(L) {
    L.k = 0;
    L.events.forEach(function (ev) { ev.e.classList.remove(ev.c); });
    L.cur.forEach(function (c) { c.on = false; c.e.classList.remove('is-cur'); });
    L.blocks.forEach(function (B) {
      B.here = false;
      if (B.phw) B.phw.classList.remove('is-here');
      if (B.tks) B.tks.forEach(function (k) { k.u = false; k.e.classList.remove('is-under'); });
    });
    LP.forEach(function (o) { if (o.L === L) rewindLoop(o); });
  }
  function nowFor(fn, after) { /* change classes without any transition; then (two frames on, transitions back) after() */
    root.classList.add('fcp-now');
    fn();
    void root.offsetWidth;
    w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { root.classList.remove('fcp-now'); if (after) after(); }); });
  }
  function setPhase(ph) {
    if (ph === P.phase) return;
    P.phase = ph;
    root.classList.toggle('fcp-set', ph === 'setup' || ph === 'sweep' || ph === 'tail');
    root.classList.toggle('fcp-sweep', ph === 'sweep');
    root.classList.toggle('fcp-run', ph === 'sweep');
  }
  function startState(after) {
    nowFor(function () {
      root.classList.add('fcp-anim');
      root.classList.remove('fcp-out');
      setPhase('');
      root.classList.remove('fcp-set', 'fcp-sweep', 'fcp-run');
      lays.forEach(function (L) { resetLayout(L); draw(L, 0, true); });
    }, after);
  }
  function tick(ts) {
    P.raf = 0;
    if (!P.playing || P.paused || !P.vis) { P.last = 0; return; }
    var dt = P.last ? Math.min(64, ts - P.last) : 16;
    P.last = ts;
    P.tau += dt;
    step();
    if (P.playing && !P.paused && !P.hold) P.raf = w.requestAnimationFrame(tick);
  }
  function step() {
    var tau = P.tau, g = lay.gate;
    if (g && !g.done && epTime(tau) >= g.t && tau < SETUP + SWEEP && g.r >= 0.85) g.done = true;
    if (g && !g.done && epTime(tau) >= g.t && tau < SETUP + SWEEP) {
      /* phones: the playhead waits at 20.0 s (the end of the first timeline) until the second one is in view
         (once it has gone on, it never waits again in this run) */
      var gt = g.t - 0.004;
      if (epTime(P.tau) > gt) P.tau = SETUP + gt / T_END * SWEEP;
      P.hold = true;
      draw(lay, gt, false);
      return;
    }
    if (tau < SETUP) setPhase('setup');
    else if (tau < SETUP + SWEEP) setPhase('sweep');
    else if (tau < SETUP + SWEEP + TAIL) {
      if (P.phase !== 'tail') lay.blocks.forEach(function (B) { if (B.tks) B.tks.forEach(function (k) { k.u = false; k.e.classList.remove('is-under'); }); });
      setPhase('tail');
    }
    else { finish(false); return; }
    draw(lay, epTime(tau), false);
  }
  function run() {
    if (P.raf || !P.armed || P.hold || !P.playing || P.paused || !P.vis) return;
    P.last = 0;
    P.raf = w.requestAnimationFrame(tick);
  }
  function stop() { if (P.raf) w.cancelAnimationFrame(P.raf); P.raf = 0; P.last = 0; }
  function play(again) { /* from the start (again: a replay, which first fades the finished figure out) */
    stop();
    var gen = ++P.gen;
    P.armed = false; P.hold = false;
    lays.forEach(function (L) { if (L.gate) L.gate.done = false; });
    P.tau = 0; P.playing = true; P.paused = false; P.ended = false; P.seen = true;
    syncButtons();
    var start = function () {
      if (gen !== P.gen) return;
      /* the clock starts only once the start state is in place with transitions back on, so the set-up is seen */
      startState(function () { if (gen !== P.gen) return; P.armed = true; run(); });
      /* the four loops of the shown layout start loading now, so each is ready when the playhead reaches it */
      LP.forEach(function (o) { o.user = null; if (o.L === lay && autoLoops && o.v.preload === 'none') o.v.preload = 'auto'; });
      syncLoops();
    };
    if (again) { root.classList.add('fcp-out'); later(start, 260); } else start();
  }
  /* the final state: the classes of the animation go; what stays is index.html's markup */
  function finish(at) {
    stop();
    P.gen++;
    P.playing = false; P.paused = false; P.ended = true; P.seen = true; P.hold = false; P.tau = SETUP + SWEEP + TAIL;
    var done = function () {
      lays.forEach(function (L) { draw(L, T_END, true); });
      root.classList.remove('fcp-anim', 'fcp-set', 'fcp-sweep', 'fcp-run', 'fcp-out');
      P.phase = '';
      syncLoops();
    };
    if (at) nowFor(done); else done();
    syncButtons();
  }
  function toggle() {
    if (P.ended || !P.playing) { play(P.ended); return; }
    P.paused = !P.paused;
    syncButtons();
    LP.forEach(function (o) { o.user = null; }); /* the figure's button holds or frees every loop */
    syncLoops();
    if (!P.paused) run(); else stop();
  }
  function watch() {
    /* the board: pause below 12 % in view, resume above; scrolled past unseen: the final state */
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        var r = en.boundingClientRect;
        if (!en.isIntersecting && r.bottom < 0) { if (!P.ended) finish(true); P.vis = false; return; } /* scrolled past */
        P.vis = en.isIntersecting && en.intersectionRatio >= 0.12;
      });
      if (P.vis) run(); else stop();
    }, { threshold: [0, 0.12] });
    io.observe(board);
    observers.push(io);
    /* the story starts when 90 % of the shown layout's (first) rows are in view; 85 % of the second
       timeline's rows release the playhead waiting at 20.0 s */
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        var ratio = en.isIntersecting ? en.intersectionRatio : 0;
        lays.forEach(function (L) {
          if (L.gate && en.target === L.gate.rows) L.gate.r = ratio;
          if (L !== lay || en.target !== $('.fcp-rows', L.blocks[0].el)) return;
          if (!P.seen && ratio >= 0.9) { P.vis = true; play(false); }
        });
      });
      if (P.hold && lay.gate && lay.gate.r >= 0.85) { P.hold = false; run(); }
    }, { threshold: [0, 0.3, 0.6, 0.85, 0.9, 1] });
    lays.forEach(function (L) {
      rio.observe($('.fcp-rows', L.blocks[0].el));
      if (L.gate) rio.observe(L.gate.rows);
    });
    observers.push(rio);
  }
  function relayout() { /* a new window size: measure again; another layout: show it at the current moment */
    var was = lay;
    pickLayout();
    measure();
    syncButtons();
    if (!animate) return;
    if (lay !== was) {
      /* the new layout decides again whether to wait (not if its playhead is already past the wait) */
      if (lay.gate) lay.gate.done = epTime(P.tau) >= lay.gate.t;
      if (P.hold) { P.hold = false; later(run, 0); }
      if (P.ended || !root.classList.contains('fcp-anim')) return;
      nowFor(function () { resetLayout(lay); draw(lay, epTime(P.tau), false); });
    } else if (root.classList.contains('fcp-anim')) draw(lay, epTime(P.tau), false);
  }

  /* ================================================================ loops */
  /* o: { v: <video>, tile, L: its layout, b: its button, vis: on screen, user: null (default) | true (play) | false (pause) } */
  function reachedLoop(o) { return !root.classList.contains('fcp-anim') || o.tile.classList.contains('is-on'); }
  function wantLoop(o) {
    if (!o.vis || !reachedLoop(o)) return false;
    if (o.user !== null) return o.user;
    return autoLoops && !(P.playing && P.paused);
  }
  function markLoop(o, playing) {
    var ask = !playing && (o.user === false || (o.user === null && !autoLoops));
    if (o.pl !== playing) { o.pl = playing; o.b.classList.toggle('is-pl', playing); o.b.setAttribute('aria-label', (playing ? T.lpause : T.lplay) + o.name); }
    if (o.ask !== ask) { o.ask = ask; o.b.classList.toggle('is-ask', ask); }
  }
  function playLoop(o) {
    var p;
    var refused = function () { o.user = false; if (!o.v.paused) o.v.pause(); markLoop(o, false); };
    try { p = o.v.play(); } catch (e) { refused(); return; }
    if (p && typeof p.catch === 'function') p.catch(function (err) { if (err && err.name === 'AbortError') return; refused(); });
  }
  function syncLoops() {
    LP.forEach(function (o) {
      var want = wantLoop(o);
      if (want) { if (o.v.paused) playLoop(o); }
      else if (!o.v.paused) o.v.pause();
      markLoop(o, want);
    });
  }
  function rewindLoop(o) { /* back to frame 0 (= its poster), paused: the start state of the story */
    o.user = null;
    if (!o.v.paused) o.v.pause();
    try { if (o.v.readyState > 0 && o.v.currentTime > 0) o.v.currentTime = 0; } catch (e) {}
    markLoop(o, false);
  }
  function buildLoops() {
    var hasIO = 'IntersectionObserver' in w;
    autoLoops = hasIO && !matches(MQ_REDUCE);
    $$('.fcp-tile', root).forEach(function (tile) {
      var v = $('.fcp-media video', tile);
      if (!v || typeof v.play !== 'function') return; /* a copy that shows posters only */
      var L = null;
      lays.forEach(function (x) { if (x.el.contains(tile)) L = x; });
      var act = $('.fcp-act', tile);
      var o = { v: v, tile: tile, L: L, vis: !hasIO, user: null, pl: null, ask: null, name: act ? act.textContent : '' };
      o.b = el('button', 'fcp-vt', v.parentNode);
      o.b.type = 'button';
      o.b.innerHTML = '<span class="fcp-vg" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path class="i-pause" d="M9.25 7.5v9M14.75 7.5v9"/><path class="i-play" d="M9.5 7.2v9.6l7.6-4.8z"/></svg></span>';
      on(o.b, 'click', function () { o.user = !wantLoop(o); syncLoops(); });
      v.muted = true; /* some browsers autoplay only when the property, not just the attribute, is set */
      LP.push(o);
    });
    if (!LP.length) return;
    if (hasIO) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          for (var i = 0; i < LP.length; i++) if (LP[i].v === en.target) LP[i].vis = en.isIntersecting && en.intersectionRatio >= 0.2;
        });
        syncLoops();
      }, { threshold: [0, 0.2, 0.5] });
      LP.forEach(function (o) { io.observe(o.v); });
      observers.push(io);
    }
    syncLoops();
  }

  /* ================================================================ read-outs */
  var hl = [], hlPlot = null, tipFor = null;
  function clearHl() {
    hl.forEach(function (e) { e.classList.remove('is-hl'); }); hl = [];
    if (hlPlot) hlPlot.forEach(function (p) { p.classList.remove('is-hl'); });
    hlPlot = null;
  }
  function hideTip() { clearHl(); tipFor = null; if (tip) tip.classList.remove('is-on'); }
  function findAt(x, y) {
    if (!lay) return null;
    for (var i = 0; i < lay.blocks.length; i++) {
      var B = lay.blocks[i], keys = ['m', 'h', 's', 'w'];
      for (var j = 0; j < keys.length; j++) {
        var row = B.rows[keys[j]];
        if (!row) continue;
        var r = row.getBoundingClientRect(), pad = 3;
        if (y < r.top - pad || y > r.bottom + pad || x < r.left - 2 || x > r.right + 2) continue;
        var t = B.t0 + Math.max(0, Math.min(1, (x - r.left) / r.width)) * (B.t1 - B.t0);
        var sel = keys[j] === 'm' || keys[j] === 'h' ? '.fcp-sg' : keys[j] === 's' ? '.fcp-sl' : '.fcp-wk';
        var hit = null;
        $$(sel, row).forEach(function (e) { if (t >= num(e, 'data-a') && t < num(e, 'data-b') + 1e-9) hit = e; });
        if (!hit) return null;
        /* during the story, only what the playhead has already reached */
        if (root.classList.contains('fcp-anim') && (keys[j] === 'm' || keys[j] === 'h') && num(hit, 'data-a') > epTime(P.tau)) return null;
        return { row: keys[j], e: hit, B: B, plot: row };
      }
    }
    return null;
  }
  function showTip(h) {
    var id = h.row + '|' + h.e.getAttribute('data-a');
    if (tipFor !== id) {
      clearHl();
      tipFor = id;
      tip.innerHTML = '';
      var sm = d.createElement('small'); sm.textContent = ROW[h.row]; tip.appendChild(sm); /* one line: row, name, span */
      var st = d.createElement('strong');
      if (h.row === 'm' || h.row === 'h') { var dot = d.createElement('i'); dot.style.setProperty('--c', h.e.style.getPropertyValue('--c')); st.appendChild(dot); }
      st.appendChild(d.createTextNode(h.e.getAttribute('data-n')));
      tip.appendChild(st);
      var em = d.createElement('em'); em.textContent = h.e.getAttribute('data-s') + ' s'; tip.appendChild(em);
      /* the same item in every block (a piece cut by the block edge) */
      var a = h.e.getAttribute('data-a'), cls = h.e.className.split(' ')[0];
      hlPlot = [];
      lay.blocks.forEach(function (B) {
        var p = B.rows[h.row];
        if (!p) return;
        $$('.' + cls, p).forEach(function (e) { if (e.getAttribute('data-a') === a) { e.classList.add('is-hl'); hl.push(e); } });
        p.classList.add('is-hl'); hlPlot.push(p);
      });
    }
    var br = board.getBoundingClientRect(), er = h.e.getBoundingClientRect(), pr = h.plot.getBoundingClientRect();
    var mr = (h.B.rows.m || h.plot).getBoundingClientRect();
    var l = Math.max(er.left, pr.left), r = Math.min(er.right, pr.right);
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var x = (l + r) / 2 - br.left - tw / 2;
    x = Math.max(6, Math.min(br.width - tw - 6, x));
    /* every row's read-out sits in one lane, just above this block's MATCHA bar: it never covers a bar or a label */
    var y = mr.top - br.top - th - 6;
    tip.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    tip.classList.add('is-on');
  }
  function bindReadouts() {
    on(board, 'pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var h = findAt(e.clientX, e.clientY);
      if (h) showTip(h); else hideTip();
    });
    on(board, 'pointerleave', function (e) { if (e.pointerType !== 'touch') hideTip(); });
    on(board, 'pointerdown', function (e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      var h = findAt(e.clientX, e.clientY);
      if (h) showTip(h); else hideTip();
    });
    on(d, 'pointerdown', function (e) { if (tipFor && !board.contains(e.target)) hideTip(); });
    on(w, 'scroll', function () { if (tipFor) hideTip(); }, { passive: true });
  }

  /* ================================================================ init, teardown */
  function teardown() {
    stop();
    LP.forEach(function (o) { try { if (!o.v.paused) o.v.pause(); } catch (e) {} }); LP = [];
    timers.slice().forEach(clearTimeout); timers = [];
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); }); listeners = [];
    observers.forEach(function (o) { o.disconnect(); }); observers = [];
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); }); created = [];
    ['fcp-js', 'fcp-anim', 'fcp-set', 'fcp-sweep', 'fcp-run', 'fcp-now', 'fcp-out', 'is-paused', 'is-ended'].forEach(function (c) { root.classList.remove(c); });
    $$('.is-on, .is-gone, .is-cur, .is-hl, .is-under', root).forEach(function (e) { e.classList.remove('is-on', 'is-gone', 'is-cur', 'is-hl', 'is-under'); });
    $$('.fcp-cov', root).forEach(function (e) { e.style.removeProperty('transform'); });
  }
  function init() {
    build();
    pickLayout();
    bindReadouts();
    var q = 0;
    var queue = function () { if (q) return; q = w.requestAnimationFrame(function () { q = 0; relayout(); }); };
    on(w, 'resize', queue, { passive: true });
    if ('ResizeObserver' in w) { var ro = new ResizeObserver(queue); ro.observe(board); observers.push(ro); }
    var mn = mm(MQ_N);
    if (mn && mn.addEventListener) on(mn, 'change', queue);
    animate = html.classList.contains('mo') && !!w.__moReady && !matches(MQ_REDUCE) && 'IntersectionObserver' in w && !!w.requestAnimationFrame;
    var mr = mm(MQ_REDUCE);
    if (mr && mr.addEventListener) on(mr, 'change', function () {
      if (mr.matches && animate && !P.ended) finish(true);
      autoLoops = !mr.matches && 'IntersectionObserver' in w;
      LP.forEach(function (o) { o.user = null; });
      syncLoops();
    });
    if (!animate) { measure(); buildLoops(); return; }
    buildPlayheads();
    measure();
    var r = board.getBoundingClientRect();
    if (r.bottom < 0) { P.ended = true; P.seen = true; syncButtons(); } /* already scrolled past: it rests in the final state */
    else startState();
    buildLoops();
    watch();
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(queue);
  }
  try { init(); w.__fcpReady = true; }
  catch (err) {
    try { teardown(); } catch (e2) {}
    if (w.console && console.error) console.error('fcp.js:', err);
  }
})();
