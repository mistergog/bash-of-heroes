// Pure Starter Campaign, Puzzles, Drills & Skirmish Definitions (zero DOM)
import {
  DEFAULT_RESERVES,
  createEmptyGrid,
  normalizeState,
  placePlayerUnit,
  placeEnemyUnit,
  flipGridRows,
  createSkirmishGrid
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
  })
];

export function buildPuzzle(title, moves, pList, eList, opts = {}) {
  const player = createEmptyGrid();
  const enemy = createEmptyGrid();
  pList.forEach(([r, c, typeId]) => placePlayerUnit(player, r, c, typeId));
  eList.forEach(([r, c, spec]) => {
    if (typeof spec === "number") {
      placeEnemyUnit(enemy, r, c, "E", { hp: spec });
    } else {
      placeEnemyUnit(enemy, r, c, spec.typeId || "E", spec);
    }
  });
  return normalizeState({
    title,
    mode: opts.mode || "puzzle",
    moves,
    movesPerTurn: opts.movesPerTurn || moves,
    playerHp: opts.playerHp ?? 50,
    enemyHp: opts.enemyHp ?? 50,
    playerFaction: opts.playerFaction || "south",
    playerCommander: opts.playerCommander,
    enemyFaction: opts.enemyFaction,
    enemyCommander: opts.enemyCommander,
    reserves: opts.reserves,
    artifact: opts.artifact || "none",
    heroSpellId: opts.heroSpellId || "smite",
    player,
    enemy
  });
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
