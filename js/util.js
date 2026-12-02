'use strict';
const VERSION = 'v0.1';
const TILE = 8;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function RNG(seed) { const f = mulberry32(seed >>> 0); return { r: f, i: (a, b) => a + Math.floor(f() * (b - a + 1)), pick: a => a[Math.floor(f() * a.length)], ch: p => f() < p, f: (a, b) => a + f() * (b - a) }; }
const rnd = { r: Math.random, i: (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick: a => a[Math.floor(Math.random() * a.length)], ch: p => Math.random() < p, f: (a, b) => a + Math.random() * (b - a) };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; };
const dist = (a, b) => Math.sqrt(dist2(a, b));
function norm(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
function weighted(items, wf, r = Math.random) { let tot = 0; for (const it of items) tot += wf(it); let v = r() * tot; for (const it of items) { v -= wf(it); if (v <= 0) return it; } return items[items.length - 1]; }
