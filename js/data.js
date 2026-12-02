'use strict';
const SPELLS = {
  missile: { name: 'Magic Missile', short: 'Missile', el: 'arcane', mana: 2, cd: 0.26, dmg: 6, range: 150, color: '#c79bff', glyph: '✦', desc: 'Fast homing bolt that ricochets off walls.' },
  fireball: { name: 'Fireball', short: 'Fireball', el: 'fire', mana: 11, cd: 0.85, dmg: 15, range: 130, color: '#ff8a30', glyph: '🔥', desc: 'Explodes on impact: area damage, big knockback, ignites foes and barrels.' },
  nova: { name: 'Frost Nova', short: 'Nova', el: 'frost', mana: 15, cd: 3.5, dmg: 9, range: 42, color: '#8fe8ff', glyph: '❄', desc: 'Ring of ice: chills and freezes nearby foes and pushes them away.' },
  chain: { name: 'Chain Lightning', short: 'Chain', el: 'lightning', mana: 12, cd: 1.0, dmg: 11, range: 100, color: '#fff27a', glyph: '⚡', desc: 'Arcs to the nearest foe, then jumps between enemies.' },
  blink: { name: 'Blink', short: 'Blink', el: 'arcane', mana: 6, cd: 1.4, dmg: 0, range: 52, color: '#b0e0ff', glyph: '➶', desc: 'Teleport a short distance. Brief invulnerability.' },
};
const SPELL_SLOTS = ['missile', 'fireball', 'nova', 'chain'];
// Skill tree: 5 columns (Arcane, Fire, Frost, Storm, Utility) x 3 tiers.
const SKILLS = [
  { id: 'missile', col: 0, row: 0, name: 'Magic Missile', type: 'spell', max: 5, lvl: 1, desc: '+25% missile damage per rank.' },
  { id: 'ricochet', col: 0, row: 1, name: 'Ricochet', type: 'passive', max: 2, lvl: 3, req: 'missile', desc: '+1 missile bounce per rank.' },
  { id: 'mastery', col: 0, row: 2, name: 'Arcane Mastery', type: 'passive', max: 5, lvl: 6, req: 'ricochet', desc: '+8% all spell damage per rank.' },
  { id: 'fireball', col: 1, row: 0, name: 'Fireball', type: 'spell', max: 5, lvl: 2, desc: 'Unlock Fireball. +25% damage per rank.' },
  { id: 'pyro', col: 1, row: 1, name: 'Pyromancy', type: 'passive', max: 3, lvl: 4, req: 'fireball', desc: '+35% burn damage per rank.' },
  { id: 'combust', col: 1, row: 2, name: 'Combustion', type: 'passive', max: 3, lvl: 7, req: 'pyro', desc: '+15% explosion radius and force per rank.' },
  { id: 'nova', col: 2, row: 0, name: 'Frost Nova', type: 'spell', max: 5, lvl: 3, desc: 'Unlock Frost Nova. +25% damage per rank.' },
  { id: 'shatter', col: 2, row: 1, name: 'Shatter', type: 'passive', max: 3, lvl: 5, req: 'nova', desc: 'Frozen foes take +25% damage per rank.' },
  { id: 'glacial', col: 2, row: 2, name: 'Glacial Grip', type: 'passive', max: 3, lvl: 8, req: 'shatter', desc: '+25% freeze/chill duration per rank.' },
  { id: 'chain', col: 3, row: 0, name: 'Chain Lightning', type: 'spell', max: 5, lvl: 4, desc: 'Unlock Chain Lightning. +25% damage per rank.' },
  { id: 'conductor', col: 3, row: 1, name: 'Conductor', type: 'passive', max: 3, lvl: 6, req: 'chain', desc: '+1 chain jump per rank.' },
  { id: 'overload', col: 3, row: 2, name: 'Overload', type: 'passive', max: 3, lvl: 9, req: 'conductor', desc: '+4% critical chance per rank.' },
  { id: 'blink', col: 4, row: 0, name: 'Blink', type: 'spell', max: 3, lvl: 1, desc: '+20% blink distance, -15% cooldown per rank.' },
  { id: 'flow', col: 4, row: 1, name: 'Mana Flow', type: 'passive', max: 3, lvl: 3, desc: '+25% mana regeneration per rank.' },
  { id: 'fort', col: 4, row: 2, name: 'Fortitude', type: 'passive', max: 3, lvl: 5, req: 'flow', desc: '+10% max life per rank.' },
];
const SKILL_COLS = ['Arcane', 'Fire', 'Frost', 'Storm', 'Arcana'];
const ENEMIES = {
  ghoul: { name: 'Ghoul', hp: 16, speed: 46, r: 3.5, mass: 1, dmg: 5, xp: 6, ai: 'rush', minFloor: 1, w: 10 },
  skel: { name: 'Bone Mage', hp: 13, speed: 32, r: 3.5, mass: 1, dmg: 6, xp: 8, ai: 'ranged', minFloor: 1, w: 6 },
  bloat: { name: 'Bloater', hp: 12, speed: 38, r: 4.5, mass: 1.4, dmg: 14, xp: 7, ai: 'exploder', minFloor: 2, w: 5 },
  golem: { name: 'Stone Golem', hp: 60, speed: 20, r: 6, mass: 6, dmg: 12, xp: 16, ai: 'tank', minFloor: 2, w: 3 },
  boss: { name: 'Bone Warden', hp: 360, speed: 26, r: 11, mass: 14, dmg: 14, xp: 120, ai: 'boss', minFloor: 99, w: 0 },
};
const SLOTS = ['staff', 'hat', 'robe', 'ring', 'amulet'];
const BASES = {
  staff: [['Gnarled Staff', 1], ['Runed Staff', 3], ['Arcane Rod', 6], ['Void Scepter', 10]],
  hat: [['Pointed Hat', 1], ['Mystic Cowl', 3], ['Sage Crown', 6], ['Astral Hood', 10]],
  robe: [['Apprentice Robe', 1], ['Silk Vestments', 3], ['Warded Robe', 6], ['Archmage Mantle', 10]],
  ring: [['Copper Ring', 1], ['Silver Band', 3], ['Gold Signet', 6], ['Star Loop', 10]],
  amulet: [['Bone Charm', 1], ['Jade Pendant', 3], ['Sun Amulet', 6], ['Eye of Ages', 10]],
};
const RARITY = {
  common: { name: 'Common', color: '#d8d8d8', affixes: [0, 0], w: 58 },
  magic: { name: 'Magic', color: '#6aa8ff', affixes: [1, 2], w: 30 },
  rare: { name: 'Rare', color: '#ffd84a', affixes: [3, 4], w: 10 },
  legendary: { name: 'Legendary', color: '#ff8a1e', affixes: [3, 4], w: 2 },
};
// key, label, min, max, slots ('*' = any), pct?
const AFFIXES = [
  ['fireDmg', 'Fire Damage', 6, 20, '*', 1], ['frostDmg', 'Frost Damage', 6, 20, '*', 1], ['lightDmg', 'Lightning Damage', 6, 20, '*', 1], ['arcaneDmg', 'Arcane Damage', 6, 20, '*', 1],
  ['spellDmg', 'Spell Damage', 4, 14, 'staff ring amulet', 1], ['castSpeed', 'Cast Speed', 3, 12, 'staff ring amulet hat', 1],
  ['manaRegen', 'Mana Regen', 10, 40, '*', 1], ['maxMana', 'Max Mana', 6, 24, '*', 0], ['maxLife', 'Max Life', 6, 30, 'hat robe amulet ring', 0],
  ['chainChance', 'Chance to Chain', 5, 18, 'staff ring amulet', 1], ['lifeSteal', 'Life Steal', 1, 4, 'staff ring amulet', 1],
  ['spellLevel', 'to All Spell Levels', 1, 1, 'staff amulet', 0], ['crit', 'Critical Chance', 2, 8, '*', 1], ['moveSpeed', 'Move Speed', 3, 10, 'robe hat amulet', 1],
  ['armor', 'Armor', 4, 18, 'hat robe', 0], ['int', 'Intelligence', 2, 8, '*', 0], ['vit', 'Vitality', 2, 8, '*', 0], ['dex', 'Dexterity', 2, 8, '*', 0],
];
const LEGENDS = {
  staff: { name: 'Emberheart', power: 'doubleBoom', text: 'Fireballs explode a second time.' },
  hat: { name: 'Stormcaller Crown', power: 'stormChains', text: 'Chain Lightning jumps +3 more times.' },
  robe: { name: 'Rimewoven Robe', power: 'blinkNova', text: 'Blink releases a free Frost Nova.' },
  ring: { name: 'Ricochet Loop', power: 'splitMissile', text: 'Magic Missiles split in two when they bounce.' },
  amulet: { name: 'Leech Idol', power: 'killHeal', text: 'Kills restore 4% of your life.' },
};
const STAT_LABEL = Object.fromEntries(AFFIXES.map(a => [a[0], a[1]]));
STAT_LABEL.armorBase = 'Armor'; STAT_LABEL.dmgBase = 'Spell Damage';
