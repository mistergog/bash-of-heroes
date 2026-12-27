// Pure deterministic Tactical & Diabolical Beam-Search AI for Skirmish Mode (zero DOM)
import { UNIT_TYPES, getCommander } from "./units.js";
import {
  COLS, ROWS, IDLE_UNIT_HP, REINFORCE_TILE_TARGET, cloneState, cloneGrid, flipGridRows, nextRng,
  resolveBoard, placePlayerUnit, removeUnitByUid,
  getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  countOccupiedTiles, canCallReinforcements, callReinforcements,
  canCastEnemyHeroSpell, castEnemyHeroSpell,
  isTrueIndirectTrait, isHalfCoverIndirectTrait, isShieldbreakerTrait
} from "./engine.js";

const MAX_AI_ACTIONS_PER_TURN = 8;
const AI_TURN_BUDGET_MS = 140;
const AI_ACTION_BUDGET_MS = 45;

/**
 * Commander-specific AI tactical personalities (applied in Tactician & Diabolical modes).
 */
export const COMMANDER_AI_PROFILES = Object.freeze({
  velerie: Object.freeze({
    id: "velerie",
    label: "Disciplined Phalanx",
    wallWeight: 1.25,
    wallMergeMult: 1.4,
    aggroWeight: 1.0,
    syncLinkMult: 1.25,
    shieldbreakerMult: 1.25,
    delayMult: 1.0,
    bossHuntMult: 1.0,
    siphonBonus: 0,
    lifestealMult: 1.0,
    mpBatteryBonus: 0,
    chronoComboBonus: 0,
    conduitWallMult: 1.0
  }),
  malakor: Object.freeze({
    id: "malakor",
    label: "Ruthless Attrition",
    wallWeight: 0.92,
    wallMergeMult: 1.0,
    aggroWeight: 1.05,
    syncLinkMult: 1.05,
    shieldbreakerMult: 1.0,
    delayMult: 1.35,
    bossHuntMult: 1.35,
    siphonBonus: 14,
    lifestealMult: 1.4,
    mpBatteryBonus: 4,
    chronoComboBonus: 0,
    conduitWallMult: 1.0
  }),
  cormac: Object.freeze({
    id: "cormac",
    label: "Blood-Fury Aggro",
    wallWeight: 1.08,
    wallMergeMult: 1.1,
    aggroWeight: 1.18,
    syncLinkMult: 1.1,
    shieldbreakerMult: 1.3,
    delayMult: 1.05,
    bossHuntMult: 1.2,
    siphonBonus: 0,
    lifestealMult: 1.15,
    mpBatteryBonus: 0,
    chronoComboBonus: 0,
    conduitWallMult: 1.0
  }),
  zarek: Object.freeze({
    id: "zarek",
    label: "Arcane Tempo",
    wallWeight: 1.15,
    wallMergeMult: 1.15,
    aggroWeight: 1.02,
    syncLinkMult: 1.15,
    shieldbreakerMult: 1.15,
    delayMult: 1.1,
    bossHuntMult: 1.1,
    siphonBonus: 0,
    lifestealMult: 1.0,
    mpBatteryBonus: 14,
    chronoComboBonus: 22,
    conduitWallMult: 1.35
  })
});

export function getAiPersonality(state) {
  const cmd = getCommander(state?.enemyCommander, state?.enemyFaction || "north");
  return COMMANDER_AI_PROFILES[cmd.id] || COMMANDER_AI_PROFILES.malakor;
}

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function cloneAiShadow(shadow) {
  return {
    mode: shadow.mode,
    player: cloneGrid(shadow.player),
    enemy: null,
    playerFaction: shadow.playerFaction,
    playerCommander: shadow.playerCommander,
    playerLoadout: shadow.playerLoadout,
    playerHp: shadow.playerHp,
    playerMaxHp: shadow.playerMaxHp,
    moves: shadow.moves,
    movesPerTurn: shadow.movesPerTurn,
    reserves: shadow.reserves ? { elites: shadow.reserves.elites, champions: shadow.reserves.champions } : null,
    rngSeed: shadow.rngSeed,
    artifact: shadow.artifact,
    freeReinforceUsed: shadow.freeReinforceUsed,
    nextFormationId: shadow.nextFormationId,
    outcome: shadow.outcome
  };
}

/**
 * Inspects the player's grid column-by-column so the AI can counter-play:
 * hunt exposed idle Elites/Champions, snipe open Hero lanes, aim Indirect over
 * high-HP walls, aim Shieldbreaker at walls, and triage lethal incoming strikes.
 */
