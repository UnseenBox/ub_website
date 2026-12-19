# Regenerates client/src/ui/font_data.h from client/assets/LiberationSansBold.ttf (the HUD font, SIL OFL 1.1).
# Usage (from the project folder): python scripts/embed_font.py
data = open('client/assets/LiberationSansBold.ttf', 'rb').read()
out = ['// Generated from client/assets/LiberationSansBold.ttf (SIL Open Font License 1.1, see',
       '// client/assets/LiberationSansBold-LICENSE.txt). Regenerate with scripts/embed_font.py.',
       '#pragma once', 'namespace bf::ui {', f'constexpr unsigned int kUiFontSize = {len(data)};',
       'alignas(4) static const unsigned char kUiFont[] = {']
for i in range(0, len(data), 32):
    out.append(','.join(str(b) for b in data[i:i + 32]) + ',')
out += ['};', '}  // namespace bf::ui']
open('client/src/ui/font_data.h', 'w').write('\n'.join(out) + '\n')
print('font_data.h:', len(data), 'bytes')
