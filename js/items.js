'use strict';
const OF_WORD = { fireDmg: 'Embers', frostDmg: 'Frost', lightDmg: 'Storms', arcaneDmg: 'Sorcery', spellDmg: 'Power', castSpeed: 'Haste', manaRegen: 'Flow', maxMana: 'the Mind', maxLife: 'Life', chainChance: 'Arcing', lifeSteal: 'the Leech', spellLevel: 'Mastery', crit: 'Precision', moveSpeed: 'Swiftness', armor: 'Warding', int: 'Intellect', vit: 'Vigor', dex: 'Grace', partPower: 'Maiming', headDmg: 'the Headsman' };
const RARE_A = ['Doom', 'Grim', 'Storm', 'Soul', 'Dusk', 'Rune', 'Ash', 'Star', 'Blood', 'Wraith', 'Hex', 'Night'];
const RARE_B = { staff: ['Bite', 'Call', 'Branch', 'Song'], hat: ['Crest', 'Veil', 'Peak', 'Gaze'], robe: ['Shroud', 'Wrap', 'Mantle', 'Weave'], ring: ['Coil', 'Loop', 'Knot', 'Spiral'], amulet: ['Mark', 'Eye', 'Heart', 'Ward'] };
let itemSeq = 1;
function rollRarity(ilvl, boost = 0) {
  const w = r => RARITY[r].w * (r === 'common' ? Math.max(0.25, 1 - ilvl * 0.04 - boost) : r === 'legendary' ? 1 + ilvl * 0.12 + boost * 8 : 1 + ilvl * 0.05 + boost * 2);
  return weighted(Object.keys(RARITY), w);
}
function makeItem(ilvl, opt = {}) {
  const slot = opt.slot || rnd.pick(SLOTS);
  const rarity = opt.rarity || rollRarity(ilvl, opt.boost || 0);
  const bases = BASES[slot].filter(b => b[1] <= ilvl + 1); const base = bases[bases.length - 1 - rnd.i(0, Math.min(1, bases.length - 1))];
  const tier = BASES[slot].indexOf(base);
  const imp = {};
  if (slot === 'staff') imp.spellDmg = 6 + tier * 6 + Math.round(ilvl * 1.2);
  if (slot === 'hat') imp.armor = 3 + tier * 3 + ilvl;
  if (slot === 'robe') imp.armor = 6 + tier * 5 + ilvl * 2;
  if (slot === 'ring') imp.maxMana = 4 + tier * 4 + ilvl;
  if (slot === 'amulet') imp.manaRegen = 8 + tier * 6 + ilvl * 2;
  const pool = AFFIXES.filter(a => a[4] === '*' || a[4].split(' ').includes(slot));
  const [lo, hi] = RARITY[rarity].affixes; const n = rnd.i(lo, hi); const aff = []; const used = new Set();
  let guard = 0;
  while (aff.length < n && guard++ < 50) {
    const a = rnd.pick(pool); if (used.has(a[0])) continue;
    if (a[0] === 'spellLevel' && rarity !== 'rare' && rarity !== 'legendary') continue;
    used.add(a[0]);
    let v = (a[2] + Math.random() * (a[3] - a[2])) * (1 + ilvl * 0.06);
    if (a[0] === 'spellLevel') v = 1; if (a[0] === 'lifeSteal') v = Math.min(8, v);
    aff.push([a[0], Math.max(1, Math.round(v))]);
  }
  let name = base[0], power = null;
  if (rarity === 'magic') name = base[0] + ' of ' + OF_WORD[aff[0][0]];
  if (rarity === 'rare') name = rnd.pick(RARE_A) + ' ' + rnd.pick(RARE_B[slot]);
  if (rarity === 'legendary') { name = LEGENDS[slot].name; power = LEGENDS[slot].power; }
  const stats = { ...imp }; for (const [k, v] of aff) stats[k] = (stats[k] || 0) + v;
  return { id: 'i' + Date.now().toString(36) + (itemSeq++), slot, base: base[0], rarity, name, ilvl, imp, aff, stats, power };
}
function statLine(k, v) { const a = AFFIXES.find(x => x[0] === k); const pct = a ? a[5] : 0; if (k === 'spellLevel') return `+${v} to All Spell Levels`; return `${v >= 0 ? '+' : ''}${v}${pct ? '%' : ''} ${STAT_LABEL[k] || k}`; }
function compareItems(item, eq) {
  const keys = new Set([...Object.keys(item.stats), ...Object.keys(eq ? eq.stats : {})]); const out = [];
  for (const k of keys) { const d = (item.stats[k] || 0) - (eq ? eq.stats[k] || 0 : 0); if (d) out.push([k, d]); }
  return out.sort((a, b) => b[1] - a[1]);
}
function itemValue(it) { return Math.round((1 + it.ilvl) * { common: 2, magic: 6, rare: 15, legendary: 40 }[it.rarity]); }
// Reroll the affixes of an item: same slot, base, rarity and item level (a legendary keeps its power and name).
function rerollItem(it) {
  let n;
  for (let k = 0; k < 6; k++) { n = makeItem(it.ilvl, { slot: it.slot, rarity: it.rarity }); if (n.base === it.base) break; }
  n.base = it.base; if (it.rarity === 'common' || it.rarity === 'legendary') n.name = it.name;
  if (it.rarity === 'magic') n.name = it.base + ' of ' + (n.aff[0] ? OF_WORD[n.aff[0][0]] : 'Fortune');
  n.imp = { ...it.imp }; const stats = { ...it.imp }; for (const [k, v] of n.aff) stats[k] = (stats[k] || 0) + v; n.stats = stats;
  n.rerolls = (it.rerolls || 0) + 1; n.id = it.id; return n;
}
const rerollCost = it => Math.round(itemValue(it) * 1.2 * (1 + 0.5 * (it.rerolls || 0)));
