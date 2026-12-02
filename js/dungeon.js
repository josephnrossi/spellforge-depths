'use strict';
// Procedural floors: rooms+corridors or cellular caves, stairs at the farthest reachable point.
function genFloor(seed, floor) {
  const rng = RNG((seed * 7919 + floor * 104729) >>> 0);
  const W = Math.min(84, 54 + floor * 3), H = Math.min(62, 40 + floor * 2);
  const t = new Uint8Array(W * H); const I = (x, y) => y * W + x;
  const style = floor % 3 === 2 ? 'cave' : 'rooms';
  const rooms = [];
  const carveRect = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x > 0 && y > 0 && x < W - 1 && y < H - 1) t[I(x, y)] = 1; };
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
    // pillars in big rooms for cover / ricochet play
    rooms.forEach(r => { if (r.w >= 10 && r.h >= 8 && rng.ch(0.5)) { t[I(r.x + 3, r.y + 3)] = 0; t[I(r.x + r.w - 4, r.y + 3)] = 0; t[I(r.x + 3, r.y + r.h - 4)] = 0; t[I(r.x + r.w - 4, r.y + r.h - 4)] = 0; } });
  } else {
    let g = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[I(x, y)] = (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) ? 0 : (rng.r() < 0.56 ? 1 : 0);
    for (let it = 0; it < 5; it++) { const n = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) c += g[I(x + i, y + j)]; n[I(x, y)] = c >= 5 ? 1 : 0; } g = n; }
    // keep largest region
    const lab = new Int32Array(W * H).fill(-1); let bestL = -1, bestN = 0;
    for (let i0 = 0; i0 < W * H; i0++) { if (!g[i0] || lab[i0] >= 0) continue; const st = [i0]; lab[i0] = i0; let n = 0; while (st.length) { const i = st.pop(); n++; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && g[j] && lab[j] < 0) { lab[j] = i0; st.push(j); } } if (n > bestN) { bestN = n; bestL = i0; } }
    for (let i = 0; i < W * H; i++) t[i] = lab[i] === bestL ? 1 : 0;
    for (let k = 0; k < 14; k++) { for (let tries = 0; tries < 50; tries++) { const x = rng.i(3, W - 4), y = rng.i(3, H - 4); if (t[I(x, y)]) { rooms.push({ x: x - 2, y: y - 2, w: 4, h: 4, cx: x, cy: y }); break; } } }
  }
  // start + BFS distance
  const open = i => t[i] > 0;
  let start = rooms[0] ? { x: rooms[0].cx, y: rooms[0].cy } : null;
  if (!start || !open(I(start.x, start.y))) { for (let i = 0; i < W * H; i++) if (open(i)) { start = { x: i % W, y: (i / W) | 0 }; break; } }
  const D = new Int16Array(W * H).fill(-1); const q = [I(start.x, start.y)]; D[q[0]] = 0;
  for (let h = 0; h < q.length; h++) { const i = q[h]; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && open(j) && D[j] < 0) { D[j] = D[i] + 1; q.push(j); } }
  const clear = i => { const x = i % W, y = (i / W) | 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (!open(I(x + k, y + j))) return false; return true; };
  let si = q[q.length - 1]; for (let h = q.length - 1; h > q.length * 0.7; h--) if (clear(q[h])) { si = q[h]; break; }
  const stairs = { x: si % W, y: (si / W) | 0 }; t[si] = 2;
  const boss = floor % 3 === 0;
  // spawns
  const far = q.filter(i => D[i] > 12 && t[i] === 1);
  const pool = Object.entries(ENEMIES).filter(([k, e]) => e.minFloor <= floor);
  const enemies = []; const nPacks = Math.min(18, 6 + floor);
  for (let p = 0; p < nPacks && far.length; p++) {
    const c = far[rng.i(0, far.length - 1)], cx = c % W, cy = (c / W) | 0; const n = rng.i(2, 3 + Math.min(3, floor >> 1));
    const type = weighted(pool, e => e[1].w, rng.r)[0];
    for (let k = 0; k < n; k++) { const x = cx + rng.i(-2, 2), y = cy + rng.i(-2, 2); if (x > 0 && y > 0 && x < W && y < H && open(I(x, y)) && D[I(x, y)] > 10) enemies.push({ type: k === 0 || rng.ch(0.6) ? type : weighted(pool, e => e[1].w, rng.r)[0], x, y }); }
  }
  if (boss) { let bi = si; for (let h = q.length - 1; h > 0; h--) { const i = q[h]; if (D[i] < D[si] - 5 && D[i] > D[si] - 9 && clear(i)) { bi = i; break; } } enemies.push({ type: 'boss', x: bi % W, y: (bi / W) | 0 }); }
  const props = [];
  for (const r of rooms) { const n = rng.i(0, 3); for (let k = 0; k < n; k++) { const x = rng.i(r.x + 1, r.x + r.w - 2), y = rng.i(r.y + 1, r.y + r.h - 2); if (open(I(x, y)) && t[I(x, y)] !== 2 && Math.abs(x - start.x) + Math.abs(y - start.y) > 2) props.push({ type: rng.ch(0.45) ? 'barrel' : 'crate', x, y }); } }
  return { W, H, t, start, stairs, enemies, props, boss, style, rooms };
}
