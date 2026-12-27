import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { STARTER_PUZZLES, STARTER_SLUGS } from "../js/levels.js";
import {
  cloneState, getBackMostIdleUid, findUnitAnchorByUid, findDropRow,
  removeUnitByUid, placePlayerUnit, resolveBoard, resolveVolley, countEnemies, endTurn, castHeroSpell
} from "../js/engine.js";
import { runAiTurn } from "../js/ai.js";
import {
  GAUNTLET_TOTAL_ROUNDS, createGauntletRun, buildGauntletRoundState,
  recordGauntletRoundVictory, applyGauntletReward
} from "../js/gauntlet.js";
import {
  buildDailyChallenge, createEmptyWarRecord, recordMatchOutcome, countDailyClears
} from "../js/daily.js";
import { getHeroProgressInfo } from "../js/progression.js";

function doMove(state, fromCol, toCol) {
  assert.ok(state.moves > 0, "No moves left");
  const uid = getBackMostIdleUid(state.player, fromCol);
  assert.ok(uid, `No movable idle unit in Col ${fromCol}`);
  const anchor = findUnitAnchorByUid(state.player, uid);
  const unit = state.player[anchor.r][anchor.c];
  const drop = findDropRow(state.player, toCol, unit.w, unit.h);
  assert.ok(drop && drop.r >= 0, `No drop row in Col ${toCol}`);
  removeUnitByUid(state.player, uid);
  placePlayerUnit(state.player, drop.r, toCol, unit.typeId, { uid: unit.uid, hp: unit.hp });
  state.moves -= 1;
  return resolveBoard(state, "move");
}

function doDismiss(state, r, c) {
  assert.ok(state.moves > 0, "No moves left");
  const u = state.player[r][c];
  assert.ok(u && (u.state === "idle" || u.state === "wall"));
  const dismissedIdle = u.state === "idle";
  removeUnitByUid(state.player, u.uid);
  state.moves -= 1;
  return resolveBoard(state, "dismiss", { dismissCol: c, dismissedIdle });
}

