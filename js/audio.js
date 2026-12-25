// Zero-asset procedural Web Audio API engine for ambient battle music & UI/combat SFX
const AUDIO_STORAGE_KEY = "boheroes_audio";
const LEGACY_MUTE_KEY = "boheroes_muted";
const GAIN_RAMP_TC = 0.018; // ~50ms smooth ramp (3 * timeConstant) to eliminate clicks/pops
const MAX_CONCURRENT_SFX_VOICES = 24;
const RAPID_SFX_COOLDOWN_MS = 35;
const RAPID_SFX_TYPES = new Set(["select", "move", "dismiss"]);

const DEFAULT_SETTINGS = {
  musicEnabled: true,
  sfxEnabled: true,
  volume: 0.4
};

// D Dorian scale frequencies (Hz): D, E, F, G, A, B, C
const DORIAN_NOTES = [
  146.83, // D3
  164.81, // E3
  174.61, // F3
  196.00, // G3
  220.00, // A3
  246.94, // B3
  261.63, // C4
  293.66, // D4
  329.63, // E4
  349.23, // F4
  392.00, // G4
  440.00  // A4
];

// Gentle tactical motif phrases (indices into DORIAN_NOTES, null = rest)
const MOTIF_PHRASES = [
  [0, null, 4, null, 2, 4, null, null],
  [7, null, 6, 4, null, 2, null, null],
  [4, null, 7, null, 9, 7, 4, null],
  [2, null, 0, null, 4, null, 1, null],
  [7, null, 8, 7, 4, null, 2, null]
];

let settings = loadSettings();
let audioCtx = null;
let masterGain = null;
let musicGain = null;
let sfxGain = null;
let compressor = null;
let cachedNoiseBuffer = null;

// Ambient music node & scheduler state
let musicPlaying = false;
let droneNodes = null;
let musicTimerId = null;
let stopFadeTimerId = null;
let beatStep = 0;
let currentPhraseIdx = 0;
let unlockBound = false;
let visibilityBound = false;
let activeSfxVoices = 0;
const lastSfxAt = new Map();

function clampVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.volume;
  return Math.max(0, Math.min(1, n));
}

function loadSettings() {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.musicEnabled === "boolean") out.musicEnabled = parsed.musicEnabled;
        if (typeof parsed.sfxEnabled === "boolean") out.sfxEnabled = parsed.sfxEnabled;
        if (parsed.volume != null) out.volume = clampVol(parsed.volume);
        return out;
      }
    }
    // Migrate legacy single SFX mute key if boheroes_audio hasn't been saved yet
    if (localStorage.getItem(LEGACY_MUTE_KEY) === "1") {
      out.sfxEnabled = false;
    }
  } catch {}
  return out;
}

function saveSettings() {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({
      musicEnabled: settings.musicEnabled,
      sfxEnabled: settings.sfxEnabled,
      volume: Math.round(settings.volume * 100) / 100
    }));
  } catch {}
}

function ensureGraph() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      musicGain = audioCtx.createGain();
      sfxGain = audioCtx.createGain();

      const now = audioCtx.currentTime;
      masterGain.gain.setValueAtTime(settings.volume, now);
      musicGain.gain.setValueAtTime(0, now); // ramped up smoothly when music starts
      sfxGain.gain.setValueAtTime(settings.sfxEnabled ? 1 : 0, now);

      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);

      if (typeof audioCtx.createDynamicsCompressor === "function") {
        compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, now);
        compressor.ratio.setValueAtTime(4, now);
        masterGain.connect(compressor);
        compressor.connect(audioCtx.destination);
      } else {
        masterGain.connect(audioCtx.destination);
      }
    } catch {
      audioCtx = null;
      return null;
    }
  }

  return audioCtx;
}

function rampGain(gainNodeOrParam, target) {
  if (!audioCtx || !gainNodeOrParam) return;
  const gainParam = gainNodeOrParam.gain || gainNodeOrParam;
  try {
    const now = audioCtx.currentTime;
    if (typeof gainParam.setTargetAtTime === "function") {
      gainParam.setTargetAtTime(target, now, GAIN_RAMP_TC);
    } else if (typeof gainParam.setValueAtTime === "function") {
      gainParam.setValueAtTime(target, now);
    }
  } catch {}
}