export function analyzePlayerBoard(playerGrid) {
  const wallHp = Array(COLS).fill(0);
  const imminentDmg = Array(COLS).fill(0);
  const incomingDmg = Array(COLS).fill(0);
  const rampingCharge = Array(COLS).fill(0);
  const exposedIdleBoss = Array(COLS).fill(false);
  const colTotalHp = Array(COLS).fill(0);
  let totalWallSegments = 0;
  let highTierWalls = 0;
  let activeChargingCount = 0;
  let imminentFormationCount = 0;

  for (let c = 0; c < COLS; c++) {
    let frontBlocked = false;
    for (let r = 0; r < ROWS; r++) {
      const u = playerGrid[r][c];
      if (!u) continue;
      if (u.state === "wall") {
        wallHp[c] += u.hp || 12;
        colTotalHp[c] += u.hp || 12;
        totalWallSegments++;
        if ((u.wallTier || 1) >= 2) highTierWalls++;
        frontBlocked = true;
      } else if (u.state === "attack") {
        if (u.isHead && u.isAnchor) {
          activeChargingCount++;
          const lanes = u.w === 2 ? [c, c + 1] : [c];
          const perLane = (u.dmg || 10) / lanes.length;
          const tl = u.turnsLeft ?? 1;
          if (tl <= 1) {
            imminentFormationCount++;
            for (const l of lanes) imminentDmg[l] += perLane;
          } else {
            for (const l of lanes) incomingDmg[l] += perLane * (tl === 2 ? 0.7 : 0.35);
          }
          if (u.fullDmg && u.dmg < u.fullDmg) {
            for (const l of lanes) rampingCharge[l] += u.fullDmg;
          }
          for (const l of lanes) colTotalHp[l] += perLane;
        }
        frontBlocked = true;
      } else if (u.state === "idle") {
        if (!frontBlocked && (u.tier === "elite" || u.tier === "champion")) {
          exposedIdleBoss[c] = true;
        }
        if (u.isAnchor) {
          const idleHp = u.hp ?? IDLE_UNIT_HP[u.tier] ?? 4;
          const lanes = (u.w || 1) === 2 ? [c, c + 1] : [c];
          for (const l of lanes) colTotalHp[l] += idleHp / lanes.length;
        }
        frontBlocked = true;
      }
    }
  }

  const totalImminentDmg = imminentDmg.reduce((a, b) => a + b, 0);
  return {
    wallHp,
    imminentDmg,
    incomingDmg,
    rampingCharge,
    exposedIdleBoss,
    colTotalHp,
    totalWallSegments,
    highTierWalls,
    activeChargingCount,
    imminentFormationCount,
    totalImminentDmg
  };
}

function countExposedAiBosses(aiGrid, profile) {
  let penalty = 0;
  for (let c = 0; c < COLS; c++) {
    const front = aiGrid[0][c];
    if (!front || front.state !== "idle") continue;
    if (front.tier !== "elite" && front.tier !== "champion") continue;
    if (profile.imminentDmg[c] > 0) penalty += 36;
    else if (profile.incomingDmg[c] > 0) penalty += 18;
    else penalty += 6;
  }
  return penalty;
}

function scoreSetupPotential(aiGrid, profile) {
  let score = 0;
  for (let c = 0; c < COLS; c++) {
    // 2-in-a-row vertical Core pairs (1 move from Attack)
    for (let r = 0; r < ROWS - 1; r++) {
      const a = aiGrid[r][c];
      const b = aiGrid[r + 1][c];
      if (!a || !b || a.state !== "idle" || b.state !== "idle") continue;
      if (a.color === b.color && a.tier === "core" && b.tier === "core") score += 4.5;
    }
    // Core behind matching idle Elite (1 move from Elite activation)
    for (let r = 0; r <= ROWS - 3; r++) {
      const el = aiGrid[r][c];
      if (!el || !el.isAnchor || el.state !== "idle" || el.tier !== "elite") continue;
      const b1 = aiGrid[r + 2][c];
      if (b1 && b1.state === "idle" && b1.tier === "core" && b1.color === el.color) score += 9;
    }
  }
  // Core units behind matching idle Champion
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 2; c++) {
      const ch = aiGrid[r][c];
      if (!ch || !ch.isAnchor || ch.state !== "idle" || ch.tier !== "champion") continue;
      const slots = [aiGrid[r + 2][c], aiGrid[r + 3][c], aiGrid[r + 2][c + 1], aiGrid[r + 3][c + 1]];
      const matched = slots.filter((u) => u && u.state === "idle" && u.tier === "core" && u.color === ch.color).length;
      score += matched * 5.5;
    }
  }
  // Horizontal 2-in-a-row Core pairs facing an imminent player threat (1 move from blocking Wall)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS - 1; c++) {
      const a = aiGrid[r][c];
      const b = aiGrid[r][c + 1];
      if (!a || !b || a.state !== "idle" || b.state !== "idle") continue;
      if (a.tier === "core" && b.tier === "core" && a.color === b.color) {
        if (profile.imminentDmg[c] > 0 || profile.imminentDmg[c + 1] > 0) score += 5;
      }
    }
  }
  return score;
}

/**
 * Evaluates the absolute tactical quality of an AI board against the player's board.
 * `bonusMoves` rewards extra moves earned via Free Deletes / Chains without penalizing
 * spending normal turn moves (unused moves do not carry over to next turn!).
 */
