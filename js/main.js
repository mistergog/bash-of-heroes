import { UNIT_TYPES, WALL_SVG } from "./units.js";
import {
  COLS, ROWS, createEmptyGrid, cloneState, placePlayerUnit, removeUnitByUid,
  resolveBoard, getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  countEnemies, resolveVolley
} from "./engine.js";
import { encodePuzzle, decodePuzzle } from "./serializer.js";

const REPO_ISSUES_URL = "https://github.com/mistergog/bash-of-heroes/issues/new";
const LONG_PRESS_MS = 450;
const STYLE_STORAGE_KEY = "boh_art_style";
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

function getArtSrc(style, unit) {
  if (style === "classic") return null;
  const key = unit.state === "wall" ? "WALL" : (unit.typeId || unit.color);
  const file = ART_FILES[key];
  return file ? `assets/art/${style}/${file}` : null;
}

const STARTER_PUZZLES = [
  buildPuzzle("1. First Strike", 1, [[0,3,"R"],[1,3,"R"],[0,4,"R"]], [[5,3,9]]),
  buildPuzzle("2. Free Delete Cascade", 1, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"],[4,3,"R"],[2,2,"R"],[2,4,"R"]], [[5,3,9]]),
  buildPuzzle("3. Link Power", 2, [[0,2,"B"],[1,2,"B"],[0,5,"B"],[1,5,"B"],[0,3,"B"],[0,4,"B"]], [[5,2,12],[5,5,12]]),
  buildPuzzle("4. Double Fusion", 2, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"],[4,3,"R"],[0,4,"R"],[1,4,"R"]], [[5,3,18]]),
  buildPuzzle("5. Elite Charge", 1, [[0,3,"RE"],[2,3,"R"],[0,4,"R"]], [[5,3,18]]),
  buildPuzzle("6. Champion's Wrath", 2, [[0,3,"RC"],[2,3,"R"],[3,3,"R"],[2,4,"R"],[0,2,"R"],[0,5,"R"]], [[5,3,18],[5,4,18]])
];

function buildPuzzle(title, moves, pList, eList) {
  const player = createEmptyGrid();
  const enemy = createEmptyGrid();
  pList.forEach(([r, c, typeId]) => placePlayerUnit(player, r, c, typeId));
  eList.forEach(([r, c, hp]) => enemy[r][c] = { color: "E", hp });
  return { title, moves, player, enemy };
}

let mode = "play";
let isTestingDraft = false;
let dismissMode = false;
let animSpeed = "normal";
let artStyle = "classic";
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
  // Force layout so browser commits starting offsets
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
  renderGrid($("enemy-grid"), snapshot.enemy, true);
  renderGrid($("player-grid"), snapshot.player, false);
  $("moves-display").textContent = snapshot.moves;
  $("enemies-display").textContent = countEnemies(snapshot.enemy);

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

function renderGrid(container, grid, isEnemy) {
  container.innerHTML = "";
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = `cell ${(r + c) % 2 === 1 ? "alt" : ""}`;
      cell.dataset.r = r;
      cell.dataset.c = c;

      const u = grid[r][c];
      if (u && (isEnemy || u.isAnchor)) {
        const div = document.createElement("div");
        div.className = `unit color-${u.color}`;
        if (!isEnemy && u.uid) {
          div.dataset.tileKey = `${u.uid}_0_0`;
        }
        if (u.w === 1 && u.h === 2) div.classList.add("size-1x2");
        if (u.w === 2 && u.h === 2) div.classList.add("size-2x2");
        if (u.tier === "elite") div.classList.add("tier-elite");
        if (u.tier === "champion") div.classList.add("tier-champion");

        if (u.state === "wall") div.classList.add("is-wall");
        if (u.state === "attack") div.classList.add("is-attack");
        if (u.state === "attack" && (u.fusionCount || 1) > 1) div.classList.add("is-fused");
        if (!isEnemy && selectedUid && u.uid === selectedUid) div.classList.add("selected");

        const fallbackSvg = u.state === "wall" ? WALL_SVG : UNIT_TYPES[u.typeId || u.color].svg;
        const artSrc = getArtSrc(artStyle, u);

        if (artSrc) {
          div.classList.add("has-art");
          const img = document.createElement("img");
          img.className = "unit-art";
          img.src = artSrc;
          img.alt = u.state === "wall" ? "Wall" : (UNIT_TYPES[u.typeId || u.color]?.name || "Unit");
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

        if (!isEnemy && (u.tier === "elite" || u.tier === "champion")) {
          const pip = document.createElement("span");
          pip.className = "tier-pip";
          pip.textContent = u.tier === "champion" ? "★★" : "★";
          div.appendChild(pip);
        }

        if (isEnemy || u.state === "wall") {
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
      // 1. Lunge the firing formation upward
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (prev.player[r][c]?.state === "attack" && !step.snapshot.player[r][c]) {
            getCellEl($("player-grid"), r, c)?.querySelector(".unit")?.classList.add("anim-lunge");
          }
        }
      }
      await delay(180);

      // 2. Shake hit enemies & pop floating damage numbers
      for (let er = 0; er < ROWS; er++) {
        for (let ec = 0; ec < COLS; ec++) {
          const beforeEnemy = prev.enemy[er][ec];
          const afterEnemy = step.snapshot.enemy[er][ec];
          if (beforeEnemy && (!afterEnemy || afterEnemy.hp < beforeEnemy.hp)) {
            const dealt = beforeEnemy.hp - (afterEnemy ? afterEnemy.hp : 0);
            const cell = getCellEl($("enemy-grid"), er, ec);
            cell?.querySelector(".unit")?.classList.add("anim-hit");
            spawnCallout($("enemy-grid"), er, ec, `-${dealt}`, "dmg");
          }
        }
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(260);

      // 3. Commit defeated enemies & clear fired formation
      render(step.snapshot);
      await delay(240);
      prev = step.snapshot;
      continue;
    }

    // Standard board step with FLIP slide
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
    await delay(step.type === "compact" ? 300 : 500);
    prev = step.snapshot;
  }

  render(state);
  isAnimating = false;
}

async function onCellClick(r, c, isEnemy) {
  if (isAnimating) return;

  if (mode === "edit") {
    if (activeBrush === "erase") {
      const target = (isEnemy ? state.enemy : state.player)[r][c];
      if (isEnemy) state.enemy[r][c] = null;
      else if (target) removeUnitByUid(state.player, target.uid);
    } else if (activeBrush === "enemy" && isEnemy) {
      const hp = Math.max(1, Math.min(99, Number($("edit-enemy-hp").value) || 9));
      state.enemy[r][c] = { color: "E", hp };
    } else if (!isEnemy && UNIT_TYPES[activeBrush]) {
      const existing = state.player[r][c];
      if (existing) removeUnitByUid(state.player, existing.uid);
      const placed = placePlayerUnit(state.player, r, c, activeBrush);
      if (!placed) setToast("Not enough room here for that unit size.");
    }
    render();
    return;
  }

  if (isEnemy || state.moves <= 0) return;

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
  // Preserve uid so FLIP smoothly slides the moved unit into its new column
  placePlayerUnit(state.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid });
  state.moves -= 1;
  selectedUid = null;

  const steps = resolveBoard(state, "move");
  await playSteps(steps, preSnapshot);
}

async function onCellRightClick(r, c, isEnemy) {
  if (isAnimating) return;
  if (mode === "edit") {
    if (isEnemy) state.enemy[r][c] = null;
    else if (state.player[r][c]) removeUnitByUid(state.player, state.player[r][c].uid);
    render();
    return;
  }
  if (!isEnemy && state.moves > 0) await attemptDismiss(r, c);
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
    const btn = document.createElement("button");
    btn.className = `btn brush-btn ${code === activeBrush ? "active" : ""}`;
    btn.dataset.brush = code;
    btn.textContent = label;
    $("player-palette").appendChild(btn);
  });

  document.querySelectorAll(".brush-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeBrush = btn.dataset.brush;
      document.querySelectorAll(".brush-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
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

  $("btn-mode-play").addEventListener("click", () => setMode("play"));
  $("btn-mode-edit").addEventListener("click", () => setMode("edit"));
  $("btn-dismiss-mode").addEventListener("click", () => {
    dismissMode = !dismissMode;
    $("btn-dismiss-mode").textContent = `Dismiss Mode: ${dismissMode ? "ON" : "OFF"}`;
    $("btn-dismiss-mode").classList.toggle("active", dismissMode);
  });

  $("btn-speed").addEventListener("click", () => {
    animSpeed = animSpeed === "normal" ? "fast" : "normal";
    $("btn-speed").textContent = `Speed: ${animSpeed === "normal" ? "Normal" : "Fast"}`;
  });

  $("btn-undo").addEventListener("click", () => {
    if (history.length && !isAnimating) {
      state = history.pop();
      selectedUid = null;
      render();
    }
  });

  $("btn-reset").addEventListener("click", () => {
    if (!isAnimating) loadPuzzle(currentPuzzle);
  });

  $("btn-launch").addEventListener("click", async () => {
    if (isAnimating) return;
    const preSnapshot = cloneState(state);
    const steps = resolveVolley(state);
    await playSteps(steps, preSnapshot);
    const remaining = countEnemies(state.enemy);
    const msg = remaining === 0 ? "VICTORY! All enemies cleared!" : `${remaining} enemies left. Try Reset!`;
    setToast(msg);
    logEvent(msg);
  });

  $("btn-test-draft").addEventListener("click", () => {
    currentPuzzle = cloneState(state);
    currentPuzzle.title = $("edit-title").value || "Custom Draft";
    currentPuzzle.moves = Math.max(1, Number($("edit-moves").value) || 2);
    isTestingDraft = true;
    setMode("play");
    loadPuzzle(currentPuzzle);
  });

  $("btn-return-edit").addEventListener("click", () => {
    isTestingDraft = false;
    setMode("edit");
    state = cloneState(currentPuzzle);
    render();
  });

  $("btn-clear-board").addEventListener("click", () => {
    state.player = createEmptyGrid();
    state.enemy = createEmptyGrid();
    render();
  });

  $("btn-clear-log").addEventListener("click", () => ($("combat-log").innerHTML = ""));

  $("btn-share").addEventListener("click", async () => {
    const code = encodePuzzle(mode === "edit" ? { ...state, title: $("edit-title").value, moves: Number($("edit-moves").value) || 2 } : currentPuzzle);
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
      `- **Mode:** ${mode}`,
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

function setMode(next) {
  mode = next;
  selectedUid = null;
  $("play-controls").classList.toggle("hidden", mode !== "play");
  $("edit-controls").classList.toggle("hidden", mode !== "edit");
  $("test-banner").classList.toggle("hidden", !(mode === "play" && isTestingDraft));
  $("btn-mode-play").classList.toggle("btn-primary", mode === "play");
  $("btn-mode-edit").classList.toggle("btn-primary", mode === "edit");
  render();
}

function loadPuzzle(puzzle) {
  currentPuzzle = cloneState(puzzle);
  state = cloneState(puzzle);
  history = [];
  selectedUid = null;
  $("puzzle-meta").textContent = currentPuzzle.title;
  setToast("");
  render();
}

init();
