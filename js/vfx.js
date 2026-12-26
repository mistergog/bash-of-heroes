// Transparent 8-frame vertical lane Hero Spell VFX overlay player (Canvas + rAF, non-blocking)

export const SPELL_VFX_ASSETS = {
  solar_smite: { file: "assets/vfx/solar_smite.png", frames: 8, durationMs: 1080, defaultTarget: "enemy", glow: true },
  wallbreaker: { file: "assets/vfx/wallbreaker.png", frames: 8, durationMs: 1120, defaultTarget: "enemy", glow: false },
  time_warp: { file: "assets/vfx/time_warp.png", frames: 8, durationMs: 1120, defaultTarget: "enemy", glow: true },
  divine_mend: { file: "assets/vfx/divine_mend.png", frames: 8, durationMs: 1120, defaultTarget: "player", glow: true },
  war_horn: { file: "assets/vfx/war_horn.png", frames: 8, durationMs: 1080, defaultTarget: "player", glow: true }
};

const SPELL_ALIASES = {
  smite: "solar_smite",
  solar_smite: "solar_smite",
  shatter: "wallbreaker",
  wallbreaker: "wallbreaker",
  chrono: "time_warp",
  time_warp: "time_warp",
  mend: "divine_mend",
  divine_mend: "divine_mend",
  rally: "war_horn",
  war_horn: "war_horn"
};

const MAX_ACTIVE_OVERLAYS = 16;
const hasOwn = (obj, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);
const imageCache = new Map();
const activeOverlays = new Set();
let vfxGeneration = 0;

function resolveSpellKey(spellName) {
  if (typeof spellName !== "string") return null;
  const norm = spellName.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return hasOwn(SPELL_ALIASES, norm) ? SPELL_ALIASES[norm] : null;
}