function evaluateBoard(aiGrid, profile, state, { bonusMoves = 0, casual = false } = {}) {
  const aiHp = state.enemyHp ?? 50;
  const aiMaxHp = Math.max(1, state.enemyMaxHp ?? 50);
  const playerHp = state.playerHp ?? 50;
  const underLethal = profile.totalImminentDmg >= aiHp;
  const lowHp = aiHp / aiMaxHp < 0.55;
  const bloodFuryActive = aiHp <= aiMaxHp * 0.6;
  const personality = casual ? COMMANDER_AI_PROFILES.velerie : getAiPersonality(state);
  const aiArt = state.enemyArtifact || "none";
  const playerArt = state.artifact || "none";
  const spiderAggro = aiArt === "spider_cloak" ? 1.25 : 1.0;
  const rootsWallMult = aiArt === "golden_roots" ? 1.28 : 1.0;
  const scimitarLinkMult = aiArt === "scimitar" ? 1.9 : 1.0;

  let score = bonusMoves * 15;
  let aiImminentHeroDmg = 0;
  const syncColorAttacks = new Map();

  // Pre-count AI active charging formations so Chrono-Haste / Storm Conduit / Supernova combos score properly
  let totalAiCharging = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = aiGrid[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor) totalAiCharging++;
    }
  }

  // 1. Score AI Walls (prioritizing columns with imminent lethal/high player threats + Commander wall traits!)
  const aiWallHpByCol = Array(COLS).fill(0);
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const u = aiGrid[r][c];
      if (u && u.state === "wall") {
        aiWallHpByCol[c] += u.hp || 12;
        if ((u.wallTier || 1) >= 2 && profile.imminentDmg[c] > 12) {
          score += 18 * (u.wallTier - 1) * personality.wallMergeMult;
        }
        // Velerie Fortify Aura synergy: reward adjacent Tier II+ walls reinforcing neighbors
        if (personality.id === "velerie" && (u.wallTier || 1) >= 2) {
          const leftW = c > 0 && aiGrid[r][c - 1]?.state === "wall";
          const rightW = c + 1 < COLS && aiGrid[r][c + 1]?.state === "wall";
          if (leftW || rightW) score += 8;
        }
      }
    }
    const wHp = aiWallHpByCol[c];
    if (wHp > 0) {
      const imm = profile.imminentDmg[c];
      const inc = profile.incomingDmg[c];
      if (imm > 0) {
        const blocked = Math.min(wHp, imm);
        score += blocked * (underLethal ? 4.2 : lowHp ? 2.8 : 2.1) * personality.wallWeight * personality.conduitWallMult * rootsWallMult;
      } else if (inc > 0) {
        score += Math.min(wHp, inc) * 1.1 * personality.wallWeight * personality.conduitWallMult * rootsWallMult;
      } else {
        score += Math.min(wHp, 24) * 0.35 * personality.wallWeight * rootsWallMult;
      }
    }
  }

  // 2. Score AI Attack Formations with Lane-Aware Counter-Play & All 42 Faction Traits
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = aiGrid[r][c];
      if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor) continue;
      const def = UNIT_TYPES[u.typeId] || UNIT_TYPES[u.color];
      const trait = def?.trait;
      const isCoreArcher = isHalfCoverIndirectTrait(trait);
      const isTrueIndirect = isTrueIndirectTrait(trait);
      const isIndirect = isCoreArcher || isTrueIndirect;
      const isShieldbreaker = isShieldbreakerTrait(trait);
      const isDelayTrait = trait === "arcane_snipe" || trait === "hex_delay" || trait === "raven_omen" || trait === "soul_harvest" || trait === "time_lock";
      const dmg = (u.fullDmg ?? u.dmg ?? def.baseDmg) + (bloodFuryActive && (trait === "blood_fury" || trait === "blood_charge") ? 4 : 0);
      const tl = u.turnsLeft ?? def.charge ?? 1;
      const mult = u.fusionCount || 1;
      const syncKey = `${u.color}_${tl}`;
      syncColorAttacks.set(syncKey, (syncColorAttacks.get(syncKey) || 0) + 1);

      // Base offensive power scaled across CoH 1T–6T charge horizons
      const speedMult = tl <= 1 ? 1.25 : tl === 2 ? 1.08 : tl === 3 ? 0.95 : tl === 4 ? 0.86 : 0.78;
      score += dmg * 2.0 * speedMult * personality.aggroWeight * spiderAggro;
      if (mult >= 2) score += 28 * (mult - 1); // Fusion hunger!
      if (u.tier === "champion") score += 26;
      else if (u.tier === "elite") score += 15;

      // Sustain & Faction-Signature Combo Valuations
      if (lowHp && (trait === "lifesteal" || trait === "mending_aura" || trait === "divine_grace" || trait === "sanctuary" || trait === "sanctuary_ward" || trait === "cairn_weaver" || trait === "tidal_surge")) {
        score += 14 * personality.lifestealMult;
      }
      if ((trait === "mana_siphon" || trait === "soul_leech" || trait === "soul_harvest" || trait === "spell_mirror") && (state.playerMp ?? 0) >= 20) {
        const mult = trait === "soul_harvest" ? 1.8 : (trait === "soul_leech" ? 1.4 : 1);
        score += Math.round(Math.max(10, personality.siphonBonus) * mult);
      }
      if ((trait === "arcane_surge" || trait === "arcane_blitz" || trait === "siege_conduit" || trait === "starfall") && (state.enemyMp ?? 0) < 100) {
        score += personality.mpBatteryBonus;
      }
      if ((trait === "chrono_haste" || trait === "time_lock" || trait === "storm_conduit" || trait === "supernova" || trait === "war_chant" || trait === "solar_flare") && totalAiCharging >= 2) {
        score += Math.max(12, personality.chronoComboBonus);
      }
      if ((trait === "raven_omen" || trait === "soul_harvest" || trait === "time_lock") && profile.activeChargingCount >= 1) {
        score += 14 * profile.activeChargingCount;
      }
      if ((trait === "blood_fury" || trait === "blood_charge") && bloodFuryActive) {
        score += 10;
      }
      if ((trait === "bulwark" || trait === "bulwark_ward" || trait === "war_chant" || trait === "reckless_cleave" || trait === "feral_blitz") && profile.imminentDmg[c] > 0) {
        score += 10; // Armored/Fury elites & champions shrug off early chip!
      }

      if (!casual) {
        const lanes = u.w === 2 ? [c, c + 1] : [c];
        const perLane = dmg / lanes.length;
        for (const lane of lanes) {
          const pWall = profile.wallHp[lane];
          const pImm = profile.imminentDmg[lane];
          const pInc = profile.incomingDmg[lane];

          // Trait matchups (walls always shield Hero HP; True Indirect excels at sniping units behind walls!)
          if (isTrueIndirect && pWall >= 12) {
            const hasUnitBehind = profile.colTotalHp[lane] > pWall;
            score += hasUnitBehind ? 20 : -4;
          } else if (isCoreArcher && pWall >= 12) {
            const hasUnitBehind = profile.colTotalHp[lane] > pWall;
            score += hasUnitBehind ? 7 : -6;
          }
          if (isShieldbreaker && pWall >= 12) score += 24 * personality.shieldbreakerMult;
          if (isDelayTrait && (pImm > 0 || pInc > 0)) score += 24 * personality.delayMult;
          if ((trait === "dread_drain" || trait === "venom_coil") && (pImm > 0 || pInc > 0)) score += 18 * personality.delayMult;

          // Predatory lane targeting
          if (profile.exposedIdleBoss[lane] && (isIndirect || pWall === 0)) {
            score += (tl <= 2 ? 15 : 8) * personality.bossHuntMult;
          }
          if (profile.rampingCharge[lane] > 0 && (isIndirect || pWall === 0)) {
            score += 24 * personality.bossHuntMult;
          }
          if (pWall === 0) {
            score += 18 * personality.aggroWeight;
            if (tl <= 1) aiImminentHeroDmg += Math.max(0, perLane - profile.colTotalHp[lane]);
          } else if (!isIndirect && !isShieldbreaker && pWall >= 24) {
            score -= 12;
          }
        }
      }
    }
  }

  // Same-Turn Sync Link bonus valuation (rewards matching timers on same-color formations!)
  for (const [key, count] of syncColorAttacks.entries()) {
    if (count >= 2) {
      const col = key[0];
      score += (count - 1) * (col === "G" ? 24 : 16) * personality.syncLinkMult * scimitarLinkMult;
    }
  }

  // Account for Player's Mana Shield / Revive Flame in Lethal Valuation
  const playerEffectiveHp = playerHp
    + (playerArt === "mana_shield" ? Math.floor((state.playerMp ?? 0) / 3) : 0)
    + (playerArt === "revive_flame" && !state.reviveUsed ? 15 : 0);

  // Lethal Awareness: huge reward if AI can kill Player Hero next turn!
  if (!casual && aiImminentHeroDmg >= playerEffectiveHp) {
    score += 75;
  }

  // Setup potential & exposed idle boss penalty
  score += scoreSetupPotential(aiGrid, profile);
  score -= countExposedAiBosses(aiGrid, profile);

  return score;
}

