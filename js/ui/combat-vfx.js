// Snazzy Bidirectional Unit Attack VFX Engine (Player + Enemy AI Parity)
// Physical melee lane-dash + afterimages, multi-projectile volleys, faction-colored radial sparks,
// wall-shatter debris, hit-flash, and Hero HP overflow beams into Commander busts.

import { COLS, ROWS, isTrueIndirectTrait } from "../engine.js";
import { getUnitDef } from "../units.js";

const $ = (id) => document.getElementById(id);

const FACTION_PALETTE = {
  south:  { R: ["#ff4b3e", "#ffe596"], B: ["#4ab8ff", "#eef9ff"], G: ["#38d66b", "#dcffe6"] },
  north:  { R: ["#ff3b5c", "#ffb8c6"], B: ["#a855f7", "#e9d5ff"], G: ["#4ade80", "#d9f99d"] },
  clans:  { R: ["#ff6b2b", "#ffd56b"], B: ["#38bdf8", "#e0f2fe"], G: ["#22c55e", "#bbf7d0"] },
  arcane: { R: ["#ff7b24", "#fff0a6"], B: ["#22d3ee", "#e0f7ff"], G: ["#34d399", "#a7f3d0"] }
};

function getColorsForUnit(def, isEnemy) {
  const fac = def?.faction && FACTION_PALETTE[def.faction]
    ? def.faction
    : (isEnemy ? "north" : "south");
  const col = def?.color || "R";
  return FACTION_PALETTE[fac][col] || FACTION_PALETTE.south.R;
}

function isRangedUnit(def) {
  if (!def) return false;
  if (def.color === "B" && def.tier !== "champion") return true;
  if (def.trait === "indirect" || isTrueIndirectTrait(def.trait)) return true;
  if (def.trait === "soul_burn" || def.trait === "rune_blast") return false;
  return false;
}

function getStageElCenter(el) {
  const stage = $("battlefield-stage");
  if (!stage || !el) return null;
  const sr = stage.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  if (!er.width || !er.height) return null;
  return {
    x: er.left - sr.left + er.width / 2,
    y: er.top - sr.top + er.height / 2,
    w: er.width,
    h: er.height
  };
}

/**
 * Animates a physical lane charge dash + 2 translucent afterimage ghosts across the Battle Line
 * for melee Core and Elite formations!
 */
export function playMeleeChargeDash(srcGridEl, srcR, srcC, dstPt, isEnemy, colors, ctx) {
  const stage = $("battlefield-stage");
  if (!stage || !dstPt || ctx.prefersReducedMotion()) return;
  const srcCell = ctx.getCellEl(srcGridEl, srcR, srcC);
  const srcUnit = srcCell?.querySelector(".unit");
  if (!srcUnit || typeof srcUnit.animate !== "function") return;

  const sr = stage.getBoundingClientRect();
  const ur = srcUnit.getBoundingClientRect();
  if (!ur.width || !ur.height) return;

  const startX = ur.left - sr.left;
  const startY = ur.top - sr.top;
  const dy = (dstPt.y - (startY + ur.height / 2)) * 0.86;
  const recoil = isEnemy ? -8 : 8;
  const dur = Math.max(150, Math.round(270 * ctx.speedFactor()));

  // Hide original briefly during dash so it looks like the actual unit lunged across!
  srcUnit.classList.add("is-charging-hidden");
  setTimeout(() => srcUnit.classList.remove("is-charging-hidden"), dur + 20);

  const spawnGhost = (delayMs, isMain, opacityPeak) => {
    const ghost = srcUnit.cloneNode(true);
    ghost.classList.remove("selected", "is-charging-hidden", "anim-lunge", "anim-lunge-down");
    ghost.classList.add("vfx-charge-ghost");
    if (!isMain) ghost.classList.add("is-afterimage");
    ghost.style.left = `${startX.toFixed(1)}px`;
    ghost.style.top = `${startY.toFixed(1)}px`;
    ghost.style.width = `${ur.width.toFixed(1)}px`;
    ghost.style.height = `${ur.height.toFixed(1)}px`;
    if (!isMain) {
      ghost.style.filter = `drop-shadow(0 0 10px ${colors[0]}) saturate(1.6) brightness(1.3)`;
    }
    stage.appendChild(ghost);

    const anim = ghost.animate(
      [
        { transform: "translate3d(0, 0, 0) scale(1, 1)", opacity: opacityPeak, offset: 0 },
        { transform: `translate3d(0, ${recoil}px, 0) scale(1.06, 0.92)`, opacity: opacityPeak, offset: 0.22 },
        { transform: `translate3d(0, ${dy.toFixed(1)}px, 0) scale(0.95, 1.12)`, opacity: isMain ? 1 : opacityPeak * 0.85, offset: 0.62 },
        { transform: `translate3d(0, ${(dy * 0.88).toFixed(1)}px, 0) scale(1.08, 0.92)`, opacity: isMain ? 0.85 : 0, offset: 0.8 },
        { transform: `translate3d(0, ${(dy * 0.55).toFixed(1)}px, 0) scale(0.96, 0.96)`, opacity: 0, offset: 1 }
      ],
      { duration: dur, delay: delayMs, easing: "cubic-bezier(0.22, 0.95, 0.36, 1)", fill: "forwards" }
    );
    anim.onfinish = () => ghost.remove();
    setTimeout(() => ghost.remove(), dur + delayMs + 80);
  };

  spawnGhost(0, true, 1);
  spawnGhost(Math.round(32 * ctx.speedFactor()), false, 0.55);
  spawnGhost(Math.round(64 * ctx.speedFactor()), false, 0.3);
}

