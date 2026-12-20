// Authoritative game simulation: rounds, players, inventory and items, combat, projectiles, building.
#pragma once
#include <cstdint>
#include <deque>
#include <functional>
#include <map>
#include <random>
#include <string>
#include <vector>
#include "../../../shared/items.h"
#include "../../../shared/look.h"
#include "../../../shared/physics.h"
#include "../../../shared/protocol.h"
#include "../../../shared/world.h"

namespace bf {

// Server-side brain of a bot (see bots.cpp).
struct BotBrain {
  float think = 0;            // seconds to the next decision
  float skill = 0.8f;         // 0.5 (sloppy) .. 1.0 (sharp): aim error and reaction time
  int target = -1;            // player id being fought
  float reaction = 0;         // seconds before the bot may fire at a new target
  float fireWait = 0;         // extra pause between shots (bots do not fire at the maximum rate)
  float aimErrYaw = 0, aimErrPitch = 0, aimErrTimer = 0;
  float yaw = 0, pitch = 0;   // where the bot wants to look
  int8_t moveF = 0, moveR = 0;
  bool jump = false, sprint = false;
  uint32_t seq = 0;
  // staircase descent / tower climb / digging
  int stairStage = 0;         // 0 helper block, 1 step block, 2 remove helper, 3 walk down
  int stairAx = 0, stairAz = 0;
  CellPos stairCell;          // block the bot stood on when the current step began
  float actionCd = 0;         // small pause between build actions so it looks natural
  int towerTop = -1000;       // y of the block the bot jumped from while towering
  // movement helpers
  V3 lastPos;
  float stuck = 0, wander = 0, wanderYaw = 0;
  bool lastMoveF = false;     // the last decision walked (stuck detection)
  // never standing still: a safe spot (wider pillar top / cover wall), looking around, hopping
  bool builder = false;       // likes to build cover on the ground
  CellPos fortCell{-999, -999, -999};
  int fortRound = -1, fortPlaced = 0;
  float hop = 0, lookSweep = 0;
  bool dummy = false;         // training target dummy: never thinks, never moves by itself
};

struct ServerPlayer {
  int id = 0;
  std::string name;
  Look look;
  bool bot = false;
  BotBrain brain;
  int slot = -1;              // color slot 0..9 (stays for the whole connection)
  int pillar = -1;            // pillar of the current round
  bool joined = false;        // received a valid hello

  MoveState move;
  float yaw = 0, pitch = 0;
  std::deque<PlayerInput> inputs;
  uint32_t lastSeq = 0;
  int starve = 0;
  float fallStartY = 0;       // highest feet height since last standing on ground (fall damage)

  int hp = kMaxHealth;
  bool alive = false;
  bool inRound = false;       // takes part in the current round (false = spectator until next round)
  float respawnTimer = 0;     // warm-up respawn
  float deadTime = 0;         // seconds since death (corpse removal)
  float spawnProtect = 0;
  int kills = 0, deaths = 0, wins = 0;
  int lastAttacker = -1;
  float lastAttackerAge = 1e9f;

  InvSlot inv[kInvSlots];
  int held = 0;               // selected inventory slot
  float buffs[BuffCount] = {0, 0, 0, 0, 0};
  float useCd = 0, buildCd = 0;
  float digCd = 0;            // breaking blocks: next break allowed when this reaches 0 (placing is not slowed)
  float gasTick = 0;          // time spent in toxic gas since the last gas damage

  // physics identity update
  int ctl = 0;                // 0 normal, 1 stagger, 2 ragdoll, 3 riding a bubble (proto::Ctl*)
  float ctlTime = 0;          // seconds in the current ctl state
  int rideBubble = -1;        // bubble id while ctl == 3
  int grabbed = 0;            // gravity gun: cell value of the block being held (0 = none)
  bool airbagUsed = false;    // the emergency airbag saves you once per round
  int trainStep = 0;          // training room: the tutorial step this player is on (TrainStep)
  bool survivedGas = false;   // milestone sent this round
  int lastDrop = -1;          // last random item (no immediate repeats)
  // match stats for coin rewards and daily challenges (reset when a round goes live; see shared/cosmetics.h)
  int stat[StatCount] = {};
  unsigned long long itemMask = 0;   // items used this round (StatItems = bit count)
  float aliveT = 0;
  float lastPushT = -10;
  bool fromStart = false;            // was in the round when it went live (only they earn rewards)
  V3 lastGround;                     // where a void death leaves the tombstone

