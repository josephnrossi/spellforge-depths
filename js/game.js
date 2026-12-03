'use strict';
// Core: state, map + destructible tiles + environment (fire, water, ice, lava), physics, main update.
const G = { state: 'title', paused: false, floor: 1, seed: 1, time: 0, enemies: [], props: [], proj: [], eproj: [], parts: [], pickups: [], texts: [], fx: [], hazards: [], castQueue: [], burning: new Map(), lavaTiles: new Set(), iceWalls: new Set(), shake: 0, hurt: 0, hitFlash: 0, fade: 0, lock: null, lockPart: 'body', lockManual: false, channel: null, perf: { ms: 0, fps: 60, frames: 0 }, stats: { casts: 0, hits: 0, parts: {}, tilesBroken: 0, shocks: 0 } };
let P = null;
const ST = { maxHp: 50, maxMana: 40 };

function newPlayer() {
  return { x: 0, y: 0, vx: 0, vy: 0, r: 3.5, mass: 2, hp: 50, mana: 40, fx: 1, fy: 0, face: 0, inv: 0, cds: {}, cdMax: {}, flash: {}, level: 1, xp: 0, statPts: 0, skillPts: 0, base: { int: 10, vit: 10, dex: 10 }, skills: { missile: 1, blink: 1 }, equip: {}, bag: [], gold: 0, kills: 0, deepest: 1, anim: 0, moving: 0, potions: { hp: 2, mp: 1 }, potCd: 0, burn: 0, slow: 0, stepT: 0 };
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
    partPower: 1 + (s.partPower || 0) / 100 + 0.25 * sk('weakspot'), headDmg: (s.headDmg || 0) / 100,
    powers: new Set(SLOTS.map(sl => P.equip[sl] && P.equip[sl].power).filter(Boolean)),
  });
  P.hp = Math.min(P.hp, ST.maxHp); P.mana = Math.min(P.mana, ST.maxMana);
}
const rank = id => sk(id) ? sk(id) + (id === 'blink' ? 0 : ST.splvl) : 0;
const rankMult = id => 1 + 0.25 * (rank(id) - 1);

