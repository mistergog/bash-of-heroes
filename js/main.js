import { UNIT_TYPES, WALL_SVG } from "./units.js";
import {
  COLS, ROWS, createEmptyGrid, cloneState, normalizeState, placePlayerUnit, placeEnemyUnit, removeUnitByUid,
  resolveBoard, getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  countEnemies, resolveVolley, endTurn, callReinforcements, canCallReinforcements
} from "./engine.js";
import { encodePuzzle, decodePuzzle } from "./serializer.js";

const REPO_ISSUES_URL = "https://github.com/mistergog/bash-of-heroes/issues/new";
const LONG_PRESS_MS = 450;
const STYLE_STORAGE_KEY = "boh_art_style";
const THEME_STORAGE_KEY = "boheroes_theme";
const ART_FILES = {
  R: "core_r.webp",
  B: "core_b.webp",
  G: "core_g.webp",
  RE: "elite_re.webp",
  BE: "elite_be.webp",
  GE: "elite_ge.webp",
  RC: "champ_rc.webp",
  BC: "champ_bc.webp",
  GC: "champ_gc.webp",
  E: "enemy_e.webp",
  WALL: "wall_w.webp"
};

function getArtSrc(style, unit, isEnemy = false) {
  if (style === "classic") return null;
  const key = (unit.state === "wall" || (isEnemy && unit.isWall)) ? "WALL" : (unit.typeId || unit.color);
  const file = ART_FILES[key];
  return file ? `assets/art/${style}/${file}` : null;
}

