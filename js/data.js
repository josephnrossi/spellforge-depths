'use strict';
const SPELLS = {
  missile: { name: 'Magic Missile', short: 'Missile', el: 'arcane', mana: 2, cd: 0.26, dmg: 6, range: 150, color: '#c79bff', desc: 'Fast homing bolt that ricochets off walls. Hits the body part you pick.' },
  fireball: { name: 'Fireball', short: 'Fireball', el: 'fire', mana: 11, cd: 0.85, dmg: 15, range: 140, color: '#ff8a30', desc: 'Lands on your target and explodes: area damage, big knockback, burns foes, doors, grass and webs, blasts cracked walls.' },
  nova: { name: 'Frost Nova', short: 'Nova', el: 'frost', mana: 15, cd: 3.5, dmg: 9, range: 42, color: '#8fe8ff', desc: 'Ring of ice around you: chills and freezes foes, pushes them away, freezes water into walkable ice.' },
  chain: { name: 'Chain Lightning', short: 'Chain', el: 'lightning', mana: 12, cd: 1.0, dmg: 11, range: 110, color: '#fff27a', desc: 'Arcs to your target, then jumps between enemies. Electrifies water.' },
  ray: { name: 'Ray of Frost', short: 'Ray', el: 'frost', mana: 9, cd: 0, dmg: 15, range: 118, color: '#9fe8ff', channel: true, desc: 'Hold to channel a freezing beam at your target. Stacks Chill (slows), then Freezes at 10 stacks. Freezes water, cools lava.' },
  blink: { name: 'Blink', short: 'Blink', el: 'arcane', mana: 6, cd: 1.4, dmg: 0, range: 52, color: '#b0e0ff', desc: 'Teleport in your movement direction. Brief invulnerability.' },
};
const SPELL_SLOTS = ['missile', 'fireball', 'nova', 'chain', 'ray'];
// Skill tree: 6 columns x up to 4 tiers.
const SKILLS = [
  { id: 'missile', col: 0, row: 0, name: 'Magic Missile', type: 'spell', max: 5, lvl: 1, desc: '+25% missile damage per rank.' },
  { id: 'ricochet', col: 0, row: 1, name: 'Ricochet', type: 'passive', max: 2, lvl: 3, req: 'missile', desc: '+1 missile bounce per rank.' },
  { id: 'mastery', col: 0, row: 2, name: 'Arcane Mastery', type: 'passive', max: 5, lvl: 6, req: 'ricochet', desc: '+8% all spell damage per rank.' },
  { id: 'weakspot', col: 0, row: 3, name: 'Weak Spots', type: 'passive', max: 3, lvl: 4, req: 'missile', desc: 'Body-part effects (cripple, daze, weaken) last 25% longer and part hits deal +10% damage per rank.' },
  { id: 'fireball', col: 1, row: 0, name: 'Fireball', type: 'spell', max: 5, lvl: 2, desc: 'Unlock Fireball. +25% damage per rank.' },
  { id: 'pyro', col: 1, row: 1, name: 'Pyromancy', type: 'passive', max: 3, lvl: 4, req: 'fireball', desc: '+35% burn damage per rank.' },
  { id: 'combust', col: 1, row: 2, name: 'Combustion', type: 'passive', max: 3, lvl: 7, req: 'pyro', desc: '+15% explosion radius and force per rank. Explosions hit walls harder.' },
  { id: 'nova', col: 2, row: 0, name: 'Frost Nova', type: 'spell', max: 5, lvl: 3, desc: 'Unlock Frost Nova. +25% damage per rank.' },
  { id: 'shatter', col: 2, row: 1, name: 'Shatter', type: 'passive', max: 3, lvl: 5, req: 'nova', desc: 'Frozen foes take +25% damage per rank.' },
  { id: 'glacial', col: 2, row: 2, name: 'Glacial Grip', type: 'passive', max: 3, lvl: 8, req: 'shatter', desc: '+25% freeze/chill duration per rank.' },
  { id: 'ray', col: 3, row: 0, name: 'Ray of Frost', type: 'spell', max: 5, lvl: 3, desc: 'Unlock Ray of Frost. +25% beam damage per rank.' },
  { id: 'deepfreeze', col: 3, row: 1, name: 'Deep Freeze', type: 'passive', max: 3, lvl: 5, req: 'ray', desc: 'Ray adds +1 extra Chill stack per tick per rank (freezes faster).' },
  { id: 'frostbite', col: 3, row: 2, name: 'Frostbite', type: 'passive', max: 3, lvl: 7, req: 'deepfreeze', desc: '+25% Ray damage and +1.5% slow per Chill stack per rank.' },
  { id: 'chain', col: 4, row: 0, name: 'Chain Lightning', type: 'spell', max: 5, lvl: 4, desc: 'Unlock Chain Lightning. +25% damage per rank.' },
  { id: 'conductor', col: 4, row: 1, name: 'Conductor', type: 'passive', max: 3, lvl: 6, req: 'chain', desc: '+1 chain jump per rank. Water shocks hit 20% harder.' },
  { id: 'overload', col: 4, row: 2, name: 'Overload', type: 'passive', max: 3, lvl: 9, req: 'conductor', desc: '+4% critical chance per rank.' },
  { id: 'blink', col: 5, row: 0, name: 'Blink', type: 'spell', max: 3, lvl: 1, desc: '+20% blink distance, -15% cooldown per rank.' },
  { id: 'flow', col: 5, row: 1, name: 'Mana Flow', type: 'passive', max: 3, lvl: 3, desc: '+25% mana regeneration per rank.' },
  { id: 'fort', col: 5, row: 2, name: 'Fortitude', type: 'passive', max: 3, lvl: 5, req: 'flow', desc: '+10% max life per rank.' },
];
const SKILL_COLS = ['Arcane', 'Fire', 'Frost', 'Ice Ray', 'Storm', 'Arcana'];
// body parts: [top, bottom] as a fraction of sprite height (used for hit flashes, reticle marker and labels)
const PARTS = {
  head: { name: 'HEAD', mult: 1.3, color: '#ffd84a', effect: 'Dazed: attacks miss more' },
  body: { name: 'BODY', mult: 1, color: '#ffffff', effect: 'Full damage' },
  legs: { name: 'LEGS', mult: 0.9, color: '#7fe0ff', effect: 'Crippled: moves slower' },
  arms: { name: 'ARMS', mult: 0.9, color: '#ff9a50', effect: 'Weakened: attacks slower, hit softer' },
  core: { name: 'CORE', mult: 1.8, color: '#ff4060', effect: 'Weak point: big damage' },
};
const P3 = { head: [0, 0.38], body: [0.38, 0.72], legs: [0.72, 1] };
const ENEMIES = {
  ghoul: { name: 'Ghoul', hp: 16, speed: 46, r: 3.5, mass: 1, dmg: 5, xp: 6, ai: 'rush', minFloor: 1, w: 10, parts: P3 },
  skel: { name: 'Bone Mage', hp: 13, speed: 32, r: 3.5, mass: 1, dmg: 6, xp: 8, ai: 'ranged', minFloor: 1, w: 6, parts: { head: [0, 0.45], body: [0.45, 0.85], legs: [0.85, 1] } },
  bloat: { name: 'Bloater', hp: 12, speed: 38, r: 4.5, mass: 1.4, dmg: 14, xp: 7, ai: 'exploder', minFloor: 2, w: 5, parts: { head: [0, 0.4], body: [0.4, 0.8], legs: [0.8, 1] } },
  golem: { name: 'Stone Golem', hp: 60, speed: 20, r: 6, mass: 6, dmg: 12, xp: 16, ai: 'tank', minFloor: 2, w: 3, parts: { head: [0, 0.3], arms: [0.3, 0.62], legs: [0.62, 1] } },
  boss: { name: 'Bone Warden', boss: true, hp: 360, speed: 26, r: 11, mass: 14, dmg: 14, xp: 120, ai: 'boss', minFloor: 99, w: 0, parts: { head: [0, 0.45], arms: [0.5, 0.75], legs: [0.8, 1] }, hint: 'Hit its legs to slow its charge' },
  wyrm: { name: 'Magma Wyrm', boss: true, hp: 520, speed: 34, r: 11, mass: 18, dmg: 15, xp: 170, ai: 'wyrm', minFloor: 99, w: 0, parts: { head: [0, 0.45], core: [0.55, 0.85], body: [0.45, 1] }, hint: 'It cracks the floor into lava. Ray of Frost cools lava. Hit the glowing belly' },
  lich: { name: 'Frost Lich', boss: true, hp: 440, speed: 30, r: 8, mass: 10, dmg: 13, xp: 170, ai: 'lich', minFloor: 99, w: 0, float: true, parts: { head: [0, 0.3], core: [0.5, 0.7], arms: [0.35, 0.55], body: [0.7, 1] }, hint: 'Shatter its ice walls with Fireball. Hit the green phylactery to stagger it' },
  colossus: { name: 'Stone Colossus', boss: true, hp: 700, speed: 18, r: 13, mass: 40, dmg: 18, xp: 220, ai: 'colossus', minFloor: 99, w: 0, parts: { head: [0, 0.2], core: [0.36, 0.55], arms: [0.25, 0.65], legs: [0.65, 1] }, hint: 'It collapses pillars. Its core opens after a slam: strike then' },
};
const BOSS_ROTATION = ['boss', 'wyrm', 'lich', 'colossus'];
const bossForFloor = f => BOSS_ROTATION[(Math.floor(f / 3) - 1) % BOSS_ROTATION.length];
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
  ['partPower', 'Body-Part Effects', 10, 35, '*', 1], ['headDmg', 'Headshot Damage', 8, 25, 'staff ring amulet hat', 1],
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
// tiles
const T = { WALL: 0, FLOOR: 1, STAIRS: 2, WEAK: 3, PILLAR: 4, DOOR: 5, WATER: 6, ICE: 7, GRASS: 8, WEB: 9, LAVA: 10, ICEWALL: 11 };
const SOLID_BODY = new Uint8Array(16), SOLID_PROJ = new Uint8Array(16), OPAQUE = new Uint8Array(16), FLAMMABLE = new Uint8Array(16), TILE_HP = new Float32Array(16);
[T.WALL, T.WEAK, T.PILLAR, T.DOOR, T.WATER, T.ICEWALL].forEach(t => SOLID_BODY[t] = 1);
[T.WALL, T.WEAK, T.PILLAR, T.DOOR, T.ICEWALL].forEach(t => SOLID_PROJ[t] = 1);
[T.WALL, T.WEAK, T.PILLAR, T.DOOR].forEach(t => OPAQUE[t] = 1);
[T.DOOR, T.GRASS, T.WEB].forEach(t => FLAMMABLE[t] = 1);
TILE_HP[T.WALL] = 140; TILE_HP[T.WEAK] = 18; TILE_HP[T.PILLAR] = 45; TILE_HP[T.DOOR] = 14; TILE_HP[T.ICEWALL] = 24;
const WHATS_NEW = [
  ['Sound', 'Every spell, hit, explosion, loot drop and boss has its own sound, with light ambient music. Volume and mute are in Settings. <b>No sound on iPhone? Turn the silent switch off (no orange showing) and turn the volume up.</b> Web games follow the ringer switch.'],
  ['Lock-on targeting', 'Spells lock onto a monster automatically (nearest or most dangerous) with a reticle. Tap a monster to switch, swipe on the right side to cycle targets. Spell buttons are simple taps now.'],
  ['Ray of Frost', 'New channeled beam: hold the button. It stacks Chill to slow, then freezes at 10 stacks. It freezes water and cools lava. New Ice Ray skill column.'],
  ['Body-part hits', 'Pick HEAD, BODY or LEGS with the buttons by the reticle (or tap the locked monster). Legs cripple, the head dazes (more misses), arms weaken. Bosses have weak-point cores.'],
  ['Merchant', 'A merchant waits at the start of every floor: potions, gear, sell items and reroll affixes for gold. Quick-use potion buttons on the left.'],
  ['New bosses', 'Magma Wyrm (floor 6), Frost Lich (floor 9) and Stone Colossus (floor 12) join the Bone Warden, each with their own way of wrecking the arena.'],
  ['Destructible dungeon', 'Fireball blasts cracked walls (secret rooms!), burns doors, grass and webs. Frost freezes water into ice, lightning shocks through water, pillars and walls crumble into physics rubble.'],
];
