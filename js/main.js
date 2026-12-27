import {
  UNIT_TYPES, WALL_SVG, WALL_TIER2_SVG, WALL_TIER3_SVG, ARTIFACTS, HERO_SPELLS,
  FACTIONS, COMMANDERS, getCommander, normalizeLoadout,
  CUSTOM_UNIT_TRAITS, MAX_CUSTOM_UNITS, sanitizeCustomUnit, getUnitDef
} from "./units.js";
import {
  COLS, ROWS, IDLE_UNIT_HP, DEFAULT_RESERVES, createEmptyGrid, cloneState, normalizeState,
  setBattleArtifact, setHeroSpell, setPlayerLoadout, setPlayerCommander, setEnemyCommander, applyHeroLevelCaps,
  placePlayerUnit, placeEnemyUnit, removeUnitByUid, resolveBoard,
  getBackMostIdleUid, findUnitAnchorByUid, findDropRow, resolvePlayerDrop,
  countEnemies, countOccupiedTiles, resolveVolley, endTurn, callReinforcements, canCallReinforcements,
  isFreeReinforceAvailable, getReinforceSummary, canCastHeroSpell, castHeroSpell,
  flipGridRows, createSkirmishGrid, createPvpMatch, endPvpTurn, flipPerspective,
  isTrueIndirectTrait, isShieldbreakerTrait, BOSS_DEFS, getScenarioBanner
} from "./engine.js";
import {
  GAUNTLET_TOTAL_ROUNDS, createGauntletRun, buildGauntletRoundState,
  recordGauntletRoundVictory, applyGauntletReward,
  loadGauntletRun, saveGauntletRun, loadGauntletWins, incrementGauntletWins
} from "./gauntlet.js";
import {
  getTodayKey, buildDailyChallenge, loadWarRecord, saveWarRecord,
  recordMatchOutcome, countDailyClears
} from "./daily.js";
import {
  getHeroProgressInfo, getLevelXpReward, computeRetroactiveXp,
  loadHeroXp, saveHeroXp, XP_STORAGE_KEY
} from "./progression.js";
import { runAiTurn } from "./ai.js";
import { STARTER_PUZZLES, STARTER_SLUGS, STARTER_SLUG_SET, buildSkirmishLevel } from "./levels.js";
import { encodePuzzle, decodePuzzle } from "./serializer.js";
import * as sfx from "./sfx.js";
import * as audio from "./audio.js";
import { playSpellAnimation, playSpellColumns, playChampionBurst, preloadSpellVfx, clearSpellAnimations } from "./vfx.js";
import {
  STYLE_STORAGE_KEY, THEME_STORAGE_KEY, COLOR_SHAPES, SPELL_ICON_FILES, hasOwn,
  wallTierLabel, getArtSrc as resolveArtSrc, getHudAssetPath as resolveHudAssetPath,
  getHudArtSrc, getCommanderPortraitFile, setImgWithFallback
} from "./ui/art-helpers.js";
import {
  clearSightlinePreview, clearUnitInspector, updateUnitInspector as renderUnitInspector,
  computeImminentLethal
} from "./ui/unit-inspector.js";
import { isWarRoomEditable as checkWarRoomEditable, renderWarRoomModal as renderWarRoomDialog } from "./ui/war-room.js";
import {
  getActForStageIndex, copyTextToClipboard, openPvpHandoffModal as showPvpHandoffModal,
  renderOutcomeOverlay as showOutcomeOverlay, renderGauntletModal as showGauntletModal,
  renderDailyModal as showDailyModal, renderCampaignModal as showCampaignModal,
  renderRelicsGuide
} from "./ui/modals.js";
import { createOnboardingController } from "./ui/onboarding.js";
import {
  playUnitAttackVfx, spawnImpactSparks, spawnWallDebris, playHeroOverflowBeam
} from "./ui/combat-vfx.js";

const REPO_ISSUES_URL = "https://github.com/mistergog/bash-of-heroes/issues/new";
const PUBLIC_SITE_BASE_URL = "https://mistergog.github.io/bash-of-heroes/";
const MAX_ISSUE_CODE_LENGTH = 3500;
const LONG_PRESS_MS = 450;
const COMPLETED_STORAGE_KEY = "boheroes_completed";

function getArtSrc(style, unit, isEnemy = false) {
  return resolveArtSrc(style, unit, isEnemy, state);
}

function getHudAssetPath(fileName, currentStyle = artStyle) {
  return resolveHudAssetPath(fileName, currentStyle);
}

const MAX_COMBAT_LOG_ITEMS = 80;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;
const LONG_PRESS_SUPPRESS_MS = 650;


const MAX_COMPLETED_SLUGS = 200;
const VALID_SLUG_RE = /^[a-z0-9-]{1,80}$/;

function saveCompletedLevels() {
  try {
    const capped = [...completedLevels].filter((s) => VALID_SLUG_RE.test(s)).sort().slice(0, MAX_COMPLETED_SLUGS);
    localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(capped));
  } catch {}
}

let completedLevels = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(COMPLETED_STORAGE_KEY) || "[]");
  if (Array.isArray(saved)) {
    let migratedFromIndices = false;
    for (const entry of saved.slice(0, MAX_COMPLETED_SLUGS)) {
      if (typeof entry === "string") {
        const cleanSlug = entry.trim().toLowerCase();
        if (VALID_SLUG_RE.test(cleanSlug)) completedLevels.add(cleanSlug);
      } else if (Number.isInteger(entry) && entry >= 0 && entry < STARTER_SLUGS.length) {
        completedLevels.add(STARTER_SLUGS[entry]);
        migratedFromIndices = true;
      }
    }
    if (migratedFromIndices) saveCompletedLevels();
  }
} catch {}

function countCompletedStarterLevels() {
  let n = 0;
  for (const slug of completedLevels) {
    if (STARTER_SLUG_SET.has(slug)) n++;
  }
  return n;
}

function refreshProgressUI() {
  const sel = $("puzzle-select");
  if (sel && sel.children?.length) {
    for (let i = 0; i < STARTER_PUZZLES.length; i++) {
      const opt = sel.children[i];
      if (!opt) continue;
      opt.textContent = completedLevels.has(STARTER_SLUGS[i])
        ? `✓ ${STARTER_PUZZLES[i].title}`
        : STARTER_PUZZLES[i].title;
    }
  }
  const pill = $("progress-pill");
  if (pill) pill.textContent = `${countCompletedStarterLevels()}/${STARTER_PUZZLES.length} Cleared`;
  updateCampaignButtonLabel();
}

function updateCampaignButtonLabel() {
  const lbl = $("campaign-btn-label");
  if (!lbl) return;
  if (activeStarterIndex !== null && STARTER_PUZZLES[activeStarterIndex]) {
    const raw = STARTER_PUZZLES[activeStarterIndex].title;
    lbl.textContent = raw.length > 26 ? `${raw.slice(0, 25)}…` : raw;
  } else if (state?.dailyKey) {
    lbl.textContent = `Daily (${state.dailyKey})`;
  } else if (state?.gauntletRound > 0) {
    lbl.textContent = `Gauntlet R${state.gauntletRound}/4`;
  } else if (state?.pvpEnabled) {
    lbl.textContent = `Async PvP · T${state.turn || 1}`;
  } else {
    lbl.textContent = "Custom Stage";
  }
}

function markLevelCompleted(idx) {
  if (idx === null || idx < 0 || idx >= STARTER_PUZZLES.length) return false;
  const slug = STARTER_SLUGS[idx];
  if (!completedLevels.has(slug)) {
    completedLevels.add(slug);
    saveCompletedLevels();
    refreshProgressUI();
    return true;
  }
  return false;
}

let heroXp = (() => {
  let hasSavedXp = false;
  try { hasSavedXp = localStorage.getItem(XP_STORAGE_KEY) != null; } catch {}
  if (hasSavedXp) return loadHeroXp(0);
  const retro = computeRetroactiveXp(STARTER_PUZZLES, STARTER_SLUGS, completedLevels);
  if (retro > 0) saveHeroXp(retro);
  return retro;
})();
let lastVictoryXpNote = "";

function refreshHeroXpUI() {
  const info = getHeroProgressInfo(heroXp);
  const badge = $("hero-level-badge");
  const capEl = $("hero-cap-text");
  const xpEl = $("hero-xp-text");
  const fillEl = $("hero-xp-fill");
  const barEl = $("hero-xp-bar");
  const card = $("hero-xp-card");

  if (badge) badge.textContent = `LV ${info.level}`;
  if (capEl) capEl.textContent = `Cap: ${info.caps.tileCap}/48`;
  if (xpEl) {
    xpEl.textContent = info.isMax
      ? `MAX (${info.xp} XP)`
      : `${info.xpIntoLevel}/${info.xpNeededForNext} XP`;
  }
  if (fillEl) fillEl.style.width = `${info.pct}%`;
  if (barEl) {
    barEl.setAttribute?.("aria-valuemax", String(info.isMax ? 100 : info.xpNeededForNext));
    barEl.setAttribute?.("aria-valuenow", String(info.isMax ? 100 : info.xpIntoLevel));
  }
  if (card) {
    const cmd = getCommander(state?.playerCommander, state?.playerFaction || "south");
    const wallNote = cmd.wallTraitLabel ? ` | ${cmd.name} — ${cmd.wallTraitLabel}: ${cmd.wallTraitDesc}` : "";
    const curDesc = `${cmd.name} (Lv. ${info.level}): ${info.caps.tileCap}/48 tile Army Cap · ${info.caps.reserves.elites} Elites (max ${info.caps.maxActiveElites} active) · ${info.caps.reserves.champions} Champs (max ${info.caps.maxActiveChamps} active)`;
    const nextDesc = info.nextCaps
      ? ` | Next Lv. ${info.nextCaps.level}: ${info.nextCaps.tileCap}/48 cap (${info.nextXp - info.xp} XP to go)`
      : " | Max Hero Level reached!";
    card.title = `${curDesc}${nextDesc}${wallNote}`;
  }
}

function handleLevelDefeat(levelState) {
  if (!levelState || levelState.pvpEnabled) return;
  warRecord = recordMatchOutcome(warRecord, {
    outcome: "defeat",
    commanderId: levelState.playerCommander || "velerie",
    isSkirmish: Boolean(levelState.aiEnabled),
    turns: levelState.turn || 1
  });
  saveWarRecord(warRecord);
}

function handleLevelVictory(starterIdx, levelState) {
  const isSkirmish = Boolean(levelState?.aiEnabled);
  const cmdId = levelState?.playerCommander || "velerie";
  const turns = levelState?.turn || 1;
  const hpLeft = levelState?.playerHp ?? 0;

  // Handle Daily Challenge Victory (+150 XP first clear of the day)
  if (levelState?.dailyKey) {
    const firstToday = !warRecord.dailyClears?.[levelState.dailyKey];
    const before = getHeroProgressInfo(heroXp);
    const gain = firstToday ? 150 : 40;
    heroXp += gain;
    saveHeroXp(heroXp);
    const after = getHeroProgressInfo(heroXp);
    refreshHeroXpUI();
    warRecord = recordMatchOutcome(warRecord, {
      outcome: "victory",
      commanderId: cmdId,
      isSkirmish: true,
      turns,
      hpLeft,
      dailyKey: levelState.dailyKey
    });
    saveWarRecord(warRecord);
    const lvlNote = after.level > before.level ? ` · LEVEL UP Lv. ${after.level}!` : "";
    lastVictoryXpNote = `📅 DAILY CLEARED! +${gain} XP${lvlNote}`;
    logEvent(`📅 Daily Challenge (${levelState.dailyKey}) conquered in ${turns}T (+${gain} XP)!`);
    return;
  }

  // Handle 4-Round Commander Gauntlet progression & Trophy XP
  if (levelState?.gauntletRound > 0 && activeGauntletRun && activeGauntletRun.status === "active") {
    const before = getHeroProgressInfo(heroXp);
    const updated = recordGauntletRoundVictory(activeGauntletRun, levelState.playerHp ?? 1);
    activeGauntletRun = updated;
    const isGrandWin = updated.status === "victory";
    const gain = isGrandWin ? 300 : 75;
    heroXp += gain;
    saveHeroXp(heroXp);
    const after = getHeroProgressInfo(heroXp);
    refreshHeroXpUI();
    warRecord = recordMatchOutcome(warRecord, {
      outcome: "victory",
      commanderId: cmdId,
      isSkirmish: true,
      turns,
      hpLeft,
      gauntletChampion: isGrandWin
    });
    saveWarRecord(warRecord);
    if (isGrandWin) {
      const wins = incrementGauntletWins();
      saveGauntletRun(null);
      lastVictoryXpNote = `GAUNTLET CHAMPION! +${gain} XP · Trophy #${wins}${after.level > before.level ? ` · LV ${after.level}!` : ""}`;
      logEvent(`🏆 GAUNTLET CHAMPION! All 4 Rounds cleared (+${gain} XP, Total Gauntlet Wins: ${wins})!`);
    } else {
      saveGauntletRun(updated);
      lastVictoryXpNote = `Round ${levelState.gauntletRound}/${GAUNTLET_TOTAL_ROUNDS} Cleared · +${gain} XP · Pick your Spoil of War!`;
      logEvent(`🏆 Gauntlet Round ${levelState.gauntletRound} cleared! +${gain} XP. Hero recovers +20 HP at war camp.`);
    }
    return;
  }

  // Record standard victory in Personal War Record (excluding PvP)
  if (levelState && !levelState.pvpEnabled) {
    warRecord = recordMatchOutcome(warRecord, {
      outcome: "victory",
      commanderId: cmdId,
      isSkirmish,
      turns,
      hpLeft
    });
    saveWarRecord(warRecord);
  }

  // Prevent trivial 1-HP custom/editor drafts from farming Hero XP
  if (starterIdx === null || starterIdx < 0 || starterIdx >= STARTER_PUZZLES.length) {
    lastVictoryXpNote = "";
    return;
  }
  const isFirstClear = markLevelCompleted(starterIdx);
  const before = getHeroProgressInfo(heroXp);
  const gain = getLevelXpReward(levelState, { isFirstClear });
  heroXp += gain;
  saveHeroXp(heroXp);
  const after = getHeroProgressInfo(heroXp);
  refreshHeroXpUI();

  if (after.level > before.level) {
    lastVictoryXpNote = `+${gain} XP · LEVEL UP! Lv. ${after.level} (${after.caps.tileCap}/48 Cap)`;
    sfx.playBonus();
    triggerClassPulse($("hero-xp-card"), "level-up-flash", 780);
    logEvent(`⭐ LEVEL UP! Hero reached Lv. ${after.level}! Battle Army Cap is now ${after.caps.tileCap}/48 tiles (${after.caps.reserves.elites} Elites, ${after.caps.reserves.champions} Champs).`);
  } else {
    lastVictoryXpNote = `+${gain} XP`;
    logEvent(`Earned +${gain} Hero XP (${after.isMax ? `MAX Lv. ${after.level}` : `${after.xpIntoLevel}/${after.xpNeededForNext} toward Lv. ${after.level + 1}`}).`);
  }
}

let activeLongPress = null;
let lastLongPressAt = 0;
let lastPlayerHoverCol = null;
let lastEnemyHoverCol = null;

function cancelLongPress() {
  if (activeLongPress?.timer) {
    clearTimeout(activeLongPress.timer);
  }
  activeLongPress = null;
}

let mode = "play";
let isTestingDraft = false;
let dismissMode = false;
let animSpeed = "normal";
let artStyle = "chiaroscuro";
let uiTheme = "light";
let isAnimating = false;
let activeAnimKind = null; // null | "board" | "combat"
let animRunId = 0;
let skipCombatDelay = false;
const activeAnimTimers = new Set();
let pendingStepLogs = [];
let selectedUid = null;
let endTurnPromptDismissed = false;
let wasEndTurnPromptOpen = false;
let isAimingSpell = false;
let activeBrush = "R";
let activeStarterIndex = 0;

let currentPuzzle = cloneState(STARTER_PUZZLES[0]);
let state = cloneState(currentPuzzle);
const MAX_HISTORY = 60;
let history = [];
function pushHistory(snapshot) {
  if (history.length >= MAX_HISTORY) history.shift();
  history.push(snapshot);
}

const $ = (id) => document.getElementById(id);

function speedFactor() {
  return animSpeed === "fast" ? 0.4 : 1;
}

function delay(ms, runId = animRunId) {
  if (runId !== animRunId) return Promise.resolve();
  if (activeAnimKind === "combat" && skipCombatDelay) return Promise.resolve();
  const dur = Math.round(ms * speedFactor());
  if (dur <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      activeAnimTimers.delete(entry);
      resolve();
    };
    const timerId = setTimeout(finish, dur);
    const entry = { timerId, finish };
    activeAnimTimers.add(entry);
  });
}

function accelerateCombat() {
  if (activeAnimKind !== "combat") return;
  skipCombatDelay = true;
  for (const entry of [...activeAnimTimers]) {
    clearTimeout(entry.timerId);
    entry.finish();
  }
  activeAnimTimers.clear();
}

/**
 * Immediately cancels any active non-combat FLIP/formation animation & timers,
 * flushes unlogged step text to the Battle Log, clears transient VFX, and snaps
 * the DOM cleanly to the authoritative `state`.
 */
function flushAnimations() {
  if (activeAnimKind === "combat") return false;
  cancelLongPress();
  animRunId++;
  for (const entry of [...activeAnimTimers]) {
    clearTimeout(entry.timerId);
    entry.finish();
  }
  activeAnimTimers.clear();

  if (pendingStepLogs.length) {
    let lastText = "";
    for (const txt of pendingStepLogs) {
      if (txt) {
        logEvent(txt);
        lastText = txt;
      }
    }
    if (lastText) setToast(lastText);
    pendingStepLogs = [];
  }

  const vfx = $("vfx-layer");
  if (vfx) vfx.innerHTML = "";
  activeAnimKind = null;
  isAnimating = false;
  skipCombatDelay = false;
  render(state);
  return true;
}

function logEvent(text) {
  const logEl = $("combat-log");
  if (!logEl) return;
  const li = document.createElement("li");
  li.textContent = text;
  logEl.prepend(li);
  while (logEl.children.length > MAX_COMBAT_LOG_ITEMS) {
    logEl.lastElementChild?.remove();
  }
}

function setToast(text) {
  $("status-toast").textContent = text;
}

function getCellEl(gridEl, r, c) {
  return gridEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
}

function captureGridRects(gridEl) {
  const map = new Map();
  gridEl?.querySelectorAll(".unit[data-tile-key]").forEach((el) => {
    map.set(el.dataset.tileKey, el.getBoundingClientRect());
  });
  return map;
}

function capturePlayerRects() {
  return captureGridRects($("player-grid"));
}

