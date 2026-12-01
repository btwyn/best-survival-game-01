// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// arena is scaled to fit the window and centred. Hand-drawn storybook style: cream paper
// panels, ink outlines, amber ember glow, teal night — everything canvas-drawn, no images.
import { FIELD, PALETTE, WOLF_STATES, RECIPES, TALENTS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_RESULTS = 'results';

const SERIF = 'Georgia, "Times New Roman", serif';
const UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const STATE_COLOR = {
  PATROL: '#8d8578', HEARD: '#d9a441', CHASE: '#a33327', POUNCE: '#e8862e',
  SEARCH: '#4a7a9e', FLANK: '#7a5aa0', DISTRACTED: '#5c7a4a', STUNNED: '#d9c25a',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = FIELD.width; light.height = FIELD.height;
  const lctx = light.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, font, bold) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + (font || UI);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function paperPanel(x, y, w, h, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.94 : alpha;
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(43,33,24,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    ctx.restore();
  }

  function bar(x, y, w, h, frac, fill, bg) {
    ctx.fillStyle = bg || 'rgba(43,33,24,0.25)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function fmtTime(s) {
    const m = Math.floor(s / 60), ss = Math.floor(s % 60);
    return m + ':' + String(ss).padStart(2, '0');
  }

  function fmtClock(elapsed) {
    const mins = 17 * 60 + Math.floor(elapsed);
    const h = Math.floor(mins / 60) % 24, m = mins % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  // ---- world ---------------------------------------------------------------
  function drawGround(state) {
    const def = state.stage;
    ctx.fillStyle = def.ground;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Painterly blotches.
    for (let i = 0; i < 42; i += 1) {
      const x = hash(i * 3 + def.id * 97) * FIELD.width;
      const y = hash(i * 7 + def.id * 53) * FIELD.height;
      const r = 26 + hash(i * 11) * 70;
      ctx.fillStyle = hash(i) > 0.5 ? def.ground2 : def.ground;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.6, hash(i * 5), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Sky strip at the top edge (the arena's far edge) for depth.
    ctx.fillStyle = def.sky;
    ctx.fillRect(0, 0, FIELD.width, 26);
    ctx.fillStyle = 'rgba(43,33,24,0.35)';
    ctx.fillRect(0, 26, FIELD.width, 2);
    if (def.decor === 'snow') {
      for (let i = 0; i < 30; i += 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(hash(i * 13 + 7) * FIELD.width, 40 + hash(i * 17) * 640, 2 + hash(i * 19) * 4, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawCrossings(state) {
    for (const c of state.stage.crossings) {
      const fast = c.kind === 'fast';
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = fast ? 'rgba(232,134,46,0.22)' : 'rgba(92,122,74,0.28)';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = fast ? PALETTE.emberDeep : PALETTE.moss;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.setLineDash([]);
      ctx.restore();
      text(c.label, c.x + c.w / 2, c.y + c.h / 2 + 4, 11, fast ? '#7a3c10' : '#2e4d22', 'center', UI, true);
    }
  }

  function drawDecor(state) {
    for (const d of state.decor) {
      if (d.kind === 'tree') {
        const pine = state.stage.decor === 'snow' || state.stage.decor === 'forest';
        ctx.fillStyle = '#4a3423';
        ctx.fillRect(d.x - 3, d.y - 4, 6, 16);
        ctx.fillStyle = pine ? PALETTE.pine : '#55663a';
        ctx.beginPath();
        if (pine) {
          ctx.moveTo(d.x, d.y - d.r - 14);
          ctx.lineTo(d.x - d.r * 0.8, d.y + 4);
          ctx.lineTo(d.x + d.r * 0.8, d.y + 4);
          ctx.closePath();
        } else {
          ctx.arc(d.x, d.y - 8, d.r, 0, TAU);
          ctx.arc(d.x - d.r * 0.5, d.y + 2, d.r * 0.6, 0, TAU);
          ctx.arc(d.x + d.r * 0.5, d.y + 2, d.r * 0.6, 0, TAU);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,24,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (d.kind === 'bush') {
        ctx.fillStyle = state.stage.decor === 'cave' ? '#6a5a8a' : PALETTE.moss;
        for (let k = 0; k < 5; k += 1) {
          const a = d.j + (k * TAU) / 5;
          ctx.beginPath();
          ctx.arc(d.x + Math.cos(a) * d.r * 0.45, d.y + Math.sin(a) * d.r * 0.35, d.r * 0.45, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(43,33,24,0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.8, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = PALETTE.stone;
        ctx.beginPath();
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 7) * TAU;
          const rr = d.r * (0.75 + hash(d.j * 100 + k) * 0.4);
          const px = d.x + Math.cos(a) * rr, py = d.y + Math.sin(a) * rr * 0.75;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,24,0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawExit(state) {
    const ex = state.stage.exit;
    const t = state.time;
    if (state.stage.heli) {
      // Helipad.
      ctx.fillStyle = '#3a3a3a';
      ctx.beginPath(); ctx.arc(ex.x, ex.y, 56, 0, TAU); ctx.fill();
      ctx.strokeStyle = PALETTE.emberHot; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ex.x, ex.y, 48, 0, TAU); ctx.stroke();
      text('H', ex.x, ex.y + 16, 40, PALETTE.emberHot, 'center', SERIF, true);
      // Helicopter silhouette hovering, rotor spinning.
      const hy = ex.y - 26 + Math.sin(t * 2) * 4;
      ctx.fillStyle = '#22201c';
      ctx.beginPath(); ctx.ellipse(ex.x, hy, 34, 12, 0, 0, TAU); ctx.fill();
      ctx.fillRect(ex.x + 26, hy - 3, 26, 5);
      ctx.strokeStyle = '#22201c'; ctx.lineWidth = 3;
      const ra = t * 9;
      ctx.beginPath();
      ctx.moveTo(ex.x - 46 * Math.cos(ra), hy - 8 - 46 * Math.sin(ra) * 0.2);
      ctx.lineTo(ex.x + 46 * Math.cos(ra), hy - 8 + 46 * Math.sin(ra) * 0.2);
      ctx.stroke();
      text('EVAC — HELICOPTER', ex.x, ex.y + 78, 12, PALETTE.paper, 'center', UI, true);
    } else {
      // Stone arch gate with warm glow.
      const glow = 0.5 + Math.sin(t * 2.4) * 0.2;
      const g = ctx.createRadialGradient(ex.x, ex.y, 4, ex.x, ex.y, 70);
      g.addColorStop(0, 'rgba(247,183,51,' + glow + ')');
      g.addColorStop(1, 'rgba(247,183,51,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ex.x, ex.y, 70, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6b5a44';
      ctx.fillRect(ex.x - 34, ex.y - 40, 12, 80);
      ctx.fillRect(ex.x + 22, ex.y - 40, 12, 80);
      ctx.fillRect(ex.x - 40, ex.y - 46, 80, 12);
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 2;
      ctx.strokeRect(ex.x - 40, ex.y - 46, 80, 12);
      text('EXIT', ex.x, ex.y + 62, 13, PALETTE.paper, 'center', UI, true);
    }
  }

  function drawItems(state) {
    const t = state.time;
    for (const it of state.items) {
      if (it.taken) continue;
      const bob = Math.sin(t * 2 + it.bob) * 2;
      const x = it.x, y = it.y + bob;
      if (it.kind === 'wood') {
        ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 9, y + 5); ctx.lineTo(x + 9, y - 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 9, y - 5); ctx.lineTo(x + 9, y + 5); ctx.stroke();
      } else if (it.kind === 'stone') {
        ctx.fillStyle = '#9a938a';
        ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill();
        ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (it.kind === 'berry') {
        ctx.fillStyle = '#b03030';
        for (const [ox, oy] of [[-5, 2], [4, -2], [0, 5]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, 4, 0, TAU); ctx.fill(); }
        ctx.fillStyle = PALETTE.moss;
        ctx.fillRect(x - 1, y - 9, 2, 6);
      } else if (it.kind === 'herb') {
        ctx.strokeStyle = '#4a7a3a'; ctx.lineWidth = 2.5;
        for (const a of [-0.5, 0, 0.5]) {
          ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + Math.sin(a) * 8, y - 8); ctx.stroke();
        }
      } else if (it.kind === 'shard') {
        const g = ctx.createRadialGradient(x, y, 1, x, y, 18);
        g.addColorStop(0, 'rgba(247,183,51,0.8)'); g.addColorStop(1, 'rgba(247,183,51,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.fill();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 10); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = PALETTE.emberDeep; ctx.lineWidth = 1; ctx.stroke();
      } else if (it.kind === 'relic') {
        const g = ctx.createRadialGradient(x, y, 1, x, y, 26);
        g.addColorStop(0, 'rgba(217,164,65,0.85)'); g.addColorStop(1, 'rgba(217,164,65,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, TAU); ctx.fill();
        ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.stroke();
        ctx.fillStyle = PALETTE.ember;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
      }
    }
  }

  function drawStructures(state) {
    const t = state.time;
    for (const b of state.braziers) {
      ctx.fillStyle = '#6b5a44';
      ctx.beginPath(); ctx.moveTo(b.x - 12, b.y + 12); ctx.lineTo(b.x - 7, b.y - 4); ctx.lineTo(b.x + 7, b.y - 4); ctx.lineTo(b.x + 12, b.y + 12); ctx.closePath(); ctx.fill();
      if (b.lit) drawFlame(b.x, b.y - 12, 10, t);
      else text('E — LIGHT', b.x, b.y + 28, 10, PALETTE.paper, 'center', UI, true);
    }
    if (state.fox && !state.fox.rescued) {
      const f = state.fox;
      ctx.fillStyle = '#c96a2e';
      ctx.beginPath(); ctx.ellipse(f.x, f.y, 14, 8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(f.x + 12, f.y - 6, 7, 0, TAU); ctx.fill();
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(f.x, f.y, 18, 0, TAU); ctx.stroke();
      text('TRAPPED FOX — E TO FREE', f.x, f.y - 26, 10, PALETTE.paper, 'center', UI, true);
    }
    if (state.dog) {
      const d = state.dog;
      ctx.fillStyle = '#8a6a4a';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, 13, 8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(d.x + 11, d.y - 6, 7, 0, TAU); ctx.fill();
      if (!d.fed) text('STRAY DOG — FEED 1 BERRY (E)', d.x, d.y - 24, 10, PALETTE.paper, 'center', UI, true);
    }
    for (const s of state.shelters) {
      ctx.fillStyle = '#7a6a52';
      ctx.beginPath(); ctx.moveTo(s.x - 26, s.y + 12); ctx.lineTo(s.x, s.y - 18); ctx.lineTo(s.x + 26, s.y + 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 2; ctx.stroke();
      text('SHELTER', s.x, s.y + 28, 10, PALETTE.paper, 'center', UI, true);
    }
    for (const tr of state.traps) {
      if (!tr.armed) continue;
      ctx.strokeStyle = '#c9b458'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tr.x, tr.y, 12, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tr.x - 12, tr.y); ctx.lineTo(tr.x + 12, tr.y); ctx.stroke();
    }
    for (const b of state.baits) {
      ctx.fillStyle = '#b03030';
      ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.moss; ctx.fillRect(b.x - 1, b.y - 10, 2, 6);
    }
    for (const f of state.campfires) drawCampfire(f.x, f.y, t);
  }

  function drawFlame(x, y, size, t) {
    const flick = Math.sin(t * 9 + x) * 0.25 + Math.sin(t * 13) * 0.15;
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.7, y);
    ctx.quadraticCurveTo(x - size * 0.4, y - size * 1.6 * (1 + flick), x, y - size * (1.6 + flick));
    ctx.quadraticCurveTo(x + size * 0.4, y - size * 1.6 * (1 + flick), x + size * 0.7, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.emberHot;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.35, y);
    ctx.quadraticCurveTo(x, y - size * 0.9, x + size * 0.35, y);
    ctx.closePath(); ctx.fill();
  }

  function drawCampfire(x, y, t) {
    const g = ctx.createRadialGradient(x, y - 8, 4, x, y - 8, 64);
    g.addColorStop(0, 'rgba(247,183,51,0.5)'); g.addColorStop(1, 'rgba(247,183,51,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 8, 64, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8d8578';
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * TAU;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 8, 4, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 10, y + 2); ctx.lineTo(x + 10, y - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 10, y - 6); ctx.lineTo(x + 10, y + 2); ctx.stroke();
    drawFlame(x, y - 4, 12, t);
  }

  function drawWolf(w, state) {
    const t = state.time;
    const big = w.kind === 'bear';
    const r = big ? 26 : w.kind === 'alpha' ? 18 : 15;
    const col = STATE_COLOR[w.state] || '#8d8578';
    // Pounce telegraph.
    if (w.state === 'POUNCE') {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(t * 14) * 0.25;
      ctx.strokeStyle = PALETTE.blood; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(w.pounceX, w.pounceY, 30, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.pounceX, w.pounceY); ctx.stroke();
      ctx.restore();
    }
    // State ring.
    ctx.strokeStyle = col; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, r + 7, 0, TAU); ctx.stroke();
    // Body.
    ctx.fillStyle = big ? '#5a4632' : w.kind === 'alpha' ? '#4a4038' : '#6b6258';
    ctx.beginPath(); ctx.ellipse(w.x, w.y, r + 6, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5; ctx.stroke();
    // Head + ears + snout toward movement/player.
    const a = Math.atan2(state.player.y - w.y, state.player.x - w.x);
    const hx = w.x + Math.cos(a) * (r + 4), hy = w.y + Math.sin(a) * (r + 4);
    ctx.fillStyle = big ? '#5a4632' : w.kind === 'alpha' ? '#4a4038' : '#6b6258';
    ctx.beginPath(); ctx.arc(hx, hy, r * 0.62, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - r * 0.5); ctx.lineTo(hx - 8, hy - r * 0.95); ctx.lineTo(hx + 1, hy - r * 0.55); ctx.closePath();
    ctx.moveTo(hx + 4, hy - r * 0.5); ctx.lineTo(hx + 8, hy - r * 0.95); ctx.lineTo(hx - 1, hy - r * 0.55); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(hx + Math.cos(a) * r * 0.6, hy + Math.sin(a) * r * 0.6, 3, 0, TAU); ctx.fill();
    // Eyes glow when hunting.
    if (w.state === 'CHASE' || w.state === 'POUNCE' || w.state === 'FLANK') {
      ctx.fillStyle = w.kind === 'alpha' ? '#ff5a3c' : '#f7b733';
      ctx.beginPath(); ctx.arc(hx - 3, hy - 3, 1.8, 0, TAU); ctx.arc(hx + 3, hy - 3, 1.8, 0, TAU); ctx.fill();
    }
    if (w.state === 'STUNNED') {
      text('✦', w.x, w.y - r - 14, 16, PALETTE.gold, 'center');
    }
    text(w.kind === 'bear' ? 'BEAR' : w.kind === 'alpha' ? 'ALPHA' : 'WOLF', w.x, w.y + r + 18, 9, PALETTE.paper, 'center', UI, true);
  }

  function drawPlayer(state) {
    const p = state.player;
    const t = state.time;
    if (p.invuln > 0 && Math.floor(t * 12) % 2 === 0 && !p.rolling) return; // blink while invulnerable
    const x = p.x, y = p.y;
    // Soft hero disc so the player reads at a glance, even in the dark.
    const disc = ctx.createRadialGradient(x, y, 2, x, y, 30);
    disc.addColorStop(0, 'rgba(245,234,214,0.55)');
    disc.addColorStop(1, 'rgba(245,234,214,0)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.fill();
    // Torch glow drawn under the figure.
    if (p.torchLit) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, 130);
      g.addColorStop(0, 'rgba(247,183,51,0.4)'); g.addColorStop(1, 'rgba(247,183,51,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 130, 0, TAU); ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    if (p.rolling) ctx.rotate(t * 18);
    // Cloak.
    ctx.fillStyle = '#a06838';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(13, -6, 12, 10);
    ctx.quadraticCurveTo(0, 15, -12, 10);
    ctx.quadraticCurveTo(-13, -6, 0, -16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f5ead6'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.stroke();
    // Hood + face.
    ctx.fillStyle = '#5a3420';
    ctx.beginPath(); ctx.arc(0, -8, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath(); ctx.arc(Math.cos(p.dir) * 2, -8 + Math.sin(p.dir) * 1, 5.5, 0, TAU); ctx.fill();
    // Ember lantern in hand.
    ctx.fillStyle = PALETTE.emberHot;
    ctx.beginPath(); ctx.arc(10, 4, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = PALETTE.emberDeep; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    if (p.sneak) text('SNEAKING', x, y - 28, 10, '#cfe8c0', 'center', UI, true);
  }

  function drawParticles(state) {
    const t = state.time;
    const def = state.stage;
    const n = def.decor === 'snow' ? 90 : 40;
    for (let i = 0; i < n; i += 1) {
      const sx = hash(i * 31 + def.id) * FIELD.width;
      const speed = def.decor === 'snow' ? 90 + hash(i * 7) * 60 : 12 + hash(i * 7) * 20;
      const sway = def.decor === 'snow' ? Math.sin(t * 2 + i) * 18 + (state.gust.t > 0 ? state.gust.dx * 60 : 0) : Math.sin(t + i) * 10;
      const y = def.decor === 'snow'
        ? ((hash(i * 13) * FIELD.height + t * speed) % FIELD.height)
        : ((hash(i * 13) * FIELD.height - t * speed) % FIELD.height + FIELD.height) % FIELD.height;
      const x = (sx + sway + FIELD.width) % FIELD.width;
      if (def.decor === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + hash(i * 3) * 0.4) + ')';
        ctx.beginPath(); ctx.arc(x, y, 1.5 + hash(i * 5) * 2, 0, TAU); ctx.fill();
      } else if (def.decor === 'forest') {
        ctx.fillStyle = 'rgba(220,255,180,' + (0.25 + 0.35 * Math.abs(Math.sin(t * 1.5 + i))) + ')';
        ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(247,183,51,' + (0.3 + 0.4 * Math.abs(Math.sin(t * 2 + i))) + ')';
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill();
      }
    }
  }

  function drawNight(state) {
    const def = state.stage;
    let dark = 0;
    if (state.night) dark = def.decor === 'cave' ? 0.65 : 0.52;
    else if (def.decor === 'cave') dark = 0.4;
    else {
      const remain = state.nightT;
      dark = remain < 25 ? (25 - remain) / 25 * 0.45 : 0;
    }
    if (dark <= 0.01) return;
    lctx.clearRect(0, 0, FIELD.width, FIELD.height);
    lctx.fillStyle = 'rgba(12,30,38,' + dark + ')';
    lctx.fillRect(0, 0, FIELD.width, FIELD.height);
    lctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r, a) {
      const g = lctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(x, y, r, 0, TAU); lctx.fill();
    }
    const p = state.player;
    hole(p.x, p.y, p.torchLit ? 170 : 64, 0.95);
    for (const f of state.campfires) hole(f.x, f.y, 170, 0.95);
    for (const b of state.braziers) if (b.lit) hole(b.x, b.y, 130, 0.9);
    hole(state.stage.exit.x, state.stage.exit.y, 90, 0.8);
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(640, 360, 300, 640, 360, 720);
    g.addColorStop(0, 'rgba(43,33,24,0)');
    g.addColorStop(1, 'rgba(43,33,24,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  // ---- HUD -----------------------------------------------------------------
  function drawTopBar(state, ui) {
    const p = state.player;
    ctx.fillStyle = 'rgba(245,234,214,0.95)';
    ctx.fillRect(0, 0, FIELD.width, 58);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(0, 58, FIELD.width, 2);
    const labels = [
      ['HP', p.hp / 100, '#a33327'],
      ['STAMINA', p.stamina / 100, '#4a7a9e'],
      ['HUNGER', p.hunger / 100, '#d9a441'],
    ];
    labels.forEach(([label, frac, col], i) => {
      const y = 8 + i * 15;
      text(label, 12, y + 9, 10, PALETTE.inkSoft, 'left', UI, true);
      bar(72, y, 150, 10, frac, col);
    });
    // Noise meter.
    text('NOISE', 236, 17, 10, PALETTE.inkSoft, 'left', UI, true);
    bar(282, 8, 90, 10, p.noise / 50, p.noise > 30 ? '#a33327' : '#5c7a4a');
    text(p.sneak ? 'SILENT' : p.noise > 30 ? 'LOUD!' : 'quiet', 282, 32, 10, PALETTE.inkSoft, 'left', UI, true);
    if (state.stage.cold) {
      text('TEMP', 236, 47, 10, PALETTE.inkSoft, 'left', UI, true);
      bar(282, 38, 90, 10, p.temp / 100, p.temp < 30 ? '#4a7a9e' : '#e8862e');
    }
    // Centre: stage + clock + countdown.
    const def = state.stage;
    text('STAGE ' + def.id + ' — ' + def.name, 640, 20, 15, PALETTE.ink, 'center', SERIF, true);
    const clock = fmtClock(state.time);
    const count = state.stage.heli
      ? 'HELICOPTER ' + fmtTime(Math.max(0, state.heliT))
      : state.night ? 'NIGHT — ' + clock : 'NIGHTFALL IN ' + fmtTime(Math.max(0, state.nightT)) + '  ·  ' + clock;
    text(count, 640, 42, 13, state.night || state.stage.heli ? '#a33327' : PALETTE.inkSoft, 'center', UI, true);
    // Right: score / combo / shards / relics.
    text('SCORE ' + state.score, 1268, 20, 15, PALETTE.ink, 'right', UI, true);
    const right2 = (state.combo > 1 ? 'COMBO ×' + state.combo + '   ' : '') + '◆ ' + state.inv.shard + '   ✦ ' + state.relicsRun + '/5';
    text(right2, 1268, 42, 13, PALETTE.inkSoft, 'right', UI, true);
    if (ui && ui.muted) text('MUTED (M)', 1268, 56, 9, PALETTE.inkSoft, 'right', UI);
  }

  function drawLeftPanel(state) {
    const x = 10, y = 66, w = 212, h = 196;
    paperPanel(x, y, w, h, 0.92);
    // Stage dots.
    for (let i = 0; i < 5; i += 1) {
      const cx = x + 18 + i * 22, cy = y + 22;
      ctx.fillStyle = i < state.stageIdx ? PALETTE.ember : i === state.stageIdx ? PALETTE.emberHot : 'rgba(43,33,24,0.25)';
      ctx.beginPath(); ctx.arc(cx, cy, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5; ctx.stroke();
      if (i === state.stageIdx) { ctx.fillStyle = PALETTE.ink; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill(); }
    }
    text('STAGE ' + (state.stageIdx + 1) + ' / 5', x + 128, y + 26, 11, PALETTE.ink, 'left', UI, true);
    text('GOAL: ' + (state.stage.heli ? 'Reach the helipad' : 'Reach the exit gate'), x + 12, y + 52, 12, PALETTE.ink, 'left', UI, true);
    text('SIDE QUESTS', x + 12, y + 76, 11, PALETTE.inkSoft, 'left', UI, true);
    state.quests.forEach((q, i) => {
      const qy = y + 96 + i * 24;
      ctx.fillStyle = q.done ? '#5c7a4a' : 'rgba(43,33,24,0.2)';
      ctx.fillRect(x + 12, qy - 10, 13, 13);
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 12, qy - 10, 13, 13);
      if (q.done) text('✓', x + 14, qy + 2, 12, '#fff', 'left', UI, true);
      text(q.label + (q.done ? '' : '  ' + q.progress + '/' + q.target), x + 32, qy + 2, 12, q.done ? '#5c7a4a' : PALETTE.ink, 'left', UI);
    });
    // Tip, wrapped to the panel width.
    const words = ('Tip: ' + state.stage.tip).split(' ');
    let line = '';
    let ly = y + h - 22;
    ctx.font = '10px ' + UI;
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (line && ctx.measureText(test).width > w - 24) {
        text(line, x + 12, ly, 10, PALETTE.inkSoft, 'left', UI);
        ly += 12;
        line = word;
      } else line = test;
    }
    text(line, x + 12, ly, 10, PALETTE.inkSoft, 'left', UI);
  }

  function drawIntentPanel(state, world) {
    const x = 1052, y = 66, w = 218, h = 252;
    paperPanel(x, y, w, h, 0.92);
    text('WOLF INTENT', x + 12, y + 20, 12, PALETTE.ink, 'left', UI, true);
    const iw = world.intentWolf();
    const cur = iw ? iw.state : 'PATROL';
    WOLF_STATES.forEach((s, i) => {
      const sy = y + 38 + i * 20;
      const active = s === cur;
      if (active) {
        ctx.fillStyle = 'rgba(232,134,46,0.25)';
        ctx.fillRect(x + 6, sy - 13, w - 12, 18);
      }
      ctx.fillStyle = STATE_COLOR[s];
      ctx.beginPath(); ctx.arc(x + 16, sy - 4, 5, 0, TAU); ctx.fill();
      text(s, x + 28, sy, 12, active ? PALETTE.ink : PALETTE.inkSoft, 'left', UI, active);
      if (active) text('◀', x + w - 18, sy, 12, PALETTE.emberDeep, 'left', UI, true);
    });
    // Countdown bar for the current state.
    const cy = y + 38 + 8 * 20 + 6;
    text('STATE TIME', x + 12, cy, 10, PALETTE.inkSoft, 'left', UI, true);
    const frac = iw && iw.stateMax > 0 ? clamp(iw.stateT / iw.stateMax, 0, 1) : 1;
    bar(x + 12, cy + 6, w - 24, 8, iw && iw.stateMax > 0 ? frac : 1, STATE_COLOR[cur]);
    const nw = world.nearestWolf();
    text('NEAREST WOLF: ' + (nw.dist > 900 ? '—' : Math.round(nw.dist / 10) / 10 * 10 + ' m'), x + 12, cy + 34, 12, nw.dist < 80 ? '#a33327' : PALETTE.ink, 'left', UI, true);
  }

  function drawMinimap(state) {
    const x = 1052, y = 326, w = 218, h = 118;
    paperPanel(x, y, w, h, 0.92);
    text('MAP', x + 12, y + 16, 11, PALETTE.ink, 'left', UI, true);
    const mx = x + 8, my = y + 22, mw = w - 16, mh = h - 30;
    const sx = (v) => mx + (v / FIELD.width) * mw;
    const sy = (v) => my + (v / FIELD.height) * mh;
    ctx.fillStyle = state.stage.ground;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1; ctx.strokeRect(mx, my, mw, mh);
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillRect(sx(state.stage.exit.x) - 3, sy(state.stage.exit.y) - 3, 6, 6);
    for (const it of state.items) {
      if (it.taken) continue;
      ctx.fillStyle = it.kind === 'relic' ? PALETTE.gold : it.kind === 'shard' ? PALETTE.emberHot : '#fff';
      ctx.fillRect(sx(it.x) - 1.5, sy(it.y) - 1.5, 3, 3);
    }
    for (const w of state.wolves) {
      ctx.fillStyle = STATE_COLOR[w.state] || '#a33327';
      ctx.beginPath(); ctx.arc(sx(w.x), sy(w.y), 4, 0, TAU); ctx.fill();
    }
    const p = state.player;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 4.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function drawInventory(state) {
    const items = [
      ['WOOD', state.inv.wood, ''], ['STONE', state.inv.stone, ''], ['BERRY', state.inv.berry, '1'],
      ['HERB', state.inv.herb, ''], ['BANDAGE', state.inv.bandage, '2'], ['TORCH', state.inv.torch, '3'],
    ];
    const w = 96 * items.length + 16;
    const x = (FIELD.width - w) / 2, y = FIELD.height - 44;
    paperPanel(x, y, w, 36, 0.92);
    items.forEach(([label, n, key], i) => {
      const ix = x + 10 + i * 96;
      text(label + (key ? ' [' + key + ']' : ''), ix, y + 15, 10, PALETTE.inkSoft, 'left', UI, true);
      text(String(n), ix, y + 31, 14, PALETTE.ink, 'left', UI, true);
    });
    text('E gather · Q craft · F bait · Space roll · C sneak', x + w + 12, y + 23, 11, PALETTE.paper, 'left', UI);
  }

  function drawToasts(state) {
    state.toasts.forEach((t, i) => {
      const a = t.t > t.dur - 0.6 ? (t.dur - t.t) / 0.6 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      const y = 74 + i * 44;
      ctx.font = 'bold 15px ' + SERIF;
      const w = Math.max(ctx.measureText(t.text).width, 200);
      ctx.fillStyle = 'rgba(43,33,24,0.85)';
      ctx.fillRect(640 - w / 2 - 16, y, w + 32, 34);
      ctx.strokeStyle = PALETTE.emberHot; ctx.lineWidth = 1.5;
      ctx.strokeRect(640 - w / 2 - 16, y, w + 32, 34);
      text(t.text, 640, y + 15, 15, PALETTE.emberHot, 'center', SERIF, true);
      if (t.sub) text(t.sub, 640, y + 29, 10, '#f5ead6', 'center', UI);
      ctx.restore();
    });
  }

  function drawWorld(state) {
    drawGround(state);
    drawCrossings(state);
    drawExit(state);
    drawDecor(state);
    drawItems(state);
    drawStructures(state);
    for (const w of state.wolves) drawWolf(w, state);
    drawPlayer(state);
    drawParticles(state);
    drawNight(state);
    drawVignette();
  }

  function drawHud(state, world, ui) {
    drawTopBar(state, ui);
    drawLeftPanel(state);
    drawIntentPanel(state, world);
    drawMinimap(state);
    drawInventory(state);
    drawToasts(state);
  }

  // ---- screens ---------------------------------------------------------------
  function drawTitle(state, ui) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Decorative border + corner embers.
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, FIELD.width - 28, FIELD.height - 28);
    ctx.strokeStyle = 'rgba(43,33,24,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(22, 22, FIELD.width - 44, FIELD.height - 44);
    drawFlame(90, 640, 16, state.time);
    drawFlame(1190, 640, 16, state.time);
    text('LAST EMBER', 640, 118, 84, PALETTE.ink, 'center', SERIF, true);
    text('— SURVIVE THE LONG NIGHT —', 640, 152, 20, PALETTE.emberDeep, 'center', SERIF, true);
    const story = 'The fire died at dusk. The mountain took your friends. Walk out before';
    const story2 = 'the last ember fades — or become part of the snow.';
    text(story, 640, 196, 18, PALETTE.inkSoft, 'center', SERIF);
    text(story2, 640, 222, 18, PALETTE.inkSoft, 'center', SERIF);
    text('5 STAGES  ·  8-STATE WOLF AI  ·  15 SIDE QUESTS  ·  DAY & NIGHT', 640, 262, 17, PALETTE.emberDeep, 'center', UI, true);
    // Stage map with best times.
    const names = ['EMBER CAMP', 'WHISPERWOOD', 'HOLLOW CAVE', 'WHITEPEAK', 'EVAC POINT'];
    const bw = 196, gap = 14, total = bw * 5 + gap * 4;
    let bx = (FIELD.width - total) / 2;
    names.forEach((n, i) => {
      const best = ui && ui.bestTimes ? ui.bestTimes[i] : null;
      paperPanel(bx, 292, bw, 96, 1);
      ctx.fillStyle = PALETTE.ember;
      ctx.fillRect(bx, 292, bw, 6);
      text(String(i + 1), bx + 12, 322, 22, PALETTE.emberDeep, 'left', SERIF, true);
      text(n, bx + 12, 348, 14, PALETTE.ink, 'left', UI, true);
      text('BEST  ' + (best ? fmtTime(best) : '— : —'), bx + 12, 372, 12, PALETTE.inkSoft, 'left', UI);
      bx += bw + gap;
    });
    // Meta: talents, relics, shards.
    const talents = ui && ui.talents ? ui.talents : [];
    const talentNames = talents.map((id) => { const t = TALENTS.find((x) => x.id === id); return t ? t.name : id; });
    text('TALENTS: ' + (talentNames.length ? talentNames.join(' · ') : 'none yet — finish a run to earn one'), 640, 424, 14, PALETTE.ink, 'center', UI);
    text('RELICS  ' + (ui ? ui.relicsOwned : 0) + '/5     EMBER SHARDS  ' + (ui ? ui.totalShards : 0), 640, 450, 14, PALETTE.ink, 'center', UI, true);
    // Controls.
    const controls = [
      'WASD / ARROWS — move      SHIFT — sprint      C — sneak      SPACE — dodge roll',
      'E — gather / interact      Q — craft      F — throw bait      1–4 — use items      P — pause      M — mute',
    ];
    text(controls[0], 640, 500, 14, PALETTE.inkSoft, 'center', UI);
    text(controls[1], 640, 524, 14, PALETTE.inkSoft, 'center', UI);
    text('Gather. Craft. Stay warm. Stay quiet. Reach the helicopter.', 640, 566, 15, PALETTE.ink, 'center', SERIF);
    const blink = Math.floor(state.time * 1.6) % 2 === 0;
    if (blink) text('PRESS SPACE OR CLICK TO BEGIN', 640, 626, 20, PALETTE.emberDeep, 'center', UI, true);
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 620, h = 150 + lines.length * 30;
    const x = (FIELD.width - w) / 2, y = (FIELD.height - h) / 2;
    paperPanel(x, y, w, h, 0.97);
    text(title, 640, y + 64, 44, accent || PALETTE.ink, 'center', SERIF, true);
    lines.forEach((line, i) => text(line, 640, y + 108 + i * 30, 17, PALETTE.inkSoft, 'center', UI));
    if (prompt) text(prompt, 640, y + h - 28, 16, PALETTE.emberDeep, 'center', UI, true);
  }

  function drawResults(state, ui) {
    const r = state.results;
    ctx.fillStyle = 'rgba(22,48,58,0.88)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 860, h = 620, x = (FIELD.width - w) / 2, y = (FIELD.height - h) / 2;
    paperPanel(x, y, w, h, 1);
    text(r.escaped ? 'ESCAPED!' : 'THE NIGHT WINS', 640, y + 66, 52, r.escaped ? '#5c7a4a' : '#a33327', 'center', SERIF, true);
    text(r.escaped ? 'You walked out of the mountain alive.' : r.cause === 'heli' ? 'The helicopter left without you.' : 'The pack caught you in the dark.', 640, y + 96, 15, PALETTE.inkSoft, 'center', UI);
    // Grade badge, top-right of the panel, clear of the centred title.
    if (r.escaped) {
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath(); ctx.arc(1000, y + 64, 44, 0, TAU); ctx.fill();
      ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 2.5; ctx.stroke();
      text(r.grade, 1000, y + 80, 52, '#fff', 'center', SERIF, true);
      text('GRADE', 1000, y + 126, 11, PALETTE.inkSoft, 'center', UI, true);
    }
    text('TOTAL TIME  ' + fmtTime(r.totalTime) + '      SCORE  ' + r.score, 640, y + 122, 17, PALETTE.ink, 'center', UI, true);
    // Per-part scores.
    const parts = [['SURVIVAL', r.parts.survival], ['STEALTH', r.parts.stealth], ['GATHERING', r.parts.gathering], ['QUESTS', r.parts.quests], ['SPEED', r.parts.speed]];
    parts.forEach(([label, v], i) => {
      const py = y + 152 + i * 30;
      text(label, x + 40, py + 10, 13, PALETTE.ink, 'left', UI, true);
      bar(x + 160, py, 480, 14, v / 100, v >= 75 ? '#5c7a4a' : v >= 50 ? '#d9a441' : '#a33327');
      text(v + '%', x + 656, py + 10, 13, PALETTE.ink, 'left', UI, true);
    });
    // Danger-proximity curve.
    const cx = x + 40, cy = y + 330, cw = 640, ch = 130;
    text('DANGER PROXIMITY — distance to the nearest wolf over the run', cx, cy - 8, 12, PALETTE.inkSoft, 'left', UI, true);
    ctx.fillStyle = 'rgba(43,33,24,0.08)';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
    const pts = state.proximity;
    if (pts.length > 1) {
      const maxT = Math.max(pts[pts.length - 1].t, 1);
      const maxD = 320;
      ctx.strokeStyle = '#a33327'; ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const px = cx + (pt.t / maxT) * cw;
        const py = cy + ch - clamp(pt.d / maxD, 0, 1) * ch;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      // Closest point.
      let closest = pts[0];
      for (const pt of pts) if (pt.d < closest.d) closest = pt;
      const px = cx + (closest.t / maxT) * cw;
      const py = cy + ch - clamp(closest.d / maxD, 0, 1) * ch;
      ctx.fillStyle = '#a33327';
      ctx.beginPath(); ctx.arc(px, py, 5, 0, TAU); ctx.fill();
      text('CLOSEST ' + (closest.d / 10).toFixed(1) + ' m', clamp(px + 8, cx, cx + cw - 110), py - 6, 12, '#a33327', 'left', UI, true);
      text('far', cx + 4, cy + 14, 10, PALETTE.inkSoft, 'left', UI);
      text('close', cx + 4, cy + ch - 6, 10, PALETTE.inkSoft, 'left', UI);
    } else {
      text('No wolf ever came close.', cx + 12, cy + ch / 2, 13, PALETTE.inkSoft, 'left', UI);
    }
    // Run stats.
    const stats = '◆ SHARDS ' + r.shards + '      ✦ RELICS ' + r.relics + '/5      SPOTTED ' + r.spotted + '×      WOLVES STUNNED ' + r.stuns + '      CLOSE CALLS ' + r.closeCalls;
    text(stats, 640, y + 500, 14, PALETTE.ink, 'center', UI);
    const times = r.stageTimes.map((t, i) => 'S' + (i + 1) + ' ' + fmtTime(t)).join('    ');
    text('STAGE TIMES   ' + (times || '—'), 640, y + 526, 13, PALETTE.inkSoft, 'center', UI);
    text('PRESS SPACE FOR THE TITLE SCREEN', 640, y + h - 24, 15, PALETTE.emberDeep, 'center', UI, true);
  }

  function drawCraft(state) {
    const w = 640, h = 300, x = (FIELD.width - w) / 2, y = (FIELD.height - h) / 2;
    paperPanel(x, y, w, h, 0.98);
    text('CRAFT — Q to close', 640, y + 44, 26, PALETTE.ink, 'center', SERIF, true);
    RECIPES.forEach((r, i) => {
      const ry = y + 78 + i * 40;
      const afford = Object.keys(r.cost).every((k) => (state.inv[k] || 0) >= r.cost[k]);
      text(r.key + '  ' + r.name, x + 28, ry, 16, afford ? PALETTE.ink : PALETTE.inkSoft, 'left', UI, true);
      const cost = Object.keys(r.cost).map((k) => r.cost[k] + ' ' + k + ' (' + (state.inv[k] || 0) + ')').join(' + ');
      text(cost, x + 220, ry, 14, afford ? '#5c7a4a' : '#a33327', 'left', UI);
      text(r.desc, x + 28, ry + 17, 11, PALETTE.inkSoft, 'left', UI);
    });
  }

  function drawTalents(state) {
    const choices = state.talentChoices || [];
    const w = 760, h = 300, x = (FIELD.width - w) / 2, y = (FIELD.height - h) / 2;
    paperPanel(x, y, w, h, 0.98);
    text('CHOOSE A TALENT — it stays for every future run', 640, y + 46, 24, PALETTE.ink, 'center', SERIF, true);
    choices.forEach((t, i) => {
      const cx = x + 30 + i * 240;
      paperPanel(cx, y + 76, 220, 150, 1);
      text(String(i + 1), cx + 110, y + 116, 22, PALETTE.emberDeep, 'center', SERIF, true);
      text(t.name, cx + 110, y + 148, 17, PALETTE.ink, 'center', UI, true);
      text(t.desc, cx + 110, y + 176, 13, PALETTE.inkSoft, 'center', UI);
      text('Press ' + (i + 1), cx + 110, y + 206, 12, PALETTE.emberDeep, 'center', UI, true);
    });
  }

  /** Paint one frame: the world, then the HUD or a full screen over it. */
  function draw(state, screen, world, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.nightDeep;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, ui);
      return;
    }
    drawWorld(state);
    if (screen === SCREEN_RESULTS) { drawResults(state, ui); return; }
    if (screen === SCREEN_OVER) { drawResults(state, ui); return; }
    if (screen === 'talent') { drawTalents(state); return; }
    drawHud(state, world, ui);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(22,48,58,0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('PAUSED', ['The mountain waits. The wolves do not sleep.', ''], 'Press P to resume');
    }
    if (ui && ui.craftOpen) drawCraft(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
