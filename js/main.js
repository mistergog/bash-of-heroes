import { UNIT_TYPES, WALL_SVG } from "./units.js";
import {
  COLS, ROWS, createEmptyGrid, cloneState, placePlayerUnit, removeUnitByUid,
  resolveBoard, getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  countEnemies, resolveVolley
} from "./engine.js";
import { encodePuzzle, decodePuzzle } from "./serializer.js";

const REPO_ISSUES_URL = "https://github.com/mistergog/bash-of-heroes/issues/new";
const LONG_PRESS_MS = 450;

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
let isAnimating = false;
let selectedUid = null;
let activeBrush = "R";

let currentPuzzle = cloneState(STARTER_PUZZLES[0]);
let state = cloneState(currentPuzzle);
let history = [];

const $ = (id) => document.getElementById(id);

function delay(ms) {
  return new Promise((res) => setTimeout(res, animSpeed === "fast" ? ms * 0.35 : ms));
}

function logEvent(text) {
  const li = document.createElement("li");
  li.textContent = text;
  $("combat-log").prepend(li);
}

function setToast(text) {
  $("status-toast").textContent = text;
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

      const u = grid[r][c];
      if (u) {
        const div = document.createElement("div");
        div.className = `unit color-${u.color}`;
        if (u.tier === "elite") div.classList.add("tier-elite");
        if (u.tier === "champion") div.classList.add("tier-champion");
        if (u.h > 1) div.classList.add(u.dr === 0 ? "join-bottom" : "join-top");
        if (u.w > 1) div.classList.add(u.dc === 0 ? "join-right" : "join-left");

        if (u.state === "wall") div.classList.add("is-wall");
        if (u.state === "attack") div.classList.add("is-attack");
        if (u.state === "attack" && (u.fusionCount || 1) > 1) div.classList.add("is-fused");
        if (!isEnemy && selectedUid && u.uid === selectedUid) div.classList.add("selected");

        // Show SVG icon on anchor tile (or all tiles for 1x1)
        if (isEnemy || u.state === "wall" || u.isAnchor) {
          div.innerHTML = u.state === "wall" ? WALL_SVG : UNIT_TYPES[u.typeId || u.color].svg;
        } else if (u.tier === "elite" || u.tier === "champion") {
          div.innerHTML = `<span class="tier-pip">${u.tier === "champion" ? "★★" : "★"}</span>`;
        }

        if (isEnemy || u.state === "wall") {
          const b = document.createElement("span");
          b.className = "badge";
          b.textContent = u.hp;
          div.appendChild(b);
        } else if (u.state === "attack" && u.isHead && u.isAnchor) {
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

async function playSteps(steps) {
  isAnimating = true;
  for (const step of steps) {
    render(step.snapshot);
    setToast(step.text);
    logEvent(step.text);
    await delay(step.type === "compact" ? 260 : 420);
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

  // Clicking the same unit's column deselects
  if (c >= info.c && c < info.c + info.unit.w) {
    selectedUid = null;
    render();
    return;
  }

  // Temporarily remove unit to check drop position
  const trial = cloneState(state);
  removeUnitByUid(trial.player, selectedUid);
  const drop = findDropRow(trial.player, c, info.unit.w, info.unit.h);
  if (!drop) {
    setToast("Not enough room in that column!");
    selectedUid = null;
    render();
    return;
  }

  history.push(cloneState(state));
  removeUnitByUid(state.player, selectedUid);
  placePlayerUnit(state.player, drop.r, drop.c, info.unit.typeId);
  state.moves -= 1;
  selectedUid = null;

  const steps = resolveBoard(state, "move");
  await playSteps(steps);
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
  history.push(cloneState(state));
  removeUnitByUid(state.player, u.uid);
  state.moves -= 1;
  selectedUid = null;
  const steps = resolveBoard(state, "dismiss");
  await playSteps(steps);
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
    const steps = resolveVolley(state);
    await playSteps(steps);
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