function isStrategicBlocker(aiGrid, r, c) {
  const u = aiGrid[r][c];
  if (!u || !u.isAnchor) return false;
  if (u.state !== "idle" && u.state !== "wall") return false;
  if (u.tier === "elite" || u.tier === "champion") return false;
  // Check if removing (r, c) either sits between same-color units vertically or directly behind an idle Elite/Champion
  const above = r > 0 ? aiGrid[r - 1][c] : null;
  const below = r + 1 < ROWS ? aiGrid[r + 1][c] : null;
  if (above && below && above.state === "idle" && below.state === "idle") {
    if (above.color === below.color && above.color !== u.color) return true;
    if ((above.tier === "elite" || above.tier === "champion") && below.tier === "core" && below.color === above.color) return true;
  }
  // Check if unit at r+1 matches horizontal neighbors at row r
  if (below && below.state === "idle" && below.tier === "core") {
    const left = c > 0 ? aiGrid[r][c - 1] : null;
    const right = c + 1 < COLS ? aiGrid[r][c + 1] : null;
    if ((left && left.state === "idle" && left.color === below.color) ||
        (right && right.state === "idle" && right.color === below.color)) {
      return true;
    }
  }
  return false;
}

function gridSignature(grid) {
  let sig = "";
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (!u) sig += ".";
      else if (!u.isAnchor) sig += "_";
      else {
        const st = typeof u.state === "string" && u.state ? u.state[0] : "?";
        sig += `${u.typeId}${st}${u.turnsLeft ?? ""}${u.wallTier ?? ""}|`;
      }
    }
  }
  return sig;
}

