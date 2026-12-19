#include "ws_server.h"

#include <cstdio>
#include <deque>
#include <fstream>
#include <sstream>
#include <boost/beast/core.hpp>
#include <boost/beast/http.hpp>
#include <boost/beast/websocket.hpp>

namespace bf::net {

namespace beast = boost::beast;
namespace http = beast::http;
namespace websocket = beast::websocket;
using tcp = boost::asio::ip::tcp;

// ---------------------------------------------------------------- WebSocket session
class WsSession : public std::enable_shared_from_this<WsSession> {
 public:
  WsSession(tcp::socket&& sock, WsServer& srv) : ws_(std::move(sock)), srv_(srv) {}

  void Run(http::request<http::string_body> req) {
    beast::error_code ec;
    ws_.next_layer().socket().set_option(tcp::no_delay(true), ec);
    ws_.set_option(websocket::stream_base::timeout::suggested(beast::role_type::server));
    ws_.read_message_max(256 * 1024);
    ws_.text(true);
    ws_.async_accept(req, [self = shared_from_this()](beast::error_code ec) { self->OnAccept(ec); });
  }

  void Send(const std::shared_ptr<const std::string>& msg) {
    if (closed_) return;
    if (queue_.size() > 1024) {  // client is not reading: drop it
      Close();
      return;
    }
    queue_.push_back(msg);
    if (queue_.size() == 1) DoWrite();
  }

  void Close() {
    if (closed_) return;
    closed_ = true;
    ws_.async_close(websocket::close_code::normal, [self = shared_from_this()](beast::error_code) {});
  }

 private:
  void OnAccept(beast::error_code ec) {
    if (ec) return;
    id_ = srv_.Cb().onConnect();
    srv_.Register(id_, shared_from_this());
    registered_ = true;
    DoRead();
  }

  void DoRead() {
    ws_.async_read(buffer_, [self = shared_from_this()](beast::error_code ec, std::size_t) { self->OnRead(ec); });
  }

  void OnRead(beast::error_code ec) {
    if (ec) {
      Finish();
      return;
    }
    std::string text = beast::buffers_to_string(buffer_.data());
    buffer_.consume(buffer_.size());
    if (!closed_) srv_.Cb().onMessage(id_, text);
    DoRead();
  }

  void DoWrite() {
    ws_.async_write(boost::asio::buffer(*queue_.front()),
                    [self = shared_from_this()](beast::error_code ec, std::size_t) { self->OnWrite(ec); });
  }

  void OnWrite(beast::error_code ec) {
    if (ec) {
      queue_.clear();
      return;  // read side will notice the failure and finish
    }
    queue_.pop_front();
    if (!queue_.empty()) DoWrite();
  }

  void Finish() {
    if (!registered_) return;
    registered_ = false;
    closed_ = true;
    srv_.Unregister(id_);
    srv_.Cb().onDisconnect(id_);
  }

  websocket::stream<beast::tcp_stream> ws_;
  WsServer& srv_;
  beast::flat_buffer buffer_;
  std::deque<std::shared_ptr<const std::string>> queue_;
  int id_ = -1;
  bool registered_ = false;
  bool closed_ = false;
};

// ---------------------------------------------------------------- HTTP session (static files)
namespace {
const char* MimeType(const std::string& path) {
  auto ends = [&](const char* e) {
    size_t n = std::char_traits<char>::length(e);
    return path.size() >= n && path.compare(path.size() - n, n, e) == 0;
  };
  if (ends(".html")) return "text/html; charset=utf-8";
  if (ends(".js")) return "application/javascript";
  if (ends(".wasm")) return "application/wasm";
  if (ends(".css")) return "text/css";
  if (ends(".png")) return "image/png";
  if (ends(".ico")) return "image/x-icon";
  if (ends(".json")) return "application/json";
  if (ends(".data")) return "application/octet-stream";
  return "application/octet-stream";
}
}  // namespace

class HttpSession : public std::enable_shared_from_this<HttpSession> {
 public:
  HttpSession(tcp::socket&& sock, WsServer& srv) : stream_(std::move(sock)), srv_(srv) {}
  void Run() { DoRead(); }

 private:
  void DoRead() {
    req_ = {};
    stream_.expires_after(std::chrono::seconds(30));
    http::async_read(stream_, buffer_, req_,
                     [self = shared_from_this()](beast::error_code ec, std::size_t) { self->OnRead(ec); });
  }

