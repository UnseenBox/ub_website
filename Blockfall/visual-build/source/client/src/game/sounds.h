// Sound effect ids. The sounds themselves are synthesized with WebAudio in web/shell.html (bfSfx);
// keep the numbers in sync with SFX there.
#pragma once

namespace bf {

enum SfxId : int {
  SfxPistol = 0,
  SfxBow,
  SfxThrow,
  SfxSwing,
  SfxHit,         // something got hit (positional)
  SfxHurt,        // I took damage
  SfxExplosion,
  SfxShock,
  SfxSplash,
  SfxDig,
  SfxPlace,
  SfxBreak,
  SfxItem,        // I received an item
  SfxCrate,
  SfxHeal,
  SfxBuff,
  SfxWarp,
  SfxKill,        // I eliminated someone
  SfxDeath,       // I died
  SfxGasRelease,
  SfxGasRise,
  SfxCountdown,   // 3, 2, 1
  SfxFight,       // round starts
  SfxWin,
  SfxLose,
  SfxJump,
  SfxLand,
  SfxStep,
  SfxHitMarker,   // my attack hit someone
  SfxGust,        // 29 wind blast
  SfxBubble,      // 30 bubble blown
  SfxPop,         // 31 bubble popped
  SfxGrab,        // 32 gravity gun grab hum
  SfxLaunch,      // 33 gravity gun launch
  SfxBeep,        // 34 tower charge beep (also planting)
  SfxBoing,       // 35 pogo bounce
  SfxSlime,       // 36 slime splat
  SfxAirbag,      // 37 airbag inflates
  SfxOrb,         // 38 gravity well opens
  SfxCollapse,    // 39 a structure lands / crumbles
  SfxTink,        // 40 hit a reinforced block that did not break
  SfxWarning,     // 41 gas warning siren
  SfxMilestone,   // 42 first goal reached
  SfxCount
};

}  // namespace bf
