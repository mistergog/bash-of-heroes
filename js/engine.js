import { UNIT_TYPES, WALL_BASE_HP, ARTIFACTS, HERO_SPELLS, FACTIONS, COMMANDERS, getCommander, normalizeLoadout, sanitizeCustomUnits, getUnitDef } from "./units.js";

export const COLS = 8;
export const ROWS = 6;

export const IDLE_UNIT_HP = Object.freeze(Object.assign(Object.create(null), { core: 4, elite: 12, champion: 24 }));
export const ARCHER_WALL_COVER_MULT = 0.5;
export const REINFORCE_TILE_TARGET = 24;
export const REINFORCE_MAX_UNITS = 12;
export const MAX_ACTIVE_ELITES = 3;
export const MAX_ACTIVE_CHAMPIONS = 1;
export const MAX_SPECIALTY_PER_CALL = 1;
export const DEFAULT_RESERVES = { elites: 6, champions: 3 };

export const BOSS_DEFS = Object.freeze(Object.assign(Object.create(null), {
  sunwall_citadel: Object.freeze({
    id: "sunwall_citadel",
    name: "Sunwall Bastion",
    shortDesc: "Every 2nd turn repairs walls (+6 HP) or raises a 12 HP Sunwall",
    desc: "Every 2nd turn, Marshal Velerie repairs damaged Sunwalls (+6 HP) or raises a 12 HP Sunwall in an open frontline lane."
  }),
  bone_reliquary: Object.freeze({
    id: "bone_reliquary",
    name: "Soul Reliquary",
    shortDesc: "+12 AI MP & +4 AI HP each turn while the Reliquary Idol stands",
    desc: "While the towering Reliquary Idol (2×2 EC) stands on the enemy board, Malakor siphons +12 MP and +4 Hero HP every turn."
  }),
  blood_moon: Object.freeze({
    id: "blood_moon",
    name: "Blood-Moon Frenzy",
    shortDesc: "Phase 2 (≤55% HP): +15 HP, +50 MP, -1⏳ & +3 DMG/turn",
    desc: "At ≤55% HP, Cormac enters Phase 2 (+15 HP, +50 MP, -1⏳ to all charging AI units once), then empowers charging AI attacks by +3 DMG every turn."
  }),
  astral_astrolabe: Object.freeze({
    id: "astral_astrolabe",
    name: "Astral Astrolabe",
    shortDesc: "Every 3rd turn delays your strongest charging unit (+1⏳) & gains +8 MP",
    desc: "Every 3rd turn, Archmage Zarek shifts the Astrolabe: +1⏳ to the player's highest-DMG charging formation and +8 Enemy MP."
  })
}));

const TRUE_INDIRECT_TRAITS = new Set([
  "arcane_snipe", "divine_grace", "wall_leap", "supernova",
  "soul_devour", "soul_leech", "soul_harvest", "cairn_weaver",
  "raven_omen", "tidal_surge", "chrono_haste",
  "starfall", "storm_conduit", "time_lock"
]);
const HALF_COVER_INDIRECT_TRAITS = new Set([
  "indirect", "spell_mirror"
]);
const SHIELDBREAKER_TRAITS = new Set([
  "shieldbreaker", "cleave", "reckless_cleave", "earthshaker",
  "rune_blast", "siege_conduit"
]);

export function isSymmetricDuel(state) {
  return Boolean(state && (state.aiEnabled || state.pvpEnabled));
}

export function isTrueIndirectTrait(trait) {
  return TRUE_INDIRECT_TRAITS.has(trait);
}

export function isHalfCoverIndirectTrait(trait) {
  return HALF_COVER_INDIRECT_TRAITS.has(trait);
}

export function isShieldbreakerTrait(trait) {
  return SHIELDBREAKER_TRAITS.has(trait);
}

function getPoolIdsForTier(tier, { faction = "south", loadout = null } = {}) {
  const fac = (typeof faction === "string" && Object.prototype.hasOwnProperty.call(FACTIONS, faction))
    ? FACTIONS[faction]
    : FACTIONS.south;
  if (tier === "core") return fac.core;
  const ld = normalizeLoadout(loadout, fac.id);
  if (tier === "elite") return Object.values(ld.elites);
  if (tier === "champion") return Object.values(ld.champions);
  return fac.core;
}

function isColumnProtectedBySanctuary(grid, col) {
  if (!grid) return false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (!u || u.state !== "attack" || !u.isAnchor || !u.isHead) continue;
      const def = UNIT_TYPES[u.typeId];
      if (def?.trait !== "sanctuary" && def?.trait !== "sanctuary_ward") continue;
      const leftAdj = c - 1;
      const rightAdj = c + (u.w || 2);
      if (col === leftAdj || col === rightAdj) return true;
    }
  }
  return false;
}

/**
 * Deterministic Mulberry32 PRNG step stored purely as uint32 `state.rngSeed`.
 */
export function nextRng(state) {
  let t = (state.rngSeed = ((state.rngSeed >>> 0) + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let uidCounter = 1;
export function nextUid() {
  return `u${uidCounter++}`;
}

export function createEmptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function cloneGrid(grid) {
  if (!Array.isArray(grid)) return createEmptyGrid();
  const out = new Array(ROWS);
  for (let r = 0; r < ROWS; r++) {
    const srcRow = grid[r];
    const row = new Array(COLS);
    for (let c = 0; c < COLS; c++) {
      const cell = srcRow?.[c];
      row[c] = cell ? { ...cell } : null;
    }
    out[r] = row;
  }
  return out;
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

const hasOwn = (obj, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);
function safeNum(val, fallback, min = 0, max = 9999) {
  if (val == null || val === "") return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function normalizeState(raw) {
  const s = cloneState(raw);
  s.mode = s.mode === "battle" ? "battle" : "puzzle";
  s.turn = safeNum(s.turn, 1, 1, 9999);
  const defaultMoves = s.mode === "battle" ? 3 : safeNum(s.moves, 2, 0, 99);
  s.movesPerTurn = safeNum(s.movesPerTurn, defaultMoves, 0, 99);
  s.moves = safeNum(s.moves, s.movesPerTurn, 0, 99);
  s.playerMaxHp = safeNum(s.playerMaxHp ?? s.playerHp, 50, 1, 9999);
  s.playerHp = safeNum(s.playerHp, s.playerMaxHp, 0, s.playerMaxHp);
  s.basePlayerMaxHp = safeNum(s.basePlayerMaxHp, s.playerMaxHp, 1, 9999);
  s.enemyMaxHp = safeNum(s.enemyMaxHp ?? s.enemyHp, 50, 1, 9999);
  s.enemyHp = safeNum(s.enemyHp, s.enemyMaxHp, 0, s.enemyMaxHp);
  s.baseEnemyMaxHp = safeNum(s.baseEnemyMaxHp, s.enemyMaxHp, 1, 9999);
  s.playerMaxMp = safeNum(s.playerMaxMp, 100, 1, 999);
  s.playerMp = safeNum(s.playerMp, 0, 0, s.playerMaxMp);
  s.heroSpellId = hasOwn(HERO_SPELLS, s.heroSpellId) ? s.heroSpellId : "smite";
  s.enemyMaxMp = safeNum(s.enemyMaxMp, 100, 1, 999);
  s.enemyMp = safeNum(s.enemyMp, 0, 0, s.enemyMaxMp);
  s.enemySpellId = hasOwn(HERO_SPELLS, s.enemySpellId) ? s.enemySpellId : "smite";
  s.outcome = (s.outcome === "victory" || s.outcome === "defeat") ? s.outcome : null;
  s.artifact = hasOwn(ARTIFACTS, s.artifact) ? s.artifact : "none";
  s.enemyArtifact = hasOwn(ARTIFACTS, s.enemyArtifact) ? s.enemyArtifact : "none";
  s.freeReinforceUsed = Boolean(s.freeReinforceUsed);
  s.enemyFreeReinforceUsed = Boolean(s.enemyFreeReinforceUsed);
  s.pendingBonusMoves = safeNum(s.pendingBonusMoves, 0, 0, 12);
  s.enemyPendingBonusMoves = safeNum(s.enemyPendingBonusMoves, 0, 0, 12);
  s.artifactHpApplied = Boolean(s.artifactHpApplied);
  s.enemyArtifactHpApplied = Boolean(s.enemyArtifactHpApplied);
  s.reviveUsed = Boolean(s.reviveUsed);
  s.enemyReviveUsed = Boolean(s.enemyReviveUsed);
  s.bossId = (typeof s.bossId === "string" && hasOwn(BOSS_DEFS, s.bossId)) ? s.bossId : null;
  s.bossPhase = safeNum(s.bossPhase, 1, 1, 5);
  s.scenario = (s.scenario && typeof s.scenario === "object") ? cloneState(s.scenario) : null;
  s.pvpEnabled = s.mode === "battle" && Boolean(s.pvpEnabled);
  s.aiEnabled = !s.pvpEnabled && Boolean(s.aiEnabled);
  s.lockedLoadout = Boolean(s.lockedLoadout);
  s.activePlayer = s.activePlayer === 2 ? 2 : 1;
  s.lastTurnSummary = Array.isArray(s.lastTurnSummary)
    ? s.lastTurnSummary.filter((x) => typeof x === "string" && x.trim()).slice(0, 6).map((x) => x.trim().slice(0, 140))
    : [];
  const symDuel = s.aiEnabled || s.pvpEnabled;
  s.aiDifficulty = (s.aiDifficulty === "casual" || s.aiDifficulty === "diabolical") ? s.aiDifficulty : "tactician";
  s.playerFaction = hasOwn(FACTIONS, s.playerFaction) ? s.playerFaction : "south";
  s.enemyFaction = hasOwn(FACTIONS, s.enemyFaction) ? s.enemyFaction : (symDuel ? "north" : "south");
  s.playerCommander = hasOwn(COMMANDERS, s.playerCommander)
    ? s.playerCommander
    : getCommander(null, s.playerFaction).id;
  s.enemyCommander = hasOwn(COMMANDERS, s.enemyCommander)
    ? s.enemyCommander
    : getCommander(null, s.enemyFaction).id;
  s.playerLoadout = normalizeLoadout(s.playerLoadout, s.playerFaction);
  s.enemyLoadout = normalizeLoadout(s.enemyLoadout, s.enemyFaction);
  s.enemyMovesPerTurn = safeNum(s.enemyMovesPerTurn, 3, 1, 99);
  s.aiNextFormationId = safeNum(s.aiNextFormationId, 5000, 1, 9999999);
  if (s.mode === "battle" && s.artifact === "leaf_plate" && !s.artifactHpApplied) {
    s.playerMaxHp = s.basePlayerMaxHp + 15;
    s.playerHp = Math.min(s.playerMaxHp, s.playerHp + 15);
    s.artifactHpApplied = true;
  } else if (s.mode === "battle" && s.artifact === "spider_cloak" && !s.artifactHpApplied) {
    s.playerMaxHp = Math.max(15, Math.round(s.basePlayerMaxHp * 0.7));
    s.playerHp = Math.min(s.playerMaxHp, s.playerHp);
    s.artifactHpApplied = true;
  }
  if (s.mode === "battle" && symDuel && s.enemyArtifact === "leaf_plate" && !s.enemyArtifactHpApplied) {
    s.enemyMaxHp = s.baseEnemyMaxHp + 15;
    s.enemyHp = Math.min(s.enemyMaxHp, s.enemyHp + 15);
    s.enemyArtifactHpApplied = true;
  } else if (s.mode === "battle" && symDuel && s.enemyArtifact === "spider_cloak" && !s.enemyArtifactHpApplied) {
    s.enemyMaxHp = Math.max(15, Math.round(s.baseEnemyMaxHp * 0.7));
    s.enemyHp = Math.min(s.enemyMaxHp, s.enemyHp);
    s.enemyArtifactHpApplied = true;
  }
  s.rngSeed = (s.rngSeed != null && Number.isFinite(Number(s.rngSeed)))
    ? (Number(s.rngSeed) >>> 0)
    : ((Math.floor(Math.random() * 0xffffffff) >>> 0) || 1);
  const rawRes = s.reserves || {};
  s.reserves = {
    elites: safeNum(rawRes.elites, DEFAULT_RESERVES.elites, 0, 99),
    champions: safeNum(rawRes.champions, DEFAULT_RESERVES.champions, 0, 99)
  };
  const rawERes = s.enemyReserves || {};
  s.enemyReserves = {
    elites: safeNum(rawERes.elites, DEFAULT_RESERVES.elites, 0, 99),
    champions: safeNum(rawERes.champions, DEFAULT_RESERVES.champions, 0, 99)
  };
  s.customUnits = sanitizeCustomUnits(s.customUnits);

  // Ensure both grids have exact ROWS x COLS shape before validating cells
  const ensureGridShape = (g) => {
    const out = createEmptyGrid();
    if (!Array.isArray(g)) return out;
    for (let r = 0; r < ROWS; r++) {
      if (!Array.isArray(g[r])) continue;
      for (let c = 0; c < COLS; c++) {
        out[r][c] = g[r][c] && typeof g[r][c] === "object" ? g[r][c] : null;
      }
    }
    return out;
  };
  s.player = ensureGridShape(s.player);
  s.enemy = ensureGridShape(s.enemy);

  // Validate player grid cells (typeId, state, footprint bounds, numeric stats)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = s.player[r][c];
      if (!p) continue;
      const typeId = p.typeId || p.color;
      const def = getUnitDef(typeId, s.customUnits);
      if (!def || typeId === "E" || typeId === "EE" || typeId === "EC") {
        s.player[r][c] = null;
        continue;
      }
      if (!p.uid) p.uid = nextUid();
      p.typeId = def.id;
      p.color = def.color;
      p.tier = def.tier;
      if (p.state !== "idle" && p.state !== "wall" && p.state !== "attack") p.state = "idle";
      p.w = safeNum(p.w, def.w || 1, 1, 2);
      p.h = safeNum(p.h, def.h || 1, 1, 2);
      p.dr = safeNum(p.dr, 0, 0, p.h - 1);
      p.dc = safeNum(p.dc, 0, 0, p.w - 1);
      p.isAnchor = p.dr === 0 && p.dc === 0;
      if (p.state === "wall") {
        p.wallBaseHp = safeNum(p.wallBaseHp, WALL_BASE_HP, 1, 999);
        p.hp = safeNum(p.hp, p.wallBaseHp, 1, 999);
        p.maxHp = safeNum(p.maxHp, p.hp, p.hp, 999);
        p.wallTier = computeWallTier(p.hp, p.wallBaseHp);
      } else if (p.state === "idle") {
        const maxIdle = IDLE_UNIT_HP[def.tier] ?? 4;
        p.hp = safeNum(p.hp, maxIdle, 1, maxIdle);
      } else if (p.state === "attack") {
        p.turnsLeft = safeNum(p.turnsLeft, def.charge ?? 1, 0, 99);
        if (p.dmg != null) p.dmg = safeNum(p.dmg, def.baseDmg ?? 9, 0, 9999);
      }
    }
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const e = s.enemy[r][c];
      if (!e) continue;
      if (!e.uid) e.uid = nextUid();
      if (!hasOwn(UNIT_TYPES, e.typeId)) e.typeId = "E";
      // In Skirmish AI / Async PvP mode, every enemy grid cell must be a valid roster army tile (idle/wall/attack)
      if (symDuel) {
        const validAiState = e.state === "idle" || e.state === "wall" || e.state === "attack";
        const isStaticType = e.typeId === "E" || e.typeId === "EE" || e.typeId === "EC";
        if (!validAiState || isStaticType) {
          if (e.isWall && e.isAnchor !== false) {
            const wallHp = safeNum(e.hp, WALL_BASE_HP, 1, 999);
            const wallType = s.enemyFaction === "south" ? "R" : "NR";
            const wDef = UNIT_TYPES[wallType];
            s.enemy[r][c] = {
              uid: e.uid,
              typeId: wDef.id,
              color: wDef.color,
              tier: wDef.tier,
              w: 1,
              h: 1,
              dr: 0,
              dc: 0,
              isAnchor: true,
              state: "wall",
              hp: wallHp,
              maxHp: wallHp,
              wallBaseHp: WALL_BASE_HP,
              wallTier: computeWallTier(wallHp, WALL_BASE_HP)
            };
          } else {
            s.enemy[r][c] = null;
          }
          continue;
        }
      }
      const def = UNIT_TYPES[e.typeId] || UNIT_TYPES.E;
      if (!e.tier) e.tier = def.tier;
      if (e.w == null) e.w = def.w;
      if (e.h == null) e.h = def.h;
      if (e.dr == null) e.dr = 0;
      if (e.dc == null) e.dc = 0;
      if (e.isAnchor == null) e.isAnchor = e.dr === 0 && e.dc === 0;
      if (e.hp != null) e.hp = safeNum(e.hp, def.defaultHp ?? 9, 1, 9999);
      if (!e.state && !e.isWall) {
        e.atk = safeNum(e.atk, def.defaultAtk ?? UNIT_TYPES.E.defaultAtk, 0, 999);
        if (e.timer != null) {
          e.timer = safeNum(e.timer, def.defaultTimer ?? 2, 1, 99);
          e.maxTimer = safeNum(e.maxTimer, e.timer, 1, 99);
        }
      }
    }
  }
  return s;
}

/**
 * Vertically mirrors a ROWS x COLS grid so row-0-front (player orientation)
 * and row-5-front (enemy orientation) can share 100% identical board rules.
 * Keeps top-left anchor (dr=0, dc=0) intact for 1x2 and 2x2 unified cards.
 */
export function flipGridRows(grid) {
  const out = createEmptyGrid();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r]?.[c];
      if (!cell || cell.isAnchor === false) continue;
      const h = cell.h || 1;
      const w = cell.w || 1;
      const newAnchorR = ROWS - r - h;
      if (newAnchorR < 0 || newAnchorR + h > ROWS || c < 0 || c + w > COLS) continue;
      for (let dr = 0; dr < h; dr++) {
        for (let dc = 0; dc < w; dc++) {
          const copy = { ...cell, dr, dc, isAnchor: dr === 0 && dc === 0 };
          if (h > 1 && copy.state === "attack") {
            copy.isHead = dr === 0 && dc === 0;
          }
          out[newAnchorR + dr][c + dc] = copy;
        }
      }
    }
  }
  return out;
}

/**
 * Generates a balanced, deterministic, anti-auto-match starting army in row-0-front
 * orientation (used for Skirmish presets and Quick Skirmish duels).
 */
export function createSkirmishGrid(seedState, { targetTiles = 14, elites = 1, champions = 0, faction = "south", loadout = null } = {}) {
  const grid = createEmptyGrid();
  const trySpawn = (tier) => {
    const ids = getPoolIdsForTier(tier, { faction, loadout });
    const def = UNIT_TYPES[ids[0]];
    const cols = shuffleWithRng(Array.from({ length: COLS - def.w + 1 }, (_, i) => i), seedState);
    const types = shuffleWithRng(ids, seedState);
    for (const col of cols) {
      const slot = findRearSpawnSlot(grid, col, def.w, def.h);
      if (!slot) continue;
      for (const typeId of types) {
        const trial = cloneState(grid);
        if (!placePlayerUnit(trial, slot.r, slot.c, typeId)) continue;
        compactPlayerGrid(trial);
        if (hasAutoMatch(trial)) continue;
        placePlayerUnit(grid, slot.r, slot.c, typeId);
        compactPlayerGrid(grid);
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < champions; i++) trySpawn("champion");
  for (let i = 0; i < elites; i++) trySpawn("elite");
  let guard = 0;
  while (countOccupiedTiles(grid) < targetTiles && guard++ < 40) {
    if (!trySpawn("core")) break;
  }
  compactPlayerGrid(grid);
  return grid;
}

/**
 * Updates the player's Turn-1 Battle Mode army loadout (choosing which Elite & Champion
 * per color to field) and swaps any matching idle starting Elites/Champions on the board.
 */
export function setPlayerLoadout(state, nextLoadout) {
  const facId = state.playerFaction || "south";
  const ld = normalizeLoadout(nextLoadout, facId);
  state.playerLoadout = ld;
  if (state.player) {
    const swaps = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const u = state.player[r][c];
        if (!u || !u.isAnchor || u.state !== "idle") continue;
        if (u.tier !== "elite" && u.tier !== "champion") continue;
        const targetType = u.tier === "elite" ? ld.elites[u.color] : ld.champions[u.color];
        if (targetType && targetType !== u.typeId && hasOwn(UNIT_TYPES, targetType)) {
          swaps.push({ r, c, uid: u.uid, hp: u.hp, targetType });
        }
      }
    }
    for (const sw of swaps) {
      removeUnitByUid(state.player, sw.uid);
      placePlayerUnit(state.player, sw.r, sw.c, sw.targetType, { uid: sw.uid, hp: sw.hp });
    }
  }
  recalcDamage(state);
  return state;
}

/**
 * Safely switches the equipped Battle Mode artifact (e.g. before Turn 1 actions),
 * adjusting Leaf Plate's +15 Max HP cleanly without double-applying.
 */
export function setBattleArtifact(state, artifactId) {
  const next = hasOwn(ARTIFACTS, artifactId) ? artifactId : "none";
  if (state.artifactHpApplied) {
    const base = state.basePlayerMaxHp || Math.max(20, state.artifact === "leaf_plate" ? state.playerMaxHp - 15 : Math.round(state.playerMaxHp / 0.6));
    if (state.artifact === "leaf_plate") {
      state.playerMaxHp = base;
      state.playerHp = Math.min(base, Math.max(1, state.playerHp - 15));
    } else if (state.artifact === "spider_cloak") {
      const wasFull = state.playerHp >= state.playerMaxHp;
      state.playerMaxHp = base;
      state.playerHp = wasFull ? base : Math.min(base, Math.max(1, state.playerHp));
    }
    state.artifactHpApplied = false;
  }
  state.artifact = next;
  if (state.mode === "battle" && next === "leaf_plate") {
    state.playerMaxHp = (state.basePlayerMaxHp || state.playerMaxHp) + 15;
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 15);
    state.artifactHpApplied = true;
  } else if (state.mode === "battle" && next === "spider_cloak") {
    state.playerMaxHp = Math.max(15, Math.round((state.basePlayerMaxHp || state.playerMaxHp) * 0.7));
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp);
    state.artifactHpApplied = true;
  }
  recalcDamage(state);
  return state;
}

export function setPlayerCommander(state, commanderId) {
  const cmd = getCommander(commanderId, state.playerFaction || "south");
  const nextFaction = hasOwn(FACTIONS, cmd.faction) ? cmd.faction : "south";
  const fac = FACTIONS[nextFaction];
  state.playerCommander = cmd.id;
  state.playerFaction = nextFaction;
  state.playerLoadout = normalizeLoadout(null, nextFaction);
  if (state.player) {
    const colorToCore = Object.create(null);
    for (const id of fac.core) {
      const d = UNIT_TYPES[id];
      if (d) colorToCore[d.color] = id;
    }
    const swaps = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const u = state.player[r][c];
        if (!u || !u.isAnchor || u.state !== "idle") continue;
        let targetType = null;
        if (u.tier === "core") targetType = colorToCore[u.color];
        else if (u.tier === "elite") targetType = state.playerLoadout.elites[u.color];
        else if (u.tier === "champion") targetType = state.playerLoadout.champions[u.color];
        if (targetType && targetType !== u.typeId && hasOwn(UNIT_TYPES, targetType)) {
          swaps.push({ r, c, uid: u.uid, hp: u.hp, targetType });
        }
      }
    }
    for (const sw of swaps) {
      removeUnitByUid(state.player, sw.uid);
      placePlayerUnit(state.player, sw.r, sw.c, sw.targetType, { uid: sw.uid, hp: sw.hp });
    }
  }
  recalcDamage(state);
  return state;
}

export function setEnemyCommander(state, commanderId) {
  if (!state || !isSymmetricDuel(state)) return state;
  const cmd = getCommander(commanderId, state.enemyFaction || "north");
  const nextFaction = cmd.faction || "north";
  const fac = FACTIONS[nextFaction] || FACTIONS.north;
  state.enemyCommander = cmd.id;
  state.enemyFaction = nextFaction;
  state.enemyLoadout = normalizeLoadout(null, nextFaction);
  if (cmd.defaultSpellId && hasOwn(HERO_SPELLS, cmd.defaultSpellId)) {
    state.enemySpellId = cmd.defaultSpellId;
  }
  if (state.enemy) {
    const colorToCore = Object.create(null);
    for (const id of fac.core) {
      const d = UNIT_TYPES[id];
      if (d) colorToCore[d.color] = id;
    }
    const aiGrid = flipGridRows(state.enemy);
    const swaps = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const u = aiGrid[r][c];
        if (!u || !u.isAnchor || u.state !== "idle") continue;
        let targetType = null;
        if (u.tier === "core") targetType = colorToCore[u.color];
        else if (u.tier === "elite") targetType = state.enemyLoadout.elites[u.color];
        else if (u.tier === "champion") targetType = state.enemyLoadout.champions[u.color];
        if (targetType && targetType !== u.typeId && hasOwn(UNIT_TYPES, targetType)) {
          swaps.push({ r, c, uid: u.uid, hp: u.hp, targetType });
        }
      }
    }
    for (const sw of swaps) {
      removeUnitByUid(aiGrid, sw.uid);
      placePlayerUnit(aiGrid, sw.r, sw.c, sw.targetType, { uid: sw.uid, hp: sw.hp });
    }
    recalcDamage({ mode: "battle", player: aiGrid, artifact: state.enemyArtifact || "none" });
    state.enemy = flipGridRows(aiGrid);
  }
  return state;
}

