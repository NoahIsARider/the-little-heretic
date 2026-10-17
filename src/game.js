// The Little Heretic — vertical slice.
// One village, one witch, one book that will not shut up.

import {
  INGREDIENTS, RECIPES, VILLAGERS, DAY_LINES, stateOf,
} from './data.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const view = { w: 0, h: 0, dpr: 1 };

function resize() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.floor(view.w * view.dpr);
  canvas.height = Math.floor(view.h * view.dpr);
  canvas.style.width = view.w + 'px';
  canvas.style.height = view.h + 'px';
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
}
addEventListener('resize', () => { resize(); layoutPage(); });
resize();

// ---------------------------------------------------------------- state
// 一页 = 一条长场景，走到头黑屏切下一页
const PAGES = [
  { id: 'street', img: 'street.jpg', label: 'Village Street', sunX: 0.50 },
  { id: 'church', img: 'church.jpg', label: 'The Church', sunX: 0.50 },
  { id: 'graveyard', img: 'graveyard.jpg', label: 'The Graveyard', sunX: 0.50 },
  { id: 'forest', img: 'forest.jpg', label: 'The Wood', sunX: 0.86 },
];
let PAGE = 0;
function area() { return PAGE; }
const WORLD = { w: 0, ground: 0.815 };

// 当前页面的世界宽度（按背景等比缩放到屏幕高度）
function pageW() {
  const bg = art.scenes[PAGES[PAGE].img];
  if (!bg) return view.w;
  return bg.width * (view.h / bg.height);
}

const S = {
  day: 1,
  mana: 4,
  suspicion: 0,
  dread: 0,
  inv: { moonpetal: 0, toadeye: 0, honey: 0, nail: 0, tear: 0 },
  potions: [],
  villagers: VILLAGERS.map((v) => ({ ...v })),
  panel: null,
  near: null,
  toast: null,
  toastT: 0,
  ended: false,
  priestAlerted: false,
  priestAngry: false,
  phase: 'day',
};

const player = { x: 300, vx: 0, facing: 1, t: 0, frame: 0, anim: 0 };
const cam = { x: player.x - window.innerWidth / 2 };
const particles = [];

const MAX_SPEED = 320;
const ACCEL = 2300;
const FRICTION = 9;

const PLACES = {
  hut: { page: 0, fx: 0.11, label: 'The Hut', verb: 'Brew & rest', art: null },
  altar: { page: 0, fx: 0.18, label: 'The Altar', verb: 'Hold a rite', art: 'altar' },
  well: { page: 0, fx: 0.625, label: 'The Well', verb: 'Reach inside', art: null },
};

// gather nodes
const NODES = [
  { id: 'n1', type: 'moonpetal', page: 0, fx: 0.44 },
  { id: 'n2', type: 'toadeye', page: 0, fx: 0.88 },
  { id: 'n3', type: 'honey', page: 1, fx: 0.34 },
  { id: 'n4', type: 'tear', page: 1, fx: 0.72 },
  { id: 'n5', type: 'toadeye', page: 1, fx: 0.92 },
  { id: 'n6', type: 'moonpetal', page: 2, fx: 0.40 },
  { id: 'n7', type: 'honey', page: 2, fx: 0.88 },
  { id: 'n8', type: 'moonpetal', page: 3, fx: 0.22 },
  { id: 'n9', type: 'tear', page: 3, fx: 0.62 },
  { id: 'n10', type: 'toadeye', page: 3, fx: 0.90 },
];
// ---------------------------------------------------------------- assets
const art = {
  witchWalk: [],
  witchIdle: null,
  bg: null,
  bgDay: null,
  light: null,
  chars: {},
  props: {},
  icons: {},
  ui: {},
  scenes: {},
};

function loadImage(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

async function loadArt() {
  for (const p of PAGES) {
    art.scenes[p.img] = await loadImage(`./art/scenes2/${p.img}`);
    if (art.scenes[p.img]) p.sun = findSkySpot(art.scenes[p.img]);
  }
  for (let i = 0; i < 4; i++) {
    art.witchWalk.push(await loadImage(`./art/witch/walk-${i}.png`));
  }
  art.witchIdle = await loadImage('./art/witch/idle.png');
  art.idleTorch = await loadImage('./art/witch_torch/torch-idle.png');
  art.walkTorch = [];
  for (let i = 0; i < 4; i++) art.walkTorch.push(await loadImage(`./art/witch_torch/walk-${i}.png`));
  for (const k of ['hut', 'altar', 'well', 'campfire', 'owl', 'candles', 'torch', 'chapel', 'tree', 'tomb']) {
    art.props[k] = await loadImage(`./art/props/${k}.png`);
  }
  for (const k of ['baker', 'hunter', 'child', 'blacksmith', 'priest', 'widow', 'gravedigger']) {
    art.chars[k] = await loadImage(`./art/chars/villager_${k}.png`);
  }
  for (const k of ['moonpetal', 'toadeye', 'honey', 'nail', 'tear', 'potion']) {
    art.icons[k] = await loadImage(`./art/icons/${k}.png`);
  }
  for (const k of ['panel_wood', 'button_wood', 'sign_day']) {
    art.ui[k] = await loadImage(`./art/ui/${k}.png`);
  }
  art.light = await loadImage('./art/lightmap.png');
  art.witchWalk = art.witchWalk.filter(Boolean);
  layoutPage();
}

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'a', 'd', 'e', 'escape', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (k === 'e') interact();
  if (k === 'escape') closePanel();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// ---------------------------------------------------------------- toast
function say(text, ms = 3400) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  S.toast = text;
  S.toastT = ms / 1000;
}