function getNoiseBuffer(c) {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === c.sampleRate) return cachedNoiseBuffer;
  if (!c || typeof c.createBuffer !== "function") return null;
  const len = Math.max(1, Math.floor(c.sampleRate * 0.5));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  cachedNoiseBuffer = buf;
  return buf;
}

/**
 * Unlocks/resumes the shared AudioContext inside a user gesture and
 * automatically begins ambient music if musicEnabled is true.
 */
export function unlockAudio() {
  const c = ensureGraph();
  if (!c) return false;
  if (c.state === "suspended" && typeof c.resume === "function") {
    c.resume().then(() => {
      if (settings.musicEnabled && !musicPlaying) startMusic();
    }).catch(() => {});
  } else if (settings.musicEnabled && !musicPlaying) {
    startMusic();
  }
  return true;
}

/**
 * Lazily binds a one-time user gesture listener (pointerdown/keydown) so
 * AudioContext is never created before interaction (zero autoplay warnings).
 */
export function initAudioUnlock() {
  if (unlockBound || typeof document === "undefined") return;
  unlockBound = true;
  const onFirstGesture = (e) => {
    document.removeEventListener("pointerdown", onFirstGesture);
    document.removeEventListener("keydown", onFirstGesture);
    // If the user's very first gesture is clicking the Music button itself,
    // let its click handler decide whether to start or keep music muted.
    if (e?.target?.closest?.("#btn-music-toggle")) {
      ensureGraph();
      if (audioCtx?.state === "suspended") audioCtx.resume().catch(() => {});
      return;
    }
    unlockAudio();
  };
  document.addEventListener("pointerdown", onFirstGesture, { passive: true });
  document.addEventListener("keydown", onFirstGesture, { passive: true });

  if (!visibilityBound) {
    visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!audioCtx) return;
      if (document.hidden) {
        if (audioCtx.state === "running" && typeof audioCtx.suspend === "function") {
          audioCtx.suspend().catch(() => {});
        }
      } else if (musicPlaying || settings.musicEnabled) {
        if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
          audioCtx.resume().catch(() => {});
        }
      }
    });
  }
}

// ============================================================================
// Procedural Ambient Battle Music (Warm D Dorian War-Room Bed)
// ============================================================================

function teardownDroneNodes() {
  if (!droneNodes) return;
  const nodes = droneNodes;
  droneNodes = null;
  try {
    nodes.d2.stop();
    nodes.a2.stop();
    nodes.d3.stop();
    nodes.lfo.stop();
  } catch {}
  try {
    nodes.d2.disconnect();
    nodes.a2.disconnect();
    nodes.a2Gain?.disconnect();
    nodes.d3.disconnect();
    nodes.d3Gain?.disconnect();
    nodes.lfo.disconnect();
    nodes.lfoDepth.disconnect();
    nodes.filter.disconnect();
    nodes.bedGain.disconnect();
  } catch {}
}

function createDroneBed(c) {
  teardownDroneNodes();
  const now = c.currentTime;

  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(240, now);
  filter.Q.setValueAtTime(1.2, now);

  const bedGain = c.createGain();
  bedGain.gain.setValueAtTime(0.14, now);

  // D2 (73.42 Hz) warm sine + A2 (110.00 Hz) filtered triangle + whisper-quiet D3 (146.83 Hz)
  const d2 = c.createOscillator();
  d2.type = "sine";
  d2.frequency.setValueAtTime(73.42, now);

  const a2 = c.createOscillator();
  a2.type = "triangle";
  a2.frequency.setValueAtTime(110.0, now);
  const a2Gain = c.createGain();
  a2Gain.gain.setValueAtTime(0.42, now);

  const d3 = c.createOscillator();
  d3.type = "sine";
  d3.frequency.setValueAtTime(146.83, now);
  const d3Gain = c.createGain();
  d3Gain.gain.setValueAtTime(0.18, now);

  // Very slow breathing LFO (0.075 Hz, ~13s cycle) gently sweeping the drone filter
  const lfo = c.createOscillator();
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(0.075, now);
  const lfoDepth = c.createGain();
  lfoDepth.gain.setValueAtTime(85, now);
  lfo.connect(lfoDepth);
  lfoDepth.connect(filter.frequency);

  d2.connect(filter);
  a2.connect(a2Gain);
  a2Gain.connect(filter);
  d3.connect(d3Gain);
  d3Gain.connect(filter);

  filter.connect(bedGain);
  bedGain.connect(musicGain);

  d2.start(now);
  a2.start(now);
  d3.start(now);
  lfo.start(now);

  droneNodes = { d2, a2, a2Gain, d3, d3Gain, lfo, lfoDepth, filter, bedGain };
}