export function setHeroSpell(state, spellId) {
  state.heroSpellId = hasOwn(HERO_SPELLS, spellId) ? spellId : "smite";
  return state;
}

export function addPlayerMp(state, baseAmount) {
  if (!state || state.mode !== "battle" || baseAmount <= 0) return 0;
  const mult = state.artifact === "crown_of_elrath" ? 1.5 : 1;
  const gain = Math.round(baseAmount * mult);
  const maxMp = state.playerMaxMp ?? 100;
  const before = state.playerMp ?? 0;
  state.playerMp = Math.min(maxMp, before + gain);
  return state.playerMp - before;
}

export function addEnemyMp(state, baseAmount) {
  if (!state || state.mode !== "battle" || !isSymmetricDuel(state) || baseAmount <= 0) return 0;
  const mult = state.enemyArtifact === "crown_of_elrath" ? 1.5 : 1;
  const gain = Math.round(baseAmount * mult);
  const maxMp = state.enemyMaxMp ?? 100;
  const before = state.enemyMp ?? 0;
  state.enemyMp = Math.min(maxMp, before + gain);
  return state.enemyMp - before;
}

/**
 * Unified Hero HP damage handler supporting Mana Shield (2 MP absorbs 1 HP)
 * and Revive Flame (survive lethal once at 10 HP & haste all friendly charges -1T).
 */
function applyHeroDamage(state, targetSide, rawDmg) {
  const dmg = Math.max(0, Math.round(rawDmg || 0));
  if (dmg <= 0) return { hpLost: 0, mpAbsorbed: 0, revived: false, notes: [] };
  const isPlayer = targetSide === "player";
  const art = isPlayer ? state.artifact : state.enemyArtifact;
  const notes = [];
  let rem = dmg;
  let mpAbsorbed = 0;

  if (state.mode === "battle" && art === "mana_shield") {
    const curMp = isPlayer ? (state.playerMp ?? 0) : (state.enemyMp ?? 0);
    // Diverts up to 35% of each Hero hit (max 6 DMG/hit) into MP at 4 MP per 1 DMG blocked;
    // big fused/Champion strikes punch right through while draining the defender's spell gauge.
    const maxDivert = Math.min(6, Math.floor(rem * 0.35));
    const blockable = Math.min(maxDivert, Math.floor(curMp / 4));
    if (blockable > 0) {
      mpAbsorbed = blockable;
      const mpSpent = blockable * 4;
      if (isPlayer) state.playerMp = Math.max(0, curMp - mpSpent);
      else state.enemyMp = Math.max(0, curMp - mpSpent);
      rem -= blockable;
      notes.push(`${isPlayer ? "" : "AI "}Mana Shield blocked ${blockable} (-${mpSpent} MP)`);
    }
  }

  let hpLost = 0;
  let revived = false;
  if (rem > 0) {
    const curHp = isPlayer ? (state.playerHp ?? 50) : (state.enemyHp ?? 50);
    const nextHp = Math.max(0, curHp - rem);
    hpLost = curHp - nextHp;
    if (isPlayer) state.playerHp = nextHp;
    else state.enemyHp = nextHp;

    const reviveAlreadyUsed = isPlayer ? state.reviveUsed : state.enemyReviveUsed;
    if (state.mode === "battle" && art === "revive_flame" && nextHp <= 0 && !reviveAlreadyUsed) {
      revived = true;
      const maxHp = isPlayer ? (state.playerMaxHp ?? 50) : (state.enemyMaxHp ?? 50);
      const restoreHp = Math.min(maxHp, 15);
      if (isPlayer) {
        state.reviveUsed = true;
        state.playerHp = restoreHp;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const u = state.player[r][c];
            if (u && u.state === "attack" && (u.turnsLeft ?? 0) > 1) u.turnsLeft -= 1;
          }
        }
        recalcDamage(state);
      } else {
        state.enemyReviveUsed = true;
        state.enemyHp = restoreHp;
        const aiGrid = flipGridRows(state.enemy);
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const u = aiGrid[r][c];
            if (u && u.state === "attack" && (u.turnsLeft ?? 0) > 1) u.turnsLeft -= 1;
          }
        }
        recalcDamage({ mode: "battle", player: aiGrid, artifact: state.enemyArtifact || "none" });
        state.enemy = flipGridRows(aiGrid);
      }
      notes.push(`🔥 ${isPlayer ? "" : "AI "}Revive Flame! Survived at ${restoreHp} HP (-1⏳ charges)`);
    }
  }
  return { hpLost, mpAbsorbed, revived, notes };
}

/**
 * Commander Wall Trait: Arch-Sovereign Malakor's Soul Siphon (Battle Mode only).
 * Whenever a faction wall segment is destroyed, that commander siphons +4 MP.
 */
function triggerWallBrokenTrait(state, ownerSide, brokenCount) {
  if (!state || state.mode !== "battle" || brokenCount <= 0) return { mpGained: 0, label: "" };
  const cmd = ownerSide === "enemy"
    ? getCommander(state.enemyCommander, state.enemyFaction)
    : getCommander(state.playerCommander, state.playerFaction);
  if (cmd.wallTrait !== "soul_siphon") return { mpGained: 0, label: "" };
  const baseMp = brokenCount * 4;
  const mpGained = ownerSide === "enemy"
    ? addEnemyMp(state, baseMp)
    : addPlayerMp(state, baseMp);
  return { mpGained, label: cmd.wallTraitLabel || "Soul Siphon" };
}

/**
 * Commander Wall Trait: Archmage Zarek's Arcane Conduit (Battle Mode only).
 * Whenever an enemy attack damages a Runic Aegis wall, Zarek channels +5 MP.
 */
function triggerWallHitTrait(state, ownerSide, hitCount) {
  if (!state || state.mode !== "battle" || hitCount <= 0) return { mpGained: 0, label: "" };
  const cmd = ownerSide === "enemy"
    ? getCommander(state.enemyCommander, state.enemyFaction)
    : getCommander(state.playerCommander, state.playerFaction);
  if (cmd.wallTrait !== "arcane_conduit") return { mpGained: 0, label: "" };
  const baseMp = hitCount * 4;
  const mpGained = ownerSide === "enemy"
    ? addEnemyMp(state, baseMp)
    : addPlayerMp(state, baseMp);
  return { mpGained, label: cmd.wallTraitLabel || "Arcane Conduit" };
}

function countColorFormations(grid, color) {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor && u.color === color) count++;
    }
  }
  return count;
}

/**
 * Places an enemy unit (1x1 E / Wall, 1x2 EE, or 2x2 EC) with top-left anchor at (r, c).
 * Returns true if placed, false if out of bounds or blocked.
 */
export function placeEnemyUnit(grid, r, c, typeId = "E", extra = {}) {
  if (!Number.isInteger(r) || !Number.isInteger(c)) return false;
  const def = hasOwn(UNIT_TYPES, typeId) ? UNIT_TYPES[typeId] : UNIT_TYPES.E;
  if (r < 0 || c < 0 || r + def.h > ROWS || c + def.w > COLS) return false;

  for (let dr = 0; dr < def.h; dr++) {
    for (let dc = 0; dc < def.w; dc++) {
      if (grid[r + dr][c + dc]) return false;
    }
  }

  const uid = extra.uid || nextUid();
  const isWall = Boolean(extra.isWall);
  const hp = safeNum(extra.hp, def.defaultHp ?? 9, 1, 9999);
  const atk = isWall ? 0 : safeNum(extra.atk, def.defaultAtk ?? 6, 0, 999);
  const timer = (!isWall && extra.timer != null) ? safeNum(extra.timer, def.defaultTimer ?? 2, 1, 99) : undefined;
  const maxTimer = timer != null ? safeNum(extra.maxTimer, timer, 1, 99) : undefined;

  for (let dr = 0; dr < def.h; dr++) {
    for (let dc = 0; dc < def.w; dc++) {
      const cell = {
        uid,
        typeId: def.id,
        color: "E",
        tier: def.tier,
        w: def.w,
        h: def.h,
        dr,
        dc,
        isAnchor: dr === 0 && dc === 0,
        hp
      };
      if (isWall) {
        cell.isWall = true;
      } else {
        cell.atk = atk;
        if (timer != null) {
          cell.timer = timer;
          cell.maxTimer = maxTimer;
        }
      }
      grid[r + dr][c + dc] = cell;
    }
  }
  return true;
}

function setEnemyUnitFields(enemyGrid, uid, patch) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = enemyGrid[r][c];
      if (cell && cell.uid === uid) Object.assign(cell, patch);
    }
  }
}

function getEnemyUnitAnchor(enemyGrid, r, c) {
  const cell = enemyGrid[r]?.[c];
  if (!cell) return null;
  if (cell.isAnchor !== false) return cell;
  const ar = r - (cell.dr || 0);
  const ac = c - (cell.dc || 0);
  return enemyGrid[ar]?.[ac] || cell;
}

function applyEnemyDamage(enemyGrid, r, c, dmg, { battleMode = false, goldenRoots = false } = {}) {
  const target = getEnemyUnitAnchor(enemyGrid, r, c);
  if (!target) return { dealt: 0, killed: false, target: null, shatteredIdle: false, regrew: false };

  // Special Conditional Battle Objectives & Obstacles (Act VII)
  if (target.typeId === "OBJ_CART" || target.isHostage) {
    return { dealt: 1, killed: false, target, shatteredIdle: false, regrew: false, hitHostage: true };
  }
  if (target.typeId === "OBJ_ARMOR" || target.typeId === "OBJ_PILLAR" || target.isInvulnerable || target.isObstacle) {
    return { dealt: dmg, killed: false, target, shatteredIdle: false, regrew: false, deflected: true };
  }
  if (target.typeId === "OBJ_CORE" || target.isWeakSpot) {
    return { dealt: dmg, killed: false, target, shatteredIdle: false, regrew: false, weakSpotDmg: dmg };
  }

  // Skirmish AI Attack Formation: uses current ramped `dmg` as its HP pool
  if (target.state === "attack") {
    const fid = target.formationId;
    const curPow = target.dmg || 1;
    const dealt = Math.min(curPow, dmg);
    if (dealt >= curPow) {
      for (let rr = 0; rr < ROWS; rr++) {
        for (let cc = 0; cc < COLS; cc++) {
          if (enemyGrid[rr][cc]?.formationId === fid) enemyGrid[rr][cc] = null;
        }
      }
      return { dealt, killed: true, target, shatteredIdle: false };
    }
    for (let rr = 0; rr < ROWS; rr++) {
      for (let cc = 0; cc < COLS; cc++) {
        const tile = enemyGrid[rr][cc];
        if (tile && tile.formationId === fid) {
          if (UNIT_TYPES[tile.typeId]?.trait === "reckless_cleave" || UNIT_TYPES[tile.typeId]?.trait === "feral_blitz") {
            const fury = UNIT_TYPES[tile.typeId]?.trait === "feral_blitz" ? 8 : 6;
            tile.bonusDmg = (tile.bonusDmg || 0) + fury;
            tile.dmg = Math.max(1, (tile.dmg || 1) + fury);
            if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg + fury);
          } else {
            tile.dmgPenalty = (tile.dmgPenalty || 0) + dealt;
            tile.dmg = Math.max(1, (tile.dmg || 1) - dealt);
            if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg - dealt);
          }
        }
      }
    }
    return { dealt, killed: false, target, shatteredIdle: false };
  }

  // Skirmish AI Idle unit: ALWAYS dies when struck, while absorbing up to its full HP pool
  // (Core 4 HP, Elite 12 HP, Champion 24 HP) so weaker attacks do NOT strike through!
  if (target.state === "idle") {
    const curHp = target.hp ?? (IDLE_UNIT_HP[target.tier] ?? 4);
    const dealt = Math.min(curHp, dmg);
    if (target.uid) removeUnitByUid(enemyGrid, target.uid);
    else enemyGrid[r][c] = null;
    return { dealt, killed: true, target, shatteredIdle: true };
  }

  // Wall or static Enemy
  const curHp = target.hp ?? 9;
  const dealt = Math.min(curHp, dmg);
  const newHp = curHp - dealt;
  if (newHp <= 0) {
    if (battleMode && goldenRoots && target.state === "wall" && !target.rootsRevived) {
      const patch = { hp: 4, wallTier: 1, rootsRevived: true };
      if (target.uid) setEnemyUnitFields(enemyGrid, target.uid, patch);
      else Object.assign(target, patch);
      return { dealt, killed: false, target, shatteredIdle: false, regrew: true };
    }
    if (target.uid) removeUnitByUid(enemyGrid, target.uid);
    else enemyGrid[r][c] = null;
    return { dealt, killed: true, target, shatteredIdle: false, regrew: false };
  }
  const patch = { hp: newHp };
  if (target.state === "wall") {
    patch.wallTier = computeWallTier(newHp, target.wallBaseHp || WALL_BASE_HP);
  }
  if (target.uid) setEnemyUnitFields(enemyGrid, target.uid, patch);
  else Object.assign(target, patch);
  return { dealt, killed: false, target, shatteredIdle: false, regrew: false };
}

/**
 * Places a player unit (1x1, 1x2, or 2x2) with its top-left anchor at (r, c).
 * Returns true if placed, false if out of bounds or blocked.
 */
export function placePlayerUnit(grid, r, c, typeId, extra = {}, customUnits = null) {
  if (!Number.isInteger(r) || !Number.isInteger(c)) return false;
  let def = getUnitDef(typeId, customUnits || extra.customUnits);
  if (!def && extra && extra.color && extra.tier && extra.w && extra.h) {
    def = { id: typeId, color: extra.color, tier: extra.tier, w: extra.w, h: extra.h };
  }
  if (!def) return false;
  if (r < 0 || c < 0 || r + def.h > ROWS || c + def.w > COLS) return false;

  for (let dr = 0; dr < def.h; dr++) {
    for (let dc = 0; dc < def.w; dc++) {
      if (grid[r + dr][c + dc]) return false;
    }
  }

  const uid = extra.uid || nextUid();
  for (let dr = 0; dr < def.h; dr++) {
    for (let dc = 0; dc < def.w; dc++) {
      const tile = {
        ...extra,
        uid,
        typeId: def.id,
        color: def.color,
        tier: def.tier,
        w: def.w,
        h: def.h,
        dr,
        dc,
        isAnchor: dr === 0 && dc === 0,
        state: extra.state || "idle"
      };
      if (extra.isHead !== undefined) {
        tile.isHead = Boolean(extra.isHead) && dr === 0 && dc === 0;
      }
      grid[r + dr][c + dc] = tile;
    }
  }
  return true;
}

export function removeUnitByUid(grid, uid) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r][c]?.uid === uid) grid[r][c] = null;
    }
  }
}

function getAllUnits(grid) {
  const units = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      if (cell && cell.isAnchor) {
        units.push({ r, c, cell });
      }
    }
  }
  return units;
}

/**
 * Compacts all units (including 1x2 and 2x2) toward row 0 in priority order:
 * Walls -> Attack Formations -> Idle units.
 */
export function compactPlayerGrid(grid) {
  const priority = { wall: 0, attack: 1, idle: 2 };
  const allUnits = getAllUnits(grid);
  const obstacles = allUnits.filter(({ cell }) => cell.state === "obstacle" || cell.typeId === "OBJ_PILLAR");
  const units = allUnits
    .filter(({ cell }) => cell.state !== "obstacle" && cell.typeId !== "OBJ_PILLAR")
    .sort((a, b) => {
      const pDiff = (priority[a.cell.state] ?? 2) - (priority[b.cell.state] ?? 2);
      if (pDiff !== 0) return pDiff;
      if (a.r !== b.r) return a.r - b.r;
      return a.c - b.c;
    });

  // Clear grid, anchor immovable terrain obstacles first, then slide movable units forward
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) grid[r][c] = null;
  }
  for (const { r, c, cell } of obstacles) {
    placePlayerUnit(grid, r, c, cell.typeId, {
      uid: cell.uid,
      state: "obstacle",
      isObstacle: true,
      hp: cell.hp ?? 999
    });
  }

  const canFitAt = (r0, c0, w, h) => {
    if (r0 < 0 || c0 < 0 || r0 + h > ROWS || c0 + w > COLS) return false;
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        if (grid[r0 + dr][c0 + dc]) return false;
      }
    }
    return true;
  };

  for (const { r: origR, c, cell } of units) {
    let targetR;
    let targetC = c;
    if (obstacles.length > 0) {
      // Slide upward from origR (or frontmost open slot before any obstacle behind origR)
      let highestObsAbove = -1;
      for (let dc = 0; dc < cell.w; dc++) {
        for (let rr = Math.min(origR, ROWS - 1); rr >= 0; rr--) {
          const cur = grid[rr][c + dc];
          if (cur && (cur.state === "obstacle" || cur.typeId === "OBJ_PILLAR")) {
            if (rr > highestObsAbove) highestObsAbove = rr;
            break;
          }
        }
      }
      targetR = -1;
      for (let tryR = highestObsAbove + 1; tryR <= ROWS - cell.h; tryR++) {
        if (canFitAt(tryR, c, cell.w, cell.h)) {
          targetR = tryR;
          break;
        }
      }
      if (targetR === -1) targetR = ROWS; // trigger overflow safety below
    } else {
      let lastBlockingR = -1;
      for (let dc = 0; dc < cell.w; dc++) {
        for (let r = ROWS - 1; r >= 0; r--) {
          if (grid[r][c + dc]) {
            if (r > lastBlockingR) lastBlockingR = r;
            break;
          }
        }
      }
      targetR = lastBlockingR + 1;
    }
    // Overflow safety: if a shifted 2x2 Champion pushed trailing units past ROWS,
    // place into the frontmost open slot in the same column (or nearest open column)
    // rather than silently deleting units from the board.
    if (targetR + cell.h > ROWS) {
      targetR = -1;
      for (let r = 0; r <= ROWS - cell.h; r++) {
        if (canFitAt(r, c, cell.w, cell.h)) { targetR = r; break; }
      }
      if (targetR === -1) {
        for (let dist = 1; dist < COLS && targetR === -1; dist++) {
          for (const tryC of [c - dist, c + dist]) {
            if (tryC < 0 || tryC + cell.w > COLS) continue;
            for (let r = 0; r <= ROWS - cell.h; r++) {
              if (canFitAt(r, tryC, cell.w, cell.h)) { targetR = r; targetC = tryC; break; }
            }
            if (targetR !== -1) break;
          }
        }
      }
    }
    if (targetR !== -1 && targetR + cell.h <= ROWS) {
      placePlayerUnit(grid, targetR, targetC, cell.typeId, {
        uid: cell.uid,
        color: cell.color,
        tier: cell.tier,
        w: cell.w,
        h: cell.h,
        state: cell.state,
        hp: cell.hp,
        maxHp: cell.maxHp,
        wallTier: cell.wallTier,
        wallBaseHp: cell.wallBaseHp,
        rootsRevived: cell.rootsRevived,
        formationId: cell.formationId,
        isHead: cell.isHead,
        fusionCount: cell.fusionCount,
        turnsLeft: cell.turnsLeft,
        chargeTotal: cell.chargeTotal,
        dmgPenalty: cell.dmgPenalty,
        bonusDmg: cell.bonusDmg,
        dmg: cell.dmg,
        fullDmg: cell.fullDmg
      });
    }
  }
}

export function recalcDamage(state) {
  const isBattle = state.mode === "battle";
  const linkCounts = new Map();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor) {
        // Authentic Clash of Heroes Same-Turn Sync Linking in Battle Mode:
        // formations link only with same-color formations sharing the same remaining charge turns.
        // 1-Turn Puzzles fire everything at once, so all same-color formations link.
        const key = isBattle ? `${u.color}_${u.turnsLeft ?? 0}` : u.color;
        linkCounts.set(key, (linkCounts.get(key) || 0) + 1);
      }
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack") {
        const def = getUnitDef(u.typeId, state.customUnits) || UNIT_TYPES[u.color];
        const key = isBattle ? `${u.color}_${u.turnsLeft ?? 0}` : u.color;
        const extra = Math.max(0, (linkCounts.get(key) || 1) - 1);
        const baseLinkBonus = def.trait === "link_mastery" ? 5 : 3;
        const linkBonus = (isBattle && state.artifact === "scimitar") ? baseLinkBonus * 2 : baseLinkBonus;
        const mult = u.fusionCount || 1;
        const penalty = u.dmgPenalty || 0;
        const bonus = u.bonusDmg || 0;
        const bloodFury = (isBattle && (def.trait === "blood_fury" || def.trait === "blood_charge") && (state.playerHp ?? 50) <= (state.playerMaxHp ?? 50) * 0.65) ? 5 : 0;
        let raw = def.baseDmg * mult + extra * linkBonus + bonus + bloodFury;
        if (isBattle && state.artifact === "doubling_cape" && mult > 1) {
          raw = Math.round(raw * 1.25);
        }
        if (isBattle && state.artifact === "spider_cloak") {
          raw = Math.round(raw * 1.35);
        }
        const fullDmg = Math.max(1, raw - penalty);
        u.fullDmg = fullDmg;

        const chargeTotal = u.chargeTotal ?? def.charge ?? 1;
        const turnsLeft = u.turnsLeft ?? 0;
        if (isBattle && chargeTotal >= 2 && turnsLeft > 0) {
          const progress = Math.max(0, Math.min(1, 1 - (turnsLeft / chargeTotal)));
          const rampFloor = (def.trait === "bulwark" || def.trait === "bulwark_ward" || def.trait === "war_chant") ? 0.75 : 0.50;
          const rampFactor = rampFloor + (1 - rampFloor) * progress;
          u.dmg = Math.max(1, Math.round(raw * rampFactor) - penalty);
        } else {
          u.dmg = fullDmg;
        }
      }
    }
  }
}

export function computeWallTier(hp, baseHp = WALL_BASE_HP) {
  const base = Math.max(1, baseHp || WALL_BASE_HP);
  let tier = 1;
  let cap = base;
  while (hp > cap && tier < 5) {
    tier++;
    cap *= 2;
  }
  return tier;
}

function checkWallFusion(state, steps, captureSnapshots = true) {
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS - 1; r++) {
      const front = state.player[r][c];
      const rear = state.player[r + 1][c];
      if (!front || !rear) continue;
      if (front.state !== "wall" || rear.state !== "wall") continue;
      const frontTier = front.wallTier || computeWallTier(front.hp || WALL_BASE_HP, front.wallBaseHp || WALL_BASE_HP);
      const rearTier = rear.wallTier || computeWallTier(rear.hp || WALL_BASE_HP, rear.wallBaseHp || WALL_BASE_HP);
      // Standardized walls fuse in a cascading manner whenever stacked walls share the same tier
      if (frontTier !== rearTier) continue;

      const baseHp = Math.min(front.wallBaseHp || WALL_BASE_HP, rear.wallBaseHp || WALL_BASE_HP);
      const frontMax = front.maxHp ?? front.hp ?? baseHp;
      const rearMax = rear.maxHp ?? rear.hp ?? baseHp;
      front.hp = (front.hp || 0) + (rear.hp || 0);
      front.maxHp = Math.max(front.hp, frontMax + rearMax);
      front.wallBaseHp = baseHp;
      front.wallTier = Math.min(frontTier + 1, computeWallTier(front.hp, baseHp));
      state.player[r + 1][c] = null;

      compactPlayerGrid(state.player);
      const roman = ["I", "II", "III", "IV", "V"];
      const tierLabel = roman[Math.min(roman.length - 1, (front.wallTier || 1) - 1)];
      const upgraded = front.wallTier > frontTier;

      // Commander Wall Trait: Marshal Velerie's Fortify Aura (Battle Mode only)
      // Upgrading a wall to Tier II+ grants +2 HP to orthogonally adjacent friendly walls
      // without changing their current tier (so adjacent stacked walls still fuse cleanly).
      const fortifiedCells = [];
      const commander = getCommander(state.playerCommander, state.playerFaction);
      if (state.mode === "battle" && upgraded && front.wallTier >= 2 && commander.wallTrait === "fortify_aura") {
        // Locate front wall's post-compaction row in column c
        let anchorR = r;
        for (let rr = 0; rr < ROWS; rr++) {
          if (state.player[rr][c]?.uid === front.uid) { anchorR = rr; break; }
        }
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const [dr, dc] of dirs) {
          const nr = anchorR + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
          const neighbor = state.player[nr][nc];
          if (!neighbor || neighbor.state !== "wall") continue;
          neighbor.hp = (neighbor.hp || WALL_BASE_HP) + 2;
          neighbor.maxHp = Math.max(neighbor.maxHp || 0, neighbor.hp);
          fortifiedCells.push({ r: nr, c: nc, hp: neighbor.hp });
        }
      }

      const auraNote = fortifiedCells.length > 0
        ? ` [${commander.wallTraitLabel}: +2 HP to ${fortifiedCells.length} adjacent wall${fortifiedCells.length === 1 ? "" : "s"}!]`
        : "";
      steps.push({
        type: "wall_fuse",
        r,
        c,
        color: front.color,
        hp: front.hp,
        wallTier: front.wallTier,
        upgraded,
        fortifiedCells,
        snapshot: captureSnapshots ? cloneState(state) : null,
        text: (upgraded
          ? `Wall Upgraded to Tier ${tierLabel} (${front.hp} HP) in Col ${c + 1}!`
          : `Walls merged into ${front.hp} HP (Tier ${tierLabel}) in Col ${c + 1}!`) + auraNote
      });
      return true;
    }
  }
  return false;
}

