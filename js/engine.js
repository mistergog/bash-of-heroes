import { UNIT_TYPES } from "./units.js";

export const COLS = 8;
export const ROWS = 6;

export function createEmptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

/**
 * Compacts each column toward the front (row 0) in Clash of Heroes order:
 * Walls -> Attack Formations -> Idle units.
 */
export function compactPlayerGrid(grid) {
  for (let c = 0; c < COLS; c++) {
    const walls = [];
    const attacks = [];
    const idles = [];

    for (let r = 0; r < ROWS; r++) {
      const cell = grid[r][c];
      if (!cell) continue;
      if (cell.state === "wall") walls.push(cell);
      else if (cell.state === "attack") attacks.push(cell);
      else idles.push(cell);
    }

    const ordered = [...walls, ...attacks, ...idles];
    for (let r = 0; r < ROWS; r++) {
      grid[r][c] = ordered[r] || null;
    }
  }
}

/**
 * Checks if two Attack Formations of the same color are stacked directly
 * behind one another in the same column, and fuses the rear one into the front one.
 */
function checkFusion(state, steps) {
  for (let c = 0; c < COLS; c++) {
    // Collect distinct attack formations in this column in front-to-back order
    const colFormations = [];
    for (let r = 0; r < ROWS; r++) {
      const u = state.player[r][c];
      if (u && u.state === "attack" && u.isHead) {
        colFormations.push({ headRow: r, formationId: u.formationId, color: u.color });
      }
    }

    for (let i = 0; i < colFormations.length - 1; i++) {
      const front = colFormations[i];
      const rear = colFormations[i + 1];
      if (front.color !== rear.color) continue;

      const frontHead = state.player[front.headRow][c];
      const rearHead = state.player[rear.headRow][c];
      const newFusionCount = (frontHead.fusionCount || 1) + (rearHead.fusionCount || 1);

      // Update front formation tiles and remove rear formation tiles
      for (let r = 0; r < ROWS; r++) {
        const u = state.player[r][c];
        if (!u) continue;
        if (u.formationId === front.formationId) {
          u.fusionCount = newFusionCount;
        } else if (u.formationId === rear.formationId) {
          state.player[r][c] = null;
        }
      }

      compactPlayerGrid(state.player);
      recalcDamage(state);
      steps.push({
        type: "fusion",
        col: c,
        color: front.color,
        snapshot: cloneState(state),
        text: `FUSION x${newFusionCount}! ${UNIT_TYPES[front.color].name} merged in Col ${c + 1}!`
      });
      return true;
    }
  }
  return false;
}

/**
 * Recalculates damage for all Attack Formations:
 * (Base DMG * fusionCount) + (+3 DMG per additional same-color formation).
 */
function recalcDamage(state) {
  const colorCounts = { R: 0, B: 0, G: 0 };
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack" && u.isHead) colorCounts[u.color]++;
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = state.player[r][c];
      if (u && u.state === "attack") {
        const extra = Math.max(0, colorCounts[u.color] - 1);
        const mult = u.fusionCount || 1;
        u.dmg = UNIT_TYPES[u.color].baseDmg * mult + extra * 3;
      }
    }
  }
}

export function resolveBoard(state, actionType) {
  const steps = [];
  let formationsCreated = 0;
  let nextFormationId = state.nextFormationId || 1;

  compactPlayerGrid(state.player);
  steps.push({ type: "compact", snapshot: cloneState(state), text: "Units slide forward." });

  let changed = true;
  while (changed) {
    changed = false;

    // 1. HORIZONTAL WALLS FIRST
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        const start = state.player[r][c];
        if (!start || start.state !== "idle") {
          c++;
          continue;
        }
        let end = c + 1;
        while (
          end < COLS &&
          state.player[r][end] &&
          state.player[r][end].state === "idle" &&
          state.player[r][end].color === start.color
        ) {
          end++;
        }
        const len = end - c;
        if (len >= 3) {
          for (let k = c; k < end; k++) {
            state.player[r][k].state = "wall";
            state.player[r][k].hp = UNIT_TYPES[start.color].wallHp;
          }
          formationsCreated++;
          changed = true;
          compactPlayerGrid(state.player);
          steps.push({
            type: "wall",
            color: start.color,
            snapshot: cloneState(state),
            text: `Wall formed (${len} ${UNIT_TYPES[start.color].name}s)!`
          });
          break;
        }
        c = end;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 2. VERTICAL ATTACK FORMATIONS
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 3; r++) {
        const a = state.player[r][c];
        const b = state.player[r + 1][c];
        const d = state.player[r + 2][c];
        if (
          a && b && d &&
          a.state === "idle" && b.state === "idle" && d.state === "idle" &&
          a.color === b.color && b.color === d.color
        ) {
          const fid = nextFormationId++;
          [a, b, d].forEach((u, idx) => {
            u.state = "attack";
            u.formationId = fid;
            u.isHead = idx === 0;
            u.fusionCount = 1;
            u.dmg = UNIT_TYPES[a.color].baseDmg;
          });
          formationsCreated++;
          changed = true;
          compactPlayerGrid(state.player);
          recalcDamage(state);
          steps.push({
            type: "attack",
            color: a.color,
            col: c,
            snapshot: cloneState(state),
            text: `Attack Formation locked in Col ${c + 1}!`
          });
          break;
        }
      }
      if (changed) break;
    }
    if (changed) continue;

    // 3. FUSION (Merge same-color Attack Formations stacked in the same column)
    if (checkFusion(state, steps)) {
      changed = true;
      continue;
    }
  }

  state.nextFormationId = nextFormationId;
  recalcDamage(state);

  // Move refunds & Chain bonuses
  if (actionType === "dismiss" && formationsCreated >= 1) {
    state.moves += 1;
    steps.push({
      type: "bonus",
      snapshot: cloneState(state),
      text: "Free Delete! Move refunded (+1 Move)."
    });
  }
  if (formationsCreated >= 2) {
    state.moves += 1;
    steps.push({
      type: "chain",
      snapshot: cloneState(state),
      text: `Chain x${formationsCreated}! Bonus move (+1 Move).`
    });
  }

  return steps;
}

export function getBackMostIdleRow(grid, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (grid[r][col] && grid[r][col].state === "idle") return r;
  }
  return -1;
}

export function countEnemies(enemyGrid) {
  let count = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (enemyGrid[r][c]) count++;
    }
  }
  return count;
}

export function resolveVolley(state) {
  const steps = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const u = state.player[r][c];
      if (!u || u.state !== "attack" || !u.isHead) continue;

      let remainingDmg = u.dmg;
      for (let er = ROWS - 1; er >= 0 && remainingDmg > 0; er--) {
        const enemy = state.enemy[er][c];
        if (!enemy) continue;
        const dealt = Math.min(enemy.hp, remainingDmg);
        enemy.hp -= dealt;
        remainingDmg -= dealt;
        if (enemy.hp <= 0) state.enemy[er][c] = null;
      }

      const fid = u.formationId;
      for (let pr = 0; pr < ROWS; pr++) {
        if (state.player[pr][c]?.formationId === fid) state.player[pr][c] = null;
      }
      steps.push({
        type: "volley",
        col: c,
        dmg: u.dmg,
        snapshot: cloneState(state),
        text: `Col ${c + 1} strikes for ${u.dmg} DMG!`
      });
    }
  }
  return steps;
}
