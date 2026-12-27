import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COLS, ROWS, IDLE_UNIT_HP,
  createEmptyGrid, cloneState, normalizeState,
  placePlayerUnit, placeEnemyUnit, removeUnitByUid,
  findDropRow, resolvePlayerDrop, findUnitAnchorByUid, resolveBoard, resolveVolley, endTurn, recalcDamage,
  callReinforcements, countOccupiedTiles, countEnemies, castHeroSpell,
  setPlayerCommander, setBattleArtifact, BOSS_DEFS, triggerBossTurnPassive,
  resolveTwinSealsCheck, advanceScenarioEndOfTurn, getScenarioBanner, getBackMostIdleUid
} from "../js/engine.js";
import { computeImminentLethal } from "../js/ui/unit-inspector.js";

function makePuzzle(overrides = {}) {
  return normalizeState({
    title: "Test Puzzle",
    mode: "puzzle",
    moves: 3,
    player: createEmptyGrid(),
    enemy: createEmptyGrid(),
    ...overrides
  });
}

function makeBattle(overrides = {}) {
  return normalizeState({
    title: "Test Battle",
    mode: "battle",
    moves: 3,
    movesPerTurn: 3,
    playerHp: 50,
    enemyHp: 50,
    rngSeed: 12345,
    player: createEmptyGrid(),
    enemy: createEmptyGrid(),
    ...overrides
  });
}