// ---------- map / tiles ----------
let M = null, mapCanvas = null, mapCtx = null, fogCanvas = null, fogCtx = null, seen = null, flow = null, flowAt = -1, flowT = 0;
const tileAt = (tx, ty) => tx < 0 || ty < 0 || tx >= M.W || ty >= M.H ? T.WALL : M.t[ty * M.W + tx];
const solidT = (tx, ty, float) => { const v = tileAt(tx, ty); return SOLID_BODY[v] && !(float && v === T.WATER); };
const solidP = (x, y) => solidT(Math.floor(x / TILE), Math.floor(y / TILE));
const projSolidP = (x, y) => SOLID_PROJ[tileAt(Math.floor(x / TILE), Math.floor(y / TILE))];
const opaqueP = (x, y) => OPAQUE[tileAt(Math.floor(x / TILE), Math.floor(y / TILE))];
const tileUnder = b => tileAt(Math.floor(b.x / TILE), Math.floor(b.y / TILE));
function los(ax, ay, bx, by) { const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 3); for (let i = 1; i < n; i++) { if (opaqueP(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; } return true; }
function rayLen(x, y, dx, dy, max, r = 1.5, solid = solidP) { let l = 0; while (l < max) { const nl = l + 1.5; const px = x + dx * nl, py = y + dy * nl; if (solid(px + r * Math.sign(dx), py) || solid(px, py + r * Math.sign(dy))) break; l = nl; } return l; }
const isBorder = i => { const x = i % M.W, y = (i / M.W) | 0; return x === 0 || y === 0 || x === M.W - 1 || y === M.H - 1; };
function th(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 1442695041 + G.seed * 31) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function drawTileAt(x, y) {
  const c = mapCtx, W = M.W, i = y * W + x, v = M.t[i], px = x * TILE, py = y * TILE, cave = M.style === 'cave';
  const floorBase = () => {
    const cols = cave ? ['#2c2a24', '#302d26', '#28261f'] : ['#262131', '#2a2436', '#231e2d']; c.fillStyle = cols[(th(x, y) * 3) | 0]; c.fillRect(px, py, TILE, TILE);
    if (!cave && (x + y) % 2 === 0) { c.fillStyle = 'rgba(255,255,255,0.025)'; c.fillRect(px, py, TILE, TILE); }
    if (!cave) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(px, py + 7, 8, 1); c.fillRect(px + 7, py, 1, 8); }
    for (let k = 0; k < 2; k++) { c.fillStyle = th(x, y, k + 1) < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)'; c.fillRect(px + ((th(x, y, k + 3) * 8) | 0), py + ((th(x, y, k + 5) * 8) | 0), 1, 1); }
    if (M.ash[i]) { c.fillStyle = 'rgba(8,6,6,0.55)'; c.fillRect(px, py, 8, 8); c.fillStyle = '#4a4440'; c.fillRect(px + ((th(x, y, 9) * 7) | 0), py + ((th(x, y, 10) * 7) | 0), 1, 1); c.fillRect(px + ((th(x, y, 11) * 7) | 0), py + ((th(x, y, 12) * 7) | 0), 1, 1); }
    if (M.rubble[i]) { c.fillStyle = 'rgba(120,110,130,0.35)'; c.fillRect(px + 1, py + 5, 2, 1); c.fillRect(px + 5, py + 2, 2, 1); c.fillRect(px + 4, py + 6, 1, 1); }
    if (y > 0 && OPAQUE[M.t[i - W]] && M.t[i - W] !== T.PILLAR && M.t[i - W] !== T.DOOR) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(px, py, 8, 2); }
  };
  const cracks = () => { const hp = M.hp[i], mx = TILE_HP[v]; if (!isFinite(hp) || hp > mx * 0.6) return; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(px + 2, py + 1, 1, 3); c.fillRect(px + 3, py + 3, 2, 1); c.fillRect(px + 5, py + 4, 1, 3); if (hp < mx * 0.3) { c.fillRect(px + 1, py + 5, 2, 1); c.fillRect(px + 6, py + 1, 1, 2); } };
  if (v === T.WALL || v === T.WEAK) {
    const below = y + 1 < M.H && !OPAQUE[M.t[i + W]];
    if (below) {
      c.fillStyle = cave ? '#4a4032' : '#463a5a'; c.fillRect(px, py, TILE, TILE); c.fillStyle = cave ? '#5e523f' : '#5c4c76'; c.fillRect(px, py, TILE, 2);
      c.fillStyle = 'rgba(0,0,0,0.3)'; if (!cave) { c.fillRect(px, py + 4, 8, 1); c.fillRect(px + ((y % 2) ? 3 : 6), py + 2, 1, 2); c.fillRect(px + ((y % 2) ? 6 : 2), py + 5, 1, 3); } else c.fillRect(px + ((th(x, y, 7) * 6) | 0), py + 3 + ((th(x, y, 8) * 3) | 0), 2, 1);
    } else { c.fillStyle = cave ? '#15120d' : '#120e18'; c.fillRect(px, py, TILE, TILE); c.fillStyle = 'rgba(255,255,255,0.03)'; c.fillRect(px + ((th(x, y, 7) * 6) | 0), py + ((th(x, y, 8) * 6) | 0), 2, 1); }
    if (v === T.WEAK) { // cracked bricks: a visible hint that it can be blasted
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(px + 2, py + 1, 1, 2); c.fillRect(px + 3, py + 3, 1, 2); c.fillRect(px + 4, py + 5, 1, 2); c.fillRect(px + 5, py + 2, 2, 1);
      c.fillStyle = 'rgba(255,220,180,0.18)'; c.fillRect(px + 1, py + 6, 2, 1); c.fillRect(px + 6, py + 5, 1, 1);
    }
    cracks();
  } else if (v === T.PILLAR) {
    floorBase(); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(px + 1, py + 6, 7, 2);
    c.fillStyle = cave ? '#5e523f' : '#5c4c76'; c.fillRect(px + 1, py - 1, 6, 2); c.fillStyle = cave ? '#4a4032' : '#463a5a'; c.fillRect(px + 1, py + 1, 6, 6); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(px + 2, py + 1, 1, 6); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(px + 6, py + 1, 1, 6); cracks();
  } else if (v === T.DOOR) {
    floorBase(); c.fillStyle = '#6a4422'; c.fillRect(px, py, 8, 8); c.fillStyle = '#4a2c14'; for (let k = 1; k < 8; k += 2) c.fillRect(px + k, py, 1, 8); c.fillStyle = '#2a2a2a'; c.fillRect(px, py + 2, 8, 1); c.fillRect(px, py + 5, 8, 1); c.fillStyle = '#c8a040'; c.fillRect(px + 6, py + 4, 1, 1); cracks();
  } else if (v === T.WATER) {
    c.fillStyle = '#18345e'; c.fillRect(px, py, 8, 8); c.fillStyle = '#21467a'; c.fillRect(px + ((th(x, y, 2) * 5) | 0), py + ((th(x, y, 3) * 7) | 0), 3, 1);
    if (y > 0 && M.t[i - W] !== T.WATER) { c.fillStyle = 'rgba(160,210,255,0.35)'; c.fillRect(px, py, 8, 1); }
  } else if (v === T.ICE) {
    c.fillStyle = '#8fcde8'; c.fillRect(px, py, 8, 8); c.fillStyle = '#c6efff'; c.fillRect(px + 1, py + 1, 2, 1); c.fillRect(px + 4, py + 4, 3, 1); c.fillRect(px + ((th(x, y, 4) * 6) | 0), py + 6, 1, 1); c.fillStyle = 'rgba(40,90,130,0.35)'; c.fillRect(px + 2, py + 5, 1, 2); c.fillRect(px + 6, py + 1, 1, 2);
  } else if (v === T.GRASS) {
    floorBase(); for (let k = 0; k < 5; k++) { const gx = px + ((th(x, y, 20 + k) * 7) | 0), gy = py + 1 + ((th(x, y, 30 + k) * 6) | 0); c.fillStyle = k % 2 ? '#3a7a30' : '#5aa040'; c.fillRect(gx, gy, 1, 2); c.fillRect(gx + 1, gy + 1, 1, 1); }
  } else if (v === T.WEB) {
    floorBase(); c.fillStyle = 'rgba(230,230,240,0.45)'; for (let k = 0; k < 8; k++) { c.fillRect(px + k, py + k, 1, 1); c.fillRect(px + 7 - k, py + k, 1, 1); } c.fillRect(px, py + 4, 8, 1); c.fillRect(px + 4, py, 1, 8);
  } else if (v === T.LAVA) {
    c.fillStyle = '#4a0c06'; c.fillRect(px, py, 8, 8); c.fillStyle = '#c83a10'; c.fillRect(px + 1, py + ((th(x, y, 5) * 6) | 0), 5, 1); c.fillRect(px + ((th(x, y, 6) * 6) | 0), py + 1, 1, 5); c.fillStyle = '#ff9a30'; c.fillRect(px + 3, py + 3, 2, 2);
  } else if (v === T.ICEWALL) {
    floorBase(); c.fillStyle = '#5ab0d8'; c.fillRect(px, py, 8, 8); c.fillStyle = '#a8e4ff'; c.fillRect(px, py, 8, 2); c.fillRect(px + 1, py + 3, 1, 3); c.fillStyle = '#ffffff'; c.fillRect(px + 2, py + 1, 2, 1); c.fillStyle = 'rgba(20,60,100,0.4)'; c.fillRect(px, py + 7, 8, 1); cracks();
  } else if (v === T.STAIRS) {
    floorBase(); c.fillStyle = '#0a0810'; c.fillRect(px - 1 + 1, py, 8, 8); for (let k = 0; k < 4; k++) { c.fillStyle = ['#6a5a80', '#4e4262', '#352c45', '#211a2c'][k]; c.fillRect(px, py + k * 2, 8 - k, 2); }
  } else floorBase();
}
function redrawAround(x, y) { for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const a = x + k, b = y + j; if (a >= 0 && b >= 0 && a < M.W && b < M.H) drawTileAt(a, b); } }
function buildMapCanvas() {
  const { W, H } = M; mapCanvas = mkCanvas(W * TILE, H * TILE); mapCtx = mapCanvas.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTileAt(x, y);
  fogCanvas = mkCanvas(W, H); fogCtx = fogCanvas.getContext('2d'); fogCtx.fillStyle = '#000'; fogCtx.fillRect(0, 0, W, H); seen = new Uint8Array(W * H);
}
function decal(x, y, r, color) { const c = mapCtx; c.fillStyle = color; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, d = Math.random() * r * 0.6; const s = Math.max(1, r * (0.4 + Math.random() * 0.5)) | 0; c.fillRect((x + Math.cos(a) * d - s / 2) | 0, (y + Math.sin(a) * d - s / 2) | 0, s, s); } }
function setTile(i, v) { M.t[i] = v; M.hp[i] = isBorder(i) ? Infinity : TILE_HP[v] || 0; redrawAround(i % M.W, (i / M.W) | 0); flowAt = -1; lastRevealTile = -1; }
function forTilesIn(x, y, rad, fn) { const r = Math.ceil(rad / TILE) + 1, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { const a = tx + k, b = ty + j; if (a < 0 || b < 0 || a >= M.W || b >= M.H) continue; const d = Math.hypot(a * TILE + 4 - x, b * TILE + 4 - y); if (d <= rad) fn(b * M.W + a, d, a, b); } }
const bodyOnTile = i => { const x = (i % M.W) * TILE, y = ((i / M.W) | 0) * TILE; const on = b => b.x + b.r > x && b.x - b.r < x + TILE && b.y + b.r > y && b.y - b.r < y + TILE; return on(P) || G.enemies.some(e => !e.dead && on(e)); };

