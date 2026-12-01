// LAST EMBER — every tuning number, colour and stage definition in one place.
// The arena is a fixed 1280x720 logical area; the renderer scales it to the window.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

/** Storybook palette: cream paper, ink outlines, amber ember glow, teal night. */
export const PALETTE = {
  paper: '#f5ead6', paperDark: '#e8d9b8', ink: '#2b2118', inkSoft: '#5a4632',
  ember: '#e8862e', emberHot: '#f7b733', emberDeep: '#b4501a',
  night: '#16303a', nightDeep: '#0c1e26', blood: '#a33327', moss: '#5c7a4a',
  pine: '#2e4d33', snow: '#eef3f6', stone: '#8d8578', gold: '#d9a441',
};

export const PLAYER = {
  r: 13, walk: 175, sprint: 265, sneak: 95, roll: 420,
  maxHp: 100, maxStamina: 100, maxHunger: 100, maxTemp: 100,
  staminaDrain: 26, staminaRegen: 15, hungerDrain: 0.55, noiseWalk: 14,
  noiseSprint: 42, noiseSneak: 3, rollCost: 18, rollTime: 0.34, invuln: 1.2,
};

export const WOLF = {
  r: 15, patrol: 62, chase: 178, alphaChase: 205, bearChase: 118,
  sight: 250, sightNight: 190, hear: 210, pounceRange: 78, pounceWindup: 0.8,
  damage: 14, alphaDamage: 18, bearDamage: 30, attackCooldown: 1.1,
  stateTimes: { PATROL: 0, HEARD: 1.6, CHASE: 0, POUNCE: 0.8, SEARCH: 4.5, FLANK: 3.2, DISTRACTED: 3.0, STUNNED: 2.2 },
};

/** The eight wolf states, in the order the intent panel lists them. */
export const WOLF_STATES = ['PATROL', 'HEARD', 'CHASE', 'POUNCE', 'SEARCH', 'FLANK', 'DISTRACTED', 'STUNNED'];

export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 4, stone: 2 }, desc: 'Light + warmth + slow heal' },
  { key: '2', id: 'torch', name: 'Torch', cost: { wood: 2, herb: 1 }, desc: 'Night light radius, scares wolves' },
  { key: '3', id: 'bandage', name: 'Bandage', cost: { herb: 2 }, desc: 'Heal 35 HP (also key 2 in play)' },
  { key: '4', id: 'trap', name: 'Snare Trap', cost: { wood: 2, stone: 1 }, desc: 'Stuns a wolf that steps in' },
  { key: '5', id: 'shelter', name: 'Shelter', cost: { wood: 5, stone: 2 }, desc: 'Blocks cold + wind (Whitepeak)' },
];

export const TALENTS = [
  { id: 'softstep', name: 'Soft Step', desc: 'Noise −50%' },
  { id: 'longlegs', name: 'Long Legs', desc: '+10% move speed' },
  { id: 'irongut', name: 'Iron Gut', desc: 'Hunger drains 30% slower' },
  { id: 'keenears', name: 'Keen Ears', desc: 'Wolf states shown 1 s early' },
  { id: 'thickcoat', name: 'Thick Coat', desc: 'Cold drains 50% slower' },
  { id: 'secondwind', name: 'Second Wind', desc: '+25 max stamina' },
];

