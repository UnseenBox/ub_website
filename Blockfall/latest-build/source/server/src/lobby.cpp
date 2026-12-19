#include "lobby.h"
#include <cctype>
#include <algorithm>
#include <cstdio>
#include <nlohmann/json.hpp>

namespace bf {

Lobby::Lobby(Net net, bool testMode, bool botsEnabled, int botTarget)
    : net_(std::move(net)), testMode_(testMode), botsEnabled_(botsEnabled), botTarget_(botTarget), rng_(std::random_device{}()) {}

int Lobby::HumanCount() const {
  int n = 0;
  for (const auto& kv : rooms_) n += kv.second->game->HumanCount();
  return n;
}

std::string Lobby::NewCode() {
  static const char kAlphabet[] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";  // no 0/O, 1/I
  for (;;) {
    std::string c;
    for (int i = 0; i < 5; ++i) c += kAlphabet[std::uniform_int_distribution<int>(0, 31)(rng_)];
    if (!rooms_.count(c)) return c;
  }
}

Lobby::Room* Lobby::CreateRoom(bool priv, bool bots) {
  auto room = std::make_unique<Room>();
  Room* r = room.get();
  r->code = NewCode();
  r->priv = priv;
  r->game = std::make_unique<GameServer>(GameServer::Net{
      [this, r](int pid, const std::string& s) {
        auto it = r->pidToConn.find(pid);
        if (it != r->pidToConn.end()) net_.send(it->second, s);
      },
      [this, r](const std::string& s) {
        for (const auto& kv : r->pidToConn) net_.send(kv.second, s);
      },
      [this, r](int pid) {
        auto it = r->pidToConn.find(pid);
        if (it != r->pidToConn.end()) net_.close(it->second);
      },
  });
  r->game->SetTestMode(testMode_);
  r->game->SetBotTarget(botTarget_);
  r->game->SetRoom(r->code, priv, bots && botsEnabled_);
  rooms_[r->code] = std::move(room);
  std::printf("[lobby] room %s opened (%s, bots %s), %zu rooms\n", r->code.c_str(), priv ? "private" : "public",
              (bots && botsEnabled_) ? "on" : "off", rooms_.size());
  std::fflush(stdout);
  return r;
}

// The public room with the most humans that still has space for one more human.
Lobby::Room* Lobby::FindQuickRoom() {
  Room* best = nullptr;
  int bestHumans = 0;
  for (auto& kv : rooms_) {
    Room* r = kv.second.get();
    int h = r->game->HumanCount();
    if (r->priv || h <= 0 || h >= kMaxPlayers) continue;
    if (h > bestHumans) { best = r; bestHumans = h; }
  }
  return best;
}

std::string Lobby::RoomList() const {
  struct Row { const Room* r; int humans; };
  std::vector<Row> rows;
  for (const auto& kv : rooms_) {
    const Room* r = kv.second.get();
    int h = r->game->HumanCount();
    if (r->priv || h <= 0 || h >= kMaxPlayers) continue;
    rows.push_back({r, h});
  }
  std::sort(rows.begin(), rows.end(), [](const Row& a, const Row& b) {
    return a.humans != b.humans ? a.humans > b.humans : a.r->code < b.r->code;
  });
  if (rows.size() > 50) rows.resize(50);
  nlohmann::json list = nlohmann::json::array();
  for (const Row& w : rows) {
    const GameServer& g = *w.r->game;
    list.push_back({{"c", w.r->code}, {"n", g.HostName()}, {"h", w.humans}, {"b", g.BotCount()},
                    {"s", g.RoundStateInt()}, {"t", int(g.RoundTime())}, {"al", g.AliveCount()}});
  }
  return nlohmann::json({{"t", "rooms"}, {"mx", kMaxPlayers}, {"r", std::move(list)}}).dump();
}

void Lobby::Reject(int conn, const std::string& why, const std::string& code) {
  proto::Reject r;
  r.why = why;
  r.code = code;
  net_.send(conn, proto::Encode(r));
  net_.close(conn);
}

int Lobby::OnConnect() {
  int id = nextConn_++;
  conns_[id] = Conn{};
  return id;
}

void Lobby::OnMessage(int conn, const std::string& text) {
  auto it = conns_.find(conn);
  if (it == conns_.end()) return;
  Conn& c = it->second;
  if (c.room) {
    c.room->game->OnMessage(c.pid, text);
    return;
  }
  // Not in a room yet: the first message must be a hello that says where to go.
  proto::Parsed m = proto::Parse(text);
  if (m.ok && m.type == "rooms") {     // the menu's room browser: answer and hang up
    net_.send(conn, RoomList());
    net_.close(conn);
    return;
  }
  if (!m.ok || m.type != "hello") return;
  proto::Hello h;
  if (!proto::Decode(m.j, h)) return;
  if (h.version != kProtocolVersion) {
    Reject(conn, "The game was updated - reload the page (server protocol " + std::to_string(kProtocolVersion) + ")",
           "version");
    return;
  }
  Room* room = nullptr;
  bool fresh = false;
  if (h.mode == proto::JoinMode::Join) {
    std::string code;
    for (char ch : h.code)
      if (std::isalnum((unsigned char)ch)) code += char(std::toupper((unsigned char)ch));
    auto r = rooms_.find(code);
    if (r == rooms_.end()) {
      Reject(conn, "Room " + code + " was not found. It may have closed.", "notfound");
      return;
    }
    room = r->second.get();
    if (room->game->HumanCount() >= kMaxPlayers) {
      Reject(conn, "Room " + code + " is full.", "full");
      return;
    }
  } else if (h.mode == proto::JoinMode::Quick) {
    room = FindQuickRoom();
  }
  if (!room) {
    if (int(rooms_.size()) >= kMaxRooms) {
      Reject(conn, "The server is busy right now. Please try again in a minute.", "busy");
      return;
    }
    bool create = h.mode == proto::JoinMode::Create || h.mode == proto::JoinMode::Training;
    room = CreateRoom(create && !h.pub, create ? h.bots : true);
    fresh = true;
  }
  c.room = room;
  c.pid = room->game->OnConnect();
  room->pidToConn[c.pid] = conn;
  room->game->OnMessage(c.pid, text);   // the room handles the hello: welcome, pillar, roster
  if (fresh) room->game->BalanceBots(); // a new room starts with its bots right away
}

void Lobby::OnDisconnect(int conn) {
  auto it = conns_.find(conn);
  if (it == conns_.end()) return;
  Conn c = it->second;
  conns_.erase(it);
  if (!c.room) return;
  c.room->pidToConn.erase(c.pid);
  c.room->game->OnDisconnect(c.pid);
}

void Lobby::Tick() {
  for (auto it = rooms_.begin(); it != rooms_.end();) {
    Room& r = *it->second;
    r.game->Tick();
    r.emptyFor = r.pidToConn.empty() ? r.emptyFor + kTickDt : 0.0f;
    if (r.emptyFor > 1.0f) {
      std::printf("[lobby] room %s closed (empty), %zu rooms left\n", r.code.c_str(), rooms_.size() - 1);
      std::fflush(stdout);
      it = rooms_.erase(it);
    } else {
      ++it;
    }
  }
}

}  // namespace bf