/**
 * Spawns radial impact sparks + shockwave ring scaled by damage weight.
 */
export function spawnImpactSparks(pt, colors, dmgWeight, ctx) {
  if (!pt || ctx.prefersReducedMotion()) return;
  const count = dmgWeight >= 30 ? 11 : dmgWeight >= 15 ? 8 : 6;
  const radius = pt.size * (dmgWeight >= 30 ? 0.68 : dmgWeight >= 15 ? 0.54 : 0.42);
  const g = ctx.svgEl("g", { class: "vfx-spark-burst" }, 290);

  // Expanding shockwave ring
  g.appendChild(ctx.svgEl("circle", {
    cx: pt.x, cy: pt.y, r: radius * 0.62,
    fill: "none", stroke: colors[1], "stroke-width": dmgWeight >= 25 ? 3.5 : 2.2,
    opacity: 0.85
  }, 280));

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((i % 2) * 0.18);
    const inner = radius * 0.2;
    const outer = radius * (i % 2 === 0 ? 1.05 : 0.72);
    g.appendChild(ctx.svgEl("line", {
      x1: (pt.x + Math.cos(angle) * inner).toFixed(1),
      y1: (pt.y + Math.sin(angle) * inner).toFixed(1),
      x2: (pt.x + Math.cos(angle) * outer).toFixed(1),
      y2: (pt.y + Math.sin(angle) * outer).toFixed(1),
      stroke: i % 2 === 0 ? colors[0] : colors[1],
      "stroke-width": dmgWeight >= 25 ? 3.6 : 2.5,
      "stroke-linecap": "round"
    }, 280));
  }
  ctx.addVfxNode(g, 320);
}

/**
 * Spawns flying masonry debris chunks whenever a Wall shatters!
 */
export function spawnWallDebris(pt, ctx) {
  if (!pt || ctx.prefersReducedMotion()) return;
  const g = ctx.svgEl("g", { class: "vfx-wall-debris" }, 380);
  const dirs = [
    [-0.45, -0.55], [0.42, -0.5], [-0.55, -0.1],
    [0.55, -0.15], [-0.32, 0.35], [0.36, 0.38]
  ];
  dirs.forEach(([dx, dy], idx) => {
    const x = pt.x + dx * pt.size * 0.9;
    const y = pt.y + dy * pt.size * 0.9;
    const w = 6 + (idx % 3) * 3;
    const h = 5 + ((idx + 1) % 2) * 3;
    g.appendChild(ctx.svgEl("rect", {
      x: (x - w / 2).toFixed(1),
      y: (y - h / 2).toFixed(1),
      width: w, height: h, rx: 1.5,
      fill: idx % 2 === 0 ? "#8d867a" : "#c7b89c",
      stroke: "#26211c", "stroke-width": 1.3
    }, 360));
  });
  ctx.addVfxNode(g, 400);
}