  int msgCount = 0;           // messages in the current 1 s window (flood protection)
  float msgWindow = 0;

  int HeldItem() const { return inv[held].count > 0 ? inv[held].item : ItemNone; }
  unsigned BuffBits() const {
    unsigned b = 0;
    for (int i = 0; i < BuffCount; ++i)
      if (buffs[i] > 0) b |= 1u << i;
    return b;
  }
};

struct Projectile {
  int id = 0;
  int kind = ItemGrenade;     // ItemType thrown (ItemGravityGun = a launched block, ItemTowerCharge = planted charge)
  int owner = -1;
  V3 pos, vel;
  float age = 0;
  int block = 0;              // launched block / debris: its cell value
  bool stuck = false;         // tower charge: planted on a block
  CellPos stuckCell;
  float gravity = 0;          // per-kind gravity (set at launch)
};

struct Bubble { int id = 0, owner = -1, rider = -1; V3 pos, vel; float age = 0, rideTime = 0; };
struct SlimePatch { int id = 0; V3 pos; float left = 0; };
struct GravField { int id = 0, owner = -1; V3 pos; float left = 0; };
struct FallingChunk {
  int id = 0;
  std::vector<CellChange> cells;  // original cells (already removed from the world while falling)
  float off = 0, vy = 0;          // vertical offset (<= 0) and speed
  float hold = 0;                 // > 0: held up by an anchor (cells are still in the world)
  int anchors = 0;
  std::vector<int> hit;           // players already hit by this chunk
};
struct AirbagCushion { std::vector<CellPos> cells; float left = 0; };
struct DroppedItem {
  int id = 0, item = 0, count = 0, owner = -1;   // owner = thrower (-1 = spilled by an eliminated player)
  V3 pos, vel;
  float age = 0;
  bool rest = false, hitDone = false;
};

class GameServer {
 public:
  struct Net {
    std::function<void(int, const std::string&)> send;
    std::function<void(const std::string&)> broadcast;
    std::function<void(int)> close;
  };
  explicit GameServer(Net net);

  int OnConnect();
  void OnMessage(int id, const std::string& text);
  void OnDisconnect(int id);
  void Tick();                       // one fixed step of kTickDt

  int PlayerCount() const;               // joined players including bots
  int HumanCount() const;                // joined humans
  int BotCount() const;
  void SetRoom(const std::string& code, bool priv, bool bots) { room_ = code; private_ = priv; botFill_ = bots; }
  const std::string& Room() const { return room_; }
  bool Private() const { return private_; }
  bool BotFill() const { return botFill_; }
  // Make room for one more human: false when the room is full of humans.
  bool MakeRoomForHuman();
  void BalanceBots();                    // top up / trim bots toward kBotFillTarget (rooms with bots on)
  void SetTestMode(bool on) { testMode_ = on; }
  void SetTraining(bool on) { training_ = on; botFill_ = !on && botFill_; }
  void SetItemInterval(float s) { if (s >= 5 && s <= 600) cfg_.itemInterval = s; }
  MatchConfig& Config() { return cfg_; }
  void SetBotTarget(int n) { botTarget_ = n; }  // players a room with bots is topped up to
  uint32_t TickCount() const { return tick_; }
  // room list (lobby)
  int RoundStateInt() const { return int(state_); }
  float RoundTime() const { return roundTime_; }
  int AliveCount() const { return AliveInRound(); }
  std::string HostName() const;          // name of the human who has been in the room longest

