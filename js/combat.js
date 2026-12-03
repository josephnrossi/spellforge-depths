'use strict';
// Combat: hits with body parts, lock-on targeting, spells (incl. channeled Ray of Frost), potions, merchant economy.
const sprOf = e => SPR[e.type] ? SPR[e.type][0] : SPR.ghoul[0];
const sprH = e => sprOf(e).h;
const partsOf = e => Object.keys(e.d.parts);
const defaultPart = e => { const ps = partsOf(e); return ps.includes('body') ? 'body' : ps.includes('arms') ? 'arms' : ps[0]; };
function partY(e, part) { const r = e.d.parts[part] || [0.4, 0.7]; return e.y - sprH(e) * (1 - (r[0] + r[1]) / 2) - (e.float ? 3 : 0); }
function partAtY(e, y) { const f = clamp((y - (e.y - sprH(e) - (e.float ? 3 : 0))) / sprH(e), 0, 1); let best = defaultPart(e), bw = 9; for (const k in e.d.parts) { const [a, b] = e.d.parts[k]; if (f >= a && f <= b && b - a < bw) { best = k; bw = b - a; } } return best; }

function hitEnemy(e, dmg, el, o = {}) {
  if (e.dead) return 0;
  const part = o.part && e.d.parts[o.part] ? o.part : null;
  let d = dmg * (ST.el[el] || 1);
  if (part) { d *= PARTS[part].mult; if (part !== 'body') d *= 1 + 0.1 * sk('weakspot'); if (part === 'head') d *= 1 + ST.headDmg; if (part === 'core' && e.type === 'colossus') d *= e.coreOpen > 0 ? 1.4 : 0.3; }
  if (e.freeze > 0) d *= 1 + 0.25 * sk('shatter');
  const crit = o.canCrit !== false && Math.random() < ST.crit; if (crit) d *= 2;
  d = Math.max(1, Math.round(d * 10) / 10); if (!o.quiet) d = Math.max(1, Math.round(d));
  e.hp -= d; e.flash = o.quiet ? Math.max(e.flash, 0.03) : 0.09; e.awake = true; G.stats.hits++;
  if (o.quiet) { e.acc = (e.acc || 0) + d; if (G.time - (e.accT || 0) > 0.3) { text(e.x + rnd.f(-3, 3), e.y - sprH(e) - 2, '' + Math.round(e.acc), EL_COL[el], false); e.acc = 0; e.accT = G.time; } }
  else text(e.x, e.y - sprH(e) - 2, crit ? d + '!' : '' + d, crit ? '#ffe040' : EL_COL[el], crit);
  if (o.kx !== undefined) { const f = (o.force || 60) / e.mass; e.vx += o.kx * f; e.vy += o.ky * f; }
  if (ST.ls) P.hp = Math.min(ST.maxHp, P.hp + d * ST.ls);
  if (el === 'fire' || o.ignite) { e.burn = 3; e.burnDps = Math.max(e.burnDps, d * 0.22 * (1 + 0.35 * sk('pyro'))); e.stacks = Math.max(0, e.stacks - 3); }
  if (o.chill) e.chill = Math.max(e.chill, o.chill * (1 + 0.25 * sk('glacial')));
  if (o.freeze) { if (!e.d.boss) e.freeze = Math.max(e.freeze, o.freeze * (1 + 0.25 * sk('glacial'))); else e.chill = Math.max(e.chill, 2); }
  if (o.stacks) { e.stacks = Math.min(10, e.stacks + o.stacks); e.stackT = 0; if (e.stacks >= 10) { e.stacks = 0; e.freeze = Math.max(e.freeze, (e.d.boss ? 0.7 : 1.6) * (1 + 0.25 * sk('glacial'))); text(e.x, e.y - sprH(e) - 8, 'FROZEN', '#bff4ff', true); burst(e.x, e.y - sprH(e) / 2, 18, ['#bff4ff', '#ffffff', '#5ab0d8'], 70, 0.5); Sound.play('freeze'); G.stats.freezes = (G.stats.freezes || 0) + 1; } }
  if (part) partEffect(e, part, d);
  if (!o.noChain && ST.chain && Math.random() < ST.chain) { const t = nearestEnemy(e.x, e.y, 55, x => x !== e); if (t) { G.fx.push({ k: 'bolt', pts: jag(e.x, e.y - 3, t.x, t.y - 3), t: 0, max: 0.15 }); hitEnemy(t, d * 0.5, 'lightning', { noChain: true, canCrit: false }); } }
  if (!o.quiet) { shake(crit ? 1.6 : 0.8); G.hitFlash = 0.06; if (crit) buzz(8); burst(e.x, e.y - sprH(e) / 2, crit ? 6 : 3, [EL_COL[el], '#fff'], 50, 0.25); Sound.play(crit ? 'crit' : 'hit', el); }
  if (e.hp <= 0) killEnemy(e);
  return d;
}
function partEffect(e, part, d) {
  const pp = ST.partPower * (e.d.boss ? 0.5 : 1); e.pflash = { part, t: 0.18 }; G.stats.parts[part] = (G.stats.parts[part] || 0) + 1;
  e.pdmg[part] = (e.pdmg[part] || 0) + d; const heavy = e.pdmg[part] > e.maxHp * (e.d.boss ? 0.18 : 0.3);
  const lbl = (s, c) => { if (G.time - (e.lblT || 0) > 0.45 || e.lblP !== part) { text(e.x, e.y - sprH(e) - 9, s, c, false, false); e.lblT = G.time; e.lblP = part; } };
  if (part === 'head') { e.daze = Math.max(e.daze, 2.5 * pp); if (heavy && !e.cracked) { e.cracked = true; lbl('CRACKED!', '#ffd84a'); } else lbl('HEAD · DAZED', PARTS.head.color); }
  else if (part === 'legs') { e.cripple = Math.max(e.cripple, 3 * pp); if (heavy && !e.limp) { e.limp = true; lbl('LIMPING!', '#7fe0ff'); } else lbl('LEGS · CRIPPLED', PARTS.legs.color); }
  else if (part === 'arms') { e.weak = Math.max(e.weak, 3 * pp); if (heavy && !e.armBroken) { e.armBroken = true; lbl('ARM BROKEN!', '#ff9a50'); } else lbl('ARMS · WEAKENED', PARTS.arms.color); }
  else if (part === 'core') {
    if (e.type === 'lich') { e.coreDmg = (e.coreDmg || 0) + d; if (e.coreDmg >= e.maxHp * 0.15) { e.coreDmg = 0; e.st = 'stun'; e.t = 1.4; lbl('STAGGERED!', '#7aff7a'); shake(3); Sound.play('shatter'); } else lbl('PHYLACTERY', '#7aff7a'); }
    else if (e.type === 'colossus') lbl(e.coreOpen > 0 ? 'CORE EXPOSED!' : 'CORE SHUT', e.coreOpen > 0 ? '#ff4060' : '#888');
    else lbl('WEAK POINT!', PARTS.core.color);
  }
  if (part !== 'body') Sound.play('part', part);
}
function killEnemy(e) {
  if (e.dead) return; e.dead = true; P.kills++; if (G.lock === e) { G.lock = null; G.lockManual = false; G.lockScan = 0; }
  const gore = { ghoul: ['#5fae4a', '#3a7a30', '#2a1010'], skel: ['#e8e0c8', '#a09880', '#6a2a8a'], bloat: ['#a8c050', '#e0f080'], golem: ['#7a7a88', '#a0a0b0', '#4a4a58'], boss: ['#e8e0c8', '#3a3a4a', '#d02040'], wyrm: ['#ff6a20', '#8a2010', '#ffd040'], lich: ['#bff4ff', '#5a7aa0', '#7aff7a'], colossus: ['#7a7a88', '#a0a0b0', '#ff4060'] }[e.type] || ['#fff'];
  burst(e.x, e.y - 3, e.d.boss ? 70 : 14, gore, 80, 0.7, e.type === 'golem' || e.d.boss ? 2 : 1);
  decal(e.x, e.y, e.r, e.type === 'skel' || e.type === 'golem' || e.type === 'colossus' ? 'rgba(200,190,170,0.25)' : 'rgba(40,90,30,0.35)');
  gainXP(Math.round(e.d.xp * (1 + 0.22 * (G.floor - 1)))); Sound.play('die', e.type);
  if (ST.powers.has('killHeal')) P.hp = Math.min(ST.maxHp, P.hp + ST.maxHp * 0.04);
  if (e.type === 'bloat') explode(e.x, e.y, 26, e.dmg, { src: 'enemy', force: 260, el: 'fire' });
  if (e.d.boss) {
    G.bossAlive = false; shake(6); text(e.x, e.y - 24, 'BOSS SLAIN', '#ffd84a', true); UI.banner(e.d.name + ' slain', 'The stairs are open'); buzz(40); G.hazards = [];
    if (e.type === 'colossus') for (let k = 0; k < 8; k++) spawnProp('rubble', e.x + rnd.f(-8, 8), e.y + rnd.f(-8, 8), rnd.f(-120, 120), rnd.f(-120, 120));
    for (let k = 0; k < 3; k++) dropItem(e.x + rnd.f(-10, 10), e.y + rnd.f(-10, 10), { boost: 0.6, rarity: k === 0 ? (Math.random() < 0.4 ? 'legendary' : 'rare') : undefined });
    G.pickups.push({ kind: 'gold', x: e.x, y: e.y, v: 30 * G.floor, t: 0 }); G.pickups.push({ kind: 'potion', pot: 'hp', x: e.x + 6, y: e.y, t: 0 });
    return;
  }
  if (Math.random() < 0.14 + (e.type === 'golem' ? 0.2 : 0)) dropItem(e.x, e.y);
  if (Math.random() < 0.12) G.pickups.push({ kind: 'orb', x: e.x + rnd.f(-3, 3), y: e.y + rnd.f(-3, 3), t: 0 });
  if (Math.random() < 0.06) G.pickups.push({ kind: 'potion', pot: Math.random() < 0.6 ? 'hp' : 'mp', x: e.x + rnd.f(-3, 3), y: e.y + rnd.f(-3, 3), t: 0 });
  if (Math.random() < 0.35) G.pickups.push({ kind: 'gold', x: e.x + rnd.f(-4, 4), y: e.y + rnd.f(-4, 4), v: rnd.i(1, 3) * G.floor, t: 0 });
}
function dropItem(x, y, opt = {}) { const it = makeItem(G.floor + Math.max(0, P.level - G.floor) * 0.5 | 0, opt); G.pickups.push({ kind: 'item', item: it, x, y, t: 0 }); if (it.rarity === 'legendary') { text(x, y - 10, 'LEGENDARY!', RARITY.legendary.color, true); buzz(30); } Sound.play('loot', it.rarity); return it; }
function gainXP(v) {
  P.xp += v;
  while (P.xp >= xpNeed(P.level)) {
    P.xp -= xpNeed(P.level); P.level++; P.statPts += 5; P.skillPts += 1; recalc(); P.hp = ST.maxHp; P.mana = ST.maxMana;
    G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 2, r1: 40, t: 0, max: 0.6, c: '#ffd84a' }); burst(P.x, P.y - 4, 40, ['#ffd84a', '#fff4b0', '#ffffff'], 90, 0.9);
    text(P.x, P.y - 16, 'LEVEL UP!', '#ffd84a', true); shake(2); Sound.play('levelup');
    const unlock = SKILLS.filter(s => s.lvl === P.level && s.type === 'spell' && !P.skills[s.id]).map(s => s.name);
    UI.toast(`Level ${P.level}! +5 stat points, +1 skill point` + (unlock.length ? ` · ${unlock.join(', ')} can be learned` : ''));
    save();
  }
}
// src: attacking enemy (dazed / cracked-head enemies miss more, weakened arms hit softer)
function hurtPlayer(d, srcX, srcY, force = 0, env = false, src = null) {
  if (G.state !== 'play' || G.god) return;
  if (!env && P.inv > 0) return;
  if (env && P.envInv > G.time) return;
  if (src && !src.dead) { const miss = (src.daze > 0 ? 0.45 : 0) + (src.cracked ? 0.2 : 0); if (Math.random() < miss) { text(src.x, src.y - sprH(src) - 4, 'MISS', '#ffd84a', false, true); Sound.play('miss'); P.inv = 0.15; return; } if (src.weak > 0) d *= 0.6; if (src.armBroken) d *= 0.8; }
  d = d * 100 / (100 + ST.armor); d = Math.max(1, Math.round(d)); P.hp -= d;
  if (env) P.envInv = G.time + 0.18; else P.inv = 0.4;
  G.hurt = 0.35; shake(env ? 1 : 2.5); buzz(18); Sound.play('hurt');
  text(P.x, P.y - 12, '-' + d, '#ff5a5a', false); burst(P.x, P.y - 3, 6, ['#ff4040', '#a01010'], 50, 0.4);
  if (force && srcX !== undefined) { const [nx, ny] = norm(P.x - srcX, P.y - srcY); P.vx += nx * force / P.mass; P.vy += ny * force / P.mass; }
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function die() { G.state = 'dead'; stopChannel(); Sound.play('death'); burst(P.x, P.y - 4, 40, ['#3a5bd0', '#5b3fa8', '#ff4040'], 70, 1); save(); setTimeout(() => UI.death(), 700); }
function nearestEnemy(x, y, maxD, filt, needLos = true) { let best = null, bd = maxD * maxD; for (const e of G.enemies) { if (e.dead || (filt && !filt(e))) continue; const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd && (!needLos || los(x, y, e.x, e.y))) { bd = d; best = e; } } return best; }
function explode(x, y, rad, dmg, o = {}) {
  rad *= o.src === 'player' ? 1 + 0.15 * sk('combust') : 1; const force = (o.force || 220) * (o.src === 'player' ? 1 + 0.15 * sk('combust') : 1);
  for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - x, e.y - y); if (d > rad + e.r) continue; const f = 1 - 0.5 * d / (rad + e.r); const [nx, ny] = norm(e.x - x || 0.01, e.y - y); if (o.src === 'enemy') { e.vx += nx * force * f / e.mass; e.vy += ny * force * f / e.mass; if (e.type !== 'bloat' && !e.d.boss) { e.hp -= dmg * 0.5 * f; e.flash = 0.08; if (e.hp <= 0) killEnemy(e); } } else hitEnemy(e, dmg * f, o.el || 'fire', { kx: nx, ky: ny, force: force * f, ignite: true, canCrit: o.src === 'player', part: 'body' }); }
  const dp = Math.hypot(P.x - x, P.y - y); if (o.src !== 'player' && dp < rad + P.r) hurtPlayer(dmg * (o.src === 'barrel' ? 0.5 : 1) * (1 - 0.5 * dp / (rad + P.r)), x, y, force * 0.8);
  for (const p of G.props) { const d = Math.hypot(p.x - x, p.y - y); if (d > rad + 4) continue; const [nx, ny] = norm(p.x - x || 0.01, p.y - y); const f = 1 - 0.6 * d / (rad + 4); p.vx += nx * force * 1.3 * f / p.mass; p.vy += ny * force * 1.3 * f / p.mass; if (p.kind === 'barrel' && !p.fuse) p.fuse = rnd.f(0.15, 0.35); else if (p.kind !== 'rubble') damageProp(p, dmg * f, true); }
  // the dungeon itself: cracked walls and pillars break, doors/grass/webs ignite, ice melts
  const wallMul = (o.src === 'player' ? 1 + 0.25 * sk('combust') : 0.7);
  forTilesIn(x, y + 2, rad + 4, (i, d) => { const v = M.t[i], f = 1 - 0.5 * d / (rad + 4); if (v === T.WALL) damageTile(i, dmg * f * 0.35 * wallMul, 'phys'); else if (TILE_HP[v]) damageTile(i, dmg * f * 1.3 * wallMul, 'fire'); else if (FLAMMABLE[v]) igniteTile(i); else if (v === T.ICE && d < rad * 0.6) meltTile(i); });
  G.fx.push({ k: 'boom', x, y, r: rad, t: 0, max: 0.35 }); burst(x, y, 26, ['#ffef80', '#ff9a30', '#ff5020', '#a02010', '#555'], rad * 4, 0.55, 1); decal(x, y, rad * 0.5, 'rgba(10,6,4,0.35)'); shake(o.src === 'player' ? 3 : 3.5); G.hitFlash = 0.1; Sound.play('explode', rad);
}
function damageProp(p, d, fire) { if (p.dead || p.kind === 'rubble') return; p.hp -= d; p.flash = 0.08; if (p.kind === 'barrel') { if (fire || p.hp <= 0) p.fuse = p.fuse || 0.25; return; } if (fire && p.wood) p.burn = Math.max(p.burn, 2); if (p.hp <= 0) breakProp(p); }
function breakProp(p) {
  if (p.dead) return; p.dead = true; burst(p.x, p.y - 3, 14, p.kind === 'chest' ? ['#c8a040', '#8a5a2a', '#ffe070'] : ['#9a6a32', '#5a3a1a', '#c08a50'], 70, 0.6); Sound.play('chip');
  if (p.kind === 'chest') { dropItem(p.x, p.y, { boost: 0.4, rarity: Math.random() < 0.5 ? 'rare' : 'magic' }); G.pickups.push({ kind: 'gold', x: p.x + 4, y: p.y, v: rnd.i(8, 16) * G.floor, t: 0 }); G.pickups.push({ kind: 'potion', pot: Math.random() < 0.5 ? 'hp' : 'mp', x: p.x - 4, y: p.y, t: 0 }); return; }
  if (Math.random() < 0.3) { if (Math.random() < 0.5) dropItem(p.x, p.y); else G.pickups.push({ kind: 'orb', x: p.x, y: p.y, t: 0 }); } else if (Math.random() < 0.5) G.pickups.push({ kind: 'gold', x: p.x, y: p.y, v: rnd.i(1, 4) * G.floor, t: 0 });
}

