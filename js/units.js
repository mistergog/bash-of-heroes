export const WALL_BASE_HP = 12;

export const UNIT_TYPES = {
  // Core 1x1 Units
  R: {
    id: "R", color: "R", tier: "core", w: 1, h: 1,
    name: "Crimson Guard", baseDmg: 12, charge: 1, wallHp: WALL_BASE_HP,
    trait: "heavy", traitLabel: "Heavy",
    traitDesc: "High base damage (12 DMG).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>`
  },
  B: {
    id: "B", color: "B", tier: "core", w: 1, h: 1,
    name: "Cobalt Archer", baseDmg: 9, charge: 1, wallHp: WALL_BASE_HP,
    trait: "indirect", traitLabel: "Indirect (½ Cover)",
    traitDesc: "Arcs over walls to hit units behind for 50% DMG (half cover); cannot bypass intact walls into Hero HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L19 5"/><path d="M15 5h4v4"/><path d="M5 9c4 0 10 6 10 10"/></svg>`
  },
  G: {
    id: "G", color: "G", tier: "core", w: 1, h: 1,
    name: "Emerald Lancer", baseDmg: 10, charge: 1, wallHp: WALL_BASE_HP,
    trait: "link_mastery", traitLabel: "Link Mastery",
    traitDesc: "+5 DMG per same-color link instead of +3.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M8 7l4-4 4 4"/><path d="M7 14h10"/></svg>`
  },

  // Elite 1x2 Units (activated by 2 matching Core units behind them)
  RE: {
    id: "RE", color: "R", tier: "elite", w: 1, h: 2,
    name: "Crimson Knight", baseDmg: 22, charge: 2,
    trait: "shieldbreaker", traitLabel: "Shieldbreaker",
    traitDesc: "Deals 1.5× damage to enemy walls.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-4z"/><path d="M12 7v10M8 11h8"/></svg>`
  },
  BE: {
    id: "BE", color: "B", tier: "elite", w: 1, h: 2,
    name: "Cobalt Mage", baseDmg: 18, charge: 2,
    trait: "arcane_snipe", traitLabel: "Arcane Snipe",
    traitDesc: "True Indirect (ignores walls & cover); adds +1 turn to hit enemy's attack timer.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M12 12v9M8 18h8M6 4l2 2M18 4l-2 2"/></svg>`
  },
  GE: {
    id: "GE", color: "G", tier: "elite", w: 1, h: 2,
    name: "Emerald Griffin", baseDmg: 16, charge: 1,
    trait: "swift", traitLabel: "Swift",
    traitDesc: "Fast 1-turn charge.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c3-5 7-7 9-7s6 2 9 7c-3 2-6 3-9 8-3-5-6-6-9-8z"/><path d="M12 5v7"/></svg>`
  },

  // Champion 2x2 Units (activated by 4 matching Core units behind them)
  RC: {
    id: "RC", color: "R", tier: "champion", w: 2, h: 2,
    name: "Crimson Dragon", baseDmg: 56, charge: 3,
    trait: "firebreath", traitLabel: "Firebreath",
    traitDesc: "Deals 4 bonus splash DMG to all enemies in the frontmost occupied row on launch.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l4-10 4 4 4-4 4 10H4z"/><path d="M6 20h12"/></svg>`
  },
  BC: {
    id: "BC", color: "B", tier: "champion", w: 2, h: 2,
    name: "Cobalt Archangel", baseDmg: 48, charge: 3,
    trait: "divine_grace", traitLabel: "Divine Grace",
    traitDesc: "True Indirect (ignores walls & cover); heals Player Hero HP by 10 on launch.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 8l7-5 7 5M3 14c4-2 6-1 9 2 3-3 5-4 9-2"/></svg>`
  },
  GC: {
    id: "GC", color: "G", tier: "champion", w: 2, h: 2,
    name: "Emerald Treant", baseDmg: 48, charge: 2,
    trait: "rootwall", traitLabel: "Rootwall",
    traitDesc: "Fortifies all friendly walls by +5 HP on launch.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l6 6h-3l4 5h-4v7H9v-7H5l4-5H6l6-6z"/></svg>`
  },

  // Enemies
  E: {
    id: "E", color: "E", tier: "enemy", w: 1, h: 1,
    name: "Enemy Raider", defaultHp: 9, defaultAtk: 6, defaultTimer: 2,
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"/><path d="M9 11h.01M15 11h.01M9 15h6"/></svg>`
  },
  EE: {
    id: "EE", color: "E", tier: "enemy_elite", w: 1, h: 2,
    name: "Enemy Elite", defaultHp: 30, defaultAtk: 10, defaultTimer: 3,
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4l3 4 4-3 4 3 3-4-1 8c0 4.5-2.5 7.5-6 9-3.5-1.5-6-4.5-6-9L5 4z"/><path d="M9.5 11.5h.01M14.5 11.5h.01"/><path d="M9 15.5l3 1.5 3-1.5"/></svg>`
  },
  EC: {
    id: "EC", color: "E", tier: "enemy_champion", w: 2, h: 2,
    name: "Enemy Champion", defaultHp: 60, defaultAtk: 16, defaultTimer: 4,
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l4 4 5-6 5 6 4-4-2 9c-1 3.5-3.5 5.5-7 6.5-3.5-1-6-3-7-6.5L3 6z"/><path d="M8.5 13h2M13.5 13h2"/><path d="M9 17l1.5-1 1.5 1 1.5-1 1.5 1"/></svg>`
  }
};