 private:
  // players.cpp
  void HandleHello(ServerPlayer& p, const proto::Hello& m);
  void HandleInputs(ServerPlayer& p, const proto::Inputs& m);
  void SimulatePlayers();
  void SpawnOnPillar(ServerPlayer& p, int pillar);
  void SendSnapshots();
  MoveMods ModsFor(const ServerPlayer& p, bool frozen) const;
  void UpdateCtl(ServerPlayer& p);
  // round.cpp
  void UpdateRound();
  void StartCountdown();
  void StartLive();
  void EndRound(int winnerId);
  void ToWarmup();
  void SendRewards(int winnerId);   // coins + challenge stats to every human who played the round from its start
  void ResetArena();
  int FreePillar(std::vector<int>* taken = nullptr);
  int AliveInRound() const;
  void GiveRandomItem(ServerPlayer& p);
  bool AddItem(ServerPlayer& p, int item, int count);
  // round.cpp: restart vote
  void UpdateVote();                       // every live tick: cooldowns, pass / fail / time-out
  void HandleVote(int playerId, bool yes); // "vote" message: start (yes, none open) or cast a vote
  void CloseVote(int result);              // VoteEnd event (1 passed / 0 failed / 2 cancelled) + reset
  // items.cpp (use of held item: melee, pistol, throw, heal, potions)
  void HandleUse(ServerPlayer& p, const proto::Use& m);
  void Melee(ServerPlayer& p, const V3& dir, int item);
  void PistolShot(ServerPlayer& p, const V3& dir);
  void Throw(ServerPlayer& p, const V3& dir, int item);
  void ConsumeHeld(ServerPlayer& p, int n = 1);
  // combat.cpp
  void Damage(ServerPlayer& victim, int attackerId, int dmg, int cause, const V3& point, const V3& knock);
  void Kill(ServerPlayer& victim, int killerId, int cause);
  void Push(ServerPlayer& v, int attackerId, const V3& impulse);   // no damage: add velocity + reaction state
  void CountPush(int attackerId, float strength);                  // daily challenge stat
  void KnockReaction(ServerPlayer& v, float knockSpeed);           // stagger / ragdoll by impulse size
  // physics.cpp (server): world objects of the physics items
  void UseGust(ServerPlayer& p, const V3& dir);
  void UseBubble(ServerPlayer& p, const V3& dir);
  void UseGravityGun(ServerPlayer& p, const V3& dir);
  void UseTowerCharge(ServerPlayer& p, const V3& dir);
  void SimulateBubbles();
  void SimulateFields();
  void SimulateFalling();
  void SimulateCushions();
  void PopBubble(Bubble& b);
  void CheckAirbag(ServerPlayer& p);
  void AddSlime(const V3& point);
  bool OnSlime(const V3& feet) const;
  // blocks
  void RemoveBlocks(const std::vector<CellPos>& cells);          // set air (batched message) + support check
  void SupportCheck(const std::vector<CellPos>& changed);
  void BlastBlocks(const V3& center, float radius, bool strong);  // explosion: built blocks only
  bool HitBlock(const CellPos& c, int hits);                      // durability: true when the block breaks
  void SendBlocks(const std::vector<CellChange>& list);
  // projectiles.cpp
  void SimulateProjectiles();
  void Impact(const Projectile& g, const V3& point, ServerPlayer* hitPlayer);
  void Explode(const Projectile& g);
  void ClearPhysicsObjects();
  // drops.cpp: thrown / spilled items, walk-over pickup
  void SpawnDrop(int item, int count, const V3& pos, const V3& vel, int owner);
  void ThrowHeld(ServerPlayer& p);
  void SpillInventory(ServerPlayer& v);
  void SimulateDrops();
  void WarpTo(ServerPlayer& p, const V3& point);
  // building.cpp
  void HandleBuild(ServerPlayer& p, const proto::Build& m);
  void SetCell(int x, int y, int z, uint8_t v);
  void OpenCrate(ServerPlayer& p, const CellPos& c);
  // round.cpp: toxic gas
  void ReleaseGas(int openerId);
  void UpdateGas();
  // bots.cpp
  void AddBot();
  void RemoveBot();
  void UpdateBots();
  void BotThink(ServerPlayer& b);
  void BotTick(ServerPlayer& b);
  ServerPlayer* BotPickTarget(ServerPlayer& b);
  bool BotFight(ServerPlayer& b, ServerPlayer& t);
  bool BotDescend(ServerPlayer& b);
  bool BotBridge(ServerPlayer& b, const V3& goal);
  bool BotTower(ServerPlayer& b, float needFeet);
  bool BotDigForBlocks(ServerPlayer& b);
  bool BotFortify(ServerPlayer& b, bool high);
  void BotLookAround(ServerPlayer& b);
  bool BotUsePhysicsItem(ServerPlayer& b, ServerPlayer* t);
  // training.cpp
  void StartTraining();
  void PlaceTraining(ServerPlayer& p);
  void RescueTraining(ServerPlayer& p);
  void HandleTutorial(ServerPlayer& p, int step);  // bots_physics.cpp: gravity gun, tower charge, bubble, pogo
  bool BotGoTo(ServerPlayer& b, const V3& goal, float stopDist);
  bool BotUseSlotItem(ServerPlayer& b, int item, float yaw, float pitch);
  bool BotBuild(ServerPlayer& b, bool place, const CellPos& c, int item);
  int BotFindItem(const ServerPlayer& b, int item) const;
  void Join(ServerPlayer& p, const std::string& name, const Look& look, bool bot);
  proto::PlayerInfo InfoOf(const ServerPlayer& p) const;
  int AliveHumansInRound() const;