function generateCandidates(aiShadow, { allowExcavationDismiss = false, allowJamBreak = false, visitedBoards = null, deadlineMs = Infinity } = {}) {
  const aiGrid = aiShadow.player;
  const candidates = [];

  // 1. Legal column-to-column moves of back-most idle units (either leg for 2x2 Champions)
  const seenMoveUids = new Set();
  for (let srcCol = 0; srcCol < COLS; srcCol++) {
    if (nowMs() > deadlineMs) break;
    const uid = getBackMostIdleUid(aiGrid, srcCol);
    if (!uid || seenMoveUids.has(uid)) continue;
    const info = findUnitAnchorByUid(aiGrid, uid);
    if (!info) continue;
    seenMoveUids.add(uid);

    const seenDropCols = new Set();
    for (let dstCol = 0; dstCol < COLS; dstCol++) {
      if (dstCol === info.c && info.unit.w === 1) continue;
      const targetStartCol = Math.min(dstCol, COLS - info.unit.w);
      if (targetStartCol === info.c || seenDropCols.has(targetStartCol)) continue;
      const trial = cloneAiShadow(aiShadow);
      removeUnitByUid(trial.player, uid);
      const drop = findDropRow(trial.player, dstCol, info.unit.w, info.unit.h);
      if (!drop || drop.c === info.c) continue;
      seenDropCols.add(drop.c);
      placePlayerUnit(trial.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid });
      trial.moves -= 1;
      const steps = resolveBoard(trial, "move", { captureSnapshots: false });
      if (visitedBoards && visitedBoards.has(gridSignature(trial.player))) continue;
      candidates.push({
        kind: "move",
        uid,
        srcCol: info.c,
        dstCol: drop.c,
        drop,
        unit: info.unit,
        nextShadow: trial,
        steps
      });
    }
  }

  // 2. Strategic dismisses (Free-Delete triggers always; blocker excavations on Diabolical
  //    or when the AI board is crowded/jammed so the AI never stalls for multiple turns!)
  const occupied = countOccupiedTiles(aiGrid);
  const jammed = allowJamBreak || occupied >= REINFORCE_TILE_TARGET - 4;
  const seenDismissUids = new Set();
  let jamDismissCount = 0;
  for (let c = 0; c < COLS; c++) {
    if (nowMs() > deadlineMs) break;
    let colHeight = 0;
    for (let rr = 0; rr < ROWS; rr++) if (aiGrid[rr][c]) colHeight++;
    for (let r = 0; r < ROWS; r++) {
      if (nowMs() > deadlineMs) break;
      const u = aiGrid[r][c];
      if (!u || !u.isAnchor) continue;
      if (u.state !== "idle" && u.state !== "wall") continue;
      if (u.tier === "elite" || u.tier === "champion") continue;
      if (seenDismissUids.has(u.uid)) continue;
      seenDismissUids.add(u.uid);

      const isExcav = (allowExcavationDismiss && aiShadow.moves >= 2 && isStrategicBlocker(aiGrid, r, c))
        || (jammed && u.state === "idle" && isStrategicBlocker(aiGrid, r, c));
      const isTallJam = (occupied >= REINFORCE_TILE_TARGET && u.state === "idle" && colHeight >= 3 && jamDismissCount < 6);
      // Dismissing a tile with nothing behind it cannot shift any unit to form a match
      const hasUnitBehind = (r + 1 < ROWS && aiGrid[r + 1][c] != null);
      if (!hasUnitBehind && !isTallJam) continue;

      const trial = cloneAiShadow(aiShadow);
      removeUnitByUid(trial.player, u.uid);
      trial.moves -= 1;
      const steps = resolveBoard(trial, "dismiss", { captureSnapshots: false });
      const formed = steps.some((s) => s.type === "attack" || s.type === "wall" || s.type === "fusion" || s.type === "wall_fuse");
      if (!formed && !isExcav && !isTallJam) {
        continue;
      }
      if (!formed && !isExcav && isTallJam) jamDismissCount++;
      if (visitedBoards && visitedBoards.has(gridSignature(trial.player))) continue;
      candidates.push({
        kind: "dismiss",
        r,
        c,
        uid: u.uid,
        unit: u,
        isJamBreak: !formed && (isExcav || isTallJam),
        nextShadow: trial,
        steps
      });
    }
  }

  return candidates;
}

/**
 * Multi-move beam search for Diabolical AI: explores up to `maxDepth` moves ahead
 * (including 2-move blocker excavations, Wall-to-Attack Chains, and 2x Fusions!)
 * and returns the best first action.
 */