describe("Core Engine Invariants", () => {
  it("enforces compaction priority: Walls -> Attack Formations -> Idle Units", () => {
    const s = makePuzzle();
    // Hold Cols 1 and 3 rows 0-3 with non-matching units (avoiding any incidental horizontal B wall)
    placePlayerUnit(s.player, 0, 1, "R"); placePlayerUnit(s.player, 1, 1, "G"); placePlayerUnit(s.player, 2, 1, "R"); placePlayerUnit(s.player, 3, 1, "G");
    placePlayerUnit(s.player, 0, 3, "G"); placePlayerUnit(s.player, 1, 3, "R"); placePlayerUnit(s.player, 2, 3, "G"); placePlayerUnit(s.player, 3, 3, "R");
    // In Col 2: Row 0 idle B, Rows 1-3 vertical R (Attack), Row 4 horizontal G (Wall across Cols 1-3)
    placePlayerUnit(s.player, 0, 2, "B");
    placePlayerUnit(s.player, 1, 2, "R");
    placePlayerUnit(s.player, 2, 2, "R");
    placePlayerUnit(s.player, 3, 2, "R");
    placePlayerUnit(s.player, 4, 1, "G");
    placePlayerUnit(s.player, 4, 2, "G");
    placePlayerUnit(s.player, 4, 3, "G");
    resolveBoard(s, "move");
    // In Col 2: Row 0 MUST be Wall, Rows 1-3 MUST be Attack, Row 4 MUST be idle B
    assert.equal(s.player[0][2]?.state, "wall");
    assert.equal(s.player[1][2]?.state, "attack");
    assert.equal(s.player[2][2]?.state, "attack");
    assert.equal(s.player[3][2]?.state, "attack");
    assert.equal(s.player[4][2]?.state, "idle");
    assert.equal(s.player[4][2]?.typeId, "B");
  });

  it("respects physical multi-tile blockers during drop/gravity", () => {
    const s = makePuzzle();
    // Place 2x2 Champion at Row 2, Cols 2-3 (rows 2..3) with empty Row 0-1 in Col 3 and blocker in Col 2 Row 0
    placePlayerUnit(s.player, 0, 2, "R");
    placePlayerUnit(s.player, 2, 2, "RC");
    // Dropping a 1x1 unit into Col 3 cannot phase through the 2x2 Champion at rows 2-3 -> must stop behind at Row 4
    const drop = findDropRow(s.player, 3, 1, 1);
    assert.equal(drop.r, 4);
  });

  it("detects simultaneous overlapping L/T Wall + Attack formations and awards +1 Chain Move", () => {
    const s = makePuzzle({ moves: 1 });
    // Shared corner (0,2): horizontal Wall across Cols 0-2 AND vertical Attack down Col 2 Rows 0-2
    placePlayerUnit(s.player, 0, 0, "R");
    placePlayerUnit(s.player, 0, 1, "R");
    placePlayerUnit(s.player, 0, 2, "R");
    placePlayerUnit(s.player, 1, 2, "R");
    placePlayerUnit(s.player, 2, 2, "R");
    const steps = resolveBoard(s, "move");
    assert.equal(s.player[0][0]?.state, "wall");
    assert.equal(s.player[0][1]?.state, "wall");
    assert.equal(s.player[0][2]?.state, "wall");
    assert.equal(s.player[1][2]?.state, "attack");
    assert.ok(steps.some((st) => st.type === "chain"), "Expected +1 Chain Move step");
    assert.equal(s.moves, 2, "Expected 1 -> 2 moves from Chain bonus");
  });

  it("standardizes 12 HP walls, merges stacked same-tier walls color-agnostically (with Velerie Fortify Aura), cascades I->II->III, and degrades on damage", () => {
    const s = makeBattle();
    // Form Red Wall (Cols 0-2) then Blue Wall directly behind -> merges into Tier II (24 HP + 2 Fortify Aura from Col 1 merge = 26 HP)!
    placePlayerUnit(s.player, 0, 0, "R");
    placePlayerUnit(s.player, 0, 1, "R");
    placePlayerUnit(s.player, 0, 2, "R");
    resolveBoard(s, "move");
    assert.equal(s.player[0][0].hp, 12);
    assert.equal(s.player[0][0].wallTier, 1);

    placePlayerUnit(s.player, 1, 0, "B");
    placePlayerUnit(s.player, 1, 1, "B");
    placePlayerUnit(s.player, 1, 2, "B");
    resolveBoard(s, "move");
    assert.equal(s.player[0][0].hp, 26, "12 + 12 merge + 2 Velerie Fortify Aura from adjacent Col 1 merge");
    assert.equal(s.player[0][0].wallTier, 2);
    assert.equal(s.player[1][0], null);

    // Damage Col 0 Tier II wall from 26 -> 10 HP via 16 ATK enemy strike -> degrades back to Tier I!
    placeEnemyUnit(s.enemy, 5, 0, "E", { hp: 20, atk: 16, timer: 1 });
    endTurn(s);
    assert.equal(s.player[0][0].hp, 10);
    assert.equal(s.player[0][0].wallTier, 1);
  });

  it("passes friendly attacks cleanly through friendly walls without damaging them", () => {
    const s = makePuzzle();
    placePlayerUnit(s.player, 0, 1, "B");
    placePlayerUnit(s.player, 0, 2, "B");
    placePlayerUnit(s.player, 0, 3, "B");
    placePlayerUnit(s.player, 1, 2, "R");
    placePlayerUnit(s.player, 2, 2, "R");
    placePlayerUnit(s.player, 3, 2, "R");
    placeEnemyUnit(s.enemy, 5, 2, "E", { hp: 12 });
    resolveBoard(s, "move");
    resolveVolley(s);
    assert.equal(countEnemies(s.enemy), 0, "Friendly attack should pass through wall and kill enemy");
    assert.equal(s.player[0][2]?.state, "wall");
    assert.equal(s.player[0][2]?.hp, 12, "Friendly wall must remain undamaged");
  });

  it("handles Free Delete on dismiss and enforces Same-Turn Sync Linking in Battle Mode", () => {
    const s = makeBattle({ moves: 2 });
    // Two Red formations with mismatched timers in Battle Mode must NOT link until timers match
    placePlayerUnit(s.player, 0, 1, "R");
    placePlayerUnit(s.player, 1, 1, "R");
    placePlayerUnit(s.player, 2, 1, "R");
    resolveBoard(s, "move"); // turnsLeft = 3
    // Advance 1 turn so Col 1 is at 2T
    endTurn(s);
    assert.equal(s.player[0][1].turnsLeft, 2);

    // Now form Col 4 Red Guard (3T) via Free Delete!
    placePlayerUnit(s.player, 0, 4, "R");
    placePlayerUnit(s.player, 1, 4, "B"); // Blocker to dismiss
    placePlayerUnit(s.player, 2, 4, "R");
    placePlayerUnit(s.player, 3, 4, "R");
    const movesBefore = s.moves;
    removeUnitByUid(s.player, s.player[1][4].uid);
    s.moves -= 1;
    const steps = resolveBoard(s, "dismiss");
    assert.ok(steps.some((st) => st.type === "bonus"), "Expected Free Delete bonus step");
    assert.equal(s.moves, movesBefore, "Free Delete must refund the spent move");
    assert.equal(s.player[0][4].turnsLeft, 3);
    assert.equal(s.player[0][4].fullDmg, 12, "Mismatched timers (2T vs 3T) must NOT link in Battle Mode");
  });

  it("enforces Attack Fusion (2x DMG, keeps lower turnsLeft)", () => {
    const s = makeBattle();
    placePlayerUnit(s.player, 0, 2, "R");
    placePlayerUnit(s.player, 1, 2, "R");
    placePlayerUnit(s.player, 2, 2, "R");
    resolveBoard(s, "move");
    endTurn(s); // Col 2 now at 2T
    placePlayerUnit(s.player, 3, 2, "R");
    placePlayerUnit(s.player, 4, 2, "R");
    placePlayerUnit(s.player, 5, 2, "R");
    const steps = resolveBoard(s, "move");
    assert.ok(steps.some((st) => st.type === "fusion"), "Expected Fusion step");
    assert.equal(s.player[0][2].fusionCount, 2);
    assert.equal(s.player[0][2].turnsLeft, 2, "Fusion must keep the lower turnsLeft");
    assert.equal(s.player[0][2].fullDmg, 24);
    assert.equal(s.player[3][2], null, "Rear fused formation tiles must be freed");
  });

  it("differentiates Core Indirect (50% cover / empty wall absorbs) vs True Indirect (ignores walls & cover)", () => {
    // 1. Core Archer (9 DMG) over wall -> 50% cover (5 DMG) to enemy behind
    const s1 = makePuzzle();
    placePlayerUnit(s1.player, 0, 2, "B");
    placePlayerUnit(s1.player, 1, 2, "B");
    placePlayerUnit(s1.player, 2, 2, "B");
    placeEnemyUnit(s1.enemy, 5, 2, "E", { hp: 20, isWall: true });
    placeEnemyUnit(s1.enemy, 4, 2, "E", { hp: 10 });
    resolveBoard(s1, "move");
    resolveVolley(s1);
    assert.equal(s1.enemy[5][2].hp, 20, "Core Archer arcs over wall");
    assert.equal(s1.enemy[4][2].hp, 5, "Core Archer deals 50% cover DMG (round(9*0.5)=5)");

    // 2. Core Archer into empty walled lane -> wall absorbs arrows directly (Hero HP untouched)
    const s2 = makeBattle({ enemyHp: 50 });
    placePlayerUnit(s2.player, 0, 2, "B");
    placePlayerUnit(s2.player, 1, 2, "B");
    placePlayerUnit(s2.player, 2, 2, "B");
    placeEnemyUnit(s2.enemy, 5, 2, "E", { hp: 12, isWall: true });
    resolveBoard(s2, "move");
    for (let r = 0; r < 3; r++) s2.player[r][2].turnsLeft = 1;
    endTurn(s2);
    assert.equal(s2.enemy[5][2].hp, 3, "Empty walled lane absorbs Core Archer arrows (12 - 9 = 3)");
    assert.equal(s2.enemyHp, 50, "Intact wall shields Hero HP from Core Archer");

    // 3. True Indirect (BE Mage, 18 DMG) hits units behind wall at full 100% DMG,
    //    but intact walls STILL shield Hero HP from overflow!
    const s3 = makeBattle({ enemyHp: 50 });
    placePlayerUnit(s3.player, 0, 2, "BE");
    placePlayerUnit(s3.player, 2, 2, "B");
    placePlayerUnit(s3.player, 3, 2, "B");
    placeEnemyUnit(s3.enemy, 5, 2, "E", { hp: 20, isWall: true });
    placeEnemyUnit(s3.enemy, 4, 2, "E", { hp: 10 });
    resolveBoard(s3, "move");
    for (let r = 0; r < 4; r++) if (s3.player[r][2]) s3.player[r][2].turnsLeft = 1;
    endTurn(s3);
    assert.equal(s3.enemy[5][2].hp, 20, "True Indirect arcs over enemy wall when a unit stands behind it");
    assert.equal(s3.enemy[4][2], null, "True Indirect deals full 18 DMG to unit behind wall with no cover penalty");
    assert.equal(s3.enemyHp, 50, "Systemic rule: intact wall shields Enemy Hero HP from True Indirect overflow");

    // 4. True Indirect into an EMPTY walled lane strikes the wall directly (never whiffs or cheeses Hero HP)
    const s4 = makeBattle({ enemyHp: 50 });
    placePlayerUnit(s4.player, 0, 2, "BE");
    placePlayerUnit(s4.player, 2, 2, "B");
    placePlayerUnit(s4.player, 3, 2, "B");
    placeEnemyUnit(s4.enemy, 5, 2, "E", { hp: 20, isWall: true });
    resolveBoard(s4, "move");
    for (let r = 0; r < 4; r++) if (s4.player[r][2]) s4.player[r][2].turnsLeft = 1;
    endTurn(s4);
    assert.equal(s4.enemy[5][2].hp, 2, "True Indirect chips empty-lane wall (20 - 18 = 2 HP)");
    assert.equal(s4.enemyHp, 50, "True Indirect cannot bypass an intact empty-lane wall into Hero HP");

    // 5. Symmetric Enemy AI True Indirect: intact Player wall shields Player Hero HP too!
    const s5 = makeBattle({ aiEnabled: true, playerHp: 50, enemyHp: 50 });
    placePlayerUnit(s5.player, 0, 1, "R"); placePlayerUnit(s5.player, 0, 2, "R"); placePlayerUnit(s5.player, 0, 3, "R");
    resolveBoard(s5, "move"); // Row 0 Col 2 has 12 HP wall
    placePlayerUnit(s5.player, 1, 2, "R"); // Idle 4 HP behind wall
    s5.enemy[5][2] = { uid: "ai_be", typeId: "NBE2", color: "B", tier: "elite", w: 1, h: 1, dr: 0, dc: 0, isAnchor: true, isHead: true, state: "attack", formationId: 6001, turnsLeft: 1, dmg: 18, fullDmg: 18 };
    // Verify live danger forecast knows the intact wall protects Player Hero
    s5.playerHp = 10;
    const forecast = computeImminentLethal(s5);
    assert.equal(forecast.enemyLethal, false, "Lethal forecast must respect intact wall shielding Player Hero from True Indirect");
    endTurn(s5);
    assert.equal(s5.player[0][2]?.state, "wall", "Player wall stays intact when AI True Indirect arcs to unit behind");
    assert.equal(s5.player[1][2], null, "AI True Indirect destroys idle unit behind wall at full power");
    assert.equal(s5.playerHp, 10, "Intact Player wall shields Player Hero from AI True Indirect overflow");

    // 6. Nerfed Spell-Mirror Savant (ABE2): 4T charge, 13 DMG, Half-Cover Indirect (50% over walls), steals 8 MP, NO +1T delay
    const s6 = makeBattle({ aiEnabled: true, playerFaction: "arcane", playerCommander: "zarek", enemyHp: 50, enemyMp: 30, playerMp: 0 });
    placePlayerUnit(s6.player, 0, 2, "ABE2");
    placePlayerUnit(s6.player, 2, 2, "AB");
    placePlayerUnit(s6.player, 3, 2, "AB");
    resolveBoard(s6, "move");
    assert.equal(s6.player[0][2].turnsLeft, 4, "Spell-Mirror Savant must have 4T charge");
    assert.equal(s6.player[0][2].fullDmg, 13, "Spell-Mirror Savant must have 13 base DMG");
    for (let r = 0; r < 4; r++) if (s6.player[r][2]) { s6.player[r][2].turnsLeft = 1; s6.player[r][2].dmg = 13; }
    placeEnemyUnit(s6.enemy, 5, 2, "E", { hp: 20, isWall: true });
    placeEnemyUnit(s6.enemy, 4, 2, "E", { hp: 12, timer: 2, maxTimer: 2 });
    resolveVolley(s6);
    assert.equal(s6.enemy[5][2].hp, 20, "Spell-Mirror Savant arcs over wall to hit unit behind");
    assert.equal(s6.enemy[4][2].hp, 5, "Spell-Mirror Savant deals 50% cover DMG (12 - ceil(13*0.5) = 5 HP)");
    assert.equal(s6.enemy[4][2].timer, 2, "Spell-Mirror Savant must NOT add +1T delay");
    assert.equal(s6.enemyMp, 22, "Spell-Mirror Savant steals 8 MP (30 -> 22)");
    assert.equal(s6.enemyHp, 50, "Intact wall shields Enemy Hero HP from Spell-Mirror Savant");
  });

  it("enforces Battle Charging Power Ramp, Idle Unit HP shields, and Damage-Only Hero MP", () => {
    const s = makeBattle({ playerHp: 50, enemyHp: 50 });
    placePlayerUnit(s.player, 0, 2, "RE2"); // Bulwark Paladin starts at 75% power (18/24)
    placePlayerUnit(s.player, 2, 2, "R");
    placePlayerUnit(s.player, 3, 2, "R");
    resolveBoard(s, "move");
    assert.equal(s.player[0][2].fullDmg, 24);
    assert.equal(s.player[0][2].dmg, 18, "RE2 Bulwark starts at 75% power (18 DMG)");
    assert.equal(s.playerMp, 0, "Forming units grants 0 MP (damage-only MP)");

    // Idle Core (4 HP) absorbs a 6 ATK strike and dies, letting only 2 DMG through to Hero (+4 comeback MP)
    placePlayerUnit(s.player, 0, 5, "G");
    assert.equal(IDLE_UNIT_HP.core, 4);
    placeEnemyUnit(s.enemy, 5, 5, "E", { hp: 10, atk: 6, timer: 1 });
    endTurn(s);
    assert.equal(s.player[0][5], null, "Struck idle unit dies immediately");
    assert.equal(s.playerHp, 48, "Idle Core absorbs 4 HP, 2 overflows to Hero");
    assert.equal(s.playerMp, 4, "Taking 2 Hero HP damage grants +4 comeback MP");
  });

  it("triggers post-combat combat_cascade auto-formations and awards +1 Bonus Move per cascade formation for both Player and Enemy", () => {
    const s = makeBattle({ playerHp: 50, enemyHp: 50 });
    // Row 0 has B at Col 1, R at Col 2, B at Col 3; Row 1 has B at Col 2.
    // Enemy 4 ATK kills R at (0,2) -> B at (1,2) slides to (0,2) -> 3 horizontal B auto-form Wall -> +1 Bonus Move next turn!
    placePlayerUnit(s.player, 0, 1, "B");
    placePlayerUnit(s.player, 0, 2, "R");
    placePlayerUnit(s.player, 0, 3, "B");
    placePlayerUnit(s.player, 1, 2, "B");
    placeEnemyUnit(s.enemy, 5, 2, "E", { hp: 10, atk: 4, timer: 1 });
    endTurn(s);
    assert.equal(s.player[0][1]?.state, "wall", "Post-combat cascade must auto-form newly aligned wall");
    assert.equal(s.player[0][2]?.state, "wall");
    assert.equal(s.player[0][3]?.state, "wall");
    assert.equal(s.moves, 4, "Post-combat cascade forming 1 wall must award +1 Bonus Move (3 -> 4 moves)");

    // Symmetric Enemy AI cascade: destroying AI Elite blocker (12 HP) in Col 2 drops NB behind it to form AI Wall -> +1 enemyPendingBonusMoves!
    const sAi = makeBattle({ aiEnabled: true, playerHp: 50, enemyHp: 50 });
    placePlayerUnit(sAi.player, 0, 2, "R"); placePlayerUnit(sAi.player, 1, 2, "R"); placePlayerUnit(sAi.player, 2, 2, "R");
    resolveBoard(sAi, "move");
    for (let r = 0; r < 3; r++) sAi.player[r][2].turnsLeft = 1;
    placeEnemyUnit(sAi.enemy, 5, 1, "NB", { state: "idle", hp: 4 });
    placeEnemyUnit(sAi.enemy, 4, 2, "NRE", { state: "idle", hp: 12 }); // 1x2 Elite spanning rows 4-5 in Col 2 (12 HP exact kill!)
    placeEnemyUnit(sAi.enemy, 5, 3, "NB", { state: "idle", hp: 4 });
    placeEnemyUnit(sAi.enemy, 3, 2, "NB", { state: "idle", hp: 4 });
    endTurn(sAi); // Player Col 2 R (12 DMG) kills NRE (12 HP) -> NB at (3,2) cascades to (5,2) -> AI Wall formed!
    assert.equal(sAi.enemy[5][2]?.state, "wall", "Enemy post-combat cascade must form AI wall");
    assert.ok((sAi.enemyPendingBonusMoves || 0) >= 1, "Enemy post-combat cascade must queue +1 Bonus Move for AI");
  });

  it("caps Boots of Haste (swift_boots) Elite charge reduction at minimum 2T so 2T Elites never fire instantly", () => {
    const s = makeBattle({ artifact: "swift_boots" });
    // 2T Elite GE (Emerald Griffin) stays at 2T (min 2T, never 1T!)
    placePlayerUnit(s.player, 0, 1, "GE");
    placePlayerUnit(s.player, 2, 1, "G");
    placePlayerUnit(s.player, 3, 1, "G");
    // 4T Elite RE (Crimson Knight) speeds up 4T -> 3T
    placePlayerUnit(s.player, 0, 4, "RE");
    placePlayerUnit(s.player, 2, 4, "R");
    placePlayerUnit(s.player, 3, 4, "R");
    resolveBoard(s, "move");
    assert.equal(s.player[0][1].turnsLeft, 2, "Boots of Haste must not reduce 2T Elites below 2T");
    assert.equal(s.player[0][4].turnsLeft, 3, "Boots of Haste must reduce 4T Elites to 3T");
  });

  it("never overshoots reinforceTileCap and never auto-matches on callReinforcements", () => {
    const s = makeBattle({ reinforceTileCap: 24, rngSeed: 77777 });
    const steps = callReinforcements(s);
    assert.ok(steps.length > 0);
    assert.ok(countOccupiedTiles(s.player) <= 24, "Reinforcements must not overshoot tile cap");
    const post = resolveBoard(cloneState(s));
    assert.equal(post.some((st) => st.type === "form"), false, "Reinforcements must never auto-match");
  });

  it("swaps Commander, faction, loadout, and idle board units cleanly via setPlayerCommander", () => {
    const s = makeBattle();
    placePlayerUnit(s.player, 0, 0, "R");
    placePlayerUnit(s.player, 0, 2, "BE");
    placePlayerUnit(s.player, 0, 4, "GC");

    setPlayerCommander(s, "cormac");
    assert.equal(s.playerCommander, "cormac");
    assert.equal(s.playerFaction, "clans");
    assert.equal(s.player[0][0].typeId, "CR");
    assert.equal(s.player[0][2].typeId, "CBE");
    assert.equal(s.player[0][4].typeId, "CGC");

    setPlayerCommander(s, "zarek");
    assert.equal(s.playerCommander, "zarek");
    assert.equal(s.playerFaction, "arcane");
    assert.equal(s.player[0][0].typeId, "AR");
    assert.equal(s.player[0][2].typeId, "ABE");
    assert.equal(s.player[0][4].typeId, "AGC");

    setPlayerCommander(s, "malakor");
    assert.equal(s.playerCommander, "malakor");
    assert.equal(s.playerFaction, "north");
    assert.equal(s.player[0][0].typeId, "NR");
    assert.equal(s.player[0][2].typeId, "NBE");
    assert.equal(s.player[0][4].typeId, "NGC");
  });

  it("never caps moves at 3 and scales Clash-of-Heroes Chain bonuses (+1 for x2, +2 for x3)", () => {
    const s = makeBattle({ moves: 3, movesPerTurn: 3 });
    // Dismiss (0,2) B so (1,2) R slides to (0,2): forms BOTH horizontal R Wall (0,1..3) AND vertical R Attack (0..2,2)
    placePlayerUnit(s.player, 0, 1, "R");
    placePlayerUnit(s.player, 0, 2, "B"); // Blocker to dismiss
    placePlayerUnit(s.player, 0, 3, "R");
    placePlayerUnit(s.player, 1, 2, "R");
    placePlayerUnit(s.player, 2, 2, "R");
    placePlayerUnit(s.player, 3, 2, "R");
    removeUnitByUid(s.player, s.player[0][2].uid);
    s.moves -= 1; // 3 -> 2
    const steps = resolveBoard(s, "dismiss");
    assert.ok(steps.some((st) => st.type === "bonus"), "Expected Free Delete refund");
    assert.ok(steps.some((st) => st.type === "chain"), "Expected Chain bonus");
    assert.equal(s.moves, 4, "Free Delete (+1) + Chain x2 (+1) from 3 moves must reach 4 moves (uncapped!)");
  });

  it("allows a 2x2 Champion overhanging an empty lane to slide cleanly into that lane without blocking itself (Issue #30)", () => {
    const s = makeBattle();
    // Col 1 has units at rows 0 & 1; Champion RC sits behind at (2,1) spanning Cols 1-2, overhanging empty Col 2 & Col 3!
    placePlayerUnit(s.player, 0, 1, "R");
    placePlayerUnit(s.player, 1, 1, "B");
    placePlayerUnit(s.player, 2, 1, "RC");
    const info = findUnitAnchorByUid(s.player, s.player[2][1].uid);
    // Clicking Col 2 (its right-hand overhanging column) must slide it forward into Cols 2-3 at Row 0!
    const dropRight = resolvePlayerDrop(s.player, info, 2);
    assert.deepEqual(dropRight, { r: 0, c: 2 }, "Champion must slide cleanly into overhanging empty Col 2 (Cols 2-3)");
    // Clicking Col 3 when Col 4 is full must right-align cleanly into Cols 2-3 at Row 0!
    for (let r = 0; r < ROWS; r++) placePlayerUnit(s.player, r, 4, "G");
    const dropAlign = resolvePlayerDrop(s.player, info, 3);
    assert.deepEqual(dropAlign, { r: 0, c: 2 }, "Clicking empty Col 3 next to full Col 4 must right-align Champion into Cols 2-3");
    // Clicking its own anchor column (Col 1) cleanly returns null (deselect)
    assert.equal(resolvePlayerDrop(s.player, info, 1), null, "Clicking own anchor column must deselect");
  });

  it("enforces all 6 new Clash of Heroes Battle Artifacts cleanly (Spider Cloak, Twin Scimitar, Mana Shield, Voodoo Doll, Golden Roots, Revive Flame)", () => {
    // 1. Spider Cloak: -30% Max HP (80 -> 56), +35% Attack DMG (12 -> 16), reversible via setBattleArtifact
    const s1 = makeBattle({ playerHp: 80, playerMaxHp: 80, basePlayerMaxHp: 80 });
    setBattleArtifact(s1, "spider_cloak");
    assert.equal(s1.playerMaxHp, 56);
    assert.equal(s1.playerHp, 56);
    placePlayerUnit(s1.player, 0, 1, "R");
    placePlayerUnit(s1.player, 1, 1, "R");
    placePlayerUnit(s1.player, 2, 1, "R");
    resolveBoard(s1, "move");
    assert.equal(s1.player[0][1].fullDmg, 16, "Spider Cloak must boost 12 DMG -> 16 DMG (+35%)");
    setBattleArtifact(s1, "none");
    assert.equal(s1.playerMaxHp, 80, "Switching off Spider Cloak must cleanly restore base Max HP");

    // 2. Twin Scimitar: 2x Same-Turn Sync Link bonus (+6 instead of +3; +10 for G Link Mastery!)
    const s2 = makeBattle({ artifact: "scimitar" });
    placePlayerUnit(s2.player, 0, 1, "G"); placePlayerUnit(s2.player, 1, 1, "G"); placePlayerUnit(s2.player, 2, 1, "G");
    placePlayerUnit(s2.player, 0, 4, "G"); placePlayerUnit(s2.player, 1, 4, "G"); placePlayerUnit(s2.player, 2, 4, "G");
    resolveBoard(s2, "move");
    assert.equal(s2.player[0][1].fullDmg, 20, "Twin Scimitar doubles G Link Mastery (10 + 10 = 20 DMG)");

    // 3. Mana Shield: diverts up to 35% of each Hero hit (max 6 DMG/hit) into MP at 4 MP/DMG (no comeback MP on shielded hits)
    const s3 = makeBattle({ playerHp: 50, playerMp: 20, artifact: "mana_shield" });
    placeEnemyUnit(s3.enemy, 5, 2, "E", { hp: 20, atk: 12, timer: 1 });
    endTurn(s3);
    // 35% of 12 DMG = floor(4.2) = 4 DMG diverted (-16 MP: 20 -> 4) -> 8 DMG punches through to Hero HP (50 -> 42), 0 comeback MP!
    assert.equal(s3.playerHp, 42, "Mana Shield must divert at most 35% (4 of 12 DMG) so Hero hits deal real progress");
    assert.equal(s3.playerMp, 4, "16 MP spent (20->4) with no comeback MP refund on Mana Shielded hit");

    // 4. Voodoo Doll: dismissing an idle unit zaps opposite enemy column for 4 piercing DMG
    const s4 = makeBattle({ enemyHp: 50, artifact: "voodoo_doll" });
    placePlayerUnit(s4.player, 0, 3, "R");
    placeEnemyUnit(s4.enemy, 5, 3, "E", { hp: 4 });
    removeUnitByUid(s4.player, s4.player[0][3].uid);
    const vSteps = resolveBoard(s4, "dismiss", { dismissCol: 3, dismissedIdle: true });
    assert.ok(vSteps.some((st) => st.type === "voodoo"), "Voodoo Doll must emit a voodoo zap step");
    assert.equal(s4.enemy[5][3], null, "Voodoo Doll 4 DMG must kill 4 HP enemy in Col 3");

    // 5. Golden Roots: first time a friendly wall breaks, it regrows at 4 HP; second hit destroys it
    const s5 = makeBattle({ playerHp: 50, artifact: "golden_roots" });
    placePlayerUnit(s5.player, 0, 1, "R"); placePlayerUnit(s5.player, 0, 2, "R"); placePlayerUnit(s5.player, 0, 3, "R");
    resolveBoard(s5, "move");
    placeEnemyUnit(s5.enemy, 5, 2, "E", { hp: 30, atk: 15, timer: 1, maxTimer: 1 });
    endTurn(s5);
    assert.equal(s5.player[0][2]?.state, "wall", "Golden Roots must regrow broken wall segment");
    assert.equal(s5.player[0][2]?.hp, 4, "Regrown wall starts at 4 HP");
    assert.equal(s5.player[0][2]?.rootsRevived, true);
    endTurn(s5);
    assert.equal(s5.player[0][2], null, "Second break destroys regrown wall permanently");

    // 6. Revive Flame: once per battle survives lethal at 15 HP & hastes charging formations -1T
    const s6 = makeBattle({ playerHp: 5, playerMaxHp: 50, artifact: "revive_flame" });
    placePlayerUnit(s6.player, 0, 5, "R"); placePlayerUnit(s6.player, 1, 5, "R"); placePlayerUnit(s6.player, 2, 5, "R");
    resolveBoard(s6, "move"); // turnsLeft = 3
    placeEnemyUnit(s6.enemy, 5, 1, "E", { hp: 30, atk: 20, timer: 1, maxTimer: 1 });
    endTurn(s6); // R ticks 3->2, then lethal 20 ATK triggers Revive Flame -> 15 HP & R hastes 2->1!
    assert.equal(s6.outcome, null, "Revive Flame must prevent defeat on first lethal blow");
    assert.equal(s6.playerHp, 15, "Revive Flame restores Hero to 15 HP");
    assert.equal(s6.reviveUsed, true);
    assert.equal(s6.player[0][5].turnsLeft, 1, "Revive Flame must haste charging formations by -1T");
  });

  it("triggers all 4 bespoke Act VI Boss Passives cleanly (Sunwall, Bone Reliquary, Blood-Moon Phase 2, Astral Astrolabe)", () => {
    assert.equal(Object.keys(BOSS_DEFS).length, 4);

    // 1. Sunwall Bastion: repairs damaged wall (+6 HP) on even turns, or raises a 12 HP Sunwall
    const b1 = makeBattle({ aiEnabled: true, bossId: "sunwall_citadel", turn: 2 });
    b1.enemy[5][3] = { uid: "w_boss", typeId: "R", color: "R", tier: "core", w: 1, h: 1, dr: 0, dc: 0, isAnchor: true, state: "wall", hp: 10, maxHp: 24, wallBaseHp: 12, wallTier: 1 };
    const steps1 = [];
    assert.equal(triggerBossTurnPassive(b1, steps1), true);
    assert.equal(b1.enemy[5][3].hp, 16, "Sunwall Bastion must repair damaged wall +6 HP");
    assert.equal(steps1[0].type, "boss_trigger");

    const b1b = makeBattle({ aiEnabled: true, bossId: "sunwall_citadel", turn: 4 });
    assert.equal(triggerBossTurnPassive(b1b, []), true);
    assert.equal(b1b.enemy[5][3]?.state, "wall", "Sunwall Bastion must raise 12 HP Sunwall in open lane");
    assert.equal(b1b.enemy[5][3]?.hp, 12);

    // 2. Bone Reliquary: drains +12 MP & +4 HP while EC Idol stands; stops when destroyed
    const b2 = makeBattle({ aiEnabled: true, bossId: "bone_reliquary", enemyHp: 90, enemyMaxHp: 115, enemyMp: 20 });
    placeEnemyUnit(b2.enemy, 4, 3, "EC", { hp: 42, atk: 14, timer: 2 });
    assert.equal(triggerBossTurnPassive(b2, []), true);
    assert.equal(b2.enemyMp, 32);
    assert.equal(b2.enemyHp, 94);
    b2.enemy = createEmptyGrid();
    assert.equal(triggerBossTurnPassive(b2, []), false, "Reliquary passive must stop once Idol is destroyed");

    // 3. Blood-Moon Frenzy: triggers Phase 2 at <=55% HP (+15 HP, +50 MP, -1T), then +3 DMG/turn
    const b3 = makeBattle({ aiEnabled: true, bossId: "blood_moon", bossPhase: 1, enemyHp: 60, enemyMaxHp: 120, enemyMp: 10 });
    b3.enemy[5][2] = { uid: "ai_att", typeId: "CR", color: "R", tier: "core", w: 1, h: 1, dr: 0, dc: 0, isAnchor: true, state: "attack", formationId: 5001, turnsLeft: 3, dmg: 12, fullDmg: 12 };
    assert.equal(triggerBossTurnPassive(b3, []), true);
    assert.equal(b3.bossPhase, 2);
    assert.equal(b3.enemyHp, 75);
    assert.equal(b3.enemyMp, 60);
    assert.equal(b3.enemy[5][2].turnsLeft, 2);
    assert.equal(triggerBossTurnPassive(b3, []), true);
    assert.equal(b3.enemy[5][2].dmg, 15, "Phase 2 Blood-Moon must grant +3 DMG per turn to charging AI attacks");

    // 4. Astral Astrolabe: on every 3rd turn delays player's strongest charging unit (+1T) and grants +8 Enemy MP
    const b4 = makeBattle({ aiEnabled: true, bossId: "astral_astrolabe", turn: 3, enemyMp: 20 });
    placePlayerUnit(b4.player, 0, 2, "R"); placePlayerUnit(b4.player, 1, 2, "R"); placePlayerUnit(b4.player, 2, 2, "R");
    resolveBoard(b4, "move"); // turnsLeft = 3
    assert.equal(triggerBossTurnPassive(b4, []), true);
    assert.equal(b4.player[0][2].turnsLeft, 4, "Astral Astrolabe must delay strongest charging player formation by +1T");
    assert.equal(b4.enemyMp, 28);
  });

  it("computes live LETHAL & DANGER HP forecasts accurately (including Mana Shield & Revive Flame)", () => {
    const s = makeBattle({ aiEnabled: true, playerHp: 10, enemyHp: 12, playerMp: 0, enemyMp: 0 });
    placePlayerUnit(s.player, 0, 2, "R"); placePlayerUnit(s.player, 1, 2, "R"); placePlayerUnit(s.player, 2, 2, "R");
    resolveBoard(s, "move");
    // Set player R formation to 1T (full 12 DMG) -> lethal against 12 HP enemy Hero!
    for (let r = 0; r < 3; r++) s.player[r][2].turnsLeft = 1;
    // Set enemy 1T striker in Col 5 (10 ATK) -> lethal against 10 HP player Hero!
    placeEnemyUnit(s.enemy, 5, 5, "E", { hp: 20, atk: 10, timer: 1 });

    const f1 = computeImminentLethal(s);
    assert.equal(f1.playerLethal, true);
    assert.equal(f1.enemyLethal, true);

    // Enemy Mana Shield with 18 MP (+6 effective HP -> 18 eff HP) prevents lethal from 12 DMG
    s.enemyArtifact = "mana_shield";
    s.enemyMp = 18;
    // Player unspent Revive Flame prevents enemy lethal
    s.artifact = "revive_flame";
    const f2 = computeImminentLethal(s);
    assert.equal(f2.playerLethal, false, "Mana Shield must prevent false lethal indicator");
    assert.equal(f2.enemyLethal, false, "Unspent Revive Flame must prevent false danger indicator");
  });

  it("enforces all 6 Act VII Conditional Battle & Altered Map mechanics cleanly", () => {
    // 1. Escort Avoid: Cart patrols and hitting it triggers instant DEFEAT
    const s1 = makeBattle({
      scenario: { type: "escort_avoid", patrolRow: 5, patrolCol: 1, patrolDir: 1, patrolMin: 1, patrolMax: 6 }
    });
    placeEnemyUnit(s1.enemy, 5, 1, "OBJ_CART", { hp: 1, atk: 0, isHostage: true });
    placeEnemyUnit(s1.enemy, 4, 5, "E", { hp: 20, atk: 4, timer: 3 });
    advanceScenarioEndOfTurn(s1, []);
    assert.equal(s1.enemy[5][1], null, "Cart must leave previous patrol column");
    assert.equal(s1.enemy[5][2]?.typeId, "OBJ_CART", "Cart must patrol 1 column right");
    // Strike Col 2 where Cart sits -> instant defeat!
    placePlayerUnit(s1.player, 0, 2, "R"); placePlayerUnit(s1.player, 1, 2, "R"); placePlayerUnit(s1.player, 2, 2, "R");
    resolveBoard(s1, "move");
    for (let r = 0; r < 3; r++) s1.player[r][2].turnsLeft = 1;
    resolveVolley(s1, { onlyReady: false });
    assert.equal(s1.outcome, "defeat", "Hitting Prisoner Cart must trigger instant DEFEAT");

    // Helper to fast-forward newly locked Battle formations to full 100% launch power (turnsLeft = 0)
    const primeReady = (st) => {
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 8; c++) {
          const u = st.player[r][c];
          if (u && u.state === "attack") u.turnsLeft = 0;
        }
      }
      recalcDamage(st);
    };

    // 2. Twin Sun-Seals: breaking 1 regenerates both; breaking BOTH on same turn triggers instant VICTORY
    const s2 = makeBattle({
      scenario: { type: "twin_seals", seals: [{ r: 5, c: 1, hp: 12 }, { r: 5, c: 6, hp: 12 }] }
    });
    placeEnemyUnit(s2.enemy, 5, 1, "OBJ_SEAL", { hp: 12, atk: 0, isSeal: true });
    placeEnemyUnit(s2.enemy, 5, 6, "OBJ_SEAL", { hp: 12, atk: 0, isSeal: true });
    placePlayerUnit(s2.player, 0, 1, "R"); placePlayerUnit(s2.player, 1, 1, "R"); placePlayerUnit(s2.player, 2, 1, "R");
    resolveBoard(s2, "move");
    primeReady(s2);
    resolveVolley(s2, { onlyReady: false });
    assert.equal(s2.outcome, null, "Breaking only 1 seal must NOT win");
    assert.equal(s2.enemy[5][1]?.hp, 12, "Broken lone seal must regenerate to full HP");
    // Now break BOTH on same turn
    placePlayerUnit(s2.player, 0, 1, "R"); placePlayerUnit(s2.player, 1, 1, "R"); placePlayerUnit(s2.player, 2, 1, "R");
    placePlayerUnit(s2.player, 0, 6, "R"); placePlayerUnit(s2.player, 1, 6, "R"); placePlayerUnit(s2.player, 2, 6, "R");
    resolveBoard(s2, "move");
    primeReady(s2);
    resolveVolley(s2, { onlyReady: false });
    assert.equal(s2.outcome, "victory", "Breaking both Twin Sun-Seals on the same turn must win immediately");

    // 3. Shattered Bridge: OBJ_PILLAR stays immovable, cannot be picked up/bridged, and blocks enemy volleys
    const s3 = makeBattle({ scenario: { type: "shattered_bridge" } });
    placePlayerUnit(s3.player, 0, 3, "OBJ_PILLAR", { state: "obstacle", isObstacle: true, hp: 999 });
    placePlayerUnit(s3.player, 0, 2, "R");
    placePlayerUnit(s3.player, 0, 4, "R");
    placeEnemyUnit(s3.enemy, 5, 3, "E", { hp: 20, atk: 12, timer: 1 });
    resolveBoard(s3, "move");
    assert.equal(s3.player[0][3]?.typeId, "OBJ_PILLAR", "Obstacle must remain fixed at (0,3)");
    assert.equal(getBackMostIdleUid(s3.player, 3), null, "Obstacle cannot be grabbed");
    assert.deepEqual(findDropRow(s3.player, 3, 1, 1), { r: 1, c: 3 }, "Drops must stop behind front pillar");
    endTurn(s3);
    assert.equal(s3.player[0][3]?.typeId, "OBJ_PILLAR", "Impassable Ruined Pillar must survive enemy attacks");
    assert.equal(s3.playerHp, 50, "Impassable Ruined Pillar must block enemy column damage to Hero");

    // 4. Siege Holdout: spawns waves and wins after surviving surviveTurns
    const s4 = makeBattle({
      turn: 1,
      enemyHp: 999,
      scenario: { type: "siege_holdout", surviveTurns: 2, waves: [[{ typeId: "E", c: 2, hp: 12, atk: 6, timer: 2 }]] }
    });
    advanceScenarioEndOfTurn(s4, []);
    assert.equal(s4.outcome, null);
    assert.ok(countEnemies(s4.enemy) >= 1, "Wave 2 must spawn enemy raiders");
    s4.turn = 2;
    advanceScenarioEndOfTurn(s4, []);
    assert.equal(s4.outcome, "victory", "Surviving final siege wave must award VICTORY");

    // 5. Color-Locked Sanctum: matching color deals 2x DMG, mismatched color deals 0 DMG
    const s5 = makeBattle({
      scenario: { type: "color_sanctum", laneColors: ["R", "R", "B", "B", "B", "G", "G", "G"] }
    });
    placePlayerUnit(s5.player, 0, 0, "R"); placePlayerUnit(s5.player, 1, 0, "R"); placePlayerUnit(s5.player, 2, 0, "R"); // R in R conduit -> 2x DMG!
    placePlayerUnit(s5.player, 0, 3, "R"); placePlayerUnit(s5.player, 1, 3, "R"); placePlayerUnit(s5.player, 2, 3, "R"); // R in B conduit -> 0 DMG!
    placeEnemyUnit(s5.enemy, 5, 0, "E", { hp: 24 });
    placeEnemyUnit(s5.enemy, 5, 3, "E", { hp: 10 });
    resolveBoard(s5, "move");
    primeReady(s5);
    resolveVolley(s5, { onlyReady: false });
    assert.equal(s5.enemy[5][0], null, "Matching color conduit deals 2x DMG (kills 24 HP enemy)");
    assert.equal(s5.enemy[5][3]?.hp, 10, "Mismatched color conduit deals 0 DMG");

    // 6. Iron Juggernaut: Armor deflects 0 DMG, Core hits Boss HP directly, and Core shifts every 2 turns
    const s6 = makeBattle({
      turn: 2,
      enemyHp: 75,
      scenario: { type: "weak_spot_boss", hullRow: 5, weakSpotCols: [2, 5], weakSpotIdx: 0 }
    });
    placeEnemyUnit(s6.enemy, 5, 1, "OBJ_ARMOR", { hp: 999, atk: 0, isInvulnerable: true });
    placeEnemyUnit(s6.enemy, 5, 2, "OBJ_CORE", { hp: 999, atk: 0, isWeakSpot: true });
    placePlayerUnit(s6.player, 0, 1, "R"); placePlayerUnit(s6.player, 1, 1, "R"); placePlayerUnit(s6.player, 2, 1, "R");
    placePlayerUnit(s6.player, 0, 2, "R"); placePlayerUnit(s6.player, 1, 2, "R"); placePlayerUnit(s6.player, 2, 2, "R");
    resolveBoard(s6, "move");
    primeReady(s6);
    resolveVolley(s6, { onlyReady: false });
    assert.equal(s6.enemyHp, 60, "Col 1 Armor deflects 0 DMG; Col 2 Core routes Linked R (15 DMG) straight to Boss HP (75 -> 60)");
    advanceScenarioEndOfTurn(s6, []);
    assert.equal(s6.enemy[5][2]?.typeId, "OBJ_ARMOR", "Old Core must close back to Iron Shell");
    assert.equal(s6.enemy[5][5]?.typeId, "OBJ_CORE", "Furnace Core must shift to Col 5");
    assert.ok(getScenarioBanner(s6)?.title.includes("Col 6"));
  });
});
