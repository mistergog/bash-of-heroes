# Battle Commander & Faction Expansion Roadmap

All four founding Battle Commanders are now playable (and fieldable as Skirmish AI opponents with distinct tactical profiles) across all 5 art styles (`chiaroscuro`, `wood`, `tactical`, `storybook`, `pixel`), selectable via the **War Room Modal**.

---

## Completed Founding Roster (4 Commanders · 42 Faction Units)

### 1. Marshal Velerie — South Vanguard *(Completed)*
- **Portraits:** Unhelmeted sword-and-baldric bust across all 5 art styles (`hero_south.webp`).
- **Wall Art & Trait:** 3-tier **Sunshield Rampart** (`wall_w`, `wall_w2`, `wall_w3`) + **Fortify Aura** (upgrading a wall to Tier II+ grants `+2 HP` to orthogonally adjacent friendly walls in Battle/Skirmish Mode).
- **Unit Roster:** 15 South Vanguard units (`R`, `B`, `G`, 6 Elites with Turn-1 variant swaps, 6 Champions with Turn-1 variant swaps).
- **AI Profile (`COMMANDER_AI_PROFILES.velerie`):** *Disciplined Phalanx* — prioritizes Tier II+ wall-merging/Fortify Aura formations, Shieldbreaker/Paladin counter-punches, and same-turn link timing.
- **Showcase Stage:** Stage 44 (`Sunshield Fortify`).

### 2. Arch-Sovereign Malakor — North Shadow Dominion *(Completed)*
- **Portraits:** Austere blackened-iron crown & crimson-cloak bust across all 5 art styles (`hero_north.webp`).
- **Wall Art & Trait:** 3-tier **Obsidian Rampart** (`north_wall_w`, `north_wall_w2`, `north_wall_w3`) + **Soul Siphon** (whenever a Dominion wall is destroyed in Battle/Skirmish Mode, Malakor siphons `+4 MP`).
- **Unit Roster:** 9 Shadow Dominion units (`NR` Crimson Imp, `NB` Bone Archer, `NG` Plague Ghoul, `NRE` Flame Fiend, `NBE` Vampire Lord, `NGE` Blight Necromancer, `NRC` Pit Fiend, `NBC` Bone Dragon, `NGC` Death Knight).
- **AI Profile (`COMMANDER_AI_PROFILES.malakor`):** *Ruthless Attrition* — heavily favors Mana Siphon Imps, Hex Delay Necromancers, Vampire Lifesteal sustain, and exposed-boss hunting.
- **Showcase Stage:** Stage 45 (`Hellfire & Bone Dragon`).

### 3. Warchief Cormac — Highland Clans *(Completed)*
- **Portraits:** Dual-facing scarred Celtic-Norse veteran busts across all 5 art styles (`hero_cormac_south.webp`, `hero_cormac_north.webp`).
- **Wall Art & Trait:** 3-tier **Ogham Cairn** (`clans_wall_w`, `clans_wall_w2`, `clans_wall_w3`) + **Cairn Regrowth** (damaged Ogham Cairn walls regenerate `+2 HP` at the start of each turn in Battle/Skirmish Mode).
- **Unit Roster:** 9 Highland Clans units (`CR` Red-Branch Axeman, `CB` Crag Slinger, `CG` Bog Spearman, `CRE` Wolf-Pelt Berserker, `CBE` Ogham Druid, `CGE` War-Hound Pack, `CRC` Fomorian Giant, `CBC` Morrígan's Great Raven, `CGC` Wicker Colossus).
- **AI Profile (`COMMANDER_AI_PROFILES.cormac`):** *Blood-Fury Aggro* — favors fast Core/War-Hound pressure, Berserker & Earthshaker wall shatters, and aggressive Hero damage pushes.
- **Showcase Stages:** Stages 42, 43, and 46 (`Earthshaker & Swift Pounce`).

### 4. Archmage Zarek — Arcane Conclave *(Completed)*
- **Portraits:** Dual-facing astral battle-mage busts with unified brass ocular monocle, brow-arm, and retaining chain across all 5 art styles (`hero_zarek_south.webp`, `hero_zarek_north.webp`).
- **Wall Art & Trait:** 3-tier **Runic Aegis** (`arcane_wall_w`, `arcane_wall_w2`, `arcane_wall_w3`) + **Arcane Conduit** (whenever an enemy attack damages a Runic Aegis wall in Battle/Skirmish Mode, Zarek channels `+5 MP`).
- **Unit Roster:** 9 Arcane Conclave units (`AR` Spellblade Initiate, `AB` Astral Acolyte, `AG` Brass Automaton, `ARE` Pyromancer Artificer, `ABE` Chrono-Weaver, `AGE` Prism Golem, `ARC` Clockwork Colossus, `ABC` Astral Archon, `AGC` Tempest Djinn).
- **AI Profile (`COMMANDER_AI_PROFILES.zarek`):** *Arcane Tempo* — places Runic Aegis walls into incoming attack lanes to farm Arcane Conduit MP, chains Chrono-Weaver & Tempest Djinn combos, and cycles Hero Spells rapidly.
- **Showcase Stages:** Stages 47 (`Rune Blast & Starfall`), 48 (`Chrono-Haste & Conduit`), 49 (`Astral Spire`), and 50 (`The Grand Conclave`).

---

## Next Expansion Possibilities
- **Alternate Elite/Champion Variants** for Shadow Dominion, Highland Clans, and Arcane Conclave (matching South Vanguard's 2-variant Turn-1 War Room swaps).
- **Async PvP (Play-by-Link)** using `flipPerspective()` in `js/engine.js` and versioned `#p=` turn links in `js/serializer.js`.
- **Story Mode Campaign Chapters** threading the 4 Commanders' lore arcs (`lore/story-seeds.md`) with pre-battle dialogue banners and bespoke boss encounters.
