import { UNIT_TYPES } from "./units.js";

export const COLS = 8;
export const ROWS = 6;

let uidCounter = 1;
export function nextUid() {
  return `u${uidCounter++}`;
}

export function createEmptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

/**
 * Places a player unit (1x1, 1x2, or 2x2) with its top-left anchor at (r, c).
 * Returns true if placed, false if out of bounds or blocked.
 */
export function placePlayerUnit(grid, r, c, typeId, extra = {}) {
  const def = UNIT_TYPES[typeId];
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
      grid[r + dr][c + dc] = {
        uid,
        typeId: def.id,
        color: def.color,
        tier: def.tier,
        w: def.w,
        h: def.h,
        dr,
        dc,
        isAnchor: dr === 0 && dc === 0,
        state: extra.state || "idle",
        ...extra
      };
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
  const units = getAllUnits(grid).sort((a, b) => {
    const pDiff = priority[a.cell.state] - priority[b.cell.state];
    if (pDiff !== 0) return pDiff;
    if (a.r !== b.r) return a.r - b.r;
    return a.c - b.c;
  });

  // Clear grid and drop each unit from row 0 down to its highest free slot
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) grid[r][c] = null;
  }

  for (const { c, cell } of units) {
    let targetR = 0;
    while (targetR + cell.h <= ROWS) {
      let fits = true;
      for (let dr = 0; dr < cell.h; dr++) {
        for (let dc = 0; dc < cell.w; dc++) {
          if (grid[targetR + dr][c + dc]) fits = false;
        }
      }
      if (fits) break;
      targetR++;
    }
    if (targetR + cell.h <= ROWS) {
      placePlayerUnit(grid, targetR, c, cell.typeId, {
        uid: cell.uid,
        state: cell.state,
        hp: cell.hp,
        formationId: cell.formationId,
        isHead: cell.isHead,
        fusionCount: cell.fusionCount,
        dmg: cell.dmg
      });
    }
  }
}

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
        const base = UNIT_TYPES[u.typeId].baseDmg;
        u.dmg = base * mult + extra * 3;
      }
    }
  }
}

