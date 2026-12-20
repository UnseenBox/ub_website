cmake_minimum_required(VERSION 3.20)
project(Blockfall LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(TP ${CMAKE_SOURCE_DIR}/third_party)
set(SHARED_SRC
  shared/world.cpp
  shared/physics.cpp
  shared/structure.cpp
  shared/protocol.cpp)

if(EMSCRIPTEN)
  # ---------------------------------------------------------------- browser client (WebAssembly)
  set(RL ${TP}/raylib/src)
  add_library(raylib STATIC
    ${RL}/rcore.c ${RL}/rshapes.c ${RL}/rtextures.c ${RL}/rtext.c ${RL}/rmodels.c ${RL}/utils.c)
  target_compile_definitions(raylib PUBLIC PLATFORM_WEB GRAPHICS_API_OPENGL_ES2)
  target_include_directories(raylib PUBLIC ${RL})
  target_compile_options(raylib PRIVATE -w)

  file(GLOB_RECURSE CLIENT_SRC CONFIGURE_DEPENDS client/src/*.cpp)
  add_executable(blockfall ${CLIENT_SRC} ${SHARED_SRC})
  target_include_directories(blockfall PRIVATE client/src shared ${TP}/nlohmann)
  target_compile_definitions(blockfall PRIVATE JSON_NOEXCEPTION)
  target_compile_options(blockfall PRIVATE -Wall -fno-exceptions)
  target_link_libraries(blockfall PRIVATE raylib)
  set_target_properties(blockfall PROPERTIES OUTPUT_NAME "index" SUFFIX ".html"
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/dist/web)
  target_link_options(blockfall PRIVATE
    -sUSE_GLFW=3
    -sMIN_WEBGL_VERSION=1
    -sALLOW_MEMORY_GROWTH=1
    -sINITIAL_MEMORY=67108864
    -sEXPORTED_FUNCTIONS=_main,_bf_play,_bf_leave,_bf_cine,_bf_net_open,_bf_net_msg,_bf_net_close,_bf_set_profile,_bf_set_cosmetics,_bf_preview,_bf_catalog,_bf_vote,_bf_thumb,_bf_test_look,_bf_test_send,_bf_test_state
    -sEXPORTED_RUNTIME_METHODS=ccall
    -lwebsocket.js
    --shell-file ${CMAKE_SOURCE_DIR}/web/shell.html)
  set_property(TARGET blockfall APPEND PROPERTY LINK_DEPENDS ${CMAKE_SOURCE_DIR}/web/shell.html)

  # ---------------------------------------------------------------- player-hosted room (WebAssembly in a Worker)
  # The same GameServer as the dedicated server, run by web/host_worker.js in the hosting player's browser.
  file(GLOB HOST_GAME_SRC CONFIGURE_DEPENDS server/src/game/*.cpp)
  add_executable(blockfall_host server/src/host/host_main.cpp ${HOST_GAME_SRC} ${SHARED_SRC})
  target_include_directories(blockfall_host PRIVATE server/src shared ${TP}/nlohmann)
  target_compile_definitions(blockfall_host PRIVATE JSON_NOEXCEPTION)
  target_compile_options(blockfall_host PRIVATE -Wall -fno-exceptions)
  set_target_properties(blockfall_host PROPERTIES OUTPUT_NAME "host" SUFFIX ".js"
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/dist/web)
  target_link_options(blockfall_host PRIVATE
    -sENVIRONMENT=worker
    -sMODULARIZE=1
    -sEXPORT_NAME=BlockfallHost
    -sALLOW_MEMORY_GROWTH=1
    -sEXPORTED_FUNCTIONS=_main,_host_create,_host_connect,_host_message,_host_disconnect,_host_tick,_host_info
    -sEXPORTED_RUNTIME_METHODS=ccall)
  # the worker script that drives it
  add_custom_command(TARGET blockfall_host POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy ${CMAKE_SOURCE_DIR}/web/host_worker.js ${CMAKE_SOURCE_DIR}/dist/web/host_worker.js
    COMMAND ${CMAKE_COMMAND} -E copy ${CMAKE_SOURCE_DIR}/web/shop.js ${CMAKE_SOURCE_DIR}/dist/web/shop.js)
  # the shop page script (web/shop.js) is copied with it; edits to it relink the host so the copy runs again
  set_property(TARGET blockfall_host APPEND PROPERTY LINK_DEPENDS ${CMAKE_SOURCE_DIR}/web/shop.js)
else()
  # ---------------------------------------------------------------- native server
  find_package(Threads REQUIRED)
  file(GLOB_RECURSE SERVER_SRC CONFIGURE_DEPENDS server/src/*.cpp)
  list(FILTER SERVER_SRC EXCLUDE REGEX "server/src/host/")   # browser-only host (WebAssembly build above)
  add_executable(blockfall_server ${SERVER_SRC} ${SHARED_SRC})
  target_include_directories(blockfall_server PRIVATE server/src shared ${TP}/boost ${TP}/nlohmann)
  target_compile_definitions(blockfall_server PRIVATE BOOST_ASIO_NO_DEPRECATED)
  target_compile_options(blockfall_server PRIVATE -Wall)
  target_link_libraries(blockfall_server PRIVATE Threads::Threads)
  if(WIN32)
    target_compile_definitions(blockfall_server PRIVATE _WIN32_WINNT=0x0A00 WIN32_LEAN_AND_MEAN NOMINMAX)
    target_link_libraries(blockfall_server PRIVATE ws2_32 mswsock winmm)
    target_link_options(blockfall_server PRIVATE -static)
  endif()
  # BF_SERVER_OUT: where the server exe goes (default dist; a second folder lets you build while one runs)
  set(BF_SERVER_OUT "${CMAKE_SOURCE_DIR}/dist" CACHE PATH "server output folder")
  set_target_properties(blockfall_server PROPERTIES RUNTIME_OUTPUT_DIRECTORY ${BF_SERVER_OUT})

  # native unit tests for the shared simulation
  add_executable(shared_tests tests/shared_tests.cpp ${SHARED_SRC})
  target_include_directories(shared_tests PRIVATE shared ${TP}/nlohmann)
  set_target_properties(shared_tests PROPERTIES RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/dist/tests)
  if(WIN32)
    target_link_options(shared_tests PRIVATE -static)
  endif()
endif()