function planDiabolicalAction(state, aiShadow, profile, visitedBoards = null, turnDeadlineMs = Infinity) {
  const BEAM_WIDTH = 5;
  const BRANCH_LIMIT = 12;
  const rootMoves = aiShadow.moves;
  const now = nowMs();
  const remainingTurnMs = turnDeadlineMs - now;
  const maxDepth = remainingTurnMs < 30 ? 1 : Math.min(3, Math.max(1, rootMoves));
  const deadlineMs = Math.min(turnDeadlineMs, now + AI_ACTION_BUDGET_MS);

  // Only short-circuit BEFORE beam search for 0-move King's Crown or nearly empty board (<= 5 tiles)
  if (canCallReinforcements(aiShadow, aiShadow.player)) {
    const occupied = countOccupiedTiles(aiShadow.player);
    const hasFreeCrown = aiShadow.artifact === "kings_crown" && !aiShadow.freeReinforceUsed;
    if (hasFreeCrown || occupied <= 5) {
      return { kind: "reinforce", score: 999 };
    }
  }

  const rootCands = generateCandidates(aiShadow, {
    allowExcavationDismiss: true,
    allowJamBreak: true,
    visitedBoards,
    deadlineMs
  });
  if (!rootCands.length) {
    return canCallReinforcements(aiShadow, aiShadow.player) ? { kind: "reinforce", score: 10 } : null;
  }

  let beam = rootCands.map((cand) => ({
    firstAction: cand,
    shadow: cand.nextShadow,
    sig: gridSignature(cand.nextShadow.player),
    score: evaluateBoard(cand.nextShadow.player, profile, state, {
      bonusMoves: Math.max(0, cand.nextShadow.moves - (rootMoves - 1))
    })
  }));
  beam.sort((a, b) => b.score - a.score);

  let bestOverall = beam[0];
  beam = beam.slice(0, BEAM_WIDTH);

  for (let depth = 1; depth < maxDepth; depth++) {
    if (nowMs() > deadlineMs) break;
    const nextBeam = [];
    const seenSigs = new Set();
    const pushDedup = (item) => {
      if (seenSigs.has(item.sig)) return;
      seenSigs.add(item.sig);
      nextBeam.push(item);
    };
    for (const node of beam) {
      if (nowMs() > deadlineMs) break;
      if (node.shadow.moves <= 0) {
        pushDedup(node);
        continue;
      }
      const subCands = generateCandidates(node.shadow, {
        allowExcavationDismiss: depth === 1 && node.shadow.moves >= 2,
        deadlineMs
      });
      const expectedMoves = Math.max(0, rootMoves - (depth + 1));
      const scoredSubs = subCands.map((sc) => ({
        firstAction: node.firstAction,
        shadow: sc.nextShadow,
        sig: gridSignature(sc.nextShadow.player),
        score: evaluateBoard(sc.nextShadow.player, profile, state, {
          bonusMoves: Math.max(0, sc.nextShadow.moves - expectedMoves)
        })
      }));
      scoredSubs.sort((a, b) => b.score - a.score);
      for (const s of scoredSubs.slice(0, BRANCH_LIMIT)) {
        pushDedup(s);
      }
      pushDedup(node);
    }
    if (!nextBeam.length) break;
    nextBeam.sort((a, b) => b.score - a.score);
    if (nextBeam[0].score > bestOverall.score) bestOverall = nextBeam[0];
    beam = nextBeam.slice(0, BEAM_WIDTH);
  }

  // Compare best planned board delta vs. passing (0 bonus moves) and vs. calling reinforcements
  const baseline = evaluateBoard(aiShadow.player, profile, state, { bonusMoves: 0 });
  const bestGain = bestOverall.score - baseline;
  if (canCallReinforcements(aiShadow, aiShadow.player)) {
    const occupied = countOccupiedTiles(aiShadow.player);
    if ((occupied <= 12 && bestGain < 35) || (occupied < REINFORCE_TILE_TARGET - 4 && bestGain <= 4)) {
      return { kind: "reinforce", score: 25 };
    }
  }

  return { ...bestOverall.firstAction, score: bestGain };
}

