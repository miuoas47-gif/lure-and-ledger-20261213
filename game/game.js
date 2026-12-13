'use strict';
/* Lure & Ledger — an original golden-hour fishing game.
   Cast with timing and power, coax a fish to the lure, strike on the bite,
   then win the tension fight: reel too hard and the line snaps, give too
   much slack and the fish shakes free. Every catch is weighed, priced and
   written into the ledger; coins buy better tackle in the shop.
   Pure canvas + WebAudio, no assets, no network. Keyboard, mouse, touch. */

const W = 1280, H = 720, WATER_Y = 348, FLOOR_Y = 688;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/* ---------- seeded random (stable screenshots, fair shuffles) ---------- */
let seed = 20261213;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(list) { return list[Math.floor(rnd() * list.length)]; }

/* ---------- species: the lake's cast of characters ---------- */
const SPECIES = [
  { name: 'Reed Minnow',    rarity: 'Common',    weight: 30, depth: 0.18, size: 34,  kg: [0.1, 0.5],  coins: 6,   strength: 0.35, body: '#b9d6c9', belly: '#eef6e4', fin: '#7fb59b', pattern: 'stripe' },
  { name: 'Sunperch',       rarity: 'Common',    weight: 26, depth: 0.30, size: 52,  kg: [0.4, 1.4],  coins: 11,  strength: 0.5,  body: '#f2b04e', belly: '#ffe9b8', fin: '#d97b2f', pattern: 'bands' },
  { name: 'Amber Trout',    rarity: 'Uncommon',  weight: 18, depth: 0.45, size: 68,  kg: [0.8, 3.2],  coins: 22,  strength: 0.75, body: '#c97e4a', belly: '#f6ddba', fin: '#8a4f2a', pattern: 'spots' },
  { name: 'Moss Carp',      rarity: 'Uncommon',  weight: 14, depth: 0.72, size: 86,  kg: [1.5, 5.5],  coins: 30,  strength: 0.95, body: '#7d9b5a', belly: '#dfe6bd', fin: '#556e3c', pattern: 'scales' },
  { name: 'Velvet Catfish', rarity: 'Rare',      weight: 9,  depth: 0.85, size: 104, kg: [2.5, 9.0],  coins: 55,  strength: 1.25, body: '#5b5f8a', belly: '#c9cbe4', fin: '#3c3f63', pattern: 'whiskers' },
  { name: 'Glass Eel',      rarity: 'Rare',      weight: 7,  depth: 0.62, size: 96,  kg: [0.6, 2.4],  coins: 70,  strength: 1.05, body: '#a8e0e6', belly: '#eafcff', fin: '#6fb7c9', pattern: 'glow' },
  { name: 'Ember Koi',      rarity: 'Epic',      weight: 5,  depth: 0.38, size: 92,  kg: [2.0, 7.5],  coins: 120, strength: 1.45, body: '#f6f0e2', belly: '#fffaf0', fin: '#e4572e', pattern: 'patch' },
  { name: 'Moon Pike',      rarity: 'Epic',      weight: 4,  depth: 0.55, size: 118, kg: [3.0, 11.0], coins: 160, strength: 1.7,  body: '#8fb8a8', belly: '#e8f2e4', fin: '#4e7d6b', pattern: 'jaw' },
  { name: 'Crown Sturgeon', rarity: 'Legendary', weight: 2,  depth: 0.88, size: 142, kg: [8.0, 24.0], coins: 340, strength: 2.1,  body: '#9a8a6a', belly: '#e6dcc2', fin: '#6e6046', pattern: 'crown' },
  { name: 'Aurora Leviathan', rarity: 'Mythic',  weight: 1,  depth: 0.68, size: 168, kg: [15.0, 42.0], coins: 800, strength: 2.6, body: '#7a6fd0', belly: '#d9f6e8', fin: '#4fd0b0', pattern: 'aurora' },
];
const RARITY_COLOR = { Common: '#cfe3d8', Uncommon: '#9fe08a', Rare: '#6fc3ff', Epic: '#c99aff', Legendary: '#ffd97a', Mythic: '#ff9ad5' };
const BAITS = [
  { name: 'Garden Worm',  note: 'balanced, shallow-friendly', attract: 1.0, depthBias: -0.12, rare: 1.0, color: '#e88ca0' },
  { name: 'Glow Grub',    note: 'deep water, rarer fish',     attract: 0.9, depthBias: 0.18,  rare: 1.9, color: '#b6ff8a' },
  { name: 'Berry Paste',  note: 'fast bites, lively fish',    attract: 1.45, depthBias: 0.0,  rare: 0.8, color: '#c95d8f' },
];
const UPGRADES = [
  { id: 'rod',  name: 'Willow Rod',    note: '+cast power & aim',      base: 40 },
  { id: 'reel', name: 'Brass Reel',    note: '+reel speed',            base: 45 },
  { id: 'line', name: 'Silk Line',     note: '+tension tolerance',     base: 50 },
  { id: 'lure', name: 'Firefly Lure',  note: '+attraction & rarity',   base: 55 },
];
const WEATHERS = [
  { name: 'Clear',  bite: 1.0,  wind: 0 },
  { name: 'Breeze', bite: 1.15, wind: 26 },
  { name: 'Rain',   bite: 1.35, wind: -14 },
  { name: 'Golden', bite: 1.5,  wind: 6 },
];

/* ---------- game state ---------- */
const G = {
  mode: 'title',            // title | aim | charge | fly | wait | bite | reel | caught | dayend
  overlay: 'none',          // none | shop | help | pause
  t: 0, day: 1, dayT: 0.32, castsLeft: 12, weather: WEATHERS[3],
  coins: 25, score: 0, catches: 0, bestKg: 0, level: 1,
  aim: -0.72, power: 0, powerDir: 1, charging: false, holding: false,
  bait: 0, gear: { rod: 0, reel: 0, line: 0, lure: 0 },
  log: [], journal: {}, quest: null, questDone: 0,
  bobber: null, fish: [], particles: [], ripples: [], bubbles: [], clouds: [],
  hooked: null, tension: 0, distance: 0, slack: 0, strain: 0, rodLean: 0,
  biteTimer: 0, waitT: 0, jiggle: 0, msg: '', msgT: 0, lastCatch: null,
  muted: false, shake: 0, buttons: [], dayCoins: 0, dayCatches: 0,
};
const ANGLER = { x: 196, y: WATER_Y - 6 };
function rodTip() {
  const lean = G.mode === 'reel' ? G.rodLean * 26 : (G.mode === 'charge' ? -G.power * 18 : 0);
  return { x: ANGLER.x + 92 + lean, y: ANGLER.y - 118 + (G.mode === 'charge' ? G.power * 22 : 0) };
}
function newQuest() {
  const kinds = [
    { text: 'Catch 3 fish today', goal: 3, kind: 'any', reward: 30 },
    { text: 'Land a fish over 3 kg', goal: 1, kind: 'big', reward: 45 },
    { text: 'Catch a Rare or better fish', goal: 1, kind: 'rare', reward: 60 },
    { text: 'Catch 5 fish today', goal: 5, kind: 'any', reward: 55 },
    { text: 'Earn 120 coins from catches', goal: 120, kind: 'coins', reward: 40 },
  ];
  G.quest = Object.assign({ progress: 0 }, pick(kinds));
}
function spawnFish(n) {
  G.fish = [];
  for (let i = 0; i < n; i++) G.fish.push(makeFish(rr(430, 1220)));
}
function makeFish(x) {
  let total = 0; const lureBoost = 1 + G.gear.lure * 0.35;
  const weights = SPECIES.map(s => {
    const rareW = (s.rarity === 'Common' || s.rarity === 'Uncommon') ? 1 : BAITS[G.bait].rare * lureBoost;
    const w = s.weight * rareW; total += w; return w;
  });
  let roll = rnd() * total, sp = SPECIES[0];
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) { sp = SPECIES[i]; break; } }
  const depthY = WATER_Y + 46 + sp.depth * (FLOOR_Y - WATER_Y - 90);
  return {
    sp, x, y: depthY + rr(-26, 26), homeY: depthY, dir: rnd() < 0.5 ? -1 : 1,
    speed: rr(16, 34) * (0.8 + sp.strength * 0.25), phase: rr(0, TAU),
    interest: 0, state: 'swim', kg: rr(sp.kg[0], sp.kg[1]), stamina: 1, burst: 0, burstT: rr(1, 3),
  };
}
function resetDay() {
  G.castsLeft = 12; G.dayT = 0.16; G.dayCoins = 0; G.dayCatches = 0;
  G.weather = pick(WEATHERS); newQuest(); spawnFish(9);
  G.mode = 'aim'; G.bobber = null; G.hooked = null;
  say('Day ' + G.day + ' — ' + G.weather.name.toLowerCase() + ' skies over Lure & Ledger lake.');
}
function say(m) { G.msg = m; G.msgT = 4.2; }

