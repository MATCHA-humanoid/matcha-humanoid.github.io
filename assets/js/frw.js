/* Fig. 4 of the paper (recovery after a backward push), section 05 (vanilla JS, no libraries, no network requests;
   works from file://). It never touches anything outside its block ([data-frw]); the only global is window.__frwReady.

   index.html already holds the complete final state (see assets/css/frw.css). This file adds:
   - a read-out on the plot (every mode): hover, tap or drag on the plot or the bars, or focus it and use the arrow
     keys: a crosshair at elapsed time t with both runs' executed frame p_t, the tracker in control and the gap,
     read from the episode's per-step series below (50 Hz)
   - the story, once, when the figure comes into view (not with reduced motion; there the button plays it): the plot
     sets up, a playhead runs along elapsed time, the push lands at 16.78 s, at 17.60 s MATCHA's executed frame goes
     2.0 s earlier (a dimension bracket measures it, "2.0 s earlier" then glides to its place between the lines) and,
     as the drop ends, SceneBot's chip, the 0.53 m gap and both 17.60 s snapshots land together; the snapshots light
     up as the playhead reaches 17.60 s, 19.20 s, the fall (20.86 s) and the end (23.94 s), the gaps under them follow
     the series until their moment; then the figure rests in the markup's final state (inline styles and .frw-anim
     removed). Replay and pause / play buttons. The time pill on the x axis takes the place of the tick it covers.
   - the six snapshot loops (media/fig/rw-*.mp4; each 3.00 s, first frame = poster = the paper's still, the wrap
     fade at the same instant in all six): they play in phase, as one group; a tile joins once the story has
     reached it, at the group's next wrap (where every loop shows its paper moment), so nothing jumps. They play
     only while on screen and the reader has not paused. With reduced motion, posters only, until the play button
     is pressed. A loop that cannot play keeps its poster.
   Animated: opacity and transform only (the line reveals are transforms of the lines' boxes). One
   requestAnimationFrame loop, only while playing and on screen; positions are measured on resize only. */
