// Pure Starter Campaign, Puzzles, Drills & Skirmish Definitions (zero DOM)
import { UNIT_TYPES, WALL_BASE_HP } from "./units.js";
import {
  ROWS,
  COLS,
  DEFAULT_RESERVES,
  createEmptyGrid,
  normalizeState,
  placePlayerUnit,
  placeEnemyUnit,
  flipGridRows,
  createSkirmishGrid,
  recalcDamage
} from "./engine.js";

export function buildSkirmishLevel(title, seed, opts = {}) {
  const seedHolder = { rngSeed: seed >>> 0 };
  const targetTiles = opts.targetTiles ?? 18;
  const startElites = opts.startElites ?? 1;
  const startChamps = opts.startChamps ?? 0;
  const playerFaction = opts.playerFaction || "south";
  const enemyFaction = opts.enemyFaction || "north";
  const player = createSkirmishGrid(seedHolder, { targetTiles, elites: startElites, champions: startChamps, faction: playerFaction });
  const enemyFront = createSkirmishGrid(seedHolder, { targetTiles, elites: startElites, champions: startChamps, faction: enemyFaction });
  const enemy = flipGridRows(enemyFront);
  return normalizeState({
    title,
    mode: "battle",
    aiEnabled: true,
    aiDifficulty: opts.aiDifficulty || "tactician",
    playerFaction,
    enemyFaction,
    moves: opts.movesPerTurn || 3,
    movesPerTurn: opts.movesPerTurn || 3,
    enemyMovesPerTurn: opts.enemyMovesPerTurn || 3,
    playerHp: opts.playerHp ?? 75,
    enemyHp: opts.enemyHp ?? 75,
    rngSeed: seedHolder.rngSeed,
    reserves: opts.reserves || { ...DEFAULT_RESERVES },
    enemyReserves: opts.enemyReserves || { ...DEFAULT_RESERVES },
    artifact: opts.artifact || "none",
    heroSpellId: opts.heroSpellId || "smite",
    enemyArtifact: opts.enemyArtifact || "none",
    enemySpellId: opts.enemySpellId || "smite",
    player,
    enemy
  });
}

