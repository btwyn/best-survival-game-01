// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps,
// and the renderer paints what is there. Screens: title, play, paused, results, game over,
// and the talent pick after a run.
//
// ?seed=N fixes the layout. ?shot=title|play|night|results (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP, STORE } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_ESCAPED, EVENT_OVER, EVENT_PICKUP, EVENT_QUEST, EVENT_STAGE } from './world.js';
import { ACTION_BAIT, ACTION_CONFIRM, ACTION_CRAFT, ACTION_GATHER, ACTION_MUTE, ACTION_PAUSE, ACTION_ROLL, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const SCREEN_TALENT = 'talent';
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage off: session only */ }
}

const ui = {
  bestTimes: readJSON('lastember.bestTimes', [null, null, null, null, null]),
  talents: readJSON(STORE.talents, []),
  totalShards: readJSON(STORE.shards, 0),
  relicsOwned: readJSON(STORE.relics, 0),
  muted: false,
  craftOpen: false,
};
world.state.talentsOwned = ui.talents.slice();

function persistRun() {
  const s = world.state;
  ui.bestTimes = ui.bestTimes.map((old, i) => {
    const t = s.stageTimes[i];
    return t != null && (old == null || t < old) ? Math.round(t) : old;
  });
  writeJSON('lastember.bestTimes', ui.bestTimes);
  ui.totalShards += s.shardsRun;
  writeJSON(STORE.shards, ui.totalShards);
  ui.relicsOwned = Math.max(ui.relicsOwned, s.relicsRun);
  writeJSON(STORE.relics, ui.relicsOwned);
  world.state.talentsOwned = ui.talents.slice();
}

function runShot(name) {
  const scene = stageShot(name, world);
  const shotUi = { ...ui, ...(scene.ui || {}) };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world, shotUi);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let prevHp = world.state.player.hp;
  let prevSpotted = world.state.spotted;
  let pendingRoll = false; // Space pressed this frame: the next step spends it as a dodge roll.
  // Debug/testing handle: lets a headless driver read the live state and screen.
  window.__lastEmber = { world, get screen() { return screen; } };

  function announce(message) { status.textContent = message; }

  function startGame() {
    world.reset();
    world.state.talentsOwned = ui.talents.slice();
    ui.craftOpen = false;
    accumulator = 0;
    prevHp = world.state.player.hp;
    prevSpotted = world.state.spotted;
    screen = SCREEN_PLAY;
    announce('Playing. Stage 1, Ember Camp. Reach the exit gate.');
  }

  function endRun() {
    persistRun();
    screen = world.state.escaped ? SCREEN_RESULTS : SCREEN_OVER;
    announce(world.state.escaped
      ? 'Escaped! Grade ' + world.state.results.grade + ', score ' + world.state.results.score + '.'
      : 'Caught. Score ' + world.state.results.score + '.');
  }

  function handleActions() {
    const actions = input.takeActions();
    const slot = input.takeUseSlot();
    if (actions & ACTION_MUTE) {
      ui.muted = audio.toggleMute();
      announce(ui.muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_RESULTS) {
      if (actions & ACTION_CONFIRM) {
        if (screen === SCREEN_RESULTS || screen === SCREEN_OVER) {
          if (world.state.talentChoices && world.state.talentChoices.length) {
            screen = SCREEN_TALENT;
            announce('Choose a talent: press 1, 2 or 3.');
            return;
          }
        }
        startGame();
      }
      return;
    }
    if (screen === SCREEN_TALENT) {
      if (slot >= 1 && slot <= 3) {
        const choice = world.state.talentChoices[slot - 1];
        if (choice && world.pickTalent(choice.id)) {
          ui.talents.push(choice.id);
          writeJSON(STORE.talents, ui.talents);
          announce('Talent learned: ' + choice.name + '.');
          startGame();
        }
      } else if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY && !ui.craftOpen) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_ROLL) pendingRoll = true;
    if (ui.craftOpen && (actions & ACTION_PAUSE)) {
      ui.craftOpen = false; // Esc closes the craft menu instead of pausing.
      return;
    }
    if (actions & ACTION_CRAFT) {
      ui.craftOpen = !ui.craftOpen;
      return;
    }
    if (ui.craftOpen) {
      if (slot >= 1 && slot <= 5) {
        const recipe = ['campfire', 'torch', 'bandage', 'trap', 'shelter'][slot - 1];
        if (world.craft(recipe) & EVENT_CRAFT) audio.craft();
      }
      return;
    }
    if (actions & ACTION_GATHER) {
      const ev = world.interact();
      if (ev & EVENT_PICKUP) audio.pickup();
      if (ev & EVENT_QUEST) audio.quest();
    }
    if (actions & ACTION_BAIT) {
      if (world.throwBait() & EVENT_PICKUP) audio.pickup();
    }
    if (slot >= 1 && slot <= 4) {
      if (world.useItem(slot) & EVENT_PICKUP) audio.pickup();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.state.time += STEP; // flame flicker + blinking prompt
      return;
    }
    if (screen !== SCREEN_PLAY || ui.craftOpen) return;
    const move = input.move();
    move.roll = pendingRoll;
    pendingRoll = false;
    const events = world.step(STEP, move);
    if (world.state.player.hp < prevHp) audio.hit();
    if (world.state.spotted > prevSpotted) audio.growl();
    prevHp = world.state.player.hp;
    prevSpotted = world.state.spotted;
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_QUEST) audio.quest();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_STAGE) audio.stage();
    if (events & (EVENT_OVER | EVENT_ESCAPED)) endRun();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, world, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Last Ember. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
