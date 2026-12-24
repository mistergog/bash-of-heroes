import { COLS, ROWS, createEmptyGrid, placePlayerUnit } from "./engine.js";

export function encodePuzzle(puzzle) {
  const payload = {
    t: puzzle.title || "Custom Puzzle",
    m: puzzle.moves || 2,
    p: [],
    e: []
  };
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pu = puzzle.player[r][c];
      if (pu && pu.isAnchor) payload.p.push([r, c, pu.typeId || pu.color]);
      const eu = puzzle.enemy[r][c];
      if (eu) payload.e.push([r, c, eu.hp]);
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
  (data.e || []).forEach(([r, c, hp]) => {
    enemy[r][c] = { color: "E", hp };
  });

  return { title: data.t || "Shared Puzzle", moves: data.m || 2, player, enemy };
}