function damageTile(i, dmg, el) {
  const v = M.t[i]; if (el === 'fire' && FLAMMABLE[v]) igniteTile(i); if (el === 'frost') freezeTile(i);
  if (!TILE_HP[v] || isBorder(i)) return false;
  if (v === T.ICEWALL && el === 'fire') dmg *= 3;
  const before = M.hp[i]; M.hp[i] -= dmg; const x = i % M.W, y = (i / M.W) | 0;
  burst(x * TILE + 4, y * TILE + 4, 3, v === T.DOOR ? ['#6a4422', '#9a6a32'] : v === T.ICEWALL ? ['#bff4ff', '#fff'] : ['#7a6a8a', '#4a3f5c'], 40, 0.3);
  if (M.hp[i] <= 0) { breakTile(i); return true; }
  if (before > TILE_HP[v] * 0.6 && M.hp[i] <= TILE_HP[v] * 0.6 || before > TILE_HP[v] * 0.3 && M.hp[i] <= TILE_HP[v] * 0.3) redrawAround(x, y);
  Sound.play('chip'); return false;
}
function breakTile(i) {
  const v = M.t[i], x = i % M.W, y = (i / M.W) | 0, cx = x * TILE + 4, cy = y * TILE + 4; G.stats.tilesBroken++;
  if (v === T.DOOR) { burst(cx, cy, 14, ['#6a4422', '#9a6a32', '#3a2410'], 70, 0.6); M.ash[i] = G.burning.has(i) ? 1 : 0; setTile(i, T.FLOOR); Sound.play('chip'); return; }
  if (v === T.ICEWALL) { burst(cx, cy, 16, ['#bff4ff', '#ffffff', '#5ab0d8'], 80, 0.6); G.iceWalls.delete(i); setTile(i, T.ICE); Sound.play('shatter'); return; }
  M.rubble[i] = 1; setTile(i, T.FLOOR);
  burst(cx, cy, 22, ['#7a6a8a', '#4a3f5c', '#a090b0', '#2a2234'], 90, 0.8, 2); shake(2.5); Sound.play('wall');
  for (let k = 0; k < (v === T.PILLAR ? 4 : 3); k++) spawnProp('rubble', cx + rnd.f(-3, 3), cy + rnd.f(-3, 3), rnd.f(-90, 90), rnd.f(-90, 90));
  if (M.secretTiles && M.secretTiles.has(i)) { M.secretTiles.delete(i); text(cx, cy - 10, 'SECRET ROOM!', '#ffd84a', true); UI.toast('You blasted open a secret room'); Sound.play('loot', 'rare'); }
  lastRevealTile = -1; reveal();
}
function igniteTile(i) { const v = M.t[i]; if (!FLAMMABLE[v] || G.burning.has(i)) return; G.burning.set(i, v === T.DOOR ? 3 : v === T.WEB ? 1.2 : 2.2); Sound.play('ignite'); }
function freezeTile(i) {
  const v = M.t[i]; if (v === T.WATER) { setTile(i, T.ICE); burst((i % M.W) * TILE + 4, ((i / M.W) | 0) * TILE + 4, 3, ['#bff4ff', '#fff'], 20, 0.3); Sound.play('freeze'); return true; }
  if (v === T.LAVA) { G.lavaTiles.delete(i); M.lavaT[i] = 0; M.ash[i] = 1; setTile(i, T.FLOOR); burst((i % M.W) * TILE + 4, ((i / M.W) | 0) * TILE + 4, 6, ['#888', '#ccc', '#555'], 30, 0.6); Sound.play('sizzle'); return true; }
  if (G.burning.has(i)) { G.burning.delete(i); return true; } return false;
}
function meltTile(i) { const v = M.t[i]; if (v === T.ICE && !bodyOnTile(i)) { setTile(i, T.WATER); return true; } if (v === T.ICEWALL) { breakTile(i); return true; } return false; }
function makeLava(i, dur) { const v = M.t[i]; if (v === T.STAIRS || isBorder(i)) return; if (OPAQUE[v] || v === T.ICEWALL) { damageTile(i, 30, 'fire'); return; } if (v === T.WATER || v === T.ICE) { setTile(i, T.FLOOR); burst((i % M.W) * TILE + 4, ((i / M.W) | 0) * TILE + 4, 6, ['#ddd', '#aaa'], 30, 0.6); Sound.play('sizzle'); return; } setTile(i, T.LAVA); M.lavaT[i] = dur; G.lavaTiles.add(i); G.burning.delete(i); }
function makeIceWall(i, dur) { const v = M.t[i]; if (!(v === T.FLOOR || v === T.GRASS || v === T.WEB || v === T.ICE) || bodyOnTile(i)) return false; setTile(i, T.ICEWALL); M.iceT[i] = dur; G.iceWalls.add(i); return true; }
// lightning conducts through connected water: everything standing next to the pool gets shocked
function shockWater(x, y, dmg) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); let seed = -1;
  for (let j = -1; j <= 1 && seed < 0; j++) for (let k = -1; k <= 1; k++) if (tileAt(tx + k, ty + j) === T.WATER) { seed = (ty + j) * M.W + tx + k; break; }
  if (seed < 0) return 0;
  const set = new Set([seed]), q = [seed]; while (q.length && set.size < 260) { const i = q.pop(); for (const j of [i - 1, i + 1, i - M.W, i + M.W]) if (j >= 0 && j < M.t.length && M.t[j] === T.WATER && !set.has(j)) { set.add(j); q.push(j); } }
  let n = 0; G.stats.shocks++;
  for (const e of G.enemies) { if (e.dead) continue; const ex = Math.floor(e.x / TILE), ey = Math.floor(e.y / TILE); let wet = false; for (let j = -1; j <= 1 && !wet; j++) for (let k = -1; k <= 1; k++) if (set.has((ey + j) * M.W + ex + k)) { wet = true; break; } if (wet) { hitEnemy(e, dmg * 0.6 * (1 + 0.2 * sk('conductor')), 'lightning', { noChain: true, canCrit: false, noWater: true }); n++; } }
  const arr = [...set]; for (let k = 0; k < Math.min(26, arr.length); k++) { const i = arr[(Math.random() * arr.length) | 0]; const px = (i % M.W) * TILE + 4, py = ((i / M.W) | 0) * TILE + 4; G.parts.push({ x: px + rnd.f(-3, 3), y: py + rnd.f(-3, 3), vx: rnd.f(-20, 20), vy: rnd.f(-20, 20), life: 0.3, max: 0.3, c: k % 2 ? '#fff27a' : '#ffffff', s: 1 }); }
  G.fx.push({ k: 'shock', tiles: arr.slice(0, 200), t: 0, max: 0.45 });
  for (let k = 0; k < Math.min(7, arr.length); k++) { const a = arr[(Math.random() * arr.length) | 0], b = arr[(Math.random() * arr.length) | 0]; G.fx.push({ k: 'bolt', pts: jag((a % M.W) * TILE + 4, ((a / M.W) | 0) * TILE + 4, (b % M.W) * TILE + 4, ((b / M.W) | 0) * TILE + 4), t: 0, max: 0.3, thin: k > 1 }); }
  Sound.play('zap'); return n;
}
let envAcc = 0;
function envTick(dt) {
  const fm = 1 + 0.15 * (G.floor - 1);
  for (const [i, left] of [...G.burning]) {
    const x = i % M.W, y = (i / M.W) | 0, cx = x * TILE + 4, cy = y * TILE + 4; const nl = left - dt;
    if (Math.abs(P.x - cx) < 5 + P.r && Math.abs(P.y - cy) < 5 + P.r) { hurtPlayer(3 * fm, cx, cy, 0, true); P.burn = Math.max(P.burn, 1.5); }
    for (const e of G.enemies) if (!e.dead && Math.abs(e.x - cx) < 5 + e.r && Math.abs(e.y - cy) < 5 + e.r) { e.burn = Math.max(e.burn, 2); e.burnDps = Math.max(e.burnDps, 3 * fm); }
    for (const p of G.props) if (!p.dead && Math.hypot(p.x - cx, p.y - cy) < 8) { if (p.kind === 'barrel' && !p.fuse) p.fuse = 0.4; else if (p.wood) p.burn = Math.max(p.burn, 1.5); }
    for (const j of [i - 1, i + 1, i - M.W, i + M.W]) if (j >= 0 && j < M.t.length && FLAMMABLE[M.t[j]] && !G.burning.has(j) && Math.random() < (M.t[j] === T.GRASS ? 0.35 : 0.2)) igniteTile(j);
    if (nl <= 0) { G.burning.delete(i); M.ash[i] = 1; setTile(i, T.FLOOR); } else G.burning.set(i, nl);
  }
  for (const i of [...G.lavaTiles]) {
    M.lavaT[i] -= dt; const x = i % M.W, y = (i / M.W) | 0, cx = x * TILE + 4, cy = y * TILE + 4;
    if (Math.abs(P.x - cx) < 4 + P.r * 0.5 && Math.abs(P.y - cy) < 4 + P.r * 0.5) { hurtPlayer(5 * fm, cx, cy, 0, true); P.burn = Math.max(P.burn, 2); }
    for (const e of G.enemies) if (!e.dead && e.type !== 'wyrm' && Math.abs(e.x - cx) < 4 + e.r * 0.5 && Math.abs(e.y - cy) < 4 + e.r * 0.5) { e.burn = Math.max(e.burn, 2); e.burnDps = Math.max(e.burnDps, 5 * fm); }
    for (const j of [i - 1, i + 1, i - M.W, i + M.W]) if (j >= 0 && j < M.t.length && FLAMMABLE[M.t[j]] && Math.random() < 0.05) igniteTile(j);
    if (M.lavaT[i] <= 0) { G.lavaTiles.delete(i); M.ash[i] = 1; setTile(i, T.FLOOR); }
  }
  for (const i of [...G.iceWalls]) { M.iceT[i] -= dt; if (M.iceT[i] <= 0) { G.iceWalls.delete(i); if (M.t[i] === T.ICEWALL) setTile(i, T.ICE); } }
}

