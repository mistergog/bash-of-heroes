// Shared Art, Portrait, and Visual Token Helpers (extracted from js/main.js)
import { getUnitDef } from "../units.js";

export const STYLE_STORAGE_KEY = "boh_art_style";
export const THEME_STORAGE_KEY = "boheroes_theme";
export const COLOR_SHAPES = { R: "◆", B: "●", G: "▲" };

export const SPELL_ICON_FILES = {
  smite: "spell_solar_smite.webp",
  shatter: "spell_wallbreaker.webp",
  chrono: "spell_time_warp.webp",
  mend: "spell_divine_mend.webp",
  rally: "spell_war_horn.webp"
};

export const HUD_PACK_STYLES = new Set(["wood", "tactical", "storybook", "pixel", "chiaroscuro"]);

export const OBJECTIVE_HUD_ART = {
  OBJ_CART: "assets/art/hud/obj_cart.webp",
  OBJ_SEAL: "assets/art/hud/obj_seal.webp",
  OBJ_PILLAR: "assets/art/hud/obj_pillar.webp",
  OBJ_GATE: "assets/art/hud/obj_gate.webp",
  OBJ_ARMOR: "assets/art/hud/obj_juggernaut_armor.webp",
  OBJ_CORE: "assets/art/hud/obj_juggernaut_core.webp"
};

export const ART_FILES = {
  R: "core_r.webp",
  B: "core_b.webp",
  G: "core_g.webp",
  RE: "elite_re.webp",
  RE2: "elite_r2.webp",
  BE: "elite_be.webp",
  BE2: "elite_b2.webp",
  GE: "elite_ge.webp",
  GE2: "elite_g2.webp",
  RC: "champ_rc.webp",
  RC2: "champ_r2.webp",
  BC: "champ_bc.webp",
  BC2: "champ_b2.webp",
  GC: "champ_gc.webp",
  GC2: "champ_g2.webp",
  NR: "north_core_r.webp",
  NB: "north_core_b.webp",
  NG: "north_core_g.webp",
  NRE: "north_elite_re.webp",
  NRE2: "north_elite_r2.webp",
  NBE: "north_elite_be.webp",
  NBE2: "north_elite_b2.webp",
  NGE: "north_elite_ge.webp",
  NGE2: "north_elite_g2.webp",
  NRC: "north_champ_rc.webp",
  NRC2: "north_champ_r2.webp",
  NBC: "north_champ_bc.webp",
  NBC2: "north_champ_b2.webp",
  NGC: "north_champ_gc.webp",
  NGC2: "north_champ_g2.webp",
  CR: "clans_core_r.webp",
  CB: "clans_core_b.webp",
  CG: "clans_core_g.webp",
  CRE: "clans_elite_re.webp",
  CRE2: "clans_elite_r2.webp",
  CBE: "clans_elite_be.webp",
  CBE2: "clans_elite_b2.webp",
  CGE: "clans_elite_ge.webp",
  CGE2: "clans_elite_g2.webp",
  CRC: "clans_champ_rc.webp",
  CRC2: "clans_champ_r2.webp",
  CBC: "clans_champ_bc.webp",
  CBC2: "clans_champ_b2.webp",
  CGC: "clans_champ_gc.webp",
  CGC2: "clans_champ_g2.webp",
  AR: "arcane_core_r.webp",
  AB: "arcane_core_b.webp",
  AG: "arcane_core_g.webp",
  ARE: "arcane_elite_re.webp",
  ARE2: "arcane_elite_r2.webp",
  ABE: "arcane_elite_be.webp",
  ABE2: "arcane_elite_b2.webp",
  AGE: "arcane_elite_ge.webp",
  AGE2: "arcane_elite_g2.webp",
  ARC: "arcane_champ_rc.webp",
  ARC2: "arcane_champ_r2.webp",
  ABC: "arcane_champ_bc.webp",
  ABC2: "arcane_champ_b2.webp",
  AGC: "arcane_champ_gc.webp",
  AGC2: "arcane_champ_g2.webp",
  E: "enemy_e.webp",
  EE: "enemy_ee.webp",
  EC: "enemy_ec.webp",
  EW: "enemy_w.webp",
  WALL: "wall_w.webp",
  WALL2: "wall_w2.webp",
  WALL3: "wall_w3.webp",
  NWALL: "north_wall_w.webp",
  NWALL2: "north_wall_w2.webp",
  NWALL3: "north_wall_w3.webp",
  CWALL: "clans_wall_w.webp",
  CWALL2: "clans_wall_w2.webp",
  CWALL3: "clans_wall_w3.webp",
  AWALL: "arcane_wall_w.webp",
  AWALL2: "arcane_wall_w2.webp",
  AWALL3: "arcane_wall_w3.webp"
};

