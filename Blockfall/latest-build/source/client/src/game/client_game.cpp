// Connection handling and server message processing.
#include "client_game.h"
#include "ui/font.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include "platform/browser.h"
#include "render/models.h"

namespace bf {

namespace {
// Short cause name for the kill feed: item name or a special cause.
const char* CauseName(int w) {
  if (w == proto::kCauseFall) return "Fall";
  if (w == proto::kCauseGas) return "Gas";
  if (w == proto::kCauseVoid) return "Void";
  return GetItemInfo(w).name;
}
}  // namespace

void ClientGame::AddPickupToast(int item, int count) {
  const double now = GetTime();
  for (auto& t : toasts_)                     // the same item again soon: add up ("+1" -> "+3")
    if (t.item == item && now - t.t < 1.6) { t.count += count; t.t = now; return; }
  PickupToast* slot = &toasts_[0];
  for (auto& t : toasts_) if (t.t < slot->t) slot = &t;
  slot->item = item; slot->count = count; slot->t = now;
}

void ClientGame::ShowBanner(const char* title, const char* sub, Color c, float seconds) {
  std::snprintf(bannerTitle_, sizeof(bannerTitle_), "%s", title);
  std::snprintf(bannerSub_, sizeof(bannerSub_), "%s", sub ? sub : "");
  bannerColor_ = c;
  bannerUntil_ = GetTime() + seconds;
}

float ClientGame::Now() const { return float(GetTime()); }

void ClientGame::Init() {
  world_.GenerateArena();
  ui::LoadUiFont();
  mesh_.Init();
  mesh_.MarkAllDirty();
  mesh_.Update(world_, 100000);
  mesh_.BuildScenery(world_);
  pending_.clear();
  outBatch_.reserve(8);
  platform::SetOverlay("menu", "");
  platform::SetMusic(1);
}

const char* ClientGame::NameOf(int id) const {
  if (id == myId_) return myName_.c_str();
  auto it = meta_.find(id);
  if (it != meta_.end()) return it->second.name.c_str();
  return TextFormat("P%d", id);
}

Look ClientGame::LookOf(int id) const {
  if (id == myId_) return myLook_;
  auto it = meta_.find(id);
  return it != meta_.end() ? it->second.look : Look{};
}

int ClientGame::HumansInRoom() const {
  int n = 0;
  for (const auto& kv : meta_) n += kv.second.bot ? 0 : 1;
  return n;
}

void ClientGame::NotifyRoster() {
  if (phase_ == Phase::Playing) platform::NotifyRoom(room_, roomPriv_, HumansInRoom(), maxPlayers_);
}

void ClientGame::Sfx(int id, const V3* at, float volume) {
  float pan = 0;
  if (at) {
    V3 ear = alive_ ? EyePos() : specPos_;
    V3 to = *at - ear;
    float d = Len(to);
    if (d > 60.0f) return;
    volume *= std::max(0.0f, 1.0f - d / 60.0f);
    volume *= volume > 0 ? 1.0f : 0.0f;
    if (d > 0.5f) pan = std::clamp(Dot(to, RightFlat(yaw_)) / d, -1.0f, 1.0f) * 0.8f;
  }
  if (volume > 0.02f) platform::PlaySfx(id, std::min(1.0f, volume), pan);
}

void ClientGame::StartPlay(const platform::PlayRequest& r) {
  if (phase_ == Phase::Connecting) return;
  if (phase_ == Phase::Playing || phase_ == Phase::Failed) LeaveRoom();
  req_ = r;
  training_ = r.mode == 3;
  tutStep_ = 0;
  tutJumps_ = 0;
  tutLook_ = tutWalk_ = tutProgress_ = tutDoneFlash_ = 0;
  tutStepAt_ = GetTime();
  tutDummyHit_ = tutAirbag_ = tutReported_ = false;
  Connect();
}

void ClientGame::Connect() {
  phase_ = Phase::Connecting;
  sentHello_ = false;
  failReason_.clear();
  if (platform::PlayerHosted()) {
    net_.ConnectPage();
    platform::SetOverlay("connecting", "");
    return;
  }
  std::string url = platform::ServerUrl();
  net_.Connect(url);
  platform::SetOverlay("connecting", url.c_str());
}

// Back to the main menu: close the connection and forget the room.
void ClientGame::LeaveRoom() {
  net_.Close();
  bool wasInRoom = !room_.empty();
  ResetSession();
  phase_ = Phase::Menu;
  if (wasInRoom) platform::NotifyLeftRoom();
  platform::SetOverlay("menu", "");
  platform::SetMusic(1);
}

void ClientGame::ResetSession() {
  inbox_.clear();
  failReason_.clear();
  sentHello_ = false;
  // the arena as freshly generated
  World fresh;
  fresh.GenerateArena();
  std::vector<CellChange> changed;
  world_.CollectChanges(fresh, changed);
  for (const auto& c : changed) mesh_.MarkCellDirty(c.cell.x, c.cell.y, c.cell.z);
  world_ = fresh;
  myId_ = -1;
  mySlot_ = 0;
  room_.clear();
  roomPriv_ = false;
  meta_.clear();
  remotes_.clear();
  projViews_.clear();
  pending_.clear();
  outBatch_.clear();
  stepAccum_ = 0;
  smoothOffset_ = {};
  haveServerState_ = false;
  clockInit_ = false;
  pred_ = prevPred_ = MoveState{};
  hp_ = kMaxHealth;
  kills_ = deaths_ = wins_ = 0;
  alive_ = true;
  respawnIn_ = 0;
  for (auto& b : buffLeft_) b = 0;
  for (auto& sl : inv_) sl = InvSlot{};
  invHoldUntil_ = 0;
  held_ = 0;
  actionStart_ = -10;
  useReadyAt_ = buildReadyAt_ = 0;
  roundState_ = roundNo_ = roundAlive_ = 0;
  lastWinner_ = -1;
  roundTimeLeft_ = nextItemIn_ = 0;
  gasActive_ = false;
  gasLevel_ = gasShown_ = -100;
  gasNextRise_ = 0;
  specInit_ = false;
  bannerUntil_ = 0;
  popupAt_ = -10;
  feedCount_ = 0;
  subText_[0] = 0;
  deathShownUntil_ = 0;
  damageFlash_ = healFlash_ = hitMarker_ = shake_ = 0;
  lastCountdown_ = 0;
}

void ClientGame::AddFeed(const char* text, Color c) {
  if (feedCount_ == 5) {
    for (int i = 1; i < 5; ++i) feed_[i - 1] = feed_[i];
    feedCount_ = 4;
  }
  ui::FeedLine& f = feed_[feedCount_++];
  std::snprintf(f.text, sizeof(f.text), "%s", text);
  f.age = 0;
  f.color = c;
}

void ClientGame::PumpNetwork() {
  if (phase_ == Phase::Connecting && net_.State() == net::ConnState::Open && myId_ < 0 && !sentHello_) {
    proto::Hello h;
    h.name = myName_;
    h.look = myLook_;
    h.mode = proto::JoinMode(req_.mode);
    h.code = req_.code;
    h.bots = req_.bots;
    h.pub = req_.pub;
    net_.Send(proto::Encode(h));
    sentHello_ = true;
  }
  if ((phase_ == Phase::Connecting || phase_ == Phase::Playing) &&
      (net_.State() == net::ConnState::Closed || net_.State() == net::ConnState::Error)) {
    phase_ = Phase::Failed;
    if (failReason_.empty() && !net_.CloseReason().empty()) failReason_ = net_.CloseReason();
    if (failReason_.empty())
      failReason_ = net_.State() == net::ConnState::Error ? "Could not reach the game server. Please try again in a moment."
                                                          : "The connection to the game server was lost.";
    platform::SetOverlay("error", failReason_.c_str());
  }
  net_.Drain(inbox_);
  for (const auto& m : inbox_) HandleMessage(m);
}

void ClientGame::HandleMessage(const std::string& text) {
  proto::Parsed m = proto::Parse(text);
  if (!m.ok) return;
  if (m.type == "snap") {
    proto::Snapshot s;
    if (proto::Decode(m.j, s)) OnSnapshot(s);
  } else if (m.type == "ev") {
    proto::EventMsg e;
    if (proto::Decode(m.j, e)) OnEvent(e);
  } else if (m.type == "blk") {
    proto::BlockChange b;
    if (proto::Decode(m.j, b)) {
      uint8_t old = world_.Get(b.cell.x, b.cell.y, b.cell.z);
      world_.Set(b.cell.x, b.cell.y, b.cell.z, uint8_t(b.value));
      mesh_.MarkCellDirty(b.cell.x, b.cell.y, b.cell.z);
      Vector3 c{b.cell.x + 0.5f, b.cell.y + 0.5f, b.cell.z + 0.5f};
      V3 cc{b.cell.x + 0.5f, b.cell.y + 0.5f, b.cell.z + 0.5f};
      if (b.value == CellAir && old != CellAir) Sfx(IsBuiltBlock(old) ? SfxBreak : SfxDig, &cc, 0.6f);
      else if (IsBuiltBlock(uint8_t(b.value))) Sfx(SfxPlace, &cc, 0.6f);
      if (b.value == CellAir && IsBuiltBlock(old)) {
        Color col = old == CellReinforced ? Color{150, 150, 160, 255} : old == CellAnchor ? Color{60, 220, 240, 255}
                                                                                       : Color{214, 160, 92, 255};
        fx_.Burst(c, col, 12, 3.0f, 0.15f, 0.6f);
      } else if (IsBuiltBlock(uint8_t(b.value))) {
        fx_.Burst(c, Color{255, 235, 200, 255}, 5, 1.5f, 0.08f, 0.25f, false);
      }
    }
  } else if (m.type == "rwd") {   // end-of-round coins + challenge stats: the page saves them
    platform::Reward(text);
  } else if (m.type == "blks") {
    proto::BlockBatch bb;
    if (proto::Decode(m.j, bb)) {
      int broke = 0;
      V3 any;
      for (const auto& c : bb.list) {
        uint8_t old = world_.Get(c.cell.x, c.cell.y, c.cell.z);
        world_.Set(c.cell.x, c.cell.y, c.cell.z, c.value);
        mesh_.MarkCellDirty(c.cell.x, c.cell.y, c.cell.z);
        Vector3 p{c.cell.x + 0.5f, c.cell.y + 0.5f, c.cell.z + 0.5f};
        if (c.value == CellAir && old != CellAir && broke < 40) {  // limit the dust on very big changes
          Color col = old == CellReinforced ? Color{150, 150, 160, 255}
                      : old == CellAnchor   ? Color{60, 220, 240, 255}
                      : old == CellAirbag   ? Color{255, 210, 60, 255}
                                            : Color{214, 160, 92, 255};
          fx_.Burst(p, col, 8, 3.0f, 0.15f, 0.6f);
          ++broke;
        }
        any = {p.x, p.y, p.z};
      }
      if (broke) Sfx(SfxBreak, &any, 0.8f);
      else if (!bb.list.empty() && bb.list[0].value == CellAirbag) Sfx(SfxPlace, &any, 0.6f);
    }
  } else if (m.type == "fall") {
    proto::FallStart fs;
    if (proto::Decode(m.j, fs)) {
      for (const auto& c : fs.cells) {
        world_.Set(c.cell.x, c.cell.y, c.cell.z, CellAir);
        mesh_.MarkCellDirty(c.cell.x, c.cell.y, c.cell.z);
      }
      FallingView v;
      v.id = fs.id;
      v.cells = fs.cells;
      v.tPrev = v.tCur = GetTime();
      falling_.push_back(std::move(v));
      V3 c0{fs.cells[0].cell.x + 0.5f, float(fs.cells[0].cell.y), fs.cells[0].cell.z + 0.5f};
      Sfx(SfxBreak, &c0, 1.0f);
      shake_ = std::max(shake_, 0.15f);
    }
  } else if (m.type == "reset") {
    falling_.clear();
    ents_.clear();
    // new round: the arena is regenerated; only chunks with changed cells are re-meshed
    World fresh;
    fresh.GenerateArena();
    std::vector<CellChange> changed;
    world_.CollectChanges(fresh, changed);
    for (const auto& c : changed) mesh_.MarkCellDirty(c.cell.x, c.cell.y, c.cell.z);
    world_ = fresh;
    projViews_.clear();
    gasActive_ = false;
    gasLevel_ = gasShown_ = -100;
  } else if (m.type == "pi") {
    proto::PlayerInfo pi;
    if (proto::Decode(m.j, pi) && pi.id != myId_) {
      meta_[pi.id] = PlayerMeta{pi.name, pi.look, pi.bot};
      NotifyRoster();
    }
  } else if (m.type == "welcome") {
    proto::Welcome w;
    if (proto::Decode(m.j, w)) OnWelcome(w);
  } else if (m.type == "pong") {
    proto::Pong p;
    if (proto::Decode(m.j, p)) pingMs_ = float(platform::NowMs() - p.clientMs);
  } else if (m.type == "reject") {
    proto::Reject r;
    proto::Decode(m.j, r);
    failReason_ = r.why;
    phase_ = Phase::Failed;
    platform::SetOverlay("error", failReason_.c_str());
  }
}

void ClientGame::OnWelcome(const proto::Welcome& w) {
  if (w.version != kProtocolVersion) {
    failReason_ = "Protocol version mismatch.";
    phase_ = Phase::Failed;
    platform::SetOverlay("error", failReason_.c_str());
    return;
  }
  myId_ = w.id;
  mySlot_ = w.slot;
  room_ = w.room;
  roomPriv_ = w.priv;
  meta_.clear();
  for (const auto& pi : w.roster) meta_[pi.id] = PlayerMeta{pi.name, pi.look, pi.bot};
  meta_[myId_] = PlayerMeta{myName_, myLook_, false};
  tickRate_ = w.tickRate;
  snapRate_ = w.snapRate;
  maxPlayers_ = w.maxPlayers;
  for (const auto& c : w.blocks) {  // cells that differ from the fresh arena
    world_.Set(c.cell.x, c.cell.y, c.cell.z, c.value);
    mesh_.MarkCellDirty(c.cell.x, c.cell.y, c.cell.z);
  }
  pred_ = MoveState{};
  pred_.pos = w.spawn;
  pred_.onGround = w.alive;
  prevPred_ = pred_;
  alive_ = w.alive;
  yaw_ = training_ ? -kPi * 0.5f : World::YawToCenter(w.spawn);
  pitch_ = w.alive ? -0.15f : -0.35f;
  specPos_ = w.spawn + V3{0, kEyeHeight, 0};
  phase_ = Phase::Playing;
  platform::SetOverlay("playing", "");
  platform::SetMusic(2);
  NotifyRoster();
  char buf[64];
  std::snprintf(buf, sizeof(buf), "Room %s - %d players", room_.c_str(), int(meta_.size()));
  AddFeed(buf, gfx::SlotColor(mySlot_));
  if (!w.alive) AddFeed("A round is running - you join the next one", WHITE);
  if (!controlsSeen_) {  // first game of the session: show the controls card for a while
    controlsSeen_ = true;
    controlsUntil_ = GetTime() + 15.0;
  }
  net_.Send(proto::Encode(proto::Select{held_}));
}

void ClientGame::OnSnapshot(const proto::Snapshot& s) {
  serverTick_ = s.tick;
  double st = double(s.tick) / tickRate_;
  double sample = GetTime() - st;
  if (!clockInit_ || sample < clockOffset_) clockOffset_ = sample;
  else clockOffset_ += (sample - clockOffset_) * 0.02;
  clockInit_ = true;

  for (auto& kv : remotes_) kv.second.seen = false;
  for (const auto& p : s.players) {
    if (p.id == myId_) {
      hp_ = p.hp;
      kills_ = p.kills;
      deaths_ = p.deaths;
      wins_ = p.wins;
      bool wasAlive = alive_;
      alive_ = p.alive;
      if (wasAlive && !alive_) stepAccum_ = 0;
      Reconcile(p, s.ack);
      continue;
    }
    RemotePlayer& r = remotes_[p.id];
    if (r.sampleCount == 0) { r.pos = p.pos; r.yaw = p.yaw; r.pitch = p.pitch; }
    r.id = p.id; r.slot = p.slot; r.hp = p.hp; r.held = p.held; r.kills = p.kills; r.deaths = p.deaths;
    r.wins = p.wins; r.buffs = unsigned(p.buffs);
    r.alive = p.alive;
    r.ctl = p.ctl; r.grabbed = p.grabbed; r.vel = p.vel;
    r.seen = true;
    RemoteSample& smp = r.samples[r.sampleHead];
    smp.t = st; smp.pos = p.pos; smp.yaw = p.yaw; smp.pitch = p.pitch; smp.alive = p.alive;
    r.sampleHead = (r.sampleHead + 1) % 16;
    if (r.sampleCount < 16) ++r.sampleCount;
  }
  for (auto it = remotes_.begin(); it != remotes_.end();)
    it = it->second.seen ? std::next(it) : remotes_.erase(it);

  // world objects; falling pieces keep two offsets for interpolation
  ents_ = s.entities;
  for (const auto& e : s.entities) {
    if (e.kind != proto::EntFalling) continue;
    for (auto& f : falling_)
      if (f.id == e.id) { f.offPrev = f.off; f.tPrev = f.tCur; f.off = e.pos.y; f.tCur = GetTime(); }
  }
  gasWarn_ = s.round.gasWarn;
  matchPhase_ = s.round.phase;

  // projectiles: keep previous and current server positions for interpolation
  std::vector<ProjectileView> next;
  next.reserve(s.projectiles.size());
  for (const auto& g : s.projectiles) {
    ProjectileView v{g.id, g.kind, g.pos, g.pos, st, st, GetTime()};
    for (const auto& o : projViews_)
      if (o.id == g.id) { v.prev = o.cur; v.tPrev = o.tCur; v.born = o.born; break; }
    next.push_back(v);
  }
  projViews_.swap(next);

  // own status
  double now = GetTime();
  respawnIn_ = s.me.respawnIn;
  if (now >= invHoldUntil_) {
    // anything that grew (dug blocks, picked-up items, crate loot) gets a "+n" toast and a pop on its slot;
    // the timed random item already has its big pop-up
    int before[ItemCount] = {}, after[ItemCount] = {};
    for (int i = 0; i < kInvSlots; ++i) {
      if (inv_[i].count > 0 && inv_[i].item > 0 && inv_[i].item < ItemCount) before[inv_[i].item] += inv_[i].count;
      const InvSlot& n = s.me.inv[i];
      if (n.count > 0 && n.item > 0 && n.item < ItemCount) after[n.item] += n.count;
      if (n.count > inv_[i].count || (n.count > 0 && n.item != inv_[i].item)) slotPop_[i] = now;
    }
    if (phase_ == Phase::Playing)
      for (int it = 1; it < ItemCount; ++it)
        if (after[it] > before[it] && !(it == popupItem_ && now - popupAt_ < 0.6)) AddPickupToast(it, after[it] - before[it]);
    for (int i = 0; i < kInvSlots; ++i) inv_[i] = s.me.inv[i];
  }
  for (int i = 0; i < BuffCount; ++i) buffLeft_[i] = s.me.buffLeft[i];
  roundState_ = s.round.state;
  roundNo_ = s.round.round;
  roundAlive_ = s.round.alive;
  lastWinner_ = s.round.winner;
  roundTimeLeft_ = s.round.timeLeft;
  nextItemIn_ = s.round.nextItem;
  gasActive_ = s.round.gas;
  gasLevel_ = s.round.gasLevel;
  gasNextRise_ = s.round.gasNextRise;
  voteLeft_ = s.round.voteLeft;
  voteYes_ = s.round.voteYes;
  voteNo_ = s.round.voteNo;
  voteNeed_ = s.round.voteNeed;
  voteCaller_ = s.round.voteCaller;
  myVote_ = s.me.myVote;
  if (!gasActive_) gasShown_ = -100;
  else if (gasShown_ < -50) gasShown_ = gasLevel_;
}

void ClientGame::OnEvent(const proto::EventMsg& e) {
  using proto::EventKind;
  if (int(e.kind) >= 0 && int(e.kind) < int(EventKind::Count)) ++eventCount_[int(e.kind)];
  char buf[96];
  auto slotOf = [&](int id) {
    if (id == myId_) return mySlot_;
    auto it = remotes_.find(id);
    return it != remotes_.end() ? it->second.slot : 0;
  };
  auto posOf = [&](int id, V3& out) {
    if (id == myId_) { out = RenderFeet(); return alive_; }
    auto it = remotes_.find(id);
    if (it == remotes_.end()) return false;
    out = it->second.pos;
    return true;
  };
  auto remoteMuzzle = [&](int id, Vector3& out) {
    auto it = remotes_.find(id);
    if (it == remotes_.end()) return false;
    const RemotePlayer& r = it->second;
    V3 rt = RightFlat(r.yaw);
    V3 m = r.pos + V3{0, 1.35f, 0} + rt * 0.35f + DirFromYawPitch(r.yaw, r.pitch) * 0.7f;
    out = {m.x, m.y, m.z};
    return true;
  };
  auto itemColor = [](int item) {
    const ItemInfo& i = GetItemInfo(item);
    return Color{i.r, i.g, i.b, 255};
  };
  switch (e.kind) {
    case EventKind::Join:
      if (e.a != myId_) {
        std::snprintf(buf, sizeof(buf), "%s joined", NameOf(e.a));
        AddFeed(buf, gfx::SlotColor(e.b));
      }
      break;
    case EventKind::Leave: {
      auto it = remotes_.find(e.a);
      std::snprintf(buf, sizeof(buf), "%s left", NameOf(e.a));
      AddFeed(buf, it != remotes_.end() ? gfx::SlotColor(it->second.slot) : GRAY);
      if (it != remotes_.end()) remotes_.erase(it);
      meta_.erase(e.a);
      NotifyRoster();
      break;
    }
    case EventKind::Swing:
    case EventKind::Throw:
      if (e.a != myId_) {
        auto it = remotes_.find(e.a);
        if (it != remotes_.end()) {
          it->second.actionStart = GetTime();
          int snd = e.kind == EventKind::Swing ? SfxSwing : (e.w == ItemBow ? SfxBow : SfxThrow);
          Sfx(snd, &it->second.pos, 0.8f);
        }
      }
      break;
    case EventKind::Shot: {
      Vector3 q{e.q.x, e.q.y, e.q.z};
      if (e.a != myId_) {
        Vector3 from;
        if (remoteMuzzle(e.a, from)) {
          fx_.Tracer(from, q, Color{255, 236, 140, 255});
          fx_.Burst(from, Color{255, 220, 120, 255}, 4, 2.0f, 0.08f, 0.12f, false);
        }
        auto it = remotes_.find(e.a);
        if (it != remotes_.end()) it->second.actionStart = GetTime();
        Sfx(SfxPistol, &e.p, 0.9f);
      }
      if (e.n == 1) fx_.Burst(q, Color{230, 220, 200, 255}, 8, 3.0f, 0.08f, 0.35f);
      break;
    }
    case EventKind::Hit: {
      Vector3 p{e.p.x, e.p.y, e.p.z};
      if (e.w == -10) {  // a reinforced / anchor block took a hit but holds
        Sfx(SfxTink, &e.p, 0.8f);
        fx_.Burst(p, Color{255, 230, 150, 255}, 6, 2.5f, 0.06f, 0.25f, false);
        break;
      }
      const bool fall = e.w == proto::kCauseFall || e.w == proto::kCauseGas;
      fx_.Burst(p, fall ? Color{150, 110, 70, 255} : Color{220, 30, 30, 255}, 10, 3.5f, 0.1f, 0.45f);
      const bool blast = e.w == ItemGrenade || e.w == ItemShockBomb;
      if (e.b == myId_) Sfx(SfxHurt);
      else Sfx(SfxHit, &e.p, 0.7f);
      if (e.b == myId_) {
        damageFlash_ = 1;
        damageDirT_ = fall ? 0 : 1;
        shake_ = std::max(shake_, blast || fall ? 0.5f : 0.2f);
        auto it = remotes_.find(e.a);
        if (blast) damageFrom_ = e.p - e.q;  // explosions: away from the knock direction
        else if (it != remotes_.end()) damageFrom_ = it->second.pos + V3{0, 1.0f, 0};
        else damageFrom_ = e.p;
        if (e.w == proto::kCauseFall) AddFeed(TextFormat("Fall damage -%d", e.n), Color{255, 170, 120, 255});
        // apply knockback immediately; the next snapshot reconciles it exactly
        if (Len(e.q) > 0.01f) {
          pred_.vel.x = e.q.x;
          pred_.vel.z = e.q.z;
          pred_.vel.y = std::max(pred_.vel.y, e.q.y);
          if (e.q.y > 0) pred_.onGround = false;
        }
      } else {
        auto it = remotes_.find(e.b);
        if (it != remotes_.end()) it->second.hurt = 1;
      }
      if (e.a == myId_ && e.b != myId_) {
        Sfx(SfxHitMarker);
        hitMarker_ = 1;
        hitMarkerKill_ = false;
        fx_.DamageNumber(Vector3{p.x, p.y + 0.4f, p.z}, e.n, Color{255, 230, 90, 255});
      }
      break;
    }
    case EventKind::Boom: {
      Vector3 p{e.p.x, e.p.y, e.p.z};
      Sfx(e.w == ItemShockBomb ? SfxShock : SfxExplosion, &e.p, 1.0f);
      if (e.w == ItemShockBomb) {
        fx_.Burst(p, Color{90, 190, 255, 255}, 36, 9.0f, 0.14f, 0.6f, false);
        fx_.Burst(p, WHITE, 12, 4.0f, 0.1f, 0.3f, false);
      } else {
        fx_.Explosion(p);
      }
      float d = Len(EyePos() - e.p);
      if (d < 14) shake_ = std::max(shake_, 0.6f * (1 - d / 14));
      break;
    }
    case EventKind::Splash:
      Sfx(SfxSplash, &e.p, 0.7f);
      fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, Color{240, 248, 255, 255}, 10, 3.0f, 0.09f, 0.4f);
      break;
    case EventKind::Kill: {
      int victimSlot = slotOf(e.b);
      bool byOther = e.a >= 0 && e.a != e.b;
      if (e.w == proto::kCauseVoid) {
        if (byOther) std::snprintf(buf, sizeof(buf), "%s knocked %s into the void", NameOf(e.a), NameOf(e.b));
        else std::snprintf(buf, sizeof(buf), "%s fell into the void", NameOf(e.b));
      } else if (e.w == proto::kCauseGas) {
        std::snprintf(buf, sizeof(buf), "%s choked on the toxic gas", NameOf(e.b));
      } else if (e.w == proto::kCauseFall) {
        if (byOther) std::snprintf(buf, sizeof(buf), "%s knocked %s off - splat", NameOf(e.a), NameOf(e.b));
        else std::snprintf(buf, sizeof(buf), "%s hit the ground too hard", NameOf(e.b));
      } else if (!byOther) {
        std::snprintf(buf, sizeof(buf), "%s blew themselves up", NameOf(e.b));
      } else {
        std::snprintf(buf, sizeof(buf), "%s [%s] %s", NameOf(e.a), CauseName(e.w), NameOf(e.b));
      }
      AddFeed(buf, gfx::SlotColor(victimSlot));
      if (e.a == myId_ && e.b != myId_) { hitMarker_ = 1; hitMarkerKill_ = true; Sfx(SfxKill); }
      if (training_ && e.b != myId_ && tutStep_ == 7) tutDummyHit_ = true;
      if (e.b == myId_) Sfx(SfxDeath);
      if (e.b == myId_) {
        if (alive_) specPos_ = EyePos() + V3{0, 2.5f, 0} - DirFromYawPitch(yaw_, 0) * 3.0f;
        alive_ = false;
        deathShownUntil_ = GetTime() + 4.0;
        if (e.w == proto::kCauseVoid) std::snprintf(subText_, sizeof(subText_), "%s", byOther ? "Knocked into the void" : "You fell into the void");
        else if (e.w == proto::kCauseFall) std::snprintf(subText_, sizeof(subText_), "%s", byOther ? "Knocked off - fall damage" : "Fall damage");
        else if (e.w == proto::kCauseGas) std::snprintf(subText_, sizeof(subText_), "The toxic gas got you");
        else if (byOther) std::snprintf(subText_, sizeof(subText_), "Eliminated by %s (%s)", NameOf(e.a), CauseName(e.w));
        else std::snprintf(subText_, sizeof(subText_), "Your own %s", CauseName(e.w));
        for (auto& sl : inv_) sl = InvSlot{};
        for (auto& b : buffLeft_) b = 0;
      }
      Vector3 p{e.p.x, e.p.y + 1, e.p.z};
      fx_.Burst(p, gfx::SlotColor(victimSlot), 24, 5.0f, 0.18f, 0.9f);
      break;
    }
    case EventKind::Spawn:
      if (e.a == myId_) {
        pred_ = MoveState{};
        pred_.pos = e.p;
        pred_.onGround = true;
        prevPred_ = pred_;
        smoothOffset_ = {};
        pending_.clear();
        alive_ = true;
        hp_ = kMaxHealth;
        for (auto& sl : inv_) sl = InvSlot{};
        for (auto& b : buffLeft_) b = 0;
        invHoldUntil_ = 0;
        useReadyAt_ = 0;
        popupAt_ = -10;  // an old item pop-up would show an item that is gone
        yaw_ = training_ ? -kPi * 0.5f : World::YawToCenter(e.p);
        pitch_ = -0.15f;
        subText_[0] = 0;
        TutorialOnSpawn();
      } else {
        auto it = remotes_.find(e.a);
        if (it != remotes_.end()) { it->second.sampleCount = 0; it->second.pos = e.p; }
      }
      fx_.Burst(Vector3{e.p.x, e.p.y + 1, e.p.z}, WHITE, 16, 3.0f, 0.12f, 0.6f, false);
      break;
    case EventKind::ItemGet:
      if (e.a == myId_) {
        Sfx(SfxItem);
        popupItem_ = e.b;
        popupCount_ = e.n;
        popupFull_ = e.n <= 0;
        popupAt_ = GetTime();
        invHoldUntil_ = 0;  // take the next server inventory as is
        if (e.n > 0) std::snprintf(buf, sizeof(buf), "You got %s%s", e.n > 1 ? TextFormat("%d ", e.n) : "", GetItemInfo(e.b).name);
        else std::snprintf(buf, sizeof(buf), "Inventory full - %s lost", GetItemInfo(e.b).name);
        AddFeed(buf, itemColor(e.b));
      }
      break;
    case EventKind::Heal: {
      V3 at;
      if (posOf(e.a, at)) fx_.Burst(Vector3{at.x, at.y + 1.2f, at.z}, Color{90, 230, 110, 255}, 12, 2.0f, 0.1f, 0.6f, false);
      if (e.a == myId_) Sfx(SfxHeal);
      else if (posOf(e.a, at)) Sfx(SfxHeal, &at, 0.6f);
      if (e.a == myId_) {
        healFlash_ = 1;
        hp_ = std::min(kMaxHealth, hp_ + e.n);
      }
      break;
    }
    case EventKind::BuffOn: {
      V3 at;
      Color c = itemColor(ItemSpeedPotion + e.b);
      if (posOf(e.a, at)) fx_.Burst(Vector3{at.x, at.y + 1.2f, at.z}, c, 14, 2.5f, 0.1f, 0.6f, false);
      if (e.a == myId_) Sfx(SfxBuff);
      if (e.a == myId_ && e.b >= 0 && e.b < BuffCount) {
        buffLeft_[e.b] = kBuffTime;
        std::snprintf(buf, sizeof(buf), "%s for %d s", BuffName(e.b), int(kBuffTime));
        AddFeed(buf, c);
      }
      break;
    }
    case EventKind::Warp: {
      Color c{190, 90, 255, 255};
      if (e.a == myId_) Sfx(SfxWarp);
      else Sfx(SfxWarp, &e.q, 0.8f);
      fx_.Burst(Vector3{e.p.x, e.p.y + 1, e.p.z}, c, 20, 3.0f, 0.12f, 0.6f, false);
      fx_.Burst(Vector3{e.q.x, e.q.y + 1, e.q.z}, c, 20, 3.0f, 0.12f, 0.6f, false);
      if (e.a == myId_) {
        V3 err = pred_.pos - e.q;
        pred_.pos = e.q;
        pred_.vel = {0, 0, 0};
        prevPred_.pos -= err;
        smoothOffset_ = {};
      } else {
        auto it = remotes_.find(e.a);
        if (it != remotes_.end()) { it->second.sampleCount = 0; it->second.pos = e.q; }
      }
      break;
    }
    case EventKind::CrateOpen: {
      Vector3 c{e.p.x, e.p.y, e.p.z};
      Sfx(SfxCrate, &e.p, 1.0f);
      fx_.Burst(c, Color{240, 190, 70, 255}, 26, 5.0f, 0.14f, 0.8f);
      fx_.Burst(c, Color{140, 90, 40, 255}, 12, 3.0f, 0.12f, 0.6f);
      if (e.a == myId_) {
        popupItem_ = e.b;
        popupCount_ = e.n;
        popupFull_ = e.n <= 0;
        popupAt_ = GetTime();
        invHoldUntil_ = 0;
        std::snprintf(buf, sizeof(buf), "Crate loot: %s%s", e.n > 1 ? TextFormat("%d ", e.n) : "", GetItemInfo(e.b).name);
        AddFeed(buf, itemColor(e.b));
      } else {
        std::snprintf(buf, sizeof(buf), "%s opened a crate (%s)", NameOf(e.a), GetItemInfo(e.b).name);
        AddFeed(buf, gfx::SlotColor(slotOf(e.a)));
      }
      break;
    }
    case EventKind::GasRelease:
      Sfx(SfxGasRelease);
      ShowBanner("THE GAS IS RISING!", "Build up and stay above it!", Color{120, 255, 90, 255}, 3.0f);
      AddFeed("Toxic gas released - climb!", Color{120, 255, 90, 255});
      break;
    case EventKind::GasWarning:
      Sfx(SfxWarning);
      std::snprintf(buf, sizeof(buf), "Get back up - gas in %d seconds!", e.n);
      ShowBanner("GAS IS COMING", buf, Color{180, 255, 90, 255}, 3.0f);
      AddFeed(buf, Color{180, 255, 90, 255});
      break;
    case EventKind::Tombstone: {
      Tomb t;
      t.id = e.n;
      t.pos = e.p;
      // stand it on the ground below the spot (a victim who died mid-air)
      RayHit g = world_.Raycast(e.p + V3{0, 0.5f, 0}, {0, -1, 0}, 12.0f);
      if (g.hit) t.pos.y = float(g.cell.y + 1);
      t.yaw = float(e.b) * 1.3f;
      t.born = GetTime();
      if (tombs_.size() >= 16) tombs_.erase(tombs_.begin());
      tombs_.push_back(t);
      if (e.n == 7 || e.n == 5) fx_.Burst({t.pos.x, t.pos.y + 0.3f, t.pos.z}, Color{170, 90, 255, 255}, 14, 2.5f, 0.1f, 0.6f, false);
      break;
    }
    case EventKind::Pickup:
      fx_.Burst({e.p.x, e.p.y, e.p.z}, Color{255, 240, 160, 255}, 8, 2.0f, 0.07f, 0.35f, false);
      Sfx(SfxItem, &e.p, e.a == myId_ ? 0.8f : 0.4f);
      break;
    case EventKind::Milestone:
      if (e.a == myId_) {
        Sfx(SfxMilestone);
        ShowBanner("ABOVE THE GAS!", "You survived the first wave", Color{120, 255, 200, 255}, 2.5f);
        platform::ReportMilestone(e.n);
      }
      break;
    case EventKind::Gust: {
      Sfx(SfxGust, &e.p, 1.0f);
      for (int i = 0; i < 18; ++i) {  // a cone of wind streaks
        V3 d = Norm(e.q + V3{float(GetRandomValue(-25, 25)) / 100.0f, float(GetRandomValue(-20, 25)) / 100.0f,
                             float(GetRandomValue(-25, 25)) / 100.0f});
        V3 a = e.p + d * (0.5f + float(i % 3) * 0.6f), b = a + d * 3.5f;
        fx_.Tracer({a.x, a.y, a.z}, {b.x, b.y, b.z}, Color{200, 240, 255, 200});
      }
      fx_.Burst(Vector3{e.p.x + e.q.x * 2, e.p.y + e.q.y * 2, e.p.z + e.q.z * 2}, Color{190, 235, 255, 255}, 14, 7.0f, 0.12f, 0.45f, false);
      break;
    }
    case EventKind::Bubble:
      Sfx(e.n == 1 ? SfxPop : SfxBubble, &e.p, 0.9f);
      if (e.n == 1) fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, Color{210, 180, 255, 255}, 18, 4.0f, 0.08f, 0.4f, false);
      if (e.n == 2 && e.w == myId_) AddFeed("In the bubble! Jump to get out", Color{210, 180, 255, 255});
      break;
    case EventKind::Grab:
      Sfx(SfxGrab, &e.p, 0.8f);
      fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, Color{255, 210, 80, 255}, 10, 2.0f, 0.08f, 0.4f, false);
      break;
    case EventKind::Launch:
      Sfx(SfxLaunch, &e.p, 1.0f);
      break;
    case EventKind::Charge:
      if (e.n == 0) {
        Sfx(SfxBeep, &e.p, 1.0f);
        if (e.a == myId_) AddFeed("Charge planted - get away!", Color{255, 90, 70, 255});
      }
      break;
    case EventKind::Airbag:
      Sfx(SfxAirbag, &e.p, 1.0f);
      fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, Color{255, 220, 70, 255}, 24, 5.0f, 0.14f, 0.6f, false);
      fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, WHITE, 16, 3.0f, 0.2f, 0.8f, false);
      if (e.a == myId_) {
        tutAirbag_ = true;
        ShowBanner("AIRBAG!", "Saved - this works once per round", Color{255, 220, 70, 255}, 2.0f);
        for (auto& sl : inv_) if (sl.item == ItemAirbag) sl = InvSlot{};
      }
      break;
    case EventKind::Slime:
      Sfx(SfxSlime, &e.p, 0.9f);
      fx_.Burst(Vector3{e.p.x, e.p.y + 0.3f, e.p.z}, Color{130, 235, 50, 255}, 22, 4.0f, 0.12f, 0.6f);
      break;
    case EventKind::Orb:
      Sfx(SfxOrb, &e.p, 1.0f);
      fx_.Burst(Vector3{e.p.x, e.p.y, e.p.z}, Color{160, 70, 240, 255}, 30, 6.0f, 0.12f, 0.7f, false);
      break;
    case EventKind::Ragdoll:
      if (e.a == myId_) shake_ = std::max(shake_, 0.35f);
      break;
    case EventKind::FallLand: {
      for (size_t i = 0; i < falling_.size(); ++i)
        if (falling_[i].id == e.a) {
          // dust along the bottom of the piece
          int n = 0;
          for (const auto& c : falling_[i].cells) {
            if (n++ > 24) break;
            fx_.Burst(Vector3{c.cell.x + 0.5f, c.cell.y + falling_[i].off, c.cell.z + 0.5f}, Color{190, 160, 120, 255}, 4, 3.0f, 0.14f, 0.7f);
          }
          falling_.erase(falling_.begin() + long(i));
          break;
        }
      Sfx(SfxCollapse, &e.p, 1.0f);
      float d = Len(EyePos() - e.p);
      if (d < 20) shake_ = std::max(shake_, 0.5f * (1 - d / 20));
      break;
    }
    case EventKind::GasRise:
      Sfx(SfxGasRise);
      std::snprintf(buf, sizeof(buf), "The toxic gas rises to height %d!", e.n);
      AddFeed(buf, Color{120, 255, 90, 255});
      if (alive_ && EyePos().y < float(e.n) + 2.0f) ShowBanner("GAS RISING", "Climb higher!", Color{120, 255, 90, 255}, 2.0f);
      break;
    case EventKind::VoteStart:
      Sfx(SfxCountdown);
      if (e.a == myId_) AddFeed("You called a vote to restart the round", Color{255, 204, 72, 255});
      else {
        std::snprintf(buf, sizeof(buf), "%s wants to restart the round - Y yes / N no", NameOf(e.a));
        AddFeed(buf, Color{255, 204, 72, 255});
      }
      break;
    case EventKind::VoteEnd:
      if (e.n == 1) {
        Sfx(SfxWarp);
        ShowBanner("RESTARTING", "The vote passed", Color{255, 204, 72, 255}, 2.5f);
        AddFeed("Vote passed - the round restarts", Color{255, 204, 72, 255});
      } else if (e.n == 0) {
        AddFeed("Vote failed - the round goes on", Color{200, 200, 220, 255});
      }
      break;
    case EventKind::RoundStart:
      tombs_.clear();
      Sfx(SfxFight);
      std::snprintf(buf, sizeof(buf), "Round %d - last one standing wins", e.n);
      ShowBanner("FIGHT!", buf, Color{255, 220, 80, 255}, 2.0f);
      AddFeed(buf, Color{255, 220, 80, 255});
      break;
    case EventKind::RoundEnd:
      if (e.a < 0) {
        ShowBanner("DRAW", "Nobody survived", WHITE, kRoundOverTime);
        AddFeed("Round ended in a draw", WHITE);
      } else if (e.a == myId_) {
        Sfx(SfxWin);
        ShowBanner("YOU WIN!", "Last one standing", Color{255, 220, 80, 255}, kRoundOverTime);
        AddFeed("You won the round!", Color{255, 220, 80, 255});
      } else {
        Sfx(SfxLose);
        std::snprintf(buf, sizeof(buf), "%s WINS!", NameOf(e.a));
        ShowBanner(buf, "Last one standing", gfx::SlotColor(slotOf(e.a)), kRoundOverTime);
        AddFeed(buf, gfx::SlotColor(slotOf(e.a)));
      }
      break;
    default:
      break;
  }
}

}  // namespace bf
