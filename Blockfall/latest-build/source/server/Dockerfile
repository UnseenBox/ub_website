# Linux image of the Blockfall game server (rooms + bots over WebSocket on port 8081).
# Build from the project root (the context needs shared/, server/, tests/, third_party/boost and /nlohmann):
#   docker build -f server/Dockerfile -t blockfall-server .
#   docker run -p 8081:8081 blockfall-server
# Put a TLS proxy in front (Caddy, nginx, Cloudflare) so the browser connects with wss://your-host/ws.
# NOTE: not built or run on this machine yet (no Docker here) - see docs/CRAZYGAMES.md.
FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends g++ cmake ninja-build && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt ./
COPY shared shared
COPY server/src server/src
COPY tests/shared_tests.cpp tests/shared_tests.cpp
COPY third_party/boost third_party/boost
COPY third_party/nlohmann third_party/nlohmann
RUN cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build build --target blockfall_server

FROM debian:bookworm-slim
RUN useradd -r -s /usr/sbin/nologin blockfall && mkdir -p /app/web
COPY --from=build /src/dist/blockfall_server /app/blockfall_server
USER blockfall
EXPOSE 8081
CMD ["/app/blockfall_server", "--port", "8081", "--web", "/app/web"]
