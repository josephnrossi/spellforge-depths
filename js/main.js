'use strict';
const SAVE_KEY = 'spellforge-depths-save-v1';
function save() { if (!P || G.state === 'title') return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 2, ver: VERSION, seed: G.seed, floor: G.floor, dead: G.state === 'dead', P: { level: P.level, xp: P.xp, statPts: P.statPts, skillPts: P.skillPts, base: P.base, skills: P.skills, equip: P.equip, bag: P.bag, gold: P.gold, kills: P.kills, deepest: P.deepest, potions: P.potions } })); } catch (e) { } }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && (s.v === 1 || s.v === 2) && s.P ? migrateSave(s) : null; } catch (e) { return null; } }
// v1 (v0.1) saves: no potions, old 5-column skill tree. Everything else carries over unchanged.
function migrateSave(s) {
  const p = s.P; p.skills = p.skills || { missile: 1, blink: 1 }; for (const k in p.skills) if (!SKILLS.find(x => x.id === k)) delete p.skills[k];
  if (!p.potions) p.potions = { hp: 2, mp: 1 }; p.bag = (p.bag || []).filter(Boolean).slice(0, 24); p.equip = p.equip || {};
  if (s.v === 1) s.migrated = true; s.v = 2; return s;
}
function newGame() { localStorage.removeItem(SAVE_KEY); P = newPlayer(); G.seed = (Math.random() * 1e9) | 0; G.state = 'play'; G.paused = false; recalc(); enterFloor(1, true); UI.toast('Move with your left thumb · spells lock on automatically · tap a monster to target it'); }
function continueGame(s) { P = Object.assign(newPlayer(), s.P); G.seed = s.seed; G.state = 'play'; G.paused = false; recalc(); enterFloor(s.floor, true); if (s.migrated) UI.toast('Save updated to ' + VERSION + ' · new: lock-on, Ray of Frost, merchant, sound'); }
function resize() {
  const W = innerWidth, H = innerHeight; const scale = Math.max(1, Math.round(H / 215)); const vw = Math.ceil(W / scale), vh = Math.ceil(H / scale);
  Object.assign(VIEW, { w: vw, h: vh, scale, W, H, dpr: Math.min(2, devicePixelRatio || 1) });
  const g = $('#game'); g.width = vw; g.height = vh; g.style.width = vw * scale + 'px'; g.style.height = vh * scale + 'px'; ctx = g.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const h = $('#hud'); h.width = W * VIEW.dpr; h.height = H * VIEW.dpr; h.style.width = W + 'px'; h.style.height = H + 'px'; hctx = h.getContext('2d');
  darkCanvas = mkCanvas(vw, vh); darkCtx = darkCanvas.getContext('2d');
  const cs = getComputedStyle($('#safe')); const safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  VIEW.safe = safe; Input.layout(W, H, safe);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now; const t0 = performance.now();
  while (dt > 1e-4) { const s = Math.min(dt, 1 / 60); update(s); dt -= s; }
  render(); drawHUD(); if (G.state !== 'title') UI.hud(); Sound.tick();
  const ms = performance.now() - t0; const pf = G.perf; pf.ms = pf.ms * 0.95 + ms * 0.05; pf.frames++; pf.maxMs = Math.max(pf.maxMs || 0, ms);
  pf.acc = (pf.acc || 0) + 1; if (!pf.t0) pf.t0 = now; if (now - pf.t0 > 1000) { pf.fps = Math.round(pf.acc * 1000 / (now - pf.t0)); pf.acc = 0; pf.t0 = now; }
}
function boot() {
  buildSprites(); UI.init(); Input.init($('#hud')); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150));
  UI.title(); requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  window.__ready = true;
}
addEventListener('load', boot);
