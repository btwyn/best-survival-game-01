// LAST EMBER rules and state — no drawing, no browser in here. step() advances one fixed
// step and returns event flags; the caller reacts (sound, announcements) without the world
// knowing about screens. All five stages, wolf AI, crafting, quests and scoring live here.
import { FIELD, PLAYER, WOLF, STAGES, RECIPES, SCORE, TALENTS } from './config.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_STAGE = 8;
export const EVENT_OVER = 16;
export const EVENT_ESCAPED = 32;
export const EVENT_CRAFT = 64;

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const rand = (rng, a, b) => a + rng() * (b - a);

function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

export function createWorld(seed) {
  const rng = createRandom(seed >>> 0 || 1);
  const state = {
    stageIdx: 0, stage: STAGES[0], time: 0, runTime: 0, night: false,
    player: null, inv: null, wolves: [], items: [], decor: [], campfires: [],
    traps: [], baits: [], shelters: [], braziers: [], fox: null, dog: null,
    relic: null, quests: [], score: 0, combo: 0, comboT: 0, shardsRun: 0,
    relicsRun: 0, gathered: 0, spotted: 0, stuns: 0, closeCalls: 0,
    stageTimes: [], partScores: [], toasts: [], proximity: [], proxT: 0,
    talentsOwned: [], talentChoices: null, over: false, escaped: false,
    cause: '', results: null, gustT: 6, gust: { t: 0, dx: 1, dy: 0, s: 0 },
    heliT: 0, nightT: 0, stageBest: 0,
  };

  function mods() {
    const o = state.talentsOwned;
    return {
      speed: o.includes('longlegs') ? 1.1 : 1,
      noise: o.includes('softstep') ? 0.5 : 1,
      hunger: o.includes('irongut') ? 0.7 : 1,
      cold: o.includes('thickcoat') ? 0.5 : 1,
      stamina: o.includes('secondwind') ? 125 : 100,
    };
  }

  function toast(text, sub) {
    state.toasts.push({ text, sub: sub || '', t: 0, dur: 2.8 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function addScore(n) { state.score += n; }

  function questProgress(kind, amount) {
    let changed = false;
    for (const q of state.quests) {
      if (q.done || q.kind !== kind) continue;
      q.progress = Math.min(q.target, q.progress + (amount || 1));
      if (q.progress >= q.target) {
        q.done = true; addScore(SCORE.quest);
        toast('QUEST COMPLETE', q.label + '  +' + SCORE.quest);
        changed = true;
      }
    }
    return changed;
  }

  function farFrom(x, y, pts, d) {
    for (const p of pts) if (dist(x, y, p.x, p.y) < d) return false;
    return true;
  }

  function scatter(count, avoid, minD, minEdge) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < 400) {
      guard += 1;
      const x = rand(rng, minEdge, FIELD.width - minEdge);
      const y = rand(rng, minEdge, FIELD.height - minEdge);
      if (farFrom(x, y, avoid, minD) && farFrom(x, y, out, 46)) out.push({ x, y });
    }
    return out;
  }

  function buildStage(idx) {
    const def = STAGES[idx];
    state.stageIdx = idx; state.stage = def; state.time = 0;
    state.night = false; state.nightT = def.nightfall; state.heliT = def.heli ? 150 : 0;
    state.wolves = []; state.items = []; state.decor = []; state.campfires = [];
    state.traps = []; state.baits = []; state.shelters = []; state.gustT = 6;
    state.gust = { t: 0, dx: 1, dy: 0, s: 0 };
    const m = mods();
    const p = {
      x: def.start.x, y: def.start.y, dir: 0, hp: idx === 0 ? PLAYER.maxHp : Math.min(PLAYER.maxHp, (state.player ? state.player.hp : PLAYER.maxHp) + 20),
      stamina: m.stamina, hunger: idx === 0 ? PLAYER.maxHunger : Math.min(PLAYER.maxHunger, (state.player ? state.player.hunger : PLAYER.maxHunger) + 25),
      temp: PLAYER.maxTemp, noise: 0, sneak: false, sprinting: false, rolling: false,
      rollT: 0, rollDx: 0, rollDy: 0, invuln: 0, torchLit: false, torchT: 0,
      inCover: false, inFast: false, nearFire: false, attackT: 0, moving: false,
    };
    if (state.player) { p.torchLit = state.player.torchLit; p.torchT = state.player.torchT; }
    state.player = p;
    if (idx === 0) {
      state.inv = { wood: 2, stone: 1, berry: 2, herb: 1, shard: 0, bandage: 0, torch: 0 };
      state.score = 0; state.runTime = 0; state.shardsRun = 0; state.relicsRun = 0;
      state.gathered = 0; state.spotted = 0; state.stuns = 0; state.closeCalls = 0;
      state.stageTimes = []; state.partScores = []; state.proximity = []; state.relicStages = [];
    }
    state.quests = def.quests.map((q) => ({ ...q, progress: 0, done: false }));
    state.braziers = (def.braziers || []).map((b) => ({ x: b.x, y: b.y, lit: false }));
    state.fox = def.fox ? { x: def.fox.x, y: def.fox.y, rescued: false } : null;
    state.dog = def.dog ? { x: def.dog.x, y: def.dog.y, fed: false, follows: false } : null;

    const avoid = [def.start, def.exit, ...(def.braziers || []), ...(def.fox ? [def.fox] : []), ...(def.dog ? [def.dog] : [])];
    // Decor: trees/rocks are solid; bushes are cover you can hide in.
    const decorCounts = { camp: [10, 8, 6], forest: [46, 18, 8], cave: [6, 4, 16], snow: [12, 6, 10], evac: [8, 8, 6] }[def.decor];
    for (const pt of scatter(decorCounts[0], avoid, 90, 60)) state.decor.push({ kind: 'tree', x: pt.x, y: pt.y, r: 16 + rng() * 10, j: rng() * TAU });
    for (const pt of scatter(decorCounts[1], avoid, 90, 60)) state.decor.push({ kind: 'bush', x: pt.x, y: pt.y, r: 22 + rng() * 8, j: rng() * TAU, cover: true });
    for (const pt of scatter(decorCounts[2], avoid, 90, 60)) state.decor.push({ kind: 'rock', x: pt.x, y: pt.y, r: 14 + rng() * 12, j: rng() * TAU });
    // Resources.
    const kinds = ['wood', 'stone', 'berry', 'herb', 'shard'];
    for (const kind of kinds) {
      for (const pt of scatter(def.items[kind] || 0, avoid, 70, 50)) {
        state.items.push({ kind, x: pt.x, y: pt.y, taken: false, bob: rng() * TAU });
      }
    }
    // One hidden relic per stage, tucked in a corner.
    const corners = [{ x: 90, y: 90 }, { x: FIELD.width - 90, y: 90 }, { x: 90, y: FIELD.height - 90 }, { x: FIELD.width - 90, y: FIELD.height - 90 }];
    const rc = pick(corners, rng);
    state.relic = { x: rc.x + rand(rng, -30, 30), y: rc.y + rand(rng, -30, 30), found: false };
    state.items.push({ kind: 'relic', x: state.relic.x, y: state.relic.y, taken: false, bob: 0 });
    // Wolves spawn away from the player.
    for (const w of def.wolves) {
      let x = 0, y = 0, guard = 0;
      do { x = rand(rng, 80, FIELD.width - 80); y = rand(rng, 80, FIELD.height - 80); guard += 1; }
      while (dist(x, y, p.x, p.y) < 320 && guard < 60);
      state.wolves.push({
        kind: w.kind, x, y, state: 'PATROL', stateT: 0, stateMax: 1,
        wx: x, wy: y, lx: x, ly: y, attackT: 0, lostT: 0, flankSide: rng() > 0.5 ? 1 : -1,
        pounceX: 0, pounceY: 0, heardX: x, heardY: y, speedMul: 1,
      });
    }
    toast('STAGE ' + def.id + ' — ' + def.name, def.sub);
    if (def.tip) toast('TIP', def.tip);
  }

  function reset() {
    state.talentChoices = null; state.over = false; state.escaped = false; state.cause = '';
    state.results = null; state.toasts = [];
    buildStage(0);
  }

  // ---- wolf AI ------------------------------------------------------------
  function setWolfState(w, s) {
    w.state = s;
    w.stateMax = WOLF.stateTimes[s] || 1;
    w.stateT = w.stateMax;
  }

  function moveToward(w, tx, ty, speed, dt) {
    const d = dist(w.x, w.y, tx, ty);
    if (d < 4) return true;
    const sp = speed * dt;
    w.x += ((tx - w.x) / d) * Math.min(sp, d);
    w.y += ((ty - w.y) / d) * Math.min(sp, d);
    return d <= sp + 4;
  }

  function canSee(w, p) {
    const d = dist(w.x, w.y, p.x, p.y);
    const sight = state.night ? WOLF.sightNight : WOLF.sight;
    if (d > sight) return false;
    if (p.sneak && p.inCover && d > 46) return false;
    if (p.torchLit && d < 60) return true;
    return true;
  }

  function hurtPlayer(dmg, kx, ky) {
    const p = state.player;
    if (p.invuln > 0 || p.rolling) return false;
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = PLAYER.invuln;
    p.x = clamp(p.x + kx, 24, FIELD.width - 24);
    p.y = clamp(p.y + ky, 24, FIELD.height - 24);
    state.combo = 0;
    toast('HIT!', '−' + dmg + ' HP');
    return true;
  }

  function updateWolf(w, dt, events) {
    const p = state.player;
    const d = dist(w.x, w.y, p.x, p.y);
    const chasing = state.wolves.some((o) => o !== w && (o.state === 'CHASE' || o.state === 'POUNCE'));
    const baseSpeed = w.kind === 'alpha' ? WOLF.alphaChase : w.kind === 'bear' ? WOLF.bearChase : WOLF.chase;
    const speed = (w.state === 'CHASE' || w.state === 'POUNCE' ? baseSpeed : WOLF.patrol) * (state.night ? 1.15 : 1);
    const dmg = w.kind === 'bear' ? WOLF.bearDamage : w.kind === 'alpha' ? WOLF.alphaDamage : WOLF.damage;
    if (w.attackT > 0) w.attackT -= dt;

    switch (w.state) {
      case 'PATROL': {
        if (moveToward(w, w.wx, w.wy, WOLF.patrol, dt)) {
          w.wx = rand(rng, 80, FIELD.width - 80); w.wy = rand(rng, 80, FIELD.height - 80);
        }
        if (canSee(w, p)) {
          if (!chasing && state.wolves.filter((o) => o.state === 'CHASE').length === 0 && rng() < 0.4) setWolfState(w, 'FLANK');
          else setWolfState(w, 'CHASE');
          state.spotted += 1; w.lostT = 0;
          toast('THE PACK SMELLS YOU', 'Run or hide — wolves hunt by sight and sound');
          return EVENT_HIT;
        }
        if (p.noise > 24 && d < WOLF.hear) { w.heardX = p.x; w.heardY = p.y; setWolfState(w, 'HEARD'); }
        break;
      }
      case 'HEARD': {
        w.stateT -= dt;
        if (moveToward(w, w.heardX, w.heardY, WOLF.patrol * 1.5, dt) || w.stateT <= 0) setWolfState(w, 'SEARCH');
        if (canSee(w, p)) { setWolfState(w, 'CHASE'); state.spotted += 1; }
        break;
      }
      case 'CHASE': {
        w.lx = p.x; w.ly = p.y;
        if (!canSee(w, p)) {
          w.lostT += dt;
          if (w.lostT > 2.5) { setWolfState(w, 'SEARCH'); break; }
        } else w.lostT = 0;
        if (p.torchLit && d < 120) { setWolfState(w, 'STUNNED'); state.stuns += 1; questProgress('stun', 1); toast('TORCH FLASH!', 'The wolf flinches back'); break; }
        if (d < WOLF.pounceRange) { setWolfState(w, 'POUNCE'); w.pounceX = p.x; w.pounceY = p.y; break; }
        moveToward(w, p.x, p.y, speed, dt);
        if (d < (w.kind === 'bear' ? 40 : 30) && w.attackT <= 0) {
          w.attackT = WOLF.attackCooldown;
          const a = Math.atan2(p.y - w.y, p.x - w.x);
          if (hurtPlayer(dmg, Math.cos(a) * 26, Math.sin(a) * 26)) return EVENT_HIT;
        }
        break;
      }
      case 'POUNCE': {
        w.stateT -= dt;
        if (w.stateT <= 0) {
          // Lunge at the telegraphed spot.
          const hitD = dist(p.x, p.y, w.pounceX, w.pounceY);
          const wasClose = d < 90;
          w.x = w.pounceX; w.y = w.pounceY;
          if (hitD < 44) {
            const a = Math.atan2(p.y - w.y, p.x - w.x);
            if (hurtPlayer(dmg, Math.cos(a) * 30, Math.sin(a) * 30)) return EVENT_HIT;
          } else if (wasClose) {
            state.closeCalls += 1; addScore(SCORE.closeCall);
            toast('CLOSE CALL +' + SCORE.closeCall, 'It missed by a whisker');
          }
          setWolfState(w, canSee(w, p) ? 'CHASE' : 'SEARCH');
        }
        break;
      }
      case 'SEARCH': {
        w.stateT -= dt;
        if (w.stateT <= 0) { setWolfState(w, 'PATROL'); break; }
        if (moveToward(w, w.lx, w.ly, WOLF.patrol * 1.3, dt)) {
          w.lx = clamp(w.lx + rand(rng, -90, 90), 60, FIELD.width - 60);
          w.ly = clamp(w.ly + rand(rng, -90, 90), 60, FIELD.height - 60);
        }
        if (canSee(w, p)) { setWolfState(w, 'CHASE'); state.spotted += 1; }
        break;
      }
      case 'FLANK': {
        w.stateT -= dt;
        const a = Math.atan2(p.y - w.y, p.x - w.x) + (w.flankSide * Math.PI) / 2.4;
        const tx = clamp(p.x + Math.cos(a) * 130, 60, FIELD.width - 60);
        const ty = clamp(p.y + Math.sin(a) * 130, 60, FIELD.height - 60);
        moveToward(w, tx, ty, speed * 0.9, dt);
        if (w.stateT <= 0) setWolfState(w, 'CHASE');
        if (d < 60) setWolfState(w, 'POUNCE');
        break;
      }
      case 'DISTRACTED': {
        w.stateT -= dt;
        const bait = state.baits[0];
        if (bait) moveToward(w, bait.x, bait.y, WOLF.patrol * 1.6, dt);
        if (w.stateT <= 0) { w.lx = p.x; w.ly = p.y; setWolfState(w, 'SEARCH'); }
        break;
      }
      case 'STUNNED': {
        w.stateT -= dt;
        if (w.stateT <= 0) setWolfState(w, 'PATROL');
        break;
      }
      default: break;
    }
    // Snare traps.
    for (const t of state.traps) {
      if (t.armed && dist(w.x, w.y, t.x, t.y) < 28) {
        t.armed = false; setWolfState(w, 'STUNNED'); state.stuns += 1;
        questProgress('stun', 1); toast('SNARE SPRUNG!', 'A wolf is tangled');
        return EVENT_PICKUP;
      }
    }
    return events;
  }

  // ---- player actions -----------------------------------------------------
  function nearestItem(maxD) {
    const p = state.player;
    let best = null, bestD = maxD;
    for (const it of state.items) {
      if (it.taken) continue;
      const d = dist(p.x, p.y, it.x, it.y);
      if (d < bestD) { bestD = d; best = it; }
    }
    return best;
  }

  function gather() {
    const it = nearestItem(40);
    if (!it) return 0;
    it.taken = true;
    const p = state.player;
    if (it.kind === 'relic') {
      state.relicsRun += 1; addScore(SCORE.relic);
      state.relic.found = true;
      questProgress('find:relic', 1);
      toast('RELIC FOUND +' + SCORE.relic, 'An ember-carved keepsake — ' + state.relicsRun + '/5');
    } else if (it.kind === 'shard') {
      state.inv.shard += 1; state.shardsRun += 1; addScore(SCORE.shard);
      questProgress('gather:shard', 1);
    } else {
      state.inv[it.kind] += 1; state.gathered += 1; addScore(SCORE.gather);
      questProgress('gather:' + it.kind, 1);
    }
    state.combo += 1; state.comboT = 3;
    if (state.combo >= 3) addScore(state.combo * 2);
    p.noise = Math.max(p.noise, 30);
    return EVENT_PICKUP;
  }

  function interact() {
    const p = state.player;
    for (const b of state.braziers) {
      if (!b.lit && dist(p.x, p.y, b.x, b.y) < 46) {
        if (state.inv.wood < 1) { toast('NEED WOOD', 'A brazier needs 1 wood to light'); return 0; }
        state.inv.wood -= 1; b.lit = true;
        state.campfires.push({ x: b.x, y: b.y, fuel: 999 });
        questProgress('interact:brazier', 1);
        toast('BRAZIER LIT', 'Warm light pushes the dark back');
        return EVENT_PICKUP;
      }
    }
    if (state.fox && !state.fox.rescued && dist(p.x, p.y, state.fox.x, state.fox.y) < 46) {
      state.fox.rescued = true; addScore(120);
      questProgress('interact:fox', 1);
      toast('FOX FREED +120', 'It darts away — and drops an ember shard');
      state.inv.shard += 1; state.shardsRun += 1;
      return EVENT_PICKUP;
    }
    if (state.dog && !state.dog.fed && dist(p.x, p.y, state.dog.x, state.dog.y) < 46) {
      if (state.inv.berry < 1) { toast('THE DOG IS HUNGRY', 'It needs 1 berry'); return 0; }
      state.inv.berry -= 1; state.dog.fed = true; state.dog.follows = true; addScore(80);
      toast('STRAY DOG FED +80', 'It follows you now — wolves keep their distance');
      return EVENT_PICKUP;
    }
    return gather();
  }

  function craft(id) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe) return 0;
    for (const k of Object.keys(recipe.cost)) {
      if ((state.inv[k] || 0) < recipe.cost[k]) { toast('NOT ENOUGH ' + k.toUpperCase(), recipe.name + ' needs ' + recipe.cost[k] + ' ' + k); return 0; }
    }
    for (const k of Object.keys(recipe.cost)) state.inv[k] -= recipe.cost[k];
    const p = state.player;
    if (id === 'campfire') state.campfires.push({ x: p.x, y: p.y - 20, fuel: 90 });
    else if (id === 'torch') { state.inv.torch += 1; }
    else if (id === 'bandage') { state.inv.bandage += 1; }
    else if (id === 'trap') { state.traps.push({ x: p.x, y: p.y, armed: true }); }
    else if (id === 'shelter') { state.shelters.push({ x: p.x, y: p.y }); }
    questProgress('craft:' + id, 1);
    toast('CRAFTED: ' + recipe.name.toUpperCase(), recipe.desc);
    return EVENT_CRAFT;
  }

  function useItem(n) {
    const p = state.player;
    if (n === 1 && state.inv.berry > 0) {
      state.inv.berry -= 1; p.hunger = Math.min(PLAYER.maxHunger, p.hunger + 35);
      toast('ATE BERRIES', 'Hunger +35'); return EVENT_PICKUP;
    }
    if (n === 2 && state.inv.bandage > 0) {
      state.inv.bandage -= 1; p.hp = Math.min(PLAYER.maxHp, p.hp + 35);
      toast('BANDAGED', 'HP +35'); return EVENT_PICKUP;
    }
    if (n === 3) {
      if (state.inv.torch <= 0 && !p.torchLit) { toast('NO TORCH', 'Craft one first (Q)'); return 0; }
      p.torchLit = !p.torchLit;
      if (p.torchLit) { p.torchT = 45; toast('TORCH LIT', 'Wolves fear the flame'); }
      return EVENT_PICKUP;
    }
    if (n === 4) return throwBait();
    return 0;
  }

  function throwBait() {
    const p = state.player;
    if (state.inv.berry < 1) { toast('NO BAIT', 'Throwing bait costs 1 berry'); return 0; }
    state.inv.berry -= 1;
    const a = p.dir;
    state.baits.push({ x: clamp(p.x + Math.cos(a) * 90, 30, FIELD.width - 30), y: clamp(p.y + Math.sin(a) * 90, 30, FIELD.height - 30), t: 5 });
    for (const w of state.wolves) {
      if (dist(w.x, w.y, p.x, p.y) < 280 && (w.state === 'CHASE' || w.state === 'PATROL' || w.state === 'SEARCH')) setWolfState(w, 'DISTRACTED');
    }
    toast('BAIT THROWN', 'The pack turns toward the smell');
    return EVENT_PICKUP;
  }

  // ---- stage end / results -------------------------------------------------
  function finishStage() {
    const def = state.stage;
    const t = state.time;
    state.stageTimes.push(t);
    if (state.relic.found && !state.relicStages.includes(def.id)) state.relicStages.push(def.id);
    const timeBonus = Math.max(0, Math.round((def.nightfall - t) * SCORE.timeBonusPerSec));
    addScore(SCORE.stage + timeBonus);
    const done = state.quests.filter((q) => q.done).length;
    state.partScores.push({
      survival: Math.round((state.player.hp / PLAYER.maxHp) * 100),
      stealth: Math.round(clamp(1 - state.spotted / 8, 0, 1) * 100),
      gathering: Math.round(clamp(state.gathered / 30, 0, 1) * 100),
      quests: Math.round((done / 3) * 100),
      speed: Math.round(clamp(1.2 - t / def.nightfall, 0, 1) * 100),
    });
    toast('STAGE CLEAR +' + (SCORE.stage + timeBonus), def.name + ' in ' + fmtTime(t));
    if (state.stageIdx >= STAGES.length - 1) { finishRun(true, 'escaped'); return EVENT_ESCAPED; }
    buildStage(state.stageIdx + 1);
    return EVENT_STAGE;
  }

  function finishRun(escaped, cause) {
    state.over = true; state.escaped = escaped; state.cause = cause;
    const parts = state.partScores.length ? state.partScores : [{ survival: 0, stealth: 0, gathering: 0, quests: 0, speed: 0 }];
    const avg = (k) => Math.round(parts.reduce((s, p) => s + p[k], 0) / parts.length);
    const pct = Math.round(avg('survival') * 0.25 + avg('stealth') * 0.2 + avg('gathering') * 0.2 + avg('quests') * 0.2 + avg('speed') * 0.15);
    const grade = pct >= 90 ? 'S' : pct >= 75 ? 'A' : pct >= 60 ? 'B' : 'C';
    const closest = state.proximity.reduce((m, e) => Math.min(m, e.d), 9999);
    state.results = {
      escaped, cause, grade, pct,
      totalTime: state.runTime, score: state.score,
      parts: { survival: avg('survival'), stealth: avg('stealth'), gathering: avg('gathering'), quests: avg('quests'), speed: avg('speed') },
      shards: state.shardsRun, relics: state.relicsRun, spotted: state.spotted,
      stuns: state.stuns, closeCalls: state.closeCalls, closest: closest === 9999 ? 0 : closest,
      stageTimes: state.stageTimes.slice(),
    };
    // Pick 1 of 3 talents for next run.
    const pool = TALENTS.filter((t) => !state.talentsOwned.includes(t.id));
    const choices = [];
    const copy = pool.slice();
    while (choices.length < 3 && copy.length) choices.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
    state.talentChoices = choices;
  }

  function pickTalent(id) {
    if (!state.talentChoices || !state.talentChoices.some((t) => t.id === id)) return false;
    if (!state.talentsOwned.includes(id)) state.talentsOwned.push(id);
    state.talentChoices = null;
    return true;
  }

  function fmtTime(s) {
    const m = Math.floor(s / 60), ss = Math.floor(s % 60);
    return m + ':' + String(ss).padStart(2, '0');
  }

  // ---- main step -----------------------------------------------------------
  function step(dt, inp) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;
    const m = mods();
    state.time += dt; state.runTime += dt;
    if (!state.night && state.time >= state.stage.nightfall) {
      state.night = true;
      toast('NIGHTFALL', state.stage.heli ? 'The pack hunts under the rotor wash' : 'The pack hunts in the dark');
    }
    if (!state.night) state.nightT = Math.max(0, state.stage.nightfall - state.time);
    if (state.stage.heli) {
      state.heliT -= dt;
      if (state.heliT <= 0) { finishRun(false, 'heli'); return EVENT_OVER; }
    }
    // Wind gusts on Whitepeak.
    if (state.stage.wind) {
      state.gustT -= dt;
      if (state.gustT <= 0) {
        state.gustT = rand(rng, 6, 9);
        const a = rand(rng, 0, TAU);
        state.gust = { t: 2.2, dx: Math.cos(a), dy: Math.sin(a), s: rand(rng, 55, 95) };
        toast('BLIZZARD GUST!', 'Hold your ground');
      }
      if (state.gust.t > 0) {
        state.gust.t -= dt;
        p.x = clamp(p.x + state.gust.dx * state.gust.s * dt, 24, FIELD.width - 24);
        p.y = clamp(p.y + state.gust.dy * state.gust.s * dt, 24, FIELD.height - 24);
      }
    }
    // Movement.
    const mx = inp.mx || 0, my = inp.my || 0;
    const moving = mx !== 0 || my !== 0;
    p.moving = moving;
    if (moving) p.dir = Math.atan2(my, mx);
    p.sneak = !!inp.sneak && !p.rolling;
    p.sprinting = !!inp.sprint && !p.sneak && p.stamina > 1 && !p.rolling;
    let speed = p.sneak ? PLAYER.sneak : p.sprinting ? PLAYER.sprint : PLAYER.walk;
    speed *= m.speed;
    if (p.inFast) speed *= 1.15;
    if (p.rolling) {
      p.rollT -= dt;
      p.x = clamp(p.x + p.rollDx * PLAYER.roll * dt, 24, FIELD.width - 24);
      p.y = clamp(p.y + p.rollDy * PLAYER.roll * dt, 24, FIELD.height - 24);
      if (p.rollT <= 0) p.rolling = false;
    } else if (moving) {
      const len = Math.hypot(mx, my) || 1;
      p.x = clamp(p.x + (mx / len) * speed * dt, 24, FIELD.width - 24);
      p.y = clamp(p.y + (my / len) * speed * dt, 24, FIELD.height - 24);
    }
    if (inp.roll && !p.rolling && p.stamina >= PLAYER.rollCost) {
      p.stamina -= PLAYER.rollCost;
      p.rolling = true; p.rollT = PLAYER.rollTime;
      p.rollDx = moving ? mx / (Math.hypot(mx, my) || 1) : Math.cos(p.dir);
      p.rollDy = moving ? my / (Math.hypot(mx, my) || 1) : Math.sin(p.dir);
      p.invuln = Math.max(p.invuln, PLAYER.rollTime + 0.1);
    }
    // Solid decor collision (trees/rocks push the player out).
    for (const d of state.decor) {
      if (d.cover) continue;
      const dd = dist(p.x, p.y, d.x, d.y);
      const min = d.r * 0.8 + PLAYER.r;
      if (dd < min && dd > 0.01) {
        p.x += ((p.x - d.x) / dd) * (min - dd);
        p.y += ((p.y - d.y) / dd) * (min - dd);
      }
    }
    // Zones: cover + fast crossings.
    p.inCover = false; p.inFast = false;
    for (const d of state.decor) if (d.cover && dist(p.x, p.y, d.x, d.y) < d.r + 6) p.inCover = true;
    for (const c of state.stage.crossings) {
      if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) {
        if (c.kind === 'sneak') p.inCover = true; else p.inFast = true;
      }
    }
    // Noise: sprint loud, sneak silent, gathering louder.
    const targetNoise = p.rolling ? 20 : p.sneak ? PLAYER.noiseSneak : p.sprinting ? PLAYER.noiseSprint : moving ? PLAYER.noiseWalk : 0;
    p.noise += (targetNoise * m.noise - p.noise) * Math.min(1, dt * 6);
    // Stamina / hunger / temperature.
    if (p.sprinting && moving) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(m.stamina, p.stamina + PLAYER.staminaRegen * dt);
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * m.hunger * dt);
    if (p.hunger <= 0) p.hp = Math.max(0, p.hp - 2 * dt);
    // Warmth: fires and shelters restore temperature; cold drains it.
    p.nearFire = false;
    for (const f of state.campfires) if (dist(p.x, p.y, f.x, f.y) < 110) p.nearFire = true;
    for (const s of state.shelters) if (dist(p.x, p.y, s.x, s.y) < 90) p.nearFire = true;
    if (state.stage.cold) {
      if (p.nearFire) p.temp = Math.min(PLAYER.maxTemp, p.temp + 7 * dt);
      else p.temp = Math.max(0, p.temp - 2.4 * m.cold * dt);
      if (p.temp <= 0) p.hp = Math.max(0, p.hp - 3 * dt);
    } else if (p.nearFire) {
      p.temp = Math.min(PLAYER.maxTemp, p.temp + 4 * dt);
      p.hp = Math.min(PLAYER.maxHp, p.hp + 1.5 * dt);
    }
    if (p.invuln > 0) p.invuln -= dt;
    if (p.torchLit) {
      p.torchT -= dt;
      if (p.torchT <= 0) { p.torchLit = false; state.inv.torch = Math.max(0, state.inv.torch - 1); toast('TORCH BURNED OUT', 'Craft another (Q)'); }
    }
    // Campfire fuel burns down.
    for (let i = state.campfires.length - 1; i >= 0; i -= 1) {
      if (state.campfires[i].fuel < 900) {
        state.campfires[i].fuel -= dt;
        if (state.campfires[i].fuel <= 0) state.campfires.splice(i, 1);
      }
    }
    for (let i = state.baits.length - 1; i >= 0; i -= 1) {
      state.baits[i].t -= dt;
      if (state.baits[i].t <= 0) state.baits.splice(i, 1);
    }
    // Dog follows the player.
    if (state.dog && state.dog.follows) {
      const d = dist(state.dog.x, state.dog.y, p.x, p.y);
      if (d > 70) { state.dog.x += ((p.x - state.dog.x) / d) * 150 * dt; state.dog.y += ((p.y - state.dog.y) / d) * 150 * dt; }
    }
    // Wolves.
    for (const w of state.wolves) events |= updateWolf(w, dt, events);
    // Proximity log (every 0.5 s).
    state.proxT -= dt;
    if (state.proxT <= 0) {
      state.proxT = 0.5;
      let nearest = 9999;
      for (const w of state.wolves) nearest = Math.min(nearest, dist(p.x, p.y, w.x, w.y));
      state.proximity.push({ t: state.runTime, d: nearest });
    }
    // Toasts age.
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].t += dt;
      if (state.toasts[i].t > state.toasts[i].dur) state.toasts.splice(i, 1);
    }
    if (state.comboT > 0) { state.comboT -= dt; if (state.comboT <= 0) state.combo = 0; }
    // Exit gate.
    const ex = state.stage.exit;
    if (p.x > ex.x - 34 && p.x < ex.x + 34 && p.y > ex.y - 34 && p.y < ex.y + 34) {
      return events | finishStage();
    }
    // Death.
    if (p.hp <= 0) {
      finishRun(false, 'caught');
      return events | EVENT_OVER;
    }
    return events;
  }

  function nearestWolf() {
    const p = state.player;
    let best = null, bestD = 1e9;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    return { wolf: best, dist: bestD };
  }

  reset();
  return {
    state, reset, step, gather, interact, craft, useItem, throwBait,
    pickTalent, nearestWolf, fmtTime,
    /** Jump straight to a stage (used by the screenshot scenes). */
    jumpToStage(idx) { buildStage(idx); },
    /** The wolf the intent panel tracks: the closest one, or the one in the most dangerous state. */
    intentWolf() {
      let best = null;
      const rank = { POUNCE: 0, CHASE: 1, FLANK: 2, HEARD: 3, SEARCH: 4, DISTRACTED: 5, STUNNED: 6, PATROL: 7 };
      for (const w of state.wolves) {
        if (!best || rank[w.state] < rank[best.state]) best = w;
      }
      return best;
    },
  };
}