(function () {
  'use strict';

  var d = document, w = window;
  var root = d.querySelector('[data-frw]');
  if (!root || !root.classList || !w.requestAnimationFrame || !d.querySelector) return;

  /* ---------------------------------------------------------------- the episode (tsz523/art/fig4 sources/resim, env 8; see NOTES.md) */
  var D = {"k0":810,"runs":{"m":{"end":1197,"p":[810,811,812,813,814,815,816,817,818,819,820,821,822,823,824,825,826,827,828,829,830,831,832,833,834,835,836,837,838,839,840,841,842,843,844,845,846,847,848,849,850,851,852,853,854,855,856,857,858,859,860,861,862,863,864,865,866,867,868,869,870,871,872,873,874,875,876,877,878,879,780,781,782,783,784,785,786,787,788,789,790,791,792,793,794,795,796,797,798,799,800,801,802,803,804,805,806,807,808,809,810,811,812,813,814,815,816,817,818,819,820,821,822,823,824,825,826,827,828,829,830,831,832,833,834,835,836,837,838,839,840,841,842,843,844,845,846,847,848,849,850,851,852,853,854,855,856,857,858,859,860,861,862,863,864,865,866,867,868,869,870,871,872,873,874,875,876,877,878,879,880,881,882,883,884,885,886,887,888,889,890,891,892,893,894,895,896,897,898,899,900,901,902,903,904,905,906,907,908,909,910,911,912,913,914,915,916,917,918,919,920,921,922,923,924,925,926,927,928,929,930,931,932,933,934,935,936,937,938,939,940,941,942,943,944,945,946,947,948,949,950,951,952,953,954,955,956,957,958,959,960,961,962,963,964,965,966,967,968,969,970,971,972,973,974,975,976,977,978,979,980,981,982,983,984,985,986,987,988,989,990,991,992,993,994,995,996,997,998,999,1000,1001,1002,1003,1004,1005,1006,1007,1008,1009,1010,1011,1012,1013,1014,1015,1016,1017,1018,1019,1020,1021,1022,1023,1024,1025,1026,1027,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1038,1039,1040,1041,1042,1043,1044,1045,1046,1047,1048,1049,1050,1051,1052,1053,1054,1055,1056,1057,1058,1059,1060,1061,1062,1063,1064,1065,1066,1067,1068,1069,1070,1071,1072,1073,1074,1075,1076,1077,1078,1079,1080,1081,1082,1083,1084,1085,1086,1087,1088,1089,1090,1091,1092,1093,1094,1095,1096,1097],"arm":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4],"d_mm":[15,14,14,14,14,13,12,11,9,7,4,4,9,16,24,29,30,30,30,30,31,32,33,33,33,34,34,34,34,49,86,126,165,203,237,270,305,347,387,421,452,481,509,534,559,586,613,640,667,694,713,729,749,772,795,819,844,868,892,915,937,962,983,1002,1018,1034,1053,1073,1092,1111,532,522,513,503,488,469,445,421,398,378,359,340,322,306,291,274,258,240,219,200,182,165,151,139,129,122,118,117,116,116,117,119,124,131,141,153,164,178,191,202,214,228,240,252,263,274,285,297,309,320,329,335,343,352,359,365,369,372,375,377,378,379,379,378,375,370,365,359,351,342,330,315,298,277,254,231,207,186,170,161,153,146,138,131,125,118,112,108,105,104,103,102,99,96,92,90,90,92,96,101,106,113,120,128,128,122,117,109,107,104,100,97,93,90,87,85,82,80,77,74,71,68,65,61,56,50,45,41,39,37,37,37,38,40,40,41,42,42,42,41,38,37,36,36,37,38,40,40,40,40,38,36,35,36,39,42,46,49,52,54,54,56,60,66,72,79,85,90,96,100,104,109,115,124,134,141,146,149,148,145,142,140,139,138,135,131,126,119,113,107,101,96,91,87,82,78,72,66,59,52,46,40,35,30,26,21,17,13,11,10,9,9,10,11,13,14,15,16,17,18,19,20,21,22,25,28,32,36,40,45,51,56,61,65,68,71,72,71,68,65,62,58,56,55,56,57,59,61,63,66,69,73,78,83,87,92,97,102,108,113,118,121,122,124,127,129,131,132,132,133,133,134,135,136,136,135,133,131,127,124,121,117,112,106,99,93,88,84,79,75,71,68,65,61,56,51,46,41,36,31,26,22,18,14,8,4,3,5,8,10,13,15,17,19,20,21,22,22]},"n":{"end":1043,"p":[810,811,812,813,814,815,816,817,818,819,820,821,822,823,824,825,826,827,828,829,830,831,832,833,834,835,836,837,838,839,840,841,842,843,844,845,846,847,848,849,850,851,852,853,854,855,856,857,858,859,860,861,862,863,864,865,866,867,868,869,870,871,872,873,874,875,876,877,878,879,880,881,882,883,884,885,886,887,888,889,890,891,892,893,894,895,896,897,898,899,900,901,902,903,904,905,906,907,908,909,910,911,912,913,914,915,916,917,918,919,920,921,922,923,924,925,926,927,928,929,930,931,932,933,934,935,936,937,938,939,940,941,942,943,944,945,946,947,948,949,950,951,952,953,954,955,956,957,958,959,960,961,962,963,964,965,966,967,968,969,970,971,972,973,974,975,976,977,978,979,980,981,982,983,984,985,986,987,988,989,990,991,992,993,994,995,996,997,998,999,1000,1001,1002,1003,1004,1005,1006,1007,1008,1009,1010,1011,1012,1013,1014,1015,1016,1017,1018,1019,1020,1021,1022,1023,1024,1025,1026,1027,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1038,1039,1040,1041,1042,1043],"arm":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],"d_mm":[15,15,15,15,14,14,13,11,10,7,5,5,10,16,25,29,31,31,31,31,32,33,34,34,34,35,34,35,34,48,85,125,166,203,237,271,306,348,386,420,451,478,508,535,560,588,614,642,670,701,719,730,750,773,796,822,851,883,914,942,970,1007,1047,1085,1119,1151,1185,1212,1236,1259,1280,1301,1323,1345,1366,1387,1409,1433,1449,1462,1472,1483,1492,1501,1508,1516,1522,1529,1535,1541,1548,1555,1563,1571,1579,1588,1595,1603,1611,1619,1627,1635,1644,1652,1653,1654,1656,1657,1659,1660,1662,1663,1664,1666,1667,1669,1670,1671,1671,1672,1673,1675,1677,1680,1683,1685,1687,1687,1685,1683,1681,1680,1680,1680,1681,1684,1687,1690,1693,1696,1698,1701,1704,1707,1710,1712,1714,1714,1712,1709,1705,1701,1699,1699,1699,1701,1703,1705,1707,1709,1711,1713,1715,1717,1720,1722,1725,1729,1733,1737,1741,1744,1747,1749,1750,1751,1751,1750,1749,1748,1746,1745,1744,1744,1745,1745,1746,1747,1749,1751,1757,1762,1766,1768,1768,1766,1762,1759,1755,1750,1745,1738,1729,1718,1706,1694,1680,1661,1636,1614,1589,1563,1538,1517,1501,1487,1473,1456,1438,1418,1398,1377,1356,1337,1317,1298,1279,1260,1241,1224,1207,1191,1175,1159]}}};

  var T0 = 16.2, T1 = 24.3, P0 = 15.3, P1 = 22.3;          /* the paper's axis ranges (s) */
  var NAME = { 0: 'SONIC', 4: 'HERO-S', 2: 'GAC', 3: 'SceneBot' };
  var COLV = { 0: 'var(--sonic)', 4: 'var(--hero-s)', 2: 'var(--gac)', 3: 'var(--scenebot)' };
  var NB = ' ';                                       /* narrow no-break space before units, as on the page */
  var TXT = {
    play: 'Play the figure', pause: 'Pause the figure', replay: 'Replay the figure from the start',
    slider: 'Plot read-out: elapsed time',
    falls: 'falls at 20.86' + NB + 's', completes: 'completes 23.94' + NB + 's'
  };

  /* ---------------------------------------------------------------- timeline: animation ms -> elapsed time tau (holds at the moments) */
  var KF = [[0, 16.2], [1000, 16.2], [1650, 16.78], [2050, 16.78], [3050, 17.6], [5150, 17.6],
            [6450, 19.2], [7050, 19.2], [8250, 20.86], [9050, 20.86], [10850, 23.94], [11700, 23.94]];
  var A_PUSH = 1650, A_RW = 3050, A_HOLD = 5150, A_192 = 6450, A_FALL = 8250, A_END = 10850, A_DONE = 11700;
  var DROP0 = A_RW + 250, DROP1 = A_RW + 1050;              /* the rewind: the executed frame slides back 2.0 s */
  var EA_T = 18.64, EA_P = 17.64, EA_GLIDE = 18.9;          /* "2.0 s earlier": its place in the paper; reached at tau = EA_GLIDE */
  var DORMANT = 0.2;                                         /* a snapshot before the playhead reaches it */
  var TXT_MS = 80;

  function bez(x1, y1, x2, y2) { /* CSS cubic-bezier as a function of x in [0, 1] */
    function cx(t) { return 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t; }
    function cy(t) { return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 22; i++) { t = (lo + hi) / 2; if (cx(t) < x) lo = t; else hi = t; }
      return cy(t);
    };
  }
  var IN = bez(0.16, 1, 0.3, 1), TRAVEL = bez(0.65, 0, 0.35, 1);
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function tauAt(a) {
    if (a <= KF[0][0]) return KF[0][1];
    for (var i = 1; i < KF.length; i++) {
      if (a <= KF[i][0]) {
        var k0 = KF[i - 1], k1 = KF[i];
        if (k1[1] === k0[1]) return k0[1];
        return k0[1] + (k1[1] - k0[1]) * TRAVEL((a - k0[0]) / (k1[0] - k0[0]));
      }
    }
    return KF[KF.length - 1][1];
  }
  function aAt(tau) { /* first animation time at which the playhead reaches tau */
    for (var i = 1; i < KF.length; i++) {
      var k0 = KF[i - 1], k1 = KF[i];
      if (k1[1] > k0[1] && tau <= k1[1]) {
        if (tau <= k0[1]) return k0[0];
        var lo = 0, hi = 1, f = (tau - k0[1]) / (k1[1] - k0[1]);
        for (var j = 0; j < 24; j++) { var m = (lo + hi) / 2; if (TRAVEL(m) < f) lo = m; else hi = m; }
        return k0[0] + hi * (k1[0] - k0[0]);
      }
    }
    return A_END;
  }
  function prog(a, t0, dur) { return clamp((a - t0) / dur, 0, 1); }

  /* ---------------------------------------------------------------- series */
  var RM = D.runs.m, RN = D.runs.n, K0 = D.k0;
  function stepOf(t) { return Math.round(t * 50); }
  function at(run, k) { var i = clamp(k, K0, run.end) - K0; return { p: run.p[i] / 50, arm: run.arm[i], mm: run.d_mm[i] }; }
  function gapTxt(mm) { return (Math.round(mm / 10) / 100).toFixed(2); }
  function sTxt(t) { return t.toFixed(2) + NB + 's'; }

  /* ---------------------------------------------------------------- elements */
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var created = [], listeners = [], styled = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); listeners.push([t, type, fn, opt]); }
  function el(tag, cls, parent) { var e = d.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); created.push(e); return e; }

  var plot, pa, ov, hit, tip, btn, btnR, playEl, pill, hdM, hdN, rip, guide, dim, cxl, cxp, cdM, cdN, clips = {}, tiles = {}, A = [];
  var eBand, ePush, eXm, eEnd, eEa, ticks = [], mks = [];
  var M = { W: 1, H: 1, oy: 0, OH: 1, PW: 56, EW: 80, EA: 0 };
  var SH = { hide: 0, px: 0 };                                /* the story's time pill: how much it hides the ticks, its centre */
  var cache = typeof WeakMap === 'function' ? new WeakMap() : null;

  /* set opacity / transform only when they change */
  function put(e, op, tr) {
    if (!e) return;
    var c = cache.get(e);
    if (!c) { c = {}; cache.set(e, c); }
    if (!c.a) { c.a = 1; styled.push(e); if (e.classList) e.classList.add('frw-a'); }
    var o = op >= 0.999 ? '1' : String(Math.round(op * 1000) / 1000);
    if (c.o !== o) { e.style.opacity = o; c.o = o; }
    var t = tr || '';
    if (c.t !== t) { e.style.transform = t; c.t = t; }
  }
  function setText(e, s) { var c = cache.get(e) || {}; if (c.s !== s) { e.textContent = s; c.s = s; cache.set(e, c); } }
  /* reveal a line up to x (px from the plot's left edge), or down to y (px from its top): the box moves back by the
     hidden part, the drawing forward by as much, so the drawing stays put and only its box's edge travels (transforms only) */
  function revealX(c, x) {
    var s = Math.max(0, M.W + 4 - x);
    put(c.box, 1, s ? 'translate3d(' + (-s).toFixed(1) + 'px,0,0)' : '');
    put(c.art, 1, s ? 'translate3d(' + s.toFixed(1) + 'px,0,0)' : '');
  }
  function revealY(c, y) {
    var s = Math.max(0, M.H + 8 - y);
    put(c.box, 1, s ? 'translate3d(0,' + (-s).toFixed(1) + 'px,0)' : '');
    put(c.art, 1, s ? 'translate3d(0,' + s.toFixed(1) + 'px,0)' : '');
  }

  function build() {
    plot = $('.frw-plot'); pa = $('.frw-pa');
    if (!plot || !pa || !D) throw new Error('rewind figure incomplete');
    $$('.frw-rv').forEach(function (b) { clips[b.getAttribute('data-rv')] = { box: b, art: $('svg', b) }; });
    if (Object.keys(clips).length !== 4) throw new Error('rewind figure: lines');
    $$('.frw-tile').forEach(function (t) {
      var ph = $('.frw-ph', t), media = ph && $('video, img', ph);
      if (!media) throw new Error('rewind figure: snapshot');
      tiles[t.getAttribute('data-k')] = { media: media, ph: ph, chip: $('.frw-chip', t), val: $('.frw-val', t), num: $('.frw-num', t) };
    });
    if (Object.keys(tiles).length !== 6) throw new Error('rewind figure: tiles');
    ov = el('div', 'frw-ov', plot);
    ov.setAttribute('aria-hidden', 'true');
    playEl = el('div', 'frw-play', ov); pill = el('span', 'frw-pill', playEl);
    pill.textContent = sTxt(T0);
    guide = el('div', 'frw-guide', ov); rip = el('div', 'frw-rip', ov); dim = el('div', 'frw-dim', ov);
    hdN = el('div', 'frw-hd frw-hd-n', ov); hdM = el('div', 'frw-hd', ov);
    cxl = el('div', 'frw-cx', ov); cxp = el('span', 'frw-pill frw-cxp', cxl); cdN = el('div', 'frw-cd frw-cd-n', ov); cdM = el('div', 'frw-cd', ov);
    cxp.textContent = sTxt(T0);
    /* the read-out card sits over the marker lane, above the plot, so the curves stay in view; the time is the
       crosshair's pill on the x axis */
    tip = el('div', 'frw-tip', ov);
    tip.innerHTML = '<p class="frw-tip-r"><b>MATCHA</b><span class="frw-tip-d"></span></p>' +
      '<p class="frw-tip-r"><b>no rewind</b><span class="frw-tip-d"></span></p>';
    $$('.frw-xt').forEach(function (e) { ticks.push({ e: e, t: parseFloat(getComputedStyle(e).getPropertyValue('--t')), x: 0 }); });
    if (ticks.length !== 8 || ticks.some(function (k) { return !(k.t > 0); })) throw new Error('rewind figure: ticks');
    eEa = $('.frw-r-ea');
    $$('.frw-mk').forEach(function (e) { mks.push({ e: e, parts: Array.prototype.slice.call(e.children), l: 0, r: 0 }); });
    hit = el('div', 'frw-hit', plot);
    hit.tabIndex = 0;
    hit.setAttribute('role', 'slider');
    hit.setAttribute('aria-label', TXT.slider);
    hit.setAttribute('aria-valuemin', String(T0));
    hit.setAttribute('aria-valuemax', String(T1));
    var slot = $('.frw-ctl');
    btnR = el('button', 'frw-btn frw-rp', slot);
    btnR.type = 'button';
    btnR.setAttribute('aria-label', TXT.replay);
    btnR.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';
    btn = el('button', 'frw-btn frw-pp', slot);
    btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-pause" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5v14l11-7z"/></svg>';
    root.classList.add('frw-js');
  }

  function measure() {
    var r = pa.getBoundingClientRect(), o = ov.getBoundingClientRect();
    M.W = Math.max(1, r.width); M.H = Math.max(1, r.height); M.oy = r.top - o.top; M.OH = o.height;
    M.PW = pill.offsetWidth || M.PW;
    if (guide) guide.style.height = Math.max(0, Y(16.78) - M.oy).toFixed(1) + 'px';
    if (dim) dim.style.height = Math.max(0, Y(15.6) - Y(17.6)).toFixed(1) + 'px';
    ticks.forEach(function (k) { k.x = X(k.t); k.hw = (k.e.offsetWidth || 14) / 2; });
    var pr = pa.getBoundingClientRect();
    mks.forEach(function (k) {   /* the marker's own box is 0 wide on phones: use its triangle and label */
      k.l = 1e9; k.r = -1e9;
      k.parts.forEach(function (e) { var q = e.getBoundingClientRect(); k.l = Math.min(k.l, q.left - pr.left); k.r = Math.max(k.r, q.right - pr.left); });
    });
    /* "2.0 s earlier": its width and the angle frw.css turns it to (the lines' slope on screen) */
    var lab = eEa.firstElementChild || eEa;
    M.EW = lab.offsetWidth || M.EW;
    var m = /matrix\(([^,]+),\s*([^,]+)/.exec(getComputedStyle(lab).transform || '');
    M.EA = m ? Math.atan2(parseFloat(m[2]), parseFloat(m[1])) * 180 / Math.PI : -19;
  }
  /* a tick numeral gives way to a time pill centred at px: it fades out as the pill comes within 4 px of its edge */
  function near(k, px) { return clamp((Math.abs(k.x - px) - (M.PW / 2 + k.hw + 4)) / 8, 0, 1); }
  function tickFade() {
    for (var i = 0; i < ticks.length; i++) {
      var o = 1, k = ticks[i];
      if (SH.hide > 0) o = Math.min(o, 1 - SH.hide * (1 - near(k, SH.px)));
      if (R.on) o = Math.min(o, near(k, R.px));
      put(k.e, o, '');
    }
  }
  /* a pill's centre: under its hairline, kept inside the plot so it never covers "elapsed" or leaves the board */
  function pillX(x) { var h = M.PW / 2; return M.W > 2 * h ? clamp(x, h, M.W - h) : M.W / 2; }
  function X(t) { return (t - T0) / (T1 - T0) * M.W; }
  function Y(p) { return M.oy + (P1 - p) / (P1 - P0) * M.H; }
  function tr(x, y, extra) { return 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)' + (extra || ''); }

  /* ---------------------------------------------------------------- the story: render(a) sets every animated part for animation time a */
  var gapWin = { m1: [A_PUSH + 200, 'm', 16.78, 17.6], n1: [A_PUSH + 200, 'n', 16.78, 17.6], m2: [A_RW + 1400, 'm', 17.6, 19.2], n2: [A_RW + 1400, 'n', 17.6, 19.2] };
  /* when each snapshot lights up: both 17.60 s tiles as the drop ends, with SceneBot's chip and the 0.53 m gap */
  var TILE_A = { m1: DROP1, n1: DROP1, m2: A_192, n2: A_192 + 120, n3: A_FALL + 100, m3: A_END };
  var RIPS = [[A_PUSH, 16.78, 16.78], [DROP1 - 60, 17.6, 15.6], [A_FALL, 20.86, 20.86]];
  var segs = [], bts = [];

  function collect() {
    eBand = $('.frw-band'); ePush = $('.frw-push'); eXm = $('.frw-xm'); eEnd = $('.frw-end');
    eBand.style.transformOrigin = '50% 100%';   /* the band is a range of reference frames (y): it grows up, not along time */
    function add(sel, t0, dur, dy, dx) { $$(sel).forEach(function (e, i) { A.push({ e: e, t0: t0 + i * 70, dur: dur, dy: dy || 0, dx: dx || 0 }); }); }
    add('.frw-li', 0, 600, 6);
    add('.frw-ch', 120, 650, 6);
    add('.frw-rh', 180, 650, 0, -4);
    add('.frw-ph', 160, 700, 0);
    add('.frw-yl', 260, 700, 0);
    add('.frw-yax', 200, 700, 0);
    add('.frw-xa', 300, 700, 0);
    add('.frw-xl', 300, 700, 0);
    add('.frw-bl', 360, 700, 0, -4);
    A.push({ e: $('.frw-l-st'), t0: 850, dur: 600, dy: 4 });
    A.push({ e: $('.frw-l-push'), t0: A_PUSH + 90, dur: 450, dy: -4 });
    A.push({ e: $('.frw-r-nr'), t0: aAt(18.35), dur: 600, dy: 3 });
    A.push({ e: $('.frw-bx'), t0: A_FALL + 160, dur: 500, dx: -6 });
    A.push({ e: $('.frw-l-m'), t0: A_END + 200, dur: 550, dy: 4 });
    var mkEls = $$('.frw-mk');
    [A_RW, A_192, A_FALL].forEach(function (t0, i) { A.push({ e: mkEls[i], t0: t0, dur: 500, dy: -5 }); });
    Object.keys(tiles).forEach(function (k) {
      var t = tiles[k], a0 = TILE_A[k];
      A.push({ e: t.chip, t0: k === 'm1' ? DROP1 : a0 + 260, dur: 500, dx: -6 });   /* m1: SceneBot's chip with the 0.53 m gap (step 880) */
      if (!gapWin[k]) A.push({ e: t.val, t0: a0 + 360, dur: 500, dx: -4 });
    });
    $$('.frw-seg').forEach(function (e) { var s = getComputedStyle(e); segs.push({ e: e, t0: parseFloat(s.getPropertyValue('--t0')), t1: parseFloat(s.getPropertyValue('--t1')) }); });
    $$('.frw-bt').forEach(function (e) {
      var s = getComputedStyle(e), t0 = parseFloat(s.getPropertyValue('--t0')), t1 = parseFloat(s.getPropertyValue('--t1'));
      bts.push({ e: e, a0: aAt(Math.min(t1, (t0 + t1) / 2 + 0.35)) });
    });
    segs.forEach(function (s) { if (!(s.t1 > s.t0)) throw new Error('rewind figure: bar'); });
  }

  function render(a) {
    var tau = tauAt(a), i, p, k;
    var tauT = tauAt(Math.floor(a / TXT_MS) * TXT_MS);   /* read-outs (time pill, gaps) change at most every TXT_MS: fewer text layouts */
    for (i = 0; i < A.length; i++) {
      var o = A[i]; p = IN(prog(a, o.t0, o.dur));
      put(o.e, p, p >= 1 ? '' : 'translate3d(' + ((1 - p) * o.dx).toFixed(2) + 'px,' + ((1 - p) * o.dy).toFixed(2) + 'px,0)');
    }
    /* band grows up from its lower edge (17.76 s) with the y axis */
    p = IN(prog(a, 380, 900)); put(eBand, Math.min(1, p * 1.6), p >= 1 ? '' : 'scaleY(' + p.toFixed(4) + ')');
    /* lines: revealed up to the playhead; MATCHA's drop at 17.60 s during the hold */
    var r = TRAVEL(prog(a, DROP0, DROP1 - DROP0));
    var xn = Math.min(tau, 20.86), xa = Math.min(tau, 17.58);
    revealX(clips.n, X(xn));
    revealX(clips.a, X(xa));
    revealY(clips.d, r >= 1 ? M.H + 8 : (P1 - 17.6 + 2 * r) / (P1 - P0) * M.H);
    revealX(clips.b, r >= 1 && tau > 17.6 ? X(tau) : -8);
    /* bars */
    for (i = 0; i < segs.length; i++) {
      var s = segs[i], f = clamp((tau - s.t0) / (s.t1 - s.t0), 0, 1);
      put(s.e, f > 0 ? 1 : 0, f >= 1 ? '' : 'scaleX(' + f.toFixed(4) + ')');
    }
    for (i = 0; i < bts.length; i++) put(bts[i].e, IN(prog(a, bts[i].a0, 450)), '');
    /* push tick */
    p = IN(prog(a, A_PUSH, 320)); put(ePush, p > 0 ? 1 : 0, p >= 1 ? '' : 'scaleY(' + p.toFixed(3) + ')');
    /* fall mark and end dot */
    p = IN(prog(a, A_FALL, 520)); put(eXm, p, p >= 1 ? '' : 'scale(' + (0.4 + 0.6 * p).toFixed(3) + ')');
    p = IN(prog(a, A_END, 560)); put(eEnd, p, p >= 1 ? '' : 'scale(' + p.toFixed(3) + ')');
    /* snapshots: dormant (faint, a touch large) until the playhead reaches their moment, then they light up and settle */
    Object.keys(tiles).forEach(function (key) {
      var t = tiles[key], q = prog(a, TILE_A[key], 900);
      put(t.media, DORMANT + (1 - DORMANT) * IN(Math.min(1, q * 1.5)), q >= 1 ? '' : 'scale(' + (1.04 - 0.04 * IN(q)).toFixed(4) + ')');
    });
    /* gaps under the first two columns follow the series until their moment */
    Object.keys(gapWin).forEach(function (key) {
      var g = gapWin[key], t = tiles[key], run = g[1] === 'm' ? RM : RN, tt = clamp(tauT, g[2], g[3]);
      k = stepOf(tt);
      if (key === 'm1' && r < 1) k = Math.min(k, 879);       /* the gap drops with the rewind, not before it */
      put(t.val, IN(prog(a, g[0], 500)), '');
      setText(t.num, gapTxt(at(run, k).mm));
      var lock = key === 'm1' ? DROP1 : TILE_A[key];
      var q = prog(a, lock, 420);
      put(t.num, 1, q > 0 && q < 1 ? 'scale(' + (1 + 0.14 * Math.sin(Math.PI * q)).toFixed(3) + ')' : '');
    });
    /* the rewind measured: a dimension bracket beside the drop grows with it (17.60 -> 15.60 s); "2.0 s earlier" comes in
       beside it as the drop ends, level, and when the playhead moves on it glides and turns to its place between the
       lines (the paper's); the bracket goes before the lines reach it */
    var bo = r > 0 ? 1 - prog(a, A_HOLD - 200, 300) : 0;
    put(dim, bo, tr(X(17.6) + 8, Y(17.6), r < 1 ? ' scaleY(' + r.toFixed(4) + ')' : ''));
    var g = clamp((tau - 17.6) / (EA_GLIDE - 17.6), 0, 1), gs = g * g * (3 - 2 * g);
    var yP = function (pp) { return (P1 - pp) / (P1 - P0) * M.H; };
    var dx = (X(17.6) + 16 + M.EW / 2 - X(EA_T)) * (1 - gs), dy = (yP(16.6) - yP(EA_P)) * (1 - gs);
    put(eEa, IN(prog(a, DROP1 - 40, 450)), gs >= 1 ? '' : 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) rotate(' + (-M.EA * (1 - gs)).toFixed(2) + 'deg)');
    /* playhead, line heads, ripple, push guide; the time pill fades first at the end, then the ticks come back */
    var x = X(tau);
    p = prog(a, 800, 300) * (1 - prog(a, A_END + 450, 250));
    put(playEl, p, tr(x, 0));
    setText(pill, sTxt(tauT));
    SH.px = pillX(x); SH.hide = prog(a, 800, 300) * (1 - prog(a, A_END + 600, 250));
    put(pill, 1, 'translate3d(' + (SH.px - x - M.PW / 2).toFixed(1) + 'px,0,0)');
    tickFade();
    var mOn = prog(a, 900, 300) * (1 - prog(a, A_END, 300));
    var pm = tau < 17.6 ? tau : (r < 1 ? 17.6 - 2 * r : tau - 2);
    put(hdM, mOn, tr(x, Y(Math.min(pm, 21.94))));
    var nOn = prog(a, 900, 300) * (1 - prog(a, A_FALL, 260));
    put(hdN, nOn, tr(X(xn), Y(xn)));
    var ripO = 0, ripT = '';
    for (i = 0; i < RIPS.length; i++) {
      var q2 = prog(a, RIPS[i][0], 900);
      if (q2 > 0 && q2 < 1) { ripO = 0.55 * (1 - q2); ripT = tr(X(RIPS[i][1]), Y(RIPS[i][2]), ' scale(' + (0.25 + 1.1 * IN(q2)).toFixed(3) + ')'); }
    }
    put(rip, ripO, ripT || 'scale(0)');
    var gq = prog(a, A_PUSH, 1200);
    put(guide, gq > 0 && gq < 1 ? Math.sin(Math.PI * gq) * 0.8 : 0, tr(X(16.78), M.oy));
  }

  /* ---------------------------------------------------------------- player */
  var P = { state: 'idle', a: 0, raf: 0, last: 0, visible: false }, sio = null, ro = null;
  var REDUCE = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : null;

  /* ---------------------------------------------------------------- the snapshot loops
     Every file is 3.00 s (PERIOD), starts on its paper moment (= its poster) and dips through the empty scene at the
     same instant (1.42 s), so the six play as one group, in phase: the grid shows the paper figure at each wrap.
     A tile's loop goes live SETTLE ms after its still has started to light up (TILE_A); it is fetched (preload="none"
     until then) WARM ms before. The first ones to go live start together once each can play (or after GROUP_WAIT
     ms); a tile that goes live later joins at the leader's next wrap, from its first frame, so nothing jumps. They
     play while: on screen (any of the six), the page is visible, and either the story plays or the story has ended
     and the reader lets the loops play (LOOPS; off with reduced motion until play is pressed); they pause and resume
     together, so they stay in phase (a drift over 60 ms is corrected at the leader's wrap). */
  var V = [], vio = null, LOOPS = true, LQ = { jt: 0, wt: 0, waited: false, lastT: 0 };
  var SETTLE = 900, WARM = 1600, GROUP_WAIT = 1500, PERIOD = 3.0;
  function isVid(e) { return !!e && typeof e.play === 'function' && typeof e.pause === 'function' && 'paused' in e; }
  function setupLoops() {
    Object.keys(tiles).forEach(function (k) {
      var e = tiles[k].media, x = { k: k, v: isVid(e) ? e : null, vis: false, warm: false, failed: false, live: false, started: false,
                                    liveA: TILE_A[k] + SETTLE, warmA: TILE_A[k] - WARM };
      V.push(x);
      if (x.v) {
        x.v.muted = true; x.v.defaultMuted = true;
        on(x.v, 'error', function () { x.failed = true; setBtn(); });
        on(x.v, 'canplay', function () { if (LQ.wt) syncV(); });
        on(x.v, 'timeupdate', function () { onTime(x); });
      }
    });
  }
  function ok(x) { return !!x.v && !x.failed; }
  function warm(x) {
    if (x.warm || !x.v) return;
    x.warm = true;
    try { if (x.v.readyState === 0 && x.v.networkState !== 2) { x.v.preload = 'auto'; x.v.load(); } } catch (e) {}
  }
  function allFailed() {
    var n = 0, f = 0;
    for (var i = 0; i < V.length; i++) if (V[i].v) { n++; if (V[i].failed) f++; }
    return n > 0 && f === n;
  }
  function start(x) {
    try {
      var pr = x.v.play();
      if (pr && typeof pr.catch === 'function') pr.catch(function (err) { if (err && err.name === 'AbortError') return; x.failed = true; setBtn(); });
    } catch (e) { x.failed = true; }
  }
  function leader() { for (var i = 0; i < V.length; i++) { var x = V[i]; if (ok(x) && x.started && !x.v.paused) return x; } return null; }
  function clearLQ() { if (LQ.jt) { clearTimeout(LQ.jt); LQ.jt = 0; } if (LQ.wt) { clearTimeout(LQ.wt); LQ.wt = 0; } }
  function wantV() {
    var motion = P.state === 'playing' || (P.state === 'ended' && LOOPS);
    return motion && !d.hidden && V.some(function (x) { return x.vis; });
  }
  function joinFresh() {
    V.forEach(function (x) {
      if (!ok(x) || !x.live || x.started) return;
      x.started = true;
      try { if (x.v.currentTime) x.v.currentTime = 0; } catch (e) {}
      start(x);
    });
  }
  function syncV() {
    var xs = V.filter(ok);
    if (!xs.length) return;
    if (!wantV()) { xs.forEach(function (x) { if (!x.v.paused) x.v.pause(); }); clearLQ(); return; }
    /* those already started were paused together: they resume together, in phase */
    xs.forEach(function (x) { if (x.live && x.started && x.v.paused) start(x); });
    var fresh = xs.filter(function (x) { return x.live && !x.started; });
    if (!fresh.length) { clearLQ(); return; }
    fresh.forEach(warm);
    var L = leader();
    if (L) {
      if (LQ.wt) { clearTimeout(LQ.wt); LQ.wt = 0; }
      if (LQ.jt) return;
      /* join at the leader's next wrap, where every loop is on its paper moment (its first frame, its poster) */
      var left = (PERIOD - (L.v.currentTime % PERIOD)) * 1000 / (L.v.playbackRate || 1);
      LQ.jt = setTimeout(function () { LQ.jt = 0; if (wantV() && leader()) joinFresh(); else syncV(); }, Math.max(0, left - 20));
      return;
    }
    /* none plays yet: wait until each can play (or GROUP_WAIT), then start them together from their first frame */
    if (!LQ.waited && fresh.some(function (x) { return x.v.readyState < 3; })) {
      if (!LQ.wt) LQ.wt = setTimeout(function () { LQ.wt = 0; LQ.waited = true; syncV(); }, GROUP_WAIT);
      return;
    }
    clearLQ();
    joinFresh();
  }
  /* at the leader's wrap, pull any loop that drifted more than 60 ms back into phase */
  function onTime(x) {
    if (x !== leader()) return;
    var t = x.v.currentTime, wrapped = t + 0.5 < LQ.lastT;
    LQ.lastT = t;
    if (!wrapped) return;
    V.forEach(function (y) {
      if (y === x || !ok(y) || !y.started || y.v.paused) return;
      var dt = y.v.currentTime - t; dt -= PERIOD * Math.round(dt / PERIOD);
      if (Math.abs(dt) > 0.06) { try { y.v.currentTime = t; } catch (e) {} }
    });
  }
  function liveV(a) {
    var ch = false;
    V.forEach(function (x) {
      if (a >= x.warmA) warm(x);
      var lv = a >= x.liveA;
      if (lv !== x.live) { x.live = lv; ch = true; }
    });
    if (ch) syncV();
  }
  function allLive() { V.forEach(function (x) { x.live = true; }); }
  function resetV() { /* back to each loop's first frame (= the still), paused, not live */
    clearLQ(); LQ.waited = false; LQ.lastT = 0;
    V.forEach(function (x) {
      x.live = false; x.started = false;
      if (!x.v) return;
      try { x.v.pause(); } catch (e) {} try { if (x.v.currentTime) x.v.currentTime = 0; } catch (e) {}
    });
  }

  function moving() { return P.state === 'playing' || (P.state === 'ended' && LOOPS && !allFailed()); }
  function setBtn() {
    if (!btn) return;
    var m = moving();
    root.classList.toggle('is-playing', m);
    root.classList.toggle('is-paused', !m);
    btn.setAttribute('aria-label', m ? TXT.pause : TXT.play);
  }
  function frame(t) {
    P.raf = 0;
    if (P.state !== 'playing' || !P.visible) return;
    var dt = P.last ? Math.min(50, t - P.last) : 16;
    P.last = t;
    P.a += dt;
    try {
      if (P.a >= A_DONE) { finish(); return; }
      render(P.a);
      liveV(P.a);
    } catch (err) { teardown(); root.classList.add('frw-off'); return; }
    P.raf = w.requestAnimationFrame(frame);
  }
  function kick() { if (!P.raf && P.state === 'playing' && P.visible) { P.last = 0; P.raf = w.requestAnimationFrame(frame); } }
  function stop() { if (P.raf) { w.cancelAnimationFrame(P.raf); P.raf = 0; } }
  function startState() { root.classList.add('frw-anim'); measure(); render(0); P.a = 0; }
  function clearStyles() {
    styled.forEach(function (e) { e.style.opacity = ''; e.style.transform = ''; if (e.classList) e.classList.remove('frw-a'); });
    styled.length = 0; cache = new WeakMap();
    $$('.frw-num').forEach(function (n, i) { n.textContent = FINAL_NUM[i]; });
  }
  var FINAL_NUM = [];
  function finish() {
    stop(); clearStyles(); root.classList.remove('frw-anim'); P.state = 'ended'; P.a = A_DONE; SH.hide = 0;
    allLive();
    syncV(); setBtn();
    if (R.on) showAt(R.t);
  }
  function play() { P.state = 'playing'; setBtn(); kick(); syncV(); }
  function pause() { stop(); P.state = 'paused'; syncV(); setBtn(); }
  function replay() { stop(); resetV(); startState(); LOOPS = true; P.state = 'playing'; setBtn(); kick(); }
  function retry() { V.forEach(function (x) { x.failed = false; }); } /* a press may start what autoplay refused */
  function onBtn() {
    var was = moving();
    retry();
    if (P.state === 'playing') pause();
    else if (P.state === 'ended') { LOOPS = !was; syncV(); setBtn(); }
    else { if (!root.classList.contains('frw-anim')) startState(); LOOPS = true; play(); }
  }
  function onReplay() { retry(); replay(); }

  /* ---------------------------------------------------------------- read-out */
  var R = { on: false, t: 17.6, touch: false, px: 0, l: 0, r: 0 };
  function rowTxt(run, k, end, endTxt) {
    if (k > end) return { html: '<em>' + endTxt + '</em>', p: null };
    var s = at(run, k);
    return { html: '<span><i>p</i><sub>t</sub> ' + sTxt(s.p) + '</span><span><i style="--c: ' + COLV[s.arm] + '"></i>' + NAME[s.arm] + '</span><span>gap ' + gapTxt(s.mm) + NB + 'm</span>',
             p: s.p, text: 'executed frame ' + sTxt(s.p) + ', ' + NAME[s.arm] + ', gap ' + gapTxt(s.mm) + NB + 'm' };
  }
  function showAt(t) {
    t = clamp(t, T0, T1); R.t = t;
    var k = stepOf(t), m = rowTxt(RM, k, RM.end, TXT.completes), n = rowTxt(RN, k, RN.end, TXT.falls);
    var ds = $$('.frw-tip-d', tip);
    ds[0].innerHTML = m.html; ds[1].innerHTML = n.html;
    var x = X(t);
    cxl.style.height = M.OH + 'px';
    put(cxl, 1, tr(x, 0));
    setText(cxp, sTxt(t));
    R.px = pillX(x);
    put(cxp, 1, 'translate3d(' + (R.px - x - M.PW / 2).toFixed(1) + 'px,0,0)');
    put(cdM, m.p === null ? 0 : 1, tr(x, Y(m.p === null ? 21.94 : m.p)));
    put(cdN, n.p === null ? 0 : 1, tr(x, Y(n.p === null ? 20.86 : n.p)));
    /* the card: centred on the crosshair, inside the plot (gutter included), its lower edge just inside the plot's top
       margin above the band, so it covers the marker lane only, never the curves */
    var tw = tip.offsetWidth, th = tip.offsetHeight, gut = parseFloat(getComputedStyle(plot).getPropertyValue('--frw-gut')) || 0;
    var tx = clamp(x - tw / 2, -gut, Math.max(-gut, M.W - tw));
    put(tip, 1, tr(tx, M.oy + 3 - th));
    R.l = tx; R.r = tx + tw;
    hit.setAttribute('aria-valuenow', t.toFixed(2));
    hit.setAttribute('aria-valuetext', sTxt(t) + ' elapsed. MATCHA: ' + (m.p === null ? TXT.completes : m.text) + '. No rewind: ' + (n.p === null ? TXT.falls : n.text) + '.');
    R.on = true;
    tickFade(); mkFade();
  }
  /* a moment marker the card would cut through gives way to it while the read-out is on */
  function mkFade() {
    mks.forEach(function (k) {
      var o = R.on && k.r + 6 > R.l && k.l - 6 < R.r ? 0 : 1;
      k.parts.forEach(function (e) { put(e, o, ''); });
    });
  }
  function hideRead() { if (!R.on) return; R.on = false; [cxl, cdM, cdN, tip].forEach(function (e) { put(e, 0, ''); }); tickFade(); mkFade(); }
  function tAtClient(cx) { var r = pa.getBoundingClientRect(); return T0 + (cx - r.left) / r.width * (T1 - T0); }
  function bindRead() {
    on(hit, 'pointermove', function (e) { if (e.pointerType === 'mouse' || R.touch) { measure(); showAt(tAtClient(e.clientX)); } });
    on(hit, 'pointerleave', function (e) { if (e.pointerType === 'mouse') hideRead(); });
    on(hit, 'pointerdown', function (e) { if (e.pointerType !== 'mouse') { R.touch = true; measure(); showAt(tAtClient(e.clientX)); } });
    on(hit, 'pointerup', function () { R.touch = false; });
    on(hit, 'pointercancel', function (e) { R.touch = false; if (e.pointerType !== 'mouse') hideRead(); });
    on(d, 'pointerdown', function (e) { if (R.on && !hit.contains(e.target)) hideRead(); }, { passive: true });
    on(hit, 'focus', function () { var fv = true; try { fv = hit.matches(':focus-visible'); } catch (err) {} if (fv) { measure(); showAt(R.t); } });
    on(hit, 'blur', hideRead);
    on(hit, 'keydown', function (e) {
      var dt = { ArrowLeft: -0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1 }[e.key];
      if (e.key === 'Home') dt = T0 - R.t; else if (e.key === 'End') dt = T1 - R.t;
      if (e.key === 'Escape') { hideRead(); return; }
      if (dt === undefined) return;
      e.preventDefault(); measure(); showAt(Math.round((R.t + dt) * 50) / 50);
    });
  }

  /* ---------------------------------------------------------------- set-up */
  function teardown() {
    stop();
    try { if (vio) vio.disconnect(); } catch (e) {}
    P.state = 'dead';                                   /* nothing restarts the story after this */
    try { if (sio) sio.disconnect(); } catch (e) {}
    try { if (ro) ro.disconnect(); } catch (e) {}
    clearLQ();
    V.forEach(function (x) { try { if (x.v && !x.v.paused) x.v.pause(); } catch (e) {} });
    V.length = 0;
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    try { if (cache) clearStyles(); } catch (e) {}
    created.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    root.classList.remove('frw-js', 'frw-anim', 'is-playing', 'is-paused');
  }
  try {
    if (!cache || !D || !D.runs) throw new Error('rewind figure: no data');
    FINAL_NUM = $$('.frw-num').map(function (n) { return n.textContent; });
    build();
    collect();
    setupLoops();
    measure();
    bindRead();
    on(btn, 'click', onBtn);
    on(btnR, 'click', onReplay);
    on(d, 'visibilitychange', syncV);
    if ('IntersectionObserver' in w) {
      vio = new IntersectionObserver(function (es) {
        es.forEach(function (en) { V.forEach(function (x) { if (x.v === en.target) x.vis = en.isIntersecting; }); });
        syncV();
      }, { threshold: [0, 0.25] });
      V.forEach(function (x) { if (x.v) vio.observe(x.v); });
    } else V.forEach(function (x) { x.vis = true; });
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(function () { measure(); if (P.state !== 'ended' && root.classList.contains('frw-anim')) render(P.a); if (R.on) showAt(R.t); }); ro.observe(pa); }
    else on(w, 'resize', function () { measure(); if (R.on) showAt(R.t); });
    on(w, 'beforeprint', function () { if (P.state !== 'ended') finish(); });
    var reduce = REDUCE && REDUCE.matches;
    if (reduce || !('IntersectionObserver' in w)) {
      /* the final state with posters; the buttons play the loops or the story */
      P.state = 'ended'; P.visible = true; LOOPS = false;
      allLive();
      if (reduce) root.classList.add('frw-rm');
      setBtn();
    } else {
      /* plays once half of the plot (the story's clock) is on screen; runs only while the figure is on screen */
      var board = $('.frw-board');
      var io = sio = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (P.state === 'dead') return;
          if (en.target === board) { P.visible = en.isIntersecting; if (P.visible) kick(); else stop(); }
          else if (en.isIntersecting && en.intersectionRatio >= 0.5 && P.state === 'idle') { P.visible = true; play(); }
        });
      }, { threshold: [0, 0.5, 1] });
      io.observe(board);
      io.observe(plot);
      /* back / forward cache: stop while hidden; when the page is shown again, observe afresh (the callbacks then
         report what is on screen, so the story starts or resumes as if just scrolled to) */
      on(w, 'pagehide', function () { stop(); V.forEach(function (x) { try { if (x.v && !x.v.paused) x.v.pause(); } catch (e) {} }); clearLQ(); });
      on(w, 'pageshow', function (e) {
        if (!e.persisted || P.state === 'dead') return;
        measure();
        [board, plot].forEach(function (t) { io.unobserve(t); io.observe(t); });
        if (vio) V.forEach(function (x) { if (x.v) { vio.unobserve(x.v); vio.observe(x.v); } });
        P.last = 0; kick(); syncV();
      });
      startState();
      P.state = 'idle';
      setBtn();
    }
    w.__frwReady = true;
  } catch (err) {
    teardown();
    root.classList.add('frw-off');
  }
})();