function animateGridFlipSlides(gridEl, beforeRects) {
  if (!gridEl) return;
  const slideMs = Math.round(260 * speedFactor());
  const moved = [];

  gridEl.querySelectorAll(".unit[data-tile-key]").forEach((el) => {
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
  gridEl.getBoundingClientRect();

  requestAnimationFrame(() => {
    moved.forEach((el) => {
      el.style.transition = `transform ${slideMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = "";
    });
  });
}

function animateFlipSlides(beforeRects) {
  animateGridFlipSlides($("player-grid"), beforeRects);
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

let statViewEnabled = false;

function syncReserveThumb(imgEl, svgEl, typeId, isEnemy) {
  if (!imgEl || !svgEl) return;
  const artSrc = getArtSrc(artStyle, { typeId, state: "idle" }, isEnemy);
  if (artSrc) {
    imgEl.classList.remove("hidden");
    svgEl.classList.add("hidden");
    setImgWithFallback(imgEl, artSrc, `assets/art/chiaroscuro/${isEnemy ? "north_core_r.webp" : "core_r.webp"}`);
  } else {
    imgEl.classList.add("hidden");
    svgEl.classList.remove("hidden");
    const def = hasOwn(UNIT_TYPES, typeId) ? UNIT_TYPES[typeId] : UNIT_TYPES.R;
    if (svgEl.dataset.svgId !== typeId) {
      svgEl.dataset.svgId = typeId;
      svgEl.innerHTML = def.svg;
    }
  }
}

function syncHudArt(snapshot = state) {
  const isBattle = snapshot.mode === "battle";
  const pCmd = getCommander(snapshot.playerCommander, snapshot.playerFaction || "south");
  const southFile = getCommanderPortraitFile(pCmd.id, "south");
  const southImg = $("hero-south-portrait");
  if (southImg) southImg.alt = `${pCmd.name} — ${pCmd.title}`;
  setImgWithFallback(
    southImg,
    getHudAssetPath(southFile, artStyle),
    `assets/art/chiaroscuro/hud/${southFile}`
  );

  const enemyWrap = $("enemy-portrait-wrap");
  if (enemyWrap) {
    const eMp = Math.max(0, snapshot.enemyMp ?? 0);
    const eMpMax = Math.max(1, snapshot.enemyMaxMp || 100);
    enemyWrap.classList.toggle("is-mp-ready", isBattle && Boolean(snapshot.aiEnabled || snapshot.pvpEnabled) && eMp >= eMpMax && !snapshot.outcome);
    const eCmd = getCommander(snapshot.enemyCommander, snapshot.enemyFaction || "north");
    const northFile = getCommanderPortraitFile(eCmd.id, "north");
    const northImg = $("hero-north-portrait");
    if (northImg) northImg.alt = `${eCmd.name} — ${eCmd.title}`;
    setImgWithFallback(
      northImg,
      getHudAssetPath(northFile, artStyle),
      `assets/art/chiaroscuro/hud/${northFile}`
    );
  }

  const spellId = hasOwn(HERO_SPELLS, snapshot.heroSpellId) ? snapshot.heroSpellId : "smite";
  const spellFile = SPELL_ICON_FILES[spellId] || "spell_solar_smite.webp";
  setImgWithFallback(
    $("spell-btn-icon"),
    getHudAssetPath(spellFile, artStyle),
    `assets/art/chiaroscuro/hud/${spellFile}`
  );

  const enemySpellId = hasOwn(HERO_SPELLS, snapshot.enemySpellId) ? snapshot.enemySpellId : "smite";
  const enemySpellFile = SPELL_ICON_FILES[enemySpellId] || "spell_solar_smite.webp";
  setImgWithFallback(
    $("enemy-spell-icon"),
    getHudAssetPath(enemySpellFile, artStyle),
    `assets/art/chiaroscuro/hud/${enemySpellFile}`
  );

  const artIcon = $("artifact-icon");
  const artBadge = $("player-artifact-badge");
  const artId = snapshot.artifact || "none";
  const showArt = isBattle && artId !== "none" && hasOwn(ARTIFACTS, artId);
  if (artIcon) {
    artIcon.classList.toggle("hidden", !showArt);
    if (showArt) {
      artIcon.alt = ARTIFACTS[artId]?.name || "";
      setImgWithFallback(artIcon, `assets/art/hud/artifact_${artId}.webp`, "");
    }
  }
  if (artBadge) {
    artBadge.classList.toggle("hidden", !showArt);
    if (showArt) artBadge.textContent = `🏺 ${ARTIFACTS[artId].name}`;
  }

  // Reserve corner thumbnails match the active faction & art style automatically
  const facThumb = (fac) => (fac === "arcane" ? "AR" : fac === "clans" ? "CR" : fac === "north" ? "NR" : "R");
  const southType = facThumb(snapshot.playerFaction || "south");
  const northType = facThumb(snapshot.enemyFaction || "north");
  syncReserveThumb($("player-reserve-thumb"), $("player-reserve-svg"), southType, false);
  syncReserveThumb($("enemy-reserve-thumb"), $("enemy-reserve-svg"), northType, true);
}

let warRoomOpen = false;
let warRoomPreviewCmdId = null;
let pvpHandoffOpen = false;
let pvpPendingNextState = null;
let pvpTurnHighlights = [];
let outcomeOverlayDismissed = false;
let lastOutcomeSubtitle = "";
let activeGauntletRun = loadGauntletRun();
let gauntletModalOpen = false;
let warRecord = loadWarRecord();
let dailyModalOpen = false;
let dailyModalTab = "daily";
let campaignModalOpen = false;
let activeCampaignAct = 0;
let settingsMenuOpen = false;
let lastInspectKey = null;
const onboarding = createOnboardingController();

function isWarRoomEditable(snapshot = state) {
  return checkWarRoomEditable(snapshot, history.length);
}

function renderWarRoomModal(snapshot = state) {
  renderWarRoomDialog(snapshot, {
    isWarRoomOpen: () => warRoomOpen,
    getArtStyle: () => artStyle,
    getHistoryLength: () => history.length,
    getPreviewCmdId: () => warRoomPreviewCmdId,
    setPreviewCmdId: (id) => { warRoomPreviewCmdId = id; },
    getState: () => state,
    getCurrentPuzzle: () => currentPuzzle,
    logEvent,
    setToast,
    refreshHeroXpUI,
    render,
    cancelSpellAimState: () => { isAimingSpell = false; clearSpellAim(); },
    previewSpellVfx: (spellId) => {
      closeWarRoomModal();
      const spell = HERO_SPELLS[spellId] || HERO_SPELLS.smite;
      clearSpellAnimations();
      const targetGrid = (spellId === "mend" || spellId === "rally") ? $("player-grid") : $("enemy-grid");
      void playSpellAnimation(spellId, 3, {
        speedFactor: speedFactor(),
        reducedMotion: prefersReducedMotion(),
        direction: "up",
        gridEl: targetGrid
      });
      sfx.playSpellCast?.();
      setToast(`⚡ Previewing ${spell.name} VFX!`);
    },
    switchCommanderAction: (cmdId, actionType) => {
      const cmd = getCommander(cmdId, "south");
      if (actionType === "restart" && currentPuzzle?.mode === "battle") {
        setPlayerCommander(currentPuzzle, cmd.id);
        if (cmd.defaultSpellId && hasOwn(HERO_SPELLS, cmd.defaultSpellId)) {
          setHeroSpell(currentPuzzle, cmd.defaultSpellId);
        }
        closeWarRoomModal();
        loadPuzzle(currentPuzzle, activeStarterIndex);
        setToast(`👑 Battle restarted with ${cmd.name}!`);
        logEvent(`👑 Restarted stage commanding as ${cmd.name} (${cmd.wallName}).`);
        return;
      }
      const rivalId = cmd.id === "malakor" ? "velerie" : "malakor";
      const rival = getCommander(rivalId, "north");
      const skirmish = buildSkirmishLevel(
        `Skirmish: ${cmd.name} vs ${rival.name}`,
        (Date.now() ^ (cmd.id.charCodeAt(0) * 7919)) >>> 0,
        {
          playerFaction: cmd.faction,
          enemyFaction: rival.faction,
          heroSpellId: cmd.defaultSpellId || "smite",
          enemySpellId: rival.defaultSpellId || "shatter",
          aiDifficulty: "tactician",
          playerHp: 80,
          enemyHp: 80
        }
      );
      setPlayerCommander(skirmish, cmd.id);
      setEnemyCommander(skirmish, rival.id);
      closeWarRoomModal();
      setMode("play");
      loadPuzzle(skirmish, null);
      setToast(`⚔️ Skirmish launched as ${cmd.name} vs ${rival.name}!`);
      logEvent(`⚔️ Launched Tactician Skirmish as ${cmd.name} (${FACTIONS[cmd.faction]?.name}) vs ${rival.name}.`);
    }
  });
}

function openWarRoomModal() {
  if (activeAnimKind === "combat") return;
  warRoomOpen = true;
  warRoomPreviewCmdId = getCommander(state?.playerCommander, state?.playerFaction || "south").id;
  $("war-room-modal")?.classList.remove("hidden");
  renderWarRoomModal(state);
  sfx.playSelect();
}

function closeWarRoomModal() {
  warRoomOpen = false;
  $("war-room-modal")?.classList.add("hidden");
}

function render(snapshot = state) {
  cancelLongPress();
  const isBattle = snapshot.mode === "battle";
  const isPvp = isBattle && Boolean(snapshot.pvpEnabled);
  const isSkirmish = isBattle && Boolean(snapshot.aiEnabled);
  const isSymmetric = isSkirmish || isPvp;
  const activeSeat = snapshot.activePlayer === 2 ? 2 : 1;
  const oppSeat = activeSeat === 1 ? 2 : 1;
  const enemiesLeft = countEnemies(snapshot.enemy);
  renderGrid($("enemy-grid"), snapshot.enemy, true, snapshot.mode, snapshot);
  renderGrid($("player-grid"), snapshot.player, false, snapshot.mode, snapshot);

  // Act VII Conditional Battle & Altered Map Objective Banner
  const scBanner = getScenarioBanner(snapshot);
  const scEl = $("scenario-banner");
  if (scEl) {
    scEl.classList.toggle("hidden", !scBanner);
    if (scBanner) {
      if ($("scenario-banner-icon")) $("scenario-banner-icon").textContent = scBanner.icon;
      if ($("scenario-banner-title")) $("scenario-banner-title").textContent = scBanner.title;
      if ($("scenario-banner-detail")) $("scenario-banner-detail").textContent = scBanner.detail;
    }
  }
  if ($("moves-display")) $("moves-display").textContent = snapshot.moves;
  if ($("enemies-display")) $("enemies-display").textContent = enemiesLeft;

  $("turn-stat")?.classList.toggle("hidden", !isBattle);
  if ($("turn-display")) $("turn-display").textContent = snapshot.turn || 1;

  // Toggle Battle Hero Clusters vs 1-Turn Puzzle Compact Cards (no dead zeroes in Puzzle Mode)
  $("enemy-hero-cluster")?.classList.toggle("hidden", !isBattle);
  $("puzzle-target-card")?.classList.toggle("hidden", isBattle);
  $("player-reserves-card")?.classList.toggle("hidden", !isBattle);
  $("enemy-reserves-card")?.classList.toggle("hidden", !isSymmetric);

  const wrBtnLabel = $("war-room-btn-label");
  if (wrBtnLabel) {
    const pCmd = getCommander(snapshot.playerCommander, snapshot.playerFaction || "south");
    const seatPrefix = isPvp ? `P${activeSeat} · ` : "";
    wrBtnLabel.textContent = isWarRoomEditable(snapshot)
      ? `👑 ${seatPrefix}${pCmd.name} · Edit Army`
      : `👑 ${seatPrefix}${pCmd.name} · View Army`;
  }

  if ($("enemy-nameplate")) {
    const eCmd = getCommander(snapshot.enemyCommander, snapshot.enemyFaction);
    $("enemy-nameplate").textContent = isPvp
      ? `P${oppSeat} · ${eCmd.name}`
      : isSkirmish
        ? eCmd.name
        : "Enemy Garrison";
    const eWrap = $("enemy-portrait-wrap");
    if (eWrap) {
      eWrap.title = isSymmetric && eCmd.wallTraitLabel
        ? `${eCmd.name} (${eCmd.title}) — ${eCmd.wallTraitLabel}: ${eCmd.wallTraitDesc}`
        : eCmd.name;
    }
  }

  // Tactile Bottom-Right Move Crest & Top-Baseline Enemy Turn Crest
  const movesLeft = Math.max(0, snapshot.moves ?? 0);
  if ($("moves-unit-label")) {
    $("moves-unit-label").textContent = movesLeft === 1 ? "MOVE" : "MOVES";
  }
  const pDiamond = $("player-move-diamond");
  if (pDiamond) {
    const playerTurnActive = !snapshot.outcome && movesLeft > 0 && activeAnimKind !== "combat";
    pDiamond.classList.toggle("is-active", playerTurnActive);
    pDiamond.classList.toggle("is-empty", !snapshot.outcome && movesLeft === 0);
    pDiamond.title = `Remaining Moves: ${movesLeft}`;
  }
  const movePipsEl = $("move-pips");
  if (movePipsEl) {
    const baseCap = isBattle ? Math.max(1, snapshot.movesPerTurn || 3) : Math.max(1, currentPuzzle?.moves || 3);
    const totalPips = Math.max(baseCap, movesLeft);
    movePipsEl.innerHTML = "";
    if (totalPips <= 6) {
      for (let i = 0; i < totalPips; i++) {
        const pip = document.createElement("span");
        const isBonusPip = i >= baseCap && i < movesLeft;
        pip.className = `move-pip${i < movesLeft ? " is-lit" : ""}${isBonusPip ? " is-bonus" : ""}`;
        movePipsEl.appendChild(pip);
      }
    } else {
      const pip = document.createElement("span");
      pip.className = `move-pip${movesLeft > 0 ? " is-lit" : ""}`;
      const mult = document.createElement("span");
      mult.className = "move-pip-mult";
      mult.textContent = `×${movesLeft}`;
      movePipsEl.appendChild(pip);
      movePipsEl.appendChild(mult);
    }
  }
  const eDiamond = $("enemy-move-diamond");
  const eDiamondVal = $("enemy-diamond-val");
  if (eDiamond) {
    const enemyTurnActive = isBattle && !snapshot.outcome && activeAnimKind === "combat";
    eDiamond.classList.toggle("is-active", enemyTurnActive);
    eDiamond.classList.toggle("hidden", !isSymmetric && !enemyTurnActive);
    if (eDiamondVal) {
      eDiamondVal.textContent = isPvp
        ? `P${oppSeat} · ${snapshot.enemyMovesPerTurn || 3}`
        : isSkirmish
          ? `AI · ${snapshot.enemyMovesPerTurn || 3}`
          : String(enemiesLeft);
    }
    eDiamond.title = isPvp
      ? `Player ${oppSeat} Moves / Turn: ${snapshot.enemyMovesPerTurn || 3}`
      : isSkirmish
        ? `Enemy AI Moves / Turn: ${snapshot.enemyMovesPerTurn || 3}`
        : `Enemies Remaining: ${enemiesLeft}`;
  }

  const showEnemyMp = isSymmetric || (isBattle && ((snapshot.enemyMp ?? 0) > 0 || snapshot.enemyArtifact === "mana_shield"));
  $("enemy-hp-wrap")?.classList.toggle("hidden", !isBattle);
  $("enemy-mp-wrap")?.classList.toggle("hidden", !showEnemyMp);
  $("enemy-spell-gauge")?.classList.toggle("hidden", !isSymmetric);
  $("player-hp-wrap")?.classList.toggle("hidden", !isBattle);
  $("player-hp-digits")?.classList.toggle("hidden", !isBattle);
  $("player-mp-wrap")?.classList.toggle("hidden", !isBattle);
  $("btn-cast-spell")?.classList.toggle("hidden", !isBattle);

  if (isBattle) {
    const pMax = Math.max(1, snapshot.playerMaxHp || 50);
    const eMax = Math.max(1, snapshot.enemyMaxHp || 50);
    const pHp = Math.max(0, snapshot.playerHp ?? pMax);
    const eHp = Math.max(0, snapshot.enemyHp ?? eMax);
    if ($("player-hp-text")) $("player-hp-text").textContent = `${pHp}/${pMax}`;
    if ($("player-hp-cur")) $("player-hp-cur").textContent = String(pHp);
    if ($("player-hp-max")) $("player-hp-max").textContent = `/${pMax}`;
    if ($("player-hp-fill")) $("player-hp-fill").style.width = `${Math.round((pHp / pMax) * 100)}%`;
    $("player-hp-wrap")?.setAttribute?.("aria-valuemax", String(pMax));
    $("player-hp-wrap")?.setAttribute?.("aria-valuenow", String(pHp));
    if ($("enemy-hp-text")) $("enemy-hp-text").textContent = `${eHp}/${eMax}`;
    if ($("enemy-hp-cur")) $("enemy-hp-cur").textContent = String(eHp);
    if ($("enemy-hp-max")) $("enemy-hp-max").textContent = `/${eMax}`;
    if ($("enemy-hp-fill")) $("enemy-hp-fill").style.width = `${Math.round((eHp / eMax) * 100)}%`;
    $("enemy-hp-wrap")?.setAttribute?.("aria-valuemax", String(eMax));
    $("enemy-hp-wrap")?.setAttribute?.("aria-valuenow", String(eHp));

    const enemyLvEl = $("enemy-lv-crest");
    if (enemyLvEl) {
      enemyLvEl.textContent = isPvp
        ? `PVP · P${oppSeat}`
        : snapshot.bossId
          ? `BOSS${(snapshot.bossPhase || 1) > 1 ? ` P${snapshot.bossPhase}` : ""}`
          : isSkirmish
            ? (snapshot.aiDifficulty === "diabolical" ? "LV 10" : snapshot.aiDifficulty === "casual" ? "LV 4" : "LV 7")
            : "BOSS";
    }

    const mpMax = Math.max(1, snapshot.playerMaxMp || 100);
    const mp = Math.max(0, Math.min(mpMax, snapshot.playerMp ?? 0));
    const mpPct = Math.round((mp / mpMax) * 100);
    if ($("player-mp-text")) $("player-mp-text").textContent = `${mp}/${mpMax} MP`;
    if ($("player-mp-fill")) $("player-mp-fill").style.width = `${mpPct}%`;
    $("player-mp-wrap")?.classList.toggle("is-full", mp >= mpMax && !snapshot.outcome);
    $("player-mp-wrap")?.setAttribute?.("aria-valuemax", String(mpMax));
    $("player-mp-wrap")?.setAttribute?.("aria-valuenow", String(mp));

    if (showEnemyMp) {
      const eMpMax = Math.max(1, snapshot.enemyMaxMp || 100);
      const eMp = Math.max(0, Math.min(eMpMax, snapshot.enemyMp ?? 0));
      const eMpPct = Math.round((eMp / eMpMax) * 100);
      const eReady = eMp >= eMpMax && !snapshot.outcome;
      if ($("enemy-mp-text")) $("enemy-mp-text").textContent = `${eMp}/${eMpMax} MP`;
      if ($("enemy-mp-fill")) $("enemy-mp-fill").style.width = `${eMpPct}%`;
      $("enemy-mp-wrap")?.classList.toggle("is-full", eReady);
      $("enemy-mp-wrap")?.setAttribute?.("aria-valuemax", String(eMpMax));
      $("enemy-mp-wrap")?.setAttribute?.("aria-valuenow", String(eMp));
    }

    if (isSymmetric) {
      const eMpMax = Math.max(1, snapshot.enemyMaxMp || 100);
      const eMp = Math.max(0, Math.min(eMpMax, snapshot.enemyMp ?? 0));
      const eMpPct = Math.round((eMp / eMpMax) * 100);
      const eReady = eMp >= eMpMax && !snapshot.outcome;

      const eGauge = $("enemy-spell-gauge");
      if (eGauge) {
        const eSpell = HERO_SPELLS[snapshot.enemySpellId] || HERO_SPELLS.smite;
        eGauge.style.setProperty("--charge-pct", `${eMpPct}%`);
        eGauge.classList.toggle("is-ready", eReady);
        eGauge.title = `${isPvp ? `P${oppSeat}` : "AI"} Spell: ${eSpell.name} (${eMp}/${eMpMax} MP) — ${eSpell.desc}`;
        if ($("enemy-spell-label")) $("enemy-spell-label").textContent = eReady ? "READY" : `${eMpPct}%`;
      }

      // Top-Left Enemy Reserve Plaque
      const eTiles = countOccupiedTiles(snapshot.enemy);
      const eRes = snapshot.enemyReserves || DEFAULT_RESERVES;
      const eOpen = Math.max(0, 24 - eTiles);
      if ($("enemy-reserves-num")) $("enemy-reserves-num").textContent = String(eOpen);
      if ($("enemy-reserves-short")) $("enemy-reserves-short").textContent = `Army: ${eTiles}/24 tiles`;
      if ($("enemy-reserves-detail")) {
        $("enemy-reserves-detail").textContent = `Pool: ∞ Core · ${eRes.elites ?? 0}E · ${eRes.champions ?? 0}C`;
      }
    }

    // Interactive Enemy Capability Pills (Relic + Boss Passive — hover for rules, click for full Relics Guide)
    const gearPillsEl = $("enemy-gear-pills");
    if (gearPillsEl) {
      gearPillsEl.innerHTML = "";
      const pills = [];
      if (snapshot.enemyArtifact && snapshot.enemyArtifact !== "none" && ARTIFACTS[snapshot.enemyArtifact]) {
        const ea = ARTIFACTS[snapshot.enemyArtifact];
        pills.push({ cls: "is-relic", label: `🏺 ${ea.name}`, tip: `Enemy Relic — ${ea.name}: ${ea.desc} (Click to open Relics & Spells guide)` });
      }
      if (snapshot.bossId && BOSS_DEFS[snapshot.bossId]) {
        const bd = BOSS_DEFS[snapshot.bossId];
        pills.push({ cls: "is-boss", label: `👑 ${bd.name}`, tip: `Boss Passive — ${bd.name}: ${bd.desc} (Click to open Relics & Spells guide)` });
      }
      gearPillsEl.classList.toggle("hidden", pills.length === 0);
      for (const p of pills) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `enemy-gear-pill ${p.cls}`;
        btn.textContent = p.label;
        btn.title = p.tip;
        btn.addEventListener("click", () => openRelicsGuideFn?.());
        gearPillsEl.appendChild(btn);
      }
    }
  } else {
    $("enemy-gear-pills")?.classList.add("hidden");
  }
  refreshRelicsGuideIfOpenFn?.(snapshot);

  const lethalInfo = (isBattle && !snapshot.outcome && mode === "play")
    ? computeImminentLethal(snapshot)
    : { playerLethal: false, playerExpectedHeroDmg: 0, enemyLethal: false, enemyExpectedHeroDmg: 0 };
  const enemyLethalEl = $("enemy-lethal-pill");
  if (enemyLethalEl) {
    enemyLethalEl.classList.toggle("hidden", !lethalInfo.playerLethal);
    if (lethalInfo.playerLethal) {
      enemyLethalEl.title = `Ready 1T attacks deal ~${lethalInfo.playerExpectedHeroDmg} Hero DMG — End Turn for lethal!`;
    }
  }
  const playerDangerEl = $("player-danger-pill");
  if (playerDangerEl) {
    playerDangerEl.classList.toggle("hidden", !lethalInfo.enemyLethal);
    if (lethalInfo.enemyLethal) {
      playerDangerEl.title = `Warning: imminent enemy strikes deal ~${lethalInfo.enemyExpectedHeroDmg} Hero DMG — reinforce walls or disrupt!`;
    }
  }

  const launchBtn = $("btn-launch");
  const launchLabel = $("btn-launch-label");
  if (launchBtn) {
    const btnText = isPvp
      ? (snapshot.outcome ? "Send Final Link" : "End Turn & Link")
      : isBattle
        ? "End Turn"
        : "Launch Attack!";
    if (launchLabel) launchLabel.textContent = btnText;
    else launchBtn.textContent = btnText;
    launchBtn.disabled = isPvp ? false : Boolean(snapshot.outcome);
    launchBtn.classList.toggle("is-turn-ready", isBattle && !snapshot.outcome && movesLeft === 0);
    launchBtn.classList.toggle("is-lethal-ready", lethalInfo.playerLethal);
  }

  // Centered Out-of-Moves End Turn Confirmation Prompt over the battlefield
  if (movesLeft > 0 || snapshot.outcome) {
    endTurnPromptDismissed = false;
  }
  const etpEl = $("end-turn-prompt");
  if (etpEl) {
    const anyModalOpen = warRoomOpen || campaignModalOpen || gauntletModalOpen || dailyModalOpen || pvpHandoffOpen || settingsMenuOpen;
    const showEtp = mode === "play"
      && !snapshot.outcome
      && movesLeft <= 0
      && !activeAnimKind
      && !endTurnPromptDismissed
      && !isAimingSpell
      && !anyModalOpen;
    etpEl.classList.toggle("hidden", !showEtp);
    etpEl.classList.toggle("is-lethal", showEtp && lethalInfo.playerLethal);
    if (showEtp) {
      const etpTitle = $("etp-title");
      const etpYes = $("btn-etp-yes");
      const etpHint = $("etp-hint");
      if (etpTitle) {
        etpTitle.textContent = lethalInfo.playerLethal
          ? "💀 Lethal Ready — End Turn?"
          : isPvp
            ? "End Turn & Copy Link?"
            : isBattle
              ? "End Turn?"
              : "Launch Attack?";
      }
      if (etpYes) {
        etpYes.textContent = lethalInfo.playerLethal
          ? "💀 Yes, Finish Turn!"
          : isPvp
            ? "✓ Yes, End & Link"
            : isBattle
              ? "✓ Yes, End Turn"
              : "⚔️ Yes, Launch!";
      }
      if (etpHint) {
        const spellReady = isBattle && (snapshot.playerMp ?? 0) >= (snapshot.playerMaxMp || 100);
        const freeReinforce = isBattle && isFreeReinforceAvailable(snapshot);
        let hintText = "";
        if (spellReady) {
          const spName = HERO_SPELLS[snapshot.heroSpellId]?.name || "Hero Spell";
          hintText = `⚡ ${spName} is READY! Click "Not Yet" to cast first.`;
        } else if (freeReinforce) {
          hintText = `👑 Free Reinforce available! Click "Not Yet" to call troops first.`;
        } else if (lethalInfo.enemyLethal) {
          hintText = `⚠️ Incoming enemy lethal — Undo or cast a spell if you can!`;
        }
        etpHint.textContent = hintText;
        etpHint.classList.toggle("hidden", !hintText);
      }
      if (!wasEndTurnPromptOpen) {
        $("btn-etp-yes")?.focus?.({ preventScroll: true });
      }
    }
    wasEndTurnPromptOpen = showEtp;
  }

  const reinforceInfo = isBattle ? getReinforceSummary(snapshot, snapshot.player) : null;

  const reinforceBtn = $("btn-reinforce");
  if (reinforceBtn) {
    reinforceBtn.classList.toggle("hidden", !isBattle);
    if (isBattle && reinforceInfo) {
      const isFree = isFreeReinforceAvailable(snapshot);
      const isFull = reinforceInfo.tilesAvailable <= 0;
      reinforceBtn.disabled = !reinforceInfo.canReinforce;
      reinforceBtn.classList.toggle("is-free", !isFull && isFree && reinforceInfo.canReinforce);
      reinforceBtn.classList.toggle("is-full", isFull);
      const rLabel = $("reinforce-label");
      const rCost = $("reinforce-cost");
      const rNum = $("player-reserves-num");
      if (rLabel) rLabel.textContent = isFull ? "Army Full" : "Reinforce";
      if (rCost) {
        rCost.textContent = isFull
          ? `${reinforceInfo.occupiedTiles}/${reinforceInfo.tileCap} tiles`
          : isFree
            ? "FREE · Swift Boots"
            : "1 Move";
      }
      if (rNum) rNum.textContent = isFull ? "MAX" : `+${reinforceInfo.tilesAvailable}`;
      reinforceBtn.title = isFull
        ? `Board at cap (${reinforceInfo.occupiedTiles}/${reinforceInfo.tileCap} tiles)`
        : `Call Reinforcements: +${reinforceInfo.tilesAvailable} tile${reinforceInfo.tilesAvailable === 1 ? "" : "s"} (${isFree ? "Free" : "1 Move"})`;
    }
  }

  const artSection = $("artifact-section");
  const artSel = $("artifact-select");
  const artDesc = $("artifact-desc");
  if (artSection) {
    artSection.classList.toggle("hidden", !isBattle);
    if (isBattle) {
      const artId = snapshot.artifact || "none";
      if (artSel) {
        artSel.value = artId;
        artSel.disabled = Boolean(snapshot.outcome) || (snapshot.turn || 1) > 1 || history.length > 0;
      }
      if (artDesc) artDesc.textContent = ARTIFACTS[artId]?.desc || "";
    }
  }

  const spellSection = $("hero-spell-section");
  const spellSel = $("hero-spell-select");
  const spellDesc = $("hero-spell-desc");
  const castBtn = $("btn-cast-spell");
  if (spellSection) spellSection.classList.toggle("hidden", !isBattle);
  if (isBattle) {
    const spellId = HERO_SPELLS[snapshot.heroSpellId] ? snapshot.heroSpellId : "smite";
    const spell = HERO_SPELLS[spellId];
    const mp = Math.max(0, snapshot.playerMp ?? 0);
    const mpMax = Math.max(1, snapshot.playerMaxMp || 100);
    const ready = canCastHeroSpell(snapshot);
    if (!ready && isAimingSpell) isAimingSpell = false;
    if (spellSel) {
      spellSel.value = spellId;
      spellSel.disabled = Boolean(snapshot.outcome) || (snapshot.turn || 1) > 1 || history.length > 0;
    }
    if (spellDesc) spellDesc.textContent = spell.desc;
    if (castBtn) {
      const mpPct = Math.round((mp / mpMax) * 100);
      castBtn.disabled = !ready;
      castBtn.classList.toggle("is-ready", ready && !isAimingSpell);
      castBtn.classList.toggle("is-aiming", isAimingSpell);
      castBtn.style.setProperty("--charge-pct", `${mpPct}%`);
      castBtn.title = isAimingSpell
        ? `Aiming ${spell.name} — click any enemy column (or click again to cancel)`
        : `${spell.name} (${mp}/${mpMax} MP) — ${spell.desc}`;
      const labelEl = $("spell-btn-label");
      const nextLabel = isAimingSpell
        ? "AIM"
        : ready
          ? "CAST!"
          : `${mpPct}%`;
      if (labelEl) labelEl.textContent = nextLabel;
      else castBtn.textContent = nextLabel;
    }
  }

  syncHudArt(snapshot);

  const cmdSection = $("commander-section");
  const cmdSel = $("commander-select");
  const cmdDesc = $("commander-desc");
  if (cmdSection) {
    cmdSection.classList.toggle("hidden", !isBattle);
    if (isBattle) {
      const pCmd = getCommander(snapshot.playerCommander, snapshot.playerFaction || "south");
      if (cmdSel) {
        cmdSel.value = pCmd.id;
        cmdSel.disabled = Boolean(snapshot.outcome) || (snapshot.turn || 1) > 1 || history.length > 0;
      }
      if (cmdDesc) {
        cmdDesc.textContent = pCmd.wallTraitLabel
          ? `${pCmd.wallName} (${pCmd.wallTraitLabel}): ${pCmd.wallTraitDesc}`
          : pCmd.bio;
      }
    }
  }

  const loadoutSection = $("loadout-section");
  if (loadoutSection) {
    const pFac = snapshot.playerFaction || "south";
    const facObj = hasOwn(FACTIONS, pFac) ? FACTIONS[pFac] : FACTIONS.south;
    const hasVariants = ["R", "B", "G"].some((c) => facObj.elitesByColor[c].length > 1 || facObj.championsByColor[c].length > 1);
    loadoutSection.classList.toggle("hidden", !isBattle || !hasVariants);
    if (isBattle && hasVariants) {
      const ld = normalizeLoadout(snapshot.playerLoadout, pFac);
      const locked = Boolean(snapshot.outcome) || (snapshot.turn || 1) > 1 || history.length > 0;
      for (const col of ["R", "B", "G"]) {
        const lc = col.toLowerCase();
        const eSel = $(`loadout-elite-${lc}`);
        const cSel = $(`loadout-champ-${lc}`);
        if (eSel) {
          if (eSel.dataset.faction !== pFac) {
            eSel.dataset.faction = pFac;
            eSel.innerHTML = "";
            facObj.elitesByColor[col].forEach((id) => {
              const d = UNIT_TYPES[id];
              const opt = document.createElement("option");
              opt.value = id;
              opt.textContent = `${d.name.split(" ").slice(-1)[0]} (${d.charge}T)`;
              opt.title = `${d.name} (${d.baseDmg} DMG, ${d.charge}T) — ${d.traitDesc}`;
              eSel.appendChild(opt);
            });
          }
          eSel.value = ld.elites[col];
          eSel.disabled = locked;
        }
        if (cSel) {
          if (cSel.dataset.faction !== pFac) {
            cSel.dataset.faction = pFac;
            cSel.innerHTML = "";
            facObj.championsByColor[col].forEach((id) => {
              const d = UNIT_TYPES[id];
              const opt = document.createElement("option");
              opt.value = id;
              opt.textContent = `${d.name.split(" ").slice(-1)[0]} (${d.charge}T)`;
              opt.title = `${d.name} (${d.baseDmg} DMG, ${d.charge}T) — ${d.traitDesc}`;
              cSel.appendChild(opt);
            });
          }
          cSel.value = ld.champions[col];
          cSel.disabled = locked;
        }
      }
      const hint = $("loadout-hint");
      if (hint) {
        hint.textContent = locked
          ? "Army Loadout locked for this battle."
          : `Swap ${facObj.name} Elites & Champions before Turn 1 move 1.`;
      }
    }
  }

  const reservesEl = $("reserves-display");
  if (reservesEl) {
    reservesEl.classList.toggle("hidden", !isBattle);
    if (isBattle && reinforceInfo) {
      const { occupiedTiles, tileCap, tilesAvailable, activeElites, maxActiveElites, activeChamps, maxActiveChamps, reserves } = reinforceInfo;
      const eLabel = reserves.elites === 1 ? "1 Elite" : `${reserves.elites} Elites`;
      const cLabel = reserves.champions === 1 ? "1 Champ" : `${reserves.champions} Champs`;
      reservesEl.innerHTML = "";
      const row1 = document.createElement("div");
      row1.className = "reserves-row reserves-cap";
      row1.textContent = tilesAvailable > 0
        ? `Army: ${occupiedTiles}/${tileCap} (+${tilesAvailable} open)`
        : `Army: ${occupiedTiles}/${tileCap} (At Cap)`;
      const row2 = document.createElement("div");
      row2.className = "reserves-row reserves-pool";
      row2.textContent = `Pool: ∞ Core · ${eLabel} (${activeElites}/${maxActiveElites}) · ${cLabel} (${activeChamps}/${maxActiveChamps})`;
      reservesEl.appendChild(row1);
      reservesEl.appendChild(row2);
    }
  }

  const victoryBanner = $("victory-banner");
  const nextLevelBtn = $("btn-next-level");
  const victoryLabel = $("victory-label");
  const hasNext = activeStarterIndex !== null && activeStarterIndex >= 0 && activeStarterIndex < STARTER_PUZZLES.length - 1;
  if (victoryBanner) {
    const isVictory = mode === "play" && snapshot.outcome === "victory";
    victoryBanner.classList.toggle("hidden", !isVictory);
    if (nextLevelBtn) nextLevelBtn.classList.toggle("hidden", !hasNext);
    if (victoryLabel) {
      const baseWin = (isVictory && !hasNext && activeStarterIndex === STARTER_PUZZLES.length - 1)
        ? "🏆 Victory! All levels complete!"
        : "🏆 Victory!";
      victoryLabel.textContent = (isVictory && lastVictoryXpNote)
        ? `${baseWin} (${lastVictoryXpNote})`
        : baseWin;
    }
  }

  renderOutcomeOverlay(snapshot, hasNext);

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
  const summaryEl = $("formations-summary");
  if (summaryEl) {
    summaryEl.textContent = `${formations} Formation${formations === 1 ? "" : "s"} · ${totalDmg} DMG`;
    summaryEl.classList.toggle("has-formations", formations > 0);
  }
  onboarding.sync({ mode, activeStarterIndex, state: snapshot });
}

function getUnitTooltip(u, isEnemy, levelMode = "puzzle") {
  if (isEnemy && !u.state) {
    if (u.isWall) return `Enemy Wall (${u.hp} HP) — Blocks direct shots; bypassed by Indirect.`;
    const def = UNIT_TYPES[u.typeId || "E"] || UNIT_TYPES.E;
    const sizeInfo = u.w > 1 || u.h > 1 ? ` ${u.w}×${u.h}` : "";
    const timerInfo = u.timer != null ? `, attacks in ${u.timer}T for ${u.atk ?? def.defaultAtk ?? 6} ATK` : "";
    return `${def.name}${sizeInfo} (${u.hp} HP${timerInfo})`;
  }
  const def = getUnitDef(u.typeId || u.color, state?.customUnits);
  if (!def) return "";
  const prefix = isEnemy ? "AI " : "";
  if (u.state === "wall") {
    const tierStr = (u.wallTier || 1) > 1 ? ` Tier ${wallTierLabel(u.wallTier)}` : "";
    const dismissHint = isEnemy ? "" : " (Right-click/Dismiss to remove)";
    const cmd = isEnemy
      ? getCommander(state?.enemyCommander, state?.enemyFaction || "north")
      : getCommander(state?.playerCommander, state?.playerFaction || "south");
    const wallName = cmd ? cmd.wallName : `${prefix}Wall`;
    let traitHint = "";
    if (levelMode === "battle" && cmd?.wallTrait === "fortify_aura") {
      traitHint = ` · ${cmd.wallTraitLabel}: Tier II+ upgrades grant +2 HP to adjacent walls`;
    } else if (levelMode === "battle" && cmd?.wallTrait === "soul_siphon") {
      traitHint = ` · ${cmd.wallTraitLabel}: Grants +4 MP when destroyed`;
    } else if (levelMode === "battle" && cmd?.wallTrait === "regrowth") {
      traitHint = ` · ${cmd.wallTraitLabel}: Regenerates +2 HP each turn`;
    } else if (levelMode === "battle" && cmd?.wallTrait === "arcane_conduit") {
      traitHint = ` · ${cmd.wallTraitLabel}: Channels +5 MP whenever hit by an enemy attack`;
    }
    return `${wallName}${tierStr} (${u.hp} HP) — Blocks incoming attacks; fuses with adjacent same-tier walls${traitHint}${dismissHint}`;
  }
  const traitStr = def.traitLabel ? ` — ${def.traitLabel}: ${def.traitDesc}` : "";
  if (levelMode === "battle" && u.state === "attack" && u.fullDmg && u.dmg < u.fullDmg) {
    return `${prefix}${def.name} (Charging: ${u.dmg}/${u.fullDmg} DMG, ${u.turnsLeft}T left)${traitStr}`;
  }
  if (levelMode === "battle" && u.state === "idle") {
    const maxIdle = IDLE_UNIT_HP[u.tier] ?? 4;
    const curIdle = u.hp ?? maxIdle;
    return `${prefix}${def.name} (Idle Shield: ${curIdle} HP — dies if hit, blocks up to ${curIdle} DMG · ${def.baseDmg} DMG, ${def.charge}T charge)${traitStr}`;
  }
  return `${prefix}${def.name} (${def.baseDmg} DMG, ${def.charge}T charge)${traitStr}`;
}

function renderGrid(container, grid, isEnemy, levelMode = "puzzle", snapshotRef = state) {
  container.innerHTML = "";
  const sc = snapshotRef?.scenario || null;
  const nextCoreCol = (sc?.type === "weak_spot_boss" && Array.isArray(sc.weakSpotCols))
    ? sc.weakSpotCols[((sc.weakSpotIdx || 0) + 1) % sc.weakSpotCols.length]
    : -1;

  // Pre-compute Same-Turn Sync Link counts & 1x3 Core formation row spans
  const isBattle = levelMode === "battle";
  const activeLinkCounts = new Map();
  const formationRows = new Map();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = grid[r][c];
      if (!u || u.state !== "attack") continue;
      if (u.isHead && u.isAnchor) {
        const lKey = isBattle ? `${u.color}_${u.turnsLeft ?? 0}` : u.color;
        activeLinkCounts.set(lKey, (activeLinkCounts.get(lKey) || 0) + 1);
      }
      if (u.formationId != null && u.isAnchor !== false && (u.w || 1) === 1 && (u.h || 1) === 1) {
        if (!formationRows.has(u.formationId)) formationRows.set(u.formationId, []);
        formationRows.get(u.formationId).push(r);
      }
    }
  }
  for (const rowsArr of formationRows.values()) rowsArr.sort((a, b) => a - b);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = `cell ${(r + c) % 2 === 1 ? "alt" : ""}`;
      if (sc?.type === "color_sanctum" && Array.isArray(sc.laneColors) && sc.laneColors[c]) {
        cell.classList.add(`conduit-lane-${sc.laneColors[c]}`);
      }
      if (isEnemy && sc?.type === "weak_spot_boss" && r === (sc.hullRow ?? (ROWS - 1)) && c === nextCoreCol) {
        cell.classList.add("weak-spot-next");
      }
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.setAttribute("role", "gridcell");
      cell.tabIndex = (r === 0 && c === 0) ? 0 : -1;

      const u = grid[r][c];
      if (u) cell.title = getUnitTooltip(u, isEnemy, levelMode);

      if (u && u.isAnchor !== false) {
        const isAiUnit = isEnemy && Boolean(u.state);
        const div = document.createElement("div");
        div.className = `unit color-${u.color}`;
        if (isAiUnit) div.classList.add("is-ai-army");
        if (u.uid) {
          div.dataset.tileKey = `${u.uid}_0_0`;
        }
        if (u.w === 1 && u.h === 2) div.classList.add("size-1x2");
        if (u.w === 2 && u.h === 2) div.classList.add("size-2x2");
        if (u.tier === "elite" || u.tier === "enemy_elite") div.classList.add("tier-elite");
        if (u.tier === "champion" || u.tier === "enemy_champion") div.classList.add("tier-champion");

        if (u.state === "wall" || (isEnemy && u.isWall)) div.classList.add("is-wall");
        if (u.state === "wall" && (u.wallTier || 1) > 1) div.classList.add("is-wall-fused");
        if (isEnemy && u.isWall) div.classList.add("enemy-wall");

        let formRole = null;
        if (u.state === "attack") {
          div.classList.add("is-attack", isEnemy ? "form-dir-down" : "form-dir-up");
          if (isBattle && (u.turnsLeft ?? 0) <= 1) div.classList.add("is-imminent");
          if ((u.w || 1) > 1 || (u.h || 1) > 1) {
            formRole = "single";
          } else {
            const fRows = formationRows.get(u.formationId);
            if (fRows && fRows.length >= 2) {
              const frontR = isEnemy ? fRows[fRows.length - 1] : fRows[0];
              const rearR = isEnemy ? fRows[0] : fRows[fRows.length - 1];
              formRole = r === frontR ? "head" : r === rearR ? "tail" : "mid";
            } else {
              formRole = "single";
            }
          }
          div.classList.add(`form-${formRole}`);
        }
        if (u.state === "attack" && (u.fusionCount || 1) > 1) div.classList.add("is-fused");
        if (!isEnemy && selectedUid && u.uid === selectedUid) div.classList.add("selected");

        const uKey = u.typeId || u.color;
        const unitDef = getUnitDef(uKey, state?.customUnits) || UNIT_TYPES.E;
        const fallbackSvg = (u.state === "wall")
          ? ((u.wallTier || 1) >= 3 ? WALL_TIER3_SVG : (u.wallTier || 1) === 2 ? WALL_TIER2_SVG : WALL_SVG)
          : (isEnemy && u.isWall)
            ? WALL_SVG
            : unitDef.svg;
        const artSrc = getArtSrc(artStyle, u, isEnemy);

        if (artSrc) {
          div.classList.add("has-art");
          const img = document.createElement("img");
          img.className = "unit-art";
          img.src = artSrc;
          img.alt = (u.state === "wall" || (isEnemy && u.isWall))
            ? "Wall"
            : (unitDef.name || "Unit");
          img.draggable = false;
          img.addEventListener("error", () => {
            if (!img.dataset.triedFallback && artStyle !== "chiaroscuro") {
              const fbSrc = getArtSrc("chiaroscuro", u, isEnemy);
              if (fbSrc && fbSrc !== img.src) {
                img.dataset.triedFallback = "1";
                img.src = fbSrc;
                return;
              }
            }
            div.classList.remove("has-art");
            img.remove();
            div.insertAdjacentHTML("afterbegin", fallbackSvg);
          });
          div.appendChild(img);
        } else {
          div.innerHTML = fallbackSvg;
        }

        // Colorblind-accessible geometric suit emblem (◆ Red / ● Blue / ▲ Green)
        const isFactionToken = u.state !== "wall" && !(isEnemy && u.isWall) && hasOwn(COLOR_SHAPES, u.color);
        const showShapePip = isFactionToken && (u.state !== "attack" || u.isHead);
        if (showShapePip) {
          const shapePip = document.createElement("span");
          shapePip.className = `color-shape-pip shape-${u.color}${isAiUnit ? " pip-ai" : ""}`;
          shapePip.textContent = COLOR_SHAPES[u.color];
          shapePip.setAttribute("aria-hidden", "true");
          div.appendChild(shapePip);
        }

        if (u.tier === "elite" || u.tier === "champion" || u.tier === "enemy_elite" || u.tier === "enemy_champion") {
          const pip = document.createElement("span");
          pip.className = isEnemy ? "tier-pip tier-pip-top" : "tier-pip";
          pip.textContent = (u.tier === "champion" || u.tier === "enemy_champion") ? "★★" : "★";
          div.appendChild(pip);
        }

        if (u.typeId === "OBJ_CART") {
          div.classList.add("is-objective-cart");
          const b = document.createElement("span");
          b.className = "badge badge-obj-cart";
          const dir = (sc?.patrolDir ?? 1) > 0 ? "→" : "←";
          b.textContent = `SAFE ${dir}`;
          div.appendChild(b);
        } else if (u.typeId === "OBJ_SEAL") {
          div.classList.add("is-objective-seal");
          const b = document.createElement("span");
          b.className = "badge badge-obj-seal";
          b.textContent = `☀️${u.hp}`;
          div.appendChild(b);
        } else if (u.typeId === "OBJ_PILLAR" || u.state === "obstacle") {
          div.classList.add("is-objective-pillar");
        } else if (u.typeId === "OBJ_ARMOR") {
          div.classList.add("is-objective-armor");
          const b = document.createElement("span");
          b.className = "badge badge-obj-armor";
          b.textContent = "🛡️∞";
          div.appendChild(b);
        } else if (u.typeId === "OBJ_CORE") {
          div.classList.add("is-objective-core");
          const b = document.createElement("span");
          b.className = "badge badge-obj-core";
          b.textContent = "🔥WEAK";
          div.appendChild(b);
        } else if (isEnemy && !isAiUnit) {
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
        } else if (u.state === "wall") {
          const b = document.createElement("span");
          b.className = "badge";
          b.textContent = u.hp;
          div.appendChild(b);

          if ((u.wallTier || 1) > 1) {
            const wt = document.createElement("span");
            wt.className = "badge badge-wall-tier";
            wt.textContent = wallTierLabel(u.wallTier);
            div.appendChild(wt);
          }
        } else if (u.state === "idle" && (levelMode === "battle" || u.hp != null)) {
          const maxIdle = IDLE_UNIT_HP[u.tier] ?? 4;
          const curIdle = u.hp ?? maxIdle;
          const b = document.createElement("span");
          b.className = curIdle < maxIdle ? "badge badge-idle-hp is-damaged" : "badge badge-idle-hp";
          b.textContent = curIdle;
          div.appendChild(b);
        } else if (u.state === "attack" && u.isHead) {
          const dirArrow = isEnemy ? "▼" : "▲";
          const isRamping = levelMode === "battle" && u.fullDmg && u.dmg < u.fullDmg;
          const b = document.createElement("span");
          b.className = isRamping ? "badge badge-top badge-ramping" : "badge badge-top";
          b.textContent = isRamping ? `${dirArrow}${u.dmg}→${u.fullDmg}⚔` : `${dirArrow}${u.dmg}⚔`;
          div.appendChild(b);

          const lKey = isBattle ? `${u.color}_${u.turnsLeft ?? 0}` : u.color;
          const linkCount = activeLinkCounts.get(lKey) || 1;
          if (linkCount >= 2) {
            div.classList.add("is-linked");
            const lb = document.createElement("span");
            lb.className = "badge badge-linked";
            lb.textContent = `🔗${linkCount}`;
            div.appendChild(lb);
          }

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
        } else if (u.state === "attack" && !u.isHead && (formRole === "mid" || formRole === "tail")) {
          const chev = document.createElement("span");
          chev.className = "charge-tail-chevron";
          chev.textContent = isEnemy ? "▾" : "▴";
          chev.setAttribute("aria-hidden", "true");
          div.appendChild(chev);
        }
        cell.appendChild(div);
      }

      container.appendChild(cell);
    }
  }
}

function getCellCoords(e, gridEl) {
  const cell = e.target?.closest?.(".cell");
  if (!cell || !gridEl.contains(cell)) return null;
  const r = Number(cell.dataset.r);
  const c = Number(cell.dataset.c);
  if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
  return { cell, r, c };
}

function attachGridEvents(gridEl, isEnemy) {
  if (!gridEl) return;

  gridEl.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    // Arm long-press strictly for touch/pen so desktop left-click holds never trigger accidental dismiss
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    const hit = getCellCoords(e, gridEl);
    if (!hit) return;
    cancelLongPress();
    const { r, c } = hit;
    const entry = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      timer: setTimeout(() => {
        if (activeLongPress !== entry) return;
        activeLongPress = null;
        lastLongPressAt = Date.now();
        if (navigator.vibrate) navigator.vibrate(25);
        onCellRightClick(r, c, isEnemy);
      }, LONG_PRESS_MS)
    };
    activeLongPress = entry;
  });

  gridEl.addEventListener("pointermove", (e) => {
    if (activeLongPress && e.pointerId === activeLongPress.pointerId) {
      const dx = e.clientX - activeLongPress.startX;
      const dy = e.clientY - activeLongPress.startY;
      if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_TOLERANCE_PX) {
        cancelLongPress();
      }
    }
    if (e.pointerType !== "mouse") return;
    const hit = getCellCoords(e, gridEl);
    if (!hit) return;
    const inspectKey = `${isEnemy ? "e" : "p"}_${hit.r}_${hit.c}`;
    if (lastInspectKey !== inspectKey) {
      lastInspectKey = inspectKey;
      updateUnitInspector(hit.r, hit.c, isEnemy);
    }
    if (!isEnemy) {
      if (lastPlayerHoverCol !== hit.c) {
        lastPlayerHoverCol = hit.c;
        updateDropPreview(hit.c);
      }
    } else if (lastEnemyHoverCol !== hit.c) {
      lastEnemyHoverCol = hit.c;
      updateSpellAim(hit.c);
    }
  });

  gridEl.addEventListener("pointerup", cancelLongPress);
  gridEl.addEventListener("pointercancel", cancelLongPress);
  gridEl.addEventListener("pointerleave", () => {
    cancelLongPress();
    lastInspectKey = null;
    clearUnitInspector();
    if (!isEnemy) {
      lastPlayerHoverCol = null;
      clearDropPreview();
    } else {
      lastEnemyHoverCol = null;
      clearSpellAim();
    }
  });

  gridEl.addEventListener("click", (e) => {
    const hit = getCellCoords(e, gridEl);
    if (!hit) return;
    if (Date.now() - lastLongPressAt < LONG_PRESS_SUPPRESS_MS) return;
    onCellClick(hit.r, hit.c, isEnemy);
  });

  gridEl.addEventListener("contextmenu", (e) => {
    const hit = getCellCoords(e, gridEl);
    if (!hit) return;
    e.preventDefault();
    cancelLongPress();
    // Suppress Android's native contextmenu firing right after touch long-press
    if (Date.now() - lastLongPressAt < LONG_PRESS_SUPPRESS_MS) return;
    onCellRightClick(hit.r, hit.c, isEnemy);
  });

  gridEl.addEventListener("keydown", (e) => {
    const hit = getCellCoords(e, gridEl);
    if (!hit) return;
    const { cell, r, c } = hit;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onCellClick(r, c, isEnemy);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onCellRightClick(r, c, isEnemy);
      return;
    }
    let nr = r;
    let nc = c;
    if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
    else if (e.key === "ArrowDown") nr = Math.min(ROWS - 1, r + 1);
    else if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
    else if (e.key === "ArrowRight") nc = Math.min(COLS - 1, c + 1);
    else return;
    e.preventDefault();
    const nextCell = getCellEl(gridEl, nr, nc);
    if (nextCell) {
      cell.tabIndex = -1;
      nextCell.tabIndex = 0;
      nextCell.focus();
    }
  });
}

function clearDropPreview() {
  const pGrid = $("player-grid");
  if (!pGrid) return;
  pGrid.querySelectorAll?.(".cell.drop-preview").forEach((el) => el.classList.remove("drop-preview"));
  pGrid.querySelectorAll?.(".drop-preview-tag").forEach((el) => el.remove());
}

function clearSpellAim() {
  const eGrid = $("enemy-grid");
  if (!eGrid) return;
  eGrid.querySelectorAll?.(".cell.spell-aim").forEach((el) => el.classList.remove("spell-aim"));
}

function updateSpellAim(targetCol) {
  clearSpellAim();
  if (!isAimingSpell || mode !== "play" || activeAnimKind === "combat") return;
  const eGrid = $("enemy-grid");
  if (!eGrid) return;
  for (let r = 0; r < ROWS; r++) {
    getCellEl(eGrid, r, targetCol)?.classList.add("spell-aim");
  }
}

function cancelSpellAim() {
  if (!isAimingSpell) return;
  isAimingSpell = false;
  clearSpellAim();
  render();
}

function updateDropPreview(targetCol) {
  clearDropPreview();
  if (mode !== "play" || activeAnimKind === "combat" || selectedUid === null) return;
  if (state.moves <= 0 || state.outcome) return;

  const info = findUnitAnchorByUid(state.player, selectedUid);
  if (!info) return;

  const drop = resolvePlayerDrop(state.player, info, targetCol);
  if (!drop) return;

  const trial = cloneState(state);
  removeUnitByUid(trial.player, selectedUid);

  const pGrid = $("player-grid");
  for (let dr = 0; dr < info.unit.h; dr++) {
    for (let dc = 0; dc < info.unit.w; dc++) {
      getCellEl(pGrid, drop.r + dr, drop.c + dc)?.classList.add("drop-preview");
    }
  }

  placePlayerUnit(trial.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid }, trial.customUnits);
  const simSteps = resolveBoard(trial, "move");
  const types = new Set(simSteps.map((s) => s.type));

  let label = "";
  let variant = "gold";
  if (types.has("fusion")) {
    label = "FUSION!";
    variant = "gold";
  } else if (types.has("chain")) {
    label = "CHAIN +1!";
    variant = "green";
  } else if (types.has("attack")) {
    const atkStep = simSteps.find((s) => s.type === "attack");
    const isBattleSim = trial.mode === "battle";
    let newTurnsLeft = atkStep.turnsLeft ?? null;
    if (isBattleSim && atkStep.formationId != null) {
      for (let rr = 0; rr < ROWS && newTurnsLeft === null; rr++) {
        for (let cc = 0; cc < COLS; cc++) {
          const u = trial.player[rr][cc];
          if (u && u.state === "attack" && u.isHead && u.isAnchor && u.formationId === atkStep.formationId) {
            newTurnsLeft = u.turnsLeft ?? 0;
            break;
          }
        }
      }
    }
    let sameColorSynced = 0;
    for (let rr = 0; rr < ROWS; rr++) {
      for (let cc = 0; cc < COLS; cc++) {
        const u = trial.player[rr][cc];
        if (!u || u.state !== "attack" || !u.isHead || !u.isAnchor || u.color !== atkStep.color) continue;
        if (isBattleSim && (newTurnsLeft === null || (u.turnsLeft ?? 0) !== newTurnsLeft)) continue;
        sameColorSynced++;
      }
    }
    if (sameColorSynced >= 2) {
      label = "LINK!";
      variant = atkStep.color === "G" ? "green" : atkStep.color === "B" ? "blue" : "gold";
    } else {
      label = "ATTACK!";
      variant = "gold";
    }
  } else if (types.has("wall_fuse")) {
    label = "WALL UP!";
    variant = "blue";
  } else if (types.has("wall")) {
    label = "WALL!";
    variant = "blue";
  }

  if (label) {
    const anchorCell = getCellEl(pGrid, drop.r, drop.c);
    if (anchorCell) {
      const tag = document.createElement("span");
      tag.className = `drop-preview-tag tag-${variant}`;
      tag.textContent = label;
      anchorCell.appendChild(tag);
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

function prefersReducedMotion() {
  try {
    return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}, durMs = 320) {
  if (!document.createElementNS) return null;
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.setAttribute("class", v);
    else el.setAttribute(k, String(v));
  }
  const scaled = Math.max(90, Math.round(durMs * speedFactor()));
  el.style.setProperty("--vfx-dur", `${scaled}ms`);
  return el;
}

function getStageCellCenter(gridEl, r, c) {
  const stage = $("battlefield-stage");
  const cell = getCellEl(gridEl, r, c);
  if (!stage || !cell || !stage.getBoundingClientRect || !cell.getBoundingClientRect) return null;
  const sr = stage.getBoundingClientRect();
  const cr = cell.getBoundingClientRect();
  if (!cr.width && !cr.height) return null;
  return {
    x: cr.left - sr.left + cr.width / 2,
    y: cr.top - sr.top + cr.height / 2,
    size: cr.width || 48
  };
}

function addVfxNode(node, lifetimeMs = 360) {
  const layer = $("vfx-layer");
  if (!layer || !node) return;
  layer.appendChild(node);
  setTimeout(() => node.remove?.(), Math.max(100, Math.round(lifetimeMs * speedFactor())));
}

function triggerClassPulse(el, cls, ms = 360) {
  if (!el) return;
  el.classList.remove(cls);
  el.getBoundingClientRect?.();
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), Math.max(100, Math.round(ms * speedFactor())));
}

function buildCombatVfxCtx() {
  return {
    getState: () => state,
    getAnimRunId: () => animRunId,
    prefersReducedMotion,
    speedFactor,
    delay,
    getCellEl,
    getStageCellCenter,
    svgEl,
    addVfxNode,
    triggerClassPulse,
    spawnCallout
  };
}

async function playVolleyVfx(step, prevSnap, myRunId = animRunId) {
  if (prefersReducedMotion()) return;
  const eGrid = $("enemy-grid");
  const typeId = step.typeId;
  const def = getUnitDef(typeId, state?.customUnits);
  const impacts = step.impactCells || [{ r: ROWS - 1, c: step.col, isHero: false }];

  // 2x2 Champion volleys across ALL 4 Commanders fire dramatic dual-lane spritesheet bursts!
  if (def?.tier === "champion") {
    const champCols = [...new Set(impacts.map((imp) => imp.c))];
    playChampionBurst(def.trait, def.color, champCols, {
      gridEl: eGrid,
      direction: "up",
      speedFactor: speedFactor(),
      reducedMotion: prefersReducedMotion()
    });
    triggerClassPulse(eGrid, "vfx-heavy-shake", 260);
  }

  const headUnit = prevSnap?.player?.[step.row ?? 0]?.[step.col];
  await playUnitAttackVfx({
    isEnemy: false,
    typeId,
    srcRow: step.row ?? 0,
    srcCol: step.col ?? 0,
    impacts,
    dmg: headUnit?.dmg ?? step.dmg ?? def?.baseDmg ?? 12,
    fusionCount: headUnit?.fusionCount ?? 1,
    linkCount: headUnit?.linkCount ?? 0,
    arcedWall: Boolean(step.arcedWall),
    linkedHeads: step.linkedHeads || [],
    firebreathRow: step.firebreathRow ?? -1,
    wallShatterCells: step.wallShatterCells || [],
    snipedCells: step.snipedCells || [],
    healed: step.healed || 0,
    fortifiedWallCells: step.fortifiedWallCells || [],
    myRunId
  }, buildCombatVfxCtx());
}

const LINK_COLORS = {
  R: { glow: "rgba(232, 66, 58, 0.72)", core: "#ff9e96" },
  B: { glow: "rgba(56, 152, 236, 0.75)", core: "#a8dcff" },
  G: { glow: "rgba(58, 206, 98, 0.78)", core: "#b8ffca" }
};

function playLinkFeedback(snapshot, color, targetCol = null, formationId = null, stepTurnsLeft = null) {
  if (prefersReducedMotion()) return;
  const pGrid = $("player-grid");
  if (!pGrid || !snapshot?.player) return;

  // In Battle Mode, Same-Turn Sync Linking applies: resolve the EXACT newly formed
  // formation's remaining turnsLeft so mismatched timers NEVER show a false link.
  let targetTurnsLeft = null;
  if (snapshot.mode === "battle") {
    if (formationId != null) {
      for (let r = 0; r < ROWS && targetTurnsLeft === null; r++) {
        for (let c = 0; c < COLS; c++) {
          const cand = snapshot.player[r]?.[c];
          if (cand && cand.state === "attack" && cand.isHead && cand.isAnchor && cand.formationId === formationId) {
            targetTurnsLeft = cand.turnsLeft ?? 0;
            break;
          }
        }
      }
    }
    if (targetTurnsLeft === null && stepTurnsLeft != null) {
      targetTurnsLeft = stepTurnsLeft;
    }
    if (targetTurnsLeft === null && targetCol != null) {
      for (let r = ROWS - 1; r >= 0; r--) {
        const cand = snapshot.player[r]?.[targetCol];
        if (cand && cand.state === "attack" && cand.isHead && cand.isAnchor && cand.color === color) {
          targetTurnsLeft = cand.turnsLeft ?? 0;
          break;
        }
      }
    }
    if (targetTurnsLeft === null) return;
  }
  const linkedHeads = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = snapshot.player[r][c];
      if (u && u.state === "attack" && u.isHead && u.isAnchor && u.color === color) {
        if (snapshot.mode === "battle" && (u.turnsLeft ?? 0) !== targetTurnsLeft) {
          continue;
        }
        linkedHeads.push({ r, c, formationId: u.formationId, typeId: u.typeId });
      }
    }
  }
  if (linkedHeads.length < 2) return;

  linkedHeads.sort((a, b) => a.c - b.c || a.r - b.r);
  const palette = LINK_COLORS[color] || LINK_COLORS.G;

  // Draw glowing color-coded SVG energy tethers connecting all linked formations (~350ms)
  for (let i = 0; i < linkedHeads.length - 1; i++) {
    const a = getStageCellCenter(pGrid, linkedHeads[i].r, linkedHeads[i].c);
    const b = getStageCellCenter(pGrid, linkedHeads[i + 1].r, linkedHeads[i + 1].c);
    if (!a || !b) continue;
    addVfxNode(svgEl("line", {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      class: "vfx-link-line", stroke: palette.glow, "stroke-width": 8
    }, 350), 370);
    addVfxNode(svgEl("line", {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      class: "vfx-link-line", stroke: palette.core, "stroke-width": 2.6
    }, 350), 370);
  }

  // Synchronized micro-hop & DMG badge bulge across all linked formations
  const fids = new Set(linkedHeads.map((h) => h.formationId));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = snapshot.player[r][c];
      if (!u || !fids.has(u.formationId)) continue;
      const unitEl = getCellEl(pGrid, r, c)?.querySelector(".unit");
      if (!unitEl) continue;
      triggerClassPulse(unitEl, "anim-link-hop", 280);
      if (u.isHead) {
        const dmgBadge = unitEl.querySelector(".badge-top");
        triggerClassPulse(dmgBadge, "anim-badge-bulge", 260);
      }
    }
  }

  const head = linkedHeads[linkedHeads.length - 1];
  const bonus = UNIT_TYPES[head.typeId]?.trait === "link_mastery" ? "+5 LINK!" : "+3 LINK!";
  spawnCallout(pGrid, head.r, head.c, bonus, color === "G" ? "green" : color === "B" ? "blue" : "gold");
  sfx.playLink();
}

async function playFusionSequence(step, prev, myRunId) {
  const pGrid = $("player-grid");
  const reduced = prefersReducedMotion();
  sfx.playFusion();

  if (!reduced && step.frontRow != null && step.rearRow != null) {
    // Beat 1: Magnetic Pull (~160ms) — rear accelerates ease-in into front, front does anticipation squash
    const frontEl = getCellEl(pGrid, step.frontRow, step.col)?.querySelector(".unit");
    const rearEl = getCellEl(pGrid, step.rearRow, step.col)?.querySelector(".unit");
    if (frontEl && rearEl && frontEl.getBoundingClientRect && rearEl.getBoundingClientRect) {
      const frontRect = frontEl.getBoundingClientRect();
      const rearRect = rearEl.getBoundingClientRect();
      const dy = frontRect.top - rearRect.top;
      const pullMs = Math.max(50, Math.round(160 * speedFactor()));

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = prev.player[r][c];
          if (!u) continue;
          const el = getCellEl(pGrid, r, c)?.querySelector(".unit");
          if (!el) continue;
          if (u.formationId === step.frontFormationId) {
            el.style.setProperty?.("--vfx-dur", `${pullMs}ms`);
            el.classList.add("anim-fuse-squash");
          } else if (u.formationId === step.rearFormationId) {
            el.style.transition = `transform ${pullMs}ms cubic-bezier(0.55, 0.05, 0.9, 0.25)`;
            el.style.transform = `translateY(${dy}px) scale(0.92)`;
            el.style.zIndex = "5";
          }
        }
      }
      await delay(160, myRunId);
      if (myRunId !== animRunId) return;
    }
  }

  // Commit merged formation snapshot (FLIP-sliding any other tiles that shifted)
  const beforeRects = capturePlayerRects();
  render(step.snapshot);
  animateFlipSlides(beforeRects);

  const mergedUnits = [];
  let headRow = step.frontRow ?? 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const u = step.snapshot.player[r][c];
      if (!u) continue;
      if (step.frontFormationId ? u.formationId === step.frontFormationId : (c === step.col && u.state === "attack")) {
        const el = getCellEl(pGrid, r, c)?.querySelector(".unit");
        if (el) mergedUnits.push({ el, isHead: u.isHead, r, c });
        if (u.isHead && u.isAnchor) headRow = r;
      }
    }
  }

  if (!reduced) {
    // Beat 2: Invert Flash (~90ms) + expanding shockwave ring in VFX overlay
    mergedUnits.forEach(({ el }) => el.classList.add("anim-fuse-invert"));
    const center = getStageCellCenter(pGrid, headRow, step.col);
    if (center) {
      addVfxNode(svgEl("circle", {
        cx: center.x, cy: center.y, r: center.size * 0.52,
        class: "vfx-fuse-ring", stroke: "#fff4b8"
      }, 240), 260);
      addVfxNode(svgEl("circle", {
        cx: center.x, cy: center.y, r: center.size * 0.36,
        class: "vfx-fuse-ring", stroke: "#ffae2b"
      }, 210), 230);
    }
    await delay(90, myRunId);
    if (myRunId !== animRunId) return;
    mergedUnits.forEach(({ el }) => el.classList.remove("anim-fuse-invert"));

    // Beat 3: Power/Damage Bulge (~200ms) — formation pops, DMG & 2x badges bulge
    mergedUnits.forEach(({ el, isHead }) => {
      triggerClassPulse(el, "anim-fuse-pop", 220);
      if (isHead) {
        triggerClassPulse(el.querySelector(".badge-top"), "anim-badge-bulge", 240);
        triggerClassPulse(el.querySelector(".badge-fuse"), "anim-badge-bulge", 240);
      }
    });
  }

  spawnCallout(pGrid, headRow, step.col, "FUSION!", "gold");
  setToast(step.text);
  logEvent(step.text);
  await delay(reduced ? 160 : 200, myRunId);
}

async function playSteps(steps, preSnapshot, kind = "board") {
  const myRunId = ++animRunId;
  activeAnimKind = kind;
  isAnimating = true;
  skipCombatDelay = false;
  pendingStepLogs = steps.map((s) => s.text || "");
  let prev = preSnapshot;

  try {
    for (let i = 0; i < steps.length; i++) {
      if (myRunId !== animRunId) return false;
      const step = steps[i];
      pendingStepLogs = steps.slice(i + 1).map((s) => s.text || "");

      if (step.type === "volley") {
        sfx.playVolley(step.typeId);
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (prev.player[r][c]?.state === "attack" && !step.snapshot.player[r][c]) {
              getCellEl($("player-grid"), r, c)?.querySelector(".unit")?.classList.add("anim-lunge");
            }
          }
        }
        await playVolleyVfx(step, prev, myRunId);
        if (myRunId !== animRunId) return false;
      if (step.healed > 0) {
        spawnCallout($("player-grid"), 0, step.col, `+${step.healed} HP`, "green");
        if (step.snapshot?.mode === "battle") triggerClassPulse($("player-hp-wrap"), "vfx-heal-shimmer", 380);
      }
      if (step.fortifiedCount > 0 && !step.fortifiedWallCells?.length) {
        spawnCallout($("player-grid"), 0, step.col, "WALLS +5", "blue");
      }
      await delay(170, myRunId);
      if (myRunId !== animRunId) return;

      const getEnemyEffectiveHp = (e) => {
        if (!e) return 0;
        if (e.state === "attack") return e.dmg ?? 1;
        if (e.hp != null) return e.hp;
        return e.state === "idle" ? (IDLE_UNIT_HP[e.tier] ?? 4) : 9;
      };

      (step.coverWallCells || []).forEach((wc) => {
        const wEl = getCellEl($("enemy-grid"), wc.r, wc.c)?.querySelector(".unit");
        triggerClassPulse(wEl, "vfx-wall-glow", 360);
        spawnCallout($("enemy-grid"), wc.r, wc.c, "COVER ½", "blue");
      });
      (step.heroShieldedCols || []).forEach((hc) => {
        spawnCallout($("enemy-grid"), 0, hc, "WALL SHIELDS HERO!", "blue");
      });

      let anyHit = false;
      for (let er = 0; er < ROWS; er++) {
        for (let ec = 0; ec < COLS; ec++) {
          const beforeEnemy = prev.enemy[er][ec];
          const afterEnemy = step.snapshot.enemy[er][ec];
          const beforeVal = getEnemyEffectiveHp(beforeEnemy);
          const afterVal = getEnemyEffectiveHp(afterEnemy);
          if (beforeEnemy && beforeEnemy.isAnchor !== false && (!afterEnemy || afterVal < beforeVal)) {
            anyHit = true;
            const dealt = Math.max(1, beforeVal - afterVal);
            const cell = getCellEl($("enemy-grid"), er, ec);
            const uEl = cell?.querySelector(".unit");
            uEl?.classList.add("anim-hit", "anim-hit-flash");
            if ((beforeEnemy.isWall || beforeEnemy.state === "wall") && !afterEnemy) {
              spawnWallDebris(getStageCellCenter($("enemy-grid"), er, ec), buildCombatVfxCtx());
            }
            spawnCallout($("enemy-grid"), er, ec, `-${dealt}`, "dmg");
          }
        }
      }
      if (anyHit || step.heroDmg > 0) sfx.playHit();
      if (step.heroDmg > 0 && step.snapshot.mode === "battle") {
        spawnCallout($("enemy-grid"), 0, step.col, `HERO -${step.heroDmg}`, "dmg");
        const vDef = getUnitDef(step.typeId, state?.customUnits);
        const beamColors = vDef?.color === "B" ? ["#4ab8ff", "#eef9ff"] : vDef?.color === "G" ? ["#38d66b", "#dcffe6"] : ["#ff5a36", "#ffe596"];
        playHeroOverflowBeam(getStageCellCenter($("enemy-grid"), 0, step.col), false, step.heroDmg, beamColors, buildCombatVfxCtx());
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(230, myRunId);
      if (myRunId !== animRunId) return;

      render(step.snapshot);
      await delay(180, myRunId);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "enemy_attack") {
      getCellEl($("enemy-grid"), step.r, step.c)?.querySelector(".unit")?.classList.add("anim-lunge-down");
      const atkLanes = step.lanes || [step.c];
      const eAttacker = prev.enemy?.[step.r]?.[step.c];
      const eAtkDef = eAttacker ? getUnitDef(eAttacker.typeId, prev.customUnits) : null;
      if (eAtkDef?.tier === "champion" || atkLanes.length >= 2) {
        playChampionBurst(eAtkDef?.trait, eAtkDef?.color, atkLanes, {
          gridEl: $("player-grid"),
          direction: "down",
          speedFactor: speedFactor(),
          reducedMotion: prefersReducedMotion()
        });
        triggerClassPulse($("player-grid"), "vfx-heavy-shake", 260);
      }
      // Symmetric bidirectional unit attack VFX for AI Core, Elite, Champion & Raider strikes!
      const enemyImpacts = atkLanes.map((lc) => {
        let targetR = 0;
        for (let pr = 0; pr < ROWS; pr++) {
          if (prev.player[pr][lc]) { targetR = pr; break; }
        }
        return { r: targetR, c: lc };
      });
      await playUnitAttackVfx({
        isEnemy: true,
        typeId: eAttacker?.typeId || "E",
        srcRow: step.r ?? (ROWS - 1),
        srcCol: step.c ?? 0,
        impacts: enemyImpacts,
        dmg: eAttacker?.dmg ?? eAttacker?.atk ?? 10,
        fusionCount: eAttacker?.fusionCount ?? 1,
        linkCount: eAttacker?.linkCount ?? 0,
        arcedWall: Boolean(step.coverWallCells?.length),
        myRunId
      }, buildCombatVfxCtx());
      await delay(140, myRunId);
      if (myRunId !== animRunId) return;
      if (step.shatteredIdles?.length) sfx.playShatter();
      else sfx.playHit();

      const shatteredKeys = new Set((step.shatteredIdles || []).map((s) => `${s.r}_${s.c}`));
      for (const laneCol of atkLanes) {
        for (let pr = 0; pr < ROWS; pr++) {
          const beforeP = prev.player[pr][laneCol];
          const afterP = step.snapshot.player[pr][laneCol];
          const tookHit = beforeP && (
            !afterP ||
            (beforeP.hp != null && afterP.hp < beforeP.hp) ||
            (beforeP.dmg != null && afterP.dmg < beforeP.dmg)
          );
          if (tookHit && !shatteredKeys.has(`${pr}_${laneCol}`)) {
            getCellEl($("player-grid"), pr, laneCol)?.querySelector(".unit")?.classList.add("anim-hit", "anim-hit-flash");
            if (beforeP.state === "wall" && !afterP) {
              spawnWallDebris(getStageCellCenter($("player-grid"), pr, laneCol), buildCombatVfxCtx());
            }
            spawnCallout($("player-grid"), pr, laneCol, "HIT!", "dmg");
          }
        }
      }
      if (step.shatteredIdles?.length) {
        const pGrid = $("player-grid");
        step.shatteredIdles.forEach((sh) => {
          getCellEl(pGrid, sh.r, sh.c)?.querySelector(".unit")?.classList.add("anim-hit");
          if (!prefersReducedMotion()) {
            const pt = getStageCellCenter(pGrid, sh.r, sh.c);
            if (pt) {
              addVfxNode(svgEl("circle", {
                cx: pt.x, cy: pt.y, r: pt.size * 0.55,
                class: "vfx-fuse-ring", stroke: "#ff4838"
              }, 300), 320);
            }
          }
          spawnCallout(pGrid, sh.r, sh.c, "SHATTERED!", "dmg");
        });
      }
      if (step.thornsDealt > 0) {
        getCellEl($("enemy-grid"), step.r, step.c)?.querySelector(".unit")?.classList.add("anim-hit");
        spawnCallout($("enemy-grid"), step.r, step.c, `-${step.thornsDealt}`, "dmg");
      }
      (step.coverWallCells || []).forEach((wc) => {
        const wEl = getCellEl($("player-grid"), wc.r, wc.c)?.querySelector(".unit");
        triggerClassPulse(wEl, "vfx-wall-glow", 360);
        spawnCallout($("player-grid"), wc.r, wc.c, "COVER ½", "blue");
      });
      (step.heroShieldedCols || []).forEach((hc) => {
        spawnCallout($("player-grid"), ROWS - 1, hc, "WALL SHIELDS HERO!", "blue");
      });
      if (step.heroDmg > 0) {
        spawnCallout($("player-grid"), ROWS - 1, step.c, `HERO -${step.heroDmg}`, "dmg");
        const eBeamColors = eAtkDef?.color === "B" ? ["#a855f7", "#e9d5ff"] : eAtkDef?.color === "G" ? ["#4ade80", "#d9f99d"] : ["#ff3b5c", "#ffb8c6"];
        playHeroOverflowBeam(getStageCellCenter($("player-grid"), ROWS - 1, step.c), true, step.heroDmg, eBeamColors, buildCombatVfxCtx());
      }

      setToast(step.text);
      logEvent(step.text);
      await delay(260, myRunId);
      if (myRunId !== animRunId) return;

      render(step.snapshot);
      await delay(240, myRunId);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "enemy_hero_spell") {
      sfx.playSpellCast();
      const eGrid = $("enemy-grid");
      const pGrid = $("player-grid");
      const spellDef = HERO_SPELLS[step.spellId] || HERO_SPELLS.smite;
      const spellTitle = `⚡ AI CASTS ${spellDef.name.toUpperCase()}!`;
      const spellSub = step.spellId === "smite" && step.col != null
        ? `15 piercing DMG down Col ${step.col + 1}`
        : step.spellId === "shatter"
          ? "Shatters your Walls + 4 DMG behind"
          : step.spellId === "chrono"
            ? "+2⏳ to your charges · -1⏳ to AI charges"
            : step.spellId === "mend"
              ? `+${step.healed ?? 15} Enemy HP & +6 HP to AI Walls`
              : "Free AI reinforcements incoming!";

      const banner = $("spell-banner");
      if (banner) {
        banner.innerHTML = "";
        const iconFile = SPELL_ICON_FILES[step.spellId] || "spell_solar_smite.webp";
        const icon = document.createElement("img");
        icon.className = "spell-banner-icon";
        icon.src = getHudArtSrc(artStyle, iconFile);
        icon.alt = "";
        const txt = document.createElement("div");
        txt.className = "spell-banner-text";
        const h = document.createElement("div");
        h.className = "spell-banner-title";
        h.textContent = spellTitle;
        const sub = document.createElement("div");
        sub.className = "spell-banner-sub";
        sub.textContent = spellSub;
        txt.appendChild(h);
        txt.appendChild(sub);
        banner.appendChild(icon);
        banner.appendChild(txt);
        banner.classList.remove("hidden", "banner-player");
        banner.classList.add("banner-enemy");
      }
      triggerClassPulse($("enemy-mp-wrap"), "vfx-heal-shimmer", 450);
      setToast(step.text);
      logEvent(step.text);

      // Telegraph pause so the player unmistakably sees the AI Spell before impact
      await delay(prefersReducedMotion() ? 240 : 560, myRunId);
      if (myRunId !== animRunId) {
        if (banner) banner.classList.add("hidden");
        return false;
      }

      const vfxOpts = { speedFactor: speedFactor(), reducedMotion: prefersReducedMotion(), direction: "down" };
      if (step.spellId === "smite" && step.col != null) {
        void playSpellAnimation("solar_smite", step.col, { ...vfxOpts, gridEl: pGrid });
        if (!prefersReducedMotion()) triggerClassPulse(pGrid, "vfx-micro-shake", 260);
      } else if (step.spellId === "shatter") {
        const cols = (step.shatteredCells || []).map((pos) => pos.c);
        void playSpellColumns("wallbreaker", cols.length ? cols : [2, 3, 4, 5], { ...vfxOpts, gridEl: pGrid });
        (step.shatteredCells || []).forEach((pos) => spawnCallout(pGrid, pos.r, pos.c, "SHATTER!", "dmg"));
        if (!prefersReducedMotion()) triggerClassPulse(pGrid, "vfx-micro-shake", 260);
      } else if (step.spellId === "chrono") {
        const dCols = (step.delayedCells || []).map((pos) => pos.c);
        void playSpellColumns("time_warp", dCols.length ? dCols : [2, 4, 5], { ...vfxOpts, gridEl: pGrid });
        (step.delayedCells || []).forEach((pos) => spawnCallout(pGrid, pos.r, pos.c, "+1⏳", "dmg"));
      } else if (step.spellId === "mend") {
        const wCols = (step.fortifiedWallCells || []).map((pos) => pos.c);
        void playSpellColumns("divine_mend", wCols.length ? wCols : [2, 3, 4, 5], { ...vfxOpts, gridEl: eGrid });
      } else if (step.spellId === "rally") {
        void playSpellColumns("war_horn", [2, 3, 4, 5], { ...vfxOpts, gridEl: eGrid });
      }
      render(step.snapshot);
      if (step.spellId === "smite") {
        sfx.playHit();
        (step.impactCells || []).forEach((pos) => {
          getCellEl(pGrid, pos.r, pos.c)?.querySelector(".unit")?.classList.add("anim-hit");
          spawnCallout(pGrid, pos.r, pos.c, "AI SMITE!", "dmg");
        });
        if (step.heroDmg > 0) spawnCallout(pGrid, ROWS - 1, step.col, `HERO -${step.heroDmg}`, "dmg");
      } else if (step.spellId === "shatter") {
        (step.impactCells || []).forEach((pos) => {
          getCellEl(pGrid, pos.r, pos.c)?.querySelector(".unit")?.classList.add("anim-hit");
          spawnCallout(pGrid, pos.r, pos.c, "-4", "dmg");
        });
      } else if (step.spellId === "chrono") {
        (step.spedCells || []).forEach((pos) => {
          const el = getCellEl(eGrid, pos.r, pos.c)?.querySelector(".unit");
          triggerClassPulse(el, "anim-fuse-pop", 240);
          spawnCallout(eGrid, pos.r, pos.c, "-1⏳", "gold");
        });
      } else if (step.spellId === "mend") {
        if (step.healed > 0) {
          triggerClassPulse($("enemy-hp-wrap"), "vfx-heal-shimmer", 420);
          spawnCallout(eGrid, ROWS - 1, 3, `+${step.healed} HP`, "gold");
        }
        (step.fortifiedWallCells || []).forEach((pos) => {
          const wEl = getCellEl(eGrid, pos.r, pos.c)?.querySelector(".unit");
          triggerClassPulse(wEl, "vfx-wall-glow", 380);
          spawnCallout(eGrid, pos.r, pos.c, "+6", "blue");
        });
      } else if (step.spellId === "rally") {
        spawnCallout(eGrid, ROWS - 1, 3, "AI WAR HORN!", "dmg");
      }
      await delay(prefersReducedMotion() ? 260 : 950, myRunId);
      if (banner) banner.classList.add("hidden");
      prev = step.snapshot;
      continue;
    }

    if (step.type === "hero_spell") {
      sfx.playSpellCast();
      const eGrid = $("enemy-grid");
      const pGrid = $("player-grid");
      const spellDef = HERO_SPELLS[step.spellId] || HERO_SPELLS.smite;
      const spellTitle = `⚡ ${spellDef.name.toUpperCase()}!`;
      const spellSub = step.spellId === "smite" && step.col != null
        ? `15 piercing DMG down Col ${step.col + 1}`
        : step.spellId === "shatter"
          ? "Shatters ALL Enemy Walls + 4 DMG behind"
          : step.spellId === "chrono"
            ? "+2⏳ to enemy charges · -1⏳ to your charges"
            : step.spellId === "mend"
              ? `+${step.healed ?? 15} Your Hero HP & +6 HP to Walls`
              : "Free Reinforcements charging in!";

      const banner = $("spell-banner");
      if (banner) {
        banner.innerHTML = "";
        const iconFile = SPELL_ICON_FILES[step.spellId] || "spell_solar_smite.webp";
        const icon = document.createElement("img");
        icon.className = "spell-banner-icon";
        icon.src = getHudArtSrc(artStyle, iconFile);
        icon.alt = "";
        const txt = document.createElement("div");
        txt.className = "spell-banner-text";
        const h = document.createElement("div");
        h.className = "spell-banner-title";
        h.textContent = spellTitle;
        const sub = document.createElement("div");
        sub.className = "spell-banner-sub";
        sub.textContent = spellSub;
        txt.appendChild(h);
        txt.appendChild(sub);
        banner.appendChild(icon);
        banner.appendChild(txt);
        banner.classList.remove("hidden", "banner-enemy");
        banner.classList.add("banner-player");
      }
      triggerClassPulse($("player-mp-wrap"), "vfx-heal-shimmer", 450);
      setToast(step.text);
      logEvent(step.text);

      // Dramatic telegraph beat before spell animation strikes
      await delay(prefersReducedMotion() ? 200 : 520, myRunId);
      if (myRunId !== animRunId) {
        if (banner) banner.classList.add("hidden");
        return false;
      }

      const vfxOpts = { speedFactor: speedFactor(), reducedMotion: prefersReducedMotion(), direction: "up" };

      if (step.spellId === "smite" && step.col != null) {
        void playSpellAnimation("solar_smite", step.col, { ...vfxOpts, gridEl: eGrid });
        if (!prefersReducedMotion()) triggerClassPulse(eGrid, "vfx-micro-shake", 260);
      } else if (step.spellId === "shatter") {
        const cols = (step.shatteredCells || []).map((pos) => pos.c);
        void playSpellColumns("wallbreaker", cols.length ? cols : [2, 3, 4, 5], { ...vfxOpts, gridEl: eGrid });
        (step.shatteredCells || []).forEach((pos) => spawnCallout(eGrid, pos.r, pos.c, "SHATTER!", "gold"));
        if (!prefersReducedMotion()) triggerClassPulse(eGrid, "vfx-micro-shake", 260);
      } else if (step.spellId === "chrono") {
        const dCols = (step.delayedCells || []).map((pos) => pos.c);
        const sCols = (step.spedCells || []).map((pos) => pos.c);
        void playSpellColumns("time_warp", dCols.length ? dCols : [2, 4, 5], { ...vfxOpts, gridEl: eGrid });
        if (sCols.length) void playSpellColumns("time_warp", sCols, { ...vfxOpts, gridEl: pGrid });
        (step.delayedCells || []).forEach((pos) => spawnCallout(eGrid, pos.r, pos.c, "+1⏳", "blue"));
      } else if (step.spellId === "mend") {
        const wCols = (step.fortifiedWallCells || []).map((pos) => pos.c);
        void playSpellColumns("divine_mend", wCols.length ? wCols : [2, 3, 4, 5], { ...vfxOpts, gridEl: pGrid });
      } else if (step.spellId === "rally") {
        void playSpellColumns("war_horn", [2, 3, 4, 5], { ...vfxOpts, gridEl: pGrid });
      }
      render(step.snapshot);
      if (step.spellId === "smite") {
        sfx.playHit();
        (step.impactCells || []).forEach((pos) => {
          getCellEl(eGrid, pos.r, pos.c)?.querySelector(".unit")?.classList.add("anim-hit");
          spawnCallout(eGrid, pos.r, pos.c, "SMITE!", "gold");
        });
        if (step.heroDmg > 0) spawnCallout(eGrid, 0, step.col, `HERO -${step.heroDmg}`, "dmg");
      } else if (step.spellId === "shatter") {
        (step.impactCells || []).forEach((pos) => {
          getCellEl(eGrid, pos.r, pos.c)?.querySelector(".unit")?.classList.add("anim-hit");
          spawnCallout(eGrid, pos.r, pos.c, "-4", "dmg");
        });
      } else if (step.spellId === "chrono") {
        (step.spedCells || []).forEach((pos) => {
          const el = getCellEl(pGrid, pos.r, pos.c)?.querySelector(".unit");
          triggerClassPulse(el, "anim-fuse-pop", 240);
          spawnCallout(pGrid, pos.r, pos.c, "-1⏳", "green");
        });
      } else if (step.spellId === "mend") {
        if (step.healed > 0) {
          triggerClassPulse($("player-hp-wrap"), "vfx-heal-shimmer", 420);
          spawnCallout(pGrid, 0, 3, `+${step.healed} HP`, "green");
        }
        (step.fortifiedWallCells || []).forEach((pos) => {
          const wEl = getCellEl(pGrid, pos.r, pos.c)?.querySelector(".unit");
          triggerClassPulse(wEl, "vfx-wall-glow", 380);
          spawnCallout(pGrid, pos.r, pos.c, "+6", "blue");
        });
      } else if (step.spellId === "rally") {
        spawnCallout(pGrid, 0, 3, "WAR HORN!", "gold");
      }
      await delay(prefersReducedMotion() ? 260 : 950, myRunId);
      if (banner) banner.classList.add("hidden");
      prev = step.snapshot;
      continue;
    }

    if (step.type === "ai_action") {
      const eGrid = $("enemy-grid");
      const beforeEnemyRects = captureGridRects(eGrid);
      render(step.snapshot);
      animateGridFlipSlides(eGrid, beforeEnemyRects);
      if (step.actionKind === "reinforce") {
        sfx.playReinforce();
        (step.spawnedUids || []).forEach((uid) => {
          const el = eGrid.querySelector(`.unit[data-tile-key="${uid}_0_0"]`);
          if (el) el.classList.add("anim-spawn");
        });
      } else if (step.callout?.includes("FUSION")) {
        sfx.playFusion();
      } else if (step.callout?.includes("ATTACK")) {
        sfx.playAttackLock();
      } else if (step.callout?.includes("WALL")) {
        sfx.playWall();
      } else {
        sfx.playMove();
      }
      if (step.callout) {
        spawnCallout(eGrid, step.row ?? (ROWS - 1), step.col ?? 3, step.callout, step.calloutVariant || "gold");
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(300, myRunId);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "reinforce") {
      sfx.playReinforce();
      render(step.snapshot);
      if (step.spawnedUids?.length) {
        step.spawnedUids.forEach((uid) => {
          const el = $("player-grid").querySelector(`.unit[data-tile-key="${uid}_0_0"]`);
          if (el) el.classList.add("anim-spawn");
        });
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(220, myRunId);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "fusion") {
      await playFusionSequence(step, prev, myRunId);
      prev = step.snapshot;
      continue;
    }

    if (step.type === "wall_fuse") {
      sfx.playWallFuse();
      const beforeRects = capturePlayerRects();
      render(step.snapshot);
      animateFlipSlides(beforeRects);
      const wallEl = getCellEl($("player-grid"), step.r, step.c)?.querySelector(".unit");
      if (wallEl && !prefersReducedMotion()) {
        triggerClassPulse(wallEl, "vfx-wall-glow", 360);
        triggerClassPulse(wallEl.querySelector(".badge"), "anim-badge-bulge", 240);
      }
      const fuseLabel = step.upgraded === false ? `WALL ${step.hp}!` : `WALL ${wallTierLabel(step.wallTier)}!`;
      spawnCallout($("player-grid"), step.r, step.c, fuseLabel, "blue");
      if (step.fortifiedCells?.length) {
        step.fortifiedCells.forEach((fc) => {
          const nEl = getCellEl($("player-grid"), fc.r, fc.c)?.querySelector(".unit");
          if (nEl && !prefersReducedMotion()) {
            triggerClassPulse(nEl, "vfx-wall-glow", 380);
            triggerClassPulse(nEl.querySelector(".badge"), "anim-badge-bulge", 240);
          }
          spawnCallout($("player-grid"), fc.r, fc.c, "+2 HP", "green");
        });
      }
      setToast(step.text);
      logEvent(step.text);
      await delay(300, myRunId);
      prev = step.snapshot;
      continue;
    }

    const beforeRects = capturePlayerRects();
    render(step.snapshot);
    animateFlipSlides(beforeRects);

    const wallCell = pulseNewlyLocked(prev.player, step.snapshot.player);
    if (step.type === "wall" && wallCell) {
      sfx.playWall();
      spawnCallout($("player-grid"), wallCell.r, wallCell.c, "WALL!", "blue");
    } else if (step.type === "attack" && step.col !== undefined) {
      sfx.playAttackLock();
      spawnCallout($("player-grid"), 0, step.col, "ATTACK!", "gold");
      playLinkFeedback(step.snapshot, step.color, step.col, step.formationId, step.turnsLeft);
    } else if (step.type === "bonus") {
      sfx.playBonus();
      triggerClassPulse($("player-move-diamond"), "anim-move-bonus", 420);
      spawnCallout($("player-grid"), 0, 3, "FREE DELETE +1", "green");
    } else if (step.type === "chain") {
      sfx.playBonus();
      triggerClassPulse($("player-move-diamond"), "anim-move-bonus", 420);
      const bm = step.bonusMoves || 1;
      spawnCallout($("player-grid"), 0, 3, `CHAIN +${bm} MOVE${bm > 1 ? "S" : ""}!`, "gold");
    } else if (step.type === "scenario_event") {
      sfx.playBonus?.();
      const eGrid = $("enemy-grid");
      if (step.highlightCells?.length) {
        step.highlightCells.forEach((pos) => {
          spawnImpactSparks(getStageCellCenter(eGrid, pos.r, pos.c), ["#fbbf24", "#60a5fa"], 14, buildCombatVfxCtx());
          spawnCallout(eGrid, pos.r, pos.c, step.callout || "EVENT!", "gold");
        });
      }
    } else if (step.type === "boss_trigger") {
      sfx.playSpellCast?.();
      const eGrid = $("enemy-grid");
      const pGrid = $("player-grid");
      if (!prefersReducedMotion()) triggerClassPulse(eGrid, "vfx-micro-shake", 260);
      if (step.highlightCells?.length) {
        const targetGrid = step.targetSide === "player" ? pGrid : eGrid;
        step.highlightCells.forEach((pos) => {
          spawnImpactSparks(getStageCellCenter(targetGrid, pos.r, pos.c), ["#fbbf24", "#f97316"], 16, buildCombatVfxCtx());
          spawnCallout(targetGrid, pos.r, pos.c, step.callout || "BOSS!", "gold");
        });
      }
    } else if (step.type === "voodoo") {
      sfx.playHit();
      const eGrid = $("enemy-grid");
      (step.impactCells || []).forEach((ic) => {
        getCellEl(eGrid, ic.r, ic.c)?.querySelector(".unit")?.classList.add("anim-hit", "anim-hit-flash");
        spawnImpactSparks(getStageCellCenter(eGrid, ic.r, ic.c), ["#a855f7", "#ff4d6d"], 18, buildCombatVfxCtx());
        spawnCallout(eGrid, ic.r, ic.c, "VOODOO -4", "dmg");
      });
      if (step.heroDmg > 0) {
        playHeroOverflowBeam(getStageCellCenter(eGrid, 0, step.col), false, step.heroDmg, ["#a855f7", "#ff4d6d"], buildCombatVfxCtx());
      }
    } else if (step.type === "charge" && step.rampedCells?.length) {
      step.rampedCells.forEach((rc) => {
        const badge = getCellEl($("player-grid"), rc.r, rc.c)?.querySelector(".badge-top");
        triggerClassPulse(badge, "anim-badge-bulge", 240);
      });
    } else if (step.type === "turn" && step.regenCells?.length) {
      step.regenCells.forEach((rc) => {
        const wEl = getCellEl($("player-grid"), rc.r, rc.c)?.querySelector(".unit");
        triggerClassPulse(wEl, "vfx-wall-glow", 360);
        spawnCallout($("player-grid"), rc.r, rc.c, "+2", "green");
      });
    } else if (step.type === "victory") {
      outcomeOverlayDismissed = false;
      lastOutcomeSubtitle = step.text || "Enemy Hero defeated!";
      sfx.playVictory();
      handleLevelVictory(activeStarterIndex, state);
    } else if (step.type === "defeat") {
      outcomeOverlayDismissed = false;
      lastOutcomeSubtitle = step.text || "Your Hero has fallen.";
      sfx.playDefeat();
      handleLevelDefeat(state);
    }

    setToast(step.text);
    logEvent(step.text);
    if (
      step.snapshot?.mode === "battle" &&
      (prev?.playerMp ?? 0) < (prev?.playerMaxMp ?? 100) &&
      (step.snapshot.playerMp ?? 0) >= (step.snapshot.playerMaxMp ?? 100)
    ) {
      sfx.playMpFull();
      spawnCallout($("player-grid"), 0, 3, "SPELL READY!", "gold");
    }
    const stepMs = (step.type === "compact" || step.type === "charge" || step.type === "enemy_tick") ? 240 : 400;
    await delay(stepMs, myRunId);
    prev = step.snapshot;
    }
    return myRunId === animRunId;
  } finally {
    if (myRunId === animRunId) {
      pendingStepLogs = [];
      activeAnimKind = null;
      isAnimating = false;
      skipCombatDelay = false;
      render(state);
    }
  }
}

async function onCellClick(r, c, isEnemy) {
  if (activeAnimKind === "combat") {
    accelerateCombat();
    return;
  }

  if (mode === "edit") {
    if (activeAnimKind === "board") flushAnimations();
    activeStarterIndex = null;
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
    } else if (!isEnemy && getUnitDef(activeBrush, state.customUnits) && activeBrush !== "E" && activeBrush !== "EE" && activeBrush !== "EC") {
      const existing = state.player[r][c];
      if (existing) removeUnitByUid(state.player, existing.uid);
      const placed = placePlayerUnit(state.player, r, c, activeBrush, {}, state.customUnits);
      if (!placed) setToast("Not enough room here for that unit size.");
    }
    render();
    return;
  }

  if (isAimingSpell) {
    if (!isEnemy) {
      cancelSpellAim();
      return;
    }
    if (activeAnimKind === "board") flushAnimations();
    isAimingSpell = false;
    clearSpellAim();
    if (!canCastHeroSpell(state)) {
      render();
      return;
    }
    const preSnapshot = cloneState(state);
    pushHistory(preSnapshot);
    selectedUid = null;
    const steps = castHeroSpell(state, c);
    if (!steps.length) {
      history.pop();
      render();
      return;
    }
    if (state.pvpEnabled && steps[0]?.text) pvpTurnHighlights.push(steps[0].text);
    await playSteps(steps, preSnapshot, "combat");
    if (state.pvpEnabled && state.outcome) {
      const fin = flipPerspective(state);
      fin.lastTurnSummary = pvpTurnHighlights.slice(-6);
      openPvpHandoffModal(fin);
    }
    return;
  }

  if (isEnemy) {
    // Mobile & desktop tap-to-inspect on enemy units (shows card + live lane sightline preview)
    if (state.enemy?.[r]?.[c]) updateUnitInspector(r, c, true);
    else clearUnitInspector();
    return;
  }

  if (state.moves <= 0 || state.outcome) {
    if (state.player?.[r]?.[c]) updateUnitInspector(r, c, false);
    if (!state.outcome && state.moves <= 0 && endTurnPromptDismissed) {
      endTurnPromptDismissed = false;
      render(state);
    }
    return;
  }

  if (dismissMode) {
    if (activeAnimKind === "board") flushAnimations();
    await attemptDismiss(r, c);
    return;
  }

  // Allow mobile/touch tap-to-inspect when Stat View is active or tapping a locked/charging unit on narrow screens
  const tappedUnit = state.player?.[r]?.[c];
  if (selectedUid === null && tappedUnit && (statViewEnabled || (window.innerWidth <= 1120 && tappedUnit.state !== "idle"))) {
    updateUnitInspector(r, c, false);
    if (tappedUnit.state !== "idle") return;
  }

  // Allow selecting a source column even while a non-combat animation is in flight
  if (selectedUid === null) {
    const uid = getBackMostIdleUid(state.player, c);
    if (uid) {
      selectedUid = uid;
      sfx.playSelect();
      onboarding.onUnitSelected({ mode, activeStarterIndex, state });
      if (activeAnimKind === "board") {
        const el = $("player-grid").querySelector(`.unit[data-tile-key="${uid}_0_0"]`);
        if (el) el.classList.add("selected");
        else flushAnimations();
      } else {
        render();
      }
    } else {
      // Explain physical barrier blocking if the player tried to grab a pinned multi-tile unit
      for (let rr = ROWS - 1; rr >= 0; rr--) {
        const rear = state.player[rr][c];
        if (!rear) continue;
        if (rear.state === "idle" && (rear.w || 1) > 1) {
          setToast("Unit is blocked from behind! Clear units south of it first.");
        }
        break;
      }
    }
    return;
  }

  const info = findUnitAnchorByUid(state.player, selectedUid);
  if (!info) {
    selectedUid = null;
    clearDropPreview();
    if (activeAnimKind === "board") flushAnimations();
    else render();
    return;
  }

  if (c === info.c) {
    const prevSel = selectedUid;
    selectedUid = null;
    clearDropPreview();
    if (activeAnimKind === "board") {
      $("player-grid").querySelector(`.unit[data-tile-key="${prevSel}_0_0"]`)?.classList.remove("selected");
    } else {
      render();
    }
    return;
  }

  // Committing a new move: flush any active board animation immediately so zero clicks drop
  clearDropPreview();
  if (activeAnimKind === "board") flushAnimations();

  const drop = resolvePlayerDrop(state.player, info, c);
  if (!drop) {
    if (c >= info.c && c < info.c + info.unit.w) {
      // Clicked inside own span with no valid shifted lane: cleanly deselect
      selectedUid = null;
      render();
      return;
    }
    setToast("Not enough room in that column!");
    selectedUid = null;
    render();
    return;
  }

  const preSnapshot = cloneState(state);
  pushHistory(preSnapshot);
  removeUnitByUid(state.player, selectedUid);
  placePlayerUnit(state.player, drop.r, drop.c, info.unit.typeId, { uid: info.unit.uid }, state.customUnits);
  state.moves -= 1;
  selectedUid = null;
  sfx.playMove();

  const steps = resolveBoard(state, "move");
  if (steps.some((st) => st.type === "form")) {
    onboarding.onFormationFormed({ mode, activeStarterIndex, state });
  }
  await playSteps(steps, preSnapshot, "board");
}

async function onCellRightClick(r, c, isEnemy) {
  if (activeAnimKind === "combat") return;
  if (activeAnimKind === "board") flushAnimations();
  if (mode === "edit") {
    activeStarterIndex = null;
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
  clearDropPreview();
  if (activeAnimKind === "board") flushAnimations();
  const u = state.player[r][c];
  if (!u || (u.state !== "idle" && u.state !== "wall")) return;
  const preSnapshot = cloneState(state);
  pushHistory(preSnapshot);
  if (u.uid) removeUnitByUid(state.player, u.uid);
  else state.player[r][c] = null;
  state.moves -= 1;
  selectedUid = null;
  sfx.playDismiss();
  const steps = resolveBoard(state, "dismiss", { dismissCol: c, dismissedIdle: u.state === "idle" });
  if (u.state === "wall" && steps.length && steps[0].type === "compact") {
    steps[0].text = `Wall dismantled in Col ${c + 1}. Units slide forward.`;
  }
  await playSteps(steps, preSnapshot, "board");
}

function buildEditorDraft() {
  const editMode = $("edit-mode")?.value === "battle" ? "battle" : "puzzle";
  const moves = Math.max(1, Number($("edit-moves").value) || (editMode === "battle" ? 3 : 2));
  const playerHp = Math.max(5, Number($("edit-player-hp")?.value) || 50);
  const enemyHp = Math.max(5, Number($("edit-enemy-hp-hero")?.value) || 50);
  const elites = Math.max(0, Number($("edit-res-elites")?.value ?? 4));
  const champions = Math.max(0, Number($("edit-res-champs")?.value ?? 2));
  const artifact = $("edit-artifact")?.value || "none";
  const heroSpellId = $("edit-spell")?.value || "smite";
  const aiSetting = $("edit-ai")?.value || "none";
  const aiEnabled = editMode === "battle" && (aiSetting === "casual" || aiSetting === "tactician" || aiSetting === "diabolical");
  const aiDifficulty = aiSetting === "casual" ? "casual" : aiSetting === "diabolical" ? "diabolical" : "tactician";
  const draft = cloneState(state);
  if (aiEnabled) {
    let hasValidAiArmy = false;
    let hasStaticEnemy = false;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const eu = draft.enemy?.[r]?.[c];
        if (!eu) continue;
        if (eu.state === "idle" || eu.state === "wall" || eu.state === "attack") hasValidAiArmy = true;
        else hasStaticEnemy = true;
      }
    }
    if (!hasValidAiArmy || hasStaticEnemy) {
      const seedHolder = { rngSeed: (draft.rngSeed || 2025) >>> 0 };
      draft.enemy = flipGridRows(createSkirmishGrid(seedHolder, { targetTiles: 18, elites: 1, champions: 0, faction: "north" }));
      draft.rngSeed = seedHolder.rngSeed;
    }
  }
  return normalizeState({
    ...draft,
    title: $("edit-title").value || (aiEnabled ? "Custom Skirmish (vs AI)" : editMode === "battle" ? "Custom Battle" : "Custom Draft"),
    mode: editMode,
    aiEnabled,
    aiDifficulty,
    enemyFaction: aiEnabled ? "north" : "south",
    turn: 1,
    moves,
    movesPerTurn: moves,
    playerHp,
    playerMaxHp: playerHp,
    basePlayerMaxHp: playerHp,
    enemyHp,
    enemyMaxHp: enemyHp,
    reserves: { elites, champions },
    enemyReserves: { elites, champions },
    artifact,
    heroSpellId,
    playerMp: 0,
    artifactHpApplied: false,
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

let openRelicsGuideFn = null;
let refreshRelicsGuideIfOpenFn = null;

function init() {
  const sel = $("puzzle-select");
  STARTER_PUZZLES.forEach((p, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = p.title;
    sel.appendChild(opt);
  });
  refreshProgressUI();
  refreshHeroXpUI();

  $("hero-level-badge")?.addEventListener("click", () => {
    const info = getHeroProgressInfo(heroXp);
    const msg = `Hero Lv. ${info.level}: ${info.caps.tileCap}/48 tile Army Cap · ${info.caps.reserves.elites} Elites (max ${info.caps.maxActiveElites} active) · ${info.caps.reserves.champions} Champs (max ${info.caps.maxActiveChamps} active)`;
    setToast(msg);
  });

  // War Room Modal — Visual Commander, Army Roster, Spell & Artifact Selector
  $("btn-war-room")?.addEventListener("click", openWarRoomModal);
  $("hero-south-portrait")?.addEventListener("click", openWarRoomModal);
  $("btn-close-war-room")?.addEventListener("click", closeWarRoomModal);
  $("btn-war-room-done")?.addEventListener("click", closeWarRoomModal);
  $("war-room-modal")?.addEventListener("click", (e) => {
    if (e.target === $("war-room-modal")) closeWarRoomModal();
  });

  // Populate Battle Artifact selectors
  [$("artifact-select"), $("edit-artifact")].forEach((aSel) => {
    if (!aSel) return;
    Object.values(ARTIFACTS).forEach((art) => {
      const opt = document.createElement("option");
      opt.value = art.id;
      opt.textContent = art.name;
      aSel.appendChild(opt);
    });
  });

  // Populate Hero Spell selectors
  [$("hero-spell-select"), $("edit-spell")].forEach((sSel) => {
    if (!sSel) return;
    Object.values(HERO_SPELLS).forEach((sp) => {
      const opt = document.createElement("option");
      opt.value = sp.id;
      opt.textContent = sp.name;
      sSel.appendChild(opt);
    });
  });

  // Populate Turn-1 South Army Loadout Picker (1 Elite & 1 Champion per color)
  const southFac = FACTIONS.south;
  for (const col of ["R", "B", "G"]) {
    const lc = col.toLowerCase();
    const eSel = $(`loadout-elite-${lc}`);
    const cSel = $(`loadout-champ-${lc}`);
    if (eSel) {
      southFac.elitesByColor[col].forEach((id) => {
        const d = UNIT_TYPES[id];
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = `${d.name.split(" ").slice(-1)[0]} (${d.charge}T)`;
        opt.title = `${d.name} (${d.baseDmg} DMG, ${d.charge}T) — ${d.traitDesc}`;
        eSel.appendChild(opt);
      });
      eSel.addEventListener("change", () => {
        if (state.mode !== "battle" || state.outcome || (state.turn || 1) > 1 || history.length > 0) return;
        const pFac = state.playerFaction || "south";
        const nextLd = normalizeLoadout(state.playerLoadout, pFac);
        nextLd.elites[col] = eSel.value;
        setPlayerLoadout(state, nextLd);
        setPlayerLoadout(currentPuzzle, nextLd);
        const uDef = UNIT_TYPES[eSel.value];
        logEvent(`Army Loadout: ${uDef.name} (${uDef.baseDmg} DMG, ${uDef.charge}T) — ${uDef.traitLabel}: ${uDef.traitDesc}`);
        render();
      });
    }
    if (cSel) {
      southFac.championsByColor[col].forEach((id) => {
        const d = UNIT_TYPES[id];
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = `${d.name.split(" ").slice(-1)[0]} (${d.charge}T)`;
        opt.title = `${d.name} (${d.baseDmg} DMG, ${d.charge}T) — ${d.traitDesc}`;
        cSel.appendChild(opt);
      });
      cSel.addEventListener("change", () => {
        if (state.mode !== "battle" || state.outcome || (state.turn || 1) > 1 || history.length > 0) return;
        const pFac = state.playerFaction || "south";
        const nextLd = normalizeLoadout(state.playerLoadout, pFac);
        nextLd.champions[col] = cSel.value;
        setPlayerLoadout(state, nextLd);
        setPlayerLoadout(currentPuzzle, nextLd);
        const uDef = UNIT_TYPES[cSel.value];
        logEvent(`Army Loadout: ${uDef.name} (${uDef.baseDmg} DMG, ${uDef.charge}T) — ${uDef.traitLabel}: ${uDef.traitDesc}`);
        render();
      });
    }
  }

  $("artifact-select")?.addEventListener("change", () => {
    if (state.mode !== "battle" || state.outcome || (state.turn || 1) > 1 || history.length > 0) return;
    const nextArt = $("artifact-select").value;
    setBattleArtifact(state, nextArt);
    setBattleArtifact(currentPuzzle, nextArt);
    logEvent(`Equipped Artifact: ${ARTIFACTS[state.artifact].name} — ${ARTIFACTS[state.artifact].desc}`);
    render();
  });

  $("hero-spell-select")?.addEventListener("change", () => {
    if (state.mode !== "battle" || state.outcome || (state.turn || 1) > 1 || history.length > 0) return;
    const nextSp = $("hero-spell-select").value;
    setHeroSpell(state, nextSp);
    setHeroSpell(currentPuzzle, nextSp);
    isAimingSpell = false;
    clearSpellAim();
    logEvent(`Equipped Hero Spell: ${HERO_SPELLS[state.heroSpellId].name} — ${HERO_SPELLS[state.heroSpellId].desc}`);
    render();
    // Instant non-blocking preview of the selected Hero Spell's 8-frame vertical lane VFX
    clearSpellAnimations();
    void playSpellAnimation(state.heroSpellId, 3, {
      speedFactor: speedFactor(),
      reducedMotion: prefersReducedMotion(),
      direction: "up"
    });
  });

  $("btn-cast-spell")?.addEventListener("click", async () => {
    if (activeAnimKind === "combat") return;
    if (activeAnimKind === "board") flushAnimations();
    if (isAimingSpell) {
      cancelSpellAim();
      setToast("Cancelled Solar Smite.");
      return;
    }
    if (!canCastHeroSpell(state)) return;
    const spell = HERO_SPELLS[state.heroSpellId || "smite"] || HERO_SPELLS.smite;
    if (spell.targeted) {
      isAimingSpell = true;
      selectedUid = null;
      clearDropPreview();
      setToast("Click any enemy column to unleash Solar Smite!");
      render();
      return;
    }
    const preSnapshot = cloneState(state);
    pushHistory(preSnapshot);
    selectedUid = null;
    const steps = castHeroSpell(state);
    if (!steps.length) {
      history.pop();
      return;
    }
    if (state.pvpEnabled && steps[0]?.text) pvpTurnHighlights.push(steps[0].text);
    await playSteps(steps, preSnapshot, "combat");
    if (state.pvpEnabled && state.outcome) {
      const fin = flipPerspective(state);
      fin.lastTurnSummary = pvpTurnHighlights.slice(-6);
      openPvpHandoffModal(fin);
    }
  });

  const drawerEl = $("info-drawer");
  const btnToggleLog = $("btn-toggle-log");
  const btnToggleRelics = $("btn-toggle-relics");
  const btnToggleRules = $("btn-toggle-rules");
  const tabLog = $("tab-log");
  const tabRelics = $("tab-relics");
  const tabRules = $("tab-rules");
  const panelLog = $("drawer-panel-log");
  const panelRelics = $("drawer-panel-relics");
  const panelRules = $("drawer-panel-rules");
  let activeDrawerTab = null; // null | "log" | "relics" | "rules"

  const syncDrawerUI = () => {
    const isOpen = activeDrawerTab !== null;
    drawerEl?.classList.toggle("is-open", isOpen);
    drawerEl?.setAttribute?.("aria-hidden", String(!isOpen));
    btnToggleLog?.classList.toggle("is-active", activeDrawerTab === "log");
    btnToggleLog?.setAttribute?.("aria-pressed", String(activeDrawerTab === "log"));
    btnToggleRelics?.classList.toggle("is-active", activeDrawerTab === "relics");
    btnToggleRelics?.setAttribute?.("aria-pressed", String(activeDrawerTab === "relics"));
    btnToggleRules?.classList.toggle("is-active", activeDrawerTab === "rules");
    btnToggleRules?.setAttribute?.("aria-pressed", String(activeDrawerTab === "rules"));
    tabLog?.classList.toggle("is-active", activeDrawerTab === "log");
    tabLog?.setAttribute?.("aria-selected", String(activeDrawerTab === "log"));
    tabRelics?.classList.toggle("is-active", activeDrawerTab === "relics");
    tabRelics?.setAttribute?.("aria-selected", String(activeDrawerTab === "relics"));
    tabRules?.classList.toggle("is-active", activeDrawerTab === "rules");
    tabRules?.setAttribute?.("aria-selected", String(activeDrawerTab === "rules"));
    panelLog?.classList.toggle("hidden", activeDrawerTab !== "log");
    panelRelics?.classList.toggle("hidden", activeDrawerTab !== "relics");
    panelRules?.classList.toggle("hidden", activeDrawerTab !== "rules");
    if (activeDrawerTab === "relics") renderRelicsGuide(state, artStyle);
  };

  const toggleDrawerTab = (tab) => {
    activeDrawerTab = activeDrawerTab === tab ? null : tab;
    syncDrawerUI();
  };

  openRelicsGuideFn = () => {
    activeDrawerTab = "relics";
    syncDrawerUI();
  };
  refreshRelicsGuideIfOpenFn = (snap) => {
    if (activeDrawerTab === "relics") renderRelicsGuide(snap, artStyle);
  };

  btnToggleLog?.addEventListener("click", () => toggleDrawerTab("log"));
  btnToggleRelics?.addEventListener("click", () => toggleDrawerTab("relics"));
  btnToggleRules?.addEventListener("click", () => toggleDrawerTab("rules"));
  tabLog?.addEventListener("click", () => { activeDrawerTab = "log"; syncDrawerUI(); });
  tabRelics?.addEventListener("click", () => { activeDrawerTab = "relics"; syncDrawerUI(); });
  tabRules?.addEventListener("click", () => { activeDrawerTab = "rules"; syncDrawerUI(); });
  $("btn-close-drawer")?.addEventListener("click", () => { activeDrawerTab = null; syncDrawerUI(); });

  attachGridEvents($("player-grid"), false);
  attachGridEvents($("enemy-grid"), true);
  document.addEventListener?.("keydown", (e) => {
    if (e.key === "Escape") {
      if (settingsMenuOpen) closeSettingsMenu();
      else if (campaignModalOpen) closeCampaignModal();
      else if (dailyModalOpen) closeDailyModal();
      else if (gauntletModalOpen) closeGauntletModal();
      else if (!$("outcome-overlay")?.classList.contains("hidden")) {
        outcomeOverlayDismissed = true;
        $("outcome-overlay")?.classList.add("hidden");
      } else if (pvpHandoffOpen) closePvpHandoffModal();
      else if (warRoomOpen) closeWarRoomModal();
      else if (isAimingSpell) cancelSpellAim();
      else if (!$("end-turn-prompt")?.classList.contains("hidden")) {
        endTurnPromptDismissed = true;
        render(state);
      }
      else if (activeDrawerTab !== null) { activeDrawerTab = null; syncDrawerUI(); }
      else clearUnitInspector();
    }
  });
  sel.addEventListener("change", () => {
    const idx = Number(sel.value);
    loadPuzzle(STARTER_PUZZLES[idx], idx);
  });

  $("btn-next-level")?.addEventListener("click", () => {
    if (activeAnimKind === "combat" || activeStarterIndex === null) return;
    if (activeAnimKind === "board") flushAnimations();
    const nextIdx = activeStarterIndex + 1;
    if (nextIdx >= STARTER_PUZZLES.length) return;
    sel.value = String(nextIdx);
    loadPuzzle(STARTER_PUZZLES[nextIdx], nextIdx);
  });

  const brushes = [
    ["R", "Guard 1×1"], ["B", "Archer 1×1"], ["G", "Lancer 1×1"],
    ["RE", "Knight 1×2"], ["BE", "Mage 1×2"], ["GE", "Griffin 1×2"],
    ["RE2", "Paladin 1×2"], ["BE2", "Priestess 1×2"], ["GE2", "Stag 1×2"],
    ["RC", "Dragon 2×2"], ["BC", "Archangel 2×2"], ["GC", "Treant 2×2"],
    ["RC2", "Swrdmstr 2×2"], ["BC2", "Phoenix 2×2"], ["GC2", "Unicorn 2×2"],
    ["NR", "N·Imp 1×1"], ["NB", "N·BoneArch 1×1"], ["NG", "N·Ghoul 1×1"],
    ["NRE", "N·Fiend 1×2"], ["NBE", "N·Vampire 1×2"], ["NGE", "N·Necro 1×2"],
    ["NRE2", "N·Hound 1×2"], ["NBE2", "N·Wraith 1×2"], ["NGE2", "N·Gargyl 1×2"],
    ["NRC", "N·PitFiend 2×2"], ["NBC", "N·BoneDrg 2×2"], ["NGC", "N·DthKnt 2×2"],
    ["NRC2", "N·Juggern 2×2"], ["NBC2", "N·Lich 2×2"], ["NGC2", "N·Behem 2×2"],
    ["CR", "C·Axeman 1×1"], ["CB", "C·Slinger 1×1"], ["CG", "C·Spearman 1×1"],
    ["CRE", "C·Berserk 1×2"], ["CBE", "C·Druid 1×2"], ["CGE", "C·Hounds 1×2"],
    ["CRE2", "C·Chariot 1×2"], ["CBE2", "C·Banshee 1×2"], ["CGE2", "C·Skald 1×2"],
    ["CRC", "C·Fomorian 2×2"], ["CBC", "C·Raven 2×2"], ["CGC", "C·Wicker 2×2"],
    ["CRC2", "C·Fenrir 2×2"], ["CBC2", "C·Kelpie 2×2"], ["CGC2", "C·Wyrm 2×2"],
    ["AR", "A·Splblade 1×1"], ["AB", "A·Acolyte 1×1"], ["AG", "A·Automat 1×1"],
    ["ARE", "A·PyroArt 1×2"], ["ABE", "A·Chrono 1×2"], ["AGE", "A·PrismGol 1×2"],
    ["ARE2", "A·BldDncr 1×2"], ["ABE2", "A·SplMirr 1×2"], ["AGE2", "A·Falcon 1×2"],
    ["ARC", "A·Colossus 2×2"], ["ABC", "A·Archon 2×2"], ["AGC", "A·Djinn 2×2"],
    ["ARC2", "A·SolarEng 2×2"], ["ABC2", "A·ChrnTitn 2×2"], ["AGC2", "A·Sentinel 2×2"]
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
    btn.addEventListener("click", () => selectEditorBrush(btn.dataset.brush));
  });

  // Populate Custom Unit Builder trait & sprite selectors
  const cuTraitSel = $("cu-trait");
  if (cuTraitSel) {
    Object.values(CUSTOM_UNIT_TRAITS).forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = `${t.label} — ${t.desc.slice(0, 38)}${t.desc.length > 38 ? "…" : ""}`;
      opt.title = t.desc;
      cuTraitSel.appendChild(opt);
    });
  }
  const cuArtSel = $("cu-art");
  if (cuArtSel) {
    Object.values(UNIT_TYPES).forEach((u) => {
      if (u.tier === "enemy" || u.tier === "enemy_elite" || u.tier === "enemy_champion") return;
      const opt = document.createElement("option");
      opt.value = u.id;
      opt.textContent = `Sprite: ${u.name} (${u.w}×${u.h})`;
      cuArtSel.appendChild(opt);
    });
  }
  $("cu-tier")?.addEventListener("change", () => {
    const t = $("cu-tier").value;
    if ($("cu-dmg")) $("cu-dmg").value = t === "champion" ? "52" : t === "elite" ? "20" : "12";
    if ($("cu-charge")) $("cu-charge").value = t === "champion" ? "5" : t === "elite" ? "3" : "2";
  });
  $("btn-add-custom-unit")?.addEventListener("click", () => {
    if (!state.customUnits || typeof state.customUnits !== "object") state.customUnits = {};
    const existingIds = Object.keys(state.customUnits);
    if (existingIds.length >= MAX_CUSTOM_UNITS) {
      setToast(`Maximum ${MAX_CUSTOM_UNITS} custom units per puzzle.`);
      return;
    }
    let nextId = null;
    for (let i = 1; i <= MAX_CUSTOM_UNITS; i++) {
      const cand = `CU${i}`;
      if (!hasOwn(state.customUnits, cand)) { nextId = cand; break; }
    }
    if (!nextId) return;
    const built = sanitizeCustomUnit({
      id: nextId,
      name: $("cu-name")?.value,
      color: $("cu-color")?.value,
      tier: $("cu-tier")?.value,
      baseDmg: $("cu-dmg")?.value,
      charge: $("cu-charge")?.value,
      trait: $("cu-trait")?.value,
      artKey: $("cu-art")?.value
    }, nextId);
    if (!built) return;
    activeStarterIndex = null;
    state.customUnits[built.id] = built;
    if ($("cu-name")) $("cu-name").value = "";
    renderCustomUnitList();
    selectEditorBrush(built.id);
    setToast(`Created custom unit: ${built.name} (${built.baseDmg} DMG, ${built.charge}T ${built.traitLabel})`);
    sfx.playBonus();
  });

  const styleSel = $("style-select");
  const validStyles = styleSel?.options?.length
    ? Array.from(styleSel.options, (o) => o.value)
    : ["chiaroscuro", "wood", "storybook", "pixel"];
  try {
    const saved = localStorage.getItem(STYLE_STORAGE_KEY);
    if (saved && validStyles.includes(saved)) artStyle = saved;
    else artStyle = validStyles[0] || "chiaroscuro";
  } catch {}
  document.body.dataset.style = artStyle;
  if (styleSel) {
    styleSel.value = artStyle;
    styleSel.addEventListener("change", () => {
      artStyle = validStyles.includes(styleSel.value) ? styleSel.value : (validStyles[0] || "chiaroscuro");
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

  audio.initAudioUnlock();

  const musicBtn = $("btn-music-toggle");
  const sfxBtn = $("btn-sfx-toggle");
  const volSlider = $("volume-slider");

  const syncAudioUI = () => {
    const { musicEnabled, sfxEnabled, volume } = audio.getAudioSettings();
    const volPct = Math.round(volume * 100);
    if (musicBtn) {
      musicBtn.textContent = "🎵";
      musicBtn.classList.toggle("is-muted", !musicEnabled);
      musicBtn.setAttribute?.("aria-pressed", String(musicEnabled));
      musicBtn.title = musicEnabled ? "Toggle Music (On)" : "Toggle Music (Muted)";
    }
    if (sfxBtn) {
      sfxBtn.textContent = sfxEnabled ? "🔊" : "🔇";
      sfxBtn.classList.toggle("is-muted", !sfxEnabled);
      sfxBtn.setAttribute?.("aria-pressed", String(sfxEnabled));
      sfxBtn.title = sfxEnabled ? "Toggle SFX (On)" : "Toggle SFX (Muted)";
    }
    if (volSlider) {
      volSlider.value = String(volPct);
      volSlider.title = `Volume: ${volPct}%`;
    }
  };
  syncAudioUI();

  musicBtn?.addEventListener("click", () => {
    audio.toggleMusic();
    syncAudioUI();
  });

  sfxBtn?.addEventListener("click", () => {
    const enabled = audio.toggleSfx();
    syncAudioUI();
    if (enabled) audio.playSfx("select");
  });

  const handleVolumeInput = () => {
    if (!volSlider) return;
    const pct = Math.max(0, Math.min(100, Number(volSlider.value) || 0));
    audio.setVolume(pct / 100);
    volSlider.title = `Volume: ${pct}%`;
  };
  volSlider?.addEventListener("input", handleVolumeInput);
  volSlider?.addEventListener("change", () => {
    handleVolumeInput();
    if (audio.isSfxEnabled() && audio.getVolume() > 0) {
      audio.playSfx("select");
    }
  });

  $("edit-mode")?.addEventListener("change", () => {
    activeStarterIndex = null;
    if ($("edit-mode").value === "battle") {
      if (Number($("edit-enemy-timer")?.value) === 0) $("edit-enemy-timer").value = "2";
      if (Number($("edit-moves").value) < 3) $("edit-moves").value = "3";
    }
    syncEditorModeUI();
  });

  $("btn-mode-play").addEventListener("click", () => setMode("play"));
  $("btn-mode-edit").addEventListener("click", () => setMode("edit"));

  const toggleStatView = () => {
    statViewEnabled = !statViewEnabled;
    document.body.classList.toggle("stat-view-on", statViewEnabled);
    const statBtn = $("btn-stat-view");
    if (statBtn) {
      statBtn.classList.toggle("is-active", statViewEnabled);
      statBtn.setAttribute?.("aria-pressed", String(statViewEnabled));
    }
    sfx.playSelect();
  };
  $("btn-stat-view")?.addEventListener("click", toggleStatView);
  $("btn-close-inspector")?.addEventListener("click", clearUnitInspector);

  // Power-User Global Keyboard Hotkeys (strictly guarded against inputs & open modals)
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const anyModalOpen = warRoomOpen || gauntletModalOpen || dailyModalOpen || campaignModalOpen || pvpHandoffOpen || !$("outcome-overlay")?.classList.contains("hidden");
    const k = e.key.toLowerCase();

    if (k === "m" && !warRoomOpen && !gauntletModalOpen && !dailyModalOpen && !pvpHandoffOpen) {
      e.preventDefault();
      if (campaignModalOpen) closeCampaignModal();
      else openCampaignModal();
      return;
    }
    if (k === "d" && !warRoomOpen && !gauntletModalOpen && !campaignModalOpen && !pvpHandoffOpen) {
      e.preventDefault();
      if (dailyModalOpen) closeDailyModal();
      else openDailyModal("daily");
      return;
    }
    if (k === "g" && !warRoomOpen && !dailyModalOpen && !campaignModalOpen && !pvpHandoffOpen) {
      e.preventDefault();
      if (gauntletModalOpen) closeGauntletModal();
      else openGauntletModal();
      return;
    }
    if (k === "w" && !gauntletModalOpen && !dailyModalOpen && !campaignModalOpen && !pvpHandoffOpen) {
      e.preventDefault();
      if (warRoomOpen) closeWarRoomModal();
      else openWarRoomModal();
      return;
    }
    if (anyModalOpen) return;

    if (k === "s") {
      e.preventDefault();
      toggleStatView();
      return;
    }
    if (mode !== "play") return;

    if (isAimingSpell && k >= "1" && k <= "8") {
      e.preventDefault();
      onCellClick(0, Number(k) - 1, true);
      return;
    }
    if (e.code === "Space") {
      if (tag === "BUTTON") return;
      e.preventDefault();
      $("btn-launch")?.click();
    } else if (k === "e") {
      e.preventDefault();
      $("btn-reinforce")?.click();
    } else if (k === "q") {
      e.preventDefault();
      const spBtn = $("btn-cast-spell");
      if (spBtn && !spBtn.disabled && !spBtn.classList.contains("hidden")) spBtn.click();
    } else if (k === "z") {
      e.preventDefault();
      $("btn-undo")?.click();
    } else if (k === "r") {
      e.preventDefault();
      $("btn-reset")?.click();
    } else if (k === "x") {
      e.preventDefault();
      $("btn-dismiss-mode")?.click();
    }
  });

  $("btn-dismiss-mode").addEventListener("click", () => {
    dismissMode = !dismissMode;
    $("btn-dismiss-mode").textContent = dismissMode ? "✕ Dismiss ON" : "✕ Dismiss";
    $("btn-dismiss-mode").classList.toggle("active", dismissMode);
    $("btn-dismiss-mode").setAttribute?.("aria-pressed", String(dismissMode));
  });

  $("btn-reinforce")?.addEventListener("click", async () => {
    if (activeAnimKind === "combat") return;
    if (activeAnimKind === "board") flushAnimations();
    if (!canCallReinforcements(state)) return;
    const preSnapshot = cloneState(state);
    pushHistory(preSnapshot);
    selectedUid = null;
    const steps = callReinforcements(state);
    if (!steps.length) {
      history.pop();
      return;
    }
    await playSteps(steps, preSnapshot, "board");
  });

  $("btn-speed").addEventListener("click", () => {
    animSpeed = animSpeed === "normal" ? "fast" : "normal";
    $("btn-speed").textContent = `Speed: ${animSpeed === "normal" ? "Normal" : "Fast"}`;
  });

  $("btn-undo").addEventListener("click", () => {
    if (activeAnimKind === "combat") return;
    if (activeAnimKind === "board") flushAnimations();
    if (history.length) {
      state = history.pop();
      outcomeOverlayDismissed = false;
      lastOutcomeSubtitle = "";
      selectedUid = null;
      isAimingSpell = false;
      clearSpellAim();
      setToast("");
      render();
    }
  });

  $("btn-reset").addEventListener("click", () => {
    if (activeAnimKind === "combat") return;
    if (activeAnimKind === "board") flushAnimations();
    loadPuzzle(currentPuzzle, activeStarterIndex);
  });

  $("btn-etp-yes")?.addEventListener("click", () => {
    endTurnPromptDismissed = true;
    $("end-turn-prompt")?.classList.add("hidden");
    wasEndTurnPromptOpen = false;
    $("btn-launch")?.click();
  });
  $("btn-etp-no")?.addEventListener("click", () => {
    endTurnPromptDismissed = true;
    sfx.playSelect();
    render(state);
  });

  $("btn-launch").addEventListener("click", async () => {
    onboarding.onVolleyLaunched({ mode, activeStarterIndex, state });
    if (activeAnimKind === "combat") {
      accelerateCombat();
      return;
    }
    if (activeAnimKind === "board") flushAnimations();
    if (state.pvpEnabled) {
      if (state.outcome) {
        const finalNext = pvpPendingNextState || flipPerspective(state);
        openPvpHandoffModal(finalNext);
        return;
      }
      const preSnapshot = cloneState(state);
      selectedUid = null;
      const { steps, nextState } = endPvpTurn(state, pvpTurnHighlights);
      pvpPendingNextState = nextState;
      history = [];
      if (steps.length) {
        await playSteps(steps, preSnapshot, "combat");
      } else {
        render();
      }
      openPvpHandoffModal(nextState);
      return;
    }
    if (state.outcome) return;
    const preSnapshot = cloneState(state);

    if (state.mode === "battle") {
      pushHistory(preSnapshot);
      selectedUid = null;
      const steps = endTurn(state, { runAiTurn });
      await playSteps(steps, preSnapshot, "combat");
      return;
    }

    pushHistory(preSnapshot);
    const steps = resolveVolley(state);
    const completed = await playSteps(steps, preSnapshot, "combat");
    if (!completed) return;
    const remaining = countEnemies(state.enemy);
    outcomeOverlayDismissed = false;
    if (remaining === 0) {
      state.outcome = "victory";
      lastOutcomeSubtitle = "All enemies cleared in a single volley!";
      sfx.playVictory();
      handleLevelVictory(activeStarterIndex, state);
      render(state);
    } else {
      state.outcome = "defeat";
      lastOutcomeSubtitle = `${remaining} ${remaining === 1 ? "enemy" : "enemies"} still standing. Undo or Reset to try another line!`;
      sfx.playDefeat();
      handleLevelDefeat(state);
      render(state);
    }
    const msg = remaining === 0 ? "VICTORY! All enemies cleared!" : `${remaining} enemies left. Try Undo or Reset!`;
    setToast(msg);
    logEvent(msg);
  });

  $("btn-outcome-gauntlet-reward")?.addEventListener("click", () => {
    outcomeOverlayDismissed = true;
    $("outcome-overlay")?.classList.add("hidden");
    openGauntletModal();
  });
  $("btn-outcome-next")?.addEventListener("click", () => {
    $("btn-next-level")?.click();
  });
  $("btn-outcome-retry")?.addEventListener("click", () => {
    outcomeOverlayDismissed = false;
    $("btn-reset")?.click();
  });
  $("btn-outcome-undo")?.addEventListener("click", () => {
    outcomeOverlayDismissed = false;
    $("btn-undo")?.click();
  });
  $("btn-outcome-pvp-link")?.addEventListener("click", () => {
    outcomeOverlayDismissed = true;
    $("outcome-overlay")?.classList.add("hidden");
    const finalNext = pvpPendingNextState || flipPerspective(state);
    openPvpHandoffModal(finalNext);
  });
  $("btn-outcome-inspect")?.addEventListener("click", () => {
    outcomeOverlayDismissed = true;
    $("outcome-overlay")?.classList.add("hidden");
  });
  $("outcome-overlay")?.addEventListener("click", (e) => {
    if (e.target === $("outcome-overlay")) {
      outcomeOverlayDismissed = true;
      $("outcome-overlay")?.classList.add("hidden");
    }
  });

  $("btn-test-draft").addEventListener("click", () => {
    currentPuzzle = buildEditorDraft();
    isTestingDraft = true;
    setMode("play");
    loadPuzzle(currentPuzzle, null);
  });

  $("btn-return-edit").addEventListener("click", () => {
    isTestingDraft = false;
    setMode("edit");
    state = cloneState(currentPuzzle);
    syncEditorFromState();
    render();
  });

  $("btn-clear-board").addEventListener("click", () => {
    activeStarterIndex = null;
    state.player = createEmptyGrid();
    state.enemy = createEmptyGrid();
    render();
  });

  $("btn-clear-log").addEventListener("click", () => ($("combat-log").innerHTML = ""));

  $("btn-campaign-map")?.addEventListener("click", openCampaignModal);
  $("btn-close-campaign")?.addEventListener("click", closeCampaignModal);
  $("btn-campaign-close-footer")?.addEventListener("click", closeCampaignModal);
  $("campaign-modal")?.addEventListener("click", (e) => {
    if (e.target === $("campaign-modal")) closeCampaignModal();
  });

  $("btn-topbar-menu")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSettingsMenu();
  });
  document.addEventListener("click", (e) => {
    if (!settingsMenuOpen) return;
    const menu = $("topbar-settings-menu");
    const btn = $("btn-topbar-menu");
    if (menu && !menu.contains(e.target) && e.target !== btn) closeSettingsMenu();
  });

  $("btn-onboarding-skip")?.addEventListener("click", () => onboarding.dismiss());
  $("btn-replay-tutorial")?.addEventListener("click", () => {
    onboarding.reset();
    activeDrawerTab = null;
    syncDrawerUI();
    setMode("play");
    loadPuzzle(STARTER_PUZZLES[0], 0);
    setToast("🎓 Interactive Stage 1 Tutorial restarted!");
  });

  $("btn-daily-stats")?.addEventListener("click", () => {
    openDailyModal("daily");
  });
  $("btn-close-daily")?.addEventListener("click", closeDailyModal);
  $("btn-daily-close-footer")?.addEventListener("click", closeDailyModal);
  $("daily-stats-modal")?.addEventListener("click", (e) => {
    if (e.target === $("daily-stats-modal")) closeDailyModal();
  });
  $("tab-daily")?.addEventListener("click", () => {
    dailyModalTab = "daily";
    renderDailyModal();
  });
  $("tab-record")?.addEventListener("click", () => {
    dailyModalTab = "record";
    renderDailyModal();
  });
  $("btn-daily-play")?.addEventListener("click", () => {
    sfx.playBonus();
    launchDailyChallenge();
  });

  $("btn-gauntlet")?.addEventListener("click", () => {
    openGauntletModal();
  });
  $("btn-close-gauntlet")?.addEventListener("click", closeGauntletModal);
  $("btn-gauntlet-close-footer")?.addEventListener("click", closeGauntletModal);
  $("gauntlet-modal")?.addEventListener("click", (e) => {
    if (e.target === $("gauntlet-modal")) closeGauntletModal();
  });
  $("btn-gauntlet-resume")?.addEventListener("click", () => {
    if (!activeGauntletRun) return;
    if (activeGauntletRun.status === "reward") {
      renderGauntletModal();
    } else {
      launchGauntletRound(activeGauntletRun);
    }
  });
  $("btn-gauntlet-abandon")?.addEventListener("click", () => {
    activeGauntletRun = null;
    saveGauntletRun(null);
    renderGauntletModal();
  });

  $("btn-start-pvp")?.addEventListener("click", () => {
    const pvpMatch = createPvpMatch();
    setMode("play");
    loadPuzzle(pvpMatch, null);
    setToast("⚔️ Async PvP started! Player 1's Turn — open War Room to pick Commander/Army or take 3 moves, then click End Turn & Link.");
    logEvent("⚔️ Started new Async PvP (Play-by-Link) duel! Player 1 moves first.");
  });

  $("btn-close-pvp-handoff")?.addEventListener("click", closePvpHandoffModal);
  $("btn-pvp-done")?.addEventListener("click", closePvpHandoffModal);
  $("pvp-handoff-modal")?.addEventListener("click", (e) => {
    if (e.target === $("pvp-handoff-modal")) closePvpHandoffModal();
  });
  $("btn-pvp-copy-link")?.addEventListener("click", async () => {
    const url = $("pvp-link-input")?.value || "";
    if (!url) return;
    const ok = await copyTextToClipboard(url);
    const statusEl = $("pvp-copy-status");
    if (statusEl) {
      statusEl.textContent = ok
        ? "✓ Turn link copied! Paste it to your opponent."
        : "Select and copy the URL above to send to your opponent.";
    }
    sfx.playSelect();
  });
  $("btn-pvp-hotseat")?.addEventListener("click", () => {
    if (!pvpPendingNextState) return;
    const next = cloneState(pvpPendingNextState);
    closePvpHandoffModal();
    loadPuzzle(next, null);
  });

  $("btn-share").addEventListener("click", async () => {
    const shareTarget = mode === "edit"
      ? buildEditorDraft()
      : (state.pvpEnabled ? state : currentPuzzle);
    const code = encodePuzzle(shareTarget);
    const url = `${location.origin}${location.pathname}#p=${code}`;
    try {
      window.history?.replaceState?.(null, "", `#p=${code}`);
    } catch {}
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {}
    if (!copied && typeof document !== "undefined" && typeof document.execCommand === "function") {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        ta.remove();
      } catch {}
    }
    if (copied) {
      setToast("Share link copied to clipboard!");
      logEvent("Copied shareable puzzle URL.");
    } else {
      setToast("Link updated in address bar — copy URL to share.");
      logEvent(`Share URL: ${url}`);
    }
  });

  $("btn-import").addEventListener("click", () => {
    const input = prompt("Paste a Bash of Heroes share link or #p= code:");
    if (!input) return;
    try {
      loadPuzzle(decodePuzzle(input), null);
      setMode("play");
    } catch {
      alert("Could not read that puzzle link.");
    }
  });

  $("btn-feedback").addEventListener("click", () => {
    const code = encodePuzzle(currentPuzzle);
    const isPublicOrigin = location.origin === "https://mistergog.github.io";
    const baseUrl = isPublicOrigin ? `${location.origin}${location.pathname}` : PUBLIC_SITE_BASE_URL;
    const puzzleLine = code.length <= MAX_ISSUE_CODE_LENGTH
      ? `${baseUrl}#p=${code}`
      : "(Puzzle link too large for URL — paste from Share Puzzle)";
    const body = [
      "### What happened?",
      "(Describe the bug or suggestion here)",
      "",
      "### Context (auto-filled)",
      `- **Mode:** ${mode} (${state.mode})`,
      `- **Viewport:** ${window.innerWidth}x${window.innerHeight}`,
      `- **Puzzle Link:** ${puzzleLine}`
    ].join("\n");
    const issueUrl = `${REPO_ISSUES_URL}?title=${encodeURIComponent("[Feedback] ")}&labels=feedback&body=${encodeURIComponent(body)}`;
    window.open(issueUrl, "_blank", "noopener,noreferrer");
  });

  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#p=")) {
      try {
        loadPuzzle(decodePuzzle(location.hash), null);
        setMode("play");
      } catch {}
    }
  });

  preloadSpellVfx();

  if (location.hash.startsWith("#p=")) {
    try { loadPuzzle(decodePuzzle(location.hash), null); } catch { loadPuzzle(STARTER_PUZZLES[0], 0); }
  } else {
    loadPuzzle(STARTER_PUZZLES[0], 0);
  }
}

