// The screenshot scenes behind ?shot=title|play|night|results. Each one plays the real rules
// forward from a fresh world with a simple autopilot (chase the nearest gatherable, flee a
// wolf that gets close), then stages the frame — so the picture is what a short game really
// looks like, and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Steer toward the nearest gatherable; run away from any wolf that gets close. */
function autopilot(world) {
  const s = world.state;
  const p = s.player;
  const nw = world.nearestWolf();
  let tx, ty;
  if (nw.dist < 100 && nw.wolf) {
    const a = Math.atan2(p.y - nw.wolf.y, p.x - nw.wolf.x);
    tx = p.x + Math.cos(a) * 220;
    ty = p.y + Math.sin(a) * 220;
  } else {
    let best = null, bd = 1e9;
    for (const it of s.items) {
      if (it.taken) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) {
      tx = best.x; ty = best.y;
      if (bd < 38) world.gather();
    } else {
      tx = s.stage.exit.x; ty = s.stage.exit.y;
    }
  }
  const dx = tx - p.x, dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { mx: dx / len, my: dy / len, sprint: nw.dist > 170, sneak: false, roll: false };
}

function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  const startStage = world.state.stageIdx;
  for (let i = 0; i < steps; i += 1) {
    const ev = world.step(STEP, autopilot(world));
    if (ev & 16 || ev & 32) break; // over or escaped
    if (world.state.stageIdx !== startStage) break; // reached the exit — stop staging here
  }
}

function stockInventory(world, inv, score, combo) {
  Object.assign(world.state.inv, inv);
  world.state.score = score;
  world.state.combo = combo;
  world.state.comboT = 2;
}

function stageTitle(world) {
  world.reset();
  world.state.time = 3; // flame flicker + blinking prompt mid-cycle
  return {
    screen: SCREEN_TITLE,
    ui: { bestTimes: [95, 128, 110, 142, 137], talents: ['softstep', 'longlegs'], totalShards: 87, relicsOwned: 3 },
  };
}

function stagePlay(world) {
  world.reset();
  world.jumpToStage(1); // Whisperwood Forest
  stockInventory(world, { wood: 6, stone: 4, berry: 5, herb: 3, shard: 2, bandage: 1, torch: 1 }, 1250, 3);
  simulate(world, 42);
  // Stage the frame: fresh, unhurt player mid-arena; one wolf mid-chase, the pack spread out.
  const s = world.state;
  const p = s.player;
  p.x = 700; p.y = 430;
  p.hp = 100; p.stamina = 92; p.hunger = 86; p.temp = 100; p.noise = 0; p.sneak = false;
  p.invuln = 0; // a frozen blink would hide the player in a still frame
  s.toasts = [];
  s.time = 62;
  s.nightT = s.stage.nightfall - s.time;
  const place = (w, x, y, st, stT) => {
    if (!w) return;
    w.x = x; w.y = y; w.state = st; w.stateT = stT; w.stateMax = Math.max(stT, 1);
  };
  place(s.wolves[0], 810, 300, 'CHASE', 2.4);
  place(s.wolves[1], 350, 520, 'PATROL', 1);
  place(s.wolves[2], 300, 280, 'SEARCH', 3);
  place(s.wolves[3], 950, 500, 'PATROL', 1);
  s.quests[0].progress = 3;
  return { screen: SCREEN_PLAY, ui: {} };
}

function stageNight(world) {
  world.reset();
  world.jumpToStage(3); // Whitepeak blizzard
  stockInventory(world, { wood: 5, stone: 3, berry: 4, herb: 4, shard: 3, bandage: 2, torch: 1 }, 3420, 2);
  simulate(world, 24);
  const s = world.state;
  const p = s.player;
  s.time = s.stage.nightfall + 8;
  s.night = true;
  s.toasts = [];
  // Player centre-frame by a campfire, torch lit; wolves closing in from three sides.
  p.x = 640; p.y = 400;
  p.hp = 100; p.stamina = 88; p.hunger = 80; p.temp = 72; p.noise = 0;
  p.invuln = 0;
  s.campfires.push({ x: 585, y: 445, fuel: 60 });
  p.torchLit = true; p.torchT = 40;
  const place = (w, x, y, st, stT) => {
    if (!w) return;
    w.x = x; w.y = y; w.state = st; w.stateT = stT; w.stateMax = Math.max(stT, 1);
  };
  place(s.wolves[0], 800, 320, 'POUNCE', 0.55);
  if (s.wolves[0]) { s.wolves[0].pounceX = 665; s.wolves[0].pounceY = 395; }
  place(s.wolves[1], 470, 530, 'CHASE', 1.8);
  place(s.wolves[2], 910, 180, 'PATROL', 1);
  s.quests[1].progress = 3;
  return { screen: SCREEN_PLAY, ui: {} };
}

function stageResults(world) {
  world.reset();
  const s = world.state;
  // A finished run, fabricated from real-shaped data.
  s.proximity = [];
  for (let t = 0; t <= 612; t += 3) {
    const dip = 150 * Math.exp(-(((t - 430) / 45) ** 2));
    const d = clamp(210 - dip + 42 * Math.sin(t / 26) + 18 * Math.sin(t / 9), 38, 320);
    s.proximity.push({ t, d });
  }
  s.results = {
    escaped: true, cause: 'escaped', grade: 'A', pct: 82,
    totalTime: 612, score: 12840,
    parts: { survival: 82, stealth: 74, gathering: 88, quests: 80, speed: 91 },
    shards: 14, relics: 3, spotted: 5, stuns: 4, closeCalls: 3, closest: 42,
    stageTimes: [95, 128, 110, 142, 137],
  };
  s.over = true; s.escaped = true;
  s.talentChoices = [
    { id: 'keenears', name: 'Keen Ears', desc: 'Wolf states shown 1 s early' },
    { id: 'thickcoat', name: 'Thick Coat', desc: 'Cold drains 50% slower' },
    { id: 'secondwind', name: 'Second Wind', desc: '+25 max stamina' },
  ];
  return { screen: SCREEN_RESULTS, ui: {} };
}

/**
 * Set `world` to the named scene (title, play, night or results; anything else is title)
 * and return the screen to draw and any UI overrides for it.
 */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'night') return stageNight(world);
  if (name === 'results') return stageResults(world);
  if (name === 'over') {
    const r = stageResults(world);
    r.screen = SCREEN_OVER;
    r.world = world;
    world.state.results.escaped = false;
    world.state.results.cause = 'caught';
    return r;
  }
  return stageTitle(world);
}
