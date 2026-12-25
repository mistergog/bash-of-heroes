// Live Hover & Tap-to-Inspect Tactical Unit Inspector + Lane Sightline Preview
import { UNIT_TYPES, WALL_SVG, getUnitDef } from "../units.js";
import { COLS, ROWS, IDLE_UNIT_HP, isTrueIndirectTrait, isShieldbreakerTrait } from "../engine.js";
import { COLOR_SHAPES, wallTierLabel, getArtSrc } from "./art-helpers.js";

const $ = (id) => document.getElementById(id);

export function clearSightlinePreview() {
  [$("player-grid"), $("enemy-grid")].forEach((g) => {
    if (!g) return;
    g.querySelectorAll?.(".sightline-lane-player, .sightline-target-player, .sightline-lane-enemy, .sightline-target-enemy, .sightline-splash").forEach((el) => {
      el.classList.remove("sightline-lane-player", "sightline-target-player", "sightline-lane-enemy", "sightline-target-enemy", "sightline-splash");
    });
  });
}

export function clearUnitInspector() {
  clearSightlinePreview();
  const panel = $("unit-inspector");
  if (panel) {
    panel.classList.add("is-empty");
    panel.classList.remove("is-enemy-unit");
  }
}

export function computeLaneForecast(snapshot, anchorR, anchorC, unit, isEnemy, getCellEl) {
  const def = getUnitDef(unit.typeId, snapshot.customUnits) || UNIT_TYPES[unit.typeId] || UNIT_TYPES[unit.color] || UNIT_TYPES.E;
  const trait = def?.trait;
  const isTrueInd = isTrueIndirectTrait(trait);
  const isCoreArch = trait === "indirect";
  const isSb = isShieldbreakerTrait(trait);
  const w = unit.w || 1;
  const lanes = w === 2 ? [anchorC, anchorC + 1] : [anchorC];
  const atk = unit.state === "attack" ? (unit.dmg || def.baseDmg || 9) : (unit.atk ?? def.defaultAtk ?? 6);
  const targetGrid = isEnemy ? snapshot.player : snapshot.enemy;
  const targetGridEl = isEnemy ? $("player-grid") : $("enemy-grid");
  const laneCls = isEnemy ? "sightline-lane-enemy" : "sightline-lane-player";
  const hitCls = isEnemy ? "sightline-target-enemy" : "sightline-target-player";

  const hitNotes = [];
  let totalHeroDmg = 0;

  lanes.forEach((col, idx) => {
    let rem = lanes.length === 2 ? (idx === 0 ? Math.ceil(atk / 2) : Math.floor(atk / 2)) : atk;
    for (let rr = 0; rr < ROWS; rr++) {
      getCellEl(targetGridEl, rr, col)?.classList.add(laneCls);
    }
    const rowOrder = isEnemy ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    let arcedWall = false;
    const hitKeys = new Set();
    for (const rr of rowOrder) {
      if (rem <= 0) break;
      const cell = targetGrid[rr][col];
      if (!cell) continue;
      const isWall = cell.isWall || cell.state === "wall";
      if (isWall && isTrueInd) {
        arcedWall = true;
        continue;
      }
      if (isWall && isCoreArch) {
        const hasBehind = rowOrder.some((br) => (isEnemy ? br > rr : br < rr) && targetGrid[br][col] && !(targetGrid[br][col].isWall || targetGrid[br][col].state === "wall"));
        if (hasBehind) {
          arcedWall = true;
          rem = Math.max(1, Math.round(rem * 0.5));
          continue;
        }
      }
      const key = cell.state === "attack" ? `f_${cell.formationId}` : (cell.uid || `${rr}_${col}`);
      if (hitKeys.has(key)) continue;
      hitKeys.add(key);
      getCellEl(targetGridEl, rr, col)?.classList.add(hitCls);
      if (isWall) {
        const eff = isSb ? Math.round(rem * 1.5) : rem;
        const dealt = Math.min(cell.hp, eff);
        hitNotes.push(`Col ${col + 1} Wall -${dealt}${dealt >= cell.hp ? " (Breaks!)" : ""}`);
        rem = isSb ? Math.max(0, rem - Math.ceil(dealt / 1.5)) : Math.max(0, rem - dealt);
      } else if (cell.state === "attack") {
        const dealt = Math.min(cell.dmg || 1, rem);
        hitNotes.push(`Col ${col + 1} Charge -${dealt}${dealt >= (cell.dmg || 1) ? " (Breaks!)" : ""}`);
        rem = Math.max(0, rem - dealt);
      } else {
        const hp = cell.hp ?? IDLE_UNIT_HP[cell.tier] ?? 4;
        const dealt = Math.min(hp, rem);
        hitNotes.push(`Col ${col + 1} ${getUnitDef(cell.typeId, snapshot.customUnits)?.name?.split(" ").slice(-1)[0] || "Unit"} -${dealt}`);
        rem = Math.max(0, rem - dealt);
      }
    }
    if (rem > 0 && !(isCoreArch && arcedWall)) {
      totalHeroDmg += rem;
    }
  });

  const isFrontSplash = trait === "firebreath" || trait === "earthshaker" || trait === "starfall" || trait === "venom_coil" || trait === "solar_flare";
  if (isFrontSplash) {
    const spAmt = (trait === "earthshaker" || trait === "solar_flare") ? 5 : 4;
    const rowOrder = isEnemy ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    const frontRow = rowOrder.find((rr) => targetGrid[rr].some(Boolean));
    if (frontRow != null) {
      for (let cc = 0; cc < COLS; cc++) {
        if (targetGrid[frontRow][cc]) getCellEl(targetGridEl, frontRow, cc)?.classList.add("sightline-splash");
      }
      hitNotes.push(`+${spAmt} Front-Row Splash`);
    }
  }
  const isAdjSplash = trait === "hellfire" || trait === "rune_blast" || trait === "blood_charge";
  if (isAdjSplash) {
    const spAmt = trait === "rune_blast" ? 4 : 3;
    const rowOrder = isEnemy ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    for (const adjCol of [anchorC - 1, anchorC + 1]) {
      if (adjCol < 0 || adjCol >= COLS) continue;
      const hitRow = rowOrder.find((rr) => targetGrid[rr][adjCol]);
      if (hitRow != null) getCellEl(targetGridEl, hitRow, adjCol)?.classList.add("sightline-splash");
    }
    hitNotes.push(`+${spAmt} Adj-Lane Splash`);
  }

  if (totalHeroDmg > 0 && snapshot.mode === "battle") {
    hitNotes.push(`${totalHeroDmg} DMG → ${isEnemy ? "Your Hero" : "Enemy Hero"}`);
  }
  return hitNotes.length ? hitNotes.slice(0, 3).join(" · ") : `Targets ${lanes.map((c) => `Col ${c + 1}`).join(" & ")}`;
}