export const WALL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 12h18M9 5v7M15 12v7"/></svg>`;

export const WALL_TIER2_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3v2h3V7h3v2h3V7h3v2h3v10H3V7z"/><path d="M3 14h18M9 9v5M15 9v5M6 14v5M12 14v5M18 14v5"/></svg>`;

export const WALL_TIER3_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h4v4h10V4h4v16H3V4z"/><path d="M3 10h18"/><path d="M9 20v-5a3 3 0 0 1 6 0v5"/><path d="M12 12v8"/></svg>`;

export const ARTIFACTS = {
  none: {
    id: "none",
    name: "No Artifact",
    desc: "Standard battle rules."
  },
  kings_crown: {
    id: "kings_crown",
    name: "King's Crown",
    desc: "Call Reinforcements costs 0 Moves (once per turn)."
  },
  doubling_cape: {
    id: "doubling_cape",
    name: "Doubling Cape",
    desc: "Fused Attack Formations deal +25% bonus DMG."
  },
  swift_boots: {
    id: "swift_boots",
    name: "Boots of Haste",
    desc: "Elites (1×2) charge 1 turn faster (min 1T)."
  },
  vampiric_fang: {
    id: "vampiric_fang",
    name: "Vampiric Fang",
    desc: "Volleys heal Your Hero for 15% of DMG dealt (min 2 HP)."
  },
  leaf_plate: {
    id: "leaf_plate",
    name: "Leaf Plate",
    desc: "+15 Max Player HP & +4 HP on newly formed Walls."
  },
  crown_of_elrath: {
    id: "crown_of_elrath",
    name: "Crown of Elrath",
    desc: "Gain +50% faster Hero MP in Battle Mode."
  }
};

export const HERO_SPELLS = {
  smite: {
    id: "smite",
    name: "Solar Smite",
    targeted: true,
    desc: "Target an enemy column to deal 15 piercing DMG down the lane."
  },
  shatter: {
    id: "shatter",
    name: "Wallbreaker",
    targeted: false,
    desc: "Destroys ALL enemy walls and deals 4 DMG to enemies behind them."
  },
  chrono: {
    id: "chrono",
    name: "Time Warp",
    targeted: false,
    desc: "Adds +2⏳ to all enemy timers and reduces friendly charge timers by -1⏳ (min 1)."
  },
  mend: {
    id: "mend",
    name: "Divine Mend",
    targeted: false,
    desc: "Heals Your Hero +15 HP and fortifies all friendly walls by +6 HP."
  },
  rally: {
    id: "rally",
    name: "War Horn",
    targeted: false,
    desc: "Calls Reinforcements for 0 Moves and guarantees at least 1 Elite (if reserves allow)."
  }
};
