# Battle Commander & Faction Expansion Roadmap

Because the current South Vanguard roster conceptually belongs to **Marshal Velerie**, every subsequent Commander will be developed **one at a time** with their own distinct identity, portrait set (canonical Chiaroscuro anchor → style-locked translations to Wood, Tactical, Storybook, Pixel), signature wall art + Battle Mode wall trait, AI tactical profile, and—starting with new factions—dedicated unit art and mechanics.

---

## Rollout Order

### 1. Marshal Velerie — South Vanguard *(In Progress)*
- **Portraits:** Canonical Chiaroscuro unhelmeted bust → style-locked `wood`, `tactical`, `storybook`, `pixel`.
- **Wall Art & Trait:** 3-tier **Sanctified Sunshield Ramparts** (`wall_w`, `wall_w2`, `wall_w3`) + **Fortify Aura** (Tier II+ wall upgrade grants `+2 HP` to orthogonally adjacent friendly walls in Battle/Skirmish Mode).
- **Unit Roster:** Full base South Vanguard roster (15 units).
- **AI Profile (if fielded as opponent):** *Disciplined Phalanx* (prioritizes wall-merging, Shieldbreaker/Paladin counter-punches, and same-turn link timing).

### 2. Commander #2 — North Shadow Dominion *(Next)*
- **Concept:** Regal Necromantic Sovereign (unhelmeted pale lord/lady with obsidian-bone crown, ember-violet gaze, floating soul-lantern—NOT a generic Vampire Lord sprite).
- **Wall Art & Trait:** 3-tier **Dread Ossuary Walls** (`north_wall_w`, `north_wall_w2`, `north_wall_w3` — note North currently shares Tier I with South and has `north_wall_w2`/`w3`!) + **Soul Siphon** (breaking a Dominion wall grants `+4 MP` to the Dominion Commander) or **Cursed Thorns** (`2 DMG` melee reflection).
- **Unit Roster:** Existing 9 North Shadow Dominion units (`NR`, `NB`, `NG`, `NRE`, `NBE`, `NGE`, `NRC`, `NBC`, `NGC`) — plus optional future Elite/Champion variants (`NRE2`, `NBE2`, `NGE2`, etc.) to give North full Loadout Picker parity with South!
- **AI Profile:** *Ruthless Attrition* (heavily favors Mana Siphon Imps, Hex Delay Necromancers, Lifesteal sustain, and exposed-boss hunting).

### 3. Commander #3 — Highland / Wildwood Clans *(Celtic & Viking Myth × Gritty Veteran — New Unit Art & Mechanics)*
- **Concept:** **Warchief Cormac of the Red Branch** *(working name — cross between Joe Abercrombie's Logen Ninefingers and Irish mythology / Cú Chulainn)*. Zero generic elves: a heavily scarred, grim, broad-shouldered Celtic/Norse veteran in his 40s with a broken nose, tangled dark-and-grey braids, faded spiral woad war-paint, a heavy twisted bronze Irish torc, wolf-and-stag fur mantle pinned with a penannular brooch, and a notched barbed ash-spear.
- **Wall Art & Trait:** **Standing-Stone & Briar Barricade** — *Regrowth / Blood-Oath* (living thorn-wrapped cairn stones that regenerate `+2 HP` per turn up to current tier cap).
- **New Unit Art Needed (9–12 units across 5 styles):**
  - *Core (1×1):* Kerne Skirmisher (bleed/wound DoT), Sling/Javelin Hunter (snare/slow), Hearth-Skald / Hound-Handler (fast 1–2T link amplifier).
  - *Elites (1×2):* Red-Branch Berserker (fury ramp — deals more DMG when damaged or low Hero HP), Bone-Carved Druid (mends/grows adjacent cairn walls), War-Hound Pack / Cú Chulainn Charioteer (swift pounce).
  - *Champions (2×2):* Fomorian Giant (colossal cleave/earth-shaker), Stag-Horned Wicker Colossus / Bog-Ent (root-lock), Sea-Serpent / Morrígan's Great Raven (dread/venom volley).
- **New Mechanics:** Turn-start cairn regrowth, berserk/fury scaling, bleed ticks on charging enemies, fierce low-cost link tempo.

### 4. Commander #4 — Arcane / Clockwork Conclave *(New Unit Art & Mechanics)*
- **Concept:** Sharp-eyed Astral Battle-Mage with gilded astrolabe collar and runic monocle.
- **Wall Art & Trait:** **Runic Aegis Barriers** — *Arcane Conduit* (blocking damage converts into `+4 MP` for fast spell cycling; lower base wall HP `10 HP` balanced by rapid Hero Spells).
- **New Unit Art Needed (9–12 units across 5 styles):**
  - *Core (1×1):* Apprentice Arcanist (MP battery), Brass Automaton (armor/damage reduction), Spellblade (hybrid charge).
  - *Elites (1×2):* Chrono-Weaver (accelerates adjacent friendly charge timers), Prism Golem (reflects Indirect), Storm Djinn (chain lightning splash).
  - *Champions (2×2):* Astral Titan (column beam + stun), Phoenix Construct (rebirth idle core on death), Rift Archon (teleports/swaps enemy row).
- **New Mechanics:** MP-battery synergies, charge-timer manipulation on board, high-tempo spell combos.

---

## Asset Pipeline Per New Commander
1. **Approve Canonical Chiaroscuro Anchor** (1 Commander bust + 1 three-tier Wall sheet).
2. **Style-Lock Fan-Out** (translate approved anchor into `wood`, `tactical`, `storybook`, `pixel` via Nano Banana referencing the anchor).
3. **New Faction Units** *(for Commanders #3+)*: Design & approve canonical `Chiaroscuro` unit sheets first (Core 3-pack, Elite 3-pack, Champion 3-pack), then translate across the other 4 styles.
4. **Engine + UI + Story Integration:** Register Commander in `js/units.js`/`js/engine.js`, wire wall trait + AI weights, add a showcase Skirmish / Story battle!