let lastRevealTile = -1;
function reveal() {
  const tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE), key = ty * M.W + tx; if (key === lastRevealTile) return; lastRevealTile = key;
  const R = 9;
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
    if (x < 0 || y < 0 || x >= M.W || y >= M.H) continue; const i = y * M.W + x; if (seen[i]) continue;
    if ((x - tx) ** 2 + (y - ty) ** 2 > R * R) continue;
    const op = (a, b) => OPAQUE[tileAt(a, b)];
    if (los(P.x, P.y, x * TILE + 4, y * TILE + 4) || (op(x, y) && [[0, 1], [1, 0], [-1, 0], [0, -1]].some(([a, b]) => !op(x + a, y + b) && los(P.x, P.y, (x + a) * TILE + 4, (y + b) * TILE + 4)))) { seen[i] = 1; fogCtx.clearRect(x, y, 1, 1); }
  }
}
const passable = i => !SOLID_BODY[M.t[i]] || M.t[i] === T.DOOR;
function computeFlow() {
  const { W, H } = M; const tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE), s = ty * W + tx; if (s === flowAt && G.time - flowT < 1) return; flowAt = s; flowT = G.time;
  if (!flow || flow.length !== W * H) flow = new Int16Array(W * H); flow.fill(-1); const q = new Int32Array(W * H); let h = 0, n = 0; q[n++] = s; flow[s] = 0;
  while (h < n) { const i = q[h++]; const d = flow[i]; if (d > 60) continue; const x = i % W; const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]; for (const j of nb) if (j >= 0 && j < W * H && passable(j) && flow[j] < 0) { flow[j] = d + 1; q[n++] = j; } }
}
function flowDir(e) {
  const { W } = M; const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE); const i = ty * W + tx; let best = flow[i] < 0 ? 9999 : flow[i], bx = null, by = null;
  const blocked = (a, b) => { const v = tileAt(a, b); return SOLID_BODY[v] && v !== T.DOOR && !(e.d.float && v === T.WATER); };
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = tx + a, y = ty + b; if (blocked(x, y)) continue; if (a && b && (blocked(tx + a, ty) || blocked(tx, ty + b))) continue;
    const v = flow[y * W + x]; if (v >= 0 && v < best) { best = v; bx = x; by = y; }
  }
  if (bx === null) return null; return norm(bx * TILE + 4 - e.x, by * TILE + 4 - e.y);
}