/* ---------- WebAudio: every sound is synthesised ---------- */
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slide) {
  if (G.muted || !audio()) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
  g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (G.muted || !audio()) return;
  const t = AC.currentTime, len = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(AC.destination); src.start(t);
}
const sfx = {
  cast() { noiseBurst(0.35, 0.10, 2400); },
  splash() { noiseBurst(0.4, 0.16, 700); tone(220, 0.25, 'sine', 0.05, 90); },
  nibble() { tone(880, 0.07, 'triangle', 0.06); },
  bite() { tone(1240, 0.12, 'square', 0.07); setTimeout(() => tone(1560, 0.16, 'square', 0.07), 110); },
  reel() { tone(rr(1400, 1900), 0.03, 'square', 0.025); },
  snap() { noiseBurst(0.18, 0.22, 3200); tone(300, 0.3, 'sawtooth', 0.06, 60); },
  escape() { tone(520, 0.4, 'sine', 0.08, 180); },
  catchJingle() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.11), i * 115)); },
  coin() { tone(1568, 0.09, 'square', 0.05); setTimeout(() => tone(2093, 0.18, 'square', 0.05), 70); },
  buy() { sfx.coin(); },
  quest() { [784, 988, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 130)); },
};

/* ---------- particles & ripples ---------- */
function splashAt(x, y, n, color) {
  for (let i = 0; i < n; i++) G.particles.push({
    x, y, vx: rr(-90, 90), vy: rr(-260, -60), life: rr(0.35, 0.8), t: 0,
    r: rr(1.6, 4.2), color: color || '#dff4ff', grav: 620,
  });
  G.ripples.push({ x, y: WATER_Y + 4, r: 6, t: 0 });
}
function sparkle(x, y, color) {
  for (let i = 0; i < 26; i++) G.particles.push({
    x, y, vx: rr(-160, 160), vy: rr(-220, 40), life: rr(0.5, 1.1), t: 0,
    r: rr(1.5, 3.6), color, grav: 240,
  });
}

/* ---------- casting, waiting, biting ---------- */
function startCharge() {
  if (G.mode !== 'aim' || G.overlay !== 'none') return;
  G.mode = 'charge'; G.power = 0; G.powerDir = 1; G.charging = true;
}
function releaseCast() {
  if (G.mode !== 'charge') return;
  G.charging = false;
  if (G.castsLeft <= 0) { G.mode = 'dayend'; return; }
  G.castsLeft--;
  const tip = rodTip(), speed = 330 + G.power * (620 + G.gear.rod * 55);
  const spread = (rnd() - 0.5) * 0.05 * (1 - G.gear.rod * 0.14);
  const a = G.aim + spread;
  G.bobber = {
    x: tip.x, y: tip.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
    lureY: WATER_Y + 40, targetDepth: 0.35 + BAITS[G.bait].depthBias, sunk: false,
  };
  G.mode = 'fly'; sfx.cast();
  say(G.power > 0.92 ? 'A mighty cast!' : G.power < 0.25 ? 'A gentle plop…' : 'Cast away!');
}
function landBobber() {
  const b = G.bobber;
  b.x = clamp(b.x, 360, 1246); b.y = WATER_Y + 3; b.sunk = true;
  G.mode = 'wait'; G.waitT = 0; G.jiggle = 0;
  splashAt(b.x, WATER_Y, 22); sfx.splash();
  say('Lure down. ↑ ↓ set the depth, tap to jiggle it.');
}
function jiggleLure() {
  if (G.mode !== 'wait') return;
  G.jiggle = 1; G.ripples.push({ x: G.bobber.x, y: WATER_Y + 4, r: 4, t: 0 });
  tone(660, 0.06, 'triangle', 0.04);
}
function hookFish(f) {
  G.hooked = f; f.state = 'hooked'; f.stamina = 1; f.burst = 0; f.burstT = rr(0.6, 1.4);
  G.mode = 'reel'; G.tension = 0.45; G.strain = 0; G.slack = 0;
  G.distance = clamp((f.x - ANGLER.x) / 14, 14, 74);
  splashAt(f.x, WATER_Y, 30); G.shake = 0.35;
  say('Hooked a ' + f.sp.name + '! Hold to reel — keep tension in the green!');
}
function loseFish(reason) {
  const f = G.hooked;
  if (f) { f.state = 'swim'; f.interest = 0; f.dir = 1; }
  G.hooked = null; G.bobber = null; G.mode = G.castsLeft > 0 ? 'aim' : 'dayend';
  if (reason === 'snap') { sfx.snap(); say('SNAP! The line gave way. Ease off when it surges.'); }
  else { sfx.escape(); say('It shook free in the slack. Keep gentle pressure on.'); }
  G.shake = 0.4;
}
function landCatch() {
  const f = G.hooked, sp = f.sp;
  const kg = Math.round(f.kg * 10) / 10;
  const coins = Math.round(sp.coins * (0.7 + kg / sp.kg[1] * 0.9));
  const points = Math.round(coins * 2 + kg * 15 + (sp.rarity === 'Mythic' ? 500 : sp.rarity === 'Legendary' ? 250 : 0));
  G.coins += coins; G.dayCoins += coins; G.score += points;
  G.catches++; G.dayCatches++; G.bestKg = Math.max(G.bestKg, kg);
  G.level = 1 + Math.floor(G.catches / 5);
  const entry = { name: sp.name, rarity: sp.rarity, kg, coins, day: G.day };
  G.log.unshift(entry);
  const j = G.journal[sp.name] || (G.journal[sp.name] = { count: 0, best: 0 });
  j.count++; j.best = Math.max(j.best, kg);
  G.lastCatch = Object.assign({ points, isNew: j.count === 1 }, entry);
  G.fish = G.fish.filter(x => x !== f); G.fish.push(makeFish(rr(900, 1230)));
  G.hooked = null; G.bobber = null; G.mode = 'caught';
  sparkle(ANGLER.x + 130, WATER_Y - 90, RARITY_COLOR[sp.rarity]);
  sfx.catchJingle(); setTimeout(() => sfx.coin(), 480);
  questProgress(entry);
}
function questProgress(entry) {
  const q = G.quest; if (!q) return;
  if (q.kind === 'any') q.progress++;
  else if (q.kind === 'big' && entry.kg > 3) q.progress++;
  else if (q.kind === 'rare' && ['Rare', 'Epic', 'Legendary', 'Mythic'].includes(entry.rarity)) q.progress++;
  else if (q.kind === 'coins') q.progress += entry.coins;
  if (q.progress >= q.goal) {
    G.coins += q.reward; G.questDone++; sfx.quest();
    say('Quest complete: +' + q.reward + ' coins!');
    newQuest();
  }
}
function afterCatch() { G.mode = G.castsLeft > 0 ? 'aim' : 'dayend'; }

