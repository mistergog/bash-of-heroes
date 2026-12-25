// Pure Hero Progression & Scaling Army Cap system modeled on Might & Magic: Clash of Heroes
// Lv. 1 (20 tiles) -> Lv. 10 (38 tiles, leaving 10 of 48 squares open at endgame)

export const XP_STORAGE_KEY = "boheroes_xp";
export const MAX_HERO_LEVEL = 10;
export const MAX_HERO_XP = 9999999;

function clampXp(val, fallback = 0) {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.min(MAX_HERO_XP, Math.floor(val)));
  }
  const fb = (typeof fallback === "number" && Number.isFinite(fallback)) ? fallback : 0;
  return Math.max(0, Math.min(MAX_HERO_XP, Math.floor(fb)));
}

// Cumulative XP required to reach each Hero Level (index 0 = Lv. 1, index 9 = Lv. 10)
export const LEVEL_XP_THRESHOLDS = [
  0,     // Lv. 1  -> 20 tiles, 6 Elites, 2 Champs (max 3E / 1C active)
  100,   // Lv. 2  -> 22 tiles, 6 Elites, 2 Champs
  250,   // Lv. 3  -> 24 tiles, 7 Elites, 3 Champs
  450,   // Lv. 4  -> 26 tiles, 7 Elites, 3 Champs
  700,   // Lv. 5  -> 28 tiles, 8 Elites, 3 Champs
  1000,  // Lv. 6  -> 30 tiles, 8 Elites, 4 Champs (max 4E active!)
  1350,  // Lv. 7  -> 32 tiles, 9 Elites, 4 Champs (up to 2 specialty/call!)
  1750,  // Lv. 8  -> 34 tiles, 9 Elites, 4 Champs (max 2C active!)
  2200,  // Lv. 9  -> 36 tiles, 10 Elites, 5 Champs
  2700   // Lv. 10 -> 38 tiles, 10 Elites, 5 Champs (MAX)
];

export function getHeroLevelFromXp(xp) {
  const safeXp = clampXp(xp, 0);
  let level = 1;
  for (let i = 1; i < LEVEL_XP_THRESHOLDS.length; i++) {
    if (safeXp >= LEVEL_XP_THRESHOLDS[i]) level = i + 1;
    else break;
  }
  return Math.min(MAX_HERO_LEVEL, level);
}

/**
 * Returns Clash-of-Heroes-style scaling army caps for a Hero Level (1..10):
 * - tileCap scales from 20 (+2/level) up to 38 (leaving 10 of 48 tiles open at Lv. 10)
 * - reserves scale from 6E/2C up to 10E/5C
 * - maxActiveElites unlocks 4 at Lv. 6; maxActiveChamps unlocks 2 at Lv. 8
 */
export function getHeroCapsForLevel(level) {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(level) || 1)));
  const tileCap = Math.min(38, 18 + lv * 2);
  const elites = 5 + Math.ceil(lv / 2);      // 6, 6, 7, 7, 8, 8, 9, 9, 10, 10
  const champions = 1 + Math.ceil(lv / 2);   // 2, 2, 3, 3, 4, 4, 5, 5, 6 -> cap at 5
  return {
    level: lv,
    tileCap,
    reserves: {
      elites: Math.min(10, elites),
      champions: Math.min(5, champions)
    },
    maxActiveElites: lv >= 6 ? 4 : 3,
    maxActiveChamps: lv >= 8 ? 2 : 1,
    reinforceMaxUnits: Math.min(18, 10 + Math.floor(lv * 0.8)),
    maxSpecialtyPerCall: lv >= 7 ? 2 : 1
  };
}

export function getHeroProgressInfo(xp) {
  const safeXp = clampXp(xp, 0);
  const level = getHeroLevelFromXp(safeXp);
  const isMax = level >= MAX_HERO_LEVEL;
  const floorXp = LEVEL_XP_THRESHOLDS[level - 1];
  const nextXp = isMax ? floorXp : LEVEL_XP_THRESHOLDS[level];
  const xpIntoLevel = safeXp - floorXp;
  const xpNeededForNext = isMax ? 0 : Math.max(1, nextXp - floorXp);
  const pct = isMax ? 100 : Math.min(100, Math.round((xpIntoLevel / xpNeededForNext) * 100));
  const caps = getHeroCapsForLevel(level);
  const nextCaps = isMax ? null : getHeroCapsForLevel(level + 1);
  return {
    xp: safeXp,
    level,
    isMax,
    floorXp,
    nextXp,
    xpIntoLevel,
    xpNeededForNext,
    pct,
    caps,
    nextCaps
  };
}

/**
 * Computes XP awarded for clearing a level (larger first-clear reward + replay XP).
 */
export function getLevelXpReward(levelState, { isFirstClear = true } = {}) {
  if (!levelState) return isFirstClear ? 60 : 15;
  if (levelState.mode !== "battle") {
    return isFirstClear ? 60 : 15;
  }
  if (!levelState.aiEnabled) {
    return isFirstClear ? 120 : 35;
  }
  if (levelState.aiDifficulty === "diabolical") {
    return isFirstClear ? 280 : 110;
  }
  if (levelState.aiDifficulty === "casual") {
    return isFirstClear ? 140 : 50;
  }
  return isFirstClear ? 200 : 75;
}

/**
 * Retroactively estimates starting XP for players who already cleared levels
 * before XP tracking was introduced.
 */
export function computeRetroactiveXp(starterPuzzles, starterSlugs, completedSlugSet) {
  let total = 0;
  if (!Array.isArray(starterPuzzles) || !Array.isArray(starterSlugs) || !completedSlugSet) return 0;
  for (let i = 0; i < starterPuzzles.length; i++) {
    if (completedSlugSet.has(starterSlugs[i])) {
      total += getLevelXpReward(starterPuzzles[i], { isFirstClear: true });
    }
  }
  return total;
}

export function loadHeroXp(fallbackXp = 0) {
  const safeFallback = clampXp(fallbackXp, 0);
  try {
    const raw = localStorage.getItem(XP_STORAGE_KEY);
    if (raw != null) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "number" && Number.isFinite(parsed)) {
        return clampXp(parsed, safeFallback);
      }
      if (parsed && typeof parsed === "object" && typeof parsed.xp === "number" && Number.isFinite(parsed.xp)) {
        return clampXp(parsed.xp, safeFallback);
      }
    }
  } catch {}
  return safeFallback;
}

export function saveHeroXp(xp) {
  const safeXp = clampXp(xp, 0);
  const level = getHeroLevelFromXp(safeXp);
  try {
    localStorage.setItem(XP_STORAGE_KEY, JSON.stringify({ xp: safeXp, level }));
  } catch {}
  return { xp: safeXp, level };
}