function schedulePluck(c, freq, time, { peak = 0.085, decay = 1.25 } = {}) {
  try {
    const osc = c.createOscillator();
    const harm = c.createOscillator();
    const filter = c.createBiquadFilter();
    const env = c.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);
    harm.type = "sine";
    harm.frequency.setValueAtTime(freq * 2, time);

    const harmGain = c.createGain();
    harmGain.gain.setValueAtTime(0.22, time);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1450, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + decay);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.022);
    env.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(env);
    env.connect(musicGain);

    osc.onended = () => {
      try {
        osc.disconnect();
        harm.disconnect();
        harmGain.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {}
    };

    osc.start(time);
    harm.start(time);
    osc.stop(time + decay + 0.04);
    harm.stop(time + decay + 0.04);
  } catch {}
}

function scheduleWarDrum(c, time, accent = false) {
  try {
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const env = c.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(accent ? 88 : 76, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.24);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(150, time);

    const peak = accent ? 0.14 : 0.085;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);

    osc.connect(filter);
    filter.connect(env);
    env.connect(musicGain);

    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {}
    };

    osc.start(time);
    osc.stop(time + 0.38);
  } catch {}
}

function tickMusicStep() {
  if (!musicPlaying || !audioCtx || audioCtx.state !== "running") return;
  const now = audioCtx.currentTime + 0.04;
  const phrase = MOTIF_PHRASES[currentPhraseIdx % MOTIF_PHRASES.length];
  const stepInPhrase = beatStep % phrase.length;
  const noteIdx = phrase[stepInPhrase];

  // Sparse D Dorian plucked note (with gentle occasional octave/fifth ghost echo)
  if (noteIdx != null) {
    const freq = DORIAN_NOTES[noteIdx];
    const peak = stepInPhrase === 0 ? 0.085 : 0.065;
    schedulePluck(audioCtx, freq, now, { peak, decay: 1.35 });
    // Soft delayed echo on phrase head for spacious war-room ambiance
    if (stepInPhrase === 0) {
      schedulePluck(audioCtx, freq, now + 0.42, { peak: 0.028, decay: 1.0 });
    }
  }

  // Occasional deeply muffled war-drum pulse on beat 0 and softly on beat 5
  if (stepInPhrase === 0 && (beatStep % 16 === 0 || beatStep % 16 === 8)) {
    scheduleWarDrum(audioCtx, now, beatStep % 16 === 0);
  } else if (stepInPhrase === 5 && beatStep % 16 === 13) {
    scheduleWarDrum(audioCtx, now, false);
  }

  beatStep++;
  if (beatStep % phrase.length === 0) {
    // Rotate smoothly through phrases, occasionally leaving a calm bar of pure drone
    currentPhraseIdx = (currentPhraseIdx + 1) % MOTIF_PHRASES.length;
  }
}

export function startMusic() {
  if (!settings.musicEnabled) return false;
  const c = ensureGraph();
  if (!c) return false;

  if (stopFadeTimerId != null) {
    clearTimeout(stopFadeTimerId);
    stopFadeTimerId = null;
  }

  if (c.state === "suspended" && typeof c.resume === "function") {
    c.resume().catch(() => {});
  }

  if (!droneNodes) createDroneBed(c);
  musicPlaying = true;
  rampGain(musicGain, 0.72);

  if (musicTimerId == null) {
    // Relaxed ~72 BPM (830ms per beat)
    musicTimerId = setInterval(tickMusicStep, 830);
  }
  return true;
}

export function stopMusic() {
  musicPlaying = false;
  if (musicTimerId != null) {
    clearInterval(musicTimerId);
    musicTimerId = null;
  }
  if (audioCtx && musicGain) {
    rampGain(musicGain, 0);
    if (stopFadeTimerId != null) clearTimeout(stopFadeTimerId);
    stopFadeTimerId = setTimeout(() => {
      stopFadeTimerId = null;
      if (!musicPlaying) teardownDroneNodes();
    }, 110);
  } else {
    teardownDroneNodes();
  }
}

// ============================================================================
// Procedural SFX Engine (Routed Through sfxGain -> masterGain)
// ============================================================================