function checkFusion(state, steps, captureSnapshots = true) {
  for (let c = 0; c < COLS; c++) {
    const colFormations = [];
    for (let r = 0; r < ROWS; r++) {
      const u = state.player[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor) {
        colFormations.push({ headRow: r, formationId: u.formationId, typeId: u.typeId, color: u.color, w: u.w });
      }
    }

    for (let i = 0; i < colFormations.length - 1; i++) {
      const front = colFormations[i];
      const rear = colFormations[i + 1];
      if (front.typeId !== rear.typeId) continue;

      // Ensure `rear` sits directly behind `front` with NO intervening units in ANY column of its width
      let frontMaxR = front.headRow;
      for (let rr = front.headRow; rr < ROWS; rr++) {
        if (state.player[rr][c]?.formationId === front.formationId) frontMaxR = rr;
      }
      if (rear.headRow !== frontMaxR + 1) continue;
      let blocked = false;
      for (let dc = 0; dc < front.w; dc++) {
        const expectedRear = state.player[rear.headRow][c + dc];
        const expectedFront = state.player[frontMaxR][c + dc];
        if (!expectedRear || expectedRear.formationId !== rear.formationId ||
            !expectedFront || expectedFront.formationId !== front.formationId) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const frontHead = state.player[front.headRow][c];
      const rearHead = state.player[rear.headRow][c];
      const newFusionCount = (frontHead.fusionCount || 1) + (rearHead.fusionCount || 1);
      const frontDef = getUnitDef(front.typeId, state.customUnits) || UNIT_TYPES[front.color];
      const rearDef = getUnitDef(rear.typeId, state.customUnits) || UNIT_TYPES[rear.color];
      const minTurnsLeft = Math.min(
        frontHead.turnsLeft ?? frontDef.charge ?? 1,
        rearHead.turnsLeft ?? rearDef.charge ?? 1
      );
      const fusedChargeTotal = Math.max(
        minTurnsLeft,
        frontHead.chargeTotal ?? frontDef.charge ?? 1
      );
      const combinedPenalty = (frontHead.dmgPenalty || 0) + (rearHead.dmgPenalty || 0);

      for (let r = 0; r < ROWS; r++) {
        for (let cc = 0; cc < COLS; cc++) {
          const u = state.player[r][cc];
          if (!u) continue;
          if (u.formationId === front.formationId) {
            u.fusionCount = newFusionCount;
            u.turnsLeft = minTurnsLeft;
            u.chargeTotal = fusedChargeTotal;
            u.dmgPenalty = combinedPenalty;
          } else if (u.formationId === rear.formationId) {
            state.player[r][cc] = null;
          }
        }
      }

      compactPlayerGrid(state.player);
      recalcDamage(state);
      steps.push({
        type: "fusion",
        col: c,
        frontRow: front.headRow,
        rearRow: rear.headRow,
        frontFormationId: front.formationId,
        rearFormationId: rear.formationId,
        fusionCount: newFusionCount,
        color: front.color,
        snapshot: captureSnapshots ? cloneState(state) : null,
        text: `FUSION x${newFusionCount}! ${frontDef.name} merged in Col ${c + 1}!`
      });
      return true;
    }
  }
  return false;
}

export function resolveBoard(state, actionType, { captureSnapshots = true, dismissCol = null, dismissedIdle = false } = {}) {
  const steps = [];
  let formationsCreated = 0;
  let nextFormationId = state.nextFormationId || 1;

  compactPlayerGrid(state.player);
  steps.push({ type: "compact", snapshot: captureSnapshots ? cloneState(state) : null, text: "Units slide forward." });

  let changed = true;
  let resolveGuard = 0;
  while (changed && resolveGuard++ < 64) {
    changed = false;

    // SIMULTANEOUS PASS: Detect all Walls, Champions, Elites, and Core Attacks on the
    // current compacted grid BEFORE converting or consuming any shared tiles.
    // This allows overlapping L/T-shapes (e.g. Wall + Attack/Elite/Champion or
    // Core Attack + Champion) to form together cleanly from a single move or dismiss!
    const detectedWalls = [];
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        const start = state.player[r][c];
        if (!start || start.state !== "idle" || start.tier !== "core") {
          c++;
          continue;
        }
        let end = c + 1;
        while (
          end < COLS &&
          state.player[r][end] &&
          state.player[r][end].state === "idle" &&
          state.player[r][end].tier === "core" &&
          state.player[r][end].color === start.color
        ) {
          end++;
        }
        if (end - c >= 3) {
          detectedWalls.push({ r, startCol: c, endCol: end, color: start.color, typeId: start.typeId });
        }
        c = end;
      }
    }

    const detectedChamps = [];
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c <= COLS - 2; c++) {
        const ch = state.player[r][c];
        if (!ch || !ch.isAnchor || ch.state !== "idle" || ch.tier !== "champion") continue;
        const reqCoords = [
          [r + 2, c], [r + 3, c],
          [r + 2, c + 1], [r + 3, c + 1]
        ];
        if (reqCoords.every(([rr, cc]) => {
          const u = state.player[rr][cc];
          return u && u.state === "idle" && u.tier === "core" && u.color === ch.color;
        })) {
          detectedChamps.push({ r, c, typeId: ch.typeId, color: ch.color, reqCoords });
        }
      }
    }

    const detectedElites = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 4; r++) {
        const el = state.player[r][c];
        if (!el || !el.isAnchor || el.state !== "idle" || el.tier !== "elite") continue;
        const reqCoords = [[r + 2, c], [r + 3, c]];
        if (reqCoords.every(([rr, cc]) => {
          const u = state.player[rr][cc];
          return u && u.state === "idle" && u.tier === "core" && u.color === el.color;
        })) {
          detectedElites.push({ r, c, typeId: el.typeId, color: el.color, reqCoords });
        }
      }
    }

    const detectedCoreAttacks = [];
    for (let c = 0; c < COLS; c++) {
      let r = 0;
      while (r <= ROWS - 3) {
        const a = state.player[r][c];
        const b = state.player[r + 1][c];
        const d = state.player[r + 2][c];
        if (
          a && b && d &&
          a.state === "idle" && b.state === "idle" && d.state === "idle" &&
          a.tier === "core" && b.tier === "core" && d.tier === "core" &&
          a.color === b.color && b.color === d.color
        ) {
          detectedCoreAttacks.push({
            r,
            c,
            typeId: a.typeId,
            color: a.color,
            coords: [[r, c], [r + 1, c], [r + 2, c]]
          });
          r += 3;
        } else {
          r++;
        }
      }
    }

    const hasSimultaneousMatches =
      detectedWalls.length > 0 ||
      detectedChamps.length > 0 ||
      detectedElites.length > 0 ||
      detectedCoreAttacks.length > 0;

    if (hasSimultaneousMatches) {
      changed = true;
      const coordKey = (rr, cc) => `${rr}_${cc}`;
      const claimedByCoreAttack = new Set();
      const claimedByWall = new Set();
      const toConsume = new Set();
      const extraWallsToSpawn = [];
      const pendingEvents = [];

      // 1. Convert Core Vertical Attacks in-place
      for (const atk of detectedCoreAttacks) {
        const fid = nextFormationId++;
        const def = getUnitDef(atk.typeId, state.customUnits) || UNIT_TYPES[atk.color];
        atk.coords.forEach(([rr, cc], idx) => {
          const u = state.player[rr][cc];
          if (!u) return;
          u.state = "attack";
          u.formationId = fid;
          u.isHead = idx === 0;
          u.fusionCount = 1;
          u.turnsLeft = def.charge;
          u.chargeTotal = def.charge;
          u.dmgPenalty = 0;
          u.dmg = def.baseDmg;
          claimedByCoreAttack.add(coordKey(rr, cc));
        });
        formationsCreated++;
        pendingEvents.push({
          type: "attack",
          tier: "core",
          color: atk.color,
          col: atk.c,
          formationId: fid,
          turnsLeft: def.charge,
          text: `${def.name} Formation locked in Col ${atk.c + 1}!`
        });
      }

      // 2. Activate Champions & queue their 4 core activation tiles for consumption
      for (const ch of detectedChamps) {
        const fid = nextFormationId++;
        const def = getUnitDef(ch.typeId, state.customUnits) || UNIT_TYPES[ch.color];
        for (let dr = 0; dr < 2; dr++) {
          for (let dc = 0; dc < 2; dc++) {
            const tile = state.player[ch.r + dr][ch.c + dc];
            if (!tile) continue;
            tile.state = "attack";
            tile.formationId = fid;
            tile.isHead = dr === 0 && dc === 0;
            tile.fusionCount = 1;
            tile.turnsLeft = def.charge;
            tile.chargeTotal = def.charge;
            tile.dmgPenalty = 0;
            tile.dmg = def.baseDmg;
          }
        }
        ch.reqCoords.forEach(([rr, cc]) => toConsume.add(coordKey(rr, cc)));
        formationsCreated++;
        pendingEvents.push({
          type: "attack",
          tier: "champion",
          color: ch.color,
          col: ch.c,
          formationId: fid,
          turnsLeft: def.charge,
          text: `CHAMPION ${def.name} charging (${def.charge}T) in Cols ${ch.c + 1}-${ch.c + 2}!`
        });
      }

      // 3. Activate Elites & queue their 2 core activation tiles for consumption
      for (const el of detectedElites) {
        const fid = nextFormationId++;
        const def = getUnitDef(el.typeId, state.customUnits) || UNIT_TYPES[el.color];
        const swiftReduce = (state.mode === "battle" && state.artifact === "swift_boots") ? 1 : 0;
        const chargeTurns = Math.max(2, def.charge - swiftReduce);
        for (let dr = 0; dr < 2; dr++) {
          const tile = state.player[el.r + dr][el.c];
          if (!tile) continue;
          tile.state = "attack";
          tile.formationId = fid;
          tile.isHead = dr === 0;
          tile.fusionCount = 1;
          tile.turnsLeft = chargeTurns;
          tile.chargeTotal = chargeTurns;
          tile.dmgPenalty = 0;
          tile.dmg = def.baseDmg;
        }
        el.reqCoords.forEach(([rr, cc]) => toConsume.add(coordKey(rr, cc)));
        formationsCreated++;
        pendingEvents.push({
          type: "attack",
          tier: "elite",
          color: el.color,
          col: el.c,
          formationId: fid,
          turnsLeft: chargeTurns,
          text: `ELITE ${def.name} charging (${chargeTurns}T) in Col ${el.c + 1}!`
        });
      }

      // 4. Convert Horizontal Walls (standardized base HP across all Core units)
      const leafBonus = (state.mode === "battle" && state.artifact === "leaf_plate") ? 4 : 0;
      for (const wall of detectedWalls) {
        const wallHp = WALL_BASE_HP + leafBonus;
        const len = wall.endCol - wall.startCol;
        for (let k = wall.startCol; k < wall.endCol; k++) {
          const key = coordKey(wall.r, k);
          if (claimedByCoreAttack.has(key)) {
            extraWallsToSpawn.push({ col: k, typeId: wall.typeId, wallHp });
          } else {
            const tile = state.player[wall.r][k];
            if (tile) {
              tile.state = "wall";
              tile.hp = wallHp;
              tile.maxHp = wallHp;
              tile.wallBaseHp = wallHp;
              tile.wallTier = 1;
              claimedByWall.add(key);
            }
          }
        }
        formationsCreated++;
        pendingEvents.unshift({
          type: "wall",
          color: wall.color,
          text: `Wall formed (${len} segment${len === 1 ? "" : "s"}, ${wallHp} HP each)!`
        });
      }

      // 5. Clear Elite/Champion activation tiles that were NOT claimed by a simultaneous
      //    Core Attack or Wall
      for (const key of toConsume) {
        if (claimedByCoreAttack.has(key) || claimedByWall.has(key)) continue;
        const [rr, cc] = key.split("_").map(Number);
        state.player[rr][cc] = null;
      }

      // 6. Spawn any shared Wall+CoreAttack wall segments into open slots in their column
      for (const ew of extraWallsToSpawn) {
        let openR = -1;
        for (let rr = ROWS - 1; rr >= 0; rr--) {
          if (!state.player[rr][ew.col]) {
            openR = rr;
            break;
          }
        }
        if (openR !== -1) {
          placePlayerUnit(state.player, openR, ew.col, ew.typeId, {
            state: "wall",
            hp: ew.wallHp,
            maxHp: ew.wallHp,
            wallBaseHp: ew.wallHp,
            wallTier: 1
          });
        }
      }

      // 7. Compact, recalculate damage, and emit animation steps
      compactPlayerGrid(state.player);
      recalcDamage(state);

      for (const ev of pendingEvents) {
        if (ev.type === "wall") {
          steps.push({
            type: "wall",
            color: ev.color,
            snapshot: captureSnapshots ? cloneState(state) : null,
            text: ev.text
          });
        } else {
          steps.push({
            type: "attack",
            color: ev.color,
            col: ev.col,
            formationId: ev.formationId,
            turnsLeft: ev.turnsLeft,
            snapshot: captureSnapshots ? cloneState(state) : null,
            text: ev.text
          });
        }
      }
      continue;
    }

    // 1b. WALL FUSION (stacking same-color walls reinforces front wall & frees space)
    if (checkWallFusion(state, steps, captureSnapshots)) {
      if (formationsCreated === 0) formationsCreated++;
      changed = true;
      continue;
    }

    // 5. ATTACK FUSION
    if (checkFusion(state, steps, captureSnapshots)) {
      if (formationsCreated === 0) formationsCreated++;
      changed = true;
      continue;
    }
  }

  state.nextFormationId = nextFormationId;
  recalcDamage(state);

  if (actionType === "dismiss" && formationsCreated >= 1) {
    state.moves += 1;
    steps.push({
      type: "bonus",
      snapshot: captureSnapshots ? cloneState(state) : null,
      text: "Free Delete! Move refunded (+1 Move)."
    });
  }
  if (actionType === "combat_cascade" && formationsCreated >= 1) {
    if (state.mode === "battle") {
      state.pendingBonusMoves = (state.pendingBonusMoves || 0) + formationsCreated;
      steps.push({
        type: "chain",
        cascade: true,
        bonusMoves: formationsCreated,
        snapshot: captureSnapshots ? cloneState(state) : null,
        text: `Cascade! +${formationsCreated} Bonus Move${formationsCreated > 1 ? "s" : ""} queued for next turn!`
      });
    }
  } else if (actionType !== "combat_cascade" && formationsCreated >= 2) {
    const chainBonus = formationsCreated - 1;
    state.moves += chainBonus;
    steps.push({
      type: "chain",
      bonusMoves: chainBonus,
      snapshot: captureSnapshots ? cloneState(state) : null,
      text: `Chain x${formationsCreated}! Bonus move${chainBonus > 1 ? "s" : ""} (+${chainBonus} Move${chainBonus > 1 ? "s" : ""}).`
    });
  }

  // Voodoo Doll artifact: dismissing an idle unit zaps the opposite enemy column for 4 piercing DMG!
  if (
    actionType === "dismiss" &&
    state.mode === "battle" &&
    state.artifact === "voodoo_doll" &&
    dismissedIdle &&
    Number.isInteger(dismissCol) &&
    dismissCol >= 0 &&
    dismissCol < COLS
  ) {
    let rem = 4;
    const impactCells = [];
    const hitKeys = new Set();
    const enemyRoots = isSymmetricDuel(state) && state.enemyArtifact === "golden_roots";
    let voodooHitHostage = false;
    for (let er = ROWS - 1; er >= 0 && rem > 0; er--) {
      const target = state.enemy[er][dismissCol];
      if (!target) continue;
      const key = target.state === "attack" ? `fid_${target.formationId}` : target.uid;
      if (key && hitKeys.has(key)) continue;
      if (key) hitKeys.add(key);
      const res = applyEnemyDamage(state.enemy, er, dismissCol, rem, { battleMode: true, goldenRoots: enemyRoots });
      if (res.hitHostage) { voodooHitHostage = true; rem = 0; impactCells.push({ r: er, c: dismissCol }); break; }
      if (res.deflected) { rem = 0; impactCells.push({ r: er, c: dismissCol }); break; }
      if (res.weakSpotDmg > 0) {
        const hRes = applyHeroDamage(state, "enemy", res.weakSpotDmg);
        heroDmg += hRes.hpLost;
        vNotes.push(...hRes.notes);
        rem = 0;
        impactCells.push({ r: er, c: dismissCol });
        break;
      }
      rem -= res.dealt;
      impactCells.push({ r: er, c: dismissCol });
    }
    if (voodooHitHostage) {
      state.outcome = "defeat";
      steps.push({
        type: "defeat",
        snapshot: captureSnapshots ? cloneState(state) : null,
        text: "DEFEAT! Voodoo Doll struck the Prisoner Cart!"
      });
      return steps;
    }
    let heroDmg = 0;
    const vNotes = [];
    if (rem > 0) {
      const hRes = applyHeroDamage(state, "enemy", rem);
      heroDmg = hRes.hpLost;
      if (isSymmetricDuel(state) && heroDmg > 0 && hRes.mpAbsorbed === 0) addEnemyMp(state, heroDmg * 2);
      vNotes.push(...hRes.notes);
    }
    if (isSymmetricDuel(state)) resolveEnemyCascade(state);
    const heroSuffix = heroDmg > 0 ? ` (${heroDmg} to Enemy Hero)` : "";
    const noteSuffix = vNotes.length ? ` [${vNotes.join(" · ")}]` : "";
    steps.push({
      type: "voodoo",
      col: dismissCol,
      impactCells,
      heroDmg,
      snapshot: captureSnapshots ? cloneState(state) : null,
      text: `🪆 Voodoo Doll curses Col ${dismissCol + 1} for 4 DMG${heroSuffix}!${noteSuffix}`
    });
    if ((state.enemyHp ?? 1) <= 0) {
      state.outcome = "victory";
      steps.push({
        type: "victory",
        snapshot: captureSnapshots ? cloneState(state) : null,
        text: "VICTORY! Voodoo Doll felled the Enemy Hero!"
      });
    }
  }

  return steps;
}

/**
 * Runs a silent post-combat gravity & formation cascade on the symmetric enemy grid
 * (AI Skirmish or Async PvP) whenever volleys or spells clear enemy frontliners.
 */
function resolveEnemyCascade(state) {
  if (!state || !isSymmetricDuel(state)) return 0;
  const aiGrid = flipGridRows(state.enemy);
  const proxy = {
    mode: "battle",
    player: aiGrid,
    artifact: state.enemyArtifact || "none",
    playerFaction: state.enemyFaction || "north",
    playerCommander: state.enemyCommander,
    nextFormationId: state.aiNextFormationId || 5000,
    customUnits: state.customUnits,
    moves: 0,
    pendingBonusMoves: 0
  };
  resolveBoard(proxy, "combat_cascade", { captureSnapshots: false });
  state.aiNextFormationId = proxy.nextFormationId;
  state.enemy = flipGridRows(proxy.player);
  const gained = proxy.pendingBonusMoves || 0;
  if (gained > 0) {
    state.enemyPendingBonusMoves = (state.enemyPendingBonusMoves || 0) + gained;
  }
  return gained;
}

/**
 * Returns true if `unit` (anchored at anchorR, anchorC with size w x h) has zero
 * physical barriers strictly behind (south of) any column in its width span.
 */
export function isUnitRearClear(grid, anchorR, anchorC, w, h) {
  for (let dc = 0; dc < w; dc++) {
    const cc = anchorC + dc;
    if (cc < 0 || cc >= COLS) return false;
    for (let rr = anchorR + h; rr < ROWS; rr++) {
      if (grid[rr][cc]) return false;
    }
  }
  return true;
}

/**
 * Returns the back-most grabbable idle unit's uid in column `col` (or null).
 * All units act as physical barriers: the rear-most unit in `col` must be idle
 * AND have no units behind ANY column of its footprint (so a 1x1 south of a 2x2
 * Champion physically blocks the Champion from being pulled out).
 */
export function getBackMostIdleUid(grid, col) {
  if (col < 0 || col >= COLS) return null;
  for (let r = ROWS - 1; r >= 0; r--) {
    const u = grid[r][col];
    if (!u) continue;
    if (u.state !== "idle") return null;
    const anchorR = r - (u.dr || 0);
    const anchorC = col - (u.dc || 0);
    if (!isUnitRearClear(grid, anchorR, anchorC, u.w || 1, u.h || 1)) return null;
    return u.uid;
  }
  return null;
}

export function findUnitAnchorByUid(grid, uid) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (u && u.uid === uid && u.isAnchor) return { r, c, unit: u };
    }
  }
  return null;
}

/**
 * Finds the landing row for a unit of size (w, h) entering column `col` from the rear
 * and sliding forward until stopped by any occupied tile in its column span.
 */
export function findDropRow(grid, col, w, h) {
  const startCol = Math.min(col, COLS - w);
  let lastOcc = -1;
  for (let dc = 0; dc < w; dc++) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (grid[r][startCol + dc]) {
        if (r > lastOcc) lastOcc = r;
        break;
      }
    }
  }
  const targetR = lastOcc + 1;
  return targetR + h <= ROWS ? { r: targetR, c: startCol } : null;
}

/**
 * Resolves the target landing cell when moving a selected unit (`info = { r, c, unit }`)
 * to `clickedCol`. Removes the unit from a trial copy first so multi-tile Champions never
 * block themselves when sliding into an adjacent empty lane they overhang, and allows
 * shifting 1 column over (or right-aligned into a 2-column gap) while returning null when
 * the click resolves to the unit's current position (clean deselect).
 */
export function resolvePlayerDrop(grid, info, clickedCol) {
  if (!grid || !info?.unit || clickedCol < 0 || clickedCol >= COLS) return null;
  const w = info.unit.w || 1;
  const h = info.unit.h || 1;
  // Clicking the unit's own anchor column cleanly cancels selection
  if (clickedCol === info.c) return null;
  const trial = cloneGrid(grid);
  removeUnitByUid(trial, info.unit.uid);
  const primary = findDropRow(trial, clickedCol, w, h);
  if (primary && (primary.c !== info.c || primary.r !== info.r)) {
    return primary;
  }
  if (w > 1 && clickedCol > 0) {
    const rightAligned = findDropRow(trial, clickedCol - 1, w, h);
    if (rightAligned && (rightAligned.c !== info.c || rightAligned.r !== info.r)) {
      return rightAligned;
    }
  }
  return null;
}

const NON_ENEMY_OBJECTIVES = new Set(["OBJ_CART", "OBJ_PILLAR", "OBJ_GATE", "OBJ_ARMOR", "OBJ_CORE"]);

export function countEnemies(enemyGrid) {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const e = enemyGrid[r][c];
      if (e && !e.isWall && e.state !== "wall" && e.isAnchor !== false && !NON_ENEMY_OBJECTIVES.has(e.typeId)) count++;
    }
  }
  return count;
}

function findFrontmostOccupiedEnemyRow(enemyGrid) {
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      if (enemyGrid[r][c]) return r;
    }
  }
  return -1;
}

/**
 * Resolves volleys for player Attack Formations.
 * - In puzzle mode (or when onlyReady is false), fires all Attack Formations immediately.
 * - When onlyReady is true (battle mode endTurn), fires only formations with turnsLeft <= 0.
 */
