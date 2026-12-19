// Blockfall browser client entry point (raylib + Emscripten main loop).
#include <emscripten.h>
#include "game/client_game.h"
#include "platform/browser.h"
#include "raylib.h"

namespace {
bf::ClientGame* g_game = nullptr;
int g_w = 0, g_h = 0;

void Frame() {
  int w, h;
  bf::platform::ViewportSize(w, h);
  if (w != g_w || h != g_h) {
    g_w = w;
    g_h = h;
    SetWindowSize(w, h);
  }
  g_game->Frame(GetFrameTime());
}
}  // namespace

// Test hooks for tests/two_client_test.mjs. They only act when the page was opened with ?autotest=1.
extern "C" EMSCRIPTEN_KEEPALIVE void bf_test_look(float yaw, float pitch) {
  if (g_game && bf::platform::TestMode()) g_game->TestLook(yaw, pitch);
}
extern "C" EMSCRIPTEN_KEEPALIVE void bf_test_send(const char* json) {  // raw test request (server --test)
  if (g_game && bf::platform::TestMode()) g_game->TestSend(json);
}
extern "C" EMSCRIPTEN_KEEPALIVE const char* bf_test_state() {  // read-only, also used for manual checks
  if (!g_game) return "{}";
  return g_game->TestStateJson();
}

int main() {
  bf::platform::ViewportSize(g_w, g_h);
  SetConfigFlags(FLAG_MSAA_4X_HINT);
  SetTraceLogLevel(LOG_WARNING);  // no console spam
  InitWindow(g_w, g_h, "Blockfall");
  SetExitKey(KEY_NULL);           // Escape only releases the mouse (browser default)
  bf::platform::Init();
  static bf::ClientGame game;
  g_game = &game;
  game.Init();
  emscripten_set_main_loop(Frame, 0, 1);
  return 0;
}
