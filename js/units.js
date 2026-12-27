export const WALL_BASE_HP = 12;

function freezeRegistry(obj) {
  const dict = Object.create(null);
  for (const [k, v] of Object.entries(obj)) {
    dict[k] = Object.freeze(v);
  }
  return Object.freeze(dict);
}

export const UNIT_TYPES = freezeRegistry({
  // ==========================================================================
  // South Faction (Vanguard) — Core 1x1 Units
  // ==========================================================================
  R: {
    id: "R", faction: "south", color: "R", tier: "core", w: 1, h: 1,
    name: "Crimson Guard", baseDmg: 12, charge: 3, wallHp: WALL_BASE_HP,
    trait: "heavy", traitLabel: "Heavy",
    traitDesc: "High base damage (12 DMG, 3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>`
  },
  B: {
    id: "B", faction: "south", color: "B", tier: "core", w: 1, h: 1,
    name: "Cobalt Archer", baseDmg: 9, charge: 2, wallHp: WALL_BASE_HP,
    trait: "indirect", traitLabel: "Indirect (½ Cover)",
    traitDesc: "Fast 2T charge; arcs over walls to hit units behind for 50% DMG (half cover); cannot bypass intact walls into Hero HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L19 5"/><path d="M15 5h4v4"/><path d="M5 9c4 0 10 6 10 10"/></svg>`
  },
  G: {
    id: "G", faction: "south", color: "G", tier: "core", w: 1, h: 1,
    name: "Emerald Lancer", baseDmg: 10, charge: 2, wallHp: WALL_BASE_HP,
    trait: "link_mastery", traitLabel: "Link Mastery",
    traitDesc: "Fast 2T charge; +5 DMG per same-turn link instead of +3.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M8 7l4-4 4 4"/><path d="M7 14h10"/></svg>`
  },

  // ==========================================================================
  // South Faction (Vanguard) — Elite 1x2 Units (2 matching Core behind)
  // ==========================================================================
  RE: {
    id: "RE", faction: "south", color: "R", tier: "elite", w: 1, h: 2,
    name: "Crimson Knight", baseDmg: 22, charge: 4,
    trait: "shieldbreaker", traitLabel: "Shieldbreaker",
    traitDesc: "Deals 1.5× damage to enemy walls (4T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-4z"/><path d="M12 7v10M8 11h8"/></svg>`
  },
  RE2: {
    id: "RE2", faction: "south", color: "R", tier: "elite", w: 1, h: 2,
    name: "Crimson Paladin", baseDmg: 24, charge: 3,
    trait: "bulwark", traitLabel: "Bulwark",
    traitDesc: "Armored charge: begins at 75% power instead of 50% (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4v6c0 5.5-3.8 9-8 10.5C7.8 21 4 17.5 4 12V6l8-4z"/><path d="M12 6v12M8.5 10.5h7"/></svg>`
  },
  BE: {
    id: "BE", faction: "south", color: "B", tier: "elite", w: 1, h: 2,
    name: "Cobalt Mage", baseDmg: 18, charge: 3,
    trait: "arcane_snipe", traitLabel: "Arcane Snipe",
    traitDesc: "True Indirect (ignores walls & cover); adds +1⏳ to hit enemy's timer (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M12 12v9M8 18h8M6 4l2 2M18 4l-2 2"/></svg>`
  },
  BE2: {
    id: "BE2", faction: "south", color: "B", tier: "elite", w: 1, h: 2,
    name: "Cobalt Priestess", baseDmg: 16, charge: 3,
    trait: "mending_aura", traitLabel: "Mending Aura",
    traitDesc: "Heals Your Hero +3 HP every turn while charging (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="3"/><path d="M12 9v12M8 14h8M9 3l3-1 3 1"/></svg>`
  },
  GE: {
    id: "GE", faction: "south", color: "G", tier: "elite", w: 1, h: 2,
    name: "Emerald Griffin", baseDmg: 16, charge: 2,
    trait: "swift", traitLabel: "Swift",
    traitDesc: "Fast 2-turn Elite charge (matches fast Core tempo).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c3-5 7-7 9-7s6 2 9 7c-3 2-6 3-9 8-3-5-6-6-9-8z"/><path d="M12 5v7"/></svg>`
  },
  GE2: {
    id: "GE2", faction: "south", color: "G", tier: "elite", w: 1, h: 2,
    name: "Emerald Stag", baseDmg: 20, charge: 3,
    trait: "wall_leap", traitLabel: "Wall Leap",
    traitDesc: "Leaps cleanly over enemy walls at full 100% DMG (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l2 4 3 1 3-1 2-4"/><path d="M9 8l-3 12M15 8l3 12M9 13h6"/></svg>`
  },

  // ==========================================================================
  // South Faction (Vanguard) — Champion 2x2 Units (4 matching Core behind)
  // ==========================================================================
  RC: {
    id: "RC", faction: "south", color: "R", tier: "champion", w: 2, h: 2,
    name: "Crimson Dragon", baseDmg: 56, charge: 5,
    trait: "firebreath", traitLabel: "Firebreath",
    traitDesc: "Deals 4 bonus splash DMG to all enemies in the frontmost occupied row on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l4-10 4 4 4-4 4 10H4z"/><path d="M6 20h12"/></svg>`
  },
  RC2: {
    id: "RC2", faction: "south", color: "R", tier: "champion", w: 2, h: 2,
    name: "Crimson Swordmaster", baseDmg: 60, charge: 5,
    trait: "cleave", traitLabel: "Colossal Cleave",
    traitDesc: "Massive 30/lane cleave dealing 1.5× DMG to enemy walls (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v15"/><path d="M9 5l3-3 3 3"/><path d="M6 14h12"/><path d="M10 17v4h4v-4"/></svg>`
  },
  BC: {
    id: "BC", faction: "south", color: "B", tier: "champion", w: 2, h: 2,
    name: "Cobalt Archangel", baseDmg: 48, charge: 6,
    trait: "divine_grace", traitLabel: "Divine Grace",
    traitDesc: "True Indirect (ignores walls & cover); heals Your Hero +10 HP on launch (6T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 8l7-5 7 5M3 14c4-2 6-1 9 2 3-3 5-4 9-2"/></svg>`
  },
  BC2: {
    id: "BC2", faction: "south", color: "B", tier: "champion", w: 2, h: 2,
    name: "Cobalt Phoenix", baseDmg: 52, charge: 5,
    trait: "supernova", traitLabel: "Supernova",
    traitDesc: "True Indirect (ignores walls & cover); empowers all other friendly charging formations by +5 DMG on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4c2 3 5 4 9 3-2 4-4 6-7 7l3 6-5-3-5 3 3-6c-3-1-5-3-7-7 4 1 7 0 9-3z"/></svg>`
  },
  GC: {
    id: "GC", faction: "south", color: "G", tier: "champion", w: 2, h: 2,
    name: "Emerald Treant", baseDmg: 48, charge: 5,
    trait: "rootwall", traitLabel: "Rootwall",
    traitDesc: "Fortifies all friendly walls by +5 HP on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l6 6h-3l4 5h-4v7H9v-7H5l4-5H6l6-6z"/></svg>`
  },
  GC2: {
    id: "GC2", faction: "south", color: "G", tier: "champion", w: 2, h: 2,
    name: "Emerald Unicorn Lord", baseDmg: 50, charge: 5,
    trait: "sanctuary", traitLabel: "Sanctuary",
    traitDesc: "While charging, friendly walls & units in adjacent columns take 35% less DMG (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3l5-1-3 5"/><path d="M6 19c1-6 4-10 8-12 2 2 3 5 2 8l2 4H6z"/></svg>`
  },

  // ==========================================================================
  // North Faction (Shadow Dominion) — Core 1x1 Units
  // ==========================================================================
  NR: {
    id: "NR", faction: "north", color: "R", tier: "core", w: 1, h: 1,
    name: "Crimson Imp", baseDmg: 10, charge: 2, wallHp: WALL_BASE_HP,
    trait: "mana_siphon", traitLabel: "Mana Siphon",
    traitDesc: "Fast 2T charge; steals 8 Hero MP from the opposing Hero on hit.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l3 3M18 6l-3 3"/><circle cx="12" cy="12" r="5"/><path d="M9 18l3 3 3-3"/></svg>`
  },
  NB: {
    id: "NB", faction: "north", color: "B", tier: "core", w: 1, h: 1,
    name: "Bone Archer", baseDmg: 9, charge: 2, wallHp: WALL_BASE_HP,
    trait: "indirect", traitLabel: "Indirect (½ Cover)",
    traitDesc: "Fast 2T charge; arcs over walls to hit units behind for 50% DMG (half cover).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18L18 6"/><path d="M14 6h4v4"/><path d="M6 8c5 0 10 5 10 10"/></svg>`
  },
  NG: {
    id: "NG", faction: "north", color: "G", tier: "core", w: 1, h: 1,
    name: "Plague Ghoul", baseDmg: 12, charge: 3, wallHp: WALL_BASE_HP,
    trait: "link_mastery", traitLabel: "Link Mastery",
    traitDesc: "Heavy 3T undead core; +5 DMG per same-turn link.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M7 20l5-8 5 8"/><path d="M9 14h6"/></svg>`
  },

  // ==========================================================================
  // North Faction (Shadow Dominion) — Elite 1x2 Units
  // ==========================================================================
  NRE: {
    id: "NRE", faction: "north", color: "R", tier: "elite", w: 1, h: 2,
    name: "Flame Fiend", baseDmg: 24, charge: 4,
    trait: "hellfire", traitLabel: "Hellfire",
    traitDesc: "Deals 3 bonus splash DMG to adjacent enemy lanes on impact (4T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-6 4-8 0 2 1 3 2 3 0-2 0-4 0-6z"/></svg>`
  },
  NRE2: {
    id: "NRE2", faction: "north", color: "R", tier: "elite", w: 1, h: 2,
    name: "Hellhound Pack", baseDmg: 19, charge: 2,
    trait: "shieldbreaker", traitLabel: "Swift Breacher",
    traitDesc: "Blazing 2T Elite rush; deals 1.5× DMG to enemy walls.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16l3-6 4 2 4-6 4 4-1 7-6 3-5-2-3-2z"/><path d="M10 11l1 1M15 9l1 1M9 16l3-1 3 1"/></svg>`
  },
  NBE: {
    id: "NBE", faction: "north", color: "B", tier: "elite", w: 1, h: 2,
    name: "Vampire Lord", baseDmg: 20, charge: 3,
    trait: "lifesteal", traitLabel: "Lifesteal",
    traitDesc: "Heals its Hero for 40% of total DMG dealt (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l5-4 4 4 4-4 5 4-4 10-5-4-5 4-4-10z"/></svg>`
  },
  NBE2: {
    id: "NBE2", faction: "north", color: "B", tier: "elite", w: 1, h: 2,
    name: "Ash Wraith", baseDmg: 18, charge: 3,
    trait: "soul_leech", traitLabel: "Soul Leech",
    traitDesc: "True Indirect (ignores walls & cover); steals 12 Hero MP from the opposing Hero on hit (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-4 0-7 3.5-7 8v9l3.5-2.5L12 20l3.5-2.5L19 20v-9c0-4.5-3-8-7-8z"/><path d="M9.5 10.5h.01M14.5 10.5h.01"/></svg>`
  },
  NGE: {
    id: "NGE", faction: "north", color: "G", tier: "elite", w: 1, h: 2,
    name: "Blight Necromancer", baseDmg: 16, charge: 2,
    trait: "hex_delay", traitLabel: "Hex Delay",
    traitDesc: "Fast 2T disruptor; adds +1⏳ to hit charging formations.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><circle cx="12" cy="7" r="3"/><path d="M7 13l5 3 5-3"/></svg>`
  },
  NGE2: {
    id: "NGE2", faction: "north", color: "G", tier: "elite", w: 1, h: 2,
    name: "Obsidian Gargoyle", baseDmg: 22, charge: 3,
    trait: "bulwark_ward", traitLabel: "Obsidian Bulwark",
    traitDesc: "Starts at 75% charging power + fortifies all friendly walls by +3 HP on launch (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l5-3 4 3 4-3 5 3-3 6-6 5-6-5-3-6z"/><path d="M9 12l3 2 3-2"/></svg>`
  },

  // ==========================================================================
  // North Faction (Shadow Dominion) — Champion 2x2 Units
  // ==========================================================================
  NRC: {
    id: "NRC", faction: "north", color: "R", tier: "champion", w: 2, h: 2,
    name: "Pit Fiend", baseDmg: 60, charge: 5,
    trait: "firebreath", traitLabel: "Inferno Cleave",
    traitDesc: "Massive 30/lane strike + 4 splash DMG to the frontmost occupied enemy row (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5l4 4 4-5 4 5 4-4-2 10-6 5-6-5L4 5z"/></svg>`
  },
  NRC2: {
    id: "NRC2", faction: "north", color: "R", tier: "champion", w: 2, h: 2,
    name: "Abyssal Juggernaut", baseDmg: 62, charge: 5,
    trait: "cleave", traitLabel: "Colossal Cleave",
    traitDesc: "Massive 31/lane cleave dealing 1.5× DMG to enemy walls (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l6 4 6-4-2 7 3 9H5l3-9-2-7z"/><path d="M9 13h6M12 10v8"/></svg>`
  },
  NBC: {
    id: "NBC", faction: "north", color: "B", tier: "champion", w: 2, h: 2,
    name: "Bone Dragon", baseDmg: 52, charge: 5,
    trait: "soul_devour", traitLabel: "Soul Devour",
    traitDesc: "True Indirect (ignores walls & cover); gains +6 bonus DMG for each idle unit shattered (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14l5-8 4 4 4-4 5 8-5 4-4-2-4 2-5-4z"/><path d="M9 12h.01M15 12h.01"/></svg>`
  },
  NBC2: {
    id: "NBC2", faction: "north", color: "B", tier: "champion", w: 2, h: 2,
    name: "Dread Lich", baseDmg: 48, charge: 5,
    trait: "soul_harvest", traitLabel: "Soul Harvest",
    traitDesc: "True Indirect (24/lane); steals 20 Hero MP and delays ALL enemy charging formations by +1⏳ (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M6 3l3 3M18 3l-3 3M8 14l4 7 4-7M5 17h14"/></svg>`
  },
  NGC: {
    id: "NGC", faction: "north", color: "G", tier: "champion", w: 2, h: 2,
    name: "Death Knight", baseDmg: 50, charge: 5,
    trait: "dread_drain", traitLabel: "Dread Drain",
    traitDesc: "While charging, saps 2 DMG/turn from opposing charging formations in its lanes to boost itself (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6l7-4z"/><path d="M9 10l6 6M15 10l-6 6"/></svg>`
  },
  NGC2: {
    id: "NGC2", faction: "north", color: "G", tier: "champion", w: 2, h: 2,
    name: "Bone Behemoth", baseDmg: 54, charge: 5,
    trait: "sanctuary", traitLabel: "Ossuary Shield",
    traitDesc: "While charging, friendly walls & units in adjacent columns take 35% less DMG (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7l4-3h6l4 3-1 9-6 5-6-5-1-9z"/><path d="M8 11h8M9 15h6"/></svg>`
  },

  // ==========================================================================
  // Highland Clans Faction (Warchief Cormac) — Core 1x1 Units
  // ==========================================================================
  CR: {
    id: "CR", faction: "clans", color: "R", tier: "core", w: 1, h: 1,
    name: "Red-Branch Axeman", baseDmg: 11, charge: 2, wallHp: WALL_BASE_HP,
    trait: "blood_fury", traitLabel: "Blood-Fury",
    traitDesc: "Fast 2T charge; deals +5 bonus DMG while Your Hero is at or below 65% HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L17 7"/><path d="M13 4c3 0 6 2 6 5-2 1-4 1-6 0l0-5z"/><path d="M7 13l4 4"/></svg>`
  },
  CB: {
    id: "CB", faction: "clans", color: "B", tier: "core", w: 1, h: 1,
    name: "Crag Slinger", baseDmg: 9, charge: 2, wallHp: WALL_BASE_HP,
    trait: "indirect", traitLabel: "Indirect (½ Cover)",
    traitDesc: "Fast 2T charge; arcs sling-stones over walls for 50% cover DMG; cannot bypass intact walls into Hero HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="7" r="2.5"/><path d="M5 18c3-6 7-9 10-10"/><path d="M7 19c4-3 8-7 9-10"/></svg>`
  },
  CG: {
    id: "CG", faction: "clans", color: "G", tier: "core", w: 1, h: 1,
    name: "Bog Spearman", baseDmg: 10, charge: 2, wallHp: WALL_BASE_HP,
    trait: "link_mastery", traitLabel: "Link Mastery",
    traitDesc: "Fast 2T charge; +5 DMG per same-turn link instead of +3.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L19 5"/><path d="M14 5h5v5"/><path d="M10 11l3 3"/></svg>`
  },

  // ==========================================================================
  // Highland Clans Faction (Warchief Cormac) — Elite 1x2 Units
  // ==========================================================================
  CRE: {
    id: "CRE", faction: "clans", color: "R", tier: "elite", w: 1, h: 2,
    name: "Wolf-Pelt Berserker", baseDmg: 24, charge: 3, wallHp: WALL_BASE_HP,
    trait: "reckless_cleave", traitLabel: "Reckless Cleave",
    traitDesc: "1.5× DMG vs walls; if struck while charging (and survives), gains +6 DMG Fury instead of weakening!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l3-5 4 3 4-3 3 5-2 7-5 4-5-4-2-7z"/><path d="M9 11h1M14 11h1"/><path d="M10 15l2-1 2 1"/></svg>`
  },
  CRE2: {
    id: "CRE2", faction: "clans", color: "R", tier: "elite", w: 1, h: 2,
    name: "Red-Branch Charioteer", baseDmg: 19, charge: 2, wallHp: WALL_BASE_HP,
    trait: "blood_charge", traitLabel: "Blood Charge",
    traitDesc: "Fast 2T Elite; +5 Blood-Fury DMG at ≤65% Hero HP + 3 splash DMG to both adjacent enemy columns.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M4 13h16l-2-6H8l-4 6z"/><path d="M12 7V3l4 2"/></svg>`
  },
  CBE: {
    id: "CBE", faction: "clans", color: "B", tier: "elite", w: 1, h: 2,
    name: "Ogham Druid", baseDmg: 16, charge: 3, wallHp: WALL_BASE_HP,
    trait: "cairn_weaver", traitLabel: "Cairn Weaver",
    traitDesc: "True Indirect (ignores walls & cover) + heals all friendly walls +4 HP and Your Hero +5 HP on launch.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M9 6h6M8 10h4M12 14h4M9 18h6"/></svg>`
  },
  CBE2: {
    id: "CBE2", faction: "clans", color: "B", tier: "elite", w: 1, h: 2,
    name: "Banshee Wailer", baseDmg: 18, charge: 3, wallHp: WALL_BASE_HP,
    trait: "arcane_snipe", traitLabel: "Banshee Wail",
    traitDesc: "True Indirect (ignores walls & cover); adds +1⏳ to hit enemy's timer (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M6 20c1-4 3-7 6-7s5 3 6 7"/><path d="M4 8c1-2 2-3 4-3M20 8c-1-2-2-3-4-3"/></svg>`
  },
  CGE: {
    id: "CGE", faction: "clans", color: "G", tier: "elite", w: 1, h: 2,
    name: "War-Hound Pack", baseDmg: 17, charge: 2, wallHp: WALL_BASE_HP,
    trait: "wall_leap", traitLabel: "Swift Pounce",
    traitDesc: "Blazing 2T charge; leaps cleanly over intact enemy walls to strike units or Hero behind.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15l3-6 4 2 4-5 4 4-2 6-5 2-4-2-4-1z"/><path d="M14 9h1"/></svg>`
  },
  CGE2: {
    id: "CGE2", faction: "clans", color: "G", tier: "elite", w: 1, h: 2,
    name: "Hearth-Skald", baseDmg: 18, charge: 3, wallHp: WALL_BASE_HP,
    trait: "war_chant", traitLabel: "War Chant",
    traitDesc: "Starts at 75% charging power + empowers all other friendly charging formations by +4 DMG on launch (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18c2-3 4-9 6-13l3 2c-1 4 1 8 5 10"/><path d="M9 12h6M8 16h8"/></svg>`
  },

  // ==========================================================================
  // Highland Clans Faction (Warchief Cormac) — Champion 2x2 Units
  // ==========================================================================
  CRC: {
    id: "CRC", faction: "clans", color: "R", tier: "champion", w: 2, h: 2,
    name: "Fomorian Giant", baseDmg: 62, charge: 5, wallHp: WALL_BASE_HP,
    trait: "earthshaker", traitLabel: "Earthshaker",
    traitDesc: "Colossal twin-lane smash (31/lane), 1.5× vs walls, +5 splash DMG across the frontmost occupied enemy row.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><circle cx="12" cy="8" r="1.2" fill="currentColor"/><path d="M5 20l4-6h6l4 6"/><path d="M6 12l-3-4M18 12l3-4"/></svg>`
  },
  CRC2: {
    id: "CRC2", faction: "clans", color: "R", tier: "champion", w: 2, h: 2,
    name: "Fenrir Alpha", baseDmg: 54, charge: 4, wallHp: WALL_BASE_HP,
    trait: "feral_blitz", traitLabel: "Feral Blitz",
    traitDesc: "Fast 4T Champion (27/lane); if struck while charging (and survives), gains +8 Fury DMG instead of weakening!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l3-6 5 4 5-4 3 6-3 8-5 3-5-3-3-8z"/><path d="M8 12l2 1M16 12l-2 1M9 17l3-2 3 2"/></svg>`
  },
  CBC: {
    id: "CBC", faction: "clans", color: "B", tier: "champion", w: 2, h: 2,
    name: "Morrígan's Great Raven", baseDmg: 50, charge: 5, wallHp: WALL_BASE_HP,
    trait: "raven_omen", traitLabel: "Omen of Dread",
    traitDesc: "True Indirect twin-lane strike (25/lane) + delays ALL enemy charging formations by +1⏳.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8c4-3 7 0 10 3 3-3 6-6 10-3-2 4-5 6-10 8-5-2-8-4-10-8z"/><path d="M10 16l2 5 2-5"/></svg>`
  },
  CBC2: {
    id: "CBC2", faction: "clans", color: "B", tier: "champion", w: 2, h: 2,
    name: "Kelpie Storm-Mare", baseDmg: 52, charge: 5, wallHp: WALL_BASE_HP,
    trait: "tidal_surge", traitLabel: "Tidal Surge",
    traitDesc: "True Indirect (26/lane); heals Your Hero +10 HP and fortifies all friendly walls by +4 HP on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17c2-6 5-10 10-12l3 4-3 3c2 2 2 5 0 7H5z"/><path d="M3 20c3-1 6 1 9 0s6 1 9 0"/></svg>`
  },
  CGC: {
    id: "CGC", faction: "clans", color: "G", tier: "champion", w: 2, h: 2,
    name: "Wicker Colossus", baseDmg: 52, charge: 5, wallHp: WALL_BASE_HP,
    trait: "rootwall", traitLabel: "Living Cairn",
    traitDesc: "Twin-lane smash (26/lane) + fortifies all friendly walls by +6 HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3l2 4-3 2M17 3l-2 4 3 2"/><path d="M8 9h8l-1 11H9L8 9z"/><circle cx="12" cy="14" r="1.5"/></svg>`
  },
  CGC2: {
    id: "CGC2", faction: "clans", color: "G", tier: "champion", w: 2, h: 2,
    name: "Highland Wyrm", baseDmg: 54, charge: 5, wallHp: WALL_BASE_HP,
    trait: "venom_coil", traitLabel: "Venom Coil",
    traitDesc: "While charging, saps 2 DMG/turn from opposing formations in its lanes + deals 4 front-row splash DMG on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18c0-4 3-6 7-6s7-2 7-6c0-2-2-3-4-2l-2 2"/><path d="M5 18c2 2 6 2 9 0s5-4 5-7"/><circle cx="15" cy="5.5" r="0.8" fill="currentColor"/></svg>`
  },

  // ==========================================================================
  // Arcane Conclave Faction (Archmage Zarek) — Core 1x1 Units
  // ==========================================================================
  AR: {
    id: "AR", faction: "arcane", color: "R", tier: "core", w: 1, h: 1,
    name: "Spellblade Initiate", baseDmg: 11, charge: 2, wallHp: WALL_BASE_HP,
    trait: "arcane_surge", traitLabel: "Arcane Surge",
    traitDesc: "Fast 2T charge; grants +5 bonus Hero MP on launch in Battle Mode.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L18 6"/><path d="M13 5l6 0 0 6"/><circle cx="9" cy="15" r="2.5"/></svg>`
  },
  AB: {
    id: "AB", faction: "arcane", color: "B", tier: "core", w: 1, h: 1,
    name: "Astral Acolyte", baseDmg: 9, charge: 2, wallHp: WALL_BASE_HP,
    trait: "indirect", traitLabel: "Indirect (½ Cover)",
    traitDesc: "Fast 2T charge; arcs arcane bolts over walls for 50% cover DMG; cannot bypass intact walls into Hero HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="3"/><path d="M12 10v11"/><path d="M8 5l2 2M16 5l-2 2M7 14h10"/></svg>`
  },
  AG: {
    id: "AG", faction: "arcane", color: "G", tier: "core", w: 1, h: 1,
    name: "Brass Automaton", baseDmg: 10, charge: 2, wallHp: WALL_BASE_HP,
    trait: "link_mastery", traitLabel: "Link Mastery",
    traitDesc: "Fast 2T charge; +5 DMG per same-turn link instead of +3.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="5" width="10" height="8" rx="2"/><path d="M9 13v7M15 13v7M5 10h2M17 10h2"/><circle cx="12" cy="9" r="1.2"/></svg>`
  },

  // ==========================================================================
  // Arcane Conclave Faction (Archmage Zarek) — Elite 1x2 Units
  // ==========================================================================
  ARE: {
    id: "ARE", faction: "arcane", color: "R", tier: "elite", w: 1, h: 2,
    name: "Pyromancer Artificer", baseDmg: 22, charge: 3, wallHp: WALL_BASE_HP,
    trait: "rune_blast", traitLabel: "Rune Blast",
    traitDesc: "1.5× DMG vs enemy walls + 4 arcane-fire splash DMG to both adjacent enemy columns (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-3 2-5 3-7 0 2 1 3 2 3z"/><circle cx="12" cy="14" r="2"/><path d="M6 20h12"/></svg>`
  },
  ARE2: {
    id: "ARE2", faction: "arcane", color: "R", tier: "elite", w: 1, h: 2,
    name: "Aether Blade-Dancer", baseDmg: 18, charge: 2, wallHp: WALL_BASE_HP,
    trait: "arcane_blitz", traitLabel: "Arcane Blitz",
    traitDesc: "Blazing 2T Elite; grants +10 bonus Hero MP on launch in Battle Mode.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20L19 5M5 5l15 15"/><circle cx="12" cy="12" r="3"/></svg>`
  },
  ABE: {
    id: "ABE", faction: "arcane", color: "B", tier: "elite", w: 1, h: 2,
    name: "Chrono-Weaver", baseDmg: 17, charge: 3, wallHp: WALL_BASE_HP,
    trait: "chrono_haste", traitLabel: "Chrono-Haste",
    traitDesc: "True Indirect (ignores walls & cover); accelerates all other friendly charging formations by -1⏳ (min 1T) on launch!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10M7 21h10M8 3l4 8 4-8M8 21l4-8 4 8"/></svg>`
  },
  ABE2: {
    id: "ABE2", faction: "arcane", color: "B", tier: "elite", w: 1, h: 2,
    name: "Spell-Mirror Savant", baseDmg: 13, charge: 4, wallHp: WALL_BASE_HP,
    trait: "spell_mirror", traitLabel: "Spell Mirror",
    traitDesc: "Half-Cover Indirect (50% DMG over walls to units; walls shield Hero); steals 8 Hero MP on hit (4T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 20 12 12 22 4 12"/><circle cx="12" cy="12" r="3"/></svg>`
  },
  AGE: {
    id: "AGE", faction: "arcane", color: "G", tier: "elite", w: 1, h: 2,
    name: "Prism Golem", baseDmg: 20, charge: 3, wallHp: WALL_BASE_HP,
    trait: "bulwark_ward", traitLabel: "Bulwark Ward",
    traitDesc: "Starts at 75% charging power instead of 50% + fortifies all friendly walls by +3 HP on launch (3T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 9 17 20 7 20 4 9"/><path d="M12 3v17M4 9h16"/></svg>`
  },
  AGE2: {
    id: "AGE2", faction: "arcane", color: "G", tier: "elite", w: 1, h: 2,
    name: "Clockwork Falcon", baseDmg: 16, charge: 2, wallHp: WALL_BASE_HP,
    trait: "wall_leap", traitLabel: "Swift Swoop",
    traitDesc: "Fast 2T Elite; swoops cleanly over intact enemy walls at full 100% DMG.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10l6-3 4 4 4-4 6 3-5 5-5 6-5-6-5-5z"/><circle cx="12" cy="12" r="1.5"/></svg>`
  },

  // ==========================================================================
  // Arcane Conclave Faction (Archmage Zarek) — Champion 2x2 Units
  // ==========================================================================
  ARC: {
    id: "ARC", faction: "arcane", color: "R", tier: "champion", w: 2, h: 2,
    name: "Clockwork Colossus", baseDmg: 58, charge: 5, wallHp: WALL_BASE_HP,
    trait: "siege_conduit", traitLabel: "Siege Conduit",
    traitDesc: "Twin-lane smash (29/lane), 1.5× vs walls + grants +15 bonus Hero MP on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>`
  },
  ARC2: {
    id: "ARC2", faction: "arcane", color: "R", tier: "champion", w: 2, h: 2,
    name: "Solar Engine", baseDmg: 56, charge: 5, wallHp: WALL_BASE_HP,
    trait: "solar_flare", traitLabel: "Solar Flare",
    traitDesc: "Twin-lane beam (28/lane), deals 5 front-row splash DMG + empowers all other charging allies by +5 DMG on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>`
  },
  ABC: {
    id: "ABC", faction: "arcane", color: "B", tier: "champion", w: 2, h: 2,
    name: "Astral Archon", baseDmg: 52, charge: 5, wallHp: WALL_BASE_HP,
    trait: "starfall", traitLabel: "Starfall",
    traitDesc: "True Indirect (26/lane) + 4 piercing splash across frontmost occupied enemy row + +10 bonus Hero MP (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><path d="M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3 2-7z"/></svg>`
  },
  ABC2: {
    id: "ABC2", faction: "arcane", color: "B", tier: "champion", w: 2, h: 2,
    name: "Chronos Titan", baseDmg: 48, charge: 5, wallHp: WALL_BASE_HP,
    trait: "time_lock", traitLabel: "Time Lock",
    traitDesc: "True Indirect (24/lane); accelerates all other charging allies by -1⏳ (min 1T) AND delays ALL enemy charges by +1⏳ (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/><path d="M4 4l3 3M20 4l-3 3"/></svg>`
  },
  AGC: {
    id: "AGC", faction: "arcane", color: "G", tier: "champion", w: 2, h: 2,
    name: "Tempest Djinn", baseDmg: 48, charge: 4, wallHp: WALL_BASE_HP,
    trait: "storm_conduit", traitLabel: "Storm Conduit",
    traitDesc: "Fast 4T Champion! True Indirect (24/lane) + empowers all other friendly charging formations by +6 DMG on launch.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`
  },
  AGC2: {
    id: "AGC2", faction: "arcane", color: "G", tier: "champion", w: 2, h: 2,
    name: "Runic Sentinel", baseDmg: 52, charge: 5, wallHp: WALL_BASE_HP,
    trait: "sanctuary_ward", traitLabel: "Sanctuary Ward",
    traitDesc: "While charging, adjacent friendly columns take 35% less DMG + fortifies all friendly walls by +6 HP on launch (5T charge).",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/><polygon points="12 7 16 12 12 17 8 12"/></svg>`
  },

  // ==========================================================================
  // Static Puzzle Enemies
  // ==========================================================================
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
  },

  // ==========================================================================
  // Conditional Battle Objectives & Altered Map Obstacles (Act VII)
  // ==========================================================================
  OBJ_CART: {
    id: "OBJ_CART", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Prisoner Cart", defaultHp: 1, defaultAtk: 0, isHostage: true,
    traitLabel: "Do Not Hit!",
    traitDesc: "Friendly hostage wagon patrolling Row 1. Hitting it with ANY attack, splash, or spell causes instant DEFEAT!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="10" rx="1"/><path d="M7 6v10M12 6v10M17 6v10"/><circle cx="7" cy="19" r="2"/><circle cx="17" cy="19" r="2"/></svg>`
  },
  OBJ_SEAL: {
    id: "OBJ_SEAL", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Twin Sun-Seal", defaultHp: 14, defaultAtk: 0, isSeal: true,
    traitLabel: "Synchronized Lock",
    traitDesc: "Must be shattered on the EXACT same turn as its twin! If only one breaks, both regenerate to full HP.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`
  },
  OBJ_PILLAR: {
    id: "OBJ_PILLAR", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Ruined Pillar", defaultHp: 999, defaultAtk: 0, isObstacle: true,
    traitLabel: "Impassable Terrain",
    traitDesc: "Fractured stone monolith. Units cannot enter, drop onto, or form walls/attacks across this tile.",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 20V8l4-4 4 2 4 4v10H6z"/><path d="M10 4v16M14 6v14"/></svg>`
  },
  OBJ_GATE: {
    id: "OBJ_GATE", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Citadel Gate", defaultHp: 30, defaultAtk: 0, isObstacle: false,
    traitLabel: "Hold the Line",
    traitDesc: "Fortified bastion gate. Survive every incoming siege wave!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20V6h4v3h8V6h4v14H4z"/><path d="M9 20v-6a3 3 0 0 1 6 0v6"/></svg>`
  },
  OBJ_ARMOR: {
    id: "OBJ_ARMOR", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Juggernaut Shell", defaultHp: 999, defaultAtk: 0, isInvulnerable: true,
    traitLabel: "Invulnerable Hull",
    traitDesc: "Impenetrable iron plate: deflects all attacks for 0 DMG. Aim for the glowing Furnace Core instead!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 4v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/></svg>`
  },
  OBJ_CORE: {
    id: "OBJ_CORE", faction: "objective", color: "E", tier: "objective", w: 1, h: 1,
    name: "Furnace Core", defaultHp: 999, defaultAtk: 0, isWeakSpot: true,
    traitLabel: "Shifting Weak-Spot",
    traitDesc: "Vulnerable molten core! All damage struck here goes directly to the Juggernaut's Boss HP. Shifts lanes every 2 turns!",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><path d="M12 7c2 2 3 4 3 6a3 3 0 0 1-6 0c0-2 1-4 3-6z"/></svg>`
  }
});

export const FACTIONS = freezeRegistry({
  south: {
    id: "south",
    name: "Vanguard (South)",
    defaultCommander: "velerie",
    core: ["R", "B", "G"],
    elitesByColor: { R: ["RE", "RE2"], B: ["BE", "BE2"], G: ["GE", "GE2"] },
    championsByColor: { R: ["RC", "RC2"], B: ["BC", "BC2"], G: ["GC", "GC2"] },
    defaultLoadout: {
      elites: { R: "RE", B: "BE", G: "GE" },
      champions: { R: "RC", B: "BC", G: "GC" }
    }
  },
  north: {
    id: "north",
    name: "Shadow Dominion (North)",
    defaultCommander: "malakor",
    core: ["NR", "NB", "NG"],
    elitesByColor: { R: ["NRE", "NRE2"], B: ["NBE", "NBE2"], G: ["NGE", "NGE2"] },
    championsByColor: { R: ["NRC", "NRC2"], B: ["NBC", "NBC2"], G: ["NGC", "NGC2"] },
    defaultLoadout: {
      elites: { R: "NRE", B: "NBE", G: "NGE" },
      champions: { R: "NRC", B: "NBC", G: "NGC" }
    }
  },
  clans: {
    id: "clans",
    name: "Highland Clans",
    defaultCommander: "cormac",
    core: ["CR", "CB", "CG"],
    elitesByColor: { R: ["CRE", "CRE2"], B: ["CBE", "CBE2"], G: ["CGE", "CGE2"] },
    championsByColor: { R: ["CRC", "CRC2"], B: ["CBC", "CBC2"], G: ["CGC", "CGC2"] },
    defaultLoadout: {
      elites: { R: "CRE", B: "CBE", G: "CGE" },
      champions: { R: "CRC", B: "CBC", G: "CGC" }
    }
  },
  arcane: {
    id: "arcane",
    name: "Arcane Conclave",
    defaultCommander: "zarek",
    core: ["AR", "AB", "AG"],
    elitesByColor: { R: ["ARE", "ARE2"], B: ["ABE", "ABE2"], G: ["AGE", "AGE2"] },
    championsByColor: { R: ["ARC", "ARC2"], B: ["ABC", "ABC2"], G: ["AGC", "AGC2"] },
    defaultLoadout: {
      elites: { R: "ARE", B: "ABE", G: "AGE" },
      champions: { R: "ARC", B: "ABC", G: "AGC" }
    }
  }
});

export const COMMANDERS = freezeRegistry({
  velerie: {
    id: "velerie",
    name: "Marshal Velerie",
    title: "Marshal of the Sunshield",
    faction: "south",
    defaultSpellId: "smite",
    wallName: "Sunshield Rampart",
    wallTrait: "fortify_aura",
    wallTraitLabel: "Fortify Aura",
    wallTraitDesc: "In Battle Mode, upgrading a wall to Tier II+ grants +2 HP to orthogonally adjacent friendly walls.",
    bio: "Veteran commander of the South Vanguard. Holds the line with layered Sunshield fortifications and disciplined counter-strikes."
  },
  malakor: {
    id: "malakor",
    name: "Arch-Sovereign Malakor",
    title: "Sovereign of the Ash Crown",
    faction: "north",
    defaultSpellId: "smite",
    wallName: "Obsidian Rampart",
    wallTrait: "soul_siphon",
    wallTraitLabel: "Soul Siphon",
    wallTraitDesc: "In Battle Mode, whenever one of Malakor's walls is destroyed, he siphons +4 MP.",
    bio: "Austere necromantic sovereign of the North Shadow Dominion. Bleeds foes dry with hex delays, mana drain, and obsidian ramparts that fuel his spells when broken."
  },
  cormac: {
    id: "cormac",
    name: "Warchief Cormac",
    title: "Warchief of the Red Branch",
    faction: "clans",
    defaultSpellId: "rally",
    wallName: "Ogham Cairn",
    wallTrait: "regrowth",
    wallTraitLabel: "Cairn Regrowth",
    wallTraitDesc: "In Battle Mode, damaged Ogham Cairn walls regenerate +3 HP at the start of each turn.",
    bio: "Scarred Celtic-Norse veteran of the Highland Clans. Breaks foes through regenerating cairn walls, blood-fury berserkers, and mythic highland beasts."
  },
  zarek: {
    id: "zarek",
    name: "Archmage Zarek",
    title: "Archmage of the Astral Spire",
    faction: "arcane",
    defaultSpellId: "chrono",
    wallName: "Runic Aegis",
    wallTrait: "arcane_conduit",
    wallTraitLabel: "Arcane Conduit",
    wallTraitDesc: "In Battle Mode, whenever an enemy attack damages a Runic Aegis wall, Zarek channels +4 MP.",
    bio: "Calculating astral strategist of the Arcane Conclave. Converts incoming wall impacts into rapid Hero Spells while Chrono-Weavers and Djinn accelerate devastating Champions."
  }
});

export function getCommander(commanderId, factionId = "south") {
  const normalizedId = commanderId === "shadow_sovereign" ? "malakor" : commanderId;
  if (typeof normalizedId === "string" && Object.prototype.hasOwnProperty.call(COMMANDERS, normalizedId)) {
    return COMMANDERS[normalizedId];
  }
  const fac = (typeof factionId === "string" && Object.prototype.hasOwnProperty.call(FACTIONS, factionId))
    ? FACTIONS[factionId]
    : FACTIONS.south;
  return COMMANDERS[fac.defaultCommander] || COMMANDERS.velerie;
}

export function normalizeLoadout(raw, factionId = "south") {
  const fac = (typeof factionId === "string" && Object.prototype.hasOwnProperty.call(FACTIONS, factionId))
    ? FACTIONS[factionId]
    : FACTIONS.south;
  const def = fac.defaultLoadout;
  const out = {
    elites: { ...def.elites },
    champions: { ...def.champions }
  };
  if (raw && typeof raw === "object") {
    for (const col of ["R", "B", "G"]) {
      const eVal = raw.elites?.[col];
      if (eVal && fac.elitesByColor[col].includes(eVal)) out.elites[col] = eVal;
      const cVal = raw.champions?.[col];
      if (cVal && fac.championsByColor[col].includes(cVal)) out.champions[col] = cVal;
    }
  }
  return out;
}

export const WALL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 12h18M9 5v7M15 12v7"/></svg>`;

export const WALL_TIER2_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3v2h3V7h3v2h3V7h3v2h3v10H3V7z"/><path d="M3 14h18M9 9v5M15 9v5M6 14v5M12 14v5M18 14v5"/></svg>`;

export const WALL_TIER3_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h4v4h10V4h4v16H3V4z"/><path d="M3 10h18"/><path d="M9 20v-5a3 3 0 0 1 6 0v5"/><path d="M12 12v8"/></svg>`;

export const ARTIFACTS = freezeRegistry({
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
    desc: "Elites (1×2) charge 1 turn faster (min 2T)."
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
  },
  spider_cloak: {
    id: "spider_cloak",
    name: "Spider Cloak",
    desc: "-30% Max Hero HP, but all Attack Formations deal +35% DMG."
  },
  scimitar: {
    id: "scimitar",
    name: "Twin Scimitar",
    desc: "Double Same-Turn Sync Link bonuses (+6 DMG/link; +10 for Link Mastery)."
  },
  mana_shield: {
    id: "mana_shield",
    name: "Mana Shield",
    desc: "Diverts up to 35% of each Hero hit (max 6 DMG/hit) into MP at 4 MP/DMG (no comeback MP on shielded hits)."
  },
  voodoo_doll: {
    id: "voodoo_doll",
    name: "Voodoo Doll",
    desc: "Dismissing an idle unit zaps the opposite enemy column for 4 piercing DMG."
  },
  golden_roots: {
    id: "golden_roots",
    name: "Golden Roots",
    desc: "The first time each friendly Wall segment breaks, it regrows at 4 HP."
  },
  revive_flame: {
    id: "revive_flame",
    name: "Revive Flame",
    desc: "Once per battle, survive a lethal blow at 15 HP & haste all charges by -1⏳."
  }
});

export const HERO_SPELLS = freezeRegistry({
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
    desc: "Adds +1⏳ to all enemy timers and reduces friendly charge timers by -1⏳ (min 1)."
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
});

// ==========================================================================
// Custom Unit Builder Registry & Safe Sanitization (Puzzle Editor / #p= Links)
// ==========================================================================
export const MAX_CUSTOM_UNITS = 8;
export const CUSTOM_UNIT_ID_RE = /^CU[1-8]$/;
const UNSAFE_UNIT_CHARS_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export const CUSTOM_UNIT_TRAITS = freezeRegistry({
  heavy:           { id: "heavy",           label: "Heavy",              desc: "Direct frontline strike." },
  indirect:        { id: "indirect",        label: "Indirect (½ Cover)", desc: "Arcs over walls to hit units behind for 50% cover DMG." },
  link_mastery:    { id: "link_mastery",    label: "Link Mastery",       desc: "+5 DMG per same-turn link instead of +3." },
  shieldbreaker:   { id: "shieldbreaker",   label: "Shieldbreaker",      desc: "Deals 1.5× DMG to enemy walls." },
  bulwark:         { id: "bulwark",         label: "Bulwark",            desc: "Starts charging at 75% power instead of 50%." },
  arcane_snipe:    { id: "arcane_snipe",    label: "Arcane Snipe",       desc: "True Indirect (ignores walls & cover) + adds +1⏳ to hit enemy timer." },
  wall_leap:       { id: "wall_leap",       label: "Wall Leap",          desc: "Leaps cleanly over enemy walls at full 100% DMG." },
  firebreath:      { id: "firebreath",      label: "Firebreath",         desc: "Deals 4 bonus splash DMG across the frontmost occupied enemy row." },
  hellfire:        { id: "hellfire",        label: "Hellfire",           desc: "Deals 3 bonus splash DMG to both adjacent enemy columns." },
  rune_blast:      { id: "rune_blast",      label: "Rune Blast",         desc: "1.5× DMG vs enemy walls + 4 splash DMG to adjacent columns." },
  chrono_haste:    { id: "chrono_haste",    label: "Chrono-Haste",       desc: "True Indirect + accelerates all other charging allies by -1⏳ (min 1T)." },
  storm_conduit:   { id: "storm_conduit",   label: "Storm Conduit",      desc: "True Indirect + empowers all other charging allies by +6 DMG." },
  divine_grace:    { id: "divine_grace",    label: "Divine Grace",       desc: "True Indirect + heals Your Hero +10 HP on launch." },
  rootwall:        { id: "rootwall",        label: "Rootwall",           desc: "Fortifies all friendly walls by +5 HP on launch." },
  lifesteal:       { id: "lifesteal",       label: "Lifesteal",          desc: "Heals Hero for 40% of living DMG dealt." },
  arcane_surge:    { id: "arcane_surge",    label: "Arcane Surge",       desc: "Grants +5 bonus Hero MP on launch in Battle Mode." },
  blood_fury:      { id: "blood_fury",      label: "Blood-Fury",         desc: "Deals +4 bonus DMG when Hero is at or below 60% HP." },
  reckless_cleave: { id: "reckless_cleave", label: "Reckless Cleave",    desc: "1.5× DMG vs walls; gains +6 Fury DMG if chipped while charging." },
  soul_devour:     { id: "soul_devour",     label: "Soul Devour",        desc: "True Indirect + gains +6 DMG per idle unit shattered." },
  soul_leech:      { id: "soul_leech",      label: "Soul Leech",         desc: "True Indirect + steals 12 Hero MP from the opposing Hero on hit." },
  soul_harvest:    { id: "soul_harvest",    label: "Soul Harvest",       desc: "True Indirect + steals 20 Hero MP and delays ALL enemy charges by +1⏳." },
  blood_charge:    { id: "blood_charge",    label: "Blood Charge",       desc: "+4 Blood-Fury DMG at ≤60% Hero HP + 3 splash DMG to adjacent columns." },
  war_chant:       { id: "war_chant",       label: "War Chant",          desc: "75% Bulwark charge + empowers other charging allies by +4 DMG." },
  feral_blitz:     { id: "feral_blitz",     label: "Feral Blitz",        desc: "Gains +8 Fury DMG if chipped while charging instead of weakening." },
  tidal_surge:     { id: "tidal_surge",     label: "Tidal Surge",        desc: "True Indirect + heals Hero +10 HP and fortifies all walls +4 HP." },
  venom_coil:      { id: "venom_coil",      label: "Venom Coil",         desc: "Saps 2 DMG/turn from opposing lanes while charging + 4 front-row splash." },
  arcane_blitz:    { id: "arcane_blitz",    label: "Arcane Blitz",       desc: "Grants +10 bonus Hero MP on launch in Battle Mode." },
  spell_mirror:    { id: "spell_mirror",    label: "Spell Mirror",       desc: "Half-Cover Indirect (50% over walls; walls shield Hero) + steals 8 Hero MP." },
  solar_flare:     { id: "solar_flare",     label: "Solar Flare",        desc: "Deals 5 front-row splash DMG + empowers other charging allies +5 DMG." },
  time_lock:       { id: "time_lock",       label: "Time Lock",          desc: "True Indirect + -1⏳ all charging allies AND +1⏳ all enemy charges." },
  sanctuary_ward:  { id: "sanctuary_ward",  label: "Sanctuary Ward",     desc: "Adjacent friendly cols take 35% less DMG while charging + +6 HP walls." },
  raven_omen:      { id: "raven_omen",      label: "Omen of Dread",      desc: "True Indirect + delays ALL enemy charging formations by +1⏳." }
});

const DEFAULT_ART_BY_TIER_COLOR = {
  core:     { R: "R",  B: "B",  G: "G"  },
  elite:    { R: "RE", B: "BE", G: "GE" },
  champion: { R: "RC", B: "BC", G: "GC" }
};

export function sanitizeCustomUnit(raw, fallbackId = "CU1") {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && CUSTOM_UNIT_ID_RE.test(raw.id)
    ? raw.id
    : (CUSTOM_UNIT_ID_RE.test(fallbackId) ? fallbackId : null);
  if (!id) return null;

  const color = raw.color === "B" ? "B" : raw.color === "G" ? "G" : "R";
  const tier = raw.tier === "champion" ? "champion" : raw.tier === "elite" ? "elite" : "core";
  const w = tier === "champion" ? 2 : 1;
  const h = tier === "core" ? 1 : 2;
  const rawName = typeof raw.name === "string"
    ? raw.name.replace(UNSAFE_UNIT_CHARS_RE, "").trim().slice(0, 28)
    : "";
  const name = rawName || `Custom ${tier[0].toUpperCase() + tier.slice(1)}`;
  const dmgNum = Number(raw.baseDmg);
  const baseDmg = Number.isFinite(dmgNum) ? Math.max(1, Math.min(150, Math.floor(dmgNum))) : (tier === "champion" ? 50 : tier === "elite" ? 20 : 10);
  const chgNum = Number(raw.charge);
  const charge = Number.isFinite(chgNum) ? Math.max(1, Math.min(8, Math.floor(chgNum))) : (tier === "champion" ? 5 : tier === "elite" ? 3 : 2);
  const traitKey = (typeof raw.trait === "string" && Object.prototype.hasOwnProperty.call(CUSTOM_UNIT_TRAITS, raw.trait))
    ? raw.trait
    : "heavy";
  const traitObj = CUSTOM_UNIT_TRAITS[traitKey];
  const fallbackArt = DEFAULT_ART_BY_TIER_COLOR[tier][color];
  const rawArt = raw.artKey;
  const artKey = (
    typeof rawArt === "string" &&
    Object.prototype.hasOwnProperty.call(UNIT_TYPES, rawArt) &&
    rawArt !== "E" && rawArt !== "EE" && rawArt !== "EC"
  ) ? rawArt : fallbackArt;
  const artDef = UNIT_TYPES[artKey] || UNIT_TYPES[fallbackArt];

  return {
    id,
    isCustom: true,
    faction: "custom",
    color,
    tier,
    w,
    h,
    name,
    baseDmg,
    charge,
    wallHp: WALL_BASE_HP,
    trait: traitObj.id,
    traitLabel: traitObj.label,
    traitDesc: traitObj.desc,
    artKey,
    svg: artDef.svg
  };
}

export function sanitizeCustomUnits(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== "object") return out;
  const entries = Array.isArray(rawMap)
    ? rawMap.map((u, idx) => [u?.id || `CU${idx + 1}`, u])
    : Object.entries(rawMap);
  let count = 0;
  for (const [k, v] of entries) {
    if (count >= MAX_CUSTOM_UNITS) break;
    const clean = sanitizeCustomUnit(v, k);
    if (clean && !Object.prototype.hasOwnProperty.call(out, clean.id)) {
      out[clean.id] = clean;
      count++;
    }
  }
  return out;
}

export function getUnitDef(typeId, customUnitsOrState = null) {
  if (typeof typeId !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(UNIT_TYPES, typeId)) {
    return UNIT_TYPES[typeId];
  }
  const map = customUnitsOrState?.customUnits ?? customUnitsOrState;
  if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, typeId)) {
    return map[typeId];
  }
  return null;
}
