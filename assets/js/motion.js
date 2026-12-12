/* Motion layer, part 2 of 2 (vanilla JS, no libraries, no network requests; works from file://).
   Loaded with defer AFTER site.js. It never touches a <video>, the clip buttons, the synchronized group,
   the carousels' scrolling, the BibTeX button or #paper-meta: what site.js does stays exactly as it is.
   motion-boot.js (in <head>) has already put the mode classes on <html>; see the list there.

   What it adds
   - top navigation built from the section rail (numbers from the eyebrows, sliding indicator, dark / light
     theme from the band under it, a menu on narrower screens), reading progress, progress ring on "back to top"
   - hero: short opening (CSS), glow from the poster frame, pinned hand-over to the real-robot band
   - chapter transitions: a band that the next band slides over dims a little
   - reveals in batches: headings word by word (the text nodes are put back afterwards), text, tiles, figures,
     tracker cards, table rows (then MATCHA's row gets an accent bar)
   - method: a flow line beside the System 2 / 1 / 0 cards and an explainer card ("How MATCHA decides") on one
     logged episode with its rollout, that plays once when it is in view, with step buttons and pause / replay
   All scroll-linked and timed work runs in ONE requestAnimationFrame loop driven by passive listeners;
   positions are measured on resize, never while scrolling. Reduced motion: navigation and a static
   explainer only, nothing hidden, nothing moving. */