// 把 fx 换算成当前页面的像素坐标
function layoutPage() {
  const W = pageW();
  for (const v of S.villagers) v.x = v.page === PAGE ? v.fx * W : -99999;
  for (const n of NODES) n.x = n.page === PAGE ? n.fx * W : -99999;
  for (const p of Object.values(PLACES)) p.x = p.page === PAGE ? p.fx * W : -99999;
}

// ---------------------------------------------------------------- motion
function stepPlayer(dt) {
  if (S.panel || S.ended) {
    player.vx = 0;
    player.t += dt * 0.6;
    player.anim += dt * 4;
    return 0;
  }
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir !== 0) player.facing = dir;
  const target = dir * MAX_SPEED;
  player.vx += (target - player.vx) * Math.min(1, FRICTION * dt);
  if (Math.abs(player.vx) < 2) player.vx = 0;
  player.x += player.vx * dt;
  const W = pageW();
  const margin = 24;
  if (player.x > W - margin) { turnPage(1); return 0; }
  if (player.x < margin) { turnPage(-1); return 0; }
  player.x = Math.max(margin, Math.min(W - margin, player.x));

  const speed = Math.abs(player.vx);
  player.t += dt * (speed > 20 ? 1 : 0.7);
  player.anim += dt * (speed > 20 ? 10 : 3);
  if (art.witchWalk.length) {
    player.frame = Math.floor(player.anim) % art.witchWalk.length;
  }
  return speed;
}

function stepCamera(dt) {
  const W = pageW();
  const target = Math.max(0, Math.min(Math.max(0, W - view.w), player.x - view.w / 2));
  cam.x += (target - cam.x) * Math.min(1, 6 * dt);
}

let switching = false;
function turnPage(dir) {
  if (switching) return;
  const next = PAGE + dir;
  if (next < 0 || next >= PAGES.length) return;
  switching = true;
  const el = document.getElementById('fade');
  if (el) el.style.opacity = '1';
  setTimeout(() => {
    PAGE = next;
    layoutPage();
    player.x = dir > 0 ? 40 : pageW() - 40;
    cam.x = dir > 0 ? 0 : Math.max(0, pageW() - view.w);
    saveGame();
    player.vx = 0;
    if (el) el.style.opacity = '0';
    setTimeout(() => { switching = false; }, 260);
  }, 220);
}
function areaFade() {}

function stepParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// ---------------------------------------------------------------- proximity
function nearest() {
  const px = player.x;
  let best = null;
  let bestD = 130;
  for (const [key, p] of Object.entries(PLACES)) {
    const d = Math.abs(px - p.x);
    if (d < bestD) { bestD = d; best = { kind: 'place', key, ...p, d }; }
  }
  for (const v of S.villagers) {
    const d = Math.abs(px - v.x);
    if (d < bestD) { bestD = d; best = { kind: 'villager', key: v.id, label: v.name, verb: 'Speak', v, d }; }
  }
  for (const n of NODES) {
    if (n.taken) continue;
    const d = Math.abs(px - n.x);
    if (d < bestD) { bestD = d; best = { kind: 'node', key: n.id, label: INGREDIENTS[n.type].name, verb: 'Gather', node: n, d }; }
  }
  return best;
}

function interact() {
  const t = nearest();
  if (!t) return;
  if (t.kind === 'node') {
    t.node.taken = true;
    S.inv[t.node.type] += 1;
    say(`${INGREDIENTS[t.node.type].name}.`);
  saveGame();
    syncHud();
    return;
  }
  if (t.kind === 'place') {
    if (t.key === 'hut') openCraft();
    else if (t.key === 'altar') openRitual();
    else if (t.key === 'well') {
      if (!S.inv.nail) {
        S.inv.nail = 1;
        S.dread += 1;
        say('Something cold comes loose from the wall.');
        syncHud();
      } else {
        say('Empty. Still listening.');
      }
    }
    return;
  }
  if (t.kind === 'villager') openVillager(t.v);
}

// ---------------------------------------------------------------- villagers
function givePotion(v, potion) {
  const r = RECIPES.find((x) => x.id === potion.recipeId);
  v.loyalty = Math.min(100, v.loyalty + (r.effect.loyalty || 0));
  v.suspicion = Math.max(0, Math.min(100, v.suspicion + (r.effect.suspicion || 0)));
  if (r.effect.mana) S.mana += r.effect.mana;
  if (r.effect.dread) S.dread += r.effect.dread;
  S.suspicion = Math.min(100, S.suspicion + Math.round((r.effect.suspicion || 0) / 3));
  v.leverage = true;
  v.doubt = Math.min(100, v.doubt + 14);
  v.state = stateOf(v.loyalty);
  S.potions = S.potions.filter((p) => p !== potion);
  say(`${v.name} drinks it.`);
  closePanel();
  syncHud();
  saveGame();
}

function whisper(v) {
  if (v.suspicion >= 80 && !v.leverage) {
    v.suspicion = Math.min(100, v.suspicion + 4);
    say(`${v.name} will not speak to you.`);
    closePanel(); syncHud();
    return;
  }
  if (v.lastWhisperDay === S.day) {
    // 同一天反复说同样的话会被察觉
    v.suspicion = Math.min(100, v.suspicion + 9);
    v.doubt = Math.min(100, v.doubt + 2);
    say(`${v.name} has heard this before.`);
  } else if (v.leverage) {
    v.doubt = Math.min(100, v.doubt + 24);
    v.suspicion = Math.min(100, v.suspicion + 2);
    say(`${v.name} believes you.`);
  } else {
    v.doubt = Math.min(100, v.doubt + 7);
    v.suspicion = Math.min(100, v.suspicion + 7);
    say(`${v.name} listens, politely.`);
  }
  v.lastWhisperDay = S.day;
  v.state = stateOf(v.loyalty);
  S.suspicion = Math.min(100, S.suspicion + 2);
  closePanel();
  syncHud();
  saveGame();
}