/* ---------- simulation ---------- */
const keys = {};
function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
  if (G.overlay !== 'none' || G.mode === 'title') { updateAmbient(dt); return; }
  G.dayT = clamp(G.dayT + dt / 420, 0, 1);           // a day lasts ~7 minutes
  if (keys.ArrowLeft || keys.KeyA) { if (G.mode === 'reel') G.rodLean = clamp(G.rodLean - dt * 2.4, -1, 1); else G.aim = clamp(G.aim - dt * 0.9, -1.35, -0.18); }
  if (keys.ArrowRight || keys.KeyD) { if (G.mode === 'reel') G.rodLean = clamp(G.rodLean + dt * 2.4, -1, 1); else G.aim = clamp(G.aim + dt * 0.9, -1.35, -0.18); }
  if (G.mode === 'charge') {
    G.power += G.powerDir * dt * 1.15;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  }
  if (G.mode === 'fly' && G.bobber) {
    const b = G.bobber;
    b.vy += 760 * dt; b.vx += G.weather.wind * dt * 0.6;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= WATER_Y && b.vy > 0) landBobber();
    if (b.x > 1260) { b.x = 1260; landBobber(); }
  }
  if ((G.mode === 'wait' || G.mode === 'bite') && G.bobber) {
    const b = G.bobber; G.waitT += dt;
    if (keys.ArrowUp || keys.KeyW) b.targetDepth = clamp(b.targetDepth - dt * 0.55, 0.04, 0.96);
    if (keys.ArrowDown || keys.KeyS) b.targetDepth = clamp(b.targetDepth + dt * 0.55, 0.04, 0.96);
    const wantY = WATER_Y + 34 + b.targetDepth * (FLOOR_Y - WATER_Y - 80);
    b.lureY = lerp(b.lureY, wantY, 1 - Math.exp(-dt * 2.2));
    b.x += Math.sin(G.t * 0.7) * 4 * dt + G.weather.wind * 0.12 * dt;
    b.x = clamp(b.x, 350, 1252);
    G.jiggle = Math.max(0, G.jiggle - dt * 1.6);
    if (G.mode === 'bite') {
      G.biteTimer -= dt;
      if (G.biteTimer <= 0) {
        const f = G.fish.find(x => x.state === 'biting');
        if (f) { f.state = 'swim'; f.interest = 0.2; }
        G.mode = 'wait'; say('Too slow — it spat the lure. Jiggle to tempt it back.');
      }
    }
  }
  updateFish(dt);
  if (G.mode === 'reel' && G.hooked) updateReel(dt);
  updateAmbient(dt);
}
function updateFish(dt) {
  const b = G.bobber;
  for (const f of G.fish) {
    f.phase += dt * (4 + f.speed * 0.12);
    if (f === G.hooked) continue;
    if (f.state === 'biting') {
      f.x = lerp(f.x, b.x - f.sp.size * 0.32, 1 - Math.exp(-dt * 10));
      f.y = lerp(f.y, b.lureY, 1 - Math.exp(-dt * 10));
      f.dir = 1; continue;
    }
    let attracted = false;
    if (G.mode === 'wait' && b) {
      const dx = b.x - f.x, dy = b.lureY - f.y, dist = Math.hypot(dx, dy);
      const depthMatch = 1 - Math.abs((b.lureY - WATER_Y) / (FLOOR_Y - WATER_Y) - f.sp.depth);
      const lurePower = BAITS[G.bait].attract * (1 + G.gear.lure * 0.3) * G.weather.bite;
      if (dist < 340 && depthMatch > 0.55) {
        f.interest = clamp(f.interest + dt * lurePower * (0.10 + G.jiggle * 0.55) * depthMatch * (340 - dist) / 340, 0, 1);
        attracted = f.interest > 0.25;
        if (f.interest >= 1 && !G.fish.some(x => x.state === 'biting')) {
          f.state = 'biting'; G.mode = 'bite'; G.biteTimer = 0.95;
          splashAt(b.x, WATER_Y, 12); sfx.bite();
          say('BITE! Strike now — tap or press Space!');
        } else if (f.interest > 0.55 && rnd() < dt * 1.4) {
          G.ripples.push({ x: b.x + rr(-8, 8), y: WATER_Y + 4, r: 3, t: 0 }); sfx.nibble();
        }
      } else f.interest = Math.max(0, f.interest - dt * 0.05);
      if (attracted) {
        const sp = f.speed * (1.6 + f.interest * 2.2);
        f.dir = dx >= 0 ? 1 : -1;
        f.x += clamp(dx, -sp * dt, sp * dt);
        f.y += clamp(dy, -sp * 0.7 * dt, sp * 0.7 * dt);
        continue;
      }
    }
    f.x += f.dir * f.speed * dt;
    f.y = lerp(f.y, f.homeY + Math.sin(f.phase * 0.35) * 16, dt * 0.6);
    if (f.x > 1245) f.dir = -1;
    if (f.x < 372) f.dir = 1;
  }
}
function updateReel(dt) {
  const f = G.hooked, sp = f.sp;
  f.burstT -= dt;
  if (f.burstT <= 0) { f.burst = rnd() < 0.62 ? rr(0.5, 1) : 0; f.burstT = rr(0.9, 2.1) / (0.6 + sp.strength * 0.4); }
  const tired = 1 - f.stamina * 0.72;
  const pull = sp.strength * (0.34 + f.burst * 0.85) * tired;
  const leanHelp = -G.rodLean * Math.sign(f.x - ANGLER.x) * 0.10;
  if (G.holding) {
    G.tension += (pull * 0.78 + 0.17 + leanHelp) * dt * (1.25 - G.gear.line * 0.11);
    G.distance -= (10.5 + G.gear.reel * 2.6) * dt * (G.tension > 0.92 ? 0.25 : 1);
    f.stamina = clamp(f.stamina - dt * (0.05 + G.tension * 0.075), 0, 1);
    if (rnd() < dt * 14) sfx.reel();
    G.slack = Math.max(0, G.slack - dt * 2);
  } else {
    G.tension -= dt * 0.55;
    G.distance += pull * 5.2 * dt;
    f.stamina = clamp(f.stamina + dt * 0.02, 0, 1);
    if (G.tension < 0.16) G.slack += dt; else G.slack = Math.max(0, G.slack - dt);
  }
  G.tension = clamp(G.tension, 0, 1.12);
  if (G.tension > 0.94) { G.strain += dt; if (rnd() < dt * 8) splashAt(f.x, WATER_Y, 4); }
  else G.strain = Math.max(0, G.strain - dt * 1.8);
  // the fish fights toward open water, thrashing near the surface
  const targetX = ANGLER.x + 110 + G.distance * 12.6;
  f.dir = G.holding ? -1 : 1;
  f.x = lerp(f.x, clamp(targetX, 330, 1240), 1 - Math.exp(-dt * 2.6));
  f.y = lerp(f.y, WATER_Y + 52 + Math.sin(G.t * 2.6) * 26 + f.burst * 30, 1 - Math.exp(-dt * 2.2));
  if (rnd() < dt * (2 + f.burst * 7)) splashAt(f.x + rr(-30, 30), WATER_Y, 5);
  if (G.strain > 0.85 + G.gear.line * 0.22) return loseFish('snap');
  if (G.slack > 2.4) return loseFish('escape');
  if (G.distance <= 4) return landCatch();
  if (G.distance > 92) return loseFish('escape');
}
function updateAmbient(dt) {
  for (const p of G.particles) { p.t += dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += dt * 46; }
  G.ripples = G.ripples.filter(r => r.t < 1.5);
  if (rnd() < dt * 6) G.bubbles.push({ x: rr(380, 1240), y: FLOOR_Y - rr(0, 40), r: rr(1.5, 4), s: rr(18, 44) });
  for (const bb of G.bubbles) { bb.y -= bb.s * dt; bb.x += Math.sin(G.t * 3 + bb.y * 0.05) * 8 * dt; }
  G.bubbles = G.bubbles.filter(bb => bb.y > WATER_Y + 8);
  for (const c of G.clouds) { c.x += (4 + G.weather.wind * 0.25) * dt * c.s; if (c.x > W + 180) c.x = -180; }
  if (G.mode === 'title' || G.overlay !== 'none') updateFishIdle(dt);
}
function updateFishIdle(dt) {
  for (const f of G.fish) {
    if (f === G.hooked) continue;
    f.phase += dt * 5; f.x += f.dir * f.speed * dt;
    f.y = lerp(f.y, f.homeY + Math.sin(f.phase * 0.35) * 16, dt * 0.6);
    if (f.x > 1245) f.dir = -1;
    if (f.x < 372) f.dir = 1;
  }
}