// ---------- lock-on ----------
const lockOk = e => !e.dead && Math.hypot(e.x - P.x, e.y - P.y) < 165 && los(P.x, P.y - 3, e.x, e.y - 3);
function lockScore(e) { let s = Math.hypot(e.x - P.x, e.y - P.y); if (e.d.boss) s -= 100; if (['aim', 'wind', 'charge', 'lunge', 'breath'].includes(e.st) || e.fuse > 0) s -= 30; if (e.ai === 'ranged') s -= 10; if (!e.awake) s += 20; if (e === G.lock) s -= 15; return s; }
function setLock(e, manual) {
  if (e !== G.lock) { G.lock = e; G.lockLost = 0; if (e) { if (!e.d.parts[G.lockPart]) G.lockPart = defaultPart(e); Sound.play('lock'); G.lockPulse = 0.3; } }
  if (manual !== undefined) G.lockManual = manual && !!e;
}
function updateLock(dt) {
  const L = G.lock; G.lockPulse = Math.max(0, (G.lockPulse || 0) - dt);
  if (L) { if (L.dead || Math.hypot(L.x - P.x, L.y - P.y) > 175) { G.lock = null; G.lockManual = false; } else if (!los(P.x, P.y - 3, L.x, L.y - 3)) { G.lockLost = (G.lockLost || 0) + dt; if (G.lockLost > 1.2) { G.lock = null; G.lockManual = false; } } else G.lockLost = 0; }
  G.lockScan = (G.lockScan || 0) - dt; if (G.lockScan > 0) return; G.lockScan = 0.25;
  if (G.lockManual && G.lock) return;
  let best = null, bs = 1e9; for (const e of G.enemies) { if (!lockOk(e)) continue; const s = lockScore(e); if (s < bs) { bs = s; best = e; } }
  if (best) setLock(best, false);
}
function cycleLock(dir = 1) {
  const list = G.enemies.filter(lockOk).sort((a, b) => Math.atan2(a.y - P.y, a.x - P.x) - Math.atan2(b.y - P.y, b.x - P.x)); if (!list.length) return false;
  const i = list.indexOf(G.lock); setLock(list[(i + dir + list.length) % list.length], true); if (list.length === 1) G.lockPulse = 0.3; return true;
}
function cyclePart(dir = 1) { const e = G.lock; if (!e) return; const ps = partsOf(e); G.lockPart = ps[(ps.indexOf(G.lockPart) + dir + ps.length) % ps.length]; Sound.play('ui'); G.partPulse = 0.35; }
function setPart(p) { if (G.lock && G.lock.d.parts[p]) { G.lockPart = p; G.partPulse = 0.35; Sound.play('ui'); } }
function enemyAtWorld(wx, wy, pad = 6) { let best = null, bd = 1e9; for (const e of G.enemies) { if (e.dead || !seen[Math.floor(e.y / TILE) * M.W + Math.floor(e.x / TILE)]) continue; const s = sprOf(e), top = e.y - s.h - (e.float ? 3 : 0); if (wx < e.x - s.w / 2 - pad || wx > e.x + s.w / 2 + pad || wy < top - pad || wy > e.y + pad) continue; const d = Math.hypot(wx - e.x, wy - (e.y - s.h / 2)); if (d < bd) { bd = d; best = e; } } return best; }
// tapping a monster locks it; tapping the locked one cycles its body part
function tapWorld(wx, wy) { const e = enemyAtWorld(wx, wy); if (!e) return false; if (e === G.lock) cyclePart(1); else { setLock(e, true); } return true; }