export function resolveVolley(state, { onlyReady = false } = {}) {
  const steps = [];
  const checkTimer = onlyReady && state.mode === "battle";

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const u = state.player[r][c];
      if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor) continue;
      if (checkTimer && (u.turnsLeft ?? 0) > 0) continue;

      const def = getUnitDef(u.typeId, state.customUnits) || UNIT_TYPES[u.color];
      const trait = def?.trait;
      const isCoreArcher = isHalfCoverIndirectTrait(trait);
      const isTrueIndirect = isTrueIndirectTrait(trait);
      const isShieldbreaker = isShieldbreakerTrait(trait);
      const delaysTarget = trait === "arcane_snipe" || trait === "hex_delay";
      const traitNotes = [];
      if (state.mode === "battle" && (trait === "blood_fury" || trait === "blood_charge") && (state.playerHp ?? 50) <= (state.playerMaxHp ?? 50) * 0.6) {
        traitNotes.push("Blood-Fury +4 DMG");
      }

      // Collect linked same-color heads (for Link Mastery VFX; respects Same-Turn Sync in Battle Mode)
      const linkedHeads = [];
      if (trait === "link_mastery") {
        for (let lr = 0; lr < ROWS; lr++) {
          for (let lc = 0; lc < COLS; lc++) {
            const lu = state.player[lr][lc];
            if (
              lu && lu.state === "attack" && lu.isHead && lu.isAnchor &&
              lu.color === u.color && lu.formationId !== u.formationId &&
              (state.mode !== "battle" || (lu.turnsLeft ?? 0) === (u.turnsLeft ?? 0))
            ) {
              linkedHeads.push({ r: lr, c: lc });
            }
          }
        }
      }

      // Launch traits: Divine Grace (heal), Supernova (+5 DMG to other charging allies),
      // Rootwall (fortify friendly walls), Firebreath (splash front row), Hellfire (splash adjacent lanes)
      let healed = 0;
      if (trait === "divine_grace" || trait === "cairn_weaver" || trait === "tidal_surge") {
        const healAmt = trait === "cairn_weaver" ? 5 : 10;
        const before = state.playerHp ?? 50;
        const maxHp = state.playerMaxHp ?? before;
        state.playerHp = Math.min(maxHp, before + healAmt);
        healed = state.playerHp - before;
        const hLbl = trait === "tidal_surge" ? "Tidal Surge" : (trait === "cairn_weaver" ? "Cairn Weaver" : "Divine Grace");
        traitNotes.push(`${hLbl} +${healed || healAmt} HP`);
      }

      if (trait === "raven_omen" || trait === "soul_harvest" || trait === "time_lock") {
        let omenDelayed = 0;
        const seen = new Set();
        for (let er = 0; er < ROWS; er++) {
          for (let ec = 0; ec < COLS; ec++) {
            const eTile = state.enemy[er][ec];
            if (!eTile || eTile.isWall || eTile.state === "wall") continue;
            if (eTile.state === "attack" && (eTile.turnsLeft ?? 0) > 0) {
              const fk = `f_${eTile.formationId}`;
              eTile.turnsLeft += 1;
              if (!seen.has(fk)) { seen.add(fk); omenDelayed++; }
            } else if (!eTile.state && eTile.timer != null && eTile.isAnchor !== false) {
              const uk = eTile.uid || `${er}_${ec}`;
              if (!seen.has(uk)) {
                seen.add(uk);
                setEnemyUnitFields(state.enemy, eTile.uid, { timer: eTile.timer + 1 });
                omenDelayed++;
              }
            }
          }
        }
        if (omenDelayed > 0) {
          const dLbl = trait === "time_lock" ? "Time Lock" : (trait === "soul_harvest" ? "Soul Harvest" : "Omen of Dread");
          traitNotes.push(`${dLbl} +1⏳ (${omenDelayed})`);
        }
      }

      if (trait === "supernova" || trait === "storm_conduit" || trait === "war_chant" || trait === "solar_flare") {
        const boostAmt = trait === "storm_conduit" ? 6 : (trait === "war_chant" ? 4 : 5);
        const boostedFids = new Set();
        for (let pr = 0; pr < ROWS; pr++) {
          for (let pc = 0; pc < COLS; pc++) {
            const ally = state.player[pr][pc];
            if (ally && ally.state === "attack" && ally.formationId !== u.formationId) {
              ally.bonusDmg = (ally.bonusDmg || 0) + boostAmt;
              boostedFids.add(ally.formationId);
            }
          }
        }
        if (boostedFids.size > 0) {
          recalcDamage(state);
          const bLabel = trait === "storm_conduit" ? "Storm Conduit" : (trait === "war_chant" ? "War Chant" : (trait === "solar_flare" ? "Solar Flare" : "Supernova"));
          traitNotes.push(`${bLabel} +${boostAmt} DMG to ${boostedFids.size} charging all${boostedFids.size === 1 ? "y" : "ies"}`);
        }
      }

      if (trait === "chrono_haste" || trait === "time_lock") {
        const spedFids = new Set();
        for (let pr = 0; pr < ROWS; pr++) {
          for (let pc = 0; pc < COLS; pc++) {
            const ally = state.player[pr][pc];
            if (ally && ally.state === "attack" && ally.formationId !== u.formationId && (ally.turnsLeft ?? 0) > 1) {
              ally.turnsLeft = Math.max(1, ally.turnsLeft - 1);
              spedFids.add(ally.formationId);
            }
          }
        }
        if (spedFids.size > 0) {
          recalcDamage(state);
          traitNotes.push(`${trait === "time_lock" ? "Time Lock" : "Chrono-Haste"} -1⏳ (${spedFids.size} all${spedFids.size === 1 ? "y" : "ies"})`);
        }
      }

      let fortifiedCount = 0;
      const fortifiedWallCells = [];
      if (trait === "rootwall" || trait === "cairn_weaver" || trait === "bulwark_ward" || trait === "tidal_surge" || trait === "sanctuary_ward") {
        const wallBonus = trait === "bulwark_ward" ? 3 : ((trait === "cairn_weaver" || trait === "tidal_surge") ? 4 : ((u.typeId === "CGC" || trait === "sanctuary_ward") ? 6 : 5));
        for (let wr = 0; wr < ROWS; wr++) {
          for (let wc = 0; wc < COLS; wc++) {
            const wUnit = state.player[wr][wc];
            if (wUnit && wUnit.state === "wall") {
              wUnit.hp = (wUnit.hp || WALL_BASE_HP) + wallBonus;
              wUnit.maxHp = Math.max(wUnit.maxHp || 0, wUnit.hp);
              wUnit.wallTier = computeWallTier(wUnit.hp, wUnit.wallBaseHp || WALL_BASE_HP);
              fortifiedCount++;
              fortifiedWallCells.push({ r: wr, c: wc });
            }
          }
        }
        if (fortifiedCount > 0) {
          const wLabel = trait === "sanctuary_ward" ? "Sanctuary Ward" : (trait === "tidal_surge" ? "Tidal Surge" : (trait === "bulwark_ward" ? "Bulwark Ward" : (trait === "cairn_weaver" ? "Cairn Weaver" : (u.typeId === "CGC" ? "Living Cairn" : "Rootwall"))));
          traitNotes.push(`${wLabel} +${wallBonus} HP (${fortifiedCount} wall${fortifiedCount === 1 ? "" : "s"})`);
        }
      }

      let firebreathRow = -1;
      let splashDmgDealt = 0;
      let hostageHitThisVolley = false;
      if (trait === "firebreath" || trait === "earthshaker" || trait === "starfall" || trait === "venom_coil" || trait === "solar_flare") {
        const splashAmt = (trait === "earthshaker" || trait === "solar_flare") ? 5 : 4;
        const frontRow = findFrontmostOccupiedEnemyRow(state.enemy);
        if (frontRow !== -1) {
          firebreathRow = frontRow;
          let hitCount = 0;
          const splashedUids = new Set();
          for (let ec = 0; ec < COLS; ec++) {
            const target = state.enemy[frontRow][ec];
            if (!target) continue;
            if (target.uid && splashedUids.has(target.uid)) continue;
            if (target.uid) splashedUids.add(target.uid);
            const sRes = applyEnemyDamage(state.enemy, frontRow, ec, splashAmt, { battleMode: state.mode === "battle" });
            if (sRes.hitHostage) hostageHitThisVolley = true;
            if (sRes.weakSpotDmg > 0) applyHeroDamage(state, "enemy", sRes.weakSpotDmg);
            splashDmgDealt += sRes.deflected ? 0 : (sRes.dealt || 0);
            hitCount++;
          }
          const spLabel = trait === "solar_flare" ? "Solar Flare" : (trait === "venom_coil" ? "Venom Coil" : (trait === "starfall" ? "Starfall" : (trait === "earthshaker" ? "Earthshaker" : "Firebreath")));
          if (hitCount > 0) traitNotes.push(`${spLabel} ${splashAmt} splash to Row ${ROWS - frontRow}`);
        }
      }

      if (trait === "hellfire" || trait === "rune_blast" || trait === "blood_charge") {
        const adjSplash = trait === "rune_blast" ? 4 : 3;
        let hfHits = 0;
        for (const adjCol of [c - 1, c + 1]) {
          if (adjCol < 0 || adjCol >= COLS) continue;
          for (let er = ROWS - 1; er >= 0; er--) {
            if (!state.enemy[er][adjCol]) continue;
            const sRes = applyEnemyDamage(state.enemy, er, adjCol, adjSplash, { battleMode: state.mode === "battle" });
            if (sRes.hitHostage) hostageHitThisVolley = true;
            if (sRes.weakSpotDmg > 0) applyHeroDamage(state, "enemy", sRes.weakSpotDmg);
            splashDmgDealt += sRes.deflected ? 0 : (sRes.dealt || 0);
            hfHits++;
            break;
          }
        }
        const adjLabel = trait === "rune_blast" ? "Rune Blast" : (trait === "blood_charge" ? "Blood Charge" : "Hellfire");
        if (hfHits > 0) traitNotes.push(`${adjLabel} ${adjSplash} splash (${hfHits} adj lane${hfHits === 1 ? "" : "s"})`);
      }

      const lanes = u.w === 2 ? [c, c + 1] : [c];
      let totalHeroDmg = 0;
      let totalDmgDealt = splashDmgDealt;
      let wallDmgDealt = 0;
      let enemyComebackMp = 0;
      let snipedCount = 0;
      let brokeWallBonus = false;
      let arcedWall = false;
      let coverReduced = false;
      let heroShieldedByWall = false;
      let devouredCount = 0;
      let effectiveVolleyDmg = 0;
      const wallShatterCells = [];
      const coverWallCells = [];
      const heroShieldedCols = [];
      const snipedCells = [];
      const impactCells = [];
      let enemyWallsBroken = 0;

      lanes.forEach((lane, idx) => {
        if (hostageHitThisVolley) return;
        let remainingDmg = lanes.length === 2
          ? (idx === 0 ? Math.ceil(u.dmg / 2) : Math.floor(u.dmg / 2))
          : u.dmg;
        if (state.scenario?.type === "color_sanctum" && Array.isArray(state.scenario.laneColors)) {
          const reqColor = state.scenario.laneColors[lane];
          if (reqColor === u.color) {
            remainingDmg = remainingDmg * 2;
            traitNotes.push(`Col ${lane + 1} Conduit 2×!`);
          } else if (reqColor) {
            remainingDmg = 0;
            traitNotes.push(`Col ${lane + 1} Conduit Blocked (0 DMG)`);
          }
        }
        if (isSymmetricDuel(state) && isColumnProtectedBySanctuary(state.enemy, lane)) {
          remainingDmg = Math.max(1, Math.round(remainingDmg * 0.65));
          traitNotes.push("Enemy Sanctuary -35%");
        }
        const hitUidsInLane = new Set();
        let laneFirstHit = null;

        // Indirect wall-shielding rule:
        // - Half-Cover Indirect (Core Archers, Spell-Mirror Savant): arcs over walls ONLY to hit units behind
        //   for 50% cover DMG; empty walled lanes strike the wall directly, and intact walls shield Hero HP.
        // - True Indirect (Mages, Archangels, etc.): arcs over walls to hit units behind for FULL 100% DMG,
        //   but intact walls STILL shield Hero HP (and empty walled lanes strike the wall directly).
        let arcsOverWallThisLane = false;
        let firstWallPos = null;
        if (isCoreArcher || isTrueIndirect) {
          let sawWall = false;
          let hasUnitBehindWall = false;
          for (let er = ROWS - 1; er >= 0; er--) {
            const cCell = state.enemy[er][lane];
            if (!cCell) continue;
            const cAnchor = getEnemyUnitAnchor(state.enemy, er, lane);
            if (!cAnchor) continue;
            const cIsWall = Boolean(cAnchor.isWall || cAnchor.state === "wall");
            if (cIsWall) {
              if (!sawWall) firstWallPos = { r: er, c: lane };
              sawWall = true;
            } else if (sawWall) {
              hasUnitBehindWall = true;
              break;
            }
          }
          if (sawWall && hasUnitBehindWall) {
            arcsOverWallThisLane = true;
            arcedWall = true;
            if (isCoreArcher) {
              coverReduced = true;
              remainingDmg = Math.max(1, Math.ceil(remainingDmg * ARCHER_WALL_COVER_MULT));
              if (firstWallPos) coverWallCells.push(firstWallPos);
            }
          }
        }
        effectiveVolleyDmg += remainingDmg;

        const skipWalls = arcsOverWallThisLane;

        for (let er = ROWS - 1; er >= 0 && remainingDmg > 0; er--) {
          const cell = state.enemy[er][lane];
          if (!cell) continue;
          if (cell.uid && hitUidsInLane.has(cell.uid)) continue;
          if (cell.state === "attack" && cell.formationId && hitUidsInLane.has(`fid_${cell.formationId}`)) continue;

          const enemy = getEnemyUnitAnchor(state.enemy, er, lane);
          if (!enemy) continue;

          const targetIsWall = Boolean(enemy.isWall || enemy.state === "wall");
          if (skipWalls && targetIsWall) {
            arcedWall = true;
            continue;
          }

          if (enemy.uid) hitUidsInLane.add(enemy.uid);
          if (enemy.state === "attack" && enemy.formationId) hitUidsInLane.add(`fid_${enemy.formationId}`);
          if (!laneFirstHit) laneFirstHit = { r: er, c: lane, isHero: false };

          const enemyRoots = state.mode === "battle" && isSymmetricDuel(state) && state.enemyArtifact === "golden_roots";
          if (isShieldbreaker && targetIsWall) {
            brokeWallBonus = true;
            wallShatterCells.push({ r: er, c: lane });
            const boosted = Math.floor(remainingDmg * 1.5);
            if (boosted >= enemy.hp) {
              const cost = Math.ceil(enemy.hp / 1.5);
              totalDmgDealt += enemy.hp;
              wallDmgDealt += enemy.hp;
              const sbRes = applyEnemyDamage(state.enemy, er, lane, enemy.hp, { battleMode: state.mode === "battle", goldenRoots: enemyRoots });
              if (sbRes.killed && enemy.state === "wall") enemyWallsBroken++;
              if (sbRes.regrew) traitNotes.push("AI Golden Roots (4 HP)");
              remainingDmg = Math.max(0, remainingDmg - cost);
            } else {
              totalDmgDealt += boosted;
              wallDmgDealt += boosted;
              applyEnemyDamage(state.enemy, er, lane, boosted, { battleMode: state.mode === "battle", goldenRoots: enemyRoots });
              remainingDmg = 0;
            }
            continue;
          }

          const dmgRes = applyEnemyDamage(state.enemy, er, lane, remainingDmg, { battleMode: state.mode === "battle", goldenRoots: enemyRoots });
          const { dealt, killed, shatteredIdle, regrew, hitHostage, deflected, weakSpotDmg } = dmgRes;
          if (hitHostage) {
            hostageHitThisVolley = true;
            remainingDmg = 0;
            break;
          }
          if (deflected) {
            traitNotes.push("CLANG! Invulnerable");
            remainingDmg = 0;
            break;
          }
          if (weakSpotDmg > 0) {
            const hRes = applyHeroDamage(state, "enemy", weakSpotDmg);
            totalHeroDmg += hRes.hpLost;
            totalDmgDealt += weakSpotDmg;
            traitNotes.push(`🔥 Furnace Core -${weakSpotDmg} HP!`);
            if (hRes.notes.length) traitNotes.push(...hRes.notes);
            remainingDmg = 0;
            break;
          }
          totalDmgDealt += dealt;
          if (targetIsWall) {
            wallDmgDealt += dealt;
            if (killed && enemy.state === "wall") enemyWallsBroken++;
            if (regrew) traitNotes.push("AI Golden Roots (4 HP)");
          }
          remainingDmg = Math.max(0, remainingDmg - dealt);
          if (shatteredIdle && trait === "soul_devour") {
            devouredCount++;
            remainingDmg += 6;
          }

          if (!killed && delaysTarget && !targetIsWall) {
            if (enemy.timer != null) {
              const nextTimer = enemy.timer + 1;
              if (enemy.uid) setEnemyUnitFields(state.enemy, enemy.uid, { timer: nextTimer });
              else enemy.timer = nextTimer;
              snipedCount++;
              snipedCells.push({ r: er, c: lane });
            } else if (enemy.state === "attack" && (enemy.turnsLeft ?? 0) > 0) {
              const fid = enemy.formationId;
              for (let sr = 0; sr < ROWS; sr++) {
                for (let sc = 0; sc < COLS; sc++) {
                  const stTile = state.enemy[sr][sc];
                  if (stTile && stTile.formationId === fid) stTile.turnsLeft += 1;
                }
              }
              snipedCount++;
              snipedCells.push({ r: er, c: lane });
            }
          }
        }

        if (remainingDmg > 0) {
          if (arcsOverWallThisLane) {
            // Intact wall shields the Enemy Hero from Indirect / True Indirect overflow
            heroShieldedByWall = true;
            heroShieldedCols.push(lane);
          } else {
            const hRes = applyHeroDamage(state, "enemy", remainingDmg);
            totalHeroDmg += hRes.hpLost;
            totalDmgDealt += remainingDmg;
            if (isSymmetricDuel(state) && hRes.hpLost > 0 && hRes.mpAbsorbed === 0) enemyComebackMp += addEnemyMp(state, hRes.hpLost * 2);
            if (hRes.notes.length) traitNotes.push(...hRes.notes);
            if (!laneFirstHit) laneFirstHit = { r: 0, c: lane, isHero: true };
          }
        }
        impactCells.push(laneFirstHit || { r: ROWS - 1, c: lane, isHero: false });
      });

      // Hero MP from damage dealt (+1 MP per DMG dealt; taking Hero HP damage grants +2 MP/HP)
      if (state.mode === "battle" && totalDmgDealt > 0) {
        const mpEarned = addPlayerMp(state, totalDmgDealt);
        if (mpEarned > 0) traitNotes.push(`+${mpEarned} MP`);
      }
      if (state.mode === "battle" && (trait === "arcane_surge" || trait === "arcane_blitz" || trait === "siege_conduit" || trait === "starfall")) {
        const bonusMp = trait === "siege_conduit" ? 15 : ((trait === "starfall" || trait === "arcane_blitz") ? 10 : 5);
        const gained = addPlayerMp(state, bonusMp);
        if (gained > 0) traitNotes.push(`${def.traitLabel} +${gained} MP`);
      }
      if (isSymmetricDuel(state) && enemyComebackMp > 0) {
        traitNotes.push(`${state.pvpEnabled ? "Opponent" : "AI"} +${enemyComebackMp} MP`);
      }
      if (wallDmgDealt > 0 && isSymmetricDuel(state)) {
        const conduit = triggerWallHitTrait(state, "enemy", 1);
        if (conduit.mpGained > 0) traitNotes.push(`${state.pvpEnabled ? "Opponent" : "AI"} ${conduit.label} +${conduit.mpGained} MP`);
      }
      if (enemyWallsBroken > 0) {
        const siphon = triggerWallBrokenTrait(state, "enemy", enemyWallsBroken);
        if (siphon.mpGained > 0) traitNotes.push(`AI ${siphon.label} +${siphon.mpGained} MP`);
      }

      if (state.mode === "battle" && (trait === "mana_siphon" || trait === "soul_leech" || trait === "soul_harvest" || trait === "spell_mirror") && totalDmgDealt > 0) {
        const drainCap = trait === "soul_harvest" ? 20 : (trait === "soul_leech" ? 12 : 8);
        const stolen = Math.min(state.enemyMp ?? 0, drainCap);
        if (stolen > 0) {
          state.enemyMp = Math.max(0, (state.enemyMp ?? 0) - stolen);
          addPlayerMp(state, stolen);
          const lbl = trait === "soul_harvest" ? "Soul Harvest" : (trait === "soul_leech" ? "Soul Leech" : (trait === "spell_mirror" ? "Spell Mirror" : "Mana Siphon"));
          traitNotes.push(`${lbl} ${stolen} MP`);
        }
      }

      const livingDmgDealt = Math.max(0, totalDmgDealt - wallDmgDealt);
      if (state.mode === "battle" && trait === "lifesteal" && livingDmgDealt > 0) {
        const drainAmt = Math.max(2, Math.round(livingDmgDealt * 0.4));
        const before = state.playerHp ?? 50;
        const maxHp = state.playerMaxHp ?? before;
        state.playerHp = Math.min(maxHp, before + drainAmt);
        const gained = state.playerHp - before;
        healed += gained;
        if (gained > 0) traitNotes.push(`Lifesteal +${gained} HP`);
      }

      if (devouredCount > 0) {
        traitNotes.push(`Soul Devour +${devouredCount * 6} DMG`);
      }

      // Vampiric Fang artifact: heal Hero for 15% of DMG dealt (min 2 HP) in Battle Mode
      if (state.mode === "battle" && state.artifact === "vampiric_fang" && totalDmgDealt > 0) {
        const vampAmt = Math.max(2, Math.round(totalDmgDealt * 0.15));
        const before = state.playerHp ?? 50;
        const maxHp = state.playerMaxHp ?? before;
        state.playerHp = Math.min(maxHp, before + vampAmt);
        const gained = state.playerHp - before;
        healed += gained;
        if (gained > 0) traitNotes.push(`Vampiric +${gained} HP`);
      }

      if (arcedWall) traitNotes.push(coverReduced ? `50% wall cover (${u.dmg}→${effectiveVolleyDmg})` : (trait === "wall_leap" ? "Leapt over wall" : "Indirect over wall"));
      if (heroShieldedByWall) traitNotes.push("Wall shields Hero");
      if (brokeWallBonus) traitNotes.push(trait === "cleave" ? "Cleave 1.5×" : "Shieldbreaker 1.5×");
      if (snipedCount > 0) traitNotes.push(trait === "hex_delay" ? "Hex Delay +1⏳" : "Arcane Snipe +1⏳");

      const fid = u.formationId;
      for (let pr = 0; pr < ROWS; pr++) {
        for (let pc = 0; pc < COLS; pc++) {
          if (state.player[pr][pc]?.formationId === fid) state.player[pr][pc] = null;
        }
      }

      const shownDmg = coverReduced ? effectiveVolleyDmg : u.dmg;
      const laneText = u.w === 2
        ? `Cols ${c + 1}-${c + 2} ${def.name} strikes for ${shownDmg} DMG`
        : `Col ${c + 1} ${def.name} strikes for ${shownDmg} DMG`;
      const heroNote = state.mode === "battle" && totalHeroDmg > 0 ? ` (${totalHeroDmg} to Enemy Hero)` : "";
      const extraNote = traitNotes.length ? ` [${traitNotes.join(" · ")}]` : "";

      steps.push({
        type: "volley",
        typeId: u.typeId,
        trait,
        row: r,
        col: c,
        lanes,
        impactCells,
        firebreathRow,
        wallShatterCells,
        coverWallCells,
        heroShieldedCols,
        arcedWall,
        coverReduced,
        snipedCells,
        linkedHeads,
        fortifiedWallCells,
        dmg: shownDmg,
        heroDmg: totalHeroDmg,
        healed,
        fortifiedCount,
        snapshot: cloneState(state),
        text: `${laneText}${heroNote}!${extraNote}`
      });
      if (hostageHitThisVolley) {
        state.outcome = "defeat";
        if (state.scenario) state.scenario.hostageHit = true;
        steps.push({
          type: "defeat",
          snapshot: cloneState(state),
          text: "DEFEAT! Your attack struck the Prisoner Cart!"
        });
        return steps;
      }
    }
  }
  resolveTwinSealsCheck(state, steps);
  return steps;
}

