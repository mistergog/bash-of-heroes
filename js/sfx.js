// Lightweight zero-dependency Web Audio API SFX synthesizer
const MUTE_STORAGE_KEY = "boheroes_muted";

let ctx = null;
let muted = false;

try {
  muted = localStorage.getItem(MUTE_STORAGE_KEY) === "1";
} catch {}

function getCtx() {
  if (muted) return null;
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try { ctx = new AC(); } catch { return null; }
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try { localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0"); } catch {}
  return muted;
}

export function toggleMuted() {
  return setMuted(!muted);
}

function tone(freq, dur, { type = "triangle", gain = 0.12, endFreq = null, delay = 0 } = {}) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, { gain = 0.08, cutoff = 1200, delay = 0 } = {}) {
  const c = getCtx();
  if (!c || !c.createBuffer) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const g = c.createGain();
  const t0 = c.currentTime + delay;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(c.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export function playSelect() {
  tone(440, 0.045, { type: "triangle", gain: 0.09, endFreq: 520 });
}

export function playMove() {
  tone(240, 0.06, { type: "triangle", gain: 0.13, endFreq: 165 });
  noiseBurst(0.035, { gain: 0.05, cutoff: 900 });
}

export function playDismiss() {
  tone(310, 0.08, { type: "sine", gain: 0.1, endFreq: 140 });
}

export function playWall() {
  tone(160, 0.11, { type: "triangle", gain: 0.15, endFreq: 115 });
  tone(320, 0.1, { type: "sine", gain: 0.08, delay: 0.04 });
}

export function playWallFuse() {
  tone(175, 0.12, { type: "triangle", gain: 0.16, endFreq: 230 });
  tone(350, 0.14, { type: "sine", gain: 0.11, endFreq: 460, delay: 0.05 });
}

export function playAttackLock() {
  tone(523.25, 0.08, { type: "triangle", gain: 0.1 });
  tone(659.25, 0.08, { type: "triangle", gain: 0.1, delay: 0.05 });
  tone(783.99, 0.13, { type: "triangle", gain: 0.12, delay: 0.1 });
}

export function playLink() {
  tone(659.25, 0.14, { type: "sine", gain: 0.09 });
  tone(987.77, 0.16, { type: "sine", gain: 0.08, delay: 0.03 });
  tone(1318.5, 0.18, { type: "sine", gain: 0.07, delay: 0.06 });
}

export function playFusion() {
  // Beat 1 pull -> Beat 2 flash zing -> Beat 3 power chord
  tone(130, 0.15, { type: "sawtooth", gain: 0.08, endFreq: 260 });
  tone(880, 0.1, { type: "square", gain: 0.07, endFreq: 1320, delay: 0.15 });
  tone(523.25, 0.22, { type: "triangle", gain: 0.12, delay: 0.23 });
  tone(783.99, 0.22, { type: "triangle", gain: 0.1, delay: 0.24 });
  tone(1046.5, 0.24, { type: "sine", gain: 0.1, delay: 0.26 });
}

export function playBonus() {
  tone(783.99, 0.08, { type: "sine", gain: 0.1 });
  tone(1046.5, 0.14, { type: "sine", gain: 0.11, delay: 0.06 });
}

export function playReinforce() {
  tone(293.66, 0.09, { type: "triangle", gain: 0.1 });
  tone(369.99, 0.09, { type: "triangle", gain: 0.1, delay: 0.06 });
  tone(440, 0.14, { type: "triangle", gain: 0.11, delay: 0.12 });
}

export function playVolley(typeId = "R") {
  if (typeId === "B" || typeId === "BE" || typeId === "BC") {
    tone(760, 0.16, { type: "sine", gain: 0.09, endFreq: 420 });
    tone(1140, 0.12, { type: "triangle", gain: 0.06, endFreq: 680, delay: 0.03 });
  } else if (typeId === "G" || typeId === "GE" || typeId === "GC") {
    noiseBurst(0.11, { gain: 0.07, cutoff: 2400 });
    tone(480, 0.12, { type: "triangle", gain: 0.09, endFreq: 260 });
  } else {
    noiseBurst(0.1, { gain: 0.09, cutoff: 1400 });
    tone(210, 0.14, { type: "sawtooth", gain: 0.09, endFreq: 85 });
  }
}

export function playHit() {
  tone(130, 0.1, { type: "triangle", gain: 0.15, endFreq: 52 });
  noiseBurst(0.07, { gain: 0.08, cutoff: 850 });
}

export function playVictory() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    tone(n, i === 3 ? 0.32 : 0.11, { type: "triangle", gain: 0.12, delay: i * 0.085 });
  });
}

export function playDefeat() {
  const notes = [329.63, 293.66, 246.94, 196.0];
  notes.forEach((n, i) => {
    tone(n, i === 3 ? 0.34 : 0.12, { type: "sawtooth", gain: 0.08, delay: i * 0.1 });
  });
}

export function playSpellCast() {
  tone(392.0, 0.14, { type: "triangle", gain: 0.11, endFreq: 783.99 });
  tone(587.33, 0.16, { type: "sine", gain: 0.1, endFreq: 1174.66, delay: 0.05 });
  tone(880.0, 0.24, { type: "sine", gain: 0.09, delay: 0.12 });
  noiseBurst(0.12, { gain: 0.06, cutoff: 2600, delay: 0.06 });
}

export function playMpFull() {
  tone(880.0, 0.1, { type: "sine", gain: 0.09 });
  tone(1318.51, 0.16, { type: "sine", gain: 0.09, delay: 0.06 });
}

export function playShatter() {
  noiseBurst(0.18, { gain: 0.14, cutoff: 1900 });
  tone(190, 0.16, { type: "sawtooth", gain: 0.12, endFreq: 55 });
  tone(420, 0.09, { type: "square", gain: 0.07, endFreq: 120, delay: 0.03 });
}
