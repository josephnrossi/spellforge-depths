'use strict';
const VIEW = { w: 320, h: 180, scale: 2, cx: 0, cy: 0, W: 0, H: 0, dpr: 1 };
let ctx = null, hctx = null, darkCanvas = null, darkCtx = null;
function render() {
  const c = ctx, vw = VIEW.w, vh = VIEW.h;
  c.fillStyle = '#000'; c.fillRect(0, 0, vw, vh);
  if (!M || !P) return;
  const sh = G.shake; const cx = Math.round(G.cam.x - vw / 2 + (Math.random() - 0.5) * sh * 2), cy = Math.round(G.cam.y - vh / 2 + (Math.random() - 0.5) * sh * 2);
  VIEW.cx = cx; VIEW.cy = cy;
  c.save(); c.translate(-cx, -cy);
  c.drawImage(mapCanvas, 0, 0);
  // sealed stairs
  const sx = M.stairs.x * TILE, sy = M.stairs.y * TILE;
  if (G.bossAlive) { c.fillStyle = (G.time * 4 | 0) % 2 ? '#d02040' : '#801020'; c.fillRect(sx, sy + 3, 8, 1); c.fillRect(sx + 3, sy, 1, 8); c.fillRect(sx, sy, 1, 8); c.fillRect(sx + 7, sy, 1, 8); }
  else if ((G.time * 2 | 0) % 2) { c.fillStyle = 'rgba(160,220,255,0.35)'; c.fillRect(sx + 1, sy - 2, 6, 1); }
  // pickups
  for (const k of G.pickups) {
    const bob = Math.round(Math.sin(k.t * 4 + k.x) * 1.2);
    if (k.kind === 'orb') { c.fillStyle = '#801818'; c.fillRect(k.x - 2, k.y - 4 + bob, 4, 4); c.fillStyle = '#ff4848'; c.fillRect(k.x - 1, k.y - 4 + bob, 2, 3); c.fillStyle = '#ffd0d0'; c.fillRect(k.x - 1, k.y - 4 + bob, 1, 1); }
    else if (k.kind === 'gold') { c.fillStyle = '#a07818'; c.fillRect(k.x - 1, k.y - 2, 3, 2); c.fillStyle = '#ffd84a'; c.fillRect(k.x - 1, k.y - 3, 2, 1); }
    else { const col = RARITY[k.item.rarity].color; if (k.item.rarity !== 'common') { c.fillStyle = col; c.globalAlpha = 0.35 + 0.15 * Math.sin(k.t * 5); c.fillRect(k.x - 1, k.y - (k.item.rarity === 'legendary' ? 26 : 14), 2, (k.item.rarity === 'legendary' ? 24 : 12)); c.globalAlpha = 1; }
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(k.x - 4, k.y, 8, 2); drawSpr(c, SPR.icon[k.item.slot], k.x, k.y + bob, false); c.fillStyle = col; c.fillRect(k.x - 4, k.y + 1, 8, 1); }
  }
  // sorted bodies
  const list = []; for (const e of G.enemies) list.push(e); for (const p of G.props) list.push(p); list.push(P); list.sort((a, b) => a.y - b.y);
  for (const b of list) { c.fillStyle = 'rgba(0,0,0,0.35)'; const w = Math.round(b.r * 2 + 2); c.fillRect(Math.round(b.x - w / 2), Math.round(b.y), w, 2); c.fillRect(Math.round(b.x - w / 2 + 1), Math.round(b.y - 1), w - 2, 4); }
  for (const b of list) {
    if (b === P) drawPlayer(c);
    else if (b.d) drawEnemy(c, b);
    else { const s = b.kind === 'crate' ? SPR.crate : SPR.barrel; const v = b.flash > 0 ? 'w' : b.fuse > 0 && (G.time * 16 | 0) % 2 ? 'r' : 'n'; drawSpr(c, s, b.x, b.y + 2, false, v); }
  }
  // projectiles
  for (const p of G.proj) { if (p.k === 'missile') { c.fillStyle = '#8a5ad8'; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); c.fillStyle = '#ffffff'; c.fillRect(p.x - 0.5, p.y - 0.5, 1, 1); } else { c.fillStyle = '#ff5020'; c.fillRect(p.x - 2.5, p.y - 2.5, 5, 5); c.fillStyle = '#ffd040'; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); c.fillStyle = '#fff'; c.fillRect(p.x - 0.5, p.y - 0.5, 1, 1); } }
  for (const b of G.eproj) { c.fillStyle = b.c; c.fillRect(b.x - 1.5, b.y - 1.5, 3, 3); c.fillStyle = '#fff'; c.fillRect(b.x - 0.5, b.y - 0.5, 1, 1); }
  for (const p of G.parts) { c.globalAlpha = Math.min(1, p.life / p.max * 1.5); c.fillStyle = p.c; c.fillRect(p.x | 0, p.y | 0, p.s, p.s); } c.globalAlpha = 1;
  for (const f of G.fx) drawFx(c, f);
  drawAim(c);
  c.restore();
  // lighting
  const dc = darkCtx; dc.globalCompositeOperation = 'source-over'; dc.clearRect(0, 0, vw, vh); dc.fillStyle = M.style === 'cave' ? 'rgba(6,4,2,0.72)' : 'rgba(5,3,12,0.7)'; dc.fillRect(0, 0, vw, vh);
  dc.globalCompositeOperation = 'destination-out';
  const light = (x, y, r) => dc.drawImage(SPR.light, x - cx - r, y - cy - r, r * 2, r * 2);
  light(P.x, P.y - 4, 118 + Math.sin(G.time * 7) * 2);
  for (const p of G.proj) light(p.x, p.y, p.k === 'fireball' ? 30 : 16);
  for (const f of G.fx) if (f.k === 'boom') light(f.x, f.y, f.r * 3 * (1 - f.t / f.max)); else if (f.k === 'bolt') light(f.pts[0][0], f.pts[0][1], 40);
  for (const e of G.enemies) if (e.burn > 0) light(e.x, e.y - 3, 18);
  for (const k of G.pickups) if (k.kind === 'item' && k.item.rarity === 'legendary') light(k.x, k.y - 6, 26);
  light(M.stairs.x * TILE + 4, M.stairs.y * TILE + 4, 22);
  c.drawImage(darkCanvas, 0, 0);
  // fog of war (soft edges)
  c.imageSmoothingEnabled = true; c.drawImage(fogCanvas, 0, 0, M.W, M.H, -cx - TILE / 2, -cy - TILE / 2, M.W * TILE + TILE, M.H * TILE + TILE); c.imageSmoothingEnabled = false;
  if (G.hitFlash > 0) { c.fillStyle = `rgba(255,255,255,${G.hitFlash * 0.6})`; c.fillRect(0, 0, vw, vh); }
  if (G.fade) { c.fillStyle = `rgba(0,0,0,${Math.abs(G.fade)})`; c.fillRect(0, 0, vw, vh); }
}
function drawPlayer(c) {
  if (G.state === 'dead') return;
  if (P.inv > 0 && P.inv < 0.38 && (G.time * 30 | 0) % 2 && G.hurt > 0) return;
  const f = P.moving ? (P.anim | 0) % 2 : 0; const s = SPR.wiz[f]; drawSpr(c, s, P.x, P.y + 2 - (P.moving && f ? 1 : 0), P.face === 1);
  // staff orb glow
  const ox = P.face === 1 ? P.x - 4 : P.x + 4, oy = P.y + 2 - 12; c.fillStyle = P.castAnim > 0 ? '#ffffff' : (G.time * 3 | 0) % 2 ? '#9ff0ff' : '#6ad0f0'; c.fillRect(Math.round(ox) - (P.face === 1 ? 0 : 0), Math.round(oy), 1, 1);
  if (P.castAnim > 0) { c.fillStyle = 'rgba(200,240,255,0.6)'; c.fillRect(Math.round(ox) - 1, Math.round(oy) - 1, 3, 3); }
}
function drawEnemy(c, e) {
  const fr = SPR[e.type]; const s = fr[(e.anim | 0) % 2];
  let v = 'n'; if (e.flash > 0) v = 'w'; else if (e.freeze > 0) v = 'b'; else if ((e.fuse > 0 || e.st === 'wind' || e.st === 'aim') && (G.time * 14 | 0) % 2) v = 'r';
  drawSpr(c, s, e.x, e.y + 2, e.face === 1, v);
  if (e.chill > 0 && e.freeze <= 0 && Math.random() < 0.15) G.parts.push({ x: e.x + rnd.f(-e.r, e.r), y: e.y - rnd.f(0, e.r * 2), vx: 0, vy: 6, life: 0.3, max: 0.3, c: '#bff4ff', s: 1 });
  if (e.freeze > 0) { c.fillStyle = 'rgba(190,240,255,0.5)'; c.fillRect(Math.round(e.x - s.w / 2) - 1, Math.round(e.y + 2 - s.h) - 1, s.w + 2, 1); }
  if (e.hp < e.maxHp && e.type !== 'boss') { const w = Math.max(8, Math.round(e.r * 2.5)), x = Math.round(e.x - w / 2), y = Math.round(e.y + 2 - s.h - 3); c.fillStyle = '#200'; c.fillRect(x, y, w, 1); c.fillStyle = '#e03030'; c.fillRect(x, y, Math.max(0, Math.round(w * e.hp / e.maxHp)), 1); }
}
function drawFx(c, f) {
  const t = f.t / f.max;
  if (f.k === 'ring' || f.k === 'boom') {
    const r = f.k === 'boom' ? f.r * (0.3 + 0.7 * Math.sqrt(t)) : f.r0 + (f.r1 - f.r0) * t;
    if (f.k === 'boom' && t < 0.3) { c.fillStyle = `rgba(255,230,150,${0.5 * (1 - t / 0.3)})`; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.fill(); }
    if (f.fill) { c.fillStyle = f.fill; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.fill(); }
    c.strokeStyle = f.c || '#ffb040'; c.globalAlpha = 1 - t; c.lineWidth = f.k === 'boom' ? 2 : 1; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.stroke(); c.globalAlpha = 1; c.lineWidth = 1;
  } else if (f.k === 'bolt') {
    c.globalAlpha = 1 - t * 0.6; c.strokeStyle = '#fff27a'; c.lineWidth = 2; c.beginPath(); f.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1;
  }
}
function drawAim(c) {
  const a = Input.aimPreview(); if (!a || G.state !== 'play') return;
  const S = SPELLS[a.id]; const col = a.cancel ? '#777' : S.color; const x0 = P.x, y0 = P.y - 4;
  c.fillStyle = col;
  if (a.id === 'nova') { c.strokeStyle = col; c.globalAlpha = 0.7; c.beginPath(); c.arc(P.x, P.y, S.range + rank('nova') * 2, 0, 6.283); c.stroke(); c.globalAlpha = 1; return; }
  const max = a.id === 'blink' ? S.range * (1 + 0.2 * (rank('blink') - 1)) : S.range;
  const L = rayLen(P.x, P.y, a.dx, a.dy, max, a.id === 'blink' ? P.r : 1);
  const phase = (G.time * 40) % 4;
  c.strokeStyle = col; c.globalAlpha = 0.22; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + a.dx * L, y0 + a.dy * L); c.stroke();
  for (let d = 5 + phase; d < L; d += 4) { c.globalAlpha = 1 - 0.55 * d / L; c.fillRect(Math.round(x0 + a.dx * d) - 1, Math.round(y0 + a.dy * d) - 1, 2, 2); }
  c.globalAlpha = 1;
  const ex = x0 + a.dx * L, ey = y0 + a.dy * L;
  if (a.id === 'fireball') { c.strokeStyle = col; c.globalAlpha = 0.6; c.beginPath(); c.arc(ex, ey + 3, 20 + rank('fireball') * 1.5, 0, 6.283); c.stroke(); c.globalAlpha = 1; }
  if (a.id === 'blink') { c.strokeStyle = col; c.beginPath(); c.arc(ex, ey + 4, 4, 0, 6.283); c.stroke(); }
  if (a.id === 'chain' || a.id === 'missile') { const e = nearestEnemy(P.x, P.y, S.range, e => { const [nx, ny] = norm(e.x - P.x, e.y - P.y); return nx * a.dx + ny * a.dy > 0.9; }); if (e) { c.strokeStyle = col; const s = 6; c.strokeRect(Math.round(e.x - s / 2) - 0.5 + 0.5, Math.round(e.y - 8), s, 1); c.fillRect(Math.round(e.x - 4), Math.round(e.y - 10), 1, 3); c.fillRect(Math.round(e.x + 3), Math.round(e.y - 10), 1, 3); } }
}

