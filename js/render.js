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
  drawTileFx(c, cx, cy, vw, vh);
  // sealed stairs
  const sx = M.stairs.x * TILE, sy = M.stairs.y * TILE;
  if (G.bossAlive) { c.fillStyle = (G.time * 4 | 0) % 2 ? '#d02040' : '#801020'; c.fillRect(sx, sy + 3, 8, 1); c.fillRect(sx + 3, sy, 1, 8); c.fillRect(sx, sy, 1, 8); c.fillRect(sx + 7, sy, 1, 8); }
  else if ((G.time * 2 | 0) % 2) { c.fillStyle = 'rgba(160,220,255,0.35)'; c.fillRect(sx + 1, sy - 2, 6, 1); }
  for (const h of G.hazards) drawHazard(c, h);
  // pickups
  for (const k of G.pickups) {
    const bob = Math.round(Math.sin(k.t * 4 + k.x) * 1.2);
    if (k.kind === 'orb') { c.fillStyle = '#801818'; c.fillRect(k.x - 2, k.y - 4 + bob, 4, 4); c.fillStyle = '#ff4848'; c.fillRect(k.x - 1, k.y - 4 + bob, 2, 3); c.fillStyle = '#ffd0d0'; c.fillRect(k.x - 1, k.y - 4 + bob, 1, 1); }
    else if (k.kind === 'gold') { c.fillStyle = '#a07818'; c.fillRect(k.x - 1, k.y - 2, 3, 2); c.fillStyle = '#ffd84a'; c.fillRect(k.x - 1, k.y - 3, 2, 1); }
    else if (k.kind === 'potion') { const col = k.pot === 'hp' ? ['#a01818', '#ff4848'] : ['#1838a0', '#4878ff']; c.fillStyle = '#ddd'; c.fillRect(k.x - 1, k.y - 7 + bob, 2, 1); c.fillStyle = col[0]; c.fillRect(k.x - 2, k.y - 6 + bob, 4, 5); c.fillStyle = col[1]; c.fillRect(k.x - 1, k.y - 5 + bob, 2, 3); c.fillStyle = '#fff'; c.fillRect(k.x - 1, k.y - 5 + bob, 1, 1); }
    else { const col = RARITY[k.item.rarity].color; if (k.item.rarity !== 'common') { c.fillStyle = col; c.globalAlpha = 0.35 + 0.15 * Math.sin(k.t * 5); c.fillRect(k.x - 1, k.y - (k.item.rarity === 'legendary' ? 26 : 14), 2, (k.item.rarity === 'legendary' ? 24 : 12)); c.globalAlpha = 1; }
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(k.x - 4, k.y, 8, 2); drawSpr(c, SPR.icon[k.item.slot], k.x, k.y + bob, false); c.fillStyle = col; c.fillRect(k.x - 4, k.y + 1, 8, 1); }
  }
  // sorted bodies (merchant included)
  const list = []; for (const e of G.enemies) list.push(e); for (const p of G.props) list.push(p); list.push(P); if (G.merchant) list.push(G.merchant); list.sort((a, b) => a.y - b.y);
  for (const b of list) { if (b === G.merchant || (b.kind === 'rubble')) continue; c.fillStyle = 'rgba(0,0,0,0.35)'; const w = Math.round(b.r * 2 + 2); c.fillRect(Math.round(b.x - w / 2), Math.round(b.y), w, 2); c.fillRect(Math.round(b.x - w / 2 + 1), Math.round(b.y - 1), w - 2, 4); }
  for (const b of list) {
    if (b === P) drawPlayer(c);
    else if (b === G.merchant) drawMerchant(c, b);
    else if (b.d) drawEnemy(c, b);
    else drawProp(c, b);
  }
  // projectiles
  for (const p of G.proj) { if (p.k === 'missile') { c.fillStyle = '#8a5ad8'; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); c.fillStyle = '#ffffff'; c.fillRect(p.x - 0.5, p.y - 0.5, 1, 1); } else { c.fillStyle = '#ff5020'; c.fillRect(p.x - 2.5, p.y - 2.5, 5, 5); c.fillStyle = '#ffd040'; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); c.fillStyle = '#fff'; c.fillRect(p.x - 0.5, p.y - 0.5, 1, 1); } }
  for (const b of G.eproj) { if (b.rock) { c.fillStyle = '#4a4a58'; c.fillRect(b.x - 3, b.y - 3, 6, 6); c.fillStyle = '#8a8a98'; c.fillRect(b.x - 2, b.y - 3, 4, 3); continue; } c.fillStyle = b.c; c.fillRect(b.x - 1.5, b.y - 1.5, 3, 3); c.fillStyle = '#fff'; c.fillRect(b.x - 0.5, b.y - 0.5, 1, 1); }
  if (G.channel && G.channel.x1 !== undefined) drawBeam(c, G.channel);
  for (const p of G.parts) { c.globalAlpha = Math.min(1, p.life / p.max * 1.5); c.fillStyle = p.c; c.fillRect(p.x | 0, p.y | 0, p.s, p.s); } c.globalAlpha = 1;
  for (const f of G.fx) drawFx(c, f);
  if (Settings.aimLines) drawAim(c);
  c.restore();
  // lighting
  const dc = darkCtx; dc.globalCompositeOperation = 'source-over'; dc.clearRect(0, 0, vw, vh); dc.fillStyle = M.style === 'cave' ? 'rgba(6,4,2,0.72)' : 'rgba(5,3,12,0.7)'; dc.fillRect(0, 0, vw, vh);
  dc.globalCompositeOperation = 'destination-out';
  const light = (x, y, r) => dc.drawImage(SPR.light, x - cx - r, y - cy - r, r * 2, r * 2);
  const inView = (x, y) => x > cx - 30 && x < cx + vw + 30 && y > cy - 30 && y < cy + vh + 30;
  light(P.x, P.y - 4, 118 + Math.sin(G.time * 7) * 2);
  for (const p of G.proj) light(p.x, p.y, p.k === 'fireball' ? 30 : 16);
  for (const f of G.fx) if (f.k === 'boom') light(f.x, f.y, f.r * 3 * (1 - f.t / f.max)); else if (f.k === 'bolt' && !f.thin) light(f.pts[0][0], f.pts[0][1], 40);
  for (const e of G.enemies) if (e.burn > 0 || e.type === 'wyrm') light(e.x, e.y - 3, e.type === 'wyrm' ? 40 : 18);
  for (const k of G.pickups) if (k.kind === 'item' && k.item.rarity === 'legendary') light(k.x, k.y - 6, 26);
  let nl = 0; for (const i of G.lavaTiles) { if (nl > 10) break; const x = (i % M.W) * TILE + 4, y = ((i / M.W) | 0) * TILE + 4; if (inView(x, y) && (i % 3 === 0)) { light(x, y, 22); nl++; } }
  nl = 0; for (const [i] of G.burning) { if (nl > 8) break; const x = (i % M.W) * TILE + 4, y = ((i / M.W) | 0) * TILE + 4; if (inView(x, y)) { light(x, y, 24); nl++; } }
  if (G.channel && G.channel.x1 !== undefined) light(G.channel.x1, G.channel.y1, 26);
  if (G.merchant) light(G.merchant.x, G.merchant.y - 6, 34);
  light(M.stairs.x * TILE + 4, M.stairs.y * TILE + 4, 22);
  c.drawImage(darkCanvas, 0, 0);
  // fog of war (soft edges)
  c.imageSmoothingEnabled = true; c.drawImage(fogCanvas, 0, 0, M.W, M.H, -cx - TILE / 2, -cy - TILE / 2, M.W * TILE + TILE, M.H * TILE + TILE); c.imageSmoothingEnabled = false;
  if (G.hitFlash > 0) { c.fillStyle = `rgba(255,255,255,${G.hitFlash * 0.6})`; c.fillRect(0, 0, vw, vh); }
  if (G.fade) { c.fillStyle = `rgba(0,0,0,${Math.abs(G.fade)})`; c.fillRect(0, 0, vw, vh); }
}
// animated tile effects (only tiles in view): water shimmer, lava glow, fire, ice-wall shine
function drawTileFx(c, cx, cy, vw, vh) {
  const x0 = Math.max(0, Math.floor(cx / TILE)), y0 = Math.max(0, Math.floor(cy / TILE)), x1 = Math.min(M.W - 1, Math.ceil((cx + vw) / TILE)), y1 = Math.min(M.H - 1, Math.ceil((cy + vh) / TILE)); const t = G.time;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * M.W + x, v = M.t[i], px = x * TILE, py = y * TILE;
    if (v === T.WATER) { const ph = (t * 1.5 + x * 0.7 + y * 1.3) % 4; c.fillStyle = 'rgba(140,200,255,0.28)'; c.fillRect(px + ((ph * 2) | 0), py + 2 + (y % 2) * 3, 2, 1); }
    else if (v === T.LAVA) { const a = 0.35 + 0.25 * Math.sin(t * 4 + x + y * 2); c.fillStyle = `rgba(255,140,40,${a})`; c.fillRect(px, py, 8, 8); if (Math.random() < 0.015) G.parts.push({ x: px + Math.random() * 8, y: py + Math.random() * 8, vx: 0, vy: -18, life: 0.5, max: 0.5, c: '#ffb040', s: 1 }); const left = M.lavaT[i]; if (left < 2 && (t * 6 | 0) % 2) { c.fillStyle = 'rgba(40,20,20,0.5)'; c.fillRect(px, py, 8, 8); } }
    else if (v === T.ICEWALL) { const ph = (t * 20 + x * 5) % 24; if (ph < 8) { c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(px + ph, py + 1, 1, 6); } if (M.iceT[i] < 2 && (t * 5 | 0) % 2) { c.fillStyle = 'rgba(0,40,80,0.3)'; c.fillRect(px, py, 8, 8); } }
    if (G.burning.has(i)) { for (let k = 0; k < 3; k++) { const fx = px + ((x * 3 + k * 3 + (t * 12 | 0)) % 7), fh = 2 + ((k + (t * 10 | 0) + x) % 4); c.fillStyle = k === 1 ? '#ffd040' : '#ff6a20'; c.fillRect(fx, py + 7 - fh, 1, fh); } if (Math.random() < 0.08) G.parts.push({ x: px + Math.random() * 8, y: py + 2, vx: rnd.f(-5, 5), vy: -28, life: 0.5, max: 0.5, c: Math.random() < 0.5 ? '#777' : '#ff8a30', s: 1 }); }
  }
}
function drawHazard(c, h) {
  const k = clamp(h.t / h.max, 0, 1), blink = (G.time * (6 + k * 14) | 0) % 2;
  if (h.k === 'erupt') { c.fillStyle = `rgba(255,${80 - k * 60 | 0},20,${0.12 + 0.3 * k})`; c.beginPath(); c.arc(h.x, h.y, h.r * k, 0, 6.283); c.fill(); c.strokeStyle = blink ? '#ff6020' : '#ffd040'; c.globalAlpha = 0.8; c.beginPath(); c.arc(h.x, h.y, h.r, 0, 6.283); c.stroke(); c.globalAlpha = 1;
    c.fillStyle = '#ff9030'; for (let j = 0; j < 4; j++) { const a = j * 1.57 + h.x; c.fillRect(h.x + Math.cos(a) * h.r * k * 0.7, h.y + Math.sin(a) * h.r * k * 0.7, 1, 1); } }
  else if (h.k === 'rock') { c.fillStyle = `rgba(0,0,0,${0.2 + 0.4 * k})`; c.beginPath(); c.ellipse(h.x, h.y, h.r * (0.4 + 0.6 * k), h.r * (0.25 + 0.4 * k), 0, 0, 6.283); c.fill(); c.strokeStyle = blink ? '#ff4040' : '#c8b090'; c.globalAlpha = 0.7; c.beginPath(); c.arc(h.x, h.y, h.r, 0, 6.283); c.stroke(); c.globalAlpha = 1;
    if (k > 0.55) { const fy = h.y - (1 - k) * 160; c.fillStyle = '#5a4f6a'; c.fillRect(h.x - 4, fy - 4, 8, 7); c.fillStyle = '#8a7aa0'; c.fillRect(h.x - 3, fy - 4, 5, 2); } }
  else if (h.k === 'blizzard') { const a = Math.min(1, h.t * 2, (h.max - h.t) * 2); c.fillStyle = `rgba(170,225,255,${0.16 * a})`; c.beginPath(); c.arc(h.x, h.y, h.r, 0, 6.283); c.fill(); c.strokeStyle = `rgba(220,245,255,${0.5 * a})`; c.beginPath(); c.arc(h.x, h.y, h.r, 0, 6.283); c.stroke(); }
}
function drawBeam(c, ch) {
  const { x0, y0, x1, y1 } = ch, len = Math.hypot(x1 - x0, y1 - y0), [nx, ny] = norm(x1 - x0, y1 - y0), w = 1 + Math.sin(G.time * 40) * 0.5;
  c.strokeStyle = 'rgba(90,176,216,0.55)'; c.lineWidth = 3 + w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = '#bff4ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, y0); for (let d = 4; d < len; d += 4) c.lineTo(x0 + nx * d - ny * rnd.f(-0.6, 0.6), y0 + ny * d + nx * rnd.f(-0.6, 0.6)); c.lineTo(x1, y1); c.stroke(); c.lineWidth = 1;
  c.fillStyle = '#ffffff'; for (let d = (G.time * 90) % 7; d < len; d += 7) c.fillRect(Math.round(x0 + nx * d), Math.round(y0 + ny * d), 1, 1);
  c.fillStyle = 'rgba(220,250,255,0.85)'; const r = 2 + (G.time * 20 | 0) % 2; c.fillRect(x1 - r, y1 - r, r * 2, r * 2); c.fillStyle = '#fff'; c.fillRect(x1 - 1, y1 - 1, 2, 2);
}
function drawProp(c, b) {
  if (b.kind === 'rubble') { const s = b.seed; c.fillStyle = '#3a3248'; c.fillRect(Math.round(b.x - 2), Math.round(b.y - 1), 4, 2); c.fillStyle = s < 0.5 ? '#7a6a8a' : '#5a4e6a'; c.fillRect(Math.round(b.x - 2), Math.round(b.y - 2), 3 + (s > 0.7 ? 1 : 0), 2); c.fillStyle = '#a090b0'; c.fillRect(Math.round(b.x - 1), Math.round(b.y - 2), 1, 1); return; }
  const s = SPR[b.kind] || SPR.crate; const v = b.flash > 0 ? 'w' : b.fuse > 0 && (G.time * 16 | 0) % 2 ? 'r' : 'n'; drawSpr(c, s, b.x, b.y + 2, false, v);
  if (b.kind === 'chest' && (G.time * 2 | 0) % 2) { c.fillStyle = '#ffe070'; c.fillRect(Math.round(b.x) + 2, Math.round(b.y - 6), 1, 1); }
}
function drawMerchant(c, m) {
  const bob = Math.round(Math.sin(G.time * 2) * 0.6); drawSpr(c, SPR.merchant, m.x, m.y + 2 + bob, P.x < m.x);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(Math.round(m.x - 5), Math.round(m.y + 1), 10, 2);
  if (G.nearMerchant || (G.time * 1.5 | 0) % 2) { c.fillStyle = '#ffd84a'; const y = Math.round(m.y - 16 + Math.sin(G.time * 4)); c.fillRect(Math.round(m.x) - 1, y, 3, 1); c.fillRect(Math.round(m.x) - 1, y + 2, 3, 1); c.fillRect(Math.round(m.x) - 1, y + 4, 3, 1); c.fillRect(Math.round(m.x) - 1, y + 1, 1, 1); c.fillRect(Math.round(m.x) + 1, y + 3, 1, 1); c.fillRect(Math.round(m.x), y - 1, 1, 7); }
}
function drawPlayer(c) {
  if (G.state === 'dead') return;
  if (P.inv > 0 && P.inv < 0.38 && (G.time * 30 | 0) % 2 && G.hurt > 0) return;
  const f = P.moving ? (P.anim | 0) % 2 : 0; const s = SPR.wiz[f]; drawSpr(c, s, P.x, P.y + 2 - (P.moving && f ? 1 : 0), P.face === 1, P.slow > 0 ? 'b' : 'n');
  const ox = P.face === 1 ? P.x - 4 : P.x + 4, oy = P.y + 2 - 12; c.fillStyle = P.castAnim > 0 ? '#ffffff' : (G.time * 3 | 0) % 2 ? '#9ff0ff' : '#6ad0f0'; c.fillRect(Math.round(ox), Math.round(oy), 1, 1);
  if (P.castAnim > 0) { c.fillStyle = 'rgba(200,240,255,0.6)'; c.fillRect(Math.round(ox) - 1, Math.round(oy) - 1, 3, 3); }
}
function drawEnemy(c, e) {
  let s = SPR[e.type][(e.anim | 0) % 2]; if (e.type === 'colossus' && !(e.coreOpen > 0)) s = SPR.colossusClosed;
  let v = 'n'; if (e.flash > 0 && !e.pflash) v = 'w'; else if (e.freeze > 0) v = 'b'; else if ((e.fuse > 0 || e.st === 'wind' || e.st === 'aim') && (G.time * 14 | 0) % 2) v = 'r';
  const lift = e.float ? 3 + Math.round(Math.sin(G.time * 2.5) * 1.5) : 0, limp = e.limp && Math.hypot(e.vx, e.vy) > 5 && (e.anim | 0) % 2 ? 1 : 0;
  const bx = Math.round(e.x - s.w / 2), by = Math.round(e.y + 2 - s.h - lift + limp), flip = e.face === 1 ? 1 : 0;
  drawSpr(c, s, e.x, e.y + 2 - lift + limp, flip, v);
  // body-part hit flash: only the struck rows light up white
  if (e.pflash && e.d.parts[e.pflash.part]) { const [a, b] = e.d.parts[e.pflash.part], r0 = Math.floor(a * s.h), r1 = Math.ceil(b * s.h); c.globalAlpha = Math.min(1, e.pflash.t / 0.1); c.drawImage(s.v.w[flip], 0, r0, s.w, r1 - r0, bx, by + r0, s.w, r1 - r0); c.globalAlpha = 1; }
  // visible damage states
  const hp = e.d.parts.head; if (e.cracked && hp) { const y = by + Math.round(hp[1] * s.h * 0.35); c.fillStyle = '#1a0a0a'; c.fillRect(bx + (s.w >> 1) - 1, y, 1, 2); c.fillRect(bx + (s.w >> 1), y + 2, 1, 1); c.fillRect(bx + (s.w >> 1) + 1, y + 1, 1, 1); }
  if (e.armBroken) { c.fillStyle = '#ff9a50'; c.fillRect(bx + (flip ? s.w - 2 : 1), by + Math.round(s.h * 0.5), 1, 1); }
  if (e.cripple > 0 && (G.time * 8 | 0) % 2) { c.fillStyle = '#7fe0ff'; c.fillRect(bx + 1, Math.round(e.y + 1), s.w - 2, 1); }
  if (e.stacks > 0.5 && e.freeze <= 0) { c.fillStyle = 'rgba(160,230,255,0.4)'; const n = Math.ceil(e.stacks); c.fillRect(bx, by + s.h - Math.round(s.h * n / 10), s.w, Math.round(s.h * n / 10)); if (Math.random() < 0.2) G.parts.push({ x: e.x + rnd.f(-e.r, e.r), y: e.y - rnd.f(0, s.h), vx: 0, vy: 6, life: 0.3, max: 0.3, c: '#bff4ff', s: 1 }); }
  if (e.type === 'colossus' && e.coreOpen > 0) { const [a, b] = e.d.parts.core; c.fillStyle = (G.time * 10 | 0) % 2 ? 'rgba(255,60,90,0.5)' : 'rgba(255,200,120,0.4)'; c.fillRect(bx + (s.w >> 1) - 4, by + Math.round(a * s.h), 8, Math.round((b - a) * s.h)); }
  if (e.chill > 0 && e.freeze <= 0 && Math.random() < 0.15) G.parts.push({ x: e.x + rnd.f(-e.r, e.r), y: e.y - rnd.f(0, e.r * 2), vx: 0, vy: 6, life: 0.3, max: 0.3, c: '#bff4ff', s: 1 });
  if (e.freeze > 0) { c.fillStyle = 'rgba(190,240,255,0.55)'; c.fillRect(bx - 1, by - 1, s.w + 2, 1); c.fillRect(bx - 1, by - 1, 1, s.h + 1); c.fillRect(bx + s.w, by - 1, 1, s.h + 1); }
  if (e.hp < e.maxHp && !e.d.boss) { const w = Math.max(8, Math.round(e.r * 2.5)), x = Math.round(e.x - w / 2), y = by - 3; c.fillStyle = '#200'; c.fillRect(x, y, w, 1); c.fillStyle = '#e03030'; c.fillRect(x, y, Math.max(0, Math.round(w * e.hp / e.maxHp)), 1); }
}
function drawFx(c, f) {
  const t = f.t / f.max;
  if (f.k === 'ring' || f.k === 'boom') {
    const r = f.k === 'boom' ? f.r * (0.3 + 0.7 * Math.sqrt(t)) : f.r0 + (f.r1 - f.r0) * t;
    if (f.k === 'boom' && t < 0.3) { c.fillStyle = `rgba(255,230,150,${0.5 * (1 - t / 0.3)})`; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.fill(); }
    if (f.fill) { c.fillStyle = f.fill; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.fill(); }
    c.strokeStyle = f.c || '#ffb040'; c.globalAlpha = 1 - t; c.lineWidth = f.k === 'boom' ? 2 : 1; c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.stroke(); c.globalAlpha = 1; c.lineWidth = 1;
  } else if (f.k === 'shock') {
    c.fillStyle = `rgba(255,250,170,${0.45 * (1 - t) * ((G.time * 30 | 0) % 2 ? 1 : 0.5)})`; for (const i of f.tiles) c.fillRect((i % M.W) * TILE, ((i / M.W) | 0) * TILE, TILE, TILE);
  } else if (f.k === 'bolt') {
    c.globalAlpha = 1 - t * 0.6; c.strokeStyle = '#fff27a'; c.lineWidth = f.thin ? 1 : 2; c.beginPath(); f.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
    if (!f.thin) { c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke(); } c.globalAlpha = 1;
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
const W2S = (x, y) => [(x - VIEW.cx) * VIEW.scale, (y - VIEW.cy) * VIEW.scale];
function drawReticle(h) {
  const e = G.lock; Input.pills = []; if (!e || e.dead) return; const s = (e.type === 'colossus' && !(e.coreOpen > 0)) ? SPR.colossusClosed : sprOf(e), sc = VIEW.scale, lift = e.float ? 3 : 0;
  const [x0, y0] = W2S(e.x - s.w / 2 - 2, e.y + 2 - s.h - lift - 2), [x1, y1] = W2S(e.x + s.w / 2 + 2, e.y + 4);
  const pulse = (G.lockPulse || 0) * 20, L = Math.max(6, Math.min(14, (x1 - x0) * 0.3)), col = G.lockManual ? '#ffd84a' : '#ff6a6a';
  h.save(); h.strokeStyle = '#000'; h.lineWidth = 4; const corners = () => { h.beginPath(); for (const [cx, cy, dx, dy] of [[x0 - pulse, y0 - pulse, 1, 1], [x1 + pulse, y0 - pulse, -1, 1], [x0 - pulse, y1 + pulse, 1, -1], [x1 + pulse, y1 + pulse, -1, -1]]) { h.moveTo(cx + dx * L, cy); h.lineTo(cx, cy); h.lineTo(cx, cy + dy * L); } h.stroke(); };
  corners(); h.strokeStyle = col; h.lineWidth = 2; corners();
  // chosen part marker: arrow + bar on the sprite rows
  const part = G.lockPart, pr = e.d.parts[part]; if (pr) { const py = (e.y + 2 - lift - s.h * (1 - (pr[0] + pr[1]) / 2) - VIEW.cy) * sc, pc = PARTS[part].color; const ax = x1 + 4 + pulse;
    h.fillStyle = '#000'; h.beginPath(); h.moveTo(ax - 1, py); h.lineTo(ax + 9, py - 6); h.lineTo(ax + 9, py + 6); h.fill(); h.fillStyle = pc; h.beginPath(); h.moveTo(ax + 1, py); h.lineTo(ax + 8, py - 4); h.lineTo(ax + 8, py + 4); h.fill();
    const ya = (e.y + 2 - lift - s.h * (1 - pr[0]) - VIEW.cy) * sc, yb = (e.y + 2 - lift - s.h * (1 - pr[1]) - VIEW.cy) * sc; h.globalAlpha = 0.75 + 0.25 * Math.sin(G.time * 8); h.fillStyle = pc; for (const xx of [x0 - 1 - pulse, x1 - 2 + pulse]) h.fillRect(xx, ya + 1, 3, Math.max(3, yb - ya - 2)); h.globalAlpha = 1; }
  // part selector pills (tap to choose); placed beside the target, flipped left if they would sit under the spell buttons
  const ps = partsOf(e).sort((a, b) => e.d.parts[a][0] - e.d.parts[b][0]), u = Input.ui, pw = 46 * u, ph = 22 * u, gap = 4 * u;
  const total = ps.length * (ph + gap) - gap; const py0 = clamp((y0 + y1) / 2 - total / 2, VIEW.safe.t + 70 * u, VIEW.H - total - 8); let py = py0;
  // pick the side that does not cover the wizard, the spell / potion buttons or the screen edge
  const [wx, wy] = W2S(P.x, P.y - 6), right = x1 + 16 + pulse, left = x0 - 16 - pw - pulse;
  const bad = x => { if (x < 8 + VIEW.safe.l || x + pw > VIEW.W - 8 - VIEW.safe.r) return 9; let n = 0; if (wx > x - 14 && wx < x + pw + 14 && wy > py0 - 18 && wy < py0 + total + 18) n += 2; for (const b of [...Input.buttons, ...Input.pots]) { const cx = clamp(b.x, x, x + pw), cy = clamp(b.y, py0, py0 + total); if (Math.hypot(b.x - cx, b.y - cy) < b.r * 1.15) n += 1; } return n; };
  const bR = bad(right), bL = bad(left); let px = bL < bR ? left : right; if (bad(px) >= 9) px = clamp(px, 8, VIEW.W - pw - 8);
  h.font = `bold ${11 * u}px ui-monospace,Menlo,monospace`; h.textAlign = 'center'; h.textBaseline = 'middle';
  for (const p of ps) { const sel = p === part, pc = PARTS[p].color; h.fillStyle = sel ? 'rgba(0,0,0,0.8)' : 'rgba(0,0,0,0.45)'; h.strokeStyle = sel ? pc : 'rgba(255,255,255,0.25)'; h.lineWidth = sel ? 2 : 1; const r = ph / 2;
    h.beginPath(); h.roundRect(px, py, pw, ph, r); h.fill(); h.stroke(); h.fillStyle = sel ? pc : 'rgba(255,255,255,0.6)'; h.fillText(PARTS[p].name, px + pw / 2, py + ph / 2 + 1);
    Input.pills.push({ part: p, x: px - 6, y: py - gap / 2, w: pw + 12, h: ph + gap }); py += ph + gap; }
  if (G.partPulse > 0) G.partPulse -= 1 / 60;
  h.textBaseline = 'alphabetic'; h.restore();
}
function drawHUD() {
  const h = hctx, W = VIEW.W, H = VIEW.H; h.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0); h.clearRect(0, 0, W, H);
  if (!P || G.state === 'title') return;
  const sc = VIEW.scale;
  if (G.state === 'play') drawReticle(h);
  // damage numbers
  h.textAlign = 'center'; h.lineJoin = 'round';
  for (const t of G.texts) { const k = t.t / 0.9; const x = (t.x - VIEW.cx) * sc, y = (t.y - VIEW.cy - t.t * 16) * sc; const fs = (t.big ? 17 : t.small ? 10 : 12) * Input.ui; h.font = `bold ${fs}px ui-monospace,Menlo,monospace`; h.globalAlpha = 1 - k * k; h.lineWidth = 3; h.strokeStyle = '#000'; h.strokeText(t.s, x, y); h.fillStyle = t.c; h.fillText(t.s, x, y); }
  h.globalAlpha = 1;
  // boss bar
  const boss = G.enemies.find(e => e.d.boss && e.awake && !e.dead);
  if (boss) { const bw = Math.min(360, W * 0.42), bx = (W - bw) / 2, by = 54 * Input.ui + VIEW.safe.t; h.fillStyle = 'rgba(0,0,0,0.6)'; h.fillRect(bx - 2, by - 2, bw + 4, 12); h.fillStyle = '#5a0a14'; h.fillRect(bx, by, bw, 8); h.fillStyle = boss.phase === 2 ? '#ff3040' : '#d02040'; h.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 8); h.font = `bold ${11 * Input.ui}px ui-monospace,Menlo,monospace`; h.fillStyle = '#ffd84a'; h.fillText(boss.d.name.toUpperCase() + (boss.phase === 2 ? ' — ENRAGED' : '') + (boss.type === 'colossus' && boss.coreOpen > 0 ? ' — CORE OPEN!' : ''), W / 2, by - 5); }
  // hurt vignette
  if (G.hurt > 0 || P.hp < ST.maxHp * 0.25) { const a = Math.max(G.hurt * 1.6, P.hp < ST.maxHp * 0.25 ? 0.25 + 0.1 * Math.sin(G.time * 6) : 0); const g = h.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${Math.min(0.6, a)})`); h.fillStyle = g; h.fillRect(0, 0, W, H); }
  if (G.state !== 'play') return;
  Input.drawControls(h);
}