// ---------- floor setup ----------
const PROP_DEF = { crate: { r: 3.6, mass: 2.2, hp: 8, wood: true }, barrel: { r: 3.6, mass: 1.6, hp: 5 }, shelf: { r: 3.8, mass: 4, hp: 12, wood: true }, chest: { r: 3.8, mass: 5, hp: 10 }, rubble: { r: 2.2, mass: 0.9, hp: Infinity } };
function spawnProp(kind, x, y, vx = 0, vy = 0) {
  const d = PROP_DEF[kind]; const p = { kind, x, y, vx, vy, r: d.r, mass: d.mass, hp: d.hp, wood: !!d.wood, fuse: 0, burn: 0, rest: kind === 'rubble' ? 0.3 : 0.45, seed: Math.random() };
  G.props.push(p);
  if (kind === 'rubble') { const rb = G.props.filter(q => q.kind === 'rubble'); if (rb.length > 50) rb[0].dead = true; }
  return p;
}
function enterFloor(n, fresh) {
  G.floor = n; P.deepest = Math.max(P.deepest, n);
  M = genFloor(G.seed, n); const N = M.W * M.H;
  M.hp = new Float32Array(N); M.ash = new Uint8Array(N); M.rubble = new Uint8Array(N); M.lavaT = new Float32Array(N); M.iceT = new Float32Array(N);
  for (let i = 0; i < N; i++) M.hp[i] = isBorder(i) ? Infinity : TILE_HP[M.t[i]] || 0;
  M.secretTiles = new Set(); for (const s of M.secrets) { const [x, y] = s.wall; for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) { const i = (y + b) * M.W + x + a; if (M.t[i] === T.WEAK) M.secretTiles.add(i); } }
  G.burning = new Map(); G.lavaTiles = new Set(); G.iceWalls = new Set(); G.hazards = [];
  buildMapCanvas(); flow = null; flowAt = -1; lastRevealTile = -1;
  G.enemies = []; G.props = []; G.proj = []; G.eproj = []; G.parts = []; G.pickups = []; G.texts = []; G.fx = []; G.castQueue = []; G.lock = null; G.lockManual = false; G.lockPart = 'body'; stopChannel();
  P.x = M.start.x * TILE + 4; P.y = M.start.y * TILE + 4; P.vx = P.vy = 0; P.burn = 0; P.slow = 0;
  for (const s of M.enemies) spawnEnemy(s.type, s.x * TILE + 4, s.y * TILE + 4);
  for (const p of M.props) spawnProp(p.type, p.x * TILE + 4, p.y * TILE + 4);
  G.merchant = M.merchant ? { x: M.merchant.x * TILE + 4, y: M.merchant.y * TILE + 4 } : null; G.shop = makeShopStock(n);
  G.bossAlive = !!M.boss; G.cam = { x: P.x, y: P.y };
  reveal(); recalc(); if (fresh) { P.hp = ST.maxHp; P.mana = ST.maxMana; }
  UI.banner(`Floor ${n}`, M.boss ? `⚠ ${ENEMIES[M.boss].name} guards the stairs` : (M.style === 'cave' ? 'Twisting Caverns · the merchant is nearby' : 'Forgotten Crypts · the merchant is nearby'));
  save();
}
function spawnEnemy(type, x, y) {
  const d = ENEMIES[type], f = G.floor, hpM = 1 + 0.3 * (f - 1), dmM = 1 + 0.16 * (f - 1);
  const e = { type, d, x, y, vx: 0, vy: 0, r: d.r, mass: d.mass, hp: d.hp * hpM, maxHp: d.hp * hpM, dmg: d.dmg * dmM, speed: d.speed * rnd.f(0.9, 1.1), ai: d.ai, st: 'idle', t: 0, cd: rnd.f(0.5, 1.5), touch: 0, flash: 0, burn: 0, burnDps: 0, chill: 0, freeze: 0, stacks: 0, stackT: 0, awake: false, face: 0, anim: Math.random() * 4, rest: 0.25, fuse: 0, phase: 1, daze: 0, cripple: 0, weak: 0, pdmg: {}, pflash: null, coreOpen: 0, float: !!d.float };
  if (d.boss) { const tier = Math.floor(f / 3); e.hp = e.maxHp = d.hp * (1 + 0.35 * (tier - 1)) * (1 + 0.1 * Math.max(0, f - 3)); e.dmg = d.dmg * dmM; }
  G.enemies.push(e); return e;
}

