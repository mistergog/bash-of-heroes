// Extracted Modal Renderers: PvP Handoff, Outcome Overlay, 4-Round Gauntlet, Daily + War Record, and 5-Act Campaign Picker
import { ARTIFACTS, HERO_SPELLS, FACTIONS, COMMANDERS, getCommander } from "../units.js";
import { cloneState, countEnemies, BOSS_DEFS } from "../engine.js";
import { encodePuzzle } from "../serializer.js";
import {
  GAUNTLET_TOTAL_ROUNDS, createGauntletRun, applyGauntletReward, loadGauntletWins
} from "../gauntlet.js";
import { getTodayKey, buildDailyChallenge, countDailyClears } from "../daily.js";
import { STARTER_PUZZLES, STARTER_SLUGS } from "../levels.js";
import * as sfx from "../sfx.js";
import { getHudAssetPath, getHudArtSrc, getCommanderPortraitFile, SPELL_ICON_FILES, setImgWithFallback } from "./art-helpers.js";

const $ = (id) => document.getElementById(id);

export const CAMPAIGN_ACTS = [
  { id: 0, short: "Act I", name: "Act I — Fundamentals", subtitle: "Core formations, walls, links, fusion & free deletes", start: 0, end: 11 },
  { id: 1, short: "Act II", name: "Act II — Elites & Relics", subtitle: "Multi-tile Elites, Champions, Battle Mode & Artifacts", start: 12, end: 23 },
  { id: 2, short: "Act III", name: "Act III — Factions & Variants", subtitle: "All 4 Commanders, wall traits & variant showcase drills", start: 24, end: 37 },
  { id: 3, short: "Act IV", name: "Act IV — Skirmish Arena", subtitle: "Full tactical AI duels from Casual to Grandmaster", start: 38, end: 45 },
  { id: 4, short: "Act V", name: "Act V — Desperation & Master", subtitle: "8 mandatory Commander-ability puzzles + Master Tactics challenges", start: 46, end: 55 },
  { id: 5, short: "Act VI", name: "Act VI — Bosses & Grandmaster", subtitle: "4 asymmetric Boss Fights + Grandmaster combo & relic trials", start: 56, end: 61 },
  { id: 6, short: "Act VII", name: "Act VII — Special Trials & Maps", subtitle: "6 Clash-of-Heroes conditional battles, patrols, conduits & altered maps", start: 62, end: 67 }
];

export function getActForStageIndex(idx) {
  if (idx == null || idx < 0) return 0;
  const found = CAMPAIGN_ACTS.find((a) => idx >= a.start && idx <= a.end);
  return found ? found.id : 0;
}

export async function copyTextToClipboard(text) {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {}
  if (!copied && typeof document !== "undefined" && typeof document.execCommand === "function") {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand("copy");
      ta.remove();
    } catch {}
  }
  return copied;
}

export async function openPvpHandoffModal(nextState, ctx) {
  const modal = $("pvp-handoff-modal");
  if (!modal || !nextState) return;
  ctx.setPvpHandoffState(true, cloneState(nextState));
  const code = encodePuzzle(nextState);
  const url = `${location.origin}${location.pathname}#p=${code}`;
  try {
    window.history?.replaceState?.(null, "", `#p=${code}`);
  } catch {}
  const nextSeat = nextState.activePlayer === 2 ? 2 : 1;
  const isOver = Boolean(nextState.outcome);
  if ($("pvp-handoff-title")) {
    $("pvp-handoff-title").textContent = isOver
      ? "🏆 Match Over — Send Final Link"
      : `🔗 Turn Complete — Send to Player ${nextSeat}`;
  }
  if ($("pvp-handoff-badge")) {
    $("pvp-handoff-badge").textContent = isOver
      ? "Match Complete"
      : `Turn ${nextState.turn || 1} · P${nextSeat}'s Turn`;
  }
  if ($("pvp-handoff-subtitle")) {
    $("pvp-handoff-subtitle").textContent = isOver
      ? "Send this final link so your opponent can view the deciding blow!"
      : `Send this link to Player ${nextSeat}. When they open it, the board flips automatically to their perspective!`;
  }
  const listEl = $("pvp-recap-list");
  if (listEl) {
    listEl.innerHTML = "";
    const items = nextState.lastTurnSummary?.length ? nextState.lastTurnSummary : ["Turn completed."];
    for (const line of items) {
      const li = document.createElement("li");
      li.textContent = line;
      listEl.appendChild(li);
    }
  }
  const inputEl = $("pvp-link-input");
  if (inputEl) inputEl.value = url;
  const hotseatBtn = $("btn-pvp-hotseat");
  if (hotseatBtn) {
    hotseatBtn.textContent = isOver ? "👀 View Opponent's Board" : `🪑 Pass Device to Player ${nextSeat} (Hotseat)`;
  }
  modal.classList.remove("hidden");
  const copied = await copyTextToClipboard(url);
  if ($("pvp-copy-status")) {
    $("pvp-copy-status").textContent = copied
      ? "✓ Turn link auto-copied to clipboard!"
      : "Copy the link above and send it to your opponent.";
  }
}