// ---------------------------------------------------------------- crafting
function brew(recipe, btn) {
  if (S.mana < recipe.mana) { say('Not enough witchlight.'); return; }
  for (const k of recipe.input) {
    if (!S.inv[k]) { say(`No ${INGREDIENTS[k].name}.`); return; }
  }
  for (const k of recipe.input) S.inv[k] -= 1;
  S.mana -= recipe.mana;
  S.potions.push({ recipeId: recipe.id, name: recipe.name });
  say(`${recipe.name}, brewed.`);
  renderPanels();
  syncHud();
}

function dawnEvents() {
  // 怀疑度顶到 90：村里开始找你算账，一次全线倒退
  if (S.suspicion >= 90) {
    if (S.warned) {
      showEnding('burned');
      return;
    }
    S.warned = true;
    S.suspicion = 45;
    for (const v of S.villagers) {
      v.loyalty = Math.max(0, v.loyalty - 18);
      v.doubt = Math.max(0, v.doubt - 22);
      v.suspicion = Math.max(0, v.suspicion - 10);
      v.state = stateOf(v.loyalty);
    }
    say('They came with torches. You were not home.', 4200);
    syncHud();
    return;
  }
  for (const v of S.villagers) {
    if (v.suspicion >= 60 && v.loyalty < 50) {
      v.loyalty = Math.max(0, v.loyalty - 15);
      S.suspicion = Math.min(100, S.suspicion + 8);
      say(`${v.name} has been talking to the priest.`, 3600);
      return;
    }
  }
  if (S.dread >= 3 && !S.priestAlerted) {
    S.priestAlerted = true;
    S.suspicion = Math.min(100, S.suspicion + 14);
    for (const v of S.villagers) v.doubt = Math.max(0, v.doubt - 8);
    say('The priest preached about you on Sunday.', 3600);
    return;
  }
  if (S.dread >= 6 && !S.priestAngry) {
    S.priestAngry = true;
    S.suspicion = Math.min(100, S.suspicion + 18);
    say('Someone has been asking where you live.', 3600);
    return;
  }
  if (S.riteHeld) {
    S.riteHeld = false;
    S.dread += 1;
    for (const v of S.villagers) {
      if (v.loyalty >= 40) v.loyalty = Math.min(100, v.loyalty + 4);
    }
    say('Someone drew you on the well this morning.', 3600);
  }
}

function rest() {
  if (S.phase === 'day') {
    S.phase = 'night';
    S.mana = Math.min(9, S.mana + 1);
    say('Dusk. The shutters close.', 3600);
  } else {
    S.phase = 'day';
    S.day += 1;
    S.mana = Math.min(9, S.mana + 3);
    for (const n of NODES) n.taken = false;
    S.suspicion = Math.max(0, S.suspicion - 4);
    if (S.day > 30) {
      const st = cultStats();
      showEnding(st.converts >= 4 ? 'quiet' : st.converts >= 2 ? 'crown_late' : 'empty');
      return;
    }
    say(`Day ${S.day}.`, 3200);
    dawnEvents();
  }
  closePanel();
  syncHud();
}

function holdRite() {
  const followers = S.villagers.filter((v) => v.doubt >= 55);
  if (followers.length < 1) {
    say('Nobody is ready to kneel.');
    return;
  }
  if (S.mana < 2) {
    say('The candles will not light.');
    return;
  }
  S.mana -= 2;
  S.dread += 2;
  S.riteHeld = true;
  S.suspicion = Math.min(100, S.suspicion + 6);
  for (const v of followers) {
    v.loyalty = Math.min(100, v.loyalty + 26);
    v.doubt = Math.max(0, v.doubt - 30);
    v.state = stateOf(v.loyalty);
    S.dread += 1;
  }
  say('The candles lean toward you.');
  closePanel();
  syncHud();
  checkEnding();
  saveGame();
}

// 随状态变化的台词
const STATE_LINES = {
  Curious: {},
  Dependent: {
    hilda: 'I saved you the crust. The good one.',
    ott: 'I do not sleep much. Not since you came.',
    pip: 'I told the doll about you. It likes you.',
    mira: 'I light a candle for you now, not for him.',
  },
  Fervent: {
    hilda: 'Whatever you need baked, Mother.',
    ott: 'Say the word and the stag is yours. All of them.',
    pip: 'Can I wear a hat like yours? Please.',
    mira: 'He is gone. You made him go. Thank you.',
  },
  Heretic: {
    hilda: 'They will not touch you. I have told them.',
    ott: 'The priest counts pews. I count knives.',
    pip: 'The other children are afraid. I told them not to be.',
    mira: 'Bury me in your colours when it is done.',
  },
};

// ---------------------------------------------------------------- UI
let inGame = false;
function syncHud() {
  document.getElementById('day').innerHTML = `${S.day}<small>${S.phase === 'day' ? 'DAY' : 'NIGHT'}</small>`;
  const manaEl = document.getElementById('mana');
  if (manaEl) manaEl.innerHTML = '<i class="dot"></i>'.repeat(Math.max(1, S.mana));
  const st = cultStats();
  const bel = document.getElementById('believers');
  if (bel) bel.textContent = `BELIEVERS ${st.converts}/${st.total}`;
  if (inGame) saveGame();
}

