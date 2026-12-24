// Pure deterministic Tactical AI for Battle/Skirmish Mode (zero DOM)
import {
  COLS, ROWS, cloneState, flipGridRows, nextRng,
  compactPlayerGrid, resolveBoard, placePlayerUnit, removeUnitByUid,
  getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  countOccupiedTiles, canCallReinforcements, callReinforcements
} from "./engine.js";

const MAX_AI_ACTIONS_PER_TURN = 8;

function scanPlayerThreats(playerGrid) {
  const threatByCol = Array(COLS).fill(0);
  const imminentByCol = Array(COLS).fill(0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = playerGrid[r][c];
      if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor) continue;
      const lanes = u.w === 2 ? [c, c + 1] : [c];
      const perLane = (u.dmg || 10) / lanes.length;
      const tl = u.turnsLeft ?? 1;
      for (const lane of lanes) {
        if (tl <= 1) imminentByCol[lane] += perLane;
        else if (tl === 2) threatByCol[lane] += perLane * 0.65;
        else threatByCol[lane] += perLane * 0.3;
      }
    }
  }
  return { threatByCol, imminentByCol };
}

function countExposedIdleBosses(aiGrid, threatByCol, imminentByCol) {
  let penalty = 0;
  for (let c = 0; c < COLS; c++) {
    const front = aiGrid[0][c];
    if (!front || front.state !== "idle") continue;
    if (front.tier !== "elite" && front.tier !== "champion") continue;
    if (imminentByCol[c] > 0) penalty += 26;
    else if (threatByCol[c] > 0) penalty += 14;
    else penalty += 5;
  }
  return penalty;
}

function countSetupPairs(aiGrid) {
  let pairs = 0;
  // Vertical 2-in-a-row Core idle or Core idle behind matching Elite/Champion
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS - 1; r++) {
      const a = aiGrid[r][c];
      const b = aiGrid[r + 1][c];
      if (!a || !b || a.state !== "idle" || b.state !== "idle") continue;
      if (a.color === b.color && a.tier === "core" && b.tier === "core") pairs += 1;
    }
    for (let r = 0; r <= ROWS - 3; r++) {
      const el = aiGrid[r][c];
      if (!el || !el.isAnchor || el.state !== "idle" || el.tier !== "elite") continue;
      const b1 = aiGrid[r + 2][c];
      if (b1 && b1.state === "idle" && b1.tier === "core" && b1.color === el.color) pairs += 2;
    }
  }
  return pairs;
}

function scoreOutcome(beforeGrid, afterGrid, steps, threats, aiHpRatio) {
  const { threatByCol, imminentByCol } = threats;
  let score = 0;

  for (const st of steps) {
    if (st.type === "wall") {
      score += aiHpRatio < 0.55 ? 20 : 12;
      // Bonus for blocking columns facing imminent player threats
      for (let c = 0; c < COLS; c++) {
        if (afterGrid[0][c]?.state === "wall" && beforeGrid[0][c]?.state !== "wall") {
          if (imminentByCol[c] > 0) score += 35 + Math.min(25, imminentByCol[c]);
          else if (threatByCol[c] > 0) score += 16;
        }
      }
    } else if (st.type === "wall_fuse") {
      score += 22;
      if (imminentByCol[st.c] > 0) score += 20;
    } else if (st.type === "attack") {
      const head = afterGrid[0][st.col] || afterGrid[1]?.[st.col];
      const tier = head?.tier || "core";
      if (tier === "champion") score += 50;
      else if (tier === "elite") score += 36;
      else score += 24;
      // Link bonus detection
      let sameColor = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = afterGrid[r][c];
          if (u && u.state === "attack" && u.isHead && u.isAnchor && u.color === st.color) sameColor++;
        }
      }
      if (sameColor >= 2) score += 20;
    } else if (st.type === "fusion") {
      score += 30;
    } else if (st.type === "bonus") {
      score += 18;
    } else if (st.type === "chain") {
      score += 24;
    }
  }

  // Reward incremental 1-step setup progress & penalize exposed idle Elites/Champions
  const pairDelta = countSetupPairs(afterGrid) - countSetupPairs(beforeGrid);
  score += pairDelta * 4;
  const exposedDelta = countExposedIdleBosses(afterGrid, threatByCol, imminentByCol)
    - countExposedIdleBosses(beforeGrid, threatByCol, imminentByCol);
  score -= exposedDelta;

  return score;
}