// kind: gather:<res> | interact:<what> | craft:<id> | stealth | stun | find:relic
export const STAGES = [
  {
    id: 1, name: 'EMBER CAMP', sub: 'The fire died at dusk. Rebuild it.',
    decor: 'camp', sky: '#e8a35c', ground: '#7a5c3e', ground2: '#6b4f34',
    nightfall: 150, cold: false, wind: false, heli: false,
    start: { x: 120, y: 600 }, exit: { x: 1180, y: 90 },
    wolves: [{ kind: 'wolf' }, { kind: 'wolf' }],
    items: { wood: 10, stone: 6, berry: 4, herb: 3, shard: 4 },
    braziers: [{ x: 420, y: 300 }, { x: 860, y: 480 }],
    crossings: [
      { x: 520, y: 180, w: 220, h: 70, kind: 'fast', label: 'FALLEN LOG — FAST · LOUD' },
      { x: 480, y: 520, w: 240, h: 70, kind: 'sneak', label: 'REED BED — SLOW · HIDDEN' },
    ],
    quests: [
      { id: 'q1', kind: 'gather:wood', target: 6, label: 'Gather 6 wood' },
      { id: 'q2', kind: 'interact:brazier', target: 2, label: 'Light 2 braziers' },
      { id: 'q3', kind: 'find:relic', target: 1, label: 'Find the camp relic' },
    ],
    tip: 'E gathers. Q crafts a campfire. Wolves hear sprinting.',
  },
  {
    id: 2, name: 'WHISPERWOOD FOREST', sub: 'The trees whisper. Something answers.',
    decor: 'forest', sky: '#9db98a', ground: '#4a5d3a', ground2: '#3e4f31',
    nightfall: 135, cold: false, wind: false, heli: false,
    start: { x: 110, y: 110 }, exit: { x: 1170, y: 610 },
    wolves: [{ kind: 'wolf' }, { kind: 'wolf' }, { kind: 'wolf' }, { kind: 'alpha' }],
    items: { wood: 8, stone: 5, berry: 9, herb: 6, shard: 5 },
    fox: { x: 640, y: 330 },
    crossings: [
      { x: 300, y: 330, w: 200, h: 70, kind: 'fast', label: 'DEER TRAIL — FAST · EXPOSED' },
      { x: 760, y: 180, w: 220, h: 70, kind: 'sneak', label: 'FERN THICKET — SLOW · HIDDEN' },
    ],
    quests: [
      { id: 'q1', kind: 'gather:berry', target: 5, label: 'Gather 5 berries' },
      { id: 'q2', kind: 'interact:fox', target: 1, label: 'Rescue the trapped fox' },
      { id: 'q3', kind: 'stealth', target: 1, label: 'Never be spotted' },
    ],
    tip: 'Crouch (C) in the ferns — wolves cannot see you there.',
  },
  {
    id: 3, name: 'HOLLOW CAVE', sub: 'Dark stone. The bear owns the dark.',
    decor: 'cave', sky: '#3a3f4a', ground: '#4b4238', ground2: '#413830',
    nightfall: 100, cold: false, wind: false, heli: false,
    start: { x: 120, y: 620 }, exit: { x: 1180, y: 100 },
    wolves: [{ kind: 'wolf' }, { kind: 'wolf' }, { kind: 'bear' }],
    items: { wood: 6, stone: 10, berry: 3, herb: 4, shard: 5 },
    crossings: [
      { x: 560, y: 200, w: 220, h: 70, kind: 'fast', label: 'OPEN GALLERY — FAST · LIT' },
      { x: 500, y: 500, w: 240, h: 70, kind: 'sneak', label: 'CRACK TUNNEL — SLOW · DARK' },
    ],
    quests: [
      { id: 'q1', kind: 'craft:torch', target: 1, label: 'Craft a torch' },
      { id: 'q2', kind: 'gather:stone', target: 5, label: 'Gather 5 stone' },
      { id: 'q3', kind: 'find:relic', target: 1, label: 'Find the cave relic' },
    ],
    tip: 'Craft a torch (Q) — light is the only safety down here.',
  },
  {
    id: 4, name: 'WHITEPEAK', sub: 'The blizzard eats the unprepared.',
    decor: 'snow', sky: '#c8d6de', ground: '#dfe9ee', ground2: '#cfdde6',
    nightfall: 110, cold: true, wind: true, heli: false,
    start: { x: 120, y: 100 }, exit: { x: 1170, y: 585 },
    wolves: [{ kind: 'wolf' }, { kind: 'wolf' }, { kind: 'wolf' }],
    items: { wood: 9, stone: 5, berry: 4, herb: 5, shard: 6 },
    crossings: [
      { x: 300, y: 420, w: 220, h: 70, kind: 'fast', label: 'ICE LAKE — FAST · SLIPPERY' },
      { x: 780, y: 240, w: 220, h: 70, kind: 'sneak', label: 'RIDGE PATH — SLOW · SHELTERED' },
    ],
    quests: [
      { id: 'q1', kind: 'craft:shelter', target: 1, label: 'Build a shelter' },
      { id: 'q2', kind: 'gather:shard', target: 5, label: 'Gather 5 ember shards' },
      { id: 'q3', kind: 'find:relic', target: 1, label: 'Find the peak relic' },
    ],
    tip: 'Cold drains HP. Warm up at fires and shelters.',
  },
  {
    id: 5, name: 'EVAC POINT', sub: 'The helicopter will not wait.',
    decor: 'evac', sky: '#d9a05b', ground: '#6d5b43', ground2: '#5d4d38',
    nightfall: 150, cold: false, wind: false, heli: true,
    start: { x: 120, y: 620 }, exit: { x: 1140, y: 130 },
    wolves: [{ kind: 'wolf' }, { kind: 'wolf' }, { kind: 'wolf' }, { kind: 'wolf' }],
    items: { wood: 6, stone: 4, berry: 5, herb: 7, shard: 5 },
    dog: { x: 700, y: 420 },
    crossings: [
      { x: 400, y: 200, w: 220, h: 70, kind: 'fast', label: 'OPEN FIELD — FAST · SEEN' },
      { x: 640, y: 520, w: 240, h: 70, kind: 'sneak', label: 'DITCH — SLOW · HIDDEN' },
    ],
    quests: [
      { id: 'q1', kind: 'craft:trap', target: 1, label: 'Craft a snare trap' },
      { id: 'q2', kind: 'stun', target: 2, label: 'Stun 2 wolves' },
      { id: 'q3', kind: 'find:relic', target: 1, label: 'Find the evac relic' },
    ],
    tip: 'The helicopter leaves in 150 s. Run — or hide and sprint late.',
  },
];

export const SCORE = {
  gather: 10, shard: 25, relic: 150, quest: 100, stage: 500,
  closeCall: 150, spottedPenalty: 40, timeBonusPerSec: 4,
};

export const STORE = {
  best: (n) => `lastember.best.${n}`,
  talents: 'lastember.talents', shards: 'lastember.shards', relics: 'lastember.relics',
};
