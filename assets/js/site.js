/* Project page behaviour (no libraries, works from file://).
   - clips: play while >= 35% visible, pause when out of view, click to pause / resume;
     a clip marked data-controls keeps the browser's own controls (seek bar) instead of click-to-pause;
     if the browser refuses to autoplay (e.g. a phone in low-power mode), the play badge shows
     and a click starts the clip
   - one synchronized group (01): its clips start together from 0; a clip that has ended is
     dimmed and holds its last frame; when all have ended, all restart together; a click pauses or
     resumes all, judged by whether they are actually playing
   - reduced motion: nothing autoplays; posters with a play badge
   - paper metadata: the author block, link buttons, and BibTeX entry come from the JSON block
     #paper-meta in the head of index.html (the only place to edit them)
   - rail nav, reading progress, back to top, BibTeX copy (execCommand fallback for file://)
*/
(function () {
  'use strict';

  var d = document, w = window, html = d.documentElement;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var supportsIO = 'IntersectionObserver' in w;
  var reduce = !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* play(); onBlocked runs when the browser refuses to play, not when a pause() merely interrupted it */
  function safePlay(v, onBlocked) {
    var p;
    try { p = v.play(); } catch (e) { if (onBlocked) onBlocked(); return; }
    if (p && typeof p.catch === 'function') {
      p.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (onBlocked) onBlocked();
      });
    }
  }
  function markPaused(fig, paused) {
    fig.classList.toggle('is-paused', paused);
    var b = $('.clip-toggle', fig);
    if (b) b.setAttribute('aria-pressed', paused ? 'true' : 'false');
  }

  /* ------------------------------------------------------- single clips */
  function setupClips() {
    var figOf = function (v) { return v.closest('.clip'); };
    var showBlocked = function (v) { return function () { markPaused(figOf(v), true); }; };

    var playIO = supportsIO ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (e.intersectionRatio >= 0.35) {
          if (v.paused && !v.dataset.userPaused) safePlay(v, showBlocked(v));
        } else if (!v.paused) {
          if (v.controls) v.dataset.ioPause = '1'; /* not a user pause (clip with native controls) */
          v.pause();
        }
      });
    }, { threshold: [0, 0.35, 0.7] }) : null;

    $$('.clip').forEach(function (fig) {
      if (fig.closest('[data-sync]')) return; /* handled by setupSync */
      var v = $('video', fig);
      if (!v) return;
      if (fig.hasAttribute('data-controls')) { /* native controls: seek bar, play / pause, full screen */
        v.controls = true;
        v.addEventListener('pause', function () {
          if (v.dataset.ioPause) delete v.dataset.ioPause; else v.dataset.userPaused = '1';
        });
        v.addEventListener('play', function () { delete v.dataset.userPaused; markPaused(fig, false); });
        if (reduce) { v.removeAttribute('autoplay'); v.autoplay = false; v.dataset.userPaused = '1'; }
        if (playIO) playIO.observe(v);
        else if (!reduce) safePlay(v, function () {});
        return;
      }
      v.removeAttribute('controls');
      v.addEventListener('playing', function () { markPaused(fig, false); });
      if (reduce) {
        v.removeAttribute('autoplay');
        v.autoplay = false;
        v.pause();
        v.dataset.userPaused = '1';
        markPaused(fig, true);
      }
      fig.addEventListener('click', function () {
        if (v.paused) {
          delete v.dataset.userPaused;
          markPaused(fig, false);
          safePlay(v, showBlocked(v)); /* inside the click, so a blocked clip can start */
        } else {
          v.dataset.userPaused = '1';
          markPaused(fig, true);
          v.pause();
        }
      });
      if (playIO) playIO.observe(v);
      else if (!reduce) safePlay(v, showBlocked(v));
    });
  }

  /* -------------------------------------------------- synchronized group */
  function setupSync() {
    $$('[data-sync]').forEach(function (group) {
      var figs = $$('.clip', group).filter(function (f) { return !!$('video', f); });
      var vids = figs.map(function (f) { return $('video', f); });
      if (!vids.length) return;
      var userPaused = reduce, started = false, visible = false, token = 0;

      vids.forEach(function (v) { v.loop = false; v.removeAttribute('loop'); v.removeAttribute('controls'); });
      function markAll(paused) { figs.forEach(function (f) { markPaused(f, paused); }); }
      markAll(userPaused);

      function blocked() { markAll(true); }
      function playAll() { vids.forEach(function (v) { if (!v.ended) safePlay(v, blocked); }); }
      function pauseAll() { vids.forEach(function (v) { if (!v.paused) v.pause(); }); }
      function anyPlaying() { return vids.some(function (v) { return !v.paused && !v.ended; }); }
      function allEnded() { return vids.every(function (v) { return v.ended; }); }
      function rewindAll() {
        token += 1; /* cancels a start that is still waiting in whenReady */
        vids.forEach(function (v) { try { v.currentTime = 0; } catch (e) {} });
        figs.forEach(function (f) { f.classList.remove('is-ended'); });
      }
      function whenReady(cb) { /* start together once every clip can play (or after 1.5 s) */
        var my = ++token, done = false;
        var finish = function () { if (done || my !== token) return; done = true; cb(); };
        var pending = vids.filter(function (v) { return v.readyState < 3; });
        if (!pending.length) { finish(); return; }
        var left = pending.length;
        pending.forEach(function (v) {
          v.preload = 'auto';
          v.addEventListener('canplay', function onReady() {
            v.removeEventListener('canplay', onReady);
            left -= 1;
            if (left <= 0) finish();
          });
        });
        setTimeout(finish, 1500);
      }
      function restart() {
        pauseAll();
        rewindAll();
        whenReady(function () { if (visible && !userPaused) playAll(); });
      }
      function begin() {
        if (!started) { started = true; restart(); } else { playAll(); }
      }

      vids.forEach(function (v, i) {
        v.addEventListener('ended', function () {
          figs[i].classList.add('is-ended');
          if (allEnded()) restart();
        });
        v.addEventListener('playing', function () { if (!userPaused) markAll(false); });
      });

      figs.forEach(function (fig) {
        fig.addEventListener('click', function () {
          if (anyPlaying()) {
            userPaused = true;
            markAll(true);
            pauseAll();
          } else {
            userPaused = false;
            markAll(false);
            if (!started || allEnded()) { started = true; rewindAll(); }
            playAll(); /* inside the click, so clips whose autoplay was blocked can start */
          }
        });
      });

      if (supportsIO) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (e) {
            var now = e.intersectionRatio >= 0.35;
            if (now === visible) return; /* act on enter / leave only */
            visible = now;
            if (visible) { if (!userPaused) begin(); }
            else pauseAll();
          });
        }, { threshold: [0, 0.35, 0.7] }).observe(group);
      } else if (!reduce) {
        visible = true;
        begin();
      }
    });
  }

  /* ------------------------------------------ progress, rail, back to top */
  function setupChrome() {
    var bar = $('#read-progress'), toTop = $('#to-top'), rail = $('#rail');
    var links = rail ? $$('a', rail) : [];
    var sections = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
    var darkIds = { 'real-robot': 1, 'bibtex': 1 };
    var ticking = false;

    function update() {
      ticking = false;
      var y = w.pageYOffset || html.scrollTop;
      var max = html.scrollHeight - w.innerHeight;
      if (bar) bar.style.width = (max > 0 ? Math.min(100, (y / max) * 100) : 0) + '%';
      if (toTop) toTop.classList.toggle('visible', y > 900);

      var first = sections[0];
      var pastStage = first ? first.getBoundingClientRect().top < w.innerHeight * 0.6 : y > 600;
      if (rail) rail.classList.toggle('visible', pastStage);

      var line = w.innerHeight * 0.45, current = -1;
      sections.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) current = i; });
      if (y + w.innerHeight >= html.scrollHeight - 2) current = sections.length - 1;
      links.forEach(function (a, i) {
        var on = i === current;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      if (rail) rail.classList.toggle('on-dark', current >= 0 && sections[current] && !!darkIds[sections[current].id]);
    }
    w.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; w.requestAnimationFrame(update); }
    }, { passive: true });
    w.addEventListener('resize', update);
    if (toTop) toTop.addEventListener('click', function () { w.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
    update();
  }

  /* ------------------------------------------------------ paper metadata */
  /* "anonymous": true keeps the author block hidden; an author's http(s) "url" links the name (new tab), "newRow"
     starts a new line of names; "authorNote" ({mark, text}, or plain text) is a line below the affiliations;
     a link button appears only when its href is set;
     a non-empty "bibtex" replaces the entry written in the page (which stays as the no-script fallback). */
  var ICONS = {
    paper: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 14h6"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/></svg>'
  };
  function setupMeta() {
    var el = d.getElementById('paper-meta');
    if (!el) return;
    var meta;
    try { meta = JSON.parse(el.textContent); } catch (e) { return; }
    if (!meta || typeof meta !== 'object') return;

    var box = $('#authors');
    if (box && !meta.anonymous && meta.authors && meta.authors.length) {
      var names = $('.author-list', box), affs = $('.affil-list', box), row = null;
      meta.authors.forEach(function (a) {
        if (!a || !a.name) return;
        if (!row || a.newRow) {
          row = d.createElement('span');
          row.className = 'author-row';
          names.appendChild(row);
        }
        var s = d.createElement('span');
        s.className = 'author';
        if (typeof a.url === 'string' && /^https?:\/\//i.test(a.url)) {
          var link = d.createElement('a');
          link.href = a.url;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = a.name;
          s.appendChild(link);
        } else {
          s.textContent = a.name;
        }
        var sup = (a.affiliations || []).join(',') + (a.mark || '');
        if (sup) { var x = d.createElement('sup'); x.textContent = sup; s.appendChild(x); }
        row.appendChild(s);
      });
      (meta.affiliations || []).forEach(function (name, i) {
        var s = d.createElement('span');
        var x = d.createElement('sup');
        x.textContent = String(i + 1);
        s.appendChild(x);
        s.appendChild(d.createTextNode(name));
        affs.appendChild(s);
      });
      var note = meta.authorNote, noteText = note && typeof note === 'object' ? note.text : note;
      if (typeof noteText === 'string' && noteText) {
        var n = d.createElement('p');
        n.className = 'author-note';
        if (note.mark) { var m = d.createElement('sup'); m.textContent = note.mark; n.appendChild(m); }
        n.appendChild(d.createTextNode(noteText));
        box.appendChild(n);
      }
      box.hidden = false;
    }

    var actions = $('#actions');
    var bibBtn = actions ? $('a[href="#bibtex"]', actions) : null;
    (meta.links || []).forEach(function (l) {
      if (!actions || !l || !l.href) return;
      var a = d.createElement('a');
      a.className = 'btn btn-ghost';
      a.href = l.href;
      if (/^https?:/i.test(l.href)) { a.target = '_blank'; a.rel = 'noopener'; }
      a.innerHTML = ICONS[l.icon] || ICONS.paper;
      a.appendChild(d.createTextNode(l.label || 'Link'));
      actions.insertBefore(a, bibBtn);
    });

    var code = $('#bibtex-code');
    if (code && typeof meta.bibtex === 'string' && meta.bibtex) code.textContent = meta.bibtex;
  }

  /* --------------------------------------------------------------- bibtex */
  function setupBibtex() {
    var btn = $('#copy-bib'), code = $('#bibtex-code');
    if (!btn || !code) return;
    var label = $('.copy-label', btn), timer;
    var done = function (ok) {
      btn.classList.toggle('copied', ok);
      label.textContent = ok ? 'Copied' : 'Copy failed';
      clearTimeout(timer);
      timer = setTimeout(function () { btn.classList.remove('copied'); label.textContent = 'Copy'; }, 2000);
    };
    var fallback = function (text) {
      try {
        var ta = d.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        d.body.appendChild(ta); ta.select();
        var ok = d.execCommand('copy');
        d.body.removeChild(ta);
        done(ok);
      } catch (e) { done(false); }
    };
    btn.addEventListener('click', function () {
      var text = code.textContent;
      if (navigator.clipboard && w.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(text); });
      } else {
        fallback(text);
      }
    });
  }

  /* ------------------------------------------------ horizontal carousels */
  function setupCarousels() {
    $$('.car-block').forEach(function (block) {
      var car = $('[data-carousel]', block);
      if (!car) return;
      var prev = $('.car-btn.prev', block), next = $('.car-btn.next', block);
      var step = function () {
        var it = $('.car-item', car);
        var gap = parseFloat(w.getComputedStyle($('.car-track', car)).columnGap) || 0;
        return it ? it.getBoundingClientRect().width + gap : car.clientWidth * 0.8;
      };
      var update = function () {
        var max = car.scrollWidth - car.clientWidth - 2;
        if (prev) prev.disabled = car.scrollLeft <= 2;
        if (next) next.disabled = car.scrollLeft >= max;
      };
      var go = function (dir) { car.scrollBy({ left: dir * step(), behavior: reduce ? 'auto' : 'smooth' }); };
      if (prev) prev.addEventListener('click', function () { go(-1); });
      if (next) next.addEventListener('click', function () { go(1); });
      car.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      });
      car.addEventListener('scroll', function () { w.requestAnimationFrame(update); }, { passive: true });
      w.addEventListener('resize', update);
      update();
    });
  }

  function init() {
    try { setupMeta(); } catch (e) {} /* a broken metadata block must not stop the videos */
    setupClips();
    setupSync();
    setupCarousels();
    setupChrome();
    setupBibtex();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