// ---------- particles / fx ----------
function burst(x, y, n, cols, sp = 60, life = 0.5, size = 1) { if (G.parts.length > 600) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = sp * (0.3 + Math.random() * 0.7); G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.5), max: life, c: cols[(Math.random() * cols.length) | 0], s: size }); } }
function text(x, y, s, c, big, small) { G.texts.push({ x, y, s, c, t: 0, big, small }); if (G.texts.length > 40) G.texts.shift(); }
function shake(a) { if (!Settings.shake) a *= 0.25; G.shake = Math.min(6, Math.max(G.shake, a)); }
let lastBuzz = 0;
function buzz(ms) { const n = performance.now(); if (n - lastBuzz > 60 && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } lastBuzz = n; } }
const EL_COL = { fire: '#ff8a30', frost: '#9fe8ff', lightning: '#fff27a', arcane: '#d9b0ff', phys: '#ffffff' };
function jag(x0, y0, x1, y1) { const pts = [[x0, y0]]; const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let i = 1; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t + rnd.f(-3, 3), y0 + (y1 - y0) * t + rnd.f(-3, 3)]); } pts.push([x1, y1]); return pts; }

// ---------- physics ----------
function tileCollide(b) {
  const r = b.r; let hit = false; const x0 = Math.floor((b.x - r) / TILE), x1 = Math.floor((b.x + r) / TILE), y0 = Math.floor((b.y - r) / TILE), y1 = Math.floor((b.y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = tileAt(tx, ty); if (!SOLID_BODY[v] || (b.float && v === T.WATER)) continue;
    if (v === T.DOOR && (b === P || b.d)) { openDoor(ty * M.W + tx); continue; } // walking into a door opens it
    const rx = tx * TILE, ry = ty * TILE;
    const cx = clamp(b.x, rx, rx + TILE), cy = clamp(b.y, ry, ry + TILE); let dx = b.x - cx, dy = b.y - cy; const d2 = dx * dx + dy * dy; if (d2 >= r * r) continue;
    let d = Math.sqrt(d2), nx, ny; if (d < 1e-4) { const l = b.x - rx, rr = rx + TILE - b.x, t = b.y - ry, bb = ry + TILE - b.y, m = Math.min(l, rr, t, bb); nx = m === l ? -1 : m === rr ? 1 : 0; ny = m === t ? -1 : m === bb ? 1 : 0; if (nx && ny) ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
    b.x += nx * (r - d); b.y += ny * (r - d); const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { if (-vn > (hit || 0)) { hit = -vn; b.hitTile = ty * M.W + tx; } const e = b.rest || 0; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
  }
  return hit;
}
function openDoor(i) { if (M.t[i] !== T.DOOR) return; G.burning.delete(i); setTile(i, T.FLOOR); const x = (i % M.W) * TILE + 4, y = ((i / M.W) | 0) * TILE + 4; burst(x, y, 6, ['#6a4422', '#9a6a32'], 30, 0.4); Sound.play('chip'); lastRevealTile = -1; }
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
      if (-rv > 110) { const dmg = (-rv - 110) * 0.05; for (const [x, y] of [[a, b], [b, a]]) { if (x === P) continue; if (x.d) { if (y !== P) { x.hp -= dmg * ST.dmg; x.flash = 0.08; x.awake = true; if (x.hp <= 0) killEnemy(x); } } else if (x.kind) damageProp(x, dmg, false); } burst((a.x + b.x) / 2, (a.y + b.y) / 2 - 2, 4, ['#ffffff', '#cccccc'], 40, 0.25); Sound.play('hit', 'phys'); }
    } } }
}