/* ---------- drawing helpers ---------- */
function rr2(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, fill) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr2(x, y, w, h, 14); ctx.fillStyle = fill || 'rgba(16,42,56,.88)'; ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,217,122,.55)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}
function text(str, x, y, size, color, align, weight) {
  ctx.font = (weight || '600') + ' ' + size + 'px Georgia, serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#f4e8c8'; ctx.fillText(str, x, y);
}
function skyColors() {
  const t = G.dayT; // 0 dawn -> .5 noon -> 1 dusk
  const warm = 1 - Math.sin(t * Math.PI);
  return {
    top: warm > 0.55 ? '#3a5a8c' : '#5fa8cf',
    mid: warm > 0.55 ? '#e8906a' : '#a8d4e8',
    low: warm > 0.55 ? '#ffd97a' : '#eaf6ee',
    sunX: lerp(180, 1100, t), sunY: WATER_Y - 40 - Math.sin(t * Math.PI) * 235, warm,
  };
}
function drawScene() {
  const sky = skyColors();
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, sky.top); g.addColorStop(0.62, sky.mid); g.addColorStop(1, sky.low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, WATER_Y);
  // sun with halo
  const halo = ctx.createRadialGradient(sky.sunX, sky.sunY, 8, sky.sunX, sky.sunY, 190);
  halo.addColorStop(0, 'rgba(255,230,160,.95)'); halo.addColorStop(0.25, 'rgba(255,200,110,.45)'); halo.addColorStop(1, 'rgba(255,200,110,0)');
  ctx.fillStyle = halo; ctx.fillRect(sky.sunX - 200, sky.sunY - 200, 400, 400);
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sky.sunX, sky.sunY, 34, 0, TAU); ctx.fill();
  for (const c of G.clouds) drawCloud(c);
  // far mountains, then pine ridge (parallax layers)
  ctx.fillStyle = 'rgba(74,104,140,.75)';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  [[0, 250], [170, 150], [330, 235], [520, 130], [700, 240], [900, 155], [1080, 245], [1280, 180], [1280, WATER_Y]].forEach(p => ctx.lineTo(p[0], p[1]));
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  [[170, 150], [520, 130], [900, 155]].forEach(p => { ctx.beginPath(); ctx.moveTo(p[0] - 34, p[1] + 34); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] + 34, p[1] + 34); ctx.lineTo(p[0] + 12, p[1] + 26); ctx.lineTo(p[0], p[1] + 38); ctx.lineTo(p[0] - 14, p[1] + 25); ctx.closePath(); ctx.fill(); });
  ctx.fillStyle = '#2e5d4b';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 64) ctx.lineTo(x, WATER_Y - 52 - Math.sin(x * 0.011 + 2) * 26);
  ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 46; i++) {
    const x = (i * 173) % W + 12, base = WATER_Y - 34 - Math.sin(x * 0.011 + 2) * 22, h = 34 + (i * 37) % 30;
    drawPine(x, base, h, i % 3 ? '#24503e' : '#2f6a4e');
  }
  drawWater(sky);
}
function drawCloud(c) {
  ctx.save(); ctx.globalAlpha = c.a; ctx.fillStyle = '#fff8ea';
  for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [8, -14, 26]]) {
    ctx.beginPath(); ctx.ellipse(c.x + dx * c.s, c.y + dy * c.s, r * c.s * 1.5, r * c.s * 0.62, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawPine(x, base, h, color) {
  ctx.fillStyle = '#4a3626'; ctx.fillRect(x - 2, base - 6, 4, 8);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = h * (0.52 - i * 0.13), y = base - i * h * 0.3;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x, y - h * 0.52); ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill();
  }
}
function drawWater(sky) {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, '#3d8fa8'); g.addColorStop(0.35, '#22708c'); g.addColorStop(1, '#0d3d5c');
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  ctx.save(); ctx.globalAlpha = 0.16 + sky.warm * 0.16; ctx.fillStyle = '#ffd97a';
  for (let i = 0; i < 42; i++) {
    const y = WATER_Y + 8 + i * 8, wob = Math.sin(G.t * 2.2 + i * 1.7) * (10 + i * 1.5);
    ctx.fillRect(sky.sunX + wob - 18 - i, y, 36 + i * 2, 2.4);
  }
  ctx.restore();
  // god rays
  ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = '#fff6d8';
  for (let i = 0; i < 6; i++) {
    const x = 420 + i * 150 + Math.sin(G.t * 0.4 + i) * 18;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 54, WATER_Y); ctx.lineTo(x + 130, FLOOR_Y); ctx.lineTo(x + 30, FLOOR_Y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // lake bed, rocks, weeds
  ctx.fillStyle = '#174b57';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, FLOOR_Y + Math.sin(x * 0.02) * 10);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 15; i++) {
    const x = 360 + (i * 197) % 880, y = FLOOR_Y + 6 - (i * 13) % 12;
    ctx.fillStyle = i % 2 ? '#2a5a63' : '#35666d';
    ctx.beginPath(); ctx.ellipse(x, y, 26 + (i * 29) % 34, 13 + (i * 17) % 10, 0, Math.PI, TAU); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = 350 + (i * 149) % 910, h = 44 + (i * 41) % 74, sway = Math.sin(G.t * 1.3 + i * 1.9) * 9;
    ctx.strokeStyle = i % 3 ? 'rgba(64,160,110,.8)' : 'rgba(120,200,140,.8)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, FLOOR_Y + 8);
    ctx.quadraticCurveTo(x + sway * 0.4, FLOOR_Y - h * 0.6, x + sway, FLOOR_Y - h); ctx.stroke();
  }
  for (const bb of G.bubbles) {
    ctx.strokeStyle = 'rgba(220,245,255,.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(bb.x, bb.y, bb.r, 0, TAU); ctx.stroke();
  }
  // surface wave line
  ctx.strokeStyle = 'rgba(235,250,255,.9)'; ctx.lineWidth = 3; ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = WATER_Y + Math.sin(x * 0.045 + G.t * 2.6) * 3 + Math.sin(x * 0.013 - G.t * 1.4) * 2;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (const r of G.ripples) {
    ctx.strokeStyle = 'rgba(235,250,255,' + (0.75 * (1 - r.t / 1.5)) + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.24, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * 0.62, r.r * 0.15, 0, 0, TAU); ctx.stroke();
  }
  if (G.weather.name === 'Rain') {
    ctx.strokeStyle = 'rgba(210,235,255,.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 137 + G.t * 620) % (W + 60)) - 30, y = (i * 89 + G.t * 880) % H;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }
}

