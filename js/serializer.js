import { COLS, ROWS, createEmptyGrid, placePlayerUnit, placeEnemyUnit, normalizeState } from "./engine.js";
import { UNIT_TYPES } from "./units.js";

export function encodePuzzle(puzzle) {
  const isBattle = puzzle.mode === "battle";
  const payload = {
    t: puzzle.title || "Custom Puzzle",
    m: puzzle.movesPerTurn || puzzle.moves || (isBattle ? 3 : 2),
    p: [],
    e: []
  };

  if (isBattle) {
    payload.mode = "battle";
    payload.php = puzzle.basePlayerMaxHp ?? puzzle.playerMaxHp ?? puzzle.playerHp ?? 50;
    payload.ehp = puzzle.baseEnemyMaxHp ?? puzzle.enemyMaxHp ?? puzzle.enemyHp ?? 50;
    if (puzzle.rngSeed != null) payload.seed = puzzle.rngSeed >>> 0;
    if (puzzle.reserves) {
      payload.res = [
        Math.max(0, Number(puzzle.reserves.elites ?? 4)),
        Math.max(0, Number(puzzle.reserves.champions ?? 2))
      ];
    }
    if (puzzle.artifact && puzzle.artifact !== "none") {
      payload.art = puzzle.artifact;
    }
    if (puzzle.heroSpellId && puzzle.heroSpellId !== "smite") {
      payload.sp = puzzle.heroSpellId;
    }
    if (puzzle.aiEnabled) {
      payload.ai = puzzle.aiDifficulty === "casual" ? 1 : puzzle.aiDifficulty === "diabolical" ? 3 : 2;
      if (puzzle.enemyReserves) {
        payload.eres = [
          Math.max(0, Number(puzzle.enemyReserves.elites ?? 4)),
          Math.max(0, Number(puzzle.enemyReserves.champions ?? 2))
        ];
      }
      if (puzzle.enemyArtifact && puzzle.enemyArtifact !== "none") {
        payload.eart = puzzle.enemyArtifact;
      }
      if (puzzle.enemySpellId && puzzle.enemySpellId !== "smite") {
        payload.esp = puzzle.enemySpellId;
      }
    }
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pu = puzzle.player[r][c];
      if (pu && pu.isAnchor) payload.p.push([r, c, pu.typeId || pu.color]);

      const eu = puzzle.enemy[r][c];
      if (eu && eu.isAnchor !== false) {
        const typeId = eu.typeId || "E";
        if (eu.state && UNIT_TYPES[typeId] && typeId !== "E" && typeId !== "EE" && typeId !== "EC") {
          payload.e.push([r, c, eu.hp ?? 4, 0, null, 0, typeId]);
        } else if (eu.isWall) {
          payload.e.push([r, c, eu.hp, 0, null, 1]);
        } else if (typeId !== "E") {
          payload.e.push([r, c, eu.hp, eu.atk ?? 6, eu.maxTimer ?? eu.timer ?? null, 0, typeId]);
        } else if (eu.timer != null || (eu.atk != null && eu.atk !== 6)) {
          payload.e.push([r, c, eu.hp, eu.atk ?? 6, eu.maxTimer ?? eu.timer ?? null]);
        } else {
          payload.e.push([r, c, eu.hp]);
        }
      }
    }
  }

  const json = JSON.stringify(payload);
  return btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodePuzzle(hashStr) {
  const clean = hashStr.replace(/^.*#p=/, "").trim();
  const b64 = clean.replace(/-/g, "+").replace(/_/g, "/");
  const json = decodeURIComponent(escape(atob(b64)));
  const data = JSON.parse(json);

  const player = createEmptyGrid();
  const enemy = createEmptyGrid();

  (data.p || []).forEach(([r, c, typeId]) => {
    placePlayerUnit(player, r, c, typeId);
  });

  (data.e || []).forEach((entry) => {
    const [r, c, hp, atk, timer, isWall, typeId] = entry;
    if (typeId && UNIT_TYPES[typeId] && typeId !== "E" && typeId !== "EE" && typeId !== "EC") {
      placePlayerUnit(enemy, r, c, typeId);
      return;
    }
    placeEnemyUnit(enemy, r, c, typeId || "E", {
      hp,
      isWall: Boolean(isWall),
      atk: atk != null ? atk : undefined,
      timer: timer != null ? timer : undefined
    });
  });

  const isBattle = data.mode === "battle";
  const moves = data.m || (isBattle ? 3 : 2);
  const aiEnabled = Boolean(data.ai);
  const aiDifficulty = data.ai === 1 ? "casual" : data.ai === 3 ? "diabolical" : "tactician";
  return normalizeState({
    title: data.t || "Shared Puzzle",
    mode: isBattle ? "battle" : "puzzle",
    turn: 1,
    moves,
    movesPerTurn: moves,
    playerHp: data.php ?? 50,
    playerMaxHp: data.php ?? 50,
    enemyHp: data.ehp ?? 50,
    enemyMaxHp: data.ehp ?? 50,
    rngSeed: data.seed,
    reserves: Array.isArray(data.res) ? { elites: data.res[0], champions: data.res[1] } : undefined,
    enemyReserves: Array.isArray(data.eres) ? { elites: data.eres[0], champions: data.eres[1] } : undefined,
    aiEnabled,
    aiDifficulty,
    artifact: data.art || "none",
    heroSpellId: data.sp || "smite",
    enemyArtifact: data.eart || "none",
    enemySpellId: data.esp || "smite",
    player,
    enemy
  });
}