function openCraft() { S.panel = 'craft'; renderPanels(); }
function openRitual() { S.panel = 'ritual'; renderPanels(); }
function openVillager(v) { S.panel = 'villager'; S.activeVillager = v; renderPanels(); }
function closePanel() {
  S.panel = null;
  document.getElementById('panel').classList.remove('open');
  keys.clear();
}

function renderPanels() {
  const el = document.getElementById('panel');
  if (!S.panel) { el.classList.remove('open'); return; }
  el.classList.add('open');

  if (S.panel === 'craft') {
    el.innerHTML = `
      <h2>Brewing</h2>
      <p class="sub">The book reads over your shoulder. It has opinions.</p>
      <div class="list">${RECIPES.map((r) => {
        const can = r.input.every((k) => S.inv[k] > 0) && S.mana >= r.mana;
        return `<button class="row ${can ? '' : 'off'}" data-recipe="${r.id}">
          <span class="rowName">${r.name}</span>
          <span class="rowIn">${r.input.map((k) => `<img class="ico" src="./art/icons/${k}.png" alt="" onerror="this.replaceWith(document.createTextNode('${INGREDIENTS[k].short} '))">`).join('')}</span>
          <span class="rowMana">${r.mana} ✦</span>
        </button>`;
      }).join('')}</div>
      <div class="actions">
        <button class="ghost" data-act="rest">${S.phase === "day" ? "Wait for dusk" : "Sleep until dawn"}</button>
        <button class="ghost" data-act="close">Step away</button>
      </div>`;
  }

  if (S.panel === 'ritual') {
    const followers = S.villagers.filter((v) => v.loyalty >= 55).length;
    el.innerHTML = `
      <h2>The Altar</h2>
      <p class="sub">Two candles are already lit. You did not light them.</p>
      <p class="stat">Fervent souls: <b>${followers}</b> &nbsp;·&nbsp; Witchlight: <b>${S.mana}</b></p>
      <p class="body">A rite costs 2 witchlight and asks two believers. It will make them worse.</p>
      <div class="actions">
        <button class="gold" data-act="rite">Hold the rite</button>
        <button class="ghost" data-act="close">Step away</button>
      </div>`;
  }

  if (S.panel === 'villager') {
    const v = S.activeVillager;
    const pots = S.potions.length
      ? S.potions.map((p, i) => `<button class="row" data-potion="${i}"><span class="rowName">Give ${p.name}</span><span class="rowIn">brewed</span></button>`).join('')
      : '<p class="sub">You have nothing brewed.</p>';
    el.innerHTML = `
      <img class="portrait" src="./art/chars/villager_${v.art}.png" alt="" />
      <h2>${v.name}</h2>
      <p class="sub">${v.role} · <span class="state">${v.state}</span></p>
      <p class="quote">“${STATE_LINES[v.state]?.[v.id] || v.line}”</p>
      <p class="stat">Loyalty <b>${v.loyalty}</b> · Suspicion <b>${v.suspicion}</b> · Doubt <b>${v.doubt}</b></p>
      <p class="stat">${v.leverage ? 'They owe you a kindness.' : 'They owe you nothing yet. A gift would open the door.'}</p>
      <p class="body">Soft spot: ${v.soft}.</p>
      <div class="list">${pots}</div>
      <div class="actions">
        <button class="ghost" data-act="whisper">Whisper to them</button>
        <button class="ghost" data-act="close">Leave</button>
      </div>`;
  }
}

document.getElementById('panel').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.recipe) {
    brew(RECIPES.find((r) => r.id === b.dataset.recipe), b);
    return;
  }
  if (b.dataset.potion) {
    givePotion(S.activeVillager, S.potions[Number(b.dataset.potion)]);
    return;
  }
  const act = b.dataset.act;
  if (act === 'close') closePanel();
  if (act === 'rest') rest();
  if (act === 'rite') holdRite();
  if (act === 'whisper') whisper(S.activeVillager);
});

// 路边光源：夜里沿小路摆的蜡烛与火把
const NIGHT_LAMPS = [];
for (let x = 210, i = 0; x < 1900; x += 300, i++) {
  NIGHT_LAMPS.push({ x: x + (i % 3) * 40, art: i % 2 ? 'torch' : 'candles', s: 0.9 + (i % 3) * 0.1 });
}

// 夜里点亮的窗户/灯笼：相对背景的坐标（0..1）
const WIN_LIGHTS = [
  [0.068, 0.330, 26], [0.505, 0.440, 22], [0.535, 0.420, 22],
  [0.312, 0.445, 18], [0.363, 0.435, 18], [0.443, 0.452, 20],
  [0.575, 0.442, 18], [0.625, 0.435, 18], [0.684, 0.452, 18],
  [0.742, 0.468, 16], [0.883, 0.442, 20], [0.712, 0.522, 22],
];
let perfT = 0;