export function renderOutcomeOverlay(snapshot, hasNext, ctx) {
  const overlay = $("outcome-overlay");
  const card = $("outcome-card");
  if (!overlay || !card) return;
  const shouldShow = ctx.getMode() === "play"
    && (snapshot.outcome === "victory" || snapshot.outcome === "defeat")
    && !ctx.isOutcomeDismissed()
    && !ctx.isPvpHandoffOpen()
    && ctx.getActiveAnimKind() !== "combat";
  overlay.classList.toggle("hidden", !shouldShow);
  if (!shouldShow) return;

  const isVictory = snapshot.outcome === "victory";
  const isBattle = snapshot.mode === "battle";
  const isSymmetric = isBattle && Boolean(snapshot.aiEnabled || snapshot.pvpEnabled);
  card.classList.toggle("is-victory", isVictory);
  card.classList.toggle("is-defeat", !isVictory);

  const pCmd = getCommander(snapshot.playerCommander, snapshot.playerFaction || "south");
  const eCmd = getCommander(snapshot.enemyCommander, snapshot.enemyFaction || "north");
  const showEnemyPortrait = !isVictory && isSymmetric;
  const portraitWrap = $("outcome-portrait-wrap");
  const portraitImg = $("outcome-portrait-img");
  if (portraitWrap) portraitWrap.classList.toggle("is-fallen", !isVictory && !showEnemyPortrait);
  if (portraitImg) {
    const side = showEnemyPortrait ? "north" : "south";
    const cmd = showEnemyPortrait ? eCmd : pCmd;
    const pFile = getCommanderPortraitFile(cmd.id, side);
    portraitImg.alt = cmd.name;
    setImgWithFallback(portraitImg, getHudAssetPath(pFile, ctx.getArtStyle()), `assets/art/chiaroscuro/hud/${pFile}`);
  }

  if ($("outcome-kicker")) {
    $("outcome-kicker").textContent = isVictory
      ? (snapshot.pvpEnabled ? `Player ${snapshot.activePlayer === 2 ? 2 : 1} Triumphs` : `${pCmd.name} Triumphs`)
      : (showEnemyPortrait ? `${eCmd.name} Claims the Field` : `${pCmd.name} Overwhelmed`);
  }
  if ($("outcome-title")) {
    $("outcome-title").textContent = isVictory ? "⚔ VICTORY ⚔" : "💀 DEFEAT";
  }
  if ($("outcome-subtitle")) {
    const cleanSub = (ctx.getLastOutcomeSubtitle() || "")
      .replace(/^VICTORY!\s*/i, "")
      .replace(/^DEFEAT!\s*/i, "")
      .trim();
    $("outcome-subtitle").textContent = cleanSub
      || (isVictory ? "The battlefield is yours!" : "Your Hero has fallen. Regroup and strike back!");
  }

  const xpPill = $("outcome-xp-pill");
  if (xpPill) {
    const note = ctx.getLastVictoryXpNote();
    const showXp = isVictory && Boolean(note);
    xpPill.classList.toggle("hidden", !showXp);
    if (showXp) xpPill.textContent = `⭐ ${note}`;
  }

  const statsEl = $("outcome-stats");
  if (statsEl) {
    statsEl.innerHTML = "";
    const statItems = isBattle
      ? [
        ["Turn", String(snapshot.turn || 1)],
        ["Your HP", `${Math.max(0, snapshot.playerHp ?? 0)}/${snapshot.playerMaxHp || 50}`],
        [isSymmetric ? "Rival HP" : "Enemy HP", `${Math.max(0, snapshot.enemyHp ?? 0)}/${snapshot.enemyMaxHp || 50}`]
      ]
      : [
        ["Stage", snapshot.title ? snapshot.title.split(".")[0] : "Puzzle"],
        ["Moves Left", String(snapshot.moves ?? 0)],
        ["Enemies Left", String(countEnemies(snapshot.enemy))]
      ];
    for (const [lbl, val] of statItems) {
      const box = document.createElement("div");
      box.className = "outcome-stat-box";
      const lSpan = document.createElement("span");
      lSpan.className = "outcome-stat-label";
      lSpan.textContent = lbl;
      const vSpan = document.createElement("span");
      vSpan.className = "outcome-stat-val";
      vSpan.textContent = val;
      box.appendChild(lSpan);
      box.appendChild(vSpan);
      statsEl.appendChild(box);
    }
  }

  const run = ctx.getActiveGauntletRun();
  const showGauntletReward = isVictory && snapshot.gauntletRound > 0 && run?.status === "reward";
  const gBtn = $("btn-outcome-gauntlet-reward");
  if (gBtn) {
    gBtn.classList.toggle("hidden", !showGauntletReward);
    if (showGauntletReward) {
      gBtn.textContent = `🏆 Claim Reward & Round ${(snapshot.gauntletRound || 1) + 1} →`;
    }
  }
  $("btn-outcome-next")?.classList.toggle("hidden", !(isVictory && hasNext && !showGauntletReward));
  if ($("btn-outcome-retry")) {
    $("btn-outcome-retry").textContent = isVictory ? "↻ Play Again" : "↻ Retry Stage";
  }
  $("btn-outcome-undo")?.classList.toggle("hidden", !(!isVictory && ctx.getHistoryLength() > 0 && !snapshot.pvpEnabled));
  $("btn-outcome-pvp-link")?.classList.toggle("hidden", !snapshot.pvpEnabled);
}