function checkFusion(state, steps) {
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

      const frontHead = state.player[front.headRow][c];
      const rearHead = state.player[rear.headRow][c];
      const newFusionCount = (frontHead.fusionCount || 1) + (rearHead.fusionCount || 1);

      for (let r = 0; r < ROWS; r++) {
        for (let cc = 0; cc < COLS; cc++) {
          const u = state.player[r][cc];
          if (!u) continue;
          if (u.formationId === front.formationId) {
            u.fusionCount = newFusionCount;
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
        color: front.color,
        snapshot: cloneState(state),
        text: `FUSION x${newFusionCount}! ${UNIT_TYPES[front.typeId].name} merged in Col ${c + 1}!`
      });
      return true;
    }
  }
  return false;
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

    // 1. HORIZONTAL WALLS FIRST (3+ identical Core 1x1 idle units)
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
        const len = end - c;
        if (len >= 3) {
          for (let k = c; k < end; k++) {
            state.player[r][k].state = "wall";
            state.player[r][k].hp = UNIT_TYPES[start.typeId].wallHp;
          }
          formationsCreated++;
          changed = true;
          compactPlayerGrid(state.player);
          steps.push({
            type: "wall",
            color: start.color,
            snapshot: cloneState(state),
            text: `Wall formed (${len} ${UNIT_TYPES[start.typeId].name}s)!`
          });
          break;
        }
        c = end;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 2. CHAMPION 2x2 ACTIVATION (4 matching Core units behind it)
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c <= COLS - 2; c++) {
        const ch = state.player[r][c];
        if (!ch || !ch.isAnchor || ch.state !== "idle" || ch.tier !== "champion") continue;
        const req = [
          state.player[r + 2][c], state.player[r + 3][c],
          state.player[r + 2][c + 1], state.player[r + 3][c + 1]
        ];
        if (req.every((u) => u && u.state === "idle" && u.tier === "core" && u.color === ch.color)) {
          const fid = nextFormationId++;
          // Consume the 4 core units
          state.player[r + 2][c] = null;
          state.player[r + 3][c] = null;
          state.player[r + 2][c + 1] = null;
          state.player[r + 3][c + 1] = null;

          for (let dr = 0; dr < 2; dr++) {
            for (let dc = 0; dc < 2; dc++) {
              const tile = state.player[r + dr][c + dc];
              tile.state = "attack";
              tile.formationId = fid;
              tile.isHead = dr === 0 && dc === 0;
              tile.fusionCount = 1;
              tile.dmg = UNIT_TYPES[ch.typeId].baseDmg;
            }
          }
          formationsCreated++;
          changed = true;
          compactPlayerGrid(state.player);
          recalcDamage(state);
          steps.push({
            type: "attack",
            color: ch.color,
            col: c,
            snapshot: cloneState(state),
            text: `CHAMPION ${UNIT_TYPES[ch.typeId].name} charged in Cols ${c + 1}-${c + 2}!`
          });
          break;
        }
      }
      if (changed) break;
    }
    if (changed) continue;

    // 3. ELITE 1x2 ACTIVATION (2 matching Core units behind it)
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 4; r++) {
        const el = state.player[r][c];
        if (!el || !el.isAnchor || el.state !== "idle" || el.tier !== "elite") continue;
        const b1 = state.player[r + 2][c];
        const b2 = state.player[r + 3][c];
        if (
          b1 && b2 &&
          b1.state === "idle" && b2.state === "idle" &&
          b1.tier === "core" && b2.tier === "core" &&
          b1.color === el.color && b2.color === el.color
        ) {
          const fid = nextFormationId++;
          state.player[r + 2][c] = null;
          state.player[r + 3][c] = null;
          for (let dr = 0; dr < 2; dr++) {
            const tile = state.player[r + dr][c];
            tile.state = "attack";
            tile.formationId = fid;
            tile.isHead = dr === 0;
            tile.fusionCount = 1;
            tile.dmg = UNIT_TYPES[el.typeId].baseDmg;
          }
          formationsCreated++;
          changed = true;
          compactPlayerGrid(state.player);
          recalcDamage(state);
          steps.push({
            type: "attack",
            color: el.color,
            col: c,
            snapshot: cloneState(state),
            text: `ELITE ${UNIT_TYPES[el.typeId].name} charged in Col ${c + 1}!`
          });
          break;
        }
      }
      if (changed) break;
    }
    if (changed) continue;

    // 4. CORE 1x1 VERTICAL ATTACK FORMATIONS (3 identical Core units)
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 3; r++) {
        const a = state.player[r][c];
        const b = state.player[r + 1][c];
        const d = state.player[r + 2][c];
        if (
          a && b && d &&
          a.state === "idle" && b.state === "idle" && d.state === "idle" &&
          a.tier === "core" && b.tier === "core" && d.tier === "core" &&
          a.color === b.color && b.color === d.color
        ) {
          const fid = nextFormationId++;
          [a, b, d].forEach((u, idx) => {
            u.state = "attack";
            u.formationId = fid;
            u.isHead = idx === 0;
            u.fusionCount = 1;
            u.dmg = UNIT_TYPES[a.typeId].baseDmg;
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

    // 5. FUSION
    if (checkFusion(state, steps)) {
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

/**
 * Returns the back-most idle unit's uid in column `col` (or null).
 */
export function getBackMostIdleUid(grid, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    const u = grid[r][col];
    if (u && u.state === "idle") return u.uid;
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
 * Finds the highest empty row where a unit of size (w, h) can drop at column `col`.
 */
export function findDropRow(grid, col, w, h) {
  const startCol = Math.min(col, COLS - w);
  let r = 0;
  while (r + h <= ROWS) {
    let fits = true;
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        if (grid[r + dr][startCol + dc]) fits = false;
      }
    }
    if (fits) return { r, c: startCol };
    r++;
  }
  return null;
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
      if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor) continue;

      const lanes = u.w === 2 ? [c, c + 1] : [c];
      const dmgPerLane = Math.floor(u.dmg / lanes.length);

      for (const lane of lanes) {
        let remainingDmg = dmgPerLane;
        for (let er = ROWS - 1; er >= 0 && remainingDmg > 0; er--) {
          const enemy = state.enemy[er][lane];
          if (!enemy) continue;
          const dealt = Math.min(enemy.hp, remainingDmg);
          enemy.hp -= dealt;
          remainingDmg -= dealt;
          if (enemy.hp <= 0) state.enemy[er][lane] = null;
        }
      }

      const fid = u.formationId;
      for (let pr = 0; pr < ROWS; pr++) {
        for (let pc = 0; pc < COLS; pc++) {
          if (state.player[pr][pc]?.formationId === fid) state.player[pr][pc] = null;
        }
      }

      steps.push({
        type: "volley",
        col: c,
        dmg: u.dmg,
        snapshot: cloneState(state),
        text: u.w === 2
          ? `Cols ${c + 1}-${c + 2} Champion strikes for ${dmgPerLane} DMG per lane!`
          : `Col ${c + 1} strikes for ${u.dmg} DMG!`
      });
    }
  }
  return steps;
}