function applyEnemyColumnAttack(state, col, atk, attackerPos = null, opts = {}) {
  const { isIndirect = false, isCoreArcher = false, isShieldbreaker = false, isArcaneSnipe = false, isSoulDevour = false } = opts;
  let rem = atk;
  let totalDmgDealt = 0;
  let wallDmgDealt = 0;
  let thornsDealt = 0;
  let wardReduced = 0;
  let mpGained = 0;
  let coverReduced = false;
  let heroShieldedByWall = false;
  let devouredCount = 0;
  const shatteredIdles = [];
  const impactCells = [];

  // Emerald Unicorn Lord Sanctuary: adjacent friendly columns take 35% less incoming DMG while it charges
  if (isColumnProtectedBySanctuary(state.player, col) && rem > 0) {
    const nextRem = Math.max(1, Math.round(rem * 0.65));
    wardReduced = Math.max(0, rem - nextRem);
    rem = nextRem;
  }

  // Symmetric Indirect wall-shielding rule:
  // Half-Cover Indirect arcs over walls to units behind at 50% DMG; True Indirect arcs at 100% DMG.
  // For BOTH, empty walled lanes hit the wall directly and intact walls ALWAYS shield Player Hero HP!
  let arcsOverWall = false;
  let coverWallCell = null;
  if (isCoreArcher || isIndirect) {
    let sawWall = false;
    let hasUnitBehindWall = false;
    for (let pr = 0; pr < ROWS; pr++) {
      const t = state.player[pr][col];
      if (!t) continue;
      if (t.state === "wall") {
        if (!sawWall) coverWallCell = { r: pr, c: col };
        sawWall = true;
      } else if (sawWall) {
        hasUnitBehindWall = true;
        break;
      }
    }
    if (sawWall && hasUnitBehindWall) {
      arcsOverWall = true;
      if (isCoreArcher) {
        coverReduced = true;
        rem = Math.max(1, Math.ceil(rem * ARCHER_WALL_COVER_MULT));
      }
    }
  }
  const effectiveAtk = rem;
  const skipWalls = arcsOverWall;

  for (let pr = 0; pr < ROWS && rem > 0; pr++) {
    const target = state.player[pr][col];
    if (!target) continue;

    if (target.state === "wall") {
      if (skipWalls) continue;
      impactCells.push({ r: pr, c: col });

      let brokenPlayerWall = false;
      const hasGoldenRoots = state.mode === "battle" && state.artifact === "golden_roots";
      if (isShieldbreaker) {
        const boosted = Math.floor(rem * 1.5);
        if (boosted >= target.hp) {
          const cost = Math.ceil(target.hp / 1.5);
          totalDmgDealt += target.hp;
          wallDmgDealt += target.hp;
          if (hasGoldenRoots && !target.rootsRevived) {
            target.hp = 4;
            target.wallTier = 1;
            target.rootsRevived = true;
          } else {
            state.player[pr][col] = null;
            brokenPlayerWall = true;
          }
          rem = Math.max(0, rem - cost);
        } else {
          totalDmgDealt += boosted;
          wallDmgDealt += boosted;
          target.hp -= boosted;
          target.wallTier = computeWallTier(target.hp, target.wallBaseHp || WALL_BASE_HP);
          rem = 0;
        }
      } else {
        const dealt = Math.min(target.hp, rem);
        totalDmgDealt += dealt;
        wallDmgDealt += dealt;
        target.hp -= dealt;
        rem = Math.max(0, rem - dealt);
        if (target.hp <= 0) {
          if (hasGoldenRoots && !target.rootsRevived) {
            target.hp = 4;
            target.wallTier = 1;
            target.rootsRevived = true;
          } else {
            state.player[pr][col] = null;
            brokenPlayerWall = true;
          }
        } else {
          target.wallTier = computeWallTier(target.hp, target.wallBaseHp || WALL_BASE_HP);
        }
      }
      if (brokenPlayerWall) triggerWallBrokenTrait(state, "player", 1);
      continue;
    }

    if (target.state === "attack") {
      impactCells.push({ r: pr, c: col });
      const fid = target.formationId;
      const curDmg = target.dmg || 1;
      const dealt = Math.min(curDmg, rem);
      totalDmgDealt += dealt;
      rem -= dealt;

      if (dealt >= curDmg) {
        for (let rr = 0; rr < ROWS; rr++) {
          for (let cc = 0; cc < COLS; cc++) {
            if (state.player[rr][cc]?.formationId === fid) state.player[rr][cc] = null;
          }
        }
      } else {
        for (let rr = 0; rr < ROWS; rr++) {
          for (let cc = 0; cc < COLS; cc++) {
            const tile = state.player[rr][cc];
            if (tile && tile.formationId === fid) {
              const tileTrait = getUnitDef(tile.typeId, state.customUnits)?.trait;
              if (tileTrait === "reckless_cleave" || tileTrait === "feral_blitz") {
                const fury = tileTrait === "feral_blitz" ? 8 : 6;
                tile.bonusDmg = (tile.bonusDmg || 0) + fury;
                tile.dmg = Math.max(1, (tile.dmg || 1) + fury);
                if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg + fury);
              } else {
                tile.dmgPenalty = (tile.dmgPenalty || 0) + dealt;
                tile.dmg = Math.max(1, (tile.dmg || 1) - dealt);
                if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg - dealt);
              }
              if (isArcaneSnipe && (tile.turnsLeft ?? 0) > 0) tile.turnsLeft += 1;
            }
          }
        }
      }
      continue;
    }

    if (target.state === "obstacle" || target.typeId === "OBJ_PILLAR") {
      impactCells.push({ r: pr, c: col });
      rem = 0;
      break;
    }

    // Idle player unit: ALWAYS dies when struck, while absorbing up to its full HP pool
    // (Core 4 HP, Elite 12 HP, Champion 24 HP) so weaker attacks do NOT strike through!
    impactCells.push({ r: pr, c: col });
    const curHp = target.hp ?? IDLE_UNIT_HP[target.tier] ?? 4;
    const dealt = Math.min(curHp, rem);
    totalDmgDealt += dealt;
    rem = Math.max(0, rem - curHp);
    if (isSoulDevour) {
      devouredCount++;
      rem += 6;
    }
    if (target.tier === "elite" || target.tier === "champion") {
      shatteredIdles.push({ name: getUnitDef(target.typeId, state.customUnits)?.name || target.typeId, tier: target.tier });
    }
    removeUnitByUid(state.player, target.uid);
  }

  let heroDmg = 0;
  let heroArtifactNotes = [];
  if (wallDmgDealt > 0) {
    const conduit = triggerWallHitTrait(state, "player", 1);
    if (conduit.mpGained > 0) mpGained += conduit.mpGained;
  }
  if (rem > 0) {
    if (arcsOverWall) {
      heroShieldedByWall = true;
    } else {
      const hRes = applyHeroDamage(state, "player", rem);
      heroDmg = hRes.hpLost;
      totalDmgDealt += rem;
      if (heroDmg > 0 && hRes.mpAbsorbed === 0) mpGained += addPlayerMp(state, heroDmg * 2);
      if (hRes.notes.length) heroArtifactNotes.push(...hRes.notes);
    }
  }
  return { heroDmg, effectiveAtk, totalDmgDealt, wallDmgDealt, thornsDealt, wardReduced, mpGained, shatteredIdles, devouredCount, impactCells, coverReduced, coverWallCell, heroShieldedByWall, heroArtifactNotes };
}

function resolveAiVolleys(state, steps) {
  const aiGrid = flipGridRows(state.enemy);
  let ticked = 0;
  let aiAuraNotes = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = aiGrid[r][c];
      if (u && u.state === "attack") {
        u.turnsLeft = Math.max(0, (u.turnsLeft ?? 1) - 1);
        if (u.isHead && u.isAnchor) {
          ticked++;
          const uDef = UNIT_TYPES[u.typeId];
          if (uDef?.trait === "mending_aura" && (u.turnsLeft ?? 0) > 0) {
            const before = state.enemyHp ?? 50;
            const maxHp = state.enemyMaxHp ?? before;
            state.enemyHp = Math.min(maxHp, before + 3);
            if (state.enemyHp > before) aiAuraNotes.push(`AI Priestess +${state.enemyHp - before} HP`);
          }
          if ((uDef?.trait === "dread_drain" || uDef?.trait === "venom_coil") && (u.turnsLeft ?? 0) > 0) {
            const lanes = u.w === 2 ? [c, c + 1] : [c];
            let sapped = 0;
            const sappedFids = new Set();
            for (const lane of lanes) {
              for (let pr = 0; pr < ROWS; pr++) {
                const pt = state.player[pr][lane];
                if (pt && pt.state === "attack" && !sappedFids.has(pt.formationId)) {
                  sappedFids.add(pt.formationId);
                  for (let rr = 0; rr < ROWS; rr++) {
                    for (let cc = 0; cc < COLS; cc++) {
                      const tile = state.player[rr][cc];
                      if (tile && tile.formationId === pt.formationId) {
                        tile.dmgPenalty = (tile.dmgPenalty || 0) + 2;
                      }
                    }
                  }
                  sapped += 2;
                }
              }
            }
            if (sapped > 0) {
              for (let ar = 0; ar < ROWS; ar++) {
                for (let ac = 0; ac < COLS; ac++) {
                  const tile = aiGrid[ar][ac];
                  if (tile && tile.formationId === u.formationId) {
                    tile.bonusDmg = (tile.bonusDmg || 0) + sapped;
                  }
                }
              }
              recalcDamage(state);
              aiAuraNotes.push(`AI Death Knight drained ${sapped} DMG`);
            }
          }
        }
      }
    }
  }
  const aiShadow = { mode: "battle", player: aiGrid, artifact: state.enemyArtifact || "none" };
  recalcDamage(aiShadow);
  state.enemy = flipGridRows(aiGrid);

  if (ticked > 0) {
    const auraText = aiAuraNotes.length ? ` [${aiAuraNotes.join(" · ")}]` : "";
    steps.push({
      type: "enemy_tick",
      snapshot: cloneState(state),
      text: `AI attack formations advance their charge...${auraText}`
    });
  }

  // Snapshot all ready AI formations BEFORE firing so same-turn Links stay intact
  // and no second ready formation in the same column is skipped by mid-loop compaction.
  const readyAiFormations = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const u = aiGrid[r][c];
      if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor || (u.turnsLeft ?? 0) > 0) continue;
      readyAiFormations.push({
        r,
        c,
        w: u.w || 1,
        h: u.h || 1,
        typeId: u.typeId,
        color: u.color,
        dmg: u.dmg,
        formationId: u.formationId
      });
    }
  }

  for (const u of readyAiFormations) {
    const { r, c } = u;
    const def = UNIT_TYPES[u.typeId] || UNIT_TYPES[u.color];
    const trait = def?.trait;
    const isCoreArcher = isHalfCoverIndirectTrait(trait);
    const isTrueIndirect = isTrueIndirectTrait(trait);
    const isShieldbreaker = isShieldbreakerTrait(trait);
    const isArcaneSnipe = trait === "arcane_snipe" || trait === "hex_delay";
    const isSoulDevour = trait === "soul_devour";
    const aiBloodFury = ((trait === "blood_fury" || trait === "blood_charge") && (state.enemyHp ?? 50) <= (state.enemyMaxHp ?? 50) * 0.65) ? 5 : 0;
    const liveDmg = aiGrid[r]?.[c]?.formationId === u.formationId ? aiGrid[r][c].dmg : u.dmg;
    const atk = (liveDmg || u.dmg || def.baseDmg) + aiBloodFury;
    const lanes = u.w === 2 ? [c, c + 1] : [c];
    const enemyAnchorR = ROWS - r - (u.h || 1);

    const perkNotes = [];
    if (aiBloodFury > 0) perkNotes.push("AI Blood-Fury +5 DMG");
    if (trait === "divine_grace" || trait === "cairn_weaver" || trait === "tidal_surge") {
      const healAmt = trait === "cairn_weaver" ? 5 : 10;
      const before = state.enemyHp ?? 50;
      const maxHp = state.enemyMaxHp ?? before;
      state.enemyHp = Math.min(maxHp, before + healAmt);
      const gained = state.enemyHp - before;
      if (gained > 0) {
        const hLbl = trait === "tidal_surge" ? "Tidal Surge" : (trait === "cairn_weaver" ? "Cairn Weaver" : "Divine Grace");
        perkNotes.push(`AI ${hLbl} +${gained} HP`);
      }
    }
    if (trait === "raven_omen" || trait === "soul_harvest" || trait === "time_lock") {
      let delayed = 0;
      const seen = new Set();
      for (let pr = 0; pr < ROWS; pr++) {
        for (let pc = 0; pc < COLS; pc++) {
          const pTile = state.player[pr][pc];
          if (pTile && pTile.state === "attack" && (pTile.turnsLeft ?? 0) > 0) {
            pTile.turnsLeft += 1;
            if (!seen.has(pTile.formationId)) { seen.add(pTile.formationId); delayed++; }
          }
        }
      }
      if (delayed > 0) {
        const dLbl = trait === "time_lock" ? "Time Lock" : (trait === "soul_harvest" ? "Soul Harvest" : "Omen of Dread");
        perkNotes.push(`AI ${dLbl} +1⏳ (${delayed})`);
      }
    }
    if (trait === "supernova" || trait === "storm_conduit" || trait === "war_chant" || trait === "solar_flare") {
      const boostAmt = trait === "storm_conduit" ? 6 : (trait === "war_chant" ? 4 : 5);
      const boosted = new Set();
      for (let ar = 0; ar < ROWS; ar++) {
        for (let ac = 0; ac < COLS; ac++) {
          const ally = aiGrid[ar][ac];
          if (ally && ally.state === "attack" && ally.formationId !== u.formationId) {
            ally.bonusDmg = (ally.bonusDmg || 0) + boostAmt;
            if (ally.dmg != null) ally.dmg += boostAmt;
            if (ally.fullDmg != null) ally.fullDmg += boostAmt;
            boosted.add(ally.formationId);
          }
        }
      }
      if (boosted.size > 0) {
        const bLbl = trait === "storm_conduit" ? "Storm Conduit" : (trait === "war_chant" ? "War Chant" : (trait === "solar_flare" ? "Solar Flare" : "Supernova"));
        perkNotes.push(`AI ${bLbl} +${boostAmt} DMG (${boosted.size})`);
      }
    }
    if (trait === "chrono_haste" || trait === "time_lock") {
      const sped = new Set();
      for (let ar = 0; ar < ROWS; ar++) {
        for (let ac = 0; ac < COLS; ac++) {
          const ally = aiGrid[ar][ac];
          if (ally && ally.state === "attack" && ally.formationId !== u.formationId && (ally.turnsLeft ?? 0) > 1) {
            ally.turnsLeft = Math.max(1, ally.turnsLeft - 1);
            sped.add(ally.formationId);
          }
        }
      }
      if (sped.size > 0) perkNotes.push(`AI ${trait === "time_lock" ? "Time Lock" : "Chrono-Haste"} -1⏳ (${sped.size})`);
    }
    if (trait === "rootwall" || trait === "cairn_weaver" || trait === "bulwark_ward" || trait === "tidal_surge" || trait === "sanctuary_ward") {
      const wallBonus = trait === "bulwark_ward" ? 3 : ((trait === "cairn_weaver" || trait === "tidal_surge") ? 4 : ((u.typeId === "CGC" || trait === "sanctuary_ward") ? 6 : 5));
      let count = 0;
      for (let wr = 0; wr < ROWS; wr++) {
        for (let wc = 0; wc < COLS; wc++) {
          const w = aiGrid[wr][wc];
          if (w && w.state === "wall") {
            w.hp = (w.hp || WALL_BASE_HP) + wallBonus;
            w.maxHp = Math.max(w.maxHp || 0, w.hp);
            w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
            count++;
          }
        }
      }
      if (count > 0) {
        const wLbl = trait === "sanctuary_ward" ? "Sanctuary Ward" : (trait === "tidal_surge" ? "Tidal Surge" : (trait === "bulwark_ward" ? "Bulwark Ward" : (trait === "cairn_weaver" ? "Cairn Weaver" : "Rootwall")));
        perkNotes.push(`AI ${wLbl} +${wallBonus} HP`);
      }
    }
    let aiSplashDmg = 0;
    if (trait === "firebreath" || trait === "earthshaker" || trait === "starfall" || trait === "venom_coil" || trait === "solar_flare") {
      const splashAmt = (trait === "earthshaker" || trait === "solar_flare") ? 5 : 4;
      let frontPRow = -1;
      for (let pr = 0; pr < ROWS; pr++) {
        for (let pc = 0; pc < COLS; pc++) {
          if (state.player[pr][pc]) { frontPRow = pr; break; }
        }
        if (frontPRow !== -1) break;
      }
      if (frontPRow !== -1) {
        const hitUids = new Set();
        for (let pc = 0; pc < COLS; pc++) {
          const pTarget = state.player[frontPRow][pc];
          if (!pTarget) continue;
          const key = pTarget.state === "attack" ? `f_${pTarget.formationId}` : pTarget.uid;
          if (key && hitUids.has(key)) continue;
          if (key) hitUids.add(key);
          if (pTarget.state === "wall") {
            const dealt = Math.min(pTarget.hp, splashAmt);
            aiSplashDmg += dealt;
            pTarget.hp -= dealt;
            if (pTarget.hp <= 0) state.player[frontPRow][pc] = null;
            else pTarget.wallTier = computeWallTier(pTarget.hp, pTarget.wallBaseHp || WALL_BASE_HP);
          } else if (pTarget.state === "attack") {
            const fid = pTarget.formationId;
            const cur = pTarget.dmg || 1;
            const dealt = Math.min(cur, splashAmt);
            aiSplashDmg += dealt;
            if (splashAmt >= cur) {
              for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) if (state.player[rr][cc]?.formationId === fid) state.player[rr][cc] = null;
            } else {
              for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
                const t = state.player[rr][cc];
                if (t && t.formationId === fid) { t.dmgPenalty = (t.dmgPenalty || 0) + splashAmt; t.dmg = Math.max(1, t.dmg - splashAmt); if (t.fullDmg != null) t.fullDmg = Math.max(1, t.fullDmg - splashAmt); }
              }
            }
          } else {
            const curHp = pTarget.hp ?? IDLE_UNIT_HP[pTarget.tier] ?? 4;
            aiSplashDmg += Math.min(curHp, splashAmt);
            removeUnitByUid(state.player, pTarget.uid);
          }
        }
        const spLbl = trait === "solar_flare" ? "Solar Flare" : (trait === "venom_coil" ? "Venom Coil" : (trait === "starfall" ? "Starfall" : (trait === "earthshaker" ? "Earthshaker" : "Firebreath")));
        perkNotes.push(`AI ${spLbl} ${splashAmt} splash`);
      }
    }
    if (trait === "hellfire" || trait === "rune_blast" || trait === "blood_charge") {
      const adjSplash = trait === "rune_blast" ? 4 : 3;
      let hfHits = 0;
      for (const adjCol of [c - 1, c + 1]) {
        if (adjCol < 0 || adjCol >= COLS) continue;
        for (let pr = 0; pr < ROWS; pr++) {
          const pTarget = state.player[pr][adjCol];
          if (!pTarget) continue;
          if (pTarget.state === "wall") {
            const dealt = Math.min(pTarget.hp, adjSplash);
            aiSplashDmg += dealt;
            pTarget.hp -= dealt;
            if (pTarget.hp <= 0) state.player[pr][adjCol] = null;
            else pTarget.wallTier = computeWallTier(pTarget.hp, pTarget.wallBaseHp || WALL_BASE_HP);
          } else if (pTarget.state === "attack") {
            const pFid = pTarget.formationId;
            const cur = pTarget.dmg || 1;
            const dealt = Math.min(cur, adjSplash);
            aiSplashDmg += dealt;
            if (adjSplash >= cur) {
              for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) if (state.player[rr][cc]?.formationId === pFid) state.player[rr][cc] = null;
            } else {
              for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
                const t = state.player[rr][cc];
                if (t && t.formationId === pFid) { t.dmgPenalty = (t.dmgPenalty || 0) + adjSplash; t.dmg = Math.max(1, t.dmg - adjSplash); if (t.fullDmg != null) t.fullDmg = Math.max(1, t.fullDmg - adjSplash); }
              }
            }
          } else {
            const curHp = pTarget.hp ?? IDLE_UNIT_HP[pTarget.tier] ?? 4;
            aiSplashDmg += Math.min(curHp, adjSplash);
            removeUnitByUid(state.player, pTarget.uid);
          }
          hfHits++;
          break;
        }
      }
      if (hfHits > 0) perkNotes.push(`AI ${trait === "rune_blast" ? "Rune Blast" : (trait === "blood_charge" ? "Blood Charge" : "Hellfire")} ${adjSplash} splash`);
    }

    const fid = u.formationId;
    for (let ar = 0; ar < ROWS; ar++) {
      for (let ac = 0; ac < COLS; ac++) {
        if (aiGrid[ar][ac]?.formationId === fid) aiGrid[ar][ac] = null;
      }
    }
    state.enemy = flipGridRows(aiGrid);

    let heroDmg = 0;
    let totalAiDmgDealt = aiSplashDmg;
    let aiWallDmgDealt = 0;
    let totalThorns = 0;
    let totalWard = 0;
    let totalMpGained = 0;
    const shatteredIdles = [];
    let aiCoverReduced = false;
    let aiHeroShielded = false;
    let effectiveAiAtk = 0;
    const coverWallCells = [];
    const heroShieldedCols = [];
    let aiDevoured = 0;
    lanes.forEach((lane, idx) => {
      const laneAtk = lanes.length === 2
        ? (idx === 0 ? Math.ceil(atk / 2) : Math.floor(atk / 2))
        : atk;
      const res = applyEnemyColumnAttack(state, lane, laneAtk, null, {
        isIndirect: isTrueIndirect,
        isCoreArcher,
        isShieldbreaker,
        isArcaneSnipe,
        isSoulDevour
      });
      heroDmg += res.heroDmg;
      effectiveAiAtk += res.effectiveAtk ?? laneAtk;
      totalAiDmgDealt += res.totalDmgDealt || 0;
      aiWallDmgDealt += res.wallDmgDealt || 0;
      totalThorns += res.thornsDealt;
      totalWard += res.wardReduced;
      totalMpGained += res.mpGained;
      aiDevoured += res.devouredCount || 0;
      if (res.coverReduced) {
        aiCoverReduced = true;
        if (res.coverWallCell) coverWallCells.push(res.coverWallCell);
      }
      if (res.heroShieldedByWall) {
        aiHeroShielded = true;
        heroShieldedCols.push(lane);
      }
      if (res.shatteredIdles?.length) shatteredIdles.push(...res.shatteredIdles);
      if (res.heroArtifactNotes?.length) perkNotes.push(...res.heroArtifactNotes);
    });

    // AI Hero MP from combat damage dealt (+1 MP per DMG dealt)
    let aiMpEarned = 0;
    if (totalAiDmgDealt > 0) {
      aiMpEarned = addEnemyMp(state, totalAiDmgDealt);
    }
    if (trait === "arcane_surge" || trait === "arcane_blitz" || trait === "siege_conduit" || trait === "starfall") {
      const bonusMp = trait === "siege_conduit" ? 15 : ((trait === "starfall" || trait === "arcane_blitz") ? 10 : 5);
      aiMpEarned += addEnemyMp(state, bonusMp);
    }

    if ((trait === "mana_siphon" || trait === "soul_leech" || trait === "soul_harvest" || trait === "spell_mirror") && totalAiDmgDealt > 0) {
      const drainCap = trait === "soul_harvest" ? 20 : (trait === "soul_leech" ? 12 : 8);
      const stolen = Math.min(state.playerMp ?? 0, drainCap);
      if (stolen > 0) {
        state.playerMp = Math.max(0, (state.playerMp ?? 0) - stolen);
        addEnemyMp(state, stolen);
        const lbl = trait === "soul_harvest" ? "Soul Harvest" : (trait === "soul_leech" ? "Soul Leech" : (trait === "spell_mirror" ? "Spell Mirror" : "Mana Siphon"));
        perkNotes.push(`AI ${lbl} -${stolen} MP`);
      }
    }

    // Lifesteal only drains living units & Hero HP (walls don't bleed!)
    const aiLivingDmgDealt = Math.max(0, totalAiDmgDealt - aiWallDmgDealt);
    if (trait === "lifesteal" && aiLivingDmgDealt > 0) {
      const drainAmt = Math.max(2, Math.round(aiLivingDmgDealt * 0.4));
      const before = state.enemyHp ?? 50;
      const maxHp = state.enemyMaxHp ?? before;
      state.enemyHp = Math.min(maxHp, before + drainAmt);
      const gained = state.enemyHp - before;
      if (gained > 0) perkNotes.push(`AI Lifesteal +${gained} HP`);
    }

    if (aiDevoured > 0) {
      perkNotes.push(`AI Soul Devour +${aiDevoured * 6}`);
    }

    // AI Vampiric Fang artifact synergy
    if (state.enemyArtifact === "vampiric_fang" && atk > 0) {
      const vampAmt = Math.max(2, Math.round(atk * 0.15));
      const before = state.enemyHp ?? 50;
      const maxHp = state.enemyMaxHp ?? before;
      state.enemyHp = Math.min(maxHp, before + vampAmt);
      const gained = state.enemyHp - before;
      if (gained > 0) perkNotes.push(`AI Vampiric +${gained} HP`);
    }

    const colLabel = lanes.length === 2 ? `Cols ${c + 1}-${c + 2}` : `Col ${c + 1}`;
    const shownAtk = aiCoverReduced ? effectiveAiAtk : atk;
    if (aiCoverReduced) perkNotes.push(`50% wall cover (${atk}→${effectiveAiAtk})`);
    if (aiHeroShielded) perkNotes.push("Wall shields Hero");
    if (shatteredIdles.length) perkNotes.push(`SHATTERED idle ${shatteredIdles.map((s) => s.name).join(", ")}!`);
    if (totalThorns > 0) perkNotes.push(`Thorns -${totalThorns}`);
    if (totalWard > 0) perkNotes.push(`Ward -${totalWard} ATK`);
    if (totalMpGained > 0) perkNotes.push(`+${totalMpGained} MP`);
    if (aiMpEarned > 0) perkNotes.push(`AI +${aiMpEarned} MP`);
    const perkText = perkNotes.length ? ` [${perkNotes.join(" · ")}]` : "";

    steps.push({
      type: "enemy_attack",
      r: enemyAnchorR,
      c,
      lanes,
      atk: shownAtk,
      typeId: u.typeId,
      trait,
      heroDmg,
      coverWallCells,
      heroShieldedCols,
      thornsDealt: totalThorns,
      mpGained: totalMpGained,
      shatteredIdles,
      snapshot: cloneState(state),
      text: heroDmg > 0
        ? `AI ${colLabel} ${def.name} strikes for ${shownAtk} DMG (${heroDmg} to Your Hero)!${perkText}`
        : `AI ${colLabel} ${def.name} strikes for ${shownAtk} DMG (absorbed by your frontline)!${perkText}`
    });

    if ((state.playerHp ?? 50) <= 0) {
      state.outcome = "defeat";
      steps.push({
        type: "defeat",
        snapshot: cloneState(state),
        text: "DEFEAT! Your Hero has fallen. Try Reset!"
      });
      return true;
    }
    if ((state.enemyHp ?? 50) <= 0) {
      state.outcome = "victory";
      steps.push({
        type: "victory",
        snapshot: cloneState(state),
        text: "VICTORY! Enemy Hero fell!"
      });
      return true;
    }
  }

  if (readyAiFormations.length > 0) {
    compactPlayerGrid(aiGrid);
    recalcDamage(aiShadow);
    state.enemy = flipGridRows(aiGrid);
  }
  return false;
}

