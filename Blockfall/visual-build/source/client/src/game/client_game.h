// Client game state: connection, local prediction + reconciliation, remote interpolation,
// equipment, building targets, and translation of server events into effects.
#pragma once
#include <cmath>
#include <cstdint>
#include <deque>
#include <map>
#include <string>
#include <vector>
#include "game/sounds.h"
#include "look.h"
#include "net/net_client.h"
#include "platform/browser.h"
#include "physics.h"
#include "protocol.h"
#include "raylib.h"
#include "render/effects.h"
#include "ui/hud.h"
#include "world.h"
#include "world/world_mesh.h"

namespace bf {

struct RemoteSample {
  double t = 0;  // server time (s)
  V3 pos;
  float yaw = 0, pitch = 0;
  bool alive = true;
};

struct RemotePlayer {
  int id = 0, slot = 0, hp = 100, held = 0, kills = 0, deaths = 0, wins = 0;
  unsigned buffs = 0;
  bool alive = true;
  int ctl = 0, grabbed = 0;               // reaction state, gravity-gun block
  V3 vel;                                 // latest server velocity (ragdoll tumble direction)
  float tumble = 0;                       // ragdoll: accumulated tumble angle (radians), eases back to 0
  float ragAmt = 0;                       // 0..1 smoothed ragdoll blend
  RemoteSample samples[16];
  int sampleCount = 0, sampleHead = 0;   // ring buffer
  // rendered (interpolated) state
  V3 pos;
  float yaw = 0, pitch = 0;
  bool renderAlive = true;
  float walkPhase = 0, walkAmount = 0;
  double actionStart = -10;
  float hurt = 0;
  bool seen = false;                      // in the latest snapshot
};

// Name and look of a player in the room (from the welcome roster and "pi" messages).
struct PlayerMeta {
  std::string name;
  Look look;
  bool bot = false;
};

class ClientGame {
 public:
  void Init();
  void Frame(float dt);   // input, network, simulation, rendering
  // automated test hooks (only reachable with ?autotest=1)
  void TestLook(float yaw, float pitch) {  // also counts for the training's "look around" step
    tutLook_ += std::fabs(yaw - yaw_) + std::fabs(pitch - pitch_);
    yaw_ = yaw; pitch_ = pitch;
  }
  void TestSend(const char* json) { net_.Send(json); }
  const char* TestStateJson();

 private:
  enum class Phase { Menu, Connecting, Playing, Failed };
  void ShowBanner(const char* title, int icon, Color c, float seconds, int icon2 = 0);

  // rooms
  void StartPlay(const platform::PlayRequest& r);
  void LeaveRoom();
  void ResetSession();                 // back to a clean state for the next room
  const char* NameOf(int id) const;
  Look LookOf(int id) const;
  int HumansInRoom() const;
  void NotifyRoster();
  // sounds (positional when `at` is given)
  void Sfx(int id, const V3* at = nullptr, float volume = 1.0f);

