(() => {
  const C = window.PACK, PLAYER = C.player || {};
  const mergeSeason = (s, i) => ({
    first: PLAYER.first, last: PLAYER.last, bats: PLAYER.bats, throws: PLAYER.throws,
    gradYear: PLAYER.gradYear || PLAYER.grad, grad: PLAYER.grad || PLAYER.gradYear,
    ht: PLAYER.ht, wt: PLAYER.wt, bio: PLAYER.bio, meas: PLAYER.meas || [],
    gallery: PLAYER.gallery || [], galleryAlts: PLAYER.galleryAlts || [],
    ...s,
    slug: s.slug || `${PLAYER.slug}-${s.year || s.id || i}`
  });
  const P = (PLAYER.seasons || []).map(mergeSeason);
  const latest = P[0] || {};
  const $ = (s, r = document) => r.querySelector(s);
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get: () => { try { return localStorage.getItem(C.storageKey) === '1'; } catch (e) { return false; } },
    set: v => { try { v ? localStorage.setItem(C.storageKey, '1') : localStorage.removeItem(C.storageKey); } catch (e) {} }
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const views = ['packStage', 'stackStage', 'binderStage', 'playerStage'];
  const show = (id, keep) => views.forEach(v => {
    if (keep && v === keep) { $('#' + v).hidden = false; return; }
    $('#' + v).hidden = v !== id;
  });
  let stackLive = false;

  /* ---------- sheen (hover / drag-tilt). no device-motion. ---------- */
  let tx = .5, ty = .5, raf = 0;
  const setSheen = (x, y) => {
    tx = Math.max(0, Math.min(1, x)); ty = Math.max(0, Math.min(1, y));
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; root.style.setProperty('--sx', tx.toFixed(3)); root.style.setProperty('--sy', ty.toFixed(3)); });
    document.body.classList.remove('idle');
  };
  if (!reduce) document.body.classList.add('idle');
  const TILT_MAX = 20; // deg; never near sideways
  const setTilt = (rx, ry) => {
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    root.style.setProperty('--rx', clamp(rx, TILT_MAX).toFixed(2) + 'deg');
    root.style.setProperty('--ry', clamp(ry, TILT_MAX).toFixed(2) + 'deg');
  };
  let restTilt = () => setTilt(0, 0);

  /* ---------- pack face (foil wrapper) ---------- */
  // base curve of the chevron: y at the edges, apex at the centre
  const vy = x => 54 + 12 * (1 - Math.abs(x - 50) / 50);
  const vband = (a, b, fill, extra = '') => `<path d="M0 ${vy(0) + a} L50 ${vy(50) + a} L100 ${vy(100) + a} L100 ${vy(100) + b} L50 ${vy(50) + b} L0 ${vy(0) + b}Z" fill="${fill}" ${extra}/>`;
  const art = `<svg class="art" viewBox="0 0 100 162" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="pkSil" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#e9edf1"/><stop offset=".35" stop-color="#b7c0ca"/><stop offset=".62" stop-color="#e2e7ec"/><stop offset="1" stop-color="#9aa5b1"/></linearGradient>
      <linearGradient id="pkGrn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d4a33"/><stop offset=".5" stop-color="#17805a"/><stop offset=".8" stop-color="#11694a"/><stop offset="1" stop-color="#09321f"/></linearGradient>
      <linearGradient id="pkGold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8820f"/><stop offset=".3" stop-color="#ffd467"/><stop offset=".5" stop-color="#fff0b0"/><stop offset=".7" stop-color="#ffc233"/><stop offset="1" stop-color="#a87206"/></linearGradient>
    </defs>
    <rect width="100" height="162" fill="url(#pkGrn)"/>
    <path d="M0 0H100V${vy(100)}L50 ${vy(50)}L0 ${vy(0)}Z" fill="url(#pkSil)"/>
    ${vband(0, 2.2, '#fff')}
    ${vband(2.2, 5.6, '#0a3d29')}
    ${vband(5.6, 12.4, 'url(#pkGold)')}
    ${vband(12.4, 14, '#fff', 'opacity=".9"')}
    ${vband(14, 15.2, '#0a3d29', 'opacity=".55"')}
  </svg>`;
  const photoPool = [...P.map(p => p.photo), ...(PLAYER.gallery || [])].filter(Boolean).slice(0, 4);
  while (photoPool.length < 4 && photoPool.length) photoPool.push(photoPool[photoPool.length % photoPool.length]);
  const focusOf = (src, i) => { const s = P.find(p => p.photo === src); return (s && s.packFocus) || ['50% 6%', '50% 4%', '50% 6%', '50% 30%'][i] || '50% 20%'; };
  const panel = (cls, i) => photoPool[i] ? `<div class="pk-pnl ${cls}"><div class="in"><img src="${esc(photoPool[i])}" alt="" draggable="false" decoding="async" style="object-position:${esc(focusOf(photoPool[i], i))}"></div></div>` : '';
  const season = (latest.year || C.year) ? `${esc(latest.year || C.year)} SEASON` : 'SEASON';
  const countTxt = P.length + ' CARD' + (P.length === 1 ? '' : 'S');
  const logoSVG = (kind, cls) => {
    const href = kind === 'letters' ? '#twb-lockup-letters' : '#twb-lockup';
    return `<svg class="${cls}" viewBox="0 0 462.29 219.33" role="img" aria-label="today we ball"><use href="${href}"/></svg>`;
  };
  const sealImg = latest.logo || latest.eagle || 'img/lca-eagle.png';
  const faceFx = `<div class="fx-pillow"></div><div class="fx-env"></div><div class="fx-spec"></div><div class="fx-glint"></div><div class="fx-holo"></div><div class="fx-wrink"></div>`;
  const faceLogo = `<div class="twb-pack">${logoSVG('letters','twb-lockup on-foil')}</div>`;
  const faceTop = `<div class="face">${art}<div class="weave"></div><div class="crimp t"></div>${faceLogo}${faceFx}</div>`;
  const faceBody = `<div class="face">${art}<div class="weave"></div>
    ${panel('tl', 0)}${panel('tr', 1)}${panel('bl', 2)}${panel('br', 3)}
    <div class="fadeb"></div>
    ${faceLogo}
    <div class="pk-seal"><img src="${esc(sealImg)}" alt=""></div>
    <div class="t-season">${season}</div>
    <div class="t-name">${esc([PLAYER.first, PLAYER.last].filter(Boolean).join(" ")).toUpperCase()}</div>
    <div class="t-meta">${countTxt}</div>
    <div class="t-fine">${esc(C.packLine || 'packs may contain pure hustle')}</div>
    <div class="crimp t"></div><div class="crimp b"></div>${faceFx}</div>`;
  $('#packTop').innerHTML = faceTop; $('#packBody').innerHTML = faceBody;
  // torn edge: angled like the logo cut (lower left, rising right), same jag on both halves
  const TEAR_YL = 18.04, TEAR_YR = 10.60;
  const tearY = xPct => TEAR_YL + (TEAR_YR - TEAR_YL) * (xPct / 100);
  const tearAngle = Math.atan2((TEAR_YR - TEAR_YL) * 1.62, 100) * 180 / Math.PI;
  const tearSpan = 94; // % of pack width
  const tearLen = Math.hypot(tearSpan, tearSpan * (TEAR_YR - TEAR_YL) * 1.62 / 100);
  root.style.setProperty('--tear-yl', TEAR_YL + '%');
  root.style.setProperty('--tear-yr', TEAR_YR + '%');
  root.style.setProperty('--tear-angle', tearAngle.toFixed(2) + 'deg');
  root.style.setProperty('--tear-len', tearLen.toFixed(2) + '%');
  const jag = [];
  for (let k = 0; k <= 40; k++) {
    const x = k * 2.5;
    const y = tearY(x) + Math.sin(k * 2.7) * .22 + Math.sin(k * 7.1 + 1) * .16 + (k % 2 ? .1 : -.1);
    jag.push([x, y]);
  }
  const pts = jag.map(([x, y]) => `${x}% ${y.toFixed(2)}%`);
  $('#packBody').style.clipPath = `polygon(${pts.join(',')},100% 100%,0 100%)`;
  $('#packTop').style.clipPath = `polygon(0 0,100% 0,${pts.slice().reverse().join(',')})`;

  /* ---------- cards ---------- */
  const fig = `<svg viewBox="0 0 100 80" aria-hidden="true"><circle cx="50" cy="26" r="15" fill="#000"/><path d="M14 80 C14 54 32 44 50 44 C68 44 86 54 86 80Z" fill="#000"/></svg>`;
  const lastName = p => (p.last && p.last.length === 1) ? (p.first + ' ' + p.last) : (p.last || p.first);
  const firstLine = p => (p.last && p.last.length > 1) ? p.first : '';
  const fullName = p => (p.first + ' ' + (p.last || '')).trim();
  const baseTitle = document.title;
  const teamLabel = s => s.teamShort || s.team || '';
  const teamOnCard = s => s.teamLockup || (s.teamShort && s.team ? `${s.team} (${s.teamShort})` : (s.team || ''));
  const jersey = p => (p.num != null && String(p.num).trim() !== '') ? String(p.num) : '';
  const gradMark = p => {
    const y = String(p.gradYear || p.grad || '');
    const yy = y.length >= 4 ? y.slice(-2) : y.replace(/^['’]/, '');
    return yy ? ('’' + yy + ' GRAD') : '';
  };
  const classOf = p => {
    const y = String(p.gradYear || p.grad || '');
    return y ? ('class of ' + y) : '';
  };
  const hitHead = ['YR', 'G', 'AB', 'H', '2B', 'HR', 'RBI', 'SB'], pitHead = ['YR', 'G', 'IP', 'W', 'ERA', 'K', 'BB'];
  const head = p => p.kind === 'pitch' ? pitHead : hitHead;
  const fmt = (v, i, p) => p.kind === 'pitch' && i === 4 ? Number(v).toFixed(2) : p.kind === 'pitch' && i === 2 ? Number(v).toFixed(1) : v;
  const totRow = p => {
    if (!p.stats || !p.stats.length) return null;
    const cols = p.stats[0].length;
    const era = p.kind === 'pitch' ? 4 : -1;
    const out = [];
    for (let j = 0; j < cols; j++) {
      if (j === 0) { out.push('TOT'); continue; }
      if (j === era) { out.push('—'); continue; }
      let s = 0;
      for (const r of p.stats) {
        const n = Number(r[j]);
        if (!Number.isNaN(n)) s += n;
      }
      out.push(p.kind === 'pitch' && j === 2 ? Number(s.toFixed(1)) : s);
    }
    return out;
  };
  let uid = 0;
  const frontSVG = id => `<svg class="frame" viewBox="0 0 500 700" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id="cb${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#121315"/><rect width="2.6" height="6" fill="#2b2d31"/></pattern>
      <linearGradient id="wr${id}" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff"/></linearGradient>
      <linearGradient id="wt${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="wb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#fff"/></linearGradient>
      <linearGradient id="np${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9dbdf"/></linearGradient>
    </defs>
    <rect x="440" y="12" width="48" height="508" fill="url(#wr${id})"/>
    <rect x="200" y="12" width="288" height="34" fill="url(#wt${id})"/>
    <rect x="12" y="620" width="476" height="68" fill="url(#wb${id})"/>
    <path d="M214 12H286L322 40H250Z" fill="url(#cb${id})"/>
    <path d="M286 12H338L374 40H322Z" style="fill:var(--c2)"/>
    <path d="M338 12H356L392 40H374Z" style="fill:var(--c3)"/>
    <path d="M463 140h3v380h-3z" fill="#0b0c0e" opacity=".75"/>
    <rect x="466" y="140" width="7" height="380" style="fill:var(--c3)"/>
    <path d="M12 548L52 520H448L488 548V628H452L432 652H68L48 628H12Z" fill="url(#cb${id})" stroke="#0b0c0e" stroke-width="7" stroke-linejoin="round"/>
    <path d="M12 548L52 520H448L488 548V628H452L432 652H68L48 628H12Z" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <path d="M12 566L44 514H160L186 552V640H50L12 612Z" style="fill:var(--c1)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <path d="M204 540H404L392 580H192Z" fill="url(#np${id})"/>
    <path d="M192 580H392L390 586H190Z" style="fill:var(--c1)"/>
    <path d="M414 546H484L474 576H404Z" fill="url(#np${id})"/>
    <path d="M404 576H474L472 582H402Z" style="fill:var(--c2)"/>
    <path d="M396 38H474V108L442 140H396Z" fill="#fff" stroke="#0b0c0e" stroke-width="3" stroke-linejoin="round"/>
    <path d="M396 140H442L474 108V114L446 144H396Z" style="fill:var(--c3)"/>
    <path d="M404 688L452 652H488V688Z" fill="url(#cb${id})"/>
    <path d="M370 688L418 652H436L388 688Z" style="fill:var(--c3)"/>
    <path d="M12 664L36 688H12Z" style="fill:var(--c2)"/>
  </svg>`;
  const tabLines = p => String(p.tab != null ? p.tab : (p.label || p.year || '')).split('|').map(s => s.trim()).filter(Boolean);
  const cardHTML = (p, i) => {
    const col = p.colors || {};
    const c1 = col.primary || '#154734', c2 = col.secondary || c1, c3 = col.stripe || c1;
    const tab = tabLines(p), tabFs = Math.max(...tab.map(s => s.length), 0) > 7 ? 10.5 : 13;
    const badge = String(p.badge || '').trim().split(/\s+/).filter(Boolean);
    const logo = p.logo || 'img/lca-eagle.png';
    const pb = [jersey(p) ? '#' + jersey(p) : '', p.pos || ''].filter(Boolean).join(' · ');
    const id = ++uid;
    return `<div class="card" data-r="${p.rarity || 'gold'}" data-slug="${p.slug}" style="--h:${p.hue || 42};--c1:${esc(c1)};--c2:${esc(c2)};--c3:${esc(c3)};--team-primary:${esc(c1)}">
    <div class="card-in">
      <div class="side front tpl">
        <div class="photo${p.photo ? ' has-photo' : ''}">${p.photo ? `<img src="${esc(p.photo)}" alt="${esc(fullName(p))}" draggable="false">` : `${fig}<span class="soon">photo soon</span>`}<div class="holo"></div><div class="sheen"></div></div>
        ${frontSVG(id)}
        <div class="wm">${logoSVG('lockup','twb-lockup')}<i>${esc(gradMark(p))}</i></div>
        <div class="tab" style="--tf:${tabFs}">${tab.map(s => `<span>${esc(s)}</span>`).join('')}</div>
        ${badge.length ? `<div class="badge">${badge.map(s => `<span>${esc(s)}</span>`).join('')}</div>` : ''}
        <img class="crest" src="${esc(logo)}" alt="" draggable="false">
        <div class="nm"><span>${esc(fullName(p))}</span></div>
        <div class="pb"><span>${esc(pb)}</span></div>
        <div class="tag"><span>${esc(p.tagline || '')}</span></div>
        <div class="lock">${esc(teamOnCard(p))}</div>
        <span class="sr">${jersey(p) ? `jersey ${esc(jersey(p))}` : ''}</span>
      </div>
      <div class="side back">
        <div class="back-top"><h4>${esc(fullName(p))}</h4><span class="cardno">card ${String(i + 1).padStart(2, '0')}</span></div>
        <div class="meta">${jersey(p) ? `#${esc(jersey(p))} · ` : ''}${esc(p.posLong)} · b/t ${esc(p.bats)}/${esc(p.throws)} · ${esc(classOf(p))}<br>ht ${esc(p.ht)} · wt ${esc(p.wt)}<br>${esc(p.team || '')} · ${esc(p.city || C.city || '')}</div>
        <div class="blurb">${esc(p.bio)}</div>
        ${p.stats && p.stats.length ? `<div class="stats-block"><div class="stats-label">sample stats</div>
        <table><tr>${head(p).map(h => `<th>${h}</th>`).join('')}</tr>${p.stats.map(r => `<tr>${r.map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>`).join('')}${totRow(p) ? `<tr class="tot">${totRow(p).map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>` : ''}</table></div>` : ''}
        <div class="cr">sample data · ${esc(p.teamShort || p.team || '')} ${esc(C.set || '')} · ${esc(p.city || C.city || '')} · ${esc(p.label || ((p.year || '') + ' season'))}</div>
      </div>
    </div></div>`;
  };
  const allCards = P.map(cardHTML).join('');

  /* ---------- rip + drag-tilt gestures ---------- */
  const pack = $('#pack'), packTop = $('#packTop'), glow = $('#tearGlow'), packWrap = $('#packWrap');
  restTilt = () => { setTilt(0, 0); packWrap.classList.remove('is-tilting'); pack.classList.remove('tilting'); };
  let rip = null, ripped = false, tearDir = 'ltr';
  const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const applyDir = d => {
    tearDir = d === 'rtl' ? 'rtl' : 'ltr';
    pack.classList.toggle('tear-rtl', tearDir === 'rtl');
    pack.classList.toggle('tear-ltr', tearDir === 'ltr');
  };
  const setProgress = p => {
    glow.style.width = (p * 100) + '%';
    const rot = (tearDir === 'rtl' ? p : -p) * 7;
    packTop.style.transform = `rotate(${rot}deg) translateY(${-p * 6}px)`;
    packTop.style.setProperty('--rot', rot + 'deg');
  };
  // Tear zone: the flap and a band along the angled seam. Body drags tilt the pack.
  const inTearZone = (clientX, clientY, r) => {
    const x = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const y = (clientY - r.top) / r.height;
    const ly = (TEAR_YL + (TEAR_YR - TEAR_YL) * x) / 100;
    return y < ly + 0.10;
  };
  pack.addEventListener('pointerdown', e => {
    if (ripped) return;
    const r = pack.getBoundingClientRect();
    pack.setPointerCapture(e.pointerId);
    const tearing = inTearZone(e.clientX, e.clientY, r);
    rip = { id: e.pointerId, x0: e.clientX, y0: e.clientY, r, tearing, tilting: !tearing && !reduce, p: 0, last: 0, dir: null };
    if (rip.tilting) { packWrap.classList.add('is-tilting'); pack.classList.add('tilting'); }
  });
  pack.addEventListener('pointermove', e => {
    if (!rip || e.pointerId !== rip.id) {
      if (e.pointerType === 'mouse' && !ripped) { const r = pack.getBoundingClientRect(); setSheen((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }
      return;
    }
    const { r } = rip;
    if (rip.tearing) {
      const dx = e.clientX - rip.x0;
      if (!rip.dir) {
        if (Math.abs(dx) < 10) return;
        applyDir(dx < 0 ? 'rtl' : 'ltr');
        rip.dir = tearDir;
      }
      const span = r.width * .55;
      const raw = rip.dir === 'rtl' ? -dx / span : dx / span;
      const p = Math.max(0, Math.min(1, raw));
      rip.p = p; setProgress(p);
      if (p - rip.last > .2) { vib(8); rip.last = p; }
      if (p >= 1) { finishRip(); return; }
    } else if (rip.tilting) {
      const dx = e.clientX - rip.x0, dy = e.clientY - rip.y0;
      const ry = (dx / (r.width * .5)) * TILT_MAX;
      const rx = (-dy / (r.height * .5)) * TILT_MAX;
      setTilt(rx, ry);
      setSheen(.5 + ry / (TILT_MAX * 2), .5 - rx / (TILT_MAX * 2));
    } else setSheen((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  const endRip = e => {
    if (!rip || (e && e.pointerId !== rip.id)) return;
    const wasTilt = rip.tilting, wasTear = rip.tearing, prog = rip.p;
    if (wasTear && !ripped) { if (prog > .4) finishRip(); else { packTop.style.transition = 'transform .25s'; setProgress(0); setTimeout(() => packTop.style.transition = '', 260); } }
    else if (wasTilt && !ripped) restTilt();
    rip = null;
  };
  pack.addEventListener('pointerup', endRip); pack.addEventListener('pointercancel', endRip);

  function playTear(dir) {
    if (ripped) return;
    applyDir(dir);
    if (reduce) { setProgress(1); finishRip(); return; }
    packTop.style.transition = 'none';
    let t0 = null;
    const dur = 280;
    const step = ts => {
      if (ripped) return;
      if (!t0) t0 = ts;
      const p = Math.min(1, (ts - t0) / dur);
      setProgress(p);
      if (p < 1) requestAnimationFrame(step);
      else finishRip();
    };
    requestAnimationFrame(step);
  }
  const openPackBtn = $('#openPack');
  if (openPackBtn) openPackBtn.addEventListener('click', () => playTear('ltr'));
  addEventListener('keydown', e => {
    if (ripped) return;
    const stage = $('#packStage');
    if (!stage || stage.hidden) return;
    if (typeof lb !== 'undefined' && lb && !lb.hidden) return;
    if (e.target && e.target.closest && e.target.closest('button, input, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); playTear(e.key === 'ArrowRight' || e.key !== 'ArrowLeft' ? 'ltr' : 'rtl');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault(); playTear('rtl');
    }
  });

  function finishRip() {
    if (ripped) return; ripped = true; rip = null; vib([12, 30, 18]);
    setProgress(1); glow.style.width = '100%';
    pack.classList.add('ripped'); $('#hint').style.opacity = 0; if (openPackBtn) openPackBtn.style.opacity = 0; if (openPackBtn) openPackBtn.disabled = true; restTilt();
    if (reduce) {
      setTimeout(() => startStack(), 80);
      return;
    }
    setTimeout(() => {
      packWrap.classList.add('pulling');
      setTimeout(startStack, 760);
    }, 420);
  }

  function resetPack() {
    ripped = false; rip = null; tearDir = 'ltr';
    pack.classList.remove('ripped', 'tear-rtl', 'tear-ltr'); packWrap.classList.remove('pulling', 'dropping');
    packTop.style.transform = ''; packTop.style.removeProperty('--rot'); glow.style.width = '0';
    $('#hint').style.opacity = '';
    if (openPackBtn) { openPackBtn.style.opacity = ''; openPackBtn.disabled = false; }
    const fly = $('#packCards');
    if (fly) { fly.removeAttribute('style'); packWrap.insertBefore(fly, packWrap.firstChild); }
    fly.innerHTML = P.slice().reverse().map((p, k) => cardHTML(p, P.length - 1 - k)).join('');
    restTilt();
  }

  /* ---------- stack ---------- */
  const stack = $('#stack');
  let order = P.map((_, i) => i);
  const layout = () => {
    const cards = [...stack.children];
    order.forEach((idx, d) => {
      const c = cards[idx];
      c.style.zIndex = P.length - d;
      c.style.transform = d < 5 ? `translateY(${d * 9}px) scale(${1 - d * .038})` : `translateY(36px) scale(.81)`;
      c.style.opacity = d < 5 ? 1 : 0;
    });
    $('#counter').textContent = `${order[0] + 1} / ${P.length}`;
  };

  function revealStackNow() {
    const cards = [...stack.children];
    cards.forEach(c => { c.style.opacity = '1'; c.style.pointerEvents = ''; });
    const fly = $('#packCards');
    if (fly) fly.style.opacity = '0';
    $('#stackStage').classList.add('ready');
    stack.classList.remove('fan');
    if (cards.length) layout();
    show('stackStage');
    stackAnimating = false;
  }
  let stackAnimating = false, stackFlush = null;
  function startStack() {
    stackLive = true; store.set(true); stackAnimating = true;
    if (location.hash !== '#/') history.replaceState(null, '', '#/');
    $('#stackTitle').textContent = fullName(PLAYER);
    $('#stackHint').textContent = P.length > 1 ? 'swipe to shuffle · tap to open' : 'tap to open';
    const fanOf = i => {
      if (P.length < 2) return 'translateY(0) rotate(0) scale(1)';
      const k = i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2);
      return `translateX(${k * 15}%) translateY(${Math.abs(k) * 3 - 6}%) rotate(${k * 8}deg) scale(.66)`;
    };
    if (reduce) {
      show('stackStage');
      stack.innerHTML = allCards; order = P.map((_, i) => i);
      layout();
      $('#stackStage').classList.add('ready');
      return;
    }
    const fly = $('#packCards');
    const first = fly.getBoundingClientRect();
    show('stackStage', 'packStage');
    stack.innerHTML = allCards; order = P.map((_, i) => i);
    const cards = [...stack.children];
    cards.forEach((c, i) => {
      c.style.transition = 'none';
      c.style.opacity = '0';
      c.style.pointerEvents = 'none';
      c.style.zIndex = P.length - i;
      c.style.transform = 'none';
    });
    const last = cards[0].getBoundingClientRect();
    // lift the same cards out of the pack wrapper so they can travel while it falls
    fly.style.transition = 'none';
    fly.style.position = 'fixed';
    fly.style.left = first.left + 'px';
    fly.style.top = first.top + 'px';
    fly.style.width = first.width + 'px';
    fly.style.height = first.height + 'px';
    fly.style.right = 'auto';
    fly.style.bottom = 'auto';
    fly.style.transform = 'none';
    fly.style.transformOrigin = 'top left';
    fly.style.zIndex = '5';
    $('#packStage').appendChild(fly);
    packWrap.classList.add('dropping');
    const dx = last.left - first.left, dy = last.top - first.top, s = last.width / (first.width || 1);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fly.style.transition = 'transform .75s cubic-bezier(.22,.8,.22,1)';
      fly.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
      setTimeout(() => {
        cards.forEach(c => { c.style.opacity = '1'; c.style.pointerEvents = ''; });
        fly.style.opacity = '0';
        $('#stackStage').classList.add('ready');
        if (P.length < 2) {
          cards.forEach(c => {
            c.style.transition = 'transform .55s cubic-bezier(.22,.8,.22,1), opacity .2s';
            c.style.transform = 'none';
          });
          setTimeout(() => { layout(); show('stackStage'); }, 600);
        } else {
          stack.classList.add('fan');
          cards.forEach((c, i) => {
            c.style.transition = 'transform .7s cubic-bezier(.2,.8,.2,1), opacity .2s';
            c.style.transitionDelay = (i * 55) + 'ms';
            c.style.transform = fanOf(i);
          });
          setTimeout(() => {
            cards.forEach(c => { c.style.transitionDelay = ''; });
            stack.classList.remove('fan');
            layout();
            show('stackStage');
          }, 1600);
        }
      }, 780);
    }));
  }

  let drag = null;
  stack.addEventListener('pointerdown', e => {
    const top = stack.children[order[0]]; if (!top || stack.classList.contains('fan')) return;
    stack.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, el: top, moved: false };
    top.classList.add('drag');
  });
  stack.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x0; if (Math.abs(drag.dx) > 6 || Math.abs(e.clientY - drag.y0) > 6) drag.moved = true;
    drag.el.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx * .06}deg)`;
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { el, dx, moved } = drag; el.classList.remove('drag'); drag = null;
    if (!moved) { go(P[order[0]].slug); layout(); return; }
    if (Math.abs(dx) > 70 && P.length > 1) {
      el.style.transform = `translateX(${Math.sign(dx) * 120}vw) rotate(${Math.sign(dx) * 22}deg)`;
      setTimeout(() => { order.push(order.shift()); el.classList.add('drag'); el.style.opacity = 0; layout(); el.getBoundingClientRect(); el.classList.remove('drag'); layout(); }, reduce ? 10 : 260);
      vib(6);
    } else layout();
  };
  stack.addEventListener('pointerup', endDrag); stack.addEventListener('pointercancel', endDrag);

  /* ---------- binder ---------- */
  function renderBinder() {
    $('#binderTitle').textContent = fullName(PLAYER);
    $('#binder').classList.toggle('one', P.length === 1);
    $('#binder').innerHTML = P.map((p, i) => `<a class="slot fade-in" style="animation-delay:${i * 40}ms" href="#/${p.slug}" aria-label="${esc(fullName(p) + ' · ' + (p.label || p.year || ''))}">${cardHTML(p, i)}</a>`).join('');
    show('binderStage');
  }

  /* ---------- player page ---------- */
  function renderPlayer(p) {
    const i = P.indexOf(p);
    const head = p.kind === 'pitch' ? pitHead : hitHead;
    const st = $('#playerStage');
    st.style.setProperty('--h', p.hue);
    st.innerHTML = `<div class="pp fade-in">
      <header class="bar"><button class="ghost" id="ppBack">‹ ${stackLive ? 'pack' : 'roster'}</button><span class="bar-title">#${String(i + 1).padStart(2, '0')} / ${P.length}</span></header>
      <div class="pp-hero">${cardHTML(p, i)}<small>tap card to flip</small></div>
      <h1><span>${esc(firstLine(p))}</span>${esc(lastName(p))}</h1>
      <div class="sub">${esc(p.posLong)}${jersey(p) ? ` · #${esc(jersey(p))}` : ''} · ${esc(p.team || '')} · ${esc(p.city || C.city || '')} · ${esc(p.label || ((p.year || '') + ' season'))}</div>
      <p class="bio">${esc(p.bio)}</p>
      <h2>vitals</h2>
      <div class="chips">
        <div class="chip"><b>${esc(p.bats)}/${esc(p.throws)}</b><span>b / t</span></div>
        <div class="chip"><b>${esc(classOf(p))}</b><span>grad</span></div>
        <div class="chip"><b>${esc(p.ht)}</b><span>height</span></div>
        <div class="chip"><b>${esc(p.wt)}</b><span>weight</span></div>
      </div>
      <h2>measurables <em>sample data</em></h2>
      <div class="chips m">${p.meas.map(m => `<div class="chip"><b>${esc(m[1])}</b><span>${esc(m[0])}</span></div>`).join('')}</div>
      ${p.stats && p.stats.length ? `<h2>stats</h2>
      <div class="stats-block"><div class="stats-label">sample stats</div>
      <table class="stats"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${p.stats.map(r => `<tr>${r.map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>`).join('')}${totRow(p) ? `<tr class="tot">${totRow(p).map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>` : ''}</tbody></table></div>` : ''}
      <h2>highlights</h2>
      <div class="media">
        <div class="ph vid"><span>reel coming soon</span></div>
        ${(p.gallery||[]).map((src, gi) => { const alt = (PLAYER.galleryAlts && PLAYER.galleryAlts[gi]) || (fullName(p) + ' photo ' + (gi + 1)); return `<button type="button" class="ph shot" data-i="${gi}" aria-label="${esc(alt)}"><img src="${esc(src)}" alt="${esc(alt)}"></button>`; }).join('')}
      </div>
      ${(p.gallery&&p.gallery.length) ? '<p class="pic-credit">some photos by AG Photography</p>' : ''}
      <div class="actions"><button id="ppShare">share card</button><button class="alt" id="ppRoster">seasons ▦</button></div>
      <p class="fine">demo build · sample data</p>
    </div>`;
    show('playerStage'); st.scrollTop = 0;
    document.title = fullName(p) + ' · ' + baseTitle;
    const card = $('.pp-hero .card', st);
    card.addEventListener('click', () => card.classList.toggle('flipped'));
    $('#ppBack').onclick = () => { if (stackLive) go(''); else go('roster'); };
    $('#ppRoster').onclick = () => go('roster');
    $('#ppShare').onclick = async () => {
      const url = location.href.split('#')[0] + '#/' + p.slug;
      try { if (navigator.share) { await navigator.share({ title: `${p.first} ${p.last}`.trim(), url }); return; } } catch (e) { return; }
      try { await navigator.clipboard.writeText(url); toast('link copied'); } catch (e) { toast(url); }
    };
    st.querySelectorAll('.ph.shot').forEach(btn => btn.onclick = () => openLb(p.gallery, +btn.dataset.i, fullName(p)));
  }
  function toast(t) { const d = document.createElement('div'); d.className = 'toast fade-in'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 1800); }

  /* ---------- lightbox ---------- */
  const lb = $('#lb'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let lbList = [], lbI = 0, lbDrag = null;
  let lbAlt = '', lbAlts = [];
  const showLb = () => {
    if (!lbList.length) return;
    lbImg.src = lbList[lbI];
    lbImg.alt = (lbAlts[lbI] || lbAlt || '');
    lbCap.textContent = (lbI + 1) + ' / ' + lbList.length;
  };
  const openLb = (list, i, alts) => { lbList = list || []; lbI = i || 0; lbAlts = Array.isArray(alts) ? alts : []; lbAlt = typeof alts === 'string' ? alts : ''; lb.hidden = false; showLb(); };
  const closeLb = () => { lb.hidden = true; lbImg.removeAttribute('src'); };
  const lbStep = d => { if (!lbList.length) return; lbI = (lbI + d + lbList.length) % lbList.length; showLb(); };
  $('#lbClose').onclick = closeLb;
  $('#lbPrev').onclick = () => lbStep(-1);
  $('#lbNext').onclick = () => lbStep(1);
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowLeft') lbStep(-1);
    if (e.key === 'ArrowRight') lbStep(1);
  });
  lb.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; lbDrag = { id: e.pointerId, x: e.clientX }; });
  lb.addEventListener('pointerup', e => {
    if (!lbDrag || e.pointerId !== lbDrag.id) return;
    const dx = e.clientX - lbDrag.x; lbDrag = null;
    if (dx > 40) lbStep(-1); else if (dx < -40) lbStep(1);
  });


  /* ---------- revive photos after background / bfcache / tab discard ---------- */
  // iOS Safari (and sometimes desktop Safari) can restore the page with Gabriel's
  // images blank: GPU layers evicted, a mid-sequence opacity:0, or a decode that
  // never finished after the tab was frozen. Re-apply src if the bitmap is gone,
  // nudge a repaint, and finish a stuck pack-open reveal.
  function reviveImages(force) {
    document.querySelectorAll('#pack img, #stack img, .card img, .ph img, .pp img, .pk-seal img').forEach(img => {
      const src = img.getAttribute('src');
      if (!src) return;
      if (force || !img.complete || img.naturalWidth === 0) {
        img.src = src; // re-decode after eviction / interrupted load
      } else {
        void img.offsetWidth; // nudge a blank compositor layer
      }
    });
    if (stackLive) {
      const hidden = [...document.querySelectorAll('#stack .card')].filter(c => {
        const o = c.style.opacity;
        return o === '0';
      });
      if (stackAnimating || hidden.length) revealStackNow();
    }
  }
  addEventListener('pageshow', e => { reviveImages(!!e.persisted); });
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reviveImages();
  });

  /* ---------- routing ---------- */
  const go = r => { location.hash = '#/' + r; };
  const slugAlias = { 'gabriel-montanari': PLAYER.slug || 'gabriel' };
  function route() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const r = slugAlias[raw] || raw;
    if (r === 'roster') { document.title = baseTitle; return renderBinder(); }
    const bySlug = P.find(x => x.slug === r);
    const isPlayer = r === (PLAYER.slug || 'gabriel') || r === 'gabriel-montanari';
    const p = bySlug || (r && r !== 'pack' && r !== '' ? P[0] : null);
    if (bySlug || isPlayer || (p && r && r !== 'pack' && r !== '')) return renderPlayer(p);
    document.title = baseTitle;
    if (stackLive && r !== 'pack') { show('stackStage'); return; }
    if (store.get() && r !== 'pack' && r !== '') return renderBinder();
    resetPack(); show('packStage');
  }
  $('#toBinder').onclick = () => go('roster');
  $('#ripAgain').onclick = () => { store.set(false); stackLive = false; go('pack'); };
  addEventListener('hashchange', route);
  route();
})();
