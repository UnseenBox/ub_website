#include "protocol.h"
#include <cmath>

namespace bf::proto {

namespace {
// Rounded floats keep messages short.
double R3(float v) { return std::round(double(v) * 1000.0) / 1000.0; }
double R4(float v) { return std::round(double(v) * 10000.0) / 10000.0; }
json Vj(const V3& v) { return json::array({R3(v.x), R3(v.y), R3(v.z)}); }
json Cj(const CellPos& c) { return json::array({c.x, c.y, c.z}); }

// Non-throwing field access (the client is built without exceptions).
bool GetNum(const json& j, const char* k, double& out) {
  auto it = j.find(k);
  if (it == j.end() || !it->is_number()) return false;
  out = it->get<double>();
  return std::isfinite(out);
}
template <class T> bool GetT(const json& j, const char* k, T& out) {
  double d;
  if (!GetNum(j, k, d)) return false;
  out = T(d);
  return true;
}
bool ArrNum(const json& a, size_t i, double& out) {
  if (!a.is_array() || a.size() <= i || !a[i].is_number()) return false;
  out = a[i].get<double>();
  return std::isfinite(out);
}
bool ToV3(const json& a, V3& v) {
  double x, y, z;
  if (!ArrNum(a, 0, x) || !ArrNum(a, 1, y) || !ArrNum(a, 2, z)) return false;
  v = {float(x), float(y), float(z)};
  return true;
}
bool ToCell(const json& a, CellPos& c) {
  double x, y, z;
  if (!ArrNum(a, 0, x) || !ArrNum(a, 1, y) || !ArrNum(a, 2, z)) return false;
  if (std::fabs(x) > 1e6 || std::fabs(y) > 1e6 || std::fabs(z) > 1e6) return false;
  c = {int(x), int(y), int(z)};
  return true;
}
bool GetV3(const json& j, const char* k, V3& v) {
  auto it = j.find(k);
  return it != j.end() && ToV3(*it, v);
}
bool GetCell(const json& j, const char* k, CellPos& c) {
  auto it = j.find(k);
  return it != j.end() && ToCell(*it, c);
}
std::string Dump(const json& j) { return j.dump(-1, ' ', false, json::error_handler_t::replace); }
json LookJ(const Look& l) {
  json a = json::array();
  for (int i = 0; i < LookPartCount; ++i) a.push_back(int(l.part[i]));
  return a;
}
Look ToLook(const json& j, const char* k) {
  int v[LookPartCount] = {0};
  int n = 0;
  auto it = j.find(k);
  if (it != j.end() && it->is_array())
    for (; n < LookPartCount && size_t(n) < it->size(); ++n) {
      double d;
      v[n] = ArrNum(*it, size_t(n), d) ? int(d) : 0;
    }
  return SanitizeLook(v, n);
}
std::string GetStr(const json& j, const char* k, size_t maxLen) {
  auto it = j.find(k);
  if (it == j.end() || !it->is_string()) return {};
  std::string s = it->get<std::string>();
  if (s.size() > maxLen) s.resize(maxLen);
  return s;
}
json InfoJ(const PlayerInfo& p) {
  return {{"id", p.id}, {"s", p.slot}, {"nm", p.name}, {"lk", LookJ(p.look)}, {"bot", p.bot ? 1 : 0}};
}
bool FromInfo(const json& o, PlayerInfo& p) {
  if (!o.is_object() || !GetT(o, "id", p.id)) return false;
  GetT(o, "s", p.slot);
  p.name = SanitizeName(GetStr(o, "nm", 64));
  p.look = ToLook(o, "lk");
  int b = 0;
  GetT(o, "bot", b);
  p.bot = b != 0;
  return true;
}
}  // namespace

// ---------- encode ----------
std::string Encode(const Hello& m) {
  return Dump({{"t", "hello"}, {"v", m.version}, {"nm", m.name}, {"lk", LookJ(m.look)}, {"m", int(m.mode)},
               {"c", m.code}, {"bt", m.bots ? 1 : 0}, {"pb", m.pub ? 1 : 0}});
}

std::string Encode(const Inputs& m) {
  json arr = json::array();
  for (const auto& in : m.list)
    arr.push_back(json::array({in.seq, int(in.moveF), int(in.moveR), int(in.buttons), R4(in.yaw), R4(in.pitch)}));
  return Dump({{"t", "in"}, {"i", std::move(arr)}});
}
std::string Encode(const Use& m) {
  return Dump({{"t", "use"}, {"s", m.slot}, {"y", R4(m.yaw)}, {"p", R4(m.pitch)}});
}
std::string Encode(const Build& m) { return Dump({{"t", "bld"}, {"pl", m.place ? 1 : 0}, {"c", Cj(m.cell)}}); }
std::string Encode(const Select& m) { return Dump({{"t", "sel"}, {"s", m.slot}}); }
std::string Encode(const Ping& m) { return Dump({{"t", "ping"}, {"c", m.clientMs}}); }
std::string Encode(const Vote& m) { return Dump({{"t", "vote"}, {"y", m.yes ? 1 : 0}}); }

std::string Encode(const Welcome& m) {
  json b = json::array();
  for (const auto& c : m.blocks) b.push_back(json::array({c.cell.x, c.cell.y, c.cell.z, int(c.value)}));
  json ps = json::array();
  for (const auto& p : m.roster) ps.push_back(InfoJ(p));
  return Dump({{"t", "welcome"}, {"v", m.version}, {"id", m.id}, {"slot", m.slot}, {"tr", m.tickRate},
               {"sr", m.snapRate}, {"mp", m.maxPlayers}, {"b", std::move(b)}, {"p", Vj(m.spawn)},
               {"a", m.alive ? 1 : 0}, {"rm", m.room}, {"pv", m.priv ? 1 : 0}, {"ps", std::move(ps)}});
}
std::string Encode(const PlayerInfo& m) {
  json j = InfoJ(m);
  j["t"] = "pi";
  return Dump(j);
}
std::string Encode(const Reject& m) { return Dump({{"t", "reject"}, {"why", m.why}, {"c", m.code}}); }

std::string Encode(const Snapshot& m) {
  json pl = json::array();
  for (const auto& p : m.players)
    pl.push_back({{"id", p.id}, {"s", p.slot}, {"hp", p.hp}, {"h", p.held}, {"k", p.kills}, {"d", p.deaths},
                  {"w", p.wins}, {"a", p.alive ? 1 : 0}, {"g", p.onGround ? 1 : 0}, {"p", Vj(p.pos)},
                  {"v", Vj(p.vel)}, {"y", R4(p.yaw)}, {"pt", R4(p.pitch)}, {"bf", p.buffs}, {"ct", p.ctl},
                  {"gb", p.grabbed}});
  json gr = json::array();
  for (const auto& g : m.projectiles) gr.push_back({{"id", g.id}, {"k", g.kind}, {"p", Vj(g.pos)}});
  json en = json::array();
  for (const auto& e : m.entities)
    en.push_back({{"id", e.id}, {"k", e.kind}, {"p", Vj(e.pos)}, {"r", R3(e.r)}, {"t", R3(e.t)}, {"a", e.a}});
  json inv = json::array();
  for (const auto& sl : m.me.inv) inv.push_back(json::array({sl.item, sl.count}));
  json bt = json::array();
  for (float t : m.me.buffLeft) bt.push_back(R3(t));
  json me = {{"inv", std::move(inv)}, {"bt", std::move(bt)}, {"ri", R3(m.me.respawnIn)}, {"mv", m.me.myVote}};
  json rd = {{"s", m.round.state}, {"t", R3(m.round.timeLeft)}, {"n", m.round.round},
             {"ni", R3(m.round.nextItem)}, {"al", m.round.alive}, {"wn", m.round.winner},
             {"ga", m.round.gas ? 1 : 0}, {"gy", R3(m.round.gasLevel)}, {"gt", R3(m.round.gasNextRise)},
             {"vs", R3(m.round.voteLeft)}, {"vy", m.round.voteYes}, {"vn", m.round.voteNo},
             {"vq", m.round.voteNeed}, {"vc", m.round.voteCaller}, {"gw", R3(m.round.gasWarn)},
             {"ph", m.round.phase}};
  return Dump({{"t", "snap"}, {"tk", m.tick}, {"ack", m.ack}, {"pl", std::move(pl)}, {"gr", std::move(gr)},
               {"en", std::move(en)}, {"me", std::move(me)}, {"rd", std::move(rd)}});
}
std::string Encode(const Reset&) { return Dump({{"t", "reset"}}); }
std::string Encode(const BlockChange& m) { return Dump({{"t", "blk"}, {"c", Cj(m.cell)}, {"v", m.value}}); }
static json CellList(const std::vector<CellChange>& l) {
  json c = json::array();
  for (const auto& x : l) c.push_back(json::array({x.cell.x, x.cell.y, x.cell.z, int(x.value)}));
  return c;
}
static void ReadCellList(const json& j, std::vector<CellChange>& out) {
  out.clear();
  auto it = j.find("c");
  if (it == j.end() || !it->is_array() || it->size() > 20000) return;
  for (const auto& a : *it) {
    CellPos c;
    double v;
    if (ToCell(a, c) && ArrNum(a, 3, v) && v >= 0 && v < 256) out.push_back({c, uint8_t(v)});
  }
}
std::string Encode(const BlockBatch& m) { return Dump({{"t", "blks"}, {"c", CellList(m.list)}}); }
std::string Encode(const FallStart& m) { return Dump({{"t", "fall"}, {"id", m.id}, {"c", CellList(m.cells)}}); }
bool Decode(const json& j, BlockBatch& m) { ReadCellList(j, m.list); return true; }
bool Decode(const json& j, FallStart& m) { GetT(j, "id", m.id); ReadCellList(j, m.cells); return !m.cells.empty(); }
std::string Encode(const EventMsg& m) {
  return Dump({{"t", "ev"}, {"e", int(m.kind)}, {"a", m.a}, {"b", m.b}, {"n", m.n}, {"w", m.w}, {"p", Vj(m.p)},
               {"q", Vj(m.q)}});
}
std::string Encode(const Pong& m) { return Dump({{"t", "pong"}, {"c", m.clientMs}, {"tk", m.tick}}); }

// ---------- parse / decode ----------
Parsed Parse(const std::string& text) {
  Parsed r;
  if (text.size() > 2 * 1024 * 1024) return r;
  r.j = json::parse(text, nullptr, false);
  if (r.j.is_discarded() || !r.j.is_object()) return r;
  auto it = r.j.find("t");
  if (it == r.j.end() || !it->is_string()) return r;
  r.type = it->get<std::string>();
  r.ok = true;
  return r;
}

bool Decode(const json& j, Hello& m) {
  if (!GetT(j, "v", m.version)) return false;
  m.name = SanitizeName(GetStr(j, "nm", 64));
  m.look = ToLook(j, "lk");
  int mode = 0, bots = 1;
  GetT(j, "m", mode);
  m.mode = (mode == 1) ? JoinMode::Create : (mode == 2 ? JoinMode::Join : (mode == 3 ? JoinMode::Training : JoinMode::Quick));
  m.code = GetStr(j, "c", 16);
  GetT(j, "bt", bots);
  m.bots = bots != 0;
  int pub = 0;
  GetT(j, "pb", pub);
  m.pub = pub != 0;
  return true;
}

bool Decode(const json& j, Inputs& m) {
  m.list.clear();
  auto it = j.find("i");
  if (it == j.end() || !it->is_array() || it->size() > 64) return false;
  for (const auto& a : *it) {
    double v[6];
    for (int k = 0; k < 6; ++k)
      if (!ArrNum(a, size_t(k), v[k])) return false;
    PlayerInput in;
    in.seq = uint32_t(v[0]);
    in.moveF = int8_t(v[1] > 0 ? 1 : (v[1] < 0 ? -1 : 0));
    in.moveR = int8_t(v[2] > 0 ? 1 : (v[2] < 0 ? -1 : 0));
    in.buttons = uint8_t(int(v[3]) & 3);
    in.yaw = float(std::fmod(v[4], 2.0 * kPi));
    in.pitch = float(std::fmax(-1.55, std::fmin(1.55, v[5])));
    m.list.push_back(in);
  }
  return true;
}
bool Decode(const json& j, Use& m) {
  if (!GetT(j, "s", m.slot) || m.slot < 0 || m.slot >= kInvSlots) return false;
  double y, p;
  if (!GetNum(j, "y", y) || !GetNum(j, "p", p)) return false;
  m.yaw = float(std::fmod(y, 2.0 * kPi));
  m.pitch = float(std::fmax(-1.55, std::fmin(1.55, p)));
  return true;
}
bool Decode(const json& j, Build& m) {
  int pl;
  if (!GetT(j, "pl", pl)) return false;
  m.place = pl != 0;
  return GetCell(j, "c", m.cell);
}
bool Decode(const json& j, Select& m) { return GetT(j, "s", m.slot) && m.slot >= 0 && m.slot < kInvSlots; }
bool Decode(const json& j, Ping& m) { return GetNum(j, "c", m.clientMs); }
bool Decode(const json& j, Vote& m) {
  int y;
  if (!GetT(j, "y", y)) return false;
  m.yes = y != 0;
  return true;
}

bool Decode(const json& j, Welcome& m) {
  if (!GetT(j, "v", m.version) || !GetT(j, "id", m.id) || !GetT(j, "slot", m.slot)) return false;
  GetT(j, "tr", m.tickRate);
  GetT(j, "sr", m.snapRate);
  GetT(j, "mp", m.maxPlayers);
  GetV3(j, "p", m.spawn);
  int a = 1;
  GetT(j, "a", a);
  m.alive = a != 0;
  m.room = GetStr(j, "rm", 16);
  int pv = 0;
  GetT(j, "pv", pv);
  m.priv = pv != 0;
  m.roster.clear();
  auto ps = j.find("ps");
  if (ps != j.end() && ps->is_array())
    for (const auto& o : *ps) {
      PlayerInfo p;
      if (FromInfo(o, p)) m.roster.push_back(p);
    }
  m.blocks.clear();
  auto it = j.find("b");
  if (it != j.end() && it->is_array())
    for (const auto& a : *it) {
      CellPos c;
      double v;
      if (ToCell(a, c) && ArrNum(a, 3, v) && v >= 0 && v < 256) m.blocks.push_back({c, uint8_t(v)});
    }
  return true;
}
bool Decode(const json& j, PlayerInfo& m) { return FromInfo(j, m); }
bool Decode(const json& j, Reject& m) {
  auto it = j.find("why");
  m.why = (it != j.end() && it->is_string()) ? it->get<std::string>() : "rejected";
  m.code = GetStr(j, "c", 32);
  return true;
}
bool Decode(const json& j, Snapshot& m) {
  if (!GetT(j, "tk", m.tick) || !GetT(j, "ack", m.ack)) return false;
  m.players.clear();
  m.projectiles.clear();
  auto pl = j.find("pl");
  if (pl != j.end() && pl->is_array())
    for (const auto& o : *pl) {
      if (!o.is_object()) continue;
      PlayerSnap p;
      int a = 0, g = 0;
      GetT(o, "id", p.id); GetT(o, "s", p.slot); GetT(o, "hp", p.hp); GetT(o, "h", p.held);
      GetT(o, "k", p.kills); GetT(o, "d", p.deaths); GetT(o, "w", p.wins); GetT(o, "a", a); GetT(o, "g", g);
      GetV3(o, "p", p.pos); GetV3(o, "v", p.vel); GetT(o, "y", p.yaw); GetT(o, "pt", p.pitch);
      GetT(o, "bf", p.buffs); GetT(o, "ct", p.ctl); GetT(o, "gb", p.grabbed);
      p.alive = a != 0; p.onGround = g != 0;
      m.players.push_back(p);
    }
  auto gr = j.find("gr");
  if (gr != j.end() && gr->is_array())
    for (const auto& o : *gr) {
      if (!o.is_object()) continue;
      ProjectileSnap g;
      GetT(o, "id", g.id);
      GetT(o, "k", g.kind);
      GetV3(o, "p", g.pos);
      m.projectiles.push_back(g);
    }
  m.entities.clear();
  auto en = j.find("en");
  if (en != j.end() && en->is_array())
    for (const auto& o : *en) {
      if (!o.is_object()) continue;
      EntitySnap e;
      GetT(o, "id", e.id); GetT(o, "k", e.kind); GetV3(o, "p", e.pos); GetT(o, "r", e.r); GetT(o, "t", e.t);
      GetT(o, "a", e.a);
      m.entities.push_back(e);
    }
  auto me = j.find("me");
  if (me != j.end() && me->is_object()) {
    auto inv = me->find("inv");
    if (inv != me->end() && inv->is_array())
      for (size_t i = 0; i < inv->size() && i < size_t(kInvSlots); ++i) {
        double it, c;
        if (ArrNum((*inv)[i], 0, it) && ArrNum((*inv)[i], 1, c)) {
          m.me.inv[i].item = (it >= 0 && it < ItemCount) ? int(it) : ItemNone;
          m.me.inv[i].count = int(c);
        }
      }
    auto bt = me->find("bt");
    if (bt != me->end() && bt->is_array())
      for (size_t i = 0; i < size_t(BuffCount); ++i) {
        double v;
        if (ArrNum(*bt, i, v)) m.me.buffLeft[i] = float(v);
      }
    GetT(*me, "ri", m.me.respawnIn);
    GetT(*me, "mv", m.me.myVote);
  }
  auto rd = j.find("rd");
  if (rd != j.end() && rd->is_object()) {
    GetT(*rd, "s", m.round.state); GetT(*rd, "t", m.round.timeLeft); GetT(*rd, "n", m.round.round);
    GetT(*rd, "ni", m.round.nextItem); GetT(*rd, "al", m.round.alive); GetT(*rd, "wn", m.round.winner);
    int ga = 0;
    GetT(*rd, "ga", ga);
    m.round.gas = ga != 0;
    GetT(*rd, "gy", m.round.gasLevel); GetT(*rd, "gt", m.round.gasNextRise);
    GetT(*rd, "vs", m.round.voteLeft); GetT(*rd, "vy", m.round.voteYes);
    GetT(*rd, "vn", m.round.voteNo); GetT(*rd, "vq", m.round.voteNeed);
    GetT(*rd, "vc", m.round.voteCaller);
    GetT(*rd, "gw", m.round.gasWarn); GetT(*rd, "ph", m.round.phase);
  }
  return true;
}
bool Decode(const json& j, BlockChange& m) { return GetCell(j, "c", m.cell) && GetT(j, "v", m.value); }
bool Decode(const json& j, EventMsg& m) {
  int e;
  if (!GetT(j, "e", e)) return false;
  m.kind = EventKind(e);
  GetT(j, "a", m.a); GetT(j, "b", m.b); GetT(j, "n", m.n); GetT(j, "w", m.w);
  GetV3(j, "p", m.p); GetV3(j, "q", m.q);
  return true;
}
bool Decode(const json& j, Pong& m) { return GetNum(j, "c", m.clientMs) && GetT(j, "tk", m.tick); }

}  // namespace bf::proto