/**
 * Fires a high-speed overflow energy streak from the impacted column straight into
 * the Enemy or Player Commander portrait, with portrait recoil + floating damage!
 */
export function playHeroOverflowBeam(srcPt, targetIsPlayerHero, heroDmg, colors, ctx) {
  if (!srcPt || !heroDmg || heroDmg <= 0 || ctx.prefersReducedMotion()) return;
  const portraitEl = $(targetIsPlayerHero ? "hero-south-portrait" : "hero-north-portrait");
  const dstPt = getStageElCenter(portraitEl);
  if (!dstPt) return;

  const midX = (srcPt.x + dstPt.x) / 2;
  const midY = (srcPt.y + dstPt.y) / 2 + (targetIsPlayerHero ? 26 : -26);
  const d = `M ${srcPt.x.toFixed(1)} ${srcPt.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${dstPt.x.toFixed(1)} ${dstPt.y.toFixed(1)}`;

  ctx.addVfxNode(ctx.svgEl("path", {
    d, class: "vfx-hero-beam", stroke: colors[0], "stroke-width": heroDmg >= 15 ? 7 : 4.5
  }, 340), 370);
  ctx.addVfxNode(ctx.svgEl("path", {
    d, class: "vfx-hero-beam", stroke: colors[1], "stroke-width": heroDmg >= 15 ? 3 : 2
  }, 340), 370);

  // Recoil pulse on Commander bust + floating damage badge over the portrait!
  setTimeout(() => {
    ctx.triggerClassPulse(portraitEl, "anim-portrait-hit", 340);
    spawnImpactSparks({ x: dstPt.x, y: dstPt.y, size: 54 }, colors, heroDmg, ctx);
    const stage = $("battlefield-stage");
    if (stage) {
      const badge = document.createElement("span");
      badge.className = "board-callout callout-dmg vfx-hero-dmg-tag";
      badge.textContent = `-${heroDmg}`;
      badge.style.left = `${dstPt.x.toFixed(1)}px`;
      badge.style.top = `${(dstPt.y - 12).toFixed(1)}px`;
      stage.appendChild(badge);
      setTimeout(() => badge.remove(), Math.round(920 * ctx.speedFactor()));
    }
  }, Math.round(115 * ctx.speedFactor()));
}

/**
 * Unified, bidirectional attack VFX for ALL 60 units + static enemies (both Player & Enemy AI!).
 */