describe("Starter Campaign, Act V Desperation, Act VI Bosses & Act VII Special Trials (Stages 1-68)", () => {
  it("validates all 68 starter stages have sequential numbering, unique slugs, and zero Turn-1 auto-matches", () => {
    assert.equal(STARTER_PUZZLES.length, 68);
    assert.equal(new Set(STARTER_SLUGS).size, 68);
    STARTER_PUZZLES.forEach((p, idx) => {
      assert.ok(p.title.startsWith(`${idx + 1}. `), `Bad title numbering: ${p.title}`);
      const s = cloneState(p);
      const steps = resolveBoard(s);
      const auto = steps.some((x) => x.type === "form" || x.type === "wall_merge" || x.type === "fuse");
      assert.equal(auto, false, `Stage ${idx + 1} (${p.title}) auto-matched on load!`);
    });
    // Verify all 4 Act VI Bosses carry valid bossId & AI enabled
    const bosses = STARTER_PUZZLES.slice(56, 60);
    assert.deepEqual(
      bosses.map((b) => b.bossId),
      ["sunwall_citadel", "bone_reliquary", "blood_moon", "astral_astrolabe"]
    );
    bosses.forEach((b) => assert.equal(b.aiEnabled, true, `Boss ${b.title} must have AI enabled`));
    // Verify all 6 Act VII Special Trials carry valid scenario types
    const trials = STARTER_PUZZLES.slice(62, 68);
    assert.deepEqual(
      trials.map((t) => t.scenario?.type),
      ["escort_avoid", "twin_seals", "shattered_bridge", "siege_holdout", "color_sanctum", "weak_spot_boss"]
    );
  });

  it("proves Stages 47-54 (Act V Desperation Pack) require each Commander's special ability to win", () => {
    // 47. Velerie · Solar Smite
    const w47 = cloneState(STARTER_PUZZLES[46]);
    assert.ok(castHeroSpell(w47, 2).length > 0);
    doMove(w47, 3, 2);
    endTurn(w47);
    assert.equal(w47.outcome, "victory");
    const l47 = cloneState(STARTER_PUZZLES[46]);
    doMove(l47, 3, 2);
    endTurn(l47);
    assert.equal(l47.outcome, "defeat");

    // 48. Velerie · Fortify Aura
    const w48 = cloneState(STARTER_PUZZLES[47]);
    doDismiss(w48, 1, 3);
    assert.equal(w48.player[0][2].hp, 14);
    endTurn(w48);
    assert.equal(w48.playerHp, 1);
    endTurn(w48);
    assert.equal(w48.outcome, "victory");
    const l48 = cloneState(STARTER_PUZZLES[47]);
    l48.playerCommander = "malakor";
    doDismiss(l48, 1, 3);
    endTurn(l48);
    assert.equal(l48.outcome, "defeat");

    // 49. Malakor · Wallbreaker
    const w49 = cloneState(STARTER_PUZZLES[48]);
    assert.ok(castHeroSpell(w49).length > 0);
    doMove(w49, 5, 4);
    endTurn(w49);
    assert.equal(w49.outcome, "victory");
    const l49 = cloneState(STARTER_PUZZLES[48]);
    doMove(l49, 5, 4);
    endTurn(l49);
    assert.equal(l49.outcome, "defeat");

    // 50. Malakor · Soul Siphon
    const w50 = cloneState(STARTER_PUZZLES[49]);
    doMove(w50, 4, 3);
    endTurn(w50);
    assert.equal(w50.playerMp, 100);
    castHeroSpell(w50);
    assert.equal(w50.outcome, "victory");
    const l50 = cloneState(STARTER_PUZZLES[49]);
    l50.playerCommander = "velerie";
    doMove(l50, 4, 3);
    endTurn(l50);
    endTurn(l50);
    assert.equal(l50.outcome, "defeat");

    // 51. Cormac · War Horn
    const w51 = cloneState(STARTER_PUZZLES[50]);
    doDismiss(w51, 0, 3);
    assert.ok(castHeroSpell(w51).length > 0);
    endTurn(w51);
    assert.equal(w51.playerHp, 1);
    endTurn(w51);
    assert.equal(w51.outcome, "victory");
    const l51 = cloneState(STARTER_PUZZLES[50]);
    endTurn(l51);
    assert.equal(l51.outcome, "defeat");

    // 52. Cormac · Cairn Regrowth
    const w52 = cloneState(STARTER_PUZZLES[51]);
    doMove(w52, 5, 4);
    endTurn(w52);
    assert.equal(w52.player[0][3].hp, 12);
    endTurn(w52);
    assert.equal(w52.playerHp, 1);
    endTurn(w52);
    assert.equal(w52.outcome, "victory");
    const l52 = cloneState(STARTER_PUZZLES[51]);
    l52.playerCommander = "velerie";
    doMove(l52, 5, 4);
    endTurn(l52);
    endTurn(l52);
    assert.equal(l52.outcome, "defeat");

    // 53. Zarek · Time Warp
    const w53 = cloneState(STARTER_PUZZLES[52]);
    assert.ok(castHeroSpell(w53).length > 0);
    doMove(w53, 3, 2);
    endTurn(w53);
    assert.equal(w53.outcome, "victory");
    const l53 = cloneState(STARTER_PUZZLES[52]);
    doMove(l53, 3, 2);
    endTurn(l53);
    assert.equal(l53.outcome, "defeat");

    // 54. Zarek · Arcane Conduit
    const w54 = cloneState(STARTER_PUZZLES[53]);
    doMove(w54, 4, 3);
    endTurn(w54);
    assert.equal(w54.playerMp, 100);
    assert.ok(castHeroSpell(w54).length > 0);
    endTurn(w54);
    assert.equal(w54.outcome, "victory");
    const l54 = cloneState(STARTER_PUZZLES[53]);
    l54.playerCommander = "malakor";
    doMove(l54, 4, 3);
    endTurn(l54);
    endTurn(l54);
    assert.equal(l54.outcome, "defeat");
  });

  it("proves Stages 55-56 (Master Tactics Puzzles) solve cleanly and fail naive non-combo lines", () => {
    // 55. Simultaneous Crossfire: Move Col 6 -> Col 2 (L-Chain +1 Move), then Col 6 -> Col 5 (Red Link)
    const w55 = cloneState(STARTER_PUZZLES[54]);
    doMove(w55, 6, 2);
    assert.equal(w55.moves, 1, "Simultaneous L-shape must award +1 Chain Move");
    doMove(w55, 6, 5);
    resolveVolley(w55);
    assert.equal(countEnemies(w55.enemy), 0, "Stage 55 must clear all enemies via L-Chain + Rune Blast + Red Link");

    // Naive fail: skipping L-Chain by moving Col 6 -> Col 5 first leaves 0 moves and enemies standing
    const l55 = cloneState(STARTER_PUZZLES[54]);
    doMove(l55, 6, 5);
    assert.equal(l55.moves, 0);
    resolveVolley(l55);
    assert.ok(countEnemies(l55.enemy) > 0, "Stage 55 must fail without the L-Chain sequence");

    // 56. Wild Hunt Pounce: Free Delete (2,1) CR, Move Col 7 -> Col 4 (CGC), Move Col 7 -> Col 6 (CG) -> Triple Green Link!
    const w56 = cloneState(STARTER_PUZZLES[55]);
    doDismiss(w56, 2, 1);
    assert.equal(w56.moves, 2, "Free Delete on (2,1) must refund the spent move");
    doMove(w56, 7, 4);
    doMove(w56, 7, 6);
    resolveVolley(w56);
    assert.equal(countEnemies(w56.enemy), 0, "Stage 56 must clear all enemies via Wall-Leap + Triple Green Link");

    // Naive fail: skipping Free Delete leaves only 2 formations (not enough Link DMG for 29/29/20/23 HP enemies)
    const l56 = cloneState(STARTER_PUZZLES[55]);
    doMove(l56, 7, 4);
    doMove(l56, 7, 6);
    resolveVolley(l56);
    assert.ok(countEnemies(l56.enemy) > 0, "Stage 56 must fail without Free Delete Triple Link");
  });

  it("proves Stages 61-62 (Grandmaster Trials) solve cleanly via Fusion/Splash/Voodoo counterplay and fail naive lines", () => {
    // 61. Hellfire Fusion: Double Free Delete ((2,2) & (2,4)) + 2x NR Fusion in Col 4 + Red Link + Hellfire Splash
    const w61 = cloneState(STARTER_PUZZLES[60]);
    doDismiss(w61, 2, 2);
    doDismiss(w61, 2, 4);
    assert.equal(w61.moves, 2, "Both blocker dismisses must refund via Free Delete");
    doMove(w61, 6, 4);
    doMove(w61, 6, 4);
    resolveVolley(w61);
    assert.equal(countEnemies(w61.enemy), 0, "Stage 61 must clear all enemies via NRE Hellfire + Fused 2x NR + Red Link");

    const l61 = cloneState(STARTER_PUZZLES[60]);
    doDismiss(l61, 2, 2);
    doDismiss(l61, 2, 4);
    doMove(l61, 6, 5);
    doMove(l61, 6, 5);
    resolveVolley(l61);
    assert.ok(countEnemies(l61.enemy) > 0, "Stage 61 must fail without Attack Fusion in Col 4");

    // 62. Shatter the Mana Shield: Move Col 6 R -> Col 2 (1T 2x Fusion = 24 DMG -> 18 past Mana Shield cap) + Voodoo Doll dismiss (0,3) (3 DMG -> 21 exact lethal!)
    const w62 = cloneState(STARTER_PUZZLES[61]);
    doMove(w62, 6, 2);
    doDismiss(w62, 0, 3);
    endTurn(w62);
    assert.equal(w62.outcome, "victory", "Stage 62 must achieve exact lethal via 1T Fusion + Voodoo Doll vs Mana Shield");

    const l62NoVoodoo = cloneState(STARTER_PUZZLES[61]);
    doMove(l62NoVoodoo, 6, 2);
    endTurn(l62NoVoodoo);
    assert.equal(l62NoVoodoo.outcome, "defeat", "Stage 62 must fail without Voodoo Doll chip");

    const l62NoFusion = cloneState(STARTER_PUZZLES[61]);
    doDismiss(l62NoFusion, 0, 3);
    endTurn(l62NoFusion);
    assert.equal(l62NoFusion.outcome, "defeat", "Stage 62 must fail without pre-charged 1T Fusion");
  });
});