export function updateUnitInspector(r, c, isEnemy, ctx) {
  clearSightlinePreview();
  const panel = $("unit-inspector");
  const snapshot = ctx.getState();
  if (!panel || ctx.getActiveAnimKind() === "combat") return;
  const grid = isEnemy ? snapshot.enemy : snapshot.player;
  const raw = grid?.[r]?.[c];
  if (!raw) {
    clearUnitInspector();
    return;
  }

  let ar = r, ac = c;
  if (raw.dr) ar = Math.max(0, r - raw.dr);
  if (raw.dc) ac = Math.max(0, c - raw.dc);
  const unit = grid[ar]?.[ac] || raw;
  const def = getUnitDef(unit.typeId, snapshot.customUnits) || UNIT_TYPES[unit.typeId] || UNIT_TYPES[unit.color] || UNIT_TYPES.E;

  panel.classList.remove("is-empty");
  panel.classList.toggle("is-enemy-unit", Boolean(isEnemy));

  const thumbImg = $("ui-thumb-img");
  const thumbSvg = $("ui-thumb-svg");
  const artSrc = getArtSrc(ctx.getArtStyle(), unit, isEnemy, snapshot);
  if (artSrc && thumbImg) {
    thumbImg.src = artSrc;
    thumbImg.classList.remove("hidden");
    thumbSvg?.classList.add("hidden");
  } else if (thumbSvg) {
    thumbImg?.classList.add("hidden");
    thumbSvg.innerHTML = unit.state === "wall" ? WALL_SVG : (def?.svg || "");
    thumbSvg.classList.remove("hidden");
  }

  const suit = COLOR_SHAPES[unit.color] || "";
  const isWall = unit.state === "wall" || unit.isWall;
  if ($("ui-name")) {
    $("ui-name").textContent = isWall
      ? `🛡 ${isEnemy ? "Enemy" : "Friendly"} Wall${unit.wallTier ? ` (Tier ${wallTierLabel(unit.wallTier)})` : ""}`
      : `${suit ? `${suit} ` : ""}${def.name}`;
  }
  if ($("ui-sub")) {
    const tierTxt = isWall ? "Defensive Fortification"
      : def.tier === "champion" || def.tier === "enemy_champion" ? "★★ Champion (2×2)"
      : def.tier === "elite" || def.tier === "enemy_elite" ? "★ Elite (1×2)"
      : def.tier === "enemy" ? "Garrison Raider (1×1)" : "Core Unit (1×1)";
    const stateTxt = unit.state === "attack" ? " · Charging Attack" : unit.state === "idle" ? " · Idle" : "";
    $("ui-sub").textContent = `${tierTxt}${stateTxt}`;
  }

  const statsEl = $("ui-stats");
  if (statsEl) {
    statsEl.innerHTML = "";
    const addPill = (text, cls = "") => {
      const sp = document.createElement("span");
      sp.className = `ui-pill${cls ? ` ${cls}` : ""}`;
      sp.textContent = text;
      statsEl.appendChild(sp);
    };
    if (isWall) {
      addPill(`${unit.hp}/${unit.maxHp || unit.hp} HP`, "is-hp");
    } else if (unit.state === "attack") {
      const isRamp = snapshot.mode === "battle" && unit.fullDmg && unit.dmg < unit.fullDmg;
      addPill(isRamp ? `${unit.dmg}→${unit.fullDmg} DMG` : `${unit.dmg} DMG`, "is-dmg");
      if (snapshot.mode === "battle") addPill(`⏳ ${unit.turnsLeft ?? 0}T`, "is-timer");
      if ((unit.fusionCount || 1) > 1) addPill(`Fusion ${unit.fusionCount}×`);
    } else if (unit.state === "idle") {
      addPill(`${def.baseDmg} DMG`, "is-dmg");
      addPill(`⏳ ${def.charge}T`, "is-timer");
      if (snapshot.mode === "battle" || unit.hp != null) addPill(`${unit.hp ?? IDLE_UNIT_HP[unit.tier] ?? 4} HP`, "is-hp");
    } else {
      addPill(`${unit.hp} HP`, "is-hp");
      if (unit.atk != null) addPill(`${unit.atk} ATK`, "is-dmg");
      if (unit.timer != null) addPill(`⏳ ${unit.timer}T`, "is-timer");
    }
  }

  const traitEl = $("ui-trait");
  if (traitEl) {
    traitEl.innerHTML = "";
    if (isWall) {
      traitEl.textContent = "Absorbs incoming column damage. Stacking same-tier walls merges their HP into higher tiers (I→II→III).";
    } else if (def.traitLabel) {
      const strong = document.createElement("strong");
      strong.textContent = `${def.traitLabel}: `;
      traitEl.appendChild(strong);
      traitEl.appendChild(document.createTextNode(def.traitDesc || ""));
    } else {
      traitEl.textContent = "Static enemy unit. Strikes down its column when its timer reaches 0.";
    }
  }

  const forecastEl = $("ui-forecast");
  if (forecastEl) {
    const canForecast = (unit.state === "attack") || (!isWall && isEnemy && !unit.state && (unit.atk ?? def.defaultAtk ?? 0) > 0);
    if (canForecast) {
      let headR = ar, headC = ac;
      if (unit.state === "attack" && !unit.isHead && unit.formationId != null) {
        for (let rr = 0; rr < ROWS; rr++) {
          const cand = grid[rr][ac];
          if (cand && cand.formationId === unit.formationId && cand.isHead && cand.isAnchor) {
            headR = rr;
            break;
          }
        }
      }
      const headUnit = grid[headR]?.[headC] || unit;
      const summary = computeLaneForecast(snapshot, headR, headC, headUnit, isEnemy, ctx.getCellEl);
      forecastEl.textContent = `🎯 ${summary}`;
      forecastEl.classList.remove("hidden");
    } else {
      forecastEl.classList.add("hidden");
    }
  }
}