export function renderGauntletModal(ctx) {
  const modal = $("gauntlet-modal");
  if (!modal || !ctx.isGauntletModalOpen()) return;
  const artStyle = ctx.getArtStyle();
  const wins = loadGauntletWins();
  if ($("gauntlet-wins-pill")) {
    $("gauntlet-wins-pill").textContent = `${wins} Gauntlet ${wins === 1 ? "Win" : "Wins"}`;
  }

  const run = ctx.getActiveGauntletRun();
  const isReward = Boolean(run && run.status === "reward" && run.pendingRewards?.length);
  const isResumable = Boolean(run && (run.status === "active" || run.status === "reward"));

  $("gauntlet-start-view")?.classList.toggle("hidden", isReward);
  $("gauntlet-reward-view")?.classList.toggle("hidden", !isReward);

  const stepper = $("gauntlet-stepper");
  const statusEl = $("gauntlet-run-status");
  if (stepper) {
    stepper.classList.toggle("hidden", !isResumable);
    if (isResumable) {
      stepper.innerHTML = "";
      const labels = ["Casual", "Tactician", "Diabolical", "Grandmaster"];
      for (let i = 1; i <= GAUNTLET_TOTAL_ROUNDS; i++) {
        const oppId = run.bracket?.[i - 1] || "malakor";
        const oppName = COMMANDERS[oppId]?.name?.split(" ").slice(-1)[0] || oppId;
        const done = i < run.round || (isReward && i === run.round);
        const cur = (!isReward && i === run.round) || (isReward && i === run.round + 1);
        const div = document.createElement("div");
        div.className = `g-step${done ? " is-done" : ""}${cur ? " is-current" : ""}`;
        const st = document.createElement("strong");
        st.textContent = `${done ? "✓ " : ""}Round ${i}`;
        const sp = document.createElement("span");
        sp.textContent = `vs ${oppName} (${labels[i - 1]})`;
        div.appendChild(st);
        div.appendChild(sp);
        stepper.appendChild(div);
      }
    }
  }
  if (statusEl) {
    statusEl.classList.toggle("hidden", !isResumable);
    if (isResumable) {
      const cmd = COMMANDERS[run.playerCommander] || COMMANDERS.velerie;
      const art = ARTIFACTS[run.artifact || "none"]?.name || "None";
      const sp = HERO_SPELLS[run.heroSpellId || "smite"]?.name || "Solar Smite";
      statusEl.textContent = `${cmd.name} · HP ${run.playerHp}/${run.playerMaxHp} · Spell: ${sp} · Relic: ${art} · Pool: ${run.reserves?.elites ?? 7}E / ${run.reserves?.champions ?? 3}C`;
    }
  }

  if (isReward) {
    if ($("gauntlet-reward-heading")) {
      $("gauntlet-reward-heading").textContent = `Round ${run.round} Victory! Choose 1 Spoil of War`;
    }
    const grid = $("gauntlet-rewards-grid");
    if (grid) {
      grid.innerHTML = "";
      for (const rew of run.pendingRewards) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "g-reward-card";
        const badge = document.createElement("span");
        badge.className = "g-reward-badge";
        badge.textContent = rew.badge;
        const title = document.createElement("div");
        title.className = "g-reward-title";
        title.textContent = rew.title;
        const desc = document.createElement("div");
        desc.className = "g-reward-desc";
        desc.textContent = rew.desc;
        const cta = document.createElement("div");
        cta.className = "g-reward-cta";
        cta.textContent = `Claim & Enter Round ${run.round + 1} →`;
        btn.appendChild(badge);
        btn.appendChild(title);
        btn.appendChild(desc);
        btn.appendChild(cta);
        btn.addEventListener("click", () => {
          sfx.playBonus();
          const nextRun = applyGauntletReward(run, rew.id);
          ctx.launchGauntletRound(nextRun);
        });
        grid.appendChild(btn);
      }
    }
    return;
  }

  const resumeBanner = $("gauntlet-resume-banner");
  if (resumeBanner) {
    resumeBanner.classList.toggle("hidden", !isResumable);
    if (isResumable) {
      const cmd = COMMANDERS[run.playerCommander] || COMMANDERS.velerie;
      if ($("gauntlet-resume-title")) $("gauntlet-resume-title").textContent = `Active Run: ${cmd.name} — Round ${run.round}/${GAUNTLET_TOTAL_ROUNDS}`;
      if ($("gauntlet-resume-sub")) $("gauntlet-resume-sub").textContent = `HP ${run.playerHp}/${run.playerMaxHp} · Click Resume to continue your march.`;
    }
  }
  const cmdGrid = $("gauntlet-commanders");
  if (cmdGrid) {
    cmdGrid.innerHTML = "";
    for (const cmd of Object.values(COMMANDERS)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wr-cmd-card";
      const top = document.createElement("div");
      top.className = "wr-cmd-top";
      const img = document.createElement("img");
      img.className = "wr-cmd-portrait";
      img.alt = cmd.name;
      const pFile = getCommanderPortraitFile(cmd.id, "south");
      setImgWithFallback(img, getHudAssetPath(pFile, artStyle), `assets/art/chiaroscuro/hud/${pFile}`);
      const meta = document.createElement("div");
      meta.className = "wr-cmd-meta";
      const nm = document.createElement("div");
      nm.className = "wr-cmd-name";
      nm.textContent = cmd.name;
      const sub = document.createElement("div");
      sub.className = "wr-cmd-sub";
      sub.textContent = `${FACTIONS[cmd.faction]?.name || cmd.faction} · ${HERO_SPELLS[cmd.defaultSpellId]?.name || "Solar Smite"}`;
      meta.appendChild(nm);
      meta.appendChild(sub);
      top.appendChild(img);
      top.appendChild(meta);
      const trait = document.createElement("div");
      trait.className = "wr-cmd-trait";
      trait.textContent = `🛡 ${cmd.wallTraitLabel}: ${cmd.wallTraitDesc}`;
      btn.appendChild(top);
      btn.appendChild(trait);
      btn.addEventListener("click", () => {
        sfx.playBonus();
        const fresh = createGauntletRun(cmd.id);
        ctx.launchGauntletRound(fresh);
      });
      cmdGrid.appendChild(btn);
    }
  }
}

