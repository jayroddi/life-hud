/* Kronos FUI + Obsidian brain. Real data only: data/kronos.json (built from kronos-v3 + the old site's public json)
   and data/brain-layout.json (the real obsidian graph, 5,659 anonymous nodes / 5,871 links, laid out in 2d).
   Nothing personal is invented. Sample data (now playing) is labeled sample. */
(() => {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const SHOT = Q.get('shot') === '1';
  /* ?rec=1: deterministic clock for video capture, the recorder calls __fuiStep(ms) instead of rAF */
  const REC = Q.get('rec') === '1'; let recT = 0; const recBase = Date.now();
  const NOW = () => (REC ? recT : performance.now());
  /* null-safe lookup: if the html and js on screen are ever from different deploys (a cached fui.js against a newer index.html) a missing id must never abort init.
     it hands back a detached element so every `$('x').textContent = ...` is a harmless no-op. (the real fix is the ?v= build stamp on fui.js / fui.css in index.html) */
  const $ = id => document.getElementById(id) || document.createElement('div');
  const root = document.documentElement;
  if (SHOT) root.classList.add('shot');
  const DPR = Math.min(2, Math.max(1, devicePixelRatio || 1)) * (Q.get('dpr') ? +Q.get('dpr') / (devicePixelRatio || 1) : 1);
  /* canvas backing scale. inside the locked (scaled) dashboard the canvases are drawn in stage px and shrunk by --scale, so the backing
     store follows devicePixelRatio x scale (one canvas px per device px) instead of a fixed 2x: on the open Duo that is far fewer pixels to fill */
  const DPR0 = SHOT ? 2 : Math.min(2, devicePixelRatio || 1);
  let dpr = DPR0;
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const md = s => String(s || '').slice(5).replace('-', '.');
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* browser back and the iOS edge-swipe close the topmost full-screen overlay instead of leaving the site.
     opening one pushes a same-url history state; closing via ESC, the close button or the backdrop calls
     history.back() so the extra entry does not pile up. popstate from the browser closes the top overlay.
     a lock plus a short back-queue prevent double pops and loops. reload lands on the normal hud. */
  const OV_KEY = 'hudOv';
  const ovStack = [];
  const ovClosers = {};
  let ovIgnore = 0, ovBackQ = 0, ovBacking = false;
  if (history.state && history.state[OV_KEY]) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  function ovPush(id) {
    if (ovStack.includes(id)) return;
    ovStack.push(id);
    try { history.pushState({ [OV_KEY]: id }, '', location.pathname + location.search); } catch (e) {}
  }
  function ovKickBack() {
    if (ovBacking || ovBackQ <= 0) return;
    ovBacking = true;
    try { history.back(); } catch (e) { ovBacking = false; ovBackQ = 0; ovIgnore = 0; }
  }
  function ovDismiss(id) {
    const i = ovStack.lastIndexOf(id);
    if (i < 0) return;
    ovStack.splice(i, 1);
    ovIgnore++;
    ovBackQ++;
    ovKickBack();
  }
  addEventListener('popstate', () => {
    if (ovIgnore > 0) {
      ovIgnore--;
      ovBackQ = Math.max(0, ovBackQ - 1);
      ovBacking = false;
      ovKickBack();
      return;
    }
    if (!ovStack.length) return;
    const id = ovStack.pop();
    const fn = ovClosers[id];
    if (fn) fn();
  });

  /* ---------- theme: follows the system, no in-page toggle, leftover saved choices are cleared ---------- */
  let COL = {};
  function readColors() {
    const s = getComputedStyle(root); const g = n => s.getPropertyValue(n).trim();
    COL = { bg: g('--bg'), ink: g('--ink'), ink2: g('--ink2'), teal: g('--teal'), teal2: g('--teal2'), gold: g('--gold'), goldtxt: g('--goldtxt'), line: g('--line'), line2: g('--line2'), panel: g('--panel'), light: root.dataset.theme === 'light' };
  }
  function applySystemTheme() {
    try { localStorage.removeItem('kronos-fui-theme'); } catch (e) {}
    const t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    const changed = root.dataset.theme !== t;
    root.dataset.theme = t;
    readColors();
    if (changed) { drawGrid(); redrawStatic(); }
  }
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', applySystemTheme);

  /* ---------- wireframe grid with + crosshairs ---------- */
  const stage = $('stage'), gridC = $('grid'), gctx = gridC.getContext('2d');
  /* the 1180x820 stage is contain-fitted into the layout viewport minus safe-area insets and centered with flex.
     it should never need panning; recenter remains a safety net if the document still overflows. */
  let userPan = false;
  function isStandaloneApp() { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch (e) { return false; } }
  function bigScreen() {
    const de = document.documentElement, vv = window.visualViewport;
    return Math.max(Math.min(de.clientWidth || 0, de.clientHeight || 0), Math.min(innerWidth || 0, innerHeight || 0), vv ? Math.min(vv.width, vv.height) : 0, Math.min(screen.width, screen.height)) >= 540;
  }
  /* re-evaluated (not a const): if the head script missed standalone, fui.js adds html.lock itself */
  /* phones: both sides < 540 in every reading (rotation never flips the class) */
  function isPhone() { return !bigScreen(); }
  /* touch tablets / foldables in a browser tab lock to the screen like the home-screen app (primary pointer coarse = no mouse) */
  function isTouchScreen() { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function ensureLock() {
    const de = document.documentElement;
    if (!de.classList.contains('lock') && (isStandaloneApp() || isTouchScreen()) && bigScreen()) {
      de.classList.add('lock');
      const m = document.querySelector('meta[name=viewport]');
      if (m) m.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    }
    return de.classList.contains('lock');
  }
  let LOCK = ensureLock();
  function recenter(force) {
    if (ensureLock() || document.documentElement.classList.contains('flow')) { try { scrollTo(0, 0); } catch (e) {} return; }
    if (!force && userPan) return;
    const de = document.documentElement, mx = Math.max(0, de.scrollWidth - de.clientWidth), my = Math.max(0, de.scrollHeight - de.clientHeight);
    try { scrollTo(Math.round(mx / 2), Math.round(my / 2)); } catch (e) { /* never let positioning break the dashboard */ }
    if (force) userPan = false;
  }
  const DESIGN_W = 1180, DESIGN_H = 820, SCALE_CAP = 1920 / 1180;
  /* skip refits while pinch-zoomed. the old guard (visualViewport.width vs innerWidth) failed on iOS, where
     innerWidth often tracks the visual viewport, so fitStage shrank the stage and cancelled the zoom.
     visualViewport.scale is the signal, but WebKit with width=1180 reports the initial layout scale (~device/1180)
     at rest, not 1, so compare against the rest scale captured after an unzoomed fit. also skip viewport-meta
     rewrites, which would reset zoom. */
  let restScale = 0;
  function pinchedZoom() {
    if (ensureLock()) return false;
    const vv = window.visualViewport;
    if (!vv) return false;
    if (vv.scale > 1.01) return true;
    const base = restScale || 1;
    return vv.scale > base * 1.01;
  }
  /* recompute contain-scale after rotate / resize / toolbar changes. also flip the viewport meta so a
     landscape load that rotates to portrait gets the same width=1180 layout as a portrait-first load.
     size from the layout viewport (documentElement.clientWidth/Height) minus env(safe-area-inset-*);
     when not pinch-zoomed, also contain-fit to a smaller visual viewport (browser toolbars).
     scale = min(availW/1180, availH/820, 1920/1180). */
  /* locked home-screen dashboard (Duo / tablets): fill the safe area exactly instead of contain-scaling a fixed 1180x820 box.
     box = viewport minus safe-area insets minus an equal margin on every side. the stage is re-laid-out at that box's aspect
     (graph flexes, 4x3 grid stretches) and only a gentle uniform scale k is applied for type / fine detail:
     k = min(boxW/1180, boxH/820) so text is never smaller than the old contain fit and nothing overflows.
     iOS landscape may draw its status-bar column on the right while reporting safe-area-inset-right 0: reserve that strip. */
  const LOCK_M = 8, STRIP = Math.max(0, +(Q.get('strip') || 0)); /* status column floats over the dash: no reserved strip unless ?strip=N */
  function lockInsets() {
    const p = document.getElementById('sai'), cs = p ? getComputedStyle(p) : null;
    const g = k => cs ? parseFloat(cs[k]) || 0 : 0;
    return { t: g('paddingTop'), r: g('paddingRight'), b: g('paddingBottom'), l: g('paddingLeft') };
  }
  function orientLandscape() {
    try { if (screen.orientation && screen.orientation.type) return screen.orientation.type.indexOf('landscape') === 0; } catch (e) {}
    try { return matchMedia('(orientation: landscape)').matches; } catch (e) { return innerWidth > innerHeight; }
  }
  function probeH(id) { const p = document.getElementById(id); return p ? p.getBoundingClientRect().height : 0; }
  let lockReads = '', refitCount = 0;
  let visLog = '';   /* iOS coax log: which trick ran, innerHeight before -> after */
  /* The VISIBLE area is what iOS actually shows. After a rotation on the Duo every real viewport reading
     (inner / client / visualViewport / dvh / svh) can be short (587 of 669) while lvh and a forced-lvh root still say 669.
     So: take the visible readings; use the largest only among those that agree. lvh/root are logged but never used to grow past the visible area. */
  function lockView() {
    const de = document.documentElement, vv = window.visualViewport;
    const vis = [['inner', innerWidth, innerHeight], ['client', de.clientWidth, de.clientHeight]];
    if (vv && !(vv.scale > 1.01)) vis.push(['vv', vv.width + (vv.offsetLeft || 0), vv.height + (vv.offsetTop || 0)]);
    const root = document.getElementById('lock-root'); const rr = root ? root.getBoundingClientRect() : null;
    const land = orientByViewport(vis);
    const wAg = vis.filter(c => (c[1] > c[2]) === land).map(c => c[1]);
    const w = wAg.length ? Math.max.apply(null, wAg) : Math.max(innerWidth, 1);
    for (const id of ['vp-dvh', 'vp-svh']) { const h = probeH(id); if (h > 0) vis.push([id.slice(3), w, h]); }
    const info = [];
    if (rr && rr.width > 0) info.push(['root', rr.width, rr.height]);
    const lvh = probeH('vp-probe'); if (lvh > 0) info.push(['lvh', w, lvh]);
    const ok = vis.filter(c => c[1] > 0 && c[2] > 0 && (c[1] > c[2]) === land);
    const use = ok.length ? ok : vis.filter(c => c[1] > 0 && c[2] > 0);
    /* visible height = the largest visible reading (iOS can report one of them short on first paint), but never an lvh/root value */
    const h = Math.max.apply(null, use.map(c => c[2]));
    const uw = Math.max.apply(null, use.map(c => c[1]));
    const hs = use.map(c => c[2]); const hmin = Math.min.apply(null, hs);
    const chosen = use.find(c => c[2] === h);
    lockReads = vis.concat(info).map(c => c[0].slice(0, 3) + Math.round(c[1]) + 'x' + Math.round(c[2]) + (ok.indexOf(c) < 0 && vis.indexOf(c) >= 0 ? '!' : '') + (c === chosen ? '*' : '')).join(' ') + (land ? ' L' : ' P')
      + (h - hmin > 2 ? ' split' + Math.round(hmin) + '/' + Math.round(h) : '');
    /* full-height layer: iOS can leave the layout viewport short (587) while the painted surface is the full screen (669, = 100lvh).
       when allowed, fit to lvh so content draws into the painted band. switch: ?full=0|1 or a tap on the debug panel (stored in localStorage). */
    fullState = 'off';
    if (!fullMode) fullState = 'disabled';
    else if (land && lvh > h + 4 && lvh <= h * 1.3) { fullState = 'ON ' + Math.round(h) + '>' + Math.round(lvh); h2 = lvh; }
    else fullState = 'idle';
    /* portrait-only extension: in open-screen portrait a reload leaves the visible height at 869 while lvh is 951
       (shortfall 82 = top inset). Fit portrait to lvh when lvh is taller by >4px and <=30%. Landscape untouched. */
    pfullState = 'idle';
    if (!land && !pfullMode) pfullState = 'disabled';
    else if (!land && lvh > h + 4 && lvh <= h * 1.3) { pfullState = Math.round(h) + '>' + Math.round(lvh); return { w: uw, h: lvh }; }
    return { w: uw, h: fullState.indexOf('ON') === 0 ? lvh : h };
  }
  let pfullMode = false, pfullState = 'idle';   /* default OFF: on the Duo iOS clips open-portrait drawing at 869 too */
  try { const qp = Q.get('pfull'); if (qp === '0' || qp === '1') localStorage.setItem('hud-pfull', qp); pfullMode = localStorage.getItem('hud-pfull') === '1'; } catch (e) {}
  let fullMode = false, fullState = 'idle', h2 = 0;   /* default OFF: on the Duo iOS clips at 587 even with the full-height layer */
  try { const qf = Q.get('full'); if (qf === '0' || qf === '1') localStorage.setItem('hud-full', qf); fullMode = localStorage.getItem('hud-full') === '1'; } catch (e) {}
  function orientByViewport(vis) {
    /* orientation from the viewport itself when it's clearly one or the other; screen.orientation only as tiebreak */
    const v = vis[0];
    if (Math.abs(v[1] - v[2]) > 40) return v[1] > v[2];
    return orientLandscape();
  }

  /* iOS standalone sometimes leaves the visible viewport short after a rotation (951x587 instead of 951x669).
     After orientationchange, on the settle timers, try known nudges one at a time and log innerHeight before -> after. */
  const coaxLog = [];
  let coaxStep = 0;
  function visibleShort() {
    const lvh = probeH('vp-probe');
    return innerWidth > innerHeight && lvh > 0 && innerHeight < lvh - 4;
  }
  function iosCoax(ms) {
    try {
      if (!ensureLock() || !visibleShort()) { coaxStep = 0; return; }
      const before = innerHeight;
      const tricks = [
        ['a-meta', () => { const m = document.querySelector('meta[name=viewport]'); if (!m) return; const c = m.getAttribute('content'); m.setAttribute('content', c + ', height=device-height'); void document.documentElement.offsetHeight; m.setAttribute('content', c); }],
        ['b-scroll', () => { const de = document.documentElement; scrollTo(0, 0); if (document.scrollingElement) document.scrollingElement.scrollTop = 0; de.style.overflow = 'visible'; void de.offsetHeight; de.style.overflow = ''; }],
        ['c-htmlh', () => { const de = document.documentElement; const lvh = probeH('vp-probe'); de.style.height = lvh + 'px'; void de.offsetHeight; de.style.height = ''; }],
        ['d-root', () => { const r = document.getElementById('lock-root'); if (!r) return; r.style.display = 'none'; void r.offsetHeight; r.style.display = ''; }],
      ];
      const t = tricks[coaxStep % tricks.length]; coaxStep++;
      t[1]();
      const after = innerHeight;
      coaxLog.push(t[0] + '@' + ms + ':' + Math.round(before) + '>' + Math.round(after));
      if (coaxLog.length > 6) coaxLog.shift();
    } catch (e) { coaxLog.push('coax err'); }
  }

  const lockH = { w: 0, h: 0 };
  function fitLock() {
    const de = document.documentElement, vv = window.visualViewport;
    /* drop anything set by an earlier (portrait) fit before measuring again */
    const slot0 = document.getElementById('stage-slot');
    if (slot0) { slot0.style.width = slot0.style.height = ''; }
    stage.style.width = stage.style.height = stage.style.transform = '';
    /* fill the whole screen: use the largest layout-viewport reading (iOS standalone can report one of them short),
       ignore safe-area insets (the Duo status column floats over the right edge), equal LOCK_M margin on all four sides */
    const vw = lockView().w; let vh = lockView().h;
    /* safari's toolbar collapsing / expanding (scroll, tap) only changes the height: at the same width a toolbar-sized change (< 160px)
       keeps the tallest height seen, so the locked dashboard never rescales with the toolbar; rotation / unfold re-measures */
    if (lockH.w === vw && Math.abs(vh - lockH.h) < 160) vh = Math.max(vh, lockH.h);
    lockH.w = vw; lockH.h = vh;
    const land = vw > vh;
    const l = 0, t = 0, b = 0, r = land ? STRIP : 0;
    const x = l + LOCK_M, y = t + LOCK_M;
    const bw = Math.max(1, vw - l - r - 2 * LOCK_M), bh = Math.max(1, vh - t - b - 2 * LOCK_M);
    const k = Math.min(bw / DESIGN_W, bh / DESIGN_H, SCALE_CAP);
    const sw = bw / k, sh = bh / k;
    dpr = SHOT ? DPR0 : clamp(Math.round((devicePixelRatio || 1) * k * 4) / 4, 1, 2);
    de.style.setProperty('--scale', String(k));
    de.style.setProperty('--sw', sw + 'px'); de.style.setProperty('--sh', sh + 'px');
    de.style.setProperty('--lock-top', y + 'px'); de.style.setProperty('--lock-left', x + 'px');
    const slot = document.getElementById('stage-slot');
    if (slot) { slot.style.width = bw + 'px'; slot.style.height = bh + 'px'; slot.style.maxWidth = 'none'; slot.style.maxHeight = 'none'; }
    stage.style.width = sw + 'px'; stage.style.height = sh + 'px';
    document.body.style.minHeight = '';
    const f = document.getElementById('stage-frame');
    if (f) { f.style.top = '0'; f.style.left = '0'; f.style.width = sw + 'px'; f.style.height = sh + 'px'; }
    de.dataset.fit = [Math.round(x), Math.round(y), Math.round(bw), Math.round(bh), k.toFixed(3), r].join(',');
    if (fullState.indexOf('ON') === 0 || pfullState.indexOf('>') > 0) { de.style.setProperty('--lock-h', vh + 'px'); de.classList.add('lockhfull'); }
    else { de.classList.remove('lockhfull'); de.style.removeProperty('--lock-h'); }
    drawDuoFrame(x, y, bw, bh);
    fitLife();
  }
  /* rounded rectangle in screen px, same radius on every corner. the status pill floats over the top-right;
     the border continues around it (no inward cutout). --notch-w still only pads the header clock clear of the pill. */
  function drawDuoFrame(x, y, w, h) {
    const de = document.documentElement, p = document.getElementById('duo-frame-p');
    if (!p || !Object.keys(COL).length) return;
    const cs = getComputedStyle(de), px = n => parseFloat(cs.getPropertyValue(n)) || 0;
    const R = Math.max(0, px('--duo-radius') - LOCK_M);
    p.setAttribute('d', framePath(x, y, w, h, R, R, R, R));
    de.classList.add('lockfill');
    ensureFrameGrid(p);
    drawDuoGrid(x, y, w, h);
  }
  /* rounded rect path; top corners use (rx, ryT), bottom corners (rx, ryB): elliptical when an edge is inset more (home indicator) */
  function framePath(x, y, w, h, rxT, ryT, rxB, ryB) {
    const x2 = x + w, y2 = y + h, f = n => Math.round(n * 100) / 100;
    const a = (rx, ry, ex, ey) => ' A' + f(rx) + ' ' + f(ry) + ' 0 0 1 ' + f(ex) + ' ' + f(ey);
    return 'M' + f(x + rxT) + ' ' + f(y) + ' H' + f(x2 - rxT) + a(rxT, ryT, x2, y + ryT)
      + ' V' + f(y2 - ryB) + a(rxB, ryB, x2 - rxB, y2) + ' H' + f(x + rxB) + a(rxB, ryB, x, y2 - ryB) + ' V' + f(y + ryT) + a(rxT, ryT, x + rxT, y) + ' Z';
  }
  function ensureFrameGrid(p) {
    if (document.getElementById('duo-grid')) return;
    const cv = document.createElement('canvas'); cv.id = 'duo-grid'; cv.setAttribute('aria-hidden', 'true'); p.ownerSVGElement.parentNode.insertBefore(cv, p.ownerSVGElement);
  }

  /* ---------- phone flow (html.flow) ----------
     home-screen app: dashed frame 8px inside the physical screen on all four sides, symmetric, concentric with its corners (--screen-r - 8);
     it runs around the home indicator. content box = frame inset by FLOW_G, pushed past the
     status bar / dynamic island / landscape side insets; its own corners are rounded just enough to stay inside the frame.
     safari: same layout, square frame at the viewport edge. portrait = 2 columns, landscape = 4. */
  const FLOW_M = LOCK_M, FLOW_G = 6;
  function cornerFit(px0, py0, cx, cy, a, b, sx, sy) {
    /* smallest circular radius r so the content corner at (px0, py0) (pointing sx, sy) stays inside the ellipse quadrant (cx, cy, a, b) */
    if (a <= 0 || b <= 0) return 0;
    for (let r = 0; r <= Math.max(a, b); r += .5) {
      const ox = px0 - sx * r, oy = py0 - sy * r; let ok = true;
      for (let i = 0; i <= 8 && ok; i++) {
        const t = i / 8 * Math.PI / 2, qx = ox + sx * r * Math.cos(t), qy = oy + sy * r * Math.sin(t);
        const dx = (qx - cx) * sx, dy = (qy - cy) * sy;
        if (dx > 0 && dy > 0 && (dx / a) ** 2 + (dy / b) ** 2 > 1.0001) ok = false;
      }
      if (ok) return r;
    }
    return Math.max(a, b);
  }
  const flowH = { w: 0, h: 0 };
  function fitFlow() {
    const de = document.documentElement, vv = window.visualViewport, sa = isStandaloneApp();
    de.classList.remove('lock', 'lockfill', 'lockhfull'); de.classList.add('flow'); de.classList.toggle('flowsa', sa);
    const meta = document.querySelector('meta[name=viewport]');
    const want = sa ? 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' : 'width=device-width, initial-scale=1, viewport-fit=cover';
    if (meta && meta.getAttribute('content') !== want) meta.setAttribute('content', want);
    if (vv && vv.scale > 1.01) return;   /* safari pinch-zoom: keep the current layout */
    const vw = Math.round(vv ? vv.width : (de.clientWidth || innerWidth));
    let vh = Math.round(vv ? vv.height : (de.clientHeight || innerHeight));
    /* in-app browsers (threads, instagram) and safari slide their toolbars in and out, which only changes the height. at the same width a
       toolbar-sized change (< 160px) keeps the tallest height seen, so the hero, the frame and the module grid never resize or jump with
       the toolbar; a width change (rotation, unfold, split view) or a big height change re-measures from scratch */
    if (flowH.w === vw && Math.abs(vh - flowH.h) < 160) vh = Math.max(vh, flowH.h);
    flowH.w = vw; flowH.h = vh;
    const ins = lockInsets(), cs = getComputedStyle(de);
    /* rounded-screen devices always report a bottom inset in standalone (home indicator); home-button phones get a square frame */
    const rounded = sa && ins.b > 0, SR = rounded ? parseFloat(cs.getPropertyValue('--screen-r')) || 0 : 0;
    const iT = FLOW_M, iL = FLOW_M, iR = FLOW_M, iB = FLOW_M;
    const fx = iL, fy = iT, fw = vw - iL - iR, fh = vh - iT - iB;
    const rxT = Math.max(0, SR - iL), ryT = Math.max(0, SR - iT), rxB = Math.max(0, SR - iL), ryB = Math.max(0, SR - iB);
    const x0 = Math.max(fx + FLOW_G, ins.l), y0 = Math.max(fy + FLOW_G, ins.t), x1 = Math.min(fx + fw - FLOW_G, vw - ins.r), y1 = fy + fh - FLOW_G;
    const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0), land = cw > ch;
    /* inner ellipses = frame arcs inset by FLOW_G, same centers */
    const iaT = Math.max(0, rxT - FLOW_G), ibT = Math.max(0, ryT - FLOW_G), iaB = Math.max(0, rxB - FLOW_G), ibB = Math.max(0, ryB - FLOW_G);
    const tl = cornerFit(x0, y0, fx + rxT, fy + ryT, iaT, ibT, -1, -1), tr = cornerFit(x1, y0, fx + fw - rxT, fy + ryT, iaT, ibT, 1, -1);
    const br = cornerFit(x1, y1, fx + fw - rxB, fy + fh - ryB, iaB, ibB, 1, 1), bl = cornerFit(x0, y1, fx + rxB, fy + fh - ryB, iaB, ibB, -1, 1);
    const cols = land ? 4 : 2;
    de.classList.toggle('flowport', !land);
    const hero = Math.round(land ? Math.min(ch * .62, cw * .42) : Math.max(250, Math.min(cw * .86, ch * .44)));
    const row = Math.round(Math.max(140, Math.min(190, cw / cols * (land ? .84 : .96))));
    const st = de.style;
    st.setProperty('--scale', '1'); st.setProperty('--sw', cw + 'px'); st.setProperty('--sh', ch + 'px');
    st.setProperty('--fl-x', x0 + 'px'); st.setProperty('--fl-y', y0 + 'px'); st.setProperty('--fl-w', cw + 'px'); st.setProperty('--fl-h', ch + 'px');
    st.setProperty('--fl-r', [tl, tr, br, bl].map(n => n + 'px').join(' '));
    st.setProperty('--fl-cw', Math.floor((cw - 1) / cols - 16) + 'px'); st.setProperty('--fl-hero', hero + 'px'); st.setProperty('--fl-cols', String(cols)); st.setProperty('--fl-row', row + 'px');
    const slot = document.getElementById('stage-slot'); if (slot) slot.style.cssText = '';
    stage.style.width = stage.style.height = stage.style.transform = '';
    document.body.style.minHeight = '';
    de.dataset.fit = ['flow', x0, y0, cw, ch, cols, hero, row].join(',');
    const p = document.getElementById('duo-frame-p');
    if (p) { p.setAttribute('d', framePath(fx, fy, fw, fh, rxT, ryT, rxB, ryB)); ensureFrameGrid(p); if (Object.keys(COL).length) drawDuoGrid(fx, fy, fw, fh); }
    fitLife();
  }
  /* background grid + crosses over the full frame box (the stage's own #grid canvas can't paint outside its box on iOS) */
  function drawDuoGrid(x, y, w, h) {
    const cv = document.getElementById('duo-grid'); if (!cv) return;
    const d = window.devicePixelRatio || 1;
    cv.style.cssText = 'position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;pointer-events:none';
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    const step = 40, major = 120;
    c.lineWidth = 1; c.strokeStyle = COL.line; c.beginPath();
    for (let gx = 0; gx <= w; gx += step) { c.moveTo(gx + .5, 0); c.lineTo(gx + .5, h); }
    for (let gy = 0; gy <= h; gy += step) { c.moveTo(0, gy + .5); c.lineTo(w, gy + .5); }
    c.stroke();
    c.strokeStyle = COL.light ? '#9AA1AD' : '#4a5767'; c.beginPath();
    for (let gx = 0; gx <= w; gx += major) for (let gy = 0; gy <= h; gy += major) {
      c.moveTo(gx - 4 + .5, gy + .5); c.lineTo(gx + 5 + .5, gy + .5); c.moveTo(gx + .5, gy - 4 + .5); c.lineTo(gx + .5, gy + 5 + .5);
    }
    c.stroke();
  }
  let lockMode = 'off', lockError = '';

  /* hidden debug: triple-tap the "jayroddi.dev // second brain" title toggles the readout (remembered in localStorage) */
  {
    let taps = [];
    const h1 = document.querySelector('#hdr .h1');
    if (h1) h1.addEventListener('pointerup', () => {
      const now = Date.now(); taps = taps.filter(t => now - t < 900); taps.push(now);
      if (taps.length >= 3) {
        taps = []; dbgOn = !dbgOn;
        try { localStorage.setItem('hud-debug', dbgOn ? '1' : '0'); } catch (e) {}
        const el = document.getElementById('dbg'); if (el && !dbgOn) el.classList.remove('on');
        if (dbgOn) lockDebug();
      }
    }, { passive: true });
  }
  let dbgOn = false;
  try { dbgOn = localStorage.getItem('hud-debug') === '1'; } catch (e) {}
  function lockDebug() {
    if (Q.get('debug') !== '1' && !dbgOn) return;
    try {
      const de = document.documentElement, vv = window.visualViewport, li = lockInsets();
      let el = document.getElementById('dbg');
      if (!el) { el = document.createElement('div'); el.id = 'dbg'; document.body.appendChild(el); }
      el.classList.toggle('on', dbgOn || Q.get('debug') === '1');
      if (!el._tap) { el._tap = 1; el.addEventListener('pointerup', () => { fullMode = !fullMode; try { localStorage.setItem('hud-full', fullMode ? '1' : '0'); } catch (e) {} fitStage(); lockDebug(); }, { passive: true }); }
      const n = v => Math.round((v || 0) * 10) / 10;
      el.textContent = [
        'standalone nav=' + navigator.standalone + ' mq=' + (function(){try{return matchMedia('(display-mode: standalone)').matches}catch(e){return '?'}})(),
        'inner ' + n(innerWidth) + 'x' + n(innerHeight) + '  client ' + n(de.clientWidth) + 'x' + n(de.clientHeight),
        'vv ' + (vv ? n(vv.width) + 'x' + n(vv.height) + ' s' + n(vv.scale) + ' off ' + n(vv.offsetTop) : 'none') + '  screen ' + screen.width + 'x' + screen.height,
        'insets t' + n(li.t) + ' r' + n(li.r) + ' b' + n(li.b) + ' l' + n(li.l),
        (function(){ const r=document.getElementById('lock-root'), b=r?r.getBoundingClientRect():null, d=de.getBoundingClientRect(), bd=document.body.getBoundingClientRect();
          let o='?'; try { o = screen.orientation ? screen.orientation.type : (matchMedia('(orientation: landscape)').matches ? 'landscape(mq)' : 'portrait(mq)'); } catch (e) {}
          return 'root ' + (b ? n(b.width) + 'x' + n(b.height) : '-') + '  html rect ' + n(d.width) + 'x' + n(d.height) + '  body rect ' + n(bd.width) + 'x' + n(bd.height)
            + '\ndvh ' + n(probeH('vp-dvh')) + ' svh ' + n(probeH('vp-svh')) + ' lvh ' + n(probeH('vp-probe')) + '  orient ' + o; })(),
        'reads ' + (lockReads || '-') + '  refits ' + refitCount,
        'coax ' + (coaxLog.length ? coaxLog.join(' ') : 'none'),
        'full ' + fullState + (fullMode ? '' : ' (tap panel to enable)') + '  hfull=' + de.classList.contains('lockhfull') + '  reload off',
        'pfull ' + pfullState,
        'lock=' + de.classList.contains('lock') + ' mode=' + (de.classList.contains('lock') ? lockMode : 'off') + ' fit=' + (de.dataset.fit || '-'),
        'scroll ' + document.documentElement.scrollHeight + 'x' + document.documentElement.scrollWidth + ' y' + n(scrollY),
        lockError ? 'err ' + lockError : 'err none'
      ].join('\n');
    } catch (e) { /* debug must never break the hud */ }
  }
  function fitStage() {
    if (isPhone()) { LOCK = false; dpr = DPR0; try { fitFlow(); lockMode = 'flow'; } catch (e) { lockError = String(e && e.message || e); } lockDebug(); return; }
    document.documentElement.classList.remove('flow', 'flowsa', 'flowport');
    dpr = DPR0;
    LOCK = ensureLock();
    if (LOCK) {
      let ok = false;
      try { if (Q.get('nofill') === '1') throw new Error('forced'); fitLock(); ok = true; lockMode = 'fill'; } catch (e) { lockError = String(e && e.message || e); }
      if (ok) { lockDebug(); return; }
    }
    if (pinchedZoom()) return;
    const meta = document.querySelector('meta[name=viewport]');
    if (meta && !LOCK) {
      const want = Math.min(screen.width, innerWidth) < 1180
        ? 'width=1180, viewport-fit=cover'
        : 'width=device-width, initial-scale=1, viewport-fit=cover';
      if (meta.getAttribute('content') !== want) meta.setAttribute('content', want);
    }
    const de = document.documentElement, vv = window.visualViewport;
    let vw = de.clientWidth || innerWidth, vh = de.clientHeight || innerHeight;
    if (LOCK) {
      /* locked dashboard: use the smallest real viewport reading (iOS standalone can report a stale/too-tall size on first paint or after rotate) */
      const ws = [innerWidth, de.clientWidth, vv && vv.width].filter(n => n > 0);
      const hs = [innerHeight, de.clientHeight, vv && vv.height].filter(n => n > 0);
      vw = Math.min.apply(null, ws); vh = Math.min.apply(null, hs);
      /* screen.* only as a sanity cap when it matches the orientation (unfolded Duo may report the outer display: ignore if smaller than 600) */
      const sw = screen.width, sh = screen.height;
      if (Math.min(sw, sh) >= 600 && (sw >= sh) === (vw >= vh)) { vw = Math.min(vw, sw); vh = Math.min(vh, sh); }
    } else if (vv && vv.scale <= 1.01) { vw = Math.min(vw, vv.width); vh = Math.min(vh, vv.height); }
    const bs = getComputedStyle(document.body);
    let padT = parseFloat(bs.paddingTop) || 0, padR = parseFloat(bs.paddingRight) || 0;
    let padB = parseFloat(bs.paddingBottom) || 0, padL = parseFloat(bs.paddingLeft) || 0;
    const availW = Math.max(1, vw - padL - padR), availH = Math.max(1, vh - padT - padB);
    let scale = Math.min(availW / DESIGN_W, availH / DESIGN_H, SCALE_CAP);
    document.documentElement.style.setProperty('--scale', String(scale));
    document.documentElement.style.setProperty('--sw', DESIGN_W + 'px');
    document.documentElement.style.setProperty('--sh', DESIGN_H + 'px');
    const slot = document.getElementById('stage-slot');
    if (slot) { slot.style.width = (DESIGN_W * scale) + 'px'; slot.style.height = (DESIGN_H * scale) + 'px'; }
    stage.style.width = DESIGN_W + 'px';
    stage.style.height = DESIGN_H + 'px';
    document.documentElement.classList.remove('lockfill');
    if (LOCK) {
      lockMode = 'fallback';
      document.body.style.minHeight = '';
      try { const li = lockInsets(); padT = Math.max(padT, li.t); padR = Math.max(padR, (availW > availH) ? STRIP : 0); padB = Math.max(padB, li.b); padL = Math.max(padL, li.l);
        const aW = Math.max(1, vw - padL - padR), aH = Math.max(1, vh - padT - padB); const sc = Math.min(aW / DESIGN_W, aH / DESIGN_H, SCALE_CAP);
        de.style.setProperty('--scale', String(sc)); if (slot) { slot.style.width = (DESIGN_W * sc) + 'px'; slot.style.height = (DESIGN_H * sc) + 'px'; }
        scale = sc;
      } catch (e) { lockError = lockError || String(e && e.message || e); }
      /* pin to the top inset, center horizontally inside the side insets */
      const top = Math.max(padT, 20), side = 4;
      const left = padL + Math.max(0, (vw - padL - padR - DESIGN_W * scale) / 2);
      de.style.setProperty('--lock-top', top + 'px');
      de.style.setProperty('--lock-left', Math.max(left, padL) + 'px');
    } else document.body.style.minHeight = vh + 'px';
    const f = document.getElementById('stage-frame');
    if (f) { f.style.top = '0'; f.style.left = '0'; f.style.width = DESIGN_W + 'px'; f.style.height = DESIGN_H + 'px'; }
    if (vv && vv.scale) restScale = vv.scale;
    lockDebug();
    fitLife();
  }
  fitStage();
  function drawGrid() {
    const w = stage.clientWidth, h = stage.clientHeight;
    gridC.width = w * dpr; gridC.height = h * dpr;
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.clearRect(0, 0, w, h);
    const step = 40, major = 120;
    gctx.lineWidth = 1; gctx.strokeStyle = COL.line;
    gctx.beginPath();
    for (let x = 0; x <= w; x += step) { gctx.moveTo(x + .5, 0); gctx.lineTo(x + .5, h); }
    for (let y = 0; y <= h; y += step) { gctx.moveTo(0, y + .5); gctx.lineTo(w, y + .5); }
    gctx.stroke();
    gctx.strokeStyle = COL.light ? '#9AA1AD' : '#4a5767'; gctx.beginPath();
    for (let x = 0; x <= w; x += major) for (let y = 0; y <= h; y += major) {
      gctx.moveTo(x - 4 + .5, y + .5); gctx.lineTo(x + 5 + .5, y + .5); gctx.moveTo(x + .5, y - 4 + .5); gctx.lineTo(x + .5, y + 5 + .5);
    }
    gctx.stroke();
  }

  /* ---------- data ---------- */
  let K = null, B = null;
  let targets = [], hubs = [], active = 0, activeT0 = 0;
  const T0 = NOW();

  function buildTargets() {
    const core = {}; K.core.forEach(c => core[c.id] = c);
    const R = K.raw, L = K.life, H = K.habit30;
    const lobeName = ['journal', 'moments', 'media-songs-inspiration', 'agents-circle-root'];
    const lobeCount = B.g.reduce((a, g) => { a[g]++; return a; }, [0, 0, 0, 0]);
    // top-degree real nodes: global hub + one per lobe
    const order = Array.from({ length: B.n }, (_, i) => i).sort((a, b) => B.deg[b] - B.deg[a]);
    const topIn = (g, skip) => order.find(i => B.g[i] === g && i !== skip);
    const vaultHub = order[0];
    const nid = i => B.ids ? B.ids[i] : B.id[i];
    const lobeNode = [topIn(0, vaultHub), topIn(1, vaultHub), topIn(2, vaultHub), topIn(3, vaultHub)];
        const rj = (k) => K.sparks[k];
    const ring = { sleep: [-150, 1], steps: [-113, 1], training: [-77, 1], faith: [-40, 1], build: [-3, 1], quotes: [33, 1], now: [70, 1], medialog: [107, 1], btc: [143, 1], names: [180, 1] };
    const rx = 440, ry = 255;
    const pos = k => { const a = ring[k][0] * Math.PI / 180; return [Math.cos(a) * rx, Math.sin(a) * ry]; };
    const q0 = K.quotes[0];
    const hitsTxt = k => `${H.hits[k]}/${H.total[k]}`;
    const pct = (a, b) => Math.round(a / b * 100) + '%';
    const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
    const btcUp = (() => { const y = K.series.btc.ys; let u = 0; for (let i = 1; i < y.length; i++) if (y[i] >= y[i - 1]) u++; return [u, y.length - 1]; })();
    const namesUp = (() => { const y = K.sparks.names.ys; let u = 0; for (let i = 1; i < y.length; i++) if (y[i] >= y[i - 1]) u++; return [u, y.length - 1]; })();
    const T = [];
    const add = o => { T.push(o); return o; };
    add({ key: 'vault', label: 'obsidian-vault', crumb: 'OBSIDIAN BRAIN', node: vaultHub, zoom: 1.05, lobe: 1, tree: 'vault', axis: -1, series: 'life', tags: ['obsidian - vault - graph', 'journal - moments - media', 'teal - gold - italic'],
      kv: [['NOTES', fmt(B.n)], ['LINKS', fmt(B.m)], ['HUB DEG', fmt(B.deg[vaultHub])], ['LOBES', '4']], stat: { n: fmt(B.n), l: 'notes in vault' },
      sum: `${fmt(B.n)} notes · ${fmt(B.m)} links`, desc: `the real obsidian graph, anonymous ids. biggest hub links ${fmt(B.deg[vaultHub])} notes. four lobes: journal, moments, media, agents`,
      ratio: { n: fmt(B.n), c: '4/4', l: 'LOBES LOADED', note: `${fmt(B.m)} links` }, kpi: `vault ${fmt(B.n)} notes` });
    add({ key: 'life', label: 'life-score', crumb: 'LIFE SCORE', hub: [0, 0], zoom: 1.5, tree: 'kronos', treeKey: 'habits', axis: -1, series: 'life', tags: ['sleep - steps - exercise', 'faith - code - index', 'teal - gold - italic'],
      kv: [['SCORE', L.last.toFixed(2)], ['7D AVG', L.a7.toFixed(2)], ['30D AVG', L.a30.toFixed(2)], ['THRU', md(L.through)]], stat: { n: L.last.toFixed(1), l: 'life score', gold: true },
      sum: `${L.last.toFixed(2)} · 7d ${L.a7.toFixed(1)}`, desc: `faith ${L.weights.faith}, ex ${L.weights.exercise}, code ${L.weights.code}, steps ${L.weights.steps}, sleep ${L.weights.sleep}. 60m x 6d, 6h sleep, 10k steps. through ${md(L.through)}`,
      ratio: { n: `${H.hits.steps}/${H.total.steps}`, c: pct(H.hits.steps, H.total.steps), l: 'DAYS 10K STEPS / 30D' }, kpi: `7d ${L.a7.toFixed(1)} · 30d ${L.a30.toFixed(1)}` });
    add({ key: 'sleep', label: 'sleep-score', crumb: 'HEALTH', hub: pos('sleep'), zoom: 1.75, core: 'sleep', tree: 'kronos', treeKey: 'habits', axis: 0, series: 'sleep', tags: ['sleep - steps - strength', 'health - apple-health - real', 'teal - gold - italic'],
      kv: [['VALUE', core.sleep.value], ['7D AVG', `${R.sleep.avg_h_7}h`], ['SCORE', `${R.sleep.score_7}`], ['LAST', `${R.sleep.last.asleep_min}m / ${R.sleep.last.score}`], ['THRU', md(core.sleep.through)]],
      stat: { n: `${R.sleep.avg_h_7}h`, l: '7d avg / night' }, sum: `${core.sleep.value} · ${core.sleep.status}`, desc: `${core.sleep.unit}. ${core.sleep.sub}`,
      ratio: { n: hitsTxt('sleep'), c: pct(H.hits.sleep, H.total.sleep), l: 'NIGHTS 6H+ / 30D' }, kpi: `${core.sleep.value} · 7d ${R.sleep.avg_h_7}h` });
    add({ key: 'steps', label: 'steps', crumb: 'HEALTH', hub: pos('steps'), zoom: 1.75, core: 'steps', tree: 'kronos', treeKey: 'habits', axis: 1, series: 'steps', tags: ['steps - walking - 10k', 'health - apple-health - real', 'teal - gold - italic'],
      kv: [['VALUE', core.steps.value], ['7D AVG', fmt(R.steps.avg_7)], ['30D AVG', fmt(R.steps.avg_30)], ['YESTERDAY', fmt(R.steps.yesterday)], ['10K DAYS', `${R.steps.days_10k_7}/7`]],
      stat: { n: fmt(R.steps.avg_7), l: '7d avg steps' }, sum: `${core.steps.value} · ${core.steps.status}`, desc: `${core.steps.unit}. ${core.steps.sub}`,
      ratio: { n: hitsTxt('steps'), c: pct(H.hits.steps, H.total.steps), l: 'DAYS 10K STEPS / 30D' }, kpi: `${core.steps.value} · 7d avg` });
    add({ key: 'training', label: 'training-load', crumb: 'HEALTH', hub: pos('training'), zoom: 1.75, core: 'training', tree: 'kronos', treeKey: 'habits', axis: 2, series: 'training', tags: ['strength - rides - workouts', 'health - apple-health - strava', 'teal - gold - italic'],
      kv: [['VALUE', core.training.value], ['7D AVG', `${f1(R.training.avg_7)}m`], ['30D AVG', `${f1(R.training.avg_30)}m`], ['RING DAYS', `${R.training.ring_days_7}/7`], ['LAST', md(R.training.last_session)]],
      stat: { n: `${Math.round(R.training.avg_7)}m`, l: '7d avg exercise' }, sum: `${core.training.value} · ${core.training.status}`, desc: `${core.training.unit}. ${core.training.sub}`,
      ratio: { n: hitsTxt('exercise'), c: pct(H.hits.exercise, H.total.exercise), l: 'DAYS 60M+ EXERCISE / 30D' }, kpi: `${core.training.value}` });
    add({ key: 'faith', label: 'faith-streak', crumb: 'HABITS', hub: pos('faith'), zoom: 1.75, core: 'faith', tree: 'kronos', treeKey: 'habits', axis: 3, series: 'life', tags: ['faith - streak - calendar', 'habits - calendar-rule - real', 'teal - gold - italic'],
      kv: [['STREAK', core.faith.value], ['START', md(R.faith.start)], ['FULL SINCE', md(R.faith.full)], ['MISSES', String(R.faith.no.length)]],
      stat: { n: core.faith.value, l: 'no misses', gold: true }, sum: `${core.faith.value} · ${core.faith.status}`, desc: `${core.faith.unit}. started ${md(R.faith.start)}, full since ${md(R.faith.full)}`,
      ratio: { n: hitsTxt('faith'), c: pct(H.hits.faith, H.total.faith), l: 'DAYS HIT / 30D' }, kpi: `${core.faith.value} streak` });
    add({ key: 'journal', label: 'journal-lobe', crumb: 'OBSIDIAN BRAIN', node: lobeNode[0], zoom: 1.35, lobe: 0, tree: 'vault', treeKey: 'journal', axis: -1, series: 'life', tags: ['journal - notes - daily', 'obsidian - lobe-0 - real', 'teal - gold - italic'],
      kv: [['LOBE', 'journal'], ['NOTES', fmt(lobeCount[0])], ['SHARE', pct(lobeCount[0], B.n)], ['TOP DEG', fmt(B.deg[lobeNode[0]])]], stat: { n: fmt(lobeCount[0]), l: 'journal notes' },
      sum: `${fmt(lobeCount[0])} notes · lobe 0`, desc: `journal lobe of the real vault. anonymous node id ${nid(lobeNode[0])}, ${fmt(B.deg[lobeNode[0]])} links`, ratio: { n: fmt(lobeCount[0]), c: pct(lobeCount[0], B.n), l: `OF ${fmt(B.n)} NOTES` }, kpi: `journal ${fmt(lobeCount[0])} notes` });
    const CD = K.code, cdDays = Object.keys(CD.per_day).sort().slice(-7);
    const c7 = cdDays.reduce((s, d) => s + CD.per_day[d].commits, 0), a7 = cdDays.filter(d => CD.active[d]).length, boxN = new Set(Object.values(CD.box_days).flat()).size;
    add({ key: 'build', label: 'build-cadence', crumb: 'PROJECTS', hub: pos('build'), zoom: 1.75, tree: 'kronos', treeKey: 'habits', axis: 4, series: 'life', tags: ['build - commits - code', 'jayroddi-dev - kronos - box', 'teal - gold - italic'],
      kv: [['COMMITS 7D', `${c7}+`], ['ACTIVE DAYS', `${a7}/7`], [`SINCE ${md(CD.since)}`, `${CD.totals.commits_floor}+`], ['BOX DAYS', String(boxN)]],
      stat: { n: `${c7}+`, l: 'commits 7d' }, sum: `${c7}+ commits · ${a7}/7 days`, desc: `real site commits (git + github, jayroddi.dev) plus box builds in kronos-v3, v2 and fui since ${md(CD.since)}. duohabittracker not reachable`,
      ratio: { n: `${a7}/7`, c: pct(a7, 7), l: 'DAYS WITH CODE / 7D' }, kpi: `${c7}+ commits 7d · ${a7}/7 days` });
    add({ key: 'medialog', label: 'media-log', crumb: 'MEDIA LOG', hub: pos('medialog'), zoom: 1.75, core: 'life', tree: 'kronos', treeKey: 'log', axis: -1, series: 'log', tags: ['albums - movies - books', 'media-log - snaps - real', 'teal - gold - italic'],
      kv: [['VALUE', core.life.value], ['LOG 7D', String(R.life.log_7)], ['LOG 30D', String(R.life.log_30)], ['SNAPS 7D', String(R.life.snaps_7)]],
      stat: { n: String(R.life.log_7), l: 'log items 7d' }, sum: `${core.life.value} · ${core.life.status}`, desc: `${core.life.unit}. ${core.life.sub}`,
      ratio: { n: `${K.media30.hits}/${K.media30.total}`, c: pct(K.media30.hits, K.media30.total), l: 'DAYS LOGGED / 30D' }, kpi: `${core.life.value}` });
    add({ key: 'moments', label: 'moments-lobe', crumb: 'OBSIDIAN BRAIN', node: lobeNode[1], zoom: 1.35, lobe: 1, tree: 'vault', treeKey: 'moments', axis: -1, series: 'life', tags: ['moments - notes - capture', 'obsidian - lobe-1 - real', 'teal - gold - italic'],
      kv: [['LOBE', 'moments'], ['NOTES', fmt(lobeCount[1])], ['SHARE', pct(lobeCount[1], B.n)], ['TOP DEG', fmt(B.deg[lobeNode[1]])]], stat: { n: fmt(lobeCount[1]), l: 'moments notes' },
      sum: `${fmt(lobeCount[1])} notes · lobe 1`, desc: `moments lobe, the biggest of the four. anonymous node id ${nid(lobeNode[1])}, ${fmt(B.deg[lobeNode[1]])} links`, ratio: { n: fmt(lobeCount[1]), c: pct(lobeCount[1], B.n), l: `OF ${fmt(B.n)} NOTES` }, kpi: `moments ${fmt(lobeCount[1])} notes` });
    add({ key: 'quotes', label: 'quote-of-the-day', crumb: 'QUOTES', hub: pos('quotes'), zoom: 1.75, tree: 'kronos', treeKey: 'quote-of-the-day', axis: -1, series: 'life', tags: ['quotes - authors - daily', 'quotes-json - 61 - real', 'teal - gold - italic'],
      kv: [['QUOTES', String(K.quotes.length)], ['AUTHORS', String(new Set(K.quotes.map(q => lc(q.author))).size)], ['TODAY', md(q0.date)], ['BY', lc(q0.author)]], stat: { n: String(K.quotes.length), l: 'real quotes' },
      sum: `${K.quotes.length} quotes · no repeats`, desc: `today: “${q0.text.length > 70 ? q0.text.slice(0, 68) + '…' : q0.text}” — ${lc(q0.author)}`,
      ratio: { n: `${new Set(K.quotes.map(q => lc(q.author))).size}/${K.quotes.length}`, c: '100%', l: 'UNIQUE AUTHORS' }, kpi: `${K.quotes.length} quotes · ${lc(q0.author)}` });
    add({ key: 'now', label: 'now-playing', crumb: 'MEDIA LOG', hub: pos('now'), zoom: 1.75, tree: 'kronos', treeKey: 'music', axis: -1, series: 'log' });
    applyNow(byKey0(T, 'now'));
    add({ key: 'btc', label: 'btc-vs-fair', crumb: 'MARKETS', hub: pos('btc'), zoom: 1.75, core: 'btc', tree: 'kronos', treeKey: 'brain', axis: -1, series: 'btc', tags: ['btc - power-law - fair', 'markets - coinmetrics - real', 'teal - gold - italic'],
      kv: [['VALUE', core.btc.value], ['SPOT', fmt(R.btc.spot)], ['FAIR', fmt(R.btc.fair)], ['VS FAIR', `${R.btc.spot_over_fair}x`], ['VS ATH', `${R.btc.vs_ath_pct}%`]],
      stat: { n: `${R.btc.spot_over_fair}x`, l: 'spot / fair' }, sum: `${core.btc.value} · ${R.btc.spot_over_fair}x fair`, desc: `${core.btc.unit}. spot ${fmt(R.btc.spot)}, fair ${fmt(R.btc.fair)}`,
      ratio: { n: `${btcUp[0]}/${btcUp[1]}`, c: pct(btcUp[0], btcUp[1]), l: `UP DAYS / ${btcUp[1]}D` }, kpi: `${core.btc.value}` });
    add({ key: 'names', label: 'stocks vs s&p500', crumb: 'MARKETS', hub: pos('names'), zoom: 1.75, core: 'names', tree: 'kronos', treeKey: 'brain', axis: -1, series: 'btc', tags: ['stocks - spcx - tsla', 'markets - yahoo - real', 'teal - gold - italic'],
      kv: [['VALUE', core.names.value], ['EW 21D', `${R.names_ew.ew_21}%`], ['S&P 21D', `${R.names_ew.spx_21}%`], ['GAP', `${R.names_ew.vs_spx_pp}pp`]],
      stat: { n: `+${R.names_ew.vs_spx_pp}`, l: 'pp vs s&p' }, sum: `${core.names.value} · ${core.names.status}`, desc: `${core.names.unit.replace(/\bnames\b/g, "stocks")}. ${lc(core.names.sub)}`,
      ratio: { n: `${namesUp[0]}/${namesUp[1]}`, c: pct(namesUp[0], namesUp[1]), l: `UP SESSIONS / ${namesUp[1]}` }, kpi: `${core.names.value}` });
    add({ key: 'media', label: 'media-lobe', crumb: 'OBSIDIAN BRAIN', node: lobeNode[2], zoom: 1.35, lobe: 2, tree: 'vault', treeKey: 'media', axis: -1, series: 'log', tags: ['media - songs - inspiration', 'obsidian - lobe-2 - real', 'teal - gold - italic'],
      kv: [['LOBE', 'media/songs'], ['NOTES', fmt(lobeCount[2])], ['SHARE', pct(lobeCount[2], B.n)], ['TOP DEG', fmt(B.deg[lobeNode[2]])]], stat: { n: fmt(lobeCount[2]), l: 'media notes' },
      sum: `${fmt(lobeCount[2])} notes · lobe 2`, desc: `media, songs and inspiration lobe. anonymous node id ${nid(lobeNode[2])}, ${fmt(B.deg[lobeNode[2]])} links`, ratio: { n: fmt(lobeCount[2]), c: pct(lobeCount[2], B.n), l: `OF ${fmt(B.n)} NOTES` }, kpi: `media ${fmt(lobeCount[2])} notes` });
    add({ key: 'slate', label: 'agents-lobe', crumb: 'OBSIDIAN BRAIN', node: lobeNode[3], zoom: 1.35, lobe: 3, tree: 'vault', treeKey: 'agents', axis: -1, series: 'life', tags: ['agents - circle - root', 'obsidian - lobe-3 - real', 'teal - gold - italic'],
      kv: [['LOBE', 'agents/root'], ['NOTES', fmt(lobeCount[3])], ['SHARE', pct(lobeCount[3], B.n)], ['TOP DEG', fmt(B.deg[lobeNode[3]])]], stat: { n: fmt(lobeCount[3]), l: 'agents notes' },
      sum: `${fmt(lobeCount[3])} notes · lobe 3`, desc: `food & drink, agents, circle and root lobe. anonymous node id ${nid(lobeNode[3])}, ${fmt(B.deg[lobeNode[3]])} links`, ratio: { n: fmt(lobeCount[3]), c: pct(lobeCount[3], B.n), l: `OF ${fmt(B.n)} NOTES` }, kpi: `agents ${fmt(lobeCount[3])} notes` });
    // reorder: put the lobe targets between domains for variety
    const byKey = k => T.find(t => t.key === k);
    targets = ['vault', 'life', 'sleep', 'steps', 'training', 'faith', 'journal', 'build', 'quotes', 'moments', 'medialog', 'now', 'btc', 'names', 'media', 'slate'].map(byKey);
    // hubs (kronos domain nodes) are the targets that have a hub position; brain targets use real node positions
    hubs = targets.filter(t => t.hub);
    targets.forEach((t, i) => {
      t.i = i;
      if (t.hub) { t.wx = t.hub[0]; t.wy = t.hub[1]; } else { t.wx = B.x[t.node]; t.wy = B.y[t.node]; }
    });
  }

  /* ---------- spotify.json (written by scripts/sync_spotify.py, polled every 30s) ---------- */
  const SP_URL = Q.get('spotify') || 'data/spotify.json';
  let SP = null;
  const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  function NP() {
    if (SP && SP.is_sample === false && SP.track) {
      const at = Date.parse(SP.updated_at) || 0, dur = SP.duration_ms || 0, base = SP.progress_ms || 0;
      let status = String(SP.status || 'RECENT').toUpperCase(), prog = base;
      if (!SHOT && !REC && status === 'PLAYING') {
        const el = Date.now() - at;
        if (el > Math.max(0, dur - base) + 15000) status = 'RECENT'; else prog = Math.min(dur, base + el);
      } else if (!SHOT && !REC && status === 'PAUSED' && Date.now() - at > 3600000) status = 'RECENT';
      return { real: true, status, track: SP.track, artist: SP.artist, album: SP.album, cover: SP.cover, url: SP.spotify_url, dur, prog: status === 'RECENT' ? null : prog, played_at: SP.played_at, updated: SP.updated_at };
    }
    const n = K.now || {};
    return { real: false, status: 'SAMPLE', track: n.track || '', artist: n.artist || '', album: n.album || '', cover: null, url: null, dur: n.duration_ms || 0, prog: n.progress_ms || 0, played_at: null, updated: null };
  }
  const ago = iso => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); if (!(s >= 0)) return ''; if (s < 90) return 'just now'; if (s < 5400) return `${Math.round(s / 60)}m ago`; if (s < 129600) return `${Math.round(s / 3600)}h ago`; return `${Math.round(s / 86400)}d ago`; };
  function applyNow(T) {
    const n = NP(), st = n.status.toLowerCase();
    T.kv = [['TRACK', lc(n.track)], ['ARTIST', lc(n.artist)], ['STATE', st], ['LENGTH', mmss(n.dur)]];
    T.stat = { n: st, l: 'now playing', gold: true, small: true };
    T.sum = `${lc(n.track)} · ${st}`;
    T.desc = n.real ? `${st} on spotify: ${lc(n.track)} by ${lc(n.artist)}${n.album ? ` from ${lc(n.album)}` : ''}. synced from the spotify api` : `sample data, not live. ${lc(n.track)} by ${lc(n.artist)}. the real helper polls spotify`;
    T.tags = ['spotify - track - ' + (n.real ? 'live' : 'sample'), 'now-playing - ' + st, 'teal - gold - italic'];
    T.ratio = { n: n.real ? '1/1' : '0/1', c: n.real ? 'live' : 'sample', l: n.real ? 'LIVE FEEDS · SPOTIFY' : 'LIVE FEEDS · SAMPLE' };
    T.kpi = `now playing · ${st}`;
  }
  async function loadSpotify() {
    const r = await fetch(`${SP_URL}${SP_URL.includes('?') ? '&' : '?'}_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('spotify.json ' + r.status);
    return r.json();
  }
  async function pollSpotify() {
    try {
      const next = await loadSpotify();
      const sig = x => x ? [x.status, x.track, x.updated_at, x.cover].join('|') : '';
      if (sig(next) === sig(SP)) return;
      SP = next; refreshNow();
    } catch (e) { /* keep last good copy */ }
  }
  function refreshNow() {
    const T = targets[active]; applyNow(byKey0(targets, 'now'));
    setTags(T); setInspector(T); setTooltip(T); setStat(T);
  }
  const spEl = $('sp'); let spSig = '', spBar = null, spTime = null;
  function setTags() {
    const n = NP(), tSp = $('t08');
    tSp.textContent = n.status; tSp.className = n.status === 'PLAYING' ? 'pl' : n.status === 'PAUSED' ? 'pa' : 'rc';
    const sig = [n.status, n.track, n.cover, n.url, SP && SP.updated_at].join('|');
    if (sig === spSig) return; spSig = sig;
    const cover = n.cover ? `<img src="${esc(n.cover)}?v=${encodeURIComponent(n.updated || '')}" alt="" draggable="false">` : `<span class="nc">♪</span>`;
    /* display only: recent/now-playing track, no link or lightbox */
    const foot = n.prog == null
      ? `<span class="pt">${n.played_at ? 'played ' + esc(ago(n.played_at)) : 'recent'}</span>`
      : `<span class="pb"><i></i></span><span class="pt"></span>`;
    spEl.innerHTML = `<span class="cv">${cover}</span><span class="si"><span class="s1">♪ ${esc(lc(n.track))}</span><span class="s2">${esc(lc(n.artist))}</span><span class="s3">${esc(lc(n.album))}</span><span class="s4">${foot}</span></span>`;
    const im = spEl.querySelector('img'); if (im) im.addEventListener('error', () => { im.replaceWith(Object.assign(document.createElement('span'), { className: 'nc', textContent: '♪' })); });
    spBar = spEl.querySelector('.pb i'); spTime = spEl.querySelector('.s4 .pt');
    tickSp(true);
  }
  let spLast = '', spN = 0;
  function tickSp(force) {
    if (!spBar) return; const n = NP(); if (n.prog == null) return;
    const txt = `${mmss(n.prog)} / ${mmss(n.dur)}`; if (!force && txt === spLast) return; spLast = txt;
    spBar.style.width = (n.dur ? Math.min(100, n.prog / n.dur * 100) : 0).toFixed(1) + '%'; spTime.textContent = txt;
  }

  /* ---------- helpers ---------- */
  const byKey0 = (T, k) => T.find(t => t.key === k);
  const ctParts = iso => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso)); const g = k => (p.find(x => x.type === k) || {}).value; return { d: `${g('year')}-${g('month')}-${g('day')}`, md: `${g('month')}.${g('day')}`, hm: `${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}` }; };

  /* ---------- graph canvas ---------- */
  const gc = $('graph'), ctx = gc.getContext('2d'), top = $('top');
  let W = 0, Hh = 0, s0 = 1;
  const cam = { x: 0, y: 0, z: 1 };
  let camT = { x: 0, y: 0, z: 1 };
  /* the reticle (rings, crosshair, brackets) eases through world space to the focused node, so a focus change glides instead of teleporting; it rides the camera like every other node */
  const ret = { x: 0, y: 0 };
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  let pausedUntil = 0, lastPan = 0;
  const PAN_MS = 4600;
  /* portrait phones (html.flowport): the graph lives in its own square canvas below the title, labels are collision-placed, no tooltip card */
  let PH = false, FL = false, HOLD = [], GU = 1, GT = 1;   /* PH: portrait card (own square canvas); FL: any phone layout (collision-placed labels, no tip card); HOLD: header/mark rects the labels keep clear of in landscape */
  const MAIN_LABELS = new Set(['life', 'medialog', 'build', 'sleep', 'steps']);
  function resizeGraph() {
    FL = document.documentElement.classList.contains('flow'); PH = FL && document.documentElement.classList.contains('flowport');
    W = PH ? gc.clientWidth : top.clientWidth; Hh = PH ? gc.clientHeight : top.clientHeight;
    tipW = tip.offsetWidth || 206;   /* 184 on phone portrait (css) */
    /* GU: hub dots, rings, reticle and brackets scale with the graph box on phones (about .68 at 402, .76 at 440, 1 on desktop and the open Duo); GT thins their strokes */
    GU = FL ? clamp(Math.min(W, Hh) / 560, 0.5, 0.75) : 1; GT = FL ? 0.75 : 1;
    const gw = Math.round(W * dpr), gh = Math.round(Hh * dpr); if (gc.width !== gw || gc.height !== gh) { gc.width = gw; gc.height = gh; }
    const bw = 1250, bh = 800;
    s0 = Math.min(W / bw, Hh / bh) * (PH ? 0.9 : 1);
    const gr = gc.getBoundingClientRect();
    HOLD = FL && !PH ? ['.hl', '.hr', '.mark'].map(q => { const e = top.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left - gr.left - 3, y: r.top - gr.top - 3, w: r.width + 6, h: r.height + 6 }; }).filter(Boolean) : [];
  }
  const anchorX = () => W * (PH ? 0.5 : FL ? 0.58 : 0.38), anchorY = () => Hh * (PH ? 0.5 : 0.56);
  const toS = (x, y) => { const k = s0 * cam.z; return [(x - cam.x) * k + anchorX(), (y - cam.y) * k + anchorY()]; };
  function lobeCol(g) {
    return [COL.teal, COL.teal2, COL.ink2, COL.light ? '#9AA1AD' : '#556070'][g];
  }
  /* the 5,659 nodes + 5,871 links are static: while the camera rests (most of every focus cycle) they are drawn once into an
     offscreen layer and blitted, so a settled frame only paints the moving parts (rings, reticle, sweep, labels). while the camera
     glides they are drawn straight to the canvas, from per-lobe index lists instead of four passes over every node and link. */
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  let layerKey = '', LB = null;
  function lobeBuckets() {
    if (LB && LB.src === B) return LB;
    const nodes = [[], [], [], []], links = [[], [], [], []], rad = new Float32Array(B.n);
    for (let i = 0; i < B.n; i++) { nodes[B.g[i]].push(i); rad[i] = 0.75 + Math.min(3.4, Math.sqrt(B.deg[i]) * 0.2); }
    for (let e = 0; e < B.m; e++) links[B.g[B.links[2 * e]]].push(e);
    return (LB = { src: B, nodes: nodes.map(a => Int32Array.from(a)), links: links.map(a => Int32Array.from(a)), rad });
  }
  function drawParticles(c, k, ax, ay) {
    const X = B.x, Y = B.y, L = B.links, Q = lobeBuckets();
    c.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      const E = Q.links[g]; c.beginPath();
      for (let j = 0; j < E.length; j++) {
        const e = E[j], a = L[2 * e], b = L[2 * e + 1];
        const x1 = (X[a] - cam.x) * k + ax, y1 = (Y[a] - cam.y) * k + ay, x2 = (X[b] - cam.x) * k + ax, y2 = (Y[b] - cam.y) * k + ay;
        if ((x1 < 0 && x2 < 0) || (x1 > W && x2 > W) || (y1 < 0 && y2 < 0) || (y1 > Hh && y2 > Hh)) continue;
        c.moveTo(x1, y1); c.lineTo(x2, y2);
      }
      c.strokeStyle = lobeCol(g); c.globalAlpha = COL.light ? 0.2 : 0.17; c.stroke();
    }
    c.globalAlpha = 1;
    const rr = Math.min(1.8, Math.sqrt(cam.z));
    for (let g = 0; g < 4; g++) {
      const N = Q.nodes[g]; c.fillStyle = lobeCol(g); c.globalAlpha = COL.light ? 0.78 : 0.85;
      c.beginPath();
      for (let j = 0; j < N.length; j++) {
        const i = N[j], sx = (X[i] - cam.x) * k + ax, sy = (Y[i] - cam.y) * k + ay;
        if (sx < -6 || sx > W + 6 || sy < -6 || sy > Hh + 6) continue;
        const r = Q.rad[i] * rr;
        c.moveTo(sx + r, sy); c.arc(sx, sy, r, 0, 6.2832);
      }
      c.fill();
    }
    c.globalAlpha = 1;
  }
  let layerCol = null;
  function drawGraph(now, t) {
    const k = s0 * cam.z, ax = anchorX(), ay = anchorY();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, Hh);
    const n = B.n;
    const resting = cam.x === camT.x && cam.y === camT.y && cam.z === camT.z;
    if (resting) {
      const key = [cam.x, cam.y, cam.z, W, Hh, dpr, gc.width, gc.height].join();
      if (key !== layerKey || layerCol !== COL) {
        if (layer.width !== gc.width || layer.height !== gc.height) { layer.width = gc.width; layer.height = gc.height; }
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.clearRect(0, 0, W, Hh);
        drawParticles(lctx, k, ax, ay); layerKey = key; layerCol = COL;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else drawParticles(ctx, k, ax, ay);
    // kronos domain hubs: links to the life-score hub, orbit
    const life = targets[1];
    const [lx, ly] = toS(life.wx, life.wy);
    ctx.save();
    ctx.strokeStyle = COL.ink2; ctx.globalAlpha = 0.35; ctx.setLineDash([2, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(lx, ly, 440 * k, 255 * k, 0, 0, 6.2832); ctx.stroke(); ctx.restore();
    hubs.forEach(h => {
      if (h.key === 'life') return;
      const [sx, sy] = toS(h.wx, h.wy);
      const on = h === targets[active];
      ctx.strokeStyle = on ? COL.gold : COL.teal; ctx.globalAlpha = on ? 0.95 : 0.5; ctx.lineWidth = (on ? 1.4 : 1) * GT;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(sx, sy); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.font = `italic 700 ${Math.max(8, 9 * Math.min(1.15, cam.z))}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'middle';
    hubs.forEach(h => {
      const [sx, sy] = toS(h.wx, h.wy);
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > Hh + 20) return;
      const on = h === targets[active], r = (h.key === 'life' ? 5.4 : 3.4) * GU;
      ctx.fillStyle = COL.bg; ctx.beginPath(); ctx.arc(sx, sy, r + 2 * GU, 0, 6.2832); ctx.fill();
      ctx.fillStyle = on ? COL.gold : COL.teal;
      if (!COL.light) { ctx.shadowColor = on ? COL.gold : COL.teal; ctx.shadowBlur = (on ? 10 : 6) * GU; }
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.2832); ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = COL.gold; ctx.lineWidth = GT; ctx.globalAlpha = on ? 1 : 0.7;
      ctx.beginPath(); ctx.arc(sx, sy, r + 2.6 * GU, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1;
      if (!on && !FL) {
        const txt = h.label; const tw = ctx.measureText(txt).width;
        let lxp = sx + r + 7; if (lxp + tw + 6 > W - 6) lxp = sx - r - 7 - tw - 6; ctx.fillStyle = COL.panel; ctx.fillRect(lxp - 3, sy - 7, tw + 6, 14);
        ctx.fillStyle = COL.ink2; ctx.fillText(txt, lxp, sy + 0.5);
      }
    });
    // radar sweep
    const sw = SHOT ? 0.62 : ((now / 7200) % 1);
    const sxp = -180 + sw * (W + 360);
    const gr = ctx.createLinearGradient(sxp - 150, 0, sxp + 4, 0);
    gr.addColorStop(0, 'rgba(26,173,179,0)'); gr.addColorStop(1, COL.light ? 'rgba(26,173,179,.14)' : 'rgba(26,173,179,.17)');
    ctx.fillStyle = gr; ctx.fillRect(sxp - 150, 0, 154, Hh);
    ctx.fillStyle = COL.teal; ctx.globalAlpha = 0.5; ctx.fillRect(sxp + 3, 0, 1, Hh); ctx.globalAlpha = 1;
    drawActive(t);
  }
  let labelText = '', labelT0 = 0;
  const GL = 'ABCDEFHKMNPRSTUVWXYZ';
  /* "label / MATCHED" type-in: the label is always whole and the string never changes length (monospace), so the chip keeps its width;
     the letters of MATCHED resolve left to right, unresolved ones cycle at 15 fps (not every frame) */
  function typeIn(head, tail, age) {
    if (SHOT || reduced() || age >= 0.75) return head + tail;
    const word = tail.replace(/^ \/ /, ''), lead = tail.slice(0, tail.length - word.length);
    const n = Math.floor(word.length * ease(clamp(age / 0.6, 0, 1))), tick = Math.floor(age * 15);
    let w = word.slice(0, n);
    for (let i = n; i < word.length; i++) w += GL[(tick * 7 + i * 13 + head.length) % GL.length];
    return head + lead + w;
  }
  function drawActive(t) {
    const T = targets[active];
    const [sx, sy] = toS(ret.x, ret.y);
    const age = SHOT ? 9 : (NOW() - activeT0) / 1000;
    // reticle: expanding concentric teal rings + gold hairline crosshair
    ctx.save();
    ctx.lineWidth = 1.1 * GT;
    for (let i = 0; i < 3; i++) {
      const ph = SHOT ? (0.12 + i * 0.33) : (((t * 0.55) + i / 3) % 1);
      const r = (9 + ph * 34) * GU;
      ctx.strokeStyle = COL.teal; ctx.globalAlpha = (1 - ph) * 0.9;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.strokeStyle = COL.teal; ctx.lineWidth = 1.1 * GT;
    ctx.beginPath(); ctx.arc(sx, sy, 9 * GU, 0, 6.2832); ctx.stroke();
    /* crosshair + brackets: hairlines on the device-pixel grid, centred on the (eased) node */
    const px = v => (Math.round(v * dpr - 0.5) + 0.5) / dpr, hx = px(sx), hy = px(sy);
    ctx.strokeStyle = COL.gold; ctx.lineWidth = Math.max(1 / dpr, GT);
    const lock = SHOT ? 1 : clamp(age / 0.5, 0, 1); const e = ease(lock);
    const o1 = 13 * GU, o2 = (13 + 38 * e) * GU;
    ctx.beginPath();
    ctx.moveTo(hx - o2, hy); ctx.lineTo(hx - o1, hy); ctx.moveTo(hx + o1, hy); ctx.lineTo(hx + o2, hy);
    ctx.moveTo(hx, hy - o2); ctx.lineTo(hx, hy - o1); ctx.moveTo(hx, hy + o1); ctx.lineTo(hx, hy + o2);
    ctx.stroke();
    const b = 17 * GU, bl = Math.max(3, 5 * GU);
    ctx.beginPath();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([dx, dy]) => { ctx.moveTo(hx + dx * b, hy + dy * (b - bl)); ctx.lineTo(hx + dx * b, hy + dy * b); ctx.lineTo(hx + dx * (b - bl), hy + dy * b); });
    ctx.stroke();
    ctx.restore();
    if (FL) { drawPhoneLabels(T, sx, sy, age); return; }
    // glitch / type-in label
    const full = `${T.label} / MATCHED`;
    const shown = typeIn(T.label, ' / MATCHED', age);
    ctx.font = 'italic 800 10px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
    const base = T.label.length; const tw = ctx.measureText(full).width;
    // place label chip below-left of the node so the leader (up/right) stays clear
    let lx = sx - 30 - tw - 8, ly = sy + 34;
    if (lx < 12) lx = sx + 30;
    /* narrow hero (phones): the tooltip card stacks over / under the node and already carries "label / MATCHED", so skip the chip */
    const stacked = sx + 84 + tipW > W - 12 && sx - 84 - tipW < 12;
    if (!stacked) {
      ctx.fillStyle = COL.panel; ctx.fillRect(lx - 5, ly - 9, tw + 10, 18);
      ctx.strokeStyle = COL.teal; ctx.lineWidth = 1; ctx.strokeRect(lx - 5 + .5, ly - 9 + .5, tw + 10, 18);
      const head = shown.slice(0, base), tail = shown.slice(base);
      ctx.fillStyle = COL.ink; ctx.fillText(head, lx, ly + 0.5);
      ctx.fillStyle = COL.goldtxt; ctx.fillText(tail, lx + ctx.measureText(head).width, ly + 0.5);
    }
    // leader line to the tooltip
    positionTip(sx, sy, age);
  }
  /* phone labels: the active node gets a "label / MATCHED" chip, the main hubs keep a quiet label, every other node shows its label only while active (tap).
     a label that cannot fit without touching another one is skipped. */
  const LBL = new Map(); let frameDt = 1 / 60;
  function drawPhoneLabels(T, sx, sy, age) {
    /* every label is a rect; a candidate costs the area it shares with a node ring, another label or the canvas edge. the first zero-cost spot wins, the cheapest one is the fallback */
    const placed = [], LH = 14;
    const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const cost = a => { const g = { x: a.x - 2, y: a.y - 2, w: a.w + 4, h: a.h + 4 }; let c = 4 * (a.w * a.h - ov(a, { x: 3, y: 3, w: W - 6, h: Hh - 6 })); for (const p of placed) c += ov(g, p); return c; };
    /* sticky: a label keeps the spot (candidate index) it had last frame while that spot stays about as good as the best one, so moving
       nodes, the gliding reticle and the type-in never make it hop between sides frame to frame; it only moves when its spot really fails */
    const place = (w, cands, force, key) => {
      const st = LBL.get(key) || {}; let bi = -1, bc = Infinity, fz = -1;
      const rect = i => ({ x: cands[i][0], y: cands[i][1] - LH / 2, w, h: LH });
      const cs = cands.map((_, i) => cost(rect(i)));
      cs.forEach((c, i) => { if (c < bc) { bc = c; bi = i; } if (fz < 0 && c === 0) fz = i; });
      const slack = 0.12 * w * LH;
      let i = (st.i != null && st.i < cands.length && cs[st.i] <= bc + slack) ? st.i : (fz >= 0 ? fz : bi);
      const ok = cs[i] === 0 || (st.on && cs[i] <= slack);
      st.i = i; st.on = force || ok; LBL.set(key, st);
      if (!st.on) return null;
      const a = rect(i);
      return force ? { x: clamp(a.x, 3, W - w - 3), y: clamp(a.y, 3, Hh - LH - 3), w, h: LH } : a;
    };
    hubs.forEach(h => { const [x, y] = toS(h.wx, h.wy), r = (h.key === 'life' ? 10 : 8) * GU; placed.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }); });
    HOLD.forEach(r => placed.push(r));
    ctx.save();
    ctx.font = 'italic 700 10px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
    const head = T.label, tail = ' / MATCHED', hw = ctx.measureText(head).width, tw = hw + ctx.measureText(tail).width + 10;
    const shown = typeIn(head, tail, age);
    const cands = [];
    for (const d0 of [32, 44, 58, 74]) { const d = d0 * Math.max(GU, 0.78); cands.push([sx - tw / 2, sy + d], [sx - tw / 2, sy - d], [sx + d, sy], [sx - d - tw, sy], [sx - 20, sy + d], [sx - tw + 20, sy + d], [sx - 20, sy - d], [sx - tw + 20, sy - d], [sx + d * .7, sy + d], [sx - d * .7 - tw, sy + d], [sx + d * .7, sy - d], [sx - d * .7 - tw, sy - d]); }
    if (LBL.target !== T) { LBL.delete('chip'); LBL.target = T; }
    const ca = place(tw, cands, true, 'chip');
    placed.push(ca);
    ctx.fillStyle = COL.panel; ctx.fillRect(ca.x, ca.y, ca.w, ca.h);
    ctx.strokeStyle = COL.teal; ctx.lineWidth = 1; ctx.strokeRect(ca.x + .5, ca.y + .5, ca.w - 1, ca.h - 1);
    ctx.fillStyle = COL.ink; ctx.fillText(shown.slice(0, head.length), ca.x + 5, ca.y + LH / 2 + .5);
    ctx.fillStyle = COL.goldtxt; ctx.fillText(shown.slice(head.length), ca.x + 5 + hw, ca.y + LH / 2 + .5);
    hubs.forEach(h => {
      if (h === T || !MAIN_LABELS.has(h.key)) return;
      const [x, y] = toS(h.wx, h.wy), b = h.key === 'life' ? 13 : 10, w = ctx.measureText(h.label).width + 8;   /* b = the node's reserved box */
      const a = place(w, [[x + b + 3, y], [x - b - 3 - w, y], [x - w / 2, y - b - 10], [x - w / 2, y + b + 10], [x + b + 3, y - 14], [x + b + 3, y + 14], [x - b - 3 - w, y - 14], [x - b - 3 - w, y + 14], [x + b + 16, y], [x - b - 16 - w, y], [x - w / 2, y - b - 22], [x - w / 2, y + b + 22]], false, h.key);
      /* quiet hub labels fade in and out (about 0.2s) instead of blinking when a spot opens or closes */
      const st = LBL.get(h.key); const tgt = a ? 1 : 0;
      st.al = (SHOT || reduced()) ? tgt : clamp((st.al == null ? tgt : st.al) + (tgt ? 1 : -1) * Math.min(0.2, frameDt * 5), 0, 1);
      if (a) { placed.push(a); st.r = a; }
      const R = a || st.r; if (!R || st.al <= 0) return;
      ctx.globalAlpha = st.al;
      ctx.fillStyle = COL.panel; ctx.fillRect(R.x, R.y, R.w, R.h);
      ctx.fillStyle = COL.ink2; ctx.fillText(h.label, R.x + 4, R.y + LH / 2 + .5);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }
  const tip = $('tip');
  let tipW = 206, tipH = 100;
  let tipPos = null;
  function positionTip(sx, sy, age) {
    // diagonal up/down-right then horizontal to the tooltip's left edge
    const down = sy < 150;
    const dx = 54, dy = down ? 54 : -54;
    const ex = sx + dx; let ey = sy + dy;
    let tx = ex + 30;
    let flip = false;
    if (tx + tipW > W - 12) { flip = true; tx = sx - dx - 30 - tipW; }
    /* narrow hero (phones): no room on either side, so the card sits above / below the node, clamped inside the graph */
    const topMin = Math.max(78, ($('hdr') ? $('hdr').offsetHeight : 0) + 8);
    const stack = flip && tx < 12;
    let ty = stack ? (down ? sy + 40 : sy - 40 - tipH) : ey - tipH / 2;
    if (stack) { tx = clamp(sx - tipW * .8, 12, W - tipW - 12); if (ty < topMin) ty = sy + 40; }
    ty = clamp(ty, topMin, Math.max(topMin, Hh - tipH - 24));
    const jy = stack ? (ty > sy ? ty : ty + tipH) : clamp(ey, ty + 12, ty + tipH - 12);
    const x0 = stack ? sx : flip ? sx - 14 * 0.7 : sx + 14 * 0.7, y0 = stack ? sy + (jy > sy ? 14 * 0.7 : -14 * 0.7) : sy + (down ? 14 * 0.7 : -14 * 0.7);
    const jx = stack ? clamp(sx, tx + 12, tx + tipW - 12) : flip ? tx + tipW : tx;
    const ex2 = stack ? jx : flip ? sx - dx : ex;
    if (stack) ey = jy;
    ctx.save();
    ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.2; ctx.globalAlpha = SHOT ? 1 : clamp((age - 0.15) / 0.3, 0, 1);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex2, ey); ctx.lineTo(ex2, ey); ctx.lineTo(jx, jy === ey ? ey : jy); ctx.stroke();
    ctx.fillStyle = COL.gold; ctx.beginPath(); ctx.arc(jx, jy === ey ? ey : jy, 2.2, 0, 6.2832); ctx.fill();
    ctx.restore();
    tip.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
    tip.style.opacity = SHOT ? 1 : clamp((age - 0.2) / 0.3, 0, 1);
  }

  /* ---------- widgets ---------- */
  const bars = $('bars');
  let barDefs = [];
  function buildBars() {
    if (!K || !K.raw || !document.getElementById('bars')) return;
    const R = K.raw, H = K.habit30 || { hits: {}, total: {} };
    const sl = R.sleep || {}, st = R.steps || {}, tr = R.training || {}, lf = R.life || {}, hits = H.hits || {}, tot = H.total || {};
    barDefs = [
      { k: 'sleep', l: 'SLEEP', p: (sl.avg_h_7 || 0) / 6, v: `${sl.avg_h_7 || 0}H / 6H` },
      { k: 'steps', l: 'STEPS', p: (st.avg_7 || 0) / 10000, v: `${((st.avg_7 || 0) / 1000).toFixed(1)}K / 10K` },
      { k: 'training', l: 'EXERCISE', p: (tr.avg_7 || 0) / 60, v: `${Math.round(tr.avg_7 || 0)}M / 60M` },
      { k: 'workouts', l: 'RING DAYS', p: (tr.ring_days_7 || 0) / 7, v: `${tr.ring_days_7 || 0} / 7` },
      { k: 'faith', l: 'FAITH', p: (hits.faith || 0) / (tot.faith || 1), v: `${hits.faith || 0} / ${tot.faith || 0}D` },
      { k: 'log', l: 'MEDIA LOG', p: Math.min(1, (lf.log_7 || 0) / ((((lf.log_30 || 0) / 30) * 7) || 1)), v: `${lf.log_7 || 0}/${(((lf.log_30 || 0) / 30) * 7).toFixed(0)} PACE` }
    ];
    const top = barDefs.reduce((a, b) => (b.p > a.p ? b : a), barDefs[0]);
    barDefs.forEach(b => { b.top = b === top; });
    bars.innerHTML = barDefs.map(b => `<li data-k="${b.k}"><span class="l">${b.l}</span><span class="t"><i class="f"></i></span><span class="v">${b.v}</span></li>`).join('');
  }
  function updateBars(T) {
    if (!document.getElementById('bars') || !T) return;
    const keyFor = { sleep: 'sleep', steps: 'steps', training: 'training', faith: 'faith', medialog: 'log', life: null };
    const hot = keyFor[T.key];
    bars.querySelectorAll('li').forEach((li, i) => {
      const b = barDefs[i];
      if (!b) return;
      li.classList.toggle('on', hot ? b.k === hot : b.top);
      const f = li.querySelector('.f');
      if (f) f.style.width = clamp(b.p, 0, 1) * 100 + '%';
    });
  }

  /* 10 current location: teal wireframe globe, gold dot from data/location.json
     ({ name, label, lat, lon, tz }). the label is unused — location is never written
     on the hud. land: data/globe-land.json; us state borders: data/globe-states.json. */
  const GLOBE_HOME = { name: 'frisco', label: 'frisco, tx', lat: 33.1507, lon: -96.8236, tz: 'America/Chicago' };
  let globeLoc = { name: GLOBE_HOME.name, label: GLOBE_HOME.label, lat: GLOBE_HOME.lat, lon: GLOBE_HOME.lon, tz: GLOBE_HOME.tz };
  let globeLand = [], globeStates = [];
  const globeC = $('globe');
  const globeFullC = $('globe-full');
  const glb = $('glb');
  const globeBtn = $('globebtn');
  let globeVisible = true, globeReduced = false, globeYaw = 0, globeLast = 0, globeReady = false;
  let glbUserYaw = 0, glbUserPitch = 0, glbDrag = null;

  function setGlobeLoc(raw) {
    if (!raw || typeof raw !== 'object') return;
    const name = lc(String(raw.name || raw.city || '')).trim();
    const label = lc(String(raw.label || raw.name || raw.city || '')).trim();
    const lat = Number(raw.lat), lon = Number(raw.lon);
    const tz = String(raw.tz || raw.timezone || '').trim();
    if (name) globeLoc.name = name;
    if (label) globeLoc.label = label;
    if (lat >= -90 && lat <= 90) globeLoc.lat = lat;
    if (lon >= -180 && lon <= 180) globeLoc.lon = lon;
    if (tz) globeLoc.tz = tz;
  }

  function decodeGlobeLand(data) {
    const rings = (data && data.rings) || (Array.isArray(data) ? data : []);
    const q = Number(data && data.q) || 10;
    const out = [];
    for (let i = 0; i < rings.length; i++) {
      const flat = rings[i];
      if (!flat || flat.length < 6) continue;
      const pts = [];
      for (let j = 0; j + 1 < flat.length; j += 2) pts.push({ lon: flat[j] / q, lat: flat[j + 1] / q });
      if (pts.length >= 3) out.push(pts);
    }
    return out;
  }

  function isGlbOpen() {
    const el = document.getElementById('glb');
    return !!(el && el.classList.contains('on'));
  }

  function globeLonDelta(a, b) {
    let d = b - a;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  function globeProject(lat, lon, cLon, cLat, R, cx, cy) {
    const φ = lat * Math.PI / 180, λ = lon * Math.PI / 180;
    const λ0 = cLon * Math.PI / 180, φ0 = cLat * Math.PI / 180;
    let dλ = λ - λ0;
    while (dλ > Math.PI) dλ -= Math.PI * 2;
    while (dλ < -Math.PI) dλ += Math.PI * 2;
    const cosφ = Math.cos(φ), sinφ = Math.sin(φ), cosφ0 = Math.cos(φ0), sinφ0 = Math.sin(φ0), cosd = Math.cos(dλ);
    const x = cosφ * Math.sin(dλ);
    const y = cosφ0 * sinφ - sinφ0 * cosφ * cosd;
    const z = sinφ0 * sinφ + cosφ0 * cosφ * cosd;
    return { x: cx + R * x, y: cy - R * y, z: z };
  }

  function globeLerp(a, b, t) {
    let lon = a.lon + globeLonDelta(a.lon, b.lon) * t;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat: a.lat + (b.lat - a.lat) * t, lon: lon };
  }

  function globeStroke(ctx, pts, cLon, cLat, R, cx, cy, front) {
    if (!pts || pts.length < 2) return;
    const proj = p => globeProject(p.lat, p.lon, cLon, cLat, R, cx, cy);
    ctx.beginPath();
    let drawing = false, last = null, lastP = null, segs = 0;
    const maxJump = R * 0.85;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = proj(p);
      const vis = q.z > 0;
      if (last) {
        const lastVis = last.z > 0;
        const geo = Math.hypot(globeLonDelta(lastP.lon, p.lon), p.lat - lastP.lat);
        if (geo > 40 || Math.hypot(q.x - last.x, q.y - last.y) > maxJump) { drawing = false; last = q; lastP = p; continue; }
        if (lastVis !== vis) {
          const a = proj(lastP), b = q;
          const t = a.z === b.z ? 0.5 : a.z / (a.z - b.z);
          const mid = proj(globeLerp(lastP, p, t < 0 ? 0 : t > 1 ? 1 : t));
          if (front ? lastVis : !lastVis) {
            if (!drawing) { ctx.moveTo(last.x, last.y); drawing = true; }
            ctx.lineTo(mid.x, mid.y); segs++;
            drawing = false;
          } else {
            ctx.moveTo(mid.x, mid.y); drawing = true;
          }
        }
      }
      if (front ? vis : !vis) {
        if (!drawing) { ctx.moveTo(q.x, q.y); drawing = true; }
        else { ctx.lineTo(q.x, q.y); segs++; }
      } else {
        drawing = false;
      }
      last = q; lastP = p;
    }
    if (segs) ctx.stroke();
  }

  function globeMeridians(step) {
    const lines = [];
    for (let lon = -180; lon < 180; lon += step) {
      const pts = [];
      for (let lat = -80; lat <= 80; lat += 5) pts.push({ lat: lat, lon: lon });
      lines.push(pts);
    }
    return lines;
  }
  function globeParallels(step) {
    const lines = [];
    for (let lat = -75; lat <= 75; lat += step) {
      const pts = [];
      for (let lon = -180; lon <= 180; lon += 5) pts.push({ lat: lat, lon: lon });
      lines.push(pts);
    }
    return lines;
  }
  const GLOBE_MER = globeMeridians(30);
  const GLOBE_PAR = globeParallels(15);

  function paintGlobe(canvas, now, opt) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = sizeCanvas(canvas);
    const w = size[0], h = size[1];
    if (w < 2 || h < 2) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pad = opt.pad == null ? 4 : opt.pad;
    const glow = opt.glow == null ? 3.5 : opt.glow;
    const core = opt.core == null ? 1.35 : opt.core;
    const zoom = opt.zoom || 0;
    const base = Math.min(w, h);
    const R = zoom ? Math.max(8, base * zoom) : Math.max(8, base / 2 - pad - glow);
    const cx = w * 0.5, cy = h * 0.5;
    const cLon = opt.cLon, cLat = opt.cLat;
    const teal = (COL && COL.teal) || '#1AADB3';
    const gold = (COL && COL.gold) || '#FFD700';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = teal;
    ctx.lineWidth = zoom ? 1.3 : 1.1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    ctx.lineWidth = zoom ? 0.7 : 0.6;
    ctx.strokeStyle = teal;
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < GLOBE_MER.length; i++) globeStroke(ctx, GLOBE_MER[i], cLon, cLat, R, cx, cy, false);
    for (let i = 0; i < GLOBE_PAR.length; i++) globeStroke(ctx, GLOBE_PAR[i], cLon, cLat, R, cx, cy, false);
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < globeLand.length; i++) globeStroke(ctx, globeLand[i], cLon, cLat, R, cx, cy, false);

    ctx.lineWidth = zoom ? 0.7 : 0.6;
    ctx.globalAlpha = 0.38;
    for (let i = 0; i < GLOBE_MER.length; i++) globeStroke(ctx, GLOBE_MER[i], cLon, cLat, R, cx, cy, true);
    for (let i = 0; i < GLOBE_PAR.length; i++) globeStroke(ctx, GLOBE_PAR[i], cLon, cLat, R, cx, cy, true);
    ctx.lineWidth = zoom ? 1.15 : 1.05;
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < globeLand.length; i++) globeStroke(ctx, globeLand[i], cLon, cLat, R, cx, cy, true);

    const states = opt.states;
    if (states && states.length) {
      ctx.lineWidth = zoom ? 1.05 : 0.85;
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < states.length; i++) globeStroke(ctx, states[i], cLon, cLat, R, cx, cy, false);
      ctx.globalAlpha = 0.92;
      for (let i = 0; i < states.length; i++) globeStroke(ctx, states[i], cLon, cLat, R, cx, cy, true);
    }

    const dot = globeProject(globeLoc.lat, globeLoc.lon, cLon, cLat, R, cx, cy);
    if (dot.z > -0.05) {
      const t = now == null ? Date.now() : (typeof now === 'number' ? now : Date.now());
      const pulse = globeReduced ? 1 : ((t / 1400) % 1 < 0.6 ? 1 : 0.4);
      const vis = Math.max(0, Math.min(1, (dot.z + 0.05) / 0.6));
      ctx.fillStyle = gold;
      ctx.globalAlpha = 0.4 * vis * pulse;
      ctx.beginPath(); ctx.arc(dot.x, dot.y, glow, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = vis * Math.max(0.85, pulse);
      ctx.beginPath(); ctx.arc(dot.x, dot.y, core, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    globeReady = true;
  }

  function drawGlobe(now) {
    const c = document.getElementById('globe') || globeC;
    if (!c) return;
    const cLon = globeLoc.lon + (globeReduced ? 0 : globeYaw);
    const cLat = globeLoc.lat * 0.7;
    paintGlobe(c, now, { cLon: cLon, cLat: cLat, pad: 3, glow: 3.2, core: 1.3 });
  }

  function drawGlobeFull(now) {
    const c = document.getElementById('globe-full') || globeFullC;
    if (!c) return;
    const t = now == null ? Date.now() : (typeof now === 'number' ? now : Date.now());
    const wobY = globeReduced ? 0 : 8 * Math.sin(t / 9000 * Math.PI * 2);
    const wobP = globeReduced ? 0 : 2.2 * Math.sin(t / 11000 * Math.PI * 2);
    let cLat = globeLoc.lat + glbUserPitch + wobP;
    if (cLat > 70) cLat = 70; else if (cLat < -70) cLat = -70;
    const cLon = globeLoc.lon + glbUserYaw + wobY;
    paintGlobe(c, t, { cLon: cLon, cLat: cLat, zoom: 1.85, glow: 10, core: 4.2, states: globeStates });
  }

  function relayoutGlb() {
    if (isGlbOpen()) drawGlobeFull(Date.now());
  }

  function stepGlobe(now) {
    const hidden = typeof document.hidden === 'boolean' && document.hidden;
    const full = isGlbOpen();
    const t = now == null ? performance.now() : now;
    if (!globeReduced && globeVisible && !hidden && !full) {
      if (globeLast) {
        const dt = Math.min(0.08, Math.max(0, (t - globeLast) / 1000));
        globeYaw += dt * (360 / 56);
        if (globeYaw >= 360) globeYaw -= 360;
      }
      globeLast = t;
    } else {
      globeLast = t;
    }
    if (hidden) return;
    if (full) drawGlobeFull(now == null ? Date.now() : now);
    else drawGlobe(now == null ? Date.now() : now);
  }

  function openGlb() {
    const el = document.getElementById('glb');
    if (!el || el.classList.contains('on')) return;
    glbUserYaw = 0; glbUserPitch = 0; glbDrag = null;
    el.classList.add('on');
    el.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('glb-on');
    ovPush('glb');
    if (typeof fitOverlays === 'function') fitOverlays();
    requestAnimationFrame(() => drawGlobeFull(Date.now()));
  }

  function closeGlb() {
    const el = document.getElementById('glb');
    if (!el || !el.classList.contains('on')) return;
    el.classList.remove('on');
    el.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('glb-on');
    glbDrag = null;
    const c = document.getElementById('globe-full');
    if (c) c.classList.remove('is-drag');
    ovDismiss('glb');
    globeLast = performance.now();
    drawGlobe(Date.now());
  }

  function bindGlbDrag(canvas) {
    if (!canvas) return;
    canvas.addEventListener('pointerdown', ev => {
      if (ev.button != null && ev.button !== 0) return;
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      glbDrag = { x: ev.clientX, y: ev.clientY, yaw: glbUserYaw, pitch: glbUserPitch };
      canvas.classList.add('is-drag');
    });
    canvas.addEventListener('pointermove', ev => {
      if (!glbDrag) return;
      ev.preventDefault();
      const dx = ev.clientX - glbDrag.x, dy = ev.clientY - glbDrag.y;
      glbUserYaw = glbDrag.yaw - dx * 0.16;
      let p = glbDrag.pitch + dy * 0.16;
      if (p > 40) p = 40; else if (p < -40) p = -40;
      glbUserPitch = p;
      drawGlobeFull(Date.now());
    });
    const end = () => {
      if (!glbDrag) return;
      glbDrag = null;
      canvas.classList.remove('is-drag');
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function initGlobe() {
    if (!document.getElementById('globe')) return;
    try {
      globeReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const mq = matchMedia('(prefers-reduced-motion: reduce)');
      const onMq = e => { globeReduced = !!(e && e.matches); stepGlobe(performance.now()); };
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    } catch (e) {}
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { globeLast = performance.now(); stepGlobe(performance.now()); } });
    if (typeof IntersectionObserver === 'function') {
      try {
        const io = new IntersectionObserver(entries => {
          globeVisible = entries.some(e => e.isIntersecting);
          if (globeVisible) { globeLast = performance.now(); stepGlobe(performance.now()); }
        }, { threshold: 0.05 });
        const host = document.getElementById('w10') || globeC;
        if (host) io.observe(host);
      } catch (e) {}
    }
    if (globeBtn && globeBtn.addEventListener) {
      globeBtn.addEventListener('click', openGlb);
      globeBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGlb(); } });
    }
    const x = document.getElementById('glb-x');
    if (x) x.addEventListener('click', closeGlb);
    addEventListener('keydown', e => { if (e.key === 'Escape' && isGlbOpen() && ovStack[ovStack.length - 1] === 'glb') { e.preventDefault(); closeGlb(); } });
    bindGlbDrag(document.getElementById('globe-full') || globeFullC);
    ovClosers.glb = closeGlb;
    drawGlobe(Date.now());
    Promise.all([
      fetch('data/location.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/globe-land.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/globe-states.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)
    ]).then(triple => {
      const loc = triple[0], land = triple[1], states = triple[2];
      if (loc) setGlobeLoc(loc);
      if (land) globeLand = decodeGlobeLand(land);
      if (states) globeStates = decodeGlobeLand(states);
      drawGlobe(Date.now());
      if (isGlbOpen()) drawGlobeFull(Date.now());
    });
  }
  try { initGlobe(); } catch (e) { console.error('initGlobe', e); }

  /* 11 DAILY QUOTE full screen: the venice mural from the old site. one star per daily quote; a star turns teal once this device has opened it, and a gold trail leads to today's.
     mural-quote.js / .css and assets/mural/ load the first time it opens, so the hud never pays for them. what it remembers stays on this device (localStorage, optional) */
  const qlb = $('qlb'), qlbBody = $('qlb-body');
  const MQ_V = '5f553c3f16';
  let mq = null, mqLoad = null;
  function loadMq() {
    if (mqLoad) return mqLoad;
    const css = new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'mural-quote.css?v=' + MQ_V; l.onload = l.onerror = res; document.head.appendChild(l); });
    mqLoad = Promise.all([import('./mural-quote.js?v=' + MQ_V), css]).then(r => (mq = r[0].create({ body: qlbBody, count: $('qlb-n'), quotes: () => K.quotes, ovPush, ovDismiss, ovClosers })), e => { mqLoad = null; throw e; });
    return mqLoad;
  }
  function openQlb() {
    if (!K || !K.quotes.length) return;
    const was = qlb.classList.contains('on');
    $('qlb-n').textContent = K.quotes.length + (K.quotes.length === 1 ? ' QUOTE' : ' QUOTES');
    qlb.classList.add('on'); qlb.setAttribute('aria-hidden', 'false'); document.documentElement.classList.add('qlb-on');
    if (!was) ovPush('qlb');
    loadMq().then(m => { if (qlb.classList.contains('on')) m.open(); }, () => { if (!qlbBody.firstChild) qlbBody.innerHTML = '<p class="qlb-err">couldn’t load the mural. close and try again.</p>'; });
  }
  function closeQlb() {
    if (!qlb.classList.contains('on')) return;
    if (mq) mq.close();
    qlb.classList.remove('on'); qlb.setAttribute('aria-hidden', 'true'); document.documentElement.classList.remove('qlb-on');
    ovDismiss('qlb');
  }
  qlb.addEventListener('click', e => { if (e.target.closest('#qlb-x')) closeQlb(); });
  addEventListener('keydown', e => {
    if (!qlb.classList.contains('on')) return;
    if (e.key === 'Escape') { if (mq && mq.cardOpen()) mq.closeCard(); else closeQlb(); } else if (mq) mq.key(e);
  });
  $('qbtn').addEventListener('click', openQlb);
  $('qbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openQlb(); } });
  // node inspector, tooltip, tags, ratio, life score, pulse, radar, habit, tree, feed, quote
  function setTooltip(T) {
    $('tip-t').textContent = T.label; $('tip-s').textContent = 'MATCHED';
    $('tip-kv').innerHTML = T.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    tipH = tip.offsetHeight || 100;
  }
  function setInspector(T) {
    $('i-t').textContent = T.label;
    $('i-m').textContent = `${T.crumb} / ${T.hub ? 'KRONOS HUB' : 'VAULT NODE'} / MATCHED`;
    $('i-d').textContent = T.desc;
    $('t02').textContent = T.key === 'now' ? (NP().real ? 'REAL' : 'SAMPLE') : 'REAL';
  }
  function lifeInk(el) {
    if (!el) return null;
    const box = el.getBoundingClientRect();
    let left = box.left, right = box.right, top = box.top, bottom = box.bottom;
    try {
      const r = document.createRange();
      r.selectNodeContents(el);
      const rects = [...r.getClientRects()];
      if (rects.length) {
        left = Math.min(left, ...rects.map(a => a.left));
        right = Math.max(right, ...rects.map(a => a.right));
        top = Math.min(top, ...rects.map(a => a.top));
        bottom = Math.max(bottom, ...rects.map(a => a.bottom));
      }
    } catch (e) {}
    try {
      const cs = getComputedStyle(el);
      const ctx = (lifeInk._c || (lifeInk._c = document.createElement('canvas'))).getContext('2d');
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText(el.textContent || '');
      /* actualBoundingBoxRight can exceed the advance: italic / last-glyph overhang */
      const extraR = Math.max(0, (m.actualBoundingBoxRight || 0) - m.width);
      const extraL = Math.max(0, -(m.actualBoundingBoxLeft || 0));
      left -= extraL;
      right += extraR;
    } catch (e) {}
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  }
  function lifeOverlap() {
    const box = $('w12') && $('w12').querySelector('.b');
    const g = $('ls-grid');
    if (!box || !g) return ['life score: missing grid'];
    const br = box.getBoundingClientRect(), mr = $('w12').getBoundingClientRect();
    const vals = [$('ls-n'), $('ls-7'), $('ls-30')].map(lifeInk);
    const legs = [...g.querySelectorAll('.ls-l')].map(el => el.getBoundingClientRect());
    const seps = [...g.querySelectorAll('.ls-sep')];
    const scoreSeps = seps.filter(el => !el.classList.contains('ls-lsep')).map(lifeInk);
    const bad = [];
    const inside = (r, frame, name) => {
      if (r.left < frame.left - 0.75) bad.push(`${name} overflows left ${(r.left - frame.left).toFixed(2)}`);
      if (r.right > frame.right + 0.75) bad.push(`${name} overflows right ${(r.right - frame.right).toFixed(2)}`);
    };
    vals.forEach((r, i) => { if (r) inside(r, br, ['latest', '7d', '30d'][i]); });
    scoreSeps.forEach((r, i) => { if (r) inside(r, br, 'sep' + i); });
    inside({ left: g.getBoundingClientRect().left, right: g.getBoundingClientRect().right }, br, 'grid');
    const pairs = [[vals[0], scoreSeps[0], 'latest / sep'], [scoreSeps[0], vals[1], 'sep / 7d'], [vals[1], scoreSeps[1], '7d / sep'], [scoreSeps[1], vals[2], 'sep / 30d']];
    pairs.forEach(([a, b, name]) => {
      if (!a || !b) { bad.push(`${name}: missing box`); return; }
      const gap = b.left - a.right;
      if (gap < 0.75) bad.push(`${name} overlap gap=${gap.toFixed(2)}`);
    });
    legs.forEach((r, i) => {
      if (!vals[i] || !r) return;
      const vm = (vals[i].left + vals[i].right) / 2, lm = (r.left + r.right) / 2;
      if (Math.abs(vm - lm) > 3) bad.push(`legend ${['latest', '7d', '30d'][i]} off-center by ${(lm - vm).toFixed(2)}`);
    });
    return bad;
  }
  function fitLife() {
    const g = $('ls-grid'), box = $('w12') && $('w12').querySelector('.b');
    if (!g || !box) return;
    const avail = box.clientWidth;
    if (avail < 8) return;
    /* measure intrinsic row width at 100px with max-content columns so scrollWidth
       is the real text width (a 1fr / width:100% grid reports scrollWidth === clientWidth,
       which previously let the binary search pick a font that was too large). */
    const prevLs = g.style.getPropertyValue('--ls');
    g.style.width = 'max-content';
    g.style.gridTemplateColumns = 'max-content max-content max-content max-content max-content';
    g.style.setProperty('--ls', '100px');
    void g.offsetWidth;
    const raw = Math.max(g.scrollWidth, g.getBoundingClientRect().width);
    g.style.width = '';
    g.style.gridTemplateColumns = '';
    if (!(raw > 0)) { if (prevLs) g.style.setProperty('--ls', prevLs); return; }
    /* 10% safety covers italic ink that layout width / scrollWidth miss, plus subpixel rounding */
    let fs = Math.max(11, Math.min(28, (avail * 0.90) / (raw / 100)));
    g.style.setProperty('--ls', fs + 'px');
    void g.offsetWidth;
    for (let i = 0; i < 14 && lifeOverlap().length; i++) {
      fs *= 0.95;
      if (fs < 11) break;
      g.style.setProperty('--ls', fs + 'px');
      void g.offsetWidth;
    }
  }
  function setLife(T) {
    const L = K.life;
    $('ls-n').textContent = L.last.toFixed(2);
    $('ls-7').textContent = L.a7.toFixed(2);
    $('ls-30').textContent = L.a30.toFixed(2);
    $('ls-a').textContent = md(L.through); /* latest COMPLETE scored day, never the partial export day */
    $('t12').textContent = 'INDEX';
    $('ls-b').textContent = `fth ${L.weights.faith} · ex ${L.weights.exercise} · code ${L.weights.code} · stp ${L.weights.steps} · slp ${L.weights.sleep}`;
    $('w12').title = `targets: ${L.targets.exercise_min}m x ${L.targets.exercise_days_per_week}d a week · ${L.targets.sleep_min / 60}h sleep · ${L.targets.steps / 1000}k steps · through ${md(L.through)}`;
    fitLife();
  }
  function setStat(T) {
    const s = $('stat-n'); if (!s) return; s.textContent = T.stat.n; s.className = T.stat.gold ? 'gold' : '';
    s.style.fontSize = T.stat.small ? '15px' : ''; $('stat-l').textContent = T.stat.l;
  }

  // pulse stream
  const pulseC = $('pulse'), pctx = pulseC.getContext('2d');
  let pulseY = [], pulseLabel = '', pulseT0 = 0;
  function sizeCanvas(c) { const r = c.getBoundingClientRect(); const w = Math.max(10, c.offsetWidth), h = Math.max(10, c.offsetHeight); if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } return [w, h]; }
  function setPulse(T) {
    const s = T.series === 'life' ? K.series.life : (K.series[T.series] || K.series.life);
    pulseY = s.ys.slice(-64); pulseLabel = s.label; pulseT0 = NOW();
    const ys = pulseY, avg = ys.reduce((a, b) => a + b, 0) / ys.length;
    const f = v => (Math.abs(v) >= 1000 ? fmt(v) : f1(v));
    $('t03').textContent = s.label.split(' · ')[1].toUpperCase();
    $('pr').innerHTML = `<span class="pl">${esc(s.label.split(' · ')[0].toUpperCase())}</span><i class="ps"> · </i><span class="nb">LAST <b>${f(ys[ys.length - 1])}</b></span> · <span class="nb">AVG ${f(avg)}</span>`;
  }
  function drawPulse(now, t) {
    const [w, h] = sizeCanvas(pulseC); pctx.setTransform(dpr, 0, 0, dpr, 0, 0); pctx.clearRect(0, 0, w, h);
    const ys = pulseY; if (!ys.length) return;
    const lo = Math.min(0, ...ys), hi = Math.max(...ys) || 1; const n = ys.length;
    const gap = 1, bw = Math.max(1.5, (w - gap * (n - 1)) / n);
    const age = SHOT ? 9 : (now - pulseT0) / 1000; const scan = SHOT ? n - 3 : Math.floor(((now / 90) % (n + 8)));
    pctx.strokeStyle = COL.line2; pctx.lineWidth = 1; pctx.beginPath(); pctx.moveTo(0, h - .5); pctx.lineTo(w, h - .5); pctx.stroke();
    for (let i = 0; i < n; i++) {
      const rv = ease(clamp(age * 1.6 - i / n * 0.8, 0, 1));
      const bh = Math.max(1.5, (ys[i] - lo) / (hi - lo || 1) * (h - 5)) * rv;
      const x = i * (bw + gap);
      pctx.fillStyle = i === n - 1 ? COL.gold : (Math.abs(i - scan) <= 1 ? COL.teal2 : COL.teal);
      pctx.globalAlpha = i === n - 1 ? 1 : (0.55 + 0.45 * (i / n));
      pctx.fillRect(x, h - 1 - bh, bw, bh);
    }
    pctx.globalAlpha = 1;
  }

  // life radar
  const radarC = $('radar'), rctx = radarC.getContext('2d');
  const AX = ['sleep', 'steps', 'exercise', 'faith', 'code'];
  const AXL = ['SLEEP', 'STEPS', 'EXERCISE', 'FAITH', 'CODE'];
  let rv = [0, 0, 0, 0, 0], rt = [0, 0, 0, 0, 0], rAxis = -1, rMode = SHOT ? 0 : 2;  /* the markup says 7D: the first setRadar() (+1) lands on 7D, no 7D -> 30D flash */
  const MODES = [['7D', 'parts7'], ['30D', 'parts30'], ['1D', 'parts1']];
  function setRadar(T) {
    rAxis = T.axis;
    if (!SHOT) rMode = (rMode + 1) % 3;
    const m = MODES[rMode]; $('t01').textContent = m[0];
    rt = AX.map(a => (K.life[m[1]][a] || 0) * 100);
    if (SHOT || reduced()) { rv = rt.slice(); }
  }
  function drawRadar(dt) {
    const [w, h] = sizeCanvas(radarC); rctx.setTransform(dpr, 0, 0, dpr, 0, 0); rctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) rv[i] += (rt[i] - rv[i]) * (SHOT ? 1 : Math.min(1, dt * 3.2));
    const cx = Math.min(w * 0.3, 112), cy = h / 2 + 1, R = Math.min(h / 2 - 14, 40);
    const ang = i => -Math.PI / 2 + i * 2 * Math.PI / 5;
    rctx.lineWidth = 1; rctx.strokeStyle = COL.line2;
    [0.33, 0.66, 1].forEach(s => { rctx.beginPath(); for (let i = 0; i < 5; i++) { const x = cx + Math.cos(ang(i)) * R * s, y = cy + Math.sin(ang(i)) * R * s; i ? rctx.lineTo(x, y) : rctx.moveTo(x, y); } rctx.closePath(); rctx.stroke(); });
    rctx.beginPath(); for (let i = 0; i < 5; i++) { rctx.moveTo(cx, cy); rctx.lineTo(cx + Math.cos(ang(i)) * R, cy + Math.sin(ang(i)) * R); } rctx.stroke();
    // 30d outline in gold hairline
    rctx.beginPath(); AX.forEach((a, i) => { const v = (K.life.parts30[a] || 0), x = cx + Math.cos(ang(i)) * R * v, y = cy + Math.sin(ang(i)) * R * v; i ? rctx.lineTo(x, y) : rctx.moveTo(x, y); }); rctx.closePath();
    rctx.strokeStyle = COL.gold; rctx.setLineDash([3, 3]); rctx.stroke(); rctx.setLineDash([]);
    // morphing fill
    rctx.beginPath(); rv.forEach((v, i) => { const x = cx + Math.cos(ang(i)) * R * v / 100, y = cy + Math.sin(ang(i)) * R * v / 100; i ? rctx.lineTo(x, y) : rctx.moveTo(x, y); }); rctx.closePath();
    rctx.fillStyle = COL.light ? 'rgba(26,173,179,.28)' : 'rgba(26,173,179,.34)'; rctx.fill(); rctx.strokeStyle = COL.teal; rctx.lineWidth = 1.6; rctx.stroke();
    rv.forEach((v, i) => { const x = cx + Math.cos(ang(i)) * R * v / 100, y = cy + Math.sin(ang(i)) * R * v / 100; rctx.fillStyle = i === rAxis ? COL.gold : COL.teal; rctx.beginPath(); rctx.arc(x, y, i === rAxis ? 3 : 1.8, 0, 6.2832); rctx.fill(); });
    // perimeter numbers
    rctx.font = (FL ? 'italic 700 9px' : 'italic 700 7.5px') + ' "JetBrains Mono", monospace'; rctx.textBaseline = 'middle';
    AX.forEach((a, i) => {
      const c = Math.cos(ang(i)), s = Math.sin(ang(i));
      const x = cx + c * (R + 5), y = cy + s * (R + 5);
      const txt = `${AXL[i]} ${Math.round(rv[i])}`;
      rctx.fillStyle = i === rAxis ? COL.goldtxt : COL.ink2;
      rctx.textAlign = Math.abs(c) < 0.2 ? 'center' : (c > 0 ? 'left' : 'right');
      rctx.fillText(txt, x, y + (s < -0.5 ? -3 : (s > 0.5 ? 4 : 0)));
    });
    // legend
    const lx = Math.min(cx + R + 62, w - 72); rctx.textAlign = 'left'; rctx.font = (FL ? 'italic 600 9px' : 'italic 600 8.5px') + ' "JetBrains Mono", monospace';
    const rows = [['7D', K.life.parts7], ['30D', K.life.parts30], ['1D', K.life.parts1]];
    rctx.fillStyle = COL.ink2; rctx.fillText('WINDOW / AVG', lx, cy - 24);
    rows.forEach(([n, p], i) => {
      const on = MODES[rMode][0] === n, y = cy - 10 + i * 13;
      rctx.fillStyle = on ? COL.teal : COL.ink2; rctx.fillRect(lx, y - 3, 6, 6);
      rctx.fillStyle = on ? COL.ink : COL.ink2; rctx.fillText(`${n}  ${(AX.reduce((s, a) => s + (p[a] || 0), 0) / 5 * 100).toFixed(0)}`, lx + 11, y + .5);
    });
  }

  // habit matrix
  const habitC = $('habit'), hctx = habitC.getContext('2d');
  // rows top to bottom: code (the old /grind code grid: commits, bots, prs, rides, journal, workouts), workouts, steps, sleep, faith
  const HROWS = [['CODE', 'code'], ['WORKOUTS', 'exercise'], ['STEPS 10K', 'steps'], ['SLEEP 6H', 'sleep'], ['FAITH', 'faith']];
  const hotRow = { build: 0, training: 1, steps: 2, sleep: 3, faith: 4, life: -1 };
  function drawHabit(now) {
    const [w, h] = sizeCanvas(habitC); hctx.setTransform(dpr, 0, 0, dpr, 0, 0); hctx.clearRect(0, 0, w, h);
    const Hh2 = habit30View(), lw = 52, top = 10, n = 30;
    const cw = (w - lw) / n, rh = (h - top - 2) / HROWS.length;
    hctx.font = (FL ? 'italic 700 9px' : 'italic 700 7.5px') + ' "JetBrains Mono", monospace'; hctx.textBaseline = 'middle';
    hctx.fillStyle = COL.ink2; hctx.textAlign = 'left'; hctx.fillText('30D', lw, 4); hctx.textAlign = 'right'; hctx.fillText('0D', w, 4);
    const hr = hotRow[targets[active].key]; const pulse = SHOT ? 1 : (0.5 + 0.5 * Math.sin(now / 300));
    HROWS.forEach(([lab, key], r) => {
      const y = top + r * rh;
      hctx.fillStyle = r === hr ? COL.goldtxt : COL.ink2; hctx.textAlign = 'left'; hctx.fillText(lab, 0, y + rh / 2);
      const bar = Hh2.bars[key];
      for (let c = 0; c < n; c++) {
        const v = Hh2.cells[key][c]; const x = lw + c * cw;
        if (v == null) { hctx.strokeStyle = COL.line2; hctx.strokeRect(x + 1.5, y + 1.5, cw - 3, rh - 3); continue; }
        const frac = clamp(v / bar, 0, 1);
        if (frac >= 1) { hctx.fillStyle = COL.teal; hctx.globalAlpha = 1; }
        else if (frac > 0) { hctx.fillStyle = COL.teal; hctx.globalAlpha = 0.18 + 0.4 * frac; }
        else { hctx.fillStyle = COL.line2; hctx.globalAlpha = 0.9; }
        hctx.fillRect(x + 1, y + 1, cw - 2, rh - 2); hctx.globalAlpha = 1;
        if (c === n - 1) { hctx.strokeStyle = COL.gold; hctx.lineWidth = 1.4; hctx.globalAlpha = 0.6 + 0.4 * pulse; hctx.strokeRect(x + .5, y + .5, cw - 1, rh - 1); hctx.globalAlpha = 1; hctx.lineWidth = 1; }
      }
    });
  }

  // habit matrix full screen: the old /grind year grids (code, workouts, steps, sleep, faith),
  // fed by K.habitYear from the same sources as the 30-day card. weeks start on sunday (sun–sat, sunday on top).
  const habitBtn = $('habitbtn'), hlb = $('hlb'), hgrids = $('hgrids');
  const HSHORT = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const HLONG = 'january february march april may june july august september october november december'.split(' ');
  const STEPS_CUTS = [2500, 5000, 7500, 10000];
  const EX_CUTS = [14, 29, 59, 89];
  const CODE_CUTS = [2, 8, 14, 24];
  const SLEEP_STREAK = 70;
  const habitReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hParse = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const hFmt = ms => { const dt = new Date(ms); return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0'); };
  const hAdd = (iso, n) => hFmt(hParse(iso) + n * 86400000);
  // America/Chicago calendar day from the clock, not from the last health export.
  // the today marker must move at midnight even when that day has no data yet.
  function chicagoToday(ms) {
    const d = new Date(ms == null ? Date.now() : ms);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    const g = k => (parts.find(p => p.type === k) || {}).value || '';
    return `${g('year')}-${g('month')}-${g('day')}`;
  }
  function habit30View() {
    const today = chicagoToday();
    const dates = [];
    for (let i = 29; i >= 0; i--) dates.push(hAdd(today, -i));
    const Y = (K && K.habitYear) || {}, H = (K && K.habit30) || {};
    const by = { code: {}, exercise: {}, steps: {}, sleep: {}, faith: {} };
    (H.dates || []).forEach((iso, i) => { Object.keys(by).forEach(k => { const c = (H.cells || {})[k]; if (c) by[k][iso] = c[i]; }); });
    const cells = { code: [], exercise: [], steps: [], sleep: [], faith: [] };
    dates.forEach(iso => {
      const cd = Y.code && Y.code.days && Y.code.days[iso];
      cells.code.push(cd && cd.total != null ? cd.total : (iso in by.code ? by.code[iso] : null));
      const ex = Y.workouts && Y.workouts.exercise && Y.workouts.exercise[iso];
      cells.exercise.push(ex != null ? ex : (iso in by.exercise ? by.exercise[iso] : null));
      const st = Y.steps && Y.steps.days ? Y.steps.days[iso] : null;
      const stn = typeof st === 'number' ? st : (st && st.steps);
      cells.steps.push(stn != null ? stn : (iso in by.steps ? by.steps[iso] : null));
      const sl = Y.sleep && Y.sleep.days && Y.sleep.days[iso];
      cells.sleep.push(sl && sl.asleep_min != null ? sl.asleep_min : (iso in by.sleep ? by.sleep[iso] : null));
      const fa = Y.faith || {};
      const no = new Set(fa.no || []);
      if (fa.start && iso >= fa.start && iso <= today) cells.faith.push(no.has(iso) ? 0 : 1);
      else cells.faith.push(iso in by.faith ? by.faith[iso] : null);
    });
    return { dates, cells, bars: H.bars || { code: 25, exercise: 60, steps: 10000, sleep: 360, faith: 1 } };
  }
  const hWeekday = iso => new Date(hParse(iso)).getUTCDay(); // 0 sunday … 6 saturday
  const hCommas = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const hShort = iso => HSHORT[+iso.slice(5, 7) - 1] + ' ' + (+iso.slice(8));
  const hMonth = ym => ym ? (HLONG[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4)) : '—';
  const hUnit = (n, unit) => n === 1 ? unit : (unit === 'entry' ? 'entries' : (unit.endsWith('s') ? unit : unit + 's'));
  function hLevel(v, t) {
    if (!t || v <= 0) return 0;
    let lv = 1;
    for (let i = 0; i < t.length; i++) { if (v <= t[i]) return lv; lv++; }
    return lv;
  }
  function hThresholds(values) {
    const pos = values.filter(v => v > 0).sort((a, b) => a - b);
    if (!pos.length) return null;
    const at = p => pos[Math.min(pos.length - 1, Math.max(0, Math.ceil(p * pos.length) - 1))];
    const raw = [0.2, 0.4, 0.6, 0.8].map(at), uniq = [...new Set(pos)], cuts = [];
    raw.forEach(c => {
      const prev = cuts.length ? cuts[cuts.length - 1] : 0;
      if (c > prev) { cuts.push(c); return; }
      const higher = uniq.filter(u => u > prev);
      cuts.push(higher.length ? higher[0] : prev);
    });
    return cuts;
  }
  function hGridFor(today) {
    const start = hAdd(today, -364);
    const gridStart = hAdd(start, -hWeekday(start));
    const gridEnd = hAdd(today, (6 - hWeekday(today) + 7) % 7);
    const weeks = [];
    for (let iso = gridStart; iso <= gridEnd;) {
      const col = [];
      for (let i = 0; i < 7; i++) { col.push(iso); iso = hAdd(iso, 1); }
      weeks.push(col);
    }
    return { start, today, weeks };
  }
  function hBuild(section, model) {
    const weeks = model.weeks;
    const graph = section.querySelector('.graph');
    graph.style.setProperty('--weeks', String(weeks.length));
    section.dataset.start = model.start;
    section.dataset.today = model.today;
    const labels = weeks.map(col => {
      const hit = col.find(d => d.slice(8) === '01' && d <= model.today);
      return hit ? HSHORT[+hit.slice(5, 7) - 1] : '';
    });
    if (!labels[0]) labels[0] = HSHORT[+weeks[0][0].slice(5, 7) - 1];
    let prev = -10;
    labels.forEach((lab, i) => { if (!lab) return; if (i - prev < 3) labels[i] = ''; else prev = i; });
    const months = section.querySelector('.months');
    const box = section.querySelector('.weeks');
    months.replaceChildren(); box.replaceChildren();
    weeks.forEach((col, i) => {
      const lab = document.createElement('span');
      const word = document.createElement('span');
      word.textContent = labels[i];
      lab.appendChild(word);
      if (labels[i] && weeks.length - i <= 2) { lab.classList.add('edge'); lab.style.setProperty('--mc', String(i + 1)); }
      months.appendChild(lab);
      col.forEach(iso => {
        const future = iso > model.today;
        const el = document.createElement('span');
        el.className = 'cell' + (future ? ' future' : '') + (iso === model.today ? ' today' : '');
        el.dataset.date = iso; el.dataset.lv = '0';
        if (iso === model.today) el.setAttribute('aria-current', 'date');
        box.appendChild(el);
      });
    });
  }
  function hLabel(cell, text) {
    if (text && cell.classList.contains('today')) text += ' · today';
    if (!text) { cell.removeAttribute('aria-label'); cell.removeAttribute('role'); return; }
    cell.setAttribute('role', 'img'); cell.setAttribute('aria-label', text);
  }
  function hFillStats(section, map) {
    Object.keys(map).forEach(k => { const el = section.querySelector('[data-k="' + k + '"]'); if (el) el.textContent = map[k]; });
  }
  function hComputeStats(days, start, today, metric) {
    let total = 0, longest = 0, run = 0, bestN = 0, bestDay = '', bestMo = '', bestMoN = 0;
    const byMonth = {};
    for (let iso = start; iso <= today; iso = hAdd(iso, 1)) {
      const day = days[iso];
      const n = (day && day.total) || 0;
      const rank = metric === 'minutes' ? ((day && day.minutes) || 0) : n;
      total += n;
      if (n > 0) {
        run++; if (run > longest) longest = run;
        const mo = iso.slice(0, 7);
        byMonth[mo] = (byMonth[mo] || 0) + rank;
        if (rank > bestN || (rank === bestN && iso > bestDay)) { bestN = rank; bestDay = iso; }
      } else run = 0;
    }
    Object.keys(byMonth).forEach(mo => { if (byMonth[mo] > bestMoN || (byMonth[mo] === bestMoN && mo > bestMo)) { bestMo = mo; bestMoN = byMonth[mo]; } });
    let current = 0, cursorDay = (days[today] && days[today].total > 0) ? today : hAdd(today, -1);
    if (days[cursorDay] && days[cursorDay].total > 0) {
      while (days[cursorDay] && days[cursorDay].total > 0) { current++; cursorDay = hAdd(cursorDay, -1); }
    }
    return { total, longest, current, bestDay, bestMo };
  }
  function hComputeEx(days, ex, start, today) {
    let total = 0, longest = 0, run = 0, bestN = 0, bestDay = '', bestMo = '', bestMoN = 0;
    const byMonth = {};
    const mins = iso => Number(ex[iso]) || 0;
    for (let iso = start; iso <= today; iso = hAdd(iso, 1)) {
      total += (days[iso] && days[iso].total) || 0;
      const m = mins(iso);
      if (m > 0) {
        run++; if (run > longest) longest = run;
        const mo = iso.slice(0, 7);
        byMonth[mo] = (byMonth[mo] || 0) + m;
        if (m > bestN || (m === bestN && iso > bestDay)) { bestN = m; bestDay = iso; }
      } else run = 0;
    }
    Object.keys(byMonth).forEach(mo => { if (byMonth[mo] > bestMoN || (byMonth[mo] === bestMoN && mo > bestMo)) { bestMo = mo; bestMoN = byMonth[mo]; } });
    let current = 0, cursorDay = mins(today) > 0 ? today : hAdd(today, -1);
    while (mins(cursorDay) > 0) { current++; cursorDay = hAdd(cursorDay, -1); }
    return { total, longest, current, bestDay, bestMo };
  }
  function hComputeSleep(days, start, today) {
    let sum = 0, n = 0, longest = 0, run = 0, bestScore = -1, bestDay = '';
    const byMonth = {};
    for (let iso = start; iso <= today; iso = hAdd(iso, 1)) {
      const day = days[iso];
      const recorded = !!(day && Number.isFinite(day.score));
      if (recorded && day.score >= SLEEP_STREAK) { run++; if (run > longest) longest = run; } else run = 0;
      if (!recorded) continue;
      sum += day.score; n++;
      const mo = iso.slice(0, 7);
      if (!byMonth[mo]) byMonth[mo] = { sum: 0, n: 0 };
      byMonth[mo].sum += day.score; byMonth[mo].n++;
      if (day.score > bestScore || (day.score === bestScore && iso > bestDay)) { bestScore = day.score; bestDay = iso; }
    }
    let bestMo = '', bestAvg = -1;
    Object.keys(byMonth).forEach(mo => {
      const row = byMonth[mo]; if (row.n < 7) return;
      const avg = row.sum / row.n;
      if (avg > bestAvg || (avg === bestAvg && mo > bestMo)) { bestMo = mo; bestAvg = avg; }
    });
    let current = 0, cursorDay = days[today] ? today : hAdd(today, -1);
    if (days[cursorDay] && days[cursorDay].score >= SLEEP_STREAK) {
      while (days[cursorDay] && days[cursorDay].score >= SLEEP_STREAK) { current++; cursorDay = hAdd(cursorDay, -1); }
    }
    return { avg: n ? Math.round((sum / n) * 10) / 10 : 0, longest, current, bestDay, bestMo };
  }
  function hStatsMap(s) {
    return { total: hCommas(s.total), month: s.bestMo ? hMonth(s.bestMo) : '—', day: s.bestDay ? s.bestDay.replace(/-/g, '.') : '—', longest: s.longest + 'd', current: s.current + 'd' };
  }
  function hFaithDays(data, today) {
    const ok = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    const start = ok(data && data.start) ? data.start : '2026-06-03';
    const full = ok(data && data.full) ? data.full : '2026-08-25';
    const nos = new Set(Array.isArray(data && data.no) ? data.no.filter(ok) : []);
    let span = 0;
    if (full > start) { for (let iso = start; iso < full; iso = hAdd(iso, 1)) span++; }
    const days = {};
    let index = 0;
    for (let iso = start; iso <= today; iso = hAdd(iso, 1)) {
      let lv = 5;
      if (span > 0 && iso < full) lv = Math.min(4, Math.floor(index * 4 / span) + 1);
      if (!nos.has(iso) && lv >= 1) days[iso] = { total: 1, lv };
      if (iso < full) index++;
    }
    return { days, start };
  }
  function hApply(section, pack, model) {
    const kind = section.dataset.kind, today = model.today, start = model.start;
    const cells = [...section.querySelectorAll('.cell')];
    if (kind === 'faith') {
      const { days, start: since } = pack;
      cells.forEach(cell => {
        const iso = cell.dataset.date; if (iso > today) return;
        const day = days[iso], active = !!since && iso >= since && !!(day && day.total > 0);
        const lv = active ? (day.lv || 0) : 0;
        cell.dataset.lv = String(lv);
        if (!since || iso < since) hLabel(cell, hShort(iso));
        else hLabel(cell, hShort(iso) + ': ' + (active ? String(lv) : 'no'));
      });
      hFillStats(section, hStatsMap(hComputeStats(days, start, today)));
      return;
    }
    const days = pack.days, ex = pack.exercise || null;
    let scale = pack.edges;
    if (kind === 'log') {
      const samples = cells.map(c => c.dataset.date).filter(iso => iso >= start && iso <= today).map(iso => (days[iso] && days[iso].total) || 0);
      scale = hThresholds(samples);
    }
    cells.forEach(cell => {
      const iso = cell.dataset.date; if (iso > today) return;
      const day = days[iso];
      if (kind === 'sleep') {
        const recorded = !!(day && Number.isFinite(day.score));
        const score = recorded ? day.score : 0;
        cell.dataset.lv = String(hLevel(score, scale));
        hLabel(cell, recorded ? (hShort(iso) + ': score ' + score + ' · ' + Math.floor((day.asleep || 0) / 60) + 'h ' + String((day.asleep || 0) % 60).padStart(2, '0') + 'm') : hShort(iso) + ': no record');
        return;
      }
      if (kind === 'steps') {
        const steps = (day && day.steps) || 0;
        cell.dataset.lv = String(hLevel(steps, scale));
        hLabel(cell, steps ? hShort(iso) + ': ' + hCommas(steps) + ' steps' : hShort(iso) + ': no record');
        return;
      }
      if (ex) {
        const amount = Number(ex[iso]) || 0;
        const n = (day && day.total) || 0;
        cell.dataset.lv = String(hLevel(amount, scale));
        hLabel(cell, amount ? (amount + ' exercise min · ' + n + ' ' + hUnit(n, 'workout') + ' on ' + hShort(iso)) : ('0 workouts on ' + hShort(iso)));
        return;
      }
      const n = (day && day.total) || 0;
      cell.dataset.lv = String(hLevel(n, scale));
      hLabel(cell, n + ' ' + hUnit(n, section.dataset.unit || 'item') + ' on ' + hShort(iso));
    });
    if (kind === 'sleep') {
      const s = hComputeSleep(days, start, today);
      hFillStats(section, { total: String(s.avg), month: s.bestMo ? hMonth(s.bestMo) : '—', day: s.bestDay ? s.bestDay.replace(/-/g, '.') : '—', longest: s.longest + 'd', current: s.current + 'd' });
    } else if (kind === 'steps') hFillStats(section, hStatsMap(hComputeStats(days, start, today)));
    else if (ex) hFillStats(section, hStatsMap(hComputeEx(days, ex, start, today)));
    else hFillStats(section, hStatsMap(hComputeStats(days, start, today)));
  }
  function hSection(id, kind, unit, title, statLabels) {
    const sl = statLabels || ['year', 'most active month', 'most active day', 'longest streak', 'current streak'];
    const sec = document.createElement('section');
    sec.className = 'tracker'; sec.dataset.id = id; sec.dataset.kind = kind; if (unit) sec.dataset.unit = unit; sec.setAttribute('aria-label', title);
    sec.innerHTML = `<h2 class="kicker"><span class="kt">${title}</span></h2><div class="fit"><div class="graph"><div class="months"></div><div class="dow" aria-hidden="true"><span>sun</span><span></span><span>tue</span><span></span><span>thu</span><span></span><span></span></div><div class="weeks"></div></div><p class="legend"><span>less</span><span class="swatches" aria-hidden="true"><i data-lv="0"></i><i data-lv="1"></i><i data-lv="2"></i><i data-lv="3"></i><i data-lv="4"></i><i data-lv="5"></i></span><span>more</span></p></div><div class="stats">${sl.map((lab, i) => `<div class="stat"><span class="sl">${lab}</span><b class="sv" data-k="${['total','month','day','longest','current'][i]}">—</b></div>`).join('')}</div>`;
    return sec;
  }
  function habitNarrow() {
    const a = Math.min(screen.width, screen.height);
    return a < 760;
  }
  function setHabitNarrow() { if (hlb) hlb.classList.toggle('narrow', habitNarrow()); }
  let hTip = null, hArmed = null;
  function hideHTip() { if (hTip) hTip.hidden = true; }
  function showHTip(cell) {
    if (!hTip) return;
    const text = cell.getAttribute('aria-label');
    if (!text) { hideHTip(); return; }
    hTip.textContent = text; hTip.hidden = false;
    const r = cell.getBoundingClientRect(), tip = hTip.getBoundingClientRect();
    const vv = window.visualViewport, L = vv ? vv.offsetLeft : 0, T = vv ? vv.offsetTop : 0, W = vv ? vv.width : innerWidth, H = vv ? vv.height : innerHeight;
    let x = r.left + r.width / 2 - tip.width / 2, y = r.top - tip.height - 8;
    if (y < T + 4) y = r.bottom + 8;
    x = Math.max(L + 8, Math.min(x, L + W - tip.width - 8));
    y = Math.max(T + 4, Math.min(y, T + H - tip.height - 4));
    hTip.style.left = x + 'px'; hTip.style.top = y + 'px';
  }
  function bindHTips() {
    if (hTip) return;
    hTip = document.createElement('div');
    hTip.id = 'hlb-tip'; hTip.hidden = true; hTip.setAttribute('role', 'tooltip');
    document.body.appendChild(hTip);
    hlb.addEventListener('pointerover', e => { const cell = e.target.closest && e.target.closest('#hlb .cell'); if (!cell || e.pointerType === 'touch') return; showHTip(cell); });
    hlb.addEventListener('pointerout', e => { const cell = e.target.closest && e.target.closest('#hlb .cell'); if (!cell || e.pointerType === 'touch') return; hideHTip(); });
    hlb.addEventListener('focusin', e => { const cell = e.target.closest && e.target.closest('#hlb .cell'); if (cell) showHTip(cell); });
    hlb.addEventListener('focusout', hideHTip);
    hlb.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('#hlb .cell')) { hArmed = null; hideHTip(); } });
    hlb.addEventListener('click', e => {
      const cell = e.target.closest && e.target.closest('#hlb .cell');
      if (!cell) return;
      if (!matchMedia('(hover: none)').matches) return;
      if (hArmed !== cell) { e.preventDefault(); hArmed = cell; showHTip(cell); }
    });
  }
  function hSweep() {
    if (SHOT || habitReduced) { hlb.classList.add('ready'); return; }
    const grids = [...hgrids.querySelectorAll('.tracker')].map(section => {
      const today = section.dataset.today || '';
      const byDate = new Map();
      section.querySelectorAll('.cell').forEach(cell => { const iso = cell.dataset.date; if (iso && iso <= today) byDate.set(iso, cell); });
      return byDate;
    }).filter(byDate => byDate.size);
    const dates = grids.length ? [...grids[0].keys()] : [];
    if (!dates.length) { hlb.classList.add('ready'); return; }
    const saved = new Map();
    dates.forEach(iso => {
      grids.forEach(byDate => {
        const cell = byDate.get(iso); if (!cell) return;
        saved.set(cell, cell.dataset.lv);
        cell.dataset.lv = '0';
      });
    });
    const t0 = performance.now(), dur = 1500;
    const tick = now => {
      if (!hlb.classList.contains('on')) return;
      const p = Math.min(1, (now - t0) / dur);
      const i = Math.min(dates.length - 1, Math.floor(p * dates.length));
      for (let k = 0; k <= i; k++) {
        grids.forEach(byDate => {
          const cell = byDate.get(dates[k]); if (!cell) return;
          const lv = saved.get(cell); if (lv != null) { cell.dataset.lv = lv; saved.delete(cell); }
          cell.classList.toggle('sweep', k === i && p < 1);
        });
      }
      if (p < 1) requestAnimationFrame(tick);
      else { hgrids.querySelectorAll('.cell.sweep').forEach(c => c.classList.remove('sweep')); hlb.classList.add('ready'); }
    };
    requestAnimationFrame(tick);
  }
  function renderHlb() {
    const Y = (K && K.habitYear) || {};
    const today = chicagoToday();
    if (!today || !hgrids) return;
    const model = hGridFor(today);
    hgrids.dataset.today = today;
    hgrids.replaceChildren();
    const packs = [];
    /* code: the old /grind code grid restored. daily contribution counts only, fixed cuts 2 / 8 / 14 / 24 */
    const cd = Y.code || {};
    const cdDays = {};
    Object.keys(cd.days || {}).forEach(iso => { const r = (cd.days || {})[iso] || {}; const n = Number(r.total); if (n > 0) cdDays[iso] = Object.assign({}, r, { total: n }); });
    const secC = hSection('code', 'code', 'contribution', 'code');
    hgrids.appendChild(secC); hBuild(secC, model);
    packs.push([secC, { days: cdDays, edges: cd.edges || CODE_CUTS }]);
    /* workouts / exercise minutes, same cuts as the old grind workouts grid */
    const wo = Y.workouts || {};
    const woDays = {};
    Object.keys(wo.days || {}).forEach(iso => { woDays[iso] = wo.days[iso]; });
    const secW = hSection('workouts', 'workouts', 'workout', 'workouts');
    hgrids.appendChild(secW); hBuild(secW, model);
    packs.push([secW, { days: woDays, exercise: wo.exercise || {}, edges: wo.edges || EX_CUTS }]);
    /* steps */
    const st = Y.steps || {};
    const stDays = {};
    Object.keys(st.days || {}).forEach(iso => { const n = Number((st.days || {})[iso]); if (n > 0) stDays[iso] = { total: n, steps: n }; });
    const secS = hSection('steps', 'steps', 'step', 'steps');
    hgrids.appendChild(secS); hBuild(secS, model);
    packs.push([secS, { days: stDays, edges: st.edges || STEPS_CUTS }]);
    /* sleep */
    const sl = Y.sleep || {};
    const slDays = {};
    Object.keys(sl.days || {}).forEach(iso => {
      const row = sl.days[iso] || {};
      const score = Number(row.score);
      if (!Number.isFinite(score)) return;
      slDays[iso] = { total: score >= (sl.streak || SLEEP_STREAK) ? 1 : 0, score, asleep: Number(row.asleep_min) || 0 };
    });
    const secL = hSection('sleep', 'sleep', 'night', 'sleep', ['year avg score', 'best month', 'best night', 'longest streak', 'current streak']);
    hgrids.appendChild(secL); hBuild(secL, model);
    packs.push([secL, { days: slDays, edges: hThresholds(Object.values(slDays).map(d => d.score)) }]);
    /* faith */
    const fa = hFaithDays(Y.faith || {}, today);
    const secF = hSection('faith', 'faith', 'day', 'faith');
    hgrids.appendChild(secF); hBuild(secF, model);
    packs.push([secF, fa]);
    packs.forEach(([sec, pack]) => hApply(sec, pack, model));
    const n = $('hlb-n'); if (n) n.textContent = 'THROUGH ' + today.replace(/-/g, '.');
  }
  function openHlb() {
    renderHlb(); bindHTips(); setHabitNarrow();
    const was = hlb.classList.contains('on');
    hlb.classList.remove('ready');
    hlb.classList.add('on'); hlb.setAttribute('aria-hidden', 'false');
    $('hgb').scrollTop = 0;
    hSweep();
    fitOverlays();
    if (!was) ovPush('hlb');
  }
  function closeHlb() {
    if (!hlb.classList.contains('on')) return;
    hlb.classList.remove('on'); hlb.setAttribute('aria-hidden', 'true');
    hideHTip(); hArmed = null;
    fitOverlays();
    ovDismiss('hlb');
  }
  if (habitBtn && hlb) {
    habitBtn.addEventListener('click', openHlb);
    habitBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openHlb(); } });
    hlb.addEventListener('click', e => { if (e.target === hlb || e.target.closest('#hlb-x')) closeHlb(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && hlb.classList.contains('on')) { e.preventDefault(); closeHlb(); } });
    addEventListener('resize', setHabitNarrow);
    addEventListener('orientationchange', setHabitNarrow);
  }


    // daily snap: data/snaps.json, newest first [{ date, src, thumb?, w?, h?, caption?, v? }], polled and cache-busted.
  // the card opens a full-screen masonry grid (old /snaps mosaic); a tile opens the lightbox. left = newer, right = older.
  const SNAP_URL = Q.get('snap') || 'data/snaps.json';
  const COL_BREAK = 900;
  const MONTHS = 'january february march april may june july august september october november december'.split(' ');
  let SNAPS = [], lbI = 0, sgScroll = 0, thumbIO = null;
  const snapDate = d => (d ? String(d).replace(/-/g, '.') : '');
  const snapSrc = s => `${s.src}${s.src.includes('?') ? '&' : '?'}v=${encodeURIComponent(s.v || s.date)}`;
  const snapThumb = s => { const t = s.thumb || s.src; return `${t}${t.includes('?') ? '&' : '?'}v=${encodeURIComponent(s.v || s.date)}`; };
  /* America/Chicago stamp, same as the old /snaps page: 2026.11.30 // 9:14pm // duo */
  function snapTime(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d);
    const g = t => (parts.find(p => p.type === t) || {}).value || '';
    const hour = String(Number(g('hour')));
    const minute = g('minute').padStart(2, '0');
    const ap = g('dayPeriod').replace(/\./g, '').replace(/\s+/g, '').toLowerCase();
    if (!g('year') || hour === 'NaN' || !minute || (ap !== 'am' && ap !== 'pm')) return '';
    return g('year') + '.' + g('month') + '.' + g('day') + ' // ' + hour + ':' + minute + ap;
  }
  function snapStamp(s) {
    let line = '';
    if (s.at && String(s.at).includes('T')) line = snapTime(s.at);
    if (!line) line = s.date || '';
    const cam = (s.camera || '').trim();
    if (line && cam) return line + ' // ' + cam;
    return line;
  }
  const snapEl = $('snap'), lb = $('lb'), sg = $('sg');
  /* column count uses the device CSS width, not the 1180 layout viewport phones get: a phone stays at 3, Duo landscape and desktop get 6 */
  function snapCols() {
    const land = innerWidth > innerHeight, a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height), dev = land ? b : a;
    return dev >= COL_BREAK ? 6 : 3;
  }
  function monthName(date) {
    const [y, m] = String(date).split('.');
    return (MONTHS[(+m || 1) - 1] || m) + ' ' + y;
  }
  function normSnaps(a) {
    return (Array.isArray(a) ? a : []).filter(s => s && s.src && s.date).map(s => ({
      date: snapDate(s.date), src: String(s.src), thumb: s.thumb ? String(s.thumb) : '',
      w: +s.w || 0, h: +s.h || 0, caption: s.caption ? String(s.caption) : '', v: s.v || null,
      at: s.at ? String(s.at) : '', camera: s.camera ? String(s.camera) : ''
    })).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
  }
  function setSnap() {
    const n = SNAPS.length, s = SNAPS[0];
    $('t05').textContent = n ? s.date : 'AWAITING';
    if (!n) {
      snapEl.innerHTML = '<div class="snap-empty"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><span>awaiting daily snap<span class="caret"></span></span></div>';
      closeGrid(); return;
    }
    snapEl.innerHTML = `<button class="snap-btn" type="button" aria-label="open daily snaps"><img alt="daily snap" src="${esc(snapThumb(s))}"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></button>`;
    snapEl.querySelector('button').addEventListener('click', openGrid);
    if (sg.classList.contains('on')) { const y = $('sg-body').scrollTop; buildGrid(); $('sg-body').scrollTop = y; }
    if (lb.classList.contains('on')) showLb(Math.min(lbI, n - 1));
  }
  let lbBusy = 0;
  function showLb(i) {
    const n = SNAPS.length; if (!n) return;
    lbI = clamp(i, 0, n - 1); const s = SNAPS[lbI];
    $('lb-n').textContent = `${lbI + 1} / ${n}`; /* newest first: newest = 1 / n, oldest = n / n */
    /* the date is the caption under the photo, with the written caption after it if there is one — set before fit so the reserved caption height is known */
    $('lb-c').innerHTML = `<span class="cdt">${esc(snapStamp(s))}</span>${s.caption ? ` <span class="cs">·</span> ${esc(s.caption)}` : ''}`;
    document.querySelector('#lb .lbk').style.visibility = n > 1 ? '' : 'hidden';
    $('lb-prev').hidden = lbI === 0; $('lb-next').hidden = lbI === n - 1; /* left = newer (toward 0), right = older */
    const img = $('lb-img'), pic = $('lb-pic'); img.classList.remove('in'); img.style.width = img.style.height = img.style.flex = ''; if (pic) pic.style.width = pic.style.height = pic.style.flex = '';
    void $('lb-c').offsetHeight;
    img.src = snapSrc(s); if (s.w && s.h) fitSnapTo(s.w, s.h); void img.offsetWidth; img.classList.add('in');
    [lbI - 1, lbI + 1].forEach(k => { if (SNAPS[k]) { const p = new Image(); p.src = snapSrc(SNAPS[k]); } });
  }
  /* the photo and its date caption are one group, centred in the frame: until the photo has loaded the image fills the free area (so the first frame is the same
     for every snap); once loaded it is sized to exactly its contained size, so the caption sits directly below it at any screen size or orientation */
  function fitSnapTo(nw, nh) {
    const img = $('lb-img'), box = $('lb-box'), cap = $('lb-c'), pic = $('lb-pic'); if (!nw || !nh || !lb.classList.contains('on')) return;
    const cs = getComputedStyle(box), aw = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ah = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - cap.offsetHeight;
    if (aw < 20 || ah < 20) return; const k = Math.min(aw / nw, ah / nh);
    const w = Math.floor(nw * k) + 'px', h = Math.floor(nh * k) + 'px';
    img.style.flex = '0 0 auto'; img.style.width = w; img.style.height = h;
    if (pic) { pic.style.flex = '0 0 auto'; pic.style.width = w; pic.style.height = h; }
  }
  function fitSnap() {
    const img = $('lb-img'); if (!img.naturalWidth || !lb.classList.contains('on')) return;
    fitSnapTo(img.naturalWidth, img.naturalHeight);
  }
  $('lb-img').addEventListener('load', fitSnap); addEventListener('resize', fitSnap); if (window.visualViewport) visualViewport.addEventListener('resize', fitSnap);
  new MutationObserver(() => { fitSnap(); requestAnimationFrame(fitSnap); }).observe(lb, { attributes: true, attributeFilter: ['class', 'style'] });
  /* stepLb(+1) = one snap OLDER (right), stepLb(-1) = one snap NEWER (left); lbI 0 is the newest */
  function stepLb(d) { if (!lb.classList.contains('on')) return; showLb(lbI + d); }
  function openLb(i) {
    if (!SNAPS.length) return;
    if (sg.classList.contains('on')) sgScroll = $('sg-body').scrollTop;
    const was = lb.classList.contains('on');
    lb.classList.add('on'); lb.setAttribute('aria-hidden', 'false'); showLb(i || 0);
    if (!was) ovPush('lb');
  }
  function closeLb() {
    if (!lb.classList.contains('on')) return;
    lb.classList.remove('on'); lb.setAttribute('aria-hidden', 'true');
    if (sg.classList.contains('on')) requestAnimationFrame(() => { $('sg-body').scrollTop = sgScroll; });
    ovDismiss('lb');
  }
  function placeCols(grid, shots, n) {
    const cols = Array.from({ length: n }, () => { const c = document.createElement('div'); c.className = 'sg-col'; return c; });
    shots.forEach((shot, i) => cols[i % n].appendChild(shot));
    grid.replaceChildren(...cols);
    grid.dataset.cols = String(n);
  }
  function observeThumbs() {
    if (thumbIO) { thumbIO.disconnect(); thumbIO = null; }
    const root = $('sg-body');
    const imgs = [...root.querySelectorAll('img[data-src]')];
    if (!imgs.length) return;
    if (!('IntersectionObserver' in window)) { imgs.forEach(im => { im.src = im.dataset.src; delete im.dataset.src; }); return; }
    thumbIO = new IntersectionObserver((ents, obs) => {
      ents.forEach(e => { if (!e.isIntersecting) return; const im = e.target; im.src = im.dataset.src; delete im.dataset.src; obs.unobserve(im); });
    }, { root, rootMargin: '800px 0px' });
    imgs.forEach(im => thumbIO.observe(im));
  }
  function buildGrid() {
    const n = snapCols(), gal = $('sg-gallery');
    const groups = [];
    let cur = null;
    SNAPS.forEach((s, i) => {
      const key = s.date.slice(0, 7);
      if (!cur || cur.key !== key) { cur = { key, items: [] }; groups.push(cur); }
      cur.items.push({ s, i });
    });
    gal.innerHTML = '';
    let eagerLeft = n;
    groups.forEach(g => {
      const sec = document.createElement('section'); sec.className = 'sg-month';
      const h2 = document.createElement('h2'); h2.textContent = monthName(g.items[0].s.date); sec.appendChild(h2);
      const grid = document.createElement('div'); grid.className = 'sg-grid';
      const shots = g.items.map(({ s, i }, j) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'sg-shot'; btn.dataset.i = String(i); btn.dataset.order = String(j);
        btn.style.setProperty('--r', (s.w && s.h) ? String(s.w / s.h) : '1');
        const line = snapStamp(s);
        btn.setAttribute('aria-label', line || s.date);
        const img = document.createElement('img'); img.alt = line || s.date;
        const src = snapThumb(s);
        if (eagerLeft > 0) { img.src = src; img.loading = 'eager'; eagerLeft--; }
        else { img.dataset.src = src; img.loading = 'lazy'; }
        const cap = document.createElement('span'); cap.className = 'stamp'; cap.textContent = s.date;
        btn.append(img, cap);
        btn.addEventListener('click', () => openLb(i));
        return btn;
      });
      placeCols(grid, shots, n);
      sec.appendChild(grid); gal.appendChild(sec);
    });
    $('sg-n').textContent = SNAPS.length ? String(SNAPS.length) : '—';
    observeThumbs();
  }
  function relayoutGrid() {
    if (!sg || !sg.classList.contains('on')) return;
    const n = String(snapCols());
    document.querySelectorAll('#sg .sg-grid').forEach(grid => {
      if (grid.dataset.cols === n) return;
      const shots = [...grid.querySelectorAll('.sg-shot')].sort((a, b) => +a.dataset.order - +b.dataset.order);
      placeCols(grid, shots, +n);
    });
  }
  function openGrid() {
    if (!SNAPS.length) return;
    if (!sg.classList.contains('on')) {
      buildGrid();
      sg.classList.add('on'); sg.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('sg-on');
      $('sg-body').scrollTop = 0;
      ovPush('sg');
    }
  }
  function closeGrid() {
    closeLb();
    if (!sg.classList.contains('on')) return;
    sg.classList.remove('on'); sg.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('sg-on');
    ovDismiss('sg');
  }
  ovClosers.qlb = closeQlb; ovClosers.twlb = closeTwlb; ovClosers.hlb = closeHlb; ovClosers.sg = closeGrid; ovClosers.lb = closeLb;
  ovClosers.nlb = () => closeNlb();

  /* ---------- 09 MEDIA LOG ----------
     card: text only, like the old terminal: gold MM.DD + one lowercase line per log, newest at the bottom, as many as fit.
       albums `artist // title`, books `title // author`, movies / shows / games title only.
     full screen: the old jayroddi.dev /log cover wall (category chips with counts, year headings, gold glow favorites, `title // author`
       captions on hover / tap) laid out like the 05 snap masonry (round-robin columns, 6 desktop / 3 phone). newest first.
     data: kronos.json `media` (built from data/media.json by hud-build/build_data.py), covers in assets/media/ */
  const MEDIA_DIR = 'assets/media/';
  const MLC = [['all', 'all', ''], ['movies', 'movies', '🍿'], ['shows', 'shows', '📺'], ['books', 'books', '📚'], ['albums', 'albums', '💿'], ['games', 'games', '🎮']];
  const mlb = $('mlb'), mlogEl = $('mlog');
  let mlFilter = 'all', mlIO = null, mlQuery = '', mlSearchOpen = false, mlPulling = false, mlBlockFocus = false;
  const mlInput = $('ml-q'), mlForm = $('ml-search'), mlClear = $('ml-qx'), mlQbtn = $('mlb-q');
  const ML = () => (K && K.media && Array.isArray(K.media.items)) ? K.media.items : [];
  const mlDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? md(d) : '';
  function mlLine(e) {
    const t = lc(e.t), a = lc(e.a);
    if (e.c === 'albums') return a ? `${a} // ${t}` : t;
    if (e.c === 'books') return a ? `${t} // ${a}` : t;
    return t;
  }
  function renderMlog() {
    const items = ML(), n = items.length;
    $('t09').textContent = n ? String(n) : '—';
    if (!n) { mlogEl.innerHTML = '<div class="pl">awaiting first log</div>'; return; }
    const row = e => `<div class="ln"><span class="ts">${esc(mlDate(e.d))}</span><span class="tx">${esc(mlLine(e))}</span></div>`;
    const build = k => items.slice(0, k).reverse().map(row).join('');
    let take = 1;
    mlogEl.innerHTML = build(1);
    while (take < n && take < 24) { mlogEl.innerHTML = build(take + 1); if (mlogEl.scrollHeight > mlogEl.clientHeight + 1) break; take++; }
    mlogEl.innerHTML = build(take);
  }
  const mlYear = d => { d = String(d || ''); return /^\d{4}-\d{4}$/.test(d) ? d.replace('-', ' - ') : d.slice(0, 4); };
  function mlFold(v) {
    return String(v || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function mlMatch(e, q) {
    const needle = mlFold(q);
    if (!needle) return true;
    const hay = [e.t, e.a, e.d, mlYear(e.d)].map(mlFold).join(' ');
    const tight = hay.replace(/ /g, '');
    return needle.split(' ').every(w => w && (hay.includes(w) || tight.includes(w)));
  }
  function mlVisible() { return ML().filter(e => (mlFilter === 'all' || e.c === mlFilter) && mlMatch(e, mlQuery)); }
  function mlSyncClear() { if (mlClear) mlClear.hidden = !String(mlQuery || '').length; }
  function mlTile(e, order, eager) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ml-tile' + (e.glow === 'gold' ? ' glow' : ''); b.dataset.order = String(order);
    b.style.setProperty('--r', e.c === 'albums' ? '1' : '2 / 3');
    const cap = e.c === 'albums' && e.a ? `${e.a} // ${e.t}` : (e.a ? `${e.t} // ${e.a}` : String(e.t || ''));
    b.setAttribute('aria-label', cap);
    if (e.img) {
      const im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.draggable = false;
      const src = MEDIA_DIR + encodeURIComponent(e.img);
      if (eager) { im.src = src; im.loading = 'eager'; } else { im.dataset.src = src; im.loading = 'lazy'; }
      b.append(im);
    } else {
      b.classList.add('bare');
      const t = document.createElement('span'); t.className = 'bare-t'; t.textContent = e.t || ''; b.append(t);
    }
    const c = document.createElement('span'); c.className = 'cap'; c.textContent = cap; b.append(c);
    return b;
  }
  function observeMl() {
    if (mlIO) { mlIO.disconnect(); mlIO = null; }
    const body = $('mlb-body'), imgs = [...body.querySelectorAll('img[data-src]')];
    if (!imgs.length) return;
    if (!('IntersectionObserver' in window)) { imgs.forEach(im => { im.src = im.dataset.src; delete im.dataset.src; }); return; }
    mlIO = new IntersectionObserver((ents, obs) => {
      ents.forEach(en => { if (!en.isIntersecting) return; const im = en.target; im.src = im.dataset.src; delete im.dataset.src; obs.unobserve(im); });
    }, { root: body, rootMargin: '800px 0px' });
    imgs.forEach(im => mlIO.observe(im));
  }
  function buildMlChips() {
    const cnt = (K && K.media && K.media.counts) || {};
    $('ml-chips').innerHTML = MLC.filter(([k]) => k === 'all' || cnt[k]).map(([k, w, e]) => {
      const on = k === mlFilter;
      const inner = k === 'all' ? '<span class="wd">all</span>' : `<span class="e" aria-hidden="true">${e}</span><span class="n">${cnt[k]}</span>`;
      return `<button type="button" class="ml-chip" data-c="${k}" aria-pressed="${on}" aria-label="${k === 'all' ? 'all' : `${w} ${cnt[k]}`}">${inner}</button>`;
    }).join('');
  }
  function buildMl() {
    const n = snapCols(), gal = $('ml-gallery'), all = ML(), items = mlVisible();
    mlb.classList.toggle('narrow', n < 6);
    gal.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p'); empty.className = 'ml-empty'; empty.textContent = 'no match'; gal.appendChild(empty);
      $('mlb-n').textContent = `${all.length} LOGS`;
      if (mlIO) { mlIO.disconnect(); mlIO = null; }
      return;
    }
    const groups = []; let cur = null;
    items.forEach(e => { const k = mlYear(e.d); if (!cur || cur.k !== k) { cur = { k, items: [] }; groups.push(cur); } cur.items.push(e); });
    let eager = n * 3;
    groups.forEach(g => {
      const sec = document.createElement('section'); sec.className = 'sg-month ml-year';
      const h2 = document.createElement('h2'); h2.textContent = g.k; sec.appendChild(h2);
      const grid = document.createElement('div'); grid.className = 'sg-grid ml-grid';
      const tiles = g.items.map((e, j) => mlTile(e, j, eager-- > 0));
      placeCols(grid, tiles, n);
      sec.appendChild(grid); gal.appendChild(sec);
    });
    $('mlb-n').textContent = `${all.length} LOGS`;
    observeMl();
  }
  function relayoutMl() {
    if (!mlb.classList.contains('on')) return;
    const n = String(snapCols()); mlb.classList.toggle('narrow', +n < 6);
    document.querySelectorAll('#mlb .ml-grid').forEach(grid => {
      if (grid.dataset.cols === n) return;
      const tiles = [...grid.querySelectorAll('.ml-tile')].sort((a, b) => +a.dataset.order - +b.dataset.order);
      placeCols(grid, tiles, +n);
    });
  }
  function setMlFilter(c) {
    mlFilter = (c === mlFilter && c !== 'all') ? 'all' : (MLC.some(([k]) => k === c) ? c : 'all'); /* tapping the selected category returns to all */
    buildMlChips(); buildMl(); $('mlb-body').scrollTop = 0;
  }
  function mlSearchH() {
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    return Math.max(40, 36 * ui);
  }
  function mlClearPull() {
    if (!mlForm) return;
    mlForm.style.height = mlForm.style.marginTop = mlForm.style.opacity = mlForm.style.borderWidth = '';
  }
  function mlSetQuery(v, rebuild) {
    mlQuery = String(v || '');
    if (mlInput && mlInput.value !== mlQuery) mlInput.value = mlQuery;
    mlSyncClear();
    if (rebuild !== false) { buildMl(); $('mlb-body').scrollTop = 0; }
  }
  function openMlSearch(focus) {
    if (!mlForm) return;
    mlSearchOpen = true;
    mlForm.classList.remove('is-pulling');
    mlClearPull();
    mlForm.classList.add('is-open');
    if (mlQbtn) mlQbtn.setAttribute('aria-expanded', 'true');
    if (focus && mlInput) {
      mlBlockFocus = false;
      mlInput.readOnly = false;
      mlInput.focus();
    }
  }
  function closeMlSearch() {
    if (!mlForm || !mlSearchOpen) return;
    mlSearchOpen = false;
    mlForm.classList.remove('is-open', 'is-pulling');
    mlClearPull();
    if (mlQuery) mlSetQuery('');
    if (mlQbtn) mlQbtn.setAttribute('aria-expanded', 'false');
    if (mlInput && document.activeElement === mlInput) mlInput.blur();
  }
  function resetMlSearch() {
    mlSearchOpen = false; mlPulling = false; mlBlockFocus = false;
    if (mlForm) { mlForm.classList.remove('is-open', 'is-pulling'); mlClearPull(); }
    mlSetQuery('', false);
    if (mlQbtn) mlQbtn.setAttribute('aria-expanded', 'false');
    if (mlInput && document.activeElement === mlInput) mlInput.blur();
  }
  function openMl() {
    if (!ML().length || mlb.classList.contains('on')) return;
    mlFilter = 'all'; resetMlSearch(); buildMlChips(); buildMl();
    mlb.classList.add('on'); mlb.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('mlb-on');
    $('mlb-body').scrollTop = 0;
    ovPush('mlb');
  }
  function closeMl() {
    if (!mlb.classList.contains('on')) return;
    resetMlSearch();
    mlb.classList.remove('on'); mlb.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('mlb-on');
    ovDismiss('mlb');
  }
  ovClosers.mlb = closeMl;
  $('ml-chips').addEventListener('click', ev => { const b = ev.target.closest('.ml-chip'); if (b) setMlFilter(b.dataset.c); });
  $('ml-gallery').addEventListener('click', ev => {
    const t = ev.target.closest('.ml-tile'); if (!t) return;
    const on = t.classList.contains('show');
    $('ml-gallery').querySelectorAll('.ml-tile.show').forEach(x => x.classList.remove('show'));
    if (!on) t.classList.add('show');
  });
  $('mlb-x').addEventListener('click', closeMl);
  $('mlogbtn').addEventListener('click', openMl);
  $('mlogbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMl(); } });
  if (mlForm) mlForm.addEventListener('submit', e => e.preventDefault());
  if (mlQbtn) mlQbtn.addEventListener('click', () => { if (mlSearchOpen) closeMlSearch(); else openMlSearch(true); });
  if (mlClear) mlClear.addEventListener('click', e => { e.preventDefault(); mlSetQuery(''); if (mlInput) mlInput.focus(); });
  if (mlInput) {
    mlInput.readOnly = true;
    mlInput.addEventListener('pointerdown', () => { mlBlockFocus = false; mlInput.readOnly = false; });
    mlInput.addEventListener('focus', () => {
      if (mlBlockFocus || mlPulling) { mlInput.readOnly = true; mlInput.blur(); return; }
      mlInput.readOnly = false;
      if (!mlSearchOpen) openMlSearch(false);
    });
    mlInput.addEventListener('input', () => { mlSetQuery(mlInput.value); });
  }
  addEventListener('keydown', e => {
    if (!mlb.classList.contains('on') || ovStack[ovStack.length - 1] !== 'mlb') return;
    if (e.key === 'Tab') mlBlockFocus = false;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (mlQuery) { mlSetQuery(''); return; }
      if (mlSearchOpen) { closeMlSearch(); return; }
      closeMl();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const typable = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
    if (typable) return;
    if (e.key === '/') { e.preventDefault(); openMlSearch(true); return; }
    if (e.key.length === 1 && /[a-zA-Z0-9]/.test(e.key)) {
      e.preventDefault();
      openMlSearch(true);
      mlSetQuery((mlQuery || '') + e.key);
    }
  });
  /* pull-to-search, same feel as the old /log: pull down at the top of the scroller, or scroll-up / wheel at top on desktop */
  const ML_PULL_SLOP = 10, ML_PULL_OPEN = 56, ML_WHEEL_OPEN = 72;
  let mlPullTracking = false, mlPullActive = false, mlPullX = 0, mlPullY = 0, mlPullDy = 0, mlWheelAcc = 0, mlWheelTimer = 0;
  const mlBody = $('mlb-body');
  function mlPaintPull(dy) {
    if (!mlForm) return;
    const full = mlSearchH();
    const shown = Math.min(full, Math.max(0, dy) * 0.55);
    const p = full ? shown / full : 0;
    mlForm.classList.add('is-pulling');
    mlForm.style.height = shown + 'px';
    mlForm.style.marginTop = (8 * p) + 'px';
    mlForm.style.opacity = String(p);
    mlForm.style.borderWidth = (p > 0.08 ? 1 : 0) + 'px';
  }
  function mlReleasePull(dy) {
    if (!mlForm) return;
    const open = dy >= ML_PULL_OPEN;
    mlForm.classList.remove('is-pulling');
    void mlForm.offsetWidth;
    if (open) { openMlSearch(false); }
    else {
      mlForm.style.height = '0px'; mlForm.style.marginTop = '0px'; mlForm.style.opacity = '0'; mlForm.style.borderWidth = '0px';
      mlForm.addEventListener('transitionend', () => { if (!mlSearchOpen) mlClearPull(); }, { once: true });
    }
  }
  function mlAtTop() { return !!mlBody && mlBody.scrollTop <= 0; }
  mlBody.addEventListener('touchstart', ev => {
    mlPullTracking = false; mlPullActive = false;
    if (!mlb.classList.contains('on') || mlSearchOpen || mlPulling || ev.touches.length !== 1) return;
    if (!mlAtTop()) return;
    const t = ev.target;
    if (t && t.closest && t.closest('#ml-search, #mlb-q, #mlb-x, input, textarea, select, button')) return;
    const touch = ev.touches[0];
    mlPullX = touch.clientX; mlPullY = touch.clientY; mlPullDy = 0; mlPullTracking = true;
  }, { passive: true });
  mlBody.addEventListener('touchmove', ev => {
    if (!mlPullTracking || ev.touches.length !== 1) return;
    if (!mlAtTop()) {
      mlPullTracking = false;
      if (mlPullActive) { mlPullActive = false; mlPulling = false; mlReleasePull(0); }
      return;
    }
    const touch = ev.touches[0];
    const dy = touch.clientY - mlPullY, dx = touch.clientX - mlPullX;
    if (!mlPullActive) {
      if (dy < ML_PULL_SLOP) return;
      if (Math.abs(dx) > dy) { mlPullTracking = false; return; }
      mlPullActive = true; mlPulling = true; mlBlockFocus = true;
    }
    mlPullDy = dy;
    if (dy <= 0) { mlPaintPull(0); return; }
    ev.preventDefault();
    mlPaintPull(dy);
  }, { passive: false });
  function mlEndPull(cancel) {
    if (!mlPullTracking && !mlPullActive) return;
    const dy = cancel ? 0 : mlPullDy, was = mlPullActive;
    mlPullTracking = false; mlPullActive = false; mlPulling = false;
    if (!was) return;
    mlBlockFocus = true;
    mlReleasePull(dy);
  }
  mlBody.addEventListener('touchend', () => mlEndPull(false));
  mlBody.addEventListener('touchcancel', () => mlEndPull(true));
  mlBody.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'touch') return; /* iOS already handled via touch events */
    if (ev.button !== 0) return;
    mlPullTracking = false; mlPullActive = false;
    if (!mlb.classList.contains('on') || mlSearchOpen || mlPulling) return;
    if (!mlAtTop()) return;
    const t = ev.target;
    if (t && t.closest && t.closest('#ml-search, #mlb-q, #mlb-x, input, textarea, select, button')) return;
    mlPullX = ev.clientX; mlPullY = ev.clientY; mlPullDy = 0; mlPullTracking = true;
  });
  mlBody.addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch') return;
    if (!mlPullTracking) return;
    if (!mlAtTop()) {
      mlPullTracking = false;
      if (mlPullActive) { mlPullActive = false; mlPulling = false; mlReleasePull(0); }
      return;
    }
    const dy = ev.clientY - mlPullY, dx = ev.clientX - mlPullX;
    if (!mlPullActive) {
      if (dy < ML_PULL_SLOP) return;
      if (Math.abs(dx) > dy) { mlPullTracking = false; return; }
      mlPullActive = true; mlPulling = true; mlBlockFocus = true;
      try { mlBody.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    mlPullDy = dy;
    if (dy <= 0) { mlPaintPull(0); return; }
    ev.preventDefault();
    mlPaintPull(dy);
  });
  mlBody.addEventListener('pointerup', ev => { if (ev.pointerType !== 'touch') mlEndPull(false); });
  mlBody.addEventListener('pointercancel', ev => { if (ev.pointerType !== 'touch') mlEndPull(true); });
  mlBody.addEventListener('wheel', ev => {
    if (ev.ctrlKey || !mlb.classList.contains('on')) return;
    if (mlSearchOpen || mlPulling || mlPullActive) { mlWheelAcc = 0; return; }
    if (!mlAtTop()) { mlWheelAcc = 0; return; }
    const scale = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? mlBody.clientHeight : 1;
    const dy = ev.deltaY * scale;
    if (Math.abs(ev.deltaX * scale) > Math.abs(dy)) return;
    if (dy >= 0) { mlWheelAcc = 0; return; }
    mlWheelAcc += -dy;
    clearTimeout(mlWheelTimer);
    mlWheelTimer = setTimeout(() => { mlWheelAcc = 0; }, 280);
    if (mlWheelAcc < ML_WHEEL_OPEN) return;
    mlWheelAcc = 0;
    ev.preventDefault();
    openMlSearch(false);
  }, { passive: false });

  /* fit the overlays to what is actually visible: on phones the page is laid out 1180 wide and zoomed out, and the layout viewport can run under the browser
     toolbars, which pushed the snap caption off screen. size each open overlay to the visual viewport, and publish --ui (how much to enlarge touch targets and
     small text so they stay about as big as they are on a normal screen) */
  function fitOverlays() {
    const vv = window.visualViewport, W = vv ? vv.width : innerWidth, H = vv ? vv.height : innerHeight, L = vv ? vv.offsetLeft : 0, T = vv ? vv.offsetTop : 0;
    const land = innerWidth > innerHeight, a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height), dev = land ? b : a;
    const ui = Math.max(1, Math.min(3.2, W / Math.min(dev || W, W)));
    document.documentElement.style.setProperty('--ui', ui.toFixed(3));
    ['sg', 'mlb', 'lb', 'qlb', 'twlb', 'hlb', 'nlb', 'glb'].forEach(id => {
      const o = document.getElementById(id); if (!o) return;
      if (o.classList.contains('on')) { o.style.inset = 'auto'; o.style.left = L + 'px'; o.style.top = T + 'px'; o.style.width = W + 'px'; o.style.height = H + 'px'; }
      else { o.style.inset = ''; o.style.left = o.style.top = o.style.width = o.style.height = ''; }
    });
  }
  ['sg', 'mlb', 'lb', 'qlb', 'twlb', 'hlb', 'nlb', 'glb'].forEach(id => { const o = document.getElementById(id); if (o) new MutationObserver(fitOverlays).observe(o, { attributes: true, attributeFilter: ['class'] }); });
  addEventListener('resize', () => { fitOverlays(); relayoutGrid(); relayoutMl(); relayoutGlb(); }); addEventListener('orientationchange', () => { fitOverlays(); relayoutGrid(); relayoutMl(); relayoutGlb(); });
  if (window.visualViewport) { visualViewport.addEventListener('resize', () => { fitOverlays(); relayoutGlb(); }); visualViewport.addEventListener('scroll', () => { fitOverlays(); relayoutGlb(); }); }
  fitOverlays();
  lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('#lb-x')) closeLb(); });
  $('sg-x').addEventListener('click', closeGrid);
  $('lb-prev').addEventListener('click', () => stepLb(-1)); $('lb-next').addEventListener('click', () => stepLb(1));
  addEventListener('keydown', e => {
    if (lb.classList.contains('on')) {
      if (e.key === 'Escape') { e.preventDefault(); closeLb(); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); stepLb(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); stepLb(-1); }
      else if (e.key === 'Home') { e.preventDefault(); showLb(0); }
      else if (e.key === 'End') { e.preventDefault(); showLb(SNAPS.length - 1); }
      return;
    }
    if (sg.classList.contains('on') && e.key === 'Escape') { e.preventDefault(); closeGrid(); }
  });
  /* left / wheel right or down = older, right / wheel left or up = newer */
  lb.addEventListener('wheel', e => {
    e.preventDefault();
    const t = performance.now(), ax = Math.abs(e.deltaX), ay = Math.abs(e.deltaY), d = ax > ay ? e.deltaX : e.deltaY;
    if (t - lbBusy < 320 || Math.abs(d) < 4) return; lbBusy = t; stepLb(d > 0 ? 1 : -1);
  }, { passive: false });
  let ty0 = null, tx0 = null;
  lb.addEventListener('touchstart', e => { ty0 = e.touches[0].clientY; tx0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchmove', e => { if (tx0 !== null) e.preventDefault(); }, { passive: false });
  lb.addEventListener('touchend', e => {
    if (tx0 === null) return;
    const dy = e.changedTouches[0].clientY - ty0, dx = e.changedTouches[0].clientX - tx0; ty0 = tx0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) stepLb(dx < 0 ? 1 : -1);
  }, { passive: true });
  async function loadSnaps() {
    const r = await fetch(`${SNAP_URL}${SNAP_URL.includes('?') ? '&' : '?'}_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('snaps.json ' + r.status);
    return normSnaps(await r.json());
  }
  async function pollSnap() {
    try { const n = await loadSnaps(); const sig = a => a.map(s => `${s.date}|${s.src}|${s.thumb}|${s.v}|${s.caption}|${s.at}|${s.camera}`).join('~'); if (sig(n) === sig(SNAPS)) return; SNAPS = n; setSnap(); } catch (e) { /* keep last */ }
  }

  // 04 TWEETS: @jayroddi original posts from data/tweets.json (oldest first, newest last), terminal style, newest at the bottom.
  // replaces the old LIVE FEED; the old setFeed / measureFeed calls stay wired but now render tweets.
  const feedEl = $('feed');
  let TWEETS = [];
  const TW_URL = Q.get('tweets') || 'data/tweets.json';
  async function loadTweets() {
    const r = await fetch(`${TW_URL}${TW_URL.includes('?') ? '&' : '?'}_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('tweets.json ' + r.status);
    const j = await r.json(); const posts = Array.isArray(j) ? j : (j.posts || []);
    return posts.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  }
  /* CT stamp: `12.07  1:42p` (two spaces between date and time, like the brief) */
  function twStamp(iso) {
    const c = ctParts(iso), [H, M] = c.hm.split(':').map(Number);
    const h = H % 12 || 12;
    return `${c.md}<span class="tm">${h < 10 ? '\u2007' : ''}${h}:${String(M).padStart(2, '0')}${H < 12 ? 'a' : 'p'}</span>`;
  }
  /* one card line: newlines in a post become spaces; a bare trailing t.co link stays (it's part of the post) */
  const twLine = t => String(t || '').replace(/\s*\n\s*/g, ' ').trim();
  const twFullHtml = t => esc(String(t || '').trim()).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  function renderTweets() {
    if (!feedEl) return;
    const n = TWEETS.length;
    /* the list is bottom-anchored (flex-end), so overflowing top rows get clipped: only render as many rows as fully fit */
    if (!n) { feedEl.innerHTML = '<li><span class="k">&gt;</span><span class="x">awaiting first tweet</span></li>'; return; }
    const row = e => `<li><span class="p">&gt;</span><span class="x">${esc(twLine(e.text))}</span></li>`;
    const build = k => TWEETS.slice(n - k).map(row).join('');
    /* bottom-anchored list: add older rows upward while each new top row is still fully inside the box */
    const fits = () => { const lis = feedEl.children; if (!lis.length) return true; const f = feedEl.getBoundingClientRect(), l = lis[0].getBoundingClientRect(); return l.top >= f.top - 0.5 && l.bottom <= f.bottom + 0.5; };
    let take = 1; feedEl.innerHTML = build(1);
    while (take < n && take < 24) { feedEl.innerHTML = build(take + 1); if (!fits()) { feedEl.innerHTML = build(take); break; } take++; }
  }
  function setFeed() { renderTweets(); }
  function measureFeed() { renderTweets(); }

  /* periodic re-check of data/tweets.json (hourly sync writes it): re-render only when the posts changed, no layout work otherwise */
  async function pollTweets() {
    try {
      const next = await loadTweets();
      const sig = a => a.map(e => e.id + '|' + e.created_at + '|' + e.text).join('~');
      if (sig(next) === sig(TWEETS)) return;
      TWEETS = next; renderTweets();
      if (twlb.classList.contains('on')) { renderTwlb(); twlist.scrollTop = twlist.scrollHeight; }
    } catch (e) { /* keep last good copy */ }
  }

  /* tweets full screen: same frame, list, scroll-to-newest, keys and back-stack as the lightbox the old 09 quote card opened */
  const twlb = $('twlb'), twlist = $('twlist');
  function renderTwlb() {
    const n = TWEETS.length;
    $('twlb-n').textContent = `${n} ${n === 1 ? 'TWEET' : 'TWEETS'}`;
    twlist.innerHTML = TWEETS.map(e => `<div class="qe"><span class="qd">${twStamp(e.created_at)}</span><span class="qx">${twFullHtml(e.text)}</span></div>`).join('');
  }
  function openTwlb() {
    renderTwlb();
    const was = twlb.classList.contains('on');
    twlb.classList.add('on'); twlb.setAttribute('aria-hidden', 'false'); twlist.scrollTop = twlist.scrollHeight; twlist.focus({ preventScroll: true });
    if (!was) ovPush('twlb');
  }
  function closeTwlb() {
    if (!twlb.classList.contains('on')) return;
    twlb.classList.remove('on'); twlb.setAttribute('aria-hidden', 'true');
    ovDismiss('twlb');
  }
  twlb.addEventListener('click', e => { if (e.target === twlb || e.target.closest('#twlb-x')) closeTwlb(); });
  addEventListener('keydown', e => {
    if (!twlb.classList.contains('on')) return;
    if (e.key === 'Escape') closeTwlb();
    else if (e.key === 'ArrowDown') { e.preventDefault(); twlist.scrollBy({ top: 70 }); } else if (e.key === 'ArrowUp') { e.preventDefault(); twlist.scrollBy({ top: -70 }); }
    else if (e.key === 'PageDown') { e.preventDefault(); twlist.scrollBy({ top: twlist.clientHeight * .85 }); } else if (e.key === 'PageUp') { e.preventDefault(); twlist.scrollBy({ top: -twlist.clientHeight * .85 }); }
    else if (e.key === 'Home') { e.preventDefault(); twlist.scrollTop = 0; } else if (e.key === 'End') { e.preventDefault(); twlist.scrollTop = twlist.scrollHeight; }
  });
  /* 07 NOW full screen: same frame, ESC / close button, back-stack and visual-viewport fit as 06 and 05. the text (now/content.html, built from now/source.txt with the /now page) is fetched the first time it opens, never before, then kept.
     /now/ and /#now open the hud with it already open (the /now/ page redirects here when scripts run; without them it stays a plain page) */
  const nlb = $('nlb'), nlbBody = $('nlb-body'), nlbC = $('nlb-c');
  let nowHtml = null, nowReq = false;
  function paintNow() { if (nowHtml != null) nlbC.innerHTML = nowHtml; }
  function loadNow() {
    if (nowHtml != null) { if (!nlbC.firstChild) paintNow(); return; }
    if (nowReq) return;
    nowReq = true;
    fetch('now/content.html', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(h => { nowHtml = h; paintNow(); })
      .catch(() => { nlbC.textContent = "couldn't load /now - close and try again"; })
      .finally(() => { nowReq = false; });
  }
  function openNlb() {
    const was = nlb.classList.contains('on');
    nlb.classList.add('on'); nlb.setAttribute('aria-hidden', 'false');
    nlbBody.scrollTop = 0; nlbBody.focus({ preventScroll: true });
    if (!was) ovPush('nlb');
    loadNow();
  }
  function closeNlb() {
    if (!nlb.classList.contains('on')) return;
    nlb.classList.remove('on'); nlb.setAttribute('aria-hidden', 'true');
    ovDismiss('nlb');
  }
  nlb.addEventListener('click', e => { if (e.target === nlb || e.target.closest('#nlb-x')) closeNlb(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nlb.classList.contains('on')) { e.preventDefault(); closeNlb(); } });
  $('nowbtn').addEventListener('click', openNlb);
  $('nowbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNlb(); } });
  function nowFromHash() {
    if (location.hash !== '#now') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    openNlb();
  }
  nowFromHash(); addEventListener('hashchange', nowFromHash);

  $('twbtn').addEventListener('click', openTwlb);
  $('twbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTwlb(); } });

  // quote / now
  let qIdx = 0, qTimer = 0, qTyped = 0, qCur = null;
  const qT = $('q-t'), qA = $('q-a');
  const quotePool = () => K.quotes.filter(q => q.text.length <= 125);
  /* slot 11 DAILY QUOTE: always the newest quote in the file (today's), typed once; every past day is a star in the mural */
  let qShown = null;
  const todayCT = () => ctParts(new Date().toISOString()).d;
  function setQuote() {
    const q = K.quotes[0]; if (!q) return;
    if (qShown === q) { fitQuote(); return; }
    qShown = q;
    qCur = { text: `“${q.text}”`, author: `— ${q.author} · ${md(q.date)}` }; $('t11').textContent = q.date === todayCT() ? 'TODAY' : md(q.date);
    qTyped = SHOT ? 1e9 : 0; qA.innerHTML = `<span class="qa-n">— ${esc(q.author)}</span> · <span class="qa-d">${esc(md(q.date))}</span>`; fitQuote(); showQuote(SHOT ? qCur.text.length : 0);
  }
  /* typed part visible, the rest invisible but still laid out, so the centered block never jumps while typing */
  function showQuote(n) { qT.innerHTML = `${esc(qCur.text.slice(0, n))}<span style="visibility:hidden">${esc(qCur.text.slice(n))}</span>`; }
  function fitQuote() {
    qT.style.fontSize = '10px';
    let fs = 10; const box = qT.parentElement;
    const room = () => box.clientHeight - qA.offsetHeight - 22;
    if (qCur && qCur.text) { const save = qT.textContent; qT.textContent = qCur.text; while (qT.scrollHeight > room() && fs > 8) { fs -= 0.5; qT.style.fontSize = fs + 'px'; } qT.textContent = save; }
  }

  /* ---------- target switching ---------- */
  function setTarget(i, immediate) {
    active = (i + targets.length) % targets.length; const T = targets[active];
    activeT0 = NOW(); lastPan = activeT0;
    camT = { x: T.wx, y: T.wy, z: T.zoom };
    if (immediate || SHOT || reduced()) { cam.x = camT.x; cam.y = camT.y; cam.z = camT.z; ret.x = T.wx; ret.y = T.wy; }
    $('crumb').textContent = `> ${T.crumb}`;
    setTooltip(T); setInspector(T); setTags(T); setLife(T); setStat(T); setPulse(T); setRadar(T); setFeed(T); updateBars(T);
    setQuote();
  }
  function redrawStatic() { if (!K || !targets.length) return; const T = targets[active]; drawHabit(NOW()); drawPulse(NOW(), 0); try { drawGlobe(Date.now()); } catch (e) {} }

  /* ---------- loop ---------- */
  let last = NOW();
  // clock must not depend on data init or font loading: start it immediately so a hung
  // document.fonts.ready (safari/webkit, and sometimes chrome) cannot freeze the header.
  let clkSec = -1, clkFmt = null;
  function writeClock(now) {
    try {
      const d = new Date(REC ? recBase + (now == null ? Date.now() : now) : Date.now());
      const sec = Math.floor(d.getTime() / 1000); if (sec === clkSec) return; clkSec = sec; /* once a second, not once a frame */
      const tp = (clkFmt || (clkFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }))).formatToParts(d);
      const tg = k => (tp.find(x => x.type === k) || {}).value || '';
      const mer = /^p/i.test(tg('dayPeriod')) ? 'pm' : 'am';
      const hour = (tg('hour') || '0').padStart(2, ' ');
      const tc = `${hour}:${tg('minute') || '00'}:${tg('second') || '00'} ${mer}`;
      if ($('tc').textContent !== tc) $('tc').textContent = tc;
    } catch (e) {}
  }
  if (!REC) { writeClock(); setInterval(writeClock, 250); }

  function frame(now) {
    if (!REC) requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
    /* easing uses a wider clamp than animation clocks: after a slow frame the glide still lands on time instead of crawling */
    const dtE = Math.min(0.12, raw); frameDt = dtE;
    const t = SHOT ? 2.1 : (now - T0) / 1000;
    if (!SHOT && now > pausedUntil && now - lastPan > PAN_MS) setTarget(active + 1);
    const e = 1 - Math.exp(-dtE * 2.6);
    cam.x += (camT.x - cam.x) * e; cam.y += (camT.y - cam.y) * e; cam.z += (camT.z - cam.z) * e;
    { const kk = s0 * Math.max(cam.z, camT.z); if (Math.abs(camT.x - cam.x) * kk < 0.01 && Math.abs(camT.y - cam.y) * kk < 0.01 && Math.abs(camT.z - cam.z) * Math.max(W, Hh) < 0.01) { cam.x = camT.x; cam.y = camT.y; cam.z = camT.z; } }
    /* the reticle eases at the camera's own rate, so it stays on the screen anchor while the graph glides the new node in under it (no crosshair dash across the screen) */
    { const T = targets[active]; if (T) { ret.x += (T.wx - ret.x) * e; ret.y += (T.wy - ret.y) * e; if (cam.x === camT.x && cam.y === camT.y) { ret.x = T.wx; ret.y = T.wy; } } }
    const step = (name, fn) => { try { fn(); } catch (err) { console.error(name, err); } };
    step('drawGraph', () => drawGraph(now, t));
    step('drawPulse', () => drawPulse(now, t));
    step('drawRadar', () => drawRadar(dtE));
    step('drawHabit', () => drawHabit(now));
    step('globe', () => stepGlobe(now));
    step('spotify', () => { if (!SHOT && (spN = (spN + 1) % 30) === 0) setTags(); else if (!SHOT) tickSp(); });
    writeClock(now);
    try {
      if (typeof hlb !== 'undefined' && hlb && hlb.classList.contains('on') && hgrids && hgrids.dataset.today && hgrids.dataset.today !== chicagoToday()) renderHlb();
    } catch (e) { console.error('habit cursor', e); }
    if (!SHOT && qCur && qTyped < qCur.text.length + 1) { qTyped += dt * 55; showQuote(Math.min(qCur.text.length, Math.floor(qTyped))); }
  }

  /* ---------- click to target ---------- */
  gc.addEventListener('click', ev => {
    const r = gc.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    let best = -1, bd = 26;
    targets.forEach((T, i) => { const [sx, sy] = toS(T.wx, T.wy); const d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { setTarget(best); pausedUntil = NOW() + 15000; }
  });

  /* ---------- tests / hooks ---------- */
  window.__fui = {
    recenter, fitStage, pinchedZoom, pollSnap, pollSpotify, get spotify() { return NP(); }, qlbOpen: () => qlb.classList.contains('on'), hlbOpen: () => hlb.classList.contains('on'), nlbOpen: () => nlb.classList.contains('on'), openNlb, closeNlb, openQlb, closeQlb, openHlb, closeHlb, ovStack: () => ovStack.slice(), quoteCount: () => K.quotes.length, get snaps() { return SNAPS; }, lbIndex: () => lbI, lbOpen: () => lb.classList.contains('on'), sgOpen: () => sg.classList.contains('on'), mlOpen: () => mlb.classList.contains('on'), openMl, closeMl, setMlFilter, mlFilter: () => mlFilter, mlCount: () => ML().length, openMlSearch, closeMlSearch, mlSearchOpen: () => mlSearchOpen, mlQuery: () => mlQuery, setMlQuery: v => { if (!mlSearchOpen) openMlSearch(false); mlSetQuery(v); }, openGrid, closeGrid, openLb, closeLb, stepLb, snapCols, snapStamp,
    get reticle() { return toS(ret.x, ret.y); }, get targets() { return targets.map(t => t.label); }, setTarget, get active() { return active; },
    overflow() {
      const bad = [];
      document.querySelectorAll('.w, .w *, #tip, #tip *, #hdr *').forEach(el => {
        if (el.tagName === 'CANVAS' || el.tagName === 'I' || el.classList.contains('tx')) return; /* .tx is a deliberate clamp */
        const cs = getComputedStyle(el);
        if (cs.textOverflow === 'ellipsis') return; /* deliberate single-line truncation */
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && cs.display !== 'inline') bad.push(`${el.id || el.className || el.tagName}: w ${el.scrollWidth}>${el.clientWidth} "${(el.textContent || '').slice(0, 40)}"`);
        if (el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0 && cs.display !== 'inline') bad.push(`${el.id || el.className || el.tagName}: h ${el.scrollHeight}>${el.clientHeight} "${(el.textContent || '').slice(0, 40)}"`);
      });
      return bad;
    },
    tip: () => tip.getBoundingClientRect().toJSON(), top: () => top.getBoundingClientRect().toJSON(),
    fitLife, lifeOverlap,
    setLifeScores(last, a7, a30) {
      if (last != null) $('ls-n').textContent = Number(last).toFixed(2);
      if (a7 != null) $('ls-7').textContent = Number(a7).toFixed(2);
      if (a30 != null) $('ls-30').textContent = Number(a30).toFixed(2);
      fitLife();
    }
  };

  async function start() {
    const safe = (name, fn) => { try { fn(); } catch (e) { console.error(name, e); } };
    // never let fonts block the hud: safari/webkit (and sometimes chrome) can leave
    // document.fonts.ready / fonts.load() pending forever, especially with two
    // @font-face rules pointing at the same italic ttf. 800ms is enough to use the
    // face when it is already cached; fitLife runs again when fonts eventually load.
    try {
      const loads = document.fonts && document.fonts.load ? Promise.all([
        document.fonts.load('italic 500 10px "JetBrains Mono"'),
        document.fonts.load('italic 800 10px "JetBrains Mono"'),
        document.fonts.load('italic 500 36px "JetBrains Mono"'),
        document.fonts.load('italic 800 36px "JetBrains Mono"'),
        document.fonts.load('italic 800 13px "JetBrains Mono Italic"')
      ]) : Promise.resolve();
      const ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      await Promise.race([
        Promise.all([ready, loads]),
        new Promise(resolve => setTimeout(resolve, 800))
      ]);
    } catch (e) {}
    const [k, b] = await Promise.all(window.__kb || [fetch('data/kronos.json', { cache: 'no-cache' }).then(r => r.json()), fetch('data/brain-layout.json', { cache: 'no-cache' }).then(r => r.json())]);
    K = k; B = b;
    try { SNAPS = await loadSnaps(); } catch (e) { console.error('snaps.json failed', e); SNAPS = []; }
    try { SP = await loadSpotify(); } catch (e) { SP = null; }
    try { TWEETS = await loadTweets(); } catch (e) { console.error('tweets.json failed', e); TWEETS = []; }
    safe('typed arrays', () => { B.x = Float32Array.from(b.x); B.y = Float32Array.from(b.y); });
    safe('readColors', readColors);
    safe('applySystemTheme', applySystemTheme);
    safe('drawGlobe', () => drawGlobe(Date.now()));
    $('gcount').innerHTML = `GRAPH / ${fmt(B.n)} NODES<i class="gs"></i>${fmt(B.m)} LINKS<span class="gl"><i class="gs"></i>${B.lobe_c.length} LOBES</span>`;
    safe('buildTargets', buildTargets);
    safe('buildBars', buildBars);
    safe('resizeGraph', resizeGraph);
    safe('drawGrid', drawGrid);
    safe('measureFeed', measureFeed);
    const fq = Q.get('focus'); const fi = fq != null && fq !== '' ? clamp(parseInt(fq, 10) || 0, 0, Math.max(0, targets.length - 1)) : (SHOT ? 2 : 0);
    safe('setTarget', () => { setTarget(fi, true); cam.x = camT.x; cam.y = camT.y; cam.z = camT.z; ret.x = camT.x; ret.y = camT.y; });
    if (Q.get('focus') != null) pausedUntil = Infinity;
    setTimeout(() => {
      safe('deferred modules', () => { measureFeed(); if (targets[active]) { setFeed(targets[active]); setTooltip(targets[active]); } fitQuote(); fitLife(); renderMlog(); });
    }, 50);
    /* a refit whose result is identical (same fit, same graph box) stops after fitStage: no canvas resets, no media-log rebuild */
    let lastFit = '';
    const fitKey = () => [document.documentElement.className.replace(/\bready\b/, ''), document.documentElement.dataset.fit || '', gc.clientWidth, gc.clientHeight, top.clientWidth, top.clientHeight, getComputedStyle(document.documentElement).getPropertyValue('--scale')].join('|');
    const relayout = force => { safe('relayout', () => { fitStage(); const fk = fitKey(); if (!force && fk === lastFit) return; lastFit = fk; resizeGraph(); drawGrid(); measureFeed(); if (targets[active]) setFeed(targets[active]); if (targets[active]) setTooltip(targets[active]); fitQuote(); fitLife(); renderMlog(); drawGlobe(Date.now()); recenter(force); }); };
    safe('fitStage', fitStage);
    safe('resizeGraph', resizeGraph);
    safe('fitLife', fitLife);
    /* resize / visualViewport / orientation events all go through the coalesced refit below (one per frame at most, height-only changes debounced) */
    {
      /* locked dashboard: no pinch, no pan, no rubber-band. overlays that scroll (lists, media log, habit grids) keep their own scrolling. */
      const pinned = () => ensureLock() || document.documentElement.classList.contains('flowsa');
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => { if (pinned()) e.preventDefault(); }, { passive: false }));
      const scrollable = el => { for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) { if (n.nodeType !== 1) continue; const oy = getComputedStyle(n).overflowY; if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return true; } return false; };
      document.addEventListener('touchmove', e => { if (pinned() && (e.touches.length > 1 || !scrollable(e.target))) e.preventDefault(); }, { passive: false });
      addEventListener('scroll', () => { if (pinned() && (scrollX || scrollY)) scrollTo(0, 0); }, { passive: true });
    }
    /* the user took over (touch, wheel, keys, pointer): stop auto-recentering on resize so panning and pinch are never fought */
    ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, () => { userPan = true; }, { passive: true, capture: true }));
    safe('setSnap', setSnap);
    safe('renderMlog', renderMlog);
    if (!SHOT && !REC) { setInterval(pollSnap, 3000); setInterval(pollSpotify, 30000); setInterval(pollTweets, 60000); }
    document.documentElement.classList.add('ready'); window.__ready = true;
    if (REC) { window.__fuiStep = ms => { recT += ms; frame(recT); }; } else requestAnimationFrame(frame);
    safe('recenter', () => { fitStage(); recenter(true); });
    addEventListener('load', () => { safe('onload', () => { fitStage(); fitLife(); recenter(true); }); });
    {
      /* iOS standalone settles its real viewport after first paint: refit on pageshow / visualViewport changes and a few delayed passes */
      /* Refit only when something really changed: compare a signature of all viewport readings + chosen fit.
         Events are debounced (one rAF), rotation gets settle retries; this stops the refit storm (Jay saw refits 64). */
      const sig = () => { const vv = window.visualViewport; return [innerWidth, innerHeight, document.documentElement.clientWidth, document.documentElement.clientHeight,
          vv ? Math.round(vv.width) : 0, vv ? Math.round(vv.height) : 0, Math.round(probeH('vp-dvh')), Math.round(probeH('vp-probe'))].join(','); };
      let lastSig = '';
      const refit = force => { if (!force && pinchedZoom()) return; const k = sig(); if (!force && k === lastSig) return; lastSig = k; refitCount++; relayout(!!force); lastSig = sig(); lastW = innerWidth; };
      let rafPending = false, settleTimers = [];
      /* width changes refit on the next frame; height-only changes (toolbars sliding) wait until the height has been still for 250ms */
      let lastW = innerWidth, hTimer = 0;
      const settledRefit = () => {
        if (innerWidth === lastW) { clearTimeout(hTimer); hTimer = setTimeout(() => refit(false), 250); return; }
        if (!rafPending) { rafPending = true; requestAnimationFrame(() => { rafPending = false; refit(false); }); }
      };
      const rotationSettle = () => {
        settleTimers.forEach(clearTimeout); settleTimers = [];
        refit(true);
        [100, 300, 600, 1000, 1600].forEach(ms => settleTimers.push(setTimeout(() => { iosCoax(ms); refit(false); }, ms)));
      };
      try { if (window.ResizeObserver) { let roKey = '';
        const ro = new ResizeObserver(() => { const k = sig(); if (k !== roKey) { roKey = k; settledRefit(); } });
        ro.observe(document.documentElement); } } catch (e) {}
      addEventListener('orientationchange', rotationSettle);
      ['resize', 'pageshow'].forEach(ev => addEventListener(ev, settledRefit));
      if (window.visualViewport) { visualViewport.addEventListener('resize', settledRefit); visualViewport.addEventListener('scroll', settledRefit); }
      [100, 300, 700, 1500].forEach(ms => setTimeout(() => refit(false), ms));
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => safe('fitLife', fitLife)).catch(() => {});
  }
  start().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;left:12px;bottom:12px;color:#FFD700">load failed</pre>'); });
})();
