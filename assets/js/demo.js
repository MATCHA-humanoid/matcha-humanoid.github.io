/* "Interactive demo" (#compose, block [data-dmo]): the reader picks 1-3 activities in an order; the page plays back the recorded MuJoCo
   run of MATCHA on that chain as a 3D robot the reader can orbit. Precomputed playback only: robot root + 29 joints at 50 Hz, the carried
   box at 25 or 50 Hz, the reference (ghost, on request) at 25 Hz, the pen tip from pen-down to pen-up (the heart only, the header's
   pen f0..f1); format in demo/PLAN.md section 6, plus the header's "lane" (the reference lane's parts in elapsed time: up / down /
   box / heart / walk, x = an unnumbered part; demo/NOTES.md).
   - The markup is the fallback (poster still, chips disabled, the default chain's complete timeline, a one-line note). This script adds
     .dmo-js at once (the note's row stays, its text is hidden while loading) and enables the controls only once WebGL 2, three.js, the
     manifest, the robot and the default chain are all up. A lost WebGL context waits for its restore; a chain that does not load keeps
     the run shown; only a failure that cannot be recovered puts the markup back.
   - Chips: the picked activities stand first, left to right in their run order (1, 2, 3), then the others in their fixed order
     (CHIPS); every change of the picks moves them (a short slide, none with reduced motion), and the chip that has the focus keeps it.
   - Nothing heavy loads before the block is within 600 px of the viewport; frames are drawn only while the view is on screen, the tab is
     visible and something moves (playback, orbit damping, the camera follow or framing glide, a fade, one requested frame).
   - Camera: it follows the pelvis in x / z and the ground under it in height (not the pelvis, so squats do not move the view), and frames
     each part of the chain once when it starts (stairs up from the side behind, step down and the box from the front, the heart face on),
     unless the reader has orbited (Reset view brings the framing back). Reduced motion: no follow and no glide; a fixed view per part,
     cut at the part's start.
   - Globals: window.__demoReady (this script), and the vendored bundle's own __demoTHREE / __THREE__. A test hook (window.__dmoTest)
     exists only when the root carries data-dmo-test (set by a harness). */
