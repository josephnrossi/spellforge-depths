'use strict';
// Touch-first controls (v0.2 lock-on): floating analog stick (left), tap-to-cast spell buttons that fire at the locked
// target, hold to auto-fire / channel Ray of Frost, tap a monster to lock it (tap again to cycle body part), part pills by
// the reticle, swipe on the right side to cycle targets, double-tap empty space to Blink, potion buttons on the left.
const Input = {
  move: { x: 0, y: 0, m: 0 }, stick: null, ptr: new Map(), keys: {}, mouse: { x: 0, y: 0, on: false, held: {} }, buttons: [], pots: [], pills: [], lastTap: null, ui: 1, touchUsed: false,
  STICK_R: 52, DEAD: 0.12,
  init(el) {
    const opt = { passive: false };
    el.addEventListener('pointerdown', e => this.down(e), opt);
    el.addEventListener('pointermove', e => this.moveEv(e), opt);
    el.addEventListener('pointerup', e => this.up(e), opt);
    el.addEventListener('pointercancel', e => this.up(e, true), opt);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('touchstart', e => e.preventDefault(), opt); // kills iOS double-tap zoom / magnifier
    document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll') && e.target.type !== 'range') e.preventDefault(); }, opt);
    document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.reset()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.reset(); save(); } });
  },
  reset() { this.ptr.clear(); this.stick = null; this.keys = {}; this.mouse.held = {}; if (typeof releaseChannel === 'function') releaseChannel(); },
  layout(W, H, safe) {
    const s = this.ui = clamp(Math.min(W, H) / 390, 0.9, 1.45); const r = 33 * s;
    const mx = W - safe.r - 64 * s, my = H - safe.b - 58 * s;
    this.buttons = [
      { id: 'missile', x: mx, y: my, r: r * 1.12 },
      { id: 'fireball', x: mx - 86 * s, y: my + 8 * s, r },
      { id: 'nova', x: mx - 72 * s, y: my - 72 * s, r },
      { id: 'chain', x: mx + 4 * s, y: my - 96 * s, r },
      { id: 'ray', x: mx - 148 * s, y: my - 50 * s, r },
      { id: 'blink', x: mx - 166 * s, y: my + 16 * s, r: r * 0.8 },
    ];
    const px = safe.l + 30 * s, py = Math.max(safe.t + 96 * s, H * 0.4);
    this.pots = [{ id: 'hp', x: px, y: py, r: 21 * s }, { id: 'mp', x: px, y: py + 50 * s, r: 21 * s }];
    this.STICK_R = 52 * s; this.W = W; this.H = H; this.safe = safe;
  },
  rightZoneW() { let m = this.W; for (const b of this.buttons) m = Math.min(m, b.x - b.r * 1.3); return this.W - m; },
  hitButton(x, y) { for (const b of this.buttons) if ((x - b.x) ** 2 + (y - b.y) ** 2 < (b.r * 1.22) ** 2) return b; return null; },
  hitPot(x, y) { for (const b of this.pots) if ((x - b.x) ** 2 + (y - b.y) ** 2 < (b.r * 1.3) ** 2) return b; return null; },
  hitPill(x, y) { for (const p of this.pills) if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p; return null; },
  toWorld(x, y) { return [x / VIEW.scale + VIEW.cx, y / VIEW.scale + VIEW.cy]; },
  down(e) {
    e.preventDefault(); const x = e.clientX, y = e.clientY;
    try { e.target.setPointerCapture(e.pointerId); } catch (_) { }
    if (G.state !== 'play' || G.paused) return;
    if (e.pointerType !== 'mouse') this.touchUsed = true;
    const pill = this.hitPill(x, y); if (pill) { setPart(pill.part); this.ptr.set(e.pointerId, { k: 'ui' }); return; }
    const pot = this.hitPot(x, y); if (pot) { usePotion(pot.id); this.ptr.set(e.pointerId, { k: 'ui', pot: pot.id }); return; }
    const b = this.hitButton(x, y);
    if (b) { const p = { k: 'spell', id: b.id, sx: b.x, sy: b.y, x, y, t: 0, aimed: false, auto: false, dir: null }; this.ptr.set(e.pointerId, p); if (SPELLS[b.id].channel) { p.fired = startChannel(); } return; }
    if (e.pointerType === 'mouse') { this.mouse.on = true; this.mouse.x = x; this.mouse.y = y; const [wx, wy] = this.toWorld(x, y); if (e.button !== 2 && tapWorld(wx, wy)) return; const id = e.button === 2 ? 'fireball' : 'missile'; this.mouse.held[e.pointerId] = { id, t: 0 }; requestCast(id, this.mouseAim()); return; }
    if (x < this.W * 0.5 && !this.stick) { this.stick = { id: e.pointerId, ox: x, oy: y, x, y, sx: x, sy: y, t: 0 }; this.ptr.set(e.pointerId, { k: 'stick' }); return; }
    this.ptr.set(e.pointerId, { k: 'gest', sx: x, sy: y, x, y, t: 0 });
  },
  moveEv(e) {
    const x = e.clientX, y = e.clientY;
    if (e.pointerType === 'mouse') { this.mouse.x = x; this.mouse.y = y; this.mouse.on = true; }
    const p = this.ptr.get(e.pointerId); if (!p) return; e.preventDefault();
    if (p.k === 'stick' && this.stick) { const s = this.stick; s.x = x; s.y = y; s.moved = Math.max(s.moved || 0, Math.hypot(x - s.sx, y - s.sy)); const dx = x - s.ox, dy = y - s.oy, d = Math.hypot(dx, dy), R = this.STICK_R * 1.25; if (d > R) { s.ox = x - dx / d * R; s.oy = y - dy / d * R; } }
    else if (p.k === 'spell' || p.k === 'gest') { p.x = x; p.y = y; const dx = x - p.sx, dy = y - p.sy, d = Math.hypot(dx, dy);
      if (p.k === 'spell' && Settings.aimLines && !SPELLS[p.id].channel) { if (d > 14) { p.aimed = true; p.cancel = false; p.dir = [dx / d, dy / d]; } else if (p.aimed && d < 8) { p.cancel = true; } } }
  },
  up(e, cancelled) {
    const p = this.ptr.get(e.pointerId); if (this.mouse.held[e.pointerId]) delete this.mouse.held[e.pointerId];
    if (!p) return; this.ptr.delete(e.pointerId);
    if (p.k === 'stick') { const s = this.stick; this.stick = null; // a quick tap on the left side that lands on a monster locks it
      if (s && !cancelled && G.state === 'play' && (s.moved || 0) < 10 && s.t < 0.25) { const [wx, wy] = this.toWorld(s.sx, s.sy); tapWorld(wx, wy); } return; }
    if (p.k === 'spell' && SPELLS[p.id].channel) { releaseChannel(); return; }
    if (cancelled || G.state !== 'play') return;
    if (p.k === 'spell') { if (!p.fired && !p.cancel) requestCast(p.id, p.aimed ? p.dir : null); return; }
    if (p.k === 'gest') { const dx = p.x - p.sx, dy = p.y - p.sy, d = Math.hypot(dx, dy);
      if (p.t < 0.35 && d > 34) { cycleLock(Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)); this.lastTap = null; return; } // swipe = next / previous target
      if (d < 18 && p.t < 0.3) { const [wx, wy] = this.toWorld(p.sx, p.sy); if (tapWorld(wx, wy)) { this.lastTap = null; return; }
        const now = G.time; if (this.lastTap && now - this.lastTap.t < 0.32 && Math.hypot(p.x - this.lastTap.x, p.y - this.lastTap.y) < 60) { requestCast('blink', null); this.lastTap = null; } else { requestCast('missile', null); this.lastTap = { t: now, x: p.x, y: p.y }; } } }
  },
  key(e, down) {
    const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
    if (!down && (k === '5' || k === 'r')) releaseChannel();
    if (down && !this.keys[k]) {
      if (k === 'escape') { UI.escape(); }
      if (G.state === 'play' && !G.paused) {
        const i = ['1', '2', '3', '4', '5'].indexOf(k); if (i >= 0) requestCast(SPELL_SLOTS[i], null);
        if (k === 'r') startChannel();
        if (k === ' ' || k === 'shift') { const m = this.move; requestCast('blink', m.m > 0.05 ? [m.x / m.m, m.y / m.m] : null); }
        if (k === 'tab') cycleLock(e.shiftKey ? -1 : 1); if (k === 'x') cyclePart(1);
        if (k === 'q') usePotion('hp'); if (k === 'e') usePotion('mp'); if (k === 'f' && G.nearMerchant) UI.open('shop');
        if (k === 'i' || k === 'b') UI.open('bag'); if (k === 'k') UI.open('skills'); if (k === 'c') UI.open('hero'); if (k === 'm') UI.open('map');
      } else if (G.paused && ['i', 'b', 'k', 'c', 'm'].includes(k)) UI.close();
    }
    this.keys[k] = down;
  },
  mouseAim() { if (G.lock) return null; const px = (P.x - VIEW.cx) * VIEW.scale, py = (P.y - 4 - VIEW.cy) * VIEW.scale; return norm(this.mouse.x - px, this.mouse.y - py); },
  poll(dt) {
    let x = 0, y = 0, m = 0;
    if (this.stick) { const s = this.stick; s.t += dt; const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy); let mag = Math.min(1, d / this.STICK_R); mag = mag < this.DEAD ? 0 : (mag - this.DEAD) / (1 - this.DEAD); mag = mag * (0.35 + 0.65 * mag); if (mag > 0) { x = dx / d * mag; y = dy / d * mag; m = mag; } }
    else { const K = this.keys; const kx = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0), ky = (K.s || K.arrowdown ? 1 : 0) - (K.w || K.arrowup ? 1 : 0); if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; m = 1; } }
    this.move.x = x; this.move.y = y; this.move.m = m;
    if (G.state !== 'play' || G.paused) return;
    for (const p of this.ptr.values()) {
      if (p.k === 'gest') { p.t += dt; if (p.t > 0.3 && Math.hypot(p.x - p.sx, p.y - p.sy) < 30) { // hold on empty right side → rapid Missiles at the locked target
          p.k = 'spell'; p.id = 'missile'; p.auto = true; p.aimed = false; } continue; }
      if (p.k !== 'spell') continue; p.t += dt;
      if (SPELLS[p.id].channel) { if (!G.channel && p.t > 0.3 && P.mana > 4) startChannel(); continue; }
      // hold = auto-fire (0.22s), after a steady 0.55s when drag-aiming (aim-lines option)
      if (p.t > (p.aimed ? 0.55 : 0.22) && !p.cancel && p.id !== 'blink' && p.id !== 'nova') { p.auto = true; if (requestCast(p.id, p.aimed ? p.dir : null)) p.fired = true; }
    }
    for (const id in this.mouse.held) { const h = this.mouse.held[id]; h.t += dt; if (h.t > 0.05) requestCast(h.id, this.mouseAim()); }
  },
  aiming() { for (const p of this.ptr.values()) if (p.k === 'spell' && (p.aimed || p.auto)) return true; return Object.keys(this.mouse.held).length > 0 || !!G.channel; },
  aimPreview() {
    for (const p of this.ptr.values()) if (p.k === 'spell' && (p.aimed || p.auto || p.t > 0.12) && rank(p.id) && !SPELLS[p.id].channel) { const [dx, dy] = p.aimed ? p.dir : autoDir(p.id); return { id: p.id, dx, dy, cancel: p.cancel }; }
    if (this.forceAim) return this.forceAim;
    return null;
  },
  drawControls(h) {
    const font = (s) => `bold ${s * this.ui}px ui-monospace,Menlo,monospace`;
    if (this.stick) { const s = this.stick, R = this.STICK_R; h.fillStyle = 'rgba(255,255,255,0.08)'; h.strokeStyle = 'rgba(255,255,255,0.35)'; h.lineWidth = 2; h.beginPath(); h.arc(s.ox, s.oy, R, 0, 6.283); h.fill(); h.stroke();
      const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), k = d > R ? R / d : 1; h.fillStyle = 'rgba(180,200,255,0.55)'; h.beginPath(); h.arc(s.ox + dx * k, s.oy + dy * k, R * 0.42, 0, 6.283); h.fill(); }
    else if (this.touchUsed || matchMedia('(pointer: coarse)').matches) { const x = this.safe.l + 100 * this.ui, y = this.H - this.safe.b - 80 * this.ui; h.strokeStyle = 'rgba(255,255,255,0.12)'; h.lineWidth = 2; h.beginPath(); h.arc(x, y, this.STICK_R, 0, 6.283); h.stroke(); h.fillStyle = 'rgba(255,255,255,0.18)'; h.font = font(10); h.textAlign = 'center'; h.fillText('MOVE', x, y + 4); }
    // potions
    for (const b of this.pots) { const n = P.potions[b.id] || 0; h.globalAlpha = n ? 1 : 0.4; h.fillStyle = 'rgba(18,14,34,0.6)'; h.beginPath(); h.arc(b.x, b.y, b.r, 0, 6.283); h.fill(); h.lineWidth = 2 * this.ui; h.strokeStyle = b.id === 'hp' ? '#ff5a5a' : '#5a8aff'; h.stroke(); drawSpellIcon(h, b.id, b.x, b.y, b.r * 0.55);
      if (P.potCd > 0) { h.fillStyle = 'rgba(0,0,0,0.55)'; h.beginPath(); h.moveTo(b.x, b.y); h.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + 6.283 * (P.potCd / 1.5)); h.closePath(); h.fill(); }
      h.globalAlpha = 1; h.font = font(10); h.textAlign = 'center'; h.fillStyle = '#000'; h.beginPath(); h.arc(b.x + b.r * 0.75, b.y + b.r * 0.7, 8 * this.ui, 0, 6.283); h.fill(); h.fillStyle = '#fff'; h.fillText('' + n, b.x + b.r * 0.75, b.y + b.r * 0.7 + 3.5 * this.ui); }
    const held = new Set([...this.ptr.values()].filter(p => p.k === 'spell').map(p => p.id));
    for (const b of this.buttons) {
      const S = SPELLS[b.id], rk = rank(b.id), cd = P.cds[b.id] || 0, cdm = (P.cdMax && P.cdMax[b.id]) || S.cd, fl = Math.max(0, P.flash[b.id] || 0), chan = S.channel && G.channel, pressed = held.has(b.id) || chan;
      const r = b.r * (1 + fl * 0.5) * (pressed ? 0.94 : 1);
      h.globalAlpha = rk ? 1 : 0.45;
      h.fillStyle = chan ? 'rgba(40,90,130,0.8)' : pressed ? 'rgba(60,45,100,0.75)' : 'rgba(18,14,34,0.6)'; h.beginPath(); h.arc(b.x, b.y, r, 0, 6.283); h.fill();
      h.lineWidth = 2.5 * this.ui; h.strokeStyle = rk ? S.color : '#666'; h.beginPath(); h.arc(b.x, b.y, r, 0, 6.283); h.stroke();
      if (chan) { h.strokeStyle = '#ffffff'; h.lineWidth = 2 * this.ui; h.globalAlpha = 0.5 + 0.5 * Math.sin(G.time * 18); h.beginPath(); h.arc(b.x, b.y, r + 4 * this.ui, 0, 6.283); h.stroke(); h.globalAlpha = 1; }
      drawSpellIcon(h, b.id, b.x, b.y, r * 0.55);
      if (rk && P.mana < (S.channel ? 3 : S.mana)) { h.fillStyle = 'rgba(20,40,140,0.55)'; h.beginPath(); h.arc(b.x, b.y, r, 0, 6.283); h.fill(); }
      if (cd > 0) {
        h.fillStyle = 'rgba(0,0,0,0.55)'; h.beginPath(); h.moveTo(b.x, b.y); h.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + 6.283 * (cd / cdm)); h.closePath(); h.fill();
        h.strokeStyle = '#ffffff'; h.lineWidth = 3 * this.ui; h.beginPath(); h.arc(b.x, b.y, r + 3 * this.ui, -Math.PI / 2 + 6.283 * (cd / cdm), -Math.PI / 2 + 6.283); h.stroke();
        if (cdm > 1.2) { h.fillStyle = '#fff'; h.font = font(12); h.textAlign = 'center'; h.fillText(cd.toFixed(1), b.x, b.y + 4 * this.ui); }
      }
      if (fl > 0) { h.fillStyle = `rgba(255,255,255,${fl * 2})`; h.beginPath(); h.arc(b.x, b.y, r, 0, 6.283); h.fill(); }
      if (G.castQueue.some(q => q.id === b.id)) { h.fillStyle = '#ffd84a'; h.beginPath(); h.arc(b.x + r * 0.72, b.y - r * 0.72, 4 * this.ui, 0, 6.283); h.fill(); }
      h.globalAlpha = 1;
      h.font = font(8.5); h.textAlign = 'center'; h.fillStyle = rk ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.5)'; h.fillText(rk ? (S.channel ? 'HOLD ' : '') + S.short.toUpperCase() : 'LV ' + SKILLS.find(s => s.id === b.id).lvl, b.x, b.y + r + 11 * this.ui);
      if (pressed) { const p = [...this.ptr.values()].find(p => p.k === 'spell' && p.id === b.id); if (p && p.aimed) { h.strokeStyle = p.cancel ? 'rgba(255,255,255,0.3)' : S.color; h.lineWidth = 2; h.beginPath(); h.moveTo(b.x, b.y); h.lineTo(p.x, p.y); h.stroke(); h.fillStyle = p.cancel ? 'rgba(255,80,80,0.8)' : S.color; h.beginPath(); h.arc(p.x, p.y, 7 * this.ui, 0, 6.283); h.fill(); } }
    }
  },
};
function drawSpellIcon(h, id, x, y, s) {
  h.save(); h.translate(x, y); h.lineCap = 'round'; h.lineJoin = 'round';
  if (id === 'missile') { h.fillStyle = '#d9b0ff'; h.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? s * 0.35 : s; h.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } h.closePath(); h.fill(); h.fillStyle = '#fff'; h.beginPath(); h.arc(0, 0, s * 0.2, 0, 6.283); h.fill(); }
  else if (id === 'fireball') { h.fillStyle = '#ff5020'; h.beginPath(); h.moveTo(0, -s); h.quadraticCurveTo(s * 0.9, -s * 0.1, s * 0.6, s * 0.5); h.arc(0, s * 0.3, s * 0.62, 0.3, Math.PI - 0.3); h.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s); h.fill(); h.fillStyle = '#ffd040'; h.beginPath(); h.arc(0, s * 0.35, s * 0.35, 0, 6.283); h.fill(); }
  else if (id === 'nova') { h.strokeStyle = '#bff4ff'; h.lineWidth = s * 0.18; for (let i = 0; i < 3; i++) { h.save(); h.rotate(i * Math.PI / 3); h.beginPath(); h.moveTo(0, -s); h.lineTo(0, s); h.moveTo(-s * 0.3, -s * 0.7); h.lineTo(0, -s * 0.45); h.lineTo(s * 0.3, -s * 0.7); h.moveTo(-s * 0.3, s * 0.7); h.lineTo(0, s * 0.45); h.lineTo(s * 0.3, s * 0.7); h.stroke(); h.restore(); } }
  else if (id === 'chain') { h.strokeStyle = '#fff27a'; h.lineWidth = s * 0.22; h.beginPath(); h.moveTo(s * 0.3, -s); h.lineTo(-s * 0.35, -s * 0.05); h.lineTo(s * 0.3, s * 0.05); h.lineTo(-s * 0.3, s); h.stroke(); }
  else if (id === 'blink') { h.strokeStyle = '#b0e0ff'; h.lineWidth = s * 0.2; h.beginPath(); h.moveTo(-s, s * 0.5); h.lineTo(s * 0.6, -s * 0.4); h.moveTo(s * 0.0, -s * 0.5); h.lineTo(s * 0.7, -s * 0.45); h.lineTo(s * 0.5, s * 0.2); h.stroke(); h.setLineDash([2, 3]); h.beginPath(); h.moveTo(-s, -s * 0.1); h.lineTo(-s * 0.3, -s * 0.5); h.stroke(); }
  else if (id === 'ray') { h.strokeStyle = '#5ab0d8'; h.lineWidth = s * 0.45; h.beginPath(); h.moveTo(-s, s); h.lineTo(s * 0.5, -s * 0.5); h.stroke(); h.strokeStyle = '#ffffff'; h.lineWidth = s * 0.16; h.stroke(); h.strokeStyle = '#bff4ff'; h.lineWidth = s * 0.13; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; h.beginPath(); h.moveTo(s * 0.55 + Math.cos(a) * s * 0.42, -s * 0.55 + Math.sin(a) * s * 0.42); h.lineTo(s * 0.55 - Math.cos(a) * s * 0.42, -s * 0.55 - Math.sin(a) * s * 0.42); h.stroke(); } }
  else if (id === 'hp' || id === 'mp') { const c = id === 'hp' ? ['#a01818', '#ff4848'] : ['#1838a0', '#4878ff']; h.fillStyle = '#ddd'; h.fillRect(-s * 0.25, -s, s * 0.5, s * 0.35); h.fillStyle = c[0]; h.beginPath(); h.arc(0, s * 0.15, s * 0.7, 0, 6.283); h.fill(); h.fillStyle = c[1]; h.beginPath(); h.arc(0, s * 0.25, s * 0.5, 0, 6.283); h.fill(); h.fillStyle = '#fff'; h.beginPath(); h.arc(-s * 0.2, 0, s * 0.14, 0, 6.283); h.fill(); }
  h.restore();
}