// ---------- main update ----------
function update(dt) {
  G.time += dt; Input.poll(dt);
  if (G.state !== 'play' || G.paused) { updateParticles(dt); return; }
  // player movement: analog target velocity with acceleration / deceleration; tiles change the feel (ice slides, webs slow)
  const under = tileUnder(P), m = Input.move; P.slow = Math.max(0, P.slow - dt);
  const spd = ST.move * (under === T.WEB ? 0.55 : 1) * (P.slow > 0 ? 0.6 : 1) * (G.channel ? 0.75 : 1);
  const tvx = m.x * spd, tvy = m.y * spd;
  const dvx = tvx - P.vx, dvy = tvy - P.vy, dl = Math.hypot(dvx, dvy); const acc = (m.m > 0.05 ? 950 : 1200) * (under === T.ICE ? 0.18 : 1) * dt;
  if (dl <= acc) { P.vx = tvx; P.vy = tvy; } else { P.vx += dvx / dl * acc; P.vy += dvy / dl * acc; }
  if (m.m > 0.05 && !Input.aiming()) { P.fx = m.x / m.m; P.fy = m.y / m.m; if (Math.abs(m.x) > 0.1 && !G.lock) P.face = m.x < 0 ? 1 : 0; }
  if (G.lock && !G.lock.dead) { const dx = G.lock.x - P.x; if (Math.abs(dx) > 3) P.face = dx < 0 ? 1 : 0; }
  moveBody(P, dt); P.moving = Math.hypot(P.vx, P.vy) > 8; if (P.moving) { P.anim += dt * Math.hypot(P.vx, P.vy) / 14; P.stepT += dt; if (P.stepT > 0.3) { P.stepT = 0; Sound.play('step'); } }
  P.inv -= dt; P.castAnim = (P.castAnim || 0) - dt; P.potCd = Math.max(0, P.potCd - dt); for (const k in P.cds) P.cds[k] = Math.max(0, P.cds[k] - dt); for (const k in P.flash) P.flash[k] -= dt;
  if (P.burn > 0) { P.burn -= dt; if (Math.random() < 0.4) G.parts.push({ x: P.x + rnd.f(-2, 2), y: P.y - rnd.f(2, 8), vx: 0, vy: -25, life: 0.3, max: 0.3, c: rnd.pick(['#ff8a30', '#ffd040']), s: 1 }); P.burnTick = (P.burnTick || 0) + dt; if (P.burnTick > 0.5) { P.burnTick = 0; hurtPlayer(1.5 * (1 + 0.15 * (G.floor - 1)), P.x, P.y, 0, true); } }
  P.mana = Math.min(ST.maxMana, P.mana + ST.regen * dt * (G.channel ? 0.25 : 1)); P.hp = Math.min(ST.maxHp, P.hp + 0.4 * dt);
  for (let i = 0; i < G.castQueue.length; i++) { const q = G.castQueue[i]; q.t += dt; if (canCast(q.id)) { castSpell(q.id, q.dir); G.castQueue.splice(i--, 1); } else if (q.t > 0.45) G.castQueue.splice(i--, 1); }
  reveal(); computeFlow(); updateLock(dt); updateChannel(dt);
  envAcc += dt; while (envAcc >= 0.2) { envAcc -= 0.2; envTick(0.2); }
  for (const e of G.enemies) if (!e.dead) updateEnemy(e, dt);
  for (const p of G.props) { if (p.dead) continue; const ice = tileUnder(p) === T.ICE; const s = Math.hypot(p.vx, p.vy); if (s > 0) { const f = Math.max(0, s - (ice ? 50 : 260) * dt) / s; p.vx *= f; p.vy *= f; }
    const slam = moveBody(p, dt); if (slam > 140 && p.kind !== 'rubble') { damageProp(p, (slam - 140) * 0.05, false); burst(p.x, p.y, 3, ['#9a6a32'], 30, 0.3); }
    if (slam > 170 && p.hitTile !== undefined) damageTile(p.hitTile, (slam - 170) * 0.15, 'phys');
    p.flash = (p.flash || 0) - dt;
    if (p.burn > 0) { p.burn -= dt; if (Math.random() < 0.4) G.parts.push({ x: p.x + rnd.f(-3, 3), y: p.y - 4, vx: 0, vy: -20, life: 0.4, max: 0.4, c: rnd.pick(['#ff8a30', '#ffd040']), s: 1 }); if (p.burn <= 0) breakProp(p); }
    if (p.fuse > 0) { p.fuse -= dt; if (Math.random() < 0.6) G.parts.push({ x: p.x, y: p.y - 7, vx: rnd.f(-10, 10), vy: -30, life: 0.3, max: 0.3, c: '#ffd040', s: 1 }); if (p.fuse <= 0) { p.dead = true; explode(p.x, p.y, 28, 22 * (1 + 0.2 * (G.floor - 1)), { src: 'barrel', force: 300 }); } }
  }
  bodyCollisions(); updateHazards(dt);
  updateProjectiles(dt); updateParticles(dt);
  for (const k of G.pickups) { k.t += dt; if (k.dead) continue; const d = Math.hypot(k.x - P.x, k.y - P.y);
    if (k.kind !== 'item' && d < 22) { k.x += (P.x - k.x) * Math.min(1, dt * 8); k.y += (P.y - k.y) * Math.min(1, dt * 8); }
    if (d < 7) { if (k.kind === 'orb') { P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.22); P.mana = Math.min(ST.maxMana, P.mana + ST.maxMana * 0.15); text(P.x, P.y - 12, '+life', '#ff7070'); k.dead = true; burst(k.x, k.y, 8, ['#ff4040', '#ff9090'], 40, 0.4); Sound.play('potion'); }
      else if (k.kind === 'gold') { P.gold += k.v; k.dead = true; text(P.x, P.y - 12, '+' + k.v + 'g', '#ffd84a'); Sound.play('gold'); }
      else if (k.kind === 'potion') { if (P.potions[k.pot] < 9) { P.potions[k.pot]++; k.dead = true; text(P.x, P.y - 12, k.pot === 'hp' ? '+health potion' : '+mana potion', k.pot === 'hp' ? '#ff7070' : '#7aa8ff'); Sound.play('potion'); } }
      else if (k.kind === 'item' && k.t > 0.4) { if (P.bag.length < 24) { P.bag.push(k.item); k.dead = true; text(P.x, P.y - 14, k.item.name, RARITY[k.item.rarity].color, k.item.rarity === 'legendary'); UI.notifyBag(); Sound.play('ui'); } else if (!k.full) { k.full = true; UI.toast('Bag full: sell or salvage something'); } } }
  }
  G.pickups = G.pickups.filter(k => !k.dead); G.enemies = G.enemies.filter(e => !e.dead); G.props = G.props.filter(p => !p.dead);
  for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < f.max);
  for (const t of G.texts) t.t += dt; G.texts = G.texts.filter(t => t.t < 0.9);
  G.shake = Math.max(0, G.shake - dt * 14); G.hurt = Math.max(0, G.hurt - dt); G.hitFlash = Math.max(0, G.hitFlash - dt);
  G.nearMerchant = !!G.merchant && Math.hypot(P.x - G.merchant.x, P.y - G.merchant.y) < 18;
  const sx = M.stairs.x * TILE + 4, sy = M.stairs.y * TILE + 4;
  if (Math.hypot(P.x - sx, P.y - sy) < 6) { if (G.bossAlive) { if (G.time - (G.lockT || -9) > 2) { UI.toast('Sealed: defeat the ' + ENEMIES[M.boss].name); G.lockT = G.time; } } else if (!G.descending) { G.descending = true; G.fade = 0.01; Sound.play('stairs'); } }
  if (G.descending) { G.fade += dt * 3; if (G.fade >= 1) { G.descending = false; enterFloor(G.floor + 1, false); P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.3); G.fade = -1; } }
  if (G.fade < 0) G.fade = Math.min(0, G.fade + dt * 2.5);
  const lk = G.lock && !G.lock.dead ? G.lock : null; const tx = lk ? P.x + (lk.x - P.x) * 0.25 : P.x + P.fx * 6, ty = lk ? P.y + (lk.y - P.y) * 0.25 : P.y + P.fy * 6;
  const k = 1 - Math.exp(-8 * dt); G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  G.saveT = (G.saveT || 0) + dt; if (G.saveT > 15) { G.saveT = 0; save(); }
}
function updateParticles(dt) { const ps = G.parts; let w = 0; for (let i = 0; i < ps.length; i++) { const p = ps[i]; p.life -= dt; if (p.life <= 0) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; ps[w++] = p; } ps.length = w; }
