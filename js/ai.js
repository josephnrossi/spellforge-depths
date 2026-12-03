'use strict';
// Enemy AI (incl. 4 bosses), body-part status effects, projectiles, boss hazards.
function updateEnemy(e, dt) {
  e.flash -= dt; e.touch -= dt; e.anim += dt * (e.chill > 0 || e.stacks > 3 ? 3 : 6);
  e.cd -= dt * (e.weak > 0 ? 0.55 : 1) * (e.armBroken ? 0.85 : 1);
  e.daze -= dt; e.cripple -= dt; e.weak -= dt; e.coreOpen -= dt; if (e.pflash) { e.pflash.t -= dt; if (e.pflash.t <= 0) e.pflash = null; }
  e.stackT += dt; if (e.stackT > 0.5 && e.stacks > 0) e.stacks = Math.max(0, e.stacks - 6 * dt);
  if (e.burn > 0) { e.burn -= dt; e.hp -= e.burnDps * dt; e.burnTick = (e.burnTick || 0) + dt; if (e.burnTick > 0.5) { e.burnTick = 0; text(e.x, e.y - sprH(e), '' + Math.max(1, Math.round(e.burnDps * 0.5)), '#ff8a30'); } if (Math.random() < 0.5) G.parts.push({ x: e.x + rnd.f(-e.r, e.r), y: e.y - rnd.f(2, sprH(e)), vx: 0, vy: -25, life: 0.35, max: 0.35, c: rnd.pick(['#ff8a30', '#ffd040', '#ff4020']), s: 1 }); if (e.hp <= 0) { killEnemy(e); return; } }
  if (e.daze > 0 && Math.random() < 0.15) G.parts.push({ x: e.x + Math.cos(G.time * 8) * 4, y: e.y - sprH(e) - 2 + Math.sin(G.time * 8) * 1.5, vx: 0, vy: 0, life: 0.15, max: 0.15, c: '#ffd84a', s: 1 });
  e.chill -= dt; e.freeze -= dt;
  const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d;
  if (!e.awake && d < (e.d.boss ? 85 : 105) && los(e.x, e.y - 3, P.x, P.y - 3)) e.awake = true;
  if (e.awake && e.d.boss && !e.roared) { e.roared = true; UI.banner(e.d.name, e.d.hint); shake(4); Sound.play('roar', e.type); }
  const under = tileUnder(e);
  const slow = Math.max(e.chill > 0 ? 0.5 : 0, Math.min(0.75, e.stacks * (0.05 + 0.015 * sk('frostbite'))));
  let wx = 0, wy = 0, spd = e.speed * (1 - slow) * (e.cripple > 0 ? 0.5 : 1) * (e.limp ? 0.8 : 1) * (e.phase === 2 ? 1.25 : 1) * (under === T.WEB && !e.float ? 0.55 : 1);
  const frozen = e.freeze > 0;
  if (e.awake && !frozen && G.state === 'play') {
    const see = d < 150 && los(e.x, e.y - 3, P.x, P.y - 3); let mx = nx, my = ny;
    if (!see) { const f = flowDir(e); if (f) { mx = f[0]; my = f[1]; } }
    if (e.ai === 'rush') {
      if (e.st === 'lunge') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.1; } }
      else { wx = mx; wy = my; if (see && d < 26 && e.cd <= 0) { e.st = 'lunge'; e.t = 0.3; const l = 170 * (e.cripple > 0 ? 0.5 : 1); e.vx += nx * l; e.vy += ny * l; } }
    } else if (e.ai === 'ranged') {
      if (e.st === 'aim') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = rnd.f(1.6, 2.2) / (G.floor > 4 ? 1.2 : 1); const lx = P.x + P.vx * 0.25, ly = P.y + P.vy * 0.25; let [bx, by] = norm(lx - e.x, ly - e.y); if (e.daze > 0 || e.cracked) { const a = Math.atan2(by, bx) + rnd.f(-0.6, 0.6) * (e.daze > 0 ? 1 : 0.5); bx = Math.cos(a); by = Math.sin(a); } G.eproj.push({ x: e.x + bx * 4, y: e.y - 4 + by * 4, vx: bx * 95, vy: by * 95, r: 1.5, dmg: e.dmg, life: 2.5, c: '#ff60ff', src: e }); } }
      else if (see && d < 110) { if (d < 50) { wx = -nx; wy = -ny; } else if (d > 85) { wx = nx; wy = ny; } else { const s = e.anim % 6 < 3 ? 1 : -1; wx = -ny * s * 0.6; wy = nx * s * 0.6; } if (e.cd <= 0) { e.st = 'aim'; e.t = 0.4; } }
      else { wx = mx; wy = my; }
    } else if (e.ai === 'exploder') {
      if (e.fuse > 0) { e.fuse -= dt; spd *= 0.4; wx = nx; wy = ny; if (e.fuse <= 0) { e.hp = 0; killEnemy(e); return; } }
      else { wx = mx; wy = my; if (d < 15) e.fuse = 0.65; }
    } else if (e.ai === 'tank') {
      if (e.st === 'wind') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.8; slam(e, 26, e.dmg, 240); } }
      else { wx = mx; wy = my; if (see && d < 20 && e.cd <= 0) { e.st = 'wind'; e.t = 0.55; } }
    } else { const f = BOSS_AI[e.ai]; if (f) { if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; text(e.x, e.y - sprH(e) - 6, 'ENRAGED', '#ff4040', true); shake(4); Sound.play('roar', e.type); } e.wx = mx; e.wy = my; f(e, dt, see, d, nx, ny); wx = e.wx || 0; wy = e.wy || 0; } }
    if (!e.d.boss && e.ai !== 'ranged' && e.ai !== 'exploder' && e.touch <= 0 && d < e.r + P.r + 1.5) { hurtPlayer(e.dmg, e.x, e.y, e.ai === 'tank' ? 160 : 90, false, e); e.touch = 0.8 / (e.weak > 0 ? 0.55 : 1); }
    if (e.d.boss && e.st !== 'stun' && e.touch <= 0 && d < e.r + P.r + 1.5) { hurtPlayer(e.dmg, e.x, e.y, 200, false, e); e.touch = 0.8; }
  }
  if (Math.abs(wx) > 0.1) e.face = wx < 0 ? 1 : 0; else if (e.awake && Math.abs(nx) > 0.2) e.face = nx < 0 ? 1 : 0;
  const tvx = wx * spd, tvy = wy * spd, ddx = tvx - e.vx, ddy = tvy - e.vy, dl = Math.hypot(ddx, ddy);
  const acc = (frozen ? 200 : e.st === 'lunge' || e.st === 'charge' ? 60 : 380) * (under === T.ICE && !e.float ? 0.2 : 1) * dt;
  if (dl <= acc) { e.vx = tvx; e.vy = tvy; } else { e.vx += ddx / dl * acc; e.vy += ddy / dl * acc; }
  const sl = moveBody(e, dt);
  if (sl > 130) { if (e.st === 'charge' && e.hitTile !== undefined) { damageTile(e.hitTile, 80, 'phys'); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = e.hitTile + a + b * M.W; if (j > 0 && j < M.t.length && OPAQUE[M.t[j]]) damageTile(j, 30, 'phys'); } }
    hitEnemy(e, (sl - 130) * 0.08 * (e.d.boss ? 0.4 : 1), 'phys', { canCrit: false, noChain: true }); burst(e.x, e.y - 2, 5, ['#bbb', '#777'], 40, 0.3);
    if (e.st === 'charge') { e.st = 'stun'; e.t = 1.1; shake(4); if (e.type === 'colossus') { e.coreOpen = 2.2; text(e.x, e.y - sprH(e) - 6, 'CORE EXPOSED', '#ff4060', true); } } }
}
function slam(e, rad, dmg, force) {
  G.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 3, r1: rad, t: 0, max: 0.3, c: '#c8b090' }); burst(e.x, e.y, 16, ['#8a7a60', '#5a4a38', '#c8b090'], 90, 0.5); shake(3); Sound.play('explode', rad * 0.6);
  const d = Math.hypot(P.x - e.x, P.y - e.y); if (d < rad + P.r) hurtPlayer(dmg, e.x, e.y, force, false, e);
  for (const p of G.props) { const dd = Math.hypot(p.x - e.x, p.y - e.y); if (dd < rad) { const [nx, ny] = norm(p.x - e.x || 0.01, p.y - e.y); p.vx += nx * force / p.mass; p.vy += ny * force / p.mass; } }
}
function bossWind(e, dt, done) { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; G.stats.bossAtk = (G.stats.bossAtk || 0) + 1; G.stats.lastAtk = e.next; done(e.next); } }
function hazard(k, x, y, r, max, o = {}) { const h = { k, x, y, r, t: 0, max, ...o }; G.hazards.push(h); return h; }
function freeTileNear(x, y, rmin, rmax, tries = 30) { for (let k = 0; k < tries; k++) { const a = Math.random() * 6.283, d = rnd.f(rmin, rmax), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; const v = tileAt(Math.floor(px / TILE), Math.floor(py / TILE)); if (!SOLID_BODY[v] && v !== T.LAVA && los(x, y, px, py)) return [px, py]; } return null; }
const BOSS_AI = {
  boss(e, dt, see, d, nx, ny) { // Bone Warden
    if (e.st === 'charge') { e.t -= dt; e.wx = e.cx; e.wy = e.cy; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.2; } if (Math.random() < 0.6) burst(e.x, e.y, 1, ['#8a7a60'], 20, 0.3); return; }
    if (e.st === 'stun') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; e.cd = 0.6; } return; }
    if (e.st === 'wind') return bossWind(e, dt, atk => { e.cd = e.phase === 2 ? 1.3 : 1.9;
      if (atk === 'ring') { const n = e.phase === 2 ? 22 : 14, off = Math.random(); for (let k = 0; k < n; k++) { const a = (k + off) / n * 6.283; G.eproj.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, r: 2, dmg: e.dmg * 0.8, life: 3, c: '#ff4060', src: e }); } shake(2); }
      else if (atk === 'charge') { const sp = 210 * (e.cripple > 0 ? 0.55 : 1) * (e.limp ? 0.8 : 1); e.st = 'charge'; e.t = 0.7; e.cx = nx; e.cy = ny; e.vx = nx * sp; e.vy = ny * sp; }
      else if (atk === 'summon') { for (let k = 0; k < (e.phase === 2 ? 3 : 2); k++) { const a = Math.random() * 6.28; const x = e.x + Math.cos(a) * 14, y = e.y + Math.sin(a) * 14; if (!solidP(x, y)) { const s = spawnEnemy('ghoul', x, y); s.awake = true; burst(x, y, 10, ['#6a2a8a', '#ff60ff'], 40, 0.5); } } }
      else { for (let k = -1; k <= 1; k++) { const a = Math.atan2(ny, nx) + k * 0.22 + (e.daze > 0 ? rnd.f(-0.4, 0.4) : 0); G.eproj.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, r: 2, dmg: e.dmg, life: 2.5, c: '#ff4060', src: e }); } } });
    if (e.cd <= 0 && see) { e.next = rnd.pick(['ring', 'charge', 'volley', d > 60 ? 'charge' : 'ring', G.enemies.length < 8 ? 'summon' : 'volley']); e.st = 'wind'; e.t = e.next === 'charge' ? 0.6 : 0.45; Sound.play('telegraph'); }
  },
  wyrm(e, dt, see, d, nx, ny) { // Magma Wyrm: fire breath, floor eruptions into lava, tail sweep, lava trail when enraged
    if (e.phase === 2) { e.trailT = (e.trailT || 0) - dt; if (e.trailT <= 0 && Math.hypot(e.vx, e.vy) > 8) { e.trailT = 0.45; const i = Math.floor(e.y / TILE) * M.W + Math.floor(e.x / TILE); if (Math.hypot(P.x - e.x, P.y - e.y) > 14 && (M.t[i] === T.FLOOR || M.t[i] === T.GRASS)) makeLava(i, 5); } }
    if (e.st === 'stun') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; e.cd = 0.6; } return; }
    if (e.st === 'breath') { e.t -= dt; e.wx = e.wy = 0; e.bt = (e.bt || 0) - dt; const a0 = Math.atan2(P.y - e.y, P.x - e.x); e.ba = e.ba === undefined ? a0 : e.ba + clamp(a0 - e.ba, -1.2 * dt, 1.2 * dt);
      if (e.bt <= 0) { e.bt = 0.07; const a = e.ba + rnd.f(-0.32, 0.32) * (e.daze > 0 ? 2 : 1); G.eproj.push({ x: e.x + Math.cos(a) * 10, y: e.y - 10 + Math.sin(a) * 6, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 2, dmg: e.dmg * 0.45, life: 0.9, c: '#ff8a30', fire: true, src: e }); Sound.play('fireball'); }
      if (e.t <= 0) { e.st = 'idle'; e.cd = e.phase === 2 ? 1.2 : 1.8; e.ba = undefined; } return; }
    if (e.st === 'wind') return bossWind(e, dt, atk => { e.cd = e.phase === 2 ? 1.4 : 2.1;
      if (atk === 'breath') { e.st = 'breath'; e.t = 1.1; }
      else if (atk === 'sweep') { slam(e, 30, e.dmg * 0.9, 330); forTilesIn(e.x, e.y, 26, i => { if (M.t[i] === T.PILLAR || M.t[i] === T.WEAK) damageTile(i, 30, 'phys'); }); }
      else if (atk === 'erupt') { /* resolved by hazards */ } });
    if (e.cd <= 0 && see) {
      e.next = d < 26 && Math.random() < 0.5 ? 'sweep' : rnd.pick(['breath', 'erupt', 'erupt', d < 60 ? 'breath' : 'erupt']); e.st = 'wind'; e.t = e.next === 'sweep' ? 0.45 : 0.6; Sound.play('telegraph');
      if (e.next === 'erupt') { const n = e.phase === 2 ? 6 : 4; hazard('erupt', P.x + P.vx * 0.3, P.y + P.vy * 0.3, 12, 1.1, { dmg: e.dmg }); for (let k = 1; k < n; k++) { const p = freeTileNear(P.x, P.y, 16, 55); if (p) hazard('erupt', p[0], p[1], rnd.f(9, 14), 1.1 + k * 0.12, { dmg: e.dmg }); } }
      if (e.next === 'breath') for (let k = 0; k < 10; k++) G.parts.push({ x: e.x + rnd.f(-6, 6), y: e.y - 12, vx: rnd.f(-10, 10), vy: -20, life: 0.5, max: 0.5, c: '#ffd040', s: 1 });
    }
  },
  lich(e, dt, see, d, nx, ny) { // Frost Lich: floats over water, frost volleys, ice-wall cages, blizzards, blinks away, summons
    if (e.st === 'stun') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; e.cd = 0.5; } return; }
    e.blinkCd = (e.blinkCd || 0) - dt;
    if (d < 34 && e.blinkCd <= 0 && e.st !== 'wind') { const p = freeTileNear(e.x, e.y, 50, 85, 40); if (p && Math.hypot(p[0] - P.x, p[1] - P.y) > 45) { burst(e.x, e.y - 8, 16, ['#bff4ff', '#5a7aa0', '#fff'], 60, 0.5); e.x = p[0]; e.y = p[1]; e.vx = e.vy = 0; burst(e.x, e.y - 8, 16, ['#bff4ff', '#fff'], 60, 0.5); Sound.play('blink'); e.blinkCd = e.phase === 2 ? 3 : 5; if (G.lock === e) G.lockLost = 0; return; } }
    if (see) { if (d < 60) { e.wx = -nx; e.wy = -ny; } else if (d > 95) { e.wx = nx; e.wy = ny; } else { const s = Math.sin(G.time * 0.7) > 0 ? 1 : -1; e.wx = -ny * s * 0.7; e.wy = nx * s * 0.7; } }
    if (e.st === 'wind') return bossWind(e, dt, atk => { e.cd = e.phase === 2 ? 1.3 : 2.0;
      if (atk === 'volley') { const n = e.phase === 2 ? 7 : 5, a0 = Math.atan2(ny, nx); for (let k = 0; k < n; k++) { const a = a0 + (k - (n - 1) / 2) * 0.17 + (e.daze > 0 ? rnd.f(-0.5, 0.5) : 0); G.eproj.push({ x: e.x, y: e.y - 12, vx: Math.cos(a) * 100, vy: Math.sin(a) * 100, r: 2, dmg: e.dmg * 0.75, life: 2.6, c: '#9fe8ff', frost: true, src: e }); } Sound.play('nova'); }
      else if (atk === 'walls') { const cx = P.x, cy = P.y, R = 30, gap = Math.random() * 6.283; let made = 0; forTilesIn(cx, cy, R + 4, (i, dd) => { if (dd < R - 5) return; const a = Math.atan2(((i / M.W) | 0) * TILE + 4 - cy, (i % M.W) * TILE + 4 - cx); let da = Math.abs(a - gap); da = Math.min(da, 6.283 - da); if (da < 0.5) return; if (makeIceWall(i, 12)) made++; }); burst(cx, cy, 30, ['#bff4ff', '#ffffff'], 90, 0.6); Sound.play('freeze'); if (made) text(cx, cy - 26, 'ICE CAGE: burn or blast it', '#bff4ff', false, true); }
      else if (atk === 'blizzard') { hazard('blizzard', P.x, P.y, 26, 4.5, { dmg: e.dmg * 0.3 }); }
      else if (atk === 'summon') { for (let k = 0; k < 2; k++) { const p = freeTileNear(e.x, e.y, 10, 24); if (p) { const s = spawnEnemy('skel', p[0], p[1]); s.awake = true; burst(p[0], p[1], 10, ['#bff4ff', '#5a7aa0'], 40, 0.5); } } } });
    if (e.cd <= 0 && see) { e.next = rnd.pick(['volley', 'volley', 'walls', 'blizzard', G.enemies.length < 7 ? 'summon' : 'volley']); e.st = 'wind'; e.t = 0.55; Sound.play('telegraph'); for (let k = 0; k < 8; k++) G.parts.push({ x: e.x + rnd.f(-6, 6), y: e.y - 14 + rnd.f(-4, 4), vx: 0, vy: -10, life: 0.5, max: 0.5, c: '#bff4ff', s: 1 }); }
  },
  colossus(e, dt, see, d, nx, ny) { // Stone Colossus: ground slam (opens core), pillar collapse, wall-breaking charge, boulder throw
    if (e.st === 'charge') { e.t -= dt; e.wx = e.cx; e.wy = e.cy; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.4; } if (Math.random() < 0.7) burst(e.x, e.y, 1, ['#8a8a98'], 20, 0.3); return; }
    if (e.st === 'stun') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; e.cd = 0.8; } return; }
    if (e.st === 'wind') return bossWind(e, dt, atk => { e.cd = e.phase === 2 ? 1.5 : 2.2;
      if (atk === 'slam') { slam(e, 42, e.dmg, 340); shake(5); forTilesIn(e.x, e.y, 34, i => { if (M.t[i] === T.PILLAR || M.t[i] === T.WEAK || M.t[i] === T.WALL) damageTile(i, M.t[i] === T.WALL ? 25 : 60, 'phys'); }); for (let k = 0; k < 3; k++) spawnProp('rubble', e.x + rnd.f(-14, 14), e.y + rnd.f(-10, 10), rnd.f(-60, 60), rnd.f(-60, 60)); e.coreOpen = 3; text(e.x, e.y - sprH(e) - 6, 'CORE EXPOSED', '#ff4060', true); }
      else if (atk === 'charge') { const sp = 230 * (e.cripple > 0 ? 0.55 : 1) * (e.limp ? 0.8 : 1); e.st = 'charge'; e.t = 1.0; e.cx = nx; e.cy = ny; e.vx = nx * sp; e.vy = ny * sp; }
      else if (atk === 'throw') { const a = Math.atan2(P.y + P.vy * 0.3 - e.y, P.x + P.vx * 0.3 - e.x) + (e.daze > 0 ? rnd.f(-0.5, 0.5) : 0); G.eproj.push({ x: e.x, y: e.y - 20, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, r: 3.5, dmg: e.dmg * 1.1, life: 2.4, c: '#8a8a98', rock: true, src: e }); } });
    if (e.cd <= 0 && see) {
      e.next = d < 34 ? 'slam' : rnd.pick(['collapse', 'charge', 'throw', 'slam', 'collapse']); e.st = 'wind'; e.t = e.next === 'slam' ? 0.8 : 0.55; Sound.play('telegraph');
      if (e.next === 'collapse') { e.st = 'idle'; e.cd = e.phase === 2 ? 1.6 : 2.4; let n = 0; const ps = []; forTilesIn(P.x, P.y, 95, (i, dd) => { if (M.t[i] === T.PILLAR) ps.push([i, dd]); }); ps.sort((a, b) => a[1] - b[1]);
        for (const [i] of ps.slice(0, 3)) { hazard('rock', (i % M.W) * TILE + 4, ((i / M.W) | 0) * TILE + 8, 15, 1.1 + n * 0.15, { dmg: e.dmg, pillar: i }); n++; }
        for (let k = 0; k < (e.phase === 2 ? 4 : 2); k++) { const p = k === 0 ? [P.x, P.y] : freeTileNear(P.x, P.y, 10, 40); if (p) hazard('rock', p[0], p[1], 11, 1.2 + k * 0.2, { dmg: e.dmg * 0.8 }); }
        text(e.x, e.y - sprH(e) - 6, 'THE CEILING SHAKES', '#c8b090', false, true); shake(2); }
    }
  },
};
function updateHazards(dt) {
  for (const h of G.hazards) {
    h.t += dt;
    if (h.k === 'blizzard') { h.tick = (h.tick || 0) - dt; if (Math.random() < 0.8) G.parts.push({ x: h.x + rnd.f(-h.r, h.r), y: h.y - 20 + rnd.f(-h.r, 0), vx: rnd.f(10, 30), vy: 50, life: 0.5, max: 0.5, c: rnd.pick(['#ffffff', '#bff4ff']), s: 1 });
      if (h.tick <= 0) { h.tick = 0.4; if (Math.hypot(P.x - h.x, P.y - h.y) < h.r) { hurtPlayer(h.dmg, h.x, h.y, 0, true); P.slow = Math.max(P.slow, 0.6); } forTilesIn(h.x, h.y, h.r, i => { if (M.t[i] === T.WATER) freezeTile(i); }); } continue; }
    if (h.t >= h.max && !h.done) { h.done = true;
      if (h.k === 'erupt') { forTilesIn(h.x, h.y, h.r, i => makeLava(i, 10)); burst(h.x, h.y, 22, ['#ffef80', '#ff9a30', '#ff4020', '#5a1008'], 90, 0.6, 2); shake(2.5); Sound.play('explode', 14); if (Math.hypot(P.x - h.x, P.y - h.y) < h.r + P.r) { hurtPlayer(h.dmg, h.x, h.y, 120); P.burn = Math.max(P.burn, 2); } lastRevealTile = -1; }
      else if (h.k === 'rock') { if (h.pillar !== undefined && M.t[h.pillar] === T.PILLAR) breakTile(h.pillar); burst(h.x, h.y, 18, ['#7a6a8a', '#a090b0', '#4a3f5c'], 80, 0.6, 2); shake(3); Sound.play('wall');
        for (let k = 0; k < 2; k++) spawnProp('rubble', h.x + rnd.f(-5, 5), h.y + rnd.f(-5, 5), rnd.f(-70, 70), rnd.f(-70, 70));
        if (Math.hypot(P.x - h.x, P.y - h.y) < h.r + P.r) hurtPlayer(h.dmg, h.x, h.y, 140);
        for (const e of G.enemies) if (!e.dead && !e.d.boss && Math.hypot(e.x - h.x, e.y - h.y) < h.r + e.r) hitEnemy(e, h.dmg, 'phys', { canCrit: false, noChain: true }); }
    }
  }
  G.hazards = G.hazards.filter(h => h.t < h.max + (h.k === 'blizzard' ? 0 : 0.05));
}
function updateProjectiles(dt) {
  for (const p of G.proj) {
    p.life -= dt; if (p.life <= 0) { if (p.k === 'fireball') boomFire(p); p.dead = true; continue; }
    const sp = Math.hypot(p.vx, p.vy);
    if (p.k === 'missile') {
      const t = p.tgt && !p.tgt.dead ? p.tgt : nearestEnemy(p.x, p.y, 45, e => { const [ex, ey] = norm(e.x - p.x, e.y - p.y); return ex * p.vx / sp + ey * p.vy / sp > 0.55; }, false);
      if (t) { const ty = t === p.tgt ? partY(t, p.part) : t.y - sprH(t) / 2; const a = Math.atan2(p.vy, p.vx), b = Math.atan2(ty - p.y, t.x - p.x); let da = b - a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; const turn = (t === p.tgt ? 10 : 5) * dt; const na = a + clamp(da, -turn, turn); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; }
      if (Math.random() < 0.7) G.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.2, max: 0.2, c: rnd.pick(['#c79bff', '#ffffff', '#8a5ad8']), s: 1 });
    } else {
      if (p.tgt && !p.tgt.dead) { p.tx = p.tgt.x; p.ty = p.tgt.y - 4; }
      if (p.tx !== undefined) { const a = Math.atan2(p.vy, p.vx), b = Math.atan2(p.ty - p.y, p.tx - p.x); let da = b - a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; const na = a + clamp(da, -4 * dt, 4 * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; if (Math.hypot(p.tx - p.x, p.ty - p.y) < 4) { boomFire(p); p.dead = true; continue; } }
      if (Math.random() < 0.9) G.parts.push({ x: p.x + rnd.f(-1, 1), y: p.y + rnd.f(-1, 1), vx: rnd.f(-15, 15), vy: rnd.f(-15, 15), life: 0.3, max: 0.3, c: rnd.pick(['#ff8a30', '#ffd040', '#ff4020', '#777']), s: 1 });
    }
    const ox = p.x, oy = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
    if (projSolidP(p.x, p.y + 4)) { // +4: projectiles fly at chest height; collide with the wall base
      const ti = Math.floor((p.y + 4) / TILE) * M.W + Math.floor(p.x / TILE);
      if (p.k === 'fireball') { p.x = ox; p.y = oy; boomFire(p); p.dead = true; continue; }
      damageTile(ti, p.dmg * (M.t[ti] === T.WALL ? 0.15 : 0.6), p.el);
      if (p.b > 0) { const hx = projSolidP(p.x, oy + 4), hy = projSolidP(ox, p.y + 4); if (hx || !hy) p.vx = -p.vx; if (hy || !hx) p.vy = -p.vy; p.x = ox; p.y = oy; p.b--; burst(p.x, p.y, 4, ['#c79bff', '#fff'], 40, 0.2);
        if (p.split && !p.child) { const a = Math.atan2(p.vy, p.vx) + 0.45; G.proj.push({ ...p, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, child: true, b: 0, dmg: p.dmg * 0.7 }); }
        continue; }
      p.dead = true; burst(ox, oy, 5, ['#c79bff', '#fff'], 40, 0.25); continue;
    }
    for (const e of G.enemies) { if (e.dead) continue; const s = sprOf(e), top = e.y - s.h - (e.float ? 3 : 0); if (Math.abs(e.x - p.x) < s.w / 2 * 0.8 + p.r && p.y > top - p.r && p.y < e.y + 2 + p.r) {
      if (p.k === 'fireball') boomFire(p); else { const [nx, ny] = norm(p.vx, p.vy); hitEnemy(e, p.dmg, p.el, { kx: nx, ky: ny, force: 70, part: e === p.tgt ? p.part : partAtY(e, p.y) }); } p.dead = true; break; } }
    if (p.dead) continue;
    for (const q of G.props) { if (q.dead) continue; const dx = q.x - p.x, dy = (q.y - 3) - p.y; if (dx * dx + dy * dy < (q.r + p.r) ** 2) { if (p.k === 'fireball') boomFire(p); else { const [nx, ny] = norm(p.vx, p.vy); q.vx += nx * 90 / q.mass; q.vy += ny * 90 / q.mass; damageProp(q, p.dmg, false); burst(p.x, p.y, 3, ['#c79bff'], 30, 0.2); } p.dead = true; break; } }
  }
  G.proj = G.proj.filter(p => !p.dead);
  for (const b of G.eproj) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    const ti = Math.floor((b.y + 4) / TILE) * M.W + Math.floor(b.x / TILE);
    if (b.life <= 0 || projSolidP(b.x, b.y + 4)) { b.dead = true; burst(b.x, b.y, b.rock ? 10 : 3, [b.c], 30, 0.25, b.rock ? 2 : 1);
      if (b.fire) { if (FLAMMABLE[M.t[ti]]) igniteTile(ti); else if (b.life > 0) damageTile(ti, 4, 'fire'); }
      if (b.rock && b.life > 0) { damageTile(ti, 30, 'phys'); spawnProp('rubble', b.x - b.vx * 0.02, b.y + 2 - b.vy * 0.02, -b.vx * 0.3, -b.vy * 0.3); Sound.play('wall'); }
      continue; }
    if (b.fire && FLAMMABLE[M.t[ti]] && Math.random() < 0.1) igniteTile(ti);
    if (Math.random() < 0.5) G.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.18, max: 0.18, c: b.c, s: 1 });
    if ((P.x - b.x) ** 2 + (P.y - 4 - b.y) ** 2 < (P.r + b.r) ** 2) { b.dead = true; hurtPlayer(b.dmg, b.x - b.vx, b.y - b.vy, b.rock ? 160 : 50, false, b.src); if (b.fire) P.burn = Math.max(P.burn, 1.5); if (b.frost) { P.slow = Math.max(P.slow, 1.5); burst(P.x, P.y - 4, 8, ['#bff4ff', '#fff'], 40, 0.4); } } }
  G.eproj = G.eproj.filter(b => !b.dead);
}
function boomFire(p) { explode(p.x, p.y + 3, p.rad, p.dmg, { src: 'player', force: 230, el: 'fire' }); if (p.dbl) setTimeout(() => { if (G.state === 'play') explode(p.x, p.y + 3, p.rad * 0.8, p.dmg * 0.6, { src: 'player', force: 180, el: 'fire' }); }, 220); }
