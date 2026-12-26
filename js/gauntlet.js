// Pure Roguelike 4-Round Commander Gauntlet Engine (zero DOM)
import { COMMANDERS, FACTIONS, UNIT_TYPES, ARTIFACTS, HERO_SPELLS, normalizeLoadout } from "./units.js";
import { normalizeState, createSkirmishGrid, flipGridRows } from "./engine.js";

export const GAUNTLET_STORAGE_KEY = "boheroes_gauntlet_v1";
export const GAUNTLET_WINS_KEY = "boheroes_gauntlet_wins";
export const GAUNTLET_TOTAL_ROUNDS = 4;

const ROUND_CONFIGS = [
  {
    round: 1,
    title: "Round 1 · Vanguard Trial",
    aiDifficulty: "casual",
    enemyHp: 70,
    targetTiles: 18,
    startElites: 1,
    startChamps: 0,
    enemyArtifact: "none",
    useEnemyVariants: false
  },
  {
    round: 2,
    title: "Round 2 · Warlord's Clash",
    aiDifficulty: "tactician",
    enemyHp: 80,
    targetTiles: 20,
    startElites: 2,
    startChamps: 0,
    enemyArtifact: "none",
    useEnemyVariants: false
  },
  {
    round: 3,
    title: "Round 3 · Shadow Crucible",
    aiDifficulty: "diabolical",
    enemyHp: 90,
    targetTiles: 20,
    startElites: 2,
    startChamps: 1,
    enemyArtifact: "swift_boots",
    useEnemyVariants: true
  },
  {
    round: 4,
    title: "Round 4 · Grandmaster Finale",
    aiDifficulty: "diabolical",
    enemyHp: 105,
    targetTiles: 22,
    startElites: 2,
    startChamps: 1,
    enemyArtifact: "crown_of_elrath",
    useEnemyVariants: true
  }
];

