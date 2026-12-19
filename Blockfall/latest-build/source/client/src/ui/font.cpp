#include "ui/font.h"
#include "ui/font_data.h"

namespace bf::ui {
namespace {
constexpr int kSizes[3] = {20, 40, 80};
Font g_fonts[3];
bool g_loaded = false;

const Font& Pick(float size, float& scaleOut) {
  int i = size <= 22 ? 0 : (size <= 44 ? 1 : 2);
  if (!g_loaded) {
    scaleOut = size;
    return g_fonts[0];
  }
  scaleOut = size;
  return g_fonts[i];
}
float Spacing(float size) { return size * 0.03f; }
}  // namespace

void LoadUiFont() {
  for (int i = 0; i < 3; ++i) {
    g_fonts[i] = LoadFontFromMemory(".ttf", kUiFont, int(kUiFontSize), kSizes[i], nullptr, 0);
    if (g_fonts[i].texture.id == 0) {
      g_fonts[i] = GetFontDefault();
      continue;
    }
    SetTextureFilter(g_fonts[i].texture, TEXTURE_FILTER_BILINEAR);
  }
  g_loaded = true;
}

void FText(const char* text, float x, float y, float size, Color color) {
  if (!g_loaded) { DrawText(text, int(x), int(y), int(size), color); return; }
  float sz;
  const Font& f = Pick(size, sz);
  DrawTextEx(f, text, Vector2{float(int(x)), float(int(y))}, sz, Spacing(sz), color);
}

int FMeasure(const char* text, float size) {
  if (!g_loaded) return MeasureText(text, int(size));
  float sz;
  const Font& f = Pick(size, sz);
  return int(MeasureTextEx(f, text, sz, Spacing(sz)).x + 0.5f);
}

}  // namespace bf::ui