/**
 * Multi-turn Battle Mode end-of-turn resolution:
 * 1. Tick player Attack Formation timers & fire volleys reaching 0.
 * 2. In Skirmish Mode (aiEnabled): fire ready AI volleys & run active AI turn via `runAiTurn`.
 *    Otherwise: tick static enemy timers & execute attacks reaching 0.
 * 3. Regenerate Green Walls, advance turn, refill moves, and evaluate victory/defeat.
 */
export function endTurn(state, { runAiTurn = null } = {}) {
  const steps = [];
  if (state.outcome) return steps;

  // 1. Decrement turnsLeft on all player Attack Formations, apply charging auras & ramp power
  let tickedFormations = 0;
  const rampedCells = [];
  const chargeAuraNotes = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack") {
        const prevDmg = u.dmg;
        u.turnsLeft = Math.max(0, (u.turnsLeft ?? 1) - 1);
        if (u.isHead && u.isAnchor) {
          tickedFormations++;
          if ((u.chargeTotal ?? 1) >= 2) rampedCells.push({ r, c, prevDmg });
          const uDef = UNIT_TYPES[u.typeId];
          if (uDef?.trait === "mending_aura" && (u.turnsLeft ?? 0) > 0) {
            const before = state.playerHp ?? 50;
            const maxHp = state.playerMaxHp ?? before;
            state.playerHp = Math.min(maxHp, before + 3);
            if (state.playerHp > before) chargeAuraNotes.push(`Priestess Mending +${state.playerHp - before} HP`);
          }
          if ((uDef?.trait === "dread_drain" || uDef?.trait === "venom_coil") && (u.turnsLeft ?? 0) > 0) {
            const lanes = u.w === 2 ? [c, c + 1] : [c];
            let sapped = 0;
            const sappedFids = new Set();
            for (const lane of lanes) {
              for (let er = ROWS - 1; er >= 0; er--) {
                const et = state.enemy[er][lane];
                if (et && et.state === "attack" && !sappedFids.has(et.formationId)) {
                  sappedFids.add(et.formationId);
                  for (let rr = 0; rr < ROWS; rr++) {
                    for (let cc = 0; cc < COLS; cc++) {
                      const tile = state.enemy[rr][cc];
                      if (tile && tile.formationId === et.formationId) {
                        tile.dmgPenalty = (tile.dmgPenalty || 0) + 2;
                        tile.dmg = Math.max(1, (tile.dmg || 1) - 2);
                        if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg - 2);
                      }
                    }
                  }
                  sapped += 2;
                }
              }
            }
            if (sapped > 0) {
              for (let pr = 0; pr < ROWS; pr++) {
                for (let pc = 0; pc < COLS; pc++) {
                  const tile = state.player[pr][pc];
                  if (tile && tile.formationId === u.formationId) {
                    tile.bonusDmg = (tile.bonusDmg || 0) + sapped;
                  }
                }
              }
              chargeAuraNotes.push(`Death Knight drained ${sapped} DMG`);
            }
          }
        }
      }
    }
  }
  if (tickedFormations > 0) {
    recalcDamage(state);
    const boostedCells = rampedCells.filter(({ r, c, prevDmg }) => {
      const u = state.player[r][c];
      return u && u.dmg > prevDmg;
    }).map(({ r, c }) => ({ r, c }));
    const auraText = chargeAuraNotes.length ? ` [${chargeAuraNotes.join(" · ")}]` : "";
    steps.push({
      type: "charge",
      rampedCells: boostedCells,
      snapshot: cloneState(state),
      text: `Attack formations advance their charge...${auraText}`
    });
  }

  // Fire ready formations (turnsLeft === 0)
  const volleySteps = resolveVolley(state, { onlyReady: true });
  steps.push(...volleySteps);
  if (state.outcome) return steps;

  // Compact & cascade fired player formations BEFORE Enemy Phase so newly formed walls shield the frontline
  if (volleySteps.length > 0) {
    const postVolleyCascade = resolveBoard(state, "combat_cascade");
    if (postVolleyCascade.length) steps.push(...postVolleyCascade);
    if (isSymmetricDuel(state)) resolveEnemyCascade(state);
  }

  // Check Victory right after player volleys (in Skirmish AI / PvP / Siege Holdout / Weak-Spot Boss, obey scenario win rule!)
  const scType = state.scenario?.type;
  const allowBoardClearWin = !isSymmetricDuel(state) && scType !== "siege_holdout" && scType !== "weak_spot_boss" && scType !== "twin_seals";
  const enemyBoardCleared = allowBoardClearWin && countEnemies(state.enemy) === 0;
  if ((state.enemyHp ?? 50) <= 0 || enemyBoardCleared) {
    state.outcome = "victory";
    steps.push({
      type: "victory",
      snapshot: cloneState(state),
      text: (state.enemyHp ?? 50) <= 0
        ? "VICTORY! Enemy Hero defeated!"
        : "VICTORY! All enemies cleared!"
    });
    return steps;
  }

  // 2. Enemy Phase: Active AI Skirmish (symmetric: AI moves/casts FIRST, then AI volleys tick & fire!)
  if (state.aiEnabled) {
    if (typeof runAiTurn === "function") {
      const aiSteps = runAiTurn(state);
      if (Array.isArray(aiSteps) && aiSteps.length) steps.push(...aiSteps);
      if (state.outcome) return steps;
    }

    const ended = resolveAiVolleys(state, steps);
    if (ended) return steps;

    resolveEnemyCascade(state);
  } else {
    const readyEnemies = [];
    let tickedEnemies = 0;
    for (let c = 0; c < COLS; c++) {
      for (let r = ROWS - 1; r >= 0; r--) {
        const e = state.enemy[r][c];
        if (!e || e.isWall || e.isAnchor === false || e.timer == null) continue;
        const nextTimer = Math.max(0, e.timer - 1);
        if (e.uid) setEnemyUnitFields(state.enemy, e.uid, { timer: nextTimer });
        else e.timer = nextTimer;
        tickedEnemies++;
        if (nextTimer <= 0) readyEnemies.push({ r, c });
      }
    }
    if (tickedEnemies > 0 && readyEnemies.length === 0) {
      steps.push({
        type: "enemy_tick",
        snapshot: cloneState(state),
        text: "Enemy timers tick down..."
      });
    }

    for (const { r, c } of readyEnemies) {
      const enemy = state.enemy[r][c];
      if (!enemy) continue;
      const def = UNIT_TYPES[enemy.typeId] || UNIT_TYPES.E;
      const atk = enemy.atk ?? def.defaultAtk ?? UNIT_TYPES.E.defaultAtk;
      const lanes = (enemy.w || 1) === 2 ? [c, c + 1] : [c];
      let heroDmg = 0;
      let totalThorns = 0;
      let totalWard = 0;
      let totalMpGained = 0;
      const shatteredIdles = [];
      lanes.forEach((lane, idx) => {
        const laneAtk = lanes.length === 2
          ? (idx === 0 ? Math.ceil(atk / 2) : Math.floor(atk / 2))
          : atk;
        const res = applyEnemyColumnAttack(state, lane, laneAtk, { r, c });
        heroDmg += res.heroDmg;
        totalThorns += res.thornsDealt;
        totalWard += res.wardReduced;
        totalMpGained += res.mpGained;
        if (res.shatteredIdles?.length) shatteredIdles.push(...res.shatteredIdles);
      });
      const resetTimer = enemy.maxTimer || def.defaultTimer || UNIT_TYPES.E.defaultTimer;
      if (state.enemy[r][c]) {
        if (enemy.uid) setEnemyUnitFields(state.enemy, enemy.uid, { timer: resetTimer });
        else enemy.timer = resetTimer;
      }

      const colLabel = lanes.length === 2 ? `Cols ${c + 1}-${c + 2}` : `Col ${c + 1}`;
      const perkNotes = [];
      if (shatteredIdles.length) {
        perkNotes.push(`SHATTERED idle ${shatteredIdles.map((s) => s.name).join(", ")}!`);
      }
      if (totalThorns > 0) perkNotes.push(`Thorns -${totalThorns}`);
      if (totalWard > 0) perkNotes.push(`Ward -${totalWard} ATK`);
      if (totalMpGained > 0) perkNotes.push(`+${totalMpGained} MP`);
      const perkText = perkNotes.length ? ` [${perkNotes.join(" · ")}]` : "";

      steps.push({
        type: "enemy_attack",
        r,
        c,
        lanes,
        atk,
        heroDmg,
        thornsDealt: totalThorns,
        mpGained: totalMpGained,
        shatteredIdles,
        snapshot: cloneState(state),
        text: heroDmg > 0
          ? `${colLabel} ${def.name} strikes for ${atk} ATK (${heroDmg} to Your Hero)!${perkText}`
          : `${colLabel} ${def.name} strikes for ${atk} ATK (blocked by your frontline)!${perkText}`
      });

      if ((state.playerHp ?? 50) <= 0) {
        state.outcome = "defeat";
        steps.push({
          type: "defeat",
          snapshot: cloneState(state),
          text: "DEFEAT! Your Hero has fallen. Try Reset!"
        });
        return steps;
      }
      const scTypeStatic = state.scenario?.type;
      const allowBoardClearStatic = scTypeStatic !== "siege_holdout" && scTypeStatic !== "weak_spot_boss" && scTypeStatic !== "twin_seals";
      if ((state.enemyHp ?? 50) <= 0 || (allowBoardClearStatic && countEnemies(state.enemy) === 0)) {
        state.outcome = "victory";
        steps.push({
          type: "victory",
          snapshot: cloneState(state),
          text: "VICTORY! Enemy fell to your Crimson Thorns!"
        });
        return steps;
      }
    }
  }

  // 2.9 Bespoke Boss Encounter Passives (Act VI) & Conditional Scenario Events (Act VII)
  if (state.bossId && !state.outcome) {
    triggerBossTurnPassive(state, steps);
  }
  if (state.scenario && !state.outcome) {
    advanceScenarioEndOfTurn(state, steps);
    if (state.outcome) return steps;
  }

  // 3. Compact gaps, cascade any newly aligned formations/walls/fusions, apply Commander Cairn Regrowth, advance turn
  const postEnemyCascade = resolveBoard(state, "combat_cascade");
  if (postEnemyCascade.length) steps.push(...postEnemyCascade);

  // Commander Wall Trait: Warchief Cormac's Cairn Regrowth (+3 HP to damaged walls each turn in Battle Mode)
  const regenCells = [];
  if (state.mode === "battle" && getCommander(state.playerCommander, state.playerFaction).wallTrait === "regrowth") {
    for (let wr = 0; wr < ROWS; wr++) {
      for (let wc = 0; wc < COLS; wc++) {
        const w = state.player[wr][wc];
        if (!w || w.state !== "wall") continue;
        const maxCap = Math.max(w.maxHp || 0, w.wallBaseHp || WALL_BASE_HP);
        if (w.hp < maxCap) {
          w.hp = Math.min(maxCap, w.hp + 3);
          w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
          regenCells.push({ r: wr, c: wc });
        }
      }
    }
  }
  if (state.mode === "battle" && state.aiEnabled && getCommander(state.enemyCommander, state.enemyFaction).wallTrait === "regrowth") {
    for (let wr = 0; wr < ROWS; wr++) {
      for (let wc = 0; wc < COLS; wc++) {
        const w = state.enemy[wr][wc];
        if (!w || w.state !== "wall") continue;
        const maxCap = Math.max(w.maxHp || 0, w.wallBaseHp || WALL_BASE_HP);
        if (w.hp < maxCap) {
          w.hp = Math.min(maxCap, w.hp + 3);
          w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
        }
      }
    }
  }

  recalcDamage(state);
  state.turn = (state.turn || 1) + 1;
  const cascadeBonus = state.pendingBonusMoves || 0;
  state.pendingBonusMoves = 0;
  state.moves = (state.movesPerTurn || 3) + cascadeBonus;
  state.freeReinforceUsed = false;
  state.enemyFreeReinforceUsed = false;
  const turnNotes = [];
  if (cascadeBonus > 0) turnNotes.push(`Cascade +${cascadeBonus} Move${cascadeBonus === 1 ? "" : "s"}`);
  if (regenCells.length > 0) turnNotes.push(`Cairn Regrowth: +3 HP to ${regenCells.length} wall${regenCells.length === 1 ? "" : "s"}`);
  const turnNoteText = turnNotes.length > 0 ? ` [${turnNotes.join(" · ")}]` : "";
  steps.push({
    type: "turn",
    regenCells,
    snapshot: cloneState(state),
    text: `Turn ${state.turn} begins! ${state.moves} moves ready.${turnNoteText}`
  });

  return steps;
}

export function countOccupiedTiles(grid) {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r][c]) count++;
    }
  }
  return count;
}

export function countActiveByTier(grid, tier) {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (u && u.isAnchor && u.tier === tier) count++;
    }
  }
  return count;
}

export function applyHeroLevelCaps(state, caps) {
  if (!state || state.mode !== "battle" || !caps) return state;
  const tileCap = Math.max(12, Math.min(44, Math.floor(Number(caps.tileCap) || REINFORCE_TILE_TARGET)));
  state.heroLevel = Math.max(1, Math.min(10, Math.floor(Number(caps.level) || 1)));
  state.reinforceTileCap = tileCap;
  state.maxActiveElites = Math.max(1, Math.min(6, Math.floor(Number(caps.maxActiveElites) || MAX_ACTIVE_ELITES)));
  state.maxActiveChamps = Math.max(1, Math.min(4, Math.floor(Number(caps.maxActiveChamps) || MAX_ACTIVE_CHAMPIONS)));
  state.reinforceMaxUnits = Math.max(4, Math.min(24, Math.floor(Number(caps.reinforceMaxUnits) || REINFORCE_MAX_UNITS)));
  state.maxSpecialtyPerCall = Math.max(1, Math.min(3, Math.floor(Number(caps.maxSpecialtyPerCall) || MAX_SPECIALTY_PER_CALL)));
  if ((state.turn || 1) === 1 && !state.outcome && caps.reserves) {
    state.reserves = {
      elites: safeNum(caps.reserves.elites, DEFAULT_RESERVES.elites, 0, 99),
      champions: safeNum(caps.reserves.champions, DEFAULT_RESERVES.champions, 0, 99)
    };
  }
  return state;
}

export function getReinforceSummary(state, grid = state?.player) {
  const tileCap = Math.max(1, state?.reinforceTileCap || REINFORCE_TILE_TARGET);
  const maxActiveElites = Math.max(1, state?.maxActiveElites || MAX_ACTIVE_ELITES);
  const maxActiveChamps = Math.max(1, state?.maxActiveChamps || MAX_ACTIVE_CHAMPIONS);
  const occupiedTiles = grid ? countOccupiedTiles(grid) : 0;
  const tilesAvailable = Math.max(0, tileCap - occupiedTiles);
  const activeElites = grid ? countActiveByTier(grid, "elite") : 0;
  const activeChamps = grid ? countActiveByTier(grid, "champion") : 0;
  const reserves = {
    elites: Math.max(0, state?.reserves?.elites ?? DEFAULT_RESERVES.elites),
    champions: Math.max(0, state?.reserves?.champions ?? DEFAULT_RESERVES.champions)
  };
  return {
    occupiedTiles,
    tileCap,
    tilesAvailable,
    activeElites,
    maxActiveElites,
    activeChamps,
    maxActiveChamps,
    reserves,
    canReinforce: Boolean(state && grid && canCallReinforcements(state, grid))
  };
}

function findRearSpawnSlot(grid, col, w, h) {
  if (col < 0 || col + w > COLS) return null;
  let lastOcc = -1;
  for (let dc = 0; dc < w; dc++) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (grid[r][col + dc]) {
        if (r > lastOcc) lastOcc = r;
        break;
      }
    }
  }
  if (lastOcc + 1 + h > ROWS) return null;
  return { r: ROWS - h, c: col };
}

/**
 * Checks whether a compacted grid has any unformed match (horizontal wall,
 * vertical core attack, or Elite/Champion activation) ready to auto-trigger.
 */
export function hasAutoMatch(grid) {
  // 1. Horizontal 3+ Core idle units
  for (let r = 0; r < ROWS; r++) {
    let run = 0;
    let prevColor = null;
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (u && u.state === "idle" && u.tier === "core") {
        if (u.color === prevColor) run++;
        else { prevColor = u.color; run = 1; }
        if (run >= 3) return true;
      } else {
        prevColor = null;
        run = 0;
      }
    }
  }

  // 2. Vertical 3+ Core idle units
  for (let c = 0; c < COLS; c++) {
    let run = 0;
    let prevColor = null;
    for (let r = 0; r < ROWS; r++) {
      const u = grid[r][c];
      if (u && u.state === "idle" && u.tier === "core") {
        if (u.color === prevColor) run++;
        else { prevColor = u.color; run = 1; }
        if (run >= 3) return true;
      } else {
        prevColor = null;
        run = 0;
      }
    }
  }

  // 3. Elite 1x2 activation (2 matching Core idle behind)
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      const el = grid[r][c];
      if (!el || !el.isAnchor || el.state !== "idle" || el.tier !== "elite") continue;
      const b1 = grid[r + 2][c];
      const b2 = grid[r + 3][c];
      if (
        b1 && b2 &&
        b1.state === "idle" && b2.state === "idle" &&
        b1.tier === "core" && b2.tier === "core" &&
        b1.color === el.color && b2.color === el.color
      ) return true;
    }
  }

  // 4. Champion 2x2 activation (4 matching Core idle behind)
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 2; c++) {
      const ch = grid[r][c];
      if (!ch || !ch.isAnchor || ch.state !== "idle" || ch.tier !== "champion") continue;
      const req = [
        grid[r + 2][c], grid[r + 3][c],
        grid[r + 2][c + 1], grid[r + 3][c + 1]
      ];
      if (req.every((u) => u && u.state === "idle" && u.tier === "core" && u.color === ch.color)) {
        return true;
      }
    }
  }

  return false;
}

function shuffleWithRng(arr, state) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRng(state) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function isFreeReinforceAvailable(state) {
  return Boolean(state && state.mode === "battle" && state.artifact === "kings_crown" && !state.freeReinforceUsed);
}

export function canCallReinforcements(state, grid = state.player) {
  if (!state || state.mode !== "battle" || state.outcome) return false;
  if ((state.moves ?? 0) < 1 && !isFreeReinforceAvailable(state)) return false;
  const tileCap = Math.max(1, state.reinforceTileCap || REINFORCE_TILE_TARGET);
  if (countOccupiedTiles(grid) >= tileCap) return false;
  for (let c = 0; c < COLS; c++) {
    if (findRearSpawnSlot(grid, c, 1, 1)) return true;
  }
  return false;
}

/**
 * Spawns deterministic reinforcements into open rear slots of `grid` (battle mode).
 * Costs 1 Move, avoids creating immediate 3-in-a-row walls/attacks or multi-tile
 * activations on compaction, and compacts units forward cleanly.
 */
export function callReinforcements(state, grid = state.player, opts = {}) {
  const { free = false, guaranteeElite = false, faction = null, loadout = null } = opts;
  const steps = [];
  if (!free && !canCallReinforcements(state, grid)) return steps;
  if (free && (!state || state.mode !== "battle" || state.outcome)) return steps;

  const activeFaction = faction || state.playerFaction || "south";
  const activeLoadout = loadout || state.playerLoadout || null;
  const savedSeed = state.rngSeed;
  const workGrid = cloneState(grid);
  const visualGrid = cloneState(grid);
  const workReserves = {
    elites: Math.max(0, state.reserves?.elites ?? DEFAULT_RESERVES.elites),
    champions: Math.max(0, state.reserves?.champions ?? DEFAULT_RESERVES.champions)
  };
  const spawnedUids = [];
  const counts = { core: 0, elite: 0, champion: 0 };

  const findVisualRearSlot = (g, col, w, h) => {
    for (let r = ROWS - h; r >= 0; r--) {
      let ok = true;
      for (let dr = 0; dr < h && ok; dr++) {
        for (let dc = 0; dc < w; dc++) {
          if (g[r + dr][col + dc]) { ok = false; break; }
        }
      }
      if (ok) return { r, c: col };
    }
    return null;
  };

  const tryPlaceTier = (tier) => {
    const ids = getPoolIdsForTier(tier, { faction: activeFaction, loadout: activeLoadout });
    const def = UNIT_TYPES[ids[0]];
    const maxCol = COLS - def.w;
    const cols = shuffleWithRng(Array.from({ length: maxCol + 1 }, (_, i) => i), state);
    const types = shuffleWithRng(ids, state);

    for (const col of cols) {
      const slot = findRearSpawnSlot(workGrid, col, def.w, def.h);
      if (!slot) continue;

      for (const typeId of types) {
        const trial = cloneState(workGrid);
        if (!placePlayerUnit(trial, slot.r, slot.c, typeId)) continue;
        compactPlayerGrid(trial);
        if (hasAutoMatch(trial)) continue;

        const uid = nextUid();
        placePlayerUnit(workGrid, slot.r, slot.c, typeId, { uid });
        compactPlayerGrid(workGrid);
        const visSlot = findVisualRearSlot(visualGrid, col, def.w, def.h) || slot;
        placePlayerUnit(visualGrid, visSlot.r, visSlot.c, typeId, { uid });
        spawnedUids.push(uid);
        counts[tier]++;
        return true;
      }
    }
    return false;
  };

  const tileCap = Math.max(1, state.reinforceTileCap || REINFORCE_TILE_TARGET);
  const maxActiveElites = Math.max(1, state.maxActiveElites || MAX_ACTIVE_ELITES);
  const maxActiveChamps = Math.max(1, state.maxActiveChamps || MAX_ACTIVE_CHAMPIONS);
  const maxUnitsPerCall = Math.max(1, state.reinforceMaxUnits || REINFORCE_MAX_UNITS);
  const maxSpecialtyPerCall = Math.max(1, state.maxSpecialtyPerCall || MAX_SPECIALTY_PER_CALL);
  const startOccupied = countOccupiedTiles(workGrid);

  if (
    guaranteeElite &&
    workReserves.elites > 0 &&
    countActiveByTier(workGrid, "elite") < maxActiveElites &&
    countOccupiedTiles(workGrid) + 2 <= Math.max(tileCap, ROWS * COLS)
  ) {
    if (tryPlaceTier("elite")) {
      workReserves.elites -= 1;
    }
  }

  while (spawnedUids.length < maxUnitsPerCall && countOccupiedTiles(workGrid) < tileCap) {
    const tilesLeft = tileCap - countOccupiedTiles(workGrid);
    const specialtySpawned = counts.elite + counts.champion;
    const roll = nextRng(state);
    let placed = false;

    if (
      roll < 0.08 &&
      tilesLeft >= 4 &&
      specialtySpawned < maxSpecialtyPerCall &&
      workReserves.champions > 0 &&
      countActiveByTier(workGrid, "champion") < maxActiveChamps
    ) {
      placed = tryPlaceTier("champion");
      if (placed) workReserves.champions -= 1;
    }
    if (
      !placed &&
      roll < 0.24 &&
      tilesLeft >= 2 &&
      specialtySpawned < maxSpecialtyPerCall &&
      workReserves.elites > 0 &&
      countActiveByTier(workGrid, "elite") < maxActiveElites
    ) {
      placed = tryPlaceTier("elite");
      if (placed) workReserves.elites -= 1;
    }
    if (!placed && tilesLeft >= 1) {
      placed = tryPlaceTier("core");
    }
    if (!placed) break;
  }

  if (spawnedUids.length === 0) {
    state.rngSeed = savedSeed;
    return steps;
  }

  if (!free) {
    const usedFreeCrown = isFreeReinforceAvailable(state);
    if (usedFreeCrown) {
      state.freeReinforceUsed = true;
    } else {
      state.moves -= 1;
    }
  }
  state.reserves = workReserves;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) grid[r][c] = visualGrid[r][c];
  }

  const endOccupied = countOccupiedTiles(workGrid);
  const tilesAdded = Math.max(0, endOccupied - startOccupied);
  const details = [];
  if (counts.champion) details.push(`${counts.champion} Champion`);
  if (counts.elite) details.push(`${counts.elite} Elite`);
  if (counts.core) details.push(`${counts.core} Core`);

  steps.push({
    type: "reinforce",
    spawnedUids,
    tilesAdded,
    snapshot: cloneState(state),
    text: `Reinforcements arrived! +${tilesAdded} tile${tilesAdded === 1 ? "" : "s"} (${details.join(", ")}) → ${endOccupied}/${tileCap} tiles.`
  });

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) grid[r][c] = workGrid[r][c];
  }
  steps.push({
    type: "compact",
    snapshot: cloneState(state),
    text: "Reinforcements march into formation."
  });

  return steps;
}

