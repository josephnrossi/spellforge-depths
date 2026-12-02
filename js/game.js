'use strict';
// Core game: state, physics, spells, AI, combat, rendering of the world.
const G = { state: 'title', paused: false, floor: 1, seed: 1, time: 0, enemies: [], props: [], proj: [], eproj: [], parts: [], pickups: [], texts: [], fx: [], castQueue: [], shake: 0, hurt: 0, hitFlash: 0, fade: 0, perf: { ms: 0, fps: 60, frames: 0 }, stats: { casts: 0, hits: 0 } };
let P = null;
const ST = { maxHp: 50, maxMana: 40 };

function newPlayer() {
  return { x: 0, y: 0, vx: 0, vy: 0, r: 3.5, mass: 2, hp: 50, mana: 40, fx: 1, fy: 0, face: 0, inv: 0, cds: {}, cdMax: {}, flash: {}, level: 1, xp: 0, statPts: 0, skillPts: 0, base: { int: 10, vit: 10, dex: 10 }, skills: { missile: 1, blink: 1 }, equip: {}, bag: [], gold: 0, kills: 0, deepest: 1, anim: 0, moving: 0 };
}
const xpNeed = l => Math.round(28 * Math.pow(l, 1.55));
const sk = id => (P.skills[id] || 0);
function recalc() {
  const s = {}; for (const sl of SLOTS) { const it = P.equip[sl]; if (it) for (const k in it.stats) s[k] = (s[k] || 0) + it.stats[k]; }
  const int = P.base.int + (s.int || 0), vit = P.base.vit + (s.vit || 0), dex = P.base.dex + (s.dex || 0);
  Object.assign(ST, {
    int, vit, dex, items: s,
    maxHp: Math.round((36 + vit * 5 + P.level * 4 + (s.maxLife || 0)) * (1 + 0.1 * sk('fort'))),
    maxMana: Math.round(26 + int * 2 + P.level * 2 + (s.maxMana || 0)),
    regen: 4.2 * (1 + (s.manaRegen || 0) / 100 + 0.25 * sk('flow')),
    dmg: (1 + int * 0.02) * (1 + (s.spellDmg || 0) / 100) * (1 + 0.08 * sk('mastery')),
    el: { fire: 1 + (s.fireDmg || 0) / 100, frost: 1 + (s.frostDmg || 0) / 100, lightning: 1 + (s.lightDmg || 0) / 100, arcane: 1 + (s.arcaneDmg || 0) / 100, phys: 1 },
    cast: 1 + (s.castSpeed || 0) / 100 + (dex - 10) * 0.01,
    crit: 0.05 + (s.crit || 0) / 100 + dex * 0.002 + 0.04 * sk('overload'),
    armor: (s.armor || 0) + Math.floor(dex / 4), move: 64 * (1 + (s.moveSpeed || 0) / 100),
    chain: (s.chainChance || 0) / 100, ls: (s.lifeSteal || 0) / 100, splvl: s.spellLevel || 0,
    powers: new Set(SLOTS.map(sl => P.equip[sl] && P.equip[sl].power).filter(Boolean)),
  });
  P.hp = Math.min(P.hp, ST.maxHp); P.mana = Math.min(P.mana, ST.maxMana);
}
const rank = id => sk(id) ? sk(id) + (id === 'blink' ? 0 : ST.splvl) : 0;
const rankMult = id => 1 + 0.25 * (rank(id) - 1);

// ---------- map ----------
let M = null, mapCanvas = null, fogCanvas = null, fogCtx = null, seen = null, flow = null, flowAt = -1, flowT = 0;
const solidT = (tx, ty) => tx < 0 || ty < 0 || tx >= M.W || ty >= M.H || M.t[ty * M.W + tx] === 0;
const solidP = (x, y) => solidT(Math.floor(x / TILE), Math.floor(y / TILE));
function los(ax, ay, bx, by) { const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 3); for (let i = 1; i < n; i++) { if (solidP(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; } return true; }
function rayLen(x, y, dx, dy, max, r = 1.5) { let l = 0; while (l < max) { const nl = l + 1.5; const px = x + dx * nl, py = y + dy * nl; if (solidP(px + r * Math.sign(dx), py) || solidP(px, py + r * Math.sign(dy))) break; l = nl; } return l; }

function buildMapCanvas() {
  const { W, H, t } = M; const rng = RNG(G.seed + G.floor * 13);
  mapCanvas = mkCanvas(W * TILE, H * TILE); const c = mapCanvas.getContext('2d');
  const cave = M.style === 'cave';
  const floorCols = cave ? ['#2c2a24', '#302d26', '#28261f'] : ['#262131', '#2a2436', '#231e2d'];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = t[y * W + x], px = x * TILE, py = y * TILE;
    if (v) {
      c.fillStyle = rng.pick(floorCols); c.fillRect(px, py, TILE, TILE);
      if (!cave && (x + y) % 2 === 0) { c.fillStyle = 'rgba(255,255,255,0.025)'; c.fillRect(px, py, TILE, TILE); }
      c.fillStyle = 'rgba(0,0,0,0.25)'; if (!cave) { c.fillRect(px, py + 7, 8, 1); c.fillRect(px + 7, py, 1, 8); }
      for (let k = 0; k < 2; k++) { c.fillStyle = rng.ch(0.5) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)'; c.fillRect(px + rng.i(0, 7), py + rng.i(0, 7), 1, 1); }
    } else {
      const below = y + 1 < H && t[(y + 1) * W + x];
      if (below) { // wall face
        c.fillStyle = cave ? '#4a4032' : '#463a5a'; c.fillRect(px, py, TILE, TILE);
        c.fillStyle = cave ? '#5e523f' : '#5c4c76'; c.fillRect(px, py, TILE, 2);
        c.fillStyle = 'rgba(0,0,0,0.3)'; if (!cave) { c.fillRect(px, py + 4, 8, 1); c.fillRect(px + ((y % 2) ? 3 : 6), py + 2, 1, 2); c.fillRect(px + ((y % 2) ? 6 : 2), py + 5, 1, 3); } else { c.fillRect(px + rng.i(0, 6), py + rng.i(3, 6), 2, 1); }
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(px, py + 8, 8, 2); // shadow cast on floor
      } else { c.fillStyle = cave ? '#15120d' : '#120e18'; c.fillRect(px, py, TILE, TILE); c.fillStyle = 'rgba(255,255,255,0.03)'; c.fillRect(px + rng.i(0, 6), py + rng.i(0, 6), 2, 1); }
    }
  }
  // stairs
  const sx = M.stairs.x * TILE, sy = M.stairs.y * TILE;
  c.fillStyle = '#0a0810'; c.fillRect(sx - 1, sy - 1, 10, 10);
  for (let k = 0; k < 4; k++) { c.fillStyle = ['#6a5a80', '#4e4262', '#352c45', '#211a2c'][k]; c.fillRect(sx, sy + k * 2, 8 - k, 2); }
  fogCanvas = mkCanvas(W, H); fogCtx = fogCanvas.getContext('2d'); fogCtx.fillStyle = '#000'; fogCtx.fillRect(0, 0, W, H);
  seen = new Uint8Array(W * H);
}
function decal(x, y, r, color) { const c = mapCanvas.getContext('2d'); c.fillStyle = color; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, d = Math.random() * r * 0.6; const s = Math.max(1, r * (0.4 + Math.random() * 0.5)) | 0; c.fillRect((x + Math.cos(a) * d - s / 2) | 0, (y + Math.sin(a) * d - s / 2) | 0, s, s); } }
let lastRevealTile = -1;
function reveal() {
  const tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE), key = ty * M.W + tx; if (key === lastRevealTile) return; lastRevealTile = key;
  const R = 9;
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
    if (x < 0 || y < 0 || x >= M.W || y >= M.H) continue; const i = y * M.W + x; if (seen[i]) continue;
    if ((x - tx) ** 2 + (y - ty) ** 2 > R * R) continue;
    // reveal walls bordering visible floor too
    if (los(P.x, P.y, x * TILE + 4, y * TILE + 4) || (solidT(x, y) && [[0, 1], [1, 0], [-1, 0], [0, -1]].some(([a, b]) => !solidT(x + a, y + b) && los(P.x, P.y, (x + a) * TILE + 4, (y + b) * TILE + 4)))) { seen[i] = 1; fogCtx.clearRect(x, y, 1, 1); }
  }
}
function computeFlow() {
  const { W, H } = M; const tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE), s = ty * W + tx; if (s === flowAt && G.time - flowT < 1) return; flowAt = s; flowT = G.time;
  if (!flow) flow = new Int16Array(W * H); flow.fill(-1); const q = new Int32Array(W * H); let h = 0, n = 0; q[n++] = s; flow[s] = 0;
  while (h < n) { const i = q[h++]; const d = flow[i]; if (d > 60) continue; const x = i % W; const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]; for (const j of nb) if (j >= 0 && j < W * H && M.t[j] && flow[j] < 0) { flow[j] = d + 1; q[n++] = j; } }
}
function flowDir(e) {
  const { W } = M; const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE); const i = ty * W + tx; let best = flow[i] < 0 ? 9999 : flow[i], bx = null, by = null;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = tx + a, y = ty + b; if (solidT(x, y)) continue; if (a && b && (solidT(tx + a, ty) || solidT(tx, ty + b))) continue;
    const v = flow[y * W + x]; if (v >= 0 && v < best) { best = v; bx = x; by = y; }
  }
  if (bx === null) return null; return norm(bx * TILE + 4 - e.x, by * TILE + 4 - e.y);
}

