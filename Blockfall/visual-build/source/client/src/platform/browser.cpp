#include "browser.h"
#include <cstdlib>
#include <cstdio>
#include "cosmetics.h"
#include <emscripten.h>
#include <emscripten/html5.h>

namespace {
float g_dx = 0, g_dy = 0;
bool g_play = false, g_leave = false, g_profile = false;
bf::platform::PlayRequest g_req;
std::string g_name = "Player";
bf::Look g_look;
int g_cos[bf::CosCatCount] = {0, 0, 0, 0, 0, 0, 0};
int g_prevCat = -1, g_prevId = 0;   // shop preview on the menu character

EM_BOOL OnMouseMove(int, const EmscriptenMouseEvent* e, void*) {
  EmscriptenPointerlockChangeEvent pl;
  if (emscripten_get_pointerlock_status(&pl) == EMSCRIPTEN_RESULT_SUCCESS && pl.isActive) {
    // ignore absurd spikes some browsers emit right after locking
    if (e->movementX > -400 && e->movementX < 400 && e->movementY > -400 && e->movementY < 400) {
      g_dx += float(e->movementX);
      g_dy += float(e->movementY);
    }
  }
  return EM_FALSE;
}
}  // namespace

EM_JS(int, js_inner_width, (), { return window.innerWidth | 0; });
EM_JS(int, js_inner_height, (), { return window.innerHeight | 0; });
EM_JS(char*, js_server_url, (), {
  var q = new URLSearchParams(window.location.search).get('server');
  var proto = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
  var host = window.location.host || 'localhost:8081';
  var url = q ? q : (window.BF_SERVER ? window.BF_SERVER : (proto + host + '/ws'));
  return stringToNewUTF8(url);
});
EM_JS(int, js_showcase, (), {
  var v = new URLSearchParams(window.location.search).get('showcase');
  return v === null ? -1 : (v === '1' ? 0 : (parseInt(v, 10) || 0));
});
EM_JS(int, js_player_hosted, (), { return window.bfNetMode === 'p2p' ? 1 : 0; });
EM_JS(int, js_test_mode, (), { return new URLSearchParams(window.location.search).get('autotest') === '1' ? 1 : 0; });
EM_JS(void, js_set_overlay, (const char* state, const char* msg), {
  if (window.bfSetOverlay) window.bfSetOverlay(UTF8ToString(state), UTF8ToString(msg));
});
EM_JS(void, js_room, (const char* code, int priv, int humans, int maxp), {
  if (window.bfOnRoom) window.bfOnRoom(UTF8ToString(code), !!priv, humans, maxp);
});
EM_JS(void, js_left_room, (), { if (window.bfOnLeftRoom) window.bfOnLeftRoom(); });
EM_JS(void, js_sfx, (int id, float vol, float pan), { if (window.bfSfx) window.bfSfx(id, vol, pan); });
EM_JS(void, js_music, (int track), { if (window.bfMusic) window.bfMusic(track); });
EM_JS(void, js_game_event, (const char* name, int n), { if (window.bfGameEvent) window.bfGameEvent(UTF8ToString(name), n); });
EM_JS(void, js_reward, (const char* json), { if (window.bfReward) window.bfReward(JSON.parse(UTF8ToString(json))); });
EM_JS(float, js_mouse_sens, (), {
  var s = window.bfSettings && window.bfSettings.sens;
  return (typeof s === 'number' && s > 0.05 && s < 5) ? s : 1.0;
});

// ---- called from the page
extern "C" EMSCRIPTEN_KEEPALIVE void bf_play(int mode, const char* code, int bots) {
  g_req.mode = mode;
  g_req.code = code ? code : "";
  g_req.bots = (bots & 1) != 0;    // bit 0: bots, bit 1: public room (create)
  g_req.pub = (bots & 2) != 0;
  g_play = true;
}
extern "C" EMSCRIPTEN_KEEPALIVE void bf_leave() { g_leave = true; }
static int g_vote = -1;  // -1 none, 0 no, 1 yes
extern "C" EMSCRIPTEN_KEEPALIVE void bf_vote(int yes) { g_vote = yes ? 1 : 0; }
static int g_cine = -2;  // -2 = not read from the URL yet
extern "C" EMSCRIPTEN_KEEPALIVE void bf_cine(int mode) { g_cine = mode; }
extern "C" EMSCRIPTEN_KEEPALIVE void bf_set_profile(const char* name, int body, int skin, int hair, int hat,
                                                   int shirt, int pants, int shoes) {
  int v[bf::LookPartCount] = {body, skin, hair, hat, shirt, pants, shoes};
  for (int c = 0; c < bf::CosCatCount; ++c) v[bf::kLookBaseParts + c] = g_cos[c];
  g_look = bf::SanitizeLook(v, bf::LookPartCount);
  g_name = bf::SanitizeName(name ? name : "");
  g_profile = true;
}