export function canCastHeroSpell(state) {
  return Boolean(
    state &&
    state.mode === "battle" &&
    !state.outcome &&
    (state.playerMp ?? 0) >= (state.playerMaxMp ?? 100)
  );
}

/**
 * Casts the player's equipped Battle Mode Hero Spell at 100 MP (costs 0 Moves).
 * Returns animated steps for the UI (and victory step if enemies/hero fall).
 */
export function castHeroSpell(state, targetCol = null) {
  const steps = [];
  if (!canCastHeroSpell(state)) return steps;
  const spellId = hasOwn(HERO_SPELLS, state.heroSpellId) ? state.heroSpellId : "smite";
  const spell = HERO_SPELLS[spellId];
  if (spell.targeted && (targetCol == null || targetCol < 0 || targetCol >= COLS)) return steps;

  const syncAiEnemyGrid = () => {
    if (!isSymmetricDuel(state)) return;
    resolveEnemyCascade(state);
  };

  if (spellId === "rally") {
    const rSteps = callReinforcements(state, state.player, { free: true, guaranteeElite: true });
    if (!rSteps.length) return steps;
    state.playerMp = 0;
    steps.push({
      type: "hero_spell",
      spellId,
      snapshot: cloneState(state),
      text: "⚡ War Horn sounds! Free reinforcements charge onto the field!"
    });
    steps.push(...rSteps);
    return steps;
  }

  state.playerMp = 0;

  if (spellId === "smite") {
    let rem = 15;
    let smiteHitHostage = false;
    let smiteWeakSpotDmg = 0;
    const impactCells = [];
    const hitKeys = new Set();
    for (let er = ROWS - 1; er >= 0 && rem > 0; er--) {
      const target = state.enemy[er][targetCol];
      if (!target) continue;
      const key = target.state === "attack" ? `fid_${target.formationId}` : target.uid;
      if (key && hitKeys.has(key)) continue;
      if (key) hitKeys.add(key);
      const res = applyEnemyDamage(state.enemy, er, targetCol, rem, { battleMode: true });
      if (res.hitHostage) { smiteHitHostage = true; rem = 0; impactCells.push({ r: er, c: targetCol }); break; }
      if (res.deflected) { rem = 0; impactCells.push({ r: er, c: targetCol }); break; }
      if (res.weakSpotDmg > 0) { smiteWeakSpotDmg += res.weakSpotDmg; rem = 0; impactCells.push({ r: er, c: targetCol }); break; }
      rem -= res.dealt;
      impactCells.push({ r: er, c: targetCol });
    }
    if (smiteHitHostage) {
      state.outcome = "defeat";
      steps.push({
        type: "defeat",
        snapshot: cloneState(state),
        text: "DEFEAT! Solar Smite struck the Prisoner Cart!"
      });
      return steps;
    }
    if (smiteWeakSpotDmg > 0) rem = smiteWeakSpotDmg;
    let heroDmg = 0;
    const smiteNotes = [];
    if (rem > 0) {
      const hRes = applyHeroDamage(state, "enemy", rem);
      heroDmg = hRes.hpLost;
      if (isSymmetricDuel(state) && heroDmg > 0 && hRes.mpAbsorbed === 0) addEnemyMp(state, heroDmg * 2);
      if (hRes.notes.length) smiteNotes.push(...hRes.notes);
    }
    syncAiEnemyGrid();
    const heroNote = heroDmg > 0 ? ` (${heroDmg} to Enemy Hero)` : "";
    const extraNote = smiteNotes.length ? ` [${smiteNotes.join(" · ")}]` : "";
    steps.push({
      type: "hero_spell",
      spellId,
      col: targetCol,
      impactCells,
      heroDmg,
      snapshot: cloneState(state),
      text: `⚡ Solar Smite strikes Col ${targetCol + 1} for 15 DMG${heroNote}!${extraNote}`
    });
    resolveTwinSealsCheck(state, steps);
  } else if (spellId === "shatter") {
    const shatteredCells = [];
    const behindCoords = [];
    let brokenAiWalls = 0;
    for (let er = ROWS - 1; er >= 0; er--) {
      for (let ec = 0; ec < COLS; ec++) {
        const cell = state.enemy[er][ec];
        if (cell && (cell.isWall || cell.state === "wall")) {
          if (cell.state === "wall") brokenAiWalls++;
          shatteredCells.push({ r: er, c: ec });
          state.enemy[er][ec] = null;
          if (er - 1 >= 0) behindCoords.push({ r: er - 1, c: ec });
        }
      }
    }
    const siphon = triggerWallBrokenTrait(state, "enemy", brokenAiWalls);
    const siphonNote = siphon.mpGained > 0 ? ` [AI ${siphon.label} +${siphon.mpGained} MP]` : "";
    const impactCells = [];
    const hitUids = new Set();
    let shatterHostageHit = false;
    for (const pos of behindCoords) {
      const target = getEnemyUnitAnchor(state.enemy, pos.r, pos.c);
      if (!target || target.isWall || target.state === "wall") continue;
      const key = target.state === "attack" ? `fid_${target.formationId}` : (target.uid || `${pos.r}_${pos.c}`);
      if (hitUids.has(key)) continue;
      hitUids.add(key);
      const sRes = applyEnemyDamage(state.enemy, pos.r, pos.c, 4, { battleMode: true });
      if (sRes.hitHostage) shatterHostageHit = true;
      if (sRes.weakSpotDmg > 0) applyHeroDamage(state, "enemy", sRes.weakSpotDmg);
      impactCells.push({ r: pos.r, c: pos.c });
    }
    syncAiEnemyGrid();
    steps.push({
      type: "hero_spell",
      spellId,
      shatteredCells,
      impactCells,
      snapshot: cloneState(state),
      text: shatteredCells.length
        ? `⚡ Wallbreaker shatters ${shatteredCells.length} wall${shatteredCells.length === 1 ? "" : "s"}${impactCells.length ? ` and blasts ${impactCells.length} unit${impactCells.length === 1 ? "" : "s"} behind for 4 DMG` : ""}!${siphonNote}`
        : "⚡ Wallbreaker shakes the enemy line (no enemy walls stood)."
    });
    if (shatterHostageHit) {
      state.outcome = "defeat";
      if (state.scenario) state.scenario.hostageHit = true;
      steps.push({
        type: "defeat",
        snapshot: cloneState(state),
        text: "DEFEAT! Wallbreaker debris struck the Prisoner Cart!"
      });
      return steps;
    }
    resolveTwinSealsCheck(state, steps);
  } else if (spellId === "chrono") {
    const delayedCells = [];
    const delayedKeys = new Set();
    for (let er = 0; er < ROWS; er++) {
      for (let ec = 0; ec < COLS; ec++) {
        const e = state.enemy[er][ec];
        if (!e || e.isWall || e.state === "wall" || e.isAnchor === false) continue;
        if (e.timer != null) {
          const key = e.uid || `${er}_${ec}`;
          if (delayedKeys.has(key)) continue;
          delayedKeys.add(key);
          const nextT = e.timer + 1;
          if (e.uid) setEnemyUnitFields(state.enemy, e.uid, { timer: nextT });
          else e.timer = nextT;
          delayedCells.push({ r: er, c: ec });
        } else if (e.state === "attack" && e.isHead && (e.turnsLeft ?? 0) > 0) {
          const key = `fid_${e.formationId}`;
          if (delayedKeys.has(key)) continue;
          delayedKeys.add(key);
          for (let sr = 0; sr < ROWS; sr++) {
            for (let sc = 0; sc < COLS; sc++) {
              const stTile = state.enemy[sr][sc];
              if (stTile && stTile.formationId === e.formationId) stTile.turnsLeft += 1;
            }
          }
          delayedCells.push({ r: er, c: ec });
        }
      }
    }
    const spedCells = [];
    const spedFids = new Set();
    for (let pr = 0; pr < ROWS; pr++) {
      for (let pc = 0; pc < COLS; pc++) {
        const u = state.player[pr][pc];
        if (!u || u.state !== "attack") continue;
        if ((u.turnsLeft ?? 1) > 1) {
          u.turnsLeft = Math.max(1, u.turnsLeft - 1);
          if (u.isHead && u.isAnchor && !spedFids.has(u.formationId)) {
            spedFids.add(u.formationId);
            spedCells.push({ r: pr, c: pc });
          }
        }
      }
    }
    recalcDamage(state);
    if (isSymmetricDuel(state)) {
      const aiFlip = flipGridRows(state.enemy);
      recalcDamage({ mode: "battle", player: aiFlip, artifact: state.enemyArtifact || "none" });
      state.enemy = flipGridRows(aiFlip);
    }
    steps.push({
      type: "hero_spell",
      spellId,
      delayedCells,
      spedCells,
      snapshot: cloneState(state),
      text: `⚡ Time Warp! +1⏳ to ${delayedCells.length} enem${delayedCells.length === 1 ? "y" : "ies"} & -1⏳ to ${spedCells.length} charging formation${spedCells.length === 1 ? "" : "s"}!`
    });
  } else if (spellId === "mend") {
    const before = state.playerHp ?? 50;
    const maxHp = state.playerMaxHp ?? before;
    state.playerHp = Math.min(maxHp, before + 15);
    const healed = state.playerHp - before;
    const fortifiedWallCells = [];
    for (let pr = 0; pr < ROWS; pr++) {
      for (let pc = 0; pc < COLS; pc++) {
        const w = state.player[pr][pc];
        if (w && w.state === "wall") {
          w.hp = (w.hp || WALL_BASE_HP) + 6;
          w.maxHp = Math.max(w.maxHp ?? w.hp, w.hp);
          w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
          fortifiedWallCells.push({ r: pr, c: pc });
        }
      }
    }
    steps.push({
      type: "hero_spell",
      spellId,
      healed,
      fortifiedWallCells,
      snapshot: cloneState(state),
      text: `⚡ Divine Mend heals +${healed} Hero HP${fortifiedWallCells.length ? ` & fortifies ${fortifiedWallCells.length} wall${fortifiedWallCells.length === 1 ? "" : "s"} (+6 HP)` : ""}!`
    });
  }

  const scTypeSpell = state.scenario?.type;
  const allowBoardClearSpell = scTypeSpell !== "siege_holdout" && scTypeSpell !== "weak_spot_boss" && scTypeSpell !== "twin_seals";
  if (!state.outcome && ((state.enemyHp ?? 50) <= 0 || (allowBoardClearSpell && !isSymmetricDuel(state) && countEnemies(state.enemy) === 0))) {
    state.outcome = "victory";
    steps.push({
      type: "victory",
      snapshot: cloneState(state),
      text: (state.enemyHp ?? 50) <= 0
        ? "VICTORY! Enemy Hero defeated by Hero Spell!"
        : "VICTORY! All enemies cleared by Hero Spell!"
    });
  }

  return steps;
}

export function canCastEnemyHeroSpell(state) {
  return Boolean(
    state &&
    state.mode === "battle" &&
    state.aiEnabled &&
    !state.outcome &&
    (state.enemyMp ?? 0) >= (state.enemyMaxMp ?? 100)
  );
}

/**
 * Symmetric AI Hero Spell casting at 100 enemyMp (costs 0 AI moves).
 */
export function castEnemyHeroSpell(state, targetCol = null) {
  const steps = [];
  if (!canCastEnemyHeroSpell(state)) return steps;
  const spellId = hasOwn(HERO_SPELLS, state.enemySpellId) ? state.enemySpellId : "smite";
  const spell = HERO_SPELLS[spellId];
  if (spell.targeted && (targetCol == null || targetCol < 0 || targetCol >= COLS)) return steps;

  state.enemyMp = 0;

  if (spellId === "smite") {
    const res = applyEnemyColumnAttack(state, targetCol, 15, null);
    const heroNote = res.heroDmg > 0 ? ` (${res.heroDmg} to Your Hero)` : "";
    steps.push({
      type: "enemy_hero_spell",
      spellId,
      col: targetCol,
      impactCells: res.impactCells || [],
      heroDmg: res.heroDmg,
      mpGained: res.mpGained || 0,
      shatteredIdles: res.shatteredIdles || [],
      snapshot: cloneState(state),
      text: `⚡ AI casts Solar Smite down Col ${targetCol + 1} for 15 DMG${heroNote}!`
    });
    const postSmiteCascade = resolveBoard(state, "combat_cascade");
    if (postSmiteCascade.length) steps.push(...postSmiteCascade);
  } else if (spellId === "shatter") {
    const shatteredCells = [];
    const behindCoords = [];
    for (let pr = 0; pr < ROWS; pr++) {
      for (let pc = 0; pc < COLS; pc++) {
        const w = state.player[pr][pc];
        if (w && w.state === "wall") {
          shatteredCells.push({ r: pr, c: pc });
          state.player[pr][pc] = null;
          if (pr + 1 < ROWS) behindCoords.push({ r: pr + 1, c: pc });
        }
      }
    }
    const impactCells = [];
    const hitKeys = new Set();
    for (const pos of behindCoords) {
      const target = state.player[pos.r][pos.c];
      if (!target || target.state === "wall") continue;
      const key = target.state === "attack" ? `fid_${target.formationId}` : target.uid;
      if (key && hitKeys.has(key)) continue;
      if (key) hitKeys.add(key);
      if (target.state === "attack") {
        const fid = target.formationId;
        const cur = target.dmg || 1;
        if (4 >= cur) {
          for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) if (state.player[rr][cc]?.formationId === fid) state.player[rr][cc] = null;
        } else {
          for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
            const t = state.player[rr][cc];
            if (t && t.formationId === fid) {
              t.dmgPenalty = (t.dmgPenalty || 0) + 4;
              t.dmg = Math.max(1, t.dmg - 4);
              if (t.fullDmg != null) t.fullDmg = Math.max(1, t.fullDmg - 4);
            }
          }
        }
      } else {
        removeUnitByUid(state.player, target.uid);
      }
      impactCells.push({ r: pos.r, c: pos.c });
    }
    steps.push({
      type: "enemy_hero_spell",
      spellId,
      shatteredCells,
      impactCells,
      snapshot: cloneState(state),
      text: shatteredCells.length
        ? `⚡ AI casts Wallbreaker, shattering ${shatteredCells.length} of your wall${shatteredCells.length === 1 ? "" : "s"}!`
        : "⚡ AI casts Wallbreaker!"
    });
    const postSpellCascade = resolveBoard(state, "combat_cascade");
    if (postSpellCascade.length) steps.push(...postSpellCascade);
  } else if (spellId === "chrono") {
    const delayedCells = [];
    const delayedFids = new Set();
    for (let pr = 0; pr < ROWS; pr++) {
      for (let pc = 0; pc < COLS; pc++) {
        const u = state.player[pr][pc];
        if (!u || u.state !== "attack") continue;
        u.turnsLeft = (u.turnsLeft ?? 1) + 1;
        if (u.isHead && u.isAnchor && !delayedFids.has(u.formationId)) {
          delayedFids.add(u.formationId);
          delayedCells.push({ r: pr, c: pc });
        }
      }
    }
    recalcDamage(state);

    const aiGrid = flipGridRows(state.enemy);
    const spedCells = [];
    const spedFids = new Set();
    for (let ar = 0; ar < ROWS; ar++) {
      for (let ac = 0; ac < COLS; ac++) {
        const u = aiGrid[ar][ac];
        if (!u || u.state !== "attack") continue;
        if ((u.turnsLeft ?? 1) > 1) {
          u.turnsLeft = Math.max(1, u.turnsLeft - 1);
          if (u.isHead && u.isAnchor && !spedFids.has(u.formationId)) {
            spedFids.add(u.formationId);
            spedCells.push({ r: ROWS - ar - (u.h || 1), c: ac });
          }
        }
      }
    }
    recalcDamage({ mode: "battle", player: aiGrid, artifact: state.enemyArtifact || "none" });
    state.enemy = flipGridRows(aiGrid);
    steps.push({
      type: "enemy_hero_spell",
      spellId,
      delayedCells,
      spedCells,
      snapshot: cloneState(state),
      text: `⚡ AI casts Time Warp! +1⏳ to ${delayedCells.length} of your formation${delayedCells.length === 1 ? "" : "s"} & -1⏳ to AI charges!`
    });
  } else if (spellId === "mend") {
    const before = state.enemyHp ?? 50;
    const maxHp = state.enemyMaxHp ?? before;
    state.enemyHp = Math.min(maxHp, before + 15);
    const healed = state.enemyHp - before;
    const fortifiedWallCells = [];
    for (let er = 0; er < ROWS; er++) {
      for (let ec = 0; ec < COLS; ec++) {
        const w = state.enemy[er][ec];
        if (w && w.state === "wall") {
          w.hp = (w.hp || WALL_BASE_HP) + 6;
          w.maxHp = Math.max(w.maxHp ?? w.hp, w.hp);
          w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
          fortifiedWallCells.push({ r: er, c: ec });
        }
      }
    }
    steps.push({
      type: "enemy_hero_spell",
      spellId,
      healed,
      fortifiedWallCells,
      snapshot: cloneState(state),
      text: `⚡ AI casts Divine Mend (+${healed} Enemy HP${fortifiedWallCells.length ? ` & +6 HP to ${fortifiedWallCells.length} AI wall${fortifiedWallCells.length === 1 ? "" : "s"}` : ""})!`
    });
  } else if (spellId === "rally") {
    const aiShadow = {
      mode: "battle",
      player: flipGridRows(state.enemy),
      enemy: state.player,
      moves: 1,
      movesPerTurn: 3,
      reserves: cloneState(state.enemyReserves || { elites: 4, champions: 2 }),
      rngSeed: state.rngSeed,
      artifact: state.enemyArtifact || "none",
      outcome: null
    };
    const rSteps = callReinforcements(aiShadow, aiShadow.player, {
      free: true,
      guaranteeElite: true,
      faction: state.enemyFaction || "north",
      loadout: state.enemyLoadout
    });
    state.enemy = flipGridRows(aiShadow.player);
    state.enemyReserves = cloneState(aiShadow.reserves);
    state.rngSeed = aiShadow.rngSeed;
    const rStep = rSteps.find((s) => s.type === "reinforce");
    steps.push({
      type: "enemy_hero_spell",
      spellId,
      spawnedUids: rStep?.spawnedUids || [],
      snapshot: cloneState(state),
      text: `⚡ AI sounds War Horn! Free AI reinforcements (+${rStep?.spawnedUids?.length || 0} units) arrive!`
    });
  }

  if ((state.playerHp ?? 50) <= 0) {
    state.outcome = "defeat";
    steps.push({
      type: "defeat",
      snapshot: cloneState(state),
      text: "DEFEAT! Your Hero fell to the AI's Hero Spell!"
    });
  }

  return steps;
}

/**
 * Symmetrically flips a Battle/Skirmish/PvP state between South ("player") and North ("enemy")
 * perspectives: mirrors both 8x6 grids vertically and swaps all side-specific stats, commanders,
 * factions, loadouts, reserves, spells, and artifacts. Involution: flipPerspective(flipPerspective(s)) == s.
 */
export function flipPerspective(state) {
  const s = cloneState(state);
  const oldPlayer = s.player;
  const oldEnemy = s.enemy;
  s.player = flipGridRows(oldEnemy);
  s.enemy = flipGridRows(oldPlayer);

  [s.playerHp, s.enemyHp] = [s.enemyHp, s.playerHp];
  [s.playerMaxHp, s.enemyMaxHp] = [s.enemyMaxHp, s.playerMaxHp];
  [s.basePlayerMaxHp, s.baseEnemyMaxHp] = [s.baseEnemyMaxHp, s.basePlayerMaxHp];
  [s.playerMp, s.enemyMp] = [s.enemyMp, s.playerMp];
  [s.playerMaxMp, s.enemyMaxMp] = [s.enemyMaxMp, s.playerMaxMp];
  [s.playerFaction, s.enemyFaction] = [s.enemyFaction, s.playerFaction];
  [s.playerCommander, s.enemyCommander] = [s.enemyCommander, s.playerCommander];
  [s.playerLoadout, s.enemyLoadout] = [s.enemyLoadout, s.playerLoadout];
  [s.reserves, s.enemyReserves] = [s.enemyReserves, s.reserves];
  [s.artifact, s.enemyArtifact] = [s.enemyArtifact, s.artifact];
  [s.artifactHpApplied, s.enemyArtifactHpApplied] = [s.enemyArtifactHpApplied, s.artifactHpApplied];
  [s.reviveUsed, s.enemyReviveUsed] = [s.enemyReviveUsed, s.reviveUsed];
  [s.heroSpellId, s.enemySpellId] = [s.enemySpellId, s.heroSpellId];
  [s.freeReinforceUsed, s.enemyFreeReinforceUsed] = [s.enemyFreeReinforceUsed, s.freeReinforceUsed];
  [s.pendingBonusMoves, s.enemyPendingBonusMoves] = [s.enemyPendingBonusMoves || 0, s.pendingBonusMoves || 0];
  [s.movesPerTurn, s.enemyMovesPerTurn] = [s.enemyMovesPerTurn ?? s.movesPerTurn, s.movesPerTurn];

  if (s.outcome === "victory") s.outcome = "defeat";
  else if (s.outcome === "defeat") s.outcome = "victory";

  recalcDamage(s);
  return s;
}

/**
 * Builds a fresh, symmetric Turn-1 Async PvP (Play-by-Link) match between two human players.
 */
export function createPvpMatch(opts = {}) {
  const seed = (opts.seed != null && Number.isFinite(Number(opts.seed)))
    ? (Number(opts.seed) >>> 0)
    : ((Math.floor(Math.random() * 0x7fffffff) >>> 0) || 1337);
  const pFac = hasOwn(FACTIONS, opts.playerFaction) ? opts.playerFaction : "south";
  const eFac = hasOwn(FACTIONS, opts.enemyFaction) ? opts.enemyFaction : "north";
  const pCmd = getCommander(opts.playerCommander, pFac);
  const eCmd = getCommander(opts.enemyCommander, eFac);
  const targetTiles = opts.targetTiles ?? 20;
  const startElites = opts.startElites ?? 2;
  const startChamps = opts.startChamps ?? 0;

  const pSeed = { rngSeed: (seed ^ 0x13579bdf) >>> 0 };
  const eSeed = { rngSeed: (seed ^ 0x2468ace1) >>> 0 };
  const player = createSkirmishGrid(pSeed, { targetTiles, elites: startElites, champions: startChamps, faction: pFac });
  const enemy = flipGridRows(createSkirmishGrid(eSeed, { targetTiles, elites: startElites, champions: startChamps, faction: eFac }));

  return normalizeState({
    title: opts.title || "Async PvP Duel",
    mode: "battle",
    pvpEnabled: true,
    aiEnabled: false,
    activePlayer: 1,
    turn: 1,
    moves: opts.movesPerTurn ?? 3,
    movesPerTurn: opts.movesPerTurn ?? 3,
    enemyMovesPerTurn: opts.movesPerTurn ?? 3,
    playerHp: opts.playerHp ?? 80,
    enemyHp: opts.enemyHp ?? 80,
    rngSeed: seed,
    playerFaction: pFac,
    enemyFaction: eFac,
    playerCommander: pCmd.id,
    enemyCommander: eCmd.id,
    heroSpellId: opts.heroSpellId || pCmd.defaultSpellId || "smite",
    enemySpellId: opts.enemySpellId || eCmd.defaultSpellId || "smite",
    artifact: opts.artifact || "none",
    enemyArtifact: opts.enemyArtifact || "none",
    reserves: opts.reserves || { elites: 6, champions: 3 },
    enemyReserves: opts.enemyReserves || { elites: 6, champions: 3 },
    lastTurnSummary: [],
    player,
    enemy
  });
}