  // networking
  void Connect();
  void PumpNetwork();
  void HandleMessage(const std::string& text);
  void OnWelcome(const proto::Welcome& w);
  void OnSnapshot(const proto::Snapshot& s);
  void OnEvent(const proto::EventMsg& e);
  // local player
  void FixedStep();
  void HandleInput(float dt);
  void TryAction();
  int HeldItem() const { return inv_[held_].count > 0 ? inv_[held_].item : ItemNone; }
  MoveMods Mods() const;
  bool OnSlime(const V3& feet) const;
  void UpdateSpectator(float dt);
  void UpdateBuildTarget();
  void Reconcile(const proto::PlayerSnap& me, uint32_t ack);
  // remote players
  void InterpolateRemotes(float dt);
  // rendering
  void Render(float dt);
  void DrawScene(const Camera3D& cam);
  void RenderMenu();
  void DrawViewModelPass();
  void DrawPhysicsObjects(float now);   // bubbles, slime, gravity fields, falling structures
  // client_tutorial.cpp: first-time training
  void UpdateTutorial(float dt);
  void TutorialAdvance();
  void TutorialOnSpawn();
  void TutorialSend();                  // tell the server which step it has to prepare
  void TutorialGuide();                 // the one next action: prompt, slot, marker
  void DrawTutorialMarkers() const;
  void FillTutorialHud(ui::HudData& h) const;
  int TutDirtLeft(CellPos* first) const;
  int TutSlotOf(int item) const;
  float TutUrge() const;                // 0..1 after a few seconds without progress
  enum TutMark : int { MarkOrb = 0, MarkPad, MarkCell, MarkTarget, MarkHoop };
  struct TutGuide {
    int prompt = 0, slot = -1, item = 0, count = 0, need = 0, markKind = 0;
    unsigned keys = 0;
    float aimX = 0, aimY = 0, progress = -1;
    const char* word = nullptr;
    bool mark = false;
    V3 markPos;
  };
  TutGuide tutGuide_;
  bool training_ = false;
  int tutStep_ = 0, tutJumps_ = 0, tutPart_ = 0;   // tutPart_: orbs, pads, jumps, blocks done in this step
  float tutLook_ = 0, tutDoneFlash_ = 0;
  double tutStepAt_ = 0, tutBusyAt_ = 0, tutSentAt_ = 0;
  bool tutDummyHit_ = false, tutAirbag_ = false, tutReported_ = false;
  // client_showcase.cpp: cinematic camera for promo videos (?showcase=1), HUD hidden
  bool Showcase() const;
  void UpdateShowcaseCamera(float dt, Camera3D& cam);
  int PickShowcaseTarget(double now) const;
  void FillHud(ui::HudData& h);
  // feed line: [left] picture [right]; names may be empty
  void AddFeed(const char* left, Color lc, int icon, const char* right = "", Color rc = WHITE);

  V3 EyePos() const;
  V3 RenderFeet() const;
  float Now() const;

  Phase phase_ = Phase::Menu;
  net::NetClient net_;
  platform::PlayRequest req_;
  bool sentHello_ = false;
  std::string myName_ = "Player";
  Look myLook_;
  std::string room_;
  bool roomPriv_ = false;
  std::map<int, PlayerMeta> meta_;
  int lastCountdown_ = 0;
  bool wasOnGround_ = true;
  float stepDist_ = 0;
  float menuSpin_ = 0;
  // shop cosmetics in the world: elimination tombstones (render only) and trail / aura particles
  struct Tomb { int id = 0; V3 pos; float yaw = 0; double born = 0; };
  std::vector<Tomb> tombs_;
  void EmitCosmeticParticles(const Look& lk, V3 feet, float moving, bool idleToo);
  std::vector<std::string> inbox_;
  std::string failReason_;

  World world_;
  WorldMesh mesh_;
  fx::Effects fx_;

  // identity / server info
  int myId_ = -1, mySlot_ = 0;
  int tickRate_ = kTickRate, snapRate_ = kSnapshotRate, maxPlayers_ = kMaxPlayers;
  uint32_t serverTick_ = 0;
  double clockOffset_ = 0;  // client time - server time (s)
  bool clockInit_ = false;

  // local prediction
  MoveState pred_, prevPred_;
  float yaw_ = 0, pitch_ = 0;
  uint32_t seq_ = 0;
  std::deque<PlayerInput> pending_;
  std::vector<PlayerInput> outBatch_;
  float stepAccum_ = 0;
  V3 smoothOffset_;
  float lastCorrection_ = 0;
  bool haveServerState_ = false;

  // physics identity update: my reaction state, the block my gravity gun holds, world objects, falling pieces
  int myCtl_ = 0, myGrab_ = 0;
  V3 serverPos_;
  std::vector<proto::EntitySnap> ents_;
  std::map<int, V3> dropDisp_;     // smoothed positions of dropped items (id -> shown position)
  double dropDrawT_ = 0;
  void DrawDropIcons(const Camera3D& cam);
  struct FallingView { int id; std::vector<CellChange> cells; float off = 0, offPrev = 0; double tPrev = 0, tCur = 0; };
  std::vector<FallingView> falling_;
  float gasWarn_ = -1;
  int matchPhase_ = 0;