function seededShuffle(arr, seed) {
  const out = [...arr];
  let s = (Number(seed) >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Starts a fresh 4-Round Gauntlet Run with the chosen player Commander.
 */
export function createGauntletRun(playerCommanderId = "velerie", seed = null) {
  const runSeed = (seed != null && Number.isFinite(Number(seed)))
    ? (Number(seed) >>> 0)
    : ((Math.floor(Math.random() * 0x7fffffff) >>> 0) || 2026);
  const pCmd = COMMANDERS[playerCommanderId] || COMMANDERS.velerie;
  const pFac = pCmd.faction || "south";

  // Pick 3 rival Commanders for Rounds 1-3, and repeat the fiercest rival as Round 4 Grandmaster Boss
  const allIds = Object.keys(COMMANDERS);
  const rivals = seededShuffle(allIds.filter((id) => id !== pCmd.id), runSeed);
  const bracket = [rivals[0], rivals[1], rivals[2], rivals[2] || rivals[0]];

  return {
    id: `g_${runSeed}`,
    seed: runSeed,
    round: 1,
    status: "active", // "active" | "reward" | "victory" | "defeat"
    playerCommander: pCmd.id,
    playerFaction: pFac,
    playerLoadout: normalizeLoadout(null, pFac),
    playerHp: 80,
    playerMaxHp: 80,
    artifact: "none",
    heroSpellId: pCmd.defaultSpellId || "smite",
    reserves: { elites: 7, champions: 3 },
    bracket,
    pendingRewards: [],
    history: []
  };
}

/**
 * Builds the live Battle/Skirmish game state for the current Gauntlet round.
 */
export function buildGauntletRoundState(run) {
  const cfg = ROUND_CONFIGS[Math.max(0, Math.min(ROUND_CONFIGS.length - 1, (run.round || 1) - 1))];
  const pCmd = COMMANDERS[run.playerCommander] || COMMANDERS.velerie;
  const eCmdId = run.bracket?.[cfg.round - 1] || (pCmd.id === "malakor" ? "velerie" : "malakor");
  const eCmd = COMMANDERS[eCmdId] || COMMANDERS.malakor;
  const eFac = eCmd.faction || "north";
  const eFacObj = FACTIONS[eFac] || FACTIONS.north;
  const enemyLoadout = cfg.useEnemyVariants
    ? {
      elites: { R: eFacObj.elitesByColor.R[1] || eFacObj.elitesByColor.R[0], B: eFacObj.elitesByColor.B[1] || eFacObj.elitesByColor.B[0], G: eFacObj.elitesByColor.G[1] || eFacObj.elitesByColor.G[0] },
      champions: { R: eFacObj.championsByColor.R[1] || eFacObj.championsByColor.R[0], B: eFacObj.championsByColor.B[1] || eFacObj.championsByColor.B[0], G: eFacObj.championsByColor.G[1] || eFacObj.championsByColor.G[0] }
    }
    : normalizeLoadout(null, eFac);

  const roundSeed = ((run.seed ^ (cfg.round * 2654435761)) >>> 0) || 1;
  const pGrid = createSkirmishGrid({ rngSeed: (roundSeed ^ 0x13579bdf) >>> 0 }, {
    targetTiles: cfg.targetTiles,
    elites: cfg.startElites,
    champions: cfg.startChamps,
    faction: run.playerFaction,
    loadout: run.playerLoadout
  });
  const eGrid = flipGridRows(createSkirmishGrid({ rngSeed: (roundSeed ^ 0x2468ace1) >>> 0 }, {
    targetTiles: cfg.targetTiles,
    elites: cfg.startElites,
    champions: cfg.startChamps,
    faction: eFac,
    loadout: enemyLoadout
  }));

  const isLeaf = run.artifact === "leaf_plate";
  const isSpider = run.artifact === "spider_cloak";
  const maxHp = run.playerMaxHp || 80;
  const curHp = Math.max(1, Math.min(maxHp, run.playerHp || maxHp));

  return normalizeState({
    title: `🏆 Gauntlet ${cfg.title} (vs ${eCmd.name})`,
    mode: "battle",
    aiEnabled: true,
    aiDifficulty: cfg.aiDifficulty,
    gauntletRound: cfg.round,
    moves: 3,
    movesPerTurn: 3,
    enemyMovesPerTurn: 3,
    playerHp: curHp,
    playerMaxHp: maxHp,
    basePlayerMaxHp: isLeaf ? Math.max(20, maxHp - 15) : isSpider ? Math.round(maxHp / 0.7) : maxHp,
    artifactHpApplied: isLeaf || isSpider,
    enemyHp: cfg.enemyHp,
    enemyMaxHp: cfg.enemyHp,
    rngSeed: roundSeed,
    playerFaction: run.playerFaction,
    playerCommander: pCmd.id,
    playerLoadout: normalizeLoadout(run.playerLoadout, run.playerFaction),
    enemyFaction: eFac,
    enemyCommander: eCmd.id,
    enemyLoadout,
    artifact: run.artifact || "none",
    heroSpellId: run.heroSpellId || "smite",
    enemyArtifact: cfg.enemyArtifact,
    enemySpellId: eCmd.defaultSpellId || "smite",
    reserves: { elites: run.reserves?.elites ?? 7, champions: run.reserves?.champions ?? 3 },
    enemyReserves: { elites: 7, champions: 3 },
    player: pGrid,
    enemy: eGrid
  });
}

/**
 * Generates 3 distinct Slay-the-Spire-style between-round rewards for the current Gauntlet run.
 */
export function generateGauntletRewards(run) {
  const seed = ((run.seed ^ ((run.round || 1) * 999983)) >>> 0) || 1;
  const rewards = [];

  // Choice 1: Curated Battle Artifact (different from currently equipped)
  const artPool = Object.values(ARTIFACTS).filter((a) => a.id !== "none" && a.id !== run.artifact);
  const pickedArt = seededShuffle(artPool, seed ^ 0x1111)[0];
  if (pickedArt) {
    rewards.push({
      id: `art_${pickedArt.id}`,
      kind: "artifact",
      artifactId: pickedArt.id,
      badge: "Battle Relic",
      title: pickedArt.name,
      desc: pickedArt.desc
    });
  }

  // Choice 2: Variant Unit Promotion (+1 bonus reserve of that tier)
  const fac = FACTIONS[run.playerFaction] || FACTIONS.south;
  const ld = normalizeLoadout(run.playerLoadout, run.playerFaction);
  const promoPool = [];
  for (const col of ["R", "B", "G"]) {
    const eAlts = fac.elitesByColor[col].filter((id) => id !== ld.elites[col]);
    for (const altId of eAlts) promoPool.push({ tier: "elite", color: col, unitId: altId });
    const cAlts = fac.championsByColor[col].filter((id) => id !== ld.champions[col]);
    for (const altId of cAlts) promoPool.push({ tier: "champion", color: col, unitId: altId });
  }
  const pickedPromo = seededShuffle(promoPool, seed ^ 0x2222)[0];
  if (pickedPromo) {
    const uDef = UNIT_TYPES[pickedPromo.unitId];
    rewards.push({
      id: `promo_${pickedPromo.unitId}`,
      kind: "variant",
      tier: pickedPromo.tier,
      color: pickedPromo.color,
      unitId: pickedPromo.unitId,
      badge: pickedPromo.tier === "champion" ? "Champion Variant" : "Elite Variant",
      title: `Recruit ${uDef.name}`,
      desc: `Swap into your Gauntlet roster (${uDef.baseDmg} DMG, ${uDef.charge}T · ${uDef.traitLabel}) & gain +1 ${pickedPromo.tier === "champion" ? "Champion" : "Elite"} reserve.`
    });
  }

  // Choice 3: Campfire Rest + Reinforcements OR Alternate Hero Spell
  const hpRatio = (run.playerHp || 80) / Math.max(1, run.playerMaxHp || 80);
  if (hpRatio < 0.85) {
    rewards.push({
      id: "rest_mend",
      kind: "rest",
      healAmt: 30,
      maxHpBonus: 10,
      badge: "War Camp Rest",
      title: "Field Apothecary & Reserves",
      desc: "Gain +10 Max HP, restore +30 Hero HP, and recruit +2 Elites & +1 Champion into reserves."
    });
  } else {
    const spellPool = Object.values(HERO_SPELLS).filter((sp) => sp.id !== run.heroSpellId);
    const pickedSpell = seededShuffle(spellPool, seed ^ 0x3333)[0];
    rewards.push({
      id: `spell_${pickedSpell.id}`,
      kind: "spell",
      spellId: pickedSpell.id,
      badge: "Hero Spell + Vitality",
      title: `Attune ${pickedSpell.name}`,
      desc: `${pickedSpell.desc} Also gain +12 Max HP & +12 HP.`
    });
  }

  return rewards.slice(0, 3);
}

/**
 * Records a round victory on the Gauntlet run: heals +20 camp recovery and generates rewards
 * (or marks the entire 4-Round Gauntlet complete on Round 4!).
 */
export function recordGauntletRoundVictory(run, survivingHp) {
  const next = JSON.parse(JSON.stringify(run));
  next.history.push({ round: next.round, result: "victory", hpLeft: survivingHp });
  if (next.round >= GAUNTLET_TOTAL_ROUNDS) {
    next.status = "victory";
    next.playerHp = Math.max(1, survivingHp);
    next.pendingRewards = [];
    return next;
  }
  const recovered = Math.min(next.playerMaxHp, Math.max(1, survivingHp) + 20);
  next.playerHp = recovered;
  next.status = "reward";
  next.pendingRewards = generateGauntletRewards(next);
  return next;
}

/**
 * Applies a chosen reward and advances the Gauntlet to the next round.
 */
export function applyGauntletReward(run, rewardId) {
  const next = JSON.parse(JSON.stringify(run));
  const choice = (next.pendingRewards || []).find((r) => r.id === rewardId);
  if (choice) {
    if (choice.kind === "artifact" && ARTIFACTS[choice.artifactId]) {
      const wasLeaf = next.artifact === "leaf_plate";
      const wasSpider = next.artifact === "spider_cloak";
      const isLeaf = choice.artifactId === "leaf_plate";
      const isSpider = choice.artifactId === "spider_cloak";
      // Restore base Max HP before applying new HP-modifying relic
      let baseMax = next.playerMaxHp;
      if (wasLeaf) baseMax = Math.max(40, baseMax - 15);
      else if (wasSpider) baseMax = Math.max(40, Math.round(baseMax / 0.7));

      next.artifact = choice.artifactId;
      if (isLeaf) {
        next.playerMaxHp = baseMax + 15;
        next.playerHp = Math.min(next.playerMaxHp, next.playerHp + (wasLeaf ? 0 : 15));
      } else if (isSpider) {
        next.playerMaxHp = Math.max(20, Math.round(baseMax * 0.7));
        next.playerHp = Math.min(next.playerMaxHp, next.playerHp);
      } else {
        next.playerMaxHp = baseMax;
        next.playerHp = Math.min(next.playerMaxHp, next.playerHp);
      }
    } else if (choice.kind === "variant" && UNIT_TYPES[choice.unitId]) {
      next.playerLoadout = normalizeLoadout(next.playerLoadout, next.playerFaction);
      if (choice.tier === "champion") {
        next.playerLoadout.champions[choice.color] = choice.unitId;
        next.reserves.champions = (next.reserves.champions ?? 3) + 1;
      } else {
        next.playerLoadout.elites[choice.color] = choice.unitId;
        next.reserves.elites = (next.reserves.elites ?? 7) + 1;
      }
    } else if (choice.kind === "rest") {
      next.playerMaxHp += choice.maxHpBonus || 10;
      next.playerHp = Math.min(next.playerMaxHp, next.playerHp + (choice.healAmt || 30));
      next.reserves.elites = (next.reserves.elites ?? 7) + 2;
      next.reserves.champions = (next.reserves.champions ?? 3) + 1;
    } else if (choice.kind === "spell" && HERO_SPELLS[choice.spellId]) {
      next.heroSpellId = choice.spellId;
      next.playerMaxHp += 12;
      next.playerHp = Math.min(next.playerMaxHp, next.playerHp + 12);
    }
  }
  next.round = Math.min(GAUNTLET_TOTAL_ROUNDS, (next.round || 1) + 1);
  next.status = "active";
  next.pendingRewards = [];
  return next;
}

export function loadGauntletRun() {
  try {
    const raw = localStorage.getItem(GAUNTLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !COMMANDERS[parsed.playerCommander]) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGauntletRun(run) {
  try {
    if (!run) localStorage.removeItem(GAUNTLET_STORAGE_KEY);
    else localStorage.setItem(GAUNTLET_STORAGE_KEY, JSON.stringify(run));
  } catch {}
}

export function loadGauntletWins() {
  try {
    return Math.max(0, Number(localStorage.getItem(GAUNTLET_WINS_KEY)) || 0);
  } catch {
    return 0;
  }
}

export function incrementGauntletWins() {
  const next = loadGauntletWins() + 1;
  try { localStorage.setItem(GAUNTLET_WINS_KEY, String(next)); } catch {}
  return next;
}
