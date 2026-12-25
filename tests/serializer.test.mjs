import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyGrid, placePlayerUnit, resolveBoard,
  createPvpMatch, endPvpTurn, setPlayerCommander, setPlayerLoadout,
  setBattleArtifact, setHeroSpell, castHeroSpell
} from "../js/engine.js";
import { encodePuzzle, decodePuzzle } from "../js/serializer.js";
import { STARTER_PUZZLES } from "../js/levels.js";

function toBase64Url(jsonObj) {
  return Buffer.from(JSON.stringify(jsonObj), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("URL Serializer & #p= Backward Compatibility", () => {
  it("decodes legacy v1 1-turn #p= payloads cleanly without mode/faction fields", () => {
    const legacy = {
      t: "Legacy 1-Turn Link",
      m: 2,
      p: [[0, 2, "R"], [1, 2, "R"], [0, 3, "R"]],
      e: [[5, 2, 12]]
    };
    const dec = decodePuzzle(`#p=${toBase64Url(legacy)}`);
    assert.ok(dec, "Legacy payload must decode");
    assert.equal(dec.title, "Legacy 1-Turn Link");
    assert.equal(dec.mode, "puzzle");
    assert.equal(dec.moves, 2);
    assert.equal(dec.playerFaction, "south");
    assert.equal(dec.player[0][2]?.typeId, "R");
    assert.equal(dec.enemy[5][2]?.hp, 12);
  });

  it("rejects malformed/empty #p= strings cleanly and sanitizes unknown/hostile JSON payloads", () => {
    for (const bad of ["", "#p=", "#p=not-valid-base64!!!", "null"]) {
      assert.throws(() => decodePuzzle(bad), `Malformed input "${bad}" should throw a clean validation Error`);
    }
    const hostile = `#p=${toBase64Url({ evil: 1, __proto__: { polluted: true } })}`;
    const dec = decodePuzzle(hostile);
    assert.equal(dec.mode, "puzzle");
    assert.equal(({}).polluted, undefined, "Must never suffer prototype pollution");
  });

  it("round-trips starter puzzle, battle, skirmish AI, and non-South commander links losslessly", () => {
    for (const idx of [0, 10, 34, 37, 38, 45, 49, 53]) {
      const orig = STARTER_PUZZLES[idx];
      const code = encodePuzzle(orig);
      const dec = decodePuzzle(`#p=${code}`);
      assert.ok(dec, `Stage ${idx + 1} failed to decode`);
      assert.equal(dec.mode, orig.mode);
      assert.equal(dec.aiEnabled, orig.aiEnabled);
      assert.equal(dec.pvpEnabled, false);
      assert.equal(dec.playerFaction, orig.playerFaction);
      assert.equal(dec.playerCommander, orig.playerCommander);
    }
  });

  it("round-trips custom units (cu) inside #p= links", () => {
    const base = {
      title: "Custom Unit Share",
      mode: "puzzle",
      moves: 2,
      player: createEmptyGrid(),
      enemy: createEmptyGrid(),
      customUnits: {
        CU1: {
          id: "CU1",
          name: "Frost Lancer",
          color: "B",
          tier: "elite",
          w: 1,
          h: 2,
          baseDmg: 21,
          charge: 2,
          trait: "arcane_snipe",
          artKey: "BE"
        }
      }
    };
    placePlayerUnit(base.player, 0, 2, "CU1", {}, base.customUnits);
    const dec = decodePuzzle(encodePuzzle(base));
    assert.ok(dec.customUnits?.CU1, "Custom unit definition must round-trip");
    assert.equal(dec.customUnits.CU1.name, "Frost Lancer");
    assert.equal(dec.customUnits.CU1.baseDmg, 21);
    assert.equal(dec.player[0][2]?.typeId, "CU1");
  });

  it("round-trips multi-turn Async PvP state (walls, charges, loadouts, MP, Cairn Regrowth, recap, lethal flip)", () => {
    const m = createPvpMatch({ seed: 9999 });
    setPlayerCommander(m, "cormac");
    setPlayerLoadout(m, {
      elites: { R: "CRE2", B: "CBE2", G: "CGE2" },
      champions: { R: "CRC2", B: "CBC2", G: "CGC2" }
    });
    setBattleArtifact(m, "leaf_plate");
    setHeroSpell(m, "rally");

    m.player = createEmptyGrid();
    placePlayerUnit(m.player, 0, 0, "CR");
    placePlayerUnit(m.player, 0, 1, "CR");
    placePlayerUnit(m.player, 0, 2, "CR");
    placePlayerUnit(m.player, 0, 4, "CRE2");
    placePlayerUnit(m.player, 2, 4, "CR");
    placePlayerUnit(m.player, 3, 4, "CR");
    resolveBoard(m, "move");
    m.player[0][0].hp = 10;
    m.playerMp = 45;

    const { nextState: p2Raw } = endPvpTurn(m, ["P1 deployed Red-Branch Charioteer"]);
    const code = encodePuzzle(p2Raw);
    assert.ok(code.length < 3000, `PvP link unexpectedly large (${code.length} chars)`);
    const p2 = decodePuzzle(`#p=${code}`);

    assert.equal(p2.pvpEnabled, true);
    assert.equal(p2.activePlayer, 2);
    assert.equal(p2.enemyCommander, "cormac");
    assert.equal(p2.enemyLoadout.elites.R, "CRE2");
    assert.equal(p2.enemy[5][0].state, "wall");
    assert.equal(p2.enemy[5][0].hp, 10);
    assert.equal(p2.enemy[5][4].state, "attack");
    assert.equal(p2.enemy[5][4].turnsLeft, 1);

    // P2 casts Solar Smite down Col 0
    setPlayerCommander(p2, "zarek");
    setHeroSpell(p2, "smite");
    p2.playerMp = 100;
    castHeroSpell(p2, 0);
    assert.equal(p2.enemy[5][0], null);
    assert.equal(p2.enemyHp, 90);
    p2.enemy[5][1].hp = 12;

    const { nextState: p1T2Raw } = endPvpTurn(p2, ["Solar Smite Col 1"]);
    const p1T2 = decodePuzzle(encodePuzzle(p1T2Raw));
    assert.equal(p1T2.activePlayer, 1);
    assert.equal(p1T2.turn, 2);
    assert.equal(p1T2.player[0][1].hp, 15, "Cormac Cairn Regrowth (+3 HP) must fire on P1 Turn 2");
  });
});