export function renderDailyModal(ctx) {
  if (!ctx.isDailyModalOpen()) return;
  const artStyle = ctx.getArtStyle();
  const warRecord = ctx.getWarRecord();
  const dailyModalTab = ctx.getDailyModalTab();
  const dateKey = getTodayKey();
  const dailyState = buildDailyChallenge(dateKey);
  const pCmd = COMMANDERS[dailyState.playerCommander] || COMMANDERS.velerie;
  const eCmd = COMMANDERS[dailyState.enemyCommander] || COMMANDERS.malakor;
  const clearedToday = warRecord.dailyClears?.[dateKey];

  if ($("daily-date-pill")) $("daily-date-pill").textContent = dateKey;
  const tabD = $("tab-daily");
  const tabR = $("tab-record");
  if (tabD) {
    tabD.classList.toggle("is-active", dailyModalTab === "daily");
    tabD.setAttribute("aria-selected", String(dailyModalTab === "daily"));
  }
  if (tabR) {
    tabR.classList.toggle("is-active", dailyModalTab === "record");
    tabR.setAttribute("aria-selected", String(dailyModalTab === "record"));
  }
  $("daily-panel-challenge")?.classList.toggle("hidden", dailyModalTab !== "daily");
  $("daily-panel-record")?.classList.toggle("hidden", dailyModalTab !== "record");

  const card = $("daily-matchup-card");
  if (card) {
    card.innerHTML = "";
    const buildSide = (role, cmd, artId, spellId, hp, isEnemySide) => {
      const side = document.createElement("div");
      side.className = `daily-side${isEnemySide ? " is-enemy" : ""}`;
      const head = document.createElement("div");
      head.className = "daily-side-head";
      const img = document.createElement("img");
      img.className = "daily-side-portrait";
      img.alt = cmd.name;
      const pFile = getCommanderPortraitFile(cmd.id, isEnemySide ? "north" : "south");
      setImgWithFallback(img, getHudAssetPath(pFile, artStyle), `assets/art/chiaroscuro/hud/${pFile}`);
      const txt = document.createElement("div");
      const rEl = document.createElement("div");
      rEl.className = "daily-side-role";
      rEl.textContent = role;
      const nEl = document.createElement("div");
      nEl.className = "daily-side-name";
      nEl.textContent = cmd.name;
      txt.appendChild(rEl);
      txt.appendChild(nEl);
      head.appendChild(img);
      head.appendChild(txt);
      const meta = document.createElement("div");
      meta.className = "daily-side-meta";
      const artName = ARTIFACTS[artId]?.name || "None";
      const spName = HERO_SPELLS[spellId]?.name || "Solar Smite";
      meta.textContent = `${FACTIONS[cmd.faction]?.name || cmd.faction} · ${hp} HP · ⚡ ${spName} · 🏺 ${artName}`;
      side.appendChild(head);
      side.appendChild(meta);
      return side;
    };
    const diffLabel = dailyState.aiDifficulty === "diabolical" ? "Diabolical AI" : "Tactician AI";
    card.appendChild(buildSide("Your Commander", pCmd, dailyState.artifact, dailyState.heroSpellId, dailyState.playerHp, false));
    const vs = document.createElement("div");
    vs.className = "daily-vs";
    vs.textContent = `VS · ${diffLabel}`;
    card.appendChild(vs);
    card.appendChild(buildSide("Daily Opponent", eCmd, dailyState.enemyArtifact, dailyState.enemySpellId, dailyState.enemyHp, true));
  }

  const clearBanner = $("daily-clear-banner");
  if (clearBanner) {
    if (clearedToday) {
      clearBanner.classList.remove("hidden");
      clearBanner.textContent = `✅ Today's Daily Cleared in ${clearedToday.turns} Turns (${clearedToday.hpLeft} HP remaining)! Replay anytime to beat your turn record.`;
    } else {
      clearBanner.classList.add("hidden");
    }
  }
  const playBtn = $("btn-daily-play");
  if (playBtn) {
    playBtn.textContent = clearedToday ? "↻ Replay Today's Daily" : "⚔️ Play Today's Challenge";
  }

  const grid = $("war-record-grid");
  if (grid) {
    grid.innerHTML = "";
    const totalMatches = (warRecord.totalWins || 0) + (warRecord.totalLosses || 0);
    const winPct = totalMatches > 0 ? `${Math.round((warRecord.totalWins / totalMatches) * 100)}%` : "—";
    const stats = [
      ["Total Wins", String(warRecord.totalWins || 0)],
      ["Win Rate", `${winPct} (${warRecord.totalWins || 0}W–${warRecord.totalLosses || 0}L)`],
      ["Win Streak", `${warRecord.currentStreak || 0} (Best: ${warRecord.bestStreak || 0})`],
      ["Fastest Skirmish", warRecord.fastestSkirmishTurns ? `${warRecord.fastestSkirmishTurns} Turns` : "—"],
      ["Daily Clears", String(countDailyClears(warRecord))],
      ["Gauntlet Trophies", String(loadGauntletWins())]
    ];
    for (const [label, val] of stats) {
      const tile = document.createElement("div");
      tile.className = "wr-stat-tile";
      const lEl = document.createElement("span");
      lEl.className = "wr-stat-label";
      lEl.textContent = label;
      const vEl = document.createElement("span");
      vEl.className = "wr-stat-num";
      vEl.textContent = val;
      tile.appendChild(lEl);
      tile.appendChild(vEl);
      grid.appendChild(tile);
    }
  }

  const cmdBars = $("war-record-commanders");
  if (cmdBars) {
    cmdBars.innerHTML = "";
    for (const cmd of Object.values(COMMANDERS)) {
      const row = document.createElement("div");
      row.className = "wr-cmd-bar-row";
      const img = document.createElement("img");
      img.alt = cmd.name;
      const pFile = getCommanderPortraitFile(cmd.id, "south");
      setImgWithFallback(img, getHudAssetPath(pFile, artStyle), `assets/art/chiaroscuro/hud/${pFile}`);
      const info = document.createElement("div");
      info.className = "wr-cmd-bar-info";
      const nm = document.createElement("div");
      nm.className = "wr-cmd-bar-name";
      nm.textContent = cmd.name;
      const sub = document.createElement("div");
      sub.className = "wr-cmd-bar-sub";
      const w = warRecord.commanderWins?.[cmd.id] || 0;
      const g = warRecord.gauntletWinsByCommander?.[cmd.id] || 0;
      sub.textContent = `${w} ${w === 1 ? "Victory" : "Victories"} · ${g} Gauntlet ${g === 1 ? "Trophy" : "Trophies"}`;
      info.appendChild(nm);
      info.appendChild(sub);
      row.appendChild(img);
      row.appendChild(info);
      cmdBars.appendChild(row);
    }
  }
}