export const STARTER_PUZZLES = [
  // ==========================================================================
  // Act I (1–11): Core Mechanics & Multi-Turn Battle Tutorials
  // ==========================================================================
  buildPuzzle("1. First Strike", 1, [[0,3,"R"],[1,3,"R"],[0,4,"R"]], [[5,3,9]]),
  buildPuzzle("2. Free Delete Cascade", 1, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"]], [[5,3,12]]),
  buildPuzzle("3. Link Power", 2, [[0,2,"B"],[1,2,"B"],[0,5,"B"],[1,5,"B"],[0,0,"B"],[0,7,"B"]], [[5,2,12],[5,5,12]]),
  buildPuzzle("4. Double Fusion", 2, [[0,3,"R"],[1,3,"R"],[2,3,"G"],[3,3,"R"],[4,3,"R"],[0,4,"R"],[1,4,"R"]], [[5,3,18]]),
  buildPuzzle("5. Elite Charge", 1, [[0,3,"RE"],[2,3,"R"],[0,4,"R"]], [[5,3,18]]),
  buildPuzzle("6. Champion's Wrath", 2, [[0,3,"RC"],[2,3,"R"],[3,3,"R"],[2,4,"R"],[0,2,"R"],[0,5,"R"]], [[5,3,18],[5,4,18]]),
  buildPuzzle(
    "7. Multi-Turn Skirmish (Battle Mode)",
    3,
    [
      [0,0,"R"], [1,0,"R"], [2,0,"B"],
      [0,1,"RE"], [2,1,"R"],
      [0,2,"G"], [1,2,"G"], [2,2,"R"],
      [0,3,"B"], [1,3,"R"], [2,3,"G"],
      [0,4,"BE"], [2,4,"B"],
      [0,5,"B"], [1,5,"G"], [2,5,"R"],
      [0,6,"GE"], [2,6,"G"],
      [0,7,"G"], [1,7,"B"], [2,7,"R"]
    ],
    [
      [5,1,{ hp: 18, isWall: true }],
      [4,1,{ hp: 14, atk: 7, timer: 3 }],
      [5,2,{ hp: 12, atk: 6, timer: 3 }],
      [5,4,{ hp: 16, isWall: true }],
      [4,4,{ hp: 18, atk: 8, timer: 3 }],
      [5,5,{ hp: 16, isWall: true }],
      [4,5,{ hp: 16, atk: 7, timer: 4 }],
      [5,6,{ hp: 14, atk: 6, timer: 3 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 60, enemyHp: 60 }
  ),
  buildPuzzle(
    "8. Over the Ramparts",
    1,
    [[0,3,"B"],[1,3,"R"],[2,3,"B"],[3,3,"B"]],
    [[5,3,{ hp: 25, isWall: true }],[4,3,5]]
  ),
  buildPuzzle(
    "9. Breach the Gate",
    1,
    [[0,3,"RE"],[2,3,"R"],[0,4,"R"]],
    [[5,3,{ hp: 30, isWall: true }],[4,3,2]]
  ),
  buildPuzzle(
    "10. Emerald Cascade",
    1,
    [
      [0,1,"G"],[1,1,"G"],[2,1,"B"],[3,1,"G"],
      [0,3,"G"],[1,3,"G"],[2,3,"R"],[3,3,"G"],
      [0,5,"G"],[1,5,"G"],
      [0,6,"G"]
    ],
    [[5,1,20],[5,3,20],[5,5,20]]
  ),
  buildPuzzle(
    "11. Hold the Line (Battle Mode)",
    3,
    [
      [0,0,"B"],[1,0,"B"],
      [0,1,"R"],[1,1,"R"],
      [0,2,"R"],[1,2,"B"],
      [0,3,"B"],
      [0,4,"BE"],[2,4,"B"],
      [0,5,"GE"],[2,5,"G"],
      [0,6,"G"],[1,6,"R"],
      [0,7,"R"],[1,7,"R"]
    ],
    [
      [5,2,{ hp: 15, atk: 12, timer: 3 }],
      [5,5,{ hp: 15, atk: 12, timer: 3 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 20, enemyHp: 35 }
  ),

  // ==========================================================================
  // Act II (12–28): Tactical Puzzle Mastery (Ordering, Chains, Overlaps & Variants)
  // ==========================================================================
  buildPuzzle(
    "12. Siege of the Citadel",
    1,
    [
      [0,3,"B"],[1,3,"B"],[2,3,"R"],[3,3,"B"],
      [0,4,"BE"],[2,4,"B"],
      [0,5,"B"]
    ],
    [
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 27 }]
    ]
  ),
  buildPuzzle(
    "13. The Warlord's Bastion",
    2,
    [
      [0,1,"B"],[1,1,"B"],[2,1,"R"],[3,1,"B"],
      [0,3,"RC"],
      [2,3,"R"],
      [2,4,"R"],[3,4,"G"],[4,4,"R"],
      [0,5,"R"]
    ],
    [
      [5,1,{ hp: 25, isWall: true }],
      [4,1,5],
      [4,3,{ typeId: "EC", hp: 60 }],
      [5,6,4]
    ]
  ),
  buildPuzzle(
    "14. Wall Theft",
    2,
    [
      [0,2,"R"],
      [0,3,"R"],[1,3,"B"],[2,3,"R"],[3,3,"R"],
      [0,4,"B"],[1,4,"R"],[2,4,"R"],
      [0,6,"R"]
    ],
    [
      [5,3,15],
      [5,4,15]
    ]
  ),
  buildPuzzle(
    "15. Slide Into Place",
    1,
    [
      [0,2,"G"],[1,2,"B"],
      [0,3,"R"],[1,3,"B"],[2,3,"R"],[3,3,"R"],
      [0,4,"G"],
      [0,5,"R"],[1,5,"R"],
      [0,6,"B"],
      [0,7,"R"]
    ],
    [
      [5,3,15],
      [5,5,15]
    ]
  ),
  buildPuzzle(
    "16. Clear the Runway",
    3,
    [
      [0,2,"G"],[1,2,"G"],[2,2,"B"],
      [0,3,"BC"],
      [2,3,"B"],[3,3,"R"],[4,3,"B"],
      [2,4,"R"],[3,4,"B"],[4,4,"B"]
    ],
    [
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 48 }]
    ]
  ),
  buildPuzzle(
    "17. Fuse Before You Link",
    2,
    [
      [0,2,"R"],
      [0,3,"R"],[1,3,"R"],[2,3,"B"],[3,3,"R"],[4,3,"R"],
      [0,4,"G"],[1,4,"R"],[2,4,"R"],[3,4,"B"],[4,4,"R"],
      [0,5,"R"],
      [0,6,"R"]
    ],
    [
      [4,3,{ typeId: "EC", hp: 40 }]
    ]
  ),
  buildPuzzle(
    "18. The Grand Sequence",
    3,
    [
      [0,1,"G"],
      [0,2,"G"],[1,2,"G"],[2,2,"R"],[3,2,"G"],
      [0,3,"R"],[1,3,"G"],
      [0,4,"G"],[1,4,"B"],[2,4,"G"],[3,4,"G"],
      [0,6,"G"],
      [0,7,"G"]
    ],
    [
      [5,2,20],
      [5,3,20],
      [5,4,20]
    ]
  ),
  buildPuzzle(
    "19. Thin Air",
    1,
    [
      [0,2,"B"],[1,2,"R"],
      [0,3,"B"],[1,3,"G"],[2,3,"R"],[3,3,"G"],[4,3,"G"],
      [0,4,"G"],[1,4,"R"],
      [0,6,"G"],
      [0,7,"G"]
    ],
    [
      [4,3,{ typeId: "EC", hp: 30 }]
    ]
  ),
  buildPuzzle(
    "20. Shatter Point",
    2,
    [
      [0,2,"G"],[1,2,"G"],[2,2,"R"],
      [0,3,"RE"],[2,3,"R"],[3,3,"B"],[4,3,"R"],
      [0,4,"R"],[1,4,"B"],[2,4,"G"],[3,4,"R"],[4,4,"R"]
    ],
    [
      [5,3,{ hp: 30, isWall: true }],
      [4,3,5],
      [5,4,15]
    ]
  ),
  buildPuzzle(
    "21. Over the Wall, Twice",
    2,
    [
      [0,2,"B"],
      [0,3,"B"],[1,3,"B"],[2,3,"R"],[3,3,"B"],[4,3,"B"],
      [0,4,"BE"],[2,4,"B"],[3,4,"G"],[4,4,"B"],
      [0,5,"B"],
      [0,6,"B"]
    ],
    [
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 32 }]
    ]
  ),
  buildPuzzle(
    "22. The Grand Domino",
    1,
    [
      [0,2,"G"],[1,2,"R"],[2,2,"G"],[3,2,"G"],
      [0,3,"B"],[1,3,"B"],[2,3,"R"],[3,3,"B"],[4,3,"B"],
      [0,4,"G"],[1,4,"R"],[2,4,"G"],[3,4,"G"]
    ],
    [
      [5,2,15],
      [5,3,{ hp: 30, isWall: true }],
      [4,3,5],
      [5,4,15]
    ]
  ),
  buildPuzzle(
    "23. The Architect's Finale",
    3,
    [
      [0,1,"B"],[1,1,"B"],[2,1,"G"],[3,1,"B"],
      [0,2,"G"],[1,2,"G"],[2,2,"R"],
      [0,3,"RC"],
      [2,3,"R"],[3,3,"B"],[4,3,"R"],
      [2,4,"G"],[3,4,"R"],[4,4,"R"],
      [0,6,"B"],[1,6,"B"],
      [0,7,"B"]
    ],
    [
      [5,1,{ hp: 25, isWall: true }],
      [4,1,6],
      [4,3,{ typeId: "EC", hp: 60 }],
      [5,6,{ hp: 25, isWall: true }],
      [4,6,6],
      [5,7,4]
    ]
  ),
  buildPuzzle(
    "24. Dual Purpose",
    1,
    [
      [0,1,"B"],[1,1,"G"],
      [0,2,"G"],[1,2,"R"],[2,2,"G"],[3,2,"G"],
      [0,3,"B"],[1,3,"G"],
      [0,5,"G"],
      [0,6,"B"],[1,6,"G"],
      [0,7,"G"]
    ],
    [
      [5,2,15],
      [5,5,15]
    ]
  ),
  buildPuzzle(
    "25. Twin-Winged Blitz",
    1,
    [
      [0,2,"G"],
      [0,3,"R"],[1,3,"R"],[2,3,"G"],
      [0,4,"R"],[1,4,"R"],[2,4,"G"],
      [0,5,"GE"],[2,5,"B"],[3,5,"G"],[4,5,"G"],
      [0,6,"G"],
      [0,7,"G"]
    ],
    [
      [5,2,15],
      [4,5,{ typeId: "EE", hp: 19 }]
    ]
  ),
  buildPuzzle(
    "26. Royal Decree",
    1,
    [
      [0,3,"RC"],
      [2,3,"R"],[3,3,"B"],[4,3,"R"],[5,3,"R"],
      [2,4,"R"],[3,4,"R"]
    ],
    [
      [5,1,4],
      [4,3,{ typeId: "EC", hp: 78 }],
      [5,6,4]
    ]
  ),
  buildPuzzle(
    "27. Triple Crown",
    1,
    [
      [0,2,"R"],[1,2,"G"],[2,2,"R"],[3,2,"B"],
      [0,3,"BC"],[2,3,"B"],[3,3,"R"],[4,3,"B"],[5,3,"B"],
      [2,4,"B"],[3,4,"B"]
    ],
    [
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 57 }]
    ]
  ),
  buildPuzzle(
    "28. Phoenix Rising",
    2,
    [
      [0,2,"BC2"],
      [2,2,"B"], [3,2,"G"], [4,2,"B"],
      [2,3,"B"], [3,3,"R"], [4,3,"B"],
      [0,5,"GE2"], [2,5,"G"],
      [0,6,"B"], [1,6,"B"], [2,6,"R"], [3,6,"B"],
      [0,7,"G"]
    ],
    [
      [5,2,{ hp: 30, isWall: true }],
      [5,3,{ hp: 30, isWall: true }],
      [3,2,{ typeId: "EC", hp: 55 }],
      [5,5,{ hp: 30, isWall: true }],
      [3,5,{ typeId: "EE", hp: 25 }],
      [5,6,17]
    ]
  ),
  buildPuzzle(
    "29. Colossal Cleave",
    1,
    [
      [0,0,"G"], [1,0,"B"],
      [0,1,"B"], [1,1,"R"], [2,1,"B"], [3,1,"R"], [4,1,"R"],
      [0,2,"G"], [1,2,"B"],
      [0,3,"RC2"],
      [2,3,"R"], [3,3,"G"], [4,3,"R"],
      [2,4,"R"], [3,4,"B"], [4,4,"R"],
      [0,6,"R"], [1,6,"R"],
      [0,7,"R"]
    ],
    [
      [5,1,18],
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 26 }],
      [5,6,18]
    ]
  ),

  // ==========================================================================
  // Act III (30–35): Commander Capability Drills & Faction Showcases
  // ==========================================================================
  buildPuzzle(
    "30. Citadel of Stone (Battle Mode)",
    3,
    [
      [0,0,"B"],[1,0,"G"],
      [0,1,"G"],[1,1,"R"],
      [0,2,"R"],[1,2,"B"],
      [0,3,"R"],[1,3,"B"],
      [0,4,"G"],[1,4,"R"],[2,4,"B"],
      [0,5,"BE"],[2,5,"B"],
      [0,6,"RE"],[2,6,"R"],
      [0,7,"R"]
    ],
    [
      [4,3,{ typeId: "EC", hp: 45, atk: 22, timer: 4 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 24, enemyHp: 45 }
  ),
  buildPuzzle(
    "31. Sunshield Fortify (Velerie Drill · Battle)",
    2,
    [
      [0,2,"R"], [1,2,"R"], [2,2,"G"], [3,2,"R"], [4,2,"R"],
      [0,3,"R"], [1,3,"B"],
      [0,4,"G"], [1,4,"R"], [2,4,"B"],
      [0,5,"G"],
      [0,6,"B"]
    ],
    [
      [5,2,{ hp: 12, atk: 14, timer: 1, maxTimer: 4 }]
    ],
    { mode: "battle", movesPerTurn: 2, playerHp: 2, enemyHp: 12, playerFaction: "south", playerCommander: "velerie", reserves: { elites: 0, champions: 0 } }
  ),
  buildPuzzle(
    "32. Hellfire & Bone Dragon (Malakor)",
    1,
    [
      [0,3,"NRE"], [2,3,"NR"],
      [0,4,"NR"],
      [0,6,"NBC"], [2,6,"NB"], [3,6,"NB"],
      [2,7,"NB"], [3,7,"NG"], [4,7,"NB"]
    ],
    [
      [5,2,3],
      [5,3,24],
      [5,4,3],
      [5,6,{ hp: 30, isWall: true }],
      [5,7,{ hp: 30, isWall: true }],
      [3,6,{ typeId: "EC", hp: 52 }]
    ],
    { playerFaction: "north", playerCommander: "malakor" }
  ),
  buildPuzzle(
    "33. Dread Harvest (Malakor Variants)",
    2,
    [
      [0,0,"NR"],
      [0,1,"NRE2"], [2,1,"NR"],
      [0,2,"NBE2"], [2,2,"NB"], [3,2,"NG"], [4,2,"NB"],
      [0,3,"NR"],
      [0,4,"NRC2"], [2,4,"NR"], [3,4,"NR"], [2,5,"NR"],
      [0,6,"NBC2"], [2,6,"NB"], [3,6,"NB"],
      [2,7,"NB"], [3,7,"NR"], [4,7,"NB"]
    ],
    [
      [5,1,{ hp: 24, isWall: true }],
      [4,1,6],
      [5,2,{ hp: 30, isWall: true }],
      [4,2,21],
      [5,4,{ hp: 30, isWall: true }],
      [5,5,{ hp: 30, isWall: true }],
      [3,4,{ typeId: "EC", hp: 25 }],
      [5,6,{ hp: 30, isWall: true }],
      [5,7,{ hp: 30, isWall: true }],
      [3,6,{ typeId: "EC", hp: 51 }]
    ],
    { playerFaction: "north", playerCommander: "malakor" }
  ),
  buildPuzzle(
    "34. Earthshaker & Swift Pounce (Cormac)",
    1,
    [
      [0,2,"CRC"], [2,2,"CR"], [3,2,"CG"], [4,2,"CR"],
      [2,3,"CR"], [3,3,"CR"],
      [0,5,"CGE"], [2,5,"CG"],
      [0,6,"CG"]
    ],
    [
      [5,0,5],
      [5,2,{ hp: 30, isWall: true }],
      [5,3,{ hp: 30, isWall: true }],
      [3,2,{ typeId: "EC", hp: 28 }],
      [5,5,{ hp: 30, isWall: true }],
      [4,5,17],
      [5,7,5]
    ],
    { playerFaction: "clans", playerCommander: "cormac" }
  ),
  buildPuzzle(
    "35. Blood & Song (Cormac Variants)",
    2,
    [
      [0,0,"CGE2"], [2,0,"CG"],
      [0,1,"CRE2"], [2,1,"CR"], [3,1,"CB"], [4,1,"CR"],
      [0,3,"CB"], [1,3,"CG"],
      [0,4,"CRC2"], [2,4,"CR"], [3,4,"CR"],
      [2,5,"CR"], [3,5,"CG"], [4,5,"CR"],
      [0,6,"CBC2"], [2,6,"CB"], [3,6,"CB"], [2,7,"CB"]
    ],
    [
      [5,0,21],
      [5,1,26],
      [5,2,3],
      [3,4,{ typeId: "EC", hp: 61 }],
      [5,6,{ hp: 30, isWall: true }],
      [5,7,{ hp: 30, isWall: true }],
      [3,6,{ typeId: "EC", hp: 56 }]
    ],
    { playerFaction: "clans", playerCommander: "cormac" }
  ),
  buildPuzzle(
    "36. Rune Blast & Starfall (Zarek)",
    2,
    [
      [0,1,"ARE"], [2,1,"AR"], [3,1,"AB"], [4,1,"AR"],
      [0,2,"AG"],
      [0,3,"AGC"], [2,3,"AG"], [3,3,"AG"], [2,4,"AG"],
      [0,5,"AB"],
      [0,6,"ABC"], [2,6,"AB"], [3,6,"AB"], [2,7,"AB"]
    ],
    [
      [5,0,4],
      [5,1,{ hp: 24, isWall: true }],
      [4,1,6],
      [5,2,4],
      [5,3,{ hp: 30, isWall: true }],
      [5,4,{ hp: 30, isWall: true }],
      [3,3,{ typeId: "EC", hp: 48 }],
      [5,6,{ hp: 30, isWall: true }],
      [5,7,{ hp: 30, isWall: true }],
      [3,6,{ typeId: "EC", hp: 58 }]
    ],
    { playerFaction: "arcane", playerCommander: "zarek" }
  ),
  buildPuzzle(
    "37. Time Lock & Solar Flare (Zarek Variants)",
    2,
    [
      [0,1,"AGE2"], [2,1,"AG"],
      [0,2,"AB"], [1,2,"AG"],
      [0,3,"ARC2"], [2,3,"AR"], [3,3,"AR"],
      [2,4,"AR"], [3,4,"AG"], [4,4,"AR"],
      [0,6,"ABC2"], [2,6,"AB"], [3,6,"AB"], [2,7,"AB"]
    ],
    [
      [5,0,5],
      [5,1,{ hp: 30, isWall: true }],
      [4,1,16],
      [4,3,{ typeId: "EC", hp: 61 }],
      [5,5,5],
      [5,6,{ hp: 30, isWall: true }],
      [5,7,{ hp: 30, isWall: true }],
      [3,6,{ typeId: "EC", hp: 53 }]
    ],
    { playerFaction: "arcane", playerCommander: "zarek" }
  ),
  buildPuzzle(
    "38. Chrono-Haste & Conduit (Zarek Drill · Battle)",
    3,
    [
      [0,0,"AR"], [1,0,"AR"], [2,0,"AB"],
      [0,1,"AR"], [1,1,"AG"],
      [0,2,"ABE"], [2,2,"AB"],
      [0,3,"AB"], [1,3,"AR"],
      [0,4,"ARC"], [2,4,"AR"], [3,4,"AR"], [2,5,"AR"], [3,5,"AB"],
      [0,6,"AR"], [1,6,"AG"],
      [0,7,"AG"], [1,7,"AB"]
    ],
    [
      [5,1,{ hp: 18, atk: 10, timer: 2 }],
      [5,2,{ hp: 18, isWall: true }],
      [4,2,{ hp: 18, atk: 9, timer: 3 }],
      [5,4,{ hp: 24, isWall: true }],
      [5,5,{ hp: 24, isWall: true }],
      [3,4,{ typeId: "EC", hp: 48, atk: 16, timer: 3 }],
      [5,6,{ hp: 18, isWall: true }],
      [3,6,{ typeId: "EE", hp: 28, atk: 12, timer: 3 }]
    ],
    { mode: "battle", movesPerTurn: 3, playerHp: 50, enemyHp: 60, playerFaction: "arcane", playerCommander: "zarek", heroSpellId: "chrono" }
  ),

  // ==========================================================================
  // Act IV (39–46): Active AI Skirmish Arena (Casual -> Diabolical Commanders)
  // ==========================================================================
  buildSkirmishLevel("39. Skirmish: Casual Duel (vs AI)", 1337, {
    aiDifficulty: "casual",
    playerHp: 75,
    enemyHp: 75
  }),
  buildSkirmishLevel("40. Skirmish: Tactician's Clash (vs AI)", 4242, {
    aiDifficulty: "tactician",
    playerHp: 75,
    enemyHp: 80,
    enemySpellId: "smite"
  }),
  buildSkirmishLevel("41. Skirmish: Diabolical Warlord (vs AI)", 7777, {
    aiDifficulty: "diabolical",
    playerHp: 75,
    enemyHp: 85,
    enemyArtifact: "swift_boots",
    enemySpellId: "smite"
  }),
  buildSkirmishLevel("42. Skirmish: Grandmaster's Crucible (vs AI)", 9001, {
    aiDifficulty: "diabolical",
    playerHp: 80,
    enemyHp: 95,
    targetTiles: 20,
    startElites: 2,
    startChamps: 1,
    enemyArtifact: "crown_of_elrath",
    enemySpellId: "shatter"
  }),
  buildSkirmishLevel("43. Skirmish: Red Branch Rising (Cormac)", 31042, {
    aiDifficulty: "tactician",
    playerFaction: "clans",
    enemyFaction: "north",
    targetTiles: 20,
    startElites: 1,
    startChamps: 0,
    playerHp: 80,
    enemyHp: 80,
    heroSpellId: "rally",
    enemySpellId: "smite",
    enemyArtifact: "vampiric_fang"
  }),
  buildSkirmishLevel("44. Skirmish: Warchief's Reckoning (vs Cormac)", 31043, {
    aiDifficulty: "diabolical",
    playerFaction: "south",
    enemyFaction: "clans",
    targetTiles: 20,
    startElites: 2,
    startChamps: 0,
    playerHp: 85,
    enemyHp: 85,
    heroSpellId: "smite",
    enemySpellId: "rally",
    enemyArtifact: "leaf_plate"
  }),
  buildSkirmishLevel("45. Skirmish: Astral Spire (Zarek)", 31049, {
    aiDifficulty: "tactician",
    playerFaction: "arcane",
    enemyFaction: "north",
    targetTiles: 20,
    startElites: 1,
    startChamps: 0,
    playerHp: 80,
    enemyHp: 80,
    heroSpellId: "chrono",
    enemySpellId: "smite",
    enemyArtifact: "vampiric_fang"
  }),
  buildSkirmishLevel("46. Skirmish: The Grand Conclave (vs Zarek)", 31050, {
    aiDifficulty: "diabolical",
    playerFaction: "south",
    enemyFaction: "arcane",
    targetTiles: 20,
    startElites: 2,
    startChamps: 0,
    playerHp: 85,
    enemyHp: 85,
    heroSpellId: "smite",
    enemySpellId: "chrono",
    enemyArtifact: "crown_of_elrath"
  }),

  // ==========================================================================
  // Act V (47–54): Commander Desperation Pack (8 Puzzles — Mandatory Abilities)
  // ==========================================================================
  buildPuzzle(
    "47. Desperation: Solar Execution (Velerie · Solar Smite)",
    1,
    [
      [3,2,"R"], [4,2,"R"],
      [0,3,"R"]
    ],
    [
      [5,2,{ hp: 15, isWall: true }],
      [4,2,{ hp: 24, atk: 30, timer: 1 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 40,
      playerMp: 100,
      playerFaction: "south",
      playerCommander: "velerie",
      heroSpellId: "smite",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [{ r: 0, c: 2, typeId: "R", turnsLeft: 1 }]
    }
  ),
  buildPuzzle(
    "48. Desperation: Sunshield Bastion (Velerie · Fortify Aura)",
    1,
    [
      [0,2,"R",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [0,3,"R",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [0,4,"R",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [1,3,"B"],
      [2,3,"R",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }]
    ],
    [
      [5,2,{ hp: 20, atk: 14, timer: 1, maxTimer: 3 }],
      [5,4,{ hp: 20, atk: 14, timer: 1, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 12,
      playerMp: 0,
      playerFaction: "south",
      playerCommander: "velerie",
      heroSpellId: "smite",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [{ r: 0, c: 6, typeId: "R", turnsLeft: 2 }]
    }
  ),
  buildPuzzle(
    "49. Desperation: Obsidian Shatter (Malakor · Wallbreaker)",
    1,
    [
      [3,4,"NR"], [4,4,"NR"],
      [0,5,"NR"]
    ],
    [
      [5,1,{ hp: 48, isWall: true }],
      [4,1,{ hp: 4, atk: 20, timer: 1 }],
      [5,4,{ hp: 48, isWall: true }],
      [4,4,{ hp: 24, atk: 20, timer: 1 }],
      [5,7,{ hp: 48, isWall: true }],
      [4,7,{ hp: 4, atk: 20, timer: 1 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 40,
      playerMp: 100,
      playerFaction: "north",
      playerCommander: "malakor",
      heroSpellId: "shatter",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [{ r: 0, c: 4, typeId: "NR", turnsLeft: 1 }]
    }
  ),
  buildPuzzle(
    "50. Desperation: Soul Siphon Gambit (Malakor · Soul Siphon)",
    1,
    [
      [0,1,"NR"], [0,2,"NR"], [0,4,"NR"]
    ],
    [
      [5,2,{ hp: 48, isWall: true }],
      [4,2,{ hp: 4, atk: 12, timer: 1, maxTimer: 3 }],
      [5,5,{ hp: 48, isWall: true }],
      [4,5,{ hp: 4, atk: 20, timer: 2, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 40,
      playerMp: 96,
      playerFaction: "north",
      playerCommander: "malakor",
      heroSpellId: "shatter",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true
    }
  ),
  buildPuzzle(
    "51. Desperation: War Horn Bastion (Cormac · War Horn)",
    1,
    [
      // Cols 0,1,2,4,5,6,7 each hold 5 tiles (non-fusing Tier III/II/I walls + alternating Core),
      // leaving Col 3 as the ONLY lane with 2 vertical slots once you dismiss the 4 HP blocker!
      [0,0,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,0,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,0,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,0,"CB"], [4,0,"CG"],
      [0,1,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,1,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,1,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,1,"CG"], [4,1,"CR"],
      [0,2,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,2,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,2,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,2,"CR"], [4,2,"CB"],
      [0,3,"CG"],
      [0,4,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,4,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,4,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,4,"CB"], [4,4,"CG"],
      [0,5,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,5,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,5,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,5,"CG"], [4,5,"CR"],
      [0,6,"CR",{ state: "wall", hp: 48, maxHp: 48, wallTier: 3, wallBaseHp: 12 }],
      [1,6,"CR",{ state: "wall", hp: 24, maxHp: 24, wallTier: 2, wallBaseHp: 12 }],
      [2,6,"CR",{ state: "wall", hp: 12, maxHp: 12, wallTier: 1, wallBaseHp: 12 }],
      [3,6,"CR"], [4,6,"CB"],
      [3,7,"CB"], [4,7,"CG"]
    ],
    [
      [5,3,{ hp: 20, atk: 12, timer: 1, maxTimer: 4 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 16,
      playerMp: 100,
      playerFaction: "clans",
      playerCommander: "cormac",
      heroSpellId: "rally",
      reserves: { elites: 1, champions: 0 },
      reinforceTileCap: 37,
      rngSeed: 5151,
      lockedLoadout: true,
      preCharged: [{ r: 0, c: 7, typeId: "CR", turnsLeft: 2 }]
    }
  ),
  buildPuzzle(
    "52. Desperation: Living Ogham Cairn (Cormac · Cairn Regrowth)",
    1,
    [
      [0,2,"CR"], [0,3,"CR"], [0,5,"CR"]
    ],
    [
      [5,3,{ hp: 20, atk: 3, timer: 1, maxTimer: 4 }],
      [4,3,{ hp: 20, atk: 12, timer: 2, maxTimer: 4 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 16,
      playerMp: 0,
      playerFaction: "clans",
      playerCommander: "cormac",
      heroSpellId: "rally",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [{ r: 0, c: 6, typeId: "CR", turnsLeft: 3 }]
    }
  ),
  buildPuzzle(
    "53. Desperation: Temporal Freeze (Zarek · Time Warp)",
    1,
    [
      [3,2,"AR"], [4,2,"AR"],
      [0,3,"AR"]
    ],
    [
      [5,2,{ hp: 25, atk: 20, timer: 1 }],
      [5,5,{ hp: 25, atk: 20, timer: 1 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 40,
      playerMp: 100,
      playerFaction: "arcane",
      playerCommander: "zarek",
      heroSpellId: "chrono",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [
        { r: 0, c: 2, typeId: "AR", turnsLeft: 2 },
        { r: 0, c: 5, typeId: "ARE", turnsLeft: 2 }
      ]
    }
  ),
  buildPuzzle(
    "54. Desperation: Runic Conduit Overload (Zarek · Arcane Conduit)",
    1,
    [
      [0,1,"AR"], [0,2,"AR"], [0,4,"AR"]
    ],
    [
      [5,2,{ hp: 24, atk: 8, timer: 1, maxTimer: 3 }],
      [5,5,{ hp: 20, atk: 20, timer: 2, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 1,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 22,
      playerMp: 96,
      playerFaction: "arcane",
      playerCommander: "zarek",
      heroSpellId: "chrono",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [
        { r: 0, c: 6, typeId: "ARE", turnsLeft: 3 }
      ]
    }
  ),

  // 55. Simultaneous Crossfire (Zarek · L-Chain + Rune Blast + Red Link)
  buildPuzzle(
    "55. Simultaneous Crossfire (L-Chain + Rune Blast)",
    1,
    [
      [0,1,"AB"], [1,1,"AG"], [2,1,"AB"], [3,1,"AR"],
      [0,2,"ARE"], [2,2,"AR"],
      [0,3,"AB"], [1,3,"AG"], [2,3,"AB"], [3,3,"AR"],
      [0,5,"AR"], [1,5,"AR"],
      [0,6,"AR"], [1,6,"AR"]
    ],
    [
      [5,1,4],
      [5,2,{ hp: 18, isWall: true }],
      [4,2,13],
      [5,3,4],
      [5,5,14]
    ],
    {
      playerFaction: "arcane",
      playerCommander: "zarek"
    }
  ),

  // 56. Wild Hunt Pounce (Cormac · Free Delete + Wall-Leap Triple Green Link)
  buildPuzzle(
    "56. Wild Hunt Pounce (Wall-Leap Triple Link)",
    2,
    [
      [0,1,"CGE"], [2,1,"CR"], [3,1,"CG"], [4,1,"CG"],
      [0,3,"CGC"], [2,3,"CG"], [3,3,"CG"], [2,4,"CG"],
      [0,6,"CG"], [1,6,"CG"],
      [0,7,"CG"], [1,7,"CG"]
    ],
    [
      [5,1,{ hp: 40, isWall: true }],
      [4,1,23],
      [5,3,29],
      [5,4,29],
      [5,6,20]
    ],
    {
      playerFaction: "clans",
      playerCommander: "cormac"
    }
  ),

  // =========================================================================
  // ACT VI — BESPOKE CLASH OF HEROES BOSS ENCOUNTERS (Stages 57–60)
  // =========================================================================
  (() => {
    const boss = buildSkirmishLevel("57. Boss: The Sunwall Bastion (vs Velerie)", 57057, {
      playerFaction: "north",
      enemyFaction: "south",
      aiDifficulty: "tactician",
      playerHp: 85,
      enemyHp: 110,
      heroSpellId: "shatter",
      enemySpellId: "mend",
      enemyArtifact: "golden_roots",
      targetTiles: 18,
      startElites: 2,
      startChamps: 0,
      reserves: { elites: 8, champions: 4 },
      enemyReserves: { elites: 8, champions: 4 }
    });
    boss.bossId = "sunwall_citadel";
    boss.bossPhase = 1;
    // Anchor twin Tier II Sunwalls (24 HP) at the enemy center frontline (clearing full uids cleanly)
    for (const wc of [2, 3, 4, 5]) {
      const existing = boss.enemy[ROWS - 1][wc];
      if (existing?.uid) {
        for (let rr = 0; rr < ROWS; rr++) {
          for (let cc = 0; cc < COLS; cc++) {
            if (boss.enemy[rr][cc]?.uid === existing.uid) boss.enemy[rr][cc] = null;
          }
        }
      }
      boss.enemy[ROWS - 1][wc] = {
        uid: `sunwall_init_${wc}`,
        typeId: "R",
        color: "R",
        tier: "core",
        w: 1, h: 1, dr: 0, dc: 0, isAnchor: true,
        state: "wall",
        hp: 24, maxHp: 24, wallBaseHp: 12, wallTier: 2
      };
    }
    return boss;
  })(),

  (() => {
    const boss = buildSkirmishLevel("58. Boss: The Bone Reliquary (vs Malakor)", 58058, {
      playerFaction: "south",
      enemyFaction: "north",
      aiDifficulty: "tactician",
      playerHp: 85,
      enemyHp: 115,
      heroSpellId: "smite",
      enemySpellId: "smite",
      enemyArtifact: "voodoo_doll",
      targetTiles: 16,
      startElites: 2,
      startChamps: 0,
      reserves: { elites: 8, champions: 4 },
      enemyReserves: { elites: 8, champions: 4 }
    });
    boss.bossId = "bone_reliquary";
    boss.bossPhase = 1;
    // Clear center 2x2 frontline (full uids so multi-tile units are never sheared) & anchor a 42 HP Reliquary Idol (EC)!
    for (let r = 4; r <= 5; r++) {
      for (let c = 3; c <= 4; c++) {
        const existing = boss.enemy[r][c];
        if (existing?.uid) {
          for (let rr = 0; rr < ROWS; rr++) {
            for (let cc = 0; cc < COLS; cc++) {
              if (boss.enemy[rr][cc]?.uid === existing.uid) boss.enemy[rr][cc] = null;
            }
          }
        } else {
          boss.enemy[r][c] = null;
        }
      }
    }
    placeEnemyUnit(boss.enemy, 4, 3, "EC", { hp: 42, atk: 14, timer: 2, maxTimer: 2 });
    return boss;
  })(),

  (() => {
    const boss = buildSkirmishLevel("59. Boss: Blood-Moon Fomorian (vs Cormac)", 59059, {
      playerFaction: "arcane",
      enemyFaction: "clans",
      aiDifficulty: "diabolical",
      playerHp: 85,
      enemyHp: 180,
      heroSpellId: "chrono",
      enemySpellId: "rally",
      enemyArtifact: "spider_cloak",
      targetTiles: 18,
      startElites: 2,
      startChamps: 1,
      reserves: { elites: 8, champions: 4 },
      enemyReserves: { elites: 9, champions: 4 }
    });
    boss.bossId = "blood_moon";
    boss.bossPhase = 1;
    return boss;
  })(),

  (() => {
    const boss = buildSkirmishLevel("60. Boss: The Astral Astrolabe (vs Zarek)", 60060, {
      playerFaction: "clans",
      enemyFaction: "arcane",
      aiDifficulty: "tactician",
      playerHp: 90,
      enemyHp: 90,
      heroSpellId: "rally",
      enemySpellId: "chrono",
      enemyArtifact: "mana_shield",
      targetTiles: 18,
      startElites: 2,
      startChamps: 1,
      reserves: { elites: 9, champions: 4 },
      enemyReserves: { elites: 9, champions: 4 }
    });
    boss.bossId = "astral_astrolabe";
    boss.bossPhase = 1;
    boss.enemyMp = 25;
    return boss;
  })(),

  // 61. Grandmaster: Hellfire Fusion (Malakor · Double Free Delete + Attack Fusion + Red Link + Hellfire Splash)
  buildPuzzle(
    "61. Grandmaster: Hellfire Fusion (Fusion + Splash)",
    2,
    [
      [0,2,"NRE"], [2,2,"NG"], [3,2,"NR"], [4,2,"NR"],
      [0,4,"NR"], [1,4,"NR"], [2,4,"NB"], [3,4,"NR"], [4,4,"NR"],
      [0,6,"NR"], [1,6,"NR"]
    ],
    [
      [5,1,3],
      [5,2,27],
      [5,3,3],
      [5,4,23]
    ],
    {
      playerFaction: "north",
      playerCommander: "malakor"
    }
  ),

  // 62. Grandmaster: Shatter the Mana Shield (Velerie · Pre-Charged 1T Fusion + Voodoo Doll Counterplay)
  buildPuzzle(
    "62. Grandmaster: Shatter the Mana Shield (Fusion + Voodoo)",
    2,
    [
      [3,2,"R"], [4,2,"R"],
      [0,3,"B"],
      [0,6,"R"]
    ],
    [
      [5,5,{ hp: 40, atk: 20, timer: 1 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 2,
      playerHp: 1,
      playerMaxHp: 50,
      enemyHp: 21,
      enemyMaxHp: 50,
      enemyMp: 40,
      playerFaction: "south",
      playerCommander: "velerie",
      enemyFaction: "arcane",
      enemyCommander: "zarek",
      artifact: "voodoo_doll",
      enemyArtifact: "mana_shield",
      reserves: { elites: 0, champions: 0 },
      lockedLoadout: true,
      preCharged: [
        { r: 0, c: 2, typeId: "R", turnsLeft: 1 }
      ]
    }
  ),

  // =========================================================================
  // ACT VII — CONDITIONAL BATTLES & ALTERED MAPS (Stages 63–68)
  // =========================================================================

  // 63. The Prisoner's Escort (Do-Not-Hit Moving Cart — Instant Fail!)
  buildPuzzle(
    "63. Trial: The Prisoner's Escort (Avoid Patrol)",
    3,
    [
      [0,0,"R"], [1,0,"G"], [0,1,"B"], [1,1,"R"],
      [0,2,"BE"], [0,3,"G"], [1,3,"B"], [0,4,"R"],
      [1,4,"G"], [0,5,"RE"], [0,6,"B"], [1,6,"R"],
      [0,7,"G"], [1,7,"B"]
    ],
    [
      [5,1,{ typeId: "OBJ_CART", hp: 1, atk: 0, isHostage: true }],
      [4,2,{ hp: 20, atk: 8, timer: 3, maxTimer: 3 }],
      [3,4,{ typeId: "EE", hp: 28, atk: 10, timer: 4, maxTimer: 4 }],
      [4,6,{ hp: 20, atk: 8, timer: 3, maxTimer: 3 }],
      [5,0,{ hp: 14, isWall: true }],
      [5,7,{ hp: 14, isWall: true }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 65,
      playerMaxHp: 65,
      enemyHp: 60,
      enemyMaxHp: 60,
      playerFaction: "south",
      playerCommander: "velerie",
      heroSpellId: "mend",
      reserves: { elites: 5, champions: 2 },
      rngSeed: 63063,
      scenario: {
        type: "escort_avoid",
        patrolRow: 5,
        patrolCol: 1,
        patrolDir: 1,
        patrolMin: 1,
        patrolMax: 6
      }
    }
  ),

  // 64. Twin Sun-Seals (Shatter BOTH Seals on the Exact Same Turn!)
  buildPuzzle(
    "64. Trial: Twin Sun-Seals (Same-Turn Strike)",
    3,
    [
      [0,0,"AR"], [1,0,"AG"], [0,1,"AB"], [1,1,"AR"],
      [0,2,"ABE"], [0,3,"AG"], [1,3,"AB"], [0,4,"AR"],
      [1,4,"AG"], [0,5,"ARE"], [0,6,"AB"], [1,6,"AR"],
      [0,7,"AG"], [1,7,"AB"]
    ],
    [
      [5,1,{ typeId: "OBJ_SEAL", hp: 14, atk: 0, isSeal: true }],
      [5,6,{ typeId: "OBJ_SEAL", hp: 14, atk: 0, isSeal: true }],
      [4,1,{ hp: 16, atk: 8, timer: 3, maxTimer: 3 }],
      [4,3,{ hp: 18, atk: 9, timer: 3, maxTimer: 3 }],
      [4,6,{ hp: 16, atk: 8, timer: 3, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 60,
      playerMaxHp: 60,
      enemyHp: 80,
      enemyMaxHp: 80,
      playerFaction: "arcane",
      playerCommander: "zarek",
      heroSpellId: "chrono",
      reserves: { elites: 6, champions: 2 },
      rngSeed: 64064,
      scenario: {
        type: "twin_seals",
        seals: [
          { r: 5, c: 1, hp: 14 },
          { r: 5, c: 6, hp: 14 }
        ]
      }
    }
  ),

  // 65. Shattered Bridge (Altered Map — Impassable Obsidian Pillars!)
  buildPuzzle(
    "65. Trial: The Shattered Bridge (Altered Map)",
    3,
    [
      [0,3,"OBJ_PILLAR",{ state: "obstacle", isObstacle: true, hp: 999 }],
      [1,3,"OBJ_PILLAR",{ state: "obstacle", isObstacle: true, hp: 999 }],
      [0,4,"OBJ_PILLAR",{ state: "obstacle", isObstacle: true, hp: 999 }],
      [1,4,"OBJ_PILLAR",{ state: "obstacle", isObstacle: true, hp: 999 }],
      [0,0,"CR"], [1,0,"CB"], [0,1,"CG"], [1,1,"CR"], [0,2,"CB"], [1,2,"CG"],
      [0,5,"CRE"], [0,6,"CR"], [1,6,"CG"], [0,7,"CB"], [1,7,"CR"]
    ],
    [
      [5,3,{ typeId: "OBJ_PILLAR", hp: 999, atk: 0, isObstacle: true }],
      [5,4,{ typeId: "OBJ_PILLAR", hp: 999, atk: 0, isObstacle: true }],
      [5,0,{ hp: 12, isWall: true }],
      [4,0,{ hp: 18, atk: 8, timer: 3, maxTimer: 3 }],
      [4,1,{ typeId: "EE", hp: 28, atk: 10, timer: 4, maxTimer: 4 }],
      [5,6,{ hp: 12, isWall: true }],
      [4,5,{ hp: 20, atk: 9, timer: 3, maxTimer: 3 }],
      [4,7,{ hp: 20, atk: 9, timer: 3, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 65,
      playerMaxHp: 65,
      enemyHp: 55,
      enemyMaxHp: 55,
      playerFaction: "clans",
      playerCommander: "cormac",
      heroSpellId: "rally",
      reserves: { elites: 5, champions: 2 },
      rngSeed: 65065,
      scenario: {
        type: "shattered_bridge"
      }
    }
  ),

  // 66. The Citadel Holdout (Survive 6 Escalating Siege Waves!)
  buildPuzzle(
    "66. Trial: The Citadel Holdout (Survive 6 Turns)",
    3,
    [
      [0,0,"R"], [1,0,"G"], [0,1,"B"], [1,1,"R"],
      [0,2,"BE2"], [0,3,"G"], [1,3,"B"], [0,4,"R"],
      [1,4,"G"], [0,5,"B"], [1,5,"R"], [0,6,"RE2"],
      [0,7,"G"], [1,7,"B"]
    ],
    [
      [5,1,{ hp: 16, atk: 10, timer: 2, maxTimer: 2 }],
      [5,4,{ hp: 18, atk: 11, timer: 2, maxTimer: 2 }],
      [5,6,{ hp: 16, atk: 10, timer: 2, maxTimer: 2 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 55,
      playerMaxHp: 55,
      enemyHp: 999,
      enemyMaxHp: 999,
      playerFaction: "south",
      playerCommander: "velerie",
      heroSpellId: "mend",
      artifact: "leaf_plate",
      reserves: { elites: 6, champions: 2 },
      rngSeed: 66066,
      scenario: {
        type: "siege_holdout",
        surviveTurns: 6,
        waves: [
          [{ typeId: "E", c: 2, hp: 18, atk: 11, timer: 2, maxTimer: 2 }, { typeId: "E", c: 5, hp: 18, atk: 11, timer: 2, maxTimer: 2 }],
          [{ typeId: "EE", c: 3, hp: 30, atk: 14, timer: 2, maxTimer: 2 }, { typeId: "E", c: 0, hp: 18, atk: 10, timer: 2, maxTimer: 2 }],
          [{ typeId: "E", c: 1, hp: 20, atk: 12, timer: 2, maxTimer: 2 }, { typeId: "EE", c: 6, hp: 32, atk: 14, timer: 2, maxTimer: 2 }],
          [{ typeId: "EC", c: 3, hp: 50, atk: 18, timer: 2, maxTimer: 2 }, { typeId: "E", c: 7, hp: 20, atk: 12, timer: 2, maxTimer: 2 }],
          [{ typeId: "EE", c: 1, hp: 34, atk: 15, timer: 1, maxTimer: 2 }, { typeId: "EE", c: 5, hp: 34, atk: 15, timer: 1, maxTimer: 2 }]
        ]
      }
    }
  ),

  // 67. The Color-Locked Sanctum (Matching Conduit Color = 2x DMG, Mismatch = 0 DMG!)
  buildPuzzle(
    "67. Trial: Color-Locked Sanctum (2× Conduits)",
    3,
    [
      [0,0,"NG"], [1,0,"NB"], [0,1,"NR"], [1,1,"NG"],
      [0,2,"NR"], [1,2,"NB"], [0,3,"NBE"], [0,4,"NR"],
      [1,4,"NG"], [0,5,"NB"], [1,5,"NR"], [0,6,"NGE"],
      [0,7,"NB"], [1,7,"NG"]
    ],
    [
      [5,0,{ hp: 22, atk: 8, timer: 3, maxTimer: 3 }],
      [5,1,{ hp: 22, atk: 8, timer: 3, maxTimer: 3 }],
      [4,3,{ typeId: "EE", hp: 38, atk: 10, timer: 4, maxTimer: 4 }],
      [5,6,{ hp: 24, atk: 9, timer: 3, maxTimer: 3 }],
      [5,7,{ hp: 24, atk: 9, timer: 3, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 60,
      playerMaxHp: 60,
      enemyHp: 60,
      enemyMaxHp: 60,
      playerFaction: "north",
      playerCommander: "malakor",
      heroSpellId: "smite",
      reserves: { elites: 5, champions: 2 },
      rngSeed: 67067,
      scenario: {
        type: "color_sanctum",
        laneColors: ["R", "R", "B", "B", "B", "G", "G", "G"]
      }
    }
  ),

  // 68. The Iron Juggernaut (Invulnerable Hull + Shifting Molten Furnace Weak-Spot!)
  buildPuzzle(
    "68. Trial: The Iron Juggernaut (Shifting Core)",
    3,
    [
      [0,0,"CR"], [1,0,"CG"], [0,1,"CB"], [1,1,"CR"],
      [0,2,"CRE"], [0,3,"CG"], [1,3,"CB"], [0,4,"CR"],
      [1,4,"CG"], [0,5,"CBE"], [0,6,"CB"], [1,6,"CR"],
      [0,7,"CG"], [1,7,"CB"]
    ],
    [
      [5,1,{ typeId: "OBJ_ARMOR", hp: 999, atk: 0, isInvulnerable: true }],
      [5,2,{ typeId: "OBJ_CORE",  hp: 999, atk: 0, isWeakSpot: true }],
      [5,3,{ typeId: "OBJ_ARMOR", hp: 999, atk: 0, isInvulnerable: true }],
      [5,4,{ typeId: "OBJ_ARMOR", hp: 999, atk: 0, isInvulnerable: true }],
      [5,5,{ typeId: "OBJ_ARMOR", hp: 999, atk: 0, isInvulnerable: true }],
      [5,6,{ typeId: "OBJ_ARMOR", hp: 999, atk: 0, isInvulnerable: true }],
      [4,0,{ hp: 28, atk: 10, timer: 3, maxTimer: 3 }],
      [4,7,{ hp: 28, atk: 10, timer: 3, maxTimer: 3 }]
    ],
    {
      mode: "battle",
      movesPerTurn: 3,
      playerHp: 75,
      playerMaxHp: 75,
      enemyHp: 75,
      enemyMaxHp: 75,
      playerFaction: "clans",
      playerCommander: "cormac",
      heroSpellId: "rally",
      reserves: { elites: 6, champions: 3 },
      rngSeed: 68068,
      scenario: {
        type: "weak_spot_boss",
        hullRow: 5,
        weakSpotCols: [2, 5, 1, 4, 6, 3],
        weakSpotIdx: 0
      }
    }
  )
];

export function buildPuzzle(title, moves, pList, eList, opts = {}) {
  const player = createEmptyGrid();
  const enemy = createEmptyGrid();
  pList.forEach(([r, c, typeId, extra]) => placePlayerUnit(player, r, c, typeId, extra || {}));
  let nextFid = 100;
  if (Array.isArray(opts.preCharged)) {
    for (const pc of opts.preCharged) {
      const def = UNIT_TYPES[pc.typeId];
      if (!def) continue;
      const fid = nextFid++;
      const bodyRows = def.tier === "core" ? 3 : def.h;
      const bodyCols = def.w || 1;
      for (let dr = 0; dr < bodyRows; dr++) {
        for (let dc = 0; dc < bodyCols; dc++) {
          const rr = pc.r + dr;
          const cc = pc.c + dc;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
          player[rr][cc] = {
            uid: `pre_${fid}_${dr}_${dc}`,
            typeId: def.id,
            color: def.color,
            tier: def.tier,
            w: bodyCols,
            h: def.tier === "core" ? 1 : bodyRows,
            dr: def.tier === "core" ? 0 : dr,
            dc,
            isAnchor: dr === 0 && dc === 0,
            isHead: def.tier === "core" ? dr === 0 : true,
            state: "attack",
            formationId: fid,
            turnsLeft: pc.turnsLeft ?? def.charge ?? 1,
            chargeTotal: pc.chargeTotal ?? def.charge ?? 1,
            fusionCount: pc.fusionCount ?? 1,
            bonusDmg: 0,
            dmgPenalty: 0,
            dmg: def.baseDmg,
            fullDmg: def.baseDmg,
            linkCount: 0
          };
        }
      }
    }
  }
  eList.forEach(([r, c, spec]) => {
    if (typeof spec === "number") {
      placeEnemyUnit(enemy, r, c, "E", { hp: spec });
    } else {
      placeEnemyUnit(enemy, r, c, spec.typeId || "E", spec);
    }
  });
  const built = normalizeState({
    title,
    mode: opts.mode || "puzzle",
    moves,
    movesPerTurn: opts.movesPerTurn || moves,
    playerHp: opts.playerHp ?? 50,
    playerMaxHp: opts.playerMaxHp ?? opts.playerHp ?? 50,
    basePlayerMaxHp: opts.playerMaxHp ?? opts.playerHp ?? 50,
    enemyHp: opts.enemyHp ?? 50,
    enemyMaxHp: opts.enemyMaxHp ?? opts.enemyHp ?? 50,
    baseEnemyMaxHp: opts.enemyMaxHp ?? opts.enemyHp ?? 50,
    playerMp: opts.playerMp ?? 0,
    enemyMp: opts.enemyMp ?? 0,
    rngSeed: opts.rngSeed,
    playerFaction: opts.playerFaction || "south",
    playerCommander: opts.playerCommander,
    enemyFaction: opts.enemyFaction,
    enemyCommander: opts.enemyCommander,
    reserves: opts.reserves,
    reinforceTileCap: opts.reinforceTileCap,
    artifact: opts.artifact || "none",
    enemyArtifact: opts.enemyArtifact || "none",
    heroSpellId: opts.heroSpellId || "smite",
    lockedLoadout: Boolean(opts.lockedLoadout),
    scenario: opts.scenario || null,
    nextFormationId: nextFid,
    player,
    enemy
  });
  if (Array.isArray(opts.preCharged) && opts.preCharged.length) {
    recalcDamage(built);
  }
  return built;
}

export function slugifyLevelTitle(title, fallbackIdx = 0) {
  const cleaned = String(title || "")
    .replace(/^\s*\d+\.\s*/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `level-${fallbackIdx + 1}`;
}

export const STARTER_SLUGS = (() => {
  const seen = new Map();
  return STARTER_PUZZLES.map((p, idx) => {
    const base = p.id || slugifyLevelTitle(p.title, idx);
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  });
})();
export const STARTER_SLUG_SET = new Set(STARTER_SLUGS);
