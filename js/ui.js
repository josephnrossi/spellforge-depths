'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const UI = {
  icons: {}, cur: null, sel: null, skSel: null, last: {},
  init() {
    for (const sl of SLOTS) this.icons[sl] = iconURL(sl);
    document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.open(b.dataset.open)));
    $('#panel .x').addEventListener('click', () => this.close());
    $('#ver').textContent = VERSION;
    $('#tradeBtn').addEventListener('click', () => this.open('shop'));
  },
  hud() {
    if (!P) return; const set = (k, v, fn) => { if (this.last[k] !== v) { this.last[k] = v; fn(v); } };
    set('hp', Math.ceil(P.hp) + '/' + ST.maxHp, v => { $('#hpT').textContent = v; }); set('hpw', (P.hp / ST.maxHp * 100).toFixed(1), v => $('#hpB').style.width = v + '%');
    set('mp', Math.floor(P.mana) + '/' + ST.maxMana, v => { $('#mpT').textContent = v; }); set('mpw', (P.mana / ST.maxMana * 100).toFixed(1), v => $('#mpB').style.width = v + '%');
    set('xpw', (P.xp / xpNeed(P.level) * 100).toFixed(1), v => $('#xpB').style.width = v + '%');
    set('lv', P.level, v => $('#lvl').textContent = 'Lv ' + v); set('fl', G.floor, v => $('#floorL').textContent = 'Floor ' + v); set('gold', P.gold, v => $('#gold').textContent = v + 'g');
    set('skb', P.skillPts, v => { const e = $('[data-open=skills] em'); e.textContent = v || ''; e.hidden = !v; });
    set('stb', P.statPts, v => { const e = $('[data-open=hero] em'); e.textContent = v || ''; e.hidden = !v; });
    const nNew = P.bag.filter(i => i.isNew).length; set('bgb', nNew, v => { const e = $('[data-open=bag] em'); e.textContent = v || ''; e.hidden = !v; });
    set('trade', !!(G.nearMerchant && G.state === 'play' && !G.paused), v => $('#tradeBtn').hidden = !v);
    this.miniT = (this.miniT || 0) + 1; if (this.miniT % 10 === 0 && M) drawMapTo($('#mini'), false);
  },
  banner(t, s) { const b = $('#banner'); b.querySelector('h2').textContent = t; b.querySelector('p').textContent = s || ''; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); },
  toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('show'), 2600); },
  notifyBag() { P.bag[P.bag.length - 1].isNew = true; },
  escape() { if (G.state !== 'play') return; if (this.cur) this.close(); else this.open('pause'); },
  open(name) {
    if (G.state !== 'play') return; if (this.cur === name) return this.close();
    this.cur = name; G.paused = true; Input.reset(); $('#panel').hidden = false; $('#panel').dataset.kind = name;
    $('#panel h2').textContent = { bag: 'Bag & Equipment', skills: 'Skill Tree', hero: 'Hero', map: 'Map — Floor ' + G.floor, pause: 'Paused', shop: 'Merchant', settings: 'Settings', news: "What's new in " + VERSION }[name];
    if (name === 'bag') { this.sel = null; this.renderBag(); P.bag.forEach(i => delete i.isNew); }
    if (name === 'skills') this.renderSkills(); if (name === 'hero') this.renderHero(); if (name === 'map') this.renderMap(); if (name === 'pause') this.renderPause(); if (name === 'shop') { this.shopSel = null; this.renderShop(); Sound.play('shop'); } if (name === 'settings') this.renderSettings(this.body('')); if (name === 'news') this.body(newsHTML());
  },
  close() { this.cur = null; G.paused = false; $('#panel').hidden = true; Input.reset(); save(); },
  body(html) { const b = $('#panel .pbody'); b.innerHTML = html; return b; },
  cell(it, key, slot) {
    if (!it) return `<button class="cell empty" data-k="${key}">${slot ? `<img src="${this.icons[slot]}"><small>${slot}</small>` : ''}</button>`;
    return `<button class="cell r-${it.rarity} ${this.sel === key ? 'sel' : ''}" data-k="${key}"><img src="${this.icons[it.slot]}">${it.isNew ? '<i class="new"></i>' : ''}${slot ? `<small>${slot}</small>` : ''}</button>`;
  },
  tip(it, where, acts) {
    if (!it) return `<div class="tip none">Tap an item to see its stats.<br><br>Equipped items are on the left. Items you find go in your bag.</div>`;
    const R = RARITY[it.rarity]; const eq = P.equip[it.slot];
    let h = `<div class="tip r-${it.rarity}"><h3 style="color:${R.color}">${esc(it.name)}</h3><div class="sub">${R.name} ${it.slot[0].toUpperCase() + it.slot.slice(1)} · ${esc(it.base)} · item level ${it.ilvl}</div>`;
    for (const k in it.imp) h += `<div class="imp">${statLine(k, it.imp[k])}</div>`;
    for (const [k, v] of it.aff) h += `<div class="aff">${statLine(k, v)}</div>`;
    if (it.power) h += `<div class="pow">★ ${esc(LEGENDS[it.slot].text)}</div>`;
    if (acts !== undefined) { if (where !== 'equip') { const cmp = compareItems(it, eq); h += `<div class="cmp"><b>${eq ? 'vs equipped ' + `<span style="color:${RARITY[eq.rarity].color}">${esc(eq.name)}</span>` : 'Slot is empty — all gains'}</b>`; for (const [k, d] of cmp) h += `<div class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${statLine(k, d)}</div>`; h += '</div>'; } h += `<div class="acts">${acts}</div>`; }
    else if (where === 'bag') {
      const cmp = compareItems(it, eq);
      h += `<div class="cmp"><b>${eq ? 'vs equipped ' + `<span style="color:${RARITY[eq.rarity].color}">${esc(eq.name)}</span>` : 'Slot is empty — all gains'}</b>`;
      if (!cmp.length) h += '<div>No change</div>';
      for (const [k, d] of cmp) h += `<div class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${statLine(k, d)}</div>`;
      if (eq && eq.power && eq.power !== it.power) h += `<div class="down">▼ loses: ${esc(LEGENDS[eq.slot].text)}</div>`;
      if (it.power && (!eq || eq.power !== it.power)) h += `<div class="up">▲ gains legendary power</div>`;
      h += `</div><div class="acts"><button class="go" data-a="equip">Equip</button><button data-a="salvage">Salvage +${itemValue(it)}g</button></div>`;
    } else h += `<div class="acts"><button data-a="unequip">Unequip</button></div>`;
    return h + '</div>';
  },
  renderBag() {
    const s = this.sel; let it = null, where = null;
    if (s) { const [w, k] = s.split(':'); where = w; it = w === 'bag' ? P.bag[+k] : P.equip[k]; }
    const cells = []; for (let i = 0; i < 24; i++) cells.push(this.cell(P.bag[i], 'bag:' + i));
    const b = this.body(`<div class="bag"><div class="eqcol"><div class="lab">Equipped</div>${SLOTS.map(sl => this.cell(P.equip[sl], 'eq:' + sl, sl)).join('')}</div>
      <div class="bagcol"><div class="lab">Bag ${P.bag.length}/24 · ${P.gold}g</div><div class="grid">${cells.join('')}</div></div><div class="tipcol">${this.tip(it, where)}</div></div>`);
    b.querySelectorAll('.cell').forEach(c => c.addEventListener('click', () => { const k = c.dataset.k; const [w, x] = k.split(':'); if ((w === 'bag' && P.bag[+x]) || (w === 'eq' && P.equip[x])) { this.sel = k; this.renderBag(); } }));
    b.querySelectorAll('[data-a]').forEach(btn => btn.addEventListener('click', () => {
      const a = btn.dataset.a, [w, k] = this.sel.split(':');
      if (a === 'equip') { const i = +k, item = P.bag[i], old = P.equip[item.slot]; P.equip[item.slot] = item; if (old) P.bag[i] = old; else P.bag.splice(i, 1); this.sel = 'eq:' + item.slot; recalc(); this.toast('Equipped ' + item.name); }
      if (a === 'salvage') { const i = +k; P.gold += itemValue(P.bag[i]); P.bag.splice(i, 1); this.sel = null; }
      if (a === 'unequip') { if (P.bag.length >= 24) return this.toast('Bag is full'); P.bag.push(P.equip[k]); delete P.equip[k]; this.sel = 'bag:' + (P.bag.length - 1); recalc(); }
      save(); this.renderBag();
    }));
  },
  skillState(s) { const r = P.skills[s.id] || 0; if (r >= s.max) return 'max'; if (P.level < s.lvl) return 'lock'; if (s.req && !P.skills[s.req]) return 'lock'; return P.skillPts > 0 ? 'avail' : (r ? 'have' : 'ready'); },
  renderSkills() {
    const sel = SKILLS.find(s => s.id === this.skSel) || SKILLS.find(s => this.skillState(s) === 'avail') || SKILLS[0]; this.skSel = sel.id;
    let g = `<div class="tree"><div class="pts">Skill points: <b>${P.skillPts}</b> <span>· earn 1 per level</span></div><div class="tgrid">`;
    g += SKILL_COLS.map(c => `<div class="th">${c}</div>`).join('');
    for (let row = 0; row < 4; row++) for (let col = 0; col < SKILL_COLS.length; col++) {
      const s = SKILLS.find(k => k.col === col && k.row === row); if (!s) { g += '<div class="node none"></div>'; continue; } const r = P.skills[s.id] || 0, st = this.skillState(s);
      g += `<button class="node ${st} ${r ? 'learned' : ''} ${s.type} ${sel.id === s.id ? 'sel' : ''}" data-s="${s.id}">${s.req ? '<i class="link"></i>' : ''}<span class="nm">${s.name}</span><span class="rk">${r}/${s.max}</span>${st === 'lock' ? `<span class="req">${P.level < s.lvl ? 'Lv ' + s.lvl : 'needs ' + SKILLS.find(k => k.id === s.req).name}</span>` : ''}</button>`;
    }
    const r = P.skills[sel.id] || 0, st = this.skillState(sel);
    g += `</div><div class="sdet"><h3>${sel.name} <small>${sel.type === 'spell' ? 'Active spell' : 'Passive'} · rank ${r}/${sel.max}</small></h3><p>${sel.type === 'spell' && SPELLS[sel.id] ? SPELLS[sel.id].desc + ' ' : ''}${sel.desc}</p>
      <p class="req2">Requires level ${sel.lvl}${sel.req ? ' and ' + SKILLS.find(k => k.id === sel.req).name : ''}${sel.type === 'spell' && SPELLS[sel.id] ? (SPELLS[sel.id].channel ? ` · Mana ${SPELLS[sel.id].mana}/s while channeling` : ` · Mana ${SPELLS[sel.id].mana} · Cooldown ${SPELLS[sel.id].cd}s`) : ''}</p>
      <button class="go" data-learn ${st === 'avail' ? '' : 'disabled'}>${st === 'max' ? 'Maxed' : r ? 'Rank up (1 point)' : 'Learn (1 point)'}</button></div></div>`;
    const b = this.body(g);
    b.querySelectorAll('.node').forEach(n => n.addEventListener('click', () => { this.skSel = n.dataset.s; this.renderSkills(); }));
    b.querySelector('[data-learn]').addEventListener('click', () => { if (this.skillState(sel) !== 'avail') return; P.skills[sel.id] = r + 1; P.skillPts--; recalc(); if (!r && sel.type === 'spell') this.toast(sel.name + ' learned — it is on your spell buttons now'); save(); this.renderSkills(); });
  },
  renderHero() {
    const row = (k, n, d) => `<div class="stat"><span><b>${n}</b> ${P.base[k]}${ST[k] !== P.base[k] ? ` <em>(${ST[k]})</em>` : ''}</span><small>${d}</small><button data-st="${k}" ${P.statPts ? '' : 'disabled'}>+</button></div>`;
    const pct = v => Math.round(v * 100) + '%';
    const b = this.body(`<div class="hero"><div><div class="pts">Stat points: <b>${P.statPts}</b> <span>· 5 per level</span></div>${row('int', 'Intelligence', '+2% spell damage, +2 mana')}${row('vit', 'Vitality', '+5 life')}${row('dex', 'Dexterity', '+1% cast speed, +0.2% crit, armor')}
      <div class="meta">Level ${P.level} · XP ${P.xp}/${xpNeed(P.level)}<br>Deepest floor ${P.deepest} · Kills ${P.kills} · Gold ${P.gold}</div></div>
      <div class="dl"><div><span>Life</span><b>${ST.maxHp}</b></div><div><span>Mana</span><b>${ST.maxMana}</b></div><div><span>Mana regen</span><b>${ST.regen.toFixed(1)}/s</b></div><div><span>Spell damage</span><b>×${ST.dmg.toFixed(2)}</b></div>
      <div><span>Cast speed</span><b>${pct(ST.cast)}</b></div><div><span>Critical chance</span><b>${pct(ST.crit)}</b></div><div><span>Armor</span><b>${ST.armor}</b></div><div><span>Move speed</span><b>${Math.round(ST.move)}</b></div>
      <div><span>Body-part effects</span><b>${pct(ST.partPower)}</b></div><div><span>Headshot bonus</span><b>+${pct(ST.headDmg)}</b></div><div><span>Potions</span><b>${P.potions.hp} life · ${P.potions.mp} mana</b></div><div><span>Life steal</span><b>${pct(ST.ls)}</b></div><div><span>Chance to chain</span><b>${pct(ST.chain)}</b></div><div><span>+Spell levels</span><b>${ST.splvl}</b></div>
      ${['fire', 'frost', 'lightning', 'arcane'].map(e => `<div><span>${e[0].toUpperCase() + e.slice(1)} bonus</span><b>+${Math.round((ST.el[e] - 1) * 100)}%</b></div>`).join('')}
      ${[...ST.powers].map(p => `<div class="pw">★ ${Object.values(LEGENDS).find(l => l.power === p).text}</div>`).join('')}</div></div>`);
    b.querySelectorAll('[data-st]').forEach(x => x.addEventListener('click', () => { if (!P.statPts) return; P.base[x.dataset.st]++; P.statPts--; recalc(); this.renderHero(); }));
  },
  renderMap() { const b = this.body(`<div class="mapw"><canvas id="bigmap"></canvas><div class="legend"><span class="me">●</span> You <span class="st">▼</span> Stairs <span class="mc">$</span> Merchant ${M.boss ? '· Boss floor' : ''} · ${M.style === 'cave' ? 'Caverns' : 'Crypts'} · explored ${Math.round(seen.reduce((a, v, i) => a + (v && M.t[i] && !OPAQUE[M.t[i]] ? 1 : 0), 0) / M.t.reduce((a, v) => a + (v && !OPAQUE[v] ? 1 : 0), 0) * 100)}%</div></div>`); drawMapTo(b.querySelector('#bigmap'), true); },
  renderPause() {
    const b = this.body(`<div class="pause"><button class="go" data-p="resume">Resume</button><div class="prow"><button data-p="settings">⚙ Settings &amp; sound</button><button data-p="news">★ What's new in ${VERSION}</button></div><div class="help">${HELP_HTML}</div><button data-p="new" class="danger">New wizard (erases this hero)</button><div class="verl">Spellforge Depths ${VERSION}</div></div>`);
    b.querySelector('[data-p=resume]').addEventListener('click', () => this.close());
    b.querySelector('[data-p=settings]').addEventListener('click', () => { this.cur = null; this.open('settings'); });
    b.querySelector('[data-p=news]').addEventListener('click', () => { this.cur = null; this.open('news'); });
    b.querySelector('[data-p=new]').addEventListener('click', e => { if (e.target.dataset.sure) { this.close(); newGame(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to confirm'; } });
  },
  renderSettings(el) {
    el.innerHTML = `<div class="settings">
      <label class="srow"><span>Sound</span><input type="checkbox" data-set="sound" ${Settings.sound ? 'checked' : ''}></label>
      <label class="srow"><span>Effects volume</span><input type="range" min="0" max="1" step="0.05" data-set="sfx" value="${Settings.sfx}"></label>
      <label class="srow"><span>Music volume</span><input type="range" min="0" max="1" step="0.05" data-set="music" value="${Settings.music}"></label>
      <label class="srow"><span>Screen shake</span><input type="checkbox" data-set="shake" ${Settings.shake ? 'checked' : ''}></label>
      <label class="srow"><span>Aim lines <small>(drag from a spell to aim by hand instead of lock-on)</small></span><input type="checkbox" data-set="aimLines" ${Settings.aimLines ? 'checked' : ''}></label>
      <button data-test>▶ Test sound</button>
      <p class="note">🔔 <b>No sound on iPhone?</b> Flip the <b>silent switch</b> on the side of the phone so no orange shows (on iPhone 15 Pro and later, check the Action button / Control Center), then turn the volume up. Web games are muted by silent mode.</p></div>`;
    el.querySelectorAll('[data-set]').forEach(i => i.addEventListener('input', () => { const k = i.dataset.set; Settings[k] = i.type === 'checkbox' ? i.checked : +i.value; saveSettings(); if (k === 'sfx' || k === 'sound') { Sound.unlock(); Sound.play('ui'); } }));
    el.querySelector('[data-test]').addEventListener('click', () => { Sound.unlock(); setTimeout(() => Sound.play('levelup'), 30); });
  },
  renderShop() {
    const tab = this.shopTab || 'buy', sel = this.shopSel; const R = it => `<span style="color:${RARITY[it.rarity].color}">${esc(it.name)}</span>`;
    let h = `<div class="shop"><div class="tabs">${['buy', 'sell', 'reroll'].map(t => `<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${{ buy: 'Buy', sell: 'Sell', reroll: 'Reroll affixes' }[t]}</button>`).join('')}<span class="sgold">${P.gold}g</span></div><div class="sbody">`;
    let tipHTML = `<div class="tip none">${{ buy: 'Potions are used with the buttons on the left of the screen (Q / E on a keyboard). Tap an item to compare it with what you wear.', sell: 'Tap a bag item to sell it for gold.', reroll: 'Tap an item to reroll its magic affixes. Same item, same rarity; new random stats. Each reroll of an item costs more.' }[tab]}</div>`;
    if (tab === 'buy') {
      h += `<div class="pots">${['hp', 'mp'].map(k => `<button class="pot ${k}" data-pot="${k}"><i></i><b>${k === 'hp' ? 'Life potion' : 'Mana potion'}</b><small>${k === 'hp' ? 'heals 45% life' : 'restores 60% mana'} · have ${P.potions[k]}/9</small><span class="price">${potPrice(k)}g</span></button>`).join('')}</div><div class="grid stock">`;
      G.shop.items.forEach((s, i) => { h += `<button class="cell r-${s.item.rarity} ${s.sold ? 'sold' : ''} ${sel === 'shop:' + i ? 'sel' : ''}" data-k="shop:${i}"><img src="${this.icons[s.item.slot]}"><small class="pr">${s.sold ? 'SOLD' : s.price + 'g'}</small></button>`; });
      h += '</div>'; if (sel && sel.startsWith('shop:')) { const s = G.shop.items[+sel.split(':')[1]]; if (s && !s.sold) tipHTML = this.tip(s.item, 'shop', `<button class="go" data-a="buy" ${P.gold < s.price ? 'disabled' : ''}>Buy for ${s.price}g</button>`); }
    } else {
      const list = tab === 'sell' ? P.bag.map((it, i) => ['bag:' + i, it]) : [...SLOTS.filter(sl => P.equip[sl]).map(sl => ['eq:' + sl, P.equip[sl]]), ...P.bag.map((it, i) => ['bag:' + i, it])];
      h += `<div class="grid stock">${list.length ? list.map(([k, it]) => `<button class="cell r-${it.rarity} ${sel === k ? 'sel' : ''} ${tab === 'reroll' && it.rarity === 'common' ? 'sold' : ''}" data-k="${k}"><img src="${this.icons[it.slot]}">${k.startsWith('eq') ? '<small>worn</small>' : ''}<small class="pr">${tab === 'sell' ? itemValue(it) + 'g' : it.rarity === 'common' ? '—' : rerollCost(it) + 'g'}</small></button>`).join('') : '<p class="empty">Nothing here yet.</p>'}</div>`;
      if (sel) { const [w, k] = sel.split(':'); const it = w === 'bag' ? P.bag[+k] : P.equip[k]; if (it) tipHTML = this.tip(it, w === 'eq' ? 'equip' : 'shop', tab === 'sell' ? `<button class="go" data-a="sell">Sell for ${itemValue(it)}g</button>` : it.rarity === 'common' ? '<span class="note">Common items have no affixes to reroll.</span>' : `<button class="go" data-a="reroll" ${P.gold < rerollCost(it) ? 'disabled' : ''}>Reroll for ${rerollCost(it)}g</button>${it.rerolls ? `<small> rerolled ${it.rerolls}×</small>` : ''}`); }
    }
    h += `</div><div class="tipcol">${tipHTML}</div></div>`;
    const b = this.body(h); const err = m => { if (m) { this.toast(m); Sound.play('miss'); } };
    b.querySelectorAll('[data-tab]').forEach(t => t.addEventListener('click', () => { this.shopTab = t.dataset.tab; this.shopSel = null; Sound.play('ui'); this.renderShop(); }));
    b.querySelectorAll('[data-pot]').forEach(t => t.addEventListener('click', () => { err(shopBuyPotion(t.dataset.pot)); this.renderShop(); }));
    b.querySelectorAll('.cell[data-k]').forEach(c => c.addEventListener('click', () => { this.shopSel = c.dataset.k; Sound.play('ui'); this.renderShop(); }));
    const act = b.querySelector('[data-a]'); if (act) act.addEventListener('click', () => { const [w, k] = this.shopSel.split(':'); const a = act.dataset.a;
      if (a === 'buy') { const m = shopBuyItem(+k); err(m); if (!m) { this.toast('Bought — it is in your bag'); this.shopSel = null; } }
      if (a === 'sell') { err(shopSell(+k)); this.shopSel = null; }
      if (a === 'reroll') { const m = shopReroll(w === 'eq' ? 'equip' : 'bag', w === 'eq' ? k : +k); err(m); }
      this.renderShop(); });
  },
  title() {
    G.state = 'title'; const s = loadSave(); const sc = $('#screen'); sc.hidden = false; sc.className = 'title';
    sc.innerHTML = `<div class="tbox"><img class="wiz" src="${spriteURL(SPR.wiz[0], 8)}"><h1>SPELLFORGE<br>DEPTHS</h1><p class="tag">A pixel wizard dungeon crawler</p>
      ${s && !s.dead ? `<button class="go" id="cont">Continue · Lv ${s.P.level} · Floor ${s.floor}</button>` : ''}<button id="newg" class="${s && !s.dead ? '' : 'go'}">New wizard</button>
      <div class="prow"><button id="tnews">★ What's new in ${VERSION}</button><button id="tset">⚙ Settings &amp; sound</button></div><div id="tpane" class="tpane" hidden></div>
      <div class="help small">${HELP_HTML}</div><div class="verl">${VERSION}</div></div>`;
    const pane = $('#tpane'); const show = k => { if (pane.dataset.k === k && !pane.hidden) { pane.hidden = true; return; } pane.dataset.k = k; pane.hidden = false; if (k === 'news') pane.innerHTML = newsHTML(); else this.renderSettings(pane); };
    $('#tnews').addEventListener('click', () => show('news')); $('#tset').addEventListener('click', () => show('set'));
    if ($('#cont')) $('#cont').addEventListener('click', () => { sc.hidden = true; continueGame(s); });
    $('#newg').addEventListener('click', e => { if (s && !s.dead && !e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again — erases your hero'; return; } sc.hidden = true; newGame(); });
  },
  death() {
    const sc = $('#screen'); sc.hidden = false; sc.className = 'death';
    sc.innerHTML = `<div class="tbox"><h1 class="red">YOU HAVE FALLEN</h1><p>Floor ${G.floor} · Level ${P.level} · ${P.kills} kills · ${P.gold}g</p>
      <button class="go" id="retry">Try this floor again <small>(keep hero, lose 10% gold)</small></button><button id="newg">New wizard</button><div class="verl">${VERSION}</div></div>`;
    $('#retry').addEventListener('click', () => { sc.hidden = true; P.gold = Math.floor(P.gold * 0.9); G.state = 'play'; enterFloor(G.floor, true); });
    $('#newg').addEventListener('click', () => { sc.hidden = true; newGame(); });
  },
};
function spriteURL(s, k) { const c = mkCanvas(s.w * k, s.h * k), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s.v.n[0], 0, 0, c.width, c.height); return c.toDataURL(); }
function drawMapTo(cv, big) {
  const W = M.W, H = M.H; const z = big ? parseFloat(getComputedStyle(document.querySelector('#panel .pbody')).zoom) || 1 : 1; const k = big ? Math.max(2, Math.floor(Math.min((innerWidth / z - 60) / W, (innerHeight / z - 110) / H))) : 2;
  if (cv.width !== W * k) { cv.width = W * k; cv.height = H * k; }
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.clearRect(0, 0, cv.width, cv.height);
  c.drawImage(mapCanvas, 0, 0, cv.width, cv.height); c.imageSmoothingEnabled = false; c.globalAlpha = big ? 1 : 0.92; c.drawImage(fogCanvas, 0, 0, cv.width, cv.height); c.globalAlpha = 1;
  if (seen[M.stairs.y * W + M.stairs.x]) { c.fillStyle = G.bossAlive ? '#ff3050' : '#7fe0ff'; c.fillRect(M.stairs.x * k - k, M.stairs.y * k - k, k * 3, k * 3); }
  if (big) for (const e of G.enemies) if (e.d.boss && seen[Math.floor(e.y / TILE) * W + Math.floor(e.x / TILE)]) { c.fillStyle = '#ff3050'; c.fillRect(e.x / TILE * k - k * 1.5, e.y / TILE * k - k * 1.5, k * 3, k * 3); }
  if (G.merchant) { c.fillStyle = '#5aff7a'; c.fillRect(G.merchant.x / TILE * k - k, G.merchant.y / TILE * k - k, k * 2, k * 2); }
  c.fillStyle = '#ffd84a'; c.fillRect(P.x / TILE * k - k, P.y / TILE * k - k, k * 2, k * 2);
}
const HELP_HTML = `<b>Touch</b>: left thumb = move stick · spells lock onto the nearest / most dangerous monster (red brackets) · <b>tap a monster</b> to lock it (yellow = your pick), tap it again or use the HEAD/BODY/LEGS pills to pick a body part · <b>swipe</b> on the right side = next target · tap a spell = cast at the target · hold = auto-fire · hold <b>Ray</b> to channel · double-tap empty space = Blink · potion buttons on the left · <b>$ Trade</b> appears near the merchant<br><b>Keyboard</b>: WASD move · click a monster to lock · Tab next target · X body part · 1-5 spells (hold 5 or R for Ray) · Space Blink · Q/E potions · F trade · I K C M menus · Esc pause<br>🔔 No sound on iPhone? Turn off the silent switch and turn the volume up.`;
function newsHTML() { return `<div class="news"><h3>Spellforge Depths ${VERSION}</h3>${WHATS_NEW.map(([t, h]) => `<div class="ni"><b>${t}</b><p>${h}</p></div>`).join('')}</div>`; }