export function chooseAiAction(state, aiShadow, difficulty = "tactician", visitedBoards = null, turnDeadlineMs = Infinity) {
  const profile = analyzePlayerBoard(state.player);

  if (difficulty === "diabolical") {
    return planDiabolicalAction(state, aiShadow, profile, visitedBoards, turnDeadlineMs);
  }

  const isCasual = difficulty === "casual";
  const startMoves = aiShadow.moves;
  const baseline = evaluateBoard(aiShadow.player, profile, state, { bonusMoves: 0, casual: isCasual });
  const occupied = countOccupiedTiles(aiShadow.player);

  const candidates = generateCandidates(aiShadow, {
    allowExcavationDismiss: occupied >= REINFORCE_TILE_TARGET - 4,
    allowJamBreak: occupied >= REINFORCE_TILE_TARGET,
    visitedBoards
  }).map((cand) => ({
    ...cand,
    score: evaluateBoard(cand.nextShadow.player, profile, state, {
      bonusMoves: Math.max(0, cand.nextShadow.moves - (startMoves - 1)),
      casual: isCasual
    }) - baseline
  }));

  if (canCallReinforcements(aiShadow, aiShadow.player)) {
    const hasFreeCrown = aiShadow.artifact === "kings_crown" && !aiShadow.freeReinforceUsed;
    let rScore = hasFreeCrown ? 80 : occupied <= 8 ? 48 : occupied <= 14 ? 30 : occupied <= 18 ? 16 : 6;
    if (!isCasual && aiShadow.moves >= 2 && occupied <= 15) rScore += 10; // Reinforce early in turn!
    candidates.push({ kind: "reinforce", score: rScore });
  }

  if (!candidates.length) return null;

  if (isCasual) {
    for (const cand of candidates) {
      cand.noisyScore = cand.score + (nextRng(state) * 16 - 8);
    }
    candidates.sort((a, b) => b.noisyScore - a.noisyScore);
    return candidates[0];
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

/**
 * Decides whether and where the AI should cast its Hero Spell at 100 enemyMp.
 */
function maybeCastAiSpell(state, aiShadow, steps) {
  if (!canCastEnemyHeroSpell(state)) return false;
  if (state.aiDifficulty === "casual") return false;

  const profile = analyzePlayerBoard(state.player);
  const spellId = state.enemySpellId || "smite";

  // Mana Shield awareness: if facing lethal/heavy incoming fire, conserve 100 MP as a 50-HP shield
  // unless Solar Smite secures immediate lethal!
  if (state.enemyArtifact === "mana_shield" && profile.totalImminentDmg >= (state.enemyHp ?? 50) * 0.65) {
    let smiteLethal = false;
    if (spellId === "smite") {
      for (let c = 0; c < COLS; c++) {
        if (Math.max(0, 15 - profile.colTotalHp[c]) >= (state.playerHp ?? 50)) { smiteLethal = true; break; }
      }
    }
    if (!smiteLethal) return false;
  }

  const syncShadowAfterSpell = () => {
    aiShadow.player = flipGridRows(state.enemy);
    aiShadow.reserves = cloneState(state.enemyReserves);
    aiShadow.rngSeed = state.rngSeed;
  };

  if (spellId === "smite") {
    // Pick the deadliest column: lethal Hero hit > exposed idle boss > charging formation > open lane
    let bestCol = 3;
    let bestScore = -Infinity;
    for (let c = 0; c < COLS; c++) {
      let sc = 0;
      const overflow = Math.max(0, 15 - profile.colTotalHp[c]);
      if (overflow >= (state.playerHp ?? 50)) sc += 500;
      if (profile.exposedIdleBoss[c]) sc += 90;
      if (profile.imminentDmg[c] > 0) sc += 55 + profile.imminentDmg[c];
      if (profile.rampingCharge[c] > 0) sc += 45;
      sc += overflow * 2.5;
      if (sc > bestScore) { bestScore = sc; bestCol = c; }
    }
    const spSteps = castEnemyHeroSpell(state, bestCol);
    if (spSteps.length) { steps.push(...spSteps); syncShadowAfterSpell(); return true; }
    return false;
  }

  if (spellId === "shatter") {
    if (profile.totalWallSegments >= 2 || profile.highTierWalls >= 1) {
      const spSteps = castEnemyHeroSpell(state);
      if (spSteps.length) { steps.push(...spSteps); syncShadowAfterSpell(); return true; }
    }
    return false;
  }

  if (spellId === "chrono") {
    if (profile.imminentFormationCount >= 1 || profile.activeChargingCount >= 2) {
      const spSteps = castEnemyHeroSpell(state);
      if (spSteps.length) { steps.push(...spSteps); syncShadowAfterSpell(); return true; }
    }
    return false;
  }

  if (spellId === "mend") {
    const hpRatio = (state.enemyHp ?? 50) / Math.max(1, state.enemyMaxHp ?? 50);
    if (hpRatio <= 0.72) {
      const spSteps = castEnemyHeroSpell(state);
      if (spSteps.length) { steps.push(...spSteps); syncShadowAfterSpell(); return true; }
    }
    return false;
  }

  if (spellId === "rally") {
    if (countOccupiedTiles(aiShadow.player) <= 14) {
      const spSteps = castEnemyHeroSpell(state);
      if (spSteps.length) {
        steps.push(...spSteps);
        syncShadowAfterSpell();
        return true;
      }
    }
    return false;
  }

  return false;
}

/**
 * Executes a full deterministic AI turn (AI Hero Spell if optimal + up to
 * `enemyMovesPerTurn` moves plus Free Deletes/Chains, capped at MAX_AI_ACTIONS_PER_TURN).
 */
export function runAiTurn(state) {
  const steps = [];
  if (!state || !state.aiEnabled || state.outcome) return steps;

  const aiCascadeBonus = state.enemyPendingBonusMoves || 0;
  state.enemyPendingBonusMoves = 0;
  if (aiCascadeBonus > 0) {
    steps.push({
      type: "ai_action",
      snapshot: cloneState(state),
      text: `AI Cascade! +${aiCascadeBonus} Bonus Move${aiCascadeBonus === 1 ? "" : "s"} this turn!`
    });
  }

  const aiShadow = {
    mode: "battle",
    player: flipGridRows(state.enemy),
    enemy: null,
    playerFaction: state.enemyFaction || "north",
    playerCommander: state.enemyCommander || getCommander(null, state.enemyFaction || "north").id,
    playerLoadout: state.enemyLoadout || null,
    playerHp: state.enemyHp ?? 50,
    playerMaxHp: state.enemyMaxHp ?? 50,
    moves: (state.enemyMovesPerTurn || 3) + aiCascadeBonus,
    movesPerTurn: state.enemyMovesPerTurn || 3,
    reserves: cloneState(state.enemyReserves || { elites: 4, champions: 2 }),
    rngSeed: state.rngSeed,
    artifact: state.enemyArtifact || "none",
    freeReinforceUsed: Boolean(state.enemyFreeReinforceUsed),
    nextFormationId: state.aiNextFormationId || 5000,
    outcome: null
  };

  // Cast War Horn / offensive spells BEFORE moving so fresh spawns can be immediately formed!
  if (maybeCastAiSpell(state, aiShadow, steps) && state.outcome) return steps;

  const visitedBoards = new Set([gridSignature(aiShadow.player)]);
  const turnDeadlineMs = nowMs() + AI_TURN_BUDGET_MS;
  let actions = 0;
  while (aiShadow.moves > 0 && actions < MAX_AI_ACTIONS_PER_TURN && !state.outcome) {
    const choice = chooseAiAction(state, aiShadow, state.aiDifficulty || "tactician", visitedBoards, turnDeadlineMs);
    if (!choice) break;
    const occupied = countOccupiedTiles(aiShadow.player);
    // Allow jam-breaking excavation dismisses on crowded (>= cap) boards so AI never freezes
    let activeChoice = choice;
    if (activeChoice.kind !== "reinforce" && activeChoice.score <= 0) {
      if (canCallReinforcements(aiShadow, aiShadow.player)) {
        activeChoice = { kind: "reinforce", score: 1 };
      } else if (occupied >= REINFORCE_TILE_TARGET) {
        if (!(activeChoice.kind === "dismiss" && activeChoice.isJamBreak)) {
          const jamFallback = generateCandidates(aiShadow, {
            allowExcavationDismiss: true,
            allowJamBreak: true,
            visitedBoards
          }).find((c) => c.kind === "dismiss" && c.isJamBreak);
          if (jamFallback) activeChoice = jamFallback;
          else break;
        }
      } else {
        break;
      }
    }

    actions++;
    let actionSteps = [];
    let summaryText = "";
    let callout = "";
    let calloutVariant = "gold";
    let calloutCol = activeChoice.dstCol ?? activeChoice.c ?? 3;
    let calloutRow = ROWS - 1;
    let spawnedUids = [];

    if (activeChoice.kind === "reinforce") {
      actionSteps = callReinforcements(aiShadow, aiShadow.player);
      if (!actionSteps.length) break;
      const rStep = actionSteps.find((s) => s.type === "reinforce");
      spawnedUids = rStep?.spawnedUids || [];
      callout = "AI REINFORCE!";
      calloutVariant = "blue";
      summaryText = `AI called reinforcements (+${spawnedUids.length} units).`;
    } else if (activeChoice.kind === "move") {
      removeUnitByUid(aiShadow.player, activeChoice.uid);
      placePlayerUnit(aiShadow.player, activeChoice.drop.r, activeChoice.drop.c, activeChoice.unit.typeId, { uid: activeChoice.unit.uid });
      aiShadow.moves -= 1;
      actionSteps = resolveBoard(aiShadow, "move", { captureSnapshots: false });
      const types = new Set(actionSteps.map((s) => s.type));
      if (types.has("fusion")) {
        callout = "AI FUSION!";
        summaryText = `AI fused an Attack Formation in Col ${activeChoice.dstCol + 1}!`;
      } else if (types.has("attack")) {
        callout = "AI ATTACK!";
        summaryText = `AI locked an Attack Formation in Col ${activeChoice.dstCol + 1}!`;
      } else if (types.has("wall_fuse")) {
        callout = "AI WALL UP!";
        calloutVariant = "blue";
        summaryText = `AI upgraded a Wall in Col ${activeChoice.dstCol + 1}!`;
      } else if (types.has("wall")) {
        callout = "AI WALL!";
        calloutVariant = "blue";
        summaryText = `AI raised a Wall in Col ${activeChoice.dstCol + 1}!`;
      } else {
        summaryText = `AI repositioned a unit to Col ${activeChoice.dstCol + 1}.`;
      }
    } else if (activeChoice.kind === "dismiss") {
      removeUnitByUid(aiShadow.player, activeChoice.uid);
      aiShadow.moves -= 1;
      actionSteps = resolveBoard(aiShadow, "dismiss", { captureSnapshots: false });
      const types = new Set(actionSteps.map((s) => s.type));
      if (types.has("fusion")) {
        callout = "AI FUSION!";
        summaryText = `AI dismissed a blocker to fuse in Col ${activeChoice.c + 1}!`;
      } else if (types.has("attack")) {
        callout = "AI ATTACK!";
        summaryText = `AI dismissed a blocker to lock an Attack in Col ${activeChoice.c + 1}!`;
      } else if (types.has("wall") || types.has("wall_fuse")) {
        callout = "AI WALL!";
        calloutVariant = "blue";
        summaryText = `AI dismissed a blocker to raise a Wall!`;
      } else {
        summaryText = `AI cleared a blocker in Col ${activeChoice.c + 1}.`;
      }
    }

    visitedBoards.add(gridSignature(aiShadow.player));

    state.enemy = flipGridRows(aiShadow.player);
    state.enemyReserves = cloneState(aiShadow.reserves);
    state.rngSeed = aiShadow.rngSeed;
    state.aiNextFormationId = aiShadow.nextFormationId;
    state.enemyFreeReinforceUsed = Boolean(aiShadow.freeReinforceUsed);

    steps.push({
      type: "ai_action",
      actionKind: activeChoice.kind,
      col: calloutCol,
      row: calloutRow,
      callout,
      calloutVariant,
      spawnedUids,
      snapshot: cloneState(state),
      text: summaryText
    });

    // If AI hit 100 MP mid-turn, check if it wants to cast its spell right away!
    if (maybeCastAiSpell(state, aiShadow, steps) && state.outcome) return steps;
  }

  return steps;
}