// ---------- HUD canvas (full resolution, crisp) ----------
function drawHUD() {
  const h = hctx, W = VIEW.W, H = VIEW.H; h.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0); h.clearRect(0, 0, W, H);
  if (!P || G.state === 'title') return;
  const sc = VIEW.scale;
  // damage numbers
  h.textAlign = 'center'; h.lineJoin = 'round';
  for (const t of G.texts) { const k = t.t / 0.9; const x = (t.x - VIEW.cx) * sc, y = (t.y - VIEW.cy - t.t * 16) * sc; const fs = (t.big ? 17 : 12) * Input.ui; h.font = `bold ${fs}px ui-monospace,Menlo,monospace`; h.globalAlpha = 1 - k * k; h.lineWidth = 3; h.strokeStyle = '#000'; h.strokeText(t.s, x, y); h.fillStyle = t.c; h.fillText(t.s, x, y); }
  h.globalAlpha = 1;
  // boss bar
  const boss = G.enemies.find(e => e.type === 'boss' && e.awake && !e.dead);
  if (boss) { const bw = Math.min(360, W * 0.42), bx = (W - bw) / 2, by = 54 * Input.ui + VIEW.safe.t; h.fillStyle = 'rgba(0,0,0,0.6)'; h.fillRect(bx - 2, by - 2, bw + 4, 12); h.fillStyle = '#5a0a14'; h.fillRect(bx, by, bw, 8); h.fillStyle = boss.phase === 2 ? '#ff3040' : '#d02040'; h.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 8); h.font = `bold ${11 * Input.ui}px ui-monospace,Menlo,monospace`; h.fillStyle = '#ffd84a'; h.fillText('BONE WARDEN' + (boss.phase === 2 ? ' — ENRAGED' : ''), W / 2, by - 5); }
  // hurt vignette
  if (G.hurt > 0 || P.hp < ST.maxHp * 0.25) { const a = Math.max(G.hurt * 1.6, P.hp < ST.maxHp * 0.25 ? 0.25 + 0.1 * Math.sin(G.time * 6) : 0); const g = h.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${Math.min(0.6, a)})`); h.fillStyle = g; h.fillRect(0, 0, W, H); }
  if (G.state !== 'play') return;
  Input.drawControls(h);
}