// equipped shop cosmetics (ids per category, 0 = none); the page calls this before bf_set_profile
extern "C" EMSCRIPTEN_KEEPALIVE void bf_set_cosmetics(int skin, int hat, int face, int back, int wpn, int trail, int tomb) {
  const int v[bf::CosCatCount] = {skin, hat, face, back, wpn, trail, tomb};
  for (int c = 0; c < bf::CosCatCount; ++c) {
    g_cos[c] = (v[c] >= 0 && v[c] < bf::kLookOptions[bf::kLookBaseParts + c]) ? v[c] : 0;
    g_look.part[bf::kLookBaseParts + c] = uint8_t(g_cos[c]);
  }
  g_profile = true;
}
// shop preview: show one item on the menu character (id 0 = stop previewing that category)
extern "C" EMSCRIPTEN_KEEPALIVE void bf_preview(int cat, int id) {
  g_prevCat = (cat >= 0 && cat < bf::CosCatCount && id > 0) ? cat : -1;
  g_prevId = id;
}
// The cosmetic catalog, coin rules and daily challenges as JSON (shared/cosmetics.h is the only source).
static void JsonStr(std::string& o, const char* s) {
  o += '"';
  for (; *s; ++s) {
    if (*s == '"' || *s == '\\') o += '\\';
    o += *s;
  }
  o += '"';
}
extern "C" EMSCRIPTEN_KEEPALIVE const char* bf_catalog() {
  static std::string o;
  if (!o.empty()) return o.c_str();
  char buf[96];
  o = "{\"cats\":[";
  for (int c = 0; c < bf::CosCatCount; ++c) {
    const bf::CosCatInfo& ci = bf::GetCosCat(c);
    if (c) o += ',';
    o += "{\"key\":"; JsonStr(o, ci.key); o += ",\"name\":"; JsonStr(o, ci.name); o += ",\"items\":[";
    for (int i = 0; i < ci.count; ++i) {
      const bf::Cosmetic& m = ci.list[i];
      if (i) o += ',';
      std::snprintf(buf, sizeof(buf), "{\"id\":%d,\"rarity\":%d,\"price\":%d,\"anim\":%d,\"key\":", i + 1, m.rarity,
                    m.price, m.animated ? 1 : 0);
      o += buf; JsonStr(o, m.key); o += ",\"name\":"; JsonStr(o, m.name); o += ",\"desc\":"; JsonStr(o, m.desc); o += '}';
    }
    o += "]}";
  }
  o += "],\"challenges\":[";
  for (int i = 0; i < bf::kChallengeCount; ++i) {
    const bf::Challenge& ch = bf::kChallenges[i];
    if (i) o += ',';
    std::snprintf(buf, sizeof(buf), "{\"stat\":%d,\"target\":%d,\"reward\":%d,\"best\":%d,\"text\":", ch.stat, ch.target,
                  ch.reward, ch.best ? 1 : 0);
    o += buf; JsonStr(o, ch.text); o += '}';
  }
  std::snprintf(buf, sizeof(buf), "],\"daily\":%d,\"tutorialCoins\":%d}", bf::kDailyCount, bf::kCoins.tutorial);
  o += buf;
  return o.c_str();
}

namespace bf::platform {

bool TakePreview(int& cat, int& id) { cat = g_prevCat; id = g_prevId; return cat >= 0; }
void Reward(const std::string& json) { js_reward(json.c_str()); }

bool TakeVoteRequest(bool& yes) {
  if (g_vote < 0) return false;
  yes = g_vote == 1;
  g_vote = -1;
  return true;
}
float MouseSensitivity() { return js_mouse_sens(); }

void Init() {
  emscripten_set_mousemove_callback(EMSCRIPTEN_EVENT_TARGET_DOCUMENT, nullptr, EM_FALSE, OnMouseMove);
}

Vector2 TakeMouseDelta() {
  Vector2 d{g_dx, g_dy};
  g_dx = g_dy = 0;
  return d;
}

bool TestMode() {
  static int mode = -1;
  if (mode < 0) mode = js_test_mode();
  return mode == 1;
}

bool PlayerHosted() { return js_player_hosted() == 1; }

int ShowcaseMode() {
  if (g_cine == -2) g_cine = js_showcase();
  return g_cine;
}

EM_JS(int, js_azerty, (), { return window.bfAzerty ? 1 : 0; });
bool Azerty() { return js_azerty() != 0; }

bool PointerLocked() {
  if (TestMode()) return true;  // automated tests cannot take pointer lock
  EmscriptenPointerlockChangeEvent pl;
  return emscripten_get_pointerlock_status(&pl) == EMSCRIPTEN_RESULT_SUCCESS && pl.isActive;
}

void ViewportSize(int& w, int& h) {
  w = js_inner_width();
  h = js_inner_height();
  if (w < 320) w = 320;
  if (h < 240) h = 240;
}

std::string ServerUrl() {
  char* s = js_server_url();
  std::string r(s);
  free(s);
  return r;
}

bool TakePlayRequest(PlayRequest& out) {
  if (!g_play) return false;
  g_play = false;
  out = g_req;
  return true;
}
bool TakeLeaveRequest() {
  bool l = g_leave;
  g_leave = false;
  return l;
}
bool TakeProfile(std::string& name, Look& look) {
  if (!g_profile) return false;
  g_profile = false;
  name = g_name;
  look = g_look;
  return true;
}

void SetOverlay(const char* state, const char* message) { js_set_overlay(state, message); }
void NotifyRoom(const std::string& code, bool priv, int humans, int maxPlayers) {
  js_room(code.c_str(), priv ? 1 : 0, humans, maxPlayers);
}
void NotifyLeftRoom() { js_left_room(); }
void PlaySfx(int id, float volume, float pan) { js_sfx(id, volume, pan); }
void SetMusic(int track) { js_music(track); }
void GameEvent(const char* name, int n) { js_game_event(name, n); }
double NowMs() { return emscripten_get_now(); }

}  // namespace bf::platform