// ---------- floor setup ----------
function enterFloor(n, fresh) {
  G.floor = n; P.deepest = Math.max(P.deepest, n);
  M = genFloor(G.seed, n); buildMapCanvas(); flow = null; flowAt = -1; lastRevealTile = -1;
  G.enemies = []; G.props = []; G.proj = []; G.eproj = []; G.parts = []; G.pickups = []; G.texts = []; G.fx = []; G.castQueue = [];
  P.x = M.start.x * TILE + 4; P.y = M.start.y * TILE + 4; P.vx = P.vy = 0;
  for (const s of M.enemies) spawnEnemy(s.type, s.x * TILE + 4, s.y * TILE + 4);
  for (const p of M.props) G.props.push({ kind: p.type, x: p.x * TILE + 4, y: p.y * TILE + 4, vx: 0, vy: 0, r: 3.6, mass: p.type === 'crate' ? 2.2 : 1.6, hp: p.type === 'crate' ? 8 : 5, fuse: 0, burn: 0, rest: 0.45 });
  G.bossAlive = M.boss; G.cam = { x: P.x, y: P.y };
  reveal(); recalc(); if (fresh) { P.hp = ST.maxHp; P.mana = ST.maxMana; }
  UI.banner(M.boss ? `Floor ${n}` : `Floor ${n}`, M.boss ? '⚠ The Bone Warden guards the stairs' : (M.style === 'cave' ? 'Twisting Caverns' : 'Forgotten Crypts'));
  save();
}
function spawnEnemy(type, x, y) {
  const d = ENEMIES[type], f = G.floor, hpM = 1 + 0.3 * (f - 1), dmM = 1 + 0.16 * (f - 1);
  const e = { type, d, x, y, vx: 0, vy: 0, r: d.r, mass: d.mass, hp: d.hp * hpM, maxHp: d.hp * hpM, dmg: d.dmg * dmM, speed: d.speed * rnd.f(0.9, 1.1), ai: d.ai, st: 'idle', t: 0, cd: rnd.f(0.5, 1.5), touch: 0, flash: 0, burn: 0, burnDps: 0, chill: 0, freeze: 0, awake: type === 'boss' ? false : false, face: 0, anim: Math.random() * 4, rest: 0.25, fuse: 0, phase: 1 };
  if (type === 'boss') { e.hp = e.maxHp = d.hp * (1 + 0.5 * (f / 3 - 1)); e.atk = 0; }
  G.enemies.push(e); return e;
}

// ---------- particles / fx ----------
function burst(x, y, n, cols, sp = 60, life = 0.5, size = 1) { if (G.parts.length > 600) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = sp * (0.3 + Math.random() * 0.7); G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.5), max: life, c: cols[(Math.random() * cols.length) | 0], s: size }); } }
function text(x, y, s, c, big) { G.texts.push({ x, y, s, c, t: 0, big }); if (G.texts.length > 40) G.texts.shift(); }
function shake(a) { G.shake = Math.min(6, Math.max(G.shake, a)); }
let lastBuzz = 0;
function buzz(ms) { const n = performance.now(); if (n - lastBuzz > 60 && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } lastBuzz = n; } }
const EL_COL = { fire: '#ff8a30', frost: '#9fe8ff', lightning: '#fff27a', arcane: '#d9b0ff', phys: '#ffffff' };

