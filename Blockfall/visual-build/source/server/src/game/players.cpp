// Connection lifecycle, movement inputs, fall damage, spawning and snapshots.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include "game_server.h"

namespace bf {

GameServer::GameServer(Net net) : net_(std::move(net)), rng_(std::random_device{}()) {
  world_.GenerateArena();
  base_.GenerateArena();
}

ServerPlayer* GameServer::Find(int id) {
  auto it = players_.find(id);
  return it == players_.end() ? nullptr : &it->second;
}

int GameServer::PlayerCount() const {
  int n = 0;
  for (const auto& kv : players_) n += kv.second.joined ? 1 : 0;
  return n;
}
int GameServer::HumanCount() const {
  int n = 0;
  for (const auto& kv : players_) n += (kv.second.joined && !kv.second.bot) ? 1 : 0;
  return n;
}
std::string GameServer::HostName() const {
  for (const auto& kv : players_)   // ids grow with every connection: the first joined human is the oldest
    if (kv.second.joined && !kv.second.bot) return kv.second.name;
  return "";
}
int GameServer::BotCount() const {
  int n = 0;
  for (const auto& kv : players_) n += (kv.second.joined && kv.second.bot) ? 1 : 0;
  return n;
}

proto::PlayerInfo GameServer::InfoOf(const ServerPlayer& p) const {
  proto::PlayerInfo i;
  i.id = p.id;
  i.slot = p.slot;
  i.name = p.name;
  i.look = p.look;
  i.bot = p.bot;
  return i;
}

void GameServer::Event(const proto::EventMsg& e) { net_.broadcast(proto::Encode(e)); }

int GameServer::OnConnect() {
  int id = nextId_++;
  ServerPlayer p;
  p.id = id;
  players_[id] = p;
  return id;
}

void GameServer::OnDisconnect(int id) {
  auto it = players_.find(id);
  if (it == players_.end()) return;
  bool joined = it->second.joined;
  bool bot = it->second.bot;
  int slot = it->second.slot;
  players_.erase(it);
  for (auto& g : projectiles_)
    if (g.owner == id) g.owner = -1;

  voteMap_.erase(id);       // a leaving player's vote no longer counts (UpdateVote re-checks the majority)
  voteCooldown_.erase(id);

  if (joined) {
    if (!bot) {
      std::printf("[room %s] player %d left (color %d), %d humans\n", room_.c_str(), id, slot + 1, HumanCount());
      std::fflush(stdout);
    }
    proto::EventMsg e;
    e.kind = proto::EventKind::Leave;
    e.a = id;
    Event(e);
  }
}

void GameServer::OnMessage(int id, const std::string& text) {
  ServerPlayer* p = Find(id);
  if (!p) return;
  if (++p->msgCount > 600) {  // > 600 messages per second: misbehaving client
    net_.close(id);
    return;
  }
  proto::Parsed m = proto::Parse(text);
  if (!m.ok) return;
  if (m.type == "hello") {
    proto::Hello h;
    if (proto::Decode(m.j, h)) HandleHello(*p, h);
    return;
  }
  if (!p->joined) return;
  if (m.type == "in") {
    proto::Inputs in;
    if (proto::Decode(m.j, in)) HandleInputs(*p, in);
  } else if (m.type == "use") {
    proto::Use u;
    if (proto::Decode(m.j, u)) HandleUse(*p, u);
  } else if (m.type == "bld") {
    proto::Build b;
    if (proto::Decode(m.j, b)) HandleBuild(*p, b);
  } else if (m.type == "sel") {
    proto::Select s;
    if (proto::Decode(m.j, s)) p->held = s.slot;
  } else if (m.type == "thr") {  // throw the held stack (G)
    ThrowHeld(*p);
  } else if (m.type == "vote") {
    proto::Vote v;
    if (proto::Decode(m.j, v)) HandleVote(p->id, v.yes);
  } else if (m.type == "tut") {  // training room: the tutorial reached step s
    auto it = m.j.find("s");
    if (it != m.j.end() && it->is_number_integer()) HandleTutorial(*p, it->get<int>());
  } else if (m.type == "give" && testMode_) {
    auto it = m.j.find("i");
    auto nt = m.j.find("n");
    if (it != m.j.end() && nt != m.j.end() && it->is_number_integer() && nt->is_number_integer()) {
      int item = it->get<int>(), n = nt->get<int>();
      if (item > ItemNone && item < ItemCount && n > 0 && n <= 64) AddItem(*p, item, n);
    }
  } else if (m.type == "tp" && testMode_) {  // test mode: teleport (also used to test fall damage)
    auto it = m.j.find("p");
    if (it != m.j.end() && it->is_array() && it->size() == 3 && p->alive) {
      V3 to{(*it)[0].get<float>(), (*it)[1].get<float>(), (*it)[2].get<float>()};
      if (Finite(to)) {
        proto::EventMsg e;
        e.kind = proto::EventKind::Warp;
        e.a = p->id;
        e.p = p->move.pos;
        e.q = to;
        p->move.pos = to;
        p->move.vel = {0, 0, 0};
        p->move.onGround = false;
        p->fallStartY = to.y;
        Event(e);
      }
    }
  } else if (m.type == "gas" && testMode_) {  // test mode: release the gas now, or make it rise now
    if (!gasActive_) ReleaseGas(p->id);
    else gasTimer_ = 0;
  } else if (m.type == "ping") {
    proto::Ping pi;
    if (proto::Decode(m.j, pi)) {
      proto::Pong po;
      po.clientMs = pi.clientMs;
      po.tick = tick_;
      net_.send(id, proto::Encode(po));
    }
  }
}

void GameServer::HandleHello(ServerPlayer& p, const proto::Hello& h) {
  if (p.joined) return;
  if (h.version != kProtocolVersion) {
    proto::Reject r;
    r.why = "The game was updated - reload the page (server protocol " + std::to_string(kProtocolVersion) + ")";
    r.code = "version";
    net_.send(p.id, proto::Encode(r));
    net_.close(p.id);
    return;
  }
  if (!MakeRoomForHuman()) {
    proto::Reject r;
    r.why = "This room is full (" + std::to_string(kMaxPlayers) + " players)";
    r.code = "full";
    net_.send(p.id, proto::Encode(r));
    net_.close(p.id);
    return;
  }
  const bool startTraining = h.mode == proto::JoinMode::Training && PlayerCount() == 0 && !training_;
  if (startTraining) StartTraining();
  Join(p, h.name, h.look, false);
}

// Common join for humans and bots: color slot, pillar or spectator, roster message, welcome (humans only).
void GameServer::Join(ServerPlayer& p, const std::string& name, const Look& look, bool bot) {
  // Lowest free color slot: first player gets color 1, second color 2, ...
  bool used[kMaxPlayers] = {};
  for (const auto& kv : players_)
    if (kv.second.joined && kv.second.slot >= 0 && kv.second.slot < kMaxPlayers) used[kv.second.slot] = true;
  int slot = 0;
  for (int i = 0; i < kMaxPlayers; ++i)
    if (!used[i]) { slot = i; break; }
  p.joined = true;
  p.slot = slot;
  p.name = name;
  p.look = look;
  p.bot = bot;
  // Warm-up and countdown: straight onto a free pillar. A live round: spectate until the next round.
  bool play = state_ == proto::RoundState::Warmup || state_ == proto::RoundState::Countdown;
  if (play) {
    p.inRound = true;
    SpawnOnPillar(p, FreePillar());
    p.spawnProtect = 0;
    if (training_) PlaceTraining(p);
  } else {
    p.inRound = false;
    p.alive = false;
    p.deadTime = 100;
    p.move = MoveState{};
    p.move.pos = {0, -50, 0};  // hidden
  }

  // everyone else learns the new player's name and look first
  const std::string info = proto::Encode(InfoOf(p));
  for (const auto& kv : players_)
    if (kv.second.joined && !kv.second.bot && kv.first != p.id) net_.send(kv.first, info);

  if (!bot) {
    proto::Welcome w;
    w.id = p.id;
    w.slot = slot;
    world_.CollectChanges(base_, w.blocks);
    w.spawn = p.alive ? p.move.pos : V3{0, 30, 45};
    w.alive = p.alive;
    w.room = room_;
    w.priv = private_;
    for (const auto& kv : players_)
      if (kv.second.joined) w.roster.push_back(InfoOf(kv.second));
    net_.send(p.id, proto::Encode(w));
  }

  proto::EventMsg e;
  e.kind = proto::EventKind::Join;
  e.a = p.id;
  e.b = slot;
  Event(e);
  if (play && state_ == proto::RoundState::Warmup && !training_) GiveRandomItem(p);
  if (!bot) {
    std::printf("[room %s] %s joined (id %d, %s), %d humans + %d bots\n", room_.c_str(), p.name.c_str(), p.id,
                play ? "on a pillar" : "spectating", HumanCount(), BotCount());
    std::fflush(stdout);
  }
}

void GameServer::HandleInputs(ServerPlayer& p, const proto::Inputs& m) {
  for (const auto& in : m.list) {
    if (in.seq <= p.lastSeq) continue;                       // duplicate / old
    if (!p.inputs.empty() && in.seq <= p.inputs.back().seq) continue;
    p.inputs.push_back(in);
  }
  while (p.inputs.size() > 30) p.inputs.pop_front();          // bound memory if a client floods
}


void GameServer::SpawnOnPillar(ServerPlayer& p, int pillar) {
  p.pillar = pillar;
  p.move = MoveState{};
  p.move.pos = World::SpawnPoint(pillar);
  p.move.onGround = true;
  p.fallStartY = p.move.pos.y;
  p.yaw = World::YawToCenter(p.move.pos);
  p.pitch = 0;
  p.hp = kMaxHealth;
  p.alive = true;
  p.respawnTimer = 0;
  p.deadTime = 0;
  p.spawnProtect = kSpawnProtection;
  for (auto& sl : p.inv) sl = InvSlot{};
  p.inv[0] = {ItemShovel, 1};  // everyone has a shovel to dig with
  for (auto& b : p.buffs) b = 0;
  p.useCd = p.buildCd = p.digCd = 0;
  p.gasTick = 0;
  p.lastAttacker = -1;
  p.lastAttackerAge = 1e9f;
  p.ctl = proto::CtlNormal;
  p.ctlTime = 0;
  p.rideBubble = -1;
  p.grabbed = 0;
  p.inputs.clear();
  proto::EventMsg e;
  e.kind = proto::EventKind::Spawn;
  e.a = p.id;
  e.p = p.move.pos;
  Event(e);
}

void GameServer::SimulatePlayers() {
  const bool frozen = state_ == proto::RoundState::Countdown;
  for (auto& kv : players_) {
    ServerPlayer& p = kv.second;
    if (!p.joined) continue;
    p.msgWindow += kTickDt;
    if (p.msgWindow >= 1.0f) { p.msgWindow = 0; p.msgCount = 0; }

    // timers
    auto dec = [](float& v) { v = std::max(0.0f, v - kTickDt); };
    dec(p.useCd); dec(p.buildCd); dec(p.digCd); dec(p.spawnProtect);
    for (auto& b : p.buffs) dec(b);
    p.lastAttackerAge += kTickDt;

    if (!p.alive) {
      // consume inputs so the client's acknowledgement keeps moving
      while (!p.inputs.empty()) { p.lastSeq = p.inputs.front().seq; p.inputs.pop_front(); }
      p.deadTime += kTickDt;
      if (p.deadTime > kCorpseTime && p.move.pos.y > -40) p.move.pos = {0, -50, 0};  // corpse disappears
      if (state_ == proto::RoundState::Warmup && p.inRound) {
        p.respawnTimer -= kTickDt;
        if (p.respawnTimer <= 0) {
          SpawnOnPillar(p, training_ ? 0 : FreePillar());
          if (training_) PlaceTraining(p);  // the tutorial client re-sends its step to get the items back
          else GiveRandomItem(p);
        }
      }
      continue;
    }

    RescueTraining(p);
    UpdateCtl(p);
    const MoveMods mods = ModsFor(p, frozen);
    auto step = [&](const PlayerInput& in) {
      if (p.ctl == proto::CtlBubble) {
        // riding a bubble: the bubble moves you (SimulateBubbles); jump climbs out after a moment
        if ((in.buttons & BtnJump) && p.ctlTime > 0.4f)
          for (auto& b : bubbles_)
            if (b.id == p.rideBubble) {
              PopBubble(b);
              p.move.vel.y = kJumpSpeed * 0.8f;
              break;
            }
        return;
      }
      bool wasGround = p.move.onGround;
      const float vyBefore = p.move.vel.y;
      StepPlayer(p.move, in, world_, kTickDt, mods);
      if (mods.pogo) p.fallStartY = p.move.pos.y;  // the pogo stick takes every landing
      if (p.move.onGround) {
        p.lastGround = p.move.pos;
        if (!wasGround) {
          float fall = p.fallStartY - p.move.pos.y;
          if (-vyBefore > kHardLandingStagger && p.ctl == proto::CtlNormal) { p.ctl = proto::CtlStagger; p.ctlTime = 0; }
          if (fall > kSafeFall && mods.maxFall <= 0) {
            int dmg = int(std::lround((fall - kSafeFall) * kFallDamagePerBlock));
            int credit = (p.lastAttacker >= 0 && p.lastAttackerAge < 8.0f) ? p.lastAttacker : -1;
            Damage(p, credit, dmg, proto::kCauseFall, p.move.pos, V3{0, 0, 0});
          }
        }
        p.fallStartY = p.move.pos.y;
      } else if (mods.maxFall > 0) {
        p.fallStartY = p.move.pos.y;  // feather: falls never hurt
      } else {
        p.fallStartY = std::max(p.fallStartY, p.move.pos.y);
      }
    };

    // One input per tick; catch up a little when a backlog builds.
    int n = p.inputs.size() > 4 ? 2 : 1;
    bool stepped = false;
    for (int i = 0; i < n && !p.inputs.empty() && p.alive; ++i) {
      PlayerInput in = p.inputs.front();
      p.inputs.pop_front();
      p.yaw = in.yaw;
      p.pitch = in.pitch;
      step(in);
      p.lastSeq = in.seq;
      stepped = true;
    }
    if (stepped) p.starve = 0;
    else if (++p.starve > 6 && p.alive) {
      // client stalled (e.g. background tab): keep gravity and knockback running
      PlayerInput idle;
      idle.yaw = p.yaw;
      step(idle);
    }

    if (p.alive) CheckAirbag(p);
    // first goal of a match: being above the gas when its first rise ends
    if (p.alive && p.inRound && !p.survivedGas && gasActive_ && gasLevel_ > kGasStartY + kGasStep - 0.2f &&
        state_ == proto::RoundState::Live && p.move.pos.y + kEyeHeight > gasLevel_ + 0.5f) {
      p.survivedGas = true;
      proto::EventMsg e;
      e.kind = proto::EventKind::Milestone;
      e.a = p.id;
      e.n = 1;
      Event(e);
    }

    // toxic gas hurts while your head is inside it
    if (p.alive && gasActive_ && p.move.pos.y + kEyeHeight < gasLevel_) {
      p.gasTick += kTickDt;
      if (p.gasTick >= kGasDamageTick) {
        p.gasTick = 0;
        Damage(p, -1, kGasDamage, proto::kCauseGas, p.move.pos + V3{0, kEyeHeight, 0}, V3{0, 0, 0});
      }
    } else {
      p.gasTick = 0;
    }

    if (p.alive && p.inRound && state_ == proto::RoundState::Live) p.aliveT += kTickDt;
    if (p.alive && p.move.pos.y < kVoidY) {
      int killer = (p.lastAttacker >= 0 && p.lastAttackerAge < 8.0f) ? p.lastAttacker : -1;
      Kill(p, killer, proto::kCauseVoid);
    }
  }
}

void GameServer::SendSnapshots() {
  proto::Snapshot s;
  s.tick = tick_;
  for (const auto& kv : players_) {
    const ServerPlayer& p = kv.second;
    if (!p.joined) continue;
    proto::PlayerSnap ps;
    ps.id = p.id; ps.slot = p.slot; ps.hp = p.hp; ps.held = p.HeldItem(); ps.kills = p.kills;
    ps.deaths = p.deaths; ps.wins = p.wins; ps.buffs = int(p.BuffBits());
    ps.alive = p.alive; ps.onGround = p.move.onGround; ps.pos = p.move.pos; ps.vel = p.move.vel;
    ps.yaw = p.yaw; ps.pitch = p.pitch;
    ps.ctl = p.ctl; ps.grabbed = p.grabbed;
    s.players.push_back(ps);
  }
  for (const auto& g : projectiles_) s.projectiles.push_back({g.id, g.kind, g.pos});
  for (const auto& b : bubbles_) {
    proto::EntitySnap e;
    e.id = b.id; e.kind = proto::EntBubble; e.pos = b.pos; e.r = kBubbleRadius; e.t = kBubbleLife - b.age; e.a = b.rider;
    s.entities.push_back(e);
  }
  for (const auto& sp : slime_) {
    proto::EntitySnap e;
    e.id = sp.id; e.kind = proto::EntSlime; e.pos = sp.pos; e.r = kSlimeRadius; e.t = sp.left;
    s.entities.push_back(e);
  }
  for (const auto& f : fields_) {
    proto::EntitySnap e;
    e.id = f.id; e.kind = proto::EntField; e.pos = f.pos; e.r = kOrbRadius; e.t = f.left; e.a = f.owner;
    s.entities.push_back(e);
  }
  for (const auto& d : drops_) {
    proto::EntitySnap e;
    e.id = d.id; e.kind = proto::EntDrop; e.pos = d.pos; e.a = d.item; e.r = float(d.count); e.t = kDropLife - d.age;
    s.entities.push_back(e);
  }
  for (const auto& f : falling_) {
    proto::EntitySnap e;
    e.id = f.id; e.kind = proto::EntFalling; e.pos = {0, f.off, 0}; e.t = f.hold; e.a = f.anchors;
    s.entities.push_back(e);
  }
  s.round.state = int(state_);
  s.round.round = roundNo_;
  s.round.alive = AliveInRound();
  s.round.winner = lastWinner_;
  s.round.timeLeft = state_ == proto::RoundState::Live ? std::max(0.0f, cfg_.roundMax - roundTime_) : stateTimer_;
  s.round.gasWarn = (state_ == proto::RoundState::Live && !gasActive_ && !training_)
                        ? std::max(0.0f, cfg_.gatherTime + cfg_.gasWarning - roundTime_) : -1.0f;
  s.round.phase = gasActive_ ? proto::PhaseGas
                  : (state_ == proto::RoundState::Live && roundTime_ >= cfg_.gatherTime) ? proto::PhaseWarning
                                                                                          : proto::PhaseGather;
  s.round.nextItem = (state_ == proto::RoundState::Live || state_ == proto::RoundState::Warmup) ? itemTimer_ : 0;
  s.round.gas = gasActive_;
  s.round.gasLevel = gasLevel_;
  s.round.gasNextRise = !gasActive_ ? 0 : (gasTarget_ >= kGasMaxY ? -1.0f : gasTimer_);  // -1: the gas reached its top
  s.round.voteLeft = voteOpen_ ? voteTimeLeft_ : 0;
  s.round.voteYes = 0;
  s.round.voteNo = 0;
  s.round.voteNeed = 0;
  s.round.voteCaller = -1;
  if (voteOpen_) {
    int humans = HumanCount();
    s.round.voteNeed = humans / 2 + 1;
    for (const auto& kv : voteMap_) {
      if (kv.second == 1) ++s.round.voteYes;
      else if (kv.second == 0) ++s.round.voteNo;
    }
    s.round.voteCaller = voteCaller_;
  }
  for (const auto& kv : players_) {
    const ServerPlayer& p = kv.second;
    if (!p.joined || p.bot) continue;
    s.ack = p.lastSeq;
    for (int i = 0; i < kInvSlots; ++i) s.me.inv[i] = p.inv[i];
    for (int i = 0; i < BuffCount; ++i) s.me.buffLeft[i] = p.buffs[i];
    s.me.respawnIn = (!p.alive && state_ == proto::RoundState::Warmup && p.inRound) ? std::max(0.0f, p.respawnTimer) : 0;
    auto it = voteMap_.find(p.id);  // what this player voted in the open vote (-1 not voted / 0 no / 1 yes)
    s.me.myVote = (it != voteMap_.end()) ? it->second : -1;
    net_.send(p.id, proto::Encode(s));
  }
}

void GameServer::Tick() {
  ++tick_;
  UpdateRound();
  UpdateBots();
  SimulatePlayers();
  SimulateBubbles();
  SimulateProjectiles();
  SimulateFields();
  SimulateFalling();
  SimulateCushions();
  SimulateDrops();
  if (tick_ % kTicksPerSnapshot == 0) SendSnapshots();
}

}  // namespace bf
