import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { COMMANDERS, UNIT_TYPES, ARTIFACTS } from "../js/units.js";
import { STARTER_PUZZLES } from "../js/levels.js";
import { CAMPAIGN_ACTS } from "../js/ui/modals.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ART_STYLES = ["wood", "tactical", "storybook", "pixel", "chiaroscuro"];

function listJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJsFiles(full));
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

describe("Static Integrity, CSP & Asset Parity", () => {
  it("passes node --check syntax validation on every JS module", () => {
    const files = listJsFiles(path.join(ROOT, "js"));
    assert.ok(files.length >= 10, "Expected JS modules under js/");
    for (const f of files) {
      execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
    }
  });

  it("has zero broken relative ES imports across js/", () => {
    const files = listJsFiles(path.join(ROOT, "js"));
    const importRe = /\b(?:import|export)\s+(?:[^"']*?\s+from\s+)?["'](\.[^"']+)["']/g;
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      let m;
      while ((m = importRe.exec(src)) !== null) {
        const target = path.resolve(path.dirname(f), m[1]);
        assert.ok(fs.existsSync(target), `Broken import "${m[1]}" in ${path.relative(ROOT, f)}`);
      }
    }
  });

  it("has zero missing imports for exported helper symbols across js/main.js and js/ui/", () => {
    const files = listJsFiles(path.join(ROOT, "js"));
    const allExports = new Map();
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
        if (!allExports.has(m[1])) allExports.set(m[1], []);
        allExports.get(m[1]).push(path.relative(ROOT, f));
      }
    }
    const targets = files.filter((f) => f.endsWith("main.js") || f.includes(`${path.sep}ui${path.sep}`));
    for (const f of targets) {
      const src = fs.readFileSync(f, "utf8");
      const rel = path.relative(ROOT, f);
      const known = new Set();
      for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from/g)) {
        for (const part of m[1].split(",")) {
          const clean = part.trim();
          if (!clean) continue;
          const asMatch = clean.match(/\bas\s+([A-Za-z0-9_$]+)/);
          known.add(asMatch ? asMatch[1] : clean);
        }
      }
      for (const m of src.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
        known.add(m[1]);
      }
      const lines = src.split(/\r?\n/);
      for (const [sym, origins] of allExports) {
        if (known.has(sym) || origins.includes(rel)) continue;
        // Skip generic/local param names like `init` or `$`
        if (sym.length <= 3) continue;
        const callRe = new RegExp(`(?<![.\\w$])\\b${sym}\\b\\s*\\(`, "g");
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("import ")) return;
          if (callRe.test(line)) {
            assert.fail(`Unimported call to ${sym}() in ${rel}:${idx + 1} (exported from ${origins.join(", ")})`);
          }
          callRe.lastIndex = 0;
        });
      }
    }
  });

  it("enforces strict zero-inline-style and zero-inline-handler CSP in index.html", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'), "Missing CSP meta tag");
    assert.ok(html.includes("script-src 'self'"), "CSP must lock script-src to 'self'");
    assert.ok(html.includes("style-src 'self'"), "CSP must lock style-src to 'self'");
    assert.equal(/\sstyle\s*=/i.test(html), false, "Found forbidden inline style= attribute in index.html");
    assert.equal(/\son[a-z]+\s*=/i.test(html), false, "Found forbidden inline on*= event handler in index.html");
    for (const id of [
      "btn-campaign-map", "campaign-modal", "topbar-settings-menu", "onboarding-coach",
      "daily-stats-modal", "btn-preview-spell-vfx", "enemy-lethal-pill", "player-danger-pill",
      "btn-toggle-relics", "tab-relics", "relics-guide-content", "enemy-gear-pills",
      "end-turn-prompt", "btn-etp-yes", "btn-etp-no", "scenario-banner"
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Missing required UI element #${id} in index.html`);
    }
  });

  it("verifies 7-Act Campaign Picker covers all starter stages contiguously with zero gaps", () => {
    assert.equal(CAMPAIGN_ACTS.length, 7);
    let cursor = 0;
    for (const act of CAMPAIGN_ACTS) {
      assert.equal(act.start, cursor, `Gap or overlap before ${act.short}`);
      assert.ok(act.end >= act.start);
      cursor = act.end + 1;
    }
    assert.equal(cursor, STARTER_PUZZLES.length, "CAMPAIGN_ACTS must cover all starter stages");
  });

  it("verifies 100% WebP asset coverage for all 4 Commanders and all 60 units across all 5 art styles", () => {
    const expectedUnitFiles = [
      "core_r.webp", "core_b.webp", "core_g.webp",
      "elite_re.webp", "elite_r2.webp", "elite_be.webp", "elite_b2.webp", "elite_ge.webp", "elite_g2.webp",
      "champ_rc.webp", "champ_r2.webp", "champ_bc.webp", "champ_b2.webp", "champ_gc.webp", "champ_g2.webp",
      "north_core_r.webp", "north_core_b.webp", "north_core_g.webp",
      "north_elite_re.webp", "north_elite_r2.webp", "north_elite_be.webp", "north_elite_b2.webp", "north_elite_ge.webp", "north_elite_g2.webp",
      "north_champ_rc.webp", "north_champ_r2.webp", "north_champ_bc.webp", "north_champ_b2.webp", "north_champ_gc.webp", "north_champ_g2.webp",
      "clans_core_r.webp", "clans_core_b.webp", "clans_core_g.webp",
      "clans_elite_re.webp", "clans_elite_r2.webp", "clans_elite_be.webp", "clans_elite_b2.webp", "clans_elite_ge.webp", "clans_elite_g2.webp",
      "clans_champ_rc.webp", "clans_champ_r2.webp", "clans_champ_bc.webp", "clans_champ_b2.webp", "clans_champ_gc.webp", "clans_champ_g2.webp",
      "arcane_core_r.webp", "arcane_core_b.webp", "arcane_core_g.webp",
      "arcane_elite_re.webp", "arcane_elite_r2.webp", "arcane_elite_be.webp", "arcane_elite_b2.webp", "arcane_elite_ge.webp", "arcane_elite_g2.webp",
      "arcane_champ_rc.webp", "arcane_champ_r2.webp", "arcane_champ_bc.webp", "arcane_champ_b2.webp", "arcane_champ_gc.webp", "arcane_champ_g2.webp",
      "wall_w.webp", "wall_w2.webp", "wall_w3.webp",
      "north_wall_w.webp", "north_wall_w2.webp", "north_wall_w3.webp",
      "clans_wall_w.webp", "clans_wall_w2.webp", "clans_wall_w3.webp",
      "arcane_wall_w.webp", "arcane_wall_w2.webp", "arcane_wall_w3.webp",
      "enemy_e.webp", "enemy_ee.webp", "enemy_ec.webp", "enemy_w.webp"
    ];

    const factionUnitCount = Object.values(UNIT_TYPES).filter((u) => ["south", "north", "clans", "arcane"].includes(u.faction)).length;
    assert.equal(factionUnitCount, 60, "Expected 60 faction units (15 per Commander)");

    for (const art of Object.values(ARTIFACTS)) {
      if (art.id === "none") continue;
      const artPath = path.join(ROOT, "assets/art/hud", `artifact_${art.id}.webp`);
      assert.ok(fs.existsSync(artPath), `Missing artifact medallion: assets/art/hud/artifact_${art.id}.webp`);
    }
    for (const objFile of ["obj_cart.webp", "obj_seal.webp", "obj_pillar.webp", "obj_gate.webp", "obj_juggernaut_armor.webp", "obj_juggernaut_core.webp"]) {
      const objPath = path.join(ROOT, "assets/art/hud", objFile);
      assert.ok(fs.existsSync(objPath), `Missing Act VII objective sprite: assets/art/hud/${objFile}`);
    }
    assert.ok(fs.existsSync(path.join(ROOT, "assets/art/chiaroscuro/board_backdrop_plain.webp")), "Expected backup plain Chiaroscuro backdrop");

    for (const style of ART_STYLES) {
      const dir = path.join(ROOT, "assets/art", style);
      for (const file of expectedUnitFiles) {
        const full = path.join(dir, file);
        assert.ok(fs.existsSync(full), `Missing unit/wall WebP: assets/art/${style}/${file}`);
      }
      const commanderPortraits = [
        "hero_south.webp", "hero_north.webp",
        "hero_cormac_south.webp", "hero_cormac_north.webp",
        "hero_zarek_south.webp", "hero_zarek_north.webp"
      ];
      assert.equal(Object.keys(COMMANDERS).length, 4, "Expected 4 Commanders");
      for (const portrait of commanderPortraits) {
        const full = path.join(dir, "hud", portrait);
        assert.ok(fs.existsSync(full), `Missing Commander portrait: assets/art/${style}/hud/${portrait}`);
      }
    }
  });
});
