import { audio } from './AudioManager';

const ROOT = 'audio/fogline';

/** Supplied shot recordings, one per firearm. */
export const WEAPON_SHOT_FILES = {
  shot_service: `${ROOT}/gun-1.mp3`,
  shot_m4: `${ROOT}/gun-2.mp3`,
  shot_m249: `${ROOT}/gun-3.mp3`,
  shot_m32: `${ROOT}/rocket-launch.mp3`,
} as const;

/** Supplied impact recordings for projectile weapons. */
export const WEAPON_IMPACT_FILES = {
  rocket_impact: `${ROOT}/rocket-explosion.mp3`,
} as const;

/** Supplied recordings for support strikes and bunker defences. */
export const SUPPORT_SFX_FILES = {
  shutters_up: `${ROOT}/metal-shield.mp3`,
  nuke: `${ROOT}/nuc-explosion.mp3`,
  orbital_charge: `${ROOT}/satellite-beam.mp3`,
} as const;

/** The recorded meows (single meows cut from the supplied cat recordings): each play picks one. */
export const MEOW_FILES = [1, 2, 3, 4, 5, 6].map((n) => `${ROOT}/meow-${n}.mp3`);

/** Recordings only later missions use: they load a few seconds after the first fight starts. */
const LATE = new Set([
  'shot_m32', 'rocket_impact', 'shutters_up', 'nuke', 'orbital_charge', 'siren', 'chopper_radio', 'shot_chain',
  'explosion_small', 'big_zombie_spawn', 'repair', 'mod_on',
]);

/**
 * Recorded SFX supplied for Fogline. These replace the synthesized placeholders
 * for the same keys as soon as the first click unlocks the AudioContext.
 * Paths are relative to the page so the static build also works from a subfolder.
 */
export function registerFoglineOverrides(): void {
  for (const [key, url] of Object.entries(WEAPON_SHOT_FILES)) {
    audio.registerOverride(key, url, LATE.has(key));
  }
  for (const [key, url] of Object.entries(WEAPON_IMPACT_FILES)) {
    audio.registerOverride(key, url, LATE.has(key));
  }
  for (const [key, url] of Object.entries(SUPPORT_SFX_FILES)) {
    audio.registerOverride(key, url, LATE.has(key));
  }

  const reload = `${ROOT}/gun-reload.mp3`;
  for (const key of ['reload_service', 'reload_m4', 'reload_m249', 'reload_m32']) {
    audio.registerOverride(key, reload);
  }

  const kill = `${ROOT}/kill-4.mp3`;
  for (const key of ['death_0', 'death_1', 'death_2']) {
    audio.registerOverride(key, kill);
  }

  audio.registerOverride('ui_hover', `${ROOT}/hover.mp3`);
  audio.registerOverride('ui_click', `${ROOT}/click.mp3`);

  // Supplied battle music: two tracks, taken in turn battle by battle (see battleMusic.ts). Then the
  // wave cue and shambler groans. Each shambler groan picks one of the three recordings at random.
  audio.registerOverride('bgm_1', `${ROOT}/bgm-1.mp3`);
  audio.registerOverride('bgm_2', `${ROOT}/bgm-2.mp3`);
  audio.registerOverride('wave_start', `${ROOT}/wave-start.mp3`);
  audio.registerOverride('meow', MEOW_FILES);
  audio.registerOverride('groan_shambler_0', `${ROOT}/zombie-1.mp3`);
  audio.registerOverride('groan_shambler_1', `${ROOT}/zombie-2.mp3`);
  audio.registerOverride('groan_shambler_2', `${ROOT}/zombie-3.mp3`);

  // Weapon-switch click; the nuke warning is a jet flyover in place of the siren; the gunship's radio chatter.
  audio.registerOverride('switch_weapon', `${ROOT}/change-weapon.mp3`);
  audio.registerOverride('siren', `${ROOT}/fighter-jet.mp3`, LATE.has('siren'));
  audio.registerOverride('chopper_radio', `${ROOT}/chopper-radio.mp3`, LATE.has('chopper_radio'));

  // Supplied empty-gun click, gunship gunfire, bunker hit and projectile blast.
  for (const key of ['empty_light', 'empty_heavy']) {
    audio.registerOverride(key, `${ROOT}/empty-gun-shot.mp3`);
  }
  audio.registerOverride('shot_chain', `${ROOT}/chopper-firing.mp3`, LATE.has('shot_chain'));
  for (const key of ['bunker_hit_0', 'bunker_hit_1']) {
    audio.registerOverride(key, `${ROOT}/bunker-hit.mp3`);
  }
  audio.registerOverride('explosion_small', `${ROOT}/projectile-explosion.mp3`, LATE.has('explosion_small'));

  // The fat zombies' spawn, the ground-hit dirt and the claw strike on the wall.
  audio.registerOverride('big_zombie_spawn', `${ROOT}/big-zombie-spawn.mp3`, LATE.has('big_zombie_spawn'));
  audio.registerOverride('hit_dirt', `${ROOT}/dirt.mp3`);
  audio.registerOverride('claw', `${ROOT}/claw-hit.mp3`);

  // The interface and event cues: purchase, refusal, radio, repair, a mod switching on, and a cleared wave.
  audio.registerOverride('buy', `${ROOT}/buy.mp3`);
  audio.registerOverride('deny', `${ROOT}/deny.mp3`);
  audio.registerOverride('radio', `${ROOT}/radio.mp3`);
  audio.registerOverride('repair', `${ROOT}/repair.mp3`, LATE.has('repair'));
  audio.registerOverride('mod_on', `${ROOT}/mod-on.mp3`, LATE.has('mod_on'));
  audio.registerOverride('wave_clear', `${ROOT}/wave-cleared.mp3`);

  // No "Kill sfx 3" was supplied; "killing sfx" serves as the third cue.
  audio.registerOverride('headshot_confirm', [
    `${ROOT}/kill-1.mp3`,
    `${ROOT}/kill-2.mp3`,
    `${ROOT}/killing.mp3`,
  ]);
}