export async function playUnitAttackVfx(opts, ctx) {
  if (ctx.prefersReducedMotion()) return;
  const layer = $("vfx-layer");
  if (!layer || !document.createElementNS) return;

  const {
    isEnemy = false,
    typeId,
    srcRow = 0,
    srcCol = 0,
    impacts = [],
    dmg = 12,
    fusionCount = 1,
    linkCount = 0,
    arcedWall = false,
    linkedHeads = [],
    firebreathRow = -1,
    wallShatterCells = [],
    snipedCells = [],
    healed = 0,
    fortifiedWallCells = [],
    myRunId
  } = opts;

  const srcGrid = $(isEnemy ? "enemy-grid" : "player-grid");
  const dstGrid = $(isEnemy ? "player-grid" : "enemy-grid");
  const def = getUnitDef(typeId, ctx.getState()?.customUnits);
  const colors = getColorsForUnit(def, isEnemy);
  const colColor = def?.color || "R";
  const tier = def?.tier || (isEnemy ? "enemy" : "core");
  const projCount = Math.min(3, Math.max(1, (fusionCount || 1) + (linkCount > 0 ? 1 : 0)));
  const scaleMult = dmg >= 30 ? 1.28 : dmg >= 18 ? 1.12 : 1;

  // 1. Link tether flash before launch (for any Link Mastery unit!)
  if (def?.trait === "link_mastery" && linkedHeads?.length) {
    const src = ctx.getStageCellCenter(srcGrid, srcRow, srcCol);
    if (src) {
      linkedHeads.forEach((h) => {
        const dst = ctx.getStageCellCenter(srcGrid, h.r, h.c);
        if (!dst) return;
        ctx.addVfxNode(ctx.svgEl("line", {
          x1: src.x, y1: src.y, x2: dst.x, y2: dst.y, class: "vfx-tether"
        }, 200), 220);
      });
      await ctx.delay(95, myRunId);
      if (myRunId !== ctx.getAnimRunId()) return;
    }
  }

  // 2. Front-row Firebreath / Earthshaker / Starfall / Solar Flare horizontal wave
  if (firebreathRow >= 0) {
    const leftPt = ctx.getStageCellCenter(dstGrid, firebreathRow, 0);
    const rightPt = ctx.getStageCellCenter(dstGrid, firebreathRow, COLS - 1);
    if (leftPt && rightPt) {
      const h = leftPt.size * 0.62;
      const g = ctx.svgEl("g", { class: "vfx-flame-wave" }, 320);
      const x0 = leftPt.x - leftPt.size * 0.45;
      const w = (rightPt.x - leftPt.x) + leftPt.size * 0.9;
      const y0 = leftPt.y - h / 2;
      g.appendChild(ctx.svgEl("rect", { x: x0, y: y0, width: w, height: h, rx: h / 2, fill: colors[0], opacity: 0.58 }, 320));
      g.appendChild(ctx.svgEl("rect", { x: x0 + 6, y: y0 + h * 0.22, width: Math.max(10, w - 12), height: h * 0.56, rx: h * 0.28, fill: colors[1], opacity: 0.88 }, 320));
      for (let i = 0; i < 6; i++) {
        const ex = x0 + (w * (i + 0.5)) / 6;
        const ey = leftPt.y + (i % 2 === 0 ? -h * 0.25 : h * 0.22);
        g.appendChild(ctx.svgEl("circle", { cx: ex, cy: ey, r: 4, fill: "#fff7cc" }, 320));
      }
      ctx.addVfxNode(g, 350);
      await ctx.delay(100, myRunId);
      if (myRunId !== ctx.getAnimRunId()) return;
    }
  }

  // 3. Per-lane attack VFX (physical charge dash for melee, multi-projectile for ranged, dramatic arcs/slashes)
  const ranged = isRangedUnit(def);
  let dashedOnce = false;

  for (const imp of impacts) {
    const src = ctx.getStageCellCenter(srcGrid, srcRow, imp.c);
    const dst = ctx.getStageCellCenter(dstGrid, imp.r, imp.c);
    if (!src || !dst) continue;
    const sz = dst.size;

    // Physical lane-dash charge across the Battle Line for Core & Elite melee units!
    if (!ranged && tier !== "champion" && !dashedOnce) {
      dashedOnce = true;
      playMeleeChargeDash(srcGrid, srcRow, srcCol, dst, isEnemy, colors, ctx);
    }

    if (ranged) {
      // Multi-projectile staggered volley (1x = 1 shot, Fused/Linked = 2-3 shots!)
      const isArc = arcedWall || isTrueIndirectTrait(def?.trait);
      const isMagic = def?.tier === "elite" || def?.faction === "arcane" || isTrueIndirectTrait(def?.trait);
      for (let p = 0; p < projCount; p++) {
        const offset = (p - (projCount - 1) / 2) * (sz * 0.14);
        const curveSide = (p % 2 === 0 ? 1 : -1) * sz * (isArc ? 0.38 : 0.06);
        const pathStr = isArc
          ? `M ${(src.x + offset).toFixed(1)} ${src.y.toFixed(1)} Q ${((src.x + dst.x) / 2 + curveSide).toFixed(1)} ${((src.y + dst.y) / 2 + (isEnemy ? 20 : -24)).toFixed(1)} ${(dst.x + offset * 0.5).toFixed(1)} ${dst.y.toFixed(1)}`
          : `M ${(src.x + offset).toFixed(1)} ${src.y.toFixed(1)} L ${(dst.x + offset * 0.5).toFixed(1)} ${dst.y.toFixed(1)}`;
        const pDelay = Math.round(p * 42 * ctx.speedFactor());
        setTimeout(() => {
          ctx.addVfxNode(ctx.svgEl("path", {
            d: pathStr, class: "vfx-arc-trail",
            stroke: colors[0], "stroke-width": isMagic ? 3.8 : 2.5,
            "stroke-dasharray": isMagic ? "" : "6 4", opacity: 0.85
          }, 300), 330);
          const proj = ctx.svgEl("g", { class: "vfx-arc-proj" }, 290);
          proj.style.offsetPath = `path("${pathStr}")`;
          if (isMagic) {
            proj.appendChild(ctx.svgEl("circle", { cx: 0, cy: 0, r: 7.5, fill: colors[0], opacity: 0.78 }, 290));
            proj.appendChild(ctx.svgEl("circle", { cx: 0, cy: 0, r: 3.8, fill: "#ffffff" }, 290));
          } else {
            proj.appendChild(ctx.svgEl("polygon", {
              points: "11,0 -8,-4 -4,0 -8,4",
              fill: colors[1], stroke: colors[0], "stroke-width": 1.6
            }, 290));
          }
          ctx.addVfxNode(proj, 320);
        }, pDelay);
      }
    } else if (colColor === "G") {
      // Swift emerald piercing thrust / wind-streak swoop
      if (tier === "elite") {
        const dx = sz * 0.28;
        const d1 = `M ${src.x - dx} ${src.y} Q ${src.x + dx} ${(src.y + dst.y) / 2} ${dst.x - dx * 0.4} ${dst.y}`;
        const d2 = `M ${src.x} ${src.y} Q ${src.x - dx * 0.8} ${(src.y + dst.y) / 2} ${dst.x} ${dst.y}`;
        const d3 = `M ${src.x + dx} ${src.y} Q ${src.x + dx * 1.1} ${(src.y + dst.y) / 2} ${dst.x + dx * 0.4} ${dst.y}`;
        ctx.addVfxNode(ctx.svgEl("path", { d: d1, class: "vfx-wind", stroke: colors[0], "stroke-width": 5 * scaleMult }, 260), 290);
        ctx.addVfxNode(ctx.svgEl("path", { d: d2, class: "vfx-wind", stroke: colors[1], "stroke-width": 3.2 * scaleMult }, 260), 290);
        ctx.addVfxNode(ctx.svgEl("path", { d: d3, class: "vfx-wind", stroke: colors[0], "stroke-width": 4.2 * scaleMult }, 260), 290);
      } else {
        const d = `M ${src.x} ${src.y} L ${dst.x} ${dst.y}`;
        ctx.addVfxNode(ctx.svgEl("path", { d, class: "vfx-thrust", stroke: colors[0], "stroke-width": 7 * scaleMult }, 250), 280);
        ctx.addVfxNode(ctx.svgEl("path", { d, class: "vfx-thrust", stroke: colors[1], "stroke-width": 2.8 * scaleMult }, 250), 280);
      }
    } else if (colColor === "B" && tier === "champion") {
      // Twin sky-lances arcing onto both lanes
      const topY = isEnemy ? Math.min(dst.y + sz * 2.2, dst.y + 120) : Math.max(4, dst.y - sz * 2.2);
      const g = ctx.svgEl("g", { class: "vfx-sky-lance" }, 310);
      g.appendChild(ctx.svgEl("line", { x1: dst.x, y1: topY, x2: dst.x, y2: dst.y, stroke: colors[0], "stroke-width": 7.5, "stroke-linecap": "round" }, 310));
      g.appendChild(ctx.svgEl("line", { x1: dst.x, y1: topY, x2: dst.x, y2: dst.y, stroke: colors[1], "stroke-width": 3.2, "stroke-linecap": "round" }, 310));
      ctx.addVfxNode(g, 340);
    } else {
      // Heavy melee slash / double cleave scaled by tier & fusion weight!
      const arcFlip = isEnemy ? 1 : -1;
      const r1 = sz * (tier === "core" || tier === "enemy" ? 0.56 : 0.74) * scaleMult;
      const d1 = `M ${dst.x - r1} ${dst.y - arcFlip * r1 * 0.38} Q ${dst.x} ${dst.y + arcFlip * r1 * 1.15} ${dst.x + r1} ${dst.y - arcFlip * r1 * 0.38}`;
      ctx.addVfxNode(ctx.svgEl("path", { d: d1, class: "vfx-slash", stroke: colors[0], "stroke-width": (tier === "core" ? 7 : 8.5) * scaleMult }, 270), 300);
      ctx.addVfxNode(ctx.svgEl("path", { d: d1, class: "vfx-slash", stroke: colors[1], "stroke-width": 3 * scaleMult }, 270), 300);
      if (tier === "elite" || tier === "champion" || fusionCount > 1) {
        const r2 = r1 * 0.72;
        const d2 = `M ${dst.x - r2} ${dst.y - arcFlip * r2 * 0.55} Q ${dst.x} ${dst.y + arcFlip * r2 * 0.8} ${dst.x + r2} ${dst.y - arcFlip * r2 * 0.55}`;
        ctx.addVfxNode(ctx.svgEl("path", { d: d2, class: "vfx-slash", stroke: colors[1], "stroke-width": 4.2 }, 300), 330);
      }
      if (dmg >= 12) ctx.triggerClassPulse(dstGrid, dmg >= 28 ? "vfx-heavy-shake" : "vfx-micro-shake", 240);
    }

    // Radial impact sparks timed right as the dash/projectile lands!
    setTimeout(() => {
      spawnImpactSparks(dst, colors, dmg, ctx);
    }, Math.round((ranged ? 130 : 105) * ctx.speedFactor()));
  }

  // 4. Trait-specific impact highlights (Shieldbreaker 1.5x, Snipe +1T, Heal, Fortify Walls)
  if (wallShatterCells?.length) {
    wallShatterCells.forEach((wc) => {
      const pt = ctx.getStageCellCenter(dstGrid, wc.r, wc.c);
      if (!pt) return;
      spawnImpactSparks(pt, ["#ff9b26", "#ffe896"], 32, ctx);
      ctx.spawnCallout(dstGrid, wc.r, wc.c, "1.5×", "gold");
    });
  }

  if (snipedCells?.length) {
    snipedCells.forEach((sc) => {
      const pt = ctx.getStageCellCenter(dstGrid, sc.r, sc.c);
      if (pt) {
        const g = ctx.svgEl("g", { class: "vfx-frost-ring" }, 320);
        g.appendChild(ctx.svgEl("circle", { cx: pt.x, cy: pt.y, r: pt.size * 0.42, stroke: "#62caff", "stroke-width": 4 }, 320));
        g.appendChild(ctx.svgEl("circle", { cx: pt.x, cy: pt.y, r: pt.size * 0.26, stroke: "#d9f4ff", "stroke-width": 2, "stroke-dasharray": "4 3" }, 320));
        ctx.addVfxNode(g, 350);
      }
      ctx.spawnCallout(dstGrid, sc.r, sc.c, "+1⏳", "blue");
    });
  }

  if (healed > 0 && ctx.getState()?.mode === "battle") {
    ctx.triggerClassPulse($(isEnemy ? "enemy-hp-wrap" : "player-hp-wrap"), "vfx-heal-shimmer", 400);
  }

  if (fortifiedWallCells?.length) {
    fortifiedWallCells.forEach((wc) => {
      const unitEl = ctx.getCellEl(srcGrid, wc.r, wc.c)?.querySelector(".unit");
      ctx.triggerClassPulse(unitEl, "vfx-wall-glow", 380);
      ctx.spawnCallout(srcGrid, wc.r, wc.c, "+5", "green");
    });
  }
}