// ---------------------------------------------------------------- drawing
function groundY() { return view.h * WORLD.ground; }

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, '#0b0813');
  g.addColorStop(0.5, '#141024');
  g.addColorStop(1, '#1d1530');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);

  const mx = view.w * 0.76 - cam.x * 0.02;
  const my = view.h * 0.18;
  const mg = ctx.createRadialGradient(mx, my, 20, mx, my, 150);
  mg.addColorStop(0, 'rgba(246,232,200,.16)');
  mg.addColorStop(1, 'rgba(246,232,200,0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(mx, my, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(246,232,200,.9)';
  ctx.beginPath();
  ctx.arc(mx, my, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(210,196,170,.35)';
  ctx.beginPath();
  ctx.arc(mx - 12, my - 8, 9, 0, Math.PI * 2);
  ctx.arc(mx + 14, my + 10, 12, 0, Math.PI * 2);
  ctx.fill();
}

function hills(par, color, base, amp, step) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, view.h);
  const off = -((cam.x * par) % (step * 3));
  for (let x = off - step * 3; x < view.w + step * 3; x += step) {
    const t = x + cam.x * par;
    ctx.lineTo(x, base + Math.sin(t * 0.0014) * amp + Math.cos(t * 0.0008) * amp * 0.5);
  }
  ctx.lineTo(view.w, view.h);
  ctx.closePath();
  ctx.fill();
}

function drawGround() {
  const gy = groundY();
  const g = ctx.createLinearGradient(0, gy, 0, view.h);
  g.addColorStop(0, '#191125');
  g.addColorStop(0.5, '#120c1c');
  g.addColorStop(1, '#09060f');
  ctx.fillStyle = g;
  ctx.fillRect(0, gy, view.w, view.h - gy);

  if (!art.bg) {
    ctx.fillStyle = 'rgba(120,96,170,.5)';
    ctx.fillRect(0, gy - 2, view.w, 2);
  }

  const tile = 104;
  const off = -(cam.x % tile);
  for (let i = -1; i < view.w / tile + 2; i++) {
    const x = off + i * tile;
    for (let row = 0; row < 2; row++) {
      const y = gy + 18 + row * 36;
      const w = tile - 12 - ((i * 13) % 9);
      ctx.fillStyle = row === 0 ? 'rgba(44,32,68,.5)' : 'rgba(32,24,52,.42)';
      ctx.beginPath();
      ctx.roundRect(x + 6, y, w, 24, 9);
      ctx.fill();
    }
  }
}

function drawSprite(im, x, baseY, height, flip = false, alpha = 1, wMul = 1) {
  if (!im) return false;
  const w = im.width * (height / im.height) * wMul;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, baseY);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(im, -w / 2, -height, w, height);
  ctx.restore();
  return true;
}