function drawFish(f, scale) {
  const sp = f.sp, s = (scale || 1) * sp.size / 72, wag = Math.sin(f.phase) * 0.42;
  ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.dir * s, s);
  if (sp.pattern === 'glow' || sp.pattern === 'aurora') { ctx.shadowColor = sp.fin; ctx.shadowBlur = 18; }
  // tail
  ctx.fillStyle = sp.fin;
  ctx.save(); ctx.translate(-34, 0); ctx.rotate(wag);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, -20); ctx.quadraticCurveTo(-20, 0, -30, 20); ctx.closePath(); ctx.fill(); ctx.restore();
  // dorsal + pectoral fins
  ctx.beginPath(); ctx.moveTo(-14, -13); ctx.quadraticCurveTo(2, -30, 18, -13); ctx.quadraticCurveTo(2, -8, -14, -13); ctx.fill();
  ctx.save(); ctx.translate(8, 8); ctx.rotate(0.5 + wag * 0.5);
  ctx.beginPath(); ctx.ellipse(0, 8, 7, 15, 0.4, 0, TAU); ctx.fill(); ctx.restore();
  // body
  const bg = ctx.createLinearGradient(0, -20, 0, 20);
  bg.addColorStop(0, sp.body); bg.addColorStop(0.62, sp.body); bg.addColorStop(1, sp.belly);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-38, 0);
  ctx.quadraticCurveTo(-16, -21, 14, -17);
  ctx.quadraticCurveTo(40, -11, 46, 0);
  ctx.quadraticCurveTo(40, 12, 12, 17);
  ctx.quadraticCurveTo(-18, 20, -38, 0);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.save(); ctx.clip();
  if (sp.pattern === 'bands') { ctx.fillStyle = 'rgba(120,50,20,.45)'; [-18, -2, 14].forEach(x => ctx.fillRect(x, -22, 8, 44)); }
  if (sp.pattern === 'stripe') { ctx.fillStyle = 'rgba(30,90,80,.5)'; ctx.fillRect(-40, -3, 88, 6); }
  if (sp.pattern === 'spots') { ctx.fillStyle = 'rgba(70,35,15,.55)'; [[-20, -7], [-4, 4], [10, -9], [22, 5], [-12, 9]].forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], 3.4, 0, TAU); ctx.fill(); }); }
  if (sp.pattern === 'scales') {
    ctx.strokeStyle = 'rgba(40,70,35,.4)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(-24 + i * 14, -9 + j * 10, 8, 0.3, 2.4); ctx.stroke(); }
  }
  if (sp.pattern === 'patch') { ctx.fillStyle = '#e4572e'; [[-16, -8, 13], [8, 6, 11], [26, -6, 8]].forEach(p => { ctx.beginPath(); ctx.ellipse(p[0], p[1], p[2], p[2] * 0.62, 0.4, 0, TAU); ctx.fill(); }); }
  if (sp.pattern === 'aurora') {
    const ag = ctx.createLinearGradient(-40, 0, 46, 0);
    ag.addColorStop(0, 'rgba(79,208,176,.75)'); ag.addColorStop(0.5, 'rgba(150,120,255,.75)'); ag.addColorStop(1, 'rgba(255,154,213,.75)');
    ctx.fillStyle = ag; ctx.fillRect(-40, -7, 88, 13);
  }
  if (sp.pattern === 'glow') { ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillRect(-40, -2, 88, 4); }
  ctx.restore();
  if (sp.pattern === 'whiskers') {
    ctx.strokeStyle = sp.belly; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    [[46, 4, 66, 14], [46, -2, 68, -8]].forEach(p => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(58, p[1] + 6, p[2], p[3]); ctx.stroke(); });
  }
  if (sp.pattern === 'crown') {
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.moveTo(16, -16); ctx.lineTo(20, -28); ctx.lineTo(26, -18); ctx.lineTo(31, -30); ctx.lineTo(36, -17); ctx.closePath(); ctx.fill();
  }
  if (sp.pattern === 'jaw') { ctx.strokeStyle = 'rgba(20,50,40,.7)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(30, 7); ctx.lineTo(47, 2); ctx.stroke(); }
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(24, 0, 13, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(34, -5, 4.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#12222e'; ctx.beginPath(); ctx.arc(35.4, -5, 2.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(44, 3, 4, 0.4, 2.2); ctx.stroke();
  ctx.restore();
  if (f.interest > 0.3 && f.state === 'swim' && G.mode === 'wait') {
    text('?', f.x, f.y - sp.size * 0.42 - 12, 24, '#ffe9a8', 'center', '700');
  }
  if (f.state === 'biting') {
    const bounce = Math.abs(Math.sin(G.t * 10)) * 8;
    ctx.save(); ctx.translate(f.x + 26, f.y - 58 - bounce);
    ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 3; ctx.stroke();
    text('!', 0, 1, 30, '#fff', 'center', '800'); ctx.restore();
  }
}
function drawDockAndAngler() {
  // grassy bank + dock planks
  ctx.fillStyle = '#3d7a52';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, WATER_Y - 26);
  ctx.quadraticCurveTo(150, WATER_Y - 40, 330, WATER_Y + 6); ctx.lineTo(330, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e5d4b';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, WATER_Y + 60); ctx.quadraticCurveTo(180, WATER_Y + 44, 330, WATER_Y + 96); ctx.lineTo(330, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 22; i++) {
    const x = (i * 67) % 320, y = WATER_Y - 18 + (i * 31) % 40;
    ctx.strokeStyle = i % 2 ? '#57a06b' : '#7cc48a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.quadraticCurveTo(x + 3, y, x + 7, y - 9); ctx.stroke();
  }
  ctx.fillStyle = '#8a623e';
  for (let i = 0; i < 7; i++) ctx.fillRect(96 + i * 34, WATER_Y - 14, 31, 10);
  ctx.fillStyle = '#6e4c2e'; ctx.fillRect(112, WATER_Y - 4, 12, 54); ctx.fillRect(292, WATER_Y - 4, 12, 54);
  // carved signpost naming the lake, reeds at the water's edge
  ctx.fillStyle = '#5e4028'; ctx.fillRect(38, WATER_Y - 96, 9, 84);
  ctx.fillStyle = '#8a623e'; rr2(4, WATER_Y - 128, 182, 40, 7); ctx.fill();
  ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 3; ctx.stroke();
  text('LURE & LEDGER', 95, WATER_Y - 108, 19, '#fff3c4', 'center', '800');
  for (let i = 0; i < 9; i++) {
    const x = 316 + i * 7, h = 52 + (i * 23) % 46;
    ctx.strokeStyle = i % 2 ? '#3f8a5c' : '#57a06b'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 34); ctx.quadraticCurveTo(x + 4, WATER_Y - h * 0.4, x + 9, WATER_Y - h); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,70,60,.55)';
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(60 + (i * 83) % 250, 470 + (i * 57) % 190, 34, 14, 0.3, 0, TAU); ctx.fill(); }
  // tackle box + bucket of the day's catch
  ctx.fillStyle = '#b8452e'; rr2(96, WATER_Y - 46, 52, 32, 5); ctx.fill();
  ctx.fillStyle = '#8f3220'; ctx.fillRect(96, WATER_Y - 46, 52, 9);
  ctx.strokeStyle = '#5e2013'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(122, WATER_Y - 46, 15, Math.PI, TAU); ctx.stroke();
  ctx.fillStyle = '#7d94a6'; ctx.beginPath(); ctx.moveTo(268, WATER_Y - 44); ctx.lineTo(306, WATER_Y - 44); ctx.lineTo(300, WATER_Y - 14); ctx.lineTo(274, WATER_Y - 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#bfe6f2'; ctx.beginPath(); ctx.ellipse(287, WATER_Y - 44, 19, 5, 0, 0, TAU); ctx.fill();
  if (G.dayCatches > 0) text('×' + G.dayCatches, 287, WATER_Y - 28, 17, '#10303e', 'center', '800');
  // angler: boots, coat, hat, arms to the rod
  const ax = ANGLER.x, ay = ANGLER.y, bob = Math.sin(G.t * 1.8) * 1.6;
  ctx.strokeStyle = '#33424f'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax - 4, ay - 52); ctx.lineTo(ax - 12, ay - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 8, ay - 52); ctx.lineTo(ax + 20, ay - 4); ctx.stroke();
  ctx.fillStyle = '#22303c'; ctx.fillRect(ax - 24, ay - 8, 24, 8); ctx.fillRect(ax + 12, ay - 8, 26, 8);
  ctx.fillStyle = '#c65d3a';
  ctx.beginPath(); ctx.moveTo(ax - 20, ay - 52); ctx.quadraticCurveTo(ax - 24, ay - 104 + bob, ax - 2, ay - 112 + bob);
  ctx.quadraticCurveTo(ax + 24, ay - 106 + bob, ax + 22, ay - 52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8a33d'; ctx.fillRect(ax - 20, ay - 66, 42, 8);
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(ax + 3, ay - 126 + bob, 17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5a3d26'; ctx.beginPath(); ctx.arc(ax - 3, ay - 130 + bob, 15, Math.PI * 0.7, Math.PI * 1.75); ctx.fill();
  ctx.fillStyle = '#e8c85a';
  ctx.beginPath(); ctx.ellipse(ax + 3, ay - 140 + bob, 30, 7, -0.06, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ax + 1, ay - 148 + bob, 17, 11, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = '#12222e'; ctx.beginPath(); ctx.arc(ax + 13, ay - 126 + bob, 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a86a4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ax + 12, ay - 118 + bob, 5, 0.2, 1.6); ctx.stroke();
  // rod, bent by charge / fight
  const tip = rodTip(), hand = { x: ax + 30, y: ay - 86 + bob };
  const bend = G.mode === 'reel' ? G.tension * 34 : G.mode === 'charge' ? -G.power * 20 : 6;
  ctx.strokeStyle = '#6e4c2e'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(ax + 8, ay - 66);
  ctx.quadraticCurveTo((hand.x + tip.x) / 2, (hand.y + tip.y) / 2 - bend * 0.3, tip.x, tip.y - bend * 0.4);
  ctx.stroke();
  ctx.strokeStyle = '#a87c4e'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(hand.x, hand.y);
  ctx.quadraticCurveTo((hand.x + tip.x) / 2 + 14, (hand.y + tip.y) / 2 - bend * 0.3, tip.x, tip.y - bend * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#c9a24e'; ctx.beginPath(); ctx.arc(hand.x - 4, hand.y + 12, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a6a2a'; ctx.beginPath(); ctx.arc(hand.x - 4, hand.y + 12, 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#c65d3a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax + 14, ay - 100 + bob); ctx.lineTo(hand.x, hand.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 8, ay - 92 + bob); ctx.lineTo(hand.x - 8, hand.y + 14); ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(hand.x, hand.y, 6.5, 0, TAU); ctx.fill();
  return { x: tip.x, y: tip.y - bend * 0.4 };
}
function drawLineAndLure(tip) {
  const b = G.bobber;
  if (G.mode === 'aim' || G.mode === 'charge') {
    // dotted trajectory preview
    const speed = 330 + (G.mode === 'charge' ? G.power : 0.55) * (620 + G.gear.rod * 55);
    let x = tip.x, y = tip.y, vx = Math.cos(G.aim) * speed, vy = Math.sin(G.aim) * speed;
    ctx.fillStyle = '#fff3c4'; ctx.strokeStyle = 'rgba(90,55,20,.8)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 52; i++) {
      vy += 760 * 0.038; x += vx * 0.038; y += vy * 0.038;
      if (y > WATER_Y) break;
      if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 4.4, 0, TAU); ctx.fill(); ctx.stroke(); }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo(tip.x + 40, tip.y + 40, tip.x + 44, tip.y + 66); ctx.stroke();
    drawLure(tip.x + 44, tip.y + 72);
    return;
  }
  if (!b && !G.hooked) return;
  let end;
  if (G.hooked) end = { x: G.hooked.x + G.hooked.dir * G.hooked.sp.size * 0.55, y: G.hooked.y - 4 };
  else if (G.mode === 'fly') end = { x: b.x, y: b.y };
  else end = { x: b.x, y: b.lureY };
  const sag = G.mode === 'reel' ? clamp(60 - G.tension * 70, 2, 60) : 46;
  ctx.strokeStyle = G.mode === 'reel' && G.tension > 0.88 ? 'rgba(255,120,90,.95)' : 'rgba(255,255,255,.88)';
  ctx.lineWidth = G.mode === 'reel' ? 2.4 : 1.7;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y);
  ctx.stroke();
  if (b && G.mode !== 'fly' && !G.hooked) {
    // bobber on the surface, lure below
    const by = WATER_Y + Math.sin(G.t * 2.6 + b.x * 0.045) * 3 + (G.mode === 'bite' ? 7 : 0);
    ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(b.x, by, 9, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#fff8ea'; ctx.beginPath(); ctx.arc(b.x, by, 9, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(b.x, by + 8); ctx.lineTo(end.x, end.y); ctx.stroke();
    drawLure(end.x, end.y);
  } else if (G.mode === 'fly') drawLure(end.x, end.y);
}
function drawLure(x, y) {
  const jig = G.jiggle * Math.sin(G.t * 26) * 4;
  ctx.save(); ctx.translate(x, y + jig);
  ctx.shadowColor = BAITS[G.bait].color; ctx.shadowBlur = 12;
  ctx.fillStyle = BAITS[G.bait].color;
  ctx.beginPath(); ctx.ellipse(0, 0, 6, 10, 0.5, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#dfe9ee'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(2, 12, 6, -0.4, 2.4); ctx.stroke();
  ctx.restore();
}

/* ---------- HUD & panels ---------- */
function button(x, y, w, h, label, action, opts) {
  opts = opts || {};
  G.buttons.push({ x, y, w, h, action, disabled: opts.disabled });
  rr2(x, y, w, h, 10);
  ctx.fillStyle = opts.disabled ? 'rgba(90,100,105,.75)' : opts.primary ? '#e8a33d' : 'rgba(244,232,200,.16)';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#fff3c4' : 'rgba(255,217,122,.6)'; ctx.lineWidth = 2; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 19, opts.disabled ? '#c9c9c9' : opts.primary ? '#3a2410' : '#f4e8c8', 'center', '700');
}
function drawHUD() {
  panel(14, 12, 560, 58);
  text('◉ ' + G.coins + ' coins', 32, 41, 25, '#ffd97a');
  text('🐟 ' + G.catches + ' caught', 196, 41, 23, '#f4e8c8');
  text('★ ' + G.score, 362, 41, 23, '#f4e8c8');
  text('Lv ' + G.level, 472, 41, 23, '#9fe08a');
  panel(742, 12, 524, 58);
  const clock = ['Dawn', 'Morning', 'Midday', 'Afternoon', 'Golden hour', 'Dusk'][clamp(Math.floor(G.dayT * 6), 0, 5)];
  text('Day ' + G.day + ' · ' + clock + ' · ' + G.weather.name, 762, 32, 21, '#f4e8c8');
  text('Casts left ' + '●'.repeat(Math.max(0, G.castsLeft)) + '○'.repeat(Math.max(0, 12 - G.castsLeft)), 762, 56, 16, '#ffd97a');
  if (G.quest) {
    panel(14, 80, 430, 40, 'rgba(16,42,56,.72)');
    text('Quest: ' + G.quest.text + '  (' + Math.min(G.quest.progress, G.quest.goal) + '/' + G.quest.goal + ')  +' + G.quest.reward + '◉', 28, 101, 17, '#cfe3d8');
  }
  panel(928, 80, 338, 40, 'rgba(16,42,56,.72)');
  text('Bait: ' + BAITS[G.bait].name + '  [Q]', 1097, 101, 18, BAITS[G.bait].color, 'center', '700');
  if (G.msgT > 0 && G.msg) {
    ctx.save(); ctx.globalAlpha = clamp(G.msgT, 0, 1);
    const w = Math.min(900, 60 + G.msg.length * 11.5);
    panel(W / 2 - w / 2, 128, w, 44, 'rgba(58,36,16,.88)');
    text(G.msg, W / 2, 151, 22, '#ffe9a8', 'center', '700');
    ctx.restore();
  }
  const hints = {
    aim: '← → aim · hold SPACE / press-and-hold to charge · Q bait · B shop & ledger · H help',
    charge: 'Release to cast! Power sweeps back and forth — timing is everything.',
    fly: 'Away it goes…',
    wait: '↑ ↓ lure depth · tap / Space to jiggle · watch for the !',
    bite: 'STRIKE! Tap or press Space NOW!',
    reel: 'HOLD to reel · release to ease tension · ← → lean the rod · red = snap, slack = escape',
    caught: 'Click or press Space to keep fishing',
    dayend: 'The light is gone — tally the day',
    title: '',
  };
  if (hints[G.mode]) {
    ctx.fillStyle = 'rgba(10,30,42,.78)'; ctx.fillRect(0, H - 38, W, 38);
    text(hints[G.mode], W / 2, H - 19, 19, '#eaf6ee', 'center', '600');
  }
  if (G.mode === 'charge' || G.mode === 'aim') drawPowerMeter();
  if (G.mode === 'reel' && G.hooked) drawTensionMeter();
}
function drawPowerMeter() {
  const x = 470, y = 622, w = 420, h = 26;
  panel(x - 16, y - 34, w + 32, 76, 'rgba(16,42,56,.85)');
  text('CAST POWER', x + w / 2, y - 16, 16, '#ffd97a', 'center', '800');
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#57a06b'); grad.addColorStop(0.62, '#ffd97a'); grad.addColorStop(1, '#e4572e');
  rr2(x, y, w, h, 8); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
  if (G.mode === 'charge') { rr2(x, y, Math.max(10, w * G.power), h, 8); ctx.fillStyle = grad; ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x + w * 0.78, y - 4, 3, h + 8);
  text('sweet spot', x + w * 0.78, y + h + 14, 14, '#cfe3d8', 'center');
}
function drawTensionMeter() {
  const f = G.hooked, x = 360, y = 596, w = 560, h = 30;
  panel(x - 18, y - 58, w + 36, 128, 'rgba(16,42,56,.9)');
  text(f.sp.name + '  ·  ' + G.distance.toFixed(0) + ' m out' + (f.burst > 0.4 ? '  ·  IT SURGES!' : ''), x + w / 2, y - 38, 22, RARITY_COLOR[f.sp.rarity], 'center', '800');
  // zones: slack | green | strain | snap
  const zones = [[0, 0.16, '#5b7d94'], [0.16, 0.72, '#57b06b'], [0.72, 0.94, '#e8a33d'], [0.94, 1.12, '#e4572e']];
  for (const [a, b, c] of zones) { ctx.fillStyle = c; ctx.fillRect(x + w * a / 1.12, y, w * (b - a) / 1.12, h); }
  rr2(x, y, w, h, 8); ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2; ctx.stroke();
  const nx = x + w * clamp(G.tension, 0, 1.12) / 1.12;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(nx - 9, y - 12); ctx.lineTo(nx + 9, y - 12); ctx.lineTo(nx, y + 2); ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2, y, 4, h);
  text('slack', x + w * 0.07, y + h + 15, 15, '#a9c6d8', 'center');
  text('PERFECT PRESSURE', x + w * 0.4, y + h + 15, 15, '#9fe08a', 'center', '800');
  text('SNAP!', x + w * 0.95, y + h + 15, 15, '#ff9a7a', 'center', '800');
  // fish stamina
  ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x, y + h + 28, w, 10);
  ctx.fillStyle = '#6fc3ff'; ctx.fillRect(x, y + h + 28, w * f.stamina, 10);
  text('fish stamina', x + w + 8, y + h + 33, 14, '#a9c6d8');
  if (G.slack > 0.4) text('⚠ TOO MUCH SLACK — reel!', W / 2, y - 84, 24, '#ffb27a', 'center', '800');
  if (G.strain > 0.25) text('⚠ LINE STRAINING — release!', W / 2, y - 84, 24, '#ff8a6a', 'center', '800');
}
function drawTitle() {
  ctx.fillStyle = 'rgba(8,26,38,.42)'; ctx.fillRect(0, 0, W, H);
  panel(330, 96, 620, 430, 'rgba(14,38,52,.93)');
  text('🎣 LURE & LEDGER', W / 2, 158, 54, '#ffd97a', 'center', '800');
  text('a golden-hour fishing game', W / 2, 202, 24, '#cfe3d8', 'center');
  const lines = [
    'Aim with ← →, hold to charge, release to cast.',
    'Set the lure depth with ↑ ↓ and jiggle to tempt a fish.',
    'Strike the instant the ! appears — then fight it in:',
    'hold to reel, ease off when it surges, never let it go slack.',
    'Weigh it, price it, write it in the ledger. Spend coins',
    'on tackle, chase quests, and hunt the Aurora Leviathan.',
  ];
  lines.forEach((l, i) => text(l, W / 2, 252 + i * 34, 21, '#f4e8c8', 'center'));
  button(W / 2 - 150, 466, 300, 54, '▶  Start fishing', () => { audio(); G.mode = 'aim'; say('Day 1 — golden skies. Hold to charge your first cast!'); }, { primary: true, size: 24 });
}
function drawCatchCard() {
  const c = G.lastCatch; if (!c) return;
  const sp = SPECIES.find(s => s.name === c.name);
  ctx.fillStyle = 'rgba(8,26,38,.35)'; ctx.fillRect(0, 0, W, H);
  panel(390, 150, 500, 400, 'rgba(20,44,58,.96)');
  text(c.isNew ? '✦ NEW SPECIES! ✦' : 'CAUGHT!', W / 2, 196, 34, '#ffd97a', 'center', '800');
  const fake = { sp, x: W / 2, y: 282, dir: 1, phase: G.t * 6, interest: 0, state: 'swim' };
  drawFish(fake, 1.9);
  text(c.name, W / 2, 356, 38, RARITY_COLOR[c.rarity], 'center', '800');
  text(c.rarity + '  ·  ' + c.kg.toFixed(1) + ' kg', W / 2, 396, 24, '#f4e8c8', 'center');
  text('+' + c.coins + ' coins    +' + c.points + ' points', W / 2, 436, 25, '#ffd97a', 'center', '700');
  text('Catch #' + G.catches + ' written in the ledger · best ' + G.bestKg.toFixed(1) + ' kg', W / 2, 472, 18, '#cfe3d8', 'center');
  button(W / 2 - 140, 492, 280, 46, G.castsLeft > 0 ? 'Keep fishing →' : 'Tally the day →', afterCatch, { primary: true, size: 21 });
}
function drawDayEnd() {
  ctx.fillStyle = 'rgba(8,20,34,.55)'; ctx.fillRect(0, 0, W, H);
  panel(360, 130, 560, 440, 'rgba(14,38,52,.96)');
  text('🌙 Day ' + G.day + ' — the ledger closes', W / 2, 186, 36, '#ffd97a', 'center', '800');
  text('Fish caught today: ' + G.dayCatches, W / 2, 248, 26, '#f4e8c8', 'center');
  text('Coins earned today: ' + G.dayCoins, W / 2, 292, 26, '#ffd97a', 'center');
  text('Total catches: ' + G.catches + '   ·   Score: ' + G.score, W / 2, 336, 24, '#cfe3d8', 'center');
  text('Species in journal: ' + Object.keys(G.journal).length + ' / ' + SPECIES.length, W / 2, 378, 24, '#cfe3d8', 'center');
  text('Quests completed: ' + G.questDone, W / 2, 420, 24, '#cfe3d8', 'center');
  button(W / 2 - 150, 472, 300, 52, '☀ Start day ' + (G.day + 1), () => { G.day++; resetDay(); }, { primary: true, size: 23 });
}