(function () {
  'use strict';

  var d = document, w = window, html = d.documentElement;
  var has = function (c) { return html.classList.contains(c); };
  if (!has('mo-js') || typeof WeakMap !== 'function') return; /* motion-boot.js did not run: plain page */

  /* ---------------------------------------------------------------- wording added by the layer (English)
     The name of System 2 is read from the page (".systems .sys-name"), so "Task weights" / "Objective weights"
     follows the page by itself. Everything else that the layer writes is in this block. */
  var BRAND = 'MATCHA';
  function strings(T) { /* T: the page's name for the weights, e.g. "Objective weights" */
    var t = T.toLowerCase();
    return {
      flow: [t, 'tracker + start frame', 'joint targets + PD gains'],
      loop: 'robot state',
      eyebrow: 'How MATCHA decides',
      steps: [
        [T, T, 'A long reference chains segments. For each one, the ' + t + ' state what matters, over Global, Posture, Wrist, and Object, without naming a tracker. Here, each segment puts all its weight on the objective of its activity.'],
        ['Decide', 'Decide every 0.2 s', 'Every 0.2 s, MATCHA uses the reference, the robot state, and the ' + t + ' to score each tracker with each start frame up to 3 s back. The best pair runs until the next decision.'],
        ['Switch', 'Switch', 'Near the end of the dance, the best pair changes: MATCHA hands the reference over to another frozen tracker.'],
        ['Track', 'Track', 'The hand motion and the stairs each go to a capable frozen tracker, which turns the reference into joint targets and PD gains until the next decision.']
      ],
      legend: ['tracker in control', 'in each tracker’s row, MATCHA’s value of each start frame up to 3 s back; darker is higher'],
      clock: ['elapsed', 'decision'],
      svgLabel: 'Diagram of one episode: the reference and its segments, the ' + t + ' of each segment, a decision every 0.2 seconds, and the four trackers over the elapsed time, each row with MATCHA’s values of that tracker’s start frames up to 3 s back.',
      /* the episode in words, from its data: segs [name, objective, from s, to s], runs [tracker, from s, to s] */
      summary: function (segs, runs, n, end, allNow) {
        return 'Reference: ' + segs.map(function (s) { return s[0] + ' from ' + s[2] + ' to ' + s[3] + ' s (' + s[1] + ')'; }).join(', ') +
          '. Tracker in control: ' + runs.map(function (r) { return r[0] + ' from ' + r[1] + ' to ' + r[2] + ' s'; }).join(', ') +
          '. ' + n + ' decisions in ' + end + ' s' + (allNow ? '; each runs the chosen tracker from the current frame.' : '.');
      },
      chipsLabel: 'Steps of the explainer',
      pause: 'Pause the explainer', play: 'Play the explainer', replay: 'Replay the explainer',
      objectives: ['Global', 'Posture', 'Wrist', 'Object'],
      svg: { sys: ['SYSTEM 2', 'SYSTEM 0'], ref: 'Reference', dec: 'Decisions', decSub: 'every 0.2 s', axis: 'Elapsed time', axisC: 'Elapsed' }
    };
  }

  /* ---------------------------------------------------------------- shared timing (same scale as motion.css) */
  var STEP_MS = 60, BATCH_MS = 600;          /* stagger inside one batch of reveals, and its cap */
  var MQ_REDUCE = '(prefers-reduced-motion: reduce)';
  var MQ_FX = '(min-width: 960px) and (min-height: 560px) and (hover: hover) and (pointer: fine)';
  var MQ_PIN = '(min-width: 960px) and (min-height: 620px) and (hover: hover) and (pointer: fine)';

  var mm = function (q) { return w.matchMedia ? w.matchMedia(q) : null; };
  var matches = function (q) { var m = mm(q); return !!(m && m.matches); };
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  var now = function () { return w.performance ? performance.now() : Date.now(); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };

  var created = [], undo = [], timers = [];
  function el(tag, cls, parent, before) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.insertBefore(e, before || null);
    created.push(e);
    return e;
  }
  function later(fn, ms) { /* a timeout that teardown can clear; forgets itself once it has run */
    var t = setTimeout(function () { var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); fn(); }, ms);
    timers.push(t);
    return t;
  }
  function docTop(e) { var y = 0; while (e) { y += e.offsetTop; e = e.offsetParent; } return y; } /* ignores transforms */
  function sa(e, k, v) { /* attribute write only when the value changes */
    if (!e) return;
    var c = e.__mo || (e.__mo = {});
    if (c[k] !== v) { c[k] = v; e.setAttribute(k, v); }
  }

  /* ================================================================ one frame loop */
  var V = { vh: 0, vw: 0, docH: 0 };
  var raf = 0, tasks = [], lastTs = 0;
  function request() { if (!raf) raf = w.requestAnimationFrame(frame); }
  function frame(ts) {
    raf = 0;
    var s = w.pageYOffset || html.scrollTop || 0;
    updateProgress(s);
    updateNav(s);
    if (has('mo')) { updateHero(s); updateShades(s); }
    if (tasks.length) {
      var t = ts || now();
      var dt = lastTs ? clamp(t - lastTs, 1, 64) : 16, more = false;
      lastTs = t;
      for (var i = 0; i < tasks.length; i++) {
        try { if (tasks[i](t, dt)) more = true; }
        catch (e) { tasks.splice(i, 1); i--; if (w.console) console.warn('motion.js:', e); }
      }
      if (more) request(); else lastTs = 0;
    }
  }

  /* ================================================================ navigation */
  var nav = null, links = [], targets = [], bands = [], ind = null, nowBox = null, bar = null;
  var navState = { shown: null, theme: null, active: -2 };
  function buildNav() {
    var rail = $('#rail');
    var railLinks = rail ? $$('a', rail) : [];
    if (!railLinks.length) return;
    nav = el('div', 'mo-nav', d.body, rail); /* after the skip link in the tab order */
    nav.setAttribute('data-theme', 'dark');
    el('div', 'mo-nav-bg', nav);
    var inner = el('div', 'mo-nav-in', nav);
    var brand = el('a', 'mo-brand', inner);
    brand.href = '#top';
    var logo = el('span', 'mo-logo', brand); /* the four trackers' colours, in the paper's order */
    logo.setAttribute('aria-hidden', 'true');
    logo.innerHTML = '<i></i><i></i><i></i><i></i>';
    brand.appendChild(d.createTextNode(BRAND));
    nowBox = el('span', 'mo-now', inner);
    nowBox.setAttribute('aria-hidden', 'true');
    var list = el('nav', 'mo-links', inner);
    list.id = 'mo-links';
    list.setAttribute('aria-label', (rail && rail.getAttribute('aria-label')) || 'Sections');
    railLinks.forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var target = href.charAt(0) === '#' ? d.getElementById(href.slice(1)) : null;
      if (!target) return;
      var label = (a.textContent || '').replace(/\s+/g, ' ').trim();
      var eb = $('.sec-head .eyebrow', target);
      var m = eb ? /^\s*(\d{2})/.exec(eb.textContent) : null;
      var l = el('a', '', list);
      l.href = href;
      if (m) { var n = el('span', 'mo-n', l); n.textContent = m[1]; }
      l.appendChild(d.createTextNode(label));
      l.setAttribute('data-num', m ? m[1] : '');
      l.setAttribute('data-label', label);
      links.push(l);
      targets.push(target);
    });
    ind = el('span', 'mo-ind', list);
    ind.setAttribute('aria-hidden', 'true');
    /* the menu button comes before the links, so Tab goes from it into the open menu (wide screens hide it) */
    var menu = el('button', 'mo-menu', inner, list);
    menu.type = 'button';
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-controls', 'mo-links');
    menu.setAttribute('aria-label', 'Sections');
    menu.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="bars" d="M4 7h16M4 12h16M4 17h16"/><path class="x" d="M6 6l12 12M18 6L6 18"/></svg>';
    var setOpen = function (open, focusBack) {
      nav.classList.toggle('is-open', open);
      menu.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open && focusBack) menu.focus();
    };
    menu.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
    list.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) setOpen(false); });
    on(d, 'keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false, true); });
    on(d, 'click', function (e) { if (nav.classList.contains('is-open') && !nav.contains(e.target)) setOpen(false); });
    /* keyboard focus leaving the navigation closes the menu (it never stays open over the page unattended) */
    on(nav, 'focusout', function (e) { var to = e.relatedTarget; if (to && !nav.contains(to) && nav.classList.contains('is-open')) setOpen(false); });
    $$('main > section').forEach(function (s) { bands.push({ el: s, dark: s.classList.contains('worlds') || s.classList.contains('bibtex'), top: 0 }); });
    html.classList.add('mo-nav-on');
  }
  function measureNav() { links.forEach(function (l) { l._x = l.offsetLeft; l._w = l.offsetWidth; }); }
  function updateNav(s) {
    if (!nav) return;
    var vh = V.vh;
    /* hidden over the first screen; phones wait until the hero video has been passed */
    var shown = V.vw < 760 ? s > (hero ? hero.videoBottom * 0.75 : vh * 0.3) : s > 24;
    if (shown !== navState.shown) { nav.classList.toggle('is-shown', shown); navState.shown = shown; }
    var y = s + 26, theme = 'dark';
    if (bands.length && y >= bands[0].top) {
      for (var i = bands.length - 1; i >= 0; i--) if (bands[i].top <= y) { theme = bands[i].dark ? 'dark' : 'light'; break; }
    }
    if (theme !== navState.theme) { nav.setAttribute('data-theme', theme); navState.theme = theme; }
    var line = s + vh * 0.38, cur = -1;
    for (var k = 0; k < targets.length; k++) if (targets[k]._top <= line) cur = k;
    if (s >= V.docH - vh - 2 && targets.length) cur = targets.length - 1;
    if (cur !== navState.active) {
      navState.active = cur;
      links.forEach(function (a, i) {
        a.classList.toggle('is-active', i === cur);
        if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      placeIndicator();
      setNow(cur);
    }
  }
  function placeIndicator() {
    if (!ind) return;
    var a = links[navState.active];
    if (!a || !a._w) { ind.style.opacity = '0'; return; }
    var pad = 10;
    ind.style.opacity = '1';
    ind.style.transform = 'translate3d(' + (a._x + pad) + 'px,0,0) scaleX(' + ((a._w - 2 * pad) / 100).toFixed(4) + ')';
  }
  function setNow(i) {
    if (!nowBox) return;
    var a = links[i];
    nowBox.textContent = '';
    if (!a) return;
    if (a.getAttribute('data-num')) { var n = d.createElement('span'); n.className = 'mo-n'; n.textContent = a.getAttribute('data-num'); nowBox.appendChild(n); }
    var t = d.createElement('span'); t.className = 'mo-now-t'; t.textContent = a.getAttribute('data-label'); nowBox.appendChild(t);
    if (has('mo') && nowBox.animate) nowBox.animate([{ opacity: 0, transform: 'translate3d(0,6px,0)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  /* ================================================================ progress bar + ring on "back to top" */
  var ring = null, lastP = -1;
  function setupProgress() {
    bar = $('#read-progress');
    var b = $('#to-top');
    if (!b) return;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = d.createElementNS(NS, 'svg'), c = d.createElementNS(NS, 'circle');
    svg.setAttribute('class', 'mo-ring'); svg.setAttribute('viewBox', '0 0 50 50'); svg.setAttribute('aria-hidden', 'true');
    c.setAttribute('cx', '25'); c.setAttribute('cy', '25'); c.setAttribute('r', '23.5'); c.setAttribute('pathLength', '100');
    svg.appendChild(c); b.appendChild(svg); created.push(svg);
    ring = c;
  }
  function updateProgress(s) {
    var max = V.docH - V.vh, p = max > 0 ? clamp(s / max, 0, 1) : 0;
    if (Math.abs(p - lastP) < 0.0008) return;
    lastP = p;
    if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (ring) ring.style.strokeDashoffset = (100 - p * 100).toFixed(2);
  }

  /* ================================================================ hero */
  var hero = null;
  function setupHero() {
    var stage = $('.stage'), heroBox = $('.hero'), clip = $('.hero-clip');
    if (!stage) return;
    var scene = stage.parentElement && stage.parentElement.classList.contains('mo-scene') ? stage.parentElement : null;
    hero = { stage: stage, scene: scene, clip: clip, veil: null, videoBottom: 0, last: -1, run: 0 };
    if (!has('mo')) return;
    if (has('mo-fx') && heroBox && clip) {
      var v = $('video, img', clip);
      var src = v ? (v.getAttribute('poster') || (v.tagName === 'IMG' ? v.getAttribute('src') : '')) : '';
      if (src) { /* glow behind the clip: its poster frame, blurred, painted once (never the video itself) */
        var g = el('div', 'mo-glow', heroBox, heroBox.firstChild);
        g.setAttribute('aria-hidden', 'true');
        g.style.backgroundImage = 'url("' + src.replace(/"/g, '%22') + '")';
      }
    }
    /* the pinned hand-over needs the .mo-scene wrapper directly before <main> */
    if (!scene || !scene.nextElementSibling || scene.nextElementSibling.tagName !== 'MAIN') html.classList.remove('mo-pin');
    if (has('mo-pin')) { hero.veil = el('div', 'mo-veil', stage); hero.veil.setAttribute('aria-hidden', 'true'); }
    if (has('mo-intro')) later(function () { html.classList.remove('mo-intro'); }, 2600);
  }
  function measureHero() {
    if (!hero) return;
    var st = hero.stage;
    hero.videoBottom = hero.clip ? docTop(hero.clip) + hero.clip.offsetHeight : st.offsetHeight * 0.6;
    if (!has('mo-pin') || !hero.scene) { hero.run = 0; return; }
    var H = st.offsetHeight, vh = V.vh, run = Math.min(vh, H);
    hero.run = run;
    hero.pinStart = docTop(hero.scene) + Math.max(0, H - vh);
    html.style.setProperty('--mo-run', run + 'px');
    html.style.setProperty('--mo-stage-top', Math.min(0, vh - H) + 'px');
    st.style.transformOrigin = '50% ' + Math.round(H - Math.min(vh, H) / 2) + 'px';
  }
  function updateHero(s) {
    if (!hero || !hero.veil || !hero.run) return;
    var q = clamp((s - hero.pinStart) / hero.run, 0, 1);
    if (Math.abs(q - hero.last) < 0.0005) return;
    hero.last = q;
    var e = q * q * (3 - 2 * q);
    /* the departing shot recedes and darkens; no blur, so the playing clip stays sharp */
    hero.stage.style.transform = q > 0 ? 'translate3d(0,' + (-e * V.vh * 0.05).toFixed(2) + 'px,0) scale(' + (1 - e * 0.075).toFixed(4) + ')' : '';
    hero.veil.style.opacity = (e * 0.8).toFixed(3);
  }
  function resetHero() {
    if (!hero) return;
    hero.stage.style.transform = '';
    if (hero.veil) hero.veil.style.opacity = '0';
    hero.last = -1;
  }

  /* ================================================================ chapter transitions */
  var shades = [];
  function setupShades() {
    $$('main > section').forEach(function (s) {
      var next = s.nextElementSibling;
      if (!next || !(next.classList.contains('sheet') || next.classList.contains('bibtex'))) return;
      var sh = el('div', 'mo-shade', s);
      sh.setAttribute('aria-hidden', 'true');
      shades.push({ shade: sh, next: next, nextTop: 0, reach: true, max: s.classList.contains('worlds') ? 0.45 : 0.2, last: -1 });
    });
  }
  /* the dimming starts only once the next band covers 60 % of the screen, so the rows the reader is still
     looking at stay bright; no dimming on phones (motion.css hides the layer there), and none when the next
     band can never reach the top of the screen (the last one, BibTeX: the page would end on a grey band) */
  function updateShades(s) {
    var vh = V.vh, off = V.vw < 760;
    for (var i = 0; i < shades.length; i++) {
      var o = shades[i], top = o.nextTop - s;
      var v = off || !o.reach ? 0 : +(clamp((vh * 0.4 - top) / (vh * 0.4), 0, 1) * o.max).toFixed(3);
      if (v !== o.last) { o.shade.style.opacity = String(v); o.last = v; }
    }
  }

  /* ================================================================ reveals */
  var KINDS = [ /* the same selectors carry the hidden start states in motion.css */
    ['words', '.paper-title, .h-display, .sec-head h2, .subhead, .bibtex h2'],
    ['text', '.tldr, .lede, .sec-text, .src-intro'],
    ['rise', '.hero-cap, .authors, .actions, .eyebrow, .cap, .table-note, .note, .src-title, .car-nav, .bibtex pre, .fig figcaption'],
    ['tile', '.compare > .clip, .src-grid > .clip, .sim-item > .clip, .car-item > .clip, .values-anim > .clip, .clip-hand'],
    ['fig', '.fig > a'],
    ['card', '.trackers li, .mo-ex-card'],
    ['flow', '.mo-flow'],
    ['rows', '.table-wrap']
  ];
  var INTRO = [['.paper-title', 180], ['.hero-cap', 420], ['.authors', 520], ['.tldr', 600], ['.actions', 740]];
  var kindOf = new WeakMap(), byProxy = new WeakMap(), pending = [], io = null;
  var jump = { target: null, until: 0 }, fastUntil = 0;

  function shown(e) { return e.classList.contains('mo-in') || e.classList.contains('mo-go'); }
  function setupReveals() {
    io = new IntersectionObserver(onIntersect, { rootMargin: '0px 0px -7% 0px', threshold: 0 });
    KINDS.forEach(function (k) {
      $$(k[1]).forEach(function (e) {
        if (kindOf.has(e)) return;
        kindOf.set(e, k[0]);
        /* a figure starts fully clipped (zero visible height), which an IntersectionObserver may never see
           after a jump: watch its <figure> instead */
        var proxy = k[0] === 'fig' && e.parentElement ? e.parentElement : e;
        byProxy.set(proxy, e);
        pending.push([e, proxy]);
        io.observe(proxy);
      });
    });
    /* keyboard focus never lands on something still hidden (tiles hold buttons, tables can scroll) */
    on(d, 'focusin', function (e) {
      for (var n = e.target; n && n !== d.body; n = n.parentElement) if (kindOf.has(n) && !shown(n)) revealNow(n);
    });
    /* safety net once scrolling stops (and after load / a hash change): whatever is above the screen shows at
       once (opening at a #hash, a fast jump, reload mid-page), whatever is on screen but was missed reveals */
    var settleT = 0, lastScroll = 0, lastY = w.pageYOffset || 0;
    var settleTick = function () {
      var dt = now() - lastScroll;
      settleT = dt < 200 ? later(settleTick, 220 - dt) : 0;
      if (!settleT) settle();
    };
    var queueSettle = function () { lastScroll = now(); if (!settleT) settleT = later(settleTick, 220); };
    /* a jump of more than 1.5 screens at once (End key, dragging the scroll bar): what lands on the screen
       reveals quickly and all together, so the screen is not empty for long */
    on(w, 'scroll', function () {
      var y = w.pageYOffset || 0;
      if (Math.abs(y - lastY) > 1.5 * (V.vh || w.innerHeight || 800)) fastUntil = now() + 700;
      lastY = y;
      queueSettle();
    }, { passive: true });
    on(w, 'load', queueSettle);
    on(w, 'hashchange', queueSettle);
    later(settle, 400);
  }
  function settle(instant) { /* instant: the landing of a #hash, everything on the screen shows at once */
    if (!has('mo') || !io) return;
    var vh = w.innerHeight, enter = [];
    pending = pending.filter(function (p) {
      var e = p[0];
      if (shown(e)) return false;
      var r = p[1].getBoundingClientRect();
      if (r.bottom < 0) { io.unobserve(p[1]); revealNow(e); return false; }
      if (r.top < vh && (r.bottom > 0 || r.height === 0)) { /* after scrolling stops, anything on the screen shows (the observer's -7% band is only for entrances while scrolling) */
        io.unobserve(p[1]);
        if (!instant) enter.push(e);
        else {
          revealNow(e);
          /* the flow line keeps its few pulses (it is on screen); its entrance is skipped */
          if (kindOf.get(e) === 'flow') later(function () { e.classList.remove('mo-now-shown'); }, 60);
        }
        return false;
      }
      return true;
    });
    if (enter.length) revealBatch(enter);
  }
  function onIntersect(entries) {
    var enter = [];
    entries.forEach(function (en) {
      var e = byProxy.get(en.target) || en.target;
      if (shown(e)) { io.unobserve(en.target); return; }
      if (en.isIntersecting) { enter.push(e); io.unobserve(en.target); }
      else if (en.boundingClientRect.bottom < 0) { io.unobserve(en.target); revealNow(e); } /* already passed */
    });
    if (enter.length) revealBatch(enter);
  }
  function revealBatch(enter) {
    enter.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
    var intro = has('mo-intro'), t = now();
    var quick = jump.target && t < jump.until, fast = t < fastUntil;
    var rest = enter.filter(function (e) { return !(intro && e.closest('.stage')); });
    var step = rest.length > 1 ? Math.min(STEP_MS, BATCH_MS / (rest.length - 1)) : 0, k = 0;
    var jobs = enter.map(function (e) {
      var kind = kindOf.get(e), delay;
      if (intro && e.closest('.stage')) {
        delay = 0;
        for (var i = 0; i < INTRO.length; i++) if (e.matches(INTRO[i][0])) delay = INTRO[i][1];
      } else delay = (intro ? 900 : 0) + Math.round(k++ * step); /* during the opening, the hero goes first */
      var q = fast || (quick && jump.target.contains(e));
      return { e: e, kind: kind, delay: q ? 0 : delay, quick: q };
    });
    /* layout reads and writes in batches: split headings (write), word positions (one read), then classes */
    jobs.forEach(function (j) { if (j.kind === 'words' && !j.quick) j.words = splitWords(j.e); });
    jobs.forEach(function (j) { if (j.words) j.tops = j.words.map(function (o) { return o.offsetTop; }); });
    jobs.forEach(reveal);
  }
  function revealNow(e) {
    e.classList.add('mo-now-shown', 'mo-go', 'mo-in', 'mo-done');
    if (kindOf.get(e) === 'rows') rowIndex(e);
  }
  function rowIndex(e) { $$('tr', e).forEach(function (tr, i) { tr.style.setProperty('--mo-r', String(i)); }); }
  function reveal(j) {
    var e = j.e, kind = j.kind, delay = j.delay;
    if (j.quick) e.classList.add('mo-quick');
    if (kind === 'words' && j.words && j.words.length) return revealWords(j);
    if (kind === 'rows') rowIndex(e);
    if (delay) e.style.setProperty('--mo-d', delay + 'ms');
    e.classList.add('mo-go', 'mo-in');
    later(function () { e.classList.add('mo-done'); e.classList.remove('mo-quick'); e.style.removeProperty('--mo-d'); }, delay + 1500);
  }

  /* headings: split into words only for the reveal, then put the original text nodes back */
  function splitWords(root) {
    var words = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (k) {
        if (k.nodeType === 3) {
          if (!k.nodeValue.trim()) return;
          var frag = d.createDocumentFragment();
          k.nodeValue.split(/([ \t\n\r\f]+)/).forEach(function (part) {
            if (!part) return;
            if (/^[ \t\n\r\f]+$/.test(part)) { frag.appendChild(d.createTextNode(part)); return; }
            part.replace(/-(?=.)/g, '-\u0001').split('\u0001').forEach(function (piece) {
              var o = d.createElement('span'); o.className = 'mo-w';
              var i = d.createElement('span'); i.className = 'mo-wi'; i.textContent = piece;
              o.appendChild(i); frag.appendChild(o); words.push(o);
            });
          });
          node.replaceChild(frag, k);
        } else if (k.nodeType === 1 && !/^(svg|img|br|sup|sub|button|video)$/i.test(k.tagName)) {
          walk(k);
        }
      });
    })(root);
    return words;
  }
  function unsplit(root) {
    $$('.mo-w', root).forEach(function (o) { o.parentNode.replaceChild(d.createTextNode(o.textContent), o); });
    root.normalize();
  }
  function revealWords(j) {
    var e = j.e, words = j.words, tops = j.tops, line = -1, lastTop = -1e9, idx = 0, maxD = 0;
    words.forEach(function (o, n) {
      if (tops[n] > lastTop + 3) { line++; lastTop = tops[n]; idx = 0; }
      var dd = j.delay + line * 80 + idx * 20;
      idx++;
      maxD = Math.max(maxD, dd);
      o.firstChild.style.setProperty('--d', dd + 'ms');
    });
    e.classList.add('mo-go');
    w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { e.classList.add('mo-in'); }); });
    later(function () { unsplit(e); e.classList.add('mo-done'); }, maxD + 1000);
  }

  /* in-page links: the target section reveals quickly (no long cascade) and receives focus */
  function setupJumps() {
    on(d, 'click', function (e) {
      if (e.defaultPrevented || e.button) return;
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href').slice(1), t = id ? d.getElementById(id) : null;
      if (!t) return;
      jump.target = t; jump.until = now() + 2200;
      later(function () { /* after the browser has started its own (smooth) scroll */
        if (!t.hasAttribute('tabindex')) { t.setAttribute('tabindex', '-1'); t.setAttribute('data-mo-tabindex', ''); }
        try { t.focus({ preventScroll: true }); } catch (err) {}
      }, 0);
    }, true);
  }

  /* opened at a #hash: site.css asks for smooth scrolling, so the browser would glide down the whole page from
     the top. Land there at once instead, two frames after set-up, so that the layout changes of the set-up
     (explainer card, flow line) and the jump are laid out in different frames (no layout shift); whatever is
     then on the screen shows at once. Not after a reload or back / forward (the browser restores the reader's
     place), and not once the reader has scrolled by hand. */
  function landOnHash(t) {
    var nv = w.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nv && nv.type && nv.type !== 'navigate') return;
    var touched = false, kinds = ['wheel', 'touchstart', 'keydown', 'mousedown'];
    var mark = function () { touched = true; };
    kinds.forEach(function (k) { w.addEventListener(k, mark, { passive: true, capture: true }); });
    w.requestAnimationFrame(function () { w.requestAnimationFrame(function () {
      kinds.forEach(function (k) { w.removeEventListener(k, mark, { passive: true, capture: true }); });
      if (touched || !has('mo')) return;
      var pad = parseFloat(w.getComputedStyle(html).scrollPaddingTop) || 0;
      var y = Math.round(Math.max(0, Math.min(docTop(t) - pad, html.scrollHeight - w.innerHeight)));
      if (Math.abs((w.pageYOffset || 0) - y) > 1) {
        try { w.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
        catch (err) { html.style.scrollBehavior = 'auto'; w.scrollTo(0, y); html.style.removeProperty('scroll-behavior'); }
      }
      settle(true);
    }); });
  }

  /* ================================================================ method: flow line beside System 2 / 1 / 0 */
  var flow = null;
  function setupFlow(S) {
    var ol = $('#method .systems');
    if (!ol) return;
    var items = $$('li', ol).filter(function (li) { return li.parentElement === ol; });
    if (items.length < 2) return;
    var wrap = el('div', 'mo-flow');
    ol.parentNode.insertBefore(wrap, ol);
    wrap.appendChild(ol);
    undo.push(function () { if (wrap.parentNode) { wrap.parentNode.insertBefore(ol, wrap); } });
    var KIND = ['w', 'm', 't'];
    items.forEach(function (li, i) {
      li.classList.add('mo-sys', 'mo-sys-' + (KIND[i] || 't'));
      li.style.setProperty('--mo-i', String(i));
      undo.push(function () { li.classList.remove('mo-sys', 'mo-sys-' + (KIND[i] || 't')); li.style.removeProperty('--mo-i'); });
      var art = el('span', 'mo-sys-art', li);
      art.setAttribute('aria-hidden', 'true');
      art.innerHTML = '<i class="mo-node"></i><i class="mo-link"><b></b></i>' +
        '<span class="mo-out"><svg viewBox="0 0 12 12"><path d="M6 2v8M2.5 6.5 6 10l3.5-3.5"/></svg>' + esc(S.flow[i] || '') + '</span>';
    });
    var loop = null;
    if (items.length >= 3) {
      loop = el('span', 'mo-loop', wrap);
      loop.setAttribute('aria-hidden', 'true');
      loop.innerHTML = '<i><b></b></i><span class="mo-loop-lbl">' + esc(S.loop) + '</span>';
    }
    flow = { wrap: wrap, loop: loop };
  }
  function placeFlow() { /* the feedback line runs from System 0's output back up to the System 1 node */
    if (!flow || !flow.loop) return;
    var nodes = $$('.mo-node', flow.wrap), outs = $$('.mo-out', flow.wrap);
    if (nodes.length < 3 || outs.length < 3) return;
    var top = nodes[1].offsetTop + nodes[1].parentNode.parentNode.offsetTop + nodes[1].offsetHeight / 2;
    var o = outs[2], bot = o.offsetTop + o.parentNode.parentNode.offsetTop + o.offsetHeight / 2;
    flow.loop.style.top = r1(top) + 'px';
    flow.loop.style.height = r1(Math.max(10, bot - top)) + 'px';
  }

  /* ================================================================ method: explainer on one logged episode */
  function weightsName() {
    var n = $('#method .systems > li .sys-name'), t = '';
    if (n) t = Array.prototype.filter.call(n.childNodes, function (k) { return k.nodeType === 3; })
      .map(function (k) { return k.nodeValue; }).join('').replace(/\s+/g, ' ').trim();
    if (!/weights$/i.test(t)) { var a = $('#rail a[href="#weights"]'); t = a ? a.textContent.replace(/\s+/g, ' ').trim() : ''; }
    if (!/weights$/i.test(t)) t = 'Weights';
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /* "How MATCHA decides" (ex2, 1209ez): from top to bottom the two inputs (the reference, then the objective weights
     of its segments: System 2), the decisions every 0.2 s, and the four frozen trackers (System 0). Inside each tracker's
     own row, in that tracker's colour, MATCHA's values of that tracker for every start frame up to 3 s back (one lightness
     scale for all four rows, so darker is higher across rows too; the pick at full colour in the row of the tracker that
     runs). Left of the cells each row shows when its tracker was in control (a bar); under the cells a thin line in the
     same colour carries it on up to the playhead. Nothing is drawn over the cells.
     The episode has no rewind, so the reference frame equals the elapsed time and one time axis carries every row; the
     value cells sit in the rows right behind the playhead. Narrow layouts follow the playhead with a magnified time
     axis (so that a 0.1 s cell stays about 3 px wide) and show the whole episode at the first and the last beat.
     Everything about the episode comes from the data block EXD below (apply.py writes it from the episode file). */
  function Explainer(mount, S) {
    var cs = w.getComputedStyle(html);
    var cv = function (n, f) { var v = cs.getPropertyValue(n); return (v && v.trim()) || f; };
    /* the four trackers, in the page's order and colours (= the order of the data's tracker index) */
    var TRK = [['SONIC', cv('--sonic', '#804699')], ['HERO-S', cv('--hero-s', '#b77942')],
               ['GAC', cv('--gac', '#0c6944')], ['SceneBot', cv('--scenebot', '#2591c4')]];
    var ACC = cv('--accent', '#1f5fae');
    var OBJ = S.objectives, SV = S.svg;
    /* ex:data */
    /* one logged episode (apply.py from ex2/src/episode.json + beats.json): T0OH|STAIR|NET_C426_it3B_r22|SAb01|e18 | net C426_it3B_r22 89304360.
       seg [ref from s, ref to s, segment name, objective 0 Global 1 Posture 2 Wrist 3 Object]; sched [elapsed from, to, tracker
       0 SONIC 1 HERO-S 2 GAC 3 SceneBot]; beats [kind, elapsed from, to, step, card s]; dec [t, k, j, cells]: the pick is
       tracker k from start frame t - js j; cells: 124 chars, index nj k + j, level = alph.indexOf(ch) / 63 of the per-decision
       min-max of the value, "." = before frame 0 */
    var EXD = {"src":"T0OH|STAIR|NET_C426_it3B_r22|SAb01|e18 | net C426_it3B_r22 89304360","end":25.72,"refEnd":25.72,"tmax":26,"dt":0.2,"nj":31,"js":0.1,"seg":[[0.0,7.98,0,1],[7.98,11.64,1,0],[11.64,17.48,2,2],[17.48,21.52,1,0],[21.52,25.72,3,0]],"segNames":[["dance","dance"],["walk","walk"],["hand motion","hand"],["stairs","stairs"]],"sched":[[0.0,7.0,0],[7.0,13.2,1],[13.2,17.2,2],[17.2,22.2,1],[22.2,25.2,3],[25.2,25.72,1]],"beats":[["hold",0.0,0.0,0,3.0],["run",0.0,7.0,1,5.0],["hold",7.0,7.0,2,2.2],["run",7.0,11.8,2,3.428571],["run",11.8,25.72,3,9.942857],["hold",25.72,25.72,3,1.8]],"alph":"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-","dec":[
      [0.0,0,0,"-..............................o..............................V..............................0.............................."],
      [0.2,0,0,"-QZ............................t21............................e20............................a9B............................"],
      [0.4,0,0,"-PXcf..........................r3138..........................c2065..........................a8B23.........................."],
      [0.6,0,0,"-QXcfOZ........................o535A9C........................b30762D........................Z9B341I........................"],
      [0.8,0,0,"-RYdfPafU......................o646BADE7......................b30762EF3......................Z9B341J22......................"],
      [1.0,0,0,"-SafhQchWYH....................p867DBFG8B0....................b52983FG53F....................bBD563L4339...................."],
      [1.2,0,0,"-UbgiSdiYZJRc..................pA89FDGIAD2B5..................b74BA5HI75HEH..................cCE785M655B07.................."],
      [1.4,0,0,"-SZefQbfWXJPaaX................oB89ECGHAD2A5GD................a63A95GG65GDGA8................cBD675L545A0652................"],
      [1.6,0,0,"-PUaaNXaSTGMWWTNQ..............l967BADF7A183DBA3..............Y42873DE53DBE8616..............a9B563I4338043120.............."],
      [1.8,0,0,"-QXcbPZbTVJPXXVNRPW............fA89DBEH9B394ECB580............V63A95FF75EDF982862............ZCE875K665B38545219............"],
      [2.0,0,0,"-LPUSKSSMOFKPQNHLJOND..........e97798BE79473B9856088..........W52874BC64AAA65265236..........YAB774F455847435127E0.........."],
      [2.2,0,0,"-LQTPKSSMOGLNPMIMJNNEHK........gA88A9BF99785B99763A960........V73984BB85AAA5646744723........aCEA97G677A7C667359F42B........"],
      [2.4,0,0,"-KPSMKRQLNGKLOLHMJNMFGKKH......iC99A9BFBA885BA9854A8700A......S94985BB959A9575675573436......cDGCBAI799C9F88858BF84C46......"],
      [2.6,0,0,"-PTZONWUORLQOSPNRNSQIIPNLOL....nGDBB9BGDEA98DCBD88AB810A28....ZA59A4CAB69B946559547532572....iGNDEBLABDEDKBAB8CFHD7G8882...."],
      [2.8,0,0,"-TYdSSZYTVPURWTRWSVUNNUSPSQMN..oMIGGFGJIIGEDIHFHCDFGE77F8E80..XHCFHBIFICFGDABCAFBBDCA9CE833..nMTKMJQHIKJJQHGIEJLMKEMFEDADG.."],
      [3.0,0,0,"-TXbSSYYUVOTRWSSVTUUOOTROSQMOTNlMIHHGIKKJHGDIGEE9CDDD68G8C8024bKEGIDJHJEGHECDECHEDFECBEFA5466nNUMONRIJMLLRKHKGKLMLFNHFFCEGGE"],
      [3.2,0,0,"-WafVVbbWXSXTZVWZWXWRQWVRVTPQWPrQMKJIJLMMKIGLJHIDFFHF9AIAF9056gMHJLFLJNHJJGDEHDJGFHHEDGHC7687qQYORQUMMQNOVMKNKNPQPJQLIHFHJHG"],
      [3.4,0,0,"-WZdTUZZVXRWSXUWXWXVRQWUQUSOPVOsQLKJJKLMMKIGKIGHCEEGE9AIAEA056iOIJMHMKOHJKGEGIFKHGHIFFHID98A9sRZQTSVOOROQWNMOMOQQQKQNKIGIKIH"],
      [3.6,0,0,"-YbgWXcbXZUYUaWYZYZXSSYWSWUPRWPsSNNMMMNOOMLINKIJEGGIGBCJBFA078lQLMOJONQKMMIGHKGMJHJJHHJJFA9BAsSaRUTWPPSPRYPNQNPSRRLROLJGJLJI"],
      [3.8,0,0,"-adiXYedZbWaWcYabaaZUUZXUXVQSXRsVQPOOPPRRONKPMJKFHHKHCDKCFA078mSNORLQOTMOOJHJMIOLJKLIJKLHBADBrUcTXWZRRURTaRPSPSUTUNTPNLILMLK"],
      [4.0,0,0,"-XafWWbaWYTXUZWYYYXWSSWVRVTPQUQtSNNMMNNPOMLIMKHGCFEHFABIAD9067lQMMPKONRLNMHHILHNKIJKHIKKFB9DArSZSUUWQPSPRYQNQOQSRTMROLKHJKKJ"],
      [4.2,0,0,"-ZbhXXcbXZUZVaXZaZYXTTXWSWUQRVQvUPONNOOQQOMJNKIIDGFIFBCJBE9078lRNNQLPOSMONIHJMHOKJKLIJKKGCADBtTaSVVXRQTPSaRORPSTSUNSPMKIKLKJ"],
      [4.4,0,0,"-ZagWXcaXZUYUZWZZYYWTSXVRVUPQUPwVPPOOPPRRPNKOLIJEHGIGCDJBEA088pSOOQMQPTNOOIHJNIPLJLMIKLKHDBECvTbTWWXSRUQTbRPSQSTSVOSQNLJLLLK"],
      [4.6,0,0,"-cdjYafeadYbXdaccbbZWVaYUYWRTWSuZSSRRSSVUSQMROLMGJILIDELDGC098pVQRTOTRWQRQLJLPKRNLNOKMMMJECFDvVeVZZaUTWTWdURUSUWUYQURONKNNML"],
      [4.8,0,0,"-delZagebeZcYeadcccaWWaZVYXSTWSuaTTTTTTWVTRNSPLMHKIMIEEMDGC099pWRSUPTSXQSRMKMQKSOMNPLNNNKECGDuWeWaabVUXUXfVSWTWXVZRVSPOLONNM"],
      [5.0,0,0,"-cdkYZfdadXbXdZdbbaZWVZYUXWRSVSxaTTSTUTWVTSMSPLLFKHLICELCEB088pVQRUPSSWQSQLKMPKSOMNOLMNNJECGCvWeXZbbVUXUXfVSWTWWVbRVSPOLNNNM"],
      [5.2,0,0,"-cdlZageadYcXeadccbaWWaZUYXSTWSyZTSRRTSVUSRMSOLLFKILIDELCFB088oVRRUPSSWQSQLKLPKSOMNOKMNNJECGCwWeWZaaVUXTWfURWTWXVbRVSPNLNNNM"],
      [5.4,0,0,"-delabhfcfadZfbfdddbXXbaWZXSTWSxdWWVVWVYYVUPVRNOJMJOJFFNEGC0A9tXSTWRVUYSUSNMNRLUQNOQMOOOLFDHCxXgYccdYWZVZhXUYWZZWdTXTRPMPOON"],
      [5.6,0,0,"-ffnbcjgdhcfahdheefdZYcbXaZTVXTvfYXWWXXZaWVQWSOQKOKPKGGNFHD0AAtYUUXSWVaTVTPMOSMVROPRMPPOMGEHDvYhYdcdYXaWZiXVZXaaXeUXUSQNQPPN"],
      [5.8,0,0,"-ddlZbhecfbeZfcgcddbXXaZWZXSTVSvfXYWWXXZaWVQWSOQKOKPKGFNFGD0B9sYUUXSVUZTVTOMOSLVQOOQMPOOMGEHCtXgYccdYXaWZiYVZXaZXeUXTSQNQOON"],
      [6.0,0,0,"-cciYZfdZdZcYdbeabbZWWZYVXVQSUQzdWXVWWVXZVUPVRNPKNJOJGFMEFC0A9uWTTWRUTYSVROMNRLUPNNPLOONLFEHBuXfYccdYWZWYhXUZWaZXdTVTRQMQOON"],
      [6.2,0,0,"-cciYZfdZdZcYebdabaZWWZYVXVQSUQzeXYWWXWXZVVQWSOPKNJPJGFMEFC0A9uWTTWSVUYSWROMNSLUPNNPLOONLFDGBsXfYccdYWZWXhYUZWaZXcTVSRQMQOON"],
      [6.4,0,0,"-cbhYZgcZeacZeceabbaVWYXVXUPRSPzhZbZaaZacYYTZUQSNQKRKHFNFFD0B9uXUUXTWVZUYTQOOTMVQONPLPOOMFDGAqXeZcdeaXaXYhZVZXbZXdTWRRRMQNON"],
      [6.6,0,0,"-edjZbjebgcebgegbcebXXaZXYWQSTQ+kcebcdccfaaVbWSVPSMTMJGPGGD0B9uYVWYUYXbVZUSPPTMVRPOQLPPONFDFAqYfaddgaYaYZiaWaYcaYdUXRSSMQNPO"],
      [6.8,0,0,"-feladlgdidgdigicdgdYYbaYaXRTTRzmcfdeffdhccWdYUXRUOVOJGQHGE0B8tYVWZUZZcWbVTQQUNWSPOQLQQPNFDF9nZgbdehcZcaakbXbZebagVZSTTMROQP"],
      [7.0,1,0,"xbZfWYhcZeYbaeddYYcaTVXXVXSNQPO-iZdabedaeXbTcWSUPSLTMHEOFEC086qTRSVRWWXTYSSPPRKTOMLMIMNMKBAB5jVbXYaeZWXYWfXUXWbXYcRWNPRJOLOM"],
      [7.2,1,0,"rED97DDFDEBCAGEDBBGD99CDB8A6675-YSWRVTUTXPSQWSNRRRIOJGHLJIFACEmCCADCFGCEECBBCB9B99AB6A9982140nGKKHKHFFHIHGHHDHKEGGCFC9D9C99C"],
      [7.4,1,0,"uGFB8FEGEGCEBIFECDIFAAEED9B6785-cWaVaXZYcSWTaWQUUVKQMIJOLLHCEFsEDCFEHIDGGECCECBDAACC7AAA93140sIMNJMKGGKKJIJJFJMFHGDHDBFADAAD"],
      [7.6,1,0,"sDD75B9EBC9A8ECAABEC78BBA694574-WRVQVSUTWNRPUSMPQRHLJFIMIJGBDEqBA9CCDF9CCB9ACA9A88AA589861030sGKLILIEEIJHFHGDHJDFDBEC8C8B99C"],
      [7.8,1,0,"oDE85CAFDE9A8GDCBCGD8ACBB7A5695-aTZTaVZYaQVTXWPSSWJNMGKQMMJDFFmDAACDFFADDBBCFBBBA9BC79BA81040sINQLPLGGLMKHKJFKMFGFDHFAFADBBF"],
      [8.0,1,0,"nCD74B9FDE998FDDBEGD9BCAA7A57A7-WPXRXTXWXOTRSUNOOTGJKCJOKJJBEBgE99BCEE9CEBBDGBBCBABC89DB80150rKPSNSNJINPMJLLHNNHGIDJHBICFDDG"],
      [8.2,1,0,"rEGA6DBHFHBBAIFGEFIFBCEBC9B79C8-ZSaTbWaabSVTVWPRPXHLNDKQMLLCECiGAADDGGBDECCEHBCDCBCD9AED90060rMTVQWQLKQSPMNNJOQIIKFMJDKEGEFI"],
      [8.4,1,0,"xFIC6FCIGIBCAIFHFGJGCCFCC9C79D9-aTbUcXbccUWTVXPROYHKNDLQNLLCDClIBBDEGGCEECCEHCCDDCDEABFE91061qMTXRYSLLRSRNONKPQIILFNJEKFGEFI"],
      [8.6,1,0,"vGJE8GDJHIDCBJFHFGJGCCFDC9C8AD9-bVbVbYbcdUWTWWPSOYHLNELQMLKCEDnJDDEFIHEFEDCDGCCEDCDEACEDA2062qLSUQXQJKPQQMMLJNOHHJFMIDIEECDG"],
      [8.8,1,0,"uJLIAIGLJKEECLHIHILHDDGECAD9BDB-cWbVcZcddWXTWWORNXHKNEKPMKJCCCmLEEFGJIGGFECDGDDFFEEFBDFEA2063pMSVQYRIKPPQMMLJNOHGJFNHEIEEADG"],
      [9.0,1,0,"tIKIBIFKJJEDBKGIHHJHDDFEBAD9ACA-aUXSZWYaaTVQUTLNKTFHKBHMJIH9AAiKEEFGIHFFEEBCFDCFEDEEBCED93073qLRUPXPIJONPMLKILNGFJEMGDGDD9CF"],
      [9.2,1,0,"rIKHBHEKIJDDBJFIGHIGDCFDAAD8ACA-ZTWRYWXaYSUPSSJKIRDFIAGLHGG799iKEEFGHIGFEEACFDCFEDEEBDEE93073qKQUPXPIJONPMLKJMOGFKELHDHDD9CF"],
      [9.4,1,0,"tKNLDJIMKMGGDMILIJLIFEHFCCE9BDB-dVZUcYZccVWQVUKMJSDGI9FLHFE487nNGGIJKKJHHGCDGFDHGFEFCEGFA3073rNUXTbTLLQQRQOMMOQJHMGNIFIEEADG"],
      [9.6,1,0,"tKMLCIHLJLGGDLIKHJKHFEGFCBD8BCA-cTXTZXXbaTVOTRJKHPBFG8FKFED386oNGGIIJJJHHFBDFFCHGEEFCEFEA3082sMUWSaSLLQPRROMMOQJHMGMIFIEEADG"],
      [9.8,1,0,"tKMLCJILJLGGDLIKHKKHFEHFCBE8ACA-cUYTaXXbbUVPUSJKIQCGG9GLFFD487oNHGIJJJJHHFBCFFCHGEEFCEFEA3083tNUWTbSLLRPRROMMOQJHMHMIFIEEADG"],
      [10.0,1,0,"tKMLCJILJKGGCLHJHJJHFDGFBBE9ABA-cVXTZXXaaUUPURJLJQDGGAGLFFD488oMHGIIJJJHHFACEFCGFEEFBEEEA3083tMTVRZQKKQNPQNLLNPIGMGMHEGED9CF"],
      [10.2,1,0,"vLMMDJJMKLHHDMHKIKKHFEHGBCF9ACA-cUWSYWWaZTTNTQIKHPCGF9FKEFC377mNHGIIJJKHGG9BEFBHFEEFBEEEA4083uMTURYQKKQNQQMLLMPIGNHLHEGDD9BE"],
      [10.4,1,0,"uLMNDKKMKMHHDMILIKKIGEHGCCF9ACA-cUWSYWWaZTTOUQIKHOCGF9EJEEB177lNHGJJJJKIHGABEFBHFEEFBEEDA4083uMTURYQKKQMQRMLLMPJGNHLHEGDD9BE"],
      [10.6,1,0,"wNOQFMMOMOKKFOJNKMMJHGJIDEGACDB-eVYUZXXbaVVOVRIKHOCGF9EJDDB066oPJILLLLNKIIBCFHCJHFFHDGFFB4194wOWWUaSMMSOSUONNORLIQINJGHEFADF"],
      [10.8,1,0,"tLMMCJJLJLHHCLHKHKJGFDHGBBE8AA9-dUXTZWWaZTUNUQHKIOCGE9EJDDB166qNIHJKKKMJIGABEGCHGEEFBFEEA3083tLTURYQLKPNQSNLLNQJHOHLHEGDE8BE"],
      [11.0,1,0,"sKLKAIIKIKGGCKGJGIJFECGFAAD7998-dVXTZWWaaTUOURILJODHEAFJEEB378rMHGJKJKLIHGABDFBHFDEFAEDEA3083rLSTQXPJJPMPQMLKMPIGMGKGDGCD7AD"],
      [11.2,1,0,"qIJH9GGIGHEFAJEGEGGDCBFE98C6777-cVWSYVVYaSTOVQJNMPFIFCGKGGC68BqJGFHIHJJHGF8ACEBFDCDD9DBC93073pJPQNTMHHNKMMJIHJNGFJFHECEBC68C"],
      [11.4,1,0,"rJJI9GGIGIGFAJFGEHHDCBFE99C6776-eWXTZWWZbTUOWRJNNPFJFCGKFGC58AtJGFIJIKKIHG9ACFBFDCEE9EBD94073pJPQNTMHHNKMNJJHKNGEJFHECEAC68C"],
      [11.6,1,0,"qJJH9GHIGIGFAJFFDGHDCAFE98C6765-gYZVbYYadVVQYTLQQRILGFHLIIE8ADuJHGJJJKKJHG99CFBFDCEE9EBC94064pINPMRKFGLILLIIGIMEDHEGDBD9B47B"],
      [11.8,1,0,"qIJH9GHIGJGGBKGGDGIECBFF99C5765-hXaVbZYacUWRYTLORPGMGEGLGHC59BxKGGJKJMKJIHABDFCGDDEE9EDDA3063oJPQNSMHHMLNMJJIKNGFHEHDCE9C58C"],
      [12.0,1,0,"nGHE7EFGFHEEAJEEBEGCAADD97A4554-fVZUZYXZbTVQXTLPROHMGEGKHHD79CwIFFIJIKIIHGABCEBFCCDD8DCC92053lIMOLPKFFJJKKHIHILEEFDFBBD8B46B"],
      [12.2,1,0,"lFFB6CDFDFCC9HDC9CFB88CC7694433-fVYUZYXYbSVQYTMQTPINHFGLIIE9ADvGEEGJIKHIGFABCDBEBCDC8DBC92053jHKNJNIEEIIJHGHFHKCCDBEA9C7A35B"],
      [12.4,1,0,"kEE95CDEDFCC8HCB8BEA78BB7593422-gXaWbZYacUWSaVOSWRJPJHIMKKGBCFwGEEGJIKGIGGBBCDCEBCDC8DBCA2043hGJMIMHCDGIIFFGEFJBBBAE98C6924A"],
      [12.6,1,0,"lED73BBDCEBB7GBA7AEA67AB6383311-iZbXdbabeVZUcXQVaTMSLJKOMNIEDIyFEEGJIKGIGGBBCDCDBCDC8DBC92044jFIMHLGBCGHHDEGCFJABAAD87C5923A"],
      [12.8,1,0,"lDB52AACBCAA6GB869E966AA6282200-kadYedcdgXaWeZSXeWOUNMMQPQLHGLzEDEFJILFIGHBCDDDDACED8EBDA2145jFHLFKEABFHHBDGBEI9A99D87C5923A"],
      [13.0,1,0,"mDB31AACAC996GA758E956AA6283200-kbdZfedegYcXgbUagXRWPOORRTOLIO+EEEFJIMFJGHCCEDEEACED8FCDA3257jFGLFJE9BFHGADGBEI8A89D86C5923A"],
      [13.2,2,0,"nDB31B9CAB996GA758E956AB6183200-ldfbhfffiZdZhcVcjZTXRQQTUVQOJQ-EEEFKJMFJGICDEEFEACFD9FCEA4258lFGLEJD9BFHG8DGAEI8A69D86C5923B"],
      [13.4,2,0,"gCC34A9C8D6ABEB95AE958BB6781502mVKPMUWQSQJTJROIKRGGJF9FIEHFB6B-FDEELGQIGJLCFHEJHACFDBHGHA3588XIGMFKHEDFJHBCGBEHBFA9EA4D3946B"],
      [13.6,2,0,"fBB24A8B7B59BDA759D847BB5682503kSJMKSUOQOHSIQNILRGHJFAGIFJHE7D-EDEDKFQHEILCEIEJG9CFCCHGI9479AXHEKDHFCCEHF8AF8CFAE78D93C3835A"],
      [13.8,2,0,"eBA14A7B6A49AC9648D747AB5692503lQIKIQSMOMFRGOLHLRGIIFAGIFJHF7E-DCDCKEQHEHLBEIDKF8BFCCHFI9579CXGCIBFDBBDGD68E7BE9E67C93B3834A"],
      [14.0,2,0,"eAA1396A6948AC9648D747AB5692503nPIJIPRMOMFQGOLHLQGIIFBGIGJIG7E-DCDCKEQGDHLCEIDKF8BFBCHFI968ACYGBHAEDBADGD68D7AE8D67C93A3744A"],
      [14.2,2,0,"eAA1396A6938AC8647D747AB5692503oPIJHPRMNMFQGOLHLQHJIFBGIGJIH7F-CCDCJEQHDHLBDIDKF8BFBCIFI968ADYFBHAEDAADGC68D6AE8E67C92A3744A"],
      [14.4,2,0,"fAA1396A6838AB8547C647BB4692503pOHIHOQLNLEQGNKGLPHJHFAGIGJIH7F-CCDBJEPHCHKBDIDKF8BFBCHFI968ADaFBH9ECAADFC67C69E8D67C92A37449"],
      [14.6,2,0,"hBA2396A6838AB8547C647BB4592503qOIIHOQLNMFQGOKHMQIKIFBHJHLJI8G-CDDBJDPGCGKACIDKE8BFBCHEI878BEdFBH9ECAADFC57C69E8D67CA2A37439"],
      [14.8,2,0,"iAA2396A57389B7447C646BB45A2503rOIIHOQLNMFPGOKGMQIKIFBIJHLJJ8H-BCCBIDPGCGKACHDJE7AFBCHEI878BEfFAG8DB99DEC57C59E7D67CA1937439"],
      [15.0,2,0,"gBB33A6A5739BC8547D757CC56A2504oPJJIPRMONGRGPLHORJLJGCIKIMKK8H-CDDCJEQICHMBDIELF8BGBDIFJ878BEeGBG9EDAAEFD67D6AF8E78CA2A48439"],
      [15.2,2,0,"fBB33A6A5739AB8547D657BB46A2504oOIIHOQLOMFQFOKGMPIKHFAHJHLJI7G-DDECJERICHLBDIEKF8BGBDIFJ988CFdGCHAFEBAEGD68E7AF8E68DB3B4844A"],
      [15.4,2,0,"hBB34A6A57389B7447D657BB4692504sNHHGNPKNLEPEMJELNGJFD9GIGKIH6F-CDDBJDPHCFL9CIDKE8AFBDIEI778BEgFBH9FDAAEFD68C6AE8E78CA3947449"],
      [15.6,2,0,"hBB33A6A57389B7457D656BB4692504sOIHGOPLNMFPENJFNOIKGEAHJHLJI7G-CDDCJDPHCFK9BHDJE8AFBCIEI788BEgFBG9EC99DED68C6AE8E67BA3947339"],
      [15.8,2,0,"iBB33A6A56388A7456C546BB3592504tNHGFMOKMKEODMIELMGJFDAHIGKII6G-BCCBICOHBEK8AHDJD7AFACHDH777BEhEBG8EB89DDC57B59D7D67BA2846338"],
      [16.0,2,0,"iAA23A5A56278A7447C546AB3592504sMHGFMOJMKDOEMIELNGJFDAHIGKIH7F-BCCBICOGBEJ8AGCJD79FACHDH777BEhFBG9EB99DEC57C59C7D57BA2846339"],
      [16.2,2,0,"iBA24A5A56278B7446C646AB3592404sOJIHOPKOMFPFOJFMPIKGEBIJHLJJ8H-BCCBIDOGBEJ8AGCJD79FACGDH777BEiEAG9EB89DDC47C48C7C56B91836338"],
      [16.4,2,0,"iBA34A6A56388B7356C656BB35A2504rOJIGNPKOMFPFOJGOPJLHFCIJIMKK8H-BCCBHDOGBEK8AGDJD79FACHDH787BFkEAF8DA88DDC46B48C6C56A91836328"],
      [16.6,2,0,"s9A46A6A67268A8547B646894672514yJEEEJKIIGAKCIFCEHADB96BDABCA39-9998EAIC8CF79D9FA57B69CAC54469lB8D8BA779B93683786A33860603337"],
      [16.8,2,0,"s9A35A5B67158A8648C636893661524wJDFEJKIJHAKBHFCCGAC984AD99B827-9898EAJC8DE79D9FA57A68BBC42268kCAE9EC88BD94893897B33970604448"],
      [17.0,2,0,"vAC56B7D89269C876AD7479A4772636-JDFEKLJKHALBIFCBEAC883AE89B615-9898DAJC7DE79E9FA67B68BBC41167pDCFAGE98CE95A94998C53A80704558"],
      [17.2,1,0,"rAA55A7C77257A7669B746884672536-HCEDHHHIGAIBGEBCDBB8939D9AB725s8676A9FA6AC67C7C85795798A31146lABD8DB77AC85873876A43970614447"],
      [17.4,1,0,"g981084976443A6457B644776163343-TQRPUPSUVNQPTSNRTRLLLILNNOMKGJh8768AAC799A68C8B777A7687952146kABF9D967CCB39A39A5745A82846438"],
      [17.6,1,0,"eBB31A7EBC567D997BFA68979374686-VQVRYUYZYQVTUWQQTUKLOEKQPMPIGFbB788BCD8BCCBCG9DABBC999BD80045iEGNFKHBBHKG9EE8EF9996GA5E6A78C"],
      [17.8,1,0,"nDE84C9HEG78AGCDBEJD9AB9A6969A8-XRYUaXbcaTYUUYQPQWJKPDKQPLPHEDgF9BADFFACEEDEIBECDDDBBBEG90054iHKRJQMEEKOKDIHBIICBD9KC7H9C9BE"],
      [18.0,1,0,"pHHB5FBJHJABCJFGDHMFBCEBD8B7AC9-eXeZgcgihYcYadUVVcMOSGNUTPQHGFjICDDGIHDFGGEGJDFEEEFDCCFHB1064mLPWOVQHIOROIMLFMNFEGCNGAJCEBDG"],
      [18.2,1,0,"nHJD7GDKIKCCCKGHEHMGCCECC9B8BCA-eXdYfcfhgYbXZbSTSaLMRFMSRNOGFEhKDEEHJIFFGGEFIDFFFFFECDGHB1074lLPWPXQHIORPJMKGLNFFHCNFBJCEACG"],
      [18.4,1,0,"pIJG9HELJKDDDKGIFIMGDCFDC9C8BCA-dWcXebdgfXaVYZQRQYILOEKQOLMDDCiLEFFHJJGGGGDFHEEFFFFECEGGB2074pLRWQYRIJPRQMMLINOHFJEOGCJDEADG"],
      [18.6,1,0,"qIKHAHFKIJDDCKGIFHKGDCFDB9C8AB9-bVZUbYaccVWSVVMOMTFIKCINKIH9BBlLFEGHJIGGGFBDFDDFFEEEBDEEA2073qKQUPXQIJOOOMLKILNGFIELGCHCD9CF"],
      [18.8,1,0,"rJLJBIGLJKEECKHJGIKHEDGECAD8ABA-cVZUcZadcVXRVULNLSDHJAGMIHG799mMFFGHJJIGGGCDGEDGFEEECDFFA2073qLSVQZRJKPPQOMLKNPHFKFMHDIDD9CF"],
      [19.0,1,0,"tJLJBIGKIKFFCKHJGIKGEDGEBBD8AC9-cUYUaXYbbUVQUSKMJRCGHAFKGFE488oMFFHHJIIGGFBCEECGFDDEBDEDA2072tMTVRYRKKPOQPMMLNPIGLGLHEHDDACF"],
      [19.2,1,0,"tJMLBIHLILGGCLHJHJKHEDHFBBD8ACA-bTXSZWWaZTUOTRIKHPBFG8EJEEC277qMGFIIJJJHGFACEEBGFDDFBDEEA3072tMUVSZSLLQPQRNMMOPJHMGMIFHEEACF"],
      [19.4,1,0,"tJLKBIHKIKGFCKHJHIJGEDGEBBD8AB9-aSVRXVVYYSTNSQHJGOBEF9EJEEC377oMGFHHIIIGFF9BEEBGFDDEBDED93073tLSTRYQJKPNPQMLKMOIGLGLHEGDD9CE"],
      [19.6,1,0,"vKMMCJILJLGGCLHKIJJHFDHFBBE8ACA-bTWSYWWZZTTNTQIKHPCFF9EJEEC277oNHGIIJJJHGFABEFBHFEEFBEEDA3083uMTUSZQKKQNQRNLLNPJGNHLHEGED9CE"],
      [19.8,1,0,"vKLMDJJLJLHHCLHJHJJHFDHFBBE8AB9-aTURWUUYXRSMSOGJGNBFE9DIDDB066oMHFIIIJJHGF9ADEBGFDDFBDDD93073uLSTQWPJJPMPQLKKMOIGMGKHEFCC8BD"],
      [20.0,1,0,"uNOPELMNLOJJEOJMJLMJHFIHDDG9BCA-fWYVaYYcbVVPVRJLIPDHGAEJEDB066pPJILLLLMKJHBCFHCJHFFHCFFFB4183vNVVTZSLLRORTOMMOQKHOIMIGHDE9CE"],
      [20.2,1,0,"tLMNDJKLJMIIDMIKIKKHFEHGCCF8AB9-cUWSXVVZZTTNTPHKHNCGEAEIDCA066oNHGKJKJLIHGABDFBHFEEGBEDDA4073tMTTRXQKKPMQRMLLMPJGNHKHFGDD9BD"],
      [20.4,1,0,"rJKLBHIJHJGGBKGIGIIFECFEAAD89A9-ZSTQVTTWWRQLRNGIGMBFD9DHCCA267lLGFHHHIJGFE9ACEAGECDEADCC93073qKQRPUOIINKNPKJJKNHFLFJFEECC8AC"],
      [20.6,1,0,"tLLMCJJKJLHHCLHJHJJGFDGFBBE8AB9-bUVSXVVYYTSNTPHKHODGFAEJDEB277mMHGJIJJKHGF9ADFBGFDDFBEDD94073sLRSQVOJJOLOQLJKLOIFMGJGEFCD8AD"],
      [20.8,1,0,"vMNODKLMKNJIDNILIKKHGEIGCCF9ACA-eWXUZXXaaVUOVRILIODHFAEJEEB177oNIHKKKKLJHGABDGBIGEEGBFDEA4073uMTURYQKKQMQSNLLMPJGNHLHFFDD8BD"],
      [21.0,1,0,"vNNODLMMLNJJEOJLILLIGEIHCCF9ABA-hXaWbZZddXWQXTKMKQEJGCGLFFC288qOJILLLLMKIHBCEHCJHFFHCGEFB4083vMTVSYRKLQNRSNMMNQJGOHLHGGDE8BE"],
      [21.2,1,0,"uNNODLMNLOKJEOJMILLIGFIHDCF9ABA-iZcXdbbefYXRYULNMRFKHCGMGFD388qOJJMMMMNLJICCFHCJHFFHCGEFB4083uNUWTZSLLRORTOMMORKHOIMHGHDE8BF"],
      [21.4,1,0,"vNNODKLMLNKJEOJLILLIGFIHCCF9AB9-iZbXdaaeeYXRYULOMRFKHDHMGGD399qOJILLMLMKJHBCEHCIHFFGBGEEB4083vNUVTZRLLRORSOMMORKHOILHGHDE9BF"],
      [21.6,1,0,"uNNODKLMLNKJEOJLILLIGEIHCBF9AB9-jadYeccfgZYSaVMPOTGLIDINIHE5AArOJILMMMMKJICCFHDIHFGGCGEFC4083uNUWTaSLLRORTONMORJHOIMHGHEF9BF"],
      [21.8,1,0,"sMNNDKLMKNJJEOJLHKLIFEIGDBF8AB9-kaeZfccfhZZTaWNQPTGMJEINIHF6ABqOJILMMMMLKICDFHDIHFGGBGEFC4083sNTVSZRLLROQSNMMORJHNHMGGHDE8BF"],
      [22.0,1,0,"pNNNDKLNLOKJEPKNIMMJGGIHDCG9BCA-lbeafddhiaaUbXNQPUHMJEIOHHE4AAoOJJMMMMNLLIDEGJDKIGGHCHFFD4083wNVXUbTNMTPSTPONQTLIPINIGJEF9CG"],
      [22.2,3,0,"dMLKBJINKNJIDOJNINMKGGIIDCH8BDAolbeagddijZbVdZOPQUIMJFKPIHG3CAbNIHLLKKMKMHCEIKDKJFHHCHHFD4092-OXaUcTPNVQTTRQOSWMJQIOLGLEGBEI"],
      [22.4,3,0,"eKMKFJGNJMJLHLKQMRMMKLNLHKLEHMIfQJNKPNKQPINIMKEBCF9BB7HJBEE0C6cNJGKKGJMHLHEGLMHMKGILGJMIGBBJ9-UebZfYZUbVXcWWWZZWTZQSWORPPPPQ"],
      [22.6,3,0,"cIKHDIELHJHJFJIOKQKLJKLKHJKEGMHbMHKIMJHNMGKHJIDBBEAAA7HIBEE0C7ZLIEJHEGKFJFDFKKFLIEGJFIKGGBCJA-ScYXcVYSZTVZUUUXXUSWPQWNPOPQOP"],
      [22.8,3,0,"fILIEJFLHJIJFJJOKPKLJJLKHJKEGMGfNILINKHNNGKHKIDDCFAAB8HIBEE0C8cLIEJHFHKGJFCFKJFKHEGJEIJFFBCI9-ScXWbVXSYSVYUTUWXTSVPPVNOOOPNP"],
      [23.0,3,0,"kILHFJEKGHHIEIILKNJKIILKGIICELFpMILHMIGKLFHFIGCDBEAA98FG9DC0A8gKHDIGEHIFGDADHHEIECEHCGGDCAAG8-RaUVYTUQWQUWRRSTTRSRNMSMLMMOLN"],
      [23.2,3,0,"iGJEDICIEFFGCHHJILHJGHJIFGHBDKEiJGJGLGEIJDGEGFBCADA887FG9DC0A8dJGCGFDGHEGC9DHGDHEBEGCFHCCAAG8-QZUUYTUQWQTVRRSTUQRQMLTLLMMOLN"],
      [23.4,3,0,"iEHCBG9GCCBC9EEFGIEGDEGGDDE9AHBmGFHDIEDGHADCED9A9C9666EE8CA088aGD8DBAEDBC96AFDADA8CD8DE8888E6-MVPQUPQMSMQQOMOPRMPLJIQJHJILIK"],
      [23.6,3,0,"lFIDBHBGDDCDAFFGGHEHEEHFDDF9AHBrJHJFKFFHICFDFDAD9E9777EE8CA088fHE9ECCGECCA6AEDADA8BD8CE8887C5-NWPQVQQMSNQRPNOPRMQLKIPJHJIKHK"],
      [23.8,3,0,"lFIDBHBGCDDDAFGGGHFHEEHFDDF8AGBrKIKHMHHJKEHEHFBFBGA888EF9DA098dIEAECDGEDDA7AEDAEA8BD8CD8876C4-NXQRVRRNTNRSQOPQTNQMLJPJIJJKIK"],
      [24.0,3,0,"nGKECIBHDEDEBFHHHHFHEEIGDEF9AHBsKILHMHHJKDGEGEBFAGA877EF9DA098hJEAFCDHFDDA7BED9EA8BD8CE8876C4-PZRSXTTOUPSURPRRUOSNMJQKJLKLJL"],
      [24.2,3,0,"qGLFCIBHDDDEBFHGHHFHEDIFDEE89GBuKJMHNHIJLDHEGEAGAIA877EG9D9088nJDAECEHEDD97ADC9DA8BC7BE7875B2-QZRTYUSPVPSVSQRRUOSNMKQKIKKLJL"],
      [24.4,3,0,"uGLEBIBHDEDEBFHGHGEHDDIFCDE89FAxMKNIOJLKNEIFHGBHBJ9877EG9D9088tJDBECFHEDD97ADD8DA8AC7AD7764A1-QaSTZWTPVQSWSRSSVOSOMKPKJKKKJL"],
      [24.6,3,0,"tEJC9G9GBCBC9DGEFFCFCCGEABD67D9zMKNHOILKNEIEHGAHAK9777FG9D9188uIC9DBEGCCB86ADC7B97AB6AC6653A0-QaSTZVSPVQSWSRRRWNRNMJPJJKJKIL"],
      [24.8,3,0,"vDIC8G9FBBAC8DFEFECFCBGEABD67D8yMKNGOIKJNEHFHGBHBK9877FGAEA299vHB9DBDGCBB859CB7B879B69C6653A0-PYSSYUROUPRVRQQRUNQNMJPJIKJKIL"],
      [25.0,3,0,"wDIB8F7FABAB7CEDEDBEBBFD9AC66C8+LIMGNIKJMDHEHFAGAK9777FG9EA298wHB9DBDFBBA859CB7A879B69C6653A0-PYSSZUROUPRVRQQQUMQMLJPJIKJKIL"],
      [25.2,1,0,"vCHA7E7E9A9A6BDCDDADAAEC8AB56C7-KHLFMHIILCGDFE9FAI8767FG9DA388vGA8CABEAA9748BA6A769A58B555390+OXRRXTPNTOQTPPPPTLPLKIOIHJIJGK"],
      [25.4,1,0,"u9C42B3A66662997888965A95382262-QORKTNQOSIMKNLFNKREEDDJKGKFBDFvC96A9CD8A8737A8676589478443060vIPNLRLHHNJLKKKHKOEIEFDIDDEDDBF"],
      [25.6,1,0,"t8B21A2955551885778854984371151-QNRKSNPOSILKNLFNKQEFDDJJHKGCDFvB8699BC79763798675588378442060uIONKQKHHMJKIJKGJNEHDEDHDDDDCAF"]]};
    /* /ex:data */
    if (!EXD || !EXD.dec || !EXD.dec.length || !EXD.beats || !EXD.beats.length) throw new Error('no episode data');
    var SEG = EXD.seg, SEGN = EXD.segNames, SCHED = EXD.sched, BEATS = EXD.beats, ALPH = EXD.alph;
    var END = EXD.end, REF_END = EXD.refEnd, TMAX = EXD.tmax, DT = EXD.dt, NJ = EXD.nj, JST = EXD.js;
    var LAST_DI = EXD.dec.length - 1, NK = TRK.length;
    /* each decision: elapsed time t, tracker k and start column j of the pick (start frame = t - JST j), and the level of
       the 124 cells (index NJ k + j): level / 63 is the per-decision min-max of MATCHA's value, -1 = before frame 0 */
    var DEC = EXD.dec.map(function (x) {
      var lv = [], cells = x[3];
      for (var i = 0; i < cells.length; i++) lv.push(ALPH.indexOf(cells.charAt(i)));
      return { t: x[0], k: x[1], j: x[2], lv: lv };
    });
    /* One lightness scale for the cells of all four rows: level l = lv / 63 is drawn at CIE L* SH_HI - (SH_HI - SH_LO) l^2
       in every row. The four colours differ in lightness (SONIC and GAC at full colour are far darker than HERO-S and
       SceneBot), so one opacity for all would draw SONIC and GAC as higher; instead each colour's fill-opacity is solved
       for the target L* over its lane as drawn (sRGB compositing; the running tracker's lane carries its colour at TINT,
       = .moex-lti.is-on in motion.css). SH_LO stays lighter than HERO-S and SceneBot at full colour, so the pick (full
       colour) is the darkest cell of every decision. OPA[k][tinted][lv] is filled by shades() once the lanes exist */
    var SH_HI = 88, SH_LO = 61, TINT = 0.1, OPA = null;
    function rgbOf(s) {
      s = String(s || '').trim();
      var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s), n;
      if (m) {
        n = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
        return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
      }
      m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
      return m ? [+m[1], +m[2], +m[3]] : null;
    }
    function lstar(c) {
      var y = 0, wts = [0.2126, 0.7152, 0.0722];
      for (var i = 0; i < 3; i++) {
        var v = c[i] / 255;
        y += wts[i] * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
      }
      return y > 0.008856 ? 116 * Math.pow(y, 1 / 3) - 16 : 903.3 * y;
    }
    var over = function (bg, fg, a) { return [0, 1, 2].map(function (i) { return bg[i] + (fg[i] - bg[i]) * a; }); };
    function opaFor(fg, bg, target) { /* the fill-opacity of fg over bg that is drawn at lightness target */
      if (lstar(bg) <= target) return 0;
      if (lstar(fg) >= target) return 1;
      var a = 0, b = 1;
      for (var i = 0; i < 22; i++) { var m = (a + b) / 2; if (lstar(over(bg, fg, m)) > target) a = m; else b = m; }
      return Math.round(b * 1000) / 1000;
    }
    function shades(lane) {
      OPA = TRK.map(function (t) {
        var fg = rgbOf(t[1]) || [128, 128, 128];
        return [lane, over(lane, fg, TINT)].map(function (bg) {
          var row = [];
          for (var lv = 0; lv < ALPH.length; lv++) row.push(opaFor(fg, bg, SH_HI - (SH_HI - SH_LO) * Math.pow(lv / (ALPH.length - 1), 2)));
          return row;
        });
      });
    }
    var allNow = DEC.every(function (D) { return D.j === 0; });
    /* beats: [kind ('hold' | 'run'), elapsed from, elapsed to, step, card seconds]; a run plays elapsed time at
       (to - from) / seconds of the card's time (the rollout's playbackRate), a hold keeps it */
    var A0 = [], TOTAL = 0;
    BEATS.forEach(function (b) { A0.push(TOTAL); TOTAL += b[4]; });
    var stepStart = function (s) { for (var i = 0; i < BEATS.length; i++) if (BEATS[i][3] === s) return A0[i]; return 0; };
    function stateAt(tau) {
      for (var i = 0; i < BEATS.length; i++) {
        var b = BEATS[i];
        if (tau < A0[i] + b[4] || i === BEATS.length - 1) {
          var f = clamp((tau - A0[i]) / b[4], 0, 1);
          return { e: b[0] === 'run' ? lerp(b[1], b[2], f) : b[1], step: b[3], beat: i, f: Math.max(0, tau - A0[i]) };
        }
      }
      return { e: END, step: BEATS[BEATS.length - 1][3], beat: BEATS.length - 1, f: 9 };
    }
    var segAt = function (c) { for (var i = 0; i < SEG.length; i++) if (c < SEG[i][1] - 1e-6) return i; return SEG.length - 1; };
    var f1 = function (v) { return v.toFixed(1); };
    var SUMMARY = S.summary(SEG.map(function (g) { return [SEGN[g[2]][0], OBJ[g[3]], f1(g[0]), f1(g[1])]; }),
      SCHED.map(function (q) { return [TRK[q[2]][0], f1(q[0]), f1(q[1])]; }), DEC.length, f1(END), allNow);

    /* the rollout tile: index.html holds the episode's media in a <template data-mo-ex-media> inside the mount (inert without
       this script): a <video> (poster = its first frame) or, as a placeholder, an <img>; optionally an <img data-end> of the
       last frame for the static card. Both are taken once, before the card's markup replaces the mount's content. Without a
       template the card has no tile. Anything that is not a video is shown as it is */
    var media = null, endSrc = null, endImg = null;
    (function () {
      var tp = $('template[data-mo-ex-media]', mount), ns = tp && tp.content ? tp.content.children : [];
      for (var i = 0; i < ns.length; i++) {
        if (ns[i].hasAttribute('data-end')) { if (!endSrc) endSrc = ns[i]; }
        else if (!media) media = d.importNode(ns[i], true);
      }
    })();
    /* the end frame is imported only when the static card needs it, so the playing card never fetches it */
    var endTile = function () { if (!endImg && endSrc) endImg = d.importNode(endSrc, true); return endImg; };
    /* failed: the media failed to load (its 'error' event), for good; blocked: play() was refused (autoplay policy, iOS Low
       Power Mode), retried on the next tap or click on the card; unlock: such a retry is pending; tile: the tile is on screen */
    var VS = { v: null, failed: false, blocked: false, unlock: false, tile: false, warm: false, wait: 0 };
    if (media && typeof media.play === 'function' && typeof media.pause === 'function' && 'paused' in media) {
      VS.v = media;
      media.muted = true; media.defaultMuted = true;
      on(media, 'error', function () { VS.failed = true; });
    }

    var mode = '', L = null, N = {}, built = false, LY = [];
    var st = { tau: 0, pS: 0, build: 0, seen: false, vis: false, paused: false, ended: false, playing: false, dirty: true,
               lt: null, off: null, z: 0, di: -1, k: -1, seg: -1, step: -1, clock: '', snap: true, pg: '',
               lite: false, owed: false, tail: false, acc: 0 };
    var stage, svg, caps, chips, btn, prog, clockEls, ios = [], ro = null;

    function text(x, y, str, cls, fs, anchor, extra) {
      return '<text class="' + cls + '" x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + fs + '"' +
        (anchor ? ' text-anchor="' + anchor + '"' : '') + (extra || '') + '>' + esc(str) + '</text>';
    }
    var tw = function (str, fs, bold) { return str.length * fs * (bold ? 0.6 : 0.555); };
    var r4 = function (v) { return Math.round(v * 10000) / 10000; };

    function layout(W) {
      var c = W < 560;
      var o = { W: W, c: c, x0: c ? 74 : 172, x1: W - (c ? 6 : 10) };
      o.fs = c ? 11 : 13; o.fsB = c ? 11.5 : 14; o.fsS = c ? 11 : 11.5; o.gx = o.x0 - (c ? 8 : 14);
      if (c) {
        o.ry = 6; o.rh = 24; o.wy = 40; o.wh = 8; o.wg = 5; o.dy0 = 99; o.dy1 = 106; o.ly = 126; o.lh = 26; o.lg = 5;
      } else {
        o.ry = 6; o.rh = 30; o.wy = 50; o.wh = 9; o.wg = 6; o.dy0 = 124; o.dy1 = 132; o.ly = 154; o.lh = 30; o.lg = 6;
      }
      o.wEnd = o.wy + 4 * o.wh + 3 * o.wg;
      o.lEnd = o.ly + NK * o.lh + (NK - 1) * o.lg;
      o.ay = o.lEnd + (c ? 12 : 14); o.H = o.ay + (c ? 22 : 26);
      o.tw = o.x1 - o.x0;
      /* time scale: the whole episode if a 0.1 s cell is wide enough, else a magnified axis that follows the playhead */
      var kMin = c ? 30 : 24, kF = c ? 32 : 24;
      o.ko = o.tw / TMAX;
      o.follow = o.ko < kMin && TMAX > o.tw / kF + 4;
      o.kf = o.follow ? kF : o.ko; o.S = o.tw / o.kf; /* seconds in view while following */
      /* in a tracker's row (lane height lh): the bars of who was in control from 2 to lh - 2; the value cells from cy to
         cy + ch; under them, 1.5 px clear, the thin line that carries the bar on (rly, rlh), flush with the bars' bottom */
      o.cy = c ? 1.5 : 2.5; o.ch = c ? 19 : 22;
      o.rlh = 2; o.rly = o.lh - 2 - o.rlh;
      return o;
    }
    var laneY = function (k) { return L.ly + k * (L.lh + L.lg); };

    /* one drawing of everything that lives on the time axis, at scale k (px per s) */
    function layerMarkup(li, k) {
      var X = function (t) { return L.x0 + t * k; };
      var Z = { w: [], r: [], d: [], l: [], p: [], a: [] }, i, j, x, y, q;
      var cw = JST * k, gap = cw > 3.2 ? 0.8 : cw > 2.2 ? 0.5 : 0;
      /* w: one track per objective, a bar per segment in its objective's row */
      for (i = 0; i < 4; i++) {
        y = L.wy + i * (L.wh + L.wg);
        Z.w.push('<rect class="moex-wt" x="' + L.x0 + '" y="' + y + '" width="' + r1(X(REF_END) - L.x0) + '" height="' + L.wh + '" rx="' + L.wh / 2 + '"/>');
      }
      Z.w.push('<g clip-path="url(#moex-cb' + li + ')">');
      SEG.forEach(function (sg) {
        Z.w.push('<rect class="moex-wb" x="' + r1(X(sg[0]) + 1) + '" y="' + (L.wy + sg[3] * (L.wh + L.wg)) + '" width="' + r1(Math.max(1, X(sg[1]) - X(sg[0]) - 2)) + '" height="' + L.wh + '" rx="' + L.wh / 2 + '"/>');
      });
      Z.w.push('</g>');
      /* r: the reference, its segments named (the long name if it fits, else the short one; never smaller than fs) */
      Z.r.push('<g clip-path="url(#moex-cb' + li + ')">');
      SEG.forEach(function (sg, si) {
        var xa = X(sg[0]) + 1, wa = Math.max(1, X(sg[1]) - X(sg[0]) - 2), nm = SEGN[sg[2]];
        var lab = tw(nm[0], L.fs, true) + 10 < wa ? nm[0] : nm[1];
        Z.r.push('<g class="moex-seg" data-s="' + si + '"><rect x="' + r1(xa) + '" y="' + L.ry + '" width="' + r1(wa) + '" height="' + L.rh + '" rx="' + (L.c ? 6 : 8) + '"/>' +
          text(xa + wa / 2, L.ry + L.rh / 2 + L.fs * 0.36, lab, 'moex-sl', L.fs, 'middle') + '</g>');
      });
      Z.r.push('</g>');
      /* d: a tick per decision (every 1 s taller; only every 1 s where 0.2 s would be under 3 px), passed ones darker */
      var tk = '', every = DT * k >= 3 ? 1 : 5;
      for (i = 0; i <= LAST_DI; i += every) tk += 'M' + r1(X(DEC[i].t)) + ' ' + (L.dy0 + (i % 5 ? 2 : 0)) + 'V' + L.dy1;
      Z.d.push('<path class="moex-tk" d="' + tk + '"/><g clip-path="url(#moex-cr' + li + ')"><path class="moex-tkd" d="' + tk + '"/></g>');
      var my = r1((L.dy0 + L.dy1) / 2);
      Z.d.push('<g class="moex-hop" transform="translate(' + L.x0 + ' 0)"><rect class="moex-dia" x="-3" y="' + r1(my - 3) + '" width="6" height="6" transform="rotate(45 0 ' + my + ')"/></g>');
      /* l: who ran when, as bars up to where the value cells begin (with the hand-overs), then as a thin line under the
         cells up to the playhead (two clips, set in draw), then MATCHA's value cells in each tracker's own row */
      Z.l.push('<g clip-path="url(#moex-cl' + li + ')">');
      SCHED.forEach(function (s, qi) {
        x = X(s[0]); y = laneY(s[2]);
        Z.l.push('<rect class="moex-bar" x="' + r1(x + 0.6) + '" y="' + r1(y + 2) + '" width="' + r1(Math.max(0.6, X(s[1]) - x - 1.2)) + '" height="' + (L.lh - 4) + '" rx="' + (L.lh - 4) / 2 + '" fill="' + TRK[s[2]][1] + '"/>');
        if (qi > 0) Z.l.push('<path class="moex-sw" d="M' + r1(x) + ' ' + r1(laneY(SCHED[qi - 1][2]) + L.lh / 2) + 'V' + r1(y + L.lh / 2) + '"/>');
      });
      Z.l.push('</g><g clip-path="url(#moex-cw' + li + ')">');
      SCHED.forEach(function (s) {
        x = X(s[0]);
        Z.l.push('<rect class="moex-run" x="' + r1(x + 0.6) + '" y="' + r1(laneY(s[2]) + L.rly) + '" width="' + r1(Math.max(0.6, X(s[1]) - x - 1.2)) + '" height="' + L.rlh + '" rx="' + L.rlh / 2 + '" fill="' + TRK[s[2]][1] + '"/>');
      });
      Z.l.push('</g>');
      q = '<g class="moex-lens" transform="translate(' + L.x0 + ' 0)">';
      for (var kk = 0; kk < NK; kk++) {
        y = laneY(kk) + L.cy;
        for (j = 0; j < NJ; j++) {
          x = -j * cw - cw / 2 + gap / 2;
          q += '<rect class="moex-cell" x="' + r1(x) + '" y="' + r1(y) + '" width="' + Math.max(0.6, r1(cw - gap)) + '" height="' + L.ch + '" fill="' + TRK[kk][1] + '" fill-opacity="0"/>';
        }
      }
      q += '<rect class="moex-pick" x="0" y="0" width="' + Math.max(0.6, r1(cw - gap)) + '" height="' + (L.ch + 3) + '" rx="0.8"/>';
      /* a ring around the pick that glows twice when the step "Switch" begins (CSS, opacity only) */
      q += '<rect class="moex-pko" x="0" y="0" width="' + r1(Math.max(0.6, cw - gap) + 6) + '" height="' + (L.ch + 6) + '" rx="2.5"/>';
      Z.l.push(q + '</g>');
      /* p: the playhead over the reference, the weights and the decisions (in the tracker rows the newest cells are "now") */
      Z.p.push('<g class="moex-play" transform="translate(' + L.x0 + ' 0)"><path class="moex-playl" d="M0 ' + (L.ry - 3) + 'V' + L.dy1 + '"/>' +
        '<circle class="moex-playc" cx="0" cy="' + (L.ry - 3) + '" r="' + (L.c ? 2.6 : 3) + '"/></g>');
      /* a: elapsed-time ticks every 1 s, numbers every 1 / 2 / 4 / 5 / 10 s, whichever is the first at least 44 px apart */
      var step = [1, 2, 4, 5, 10, 20].filter(function (v) { return v * k >= (L.c ? 40 : 46); })[0] || 20, tick = '';
      for (i = 0; i <= TMAX; i++) tick += 'M' + r1(X(i)) + ' ' + L.ay + 'v' + (i % step ? 3 : 5);
      Z.a.push('<path class="moex-ax" d="' + tick + '"/>');
      for (i = 0; i <= TMAX; i += step) Z.a.push(text(X(i), L.ay + (L.c ? 15 : 17), i + step > TMAX ? i + ' s' : String(i), 'moex-at', L.fsS, 'middle'));
      var defs = '<clipPath id="moex-cb' + li + '"><rect class="moex-cbr" x="0" y="0" width="0" height="' + L.H + '"/></clipPath>' +
        '<clipPath id="moex-cr' + li + '"><rect class="moex-crr" x="0" y="0" width="0" height="' + L.H + '"/></clipPath>' +
        '<clipPath id="moex-cl' + li + '"><rect x="0" y="0" width="0" height="' + L.H + '"/></clipPath>' +
        '<clipPath id="moex-cw' + li + '"><rect x="0" y="0" width="0" height="' + L.H + '"/></clipPath>';
      return { defs: defs, body: ['w', 'r', 'd', 'p', 'l', 'a'].map(function (z) { return '<g class="moz moz-' + z + '"><g class="moz-i">' + Z[z].join('') + '</g></g>'; }).join('') };
    }

    function svgMarkup() {
      var gx = L.gx, i, y, g = { w: '', r: '', d: '', l: '', a: '' };
      /* the row names (fixed), in front of the rows */
      g.r = text(gx, L.ry + L.rh / 2 + L.fsB * 0.36, SV.ref, 'moex-gl', L.fsB, 'end');
      /* the page's System 2 / System 0 names on the two groups of rows (wide layouts; on phones the gutter holds the row names only);
         MATCHA's values are named in the legend under the diagram */
      if (!L.c) g.w += text(0, L.wy + L.wh / 2 + 3.4, SV.sys[0], 'moex-sys', 9.5);
      for (i = 0; i < 4; i++) {
        y = L.wy + i * (L.wh + L.wg);
        g.w += text(gx, y + L.wh / 2 + L.fs * 0.36, OBJ[i], 'moex-wl', L.fs, 'end');
      }
      g.d = text(gx, (L.dy0 + L.dy1) / 2 + L.fsB * 0.36 - (L.c ? 0 : 5), SV.dec, 'moex-gl', L.fsB, 'end');
      if (!L.c) g.d += text(gx, L.dy1 + 7, SV.decSub, 'moex-gs', L.fsS, 'end');
      if (!L.c) g.l += text(0, laneY(0) + L.lh / 2 + 3.4, SV.sys[1], 'moex-sys', 9.5);
      for (i = 0; i < NK; i++) {
        y = laneY(i) + L.lh / 2;
        var nx = gx - tw(TRK[i][0], L.fsB, true) - (L.c ? 10 : 12);
        g.l += '<g class="moex-ll"><circle class="halo" cx="' + r1(nx) + '" cy="' + r1(y) + '" r="' + (L.c ? 6 : 8) + '" fill="' + TRK[i][1] + '"/>' +
          '<circle class="dot" cx="' + r1(nx) + '" cy="' + r1(y) + '" r="' + (L.c ? 3.4 : 4.4) + '" fill="' + TRK[i][1] + '"/>' +
          text(gx, y + L.fsB * 0.36, TRK[i][0], 'moex-ln', L.fsB, 'end') + '</g>';
      }
      var lanes = '';
      for (i = 0; i < NK; i++) {
        var lr = ' x="' + L.x0 + '" y="' + laneY(i) + '" width="' + r1(L.tw) + '" height="' + L.lh + '" rx="' + L.lh / 2 + '"';
        lanes += '<rect class="moex-lt"' + lr + '/><rect class="moex-lti"' + lr + ' fill="' + TRK[i][1] + '"/>';
      }
      g.a = '<path class="moex-ax" d="M' + L.x0 + ' ' + L.ay + 'H' + L.x1 + '"/>' + text(gx, L.ay + (L.c ? 15 : 17), L.c ? SV.axisC : SV.axis, 'moex-gs', L.fsS, 'end');
      var fixed = ['r', 'w', 'd', 'l', 'a'].map(function (z) { return '<g class="moz moz-' + z + '"><g class="moex-gut">' + g[z] + '</g></g>'; }).join('');
      /* the drawings on the time axis: one, or (following layouts) the whole episode and the magnified one that follows */
      var defs = '', body = '', A = layerMarkup(0, L.ko);
      defs += A.defs;
      body += '<g class="moex-ly" data-ly="0">' + A.body + '</g>';
      if (L.follow) {
        /* the fades at both ends of the magnified layer: on the left from the row start (x0 - 2) to x0 + 16, so what
           slides out stays inside the lanes and never reaches the row names; while less than 18 px have slid out the left
           fade sits further left by the rest (followLabels moves stops f0 / f1), so the start of the episode is not faded */
        var B = layerMarkup(1, L.kf), m0 = L.x0 - 22, m1 = L.x1 + 6, mw = m1 - m0;
        defs += B.defs + '<linearGradient id="moex-fade" gradientUnits="userSpaceOnUse" x1="' + m0 + '" x2="' + m1 + '" y1="0" y2="0">' +
          '<stop offset="0" stop-color="#000"/><stop class="moex-f0" offset="' + r4(2 / mw) + '" stop-color="#000"/>' +
          '<stop class="moex-f1" offset="' + r4(20 / mw) + '" stop-color="#fff"/>' +
          '<stop offset="' + r4(1 - 16 / mw) + '" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
          '<mask id="moex-vp" maskUnits="userSpaceOnUse" x="' + m0 + '" y="-10" width="' + mw + '" height="' + (L.H + 20) + '">' +
          '<rect x="' + m0 + '" y="-10" width="' + mw + '" height="' + (L.H + 20) + '" fill="url(#moex-fade)"/></mask>';
        body += '<g class="moex-ly" data-ly="1" mask="url(#moex-vp)" opacity="0"><g class="moex-mv">' + B.body + '</g></g>';
      }
      return '<defs>' + defs + '</defs><g class="moex-lanes">' + lanes + '</g>' + body + fixed;
    }

    function cardMarkup() {
      var capsH = S.steps.map(function (s, i) {
        return '<li class="mo-ex-cap" data-i="' + i + '"><p class="mo-ex-ttl"><span class="mo-ex-n">' + (i + 1) + '</span>' + esc(s[1]) + '</p><p class="mo-ex-txt">' + esc(s[2]) + '</p></li>';
      }).join('');
      var chipsH = S.steps.map(function (s, i) {
        return '<button type="button" class="mo-ex-chip" data-i="' + i + '"><span>' + (i + 1) + '</span>' + esc(s[0]) + '</button>';
      }).join('');
      /* the legend: who was in control (a bar, then the thin line under the cells), and MATCHA's values (three cells on
         the shared lightness scale, set by buildSvg) */
      var lg = S.legend, hc = TRK[1][1];
      var legend =
        '<span><svg viewBox="0 0 18 12"><rect x="1" y="2.5" width="9" height="7" rx="3.5" fill="' + hc + '"/><rect x="8" y="7.5" width="9" height="2" rx="1" fill="' + hc + '"/></svg>' + esc(lg[0]) + '</span>' +
        '<span><svg viewBox="0 0 18 12">' + [2, 7.5, 13].map(function (x) { return '<rect class="mo-ex-lgc" x="' + x + '" y="2" width="3" height="8" fill="' + hc + '" fill-opacity="0"/>'; }).join('') + '</svg>' + esc(lg[1]) + '</span>';
      var ck = S.clock;
      /* one grid, placed by motion.css: wide screens put the caption and the step buttons beside the rollout tile (the
         read-outs above it); narrow ones stack tile, read-outs, caption, diagram, legend, buttons */
      return '<div class="mo-ex-card' + (media ? ' has-tile' : '') + '">' +
        '<div class="mo-ex-top"><p class="mo-ex-kicker"><span class="mo-ex-eyebrow">' + esc(S.eyebrow) + '</span></p></div>' +
        '<p class="mo-ex-clock" aria-hidden="true"><span>' + ck[0] + ' <b data-c="e">0.0</b> s</span><span>' + ck[1] + ' <b data-c="d">1</b></span></p>' +
        (media ? '<div class="mo-ex-tile" aria-hidden="true"></div>' : '') +
        '<ol class="mo-ex-caps">' + capsH + '</ol>' +
        '<div class="mo-ex-chips" role="group" aria-label="' + esc(S.chipsLabel) + '">' + chipsH +
        '<button type="button" class="mo-ex-play" aria-label="' + esc(S.pause) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/><path class="i-replay" d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg></button></div>' +
        '<div class="mo-ex-stage"><svg class="mo-ex-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(S.svgLabel + ' ' + SUMMARY) + '"></svg></div>' +
        '<div class="mo-ex-bottom"><div class="mo-ex-legend" aria-hidden="true">' + legend + '</div></div>' +
        '<div class="mo-ex-prog" aria-hidden="true"><i></i></div>' +
        '</div>';
    }

    function buildSvg() {
      var W = Math.round(stage.clientWidth || 1000);
      if (W < 280) W = 280;
      L = layout(W);
      sa(svg, 'viewBox', '0 0 ' + W + ' ' + L.H);
      svg.innerHTML = svgMarkup();
      LY = $$('.moex-ly', svg).map(function (g, li) {
        var k = li ? L.kf : L.ko, Q = { g: g, k: k, mv: $('.moex-mv', g), X: function (t) { return L.x0 + t * k; } };
        ['lens', 'pick', 'pko', 'play', 'hop'].forEach(function (n) { Q[n] = $('.moex-' + n, g); });
        Q.cbr = $('#moex-cb' + li + ' rect', svg); Q.crr = $('#moex-cr' + li + ' rect', svg);
        Q.clr = $('#moex-cl' + li + ' rect', svg); Q.cwr = $('#moex-cw' + li + ' rect', svg);
        Q.cells = $$('.moex-cell', g); Q.seg = $$('.moex-seg', g); Q.wb = $$('.moex-wb', g);
        Q.cw = JST * k; Q.gap = Q.cw > 3.2 ? 0.8 : Q.cw > 2.2 ? 0.5 : 0;
        if (li) {
          /* the magnified layer slides under the fixed row names: its segment names stay inside the visible part of their
             segment and its time numbers fade out before they reach the row start (followLabels) */
          Q.sl = $$('.moex-sl', g).map(function (el, si) {
            var sg = SEG[si], nm = SEGN[sg[2]], xa = Q.X(sg[0]) + 1;
            return { el: el, xa: xa, xz: xa + Math.max(1, Q.X(sg[1]) - Q.X(sg[0]) - 2), nm: nm,
                     w: [tw(nm[0], L.fs, true), tw(nm[1], L.fs, true)], n: -2 };
          });
          Q.f0 = $('.moex-f0', svg); Q.f1 = $('.moex-f1', svg);
          Q.at = $$('.moex-at', g).map(function (el) {
            var x = parseFloat(el.getAttribute('x')) || 0;
            return { el: el, le: x - tw(el.textContent, L.fsS) / 2 };
          });
        }
        return Q;
      });
      N.wl = $$('.moex-wl', svg); N.ll = $$('.moex-ll', svg); N.lt = $$('.moex-lti', svg); N.guts = $$('.moex-gut', svg);
      /* the cells' shades over the lane colour as drawn (theme.css may restyle .moex-lt), and the legend's three cells */
      var lane = $('.moex-lt', svg), lc = null;
      try { lc = lane ? rgbOf(w.getComputedStyle(lane).fill) : null; } catch (err) {}
      shades(lc || [242, 242, 245]);
      $$('.mo-ex-lgc', mount).forEach(function (r, i) { sa(r, 'fill-opacity', String(OPA[1][0][[10, 40, 63][i]])); });
      st.di = -1; st.k = -1; st.seg = -1; st.snap = true; st.lt = null; st.pk = null; st.off = null; st.dirty = true;
      st.lite = matches('(pointer: coarse), (max-width: 759px)'); /* touch / narrow: redraw every second frame */
      built = true;
    }

    function setDecision(di) {
      var D = DEC[di];
      LY.forEach(function (Q) {
        /* each cell in its row's colour at the opacity of its level on the shared lightness scale (over its lane, tinted
           in the row of the tracker that runs) */
        for (var i = 0; i < Q.cells.length; i++) {
          var kk = Math.floor(i / NJ), lv = D.lv[i];
          sa(Q.cells[i], 'fill-opacity', lv < 0 ? '0' : String(OPA[kk][kk === D.k ? 1 : 0][lv]));
        }
        sa(Q.pick, 'x', String(r1(-D.j * Q.cw - Q.cw / 2 + Q.gap / 2)));
        sa(Q.pick, 'y', String(r1(laneY(D.k) + L.cy - 1.5)));
        sa(Q.pick, 'fill', TRK[D.k][1]); sa(Q.pick, 'stroke', TRK[D.k][1]);
        sa(Q.pko, 'x', String(r1(-D.j * Q.cw - Q.cw / 2 + Q.gap / 2 - 3)));
        sa(Q.pko, 'y', String(r1(laneY(D.k) + L.cy - 3)));
        sa(Q.pko, 'stroke', TRK[D.k][1]);
      });
    }

    /* the magnified layer at offset off: a segment name stays centred in the visible part of its segment (the short name,
       or none, where that part is too narrow), clear of the fades at both ends; a time number fades out over the 8 px
       before its left edge reaches the row start, so no part of it slides under "Elapsed" */
    function followLabels(Q, off) {
      var sh = 18 - Math.min(off, 18), mw = L.x1 - L.x0 + 28, vL = L.x0 + off + 18 - sh, vR = L.x1 + off - 10;
      sa(Q.f0, 'offset', String(r4((20 - sh) / mw))); sa(Q.f1, 'offset', String(r4((38 - sh) / mw)));
      Q.sl.forEach(function (o) {
        var a = Math.max(o.xa, vL), z = Math.min(o.xz, vR), room = z - a;
        var n = o.w[0] + 10 <= room ? 0 : o.w[1] + 8 <= room ? 1 : -1;
        if (n !== o.n) {
          o.n = n;
          if (n >= 0 && o.el.textContent !== o.nm[n]) o.el.textContent = o.nm[n];
          sa(o.el, 'opacity', n < 0 ? '0' : '1');
        }
        if (n >= 0) sa(o.el, 'x', String(r1((a + z) / 2)));
      });
      Q.at.forEach(function (o) { sa(o.el, 'opacity', String(r1(clamp((o.le - off - L.x0 - 2 + sh) / 8, 0, 1) * 100) / 100)); });
    }

    function draw(dt) {
      var s = stateAt(st.pS), e = s.e, busy = false;
      var di = Math.min(LAST_DI, Math.floor(e / DT + 1e-6)), D = DEC[di];
      var b = easeOut(st.build);
      var on1 = String(r1(clamp((st.build - 0.45) / 0.45, 0, 1) * 100) / 100), lo = on1;
      var a = st.snap ? 1 : 1 - Math.exp(-dt / 70);
      var go = String(r1(clamp(st.build * 1.6, 0, 1) * 100) / 100);
      N.guts.forEach(function (g) { sa(g, 'opacity', go); });
      /* the value cells glide to the latest decision; they stay when the episode has ended (last beat, static card): the
         card rests on the last decision, the bars and the thin line under the cells still show the whole schedule */
      st.lt = st.lt === null ? D.t : lerp(st.lt, D.t, a);
      if (Math.abs(st.lt - D.t) < 0.002) st.lt = D.t; else busy = true;
      if (L.follow) {
        /* the whole episode at the first and the last beat (and in the static card), else the magnified axis that
           keeps the playhead at about two thirds of the width; the two cross through a short fade */
        var zt = mode === 'static' || s.beat === 0 || s.beat === BEATS.length - 1 ? 0 : 1;
        if (st.snap) st.z = zt;
        else if (st.z !== zt) { st.z = zt > st.z ? Math.min(zt, st.z + dt / 700) : Math.max(zt, st.z - dt / 700); busy = true; }
        var sst = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
        sa(LY[0].g, 'opacity', String(r1((1 - sst(0, 0.62, st.z)) * 100) / 100));
        sa(LY[1].g, 'opacity', String(r1(sst(0.38, 1, st.z) * 100) / 100));
        var off = clamp(e - 0.66 * L.S, 0, TMAX - L.S) * L.kf;
        st.off = st.off === null || st.z <= 0.38 ? off : lerp(st.off, off, 1 - Math.exp(-dt / 160));
        if (Math.abs(st.off - off) < 0.2) st.off = off; else busy = true;
        sa(LY[1].mv, 'transform', 'translate(' + r1(-st.off) + ' 0)');
        followLabels(LY[1], st.off);
      }
      LY.forEach(function (Q, li) {
        var X = Q.X, vl = li ? st.off || 0 : 0; /* vl: the follow layer's offset (its visible left, in its own units) */
        /* build: weights and reference draw in from the left, the rest fades in */
        sa(Q.cbr, 'width', String(b >= 1 ? r1(X(TMAX) + 40) : r1(vl + L.x0 + (L.tw + 20) * b)));
        sa(Q.crr, 'width', String(r1(X(e) + 0.9)));
        var xl = X(st.lt), cl = Math.max(xl - (NJ - 0.5) * Q.cw, X(-JST / 2)); /* cl: the oldest cell's left edge */
        sa(Q.lens, 'transform', 'translate(' + r1(xl) + ' 0)'); sa(Q.lens, 'opacity', lo);
        /* who was in control: the bars stop 1.5 px before the oldest cell, from there the thin line under the cells runs on
           to the playhead (while the cells fade in, the bars still run to the playhead) */
        var be = X(e) + 0.9, bw = be + (Math.min(be, cl - 1.5) - be) * (parseFloat(lo) || 0);
        sa(Q.clr, 'width', String(r1(Math.max(0, bw))));
        sa(Q.cwr, 'x', String(r1(bw))); sa(Q.cwr, 'width', String(r1(Math.max(0, be - bw))));
        sa(Q.play, 'transform', 'translate(' + r1(X(e)) + ' 0)'); sa(Q.play, 'opacity', on1);
        sa(Q.hop, 'transform', 'translate(' + r1(X(D.t)) + ' 0)'); sa(Q.hop, 'opacity', on1);
      });
      if (di !== st.di) { st.di = di; setDecision(di); }
      if (D.k !== st.k) {
        st.k = D.k;
        N.ll.forEach(function (g, k) { g.classList.toggle('is-on', k === D.k); });
        N.lt.forEach(function (g, k) { g.classList.toggle('is-on', k === D.k); });
      }
      var sg = segAt(e);
      if (sg !== st.seg) {
        st.seg = sg;
        LY.forEach(function (Q) {
          Q.seg.forEach(function (g, i) { g.classList.toggle('is-on', i === sg); });
          Q.wb.forEach(function (g, i) { g.classList.toggle('is-on', i === sg); });
        });
        N.wl.forEach(function (g, i) { g.classList.toggle('is-on', i === SEG[sg][3]); });
      }
      sa(svg, 'data-step', mode === 'static' ? 'all' : String(s.step));
      if (s.step !== st.step) {
        st.step = s.step;
        caps.forEach(function (li, i) { li.classList.toggle('is-on', i === s.step); });
        chips.forEach(function (bt, i) {
          bt.classList.toggle('is-on', i === s.step);
          if (i === s.step) bt.setAttribute('aria-current', 'step'); else bt.removeAttribute('aria-current');
        });
      }
      var ck = e.toFixed(1) + '|' + (di + 1);
      if (ck !== st.clock) {
        st.clock = ck;
        clockEls.e.textContent = e.toFixed(1); clockEls.d.textContent = String(di + 1);
      }
      var pg = 'scaleX(' + (Math.round((mode === 'static' ? 1 : st.tau / TOTAL) * 1000) / 1000) + ')';
      if (pg !== st.pg) { st.pg = pg; prog.style.transform = pg; }
      st.snap = false;
      return busy;
    }

    function setBtn() {
      if (!btn) return;
      mount.classList.toggle('is-paused', st.paused && !st.ended);
      mount.classList.toggle('is-ended', st.ended);
      btn.setAttribute('aria-label', st.ended ? S.replay : st.paused ? S.play : S.pause);
    }
    function setPlaying(p) {
      if (p === st.playing) return;
      st.playing = p;
      mount.classList.toggle('is-playing', p); /* the small looping pulses run only while it plays */
    }

    /* the rollout follows the card's clock (tau, not the eased drawing time): in a run beat it plays at the beat's rate
       (elapsed per card second), nudged by up to 20 % to stay in step and re-seeked if it is more than 0.3 s off (only once
       it has data to play, so a loading video is not seeked again and again); in a hold, paused, in a hidden tab, or when
       play() was refused it stands on the frame of the card's elapsed time (refused while the card runs: a still at most
       0.5 s behind). While its tile is off screen it is paused and not seeked; back on screen it re-seeks and plays.
       (checked against a stubbed video element: drift, holds, pause, step jumps, replay, off screen, stalls, refused play) */
    function vidOk() { return !!VS.v && !VS.failed && mode !== 'static'; }
    function vidWarm() {
      if (!vidOk() || VS.warm) return;
      VS.warm = true;
      try { if (VS.v.readyState === 0) { VS.v.preload = 'auto'; VS.v.load(); } } catch (err) {}
    }
    /* play(); a refusal (NotAllowedError: autoplay policy, iOS Low Power Mode) marks it blocked, not failed: the card goes
       on with stills, and the next tap or click on the card retries inside that gesture (gesture: the retry; until it
       settles nothing pauses the video, which would abort it) */
    function vidStart(gesture) {
      var was = VS.blocked;
      if (gesture) VS.unlock = true;
      var fin = function (ok, err) {
        if (gesture) VS.unlock = false;
        if (ok) VS.blocked = false;
        else if (!err || err.name !== 'AbortError') VS.blocked = true; /* AbortError: cut short by a pause or a seek */
        if (gesture || VS.blocked !== was) { st.dirty = true; request(); }
      };
      try {
        var pr = VS.v.play();
        if (pr && typeof pr.then === 'function') pr.then(function () { fin(true); }, function (err) { fin(false, err); });
        else fin(true);
      } catch (err) { fin(false, err); }
    }
    function vidSync() {
      if (!vidOk() || VS.unlock) return;
      var v = VS.v, s = stateAt(st.tau), bt = BEATS[s.beat], t = Math.min(s.e + 0.002, END - 0.02);
      var run = st.playing && bt[0] === 'run' && st.build >= 0.6 && !d.hidden && t < END - 0.03;
      try {
        if (!VS.tile) { if (!v.paused) v.pause(); return; }
        if (run && !VS.blocked) {
          var drift = v.currentTime - t, rate0 = (bt[2] - bt[1]) / bt[4], rate = rate0;
          if (v.readyState >= 3) {
            if (Math.abs(drift) > 0.3 && !v.seeking) { v.currentTime = t; drift = 0; }
            rate = rate0 * (Math.abs(drift) < 0.04 ? 1 : clamp(1 - 2 * drift, 0.8, 1.2));
          }
          if (Math.abs(v.playbackRate - rate) > 0.02) v.playbackRate = rate;
          if (v.paused && !v.ended) vidStart(false);
        } else {
          if (!v.paused) v.pause();
          if (!v.seeking && Math.abs(v.currentTime - t) > (run ? 0.5 : 0.005)) v.currentTime = t;
        }
      } catch (err) {}
    }
    /* while a run beat should play the video and it is still loading (or seeking), the card waits for it, at most
       1.5 s per stall; then the card goes on alone and the video catches up by seeking. No wait for a video that is
       refused or off screen */
    function vidWait(dt) {
      if (!vidOk() || VS.blocked || !VS.tile) return false;
      var v = VS.v;
      if (v.readyState >= 3 && !v.seeking) { VS.wait = 0; return false; }
      if (BEATS[stateAt(st.tau).beat][0] !== 'run' || VS.wait >= 1500) return false;
      VS.wait += dt;
      return true;
    }
    function vidPause() { if (VS.v) { try { if (!VS.v.paused) VS.v.pause(); } catch (err) {} } }

    function tick(ts, dt) {
      if (!built || mode === 'static' || !st.seen) return false;
      var busy = false;
      var playing = st.vis && !st.paused && !st.ended && !d.hidden;
      if (playing && st.build >= 0.6) {
        if (!vidWait(dt)) st.tau += dt / 1000;
        if (st.tau >= TOTAL) { st.tau = TOTAL; st.ended = true; playing = false; setBtn(); }
        busy = playing;
      }
      setPlaying(playing);
      vidSync();
      if (st.build < 1) { st.build = Math.min(1, st.build + dt / 1100); busy = true; }
      var diff = st.tau - st.pS;
      if (Math.abs(diff) > 0.003) { st.pS += diff * (1 - Math.exp(-dt / 60)); busy = true; }
      else if (st.pS !== st.tau) { st.pS = st.tau; busy = true; }
      /* idle: nothing to draw, the loop may stop (tail: the smoothing of the last draw has not settled yet) */
      if (!busy && !st.dirty && !st.tail && !st.owed) return false;
      st.acc += dt;
      if (st.lite && !st.dirty && !st.owed) { st.owed = true; return true; } /* skip this frame, draw the next */
      dt = st.acc; st.acc = 0; st.dirty = false; st.owed = false;
      st.tail = draw(dt);
      return busy || st.tail;
    }

    function teardownObs() {
      ios.forEach(function (o) { o.disconnect(); });
      ios = [];
      if (ro) { ro.disconnect(); ro = null; }
    }
    function setup(static_) {
      teardownObs();
      mode = static_ ? 'static' : 'auto';
      mount.classList.remove('mo-ex-auto', 'mo-ex-static');
      mount.classList.add('mo-ex', 'mo-ex-' + mode);
      vidPause();
      mount.innerHTML = cardMarkup();
      var slot = $('.mo-ex-tile', mount), tile = static_ ? (endTile() || media) : media;
      if (slot && tile) slot.appendChild(tile);
      stage = $('.mo-ex-stage', mount); svg = $('svg', stage);
      caps = $$('.mo-ex-cap', mount); chips = $$('.mo-ex-chip', mount); btn = $('.mo-ex-play', mount);
      prog = $('.mo-ex-prog i', mount);
      clockEls = { e: $('[data-c="e"]', mount), d: $('[data-c="d"]', mount) };
      st.pg = ''; st.step = -1; st.clock = ''; st.playing = false;
      buildSvg();
      chips.forEach(function (bt, i) {
        bt.addEventListener('click', function () {
          if (mode === 'static') return;
          st.tau = stepStart(i) + 0.05; st.ended = false; st.seen = true; st.build = Math.max(st.build, 0.99); st.dirty = true;
          setBtn(); vidSync(); request();
        });
      });
      btn.addEventListener('click', function () {
        if (st.ended) { st.tau = 0; st.pS = 0; st.ended = false; st.paused = false; st.build = 0; st.snap = true; }
        else st.paused = !st.paused;
        st.dirty = true; setBtn(); vidSync(); request();
      });
      /* a tap or click anywhere on the card (the step buttons and play / pause included, after their own handlers) is a
         gesture: if play() was refused, retry it inside the gesture */
      $('.mo-ex-card', mount).addEventListener('click', function () { if (vidOk() && VS.blocked && !VS.unlock) vidStart(true); });
      if (mode === 'static') {
        st.tau = st.pS = TOTAL; st.build = 1; st.seen = true; st.snap = true;
        draw(16);
      } else {
        var seenIO = new IntersectionObserver(function (es) {
          es.forEach(function (en) {
            /* judged by the visible height, against the card's height and the screen's (with its tile the card can be taller
               than a phone's screen in landscape): seen once 45 % of the card or 60 % of the screen shows, and it plays
               while 30 % of the card or 40 % of the screen shows */
            var h = en.boundingClientRect.height || 1, vh = (en.rootBounds && en.rootBounds.height) || w.innerHeight || h;
            var sh = en.isIntersecting ? en.intersectionRect.height : 0;
            if (sh > 0) vidWarm();
            if (sh > 0 && sh >= Math.min(0.45 * h, 0.6 * vh)) st.seen = true;
            st.vis = sh > 0 && sh >= Math.min(0.3 * h, 0.4 * vh);
          });
          st.dirty = true; request();
        }, { threshold: [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
        seenIO.observe($('.mo-ex-card', mount));
        ios.push(seenIO);
        /* the video plays only while its tile is on screen (the card's own clock keeps its rule above) */
        VS.tile = false;
        if (slot && VS.v) {
          var tileIO = new IntersectionObserver(function (es) {
            es.forEach(function (en) { VS.tile = en.isIntersecting && en.intersectionRect.height > 0; });
            st.dirty = true; request();
          }, { threshold: [0, 0.02] });
          tileIO.observe(slot);
          ios.push(tileIO);
        }
        st.snap = true;
        draw(16);
        vidSync();
      }
      if ('ResizeObserver' in w) {
        var lastW = stage.clientWidth;
        ro = new w.ResizeObserver(function () {
          var nw = stage.clientWidth;
          if (Math.abs(nw - lastW) >= 1) { lastW = nw; buildSvg(); draw(16); }
        });
        ro.observe(stage);
      }
      setBtn();
    }
    on(d, 'visibilitychange', function () { if (d.hidden) vidPause(); else { st.dirty = true; request(); } });
    on(w, 'pagehide', vidPause);
    on(w, 'pageshow', function () { st.dirty = true; request(); });
    setup(!has('mo'));
    return {
      tick: tick,
      setStatic: function () { setup(true); },
      destroy: function () { teardownObs(); vidPause(); cleanMount(mount); }
    };
  }

  /* ================================================================ measure, modes, teardown */
  function measure() {
    V.vh = w.innerHeight; V.vw = w.innerWidth;
    measureHero();
    V.docH = html.scrollHeight;
    targets.forEach(function (t) { t._top = docTop(t); });
    bands.forEach(function (b) { b.top = docTop(b.el); });
    shades.forEach(function (o) { o.nextTop = docTop(o.next); o.reach = o.nextTop <= V.docH - V.vh + 1; o.last = -1; });
    measureNav();
    placeFlow();
    if (navState.active > -2) placeIndicator();
    if (hero) hero.last = -1;
    lastP = -1;
    request();
  }
  var measureQueued = 0;
  function queueMeasure() { if (measureQueued) return; measureQueued = w.requestAnimationFrame(function () { measureQueued = 0; measure(); }); }

  function syncModes() {
    if (!has('mo')) return;
    html.classList.toggle('mo-fx', matches(MQ_FX));
    var pin = matches(MQ_PIN) && hero && !!hero.veil;
    if (!pin && has('mo-pin')) { html.classList.remove('mo-pin'); resetHero(); }
    else if (pin && !has('mo-pin')) html.classList.add('mo-pin');
  }
  var explainer = null;
  function stopMotion() { /* reduced motion switched on while reading: show everything, stop moving things */
    KINDS.forEach(function (k) { $$(k[1]).forEach(function (e) { if ($('.mo-w', e)) unsplit(e); revealNow(e); }); });
    resetHero();
    shades.forEach(function (o) { o.shade.style.opacity = '0'; });
    ['mo', 'mo-fx', 'mo-pin', 'mo-intro'].forEach(function (c) { html.classList.remove(c); });
    if (io) io.disconnect();
    if (explainer) explainer.setStatic();
    measure();
  }

  var listeners = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function teardown() {
    timers.forEach(clearTimeout);
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    if (io) io.disconnect();
    if (explainer) { try { explainer.destroy(); } catch (e) {} }
    var mnt = $('[data-mo-explainer]');
    if (mnt) cleanMount(mnt);
    $$('.mo-w').forEach(function (o) { if (o.parentNode) { var p = o.parentNode; p.replaceChild(d.createTextNode(o.textContent), o); p.normalize(); } });
    undo.forEach(function (f) { try { f(); } catch (e) {} });
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    $$('.mo-go, .mo-in, .mo-done, .mo-quick, .mo-now-shown').forEach(function (e) { e.classList.remove('mo-go', 'mo-in', 'mo-done', 'mo-quick', 'mo-now-shown'); e.style.removeProperty('--mo-d'); });
    $$('[data-mo-tabindex]').forEach(function (e) { e.removeAttribute('tabindex'); e.removeAttribute('data-mo-tabindex'); });
    if (hero) resetHero();
    ['mo-js', 'mo', 'mo-fx', 'mo-pin', 'mo-intro', 'mo-nav-on', 'mo-ready'].forEach(function (c) { html.classList.remove(c); });
    html.style.removeProperty('--mo-run');
    html.style.removeProperty('--mo-stage-top');
  }

  function cleanMount(m) { /* back to the empty hook element of index.html */
    m.innerHTML = '';
    Array.prototype.slice.call(m.classList).forEach(function (c) {
      if (c !== 'mo-explainer' && (/^mo-ex/.test(c) || /^is-/.test(c))) m.classList.remove(c);
    });
  }

  /* ================================================================ init */
  function init() {
    var S = strings(weightsName());
    buildNav();
    setupProgress();
    setupHero();
    if (has('mo')) setupShades();
    setupFlow(S);
    var mount = $('[data-mo-explainer]');
    if (mount) {
      try { explainer = Explainer(mount, S); tasks.push(explainer.tick); }
      catch (err) { /* the explainer alone fails: leave its mount empty, keep the rest */
        cleanMount(mount); explainer = null;
        if (w.console) console.warn('motion.js explainer:', err);
      }
    }
    var h0 = null;
    try { h0 = location.hash.length > 1 ? d.getElementById(decodeURIComponent(location.hash.slice(1))) : null; } catch (err) {}
    if (has('mo')) {
      setupReveals();
      setupJumps();
      if (h0) { jump.target = h0; jump.until = now() + 2500; } /* opened at a #hash: that section reveals quickly */
    } else if (flow) flow.wrap.classList.add('mo-in'); /* reduced motion: the flow line is drawn as it is */
    measure();
    if (h0 && has('mo')) landOnHash(h0);
    on(w, 'scroll', request, { passive: true });
    on(w, 'resize', function () { syncModes(); queueMeasure(); }, { passive: true });
    if ('ResizeObserver' in w) { var ro = new ResizeObserver(queueMeasure); ro.observe(d.body); undo.push(function () { ro.disconnect(); }); }
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(queueMeasure);
    on(w, 'load', queueMeasure);
    var mr = mm(MQ_REDUCE);
    if (mr && mr.addEventListener) mr.addEventListener('change', function (e) { if (e.matches && has('mo')) stopMotion(); });
    frame();
  }
  function start() {
    try {
      init();
      w.__moReady = true;
      html.classList.add('mo-ready');
    } catch (err) {
      try { teardown(); } catch (e2) {}
      if (w.console && console.error) console.error('motion.js:', err);
    }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})();
