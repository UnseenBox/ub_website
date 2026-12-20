// HUD text: Liberation Sans Bold (embedded, SIL OFL) rasterized at three sizes so small and big text both
// stay sharp. Replaces raylib's built-in pixel font everywhere in the 2D overlay.
#pragma once
#include "raylib.h"

namespace bf::ui {

void LoadUiFont();                     // after InitWindow
void FText(const char* text, float x, float y, float size, Color color);  // top-left anchored
int FMeasure(const char* text, float size);

}  // namespace bf::ui