describe("Gauntlet, Daily Challenge, Progression & Skirmish AI", () => {
  it("runs a full 4-round Commander Gauntlet bracket through rewards to Champion victory", () => {
    let run = createGauntletRun("velerie", 10101);
    assert.equal(run.round, 1);
    for (let r = 1; r <= GAUNTLET_TOTAL_ROUNDS; r++) {
      const roundState = buildGauntletRoundState(run);
      assert.equal(roundState.gauntletRound, r);
      assert.equal(roundState.aiEnabled, true);
      run = recordGauntletRoundVictory(run, 40);
      if (r < GAUNTLET_TOTAL_ROUNDS) {
        assert.equal(run.status, "reward");
        assert.equal(run.pendingRewards.length, 3);
        run = applyGauntletReward(run, run.pendingRewards[0].id);
        assert.equal(run.status, "active");
        assert.equal(run.round, r + 1);
      } else {
        assert.equal(run.status, "victory");
      }
    }
  });

  it("generates deterministic Daily Challenges with zero auto-matches and tracks War Record", () => {
    const stripUids = (o) => JSON.stringify(o, (k, v) => (k === "uid" ? 0 : v));
    const a = buildDailyChallenge("2026-12-25");
    const b = buildDailyChallenge("2026-12-25");
    assert.equal(stripUids(a), stripUids(b));
    assert.notEqual(a.playerCommander, a.enemyCommander);

    for (let d = 1; d <= 10; d++) {
      const st = buildDailyChallenge(`2027-02-${String(d).padStart(2, "0")}`);
      const steps = resolveBoard(cloneState(st));
      assert.equal(steps.some((s) => s.type === "form"), false);
    }

    let rec = createEmptyWarRecord();
    rec = recordMatchOutcome(rec, { outcome: "victory", commanderId: "zarek", isSkirmish: true, turns: 8, hpLeft: 44, dailyKey: "2026-12-25", gauntletChampion: true });
    rec = recordMatchOutcome(rec, { outcome: "defeat", commanderId: "cormac", isSkirmish: true, turns: 10 });
    assert.equal(rec.totalWins, 1);
    assert.equal(rec.totalLosses, 1);
    assert.equal(rec.bestStreak, 1);
    assert.equal(rec.currentStreak, 0);
    assert.equal(rec.fastestSkirmishTurns, 8);
    assert.equal(rec.gauntletWinsByCommander.zarek, 1);
    assert.equal(countDailyClears(rec), 1);
  });

  it("scales Hero Progression cleanly from Lv. 1 (20/48 cap) to Lv. 10 (38/48 cap)", () => {
    const lv1 = getHeroProgressInfo(0);
    const lv10 = getHeroProgressInfo(5000);
    assert.equal(lv1.level, 1);
    assert.equal(lv1.caps.tileCap, 20);
    assert.equal(lv10.level, 10);
    assert.equal(lv10.caps.tileCap, 38);
    assert.equal(lv10.caps.maxActiveChamps, 2);
  });

  it("executes legal Skirmish AI turns across casual, tactician, and diabolical without errors", () => {
    for (const diff of ["casual", "tactician", "diabolical"]) {
      const st = cloneState(STARTER_PUZZLES[38]); // Skirmish stage
      st.aiDifficulty = diff;
      const steps = runAiTurn(st);
      assert.ok(Array.isArray(steps), `AI (${diff}) must return a step array`);
    }
  });
});