  void OnRead(beast::error_code ec) {
    if (ec) {
      beast::error_code ignore;
      stream_.socket().shutdown(tcp::socket::shutdown_send, ignore);
      return;
    }
    if (websocket::is_upgrade(req_)) {
      stream_.expires_never();
      std::make_shared<WsSession>(stream_.release_socket(), srv_)->Run(std::move(req_));
      return;
    }
    res_ = std::make_shared<http::response<http::string_body>>(BuildResponse());
    http::async_write(stream_, *res_, [self = shared_from_this()](beast::error_code ec, std::size_t) {
      if (ec || !self->res_->keep_alive()) {
        beast::error_code ignore;
        self->stream_.socket().shutdown(tcp::socket::shutdown_send, ignore);
        return;
      }
      self->DoRead();
    });
  }

  http::response<http::string_body> BuildResponse() {
    http::response<http::string_body> res;
    res.version(req_.version());
    res.keep_alive(req_.keep_alive());
    res.set(http::field::server, "blockfall");
    res.set(http::field::cache_control, "no-cache");
    std::string target(req_.target());
    size_t q = target.find('?');
    if (q != std::string::npos) target.resize(q);
    if (req_.method() != http::verb::get && req_.method() != http::verb::head) {
      res.result(http::status::bad_request);
      res.body() = "bad method";
      res.prepare_payload();
      return res;
    }
    if (target.empty() || target[0] != '/' || target.find("..") != std::string::npos || target.find('\\') != std::string::npos) {
      res.result(http::status::bad_request);
      res.body() = "bad path";
      res.prepare_payload();
      return res;
    }
    if (target.back() == '/') target += "index.html";
    if (target == "/health") {
      res.result(http::status::ok);
      res.set(http::field::content_type, "text/plain");
      res.body() = "ok";
      res.prepare_payload();
      return res;
    }
    std::string path = srv_.WebRoot() + target;
    std::ifstream f(path, std::ios::binary);
    if (!f) {
      res.result(http::status::not_found);
      res.set(http::field::content_type, "text/plain");
      res.body() = "not found";
      res.prepare_payload();
      return res;
    }
    std::ostringstream ss;
    ss << f.rdbuf();
    res.result(http::status::ok);
    res.set(http::field::content_type, MimeType(path));
    if (req_.method() != http::verb::head) res.body() = ss.str();
    res.prepare_payload();
    return res;
  }

  beast::tcp_stream stream_;
  WsServer& srv_;
  beast::flat_buffer buffer_;
  http::request<http::string_body> req_;
  std::shared_ptr<http::response<http::string_body>> res_;
};

// ---------------------------------------------------------------- server
WsServer::WsServer(boost::asio::io_context& io, unsigned short port, std::string webRoot, Callbacks cb)
    : io_(io), acceptor_(io), port_(port), webRoot_(std::move(webRoot)), cb_(std::move(cb)) {}

bool WsServer::Start() {
  beast::error_code ec;
  tcp::endpoint ep(tcp::v4(), port_);
  acceptor_.open(ep.protocol(), ec);
  if (ec) return false;
  acceptor_.set_option(boost::asio::socket_base::reuse_address(false), ec);
  acceptor_.bind(ep, ec);
  if (ec) {
    std::fprintf(stderr, "[server] cannot bind port %u: %s\n", port_, ec.message().c_str());
    return false;
  }
  acceptor_.listen(boost::asio::socket_base::max_listen_connections, ec);
  if (ec) return false;
  DoAccept();
  return true;
}

void WsServer::DoAccept() {
  acceptor_.async_accept(boost::asio::make_strand(io_), [this](beast::error_code ec, tcp::socket sock) {
    if (!ec) std::make_shared<HttpSession>(std::move(sock), *this)->Run();
    if (acceptor_.is_open()) DoAccept();
  });
}

void WsServer::Register(int id, const std::shared_ptr<WsSession>& s) { sessions_[id] = s; }
void WsServer::Unregister(int id) { sessions_.erase(id); }

void WsServer::Send(int id, const std::string& text) { SendShared(id, std::make_shared<const std::string>(text)); }

void WsServer::SendShared(int id, const std::shared_ptr<const std::string>& text) {
  auto it = sessions_.find(id);
  if (it == sessions_.end()) return;
  if (auto s = it->second.lock()) s->Send(text);
}

void WsServer::Broadcast(const std::string& text) {
  auto msg = std::make_shared<const std::string>(text);
  for (auto& [id, w] : sessions_)
    if (auto s = w.lock()) s->Send(msg);
}

void WsServer::Close(int id) {
  auto it = sessions_.find(id);
  if (it == sessions_.end()) return;
  if (auto s = it->second.lock()) s->Close();
}

}  // namespace bf::net
