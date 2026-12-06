(() => {
  const C = window.PACK, PLAYER = C.player || {};
  const mergeSeason = (s, i) => ({
    first: PLAYER.first, last: PLAYER.last, bats: PLAYER.bats, throws: PLAYER.throws,
    gradYear: PLAYER.gradYear || PLAYER.grad, grad: PLAYER.grad || PLAYER.gradYear,
    ht: PLAYER.ht, wt: PLAYER.wt, bio: PLAYER.bio, meas: PLAYER.meas || [],
    gallery: PLAYER.gallery || [],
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

  /* ---------- sheen input (tilt + drag) ---------- */
  let tx = .5, ty = .5, raf = 0;
  const setSheen = (x, y) => {
    tx = Math.max(0, Math.min(1, x)); ty = Math.max(0, Math.min(1, y));
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; root.style.setProperty('--sx', tx.toFixed(3)); root.style.setProperty('--sy', ty.toFixed(3)); });
    document.body.classList.remove('idle');
  };
  if (!reduce) document.body.classList.add('idle');
  const onTilt = e => { if (e.gamma == null) return; setSheen(.5 + e.gamma / 70, .5 + (e.beta - 45) / 70); };
  const tiltBtn = $('#tiltBtn');
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function' && !reduce) {
    tiltBtn.hidden = false;           // iOS 13+: needs a tap to ask
    tiltBtn.addEventListener('click', async () => {
      try {
        const r = await DOE.requestPermission();
        if (r === 'granted') { addEventListener('deviceorientation', onTilt); tiltBtn.textContent = '✦ tilt on'; setTimeout(() => tiltBtn.hidden = true, 900); }
        else { tiltBtn.textContent = 'drag the pack to shine it'; setTimeout(() => tiltBtn.hidden = true, 2200); }
      } catch (e) { tiltBtn.hidden = true; }
    });
  } else if (DOE && 'ontouchstart' in window && !reduce) {
    addEventListener('deviceorientation', onTilt);
  }

  /* ---------- pack face ---------- */
  const stripes = `<svg class="stripes" viewBox="0 0 100 162" preserveAspectRatio="none" aria-hidden="true">
    <path d="M-10 128 L110 74 L110 84 L-10 138Z" fill="#ffb81c" opacity=".95"/>
    <path d="M-10 142 L110 88 L110 91 L-10 145Z" fill="#ffb81c" opacity=".55"/>
    <path d="M-10 150 L110 96 L110 97.4 L-10 151.4Z" fill="#fff" opacity=".22"/>
    <path d="M70 30 C 95 55, 95 95, 70 125" fill="none" stroke="#ffb81c" stroke-width=".7" stroke-dasharray="2.2 2.2" opacity=".4"/>
    <path d="M72 30 C 97 55, 97 95, 72 125" fill="none" stroke="#ffb81c" stroke-width=".4" opacity=".3"/></svg>`;
  const packBrand = latest.teamShort || latest.team || C.set || '';
  const packYear = (P.length === 1 && latest.year)
    ? `${esc(latest.year)} <small>season</small>`
    : '';
  const packName = [PLAYER.first, PLAYER.last].filter(Boolean).map(esc).join('<br>');
  const crest = `<img class="pack-crest" src="${esc(latest.packCrest || 'img/lca-crest.png')}" alt="">`;
  const eagle = latest.eagle ? `<img class="eagle" src="${esc(latest.eagle)}" alt="">` : '';
  const ribbonN = P.length + ' CARD' + (P.length === 1 ? '' : 'S');
  const lookfor = P.length === 1
    ? `<span>${esc(latest.label || ((latest.year || '') + ' season'))}</span><span>${esc(latest.teamLockup || latest.team || '')}</span>`
    : `<span>${P.map(p => esc(p.label || p.year || '')).filter(Boolean).join(' · ')}</span>`;
  const face = `<div class="face">${stripes}
    <div class="crimp t"></div>
    <div class="band"><span class="mark">${esc(packBrand)}</span>${eagle}</div>
    <div class="hero">${packYear ? `<span class="year">${packYear}</span>` : ''}<h1 class="team">${packName}</h1><div class="setname">${esc(C.set || '')}</div><div class="city">${esc(latest.city || C.city || '')}</div></div>
    <div class="ribbon">${ribbonN}<small>per pack</small></div>
    <div class="lookfor">${lookfor}</div>
    ${crest}
    <div class="crimp b"></div>
    <div class="holo"></div><div class="sheen"></div></div>`;
  $('#packTop').innerHTML = face; $('#packBody').innerHTML = face;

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
        <div class="wm"><b>${esc(C.wordmark || 'showcase')}</b><i>${esc(gradMark(p))}</i></div>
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
        <table><tr>${head(p).map(h => `<th>${h}</th>`).join('')}</tr>${(p.stats||[]).map(r => `<tr>${r.map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>`).join('')}${totRow(p) ? `<tr class="tot">${totRow(p).map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>` : ''}</table>
        <div class="cr">sample data · ${esc(p.teamShort || p.team || '')} ${esc(C.set || '')} · ${esc(p.city || C.city || '')} · ${esc(p.label || ((p.year || '') + ' season'))}</div>
      </div>
    </div></div>`;
  };
  const allCards = P.map(cardHTML).join('');

  /* ---------- rip gesture ---------- */
  const pack = $('#pack'), packTop = $('#packTop'), glow = $('#tearGlow'), packWrap = $('#packWrap');
  let rip = null, ripped = false;
  const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const setProgress = p => {
    glow.style.width = (p * 100) + '%';
    packTop.style.transform = `rotate(${-p * 7}deg) translateY(${-p * 6}px)`;
    packTop.style.setProperty('--rot', (-p * 7) + 'deg');
  };
  pack.addEventListener('pointerdown', e => {
    if (ripped) return;
    const r = pack.getBoundingClientRect(), y = e.clientY - r.top, tearY = r.height * .105;
    pack.setPointerCapture(e.pointerId);
    rip = { id: e.pointerId, x0: e.clientX, r, tearing: y < tearY + 56 && y > tearY - 56, p: 0, last: 0 };
  });
  pack.addEventListener('pointermove', e => {
    if (!rip || e.pointerId !== rip.id) {
      if (e.pointerType === 'mouse' && !ripped) { const r = pack.getBoundingClientRect(); setSheen((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }
      return;
    }
    const { r } = rip;
    if (rip.tearing) {
      const p = Math.max(0, Math.min(1, (e.clientX - rip.x0) / (r.width * .7)));
      rip.p = p; setProgress(p);
      if (p - rip.last > .2) { vib(8); rip.last = p; }
      if (p >= 1) finishRip();
    } else setSheen((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  const endRip = e => {
    if (!rip || (e && e.pointerId !== rip.id)) return;
    if (rip.tearing && !ripped) { if (rip.p > .55) finishRip(); else { packTop.style.transition = 'transform .25s'; setProgress(0); setTimeout(() => packTop.style.transition = '', 260); } }
    rip = null;
  };
  pack.addEventListener('pointerup', endRip); pack.addEventListener('pointercancel', endRip);

  function finishRip() {
    if (ripped) return; ripped = true; rip = null; vib([12, 30, 18]);
    setProgress(1); glow.style.width = '100%';
    pack.classList.add('ripped'); $('#hint').style.opacity = 0; tiltBtn.hidden = true;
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
    ripped = false; rip = null;
    pack.classList.remove('ripped'); packWrap.classList.remove('pulling', 'dropping');
    packTop.style.transform = ''; glow.style.width = '0';
    $('#hint').style.opacity = '';
    const fly = $('#packCards');
    if (fly) { fly.removeAttribute('style'); packWrap.insertBefore(fly, packWrap.firstChild); }
    fly.innerHTML = P.slice().reverse().map((p, k) => cardHTML(p, P.length - 1 - k)).join('');
    if (DOE && typeof DOE.requestPermission === 'function' && !reduce && !tiltOn) tiltBtn.hidden = false;
  }
  let tiltOn = false; addEventListener('deviceorientation', () => { tiltOn = true; }, { once: true });

  /* ---------- stack ---------- */
  const stack = $('#stack');
  let order = P.map((_, i) => i);
  const layout = () => {
    const cards = [...stack.children];
    order.forEach((idx, d) => {
      const c = cards[idx];
      c.style.zIndex = P.length - d;
      c.style.transform = d < 4 ? `translateY(${d * 10}px) scale(${1 - d * .045})` : `translateY(30px) scale(.86)`;
      c.style.opacity = d < 4 ? 1 : 0;
    });
    $('#counter').textContent = `${order[0] + 1} / ${P.length}`;
  };
  function startStack() {
    stackLive = true; store.set(true);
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
      <h2>stats <em>sample data</em></h2>
      <table class="stats"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${p.stats.map(r => `<tr>${r.map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>`).join('')}${totRow(p) ? `<tr class="tot">${totRow(p).map((v, j) => `<td>${fmt(v, j, p)}</td>`).join('')}</tr>` : ''}</tbody></table>
      <h2>highlights</h2>
      <div class="media">
        <div class="ph vid"><span>reel coming soon</span></div>
        ${(p.gallery||[]).map((src, gi) => `<button type="button" class="ph shot" data-i="${gi}" aria-label="${esc(fullName(p))} photo ${gi+1}"><img src="${esc(src)}" alt="${esc(fullName(p))}"></button>`).join('')}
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
  let lbAlt = '';
  const showLb = () => {
    if (!lbList.length) return;
    lbImg.src = lbList[lbI];
    lbImg.alt = lbAlt;
    lbCap.textContent = (lbI + 1) + ' / ' + lbList.length;
  };
  const openLb = (list, i, alt) => { lbList = list || []; lbI = i || 0; lbAlt = alt || ''; lb.hidden = false; showLb(); };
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
