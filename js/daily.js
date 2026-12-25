// Pure Daily Challenge Generator & Personal War Record Persistence (zero DOM)
import { COMMANDERS, FACTIONS, ARTIFACTS, HERO_SPELLS, normalizeLoadout } from "./units.js";
import { normalizeState, createSkirmishGrid, flipGridRows } from "./engine.js";

export const WAR_RECORD_STORAGE_KEY = "boheroes_war_record_v1";

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function hashDateKey(dateKey) {
  let h = 2166136261 >>> 0;
  const s = String(dateKey || "2026-01-01");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

function nextSeed(holder) {
  holder.s = (Math.imul(holder.s, 1664525) + 1013904223) >>> 0;
  return holder.s;
}

function pickFrom(arr, holder) {
  return arr[nextSeed(holder) % arr.length];
}

function buildMixedLoadout(faction, holder) {
  const fac = FACTIONS[faction] || FACTIONS.south;
  const elites = {};
  const champions = {};
  for (const col of ["R", "B", "G"]) {
    elites[col] = pickFrom(fac.elitesByColor[col], holder);
    champions[col] = pickFrom(fac.championsByColor[col], holder);
  }
  return normalizeLoadout({ elites, champions }, faction);
}

/**
 * Generates today's deterministic Daily Challenge Skirmish from a YYYY-MM-DD date string.
 */
export function buildDailyChallenge(dateKey = getTodayKey()) {
  const baseSeed = hashDateKey(`boheroes_daily_${dateKey}`);
  const rng = { s: baseSeed };
  const cmdIds = Object.keys(COMMANDERS);
  const pCmdId = pickFrom(cmdIds, rng);
  const rivals = cmdIds.filter((id) => id !== pCmdId);
  const eCmdId = pickFrom(rivals, rng);

  const pCmd = COMMANDERS[pCmdId];
  const eCmd = COMMANDERS[eCmdId];
  const pFac = pCmd.faction;
  const eFac = eCmd.faction;

  const artIds = Object.keys(ARTIFACTS).filter((id) => id !== "none");
  const pArt = pickFrom(artIds, rng);
  const eArt = pickFrom(artIds, rng);
  const spellIds = Object.keys(HERO_SPELLS);
  const pSpell = pickFrom(spellIds, rng);
  const eSpell = pickFrom(spellIds, rng);
  const difficulty = (nextSeed(rng) % 3 === 0) ? "diabolical" : "tactician";

  const pLoadout = buildMixedLoadout(pFac, rng);
  const eLoadout = buildMixedLoadout(eFac, rng);

  const pGrid = createSkirmishGrid({ rngSeed: nextSeed(rng) || 1 }, {
    targetTiles: 20,
    elites: 2,
    champions: 0,
    faction: pFac,
    loadout: pLoadout
  });
  const eGrid = flipGridRows(createSkirmishGrid({ rngSeed: nextSeed(rng) || 2 }, {
    targetTiles: 20,
    elites: 2,
    champions: 0,
    faction: eFac,
    loadout: eLoadout
  }));

  return normalizeState({
    title: `📅 Daily Challenge (${dateKey})`,
    dailyKey: dateKey,
    mode: "battle",
    aiEnabled: true,
    aiDifficulty: difficulty,
    moves: 3,
    movesPerTurn: 3,
    enemyMovesPerTurn: 3,
    playerHp: 80,
    enemyHp: 85,
    rngSeed: nextSeed(rng) || 777,
    playerFaction: pFac,
    playerCommander: pCmd.id,
    playerLoadout: pLoadout,
    enemyFaction: eFac,
    enemyCommander: eCmd.id,
    enemyLoadout: eLoadout,
    artifact: pArt,
    enemyArtifact: eArt,
    heroSpellId: pSpell,
    enemySpellId: eSpell,
    reserves: { elites: 7, champions: 3 },
    enemyReserves: { elites: 7, champions: 3 },
    lockedLoadout: true,
    player: pGrid,
    enemy: eGrid
  });
}

export function createEmptyWarRecord() {
  return {
    totalWins: 0,
    totalLosses: 0,
    currentStreak: 0,
    bestStreak: 0,
    fastestSkirmishTurns: null,
    commanderWins: { velerie: 0, malakor: 0, cormac: 0, zarek: 0 },
    gauntletWinsByCommander: { velerie: 0, malakor: 0, cormac: 0, zarek: 0 },
    dailyClears: {}
  };
}

export function loadWarRecord() {
  const base = createEmptyWarRecord();
  try {
    const raw = localStorage.getItem(WAR_RECORD_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return base;
    return {
      totalWins: Math.max(0, Number(parsed.totalWins) || 0),
      totalLosses: Math.max(0, Number(parsed.totalLosses) || 0),
      currentStreak: Math.max(0, Number(parsed.currentStreak) || 0),
      bestStreak: Math.max(0, Number(parsed.bestStreak) || 0),
      fastestSkirmishTurns: Number.isFinite(Number(parsed.fastestSkirmishTurns)) && Number(parsed.fastestSkirmishTurns) > 0
        ? Math.floor(Number(parsed.fastestSkirmishTurns))
        : null,
      commanderWins: { ...base.commanderWins, ...(parsed.commanderWins || {}) },
      gauntletWinsByCommander: { ...base.gauntletWinsByCommander, ...(parsed.gauntletWinsByCommander || {}) },
      dailyClears: (parsed.dailyClears && typeof parsed.dailyClears === "object") ? parsed.dailyClears : {}
    };
  } catch {
    return base;
  }
}

export function saveWarRecord(rec) {
  try {
    localStorage.setItem(WAR_RECORD_STORAGE_KEY, JSON.stringify(rec));
  } catch {}
}

export function recordMatchOutcome(rec, { outcome, commanderId, isSkirmish = false, turns = 1, hpLeft = 0, dailyKey = null, gauntletChampion = false }) {
  const next = JSON.parse(JSON.stringify(rec || createEmptyWarRecord()));
  const cmd = COMMANDERS[commanderId] ? commanderId : "velerie";
  if (outcome === "victory") {
    next.totalWins = (next.totalWins || 0) + 1;
    next.currentStreak = (next.currentStreak || 0) + 1;
    next.bestStreak = Math.max(next.bestStreak || 0, next.currentStreak);
    next.commanderWins[cmd] = (next.commanderWins[cmd] || 0) + 1;
    if (isSkirmish && turns > 0) {
      if (next.fastestSkirmishTurns == null || turns < next.fastestSkirmishTurns) {
        next.fastestSkirmishTurns = turns;
      }
    }
    if (gauntletChampion) {
      next.gauntletWinsByCommander[cmd] = (next.gauntletWinsByCommander[cmd] || 0) + 1;
    }
    if (dailyKey && typeof dailyKey === "string") {
      const prev = next.dailyClears[dailyKey];
      if (!prev || turns < prev.turns) {
        next.dailyClears[dailyKey] = { turns, hpLeft: Math.max(0, hpLeft), commander: cmd };
      }
    }
  } else if (outcome === "defeat") {
    next.totalLosses = (next.totalLosses || 0) + 1;
    next.currentStreak = 0;
  }
  return next;
}

export function countDailyClears(rec) {
  return Object.keys(rec?.dailyClears || {}).length;
}