function upgradeCost(u) { return Math.round(u.base * Math.pow(1.85, G.gear[u.id])); }
function drawShopLedger() {
  ctx.fillStyle = 'rgba(8,26,38,.62)'; ctx.fillRect(0, 0, W, H);
  panel(70, 56, 1140, 608, 'rgba(18,42,54,.97)');
  text('🛒 Tackle Shop', 110, 102, 36, '#ffd97a', 'left', '800');
  text('◉ ' + G.coins + ' coins', 560, 102, 26, '#ffd97a', 'right', '700');
  UPGRADES.forEach((u, i) => {
    const y = 138 + i * 104, lvl = G.gear[u.id], cost = upgradeCost(u), maxed = lvl >= 5;
    panel(100, y, 460, 90, 'rgba(244,232,200,.07)');
    text(u.name, 122, y + 28, 24, '#f4e8c8', 'left', '800');
    text(u.note, 122, y + 58, 17, '#a9c6d8');
    text('●'.repeat(lvl) + '○'.repeat(5 - lvl), 420, y + 28, 19, '#9fe08a', 'right');
    button(428, y + 42, 112, 38, maxed ? 'MAX' : 'Buy ' + cost + '◉', () => {
      if (!maxed && G.coins >= cost) { G.coins -= cost; G.gear[u.id]++; sfx.buy(); say(u.name + ' upgraded to level ' + G.gear[u.id] + '!'); }
      else if (!maxed) { tone(220, 0.2, 'square', 0.06); say('Not enough coins yet — catch more fish!'); }
    }, { disabled: maxed || G.coins < cost, size: 17 });
  });
  text('Bait [Q to swap]: ' + BAITS.map((b, i) => (i === G.bait ? '▶' : '') + b.name).join('   '), 100, 574, 18, '#cfe3d8');
  text(BAITS[G.bait].note, 100, 602, 16, '#a9c6d8');
  // ledger: what the day was worth
  ctx.strokeStyle = 'rgba(255,217,122,.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(600, 84); ctx.lineTo(600, 620); ctx.stroke();
  text('📖 The Ledger', 640, 102, 36, '#ffd97a', 'left', '800');
  text(G.catches + ' catches · ' + G.log.reduce((a, e) => a + e.coins, 0) + '◉ lifetime', 1170, 102, 20, '#cfe3d8', 'right');
  if (G.log.length === 0) text('No catches yet — the page is blank and hopeful.', 640, 160, 20, '#a9c6d8');
  G.log.slice(0, 7).forEach((e, i) => {
    const y = 148 + i * 42;
    text(e.name, 640, y, 21, RARITY_COLOR[e.rarity], 'left', '700');
    text(e.kg.toFixed(1) + ' kg', 920, y, 20, '#f4e8c8', 'right');
    text('+' + e.coins + '◉', 1010, y, 20, '#ffd97a', 'right', '700');
    text('day ' + e.day, 1170, y, 17, '#a9c6d8', 'right');
  });
  text('Species journal', 640, 462, 24, '#ffd97a', 'left', '800');
  SPECIES.forEach((sp, i) => {
    const x = 640 + (i % 2) * 280, y = 496 + Math.floor(i / 2) * 30;
    const j = G.journal[sp.name];
    text(j ? '✓ ' + sp.name + ' ×' + j.count : '? ' + sp.rarity + ' …', x, y, 17, j ? RARITY_COLOR[sp.rarity] : 'rgba(169,198,216,.55)');
  });
  button(W / 2 - 130, 664 - 56, 260, 46, 'Back to the lake [B]', () => { G.overlay = 'none'; }, { primary: true, size: 20 });
}
function drawHelp() {
  ctx.fillStyle = 'rgba(8,26,38,.62)'; ctx.fillRect(0, 0, W, H);
  panel(290, 84, 700, 552, 'rgba(14,38,52,.97)');
  text('How to fish', W / 2, 132, 40, '#ffd97a', 'center', '800');
  const rows = [
    ['← →  or  A D', 'aim the cast / lean the rod in a fight'],
    ['Hold Space / mouse / touch', 'charge power — release to cast'],
    ['↑ ↓  or  W S', 'raise / sink the lure toward a fish'],
    ['Tap Space / click', 'jiggle the lure; strike when the ! pops'],
    ['Hold during the fight', 'reel in — watch the tension needle'],
    ['Q', 'swap bait (worm / glow grub / berry paste)'],
    ['B', 'tackle shop & catch ledger'],
    ['P / Esc', 'pause        M  mute        R  new day'],
  ];
  rows.forEach((r, i) => {
    text(r[0], 340, 190 + i * 46, 21, '#ffd97a', 'left', '700');
    text(r[1], 640, 190 + i * 46, 20, '#f4e8c8');
  });
  text('Green tension lands fish. Red snaps the line. Slack lets it escape.', W / 2, 572, 20, '#9fe08a', 'center', '700');
  button(W / 2 - 110, 596, 220, 44, 'Got it [H]', () => { G.overlay = 'none'; }, { primary: true });
}
function drawPause() {
  ctx.fillStyle = 'rgba(8,26,38,.55)'; ctx.fillRect(0, 0, W, H);
  panel(440, 220, 400, 280, 'rgba(14,38,52,.96)');
  text('⏸ Paused', W / 2, 292, 42, '#ffd97a', 'center', '800');
  text('The fish wait. Patiently. Mostly.', W / 2, 342, 20, '#cfe3d8', 'center');
  button(W / 2 - 120, 392, 240, 50, 'Resume [P]', () => { G.overlay = 'none'; }, { primary: true, size: 22 });
}
function drawParticles() {
  for (const p of G.particles) {
    ctx.save(); ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.restore();
  }
}
function render() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-1, 1) * G.shake * 14, rr(-1, 1) * G.shake * 10);
  drawScene();
  for (const f of G.fish) if (f !== G.hooked) drawFish(f);
  const tip = drawDockAndAngler();
  if (G.hooked) drawFish(G.hooked, 1.12);
  drawLineAndLure(tip);
  drawParticles();
  ctx.restore();
  G.buttons = [];
  if (G.mode !== 'title') drawHUD();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'caught' && G.overlay === 'none') drawCatchCard();
  if (G.mode === 'dayend' && G.overlay === 'none') drawDayEnd();
  if (G.overlay !== 'none') G.buttons = []; // overlay panels own every click
  if (G.overlay === 'shop') drawShopLedger();
  if (G.overlay === 'help') drawHelp();
  if (G.overlay === 'pause') drawPause();
}