export function renderCampaignModal(ctx) {
  if (!ctx.isCampaignModalOpen()) return;
  const artStyle = ctx.getArtStyle();
  const completedSet = ctx.getCompletedLevels();
  const activeIdx = ctx.getActiveStarterIndex();
  const activeActId = ctx.getActiveCampaignAct();

  const totalCleared = STARTER_SLUGS.filter((slug) => completedSet.has(slug)).length;
  if ($("campaign-progress-pill")) {
    $("campaign-progress-pill").textContent = `${totalCleared}/${STARTER_PUZZLES.length} Cleared`;
  }

  const tabsEl = $("campaign-act-tabs");
  if (tabsEl) {
    tabsEl.innerHTML = "";
    for (const act of CAMPAIGN_ACTS) {
      let clearedInAct = 0;
      const count = Math.min(act.end, STARTER_PUZZLES.length - 1) - act.start + 1;
      for (let i = act.start; i <= act.end && i < STARTER_PUZZLES.length; i++) {
        if (completedSet.has(STARTER_SLUGS[i])) clearedInAct++;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `campaign-act-tab${act.id === activeActId ? " is-active" : ""}`;
      btn.setAttribute("aria-selected", String(act.id === activeActId));
      const label = document.createElement("strong");
      label.textContent = act.short;
      const prog = document.createElement("span");
      prog.textContent = `${clearedInAct}/${count}`;
      btn.appendChild(label);
      btn.appendChild(prog);
      btn.addEventListener("click", () => {
        sfx.playSelect();
        ctx.setActiveCampaignAct(act.id);
        renderCampaignModal(ctx);
      });
      tabsEl.appendChild(btn);
    }
  }

  const act = CAMPAIGN_ACTS[activeActId] || CAMPAIGN_ACTS[0];
  if ($("campaign-act-heading")) $("campaign-act-heading").textContent = act.name;
  if ($("campaign-act-subtitle")) $("campaign-act-subtitle").textContent = act.subtitle;

  const grid = $("campaign-stages-grid");
  if (grid) {
    grid.innerHTML = "";
    for (let i = act.start; i <= act.end && i < STARTER_PUZZLES.length; i++) {
      const lvl = STARTER_PUZZLES[i];
      const cleared = completedSet.has(STARTER_SLUGS[i]);
      const isCurrent = i === activeIdx;
      const cmd = getCommander(lvl.playerCommander, lvl.playerFaction || "south");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `campaign-stage-card${cleared ? " is-cleared" : ""}${isCurrent ? " is-current" : ""}`;

      const head = document.createElement("div");
      head.className = "cs-head";
      const img = document.createElement("img");
      img.className = "cs-portrait";
      img.alt = cmd.name;
      const pFile = getCommanderPortraitFile(cmd.id, "south");
      setImgWithFallback(img, getHudAssetPath(pFile, artStyle), `assets/art/chiaroscuro/hud/${pFile}`);
      const num = document.createElement("span");
      num.className = "cs-num";
      num.textContent = cleared ? `✓ #${i + 1}` : `#${i + 1}`;
      const tag = document.createElement("span");
      tag.className = "cs-tag";
      tag.textContent = lvl.bossId
        ? "👑 BOSS"
        : lvl.scenario
          ? "🎯 TRIAL"
          : lvl.aiEnabled
          ? `AI · ${lvl.aiDifficulty === "diabolical" ? "Diabolical" : lvl.aiDifficulty === "casual" ? "Casual" : "Tactician"}`
          : lvl.mode === "battle"
            ? (i >= 46 ? "Desperation" : "Battle")
            : "1-Turn";
      head.appendChild(img);
      head.appendChild(num);
      head.appendChild(tag);

      const title = document.createElement("div");
      title.className = "cs-title";
      title.textContent = lvl.title.replace(/^\d+\.\s*/, "");

      const meta = document.createElement("div");
      meta.className = "cs-meta";
      meta.textContent = `${cmd.name.split(" ").slice(-1)[0]} · ${lvl.moves} ${lvl.moves === 1 ? "Move" : "Moves"}${lvl.mode === "battle" ? ` · ${lvl.playerHp} HP` : ""}`;

      btn.appendChild(head);
      btn.appendChild(title);
      btn.appendChild(meta);
      btn.addEventListener("click", () => {
        sfx.playSelect();
        ctx.selectStage(i);
      });
      grid.appendChild(btn);
    }
  }
}

export function renderRelicsGuide(snapshot, artStyle) {
  const root = $("relics-guide-content");
  if (!root) return;
  root.innerHTML = "";

  const isBattle = snapshot?.mode === "battle";
  const isSymmetric = Boolean(snapshot?.aiEnabled || snapshot?.pvpEnabled);
  const pArtId = isBattle ? (snapshot.artifact || "none") : "none";
  const eArtId = isBattle ? (snapshot.enemyArtifact || "none") : "none";
  const pSpellId = isBattle ? (snapshot.heroSpellId || "smite") : null;
  const eSpellId = (isBattle && isSymmetric) ? (snapshot.enemySpellId || "smite") : null;
  const bossDef = snapshot?.bossId ? BOSS_DEFS[snapshot.bossId] : null;
  const pCmd = getCommander(snapshot?.playerCommander, snapshot?.playerFaction || "south");
  const eCmd = isSymmetric ? getCommander(snapshot?.enemyCommander, snapshot?.enemyFaction || "north") : null;

  const makeHeading = (text) => {
    const h = document.createElement("h4");
    h.className = "rg-section-title";
    h.textContent = text;
    return h;
  };

  if (isBattle) {
    root.appendChild(makeHeading("⚔️ Active This Match"));
    const matchBox = document.createElement("div");
    matchBox.className = "rg-match-box";
    const addRow = (badge, cls, name, desc) => {
      const row = document.createElement("div");
      row.className = "rg-match-row";
      const b = document.createElement("span");
      b.className = `rg-pill ${cls}`;
      b.textContent = badge;
      const txt = document.createElement("div");
      txt.className = "rg-match-text";
      const strong = document.createElement("strong");
      strong.textContent = name;
      const span = document.createElement("span");
      span.textContent = ` — ${desc}`;
      txt.appendChild(strong);
      txt.appendChild(span);
      row.appendChild(b);
      row.appendChild(txt);
      matchBox.appendChild(row);
    };
    addRow("YOU", "rg-tag-you", `${pCmd.name} (${pCmd.wallTraitLabel})`, pCmd.wallTraitDesc);
    if (pArtId !== "none" && ARTIFACTS[pArtId]) {
      addRow("YOUR RELIC", "rg-tag-you", ARTIFACTS[pArtId].name, ARTIFACTS[pArtId].desc);
    }
    if (pSpellId && HERO_SPELLS[pSpellId]) {
      addRow("YOUR SPELL", "rg-tag-you", HERO_SPELLS[pSpellId].name, HERO_SPELLS[pSpellId].desc);
    }
    if (eCmd) {
      addRow("ENEMY", "rg-tag-enemy", `${eCmd.name} (${eCmd.wallTraitLabel})`, eCmd.wallTraitDesc);
    }
    if (eArtId !== "none" && ARTIFACTS[eArtId]) {
      addRow("ENEMY RELIC", "rg-tag-enemy", ARTIFACTS[eArtId].name, ARTIFACTS[eArtId].desc);
    }
    if (eSpellId && HERO_SPELLS[eSpellId]) {
      addRow("ENEMY SPELL", "rg-tag-enemy", HERO_SPELLS[eSpellId].name, HERO_SPELLS[eSpellId].desc);
    }
    if (bossDef) {
      addRow("BOSS PASSIVE", "rg-tag-boss", bossDef.name, bossDef.desc);
    }
    root.appendChild(matchBox);
  }

  root.appendChild(makeHeading("🏺 Battle Relics (12 Artifacts)"));
  const relicList = document.createElement("div");
  relicList.className = "rg-card-list";
  for (const art of Object.values(ARTIFACTS)) {
    if (art.id === "none") continue;
    const card = document.createElement("div");
    const isYou = pArtId === art.id;
    const isEnemy = eArtId === art.id;
    card.className = `rg-card${isYou ? " is-active-you" : ""}${isEnemy ? " is-active-enemy" : ""}`;
    const img = document.createElement("img");
    img.className = "rg-icon";
    img.alt = art.name;
    img.src = `assets/art/hud/artifact_${art.id}.webp`;
    const body = document.createElement("div");
    body.className = "rg-card-body";
    const head = document.createElement("div");
    head.className = "rg-card-head";
    const nm = document.createElement("strong");
    nm.textContent = art.name;
    head.appendChild(nm);
    if (isYou) {
      const t = document.createElement("span");
      t.className = "rg-pill rg-tag-you";
      t.textContent = "Equipped";
      head.appendChild(t);
    }
    if (isEnemy) {
      const t = document.createElement("span");
      t.className = "rg-pill rg-tag-enemy";
      t.textContent = "Enemy";
      head.appendChild(t);
    }
    const desc = document.createElement("p");
    desc.className = "rg-card-desc";
    desc.textContent = art.desc;
    body.appendChild(head);
    body.appendChild(desc);
    card.appendChild(img);
    card.appendChild(body);
    relicList.appendChild(card);
  }
  root.appendChild(relicList);

  root.appendChild(makeHeading("⚡ Hero Spells (100 MP)"));
  const spellList = document.createElement("div");
  spellList.className = "rg-card-list";
  for (const sp of Object.values(HERO_SPELLS)) {
    const card = document.createElement("div");
    const isYou = pSpellId === sp.id;
    const isEnemy = eSpellId === sp.id;
    card.className = `rg-card${isYou ? " is-active-you" : ""}${isEnemy ? " is-active-enemy" : ""}`;
    const img = document.createElement("img");
    img.className = "rg-icon";
    img.alt = sp.name;
    const sFile = SPELL_ICON_FILES[sp.id] || "spell_solar_smite.webp";
    setImgWithFallback(img, getHudArtSrc(sFile, artStyle), `assets/art/chiaroscuro/hud/${sFile}`);
    const body = document.createElement("div");
    body.className = "rg-card-body";
    const head = document.createElement("div");
    head.className = "rg-card-head";
    const nm = document.createElement("strong");
    nm.textContent = sp.name;
    head.appendChild(nm);
    if (isYou) {
      const t = document.createElement("span");
      t.className = "rg-pill rg-tag-you";
      t.textContent = "Yours";
      head.appendChild(t);
    }
    if (isEnemy) {
      const t = document.createElement("span");
      t.className = "rg-pill rg-tag-enemy";
      t.textContent = "Enemy";
      head.appendChild(t);
    }
    const desc = document.createElement("p");
    desc.className = "rg-card-desc";
    desc.textContent = sp.desc;
    body.appendChild(head);
    body.appendChild(desc);
    card.appendChild(img);
    card.appendChild(body);
    spellList.appendChild(card);
  }
  root.appendChild(spellList);

  root.appendChild(makeHeading("👑 Act VI Boss Passives"));
  const bossList = document.createElement("div");
  bossList.className = "rg-card-list";
  for (const b of Object.values(BOSS_DEFS)) {
    const card = document.createElement("div");
    card.className = `rg-card rg-card-text-only${bossDef?.id === b.id ? " is-active-enemy" : ""}`;
    const body = document.createElement("div");
    body.className = "rg-card-body";
    const head = document.createElement("div");
    head.className = "rg-card-head";
    const nm = document.createElement("strong");
    nm.textContent = `👑 ${b.name}`;
    head.appendChild(nm);
    if (bossDef?.id === b.id) {
      const t = document.createElement("span");
      t.className = "rg-pill rg-tag-boss";
      t.textContent = "Active";
      head.appendChild(t);
    }
    const desc = document.createElement("p");
    desc.className = "rg-card-desc";
    desc.textContent = b.desc;
    body.appendChild(head);
    body.appendChild(desc);
    card.appendChild(body);
    bossList.appendChild(card);
  }
  root.appendChild(bossList);
}
