// Procedural WebAudio: every sound is an oscillator or filtered noise burst, so the game
// makes no network request and no audio file. Never throws when audio is unavailable.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur + 0.02);
    } catch { /* audio is decoration, never fatal */ }
  }

  function noise(dur, vol, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = filterFreq || 800;
      const g = c.createGain();
      g.gain.value = vol || 0.1;
      src.connect(f).connect(g).connect(c.destination);
      src.start();
    } catch { /* ignore */ }
  }

  return {
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    pickup() { tone(660, 0.12, 'sine', 0.1, 990); },
    quest() { tone(523, 0.14, 'triangle', 0.12); setTimeout(() => tone(784, 0.2, 'triangle', 0.12), 110); },
    hit() { noise(0.18, 0.2, 400); tone(120, 0.2, 'sawtooth', 0.12, 60); },
    growl() { tone(90, 0.5, 'sawtooth', 0.07, 55); noise(0.4, 0.05, 300); },
    craft() { tone(440, 0.1, 'square', 0.06); setTimeout(() => tone(587, 0.12, 'square', 0.06), 90); },
    stage() { tone(392, 0.16, 'triangle', 0.12); setTimeout(() => tone(523, 0.16, 'triangle', 0.12), 140); setTimeout(() => tone(659, 0.3, 'triangle', 0.12), 280); },
    crackle() { noise(0.08, 0.04, 2400); },
    wind() { noise(0.7, 0.05, 500); },
  };
}