/* ---------- input: keyboard, mouse, touch share one path ---------- */
function press() {
  audio();
  if (G.overlay !== 'none') return;
  if (G.mode === 'title') { G.mode = 'aim'; say('Day 1 — golden skies. Hold to charge your first cast!'); return; }
  if (G.mode === 'caught') { afterCatch(); return; }
  if (G.mode === 'aim') startCharge();
  else if (G.mode === 'wait') jiggleLure();
  else if (G.mode === 'bite') {
    const f = G.fish.find(x => x.state === 'biting');
    if (f) hookFish(f);
  } else if (G.mode === 'reel') G.holding = true;
}
function release() {
  if (G.mode === 'charge') releaseCast();
  G.holding = false;
}
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('pointerdown', e => {
  const p = canvasPos(e);
  for (const b of G.buttons) {
    if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { audio(); b.action(); return; }
  }
  if (G.mode === 'aim') G.aim = clamp(Math.atan2(p.y - rodTip().y, Math.max(60, p.x - rodTip().x)), -1.35, -0.18);
  press();
});
canvas.addEventListener('pointermove', e => {
  if (G.mode === 'aim' && e.pointerType === 'mouse') {
    const p = canvasPos(e);
    G.aim = clamp(Math.atan2(p.y - rodTip().y, Math.max(60, p.x - rodTip().x)), -1.35, -0.18);
  }
});
window.addEventListener('pointerup', release);
window.addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space' || e.code === 'Enter') press();
  if (e.code === 'KeyQ' && (G.mode === 'aim' || G.mode === 'wait')) {
    G.bait = (G.bait + 1) % BAITS.length;
    say('Bait: ' + BAITS[G.bait].name + ' — ' + BAITS[G.bait].note + '.');
    tone(740, 0.08, 'triangle', 0.05);
  }
  if (e.code === 'KeyB' && G.mode !== 'reel' && G.mode !== 'title') G.overlay = G.overlay === 'shop' ? 'none' : 'shop';
  if (e.code === 'KeyH') G.overlay = G.overlay === 'help' ? 'none' : 'help';
  if (e.code === 'KeyP' || e.code === 'Escape') G.overlay = G.overlay === 'pause' ? 'none' : (G.overlay === 'none' ? 'pause' : 'none');
  if (e.code === 'KeyM') { G.muted = !G.muted; say(G.muted ? 'Sound off.' : 'Sound on.'); }
  if (e.code === 'KeyR' && G.mode !== 'title') { G.day++; resetDay(); }
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Space' || e.code === 'Enter') release();
});