function drawPlaces() {
  const gy = groundY() + 4;
  // 祭坛放在小屋旁边（背景里已经有小屋和井，不再重复画）
  if (PLACES.altar.x > -400) {
    drawSprite(art.props.altar, PLACES.altar.x - cam.x, gy + 2, view.h * 0.15);
  }

  if (S.phase !== 'night') return;

  // 森林里的篝火与猫头鹰
  if (PAGE === 3) {
    const cx2 = 0.62 * pageW() - cam.x;
    const ch = view.h * 0.10;
    const flick2 = 0.9 + Math.sin(perfT * 7.3) * 0.1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gcf = ctx.createRadialGradient(cx2, gy - ch * 0.5, 6, cx2, gy - ch * 0.5, ch * 4.2 * flick2);
    gcf.addColorStop(0, 'rgba(255,190,110,.75)');
    gcf.addColorStop(0.35, 'rgba(255,140,55,.32)');
    gcf.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = gcf;
    ctx.beginPath();
    ctx.arc(cx2, gy - ch * 0.5, ch * 4.2 * flick2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSprite(art.props.campfire, cx2, gy + 2, ch);
    drawSprite(art.props.owl, 0.24 * pageW() - cam.x, gy - view.h * 0.30, view.h * 0.09);
  }
}

function drawNodes(t) {
  const gy = groundY() + 2;
  for (const n of NODES) {
    if (n.taken) continue;
    const x = n.x - cam.x;
    if (x < -60 || x > view.w + 60) continue;
    const c = INGREDIENTS[n.type].color;
    const bob = Math.sin(t * 2 + n.x) * 3;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(160,220,255,.16)';
    ctx.beginPath();
    ctx.arc(x, gy - 12 + bob, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, gy - 26 + bob);
    ctx.quadraticCurveTo(x + 7, gy - 14 + bob, x, gy - 4 + bob);
    ctx.quadraticCurveTo(x - 7, gy - 14 + bob, x, gy - 26 + bob);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,7,18,.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawVillagers(t) {
  const gy = groundY() + 4;
  for (const v of S.villagers) {
    const x = v.x - cam.x;
    if (x < -200 || x > view.w + 200) continue;
    const bob = Math.sin(t * 1.6 + v.x) * 2;
    const witchH = Math.min(view.h * 0.235, 240);
    const height = v.tall ? witchH * v.tall : view.h * 0.245 * (v.scale || 1);
    const flip = v.x < player.x ? false : true;
    if (!drawSprite(art.chars[v.art], x, gy + bob, height, flip, 1, v.wscale || 1)) {
      ctx.fillStyle = '#40305c';
      ctx.fillRect(x - 14, gy - height, 28, height);
    }
    // 忠诚度光晕
    if (v.loyalty > 0) {
      ctx.save();
      ctx.globalAlpha = 0.25 + Math.min(0.4, v.loyalty / 200);
      ctx.fillStyle = '#ff6a4a';
      ctx.beginPath();
      ctx.arc(x, gy - height - 18, 8 + v.loyalty * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawWitchTorch(t) {
  // 火焰在立绘里的位置（700x900 那张量出来的）
  const h = Math.min(view.h * 0.235, 240);
  const w = h * (700 / 900);
  const flip = player.facing < 0;
  const fx = flip ? 1 - 0.864 : 0.864;
  const fy = 0.433;
  const moving = Math.abs(player.vx) > 20;
  const bob = moving ? Math.abs(Math.sin(player.t * 9)) * 2.5 : Math.sin(t * 1.8) * 1.6;

  const flameX = (player.x - cam.x) + (fx - 0.5) * w;
  const flameY = (groundY() + 16 - bob) - (1 - fy) * h;
  const flick = 0.90 + Math.sin(t * 13) * 0.07 + Math.sin(t * 31.3) * 0.04;
  const r = h * 0.30;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 三层由内到外的火光
  const outer = ctx.createRadialGradient(flameX, flameY, r * 1.5, flameX, flameY, r * 6 * flick);
  outer.addColorStop(0, 'rgba(255,120,50,.17)');
  outer.addColorStop(0.45, 'rgba(214,66,30,.07)');
  outer.addColorStop(1, 'rgba(150,30,18,0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(flameX, flameY, r * 6 * flick, 0, Math.PI * 2);
  ctx.fill();

  const mid = ctx.createRadialGradient(flameX, flameY, r * 0.4, flameX, flameY, r * 2.4 * flick);
  mid.addColorStop(0, 'rgba(255,168,86,.34)');
  mid.addColorStop(0.4, 'rgba(255,96,40,.15)');
  mid.addColorStop(1, 'rgba(220,60,30,0)');
  ctx.fillStyle = mid;
  ctx.beginPath();
  ctx.arc(flameX, flameY, r * 2.4 * flick, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(flameX, flameY, 0, flameX, flameY, r * 1.05 * flick);
  core.addColorStop(0, 'rgba(255,238,190,.72)');
  core.addColorStop(0.30, 'rgba(255,186,96,.40)');
  core.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(flameX, flameY, r * 1.05 * flick, 0, Math.PI * 2);
  ctx.fill();

  // 往上升的火星
  for (let i = 0; i < 9; i++) {
    const ph = (t * (0.55 + (i % 4) * 0.16) + i * 0.37) % 1;
    const ex = flameX + Math.sin(t * 2.1 + i * 1.7) * r * (0.5 + ph * 1.4);
    const ey = flameY - r * 0.4 - ph * r * 5.2;
    const ea = (1 - ph) * 0.75;
    const er = r * 0.075 * (1 - ph * 0.55);
    ctx.fillStyle = `rgba(255,${150 - Math.round(ph * 70)},70,${ea})`;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
  }

  // 脚边的地面光
  const gy = groundY() + 16;
  const pool = ctx.createRadialGradient(flameX, gy, 8, flameX, gy, r * 5.6);
  pool.addColorStop(0, 'rgba(255,146,74,.22)');
  pool.addColorStop(0.45, 'rgba(238,96,44,.09)');
  pool.addColorStop(1, 'rgba(200,60,30,0)');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.ellipse(flameX, gy, r * 5.6, r * 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWitch(speed, t) {
  const gy = groundY() + 16;
  const moving = speed > 30;
  const night = S.phase === 'night' && art.idleTorch;
  const walkSet = night ? art.walkTorch : art.witchWalk;
  const idleImg = night ? art.idleTorch : art.witchIdle;
  const im = moving && walkSet.length ? walkSet[player.frame % walkSet.length] : (idleImg || walkSet[0]);
  const h = Math.min(view.h * 0.235, 240);
  const x = player.x - cam.x;

  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#07050e';
  ctx.beginPath();
  ctx.ellipse(x, gy + 3, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const bob = moving ? Math.abs(Math.sin(player.t * 9)) * 2.5 : Math.sin(t * 1.8) * 1.6;
  drawSprite(im, x, gy - bob, h, player.facing < 0);
}

function drawPrompt() {
  const t = nearest();
  if (!t || S.panel) return;
  const y = groundY() - Math.min(view.h * 0.235, 240) - 46;
  ctx.save();
  ctx.font = '800 30px Baloo, sans-serif';
  ctx.textAlign = 'center';
  const label = t.kind === 'place' ? `E · ${t.verb}` : `E · ${t.verb} ${t.label}`;
  const w = ctx.measureText(label).width + 64;
  ctx.fillStyle = 'rgba(14,10,22,.82)';
  ctx.beginPath();
  ctx.roundRect(view.w / 2 - w / 2, y, w, 62, 31);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,160,120,.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,228,200,.92)';
  ctx.fillText(label, view.w / 2, y + 41);
  ctx.restore();
}

function drawBackground() {
  const bg = art.scenes[PAGES[PAGE].img];
  if (!bg) {
    drawSky();
    hills(0.1, '#120d1d', view.h * 0.58, 24, 120);
    hills(0.24, '#0c0916', view.h * 0.66, 30, 150);
    drawGround();
    return;
  }
  const w = pageW();
  ctx.drawImage(bg, -cam.x, 0, w, view.h);
}

function draw(t, speed) {
  ctx.save();
  drawBackground();
  drawPlaces();
  drawNodes(t);
  drawVillagers(t);
  drawWitch(speed, t);
  drawPrompt();
  for (const p of particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = 'rgb(120,102,160)';
    ctx.beginPath();
    ctx.arc(p.x - cam.x, groundY() + p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// 在背景里自动找一块没有被树枝/屋顶挡住的天空，把太阳放进去
function findSkySpot(img) {
  const W = 256, H = 96;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, W, H);
  let data;
  try { data = cx.getImageData(0, 0, W, H).data; } catch (e) { return { fx: 0.5, fy: 0.12 }; }

  const px = (x, y) => {
    const i = (y * W + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  // 天空参考色：最上面几行的中位数
  const rs = [], gs = [], bs = [];
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < W; x += 2) {
      const [r, gg, b] = px(x, y);
      rs.push(r); gs.push(gg); bs.push(b);
    }
  }
  const med = (a) => a.slice().sort((m, n) => m - n)[a.length >> 1];
  const ref = [med(rs), med(gs), med(bs)];

  const isSky = (x, y) => {
    if (y > H * 0.66) return false;
    const [r, gg, b] = px(x, y);
    return Math.hypot(r - ref[0], gg - ref[1], b - ref[2]) < 42;
  };

  const R = 5;
  const cands = [];
  for (let cy = Math.round(H * 0.10); cy <= Math.round(H * 0.30); cy += 2) {
    for (let cxx = Math.round(W * 0.05); cxx <= Math.round(W * 0.95); cxx += 4) {
      let sky = 0, total = 0, blocked = 0;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy > R * R) continue;
          const x = cxx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= W || y >= H) { blocked++; continue; }
          total++;
          if (isSky(x, y)) sky++; else blocked++;
        }
      }
      const score = sky / Math.max(1, total) - blocked * 0.01;
      cands.push({ score, fx: cxx / W, fy: cy / H });
    }
  }
  if (!cands.length) return { fx: 0.5, fy: 0.16 };
  const top = Math.max(...cands.map((c) => c.score));
  // 天空够干净就行，然后在合格的落点里挑最舒服的（偏上、偏中）
  const ok = cands.filter((c) => c.score >= top - 0.03);
  ok.sort((a, b) => (Math.abs(a.fy - 0.17) + Math.abs(a.fx - 0.5) * 0.35) - (Math.abs(b.fy - 0.17) + Math.abs(b.fx - 0.5) * 0.35));
  return ok[0];
}

// 太阳 / 月亮：画在最后，位置由每页背景自动计算
function drawCelestial() {
  const page = PAGES[PAGE];
  const spot = page.sun || { fx: 0.5, fy: 0.12 };
  const x = spot.fx * pageW() - cam.x;
  const y = spot.fy * view.h;
  const r = view.h * 0.052;
  const night = S.phase === 'night';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 5.2);
  if (night) {
    glow.addColorStop(0, 'rgba(214,220,246,.32)');
    glow.addColorStop(0.45, 'rgba(170,180,220,.10)');
    glow.addColorStop(1, 'rgba(150,160,200,0)');
  } else {
    glow.addColorStop(0, 'rgba(255,222,140,.34)');
    glow.addColorStop(0.45, 'rgba(255,200,110,.12)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = night ? '#e9e5d4' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(196,196,182,.55)';
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.22, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + r * 0.30, y + r * 0.18, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


// ---------------------------------------------------------------- 存档
const SAVE_KEY = 'little-heretic.save.v2';

function snapshot() {
  return {
    day: S.day, mana: S.mana, suspicion: S.suspicion, dread: S.dread,
    inv: { ...S.inv }, potions: S.potions.map((p) => ({ ...p })),
    phase: S.phase, page: PAGE, x: player.x,
    riteHeld: S.riteHeld, priestAlerted: S.priestAlerted, priestAngry: S.priestAngry,
    warned: S.warned,
    ended: S.ended,
    villagers: S.villagers.map((v) => ({
      id: v.id, loyalty: v.loyalty, suspicion: v.suspicion, doubt: v.doubt,
      leverage: v.leverage, lastWhisperDay: v.lastWhisperDay, state: v.state,
    })),
    nodes: NODES.map((n) => !!n.taken),
    ts: Date.now(),
  };
}

let saveTimer = 0;
function saveGame() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) {}
  }, 180);
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function applySave(d) {
  S.day = d.day ?? 1;
  S.mana = d.mana ?? 4;
  S.suspicion = d.suspicion ?? 0;
  S.dread = d.dread ?? 0;
  S.inv = { ...S.inv, ...(d.inv || {}) };
  S.potions = d.potions || [];
  S.phase = d.phase === 'night' ? 'night' : 'day';
  S.riteHeld = !!d.riteHeld;
  S.priestAlerted = !!d.priestAlerted;
  S.priestAngry = !!d.priestAngry;
  S.warned = !!d.warned;
  S.ended = !!d.ended;
  for (const sv of d.villagers || []) {
    const v = S.villagers.find((x) => x.id === sv.id);
    if (!v) continue;
    v.loyalty = sv.loyalty ?? 0;
    v.suspicion = sv.suspicion ?? 0;
    v.doubt = sv.doubt ?? 0;
    v.leverage = !!sv.leverage;
    v.lastWhisperDay = sv.lastWhisperDay;
    v.state = sv.state || stateOf(v.loyalty);
  }
  for (let i = 0; i < NODES.length; i++) NODES[i].taken = !!(d.nodes && d.nodes[i]);
  PAGE = Math.max(0, Math.min(PAGES.length - 1, d.page ?? 0));
  layoutPage();
  player.x = Math.max(40, Math.min(pageW() - 40, d.x ?? 200));
  cam.x = Math.max(0, Math.min(Math.max(0, pageW() - view.w), player.x - view.w / 2));
  syncHud();
}

// ---------------------------------------------------------------- 结局
function cultStats() {
  const total = S.villagers.length;
  const converts = S.villagers.filter((v) => v.loyalty >= 55).length;
  const heretics = S.villagers.filter((v) => v.loyalty >= 85).length;
  return { total, converts, heretics };
}

const ENDINGS = {
  burned: {
    kicker: 'ending zero of four',
    title: 'They Came<br/>With Torches',
    body: 'The second time the village decided what you were, it did not knock. They took the book. They took the candles. They put the little knife in the well and filled it with stones. Somewhere under the square, the thing you woke goes back to sleep, disappointed.',
  },
  crown: {
    kicker: 'ending one of four',
    title: 'The Village<br/>Is Yours',
    body: 'Seven of them kneel without being told. The priest brings you the church key and does not meet your eye. Under the square, the thing you found in the well turns over, pleased. You are no longer a rumour. You are the story they will tell their children.',
  },
  quiet: {
    kicker: 'ending two of four',
    title: 'A Quiet<br/>Congregation',
    body: 'You leave before the thaw. They keep the altar swept and the candles lit, and when the bishop asks, they say the shrine was always there. Nobody remembers who taught them the song. That is how it survives.',
  },
  crown_late: {
    kicker: 'ending three of four',
    title: 'Thirty<br/>Days',
    body: 'Thirty days, and half the village crosses the road when they see you. Not enough to crown you. Enough that the ones who believe will not let the others speak. You stay. You keep brewing. Some harvest, it will tip.',
  },
  empty: {
    kicker: 'ending four of four',
    title: 'Nobody<br/>Knelt',
    body: 'Thirty days of small kindnesses and quieter lies, and not one of them would follow you past the treeline. The book stops talking on the last morning. The village goes on exactly as it was, which is the worst thing it could do to you.',
  },
};

function showEnding(key) {
  const e = ENDINGS[key] || ENDINGS.empty;
  S.ended = true;
  const el = document.getElementById('ending');
  if (!el) return;
  document.getElementById('endKicker').textContent = e.kicker;
  document.getElementById('endTitle').innerHTML = e.title;
  document.getElementById('endBody').textContent = e.body;
  const st = cultStats();
  document.getElementById('endStats').textContent =
    `Day ${Math.min(S.day, 30)} · ${st.converts} of ${st.total} believe · dread ${S.dread} · suspicion ${S.suspicion}`;
  el.classList.add('show');
  saveGame();
}

function checkEnding() {
  if (S.ended) return true;
  const st = cultStats();
  if (st.heretics >= st.total) { showEnding('crown'); return true; }
  return false;
}

// ---------------------------------------------------------------- 起始页
function showStart() {
  const save = readSave();
  const el = document.getElementById('start');
  if (!el) return;
  el.classList.add('show');
  document.getElementById('startContinue').style.display = save ? 'block' : 'none';
  if (save) {
    const d = new Date(save.ts || Date.now());
    document.getElementById('startMeta').textContent =
      `Day ${save.day} · ${save.phase === 'night' ? 'night' : 'day'} · saved ${d.toLocaleDateString()}`;
  } else {
    document.getElementById('startMeta').textContent = 'A witch, a village, thirty days.';
  }
}

function resetState() {
  S.day = 1;
  S.mana = 4;
  S.suspicion = 0;
  S.dread = 0;
  S.inv = { moonpetal: 0, toadeye: 0, honey: 0, nail: 0, tear: 0 };
  S.potions = [];
  S.phase = 'day';
  S.ended = false;
  S.riteHeld = false;
  S.priestAlerted = false;
  S.priestAngry = false;
  S.warned = false;
  S.villagers = VILLAGERS.map((v) => ({ ...v }));
  for (const n of NODES) n.taken = false;
  PAGE = 0;
  layoutPage();
  player.x = 260;
  player.vx = 0;
  cam.x = 0;
}

function beginGame(fresh) {
  const el = document.getElementById('start');
  const save = readSave();
  if (fresh || !save) {
    localStorage.removeItem(SAVE_KEY);
    resetState();
    setTimeout(() => say('Three days here. Nobody has decided what you are.', 5000), 500);
  } else {
    applySave(save);
  }
  if (el) el.classList.remove('show');
  inGame = true;
  syncHud();
  saveGame();
}

// ---------------------------------------------------------------- loop
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  acc += dt;
  perfT = acc;

  const speed = stepPlayer(dt);
  stepCamera(dt);
  areaFade();
  stepParticles(dt);
  if (S.toastT > 0) {
    S.toastT -= dt;
    if (S.toastT <= 0) document.getElementById('toast').classList.remove('show');
  }
  draw(acc, speed);
  // 昼夜调色
  if (S.phase === 'night') {
    ctx.save();
    // 1) 抽掉大部分颜色，让夜景统一
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, view.w, view.h);
    // 2) 压暗并染上夜蓝紫
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(84,74,152,.50)';
    ctx.fillRect(0, 0, view.w, view.h);
    // 3) 再补一层纯暗，把亮度压下去
    ctx.fillStyle = 'rgba(26,22,44,.27)';
    ctx.fillRect(0, 0, view.w, view.h);
    // 4) 暗角
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(view.w / 2, view.h * 0.52, view.h * 0.28, view.w / 2, view.h * 0.5, view.h * 1.0);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(3,2,10,.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();

  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(255,206,140,.18)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();
  }

  if (S.phase === 'night') drawWitchTorch(acc);
  drawCelestial();
  requestAnimationFrame(frame);
}
layoutPage();
loadArt().then(() => { showStart(); });
requestAnimationFrame(frame);

document.getElementById('startContinue').addEventListener('click', () => beginGame(false));
document.getElementById('startNew').addEventListener('click', () => beginGame(true));
document.getElementById('endAgain').addEventListener('click', () => {
  document.getElementById('ending').classList.remove('show');
  beginGame(true);
});

syncHud();

window.__heretic = { S, player, cam, PAGES, area, api: { openVillager, openCraft, openRitual, brew, givePotion, holdRite, rest, closePanel, showEnding, cultStats } };