// ---------- spells ----------
function lockTarget(range) { const L = G.lock; if (L && !L.dead && Math.hypot(L.x - P.x, L.y - P.y) <= range) return L; if (L) return null; return nearestEnemy(P.x, P.y, range); }
function autoDir(id) {
  if (id === 'blink') { const m = Input.move; if (m.m > 0.05) return [m.x / m.m, m.y / m.m]; return [P.fx, P.fy]; }
  const e = lockTarget(SPELLS[id].range * 1.3);
  if (e) { const lead = id === 'missile' ? 0.08 : id === 'fireball' ? 0.15 : 0; return norm(e.x + e.vx * lead - P.x, partY(e, e === G.lock ? G.lockPart : 'body') + e.vy * lead - (P.y - 4)); }
  return [P.fx, P.fy];
}
function canCast(id) { return rank(id) > 0 && (P.cds[id] || 0) <= 0 && P.mana >= SPELLS[id].mana; }
function requestCast(id, dir) {
  if (G.state !== 'play' || G.paused) return false;
  if (!rank(id)) { UI.toast(`${SPELLS[id].name} unlocks in the skill tree (level ${SKILLS.find(s => s.id === id).lvl})`); return false; }
  if (SPELLS[id].channel) return startChannel();
  if (canCast(id)) return castSpell(id, dir);
  const cd = P.cds[id] || 0;
  if (cd > 0 && cd < 0.35) { const q = G.castQueue.find(c => c.id === id); if (q) { q.dir = dir; q.t = 0; } else { G.castQueue.push({ id, dir, t: 0 }); if (G.castQueue.length > 2) G.castQueue.shift(); } return true; }
  if (P.mana < SPELLS[id].mana && cd <= 0) noMana();
  return false;
}
function noMana() { if (G.time - (G.noManaT || -9) > 0.8) { text(P.x, P.y - 14, 'No mana', '#7aa8ff'); G.noManaT = G.time; Sound.play('miss'); } }
function castSpell(id, dir) {
  const S = SPELLS[id]; const manual = !!dir; if (!dir) dir = autoDir(id); let [dx, dy] = dir;
  const r = rank(id), dm = ST.dmg * rankMult(id);
  const tgt = manual || id === 'blink' ? null : lockTarget(S.range * 1.3), part = tgt && tgt === G.lock ? G.lockPart : 'body';
  P.mana -= S.mana; P.cds[id] = S.cd / ST.cast * (id === 'blink' ? 1 - 0.15 * (r - 1) : 1); P.cdMax[id] = P.cds[id];
  P.flash[id] = 0.18; P.fx = dx; P.fy = dy; if (Math.abs(dx) > 0.15) P.face = dx < 0 ? 1 : 0; G.stats.casts++; P.castAnim = 0.12;
  const ox = P.x + dx * 5, oy = P.y - 4 + dy * 5; Sound.play(id);
  if (id === 'missile') G.proj.push({ k: 'missile', x: ox, y: oy, vx: dx * 215, vy: dy * 215, r: 1.5, dmg: S.dmg * dm, el: 'arcane', b: 1 + sk('ricochet'), life: 1.3, split: ST.powers.has('splitMissile'), tgt, part });
  else if (id === 'fireball') {
    const p = { k: 'fireball', x: ox, y: oy, vx: dx * 150, vy: dy * 150, r: 2.5, dmg: S.dmg * dm, el: 'fire', b: 0, life: 1.6, rad: 20 + r * 1.5, dbl: ST.powers.has('doubleBoom'), tgt };
    if (tgt) { p.tx = tgt.x + tgt.vx * 0.15; p.ty = tgt.y - 4 + tgt.vy * 0.15; }
    G.proj.push(p); P.vx -= dx * 25; P.vy -= dy * 25;
  } else if (id === 'nova') nova(dm, r);
  else if (id === 'chain') chainLightning(dx, dy, S.dmg * dm, 3 + sk('conductor') + (ST.powers.has('stormChains') ? 3 : 0), tgt, part);
  else if (id === 'blink') {
    const L = rayLen(P.x, P.y, dx, dy, S.range * (1 + 0.2 * (r - 1)), P.r); const x0 = P.x, y0 = P.y;
    for (let k = 0; k < 8; k++) G.parts.push({ x: x0 + (dx * L) * k / 8, y: y0 - 4 + (dy * L) * k / 8, vx: rnd.f(-10, 10), vy: rnd.f(-10, 10), life: 0.35, max: 0.35, c: '#b0e0ff', s: 2 });
    P.x += dx * L; P.y += dy * L; P.vx = dx * 90; P.vy = dy * 90; P.inv = Math.max(P.inv, 0.35);
    burst(x0, y0 - 4, 10, ['#b0e0ff', '#ffffff', '#7a6ad8'], 50, 0.4); burst(P.x, P.y - 4, 12, ['#b0e0ff', '#ffffff'], 60, 0.4);
    G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 1, r1: 12, t: 0, max: 0.25, c: '#b0e0ff' }); lastRevealTile = -1;
    if (ST.powers.has('blinkNova') && rank('nova')) nova(ST.dmg * rankMult('nova') * 0.7, rank('nova'));
  }
  return true;
}
function nova(dm, r) {
  const R = SPELLS.nova.range + r * 2; G.fx.push({ k: 'ring', x: P.x, y: P.y, r0: 3, r1: R, t: 0, max: 0.3, c: '#bff4ff', fill: 'rgba(160,230,255,0.12)' });
  for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; G.parts.push({ x: P.x + Math.cos(a) * 4, y: P.y - 2 + Math.sin(a) * 4, vx: Math.cos(a) * R * 3, vy: Math.sin(a) * R * 3, life: 0.32, max: 0.32, c: k % 2 ? '#bff4ff' : '#ffffff', s: 1 }); }
  for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - P.x, e.y - P.y); if (d > R + e.r) continue; const [nx, ny] = norm(e.x - P.x || 0.01, e.y - P.y); hitEnemy(e, SPELLS.nova.dmg * dm, 'frost', { kx: nx, ky: ny, force: 150, chill: 2.5, freeze: d < R * 0.65 ? 1.3 : 0, stacks: 3, part: 'body' }); }
  for (const p of G.props) { const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < R + 4) { const [nx, ny] = norm(p.x - P.x || 0.01, p.y - P.y); p.vx += nx * 200 / p.mass; p.vy += ny * 200 / p.mass; p.burn = 0; } }
  for (const b of G.eproj) if (Math.hypot(b.x - P.x, b.y - P.y) < R) { b.dead = true; burst(b.x, b.y, 3, ['#bff4ff'], 30, 0.3); }
  forTilesIn(P.x, P.y, R, i => freezeTile(i)); shake(1.5);
}
function chainLightning(dx, dy, dmg, jumps, tgt, part) {
  const range = SPELLS.chain.range; let first = tgt && los(P.x, P.y, tgt.x, tgt.y) ? tgt : nearestEnemy(P.x, P.y, range, e => { const [nx, ny] = norm(e.x - P.x, e.y - P.y); return nx * dx + ny * dy > 0.55; });
  if (!first) first = nearestEnemy(P.x, P.y, range * 0.6);
  let fromX = P.x + dx * 4, fromY = P.y - 5 + dy * 4;
  if (!first) { const L = rayLen(P.x, P.y, dx, dy, 60); const ex = P.x + dx * L, ey = P.y - 4 + dy * L; G.fx.push({ k: 'bolt', pts: jag(fromX, fromY, ex, ey), t: 0, max: 0.14 }); burst(ex, ey, 5, ['#fff27a', '#fff'], 40, 0.3); shockWater(ex, ey + 4, dmg); return; }
  const hit = new Set(); let cur = first, d = dmg, shocked = false;
  for (let j = 0; j <= jumps && cur; j++) {
    const py = j === 0 && first === tgt ? partY(cur, part) : cur.y - sprH(cur) / 2;
    G.fx.push({ k: 'bolt', pts: jag(fromX, fromY, cur.x, py), t: 0, max: 0.18 }); hit.add(cur);
    const [nx, ny] = norm(cur.x - fromX, cur.y - fromY); const cx = cur.x, cy = cur.y;
    hitEnemy(cur, d, 'lightning', { kx: nx, ky: ny, force: 40, noChain: true, part: j === 0 && first === tgt ? part : 'body' });
    if (!shocked && shockWater(cx, cy, d)) shocked = true; d *= 0.85;
    fromX = cx; fromY = py; cur = nearestEnemy(cx, cy, 62, e => !hit.has(e));
  }
}
// ----- Ray of Frost (channeled) -----
function startChannel() {
  if (G.state !== 'play' || G.paused) return false;
  if (!rank('ray')) { UI.toast(`Ray of Frost unlocks in the skill tree (level ${SKILLS.find(s => s.id === 'ray').lvl})`); return false; }
  if (P.mana < 2) { noMana(); return false; }
  if (!G.channel) { G.channel = { t: 0, tick: 0.1, hold: true }; Sound.loop('ray', true); G.stats.casts++; P.flash.ray = 0.18; }
  G.channel.hold = true; return true;
}
function releaseChannel() { if (G.channel) G.channel.hold = false; }
function stopChannel() { if (G.channel) { G.channel = null; Sound.loop('ray', false); } }
function updateChannel(dt) {
  const c = G.channel; if (!c) return; c.t += dt;
  if (!c.hold && c.t >= 0.3) { stopChannel(); return; }
  const cost = SPELLS.ray.mana * dt; if (P.mana < cost) { noMana(); stopChannel(); return; } P.mana -= cost; P.castAnim = 0.1;
  const range = SPELLS.ray.range, L = G.lock && !G.lock.dead && Math.hypot(G.lock.x - P.x, G.lock.y - P.y) <= range + 12 ? G.lock : null;
  const ox = P.x + P.fx * 4, oy = P.y - 5;
  let tx, ty; if (L) { tx = L.x; ty = partY(L, G.lockPart); } else { tx = ox + P.fx * range; ty = oy + P.fy * range; }
  const [dx, dy] = norm(tx - ox, ty - oy); P.fx = dx; P.fy = dy; if (Math.abs(dx) > 0.15) P.face = dx < 0 ? 1 : 0;
  const maxL = L ? Math.hypot(tx - ox, ty - oy) : range; let len = 0, hitE = null;
  while (len < maxL) { len += 2; const x = ox + dx * len, y = oy + dy * len; if (projSolidP(x, y + 4)) break; if (!L) { for (const e of G.enemies) { if (e.dead) continue; const s = sprOf(e); if (Math.abs(e.x - x) < s.w / 2 && y > e.y - s.h && y < e.y + 1) { hitE = e; break; } } if (hitE) break; } }
  const tgt = L && len >= maxL - 1 ? L : hitE; c.x0 = ox; c.y0 = oy; c.x1 = ox + dx * len; c.y1 = oy + dy * len; c.tgt = tgt;
  if (Math.random() < 0.8) { const k = Math.random() * len; G.parts.push({ x: ox + dx * k + rnd.f(-1.5, 1.5), y: oy + dy * k + rnd.f(-1.5, 1.5), vx: rnd.f(-12, 12), vy: rnd.f(-12, 12) - 6, life: 0.35, max: 0.35, c: rnd.pick(['#bff4ff', '#ffffff', '#7fd0ff']), s: 1 }); }
  if (Math.random() < 0.5) G.parts.push({ x: c.x1, y: c.y1, vx: rnd.f(-30, 30), vy: rnd.f(-30, 30), life: 0.3, max: 0.3, c: '#ffffff', s: 1 });
  c.tick += dt;
  while (c.tick >= 0.1) {
    c.tick -= 0.1;
    if (tgt) hitEnemy(tgt, SPELLS.ray.dmg * 0.1 * ST.dmg * rankMult('ray') * (1 + 0.25 * sk('frostbite')), 'frost', { part: tgt === G.lock ? G.lockPart : partAtY(tgt, c.y1), quiet: true, stacks: 1 + sk('deepfreeze'), canCrit: true, noChain: true });
    for (let k = 4; k <= len + 4; k += 4) { const x = ox + dx * Math.min(k, len), y = oy + dy * Math.min(k, len) + 4; const i = Math.floor(y / TILE) * M.W + Math.floor(x / TILE); const v = M.t[i]; if (v === T.WATER || v === T.LAVA || G.burning.has(i)) freezeTile(i); }
    const ei = Math.floor((c.y1 + 4 + dy * 4) / TILE) * M.W + Math.floor((c.x1 + dx * 4) / TILE); if (M.t[ei] === T.WATER || M.t[ei] === T.LAVA) freezeTile(ei);
    for (const p of G.props) if (!p.dead && Math.hypot(p.x - c.x1, p.y - 3 - c.y1) < 6) p.burn = 0;
  }
}
// ---------- potions + merchant ----------
function usePotion(k) {
  if (G.state !== 'play' || G.paused) return false;
  if (!P.potions[k]) { UI.toast(k === 'hp' ? 'No health potions: buy some from the merchant' : 'No mana potions: buy some from the merchant'); return false; }
  if (P.potCd > 0) return false;
  if (k === 'hp' && P.hp >= ST.maxHp) { text(P.x, P.y - 14, 'Life full', '#ff9090'); return false; }
  if (k === 'mp' && P.mana >= ST.maxMana) { text(P.x, P.y - 14, 'Mana full', '#90b0ff'); return false; }
  P.potions[k]--; P.potCd = 1.5;
  if (k === 'hp') { const v = Math.round(ST.maxHp * 0.45); P.hp = Math.min(ST.maxHp, P.hp + v); text(P.x, P.y - 14, '+' + v, '#ff7070', true); burst(P.x, P.y - 4, 14, ['#ff4040', '#ff9090', '#fff'], 50, 0.6); P.burn = 0; }
  else { const v = Math.round(ST.maxMana * 0.6); P.mana = Math.min(ST.maxMana, P.mana + v); text(P.x, P.y - 14, '+' + v, '#7aa8ff', true); burst(P.x, P.y - 4, 14, ['#4070ff', '#90b0ff', '#fff'], 50, 0.6); }
  Sound.play('potion'); return true;
}
const potPrice = k => k === 'hp' ? 12 + 4 * G.floor : 10 + 3 * G.floor;
function makeShopStock(floor) {
  const items = []; const slots = SLOTS.slice().sort(() => Math.random() - 0.5);
  for (let k = 0; k < 6; k++) { const rar = k === 0 ? 'rare' : Math.random() < 0.15 ? 'rare' : Math.random() < 0.6 ? 'magic' : 'common'; const it = makeItem(floor + 1, { slot: slots[k % 5], rarity: rar }); items.push({ item: it, price: itemValue(it) * 3 }); }
  return { floor, items };
}
function shopBuyPotion(k) { const c = potPrice(k); if (P.gold < c) return 'Not enough gold'; if (P.potions[k] >= 9) return 'You can carry 9'; P.gold -= c; P.potions[k]++; Sound.play('buy'); save(); return null; }
function shopBuyItem(i) { const s = G.shop.items[i]; if (!s || s.sold) return 'Sold out'; if (P.gold < s.price) return 'Not enough gold'; if (P.bag.length >= 24) return 'Bag full'; P.gold -= s.price; s.sold = true; P.bag.push(s.item); Sound.play('buy'); UI.notifyBag(); save(); return null; }
function shopSell(i) { const it = P.bag[i]; if (!it) return 'Nothing'; P.gold += itemValue(it); P.bag.splice(i, 1); Sound.play('gold'); save(); return null; }
function shopReroll(where, key) {
  const it = where === 'equip' ? P.equip[key] : P.bag[key]; if (!it) return 'Nothing'; if (it.rarity === 'common') return 'Common items have no affixes'; const c = rerollCost(it); if (P.gold < c) return 'Not enough gold';
  P.gold -= c; const n = rerollItem(it); if (where === 'equip') P.equip[key] = n; else P.bag[key] = n; recalc(); Sound.play('reroll'); save(); return null;
}