  // local player status (from server)
  int hp_ = kMaxHealth, kills_ = 0, deaths_ = 0, wins_ = 0;
  bool alive_ = true;
  float respawnIn_ = 0;
  float buffLeft_[BuffCount] = {0, 0, 0, 0, 0};

  // inventory / actions
  InvSlot inv_[kInvSlots];
  // breaking blocks (hold to break, cracks grow)
  bool digActive_ = false;
  float digProg_ = 0;              // 0..1 of the targeted block
  CellPos digCell_;
  double digLastT_ = 0, digTickT_ = 0;
  // pickup toasts by the hotbar ("+3 Blocks") and a pop on the slot that grew
  struct PickupToast { int item = 0, count = 0; double t = -10; };
  PickupToast toasts_[4];
  double slotPop_[kInvSlots] = {};
  void AddPickupToast(int item, int count);
  void DrawDigCracks() const;
  double invHoldUntil_ = 0;        // ignore server inventory until then (local use already applied)
  int held_ = 0;                   // selected slot
  double equipTime_ = -10;
  double actionStart_ = -10;
  int actionItem_ = -1;
  double useReadyAt_ = 0, useCdLen_ = 1, buildReadyAt_ = 0;
  double placeQueuedUntil_ = 0;  // buffered place clicks
  double muzzleUntil_ = 0;
  float bobPhase_ = 0, bobAmount_ = 0;

  // round (from server snapshots)
  int roundState_ = 0, roundNo_ = 0, roundAlive_ = 0, lastWinner_ = -1;
  float roundTimeLeft_ = 0, nextItemIn_ = 0;
  bool gasActive_ = false;
  float gasLevel_ = -100, gasShown_ = -100, gasNextRise_ = 0;  // gasShown_ = smoothed for drawing

  // showcase camera
  int cineTarget_ = -1, cineShot_ = 0, cineType_ = 1;
  double cineShotStart_ = -100, cineTargetDeadAt_ = -1;
  V3 cinePos_, cineLook_;
  float cineAngle_ = 0;

  // spectator free camera (used while dead)
  V3 specPos_{0, 30, 45};
  bool specInit_ = false;

  // messages
  char bannerTitle_[48] = {0};
  int bannerIcon_ = 0, bannerIcon2_ = 0;
  Color bannerColor_ = WHITE;
  double bannerUntil_ = 0;
  int popupItem_ = 0, popupCount_ = 0;
  bool popupFull_ = false;
  double popupAt_ = -10;
  float healFlash_ = 0, hpNudge_ = 0;

  // building target
  bool hasTarget_ = false, placeValid_ = false, removable_ = false, mineable_ = false;
  CellPos placeCell_, hitCell_;

  // remote players
  std::map<int, RemotePlayer> remotes_;
  struct ProjectileView { int id, kind; V3 prev, cur; double tPrev, tCur; double born; };
  std::vector<ProjectileView> projViews_;

  // HUD state
  float damageFlash_ = 0, damageDirT_ = 0, hitMarker_ = 0, shake_ = 0;
  bool hitMarkerKill_ = false;
  V3 damageFrom_;
  ui::FeedLine feed_[5];
  int feedCount_ = 0;
  bool showDebug_ = false;
  // restart vote (from the snapshot) and the controls card
  float voteLeft_ = 0;
  int voteYes_ = 0, voteNo_ = 0, voteNeed_ = 0, voteCaller_ = -1, myVote_ = -1;
  double controlsUntil_ = 0;   // controls card shown until this time (first join of the session, or H)
  bool controlsSeen_ = false;
  void SendVote(bool yes);
  int deathIcon_ = 0;          // what ended my round (icon code), 0 = nothing to show
  char deathBy_[24] = {0};     // who did it ("" = nobody)
  Color deathByC_ = WHITE;
  double deathShownUntil_ = 0;

  // stats
  int eventCount_[int(proto::EventKind::Count)] = {0};  // received events per EventKind (used by tests and the debug view)
  std::string testJson_;
  double lastPingSent_ = 0;
  float pingMs_ = -1;
  double bwTime_ = 0;
  size_t bwIn0_ = 0, bwOut0_ = 0;
  float kbIn_ = 0, kbOut_ = 0;
  int fps_ = 0;
};

}  // namespace bf