// ---------- combat ----------
function hitEnemy(e, dmg, el, o = {}) {
  if (e.dead) return 0;
  let d = dmg * (ST.el[el] || 1);
  if (e.freeze > 0) d *= 1 + 0.25 * sk('shatter');
  const crit = o.canCrit !== false && Math.random() < ST.crit; if (crit) d *= 2;
  d = Math.max(1, Math.round(d));
  e.hp -= d; e.flash = 0.09; e.awake = true; G.stats.hits++;
  text(e.x, e.y - e.r * 2 - 2, crit ? d + '!' : '' + d, crit ? '#ffe040' : EL_COL[el], crit);
  if (o.kx !== undefined) { const f = (o.force || 60) / e.mass; e.vx += o.kx * f; e.vy += o.ky * f; }
  if (ST.ls) P.hp = Math.min(ST.maxHp, P.hp + d * ST.ls);
  if (el === 'fire' || o.ignite) { e.burn = 3; e.burnDps = Math.max(e.burnDps, d * 0.22 * (1 + 0.35 * sk('pyro'))); }
  if (o.chill) e.chill = Math.max(e.chill, o.chill * (1 + 0.25 * sk('glacial')));
  if (o.freeze && e.type !== 'boss') e.freeze = Math.max(e.freeze, o.freeze * (1 + 0.25 * sk('glacial')));
  if (o.freeze && e.type === 'boss') e.chill = Math.max(e.chill, 2);
  if (!o.noChain && ST.chain && Math.random() < ST.chain) { const t = nearestEnemy(e.x, e.y, 55, x => x !== e); if (t) { G.fx.push({ k: 'bolt', pts: jag(e.x, e.y - 3, t.x, t.y - 3), t: 0, max: 0.15 }); hitEnemy(t, d * 0.5, 'lightning', { noChain: true, canCrit: false }); } }
  shake(crit ? 1.6 : 0.8); G.hitFlash = 0.06; if (crit) buzz(8);
  burst(e.x, e.y - 3, crit ? 6 : 3, [EL_COL[el], '#fff'], 50, 0.25);
  if (e.hp <= 0) killEnemy(e);
  return d;
}
function killEnemy(e) {
  if (e.dead) return; e.dead = true; P.kills++;
  const gore = { ghoul: ['#5fae4a', '#3a7a30', '#2a1010'], skel: ['#e8e0c8', '#a09880', '#6a2a8a'], bloat: ['#a8c050', '#e0f080'], golem: ['#7a7a88', '#a0a0b0', '#4a4a58'], boss: ['#e8e0c8', '#3a3a4a', '#d02040'] }[e.type];
  burst(e.x, e.y - 3, e.type === 'boss' ? 60 : 14, gore, 80, 0.7, e.type === 'golem' || e.type === 'boss' ? 2 : 1);
  decal(e.x, e.y, e.r, e.type === 'skel' || e.type === 'golem' ? 'rgba(200,190,170,0.25)' : 'rgba(40,90,30,0.35)');
  gainXP(Math.round(e.d.xp * (1 + 0.22 * (G.floor - 1))));
  if (ST.powers.has('killHeal')) P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.04);
  if (e.type === 'bloat') explode(e.x, e.y, 26, e.dmg, { src: 'enemy', force: 260, el: 'fire' });
  if (e.type === 'boss') {
    G.bossAlive = false; shake(6); text(e.x, e.y - 20, 'BOSS SLAIN', '#ffd84a', true); UI.banner('Bone Warden slain', 'The stairs are open'); buzz(40);
    for (let k = 0; k < 3; k++) dropItem(e.x + rnd.f(-10, 10), e.y + rnd.f(-10, 10), { boost: 0.6, rarity: k === 0 ? (Math.random() < 0.4 ? 'legendary' : 'rare') : undefined });
    G.pickups.push({ kind: 'gold', x: e.x, y: e.y, v: 30 * G.floor, t: 0 });
    return;
  }
  if (Math.random() < 0.14 + (e.type === 'golem' ? 0.2 : 0)) dropItem(e.x, e.y);
  if (Math.random() < 0.12) G.pickups.push({ kind: 'orb', x: e.x + rnd.f(-3, 3), y: e.y + rnd.f(-3, 3), t: 0 });
  if (Math.random() < 0.35) G.pickups.push({ kind: 'gold', x: e.x + rnd.f(-4, 4), y: e.y + rnd.f(-4, 4), v: rnd.i(1, 3) * G.floor, t: 0 });
}
function dropItem(x, y, opt = {}) { const it = makeItem(G.floor + Math.max(0, P.level - G.floor) * 0.5 | 0, opt); G.pickups.push({ kind: 'item', item: it, x, y, t: 0 }); if (it.rarity === 'legendary') { text(x, y - 10, 'LEGENDARY!', RARITY.legendary.color, true); buzz(30); } return it; }
function gainXP(v) {
  P.xp += v;
  while (P.xp >= xpNeed(P.level)) {
    P.xp -= xpNeed(P.level); P.level++; P.statPts += 5; P.skillPts += 1; recalc(); P.hp = ST.maxHp; P.mana = ST.maxMana;
    G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 2, r1: 40, t: 0, max: 0.6, c: '#ffd84a' }); burst(P.x, P.y - 4, 40, ['#ffd84a', '#fff4b0', '#ffffff'], 90, 0.9);
    text(P.x, P.y - 16, 'LEVEL UP!', '#ffd84a', true); shake(2);
    const unlock = SKILLS.filter(s => s.lvl === P.level && s.type === 'spell' && !P.skills[s.id]).map(s => s.name);
    UI.toast(`Level ${P.level}! +5 stat points, +1 skill point` + (unlock.length ? ` · ${unlock.join(', ')} can be learned` : ''));
    save();
  }
}
function hurtPlayer(d, srcX, srcY, force = 0) {
  if (P.inv > 0 || G.state !== 'play' || G.god) return;
  d = d * 100 / (100 + ST.armor); d = Math.max(1, Math.round(d)); P.hp -= d; P.inv = 0.4; G.hurt = 0.35; shake(2.5); buzz(18);
  text(P.x, P.y - 12, '-' + d, '#ff5a5a', false); burst(P.x, P.y - 3, 6, ['#ff4040', '#a01010'], 50, 0.4);
  if (force && srcX !== undefined) { const [nx, ny] = norm(P.x - srcX, P.y - srcY); P.vx += nx * force / P.mass; P.vy += ny * force / P.mass; }
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function die() { G.state = 'dead'; burst(P.x, P.y - 4, 40, ['#3a5bd0', '#5b3fa8', '#ff4040'], 70, 1); save(); setTimeout(() => UI.death(), 700); }
function nearestEnemy(x, y, maxD, filt, needLos = true) { let best = null, bd = maxD * maxD; for (const e of G.enemies) { if (e.dead || (filt && !filt(e))) continue; const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd && (!needLos || los(x, y, e.x, e.y))) { bd = d; best = e; } } return best; }
function explode(x, y, rad, dmg, o = {}) {
  rad *= o.src === 'player' ? 1 + 0.15 * sk('combust') : 1; const force = (o.force || 220) * (o.src === 'player' ? 1 + 0.15 * sk('combust') : 1);
  for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - x, e.y - y); if (d > rad + e.r) continue; const f = 1 - 0.5 * d / (rad + e.r); const [nx, ny] = norm(e.x - x || 0.01, e.y - y); if (o.src === 'enemy') { e.vx += nx * force * f / e.mass; e.vy += ny * force * f / e.mass; if (e.type !== 'bloat') { e.hp -= dmg * 0.5 * f; e.flash = 0.08; if (e.hp <= 0) killEnemy(e); } } else hitEnemy(e, dmg * f, o.el || 'fire', { kx: nx, ky: ny, force: force * f, ignite: true, canCrit: o.src === 'player' }); }
  const dp = Math.hypot(P.x - x, P.y - y); if (o.src !== 'player' && dp < rad + P.r) hurtPlayer(dmg * (o.src === 'barrel' ? 0.5 : 1) * (1 - 0.5 * dp / (rad + P.r)), x, y, force * 0.8);
  for (const p of G.props) { const d = Math.hypot(p.x - x, p.y - y); if (d > rad + 4) continue; const [nx, ny] = norm(p.x - x || 0.01, p.y - y); const f = 1 - 0.6 * d / (rad + 4); p.vx += nx * force * 1.3 * f / p.mass; p.vy += ny * force * 1.3 * f / p.mass; if (p.kind === 'barrel' && !p.fuse) p.fuse = rnd.f(0.15, 0.35); if (p.kind === 'crate') damageProp(p, dmg * f, true); }
  G.fx.push({ k: 'boom', x, y, r: rad, t: 0, max: 0.35 }); burst(x, y, 26, ['#ffef80', '#ff9a30', '#ff5020', '#a02010', '#555'], rad * 4, 0.55, 1); decal(x, y, rad * 0.5, 'rgba(10,6,4,0.35)'); shake(o.src === 'player' ? 3 : 3.5); G.hitFlash = 0.1;
}
function damageProp(p, d, fire) { if (p.dead) return; p.hp -= d; p.flash = 0.08; if (p.kind === 'barrel') { if (fire || p.hp <= 0) p.fuse = p.fuse || 0.25; return; } if (fire) p.burn = Math.max(p.burn, 2); if (p.hp <= 0) breakProp(p); }
function breakProp(p) { if (p.dead) return; p.dead = true; burst(p.x, p.y - 3, 14, ['#9a6a32', '#5a3a1a', '#c08a50'], 70, 0.6); if (Math.random() < 0.3) { if (Math.random() < 0.5) dropItem(p.x, p.y); else G.pickups.push({ kind: 'orb', x: p.x, y: p.y, t: 0 }); } else if (Math.random() < 0.5) G.pickups.push({ kind: 'gold', x: p.x, y: p.y, v: rnd.i(1, 4) * G.floor, t: 0 }); }
function jag(x0, y0, x1, y1) { const pts = [[x0, y0]]; const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let i = 1; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t + rnd.f(-3, 3), y0 + (y1 - y0) * t + rnd.f(-3, 3)]); } pts.push([x1, y1]); return pts; }