const STARTER_PUZZLES = [
  buildPuzzle("1. First Strike", 1, [[0,3,"R"],[1,3,"R"],[0,4,"R"]], [[5,3,9]]),
  buildPuzzle("2. Free Delete Cascade", 1, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"],[4,3,"R"],[2,2,"R"],[2,4,"R"]], [[5,3,9]]),
  buildPuzzle("3. Link Power", 2, [[0,2,"B"],[1,2,"B"],[0,5,"B"],[1,5,"B"],[0,3,"B"],[0,4,"B"]], [[5,2,12],[5,5,12]]),
  buildPuzzle("4. Double Fusion", 2, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"],[4,3,"R"],[0,4,"R"],[1,4,"R"]], [[5,3,18]]),
  buildPuzzle("5. Elite Charge", 1, [[0,3,"RE"],[2,3,"R"],[0,4,"R"]], [[5,3,18]]),
  buildPuzzle("6. Champion's Wrath", 2, [[0,3,"RC"],[2,3,"R"],[3,3,"R"],[2,4,"R"],[0,2,"R"],[0,5,"R"]], [[5,3,18],[5,4,18]]),
  buildPuzzle(
    "7. Multi-Turn Skirmish (Battle Mode)",
    3,
    [
      [0,0,"R"], [1,0,"R"], [2,0,"B"],
      [0,1,"RE"], [2,1,"R"],
      [0,2,"G"], [1,2,"G"], [2,2,"R"],
      [0,3,"B"], [1,3,"R"], [2,3,"G"],
      [0,4,"BE"], [2,4,"B"],
      [0,5,"B"], [1,5,"G"], [2,5,"R"],
      [0,6,"GE"], [2,6,"G"],
      [0,7,"G"], [1,7,"B"], [2,7,"R"]
    ],
    [
      [5,1,{ hp: 18, isWall: true }],
      [4,1,{ hp: 14, atk: 7, timer: 2 }],
      [5,2,{ hp: 12, atk: 6, timer: 2 }],
      [5,4,{ hp: 16, isWall: true }],
      [4,4,{ hp: 18, atk: 8, timer: 2 }],
      [5,5,{ hp: 16, isWall: true }],
      [4,5,{ hp: 16, atk: 7, timer: 3 }],
      [5,6,{ hp: 14, atk: 6, timer: 2 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 50, enemyHp: 50 }
  ),
  buildPuzzle(
    "8. Over the Ramparts",
    1,
    [[0,3,"B"],[1,3,"R"],[2,3,"B"],[3,3,"B"]],
    [[5,3,{ hp: 25, isWall: true }],[4,3,9]]
  ),
  buildPuzzle(
    "9. Breach the Gate",
    1,
    [[0,3,"RE"],[2,3,"R"],[0,4,"R"]],
    [[5,3,{ hp: 30, isWall: true }],[4,3,2]]
  ),
  buildPuzzle(
    "10. Emerald Cascade",
    1,
    [
      [0,1,"G"],[1,1,"G"],[2,1,"B"],[3,1,"G"],
      [0,3,"G"],[1,3,"G"],[2,3,"R"],[3,3,"G"],
      [0,5,"G"],[1,5,"G"],
      [0,6,"G"]
    ],
    [[5,1,20],[5,3,20],[5,5,20]]
  ),
  buildPuzzle(
    "11. Hold the Line (Battle Mode)",
    3,
    [
      [0,0,"B"],[1,0,"B"],
      [0,1,"R"],[1,1,"R"],
      [0,2,"R"],[1,2,"B"],
      [0,3,"B"],
      [0,4,"BE"],[2,4,"B"],
      [0,5,"GE"],[2,5,"G"],
      [0,6,"G"],[1,6,"R"],
      [0,7,"R"],[1,7,"R"]
    ],
    [
      [5,2,{ hp: 15, atk: 12, timer: 2 }],
      [5,5,{ hp: 15, atk: 12, timer: 2 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 20, enemyHp: 35 }
  )
];

function buildPuzzle(title, moves, pList, eList, opts = {}) {
  const player = createEmptyGrid();
  const enemy = createEmptyGrid();
  pList.forEach(([r, c, typeId]) => placePlayerUnit(player, r, c, typeId));
  eList.forEach(([r, c, spec]) => {
    if (typeof spec === "number") {
      placeEnemyUnit(enemy, r, c, "E", { hp: spec });
    } else {
      placeEnemyUnit(enemy, r, c, spec.typeId || "E", spec);
    }
  });
  return normalizeState({
    title,
    mode: opts.mode || "puzzle",
    moves,
    movesPerTurn: opts.movesPerTurn || moves,
    playerHp: opts.playerHp ?? 50,
    enemyHp: opts.enemyHp ?? 50,
    reserves: opts.reserves,
    player,
    enemy
  });
}

let mode = "play";
let isTestingDraft = false;
let dismissMode = false;
let animSpeed = "normal";
let artStyle = "classic";
let uiTheme = "light";
let isAnimating = false;
let selectedUid = null;
let activeBrush = "R";

let currentPuzzle = cloneState(STARTER_PUZZLES[0]);
let state = cloneState(currentPuzzle);
let history = [];

const $ = (id) => document.getElementById(id);

function speedFactor() {
  return animSpeed === "fast" ? 0.4 : 1;
}

function delay(ms) {
  return new Promise((res) => setTimeout(res, Math.round(ms * speedFactor())));
}

function logEvent(text) {
  const li = document.createElement("li");
  li.textContent = text;
  $("combat-log").prepend(li);
}

function setToast(text) {
  $("status-toast").textContent = text;
}

function getCellEl(gridEl, r, c) {
  return gridEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
}

function capturePlayerRects() {
  const map = new Map();
  $("player-grid").querySelectorAll(".unit[data-tile-key]").forEach((el) => {
    map.set(el.dataset.tileKey, el.getBoundingClientRect());
  });
  return map;
}

function animateFlipSlides(beforeRects) {
  const slideMs = Math.round(260 * speedFactor());
  const moved = [];

  $("player-grid").querySelectorAll(".unit[data-tile-key]").forEach((el) => {
    const oldRect = beforeRects.get(el.dataset.tileKey);
    if (!oldRect) return;
    const newRect = el.getBoundingClientRect();
    const dx = oldRect.left - newRect.left;
    const dy = oldRect.top - newRect.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      el.style.transition = "none";
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      moved.push(el);
    }
  });

  if (!moved.length) return;
  $("player-grid").getBoundingClientRect();

  requestAnimationFrame(() => {
    moved.forEach((el) => {
      el.style.transition = `transform ${slideMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = "";
    });
  });
}

function spawnCallout(gridEl, r, c, text, variant = "gold") {
  const cell = getCellEl(gridEl, r, c);
  if (!cell) return;
  const tag = document.createElement("span");
  tag.className = `board-callout callout-${variant}`;
  tag.textContent = text;
  cell.appendChild(tag);
  setTimeout(() => tag.remove(), Math.round(950 * speedFactor()));
}

function render(snapshot = state) {
  const isBattle = snapshot.mode === "battle";
  renderGrid($("enemy-grid"), snapshot.enemy, true, snapshot.mode);
  renderGrid($("player-grid"), snapshot.player, false, snapshot.mode);
  $("moves-display").textContent = snapshot.moves;
  $("enemies-display").textContent = countEnemies(snapshot.enemy);

  $("turn-stat")?.classList.toggle("hidden", !isBattle);
  $("stats-card")?.classList.toggle("battle-stats", isBattle);
  if ($("turn-display")) $("turn-display").textContent = snapshot.turn || 1;

  $("enemy-hp-wrap")?.classList.toggle("hidden", !isBattle);
  $("player-hp-wrap")?.classList.toggle("hidden", !isBattle);
  if (isBattle) {
    const pMax = Math.max(1, snapshot.playerMaxHp || 50);
    const eMax = Math.max(1, snapshot.enemyMaxHp || 50);
    const pHp = Math.max(0, snapshot.playerHp ?? pMax);
    const eHp = Math.max(0, snapshot.enemyHp ?? eMax);
    $("player-hp-text").textContent = `${pHp}/${pMax}`;
    $("player-hp-fill").style.width = `${Math.round((pHp / pMax) * 100)}%`;
    $("enemy-hp-text").textContent = `${eHp}/${eMax}`;
    $("enemy-hp-fill").style.width = `${Math.round((eHp / eMax) * 100)}%`;
  }

  const launchBtn = $("btn-launch");
  if (launchBtn) {
    launchBtn.textContent = isBattle ? "End Turn" : "Launch Attack!";
    launchBtn.disabled = Boolean(snapshot.outcome);
  }

  const reinforceBtn = $("btn-reinforce");
  if (reinforceBtn) {
    reinforceBtn.classList.toggle("hidden", !isBattle);
    reinforceBtn.disabled = !canCallReinforcements(snapshot);
  }

  const reservesEl = $("reserves-display");
  if (reservesEl) {
    reservesEl.classList.toggle("hidden", !isBattle);
    if (isBattle) {
      const res = snapshot.reserves || { elites: 4, champions: 2 };
      const eLabel = res.elites === 1 ? "1 Elite" : `${res.elites} Elites`;
      const cLabel = res.champions === 1 ? "1 Champ" : `${res.champions} Champs`;
      reservesEl.textContent = `Reserves: ∞ Core · ${eLabel} · ${cLabel}`;
    }
  }

  let formations = 0;
  let totalDmg = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = snapshot.player[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor) {
        formations++;
        totalDmg += u.dmg;
      }
    }
  }
  $("formations-summary").textContent = `${formations} Formation${formations === 1 ? "" : "s"} (${totalDmg} DMG)`;
}

function getUnitTooltip(u, isEnemy) {
  if (isEnemy) {
    if (u.isWall) return `Enemy Wall (${u.hp} HP) — Blocks direct shots; bypassed by Indirect.`;
    const def = UNIT_TYPES[u.typeId || "E"] || UNIT_TYPES.E;
    const sizeInfo = u.w > 1 || u.h > 1 ? ` ${u.w}×${u.h}` : "";
    const timerInfo = u.timer != null ? `, attacks in ${u.timer}T for ${u.atk ?? def.defaultAtk ?? 6} ATK` : "";
    return `${def.name}${sizeInfo} (${u.hp} HP${timerInfo})`;
  }
  const def = UNIT_TYPES[u.typeId || u.color];
  if (!def) return "";
  if (u.state === "wall") return `${def.name} Wall (${u.hp} HP)`;
  const traitStr = def.traitLabel ? ` — ${def.traitLabel}: ${def.traitDesc}` : "";
  return `${def.name} (${def.baseDmg} DMG, ${def.charge}T charge)${traitStr}`;
}

function renderGrid(container, grid, isEnemy, levelMode = "puzzle") {
  container.innerHTML = "";
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = `cell ${(r + c) % 2 === 1 ? "alt" : ""}`;
      cell.dataset.r = r;
      cell.dataset.c = c;

      const u = grid[r][c];
      if (u) cell.title = getUnitTooltip(u, isEnemy);

      if (u && u.isAnchor !== false) {
        const div = document.createElement("div");
        div.className = `unit color-${u.color}`;
        if (!isEnemy && u.uid) {
          div.dataset.tileKey = `${u.uid}_0_0`;
        }
        if (u.w === 1 && u.h === 2) div.classList.add("size-1x2");
        if (u.w === 2 && u.h === 2) div.classList.add("size-2x2");
        if (u.tier === "elite" || u.tier === "enemy_elite") div.classList.add("tier-elite");
        if (u.tier === "champion" || u.tier === "enemy_champion") div.classList.add("tier-champion");

        if (u.state === "wall" || (isEnemy && u.isWall)) div.classList.add("is-wall");
        if (isEnemy && u.isWall) div.classList.add("enemy-wall");
        if (u.state === "attack") div.classList.add("is-attack");
        if (u.state === "attack" && (u.fusionCount || 1) > 1) div.classList.add("is-fused");
        if (!isEnemy && selectedUid && u.uid === selectedUid) div.classList.add("selected");

        const fallbackSvg = (u.state === "wall" || (isEnemy && u.isWall))
          ? WALL_SVG
          : (UNIT_TYPES[u.typeId || u.color] || UNIT_TYPES.E).svg;
        const artSrc = getArtSrc(artStyle, u, isEnemy);

        if (artSrc) {
          div.classList.add("has-art");
          const img = document.createElement("img");
          img.className = "unit-art";
          img.src = artSrc;
          img.alt = (u.state === "wall" || (isEnemy && u.isWall))
            ? "Wall"
            : (UNIT_TYPES[u.typeId || u.color]?.name || "Unit");
          img.draggable = false;
          img.addEventListener("error", () => {
            div.classList.remove("has-art");
            img.remove();
            div.insertAdjacentHTML("afterbegin", fallbackSvg);
          });
          div.appendChild(img);
        } else {
          div.innerHTML = fallbackSvg;
        }

        if (u.tier === "elite" || u.tier === "champion" || u.tier === "enemy_elite" || u.tier === "enemy_champion") {
          const pip = document.createElement("span");
          pip.className = isEnemy ? "tier-pip tier-pip-top" : "tier-pip";
          pip.textContent = (u.tier === "champion" || u.tier === "enemy_champion") ? "★★" : "★";
          div.appendChild(pip);
        }

        if (isEnemy) {
          const b = document.createElement("span");
          b.className = "badge";
          b.textContent = u.hp;
          div.appendChild(b);

          if (!u.isWall && u.timer != null) {
            const tb = document.createElement("span");
            tb.className = "badge badge-top badge-timer";
            tb.textContent = `⏳${u.timer}`;
            div.appendChild(tb);

            const ab = document.createElement("span");
            ab.className = "badge badge-atk";
            ab.textContent = `${u.atk ?? 6}⚔`;
            div.appendChild(ab);
          }
        } else if (u.state === "wall" || (u.state === "idle" && u.hp != null)) {
          const b = document.createElement("span");
          b.className = "badge";
          b.textContent = u.hp;
          div.appendChild(b);
        } else if (u.state === "attack" && u.isHead) {
          const b = document.createElement("span");
          b.className = "badge badge-top";
          b.textContent = `${u.dmg}⚔`;
          div.appendChild(b);

          if ((u.fusionCount || 1) > 1) {
            const fb = document.createElement("span");
            fb.className = "badge badge-fuse";
            fb.textContent = `${u.fusionCount}×`;
            div.appendChild(fb);
          }

          if (levelMode === "battle" && (u.turnsLeft ?? 0) > 0) {
            const tb = document.createElement("span");
            tb.className = "badge badge-timer";
            tb.textContent = `⏳${u.turnsLeft}`;
            div.appendChild(tb);
          }
        }
        cell.appendChild(div);
      }

      let pressTimer = null;
      let longPressFired = false;

      cell.addEventListener("pointerdown", (e) => {
        if (e.button === 2) return;
        longPressFired = false;
        pressTimer = setTimeout(() => {
          longPressFired = true;
          if (navigator.vibrate) navigator.vibrate(25);
          onCellRightClick(r, c, isEnemy);
        }, LONG_PRESS_MS);
      });

      const cancelPress = () => {
        if (pressTimer) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
      };

      cell.addEventListener("pointerup", cancelPress);
      cell.addEventListener("pointerleave", cancelPress);
      cell.addEventListener("pointercancel", cancelPress);

      cell.addEventListener("click", () => {
        if (longPressFired) {
          longPressFired = false;
          return;
        }
        onCellClick(r, c, isEnemy);
      });

      cell.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        cancelPress();
        onCellRightClick(r, c, isEnemy);
      });

      container.appendChild(cell);
    }
  }
}

function pulseNewlyLocked(prevPlayer, nextPlayer) {
  const prevByUid = new Map();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = prevPlayer[r][c];
      if (u && u.uid) prevByUid.set(u.uid, u);
    }
  }

  let firstWallCell = null;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = nextPlayer[r][c];
      if (!u || !u.uid) continue;
      const old = prevByUid.get(u.uid);
      const becameWall = u.state === "wall" && old?.state !== "wall";
      const becameAttack = u.state === "attack" && old?.state !== "attack";
      const fusedUp = (u.fusionCount || 1) > (old?.fusionCount || 1);

      if (becameWall || becameAttack || fusedUp) {
        const unitEl = getCellEl($("player-grid"), r, c)?.querySelector(".unit");
        if (unitEl) unitEl.classList.add("anim-lock");
        if (becameWall && !firstWallCell) firstWallCell = { r, c };
      }
    }
  }
  return firstWallCell;
}

async function playSteps(steps, preSnapshot) {
  isAnimating = true;
  let prev = preSnapshot;

  for (const step of steps) {
    if (step.type === "volley") {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (prev.player[r][c]?.state === "attack" && !step.snapshot.player[r][c]) {
            getCellEl($("player-grid"), r, c)?.querySelector(".unit")?.classList.add("anim-lunge");
          }
        }
      }
      if (step.healed > 0) spawnCallout($("player-grid"), 0, step.col, `+${step.healed} HP`, "green");
      if (step.fortifiedCount > 0) spawnCallout($("player-grid"), 0, step.col, "WALLS +5", "blue");
      await delay(180);

      for (let er = 0; er < ROWS; er++) {
        for (let ec = 0; ec < COLS; ec++) {
          const beforeEnemy = prev.enemy[er][ec];
          const afterEnemy = step.snapshot.enemy[er][ec];
          if (beforeEnemy && beforeEnemy.isAnchor !== false && (!afterEnemy || afterEnemy.hp < beforeEnemy.hp)) {
            const dealt = beforeEnemy.hp - (afterEnemy ? afterEnemy.hp : 0);
            const cell = getCellEl($("enemy-grid"), er, ec);
            cell?.querySelector(".unit")?.classList.add("anim-hit");
            spawnCallout($("enemy-grid"), er, ec, `-${dealt}`, "dmg");
          }
        }
      }
      if (step.heroDmg > 0 && step.snapshot.mode === "battle") {
        spawnCallout($("enemy-grid"), 0, step.col, `HERO -${step.heroDmg}`, "dmg");
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(260);

      render(step.snapshot);
      await delay(240);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "enemy_attack") {
      getCellEl($("enemy-grid"), step.r, step.c)?.querySelector(".unit")?.classList.add("anim-lunge-down");
      await delay(180);

      const atkLanes = step.lanes || [step.c];
      for (const laneCol of atkLanes) {
        for (let pr = 0; pr < ROWS; pr++) {
          const beforeP = prev.player[pr][laneCol];
          const afterP = step.snapshot.player[pr][laneCol];
          const tookHit = beforeP && (
            !afterP ||
            (beforeP.hp != null && afterP.hp < beforeP.hp) ||
            (beforeP.dmg != null && afterP.dmg < beforeP.dmg)
          );
          if (tookHit) {
            getCellEl($("player-grid"), pr, laneCol)?.querySelector(".unit")?.classList.add("anim-hit");
            spawnCallout($("player-grid"), pr, laneCol, "HIT!", "dmg");
          }
        }
      }
      if (step.heroDmg > 0) {
        spawnCallout($("player-grid"), ROWS - 1, step.c, `HERO -${step.heroDmg}`, "dmg");
      }

      setToast(step.text);
      logEvent(step.text);
      await delay(260);

      render(step.snapshot);
      await delay(240);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "reinforce") {
      render(step.snapshot);
      if (step.spawnedUids?.length) {
        step.spawnedUids.forEach((uid) => {
          const el = $("player-grid").querySelector(`.unit[data-tile-key="${uid}_0_0"]`);
          if (el) el.classList.add("anim-spawn");
        });
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(220);
      prev = step.snapshot;
      continue;
    }

    const beforeRects = capturePlayerRects();
    render(step.snapshot);
    animateFlipSlides(beforeRects);

    const wallCell = pulseNewlyLocked(prev.player, step.snapshot.player);
    if (step.type === "wall" && wallCell) {
      spawnCallout($("player-grid"), wallCell.r, wallCell.c, "WALL!", "blue");
    } else if (step.type === "attack" && step.col !== undefined) {
      spawnCallout($("player-grid"), 0, step.col, "ATTACK!", "gold");
    } else if (step.type === "fusion" && step.col !== undefined) {
      spawnCallout($("player-grid"), 0, step.col, "FUSION!", "gold");
    } else if (step.type === "bonus") {
      spawnCallout($("player-grid"), 0, 3, "FREE DELETE +1", "green");
    } else if (step.type === "chain") {
      spawnCallout($("player-grid"), 0, 3, "CHAIN +1 MOVE!", "green");
    }

    setToast(step.text);
    logEvent(step.text);
    const stepMs = (step.type === "compact" || step.type === "charge" || step.type === "enemy_tick") ? 280 : 460;
    await delay(stepMs);
    prev = step.snapshot;
  }

  render(state);
  isAnimating = false;
}

async function onCellClick(r, c, isEnemy) {
  if (isAnimating) return;

  if (mode === "edit") {
    if (activeBrush === "erase") {
      const targetGrid = isEnemy ? state.enemy : state.player;
      const target = targetGrid[r][c];
      if (target?.uid) removeUnitByUid(targetGrid, target.uid);
      else targetGrid[r][c] = null;
    } else if ((activeBrush === "enemy" || activeBrush === "EE" || activeBrush === "EC") && isEnemy) {
      const typeId = activeBrush === "enemy" ? "E" : activeBrush;
      const def = UNIT_TYPES[typeId] || UNIT_TYPES.E;
      const hp = Math.max(1, Math.min(999, Number($("edit-enemy-hp").value) || def.defaultHp || 9));
      const atk = Math.max(1, Math.min(99, Number($("edit-enemy-atk")?.value) || def.defaultAtk || 6));
      const timerVal = Math.max(0, Math.min(9, Number($("edit-enemy-timer")?.value) || 0));
      const existing = state.enemy[r][c];
      if (existing?.uid) removeUnitByUid(state.enemy, existing.uid);
      else state.enemy[r][c] = null;
      const placed = placeEnemyUnit(state.enemy, r, c, typeId, {
        hp,
        atk,
        timer: timerVal > 0 ? timerVal : undefined
      });
      if (!placed) setToast("Not enough room here for that enemy size.");
    } else if (activeBrush === "enemy_wall" && isEnemy) {
      const hp = Math.max(1, Math.min(999, Number($("edit-enemy-hp").value) || 14));
      const existing = state.enemy[r][c];
      if (existing?.uid) removeUnitByUid(state.enemy, existing.uid);
      placeEnemyUnit(state.enemy, r, c, "E", { hp, isWall: true });
    } else if (!isEnemy && UNIT_TYPES[activeBrush] && activeBrush !== "EE" && activeBrush !== "EC") {
      const existing = state.player[r][c];
      if (existing) removeUnitByUid(state.player, existing.uid);
      const placed = placePlayerUnit(state.player, r, c, activeBrush);
      if (!placed) setToast("Not enough room here for that unit size.");
    }
    render();
    return;
  }

  if (isEnemy || state.moves <= 0 || state.outcome) return;

  if (dismissMode) {
    await attemptDismiss(r, c);
    return;
  }

  if (selectedUid === null) {
    const uid = getBackMostIdleUid(state.player, c);
    if (uid) {
      selectedUid = uid;
      render();
    }
    return;
  }

  const info = findUnitAnchorByUid(state.player, selectedUid);
  if (!info) {
    selectedUid = null;
    render();
    return;
  }

  if (c >= info.c && c < info.c + info.unit.w) {
    selectedUid = null;
    render();
    return;
  }

  const trial = cloneState(state);
  removeUnitByUid(trial.player, selectedUid);
  const drop = findDropRow(trial.player, c, info.unit.w, info.unit.h);
  if (!drop) {
    setToast("Not enough room in that column!");
    selectedUid = null;
    render();
    return;
  }

  const preSnapshot = cloneState(state);
  history.push(preSnapshot);
  removeUnitByUid(state.player, selectedUid);
  placePlayerUnit(state.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid });
  state.moves -= 1;
  selectedUid = null;

  const steps = resolveBoard(state, "move");
  await playSteps(steps, preSnapshot);
}

async function onCellRightClick(r, c, isEnemy) {
  if (isAnimating) return;
  if (mode === "edit") {
    const targetGrid = isEnemy ? state.enemy : state.player;
    const target = targetGrid[r][c];
    if (target?.uid) removeUnitByUid(targetGrid, target.uid);
    else targetGrid[r][c] = null;
    render();
    return;
  }
  if (!isEnemy && state.moves > 0 && !state.outcome) await attemptDismiss(r, c);
}

async function attemptDismiss(r, c) {
  const u = state.player[r][c];
  if (!u || u.state !== "idle") return;
  const preSnapshot = cloneState(state);
  history.push(preSnapshot);
  removeUnitByUid(state.player, u.uid);
  state.moves -= 1;
  selectedUid = null;
  const steps = resolveBoard(state, "dismiss");
  await playSteps(steps, preSnapshot);
}

function buildEditorDraft() {
  const editMode = $("edit-mode")?.value === "battle" ? "battle" : "puzzle";
  const moves = Math.max(1, Number($("edit-moves").value) || (editMode === "battle" ? 3 : 2));
  const playerHp = Math.max(5, Number($("edit-player-hp")?.value) || 50);
  const enemyHp = Math.max(5, Number($("edit-enemy-hp-hero")?.value) || 50);
  const elites = Math.max(0, Number($("edit-res-elites")?.value ?? 4));
  const champions = Math.max(0, Number($("edit-res-champs")?.value ?? 2));
  return normalizeState({
    ...cloneState(state),
    title: $("edit-title").value || (editMode === "battle" ? "Custom Battle" : "Custom Draft"),
    mode: editMode,
    turn: 1,
    moves,
    movesPerTurn: moves,
    playerHp,
    playerMaxHp: playerHp,
    enemyHp,
    enemyMaxHp: enemyHp,
    reserves: { elites, champions },
    outcome: null
  });
}

function syncEditorModeUI() {
  const isBattle = $("edit-mode")?.value === "battle";
  $("edit-battle-fields")?.classList.toggle("hidden", !isBattle);
  if ($("edit-moves-label")) {
    $("edit-moves-label").textContent = isBattle ? "Moves / Turn" : "Moves Allowed";
  }
  if (mode === "edit") {
    state.mode = isBattle ? "battle" : "puzzle";
    state.playerHp = Math.max(5, Number($("edit-player-hp")?.value) || 50);
    state.playerMaxHp = state.playerHp;
    state.enemyHp = Math.max(5, Number($("edit-enemy-hp-hero")?.value) || 50);
    state.enemyMaxHp = state.enemyHp;
    render();
  }
}

function init() {
  const sel = $("puzzle-select");
  STARTER_PUZZLES.forEach((p, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = p.title;
    sel.appendChild(opt);
  });
  sel.addEventListener("change", () => loadPuzzle(STARTER_PUZZLES[Number(sel.value)]));

  const brushes = [
    ["R", "Red 1×1"], ["B", "Blue 1×1"], ["G", "Green 1×1"],
    ["RE", "Red 1×2"], ["BE", "Blue 1×2"], ["GE", "Green 1×2"],
    ["RC", "Red 2×2"], ["BC", "Blue 2×2"], ["GC", "Green 2×2"]
  ];
  brushes.forEach(([code, label]) => {
    const def = UNIT_TYPES[code];
    const btn = document.createElement("button");
    btn.className = `btn brush-btn ${code === activeBrush ? "active" : ""}`;
    btn.dataset.brush = code;
    btn.textContent = label;
    btn.title = `${def.name} (${def.baseDmg} DMG, ${def.charge}T) — ${def.traitLabel}: ${def.traitDesc}`;
    $("player-palette").appendChild(btn);
  });

  document.querySelectorAll(".brush-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeBrush = btn.dataset.brush;
      document.querySelectorAll(".brush-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const isBattleEdit = $("edit-mode")?.value === "battle";
      if (activeBrush === "enemy") {
        $("edit-enemy-hp").value = String(UNIT_TYPES.E.defaultHp);
        if ($("edit-enemy-atk")) $("edit-enemy-atk").value = String(UNIT_TYPES.E.defaultAtk);
        if ($("edit-enemy-timer") && isBattleEdit) $("edit-enemy-timer").value = String(UNIT_TYPES.E.defaultTimer);
      } else if (activeBrush === "EE" || activeBrush === "EC") {
        const def = UNIT_TYPES[activeBrush];
        $("edit-enemy-hp").value = String(def.defaultHp);
        if ($("edit-enemy-atk")) $("edit-enemy-atk").value = String(def.defaultAtk);
        if ($("edit-enemy-timer") && isBattleEdit) $("edit-enemy-timer").value = String(def.defaultTimer);
      }
    });
  });

  const styleSel = $("style-select");
  const validStyles = styleSel?.options?.length
    ? Array.from(styleSel.options, (o) => o.value)
    : ["classic", "wood", "tactical"];
  try {
    const saved = localStorage.getItem(STYLE_STORAGE_KEY);
    if (saved && validStyles.includes(saved)) artStyle = saved;
  } catch {}
  document.body.dataset.style = artStyle;
  if (styleSel) {
    styleSel.value = artStyle;
    styleSel.addEventListener("change", () => {
      artStyle = validStyles.includes(styleSel.value) ? styleSel.value : "classic";
      document.body.dataset.style = artStyle;
      try { localStorage.setItem(STYLE_STORAGE_KEY, artStyle); } catch {}
      render();
    });
  }

  const themeBtn = $("btn-theme-toggle");
  const applyTheme = (next) => {
    uiTheme = next === "dark" ? "dark" : "light";
    document.body.dataset.theme = uiTheme;
    if (themeBtn) {
      themeBtn.textContent = uiTheme === "dark" ? "☀️ Light" : "🌙 Dark";
      themeBtn.setAttribute?.("aria-pressed", String(uiTheme === "dark"));
    }
  };
  let initialTheme = null;
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === "dark" || savedTheme === "light") initialTheme = savedTheme;
  } catch {}
  if (!initialTheme) {
    try {
      initialTheme = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
    } catch {
      initialTheme = "light";
    }
  }
  applyTheme(initialTheme);
  themeBtn?.addEventListener("click", () => {
    applyTheme(uiTheme === "dark" ? "light" : "dark");
    try { localStorage.setItem(THEME_STORAGE_KEY, uiTheme); } catch {}
  });

  $("edit-mode")?.addEventListener("change", () => {
    if ($("edit-mode").value === "battle") {
      if (Number($("edit-enemy-timer")?.value) === 0) $("edit-enemy-timer").value = "2";
      if (Number($("edit-moves").value) < 3) $("edit-moves").value = "3";
    }
    syncEditorModeUI();
  });

  $("btn-mode-play").addEventListener("click", () => setMode("play"));
  $("btn-mode-edit").addEventListener("click", () => setMode("edit"));
  $("btn-dismiss-mode").addEventListener("click", () => {
    dismissMode = !dismissMode;
    $("btn-dismiss-mode").textContent = `Dismiss Mode: ${dismissMode ? "ON" : "OFF"}`;
    $("btn-dismiss-mode").classList.toggle("active", dismissMode);
  });

  $("btn-reinforce")?.addEventListener("click", async () => {
    if (isAnimating || !canCallReinforcements(state)) return;
    const preSnapshot = cloneState(state);
    history.push(preSnapshot);
    selectedUid = null;
    const steps = callReinforcements(state);
    if (!steps.length) {
      history.pop();
      return;
    }
    await playSteps(steps, preSnapshot);
  });

  $("btn-speed").addEventListener("click", () => {
    animSpeed = animSpeed === "normal" ? "fast" : "normal";
    $("btn-speed").textContent = `Speed: ${animSpeed === "normal" ? "Normal" : "Fast"}`;
  });

  $("btn-undo").addEventListener("click", () => {
    if (history.length && !isAnimating) {
      state = history.pop();
      selectedUid = null;
      setToast("");
      render();
    }
  });

  $("btn-reset").addEventListener("click", () => {
    if (!isAnimating) loadPuzzle(currentPuzzle);
  });

  $("btn-launch").addEventListener("click", async () => {
    if (isAnimating || state.outcome) return;
    const preSnapshot = cloneState(state);

    if (state.mode === "battle") {
      history.push(preSnapshot);
      selectedUid = null;
      const steps = endTurn(state);
      await playSteps(steps, preSnapshot);
      return;
    }

    const steps = resolveVolley(state);
    await playSteps(steps, preSnapshot);
    const remaining = countEnemies(state.enemy);
    const msg = remaining === 0 ? "VICTORY! All enemies cleared!" : `${remaining} enemies left. Try Reset!`;
    setToast(msg);
    logEvent(msg);
  });

  $("btn-test-draft").addEventListener("click", () => {
    currentPuzzle = buildEditorDraft();
    isTestingDraft = true;
    setMode("play");
    loadPuzzle(currentPuzzle);
  });

  $("btn-return-edit").addEventListener("click", () => {
    isTestingDraft = false;
    setMode("edit");
    state = cloneState(currentPuzzle);
    syncEditorFromState();
    render();
  });

  $("btn-clear-board").addEventListener("click", () => {
    state.player = createEmptyGrid();
    state.enemy = createEmptyGrid();
    render();
  });

  $("btn-clear-log").addEventListener("click", () => ($("combat-log").innerHTML = ""));

  $("btn-share").addEventListener("click", async () => {
    const code = encodePuzzle(mode === "edit" ? buildEditorDraft() : currentPuzzle);
    const url = `${location.origin}${location.pathname}#p=${code}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setToast("Share link copied to clipboard!");
    logEvent("Copied shareable puzzle URL.");
  });

  $("btn-import").addEventListener("click", () => {
    const input = prompt("Paste a Bash of Heroes share link or #p= code:");
    if (!input) return;
    try {
      loadPuzzle(decodePuzzle(input));
      setMode("play");
    } catch {
      alert("Could not read that puzzle link.");
    }
  });

  $("btn-feedback").addEventListener("click", () => {
    const code = encodePuzzle(currentPuzzle);
    const shareUrl = `${location.origin}${location.pathname}#p=${code}`;
    const body = [
      "### What happened?",
      "(Describe the bug or suggestion here)",
      "",
      "### Context (auto-filled)",
      `- **Mode:** ${mode} (${state.mode})`,
      `- **Viewport:** ${window.innerWidth}x${window.innerHeight}`,
      `- **Puzzle Link:** ${shareUrl}`
    ].join("\n");
    const issueUrl = `${REPO_ISSUES_URL}?title=${encodeURIComponent("[Feedback] ")}&labels=feedback&body=${encodeURIComponent(body)}`;
    window.open(issueUrl, "_blank", "noopener");
  });

  if (location.hash.startsWith("#p=")) {
    try { loadPuzzle(decodePuzzle(location.hash)); } catch { loadPuzzle(STARTER_PUZZLES[0]); }
  } else {
    loadPuzzle(STARTER_PUZZLES[0]);
  }
}

function syncEditorFromState() {
  if ($("edit-title")) $("edit-title").value = state.title || "My Custom Puzzle";
  if ($("edit-mode")) $("edit-mode").value = state.mode === "battle" ? "battle" : "puzzle";
  if ($("edit-moves")) $("edit-moves").value = state.movesPerTurn || state.moves || 2;
  if ($("edit-player-hp")) $("edit-player-hp").value = state.playerMaxHp || 50;
  if ($("edit-enemy-hp-hero")) $("edit-enemy-hp-hero").value = state.enemyMaxHp || 50;
  if ($("edit-res-elites")) $("edit-res-elites").value = state.reserves?.elites ?? 4;
  if ($("edit-res-champs")) $("edit-res-champs").value = state.reserves?.champions ?? 2;
  syncEditorModeUI();
}

function setMode(next) {
  mode = next;
  selectedUid = null;
  $("play-controls").classList.toggle("hidden", mode !== "play");
  $("edit-controls").classList.toggle("hidden", mode !== "edit");
  $("test-banner").classList.toggle("hidden", !(mode === "play" && isTestingDraft));
  $("btn-mode-play").classList.toggle("btn-primary", mode === "play");
  $("btn-mode-edit").classList.toggle("btn-primary", mode === "edit");
  if (mode === "edit") syncEditorFromState();
  render();
}

function loadPuzzle(puzzle) {
  currentPuzzle = normalizeState(puzzle);
  state = cloneState(currentPuzzle);
  history = [];
  selectedUid = null;
  const modeTag = currentPuzzle.mode === "battle" ? "Multi-Turn Battle" : "1-Turn Puzzle";
  $("puzzle-meta").textContent = `${currentPuzzle.title} · ${modeTag}`;
  setToast("");
  render();
}

init();
