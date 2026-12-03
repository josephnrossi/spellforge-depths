'use strict';
// Procedural floors: rooms+corridors or cellular caves, stairs at the farthest reachable point,
// plus v0.2 features: wooden doors, cracked (weak) walls with secret rooms and shortcuts, pillars, water pools, grass, webs, furniture.
function genFloor(seed, floor) {
  const rng = RNG((seed * 7919 + floor * 104729) >>> 0);
  const W = Math.min(84, 54 + floor * 3), H = Math.min(62, 40 + floor * 2);
  const t = new Uint8Array(W * H); const I = (x, y) => y * W + x; const inb = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
  const style = floor % 3 === 2 ? 'cave' : 'rooms';
  const boss = floor % 3 === 0 ? bossForFloor(floor) : null;
  const rooms = [];
  const carveRect = (x0, y0, w, h, v = T.FLOOR) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (inb(x, y)) t[I(x, y)] = v; };
  if (style === 'rooms') {
    const want = 8 + Math.min(6, floor);
    for (let k = 0; k < 400 && rooms.length < want; k++) {
      const w = rng.i(6, 13), h = rng.i(5, 10), x = rng.i(2, W - w - 2), y = rng.i(2, H - h - 2);
      if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    rooms.forEach(r => carveRect(r.x, r.y, r.w, r.h));
    const corr = (a, b) => {
      const horizFirst = rng.ch(0.5); let x = a.cx, y = a.cy;
      const stepX = () => { while (x !== b.cx) { carveRect(x, y, 2, 2); x += Math.sign(b.cx - x); } };
      const stepY = () => { while (y !== b.cy) { carveRect(x, y, 2, 2); y += Math.sign(b.cy - y); } };
      if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); } carveRect(x, y, 2, 2);
    };
    for (let i = 1; i < rooms.length; i++) { let best = 0, bd = 1e9; for (let j = 0; j < i; j++) { const d = Math.abs(rooms[i].cx - rooms[j].cx) + Math.abs(rooms[i].cy - rooms[j].cy); if (d < bd) { bd = d; best = j; } } corr(rooms[i], rooms[best]); }
    for (let k = 0; k < 2; k++) corr(rng.pick(rooms), rng.pick(rooms));
    // destructible pillars in big rooms (cover / ricochet play)
    rooms.forEach(r => { if (r.w >= 10 && r.h >= 8 && rng.ch(0.5)) for (const [x, y] of [[r.x + 3, r.y + 3], [r.x + r.w - 4, r.y + 3], [r.x + 3, r.y + r.h - 4], [r.x + r.w - 4, r.y + r.h - 4]]) t[I(x, y)] = T.PILLAR; });
    // wooden doors across corridor mouths (1-2 tiles wide openings on a room edge)
    for (const r of rooms) {
      const sides = [[r.x, r.y - 1, 1, 0, r.w], [r.x, r.y + r.h, 1, 0, r.w], [r.x - 1, r.y, 0, 1, r.h], [r.x + r.w, r.y, 0, 1, r.h]];
      for (const [x0, y0, dx, dy, n] of sides) { let run = []; for (let k = 0; k <= n; k++) { const x = x0 + dx * k, y = y0 + dy * k; const open = k < n && inb(x, y) && t[I(x, y)] === T.FLOOR; if (open) run.push([x, y]); else { if (run.length && run.length <= 2 && rng.ch(0.28)) run.forEach(([a, b]) => t[I(a, b)] = T.DOOR); run = []; } } }
    }
  } else {
    let g = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[I(x, y)] = (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) ? 0 : (rng.r() < 0.56 ? 1 : 0);
    for (let it = 0; it < 5; it++) { const n = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) c += g[I(x + i, y + j)]; n[I(x, y)] = c >= 5 ? 1 : 0; } g = n; }
    const lab = new Int32Array(W * H).fill(-1); let bestL = -1, bestN = 0;
    for (let i0 = 0; i0 < W * H; i0++) { if (!g[i0] || lab[i0] >= 0) continue; const st = [i0]; lab[i0] = i0; let n = 0; while (st.length) { const i = st.pop(); n++; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && g[j] && lab[j] < 0) { lab[j] = i0; st.push(j); } } if (n > bestN) { bestN = n; bestL = i0; } }
    for (let i = 0; i < W * H; i++) t[i] = lab[i] === bestL ? T.FLOOR : T.WALL;
    for (let k = 0; k < 14; k++) { for (let tries = 0; tries < 50; tries++) { const x = rng.i(3, W - 4), y = rng.i(3, H - 4); if (t[I(x, y)]) { rooms.push({ x: x - 2, y: y - 2, w: 4, h: 4, cx: x, cy: y }); break; } } }
  }
  const walk = i => !SOLID_BODY[t[i]] || t[i] === T.DOOR; // doors count as passable for layout (they can be broken / burned)
  let start = rooms[0] ? { x: rooms[0].cx, y: rooms[0].cy } : null;
  if (!start || t[I(start.x, start.y)] !== T.FLOOR) { for (let i = 0; i < W * H; i++) if (t[i] === T.FLOOR) { start = { x: i % W, y: (i / W) | 0 }; break; } }
  const bfs = () => { const D = new Int16Array(W * H).fill(-1); const q = [I(start.x, start.y)]; D[q[0]] = 0; for (let h = 0; h < q.length; h++) { const i = q[h]; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && walk(j) && D[j] < 0) { D[j] = D[i] + 1; q.push(j); } } return [D, q]; };
  let [D, q] = bfs();
  // water pools inside a few big rooms (leave a 2-tile walkable border so nothing gets cut off)
  const startRoom = rooms[0];
  for (const r of rooms) { if (r === startRoom || r.w < 9 || r.h < 7 || !rng.ch(style === 'cave' ? 0 : 0.35)) continue; for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (t[I(x, y)] === T.FLOOR && rng.ch(0.85)) t[I(x, y)] = T.WATER; }
  if (style === 'cave') { for (let k = 0; k < 3; k++) { const r = rng.pick(rooms); if (r === startRoom) continue; for (let y = r.cy - 2; y <= r.cy + 2; y++) for (let x = r.cx - 2; x <= r.cx + 2; x++) if (inb(x, y) && t[I(x, y)] === T.FLOOR && (x - r.cx) ** 2 + (y - r.cy) ** 2 <= 4) t[I(x, y)] = T.WATER; } }
  // grass patches + webs in corners
  for (let k = 0; k < 3 + (floor % 3); k++) { const r = rng.pick(rooms); const cx = r.cx + rng.i(-2, 2), cy = r.cy + rng.i(-2, 2), rad = rng.i(2, 4); for (let y = cy - rad; y <= cy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++) if (inb(x, y) && t[I(x, y)] === T.FLOOR && (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad && rng.ch(0.8)) t[I(x, y)] = T.GRASS; }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (t[I(x, y)] !== T.FLOOR) continue; const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => t[I(x + a, y + b)] === T.WALL).length; if (walls >= 2 && rng.ch(style === 'cave' ? 0.18 : 0.06)) t[I(x, y)] = T.WEB; }
  // secret rooms behind cracked walls, + cracked-wall shortcuts
  const secrets = [], props = [];
  if (style === 'rooms') {
    for (let tries = 0; tries < 60 && secrets.length < 2; tries++) {
      const r = rng.pick(rooms); if (r === startRoom) continue; const side = rng.i(0, 3), w = rng.i(4, 5), h = rng.i(4, 5);
      let sx, sy, wx, wy, dx = 0, dy = 0;
      if (side === 0) { sx = r.x + rng.i(0, Math.max(0, r.w - w)); sy = r.y - h - 1; wx = sx + (w >> 1); wy = r.y - 1; dy = 1; }
      else if (side === 1) { sx = r.x + rng.i(0, Math.max(0, r.w - w)); sy = r.y + r.h + 1; wx = sx + (w >> 1); wy = r.y + r.h; dy = 1; }
      else if (side === 2) { sx = r.x - w - 1; sy = r.y + rng.i(0, Math.max(0, r.h - h)); wx = r.x - 1; wy = sy + (h >> 1); dx = 1; }
      else { sx = r.x + r.w + 1; sy = r.y + rng.i(0, Math.max(0, r.h - h)); wx = r.x + r.w; wy = sy + (h >> 1); dx = 1; }
      let ok = sx > 1 && sy > 1 && sx + w < W - 2 && sy + h < H - 2;
      if (ok) for (let y = sy - 1; y <= sy + h; y++) for (let x = sx - 1; x <= sx + w; x++) if (t[I(x, y)] !== T.WALL) ok = false;
      if (!ok || t[I(wx, wy)] !== T.WALL) continue;
      carveRect(sx, sy, w, h); t[I(wx, wy)] = T.WEAK; if (dy) { if (t[I(wx + 1, wy)] === T.WALL) t[I(wx + 1, wy)] = T.WEAK; } else if (t[I(wx, wy + 1)] === T.WALL) t[I(wx, wy + 1)] = T.WEAK;
      secrets.push({ x: sx, y: sy, w, h, wall: [wx, wy] }); props.push({ type: 'chest', x: sx + (w >> 1), y: sy + (h >> 1) });
    }
    let sc = 0;
    for (let k = 0; k < 400 && sc < 3; k++) { const x = rng.i(2, W - 3), y = rng.i(2, H - 3); if (t[I(x, y)] !== T.WALL) continue;
      const h1 = t[I(x - 1, y)] === T.FLOOR && t[I(x + 1, y)] === T.FLOOR, v1 = t[I(x, y - 1)] === T.FLOOR && t[I(x, y + 1)] === T.FLOOR; if (!h1 && !v1) continue;
      const a = h1 ? I(x - 1, y) : I(x, y - 1), b = h1 ? I(x + 1, y) : I(x, y + 1); if (D[a] < 0 || D[b] < 0 || Math.abs(D[a] - D[b]) < 16) continue; t[I(x, y)] = T.WEAK; sc++; }
  }
  [D, q] = bfs();
  const clear = i => { const x = i % W, y = (i / W) | 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (t[I(x + k, y + j)] !== T.FLOOR && t[I(x + k, y + j)] !== T.GRASS) return false; return true; };
  const reach = q.filter(i => t[i] === T.FLOOR || t[i] === T.GRASS);
  let si = reach[reach.length - 1]; for (let h = reach.length - 1; h > reach.length * 0.7; h--) if (clear(reach[h])) { si = reach[h]; break; }
  const stairs = { x: si % W, y: (si / W) | 0 }; t[si] = T.STAIRS;
  // spawns
  const far = reach.filter(i => D[i] > 12 && t[i] !== T.STAIRS);
  const pool = Object.entries(ENEMIES).filter(([k, e]) => e.minFloor <= floor);
  const enemies = []; const nPacks = Math.min(18, 6 + floor);
  for (let p = 0; p < nPacks && far.length; p++) {
    const c = far[rng.i(0, far.length - 1)], cx = c % W, cy = (c / W) | 0; const n = rng.i(2, 3 + Math.min(3, floor >> 1));
    const type = weighted(pool, e => e[1].w, rng.r)[0];
    for (let k = 0; k < n; k++) { const x = cx + rng.i(-2, 2), y = cy + rng.i(-2, 2); if (inb(x, y) && (t[I(x, y)] === T.FLOOR || t[I(x, y)] === T.GRASS) && D[I(x, y)] > 10) enemies.push({ type: k === 0 || rng.ch(0.6) ? type : weighted(pool, e => e[1].w, rng.r)[0], x, y }); }
  }
  let bossPos = null;
  if (boss) {
    let bi = si; for (let h = reach.length - 1; h > 0; h--) { const i = reach[h]; if (D[i] < D[si] - 6 && D[i] > D[si] - 11 && clear(i)) { bi = i; break; } }
    bossPos = { x: bi % W, y: (bi / W) | 0 }; enemies.push({ type: boss, x: bossPos.x, y: bossPos.y });
    // arena dressing: the Colossus gets pillars to collapse, the Lich gets water to freeze
    const bx = bossPos.x, by = bossPos.y;
    if (boss === 'colossus') for (const [a, b] of [[-4, -3], [4, -3], [-4, 3], [4, 3], [0, -5], [0, 5]]) { const x = bx + a, y = by + b; if (inb(x, y) && t[I(x, y)] === T.FLOOR && Math.abs(x - stairs.x) + Math.abs(y - stairs.y) > 2) t[I(x, y)] = T.PILLAR; }
    if (boss === 'lich') for (let y = by - 5; y <= by + 5; y++) for (let x = bx - 6; x <= bx + 6; x++) if (inb(x, y) && t[I(x, y)] === T.FLOOR && Math.abs(x - bx) > 3 && rng.ch(0.35) && Math.abs(x - stairs.x) + Math.abs(y - stairs.y) > 2) t[I(x, y)] = T.WATER;
  }
  // furniture & props
  for (const r of rooms) { const n = rng.i(0, 3); for (let k = 0; k < n; k++) { const x = rng.i(r.x + 1, r.x + r.w - 2), y = rng.i(r.y + 1, r.y + r.h - 2); if (inb(x, y) && t[I(x, y)] === T.FLOOR && Math.abs(x - start.x) + Math.abs(y - start.y) > 3) props.push({ type: rng.ch(0.45) ? 'barrel' : 'crate', x, y }); }
    if (style === 'rooms' && rng.ch(0.4)) { const x = rng.i(r.x + 1, r.x + r.w - 2), y = r.y; if (t[I(x, y)] === T.FLOOR && t[I(x, y - 1)] === T.WALL && Math.abs(x - start.x) + Math.abs(y - start.y) > 3) props.push({ type: 'shelf', x, y }); } }
  // merchant next to the arrival point
  let merchant = null; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [1, 1]]) { const x = start.x + a, y = start.y + b; if (inb(x, y) && t[I(x, y)] === T.FLOOR) { merchant = { x, y }; break; } }
  return { W, H, t, start, stairs, enemies, props, boss, bossPos, style, rooms, secrets, merchant };
}