/**
 * Resolves the active player's end-of-turn volleys in Async PvP (Play-by-Link),
 * builds a concise Opponent Turn Recap, and returns `{ steps, nextState }` where
 * `nextState` is flipped to the opponent's bottom-of-board perspective ready to
 * serialize into a `#p=` turn link (or load directly in local Hotseat mode).
 */
export function endPvpTurn(state, extraRecap = []) {
  const steps = [];
  if (!state || !state.pvpEnabled) return { steps, nextState: null };
  if (state.outcome) {
    return { steps, nextState: flipPerspective(state) };
  }

  // 1. Tick active player's charging formations, apply charging auras & power ramp
  let tickedFormations = 0;
  const rampedCells = [];
  const chargeAuraNotes = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack") {
        const prevDmg = u.dmg;
        u.turnsLeft = Math.max(0, (u.turnsLeft ?? 1) - 1);
        if (u.isHead && u.isAnchor) {
          tickedFormations++;
          if ((u.chargeTotal ?? 1) >= 2) rampedCells.push({ r, c, prevDmg });
          const uDef = getUnitDef(u.typeId, state.customUnits);
          if (uDef?.trait === "mending_aura" && (u.turnsLeft ?? 0) > 0) {
            const before = state.playerHp ?? 50;
            const maxHp = state.playerMaxHp ?? before;
            state.playerHp = Math.min(maxHp, before + 3);
            if (state.playerHp > before) chargeAuraNotes.push(`Priestess Mending +${state.playerHp - before} HP`);
          }
          if ((uDef?.trait === "dread_drain" || uDef?.trait === "venom_coil") && (u.turnsLeft ?? 0) > 0) {
            const lanes = u.w === 2 ? [c, c + 1] : [c];
            let sapped = 0;
            const sappedFids = new Set();
            for (const lane of lanes) {
              for (let er = ROWS - 1; er >= 0; er--) {
                const et = state.enemy[er][lane];
                if (et && et.state === "attack" && !sappedFids.has(et.formationId)) {
                  sappedFids.add(et.formationId);
                  for (let rr = 0; rr < ROWS; rr++) {
                    for (let cc = 0; cc < COLS; cc++) {
                      const tile = state.enemy[rr][cc];
                      if (tile && tile.formationId === et.formationId) {
                        tile.dmgPenalty = (tile.dmgPenalty || 0) + 2;
                        tile.dmg = Math.max(1, (tile.dmg || 1) - 2);
                        if (tile.fullDmg != null) tile.fullDmg = Math.max(1, tile.fullDmg - 2);
                      }
                    }
                  }
                  sapped += 2;
                }
              }
            }
            if (sapped > 0) {
              for (let pr = 0; pr < ROWS; pr++) {
                for (let pc = 0; pc < COLS; pc++) {
                  const tile = state.player[pr][pc];
                  if (tile && tile.formationId === u.formationId) {
                    tile.bonusDmg = (tile.bonusDmg || 0) + sapped;
                  }
                }
              }
              chargeAuraNotes.push(`${uDef.name} drained ${sapped} DMG`);
            }
          }
        }
      }
    }
  }
  if (tickedFormations > 0) {
    recalcDamage(state);
    const boostedCells = rampedCells.filter(({ r, c, prevDmg }) => {
      const u = state.player[r][c];
      return u && u.dmg > prevDmg;
    }).map(({ r, c }) => ({ r, c }));
    const auraText = chargeAuraNotes.length ? ` [${chargeAuraNotes.join(" · ")}]` : "";
    steps.push({
      type: "charge",
      rampedCells: boostedCells,
      snapshot: cloneState(state),
      text: `Attack formations advance their charge...${auraText}`
    });
  }

  // 2. Fire ready formations (turnsLeft === 0)
  const volleySteps = resolveVolley(state, { onlyReady: true });
  steps.push(...volleySteps);

  // 3. Compact & cascade both grids cleanly after combat
  if (volleySteps.length > 0) {
    const postPvpCascade = resolveBoard(state, "combat_cascade");
    if (postPvpCascade.length) steps.push(...postPvpCascade);
    resolveEnemyCascade(state);
  }

  // Build concise Opponent Turn Recap (up to 6 highlights)
  const actorTag = `P${state.activePlayer || 1}`;
  const summary = [];
  if (Array.isArray(extraRecap)) {
    for (const line of extraRecap) {
      if (typeof line === "string" && line.trim()) summary.push(`${actorTag}: ${line.trim().slice(0, 125)}`);
    }
  }
  for (const st of volleySteps) {
    if (st.text) summary.push(`${actorTag}: ${st.text.slice(0, 125)}`);
  }
  if (!summary.length) summary.push(`${actorTag} ended Turn ${state.turn || 1}.`);
  const trimmedSummary = summary.slice(-6);

  // 4. Check Victory (Enemy Hero at 0 HP)
  if ((state.enemyHp ?? 50) <= 0) {
    state.outcome = "victory";
    state.lastTurnSummary = trimmedSummary;
    steps.push({
      type: "victory",
      snapshot: cloneState(state),
      text: `VICTORY! Player ${state.activePlayer || 1} defeated the opposing Hero!`
    });
    const nextState = flipPerspective(state);
    nextState.lastTurnSummary = trimmedSummary;
    return { steps, nextState };
  }

  // 5. Flip perspective cleanly to opponent's turn
  const nextState = flipPerspective(state);
  nextState.activePlayer = state.activePlayer === 2 ? 1 : 2;
  if (nextState.activePlayer === 1) {
    nextState.turn = (state.turn || 1) + 1;
  }

  // Apply Commander Cairn Regrowth (+3 HP to damaged walls) for the newly active player
  if (getCommander(nextState.playerCommander, nextState.playerFaction).wallTrait === "regrowth") {
    let regened = 0;
    for (let wr = 0; wr < ROWS; wr++) {
      for (let wc = 0; wc < COLS; wc++) {
        const w = nextState.player[wr][wc];
        if (!w || w.state !== "wall") continue;
        const maxCap = Math.max(w.maxHp || 0, w.wallBaseHp || WALL_BASE_HP);
        if (w.hp < maxCap) {
          w.hp = Math.min(maxCap, w.hp + 3);
          w.wallTier = computeWallTier(w.hp, w.wallBaseHp || WALL_BASE_HP);
          regened++;
        }
      }
    }
    if (regened > 0) {
      trimmedSummary.push(`Cairn Regrowth: +3 HP to ${regened} wall${regened === 1 ? "" : "s"}.`);
    }
  }

  const pvpCascadeBonus = nextState.pendingBonusMoves || 0;
  nextState.pendingBonusMoves = 0;
  nextState.moves = (nextState.movesPerTurn || 3) + pvpCascadeBonus;
  if (pvpCascadeBonus > 0) {
    trimmedSummary.push(`Cascade: +${pvpCascadeBonus} Bonus Move${pvpCascadeBonus === 1 ? "" : "s"} queued!`);
  }
  nextState.freeReinforceUsed = false;
  nextState.lastTurnSummary = trimmedSummary.slice(-6);
  recalcDamage(nextState);

  return { steps, nextState };
}

/**
 * Execute bespoke Act VI Boss Encounter turn passives & phase transitions.
 * Called near the end of endTurn() while state.bossId is active and !state.outcome.
 */
export function triggerBossTurnPassive(state, steps = []) {
  if (!state || state.outcome || !state.bossId || !hasOwn(BOSS_DEFS, state.bossId)) return false;
  const turn = state.turn || 1;

  if (state.bossId === "sunwall_citadel") {
    if (turn % 2 !== 0) return false;
    const repaired = [];
    for (let r = ROWS - 1; r >= 0 && repaired.length < 4; r--) {
      for (let c = 0; c < COLS && repaired.length < 4; c++) {
        const cell = state.enemy[r][c];
        if (!cell || cell.state !== "wall") continue;
        const cap = Math.max(cell.maxHp || 0, cell.wallBaseHp || WALL_BASE_HP, 24);
        if (cell.hp < cap) {
          cell.hp = Math.min(cap, cell.hp + 6);
          cell.wallTier = computeWallTier(cell.hp, cell.wallBaseHp || WALL_BASE_HP);
          repaired.push({ r, c });
        }
      }
    }
    if (repaired.length > 0) {
      steps.push({
        type: "boss_trigger",
        bossId: state.bossId,
        targetSide: "enemy",
        highlightCells: repaired,
        callout: "+6 WALL",
        snapshot: cloneState(state),
        text: `👑 Sunwall Bastion: Velerie reinforces ${repaired.length} Sunwall${repaired.length === 1 ? "" : "s"} (+6 HP)!`
      });
      return true;
    }
    const order = [3, 4, 2, 5, 1, 6, 0, 7];
    for (const c of order) {
      if (!state.enemy[ROWS - 1][c]) {
        state.enemy[ROWS - 1][c] = {
          uid: `boss_sunwall_${turn}_${c}`,
          typeId: "R",
          color: "R",
          tier: "core",
          w: 1, h: 1, dr: 0, dc: 0, isAnchor: true,
          state: "wall",
          hp: WALL_BASE_HP,
          maxHp: WALL_BASE_HP,
          wallBaseHp: WALL_BASE_HP,
          wallTier: 1
        };
        steps.push({
          type: "boss_trigger",
          bossId: state.bossId,
          targetSide: "enemy",
          highlightCells: [{ r: ROWS - 1, c }],
          callout: "SUNWALL!",
          snapshot: cloneState(state),
          text: `👑 Sunwall Bastion: Velerie raises a 12 HP Sunwall in Col ${c + 1}!`
        });
        return true;
      }
    }
    return false;
  }

  if (state.bossId === "bone_reliquary") {
    const idolCells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = state.enemy[r][c];
        if (cell && cell.typeId === "EC" && cell.isAnchor) {
          idolCells.push({ r, c });
        }
      }
    }
    if (!idolCells.length) return false;
    const prevHp = state.enemyHp ?? 0;
    state.enemyHp = Math.min(state.enemyMaxHp ?? prevHp, prevHp + 4);
    const healed = state.enemyHp - prevHp;
    const prevMp = state.enemyMp ?? 0;
    addEnemyMp(state, 12);
    const gainedMp = (state.enemyMp ?? 0) - prevMp;
    steps.push({
      type: "boss_trigger",
      bossId: state.bossId,
      targetSide: "enemy",
      highlightCells: idolCells,
      callout: "+12 MP",
      snapshot: cloneState(state),
      text: `👑 Soul Reliquary pulses! Malakor drains +${gainedMp} MP${healed > 0 ? ` & +${healed} Hero HP` : ""}.`
    });
    return true;
  }

  if (state.bossId === "blood_moon") {
    const hpRatio = (state.enemyHp ?? 0) / Math.max(1, state.enemyMaxHp ?? 1);
    if ((state.bossPhase || 1) < 2 && hpRatio <= 0.55) {
      state.bossPhase = 2;
      const prevHp = state.enemyHp ?? 0;
      state.enemyHp = Math.min(state.enemyMaxHp ?? prevHp, prevHp + 15);
      const healed = state.enemyHp - prevHp;
      addEnemyMp(state, 50);
      const boostedCells = [];
      const seenFids = new Set();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = state.enemy[r][c];
          if (!u || u.state !== "attack") continue;
          if (u.turnsLeft > 1) u.turnsLeft -= 1;
          if (!seenFids.has(u.formationId)) {
            seenFids.add(u.formationId);
            boostedCells.push({ r, c });
          }
        }
      }
      steps.push({
        type: "boss_trigger",
        bossId: state.bossId,
        targetSide: "enemy",
        highlightCells: boostedCells,
        callout: "PHASE 2!",
        snapshot: cloneState(state),
        text: `👑 BLOOD-MOON PHASE 2! Cormac erupts in Fomorian Fury (+${healed} HP, +50 MP${boostedCells.length ? `, -1⏳ to ${boostedCells.length} formation${boostedCells.length === 1 ? "" : "s"}` : ""})!`
      });
      return true;
    }
    if ((state.bossPhase || 1) >= 2) {
      const powered = [];
      const seenFids = new Set();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = state.enemy[r][c];
          if (!u || u.state !== "attack") continue;
          u.bonusDmg = (u.bonusDmg || 0) + 3;
          u.dmg = (u.dmg || 0) + 3;
          if (u.fullDmg != null) u.fullDmg += 3;
          if (!seenFids.has(u.formationId)) {
            seenFids.add(u.formationId);
            powered.push({ r, c });
          }
        }
      }
      if (powered.length > 0) {
        steps.push({
          type: "boss_trigger",
          bossId: state.bossId,
          targetSide: "enemy",
          highlightCells: powered,
          callout: "+3 FURY",
          snapshot: cloneState(state),
          text: `👑 Blood-Moon Frenzy empowers ${powered.length} charging AI formation${powered.length === 1 ? "" : "s"} (+3 DMG)!`
        });
        return true;
      }
    }
    return false;
  }

  if (state.bossId === "astral_astrolabe") {
    if (turn % 3 !== 0) return false;
    let bestFid = null;
    let bestDmg = -1;
    let bestAnchor = null;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const u = state.player[r][c];
        if (!u || u.state !== "attack" || (u.turnsLeft ?? 0) <= 0) continue;
        const d = u.dmg ?? u.fullDmg ?? 0;
        if (d > bestDmg) {
          bestDmg = d;
          bestFid = u.formationId;
          bestAnchor = { r, c };
        }
      }
    }
    addEnemyMp(state, 8);
    if (bestFid != null) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = state.player[r][c];
          if (u && u.state === "attack" && u.formationId === bestFid) {
            u.turnsLeft = (u.turnsLeft ?? 1) + 1;
          }
        }
      }
      recalcDamage(state);
      steps.push({
        type: "boss_trigger",
        bossId: state.bossId,
        targetSide: "player",
        highlightCells: [bestAnchor],
        callout: "+1⏳",
        snapshot: cloneState(state),
        text: `👑 Astral Astrolabe shifts! Your Col ${bestAnchor.c + 1} formation is delayed (+1⏳) and Zarek gains +8 MP.`
      });
      return true;
    }
    steps.push({
      type: "boss_trigger",
      bossId: state.bossId,
      targetSide: "enemy",
      highlightCells: [],
      callout: "+8 MP",
      snapshot: cloneState(state),
      text: `👑 Astral Astrolabe aligns! Zarek draws +8 MP.`
    });
    return true;
  }

  return false;
}



/**
 * Checks Twin Sun-Seals win/regeneration rule after Player volleys or Hero Spells.
 * If all seals are broken on the same turn -> instant Victory; if only partially damaged/broken -> regenerate all seals!
 */
export function resolveTwinSealsCheck(state, steps = []) {
  if (!state || state.outcome || state.scenario?.type !== "twin_seals") return false;
  const sealSpecs = Array.isArray(state.scenario.seals) ? state.scenario.seals : [];
  if (!sealSpecs.length) return false;

  let intact = 0;
  let damagedOrBroken = false;
  for (const sp of sealSpecs) {
    const cell = state.enemy?.[sp.r]?.[sp.c];
    if (cell && cell.typeId === "OBJ_SEAL") {
      intact++;
      if ((cell.hp ?? sp.hp) < sp.hp) damagedOrBroken = true;
    } else {
      damagedOrBroken = true;
    }
  }

  if (intact === 0) {
    state.outcome = "victory";
    steps.push({
      type: "victory",
      snapshot: cloneState(state),
      text: "VICTORY! Both Twin Sun-Seals shattered in unison!"
    });
    return true;
  }

  if (damagedOrBroken) {
    const restoredCells = [];
    for (const sp of sealSpecs) {
      const existing = state.enemy[sp.r][sp.c];
      if (existing?.uid) removeUnitByUid(state.enemy, existing.uid);
      else state.enemy[sp.r][sp.c] = null;
      placeEnemyUnit(state.enemy, sp.r, sp.c, "OBJ_SEAL", { hp: sp.hp, atk: 0, isSeal: true });
      restoredCells.push({ r: sp.r, c: sp.c });
    }
    steps.push({
      type: "scenario_event",
      scenarioType: "twin_seals",
      highlightCells: restoredCells,
      callout: "REGEN!",
      snapshot: cloneState(state),
      text: `✨ Both Sun-Seals must shatter on the SAME turn! Both Seals regenerate to ${sealSpecs[0].hp} HP.`
    });
    return true;
  }
  return false;
}

/**
 * Advances Act VII Conditional Battle mechanics at the end of each Battle turn:
 * - escort_avoid: patrols the Prisoner Cart 1 column left/right along its track
 * - siege_holdout: awards victory after surviving N turns, or spawns the next Siege Wave
 * - weak_spot_boss: rotates the Iron Juggernaut's molten Furnace Core every 2 turns
 */
export function advanceScenarioEndOfTurn(state, steps = []) {
  if (!state || state.outcome || !state.scenario) return false;
  const sc = state.scenario;
  const turn = state.turn || 1;

  if (sc.type === "escort_avoid") {
    const row = sc.patrolRow ?? (ROWS - 1);
    const minC = sc.patrolMin ?? 1;
    const maxC = sc.patrolMax ?? 6;
    let curC = -1;
    for (let c = 0; c < COLS; c++) {
      if (state.enemy[row]?.[c]?.typeId === "OBJ_CART") { curC = c; break; }
    }
    if (curC === -1) curC = sc.patrolCol ?? minC;
    let dir = sc.patrolDir === -1 ? -1 : 1;
    let nextC = curC + dir;
    if (nextC > maxC) { dir = -1; nextC = Math.max(minC, curC - 1); }
    else if (nextC < minC) { dir = 1; nextC = Math.min(maxC, curC + 1); }

    // Move cart cleanly if target cell is open (otherwise bounce)
    if (state.enemy[row][nextC] && nextC !== curC) {
      dir = -dir;
      const altC = curC + dir;
      if (altC >= minC && altC <= maxC && !state.enemy[row][altC]) nextC = altC;
      else nextC = curC;
    }
    if (nextC !== curC) {
      const cart = state.enemy[row][curC];
      state.enemy[row][curC] = null;
      if (cart) {
        state.enemy[row][nextC] = cart;
      } else {
        placeEnemyUnit(state.enemy, row, nextC, "OBJ_CART", { hp: 1, atk: 0, isHostage: true });
      }
    }
    // Flip direction preemptively if at boundary so UI arrow shows next turn's actual direction
    let displayDir = dir;
    if (nextC >= maxC) displayDir = -1;
    else if (nextC <= minC) displayDir = 1;
    sc.patrolCol = nextC;
    sc.patrolDir = displayDir;

    steps.push({
      type: "scenario_event",
      scenarioType: "escort_avoid",
      highlightCells: [{ r: row, c: nextC }],
      callout: displayDir > 0 ? "CART →" : "← CART",
      snapshot: cloneState(state),
      text: `🛒 Prisoner Cart rolls to Col ${nextC + 1} (heading ${displayDir > 0 ? "→ Right" : "← Left"}) — DO NOT HIT IT!`
    });
    return true;
  }

  if (sc.type === "siege_holdout") {
    const goal = sc.surviveTurns || 6;
    if (turn >= goal) {
      state.outcome = "victory";
      steps.push({
        type: "victory",
        snapshot: cloneState(state),
        text: `VICTORY! Your garrison held the Citadel through all ${goal} siege waves!`
      });
      return true;
    }
    const waveIdx = turn - 1;
    const wave = Array.isArray(sc.waves) ? sc.waves[waveIdx] : null;
    if (Array.isArray(wave) && wave.length) {
      const spawned = [];
      for (const spec of wave) {
        const def = UNIT_TYPES[spec.typeId || "E"] || UNIT_TYPES.E;
        const colsToTry = [spec.c, (spec.c + 1) % COLS, (spec.c + 7) % COLS, 0, 1, 2, 3, 4, 5, 6, 7];
        let placed = false;
        for (const tryC of colsToTry) {
          if (tryC < 0 || tryC + def.w > COLS) continue;
          for (let tryR = 0; tryR <= ROWS - def.h; tryR++) {
            if (placeEnemyUnit(state.enemy, tryR, tryC, def.id, spec)) {
              spawned.push({ r: tryR, c: tryC });
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
      }
      if (spawned.length > 0) {
        steps.push({
          type: "scenario_event",
          scenarioType: "siege_holdout",
          highlightCells: spawned,
          callout: `WAVE ${turn + 1}!`,
          snapshot: cloneState(state),
          text: `⚔️ Siege Wave ${turn + 1}/${goal} breaches the outer ridge (+${spawned.length} enem${spawned.length === 1 ? "y" : "ies"})!`
        });
        return true;
      }
    }
    return false;
  }

  if (sc.type === "weak_spot_boss") {
    if (turn % 2 !== 0) return false;
    const cols = Array.isArray(sc.weakSpotCols) && sc.weakSpotCols.length ? sc.weakSpotCols : [2, 5, 1, 4, 6, 3];
    const row = sc.hullRow ?? (ROWS - 1);
    const oldIdx = sc.weakSpotIdx || 0;
    const oldCol = cols[oldIdx % cols.length];
    const nextIdx = (oldIdx + 1) % cols.length;
    const nextCol = cols[nextIdx];
    sc.weakSpotIdx = nextIdx;

    if (state.enemy[row]?.[oldCol]?.typeId === "OBJ_CORE") {
      state.enemy[row][oldCol] = null;
      placeEnemyUnit(state.enemy, row, oldCol, "OBJ_ARMOR", { hp: 999, atk: 0, isInvulnerable: true });
    }
    if (state.enemy[row]?.[nextCol]) {
      const ex = state.enemy[row][nextCol];
      if (ex.uid) removeUnitByUid(state.enemy, ex.uid);
      else state.enemy[row][nextCol] = null;
    }
    placeEnemyUnit(state.enemy, row, nextCol, "OBJ_CORE", { hp: 999, atk: 0, isWeakSpot: true });

    const upcomingCol = cols[(nextIdx + 1) % cols.length];
    steps.push({
      type: "scenario_event",
      scenarioType: "weak_spot_boss",
      highlightCells: [{ r: row, c: nextCol }],
      callout: "CORE OPEN!",
      snapshot: cloneState(state),
      text: `🔥 Iron Juggernaut shifts its Furnace Core to Col ${nextCol + 1}! (Next shift → Col ${upcomingCol + 1})`
    });
    return true;
  }

  return false;
}

/**
 * Pure UI helper returning a concise Objective Plaque summary for Act VII Conditional Battles.
 */
export function getScenarioBanner(state) {
  const sc = state?.scenario;
  if (!sc || !sc.type) return null;
  const turn = state.turn || 1;
  if (sc.type === "escort_avoid") {
    const col = (sc.patrolCol ?? 1) + 1;
    const dirArrow = (sc.patrolDir ?? 1) > 0 ? "→" : "←";
    return {
      icon: "🛒",
      title: "Do Not Hit the Prisoner Cart (Instant Fail)",
      detail: `Cart at Col ${col} (moving ${dirArrow} next turn) · Clear all enemies safely!`
    };
  }
  if (sc.type === "twin_seals") {
    const cols = (sc.seals || []).map((s) => `Col ${s.c + 1}`).join(" & ");
    return {
      icon: "☀️",
      title: "Shatter Both Twin Sun-Seals on the Same Turn",
      detail: `Seals at ${cols} · Breaking only one regenerates both!`
    };
  }
  if (sc.type === "shattered_bridge") {
    return {
      icon: "🪨",
      title: "Altered Map — Shattered Bridge",
      detail: "Obsidian Pillars block movement, drops & formations across the central chasm."
    };
  }
  if (sc.type === "siege_holdout") {
    const goal = sc.surviveTurns || 6;
    const cur = Math.min(turn, goal);
    return {
      icon: "🏰",
      title: `Siege Holdout — Survive ${goal} Turns (Turn ${cur}/${goal})`,
      detail: "Build walls, heal, and hold your Hero alive through all 6 siege waves!"
    };
  }
  if (sc.type === "color_sanctum") {
    return {
      icon: "🔮",
      title: "Color-Locked Sanctum (Matching Color = 2× DMG)",
      detail: "Cols 1–2 ◆ Red · Cols 3–5 ● Blue · Cols 6–8 ▲ Green · Mismatched lanes deal 0 DMG!"
    };
  }
  if (sc.type === "weak_spot_boss") {
    const cols = sc.weakSpotCols || [2, 5, 1, 4, 6, 3];
    const idx = sc.weakSpotIdx || 0;
    const curCol = cols[idx % cols.length] + 1;
    const nextCol = cols[(idx + 1) % cols.length] + 1;
    const turnsUntil = turn % 2 === 0 ? 1 : 2;
    return {
      icon: "🔥",
      title: `Iron Juggernaut — Furnace Core Open in Col ${curCol}`,
      detail: `Iron Shell is invulnerable · Shifts to Col ${nextCol} in ${turnsUntil}T!`
    };
  }
  return null;
}
