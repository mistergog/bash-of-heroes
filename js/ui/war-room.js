// War Room Modal Renderer (Commander, Opponent, 9-Unit Army Roster, Hero Spell & Artifact)
import { UNIT_TYPES, ARTIFACTS, HERO_SPELLS, FACTIONS, COMMANDERS, getCommander, normalizeLoadout } from "../units.js";
import { setBattleArtifact, setHeroSpell, setPlayerLoadout, setPlayerCommander, setEnemyCommander } from "../engine.js";
import * as sfx from "../sfx.js";
import {
  COLOR_SHAPES, SPELL_ICON_FILES, hasOwn,
  getArtSrc, getHudAssetPath, getCommanderPortraitFile, setImgWithFallback
} from "./art-helpers.js";

const $ = (id) => document.getElementById(id);

export function isWarRoomEditable(snapshot, historyLength) {
  return snapshot?.mode === "battle"
    && !snapshot.outcome
    && !snapshot.gauntletRound
    && !snapshot.lockedLoadout
    && (snapshot.turn || 1) === 1
    && historyLength === 0;
}

export function renderWarRoomModal(snapshot, ctx) {
  const modal = $("war-room-modal");
  if (!modal || !ctx.isWarRoomOpen()) return;

  const artStyle = ctx.getArtStyle();
  const isBattle = snapshot.mode === "battle";
  const isSkirmish = isBattle && Boolean(snapshot.aiEnabled);
  const editable = isWarRoomEditable(snapshot, ctx.getHistoryLength());
  const activeCmd = getCommander(snapshot.playerCommander, snapshot.playerFaction || "south");
  const viewedCmd = editable
    ? activeCmd
    : getCommander(ctx.getPreviewCmdId() || activeCmd.id, activeCmd.faction);

  const statusPill = $("war-room-status-pill");
  if (statusPill) {
    statusPill.textContent = editable
      ? "Turn 1 · Editable"
      : isBattle
        ? "Battle Underway · Codex View"
        : "1-Turn Puzzle · Codex View";
    statusPill.classList.toggle("is-locked", !editable);
  }
  const lockNote = $("war-room-lock-note");
  if (lockNote) {
    lockNote.textContent = editable
      ? "Click any Commander to lead this battle with their faction units & signature wall trait."
      : isBattle
        ? "Commanders & gear lock after Move 1 (Reset to switch). Click any Commander card below to inspect their units."
        : "1-Turn Puzzles use fixed squads. Click any Commander card below to browse all 4 factions & unit abilities.";
  }

  // 1. Commander cards (4 commanders)
  const cmdGrid = $("war-room-commanders");
  if (cmdGrid) {
    cmdGrid.innerHTML = "";
    Object.values(COMMANDERS).forEach((cmd) => {
      const card = document.createElement("button");
      card.type = "button";
      const isSelected = editable ? cmd.id === activeCmd.id : cmd.id === viewedCmd.id;
      card.className = `wr-cmd-card${isSelected ? " is-selected" : ""}`;
      card.setAttribute("aria-pressed", String(isSelected));

      const top = document.createElement("div");
      top.className = "wr-cmd-top";
      const img = document.createElement("img");
      img.className = "wr-cmd-portrait";
      img.alt = cmd.name;
      const pFile = getCommanderPortraitFile(cmd.id, "south");
      setImgWithFallback(img, getHudAssetPath(pFile, artStyle), `assets/art/chiaroscuro/hud/${pFile}`);
      top.appendChild(img);

      const meta = document.createElement("div");
      meta.className = "wr-cmd-meta";
      const nm = document.createElement("div");
      nm.className = "wr-cmd-name";
      nm.textContent = cmd.name;
      const fac = document.createElement("div");
      fac.className = "wr-cmd-faction";
      fac.textContent = FACTIONS[cmd.faction]?.name || cmd.faction;
      meta.appendChild(nm);
      meta.appendChild(fac);
      top.appendChild(meta);
      card.appendChild(top);

      const wallPill = document.createElement("div");
      wallPill.className = "wr-cmd-wall-pill";
      wallPill.textContent = `🛡 ${cmd.wallName} · ${cmd.wallTraitLabel}`;
      card.appendChild(wallPill);

      const desc = document.createElement("p");
      desc.className = "wr-cmd-desc";
      desc.textContent = cmd.wallTraitDesc;
      card.appendChild(desc);

      card.addEventListener("click", () => {
        sfx.playSelect();
        if (editable) {
          const st = ctx.getState();
          const cur = ctx.getCurrentPuzzle();
          setPlayerCommander(st, cmd.id);
          setPlayerCommander(cur, cmd.id);
          if (cmd.defaultSpellId && hasOwn(HERO_SPELLS, cmd.defaultSpellId)) {
            setHeroSpell(st, cmd.defaultSpellId);
            setHeroSpell(cur, cmd.defaultSpellId);
          }
          ctx.setPreviewCmdId(cmd.id);
          ctx.logEvent(`Commander: ${cmd.name} — ${cmd.wallName} (${cmd.wallTraitLabel}: ${cmd.wallTraitDesc})`);
          ctx.refreshHeroXpUI();
          ctx.render();
          renderWarRoomModal(st, ctx);
        } else {
          ctx.setPreviewCmdId(cmd.id);
          renderWarRoomModal(ctx.getState(), ctx);
        }
      });

      cmdGrid.appendChild(card);
    });
  }

  // 2. Skirmish Opponent Commander switcher
  const enemySec = $("war-room-enemy-section");
  const enemyRow = $("war-room-enemy-commanders");
  if (enemySec && enemyRow) {
    enemySec.classList.toggle("hidden", !isSkirmish);
    if (isSkirmish) {
      const eCmd = getCommander(snapshot.enemyCommander, snapshot.enemyFaction || "north");
      enemyRow.innerHTML = "";
      Object.values(COMMANDERS).forEach((cmd) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `wr-enemy-chip${cmd.id === eCmd.id ? " is-selected" : ""}`;
        chip.disabled = !editable;
        const img = document.createElement("img");
        img.alt = "";
        const nFile = getCommanderPortraitFile(cmd.id, "north");
        setImgWithFallback(img, getHudAssetPath(nFile, artStyle), `assets/art/chiaroscuro/hud/${nFile}`);
        const span = document.createElement("span");
        span.textContent = `${cmd.name} (${FACTIONS[cmd.faction]?.name || cmd.faction})`;
        chip.appendChild(img);
        chip.appendChild(span);
        chip.addEventListener("click", () => {
          if (!editable) return;
          sfx.playSelect();
          const st = ctx.getState();
          setEnemyCommander(st, cmd.id);
          setEnemyCommander(ctx.getCurrentPuzzle(), cmd.id);
          ctx.logEvent(`Opponent Commander: ${cmd.name} (${FACTIONS[cmd.faction]?.name || cmd.faction})`);
          ctx.render();
          renderWarRoomModal(st, ctx);
        });
        enemyRow.appendChild(chip);
      });
    }
  }

  // 3. Active Army Roster (9 units)
  const facObj = hasOwn(FACTIONS, viewedCmd.faction) ? FACTIONS[viewedCmd.faction] : FACTIONS.south;
  const ld = (viewedCmd.faction === snapshot.playerFaction)
    ? normalizeLoadout(snapshot.playerLoadout, viewedCmd.faction)
    : normalizeLoadout(null, viewedCmd.faction);
  const hasVariants = ["R", "B", "G"].some((c) => facObj.elitesByColor[c].length > 1 || facObj.championsByColor[c].length > 1);
  if ($("war-room-roster-title")) {
    $("war-room-roster-title").textContent = `${facObj.name} Army Roster (9 Units)`;
  }
  if ($("war-room-roster-hint")) {
    $("war-room-roster-hint").textContent = (editable && hasVariants)
      ? "Click ⇄ Swap Variant on Elites or Champions to customize your Turn-1 squad."
      : `${viewedCmd.name}'s 3 Core, 3 Elite & 3 Champion formations.`;
  }

  const rosterEl = $("war-room-roster");
  if (rosterEl) {
    rosterEl.innerHTML = "";
    const slots = [
      ...facObj.core.map((id) => ({ id, tier: "core", color: UNIT_TYPES[id].color, variants: [id] })),
      ...["R", "B", "G"].map((col) => ({ id: ld.elites[col], tier: "elite", color: col, variants: facObj.elitesByColor[col] })),
      ...["R", "B", "G"].map((col) => ({ id: ld.champions[col], tier: "champion", color: col, variants: facObj.championsByColor[col] }))
    ];
    for (const slot of slots) {
      const def = UNIT_TYPES[slot.id];
      if (!def) continue;
      const card = document.createElement("div");
      card.className = `wr-unit-card color-${def.color}`;

      const thumbWrap = document.createElement("div");
      thumbWrap.className = `wr-unit-thumb-wrap${def.h === 2 && def.w === 1 ? " is-tall" : ""}`;
      const artSrc = getArtSrc(artStyle, { typeId: def.id, state: "idle" }, false, snapshot);
      if (artSrc) {
        const img = document.createElement("img");
        img.className = "wr-unit-thumb";
        img.alt = def.name;
        const fbSrc = getArtSrc("chiaroscuro", { typeId: def.id, state: "idle" }, false, snapshot);
        img.onerror = () => {
          if (!img.dataset.triedFallback && fbSrc && img.src !== fbSrc && !img.src.endsWith(fbSrc)) {
            img.dataset.triedFallback = "1";
            img.src = fbSrc;
            return;
          }
          img.remove();
          const svgSpan = document.createElement("span");
          svgSpan.className = "wr-unit-svg";
          svgSpan.innerHTML = def.svg;
          thumbWrap.appendChild(svgSpan);
        };
        img.src = artSrc;
        thumbWrap.appendChild(img);
      } else {
        const svgSpan = document.createElement("span");
        svgSpan.className = "wr-unit-svg";
        svgSpan.innerHTML = def.svg;
        thumbWrap.appendChild(svgSpan);
      }
      card.appendChild(thumbWrap);

      const info = document.createElement("div");
      info.className = "wr-unit-info";

      const head = document.createElement("div");
      head.className = "wr-unit-head";
      const nm = document.createElement("span");
      nm.className = "wr-unit-name";
      nm.textContent = `${COLOR_SHAPES[def.color] || ""} ${def.name}`;
      const tierTag = document.createElement("span");
      tierTag.className = "wr-unit-tier";
      tierTag.textContent = def.tier === "champion" ? "★★ 2×2" : def.tier === "elite" ? "★ 1×2" : "Core";
      head.appendChild(nm);
      head.appendChild(tierTag);
      info.appendChild(head);

      const stats = document.createElement("div");
      stats.className = "wr-unit-stats";
      stats.textContent = `${def.baseDmg} DMG · ⏳${def.charge}T · ${def.traitLabel}`;
      info.appendChild(stats);

      const tr = document.createElement("div");
      tr.className = "wr-unit-trait";
      tr.textContent = def.traitDesc;
      info.appendChild(tr);

      if (slot.variants.length > 1) {
        const curIdx = slot.variants.indexOf(slot.id);
        const nextId = slot.variants[(curIdx + 1) % slot.variants.length];
        const nextDef = UNIT_TYPES[nextId];
        const swapBtn = document.createElement("button");
        swapBtn.type = "button";
        swapBtn.className = "wr-variant-btn";
        swapBtn.disabled = !editable;
        swapBtn.textContent = `⇄ Swap: ${nextDef.name.split(" ").slice(-1)[0]} (${nextDef.baseDmg}/${nextDef.charge}T)`;
        swapBtn.addEventListener("click", () => {
          if (!editable) return;
          sfx.playSelect();
          const st = ctx.getState();
          const nextLd = normalizeLoadout(st.playerLoadout, viewedCmd.faction);
          if (slot.tier === "elite") nextLd.elites[slot.color] = nextId;
          else if (slot.tier === "champion") nextLd.champions[slot.color] = nextId;
          setPlayerLoadout(st, nextLd);
          setPlayerLoadout(ctx.getCurrentPuzzle(), nextLd);
          ctx.logEvent(`Army Loadout: ${nextDef.name} (${nextDef.baseDmg} DMG, ${nextDef.charge}T) — ${nextDef.traitLabel}`);
          ctx.render();
          renderWarRoomModal(st, ctx);
        });
        info.appendChild(swapBtn);
      }

      card.appendChild(info);
      rosterEl.appendChild(card);
    }
  }

  // 4. Hero Spell & Battle Artifact (Battle Mode)
  const gearSec = $("war-room-gear-section");
  if (gearSec) {
    gearSec.classList.toggle("hidden", !isBattle);
    if (isBattle) {
      const spellId = hasOwn(HERO_SPELLS, snapshot.heroSpellId) ? snapshot.heroSpellId : "smite";
      const spRow = $("war-room-spells");
      if (spRow) {
        spRow.innerHTML = "";
        Object.values(HERO_SPELLS).forEach((sp) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `wr-spell-btn${sp.id === spellId ? " is-selected" : ""}`;
          btn.disabled = !editable;
          const img = document.createElement("img");
          img.className = "wr-spell-icon";
          img.alt = sp.name;
          const sf = SPELL_ICON_FILES[sp.id] || "spell_solar_smite.webp";
          setImgWithFallback(img, getHudAssetPath(sf, artStyle), `assets/art/chiaroscuro/hud/${sf}`);
          const lbl = document.createElement("span");
          lbl.textContent = sp.name;
          btn.appendChild(img);
          btn.appendChild(lbl);
          btn.addEventListener("click", () => {
            if (!editable) return;
            sfx.playSelect();
            const st = ctx.getState();
            setHeroSpell(st, sp.id);
            setHeroSpell(ctx.getCurrentPuzzle(), sp.id);
            ctx.cancelSpellAimState();
            ctx.logEvent(`Equipped Hero Spell: ${sp.name} — ${sp.desc}`);
            ctx.render();
            renderWarRoomModal(st, ctx);
          });
          spRow.appendChild(btn);
        });
      }
      if ($("war-room-spell-desc")) {
        $("war-room-spell-desc").textContent = HERO_SPELLS[spellId]?.desc || "";
      }

      const artId = hasOwn(ARTIFACTS, snapshot.artifact) ? snapshot.artifact : "none";
      const artGrid = $("war-room-artifacts");
      if (artGrid) {
        artGrid.innerHTML = "";
        Object.values(ARTIFACTS).forEach((art) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `wr-art-btn${art.id === artId ? " is-selected" : ""}`;
          btn.disabled = !editable;
          if (art.id !== "none") {
            const img = document.createElement("img");
            img.alt = "";
            setImgWithFallback(img, `assets/art/hud/artifact_${art.id}.webp`, "");
            btn.appendChild(img);
          }
          const lbl = document.createElement("span");
          lbl.textContent = art.name;
          btn.appendChild(lbl);
          btn.addEventListener("click", () => {
            if (!editable) return;
            sfx.playSelect();
            const st = ctx.getState();
            setBattleArtifact(st, art.id);
            setBattleArtifact(ctx.getCurrentPuzzle(), art.id);
            ctx.logEvent(`Equipped Artifact: ${art.name} — ${art.desc}`);
            ctx.render();
            renderWarRoomModal(st, ctx);
          });
          artGrid.appendChild(btn);
        });
      }
      if ($("war-room-artifact-desc")) {
        $("war-room-artifact-desc").textContent = ARTIFACTS[artId]?.desc || "";
      }
    }
  }

  if ($("war-room-wall-summary")) {
    $("war-room-wall-summary").textContent = `${viewedCmd.name} · ${viewedCmd.wallName} (${viewedCmd.wallTraitLabel})`;
  }
  if ($("btn-war-room-done")) {
    $("btn-war-room-done").textContent = editable ? "Enter Battle" : "Close";
  }
}