(function () {
  'use strict';
  window.__demoReady = true;
  var d = document, W = window;
  var root = d.querySelector('[data-dmo]');
  if (!root || !root.classList) return;
  root.classList.add('dmo-js');

  var VER = root.getAttribute('data-dmo-v') || '', PLAY0 = root.getAttribute('data-dmo-play') || 'play';
  var MEDIA = 'media/demo/';
  var THREE_SRC = 'assets/vendor/three/three-r186.1-demo.min.js?v=' + VER;
  var mm = function (q) { try { return !!(W.matchMedia && W.matchMedia(q).matches); } catch (e) { return false; } };
  var REDUCED = mm('(prefers-reduced-motion: reduce)');
  var COARSE = mm('(pointer: coarse)');
  var CVAR = { SONIC: '--sonic', 'HERO-S': '--hero-s', GAC: '--gac', SceneBot: '--scenebot' };
  var FOV = 32, DEF_EL = 15, DEF_AZ = 45, Y_OFF = 0.62, DEG = Math.PI / 180, GLIDE_MS = 1300;
  var BG = 0xf2f2f4;
  var KIND = { U: 'up', D: 'down', B: 'box', W: 'heart' };
  var CHIPS = 'UDBW'; /* the chips' fixed order: the unpicked ones keep it, after the picked ones */
  /* per-part framing: azimuth = the part's direction + / - off (the nearer of the two to the current view; the heart: one side), kept
     while the view is within tol of it; elevation el; distance dist (0 = the default distance) */
  var FR = { up: { off: 115, tol: 12, el: 15 }, down: { off: 50, tol: 14, el: 15 }, box: { off: 45, tol: 25, el: 15 }, heart: { off: 20, tol: 8, el: 10, dist: 3.2 } };
  var HINT = COARSE ? 'Drag to orbit, pinch to zoom.' : 'Drag to orbit.';

  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var board = $('.dmo-board');
  if (!board) { root.classList.remove('dmo-js'); return; }
  var markup = board.innerHTML; /* the fallback, put back on a failure that cannot be recovered */
  var S = { state: 'idle', err: '', bytes: {}, t0: 0, tReady: 0, requests: [] };
  var dead = false;

  /* ------------------------------------------------------------------ small helpers */
  function getBuf(url) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open('GET', url);
      x.responseType = 'arraybuffer';
      x.onload = function () {
        if ((x.status === 200 || x.status === 0) && x.response && x.response.byteLength) { S.bytes[url] = x.response.byteLength; res(x.response); }
        else rej(new Error('load ' + url + ' ' + x.status));
      };
      x.onerror = function () { rej(new Error('load ' + url)); };
      S.requests.push(url);
      x.send();
    });
  }
  function getJSON(url) { return getBuf(url).then(function (b) { return JSON.parse(new TextDecoder().decode(b)); }); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (W.__demoTHREE) { res(); return; }
      var s = d.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('load ' + src)); };
      S.requests.push(src);
      d.head.appendChild(s);
    });
  }
  function tick(x) { return new Promise(function (res) { setTimeout(function () { res(x); }, 0); }); } /* yield to the page between boot steps */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function wrap(a) { a = (a + 180) % 360; if (a < 0) a += 360; return a - 180; } /* degrees, to [-180, 180) */
  function fmt(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ------------------------------------------------------------------ data: manifest + chain bins */
  var M = null; /* manifest */
  var cache = []; /* last 6 chains: [{id, ch}] */
  function parseChain(buf) {
    var dv = new DataView(buf);
    var magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== 'DMO1') throw new Error('bad chain');
    var H = dv.getUint32(4, true);
    var h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, H)));
    var off = 8 + H, n = h.n, c = { h: h, n: n };
    var take = function (Ctor, len) { var a = new Ctor(buf, off, len); off += len * Ctor.BYTES_PER_ELEMENT; return a; };
    c.P = take(Int16Array, n * 3);
    c.Q = take(Int16Array, n * 4);
    c.J = take(Int16Array, n * 29);
    c.Pp = take(Uint16Array, n); /* executed reference frame per robot frame (for the ghost) */
    if (h.box) { c.be = h.box.every || 2; c.nb = Math.ceil(n / c.be); c.B = take(Int16Array, c.nb * 7); }
    if (h.pen) { c.np = h.pen.f1 - h.pen.f0; c.Pen = take(Int16Array, c.np * 3); }
    if (off > buf.byteLength) throw new Error('short chain');
    c.fps = h.fps || (M && M.fps) || 50;
    c.dur = h.dur || n / c.fps;
    c.sp = (h.q && h.q.pos) || 0.001; c.sa = (h.q && h.q.ang) || 0.0001; c.sq = (h.q && h.q.quat) || 32767;
    return c;
  }
  function parseRef(buf) {
    var dv = new DataView(buf);
    var H = dv.getUint32(4, true);
    var h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, H)));
    var off = 8 + H, n = h.n, r = { h: h, n: n, every: h.every || 2 };
    r.P = new Int16Array(buf, off, n * 3); off += n * 6;
    r.Q = new Int16Array(buf, off, n * 4); off += n * 8;
    r.J = new Int16Array(buf, off, n * 29); off += n * 58;
    if (off > buf.byteLength) throw new Error('short ref');
    r.sp = (h.q && h.q.pos) || 0.001; r.sa = (h.q && h.q.ang) || 0.0001; r.sq = (h.q && h.q.quat) || 32767;
    r.o = h.origin || [0, 0, 0];
    return r;
  }
  function offered(id) { var e = M && M.chains && M.chains[id]; return !!(e && e.ok && e.bin); }
  function getChain(id) {
    for (var i = 0; i < cache.length; i++) if (cache[i].id === id) { var hit = cache.splice(i, 1)[0]; cache.push(hit); return Promise.resolve(hit.ch); }
    return getBuf(MEDIA + M.chains[id].bin).then(function (buf) {
      var ch = parseChain(buf); ch.id = id; ch.entry = M.chains[id];
      prepChain(ch);
      cache.push({ id: id, ch: ch });
      while (cache.length > 6) { var old = cache.shift(); if (old.ch.tube && old.ch !== cur) { old.ch.tube.geometry.dispose(); old.ch.tube = null; } }
      return ch;
    });
  }
  function getRef(ch) {
    if (ch.ref) return Promise.resolve(ch.ref);
    if (!ch.entry || !ch.entry.ref) return Promise.reject(new Error('no ref'));
    if (!ch.refP) ch.refP = getBuf(MEDIA + ch.entry.ref).then(function (b) { ch.ref = parseRef(b); return ch.ref; }, function (e) { ch.refP = null; throw e; });
    return ch.refP;
  }
  function armName(a) { if (typeof a === 'string' && CVAR[a]) return a; var n = M && M.arms && M.arms[String(a)]; return n || String(a); }
  function pickName(k) { return (M && M.names && M.names[k]) || k; }
  function lower(n) { return n.charAt(0).toLowerCase() + n.slice(1); }
  function titleOf(ks) { return ks.map(function (k, i) { var n = pickName(k); return i ? lower(n) : n; }).join(', then '); }
  function chainTitle(ch) { return titleOf(ch.picks); }

  /* ------------------------------------------------------------------ the three.js scene */
  var T, renderer, scene, cam, ctl, world, key, hemi, groundMat, robot, ghost, ghostMat, boxMesh, boxMat, sceneMat, lineMat, sceneGroup, penMat, canvas;
  var bodies = {}; /* name -> node */
  var gl, lost = false, lostT = 0, obs = [];
  function probeGL() {
    try {
      var c = d.createElement('canvas');
      var g = c.getContext('webgl2');
      if (!g) return false;
      var lose = g.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function parseGLB(buf) {
    return new Promise(function (res, rej) {
      var L = new T.GLTFLoader();
      L.setMeshoptDecoder(T.MeshoptDecoder);
      L.parse(buf, '', res, rej);
    });
  }
  function buildRig(gltf) {
    var joints = [], pelvis = null, names = {};
    gltf.scene.traverse(function (o) {
      var u = o.userData || {};
      if (u.joint && u.axis) joints.push({ o: o, q0: o.quaternion.clone(), axis: new T.Vector3().fromArray(u.axis), qi: u.q });
      if (u.free) pelvis = o;
      if (o.name) names[o.name] = o;
    });
    if (!pelvis || joints.length !== 29) throw new Error('robot rig');
    return { root: gltf.scene, pelvis: pelvis, joints: joints, names: names };
  }
  /* the torso's dark primitive carries the head and the maker's wordmark (14 small letter shells on the chest band, front and back, below
     0.26 m in the torso frame; the head starts at 0.28 m): the wordmark gets the light material, as on the poster (which leaves the
     MJCF's logo geom out) */
  function noWordmark(o, light, dark) {
    var g = o.geometry, pos = g.attributes.position, idx = g.index;
    if (!idx || !pos) return 0;
    o.updateMatrix();
    var Mx = new T.Matrix4().copy(o.matrix);
    if (o.parent && o.parent !== robot.root && !(o.parent.userData && o.parent.userData.joint)) { o.parent.updateMatrix(); Mx.premultiply(o.parent.matrix); }
    var v = new T.Vector3(), nt = idx.count / 3, keep = [], lite = [];
    for (var i = 0; i < nt; i++) {
      var z = 0;
      for (var k = 0; k < 3; k++) { var a = idx.getX(3 * i + k); v.set(pos.getX(a), pos.getY(a), pos.getZ(a)).applyMatrix4(Mx); z += v.z / 3; }
      (z < 0.26 ? lite : keep).push(idx.getX(3 * i), idx.getX(3 * i + 1), idx.getX(3 * i + 2));
    }
    if (!lite.length) return 0;
    var arr = new idx.array.constructor(keep.length + lite.length);
    arr.set(keep, 0); arr.set(lite, keep.length);
    g.setIndex(new T.BufferAttribute(arr, 1));
    g.clearGroups(); g.addGroup(0, keep.length, 0); g.addGroup(keep.length, lite.length, 1);
    o.material = [dark, light];
    return lite.length / 3;
  }
  function setup(gltf) {
    T = W.__demoTHREE;
    canvas = d.createElement('canvas');
    canvas.className = 'dmo-cv';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('tabindex', '0');
    $('.dmo-view').appendChild(canvas);
    /* a lost context (a GPU reset, a phone in the background): stop drawing, show the poster, wait for the restore; three.js rebuilds its
       GPU state itself. Only a context that stays lost for 6 s while the page is visible ends the 3D view. */
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); lost = true; S.lost = (S.lost || 0) + 1;
      if (raf) { W.cancelAnimationFrame(raf); raf = 0; }
      canvas.classList.add('is-lost'); armLost();
    }, false);
    canvas.addEventListener('webglcontextrestored', function () {
      lost = false; clearTimeout(lostT); S.restored = (S.restored || 0) + 1;
      canvas.classList.remove('is-lost'); last = 0; requestFrame();
    }, false);
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(W.devicePixelRatio || 1, dprCap));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    gl = renderer.getContext();

    scene = new T.Scene();
    scene.background = new T.Color(BG);
    scene.fog = new T.Fog(BG, 7, 16);
    cam = new T.PerspectiveCamera(FOV, 2, 0.05, 80);
    hemi = new T.HemisphereLight(0xffffff, 0xdedee3, 1.9);
    scene.add(hemi);
    key = new T.DirectionalLight(0xffffff, 2.2);
    key.castShadow = true;
    var ms = COARSE ? 1024 : 2048;
    key.shadow.mapSize.set(ms, ms);
    key.shadow.radius = 6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    var sc = key.shadow.camera;
    sc.left = -3; sc.right = 3; sc.top = 3; sc.bottom = -3; sc.near = 0.5; sc.far = 20;
    sc.updateProjectionMatrix();
    scene.add(key, key.target);
    key.userData.ox = 2; key.userData.oz = 2;

    /* ground: the background colour itself (a shadow-only material) with a 0.5 m grid drawn in its shader (GL lines vanish under SwiftShader) */
    groundMat = new T.ShadowMaterial({ color: 0x000000, opacity: 0.16, transparent: true, depthWrite: false });
    groundMat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGridXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGridXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGridXZ;')
        .replace(/gl_FragColor = vec4\( color, opacity \* \( 1\.0 - getShadowMask\(\) \) \);/,
          'vec2 gq = vGridXZ / 0.5; vec2 gw = fwidth(gq); vec2 gd = abs(fract(gq - 0.5) - 0.5) / max(gw, vec2(1e-4));\n' +
          'float gl = (1.0 - min(min(gd.x, gd.y), 1.0)) * (1.0 - smoothstep(0.05, 0.35, max(gw.x, gw.y)));\n' +
          'float sa = opacity * (1.0 - getShadowMask());\n' +
          'gl_FragColor = vec4(color, 1.0 - (1.0 - sa) * (1.0 - 0.085 * gl));');
    };
    var ground = new T.Mesh(new T.PlaneGeometry(240, 240), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.renderOrder = -1;
    scene.add(ground);

    world = new T.Group();
    world.rotation.x = -Math.PI / 2; /* MuJoCo Z-up -> three Y-up: (x, y, z) -> (x, z, -y) */
    scene.add(world);

    var light = new T.MeshStandardMaterial({ color: 0xf1f1f3, roughness: 0.55, metalness: 0 });
    var dark = new T.MeshStandardMaterial({ color: 0x55555b, roughness: 0.6, metalness: 0 });
    robot = buildRig(gltf);
    S.wordmark = 0;
    robot.root.traverse(function (o) {
      if (!o.isMesh) return;
      var isDark = o.material && o.material.name === 'black';
      o.material = isDark ? dark : light; o.castShadow = true; o.receiveShadow = true;
      if (isDark && /^torso_link/.test(o.name)) S.wordmark += noWordmark(o, light, dark);
    });
    world.add(robot.root);
    bodies = robot.names;

    /* the scene's boxes (stairs, platforms, landing) one step darker than the ground, with edges at about half the ink contrast */
    sceneMat = new T.MeshStandardMaterial({ color: 0xb8b8bd, emissive: 0x8a8a8e, roughness: 0.92, metalness: 0 }); /* flatter than lit: treads ~228, risers ~185 (sRGB) on the 242 ground */
    lineMat = new T.LineBasicMaterial({ color: 0x8e8e94, transparent: true, opacity: 0.75 });
    boxMat = new T.MeshStandardMaterial({ color: 0xdcd7ce, roughness: 0.8, metalness: 0 });
    boxMesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), boxMat);
    boxMesh.castShadow = true; boxMesh.receiveShadow = true; boxMesh.visible = false;
    world.add(boxMesh);
    sceneGroup = new T.Group();
    world.add(sceneGroup);
    penMat = new T.MeshBasicMaterial({ color: 0x1d1d1f });

    /* camera control: drag orbits, Ctrl / Cmd + wheel and pinch zoom, no pan; a plain wheel scrolls the page */
    canvas.addEventListener('wheel', function (e) { if (!(e.ctrlKey || e.metaKey)) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    /* touch: one finger orbits around the vertical axis only (the elevation stays), so an up / down swipe is left to the page; two
       fingers pinch to zoom and tilt (the elevation is free while two fingers are down) */
    var touchN = 0;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') { touchN++; lockPolar(touchN < 2); } else if (e.pointerType === 'mouse') lockPolar(false);
    }, { capture: true, passive: true });
    var tUp = function (e) { if (e.pointerType === 'touch') { touchN = Math.max(0, touchN - 1); if (touchN === 1) lockPolar(true); } };
    canvas.addEventListener('pointerup', tUp, { capture: true, passive: true });
    canvas.addEventListener('pointercancel', tUp, { capture: true, passive: true });
    ctl = new T.OrbitControls(cam, canvas);
    ctl.enableDamping = true; ctl.dampingFactor = 0.1; ctl.enablePan = false;
    ctl.minDistance = 1.5; ctl.maxDistance = 9; ctl.minPolarAngle = POLAR[0]; ctl.maxPolarAngle = POLAR[1];
    ctl.rotateSpeed = 0.6; ctl.zoomSpeed = 0.9;
    ctl.touches = { ONE: 0, TWO: 3 }; /* THREE.TOUCH.ROTATE, THREE.TOUCH.DOLLY_ROTATE (the bundle does not export TOUCH) */
    canvas.style.touchAction = 'pan-y'; /* after OrbitControls (it sets none): vertical one-finger swipes scroll the page */
    ctl.addEventListener('start', function () { userMoved(); kick(); });
    ctl.addEventListener('change', function () { kick(); });
  }
  function armLost() {
    clearTimeout(lostT);
    lostT = setTimeout(function () { if (lost && !dead && !d.hidden) fail('context lost'); }, 6000);
  }

  /* ------------------------------------------------------------------ per-chain data (lane, framing, ground height) and objects */
  function yawAt(ch, f) {
    var i = 4 * clamp(f, 0, ch.n - 1), w = ch.Q[i], x = ch.Q[i + 1], y = ch.Q[i + 2], z = ch.Q[i + 3];
    return Math.atan2(2 * (w * z + x * y), w * w + x * x - y * y - z * z) / DEG;
  }
  function smooth(a, r) { /* centred moving average over 2r + 1 frames, edges clamped */
    var n = a.length, o = new Float32Array(n), acc = 0, i;
    for (i = -r; i <= r; i++) acc += a[clamp(i, 0, n - 1)];
    for (i = 0; i < n; i++) { o[i] = acc / (2 * r + 1); acc += a[clamp(i + r + 1, 0, n - 1)] - a[clamp(i - r, 0, n - 1)]; }
    return o;
  }
  function groundUnder(ch) { /* per frame: the top of the highest scene box under the pelvis (0 on the floor), smoothed over ~0.8 s */
    var n = ch.n, s = ch.sp, raw = new Float32Array(n);
    var bx = ((ch.h.scene && ch.h.scene.boxes) || []).map(function (b) { var y = b[6] || 0; return [b[0], b[1], b[3] / 2, b[4] / 2, Math.cos(y), Math.sin(y), b[2] + b[5] / 2]; });
    for (var i = 0; i < n; i++) {
      var x = ch.P[3 * i] * s, y = ch.P[3 * i + 1] * s, top = 0;
      for (var j = 0; j < bx.length; j++) {
        var q = bx[j], dx = x - q[0], dy = y - q[1], lx = dx * q[4] + dy * q[5], ly = -dx * q[5] + dy * q[4];
        if (q[6] > top && Math.abs(lx) <= q[2] && Math.abs(ly) <= q[3]) top = q[6];
      }
      raw[i] = top;
    }
    return smooth(smooth(raw, 20), 20);
  }
  function frameOf(ch, p) {
    var fps = ch.fps, s = ch.sp, P = ch.P, i, dx, dy, dir;
    p.f0 = clamp(Math.round(p.t0 * fps), 0, ch.n - 1); p.f1 = clamp(Math.round(p.t1 * fps) - 1, p.f0, ch.n - 1);
    var cfg = FR[p.kind];
    if (!cfg) return; /* walk: keeps the view it finds */
    if (p.kind === 'up' || p.kind === 'down') { /* the walking direction from the part's start to its highest (up) / lowest (down) pelvis */
      var best = p.f0, bz = P[3 * p.f0 + 2];
      for (i = p.f0; i <= p.f1; i++) { var z = P[3 * i + 2]; if (p.kind === 'up' ? z > bz : z < bz) { bz = z; best = i; } }
      dx = (P[3 * best] - P[3 * p.f0]) * s; dy = (P[3 * best + 1] - P[3 * p.f0 + 1]) * s;
      dir = Math.hypot(dx, dy) > 0.3 ? Math.atan2(dy, dx) / DEG : yawAt(ch, p.f0);
      p.cs = [dir + cfg.off, dir - cfg.off];
    } else if (p.kind === 'box') { /* the robot's heading when the box leaves the ground */
      var fl = p.f0;
      if (ch.B) {
        var z0 = ch.B[7 * Math.floor(p.f0 / ch.be) + 2];
        for (i = p.f0; i <= p.f1; i += ch.be) if ((ch.B[7 * Math.floor(i / ch.be) + 2] - z0) * s > 0.05) { fl = i; break; }
      }
      dir = yawAt(ch, fl);
      p.cs = [dir + cfg.off, dir - cfg.off];
    } else if (p.kind === 'heart') { /* the drawing's plane: its normal from the pen points (principal axis in plan), towards the robot's front */
      if (!ch.Pen) return;
      var a = Math.max(p.f0, ch.h.pen.f0), b = Math.min(p.f1 + 1, ch.h.pen.f1), m = 0, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0, k;
      if (b - a < 10) return;
      for (i = a; i < b; i++) { k = 3 * (i - ch.h.pen.f0); mx += ch.Pen[k]; my += ch.Pen[k + 1]; m++; }
      mx /= m; my /= m;
      for (i = a; i < b; i++) { k = 3 * (i - ch.h.pen.f0); dx = ch.Pen[k] - mx; dy = ch.Pen[k + 1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
      var nrm = 0.5 * Math.atan2(2 * sxy, sxx - syy) / DEG + 90, yw = yawAt(ch, a);
      if (Math.cos((nrm - yw) * DEG) < 0) nrm += 180;
      var cx = (mx - P[3 * a]) * s, cy = (my - P[3 * a + 1]) * s; /* the drawing's centre from the pelvis */
      var sep = function (az) { var r = az * DEG; return Math.abs(-cx * Math.sin(r) + cy * Math.cos(r)); }; /* its offset beside the torso on screen */
      var c1 = nrm + cfg.off, c2 = nrm - cfg.off;
      p.cs = [sep(c1) >= sep(c2) ? c1 : c2];
      p.normal = nrm;
    }
    p.el = cfg.el; p.dist = cfg.dist || 0; p.tol = cfg.tol;
  }
  function prepChain(ch) {
    var h = ch.h;
    ch.picks = (h.picks || ch.id.split('')).slice();
    ch.yaw0 = yawAt(ch, 0); /* degrees */
    ch.runs = (h.runs || []).map(function (r) { return { name: armName(r.arm), t0: +r.t0, t1: +r.t1 }; });
    var lane = h.lane || (h.segs || []).map(function (s) { return { k: s.k, t0: s.t0, t1: s.t1, kind: KIND[s.k] }; });
    ch.lane = lane.map(function (p) { return { k: p.k, t0: +p.t0, t1: +p.t1, kind: p.kind, x: !!p.x }; });
    ch.lane.forEach(function (p) { frameOf(ch, p); });
    ch.sup = groundUnder(ch);
  }
  function supAt(ch, f) { f = clamp(f, 0, ch.n - 1); var i = Math.min(Math.floor(f), ch.n - 2), a = f - i; if (ch.n < 2) return ch.sup[0]; return ch.sup[i] * (1 - a) + ch.sup[i + 1] * a; }
  function sceneBoxes(ch) {
    while (sceneGroup.children.length) { var o = sceneGroup.children.pop(); o.geometry.dispose(); }
    var bx = (ch.h.scene && ch.h.scene.boxes) || [];
    bx.forEach(function (b) {
      var m = new T.Mesh(new T.BoxGeometry(b[3], b[4], b[5]), sceneMat);
      m.position.set(b[0], b[1], b[2]);
      m.rotation.z = b[6] || 0;
      m.castShadow = true; m.receiveShadow = true;
      sceneGroup.add(m);
      /* the 12 edges, a hairline (a GL line: 1 px on GPUs; SwiftShader may drop it, the faces' shading still reads) */
      var x = b[3] / 2, y = b[4] / 2, z = b[5] / 2, e = [], c = [[-x, -y], [x, -y], [x, y], [-x, y]];
      for (var i = 0; i < 4; i++) { var p0 = c[i], p1 = c[(i + 1) % 4]; e.push(p0[0], p0[1], z, p1[0], p1[1], z, p0[0], p0[1], -z, p1[0], p1[1], -z, p0[0], p0[1], -z, p0[0], p0[1], z); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(e, 3));
      var l = new T.LineSegments(g, lineMat); l.position.copy(m.position); l.rotation.z = m.rotation.z;
      sceneGroup.add(l);
    });
  }
  /* pen trail: a thin tube over the pen-tip points (parallel-transport frames), revealed with setDrawRange as the run plays */
  var RAD = 8;
  function penTube(ch) {
    if (ch.tube || !ch.Pen || ch.np < 2) return ch.tube || null;
    var m = ch.np, s = ch.sp, P = ch.Pen, r = 0.0045;
    var pos = new Float32Array(m * RAD * 3), nor = new Float32Array(m * RAD * 3), idx = new Uint32Array((m - 1) * RAD * 6);
    var t = new T.Vector3(), nrm = new T.Vector3(1, 0, 0), b = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(), tmp = new T.Vector3();
    var pt = function (i, v) { var k = clamp(i, 0, m - 1); return v.set(P[3 * k] * s, P[3 * k + 1] * s, P[3 * k + 2] * s); };
    var prevT = null;
    for (var i = 0; i < m; i++) {
      pt(i + 1, q).sub(pt(i - 1, tmp));
      if (q.lengthSq() < 1e-12) q.copy(prevT || new T.Vector3(1, 0, 0)); else q.normalize();
      t.copy(q);
      if (!prevT) { nrm.set(0, 0, 1); if (Math.abs(nrm.dot(t)) > 0.9) nrm.set(0, 1, 0); nrm.sub(tmp.copy(t).multiplyScalar(nrm.dot(t))).normalize(); prevT = new T.Vector3(); }
      else { nrm.sub(tmp.copy(t).multiplyScalar(nrm.dot(t))); if (nrm.lengthSq() < 1e-10) nrm.set(0, 0, 1).sub(tmp.copy(t).multiplyScalar(t.z)); nrm.normalize(); }
      prevT.copy(t);
      b.crossVectors(t, nrm);
      pt(i, p);
      for (var j = 0; j < RAD; j++) {
        var a = j / RAD * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), o = (i * RAD + j) * 3;
        var nx = nrm.x * ca + b.x * sa, ny = nrm.y * ca + b.y * sa, nz = nrm.z * ca + b.z * sa;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
        pos[o] = p.x + r * nx; pos[o + 1] = p.y + r * ny; pos[o + 2] = p.z + r * nz;
      }
    }
    var k = 0;
    for (i = 0; i < m - 1; i++) for (j = 0; j < RAD; j++) {
      var a0 = i * RAD + j, a1 = i * RAD + (j + 1) % RAD, b0 = a0 + RAD, b1 = a1 + RAD;
      idx[k++] = a0; idx[k++] = b0; idx[k++] = a1; idx[k++] = a1; idx[k++] = b0; idx[k++] = b1;
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    ch.tube = new T.Mesh(g, penMat);
    ch.tube.frustumCulled = false;
    return ch.tube;
  }

  /* ------------------------------------------------------------------ posing */
  var qa, qb, qj, v3;
  function setRig(rig, P, Q, J, i, a, sp, sa, sq, o) {
    var b = 1 - a, i3 = 3 * i, j3 = i3 + 3, i4 = 4 * i, j4 = i4 + 4;
    rig.pelvis.position.set((P[i3] * b + P[j3] * a) * sp + o[0], (P[i3 + 1] * b + P[j3 + 1] * a) * sp + o[1], (P[i3 + 2] * b + P[j3 + 2] * a) * sp + o[2]);
    var dot = Q[i4] * Q[j4] + Q[i4 + 1] * Q[j4 + 1] + Q[i4 + 2] * Q[j4 + 2] + Q[i4 + 3] * Q[j4 + 3], sg = dot < 0 ? -1 : 1;
    qa.set((Q[i4 + 1] * b + sg * Q[j4 + 1] * a), (Q[i4 + 2] * b + sg * Q[j4 + 2] * a), (Q[i4 + 3] * b + sg * Q[j4 + 3] * a), (Q[i4] * b + sg * Q[j4] * a)).normalize();
    rig.pelvis.quaternion.copy(qa);
    var i29 = 29 * i, j29 = i29 + 29, js = rig.joints;
    for (var k = 0; k < js.length; k++) {
      var jj = js[k];
      qj.setFromAxisAngle(jj.axis, (J[i29 + jj.qi] * b + J[j29 + jj.qi] * a) * sa);
      jj.o.quaternion.copy(jj.q0).multiply(qj);
    }
  }
  var ZERO = [0, 0, 0];
  function poseAt(ch, f) {
    f = clamp(f, 0, ch.n - 1);
    var i = Math.min(Math.floor(f), ch.n - 2), a = f - i;
    if (ch.n < 2) { i = 0; a = 0; }
    setRig(robot, ch.P, ch.Q, ch.J, i, a, ch.sp, ch.sa, ch.sq, ZERO);
    if (ch.B) {
      var fb = f / ch.be, ib = Math.min(Math.floor(fb), ch.nb - 2), ab = fb - ib, bb = 1 - ab, B = ch.B, o = 7 * ib, o2 = o + 7;
      if (ch.nb < 2) { ib = 0; ab = 0; bb = 1; o = 0; o2 = 0; }
      boxMesh.position.set((B[o] * bb + B[o2] * ab) * ch.sp, (B[o + 1] * bb + B[o2 + 1] * ab) * ch.sp, (B[o + 2] * bb + B[o2 + 2] * ab) * ch.sp);
      var dt = B[o + 3] * B[o2 + 3] + B[o + 4] * B[o2 + 4] + B[o + 5] * B[o2 + 5] + B[o + 6] * B[o2 + 6], sg = dt < 0 ? -1 : 1;
      qb.set(B[o + 4] * bb + sg * B[o2 + 4] * ab, B[o + 5] * bb + sg * B[o2 + 5] * ab, B[o + 6] * bb + sg * B[o2 + 6] * ab, B[o + 3] * bb + sg * B[o2 + 3] * ab).normalize();
      boxMesh.quaternion.copy(qb);
    }
    if (ch.tube) {
      var seg = clamp(Math.floor(f) - ch.h.pen.f0, 0, ch.np - 1);
      ch.tube.geometry.setDrawRange(0, seg * RAD * 6);
    }
    if (ghost && ghost.on && ch.ref) {
      var R = ch.ref, p0 = ch.Pp[i], p1 = ch.Pp[i + 1];
      var rf = (p1 === p0 + 1 || p1 === p0) ? p0 + (p1 - p0) * a : (a < 0.5 ? p0 : p1);
      var fs = clamp(rf / R.every, 0, R.n - 1), ir = Math.min(Math.floor(fs), R.n - 2), ar = fs - ir;
      if (R.n < 2) { ir = 0; ar = 0; }
      var ro = [R.o[0] - ch.h.origin[0], R.o[1] - ch.h.origin[1], 0];
      setRig(ghost, R.P, R.Q, R.J, ir, ar, R.sp, R.sa, R.sq, ro);
    }
  }
  function makeGhost() { /* the reference: the Reference row's sand, translucent */
    ghostMat = new T.MeshStandardMaterial({ color: 0xf4d283, roughness: 0.7, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
    var g = robot.root.clone(true);
    g.traverse(function (o) { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 2; } });
    var rig = buildRig({ scene: g });
    rig.on = false;
    rig.root.visible = false;
    world.add(rig.root);
    return rig;
  }

  /* ------------------------------------------------------------------ camera */
  var POLAR = [0.12, Math.PI * 0.485];
  function lockPolar(on) {
    if (!ctl) return;
    if (on) { var p = ctl.getPolarAngle(); ctl.minPolarAngle = p; ctl.maxPolarAngle = p; }
    else { ctl.minPolarAngle = POLAR[0]; ctl.maxPolarAngle = POLAR[1]; }
  }
  var tgt, vel, goal, follow = !REDUCED, orbited = false, tween = null, framedPart = -1, lastAz = 0;
  function pelvisGoal(out) { /* x / z: the pelvis; height: the ground under it + Y_OFF (MuJoCo frame inside world -> three) */
    var p = robot.pelvis.position;
    return out.set(p.x, cur ? supAt(cur, t * cur.fps) + Y_OFF : Math.max(0.35, p.z - 0.15), -p.y);
  }
  function camFrom(target, az, el, dist) {
    var A = az * DEG, E = el * DEG;
    cam.position.set(target.x + Math.cos(A) * Math.cos(E) * dist, target.y + Math.sin(E) * dist, target.z - Math.sin(A) * Math.cos(E) * dist);
    ctl.target.copy(target);
    cam.lookAt(target);
  }
  function sph() { var o = cam.position.clone().sub(ctl.target), r = o.length(); return { a: Math.atan2(-o.z, o.x) / DEG, e: Math.asin(clamp(o.y / r, -1, 1)) / DEG, r: r }; }
  function defDist() { var r = cvW / Math.max(1, cvH); return r < 1.6 ? 4.4 : 4.6; }
  function partAt(x) { var G = cur.lane; for (var i = 0; i < G.length; i++) if (x < G[i].t1 || i === G.length - 1) return i; return 0; }
  function goalOf(p, a) { /* the part's view nearest to azimuth a (unwrapped next to a) */
    var best = null;
    p.cs.forEach(function (c) { var dd = wrap(c - a); if (best === null || Math.abs(dd) < Math.abs(best)) best = dd; });
    var r = cvW / Math.max(1, cvH);
    return { a: a + best, e: p.el, r: p.dist ? p.dist * (r < 1.6 ? 1.06 : 1) : defDist() };
  }
  function framedFor(pi) { var G = cur.lane, j; for (j = pi; j >= 0; j--) if (G[j].cs) return G[j]; for (j = pi + 1; j < G.length; j++) if (G[j].cs) return G[j]; return null; }
  function initView(ch, keepOffset) {
    lockPolar(false);
    framedPart = 0; lastAz = ch.yaw0 + DEF_AZ;
    if (REDUCED) { cutTo(0); return; }
    var off = keepOffset ? cam.position.clone().sub(ctl.target) : null;
    pelvisGoal(tgt); vel.set(0, 0, 0);
    if (off) { ctl.target.copy(tgt); cam.position.copy(tgt).add(off); }
    else {
      var p = framedFor(0), g = p ? goalOf(p, lastAz) : { a: lastAz, e: DEF_EL, r: defDist() };
      camFrom(tgt, g.a, g.e, g.r);
    }
    ctl.update();
  }
  function glideTo(pi) { /* once at a part's start (or after a seek into it), unless the reader has orbited */
    if (!cur || orbited || REDUCED) return;
    var p = cur.lane[pi];
    if (!p || !p.cs) return;
    var o = sph(), g = goalOf(p, o.a);
    if (Math.abs(wrap(o.a - g.a)) <= p.tol && Math.abs(o.e - g.e) < 1.5 && Math.abs(o.r - g.r) < 0.1) return;
    ctl.enableDamping = false; ctl.update();
    tween = { t0: performance.now(), ms: GLIDE_MS, a0: o.a, a1: g.a, e0: o.e, e1: g.e, r0: o.r, r1: g.r };
    S.glides = (S.glides || 0) + 1;
    kick();
  }
  function cutTo(pi) { /* reduced motion: a fixed view of the part (its pelvis path), cut at its start; the reader's own angle is kept */
    var p = cur.lane[pi];
    if (!p) return;
    var P = cur.P, s = cur.sp, lo = [1e9, 1e9], hi = [-1e9, -1e9], ys = 0, m = 0;
    for (var i = p.f0; i <= p.f1; i += 2) {
      var x = P[3 * i] * s, y = P[3 * i + 1] * s;
      lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y); hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], y);
      ys += cur.sup[i]; m++;
    }
    var rad = Math.max(0.9, Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 0.6);
    var aspect = cvW / Math.max(1, cvH), half = FOV / 2 * DEG;
    var fitD = rad / Math.tan(half) / Math.min(1, aspect) * 0.9 + 1;
    var o = orbited ? sph() : null, q = framedFor(pi);
    var base = p.cs ? goalOf(p, lastAz) : { a: lastAz, e: q ? q.el : DEF_EL, r: defDist() };
    var az = o ? o.a : base.a, el = o ? o.e : base.e, dist = o ? o.r : Math.max(base.r, fitD);
    lockPolar(false);
    ctl.maxDistance = Math.max(9, dist * 1.3);
    tgt.set((lo[0] + hi[0]) / 2, ys / Math.max(1, m) + Y_OFF, -(lo[1] + hi[1]) / 2);
    camFrom(tgt, az, el, dist);
    ctl.update();
    lastAz = az;
    S.cuts = (S.cuts || 0) + 1;
    requestFrame();
  }
  function checkPart() {
    if (!cur) return;
    var pi = partAt(t);
    if (pi === framedPart) return;
    framedPart = pi;
    if (REDUCED) cutTo(pi); else glideTo(pi);
  }
  function stepFollow(dt) {
    if (!follow || !dt) return false;
    pelvisGoal(goal);
    var dx = goal.x - tgt.x, dy = goal.y - tgt.y, dz = goal.z - tgt.z;
    var e2 = dx * dx + dy * dy + dz * dz;
    if (e2 > 4 || (e2 < 4e-6 && vel.lengthSq() < 1e-4)) { tgt.copy(goal); vel.set(0, 0, 0); } /* a jump over 2 m (new chain, long seek): no swoop; within 2 mm and 1 cm/s (under half a pixel): snap */
    else {
      var w = 7.5, k = w * w;
      vel.x += (k * dx - 2 * w * vel.x) * dt; vel.y += (k * dy - 2 * w * vel.y) * dt; vel.z += (k * dz - 2 * w * vel.z) * dt;
      tgt.x += vel.x * dt; tgt.y += vel.y * dt; tgt.z += vel.z * dt;
    }
    v3.copy(tgt).sub(ctl.target);
    cam.position.add(v3); ctl.target.copy(tgt);
    return v3.lengthSq() > 1e-12 || vel.lengthSq() > 0;
  }
  function stepTween(now) {
    if (!tween) return false;
    var u = clamp((now - tween.t0) / tween.ms, 0, 1), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; /* cubic-bezier(.65,0,.35,1) */
    var A = tween.a0 + (tween.a1 - tween.a0) * e, E = tween.e0 + (tween.e1 - tween.e0) * e, R = tween.r0 + (tween.r1 - tween.r0) * e;
    camFrom(ctl.target.clone(), A, E, R);
    if (u >= 1) { tween = null; ctl.enableDamping = true; }
    return true;
  }
  function resetView() {
    if (!cur) return;
    orbited = false; setHot(); lockPolar(false);
    if (REDUCED) { framedPart = -1; checkPart(); requestFrame(); return; }
    var pi = partAt(t), p = framedFor(pi), o = sph();
    var g = p ? goalOf(p, o.a) : { a: cur.yaw0 + DEF_AZ, e: DEF_EL, r: defDist() };
    framedPart = pi;
    ctl.enableDamping = false; ctl.update();
    tween = { t0: performance.now(), ms: 650, a0: o.a, a1: o.a + wrap(g.a - o.a), e0: o.e, e1: g.e, r0: o.r, r1: g.r };
    kick();
  }
  function orbitBy(da, de, zr) { /* keyboard on the canvas: arrows orbit, + / - zoom */
    if (!cur) return;
    userMoved(); lockPolar(false);
    var o = sph(), eLo = 90 - POLAR[1] / DEG, eHi = 90 - POLAR[0] / DEG;
    camFrom(ctl.target.clone(), o.a + da, clamp(o.e + de, eLo, eHi), clamp(o.r * zr, ctl.minDistance, ctl.maxDistance));
    ctl.update(); requestFrame();
  }

  /* ------------------------------------------------------------------ UI */
  var chips, playBtn, shuffleBtn, resetBtns, refBtn, tlEl, lanes, laneSeg, bar, runsEl, veil, ph, nowEl, legEl, altEl, hintEl, noteEl, lblEl;
  var picks = [], cur = null, t = 0, playing = false, ended = false, empty = false, deb = 0, reqId = '', autoDone = REDUCED, hintT = 0;
  var cvW = 1, cvH = 1, fitPR = 0, laneW = 1, lastSeg = -2, lastTxt = '', lastAria = -1, dprCap = 2;
  function grabUI() {
    chips = $$('.dmo-chip');
    playBtn = $('.dmo-play'); shuffleBtn = $('.dmo-shuffle'); resetBtns = $$('.dmo-reset'); refBtn = $('.dmo-ref');
    tlEl = $('.dmo-tl'); lanes = $('.dmo-lanes'); laneSeg = $('.dmo-segs'); bar = $('.dmo-bar-t'); runsEl = $('.dmo-runs'); veil = $('.dmo-veil');
    ph = $('.dmo-ph'); nowEl = $('.dmo-now'); legEl = $('.dmo-leg'); altEl = $('.dmo-alt'); hintEl = $('.dmo-hint'); noteEl = $('.dmo-note'); lblEl = $('.dmo-rls');
  }
  function setHot() { resetBtns.forEach(function (b) { b.classList.toggle('is-hot', orbited); }); }
  function userMoved() { if (tween) { tween = null; ctl.enableDamping = true; } if (!orbited) { orbited = true; setHot(); } }
  function reason(k) { /* why a chip cannot be added now */
    if (picks.length >= 3) return 'Up to three activities';
    var last = picks[picks.length - 1];
    if (last && !offered(last + k)) return 'Not available after ' + lower(pickName(last));
    return 'Not available in this order';
  }
  function renderChips() {
    var full = picks.length >= 3, pre = picks.join('');
    chips.forEach(function (c) {
      var k = c.getAttribute('data-k'), at = picks.indexOf(k), on = at >= 0;
      var ok = on || (!full && offered(pre + k));
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      c.classList.toggle('is-dis', !ok);
      if (ok) { c.removeAttribute('aria-disabled'); c.removeAttribute('title'); }
      else { c.setAttribute('aria-disabled', 'true'); c.setAttribute('title', reason(k)); }
      var n = $('.dmo-n', c);
      if (on) { if (n.textContent !== String(at + 1)) n.textContent = String(at + 1); }
      else if (!$('svg', n)) n.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M6 2.5v7M2.5 6h7"/></svg>';
    });
    orderChips();
    playBtn.disabled = !picks.length || empty || !cur;
  }
  /* the chips in run order: the picked ones first, left to right as they run (1, 2, 3), then the others in CHIPS order. The focused chip
     is never taken out of the DOM (that would drop the keyboard focus): the others move around it. A short slide shows the move. */
  function chipRank(c) { var k = c.getAttribute('data-k'), at = picks.indexOf(k); return at >= 0 ? at : 4 + (CHIPS.indexOf(k) + 1 || 9); }
  function orderChips() {
    var want = chips.slice().sort(function (a, b) { return chipRank(a) - chipRank(b); });
    var box = want[0].parentNode, now = $$('.dmo-chip', box), i;
    chips = want;
    if (want.every(function (c, k) { return now[k] === c; })) return;
    var anim = !REDUCED && typeof box.animate === 'function' && typeof box.getAnimations === 'function' && box.getClientRects().length > 0;
    var r0 = anim ? want.map(function (c) { return c.getBoundingClientRect(); }) : null;
    if (anim) want.forEach(function (c) { c.getAnimations().forEach(function (a) { a.cancel(); }); });
    var f = want.indexOf(d.activeElement);
    if (f < 0) want.forEach(function (c) { box.appendChild(c); });
    else {
      for (i = f - 1; i >= 0; i--) box.insertBefore(want[i], want[i + 1]);
      for (i = f + 1; i < want.length; i++) box.insertBefore(want[i], want[i - 1].nextSibling);
    }
    if (!anim) return;
    want.forEach(function (c, k) {
      var r = c.getBoundingClientRect(), dx = r0[k].left - r.left, dy = r0[k].top - r.top;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) c.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    });
  }
  function setPlayUI() {
    var st = playing ? 'pause' : ended ? 'replay' : 'play';
    root.setAttribute('data-dmo-play', st);
    playBtn.setAttribute('aria-label', st === 'pause' ? 'Pause' : st === 'replay' ? 'Replay' : 'Play');
  }
  function hintNow() { return empty ? 'Pick an activity.' : HINT; }
  function flashHint(txt, ms) {
    clearTimeout(hintT);
    hintEl.textContent = txt;
    hintT = setTimeout(function () { if (!dead) hintEl.textContent = hintNow(); }, ms);
  }
  function onChip(e) {
    var c = e.currentTarget, k = c.getAttribute('data-k');
    if (c.getAttribute('aria-disabled') === 'true') { flashHint(reason(k) + '.', 2500); return; }
    var at = picks.indexOf(k), np;
    if (at >= 0) {
      np = picks.slice(0, at).concat(picks.slice(at + 1));
      while (np.length && !offered(np.join(''))) np.pop();
      setPicks(np, playing, false);
    } else {
      if (picks.length >= 3 || !offered(picks.join('') + k)) return;
      np = picks.concat([k]);
      setPicks(np, playing, true);
    }
  }
  /* picks changed: nothing picked = the empty state; a removal loads after 600 ms of quiet, an addition after 350 ms */
  function setPicks(np, play, added) {
    picks = np;
    clearTimeout(deb);
    if (!picks.length) { reqId = ''; setEmpty(true); return; }
    var id = picks.join('');
    reqId = id; /* a fetch still in flight for an earlier pick is dropped when it lands */
    if (cur && cur.id === id) { if (empty) setEmpty(false); renderChips(); return; }
    renderChips();
    deb = setTimeout(guard(function () { load(id, play); }), added ? 350 : 600);
  }
  function load(id, play) {
    getChain(id).catch(function () { return getChain(id); }) /* one retry */
      .then(function (ch) { if (!dead && reqId === id) switchTo(ch, play); }, function (e) {
        if (dead || reqId !== id) return;
        S.loadFail = String((e && e.message) || e);
        reqId = '';
        picks = cur && !empty ? cur.picks.slice() : []; /* the chips go back to what is on screen (the empty state stays empty) */
        renderChips();
        flashHint('Could not load this run.', 4000);
      }).catch(fail);
  }
  function setEmpty(on) {
    empty = on;
    root.classList.toggle('dmo-empty', on);
    if (on) {
      playing = false; ended = false; setPlayUI();
      altEl.textContent = 'No activity picked.';
      canvas.setAttribute('aria-label', '3D view. Pick an activity.');
    } else if (cur) {
      altEl.textContent = altOf(cur);
      canvas.setAttribute('aria-label', ariaOf(cur));
    }
    refBtn.disabled = on;
    clearTimeout(hintT); hintEl.textContent = hintNow();
    renderChips();
    requestFrame();
  }
  function shuffle() {
    var ids = Object.keys(M.chains).filter(function (id) { return offered(id) && (!cur || id !== cur.id); });
    if (!ids.length) return;
    var id = ids[Math.floor(Math.random() * ids.length)];
    setPicks(id.split(''), true, true);
  }
  var fadeT = 0;
  function switchTo(ch, play) {
    if (REDUCED || !cur) { apply(ch, play); return; }
    canvas.classList.add('is-swap'); /* opacity 0 over 125 ms (CSS), swap, back over 300 ms: a crossfade through the stage colour */
    clearTimeout(fadeT);
    fadeT = setTimeout(guard(function () { if (reqId === ch.id) apply(ch, play); canvas.classList.remove('is-swap'); }), 130); /* the picks may have moved on */
  }
  function ariaOf(ch) { return '3D view of the MuJoCo run: ' + chainTitle(ch) + '. Drag or use the arrow keys to orbit.'; }
  function altOf(ch) {
    var runsTxt = ch.runs.map(function (r) { return r.name + ' ' + fmt(r.t0) + '–' + fmt(r.t1) + ' s'; }).join(', ');
    return chainTitle(ch) + ': a ' + fmt(ch.dur) + ' s MuJoCo run of MATCHA. Tracker in control: ' + runsTxt + '.';
  }
  function apply(ch, play) {
    if (cur && cur.tube) world.remove(cur.tube);
    cur = ch;
    picks = ch.picks.slice();
    sceneBoxes(ch);
    setKeyLight(ch);
    boxMesh.visible = !!ch.B;
    /* in an order without Carry a box, the chain's logged box is scenery: drawn like the stairs */
    boxMesh.material = ch.picks.indexOf('B') >= 0 ? boxMat : sceneMat;
    if (ch.B) boxMesh.scale.fromArray(ch.h.box.size || [0.3, 0.3, 0.3]);
    var tube = penTube(ch);
    if (tube) world.add(tube);
    t = 0; ended = false; playing = !!play;
    poseAt(ch, 0);
    world.updateMatrixWorld(true);
    initView(ch, orbited);
    buildTimeline(ch);
    if (ghost && ghost.on) refOn(true);
    if (empty) setEmpty(false);
    canvas.setAttribute('aria-label', ariaOf(ch));
    setPlayUI(); renderChips();
    requestFrame();
  }

  /* timeline: the reference lane (sand: the picked activities numbered, unnumbered parts lighter, walks unlabelled), the tracker in control
     (played part full colour, the rest under a white veil), playhead */
  function buildTimeline(ch) {
    var dur = ch.dur, pct = function (x) { return (clamp(x / dur, 0, 1) * 100).toFixed(3) + '%'; };
    laneSeg.innerHTML = ch.lane.map(function (p) {
      var st = ' style="left:' + pct(p.t0) + ';width:' + pct(p.t1 - p.t0) + '"';
      if (p.kind === 'walk') return '<span class="dmo-seg is-w"' + st + '></span>';
      if (p.x) return '<span class="dmo-seg is-x"' + st + '><span class="dmo-st">' + esc(pickName(p.k)) + '</span></span>';
      return '<span class="dmo-seg"' + st + '><i>' + (ch.picks.indexOf(p.k) + 1) + '</i><span class="dmo-st">' + esc(pickName(p.k)) + '</span></span>';
    }).join('');
    runsEl.innerHTML = ch.runs.map(function (r) {
      return '<i class="dmo-run" style="left:' + pct(r.t0) + ';width:' + pct(r.t1 - r.t0) + ';--c:var(' + (CVAR[r.name] || '--text-3') + ')"></i>';
    }).join('');
    lblEl.innerHTML = ch.runs.map(function (r) { return '<span class="dmo-rl" style="left:' + pct(r.t0) + '">' + esc(r.name) + '</span>'; }).join('');
    var names = [];
    ch.runs.forEach(function (r) { if (names.indexOf(r.name) < 0) names.push(r.name); });
    legEl.innerHTML = names.map(function (n) { return '<span><i style="--c:var(' + (CVAR[n] || '--text-3') + ')"></i>' + esc(n) + '</span>'; }).join('');
    altEl.textContent = altOf(ch);
    bar.setAttribute('aria-valuemax', fmt(dur));
    lastSeg = -2; lastTxt = ''; lastAria = -1;
    layoutTimeline();
    updateTimeline(true);
  }
  function layoutTimeline() {
    if (!cur) return;
    laneW = Math.max(1, bar.getBoundingClientRect().width);
    var lbls = $$('.dmo-rl', lblEl), shown = {}, names = {};
    cur.runs.forEach(function (r, i) {
      var w = (r.t1 - r.t0) / cur.dur * laneW, ok = w >= 64;
      names[r.name] = 1;
      if (lbls[i]) lbls[i].hidden = !ok;
      if (ok) shown[r.name] = 1;
    });
    var need = Object.keys(names).some(function (n) { return !shown[n]; });
    tlEl.classList.toggle('dmo-needleg', need); /* then the legend takes the labels' row (desktop) */
    $$('.dmo-seg', laneSeg).forEach(function (e, i) {
      var s = cur.lane[i], lb = $('.dmo-st', e);
      if (lb) lb.hidden = !s || (s.t1 - s.t0) / cur.dur * laneW < 64;
    });
  }
  function runAt(x) { var R = cur.runs; for (var i = 0; i < R.length; i++) if (x < R[i].t1 || i === R.length - 1) return i; return -1; }
  function updateTimeline(force) {
    var x = clamp(t / cur.dur, 0, 1) * laneW;
    ph.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    veil.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    var si = partAt(t);
    if (si !== lastSeg) { $$('.dmo-seg', laneSeg).forEach(function (e, i) { e.classList.toggle('is-on', i === si); }); lastSeg = si; }
    var ri = runAt(t), run = cur.runs[ri];
    var txt = (run ? run.name : '') + '|' + fmt(t);
    if (txt !== lastTxt || force) {
      lastTxt = txt;
      nowEl.innerHTML = '<i style="--c:var(' + (run ? CVAR[run.name] || '--text-3' : '--text-3') + ')"></i><b>' + esc(run ? run.name : '') + '</b> <b class="dmo-tn">' + fmt(t) + '</b> / ' + fmt(cur.dur) + ' s';
    }
    var aq = Math.round(t * 2) / 2;
    if (aq !== lastAria || force || !playing) {
      lastAria = aq;
      var p = cur.lane[si], pn = p && p.kind !== 'walk' ? pickName(p.k) + ', ' : '';
      bar.setAttribute('aria-valuenow', fmt(t));
      bar.setAttribute('aria-valuetext', fmt(t) + ' s, ' + pn + (run ? run.name : '') + ' in control');
    }
  }
  function seek(x) {
    t = clamp(x, 0, cur.dur);
    ended = t >= cur.dur;
    if (ended) playing = false;
    poseAt(cur, t * cur.fps);
    updateTimeline(true);
    checkPart();
    setPlayUI();
    requestFrame();
  }
  function togglePlay() {
    if (!cur || empty) return;
    if (ended || t >= cur.dur) { t = 0; ended = false; playing = true; }
    else playing = !playing;
    autoDone = true;
    setPlayUI();
    kick();
  }

  function refOn(on) {
    if (!cur) return;
    if (!ghost) ghost = makeGhost();
    ghost.on = on;
    refBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (!on) { ghost.root.visible = false; requestFrame(); return; }
    var ch = cur;
    if (!ch.ref) ghost.root.visible = false;
    getRef(ch).then(function () { if (!dead && cur === ch && ghost.on) { ghost.root.visible = true; poseAt(ch, t * ch.fps); requestFrame(); } }).catch(function () {
      if (!dead) { ghost.on = false; refBtn.setAttribute('aria-pressed', 'false'); flashHint('Could not load the reference.', 4000); }
    });
  }

  /* ------------------------------------------------------------------ render loop */
  var raf = 0, last = 0, inView = false, docVis = !d.hidden, needOne = false, inFrame = false, frames = 0, fi = [], dprDone = !COARSE;
  function kick() { if (!raf && !inFrame && inView && docVis && !dead && !lost && renderer) raf = W.requestAnimationFrame(frame); }
  function requestFrame() { needOne = true; kick(); }
  function frame(now) {
    raf = 0;
    if (dead || lost || !inView || !docVis) { last = 0; return; }
    inFrame = true;
    try {
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      if (last && playing && !dprDone) { fi.push(now - last); if (fi.length >= 60) dprCheck(); }
      last = now;
      if (playing && cur) {
        t += dt;
        if (t >= cur.dur) { t = cur.dur; playing = false; ended = true; setPlayUI(); }
        poseAt(cur, t * cur.fps);
        updateTimeline(false);
        checkPart();
      }
      var moving = stepTween(now);
      var fol = stepFollow(dt || 1 / 60); /* the first frame after a pause or a seek starts the glide; the loop runs on while it moves */
      if (!tween) moving = ctl.update() || moving;
      lightsFollow();
      renderer.render(scene, cam);
      frames++;
      if (!canvas.classList.contains('is-in')) { canvas.classList.add('is-in'); }
      needOne = false;
      if (!raf && (playing || moving || fol || tween)) raf = W.requestAnimationFrame(frame);
      else if (!raf) last = 0;
    } catch (e) { inFrame = false; fail(e); return; }
    inFrame = false;
  }
  function lightsFollow() { /* the key light (and its shadow box) and the fog move with the view target */
    var tg = ctl.target;
    key.position.set(tg.x + key.userData.ox, tg.y + 5.5, tg.z + key.userData.oz);
    key.target.position.copy(tg);
    var cd = cam.position.distanceTo(tg);
    scene.fog.near = cd + 2; scene.fog.far = cd + 11;
  }
  function dprCheck() {
    dprDone = true;
    var s = fi.slice().sort(function (a, b) { return a - b; }), med = s[s.length >> 1];
    if (med > 20 && renderer.getPixelRatio() > 1.5) { dprCap = 1.5; fit(); }
  }
  function fit() {
    var v = $('.dmo-view'), r = v.getBoundingClientRect();
    var want = Math.min(W.devicePixelRatio || 1, dprCap);
    if (want !== renderer.getPixelRatio()) renderer.setPixelRatio(want); /* browser zoom, a move to another screen */
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), pr = renderer.getPixelRatio();
    if (w !== cvW || h !== cvH || pr !== fitPR) { /* resizing the canvas clears it: only when the size really changed */
      cvW = w; cvH = h; fitPR = pr;
      renderer.setSize(cvW, cvH, false);
      cam.aspect = cvW / cvH; cam.updateProjectionMatrix();
    }
    layoutTimeline();
    if (cur) updateTimeline(true);
    requestFrame();
  }
  function watchDPR() {
    try {
      var mq = W.matchMedia('(resolution: ' + (W.devicePixelRatio || 1) + 'dppx)');
      var h = guard(function () { mq.removeEventListener('change', h); fit(); watchDPR(); });
      mq.addEventListener('change', h);
    } catch (e) { /* optional */ }
  }
  function setKeyLight(ch) { /* key light from the robot's front-left, above (fixed per chain) */
    var a = (ch.yaw0 + 50) * DEG;
    key.userData.ox = Math.cos(a) * 3.2; key.userData.oz = -Math.sin(a) * 3.2;
  }

  /* ------------------------------------------------------------------ wiring */
  function wire() {
    chips.forEach(function (c) { c.disabled = false; c.addEventListener('click', guard(onChip)); });
    playBtn.disabled = false; shuffleBtn.disabled = false; refBtn.disabled = false;
    resetBtns.forEach(function (b) { b.disabled = false; b.addEventListener('click', guard(resetView)); });
    playBtn.addEventListener('click', guard(togglePlay));
    shuffleBtn.addEventListener('click', guard(shuffle));
    refBtn.addEventListener('click', guard(function () { refOn(refBtn.getAttribute('aria-pressed') !== 'true'); }));
    var space = function (e) { if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); togglePlay(); return true; } return false; };
    canvas.addEventListener('keydown', guard(function (e) {
      if (space(e)) return;
      var k = e.key, da = 0, de = 0, zr = 1;
      if (k === 'ArrowLeft') da = -15; else if (k === 'ArrowRight') da = 15; else if (k === 'ArrowUp') de = 5; else if (k === 'ArrowDown') de = -5;
      else if (k === '+' || k === '=') zr = 1 / 1.15; else if (k === '-' || k === '_') zr = 1.15; else return;
      e.preventDefault();
      orbitBy(da, de, zr);
    }));
    bar.setAttribute('role', 'slider');
    bar.setAttribute('tabindex', '0');
    bar.setAttribute('aria-label', 'Elapsed time');
    bar.setAttribute('aria-valuemin', '0');
    bar.addEventListener('keydown', guard(function (e) {
      if (space(e) || !cur || empty) return;
      var k = e.key, x = null;
      if (k === 'ArrowRight' || k === 'ArrowUp') x = t + 1; else if (k === 'ArrowLeft' || k === 'ArrowDown') x = t - 1;
      else if (k === 'PageUp') x = t + 5; else if (k === 'PageDown') x = t - 5; else if (k === 'Home') x = 0; else if (k === 'End') x = cur.dur;
      if (x !== null) { e.preventDefault(); seek(x); }
    }));
    var drag = false, wasPlaying = false;
    var at = function (e) { var r = bar.getBoundingClientRect(); return (e.clientX - r.left) / Math.max(1, r.width) * cur.dur; };
    lanes.addEventListener('pointerdown', guard(function (e) {
      if (!cur || empty || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag = true; wasPlaying = playing; playing = false;
      try { lanes.setPointerCapture(e.pointerId); } catch (x) { /* capture is optional */ }
      seek(at(e)); e.preventDefault();
    }));
    lanes.addEventListener('pointermove', guard(function (e) { if (drag) seek(at(e)); }));
    var up = guard(function () { if (!drag) return; drag = false; if (wasPlaying && t < cur.dur) { playing = true; setPlayUI(); kick(); } });
    lanes.addEventListener('pointerup', up);
    lanes.addEventListener('pointercancel', up);
    d.addEventListener('visibilitychange', function () { docVis = !d.hidden; last = 0; if (docVis) { if (lost) armLost(); kick(); } });
    var ro1 = new W.ResizeObserver(guard(fit)), ro2 = new W.ResizeObserver(guard(function () { layoutTimeline(); if (cur) updateTimeline(true); }));
    ro1.observe($('.dmo-view')); ro2.observe(bar);
    var io = new W.IntersectionObserver(guard(function (es) {
      var e = es[es.length - 1];
      inView = e.isIntersecting;
      if (inView) { last = 0; requestFrame(); }
      if (!autoDone && e.intersectionRatio >= 0.5 && cur && !playing && !empty) { autoDone = true; playing = true; ended = false; setPlayUI(); kick(); }
    }), { threshold: [0, 0.5] });
    io.observe($('.dmo-view'));
    obs = [ro1, ro2, io];
    watchDPR();
  }
  function guard(fn) { return function () { if (dead) return; try { return fn.apply(this, arguments); } catch (e) { fail(e); } }; }

  /* ------------------------------------------------------------------ boot / fail */
  function boot() {
    if (!probeGL()) { fail('no webgl2'); return; }
    S.state = 'loading'; S.t0 = performance.now();
    var def = null;
    /* three.js, and (once the manifest is in) the robot and the default chain, all in parallel */
    var pThree = loadScript(THREE_SRC);
    var pData = getJSON(MEDIA + 'manifest.json?v=' + VER).then(function (m) {
      M = m;
      def = offered(M['default']) ? M['default'] : ['DBU', 'UDB', 'UB'].filter(offered)[0] || Object.keys(M.chains).filter(offered)[0];
      if (!def) throw new Error('no chain');
      return Promise.all([getBuf(M.robot), getChain(def)]);
    });
    Promise.all([pThree, pData]).then(function (r) {
      if (dead) return null;
      if (!W.__demoTHREE) throw new Error('three missing');
      T = W.__demoTHREE;
      qa = new T.Quaternion(); qb = new T.Quaternion(); qj = new T.Quaternion(); v3 = new T.Vector3();
      tgt = new T.Vector3(); vel = new T.Vector3(); goal = new T.Vector3();
      return parseGLB(r[1][0]).then(function (gltf) { return [gltf, r[1][1]]; });
    }).then(tick).then(function (r) {
      if (dead || !r) return null;
      setup(r[0]);
      grabUI();
      var v = $('.dmo-view').getBoundingClientRect();
      cvW = Math.max(1, Math.round(v.width)); cvH = Math.max(1, Math.round(v.height));
      renderer.setSize(cvW, cvH, false); fitPR = renderer.getPixelRatio(); cam.aspect = cvW / cvH; cam.updateProjectionMatrix();
      apply(r[1], false);
      lightsFollow();
      return tick(r);
    }).then(function (r) {
      if (dead || !r) return null;
      /* compile the shaders off the main thread where the browser can (KHR_parallel_shader_compile) before the first frame */
      var par = renderer.compileAsync && gl.getExtension('KHR_parallel_shader_compile'); /* without it three.js warns and compiles on the first frame anyway */
      return (par ? renderer.compileAsync(scene, cam).catch(function () { return null; }) : Promise.resolve()).then(function () { return r; });
    }).then(function (r) {
      if (dead || !r) return;
      wire();
      renderChips(); setPlayUI();
      noteEl.hidden = true; hintEl.textContent = HINT; hintEl.hidden = false;
      root.classList.add('dmo-live');
      S.state = 'ready'; S.tReady = performance.now() - S.t0;
      if (root.hasAttribute('data-dmo-test')) testHook();
      requestFrame();
    }).catch(fail);
  }
  function fail(e) {
    if (dead) return;
    dead = true;
    var started = S.state === 'ready', hadFocus = board.contains(d.activeElement);
    S.state = 'fail'; S.err = String((e && e.message) || e);
    try { if (raf) W.cancelAnimationFrame(raf); raf = 0; } catch (x) { /* nothing */ }
    [deb, fadeT, hintT, lostT].forEach(function (x) { clearTimeout(x); });
    obs.forEach(function (o) { try { o.disconnect(); } catch (x) { /* nothing */ } });
    try { if (ctl) ctl.dispose(); } catch (x) { /* nothing */ }
    try { if (renderer) { renderer.dispose(); if (!lost && gl && !gl.isContextLost()) renderer.forceContextLoss(); } } catch (x) { /* nothing */ } /* a context already lost: nothing to release */
    renderer = scene = cam = ctl = robot = ghost = world = sceneGroup = boxMesh = canvas = gl = null; cache = []; cur = null; obs = [];
    try { board.innerHTML = markup; } catch (x) { /* nothing */ }
    root.setAttribute('data-dmo-play', PLAY0); /* the restored markup's own button state */
    root.classList.remove('dmo-live', 'dmo-empty');
    root.classList.add('dmo-fail');
    var note = $('.dmo-note');
    if (note && S.err !== 'no webgl2') note.textContent = started ? 'The 3D view stopped.' : 'The 3D view could not load.';
    if (hadFocus) { var h2 = d.getElementById('compose-h'); if (h2) { h2.setAttribute('tabindex', '-1'); try { h2.focus({ preventScroll: true }); } catch (x) { /* nothing */ } } }
  }

  /* ------------------------------------------------------------------ test hook (only with data-dmo-test) */
  function testHook() {
    W.__dmoTest = {
      S: S,
      state: function () { return { state: S.state, err: S.err, id: cur && cur.id, t: t, dur: cur && cur.dur, playing: playing, ended: ended, empty: empty, picks: picks.join(''), frames: renderer ? renderer.info.render.frame : -1, inView: inView, orbited: orbited, dpr: renderer && renderer.getPixelRatio(), canvas: canvas && [canvas.width, canvas.height], calls: renderer && renderer.info.render.calls, tris: renderer && renderer.info.render.triangles, requests: S.requests.slice(), bytes: S.bytes, tReady: S.tReady, ghost: !!(ghost && ghost.on && ghost.root.visible), part: cur ? partAt(t) : -1, tween: !!tween, lost: lost, wordmark: S.wordmark, glides: S.glides || 0, cuts: S.cuts || 0, hint: hintEl && hintEl.textContent }; },
      frames: function () { return renderer.info.render.frame; },
      seek: function (x) { seek(x); return t; },
      play: function () { if (!playing) togglePlay(); return playing; },
      pause: function () { playing = false; setPlayUI(); return t; },
      pick: function (id) { setPicks(id.split(''), false, true); return picks.join(''); },
      view: function (az, el, dist) { userMoved(); lockPolar(false); camFrom(ctl.target.clone(), cur.yaw0 + az, el, dist); ctl.update(); requestFrame(); return 1; },
      lane: function () { return cur.lane.map(function (p) { return { k: p.k, t0: p.t0, t1: p.t1, kind: p.kind, x: p.x, cs: p.cs, el: p.el, dist: p.dist, normal: p.normal }; }); },
      sup: function (f) { return supAt(cur, f); },
      /* world positions (MuJoCo frame, metres, with the chain origin added back) of the named bodies at frame f */
      fk: function (f, names) {
        poseAt(cur, f); world.updateMatrixWorld(true);
        var o = cur.h.origin || [0, 0, 0], v = new T.Vector3(), out = {};
        names.forEach(function (nm) { var b = bodies[nm]; if (!b) { out[nm] = null; return; } b.getWorldPosition(v); world.worldToLocal(v); out[nm] = [v.x + o[0], v.y + o[1], v.z + o[2]]; });
        poseAt(cur, t * cur.fps); return out;
      },
      box: function (f) { poseAt(cur, f); var p = boxMesh.position, o = cur.h.origin; var r = [p.x + o[0], p.y + o[1], p.z + o[2]]; poseAt(cur, t * cur.fps); return r; },
      bench: function (nf, js) { /* full frame cost incl. the GPU (pose + render + 1-pixel readPixels), or JS only */
        var px = new Uint8Array(4), out = [];
        for (var k = 0; k < nf; k++) {
          var c0 = performance.now();
          poseAt(cur, (k / nf) * (cur.n - 1)); updateTimeline(false);
          if (!js) { renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
          out.push(performance.now() - c0);
        }
        out.sort(function (a, b) { return a - b; });
        poseAt(cur, t * cur.fps); requestFrame();
        return { n: nf, median: +out[nf >> 1].toFixed(3), p95: +out[Math.floor(nf * 0.95)].toFixed(3), max: +out[nf - 1].toFixed(3) };
      },
      cam: function () { var o = sph(); return { dist: +o.r.toFixed(4), az: +o.a.toFixed(3), el: +o.e.toFixed(3), target: ctl.target.toArray(), yaw0: cur.yaw0, origin: cur.h.origin }; },
      manifest: function () { return M; },
      chips: function () { return chips.map(function (c) { return { k: c.getAttribute('data-k'), on: c.classList.contains('is-on'), dis: c.getAttribute('aria-disabled') === 'true', title: c.getAttribute('title') || '', n: $('.dmo-n', c).textContent }; }); },
      gl: function () { var x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); },
      lose: function () { var x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); W.__dmoLose = x; return 1; },
      restore: function () { W.__dmoLose.restoreContext(); return 1; },
      fail: function () { fail('test'); return S.state; },
      /* the poster still: the default chain at frame 0 in its first view, rendered at w x h device pixels (PNG data URL) */
      poster: function (w, h) {
        var pr = renderer.getPixelRatio(), ow = cvW, oh = cvH;
        playing = false; ended = false; t = 0; orbited = false; setHot();
        renderer.setPixelRatio(1); renderer.setSize(w, h, false); cvW = w; cvH = h; cam.aspect = w / h; cam.updateProjectionMatrix();
        poseAt(cur, 0); world.updateMatrixWorld(true); initView(cur, false); lightsFollow();
        renderer.render(scene, cam);
        var url = canvas.toDataURL('image/png');
        cvW = ow; cvH = oh; fitPR = 0; renderer.setPixelRatio(pr); fit(); setPlayUI(); updateTimeline(true);
        return url;
      }
    };
  }

  /* ------------------------------------------------------------------ start: wait until the block is near */
  try {
    if (!('IntersectionObserver' in W) || !('ResizeObserver' in W) || !W.Promise || !W.TextDecoder) { root.classList.remove('dmo-js'); return; } /* the markup stays */
    var near = new W.IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { near.disconnect(); try { boot(); } catch (e) { fail(e); } return; }
    }, { rootMargin: '600px 0px 600px 0px' });
    near.observe(board);
  } catch (e) { fail(e); }
})();