  void Event(const proto::EventMsg& e);
  ServerPlayer* Find(int id);
  static V3 Eye(const ServerPlayer& p) { return p.move.pos + V3{0, kEyeHeight, 0}; }

  Net net_;
  World world_;
  World base_;                // the freshly generated arena (late joiners get the differences)
  std::map<int, ServerPlayer> players_;
  std::vector<Projectile> projectiles_;
  std::vector<Bubble> bubbles_;
  std::vector<SlimePatch> slime_;
  std::vector<GravField> fields_;
  std::vector<FallingChunk> falling_;
  std::vector<AirbagCushion> cushions_;
  std::vector<DroppedItem> drops_;
  std::map<long long, int> blockHits_;   // reinforced / anchor durability: cell key -> hits taken
  int nextObjId_ = 1;
  MatchConfig cfg_;
  bool gasWarned_ = false;
  bool training_ = false;                 // training room (tutorial): no rounds, items on request
  int nextId_ = 1;
  int nextProjectileId_ = 1;
  uint32_t tick_ = 0;

  // round state
  proto::RoundState state_ = proto::RoundState::Warmup;
  float stateTimer_ = 0;      // seconds left in Countdown / Over
  float roundTime_ = 0;       // seconds since the round went live
  float itemTimer_ = 30.0f;
  int roundNo_ = 0;
  int lastWinner_ = -1;
  bool gasActive_ = false;
  float gasLevel_ = -100.0f;  // current gas surface (world y), moves smoothly toward gasTarget_
  float gasTarget_ = -100.0f;
  float gasTimer_ = 0;        // seconds to the next rise
  std::string room_;          // room code (set by the lobby)
  bool private_ = false;
  bool botFill_ = true;
  int botTarget_ = kBotFillTarget;
  bool suddenDeath_ = false;
  float suddenTop_ = 0;       // seconds the sudden-death gas has been at its top  // only bots left alive: the gas rises fast so the round ends
  std::mt19937 rng_;
  bool testMode_ = false;     // --test: clients may send {t:"give",i:item,n:count}

  // restart vote state
  bool voteOpen_ = false;
  float voteTimeLeft_ = 0.0f;
  int voteCaller_ = -1;
  std::map<int, int> voteMap_;       // player id -> -1/0/1 (not voted/no/yes)
  std::map<int, float> voteCooldown_; // player id -> cooldown seconds left
};

}  // namespace bf
