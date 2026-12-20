// Gameplay and network constants shared by server and client.
#pragma once

namespace bf {

constexpr int kProtocolVersion = 7;
constexpr int kDefaultPort = 8081;

// Simulation
constexpr int kTickRate = 60;                 // server simulation steps per second
constexpr float kTickDt = 1.0f / kTickRate;
constexpr int kSnapshotRate = 20;             // world snapshots per second
constexpr int kTicksPerSnapshot = kTickRate / kSnapshotRate;
constexpr int kMaxPlayers = 10;               // per room (players + bots)
constexpr int kBotFillTarget = 6;             // rooms with bots on are topped up to this many players
constexpr int kMaxRooms = 200;                // server-wide limit
constexpr float kBotSuddenDeathInterval = 15.0f;  // only bots left alive: the gas rises this often
constexpr float kBotSuddenDeathTopTime = 30.0f;   // ... and once it is at its top, the round ends (draw) after this

// World grid (1x1x1 cells). Cell (i,j,k) covers world [kWorldMin+i, kWorldMin+i+1) etc.
constexpr int kWorldSizeX = 96;
constexpr int kWorldSizeY = 48;
constexpr int kWorldSizeZ = 96;
constexpr int kWorldMinX = -48;
constexpr int kWorldMinZ = -48;
constexpr int kWorldMinY = 0;
constexpr int kGroundY = 4;                   // world y of the walkable ground surface (flat parts)
constexpr float kGroundRadius = 38.0f;        // the connected ground is a rough disc of this radius
constexpr int kPillarCount = 10;              // one pillar per possible player, evenly on a circle
constexpr float kPillarRadius = 30.0f;        // radius of the pillar circle
constexpr int kPillarTop = 30;                // every pillar top surface is at this height (fair, mirrored)
constexpr int kCrateCount = 5;                // loot crates on the ground inside the pillar circle
constexpr float kCrateRadius = 11.0f;
constexpr float kVoidY = -12.0f;              // falling below this (off the ground edge) kills
constexpr int kMaxBuiltBlocks = 20000;

// Player
constexpr float kPlayerHalfWidth = 0.3f;
constexpr float kPlayerHeight = 1.8f;
constexpr float kEyeHeight = 1.6f;
constexpr float kWalkSpeed = 5.0f;
constexpr float kSprintSpeed = 8.0f;
constexpr float kJumpSpeed = 8.2f;
constexpr float kGravity = 24.0f;
constexpr float kGroundAccel = 14.0f;         // velocity blend rate on ground (1/s)
constexpr float kAirAccel = 2.5f;             // velocity blend rate in air (1/s)
constexpr float kMaxFallSpeed = 50.0f;
constexpr int kMaxHealth = 100;
constexpr float kRespawnDelay = 3.0f;         // warm-up only; in a live round death = out until next round
constexpr float kSpawnProtection = 1.0f;      // seconds of invulnerability after spawning

// Fall damage: falls up to kSafeFall blocks are free, every block beyond costs kFallDamagePerBlock.
constexpr float kSafeFall = 3.5f;
constexpr float kFallDamagePerBlock = 6.5f;

// Rounds
constexpr float kCountdownTime = 5.0f;        // frozen on the pillars before the round starts
// Training room steps, sent by the tutorial client ("tut" message); the server prepares items and the course for them.
enum TrainStep : int { kTrainStart = 0, kTrainDig = 3, kTrainDrop = 4, kTrainHeal = 5, kTrainBuild = 6, kTrainPush = 7, kTrainFall = 8 };
constexpr int kTrainDirtX = -1, kTrainDirtZ = 3, kTrainDirtCount = 3;  // dirt blocks on the training deck (offsets from pillar 0)
constexpr int kTrainHealHp = 60;              // health at the start of the heal step
constexpr float kRoundOverTime = 6.0f;        // winner screen
constexpr float kItemInterval = 30.0f;        // every player receives a random item this often
constexpr float kRoundMaxTime = 480.0f;       // a round that lasts longer ends in a draw
constexpr float kVoteTime = 20.0f;            // seconds a restart vote stays open
constexpr float kVoteCooldown = 30.0f;        // seconds a player waits after a restart vote THEY started failed
constexpr float kCorpseTime = 2.5f;           // dead bodies disappear after this

// Toxic gas: released when the first loot crate of a live round is broken, then rises every minute
constexpr float kGasStartY = 3.0f;            // just under the ground surface when released
constexpr float kGasStep = 4.0f;              // blocks per rise
constexpr float kGasInterval = 60.0f;         // seconds between rises
constexpr float kGasRiseTime = 6.0f;          // seconds a rise takes (smooth)
// The gas never reaches the top of the build space: it stops 4 blocks under the build limit, so someone standing
// on the highest buildable block (or just below it) is always clear of it.
constexpr float kGasMaxY = float(kWorldMinY + kWorldSizeY - 4);
constexpr int kGasDamage = 6;                 // damage per tick while your head is in the gas
constexpr float kGasDamageTick = 0.5f;

// Buffs (potions)
constexpr float kBuffTime = 20.0f;
constexpr float kSpeedBuff = 1.35f;
constexpr float kJumpBuff = 1.45f;            // ~2.9 blocks jump height
constexpr float kFeatherFall = 5.0f;          // max fall speed with feather
constexpr float kShieldFactor = 0.5f;         // damage multiplier with shield
constexpr float kStrengthDamage = 1.5f;       // melee damage multiplier
constexpr float kStrengthKnock = 1.3f;        // melee knockback multiplier

// Healing
constexpr int kAppleHeal = 20;
constexpr int kMedkitHeal = 60;
constexpr float kHealCooldown = 0.6f;
constexpr float kPotionCooldown = 0.6f;

// Building and mining
constexpr float kBuildRange = 6.0f;           // max distance eye -> target cell center
constexpr float kBuildCooldown = 0.10f;
constexpr float kDigServerSlack = 0.7f;       // server: next dig allowed after DigTime * this (client holds the full time)
// dropped items (thrown with G, or spilled by an eliminated player); walking over one picks it up
constexpr int kMaxDrops = 48;
constexpr float kDropLife = 45.0f;
constexpr float kDropPickupRange = 1.5f;
constexpr float kDropOwnerDelay = 1.0f;       // the thrower cannot pick it back up before this
constexpr float kDropDelay = 0.35f;
constexpr float kDropThrowSpeed = 9.0f;
constexpr float kDropHitKnock = 7.0f;         // a thrown item that hits a player pushes them

// Melee: fists, sword, knock stick
constexpr float kMeleeConeDeg = 55.0f;        // half-angle of the hit cone
constexpr int kFistDamage = 5;
constexpr float kFistRange = 2.0f;
constexpr float kFistCooldown = 0.40f;
constexpr float kFistKnockH = 5.0f;
constexpr float kFistKnockV = 3.5f;
constexpr int kSwordDamage = 30;
constexpr float kSwordRange = 2.3f;
constexpr float kSwordCooldown = 0.60f;
constexpr float kSwordKnockH = 9.0f;
constexpr float kSwordKnockV = 5.5f;
constexpr int kStickDamage = 4;
constexpr float kStickRange = 2.5f;
constexpr float kStickCooldown = 0.80f;
constexpr float kStickKnockH = 18.0f;
constexpr float kStickKnockV = 7.5f;

// Pistol (no reload: the item count is the rounds left)
constexpr int kPistolDamage = 20;
constexpr float kPistolRange = 50.0f;
constexpr float kPistolCooldown = 0.30f;
constexpr float kPistolKnock = 2.5f;

// Bow (count = arrows)
constexpr float kBowCooldown = 0.55f;
constexpr float kArrowSpeed = 34.0f;
constexpr float kArrowGravity = 14.0f;
constexpr int kArrowDamage = 22;
constexpr float kArrowKnock = 5.0f;

// Throwables
constexpr float kThrowCooldown = 0.5f;
constexpr float kProjectileHalf = 0.12f;
constexpr int kMaxProjectiles = 64;           // global cap on live projectiles
constexpr float kGrenadeFuse = 2.2f;
constexpr float kGrenadeRadius = 4.0f;
constexpr int kGrenadeMaxDamage = 60;
constexpr float kGrenadeKnock = 16.0f;
constexpr float kGrenadeBlockRadius = 2.5f;   // player-built blocks this close to the blast are destroyed
constexpr float kGrenadeThrowSpeed = 15.0f;
constexpr float kGrenadeGravity = 20.0f;
constexpr float kGrenadeBounce = 0.45f;
constexpr float kShockRadius = 5.0f;
constexpr int kShockDamage = 10;
constexpr float kShockKnock = 24.0f;
constexpr float kShockThrowSpeed = 18.0f;
constexpr int kSnowballDamage = 2;
constexpr float kSnowballKnockH = 7.0f;
constexpr float kSnowballKnockV = 3.0f;
constexpr float kSnowballSpeed = 26.0f;
constexpr float kSnowballGravity = 14.0f;
constexpr float kWarpSpeed = 20.0f;

// ---------------- Physics identity update (2026-12) ----------------
// Player reaction states. A hit's knock speed (|knock|) decides the reaction:
//   below kStaggerKnock: plain push (full control),  >= kStaggerKnock: stagger,  >= kRagdollKnock: ragdoll.
constexpr float kStaggerKnock = 9.0f;
constexpr float kStaggerTime = 0.35f;         // inputs ignored, momentum kept
constexpr float kRagdollKnock = 15.5f;
constexpr float kRagdollMinTime = 0.8f;       // ragdoll lasts at least this, then ends once on the ground ...
constexpr float kRagdollMaxTime = 2.2f;       // ... or at this time at the latest
constexpr float kRagdollBounce = 0.45f;       // restitution of a tumbling body
constexpr float kHardLandingStagger = 18.0f;  // landing faster than this (m/s down) staggers you
// Pogo stick: bounce = impact speed * gain (+ kick when jump is held), clamped to [min, max]
constexpr float kPogoMinImpact = 2.0f;        // jump held: slower landings just stand
constexpr float kPogoSettle = 7.5f;           // jump NOT held: landings slower than this stop bouncing
constexpr float kPogoGain = 0.78f;
constexpr float kPogoJumpKick = 3.2f;
constexpr float kPogoMinBounce = 6.5f;
constexpr float kPogoMaxBounce = 20.0f;       // ~8 blocks high
// Slime
constexpr float kSlimeTraction = 0.06f;
constexpr float kSlimeRadius = 2.6f;
constexpr float kSlimeTime = 12.0f;
constexpr float kSlimeSpeed = 20.0f;
constexpr float kSlimeGravity = 16.0f;
// Gust cannon: cone push
constexpr float kGustRange = 11.0f;
constexpr float kGustConeDeg = 28.0f;
constexpr float kGustPush = 17.0f;            // at point blank, falls to 55% at max range
constexpr float kGustLift = 7.0f;
constexpr float kGustRecoil = 9.0f;           // pushes the shooter backwards while airborne (or on a pogo)
constexpr float kGustCooldown = 0.7f;
// Bubble cannon
constexpr float kBubbleRadius = 1.3f;
constexpr float kBubbleRise = 2.6f;           // m/s upward
constexpr float kBubbleLife = 8.0f;
constexpr float kBubbleSpeed = 7.0f;          // launch speed (slows down quickly)
constexpr float kBubbleCooldown = 1.0f;
constexpr int kMaxBubbles = 12;
// Gravity gun
constexpr float kGrabRange = 7.0f;
constexpr float kLaunchSpeed = 30.0f;
constexpr float kLaunchGravity = 12.0f;
constexpr int kLaunchDamage = 14;
constexpr float kLaunchKnock = 16.0f;
constexpr float kGravGunCooldown = 0.35f;
// Tower charge
constexpr float kChargeFuse = 3.0f;
constexpr float kChargeRadius = 3.2f;         // built blocks inside are destroyed (reinforced: inner 45% only)
constexpr int kChargeDamage = 25;
constexpr float kChargeKnock = 20.0f;
constexpr float kChargePlayerRadius = 4.5f;
// Emergency airbag
constexpr float kAirbagFallSpeed = 17.0f;     // triggers when falling faster than this ...
constexpr float kAirbagDropBlocks = 9.0f;     // ... after falling at least this far, or below the gas / void line
constexpr float kAirbagBounce = 13.0f;
constexpr float kAirbagLife = 6.0f;           // the cushion blocks disappear after this
// Gravity orb
constexpr float kOrbRadius = 7.5f;
constexpr float kOrbTime = 4.5f;
constexpr float kOrbPull = 20.0f;             // m/s^2 at the rim, x2 near the center
constexpr float kOrbSpeed = 18.0f;
// Block durability (hits by mining or blasts)
constexpr int kReinforcedHits = 3;
constexpr float kAnchorHoldTime = 6.0f;       // an anchor holds a loose structure this long ...
constexpr int kAnchorHoldMax = 40;            // ... if it has at most this many blocks per anchor
constexpr int kMaxFalling = 8;                // falling structures at once (more: the extra break into dust)
constexpr int kMaxFallingCells = 300;         // a bigger loose structure breaks into dust instead of falling
constexpr int kFallDamage = 30;               // a falling structure that lands on you

// Match phases (live round). All match timing lives here; nothing else hard-codes these.
struct MatchConfig {
  float countdown = 5.0f;        // frozen on the pillars
  float gatherTime = 75.0f;      // descend + gather: then the gas warning
  float gasWarning = 15.0f;      // "GAS IS COMING" before it is released
  float gasInterval = 45.0f;     // seconds between rises
  float gasStep = 4.0f;          // blocks per rise
  float itemInterval = 30.0f;    // random item for every survivor (60 for a slower test)
  float roundMax = 480.0f;       // draw after this
  float overTime = 6.0f;         // result screen, then the next round in the same room
};

} // namespace bf
