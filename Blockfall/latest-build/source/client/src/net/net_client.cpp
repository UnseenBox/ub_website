#include "net_client.h"
#include <cstring>
#include <emscripten/emscripten.h>
#include <emscripten/websocket.h>

namespace bf::net {

namespace {
NetClient* g_page = nullptr;  // the client using the page transport (there is one)

EM_JS(void, js_page_open, (), { if (window.bfNetOpen) window.bfNetOpen(); });
EM_JS(void, js_page_send, (const char* text), { if (window.bfNetSend) window.bfNetSend(UTF8ToString(text)); });
EM_JS(void, js_page_close, (), { if (window.bfNetClose) window.bfNetClose(); });

EM_BOOL OnOpenCb(int, const EmscriptenWebSocketOpenEvent*, void* ud) {
  static_cast<NetClient*>(ud)->OnOpen();
  return EM_TRUE;
}
EM_BOOL OnCloseCb(int, const EmscriptenWebSocketCloseEvent* e, void* ud) {
  static_cast<NetClient*>(ud)->OnClose(e->code);
  return EM_TRUE;
}
EM_BOOL OnErrorCb(int, const EmscriptenWebSocketErrorEvent*, void* ud) {
  static_cast<NetClient*>(ud)->OnError();
  return EM_TRUE;
}
EM_BOOL OnMessageCb(int, const EmscriptenWebSocketMessageEvent* e, void* ud) {
  size_t n = e->numBytes;
  if (e->isText && n > 0) --n;  // text payloads include a terminating NUL
  static_cast<NetClient*>(ud)->OnMessage(reinterpret_cast<const char*>(e->data), n);
  return EM_TRUE;
}
}  // namespace

void NetClient::ConnectPage() {
  inbox_.clear();
  closeCode_ = 0;
  closeReason_.clear();
  page_ = true;
  g_page = this;
  state_ = ConnState::Connecting;
  js_page_open();
}

void NetClient::Connect(const std::string& url) {
  inbox_.clear();
  closeCode_ = 0;
  closeReason_.clear();
  page_ = false;
  if (!emscripten_websocket_is_supported()) { state_ = ConnState::Error; return; }
  EmscriptenWebSocketCreateAttributes attr;
  emscripten_websocket_init_create_attributes(&attr);
  attr.url = url.c_str();
  attr.protocols = nullptr;
  attr.createOnMainThread = EM_TRUE;
  socket_ = emscripten_websocket_new(&attr);
  if (socket_ <= 0) { state_ = ConnState::Error; return; }
  state_ = ConnState::Connecting;
  emscripten_websocket_set_onopen_callback(socket_, this, OnOpenCb);
  emscripten_websocket_set_onclose_callback(socket_, this, OnCloseCb);
  emscripten_websocket_set_onerror_callback(socket_, this, OnErrorCb);
  emscripten_websocket_set_onmessage_callback(socket_, this, OnMessageCb);
}

void NetClient::Send(const std::string& text) {
  if (state_ != ConnState::Open) return;
  if (page_) js_page_send(text.c_str());
  else emscripten_websocket_send_utf8_text(socket_, text.c_str());
  bytesOut_ += text.size();
}

void NetClient::Close() {
  if (page_) {
    page_ = false;
    if (state_ == ConnState::Open || state_ == ConnState::Connecting) js_page_close();
  }
  if (socket_ > 0) {
    emscripten_websocket_close(socket_, 1000, "bye");
    emscripten_websocket_delete(socket_);
    socket_ = 0;
  }
  inbox_.clear();
  state_ = ConnState::Closed;
}

void NetClient::Drain(std::vector<std::string>& out) {
  out.clear();
  out.swap(inbox_);
}

const char* NetClient::StateName() const {
  switch (state_) {
    case ConnState::Idle: return "idle";
    case ConnState::Connecting: return "connecting";
    case ConnState::Open: return "connected";
    case ConnState::Closed: return "disconnected";
    case ConnState::Error: return "error";
  }
  return "?";
}

}  // namespace bf::net

// ---- called by the page transport (web/shell.html)
extern "C" EMSCRIPTEN_KEEPALIVE void bf_net_open() {
  if (bf::net::g_page) bf::net::g_page->OnOpen();
}
extern "C" EMSCRIPTEN_KEEPALIVE void bf_net_msg(const char* text) {
  if (bf::net::g_page && text) bf::net::g_page->OnMessage(text, std::strlen(text));
}
extern "C" EMSCRIPTEN_KEEPALIVE void bf_net_close(int code, const char* reason) {
  if (bf::net::g_page) bf::net::g_page->OnPageClose(code, reason);
}
