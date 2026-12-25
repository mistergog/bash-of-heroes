// Thin compatibility façade routing all SFX cleanly through js/audio.js (sfxGain -> masterGain)
import {
  playSfx,
  isSfxEnabled,
  setSfxEnabled,
  toggleSfx
} from "./audio.js";

export function isMuted() { return !isSfxEnabled(); }
export function setMuted(next) { return !setSfxEnabled(!next); }
export function toggleMuted() { return !toggleSfx(); }

export function playSelect() { playSfx("select"); }
export function playMove() { playSfx("move"); }
export function playDismiss() { playSfx("dismiss"); }
export function playWall() { playSfx("wall"); }
export function playWallFuse() { playSfx("wall_fuse"); }
export function playAttackLock() { playSfx("formation"); }
export function playLink() { playSfx("link"); }
export function playFusion() { playSfx("fusion"); }
export function playBonus() { playSfx("bonus"); }
export function playReinforce() { playSfx("reinforce"); }
export function playVolley(typeId = "R") { playSfx("volley", { typeId }); }
export function playHit() { playSfx("hit"); }
export function playVictory() { playSfx("victory"); }
export function playDefeat() { playSfx("defeat"); }
export function playSpellCast() { playSfx("spell"); }
export function playMpFull() { playSfx("mp_full"); }
export function playShatter() { playSfx("shatter"); }
