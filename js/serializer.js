import {
  COLS, ROWS, IDLE_UNIT_HP,
  createEmptyGrid, placePlayerUnit, placeEnemyUnit, normalizeState,
  flipGridRows, computeWallTier, recalcDamage
} from "./engine.js";
import { UNIT_TYPES, WALL_BASE_HP, FACTIONS, COMMANDERS, ARTIFACTS, HERO_SPELLS, normalizeLoadout, sanitizeCustomUnits, getUnitDef } from "./units.js";

const MAX_HASH_LENGTH = 8192;
const MAX_TITLE_LENGTH = 80;
const MAX_GRID_ENTRIES = 128;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const UNSAFE_TITLE_CHARS_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const hasOwn = (obj, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);

function sanitizeTitle(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(UNSAFE_TITLE_CHARS_RE, "").trim().slice(0, MAX_TITLE_LENGTH);
  return cleaned || fallback;
}

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToUtf8(b64url) {
  if (!BASE64URL_RE.test(b64url) || b64url.length % 4 === 1) {
    throw new Error("Invalid Base64URL puzzle encoding.");
  }
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function safePositiveInt(val, fallback, min = 1, max = 9999) {
  if (val == null || val === "") return fallback;
  if (typeof val !== "number" && typeof val !== "string") return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function encodePuzzle(puzzle) {
  const isBattle = puzzle.mode === "battle";
  const isPvp = isBattle && Boolean(puzzle.pvpEnabled);
  const movesVal = safePositiveInt(
    puzzle.movesPerTurn != null ? puzzle.movesPerTurn : puzzle.moves,
    isBattle ? 3 : 2,
    0,
    99
  );
  const payload = {
    t: sanitizeTitle(puzzle.title, isPvp ? "Async PvP Duel" : "Custom Puzzle"),
    m: movesVal,
    p: [],
    e: []
  };

  const cleanCustomUnits = sanitizeCustomUnits(puzzle.customUnits);
  const customList = Object.values(cleanCustomUnits);
  if (customList.length > 0) {
    const tierCode = (t) => (t === "champion" ? 2 : t === "elite" ? 1 : 0);
    payload.cu = customList.map((u) => [
      u.id, u.name, u.color, tierCode(u.tier), u.baseDmg, u.charge, u.trait, u.artKey
    ]);
  }

  if (puzzle.playerFaction && puzzle.playerFaction !== "south" && hasOwn(FACTIONS, puzzle.playerFaction)) {
    payload.pf = puzzle.playerFaction;
  }
  if (puzzle.playerCommander && hasOwn(COMMANDERS, puzzle.playerCommander)) {
    const defCmd = COMMANDERS[puzzle.playerCommander];
    if (defCmd.id !== "velerie") payload.pc = puzzle.playerCommander;
  }

  if (isBattle) {
    payload.mode = "battle";
    payload.php = safePositiveInt(isPvp ? puzzle.playerHp : (puzzle.basePlayerMaxHp ?? puzzle.playerMaxHp ?? puzzle.playerHp), 50, 0, 9999);
    payload.ehp = safePositiveInt(isPvp ? puzzle.enemyHp : (puzzle.baseEnemyMaxHp ?? puzzle.enemyMaxHp ?? puzzle.enemyHp), 50, 0, 9999);
    if (puzzle.rngSeed != null && Number.isFinite(Number(puzzle.rngSeed))) {
      payload.seed = Number(puzzle.rngSeed) >>> 0;
    }
    if (puzzle.reserves) {
      payload.res = [
        safePositiveInt(puzzle.reserves.elites, 4, 0, 99),
        safePositiveInt(puzzle.reserves.champions, 2, 0, 99)
      ];
    }
    if (puzzle.artifact && puzzle.artifact !== "none" && hasOwn(ARTIFACTS, puzzle.artifact)) {
      payload.art = puzzle.artifact;
    }
    if (puzzle.heroSpellId && puzzle.heroSpellId !== "smite" && hasOwn(HERO_SPELLS, puzzle.heroSpellId)) {
      payload.sp = puzzle.heroSpellId;
    }
    if (puzzle.playerLoadout) {
      const pFac = puzzle.playerFaction || "south";
      const ld = normalizeLoadout(puzzle.playerLoadout, pFac);
      const defLd = normalizeLoadout(null, pFac);
      if (JSON.stringify(ld) !== JSON.stringify(defLd)) {
        payload.ld = [ld.elites.R, ld.elites.B, ld.elites.G, ld.champions.R, ld.champions.B, ld.champions.G];
      }
    }
    if (isPvp) {
      payload.pvp = 1;
      payload.ap = puzzle.activePlayer === 2 ? 2 : 1;
      payload.tn = safePositiveInt(puzzle.turn, 1, 1, 9999);
      payload.pmh = safePositiveInt(puzzle.playerMaxHp, 80, 1, 9999);
      payload.bpmh = safePositiveInt(puzzle.basePlayerMaxHp ?? puzzle.playerMaxHp, 80, 1, 9999);
      payload.emh = safePositiveInt(puzzle.enemyMaxHp, 80, 1, 9999);
      payload.bemh = safePositiveInt(puzzle.baseEnemyMaxHp ?? puzzle.enemyMaxHp, 80, 1, 9999);
      if ((puzzle.playerMp ?? 0) > 0) payload.pmp = safePositiveInt(puzzle.playerMp, 0, 0, 999);
      if ((puzzle.enemyMp ?? 0) > 0) payload.emp = safePositiveInt(puzzle.enemyMp, 0, 0, 999);
      if (puzzle.enemyFaction && hasOwn(FACTIONS, puzzle.enemyFaction)) payload.ef = puzzle.enemyFaction;
      if (puzzle.enemyCommander && hasOwn(COMMANDERS, puzzle.enemyCommander)) payload.ec = puzzle.enemyCommander;
      if (puzzle.enemyLoadout) {
        const eFac = puzzle.enemyFaction || "north";
        const eld = normalizeLoadout(puzzle.enemyLoadout, eFac);
        const defEld = normalizeLoadout(null, eFac);
        if (JSON.stringify(eld) !== JSON.stringify(defEld)) {
          payload.eld = [eld.elites.R, eld.elites.B, eld.elites.G, eld.champions.R, eld.champions.B, eld.champions.G];
        }
      }
      if (puzzle.enemyReserves) {
        payload.eres = [
          safePositiveInt(puzzle.enemyReserves.elites, 6, 0, 99),
          safePositiveInt(puzzle.enemyReserves.champions, 3, 0, 99)
        ];
      }
      if (puzzle.enemyArtifact && puzzle.enemyArtifact !== "none" && hasOwn(ARTIFACTS, puzzle.enemyArtifact)) {
        payload.eart = puzzle.enemyArtifact;
      }
      if (puzzle.enemySpellId && puzzle.enemySpellId !== "smite" && hasOwn(HERO_SPELLS, puzzle.enemySpellId)) {
        payload.esp = puzzle.enemySpellId;
      }
      const ahp = (puzzle.artifactHpApplied ? 1 : 0)
        | (puzzle.enemyArtifactHpApplied ? 2 : 0)
        | (puzzle.reviveUsed ? 4 : 0)
        | (puzzle.enemyReviveUsed ? 8 : 0);
      if (ahp) payload.ahp = ahp;
      if (puzzle.outcome === "victory") payload.out = "v";
      else if (puzzle.outcome === "defeat") payload.out = "d";
      if (Array.isArray(puzzle.lastTurnSummary) && puzzle.lastTurnSummary.length) {
        payload.lts = puzzle.lastTurnSummary
          .filter((x) => typeof x === "string" && x.trim())
          .slice(0, 6)
          .map((x) => x.replace(UNSAFE_TITLE_CHARS_RE, "").trim().slice(0, 120));
      }
    } else if (puzzle.aiEnabled) {
      payload.ai = puzzle.aiDifficulty === "casual" ? 1 : puzzle.aiDifficulty === "diabolical" ? 3 : 2;
      if (puzzle.enemyFaction && hasOwn(FACTIONS, puzzle.enemyFaction)) {
        payload.ef = puzzle.enemyFaction;
      }
      if (puzzle.enemyCommander && hasOwn(COMMANDERS, puzzle.enemyCommander)) {
        payload.ec = puzzle.enemyCommander;
      }
      if (puzzle.enemyReserves) {
        payload.eres = [
          safePositiveInt(puzzle.enemyReserves.elites, 4, 0, 99),
          safePositiveInt(puzzle.enemyReserves.champions, 2, 0, 99)
        ];
      }
      if (puzzle.enemyArtifact && puzzle.enemyArtifact !== "none" && hasOwn(ARTIFACTS, puzzle.enemyArtifact)) {
        payload.eart = puzzle.enemyArtifact;
      }
      if (puzzle.enemySpellId && puzzle.enemySpellId !== "smite" && hasOwn(HERO_SPELLS, puzzle.enemySpellId)) {
        payload.esp = puzzle.enemySpellId;
      }
    }
  }

  if (isPvp) {
    const encodePvpGrid = (grid) => {
      const out = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const u = grid[r][c];
          if (!u) continue;
          if (u.state === "attack") {
            if (!u.isHead || !u.isAnchor) continue;
            out.push([
              r, c, u.typeId || u.color, 2,
              safePositiveInt(u.turnsLeft, 1, 0, 99),
              safePositiveInt(u.chargeTotal, 1, 1, 99),
              safePositiveInt(u.fusionCount, 1, 1, 9),
              safePositiveInt(u.bonusDmg, 0, 0, 999),
              safePositiveInt(u.dmgPenalty, 0, 0, 999)
            ]);
          } else if (u.state === "wall") {
            if (!u.isAnchor) continue;
            out.push([r, c, u.typeId || u.color, 1, safePositiveInt(u.hp, WALL_BASE_HP, 1, 999), safePositiveInt(u.maxHp, WALL_BASE_HP, 1, 999)]);
          } else if (u.isAnchor) {
            const def = getUnitDef(u.typeId || u.color, cleanCustomUnits);
            const fullHp = IDLE_UNIT_HP[def?.tier] ?? 4;
            const hp = safePositiveInt(u.hp, fullHp, 1, fullHp);
            out.push(hp !== fullHp ? [r, c, u.typeId || u.color, 0, hp] : [r, c, u.typeId || u.color]);
          }
        }
      }
      return out;
    };
    payload.p = encodePvpGrid(puzzle.player);
    payload.e = encodePvpGrid(flipGridRows(puzzle.enemy));
    return utf8ToBase64Url(JSON.stringify(payload));
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pu = puzzle.player[r][c];
      if (pu && pu.isAnchor) payload.p.push([r, c, pu.typeId || pu.color]);

      const eu = puzzle.enemy[r][c];
      if (eu && eu.isAnchor !== false) {
        const typeId = eu.typeId || "E";
        const eDef = getUnitDef(typeId, cleanCustomUnits);
        if (eu.state && eDef && typeId !== "E" && typeId !== "EE" && typeId !== "EC") {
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

  return utf8ToBase64Url(JSON.stringify(payload));
}

export function decodePuzzle(hashStr) {
  if (typeof hashStr !== "string") throw new Error("Invalid puzzle link.");
  if (hashStr.length > MAX_HASH_LENGTH + 512) throw new Error("Puzzle link is too large.");
  const markerIdx = hashStr.lastIndexOf("#p=");
  const clean = (markerIdx >= 0 ? hashStr.slice(markerIdx + 3) : hashStr).trim();
  if (!clean || clean.length > MAX_HASH_LENGTH) throw new Error("Puzzle link is empty or too large.");
  const json = base64UrlToUtf8(clean);
  const data = JSON.parse(json);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid puzzle payload.");
  }

  const isBattle = data.mode === "battle";
  const pvpEnabled = isBattle && Boolean(data.pvp);
  const aiEnabled = isBattle && !pvpEnabled && Boolean(data.ai);
  const playerFaction = hasOwn(FACTIONS, data.pf) ? data.pf : "south";
  const enemyFaction = hasOwn(FACTIONS, data.ef) ? data.ef : ((aiEnabled || pvpEnabled) ? "north" : "south");

  // Decode optional custom units array before placing units on the grid
  const rawCuMap = {};
  if (Array.isArray(data.cu)) {
    const tierFromCode = (tc) => (tc === 2 ? "champion" : tc === 1 ? "elite" : "core");
    for (const tuple of data.cu.slice(0, 8)) {
      if (!Array.isArray(tuple) || tuple.length < 7) continue;
      const [id, name, color, tc, baseDmg, charge, trait, artKey] = tuple;
      rawCuMap[id] = { id, name, color, tier: tierFromCode(tc), baseDmg, charge, trait, artKey };
    }
  }
  const customUnits = sanitizeCustomUnits(rawCuMap);

  if (pvpEnabled) {
    let nextFid = 1;
    const decodePvpGrid = (entries, artifactId) => {
      const grid = createEmptyGrid();
      const list = Array.isArray(entries) ? entries.slice(0, MAX_GRID_ENTRIES) : [];
      for (const entry of list) {
        if (!Array.isArray(entry) || entry.length < 3) continue;
        const [r, c, typeId, stateCode] = entry;
        if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
        const def = getUnitDef(typeId, customUnits);
        if (!def || typeId === "E" || typeId === "EE" || typeId === "EC") continue;
        if (stateCode === 1) {
          const hp = safePositiveInt(entry[4], WALL_BASE_HP, 1, 999);
          const maxHp = safePositiveInt(entry[5], hp, hp, 999);
          placePlayerUnit(grid, r, c, typeId, {
            state: "wall",
            hp,
            maxHp,
            wallBaseHp: WALL_BASE_HP,
            wallTier: computeWallTier(hp, WALL_BASE_HP)
          }, customUnits);
        } else if (stateCode === 2) {
          const turnsLeft = safePositiveInt(entry[4], def.charge ?? 1, 0, 99);
          const chargeTotal = safePositiveInt(entry[5], def.charge ?? 1, 1, 99);
          const fusionCount = safePositiveInt(entry[6], 1, 1, 9);
          const bonusDmg = safePositiveInt(entry[7], 0, 0, 999);
          const dmgPenalty = safePositiveInt(entry[8], 0, 0, 999);
          const fid = nextFid++;
          const bodyRows = def.tier === "core" ? 3 : def.h;
          const bodyCols = def.w || 1;
          for (let dr = 0; dr < bodyRows; dr++) {
            for (let dc = 0; dc < bodyCols; dc++) {
              const rr = r + dr;
              const cc = c + dc;
              if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
              const isHead = def.tier === "core" ? dr === 0 : true;
              const isAnchor = dr === 0 && dc === 0;
              grid[rr][cc] = {
                uid: `pvp_${fid}_${dr}_${dc}`,
                typeId: def.id,
                color: def.color,
                tier: def.tier,
                w: bodyCols,
                h: def.tier === "core" ? 1 : bodyRows,
                dr: def.tier === "core" ? 0 : dr,
                dc,
                isAnchor,
                isHead,
                state: "attack",
                formationId: fid,
                turnsLeft,
                chargeTotal,
                fusionCount,
                bonusDmg,
                dmgPenalty,
                dmg: def.baseDmg,
                fullDmg: def.baseDmg,
                linkCount: 0
              };
            }
          }
        } else {
          const fullHp = IDLE_UNIT_HP[def.tier] ?? 4;
          const hp = entry[4] != null ? safePositiveInt(entry[4], fullHp, 1, fullHp) : fullHp;
          placePlayerUnit(grid, r, c, typeId, { hp }, customUnits);
        }
      }
      recalcDamage({ mode: "battle", player: grid, artifact: artifactId || "none", customUnits });
      return grid;
    };

    const art = hasOwn(ARTIFACTS, data.art) ? data.art : "none";
    const eart = hasOwn(ARTIFACTS, data.eart) ? data.eart : "none";
    const player = decodePvpGrid(data.p, art);
    const enemy = flipGridRows(decodePvpGrid(data.e, eart));
    const moves = safePositiveInt(data.m, 3, 1, 99);
    const pmh = safePositiveInt(data.pmh, 80, 1, 9999);
    const emh = safePositiveInt(data.emh, 80, 1, 9999);
    const php = safePositiveInt(data.php, pmh, 0, pmh);
    const ehp = safePositiveInt(data.ehp, emh, 0, emh);
    const ahp = Number(data.ahp) || 0;
    const outcome = data.out === "v" ? "victory" : data.out === "d" ? "defeat" : null;
    const lts = Array.isArray(data.lts)
      ? data.lts.filter((x) => typeof x === "string").slice(0, 6).map((x) => x.replace(UNSAFE_TITLE_CHARS_RE, "").trim().slice(0, 120))
      : [];

    const decoded = normalizeState({
      title: sanitizeTitle(data.t, "Async PvP Duel"),
      mode: "battle",
      pvpEnabled: true,
      aiEnabled: false,
      activePlayer: data.ap === 2 ? 2 : 1,
      turn: safePositiveInt(data.tn, 1, 1, 9999),
      moves,
      movesPerTurn: moves,
      enemyMovesPerTurn: moves,
      playerHp: php,
      playerMaxHp: pmh,
      basePlayerMaxHp: safePositiveInt(data.bpmh, pmh, 1, 9999),
      enemyHp: ehp,
      enemyMaxHp: emh,
      baseEnemyMaxHp: safePositiveInt(data.bemh, emh, 1, 9999),
      playerMp: safePositiveInt(data.pmp, 0, 0, 999),
      enemyMp: safePositiveInt(data.emp, 0, 0, 999),
      rngSeed: (data.seed != null && Number.isFinite(Number(data.seed))) ? (Number(data.seed) >>> 0) : undefined,
      reserves: Array.isArray(data.res)
        ? { elites: safePositiveInt(data.res[0], 6, 0, 99), champions: safePositiveInt(data.res[1], 3, 0, 99) }
        : { elites: 6, champions: 3 },
      enemyReserves: Array.isArray(data.eres)
        ? { elites: safePositiveInt(data.eres[0], 6, 0, 99), champions: safePositiveInt(data.eres[1], 3, 0, 99) }
        : { elites: 6, champions: 3 },
      playerFaction,
      enemyFaction,
      playerCommander: hasOwn(COMMANDERS, data.pc) ? data.pc : undefined,
      enemyCommander: hasOwn(COMMANDERS, data.ec) ? data.ec : undefined,
      playerLoadout: Array.isArray(data.ld) && data.ld.length >= 6
        ? {
          elites: { R: data.ld[0], B: data.ld[1], G: data.ld[2] },
          champions: { R: data.ld[3], B: data.ld[4], G: data.ld[5] }
        }
        : undefined,
      enemyLoadout: Array.isArray(data.eld) && data.eld.length >= 6
        ? {
          elites: { R: data.eld[0], B: data.eld[1], G: data.eld[2] },
          champions: { R: data.eld[3], B: data.eld[4], G: data.eld[5] }
        }
        : undefined,
      artifact: art,
      enemyArtifact: eart,
      artifactHpApplied: Boolean(ahp & 1),
      enemyArtifactHpApplied: Boolean(ahp & 2),
      reviveUsed: Boolean(ahp & 4),
      enemyReviveUsed: Boolean(ahp & 8),
      heroSpellId: hasOwn(HERO_SPELLS, data.sp) ? data.sp : "smite",
      enemySpellId: hasOwn(HERO_SPELLS, data.esp) ? data.esp : "smite",
      outcome,
      lastTurnSummary: lts,
      customUnits,
      player,
      enemy
    });
    recalcDamage(decoded);
    return decoded;
  }

  const player = createEmptyGrid();
  const enemy = createEmptyGrid();

  const pList = Array.isArray(data.p) ? data.p.slice(0, MAX_GRID_ENTRIES) : [];
  for (const entry of pList) {
    if (!Array.isArray(entry) || entry.length < 3) continue;
    const [r, c, typeId] = entry;
    if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
    const pDef = getUnitDef(typeId, customUnits);
    if (!pDef || typeId === "E" || typeId === "EE" || typeId === "EC") continue;
    placePlayerUnit(player, r, c, typeId, {}, customUnits);
  }

  const eList = Array.isArray(data.e) ? data.e.slice(0, MAX_GRID_ENTRIES) : [];
  for (const entry of eList) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [r, c, rawHp, rawAtk, rawTimer, isWall, rawTypeId] = entry;
    if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
    const customOrStdDef = getUnitDef(rawTypeId, customUnits);
    const typeId = customOrStdDef ? rawTypeId : "E";
    if (rawTypeId && customOrStdDef && typeId !== "E" && typeId !== "EE" && typeId !== "EC") {
      const unitDef = customOrStdDef;
      const maxIdleHp = IDLE_UNIT_HP[unitDef.tier] ?? 4;
      const hp = safePositiveInt(rawHp, maxIdleHp, 1, maxIdleHp);
      placePlayerUnit(enemy, r, c, typeId, { hp }, customUnits);
      continue;
    }
    if (aiEnabled) {
      // In Skirmish AI mode, enemy grid must only contain valid faction army cells (state: idle/wall/attack)
      if (Boolean(isWall)) {
        const wallHp = safePositiveInt(rawHp, 12, 1, 999);
        const wallType = enemyFaction === "arcane" ? "AR" : enemyFaction === "clans" ? "CR" : enemyFaction === "south" ? "R" : "NR";
        placePlayerUnit(enemy, r, c, wallType, {
          state: "wall",
          hp: wallHp,
          maxHp: wallHp,
          wallBaseHp: 12,
          wallTier: wallHp > 24 ? 3 : wallHp > 12 ? 2 : 1
        });
      }
      continue;
    }
    const wallFlag = Boolean(isWall);
    const effectiveTypeId = wallFlag ? "E" : typeId;
    const def = UNIT_TYPES[effectiveTypeId] || UNIT_TYPES.E;
    const hp = safePositiveInt(rawHp, def.defaultHp ?? 9, 1, 9999);
    const atk = rawAtk != null ? safePositiveInt(rawAtk, def.defaultAtk ?? 6, 0, 999) : undefined;
    const timer = rawTimer != null ? safePositiveInt(rawTimer, def.defaultTimer ?? 2, 1, 99) : undefined;
    placeEnemyUnit(enemy, r, c, effectiveTypeId, {
      hp,
      isWall: wallFlag,
      atk,
      timer
    });
  }

  const moves = safePositiveInt(data.m, isBattle ? 3 : 2, 0, 99);
  const aiDifficulty = data.ai === 1 ? "casual" : data.ai === 3 ? "diabolical" : "tactician";
  const title = sanitizeTitle(data.t, "Shared Puzzle");
  const php = safePositiveInt(data.php, 50, 1, 9999);
  const ehp = safePositiveInt(data.ehp, 50, 1, 9999);
  const seed = (data.seed != null && Number.isFinite(Number(data.seed)))
    ? (Number(data.seed) >>> 0)
    : undefined;

  return normalizeState({
    title,
    mode: isBattle ? "battle" : "puzzle",
    turn: 1,
    moves,
    movesPerTurn: moves,
    playerHp: php,
    playerMaxHp: php,
    enemyHp: ehp,
    enemyMaxHp: ehp,
    rngSeed: seed,
    reserves: Array.isArray(data.res)
      ? { elites: safePositiveInt(data.res[0], 4, 0, 99), champions: safePositiveInt(data.res[1], 2, 0, 99) }
      : undefined,
    enemyReserves: Array.isArray(data.eres)
      ? { elites: safePositiveInt(data.eres[0], 4, 0, 99), champions: safePositiveInt(data.eres[1], 2, 0, 99) }
      : undefined,
    aiEnabled,
    aiDifficulty,
    playerFaction,
    enemyFaction,
    playerCommander: hasOwn(COMMANDERS, data.pc) ? data.pc : undefined,
    enemyCommander: hasOwn(COMMANDERS, data.ec) ? data.ec : undefined,
    playerLoadout: Array.isArray(data.ld) && data.ld.length >= 6
      ? {
        elites: { R: data.ld[0], B: data.ld[1], G: data.ld[2] },
        champions: { R: data.ld[3], B: data.ld[4], G: data.ld[5] }
      }
      : undefined,
    artifact: hasOwn(ARTIFACTS, data.art) ? data.art : "none",
    heroSpellId: hasOwn(HERO_SPELLS, data.sp) ? data.sp : "smite",
    enemyArtifact: hasOwn(ARTIFACTS, data.eart) ? data.eart : "none",
    enemySpellId: hasOwn(HERO_SPELLS, data.esp) ? data.esp : "smite",
    customUnits,
    player,
    enemy
  });
}