function selectEditorBrush(brushId) {
  activeBrush = brushId;
  document.querySelectorAll(".brush-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.brush === activeBrush);
  });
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
}

function renderCustomUnitList() {
  const listEl = $("custom-unit-list");
  const countEl = $("cu-count");
  const units = Object.values(state?.customUnits || {});
  if (countEl) countEl.textContent = String(units.length);
  if (!listEl) return;
  listEl.innerHTML = "";
  for (const cu of units) {
    const row = document.createElement("div");
    row.className = "cu-chip-row";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn brush-btn cu-brush-btn${activeBrush === cu.id ? " active" : ""}`;
    btn.dataset.brush = cu.id;
    btn.textContent = `✨ ${COLOR_SHAPES[cu.color] || ""} ${cu.name} (${cu.w}×${cu.h} · ${cu.baseDmg}/${cu.charge}T)`;
    btn.title = `${cu.name} (${cu.baseDmg} DMG, ${cu.charge}T) — ${cu.traitLabel}: ${cu.traitDesc}`;
    btn.addEventListener("click", () => selectEditorBrush(cu.id));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn cu-del-btn";
    del.textContent = "✕";
    del.title = `Delete custom unit ${cu.name}`;
    del.addEventListener("click", () => {
      if (state.customUnits && hasOwn(state.customUnits, cu.id)) {
        delete state.customUnits[cu.id];
      }
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (state.player[r][c]?.typeId === cu.id) removeUnitByUid(state.player, state.player[r][c].uid);
        }
      }
      if (activeBrush === cu.id) selectEditorBrush("R");
      renderCustomUnitList();
      render();
    });

    row.appendChild(btn);
    row.appendChild(del);
    listEl.appendChild(row);
  }
}

function syncEditorFromState() {
  renderCustomUnitList();
  const unbuffedPlayerHp = state.basePlayerMaxHp
    ?? (state.artifact === "leaf_plate" && state.artifactHpApplied
      ? Math.max(5, (state.playerMaxHp || 65) - 15)
      : (state.playerMaxHp || 50));
  if ($("edit-title")) $("edit-title").value = state.title || "My Custom Puzzle";
  if ($("edit-mode")) $("edit-mode").value = state.mode === "battle" ? "battle" : "puzzle";
  if ($("edit-moves")) $("edit-moves").value = state.movesPerTurn || state.moves || 2;
  if ($("edit-player-hp")) $("edit-player-hp").value = unbuffedPlayerHp;
  if ($("edit-enemy-hp-hero")) $("edit-enemy-hp-hero").value = state.baseEnemyMaxHp || state.enemyMaxHp || 50;
  if ($("edit-res-elites")) $("edit-res-elites").value = state.reserves?.elites ?? 4;
  if ($("edit-res-champs")) $("edit-res-champs").value = state.reserves?.champions ?? 2;
  if ($("edit-artifact")) $("edit-artifact").value = state.artifact || "none";
  if ($("edit-spell")) $("edit-spell").value = state.heroSpellId || "smite";
  if ($("edit-ai")) $("edit-ai").value = state.aiEnabled ? (state.aiDifficulty || "tactician") : "none";
  syncEditorModeUI();
}

function cancelActiveAnimations() {
  cancelLongPress();
  if (activeAnimKind === "board") {
    flushAnimations();
    return;
  }
  animRunId++;
  for (const entry of [...activeAnimTimers]) {
    clearTimeout(entry.timerId);
    entry.finish();
  }
  activeAnimTimers.clear();
  pendingStepLogs = [];
  activeAnimKind = null;
  isAnimating = false;
  skipCombatDelay = false;
  const vfx = $("vfx-layer");
  if (vfx) vfx.innerHTML = "";
  $("spell-banner")?.classList.add("hidden");
  clearSpellAnimations();
}

function setMode(next) {
  cancelActiveAnimations();
  closeWarRoomModal();
  mode = next;
  document.body.dataset.mode = mode;
  selectedUid = null;
  isAimingSpell = false;
  clearSpellAim();
  $("edit-rail")?.classList.toggle("hidden", mode !== "edit");
  $("edit-controls")?.classList.toggle("hidden", mode !== "edit");
  $("test-banner").classList.toggle("hidden", !(mode === "play" && isTestingDraft));
  $("btn-mode-play").classList.toggle("btn-primary", mode === "play");
  $("btn-mode-edit").classList.toggle("btn-primary", mode === "edit");
  $("btn-mode-play").setAttribute?.("aria-pressed", String(mode === "play"));
  $("btn-mode-edit").setAttribute?.("aria-pressed", String(mode === "edit"));
  if (mode === "edit") syncEditorFromState();
  render();
}

function closePvpHandoffModal() {
  pvpHandoffOpen = false;
  $("pvp-handoff-modal")?.classList.add("hidden");
}

function openPvpHandoffModal(nextState) {
  return showPvpHandoffModal(nextState, {
    setPvpHandoffState: (open, pending) => {
      pvpHandoffOpen = open;
      pvpPendingNextState = pending;
    }
  });
}

function renderOutcomeOverlay(snapshot, hasNext) {
  showOutcomeOverlay(snapshot, hasNext, {
    getMode: () => mode,
    isOutcomeDismissed: () => outcomeOverlayDismissed,
    isPvpHandoffOpen: () => pvpHandoffOpen,
    getActiveAnimKind: () => activeAnimKind,
    getArtStyle: () => artStyle,
    getLastOutcomeSubtitle: () => lastOutcomeSubtitle,
    getLastVictoryXpNote: () => lastVictoryXpNote,
    getActiveGauntletRun: () => activeGauntletRun,
    getHistoryLength: () => history.length
  });
}

function openGauntletModal() {
  if (activeAnimKind === "combat") return;
  if (activeAnimKind === "board") flushAnimations();
  gauntletModalOpen = true;
  $("gauntlet-modal")?.classList.remove("hidden");
  renderGauntletModal();
  sfx.playSelect();
}

function closeGauntletModal() {
  gauntletModalOpen = false;
  $("gauntlet-modal")?.classList.add("hidden");
}

function launchGauntletRound(run) {
  if (!run) return;
  activeGauntletRun = run;
  saveGauntletRun(run);
  closeGauntletModal();
  setMode("play");
  const roundState = buildGauntletRoundState(run);
  loadPuzzle(roundState, null);
  setToast(`🏆 Gauntlet Round ${run.round}/${GAUNTLET_TOTAL_ROUNDS} vs ${getCommander(roundState.enemyCommander, roundState.enemyFaction).name}!`);
}

function renderGauntletModal() {
  showGauntletModal({
    isGauntletModalOpen: () => gauntletModalOpen,
    getArtStyle: () => artStyle,
    getActiveGauntletRun: () => activeGauntletRun,
    launchGauntletRound
  });
}

function openDailyModal(tab = "daily") {
  dailyModalTab = tab === "record" ? "record" : "daily";
  dailyModalOpen = true;
  $("daily-stats-modal")?.classList.remove("hidden");
  renderDailyModal();
}

function closeDailyModal() {
  dailyModalOpen = false;
  $("daily-stats-modal")?.classList.add("hidden");
}

function launchDailyChallenge() {
  const dateKey = getTodayKey();
  const dailyState = buildDailyChallenge(dateKey);
  closeDailyModal();
  setMode("play");
  loadPuzzle(dailyState, null);
  setToast(`📅 Daily Challenge (${dateKey})! Win for +150 Bonus Hero XP.`);
  logEvent(`📅 Entered Daily Challenge (${dateKey}): ${COMMANDERS[dailyState.playerCommander]?.name} vs ${COMMANDERS[dailyState.enemyCommander]?.name}!`);
}

function renderDailyModal() {
  showDailyModal({
    isDailyModalOpen: () => dailyModalOpen,
    getArtStyle: () => artStyle,
    getWarRecord: () => warRecord,
    getDailyModalTab: () => dailyModalTab
  });
}

function openCampaignModal() {
  if (activeAnimKind === "combat") return;
  if (activeAnimKind === "board") flushAnimations();
  activeCampaignAct = getActForStageIndex(activeStarterIndex);
  campaignModalOpen = true;
  $("campaign-modal")?.classList.remove("hidden");
  renderCampaignModal();
  sfx.playSelect();
}

function closeCampaignModal() {
  campaignModalOpen = false;
  $("campaign-modal")?.classList.add("hidden");
}

function renderCampaignModal() {
  showCampaignModal({
    isCampaignModalOpen: () => campaignModalOpen,
    getArtStyle: () => artStyle,
    getCompletedLevels: () => completedLevels,
    getActiveStarterIndex: () => activeStarterIndex,
    getActiveCampaignAct: () => activeCampaignAct,
    setActiveCampaignAct: (actId) => { activeCampaignAct = actId; },
    selectStage: (idx) => {
      closeCampaignModal();
      setMode("play");
      loadPuzzle(STARTER_PUZZLES[idx], idx);
    }
  });
}

function toggleSettingsMenu() {
  settingsMenuOpen = !settingsMenuOpen;
  $("topbar-settings-menu")?.classList.toggle("hidden", !settingsMenuOpen);
  $("btn-topbar-menu")?.setAttribute("aria-expanded", String(settingsMenuOpen));
}

function closeSettingsMenu() {
  settingsMenuOpen = false;
  $("topbar-settings-menu")?.classList.add("hidden");
  $("btn-topbar-menu")?.setAttribute("aria-expanded", "false");
}

function updateUnitInspector(r, c, isEnemy) {
  renderUnitInspector(r, c, isEnemy, {
    getState: () => state,
    getActiveAnimKind: () => activeAnimKind,
    getArtStyle: () => artStyle,
    getCellEl
  });
}

function loadPuzzle(puzzle, starterIdx = null) {
  cancelActiveAnimations();
  closeWarRoomModal();
  closePvpHandoffModal();
  closeDailyModal();
  closeCampaignModal();
  closeSettingsMenu();
  clearUnitInspector();
  lastInspectKey = null;
  activeStarterIndex = starterIdx;
  lastVictoryXpNote = "";
  outcomeOverlayDismissed = false;
  lastOutcomeSubtitle = "";
  pvpPendingNextState = null;
  pvpTurnHighlights = [];
  currentPuzzle = normalizeState(puzzle);
  if (currentPuzzle.mode === "battle" && !currentPuzzle.pvpEnabled && !currentPuzzle.gauntletRound && !currentPuzzle.lockedLoadout) {
    applyHeroLevelCaps(currentPuzzle, getHeroProgressInfo(heroXp).caps);
  }
  state = cloneState(currentPuzzle);
  history = [];
  selectedUid = null;
  isAimingSpell = false;
  clearSpellAim();
  if (starterIdx !== null && $("puzzle-select")) $("puzzle-select").value = String(starterIdx);
  updateCampaignButtonLabel();
  const diffLabel = currentPuzzle.aiDifficulty === "casual"
    ? "Casual"
    : currentPuzzle.aiDifficulty === "diabolical"
      ? "Diabolical"
      : "Tactician";
  const modeTag = currentPuzzle.pvpEnabled
    ? `Async PvP · Turn ${currentPuzzle.turn || 1} · Player ${currentPuzzle.activePlayer === 2 ? 2 : 1}'s Turn`
    : currentPuzzle.bossId
      ? `👑 Boss Encounter (${diffLabel})`
      : currentPuzzle.aiEnabled
        ? `Skirmish vs AI (${diffLabel})`
        : currentPuzzle.mode === "battle"
          ? "Multi-Turn Battle"
          : "1-Turn Puzzle";
  $("puzzle-meta").textContent = modeTag;
  renderCustomUnitList();
  if (currentPuzzle.pvpEnabled && currentPuzzle.lastTurnSummary?.length) {
    for (const line of currentPuzzle.lastTurnSummary) logEvent(`📨 ${line}`);
    const latest = currentPuzzle.lastTurnSummary[currentPuzzle.lastTurnSummary.length - 1];
    setToast(currentPuzzle.outcome
      ? `Match complete! ${latest}`
      : `Player ${currentPuzzle.activePlayer === 2 ? 2 : 1}'s Turn (Turn ${currentPuzzle.turn || 1}) · Last turn: ${latest}`);
  } else {
    setToast("");
  }
  render();
}

init();