function getActiveSfxCtx() {
  if (!settings.sfxEnabled || settings.volume <= 0) return null;
  if (activeSfxVoices >= MAX_CONCURRENT_SFX_VOICES) return null;
  const c = ensureGraph();
  if (!c) return null;
  if (c.state === "suspended" && typeof c.resume === "function") {
    c.resume().catch(() => {});
  }
  return c;
}

function tone(freq, dur, { type = "triangle", gain = 0.14, endFreq = null, delay = 0 } = {}) {
  const c = getActiveSfxCtx();
  if (!c || !sfxGain) return;
  let released = false;
  const release = (osc, g) => {
    if (released) return;
    released = true;
    activeSfxVoices = Math.max(0, activeSfxVoices - 1);
    try { osc?.disconnect(); g?.disconnect(); } catch {}
  };
  try {
    activeSfxVoices++;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.onended = () => release(osc, g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    release(null, null);
  }
}

function noiseBurst(dur, { gain = 0.09, cutoff = 1200, delay = 0 } = {}) {
  const c = getActiveSfxCtx();
  if (!c || !sfxGain) return;
  const buf = getNoiseBuffer(c);
  if (!buf) return;
  let released = false;
  const release = (src, filter, g) => {
    if (released) return;
    released = true;
    activeSfxVoices = Math.max(0, activeSfxVoices - 1);
    try { src?.disconnect(); filter?.disconnect(); g?.disconnect(); } catch {}
  };
  try {
    activeSfxVoices++;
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
    g.connect(sfxGain);
    src.onended = () => release(src, filter, g);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  } catch {
    release(null, null, null);
  }
}

/**
 * Plays a lightweight procedural SFX routed through `sfxGain`.
 * Silent no-op whenever `sfxEnabled` is false or volume is 0.
 */
export function playSfx(type, opts = {}) {
  if (!settings.sfxEnabled || settings.volume <= 0) return;
  if (RAPID_SFX_TYPES.has(type)) {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const prev = lastSfxAt.get(type) ?? -Infinity;
    if (now - prev < RAPID_SFX_COOLDOWN_MS) return;
    lastSfxAt.set(type, now);
  }

  switch (type) {
    case "select":
      // Crisp wooden/stone tap
      tone(440, 0.045, { type: "triangle", gain: 0.11, endFreq: 520 });
      noiseBurst(0.022, { gain: 0.045, cutoff: 1400 });
      break;

    case "move":
      // Tactile slide & settle thud
      tone(235, 0.065, { type: "triangle", gain: 0.15, endFreq: 155 });
      noiseBurst(0.04, { gain: 0.06, cutoff: 950 });
      break;

    case "dismiss":
      tone(310, 0.085, { type: "sine", gain: 0.12, endFreq: 135 });
      break;

    case "wall":
      tone(160, 0.11, { type: "triangle", gain: 0.17, endFreq: 112 });
      tone(320, 0.1, { type: "sine", gain: 0.09, delay: 0.04 });
      break;

    case "wall_fuse":
      tone(175, 0.12, { type: "triangle", gain: 0.18, endFreq: 235 });
      tone(350, 0.15, { type: "sine", gain: 0.12, endFreq: 470, delay: 0.05 });
      break;

    case "formation":
      // Crisp ascending chime
      tone(523.25, 0.08, { type: "triangle", gain: 0.12 });
      tone(659.25, 0.085, { type: "triangle", gain: 0.12, delay: 0.05 });
      tone(783.99, 0.14, { type: "triangle", gain: 0.14, delay: 0.1 });
      break;

    case "link":
      tone(659.25, 0.14, { type: "sine", gain: 0.11 });
      tone(987.77, 0.16, { type: "sine", gain: 0.095, delay: 0.03 });
      tone(1318.5, 0.18, { type: "sine", gain: 0.08, delay: 0.06 });
      break;

    case "fusion":
      // Rising power chord (pull -> bright flash -> resonant triad)
      tone(146.83, 0.15, { type: "sawtooth", gain: 0.09, endFreq: 293.66 });
      tone(880, 0.1, { type: "square", gain: 0.075, endFreq: 1318.5, delay: 0.14 });
      tone(587.33, 0.24, { type: "triangle", gain: 0.14, delay: 0.22 });
      tone(880.0, 0.24, { type: "triangle", gain: 0.12, delay: 0.23 });
      tone(1174.66, 0.26, { type: "sine", gain: 0.11, delay: 0.25 });
      break;

    case "bonus":
      tone(783.99, 0.08, { type: "sine", gain: 0.12 });
      tone(1046.5, 0.15, { type: "sine", gain: 0.13, delay: 0.06 });
      break;

    case "reinforce":
      tone(293.66, 0.09, { type: "triangle", gain: 0.12 });
      tone(369.99, 0.09, { type: "triangle", gain: 0.12, delay: 0.06 });
      tone(440.0, 0.15, { type: "triangle", gain: 0.13, delay: 0.12 });
      break;

    case "volley": {
      const typeId = opts.typeId || "R";
      if (typeId === "B" || typeId === "BE" || typeId === "BC") {
        tone(760, 0.16, { type: "sine", gain: 0.11, endFreq: 420 });
        tone(1140, 0.12, { type: "triangle", gain: 0.075, endFreq: 680, delay: 0.03 });
      } else if (typeId === "G" || typeId === "GE" || typeId === "GC") {
        noiseBurst(0.11, { gain: 0.085, cutoff: 2400 });
        tone(480, 0.12, { type: "triangle", gain: 0.11, endFreq: 260 });
      } else {
        noiseBurst(0.1, { gain: 0.105, cutoff: 1400 });
        tone(210, 0.14, { type: "sawtooth", gain: 0.105, endFreq: 85 });
      }
      break;
    }

    case "hit":
      // Percussive impact
      tone(135, 0.11, { type: "triangle", gain: 0.18, endFreq: 48 });
      noiseBurst(0.075, { gain: 0.1, cutoff: 900 });
      break;

    case "spell":
      // Dramatic arcane whoosh + crack
      noiseBurst(0.16, { gain: 0.09, cutoff: 2800 });
      tone(392.0, 0.15, { type: "triangle", gain: 0.13, endFreq: 783.99 });
      tone(587.33, 0.17, { type: "sine", gain: 0.12, endFreq: 1174.66, delay: 0.05 });
      tone(880.0, 0.26, { type: "sine", gain: 0.11, delay: 0.12 });
      break;

    case "mp_full":
      tone(880.0, 0.1, { type: "sine", gain: 0.11 });
      tone(1318.51, 0.17, { type: "sine", gain: 0.11, delay: 0.06 });
      break;

    case "shatter":
      noiseBurst(0.18, { gain: 0.16, cutoff: 1900 });
      tone(190, 0.16, { type: "sawtooth", gain: 0.14, endFreq: 55 });
      tone(420, 0.09, { type: "square", gain: 0.08, endFreq: 120, delay: 0.03 });
      break;

    case "victory": {
      // Brief triumphant triad
      const notes = [587.33, 739.99, 880.0, 1174.66];
      notes.forEach((n, i) => {
        tone(n, i === 3 ? 0.34 : 0.11, { type: "triangle", gain: 0.14, delay: i * 0.085 });
      });
      break;
    }

    case "defeat": {
      const notes = [329.63, 293.66, 246.94, 196.0];
      notes.forEach((n, i) => {
        tone(n, i === 3 ? 0.36 : 0.12, { type: "sawtooth", gain: 0.095, delay: i * 0.1 });
      });
      break;
    }

    default:
      break;
  }
}

// ============================================================================
// Settings & Controls API
// ============================================================================

export function getAudioSettings() {
  return { ...settings };
}

export function isMusicEnabled() {
  return settings.musicEnabled;
}

export function isSfxEnabled() {
  return settings.sfxEnabled;
}

export function getVolume() {
  return settings.volume;
}

export function setVolume(nextVol) {
  settings.volume = clampVol(nextVol);
  saveSettings();
  if (audioCtx && masterGain) {
    rampGain(masterGain, settings.volume);
  }
  return settings.volume;
}

export function setMusicEnabled(enabled) {
  settings.musicEnabled = Boolean(enabled);
  saveSettings();
  if (settings.musicEnabled) {
    unlockAudio();
    startMusic();
  } else {
    stopMusic();
  }
  return settings.musicEnabled;
}

export function toggleMusic() {
  return setMusicEnabled(!settings.musicEnabled);
}

export function setSfxEnabled(enabled) {
  settings.sfxEnabled = Boolean(enabled);
  saveSettings();
  if (audioCtx && sfxGain) {
    rampGain(sfxGain, settings.sfxEnabled ? 1 : 0);
  }
  return settings.sfxEnabled;
}

export function toggleSfx() {
  return setSfxEnabled(!settings.sfxEnabled);
}

export function isMusicPlaying() {
  return musicPlaying;
}