export const hasOwn = (obj, key) => typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);

export function wallTierLabel(tier) {
  return tier === 3 ? "III" : tier === 2 ? "II" : "I";
}

export function getArtSrc(style, unit, isEnemy = false, stateRef = null) {
  if (unit?.typeId && hasOwn(OBJECTIVE_HUD_ART, unit.typeId)) {
    return OBJECTIVE_HUD_ART[unit.typeId];
  }
  if (style === "classic") return null;
  let key;
  if (isEnemy && !unit.state && (unit.isWall || unit.typeId === "EW")) key = "EW";
  else if (unit.state === "wall") {
    const tier = unit.wallTier || 1;
    const ownerFac = isEnemy ? (stateRef?.enemyFaction || "north") : (stateRef?.playerFaction || "south");
    const rawFac = getUnitDef(unit.typeId, stateRef?.customUnits)?.faction;
    const uFac = (rawFac && rawFac !== "custom") ? rawFac : ownerFac;
    if (uFac === "arcane") {
      key = tier >= 3 ? "AWALL3" : tier === 2 ? "AWALL2" : "AWALL";
    } else if (uFac === "clans") {
      key = tier >= 3 ? "CWALL3" : tier === 2 ? "CWALL2" : "CWALL";
    } else if (uFac === "north" || (isEnemy && uFac !== "south")) {
      key = tier >= 3 ? "NWALL3" : tier === 2 ? "NWALL2" : "NWALL";
    } else {
      key = tier >= 3 ? "WALL3" : tier === 2 ? "WALL2" : "WALL";
    }
  } else {
    const def = getUnitDef(unit.typeId, stateRef?.customUnits);
    key = def?.artKey || unit.typeId || unit.color;
  }
  const file = hasOwn(ART_FILES, key) ? ART_FILES[key] : null;
  return file ? `assets/art/${style}/${file}` : null;
}

export function getHudAssetPath(fileName, currentStyle = "chiaroscuro") {
  const pack = HUD_PACK_STYLES.has(currentStyle) ? currentStyle : "chiaroscuro";
  return `assets/art/${pack}/hud/${fileName}`;
}

export function getHudArtSrc(style, fileName) {
  return getHudAssetPath(fileName, style);
}

export function getCommanderPortraitFile(commanderId, side) {
  if (commanderId === "zarek") {
    return side === "north" ? "hero_zarek_north.webp" : "hero_zarek_south.webp";
  }
  if (commanderId === "cormac") {
    return side === "north" ? "hero_cormac_north.webp" : "hero_cormac_south.webp";
  }
  if (commanderId === "malakor") {
    return "hero_north.webp";
  }
  return "hero_south.webp";
}

export function setImgWithFallback(imgEl, src, fallbackSrc) {
  if (!imgEl) return;
  imgEl.dataset.fallbackSrc = fallbackSrc || "";
  imgEl.onerror = () => {
    const fb = imgEl.dataset.fallbackSrc;
    if (fb && imgEl.getAttribute("src") !== fb) {
      imgEl.dataset.fallbackSrc = "";
      imgEl.src = fb;
    }
  };
  if (imgEl.getAttribute("src") !== src) imgEl.src = src;
}