function loadVfxImage(src) {
  if (imageCache.has(src)) return imageCache.get(src);
  if (typeof Image === "undefined") {
    const p = Promise.resolve(null);
    imageCache.set(src, p);
    return p;
  }
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

/**
 * Eagerly preloads all 5 Hero Spell spritesheets so first-cast playback is instant.
 */
export function preloadSpellVfx() {
  Object.values(SPELL_VFX_ASSETS).forEach((spec) => {
    loadVfxImage(spec.file);
  });
}

/**
 * Immediately cancels and removes all in-flight spell VFX canvas overlays.
 */
export function clearSpellAnimations() {
  vfxGeneration++;
  for (const entry of [...activeOverlays]) {
    entry.cancel();
  }
  activeOverlays.clear();
}

function computeColumnBox(hostEl, gridEl, colIndex) {
  const topCell = gridEl.querySelector?.(`.cell[data-r="0"][data-c="${colIndex}"]`);
  const botCell = gridEl.querySelector?.(`.cell[data-r="5"][data-c="${colIndex}"]`);
  const hostRect = hostEl.getBoundingClientRect?.();

  if (topCell && botCell && hostRect && hostRect.width > 0 && hostRect.height > 0) {
    const topRect = topCell.getBoundingClientRect?.();
    const botRect = botCell.getBoundingClientRect?.();
    if (topRect && botRect && topRect.width > 0 && topRect.height > 0) {
      return {
        left: topRect.left - hostRect.left,
        top: topRect.top - hostRect.top,
        width: topRect.width,
        height: Math.max(topRect.height, botRect.bottom - topRect.top)
      };
    }
  }

  return {
    leftPct: (colIndex / 8) * 100,
    widthPct: 12.5
  };
}

/**
 * Plays a transparent 8-frame vertical lane animation restricted to `colIndex` (0..7)
 * over ~500–600ms, traveling North-to-South, fading smoothly to opacity 0, and
 * removing its DOM overlay cleanly on completion.
 *
 * @param {string} spellName - Spell ID or snake_case name (e.g. "smite" | "solar_smite").
 * @param {number} colIndex  - Column index 0..7.
 * @param {object} [opts]
 * @param {HTMLElement} [opts.gridEl]       - Target grid element (#enemy-grid or #player-grid).
 * @param {number} [opts.durationMs]        - Total playback duration in ms (default 560–580ms).
 * @param {number} [opts.speedFactor=1]     - Animation speed multiplier (e.g., 0.4 in Fast mode).
 * @param {number} [opts.staggerMs=0]       - Optional start delay for multi-column casts.
 * @param {boolean} [opts.reducedMotion]    - Skip frame animation when prefers-reduced-motion.
 * @param {"up"|"down"} [opts.direction="up"] - Travel orientation ("up" = South-to-North for Player casts, "down" = North-to-South for AI casts).
 * @returns {Promise<void>}
 */
export async function playSpellAnimation(spellName, colIndex, opts = {}) {
  const key = resolveSpellKey(spellName);
  if (!key || !hasOwn(SPELL_VFX_ASSETS, key)) return;
  const spec = SPELL_VFX_ASSETS[key];
  if (!spec || opts.reducedMotion) return;

  const myGen = vfxGeneration;
  const flipVertical = opts.direction !== "down";

  const col = Math.max(0, Math.min(7, Number.isFinite(Number(colIndex)) ? Math.floor(Number(colIndex)) : 3));
  const gridEl = opts.gridEl || (
    typeof document !== "undefined"
      ? document.getElementById(spec.defaultTarget === "player" ? "player-grid" : "enemy-grid")
      : null
  );
  if (!gridEl || typeof document === "undefined") return;

  const img = await loadVfxImage(spec.file);
  if (myGen !== vfxGeneration) return;
  if (!img || !img.naturalWidth || !img.naturalHeight) return;

  const frames = spec.frames || 8;
  const frameW = Math.floor(img.naturalWidth / frames);
  const frameH = img.naturalHeight;
  if (frameW <= 0 || frameH <= 0) return;

  const rawDur = (opts.durationMs != null && Number.isFinite(Number(opts.durationMs)))
    ? Number(opts.durationMs)
    : (spec.durationMs || 1080);
  const rawSpeed = (opts.speedFactor != null && Number.isFinite(Number(opts.speedFactor)))
    ? Number(opts.speedFactor)
    : 1;
  const clampedSpeed = Math.max(0.1, Math.min(4, rawSpeed));
  const totalMs = Math.max(240, Math.min(5000, Math.round(rawDur * clampedSpeed)));
  const rawStagger = (opts.staggerMs != null && Number.isFinite(Number(opts.staggerMs)))
    ? Number(opts.staggerMs)
    : 0;
  const staggerMs = Math.max(0, Math.min(2000, Math.round(rawStagger * clampedSpeed)));

  // Cap concurrent canvas overlays to prevent unbounded GPU/rAF exhaustion
  while (activeOverlays.size >= MAX_ACTIVE_OVERLAYS) {
    const oldest = activeOverlays.values().next().value;
    if (!oldest) break;
    oldest.cancel();
  }

  const canvas = document.createElement("canvas");
  canvas.className = `spell-vfx-canvas${spec.glow ? " is-glow" : ""}${opts.isChampionBurst ? " is-champ-burst" : ""}`;
  canvas.dataset.spell = key;
  canvas.dataset.col = String(col);
  canvas.width = frameW;
  canvas.height = frameH;

  // Mount inside #battlefield-stage so renderGrid() never wipes an in-flight spell canvas
  const hostEl = document.getElementById("battlefield-stage") || gridEl;
  const box = computeColumnBox(hostEl, gridEl, col);
  // Slight horizontal bleed (+14% each side) so flares/rubble/rings feel dynamic while restricted to `colIndex`
  if (box.width != null) {
    const padX = box.width * 0.14;
    canvas.style.left = `${(box.left - padX).toFixed(1)}px`;
    canvas.style.top = `${box.top.toFixed(1)}px`;
    canvas.style.width = `${(box.width + padX * 2).toFixed(1)}px`;
    canvas.style.height = `${box.height.toFixed(1)}px`;
  } else {
    canvas.style.left = `${box.leftPct}%`;
    canvas.style.top = "6px";
    canvas.style.width = `${box.widthPct}%`;
    canvas.style.height = "calc(100% - 12px)";
  }
  canvas.style.opacity = "0";

  const ctx = canvas.getContext?.("2d");
  if (!ctx) return;

  hostEl.appendChild(canvas);

  return new Promise((resolve) => {
    let rafId = null;
    let delayId = null;
    let settled = false;
    let lastFrame = -1;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (delayId != null) clearTimeout(delayId);
      if (rafId != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, frameW, frameH);
      canvas.remove?.();
      activeOverlays.delete(entry);
      resolve();
    };

    const entry = { canvas, cancel: cleanup };
    activeOverlays.add(entry);

    const startPlayback = () => {
      if (settled) return;
      const startTime = (typeof performance !== "undefined" ? performance.now() : Date.now());

      const tick = (now) => {
        if (settled) return;
        const ts = typeof now === "number" ? now : (typeof performance !== "undefined" ? performance.now() : Date.now());
        const elapsed = ts - startTime;
        const t = Math.min(1, Math.max(0, elapsed / totalMs));

        const frameIdx = Math.min(frames - 1, Math.floor(t * frames));
        if (frameIdx !== lastFrame) {
          lastFrame = frameIdx;
          ctx.clearRect(0, 0, frameW, frameH);
          if (flipVertical) {
            ctx.save();
            ctx.translate(0, frameH);
            ctx.scale(1, -1);
            ctx.drawImage(img, frameIdx * frameW, 0, frameW, frameH, 0, 0, frameW, frameH);
            ctx.restore();
          } else {
            ctx.drawImage(img, frameIdx * frameW, 0, frameW, frameH, 0, 0, frameW, frameH);
          }
        }

        // Crisp fade-in on entry and guaranteed fade to opacity 0 over the final 18%
        let alpha = 1;
        if (t < 0.06) alpha = t / 0.06;
        else if (t > 0.82) alpha = Math.max(0, (1 - t) / 0.18);
        canvas.style.opacity = alpha.toFixed(3);

        if (t >= 1) {
          cleanup();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    };

    if (staggerMs > 0) {
      delayId = setTimeout(startPlayback, staggerMs);
    } else {
      startPlayback();
    }
  });
}

/**
 * Triggers `playSpellAnimation` across one or more columns with optional stagger.
 */
export function playSpellColumns(spellName, cols, opts = {}) {
  const uniqueCols = [...new Set((cols || []).filter((c) => Number.isInteger(c) && c >= 0 && c < 8))];
  if (!uniqueCols.length) return Promise.resolve();
  const baseStagger = opts.staggerStepMs ?? 38;
  return Promise.all(
    uniqueCols.map((c, idx) => playSpellAnimation(spellName, c, {
      ...opts,
      staggerMs: (opts.staggerMs || 0) + idx * baseStagger
    }))
  ).then(() => {});
}

const CHAMPION_TRAIT_TO_VFX = {
  firebreath: "solar_smite",
  cleave: "solar_smite",
  solar_flare: "solar_smite",
  pack_alpha: "solar_smite",
  juggernaut_cleave: "wallbreaker",
  earthshaker: "wallbreaker",
  colossus_breach: "wallbreaker",
  rootwall: "wallbreaker",
  bone_bastion: "wallbreaker",
  divine_grace: "divine_mend",
  phoenix_grace: "divine_mend",
  sanctuary: "divine_mend",
  kelpie_tide: "divine_mend",
  runic_bulwark: "divine_mend",
  starfall: "time_warp",
  chronos_rift: "time_warp",
  storm_conduit: "time_warp",
  soul_devour: "time_warp",
  dread_curse: "time_warp",
  dread_drain: "time_warp",
  raven_omen: "time_warp",
  venom_coil: "war_horn"
};

/**
 * Fires dramatic dual-lane spritesheet impact bursts for 2x2 Champion volleys.
 */
export function playChampionBurst(trait, color, cols, opts = {}) {
  const spellName = (trait && hasOwn(CHAMPION_TRAIT_TO_VFX, trait))
    ? CHAMPION_TRAIT_TO_VFX[trait]
    : (color === "B" ? "time_warp" : color === "G" ? "divine_mend" : "solar_smite");
  return playSpellColumns(spellName, cols, {
    durationMs: 620,
    staggerStepMs: 45,
    isChampionBurst: true,
    ...opts
  });
}