// ---------- spells ----------
function autoDir(id) {
  if (id === 'blink') { const m = Input.move; if (m.m > 0.05) return [m.x / m.m, m.y / m.m]; return [P.fx, P.fy]; }
  const range = SPELLS[id].range * 1.25; const e = nearestEnemy(P.x, P.y, Math.max(range, 90));
  if (e) { // lead moving targets a little for projectiles
    const lead = id === 'missile' ? 0.08 : id === 'fireball' ? 0.15 : 0; return norm(e.x + e.vx * lead - P.x, e.y + e.vy * lead - P.y);
  }
  return [P.fx, P.fy];
}
function canCast(id) { return rank(id) > 0 && (P.cds[id] || 0) <= 0 && P.mana >= SPELLS[id].mana; }
function requestCast(id, dir) {
  if (G.state !== 'play' || G.paused) return false;
  if (!rank(id)) { UI.toast(`${SPELLS[id].name} unlocks in the skill tree (level ${SKILLS.find(s => s.id === id).lvl})`); return false; }
  if (canCast(id)) return castSpell(id, dir);
  const cd = P.cds[id] || 0;
  if (cd > 0 && cd < 0.35) { const q = G.castQueue.find(c => c.id === id); if (q) { q.dir = dir; q.t = 0; } else { G.castQueue.push({ id, dir, t: 0 }); if (G.castQueue.length > 2) G.castQueue.shift(); } return true; }
  if (P.mana < SPELLS[id].mana && cd <= 0) { if (G.time - (G.noManaT || -9) > 0.8) { text(P.x, P.y - 14, 'No mana', '#7aa8ff'); G.noManaT = G.time; } }
  return false;
}
function castSpell(id, dir) {
  const S = SPELLS[id]; if (!dir) dir = autoDir(id); let [dx, dy] = dir;
  const r = rank(id), dm = ST.dmg * rankMult(id);
  P.mana -= S.mana; P.cds[id] = S.cd / ST.cast * (id === 'blink' ? 1 - 0.15 * (r - 1) : 1) * 1; P.cdMax = P.cdMax || {}; P.cdMax[id] = P.cds[id];
  P.flash[id] = 0.18; P.fx = dx; P.fy = dy; if (Math.abs(dx) > 0.15) P.face = dx < 0 ? 1 : 0; G.stats.casts++; P.castAnim = 0.12;
  const ox = P.x + dx * 5, oy = P.y - 4 + dy * 5;
  if (id === 'missile') {
    G.proj.push({ k: 'missile', x: ox, y: oy, vx: dx * 215, vy: dy * 215, r: 1.5, dmg: S.dmg * dm, el: 'arcane', b: 1 + sk('ricochet'), life: 1.3, split: ST.powers.has('splitMissile') });
  } else if (id === 'fireball') {
    G.proj.push({ k: 'fireball', x: ox, y: oy, vx: dx * 140, vy: dy * 140, r: 2.5, dmg: S.dmg * dm, el: 'fire', b: 0, life: 1.6, rad: 20 + r * 1.5, dbl: ST.powers.has('doubleBoom') });
    P.vx -= dx * 25; P.vy -= dy * 25; // recoil
  } else if (id === 'nova') { nova(dm, r); }
  else if (id === 'chain') { chainLightning(dx, dy, S.dmg * dm, 3 + sk('conductor') + (ST.powers.has('stormChains') ? 3 : 0)); }
  else if (id === 'blink') {
    const L = rayLen(P.x, P.y, dx, dy, S.range * (1 + 0.2 * (r - 1)), P.r); const x0 = P.x, y0 = P.y;
    for (let k = 0; k < 8; k++) G.parts.push({ x: x0 + (dx * L) * k / 8, y: y0 - 4 + (dy * L) * k / 8, vx: rnd.f(-10, 10), vy: rnd.f(-10, 10), life: 0.35, max: 0.35, c: '#b0e0ff', s: 2 });
    P.x += dx * L; P.y += dy * L; P.vx = dx * 90; P.vy = dy * 90; P.inv = Math.max(P.inv, 0.35);
    burst(x0, y0 - 4, 10, ['#b0e0ff', '#ffffff', '#7a6ad8'], 50, 0.4); burst(P.x, P.y - 4, 12, ['#b0e0ff', '#ffffff'], 60, 0.4);
    G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 1, r1: 12, t: 0, max: 0.25, c: '#b0e0ff' });
    if (ST.powers.has('blinkNova') && rank('nova')) nova(ST.dmg * rankMult('nova') * 0.7, rank('nova'));
  }
  return true;
}
function nova(dm, r) {
  const R = SPELLS.nova.range + r * 2; G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 3, r1: R, t: 0, max: 0.3, c: '#bff4ff', fill: 'rgba(160,230,255,0.12)' });
  for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; G.parts.push({ x: P.x + Math.cos(a) * 4, y: P.y - 2 + Math.sin(a) * 4, vx: Math.cos(a) * R * 3, vy: Math.sin(a) * R * 3, life: 0.32, max: 0.32, c: k % 2 ? '#bff4ff' : '#ffffff', s: 1 }); }
  for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - P.x, e.y - P.y); if (d > R + e.r) continue; const [nx, ny] = norm(e.x - P.x || 0.01, e.y - P.y); hitEnemy(e, SPELLS.nova.dmg * dm, 'frost', { kx: nx, ky: ny, force: 150, chill: 2.5, freeze: d < R * 0.65 ? 1.3 : 0 }); }
  for (const p of G.props) { const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < R + 4) { const [nx, ny] = norm(p.x - P.x || 0.01, p.y - P.y); p.vx += nx * 200 / p.mass; p.vy += ny * 200 / p.mass; p.burn = 0; } }
  for (const b of G.eproj) if (Math.hypot(b.x - P.x, b.y - P.y) < R) { b.dead = true; burst(b.x, b.y, 3, ['#bff4ff'], 30, 0.3); }
  shake(1.5);
}
function chainLightning(dx, dy, dmg, jumps) {
  const range = SPELLS.chain.range; let first = nearestEnemy(P.x, P.y, range, e => { const [nx, ny] = norm(e.x - P.x, e.y - P.y); return nx * dx + ny * dy > 0.55; });
  if (!first) first = nearestEnemy(P.x, P.y, range * 0.6);
  let fromX = P.x + dx * 4, fromY = P.y - 5 + dy * 4;
  if (!first) { const L = rayLen(P.x, P.y, dx, dy, 60); G.fx.push({ k: 'bolt', pts: jag(fromX, fromY, P.x + dx * L, P.y - 4 + dy * L), t: 0, max: 0.14 }); burst(P.x + dx * L, P.y - 4 + dy * L, 5, ['#fff27a', '#fff'], 40, 0.3); return; }
  const hit = new Set(); let cur = first, d = dmg;
  for (let j = 0; j <= jumps && cur; j++) {
    G.fx.push({ k: 'bolt', pts: jag(fromX, fromY, cur.x, cur.y - 4), t: 0, max: 0.18 }); hit.add(cur);
    const [nx, ny] = norm(cur.x - fromX, cur.y - fromY); hitEnemy(cur, d, 'lightning', { kx: nx, ky: ny, force: 40, noChain: true }); d *= 0.85;
    fromX = cur.x; fromY = cur.y - 4; const c0 = cur; cur = nearestEnemy(c0.x, c0.y, 62, e => !hit.has(e));
  }
}