export function chooseAiAction(state, aiShadow, difficulty = "tactician") {
  const aiGrid = aiShadow.player;
  const threats = scanPlayerThreats(state.player);
  const aiHpRatio = (state.enemyHp ?? 50) / Math.max(1, state.enemyMaxHp ?? 50);
  const candidates = [];

  // 1. Legal column-to-column moves of back-most idle units
  for (let srcCol = 0; srcCol < COLS; srcCol++) {
    const uid = getBackMostIdleUid(aiGrid, srcCol);
    if (!uid) continue;
    const info = findUnitAnchorByUid(aiGrid, uid);
    if (!info) continue;
    // Avoid testing the same 2x2 unit twice across both its columns
    if (info.c !== srcCol) continue;

    for (let dstCol = 0; dstCol < COLS; dstCol++) {
      if (dstCol >= info.c && dstCol < info.c + info.unit.w) continue;
      const trial = cloneState(aiShadow);
      removeUnitByUid(trial.player, uid);
      const drop = findDropRow(trial.player, dstCol, info.unit.w, info.unit.h);
      if (!drop) continue;
      placePlayerUnit(trial.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid });
      trial.moves -= 1;
      const steps = resolveBoard(trial, "move");
      const sc = scoreOutcome(aiGrid, trial.player, steps, threats, aiHpRatio);
      candidates.push({
        kind: "move",
        uid,
        srcCol,
        dstCol,
        drop,
        unit: info.unit,
        score: sc
      });
    }
  }

  // 2. Strategic dismisses (idle Core blockers or walls blocking a formation)
  const seenDismissUids = new Set();
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const u = aiGrid[r][c];
      if (!u || !u.isAnchor) continue;
      if (u.state !== "idle" && u.state !== "wall") continue;
      // Never voluntarily throw away a rare idle Elite or Champion
      if (u.tier === "elite" || u.tier === "champion") continue;
      if (seenDismissUids.has(u.uid)) continue;
      seenDismissUids.add(u.uid);

      const trial = cloneState(aiShadow);
      removeUnitByUid(trial.player, u.uid);
      trial.moves -= 1;
      const steps = resolveBoard(trial, "dismiss");
      const formed = steps.some((s) => s.type === "attack" || s.type === "wall" || s.type === "fusion" || s.type === "wall_fuse");
      if (!formed) continue; // Only dismiss if it actually triggers a formation (Free Delete!)
      const sc = scoreOutcome(aiGrid, trial.player, steps, threats, aiHpRatio);
      candidates.push({
        kind: "dismiss",
        r,
        c,
        uid: u.uid,
        unit: u,
        score: sc
      });
    }
  }

  // 3. Call Reinforcements candidate
  if (canCallReinforcements(aiShadow, aiGrid)) {
    const occupied = countOccupiedTiles(aiGrid);
    let rScore = occupied <= 6 ? 42 : occupied <= 10 ? 28 : occupied <= 13 ? 16 : 5;
    // Slight bump if board has no active formations yet
    let activeAttacks = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (aiGrid[r][c]?.state === "attack" && aiGrid[r][c].isHead) activeAttacks++;
      }
    }
    if (activeAttacks === 0 && occupied < 12) rScore += 8;
    candidates.push({ kind: "reinforce", score: rScore });
  }

  if (!candidates.length) return null;

  if (difficulty === "casual") {
    for (const cand of candidates) {
      cand.noisyScore = cand.score + (nextRng(state) * 24 - 12);
    }
    candidates.sort((a, b) => b.noisyScore - a.noisyScore);
    return candidates[0];
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

/**
 * Executes a full deterministic AI turn (up to `enemyMovesPerTurn` moves plus any
 * Free Deletes/Chains, capped at MAX_AI_ACTIONS_PER_TURN), mutating `state.enemy`,
 * `state.enemyReserves`, and `state.rngSeed`, and returning animated steps.
 */
export function runAiTurn(state) {
  const steps = [];
  if (!state || !state.aiEnabled || state.outcome) return steps;

  const aiShadow = {
    mode: "battle",
    player: flipGridRows(state.enemy),
    enemy: state.player,
    moves: state.enemyMovesPerTurn || 3,
    movesPerTurn: state.enemyMovesPerTurn || 3,
    reserves: cloneState(state.enemyReserves || { elites: 4, champions: 2 }),
    rngSeed: state.rngSeed,
    artifact: "none",
    nextFormationId: state.aiNextFormationId || 5000,
    outcome: null
  };

  let actions = 0;
  while (aiShadow.moves > 0 && actions < MAX_AI_ACTIONS_PER_TURN) {
    const choice = chooseAiAction(state, aiShadow, state.aiDifficulty || "tactician");
    if (!choice) break;
    // If best non-reinforce score is <= 0 and reinforcements unavailable, stop wasting moves
    if (choice.kind !== "reinforce" && choice.score <= 0 && !canCallReinforcements(aiShadow, aiShadow.player)) {
      break;
    }

    actions++;
    let actionSteps = [];
    let summaryText = "";
    let callout = "";
    let calloutVariant = "gold";
    let calloutCol = choice.dstCol ?? choice.c ?? 3;
    let calloutRow = ROWS - 1;
    let spawnedUids = [];

    if (choice.kind === "reinforce") {
      actionSteps = callReinforcements(aiShadow, aiShadow.player);
      if (!actionSteps.length) break;
      const rStep = actionSteps.find((s) => s.type === "reinforce");
      spawnedUids = rStep?.spawnedUids || [];
      callout = "AI REINFORCE!";
      calloutVariant = "blue";
      summaryText = `AI called reinforcements (+${spawnedUids.length} units).`;
    } else if (choice.kind === "move") {
      removeUnitByUid(aiShadow.player, choice.uid);
      placePlayerUnit(aiShadow.player, choice.drop.r, choice.drop.c, choice.unit.typeId, { uid: choice.unit.uid });
      aiShadow.moves -= 1;
      actionSteps = resolveBoard(aiShadow, "move");
      const types = new Set(actionSteps.map((s) => s.type));
      if (types.has("fusion")) {
        callout = "AI FUSION!";
        summaryText = `AI fused an Attack Formation in Col ${choice.dstCol + 1}!`;
      } else if (types.has("attack")) {
        callout = "AI ATTACK!";
        summaryText = `AI locked an Attack Formation in Col ${choice.dstCol + 1}!`;
      } else if (types.has("wall_fuse")) {
        callout = "AI WALL UP!";
        calloutVariant = "blue";
        summaryText = `AI upgraded a Wall in Col ${choice.dstCol + 1}!`;
      } else if (types.has("wall")) {
        callout = "AI WALL!";
        calloutVariant = "blue";
        summaryText = `AI raised a Wall in Col ${choice.dstCol + 1}!`;
      } else {
        summaryText = `AI repositioned a unit to Col ${choice.dstCol + 1}.`;
      }
    } else if (choice.kind === "dismiss") {
      removeUnitByUid(aiShadow.player, choice.uid);
      aiShadow.moves -= 1;
      actionSteps = resolveBoard(aiShadow, "dismiss");
      const types = new Set(actionSteps.map((s) => s.type));
      if (types.has("fusion")) {
        callout = "AI FUSION!";
        summaryText = `AI dismissed a blocker to fuse in Col ${choice.c + 1}!`;
      } else if (types.has("attack")) {
        callout = "AI ATTACK!";
        summaryText = `AI dismissed a blocker to lock an Attack in Col ${choice.c + 1}!`;
      } else {
        callout = "AI WALL!";
        calloutVariant = "blue";
        summaryText = `AI dismissed a blocker to raise a Wall!`;
      }
    }

    // Commit AI shadow back to canonical state
    state.enemy = flipGridRows(aiShadow.player);
    state.enemyReserves = cloneState(aiShadow.reserves);
    state.rngSeed = aiShadow.rngSeed;
    state.aiNextFormationId = aiShadow.nextFormationId;

    steps.push({
      type: "ai_action",
      actionKind: choice.kind,
      col: calloutCol,
      row: calloutRow,
      callout,
      calloutVariant,
      spawnedUids,
      snapshot: cloneState(state),
      text: summaryText
    });
  }

  return steps;
}