/* ---------- screenshot staging (?shot=1..4): real game states ---------- */
function stageShot(n) {
  seed = 424242; spawnFish(9); newQuest();
  G.coins = 186; G.score = 1240; G.catches = 7; G.level = 2; G.bestKg = 6.4;
  G.day = 2; G.dayT = 0.82; G.weather = WEATHERS[3]; G.castsLeft = 8; G.dayCatches = 4;
  G.gear = { rod: 1, reel: 1, line: 1, lure: 0 };
  G.log = [
    { name: 'Ember Koi', rarity: 'Epic', kg: 6.4, coins: 148, day: 2 },
    { name: 'Amber Trout', rarity: 'Uncommon', kg: 2.8, coins: 31, day: 2 },
    { name: 'Sunperch', rarity: 'Common', kg: 1.2, coins: 14, day: 2 },
    { name: 'Moss Carp', rarity: 'Uncommon', kg: 4.9, coins: 44, day: 2 },
    { name: 'Reed Minnow', rarity: 'Common', kg: 0.4, coins: 8, day: 1 },
    { name: 'Velvet Catfish', rarity: 'Rare', kg: 7.1, coins: 72, day: 1 },
    { name: 'Sunperch', rarity: 'Common', kg: 0.9, coins: 11, day: 1 },
  ];
  G.journal = { 'Ember Koi': { count: 1, best: 6.4 }, 'Amber Trout': { count: 2, best: 2.8 }, 'Sunperch': { count: 2, best: 1.2 }, 'Moss Carp': { count: 1, best: 4.9 }, 'Reed Minnow': { count: 1, best: 0.4 }, 'Velvet Catfish': { count: 1, best: 7.1 } };
  G.quest = { text: 'Catch a Rare or better fish', goal: 1, kind: 'rare', reward: 60, progress: 0 };
  // hand-place a photogenic shoal
  const place = [[3, 520, 470, 1], [6, 760, 500, -1], [1, 980, 440, 1], [4, 1120, 610, -1], [2, 640, 560, 1], [0, 860, 420, -1], [5, 1060, 540, 1], [1, 460, 600, 1], [7, 1180, 470, -1]];
  G.fish.forEach((f, i) => {
    const p = place[i % place.length];
    f.sp = SPECIES[p[0]]; f.x = p[1]; f.y = p[2]; f.homeY = p[2]; f.dir = p[3]; f.phase = i * 1.3;
  });
  if (n === 1) {           // cover: charging a cast at golden hour
    G.mode = 'charge'; G.power = 0.78; G.aim = -0.66;
    say('Golden hour — the big ones rise. Release at the sweet spot!');
  } else if (n === 2) {    // the fight: fish on the line, tension live
    const f = G.fish[1]; f.sp = SPECIES[6]; f.x = 830; f.y = WATER_Y + 64; f.kg = 6.4; f.stamina = 0.62;
    G.mode = 'aim'; G.bobber = { x: 830, y: WATER_Y, lureY: f.y, targetDepth: 0.4, sunk: true };
    hookFish(f); G.tension = 0.86; G.distance = 46; f.burst = 1; f.x = 830; f.y = WATER_Y + 64;
    splashAt(800, WATER_Y, 18); splashAt(880, WATER_Y, 12);
    say('Ember Koi on the line — ease off, it surges!');
  } else if (n === 3) {    // the catch, counted
    G.mode = 'caught';
    G.lastCatch = { name: 'Ember Koi', rarity: 'Epic', kg: 6.4, coins: 148, points: 392, isNew: true, day: 2 };
    sparkle(ANGLER.x + 130, WATER_Y - 90, '#ffd97a');
  } else if (n === 4) {    // shop + ledger: what the day was worth
    G.mode = 'aim'; G.overlay = 'shop';
  }
}

/* ---------- boot & main loop ---------- */
for (let i = 0; i < 7; i++) G.clouds.push({ x: rr(0, W), y: rr(36, 190), s: rr(0.7, 1.5), a: rr(0.5, 0.92) });
spawnFish(9); newQuest();
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) { document.body.classList.add('shot'); stageShot(clamp(parseInt(shotParam, 10) || 1, 1, 4)); }
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  update(dt); render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
