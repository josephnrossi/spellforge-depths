'use strict';
// Generated pixel-art sprites (no image files). Each sprite gets normal / white-flash / frozen variants, plus mirrored copies.
const PAL = {
  h: '#5b3fa8', H: '#8a6ad8', y: '#e8c040', s: '#f0c8a0', e: '#1a1020', r: '#3a5bd0', R: '#26398a', w: '#9a6a3a', o: '#9ff0ff', b: '#3a2a20', d: '#e6e6e6',
};
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function makeSprite(rows, pal) {
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const mk = (fn) => { const c = mkCanvas(w, h), x = c.getContext('2d'); rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.' || ch === ' ' || !pal[ch]) continue; x.fillStyle = fn(pal[ch]); x.fillRect(i, j, 1, 1); } }); return c; };
  const flip = c => { const f = mkCanvas(w, h), x = f.getContext('2d'); x.translate(w, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return f; };
  const n = mk(c => c), wh = mk(() => '#ffffff'), bl = mk(c => frostTint(c)), red = mk(() => '#ff5040');
  return { w, h, v: { n: [n, flip(n)], w: [wh, flip(wh)], b: [bl, flip(bl)], r: [red, flip(red)] } };
}
function frostTint(hex) { const v = parseInt(hex.slice(1), 16), r = v >> 16, g = v >> 8 & 255, b = v & 255; const l = (r + g + b) / 3; return `rgb(${(l * .5 + 60) | 0},${(l * .8 + 90) | 0},${Math.min(255, l + 150) | 0})`; }
function drawSpr(ctx, s, x, y, flip, variant = 'n') { ctx.drawImage(s.v[variant][flip ? 1 : 0], Math.round(x - s.w / 2), Math.round(y - s.h)); }

const SPR = {};
function buildSprites() {
  const wizRows = [
    '....hH....', '...hhH...o', '..hhhhH..w', '.yyyyyyy.w', '...ssse..w', '...dddd..w',
    '..rrrrrrrw', '.rRrrrrr.w', '.rRrrrrr.w', '.rRrrrrr.w', '..RRRRR..w', '..b...b..w'];
  SPR.wiz = [makeSprite(wizRows, PAL), makeSprite(wizRows.slice(0, 11).concat(['...b.b...w']), PAL)];
  const gP = { g: '#5fae4a', G: '#3a7a30', R: '#ff3030', c: '#dddddd', m: '#2a1010' };
  SPR.ghoul = [makeSprite(['..ggg....', '.gGgggg..', '.gRgRgg..', '.ggmmggg.', '..gggg.c.', '.ggGgggc.', '.gGgggg..', '..g..g...', '.gg..gg..'], gP),
    makeSprite(['..ggg....', '.gGgggg..', '.gRgRgg..', '.ggmmggg.', '..ggggc..', '.ggGgggc.', '.gGgggg..', '..g.g....', '.gg.gg...'], gP)];
  const sP = { p: '#6a2a8a', P: '#4a1a6a', b: '#e8e0c8', E: '#ff60ff', k: '#c8c0a8', o: '#ff60ff' };
  SPR.skel = [makeSprite(['...ppp..o', '..ppppp.k', '..bbbbb.k', '..bEbEb.k', '..bbbbb.k', '...b.b..k', '.ppppppbk', '..ppppp.k', '..ppppp.k', '..pPpPp.k', '...b.b...'], sP)];
  SPR.skel.push(SPR.skel[0]);
  const oP = { L: '#a0a0b0', s: '#7a7a88', D: '#4a4a58', C: '#60e0ff', m: '#4a8a3a' };
  SPR.golem = [makeSprite(['....LLLLL....', '...LsssssD...', '...sCsssCs...', '...sssssssD..', '.LLsssssssLL.', 'LsssDsssDsssD', 'LssssmssssssD', 'Lss.sssss.ssD', '.DD.sssss.DD.', '....sssss....', '...ssD.sss...', '...sD...sD...', '..DDD...DDD..'], oP)];
  SPR.golem.push(makeSprite(['....LLLLL....', '...LsssssD...', '...sCsssCs...', '...sssssssD..', '.LLsssssssLL.', 'LsssDsssDsssD', 'LssssmssssssD', 'Lss.sssss.ssD', '.DD.sssss.DD.', '....sssss....', '...sss.ssD...', '...sD..sD....', '..DDD.DDD....'], oP));
  const bP = { x: '#a8c050', X: '#e0f080', D: '#6a8030', E: '#200808', m: '#601818' };
  SPR.bloat = [makeSprite(['...xxxxx...', '..xXxxxXx..', '.xxxxxxxxx.', 'xxXxExxExxx', 'xxxxxxxxxXx', 'xXxxmmmxxxx', 'xxxxxxxxXxx', '.xxXxxxxxx.', '..DxxxxxD..', '...D...D...'], bP)];
  SPR.bloat.push(makeSprite(['..xxxxxxx..', '.xXxxxxxXx.', 'xxxxxxxxxxx', 'xxXxExxExxx', 'xxxxxxxxxXx', 'xXxxmmmxxxx', 'xxxxxxxxXxx', 'xxxXxxxxxxx', '.DxxxxxxxD.', '..D.....D..'], bP));
  const kP = { y: '#e8c040', b: '#e8e0c8', E: '#ff2020', t: '#302020', a: '#3a3a4a', A: '#6a6a80', R: '#d02040' };
  const boss = ['....y..y..y.....', '....yyyyyyy.....', '...bbbbbbbbb....', '..bbbbbbbbbbb...', '..bbEEbbbEEbb...', '..bbEEbbbEEbb...', '..bbbbb.bbbbb...', '...bbtbtbtbb....', '.aaabbbbbbbaaa..', 'aaAaaaaaaaaaAaa.', 'aAaa.aaaaa.aaAa.', 'aaa..aRRRa..aaa.', '.bb..aaaaa..bb..', '.....aa.aa......', '....bb...bb.....', '...aaa...aaa....'];
  const x2 = rows => rows.flatMap(r => { const d = [...r].map(c => c + c).join(''); return [d, d]; });
  const boss2 = boss.slice(0, 13).concat(['.....aa..aa.....', '....bb....bb....', '...aaa....aaa...']);
  SPR.boss = [makeSprite(x2(boss), kP), makeSprite(x2(boss2), kP)];
  SPR.crate = makeSprite(['DDDDDDDD', 'DLLLLLLD', 'DLDLLDLD', 'DLLDDLLD', 'DLLDDLLD', 'DLDLLDLD', 'DLLLLLLD', 'DDDDDDDD'], { D: '#5a3a1a', L: '#9a6a32' });
  SPR.barrel = makeSprite(['.BBBBB.', 'rrrrrrr', 'rrrYrrr', 'rrYYYrr', 'BBBBBBB', 'rrrrrrr', 'rrrrrrr', '.BBBBB.'], { B: '#303030', r: '#b03020', Y: '#ffd040' });
  const iP = { o: '#9ff0ff', w: '#b07a40', h: '#7a5ad0', y: '#e8c040', r: '#4a6be0', g: '#40e080', G: '#20a050' };
  SPR.icon = {
    staff: makeSprite(['......oo', '.....ooo', '....w.o.', '...w....', '..w.....', '.w......', 'w.......', '........'], iP),
    hat: makeSprite(['....h...', '...hh...', '...hhh..', '..hhhh..', '..hhhhh.', '.yyyyyy.', 'hhhhhhhh', '........'], iP),
    robe: makeSprite(['..r..r..', '.rrrrrr.', 'rrryyrrr', 'r.rrrr.r', '..rrrr..', '..rrrr..', '.rrrrrr.', '.rrrrrr.'], iP),
    ring: makeSprite(['...gg...', '..gGGg..', '...yy...', '.yy..yy.', 'y......y', 'y......y', '.yy..yy.', '...yy...'], iP),
    amulet: makeSprite(['y......y', '.y....y.', '..y..y..', '...yy...', '..GGGG..', '..GggG..', '..GGGG..', '...GG...'], iP),
  };
  // soft light sprite for the darkness overlay
  const L = mkCanvas(128, 128), lx = L.getContext('2d'); const gr = lx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = gr; lx.fillRect(0, 0, 128, 128); SPR.light = L;
}
function iconURL(slot, scale = 6) { const s = SPR.icon[slot]; const c = mkCanvas(s.w * scale, s.h * scale), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s.v.n[0], 0, 0, c.width, c.height); return c.toDataURL(); }