// ---------- physics ----------
function tileCollide(b, slam) {
  const r = b.r; let hit = false; const x0 = Math.floor((b.x - r) / TILE), x1 = Math.floor((b.x + r) / TILE), y0 = Math.floor((b.y - r) / TILE), y1 = Math.floor((b.y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solidT(tx, ty)) continue; const rx = tx * TILE, ry = ty * TILE;
    const cx = clamp(b.x, rx, rx + TILE), cy = clamp(b.y, ry, ry + TILE); let dx = b.x - cx, dy = b.y - cy; const d2 = dx * dx + dy * dy; if (d2 >= r * r) continue;
    let d = Math.sqrt(d2), nx, ny; if (d < 1e-4) { const l = b.x - rx, rr = rx + TILE - b.x, t = b.y - ry, bb = ry + TILE - b.y, m = Math.min(l, rr, t, bb); nx = m === l ? -1 : m === rr ? 1 : 0; ny = m === t ? -1 : m === bb ? 1 : 0; if (nx && ny) ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
    b.x += nx * (r - d); b.y += ny * (r - d); const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { hit = Math.max(hit || 0, -vn); const e = b.rest || 0; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
  }
  return hit;
}
function moveBody(b, dt) {
  let sp = Math.hypot(b.vx, b.vy); if (sp > 380) { b.vx *= 380 / sp; b.vy *= 380 / sp; sp = 380; }
  const steps = sp * dt > 2.5 ? Math.ceil(sp * dt / 2.5) : 1; let slam = 0;
  for (let s = 0; s < steps; s++) { b.x += b.vx * dt / steps; b.y += b.vy * dt / steps; const h = tileCollide(b); if (h) slam = Math.max(slam, h); }
  return slam;
}
function bodyCollisions() {
  const bodies = [P]; for (const e of G.enemies) if (!e.dead) bodies.push(e); for (const p of G.props) if (!p.dead) bodies.push(p);
  const n = bodies.length;
  for (let i = 0; i < n; i++) { const a = bodies[i]; for (let j = i + 1; j < n; j++) { const b = bodies[j]; const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r; if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue; const d2 = dx * dx + dy * dy; if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, ov = rr - d, im = 1 / a.mass + 1 / b.mass;
    a.x -= nx * ov * (1 / a.mass) / im; a.y -= ny * ov * (1 / a.mass) / im; b.x += nx * ov * (1 / b.mass) / im; b.y += ny * ov * (1 / b.mass) / im;
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv < 0) { const jI = -(1.25) * rv / im; a.vx -= jI * nx / a.mass; a.vy -= jI * ny / a.mass; b.vx += jI * nx / b.mass; b.vy += jI * ny / b.mass;
      if (-rv > 110) { // high-speed impacts (thrown crates, knocked enemies) hurt
        const dmg = (-rv - 110) * 0.05; for (const [x, y] of [[a, b], [b, a]]) { if (x === P) continue; if (x.d) { if (y !== P) { x.hp -= dmg * ST.dmg; x.flash = 0.08; x.awake = true; if (x.hp <= 0) killEnemy(x); } } else if (x.kind) damageProp(x, dmg, false); }
        burst((a.x + b.x) / 2, (a.y + b.y) / 2 - 2, 4, ['#ffffff', '#cccccc'], 40, 0.25);
      } }
  } }
}

// ---------- update ----------
function update(dt) {
  G.time += dt; Input.poll(dt);
  if (G.state !== 'play' || G.paused) { updateParticles(dt); return; }
  // player movement: analog target velocity with acceleration / deceleration
  const m = Input.move; const chill = 1; const tvx = m.x * ST.move * chill, tvy = m.y * ST.move * chill;
  const dvx = tvx - P.vx, dvy = tvy - P.vy, dl = Math.hypot(dvx, dvy); const acc = (m.m > 0.05 ? 950 : 1200) * dt;
  if (dl <= acc) { P.vx = tvx; P.vy = tvy; } else { P.vx += dvx / dl * acc; P.vy += dvy / dl * acc; }
  if (m.m > 0.05 && !Input.aiming()) { P.fx = m.x / m.m; P.fy = m.y / m.m; if (Math.abs(m.x) > 0.1) P.face = m.x < 0 ? 1 : 0; }
  moveBody(P, dt); P.moving = Math.hypot(P.vx, P.vy) > 8; if (P.moving) P.anim += dt * Math.hypot(P.vx, P.vy) / 14;
  P.inv -= dt; P.castAnim = (P.castAnim || 0) - dt; for (const k in P.cds) P.cds[k] = Math.max(0, P.cds[k] - dt); for (const k in P.flash) P.flash[k] -= dt;
  P.mana = Math.min(ST.maxMana, P.mana + ST.regen * dt); P.hp = Math.min(ST.maxHp, P.hp + 0.4 * dt);
  // cast buffer
  for (let i = 0; i < G.castQueue.length; i++) { const q = G.castQueue[i]; q.t += dt; if (canCast(q.id)) { castSpell(q.id, q.dir); G.castQueue.splice(i--, 1); } else if (q.t > 0.45) G.castQueue.splice(i--, 1); }
  reveal(); computeFlow();
  // enemies
  for (const e of G.enemies) if (!e.dead) updateEnemy(e, dt);
  // props
  for (const p of G.props) { if (p.dead) continue; const s = Math.hypot(p.vx, p.vy); if (s > 0) { const f = Math.max(0, s - 260 * dt) / s; p.vx *= f; p.vy *= f; }
    const slam = moveBody(p, dt); if (slam > 140) { damageProp(p, (slam - 140) * 0.05, false); burst(p.x, p.y, 3, ['#9a6a32'], 30, 0.3); }
    p.flash = (p.flash || 0) - dt;
    if (p.burn > 0) { p.burn -= dt; if (Math.random() < 0.4) G.parts.push({ x: p.x + rnd.f(-3, 3), y: p.y - 4, vx: 0, vy: -20, life: 0.4, max: 0.4, c: rnd.pick(['#ff8a30', '#ffd040']), s: 1 }); if (p.burn <= 0) breakProp(p); }
    if (p.fuse > 0) { p.fuse -= dt; if (Math.random() < 0.6) G.parts.push({ x: p.x, y: p.y - 7, vx: rnd.f(-10, 10), vy: -30, life: 0.3, max: 0.3, c: '#ffd040', s: 1 }); if (p.fuse <= 0) { p.dead = true; explode(p.x, p.y, 28, 22 * (1 + 0.2 * (G.floor - 1)), { src: 'barrel', force: 300 }); } }
  }
  bodyCollisions();
  updateProjectiles(dt); updateParticles(dt);
  // pickups
  for (const k of G.pickups) { k.t += dt; if (k.dead) continue; const d = Math.hypot(k.x - P.x, k.y - P.y);
    if (k.kind !== 'item' && d < 22) { k.x += (P.x - k.x) * Math.min(1, dt * 8); k.y += (P.y - k.y) * Math.min(1, dt * 8); }
    if (d < 7) { if (k.kind === 'orb') { P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.22); P.mana = Math.min(ST.maxMana, P.mana + ST.maxMana * 0.15); text(P.x, P.y - 12, '+life', '#ff7070'); k.dead = true; burst(k.x, k.y, 8, ['#ff4040', '#ff9090'], 40, 0.4); }
      else if (k.kind === 'gold') { P.gold += k.v; k.dead = true; text(P.x, P.y - 12, '+' + k.v + 'g', '#ffd84a'); }
      else if (k.kind === 'item' && k.t > 0.4) { if (P.bag.length < 24) { P.bag.push(k.item); k.dead = true; text(P.x, P.y - 14, k.item.name, RARITY[k.item.rarity].color, k.item.rarity === 'legendary'); UI.notifyBag(); } else if (!k.full) { k.full = true; UI.toast('Bag full — salvage something in the Bag'); } } }
  }
  G.pickups = G.pickups.filter(k => !k.dead); G.enemies = G.enemies.filter(e => !e.dead || false); G.props = G.props.filter(p => !p.dead);
  for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < f.max);
  for (const t of G.texts) t.t += dt; G.texts = G.texts.filter(t => t.t < 0.9);
  G.shake = Math.max(0, G.shake - dt * 14); G.hurt = Math.max(0, G.hurt - dt); G.hitFlash = Math.max(0, G.hitFlash - dt);
  // stairs
  const sx = M.stairs.x * TILE + 4, sy = M.stairs.y * TILE + 4;
  if (Math.hypot(P.x - sx, P.y - sy) < 6) { if (G.bossAlive) { if (G.time - (G.lockT || -9) > 2) { UI.toast('Sealed — defeat the Bone Warden'); G.lockT = G.time; } } else if (!G.descending) { G.descending = true; G.fade = 0.01; } }
  if (G.descending) { G.fade += dt * 3; if (G.fade >= 1) { G.descending = false; enterFloor(G.floor + 1, false); P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.3); G.fade = -1; } }
  if (G.fade < 0) G.fade = Math.min(0, G.fade + dt * 2.5);
  // camera
  const lead = Input.aiming() ? 14 : 6; const tx = P.x + P.fx * lead, ty = P.y + P.fy * lead; const k = 1 - Math.exp(-9 * dt); G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  G.saveT = (G.saveT || 0) + dt; if (G.saveT > 15) { G.saveT = 0; save(); }
}
function updateEnemy(e, dt) {
  e.flash -= dt; e.touch -= dt; e.cd -= dt; e.anim += dt * (e.chill > 0 ? 3 : 6);
  if (e.burn > 0) { e.burn -= dt; e.hp -= e.burnDps * dt; e.burnTick = (e.burnTick || 0) + dt; if (e.burnTick > 0.5) { e.burnTick = 0; text(e.x, e.y - e.r * 2, '' + Math.max(1, Math.round(e.burnDps * 0.5)), '#ff8a30'); } if (Math.random() < 0.5) G.parts.push({ x: e.x + rnd.f(-e.r, e.r), y: e.y - rnd.f(2, e.r * 2), vx: 0, vy: -25, life: 0.35, max: 0.35, c: rnd.pick(['#ff8a30', '#ffd040', '#ff4020']), s: 1 }); if (e.hp <= 0) { killEnemy(e); return; } }
  e.chill -= dt; e.freeze -= dt;
  const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d;
  if (!e.awake && d < (e.type === 'boss' ? 80 : 105) && los(e.x, e.y, P.x, P.y)) { e.awake = true; if (e.type === 'boss') { UI.banner('Bone Warden', 'Mini-boss'); shake(3); } }
  let wx = 0, wy = 0, spd = e.speed * (e.chill > 0 ? 0.5 : 1) * (e.phase === 2 ? 1.25 : 1);
  const frozen = e.freeze > 0;
  if (e.awake && !frozen && G.state === 'play') {
    const see = d < 140 && los(e.x, e.y, P.x, P.y); let mx = nx, my = ny;
    if (!see) { const f = flowDir(e); if (f) { mx = f[0]; my = f[1]; } }
    if (e.ai === 'rush') {
      if (e.st === 'lunge') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.1; } }
      else { wx = mx; wy = my; if (see && d < 26 && e.cd <= 0) { e.st = 'lunge'; e.t = 0.3; e.vx += nx * 170; e.vy += ny * 170; } }
    } else if (e.ai === 'ranged') {
      if (e.st === 'aim') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = rnd.f(1.6, 2.2) / (G.floor > 4 ? 1.2 : 1); const lx = P.x + P.vx * 0.25, ly = P.y + P.vy * 0.25; const [bx, by] = norm(lx - e.x, ly - e.y); G.eproj.push({ x: e.x + bx * 4, y: e.y - 4 + by * 4, vx: bx * 95, vy: by * 95, r: 1.5, dmg: e.dmg, life: 2.5, c: '#ff60ff' }); } }
      else if (see && d < 110) { if (d < 50) { wx = -nx; wy = -ny; } else if (d > 85) { wx = nx; wy = ny; } else { wx = -ny * (e.anim % 6 < 3 ? 1 : -1) * 0.6; wy = nx * (e.anim % 6 < 3 ? 1 : -1) * 0.6; } if (e.cd <= 0) { e.st = 'aim'; e.t = 0.4; } }
      else { wx = mx; wy = my; }
    } else if (e.ai === 'exploder') {
      if (e.fuse > 0) { e.fuse -= dt; spd *= 0.4; wx = nx; wy = ny; if (e.fuse <= 0) { e.hp = 0; killEnemy(e); return; } }
      else { wx = mx; wy = my; if (d < 15) e.fuse = 0.65; }
    } else if (e.ai === 'tank') {
      if (e.st === 'wind') { e.t -= dt; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.8; slam(e, 26, e.dmg, 240); } }
      else { wx = mx; wy = my; if (see && d < 20 && e.cd <= 0) { e.st = 'wind'; e.t = 0.55; } }
    } else if (e.ai === 'boss') bossAI(e, dt, see, d, nx, ny, mx, my), wx = e.wx || 0, wy = e.wy || 0;
    if (e.ai !== 'boss' && e.ai !== 'ranged' && e.touch <= 0 && d < e.r + P.r + 1.5 && e.ai !== 'exploder') { hurtPlayer(e.dmg, e.x, e.y, e.ai === 'tank' ? 160 : 90); e.touch = 0.8; }
    if (e.ai === 'boss' && e.touch <= 0 && d < e.r + P.r + 1.5) { hurtPlayer(e.dmg, e.x, e.y, 200); e.touch = 0.8; }
  }
  if (Math.abs(wx) > 0.1) e.face = wx < 0 ? 1 : 0; else if (e.awake && Math.abs(nx) > 0.2) e.face = nx < 0 ? 1 : 0;
  const tvx = wx * spd, tvy = wy * spd, ddx = tvx - e.vx, ddy = tvy - e.vy, dl = Math.hypot(ddx, ddy), acc = (frozen ? 200 : e.st === 'lunge' || e.st === 'charge' ? 60 : 380) * dt;
  if (dl <= acc) { e.vx = tvx; e.vy = tvy; } else { e.vx += ddx / dl * acc; e.vy += ddy / dl * acc; }
  const sl = moveBody(e, dt);
  if (sl > 130) { hitEnemy(e, (sl - 130) * 0.08, 'phys', { canCrit: false, noChain: true }); burst(e.x, e.y - 2, 5, ['#bbb', '#777'], 40, 0.3); if (e.st === 'charge') { e.st = 'stun'; e.t = 0.9; shake(4); } }
}
function slam(e, rad, dmg, force) { G.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 3, r1: rad, t: 0, max: 0.3, c: '#c8b090' }); burst(e.x, e.y, 16, ['#8a7a60', '#5a4a38', '#c8b090'], 90, 0.5); shake(3); const d = Math.hypot(P.x - e.x, P.y - e.y); if (d < rad + P.r) hurtPlayer(dmg, e.x, e.y, force); for (const p of G.props) { const dd = Math.hypot(p.x - e.x, p.y - e.y); if (dd < rad) { const [nx, ny] = norm(p.x - e.x, p.y - e.y); p.vx += nx * force / p.mass; p.vy += ny * force / p.mass; } } }
function bossAI(e, dt, see, d, nx, ny, mx, my) {
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; text(e.x, e.y - 22, 'ENRAGED', '#ff4040', true); shake(4); }
  e.wx = mx; e.wy = my;
  if (e.st === 'charge') { e.t -= dt; e.wx = e.cx; e.wy = e.cy; if (e.t <= 0) { e.st = 'idle'; e.cd = 1.2; } if (Math.random() < 0.6) burst(e.x, e.y, 1, ['#8a7a60'], 20, 0.3); return; }
  if (e.st === 'stun') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { e.st = 'idle'; e.cd = 0.6; } return; }
  if (e.st === 'wind') { e.t -= dt; e.wx = e.wy = 0; if (e.t <= 0) { const atk = e.next; e.st = 'idle'; e.cd = e.phase === 2 ? 1.3 : 1.9;
    if (atk === 'ring') { const n = e.phase === 2 ? 22 : 14, off = Math.random(); for (let k = 0; k < n; k++) { const a = (k + off) / n * 6.283; G.eproj.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, r: 2, dmg: e.dmg * 0.8, life: 3, c: '#ff4060' }); } shake(2); }
    else if (atk === 'charge') { e.st = 'charge'; e.t = 0.7; e.cx = nx; e.cy = ny; e.vx = nx * 210; e.vy = ny * 210; }
    else if (atk === 'summon') { for (let k = 0; k < (e.phase === 2 ? 3 : 2); k++) { const a = Math.random() * 6.28; const x = e.x + Math.cos(a) * 14, y = e.y + Math.sin(a) * 14; if (!solidP(x, y)) { const s = spawnEnemy('ghoul', x, y); s.awake = true; burst(x, y, 10, ['#6a2a8a', '#ff60ff'], 40, 0.5); } } }
    else { for (let k = -1; k <= 1; k++) { const a = Math.atan2(ny, nx) + k * 0.22; G.eproj.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, r: 2, dmg: e.dmg, life: 2.5, c: '#ff4060' }); } }
  } return; }
  if (e.cd <= 0 && see) { e.next = rnd.pick(['ring', 'charge', 'volley', d > 60 ? 'charge' : 'ring', G.enemies.length < 8 ? 'summon' : 'volley']); e.st = 'wind'; e.t = e.next === 'charge' ? 0.6 : 0.45; }
}
function updateProjectiles(dt) {
  for (const p of G.proj) {
    p.life -= dt; if (p.life <= 0) { if (p.k === 'fireball') boomFire(p); p.dead = true; continue; }
    if (p.k === 'missile') { // light homing
      const t = nearestEnemy(p.x, p.y, 45, e => { const [ex, ey] = norm(e.x - p.x, e.y - p.y); const [vx, vy] = norm(p.vx, p.vy); return ex * vx + ey * vy > 0.55; }, false);
      if (t) { const sp = Math.hypot(p.vx, p.vy), a = Math.atan2(p.vy, p.vx), b = Math.atan2(t.y - 3 - p.y, t.x - p.x); let da = b - a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; const na = a + clamp(da, -5 * dt, 5 * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; }
      if (Math.random() < 0.7) G.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.2, max: 0.2, c: rnd.pick(['#c79bff', '#ffffff', '#8a5ad8']), s: 1 });
    } else if (Math.random() < 0.9) G.parts.push({ x: p.x + rnd.f(-1, 1), y: p.y + rnd.f(-1, 1), vx: rnd.f(-15, 15), vy: rnd.f(-15, 15), life: 0.3, max: 0.3, c: rnd.pick(['#ff8a30', '#ffd040', '#ff4020', '#777']), s: 1 });
    const ox = p.x, oy = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
    if (solidP(p.x, p.y + 4)) { // +4: projectiles fly at chest height; collide with the wall base
      if (p.k === 'fireball') { p.x = ox; p.y = oy; boomFire(p); p.dead = true; continue; }
      if (p.b > 0) { const hx = solidP(p.x, oy + 4), hy = solidP(ox, p.y + 4); if (hx || !hy) p.vx = -p.vx; if (hy || !hx) p.vy = -p.vy; p.x = ox; p.y = oy; p.b--; burst(p.x, p.y, 4, ['#c79bff', '#fff'], 40, 0.2);
        if (p.split && !p.child) { const a = Math.atan2(p.vy, p.vx) + 0.45, sp = Math.hypot(p.vx, p.vy); G.proj.push({ ...p, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, child: true, b: 0, dmg: p.dmg * 0.7 }); }
        continue; }
      p.dead = true; burst(ox, oy, 5, ['#c79bff', '#fff'], 40, 0.25); continue;
    }
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = (e.y - 4) - p.y; if (dx * dx + dy * dy < (e.r + p.r + 1) ** 2) { if (p.k === 'fireball') { boomFire(p); } else { const [nx, ny] = norm(p.vx, p.vy); hitEnemy(e, p.dmg, p.el, { kx: nx, ky: ny, force: 70 }); } p.dead = true; break; } }
    if (p.dead) continue;
    for (const q of G.props) { if (q.dead) continue; const dx = q.x - p.x, dy = (q.y - 3) - p.y; if (dx * dx + dy * dy < (q.r + p.r) ** 2) { if (p.k === 'fireball') boomFire(p); else { const [nx, ny] = norm(p.vx, p.vy); q.vx += nx * 90 / q.mass; q.vy += ny * 90 / q.mass; damageProp(q, p.dmg, false); burst(p.x, p.y, 3, ['#c79bff'], 30, 0.2); } p.dead = true; break; } }
  }
  G.proj = G.proj.filter(p => !p.dead);
  for (const b of G.eproj) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.life <= 0 || solidP(b.x, b.y + 4)) { b.dead = true; burst(b.x, b.y, 3, [b.c], 30, 0.2); continue; }
    if (Math.random() < 0.5) G.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.18, max: 0.18, c: b.c, s: 1 });
    if ((P.x - b.x) ** 2 + (P.y - 4 - b.y) ** 2 < (P.r + b.r) ** 2) { b.dead = true; hurtPlayer(b.dmg, b.x - b.vx, b.y - b.vy, 50); } }
  G.eproj = G.eproj.filter(b => !b.dead);
}
function boomFire(p) { explode(p.x, p.y + 3, p.rad, p.dmg, { src: 'player', force: 230, el: 'fire' }); if (p.dbl) setTimeout(() => { if (G.state === 'play') explode(p.x, p.y + 3, p.rad * 0.8, p.dmg * 0.6, { src: 'player', force: 180, el: 'fire' }); }, 220); }
function updateParticles(dt) { const ps = G.parts; let w = 0; for (let i = 0; i < ps.length; i++) { const p = ps[i]; p.life -= dt; if (p.life <= 0) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; ps[w++] = p; } ps.length = w; }
