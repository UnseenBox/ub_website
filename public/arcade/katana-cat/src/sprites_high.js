// Katana Cat - high-altitude enemy sprites (skymine + satellite by Kilo, meteor + starjelly by Claude). Classic script (no modules); attaches KC.SPRITES.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const S = KC.SPRITES = KC.SPRITES || {};

  // 1. skymine - Japanese paper balloon bomb, 12x16, 2 frames
  S.skymine = {
    w: 12, h: 16,
    pal: {
      'a': ['#c8c0a8', 'cloth'],   // balloon light
      'b': ['#8a8270', 'cloth'],   // balloon shade
      'c': ['#4a1a4a', 'cloth'],   // balloon outline
      'r': ['#8a6a40', 'wood'],    // ropes
      'd': ['#2a2030', 'bomb'],    // bomb body
      'e': ['#d4313d', 'bomb'],    // red warning band
      'f': ['#6a1020', 'bomb'],    // light off (frame 0)
      'g': ['#ff4040', 'bomb']     // light on (frame 1)
    },
    frames: [
      [ // frame 0 - light off
        "....cccc....",
        "...caaaac...",
        "..caaaaaac..",
        ".caaaaaaaac.",
        "caaaaaaaaaac",
        "caabaaaabaac",
        "caaaabaaaaac",
        ".caaaaaaaac.",
        "..caaaaaac..",
        "....rrrr....",
        "....rrrr....",
        "....dddd....",
        "....deed....",
        "....dddd....",
        "....dfdd....",
        "....dddd...."
      ],
      [ // frame 1 - light on (blinking)
        "....cccc....",
        "...caaaac...",
        "..caaaaaac..",
        ".caaaaaaaac.",
        "caaaaaaaaaac",
        "caabaaaabaac",
        "caaaabaaaaac",
        ".caaaaaaaac.",
        "..caaaaaac..",
        "....rrrr....",
        "....rrrr....",
        "....dddd....",
        "....dggd....",
        "....dddd....",
        "....dfdd....",
        "....dddd...."
      ]
    ]
  };

  // meteor (manager-drawn): round lumpy rock lower-left, wavy flame tail streaming to the upper-right
  S.meteor = {
    w: 16, h: 16,
    pal: {
      o: ['#2a2030', 'stone'], r: ['#6a6070', 'stone'], l: ['#8a8090', 'stone'], s: ['#4a4050', 'stone'],
      c: ['#ff7a2a', 'gold'], w: ['#fff0b0', 'gold'], y: ['#ffd070', 'gold'], f: ['#ff7a2a', 'gold'], d: ['#d43020', 'gold'],
    },
    frames: [
      [
        '..............d.',
        '............dfd.',
        '...........dfyfd',
        '..........dfywfd',
        '.........dfywwfd',
        '........dfywwfd.',
        '.......dfywwfd..',
        '..ooooodywwfd...',
        '.orrllloowyfd...',
        'orrcrrlllofd....',
        'orrrcrrlo.d.....',
        'osrrrcrro.......',
        'ossrrrcro.......',
        'osssrrcro.......',
        '.osssrro........',
        '..ooooo.........',
      ],
      [
        '...............d',
        '...........d.dfd',
        '...........dfyfd',
        '..........dfywfd',
        '.........dfywwyd',
        '........dfywwfd.',
        '.......dfywwfd..',
        '..ooooodywwfd...',
        '.orrllloowyfd...',
        'orrcrrlllofd....',
        'orrrcrrlo..d....',
        'osrrrcrro.......',
        'ossrrrcro.......',
        'osssrrcro.......',
        '.osssrro........',
        '..ooooo.........',
      ],
    ],
  };

  // 3. satellite - small satellite, 20x12, 2 frames
  S.satellite = {
    w: 20, h: 12,
    pal: {
      'a': ['#6a7080', 'metal'],   // body shade
      'b': ['#a8b0c0', 'metal'],   // body light
      'c': ['#4a5060', 'metal'],   // body outline / struts
      'd': ['#e0b040', 'gold'],    // gold foil
      'e': ['#3050a0', 'metal'],   // solar panel dark
      'f': ['#6080d0', 'metal'],   // solar panel light grid
      'g': ['#40202a', 'metal'],   // light off (frame 0)
      'h': ['#ff4040', 'bomb']     // light on (frame 1)
    },
    frames: [
      [ // frame 0 - light off
        ".........cc.........",
        "......cccccccc......",
        "....cbbbbbbbbbbc....",
        "...cbbddddddddbbc...",
        "..cbbddddddddddbbc..",
        ".cbbddddddddddddbbc.",
        "ceeeeeebbbbbbeeeeeec",
        "cffffffbbbbbbffffffc",
        ".cbbddddddddddddbbc.",
        "..cbbbbbbbbbbbbbbc..",
        "....cccccccccccc....",
        ".........gg........."
      ],
      [ // frame 1 - light on
        ".........cc.........",
        "......cccccccc......",
        "....cbbbbbbbbbbc....",
        "...cbbddddddddbbc...",
        "..cbbddddddddddbbc..",
        ".cbbddddddddddddbbc.",
        "ceeeeeebbbbbbeeeeeec",
        "cffffffbbbbbbffffffc",
        ".cbbddddddddddddbbc.",
        "..cbbbbbbbbbbbbbbc..",
        "....cccccccccccc....",
        ".........hh........."
      ]
    ]
  };

  // starjelly (manager-drawn): pink dome bell with a gold star core, 4 separate wavy tentacles with cyan tips
  S.starjelly = {
    w: 14, h: 16,
    pal: {
      a: ['#4a1a4a', 'goo'], c: ['#ff9ae0', 'goo'], b: ['#c060c0', 'goo'], w: ['#ffffff', 'goo'],
      y: ['#ffe060', 'gold'], e: ['#9ff0ff', 'goo'],
    },
    frames: [
      [
        '....aaaaaa....',
        '...awwcccca...',
        '..awcccyccca..',
        '.awcccyyyccca.',
        '.acccccycccca.',
        '.abccccccccba.',
        '.abbbbbbbbbba.',
        '..aaaaaaaaaa..',
        '..b..b..b..b..',
        '..b..b..b..b..',
        '...b..b..b..b.',
        '...b..b..b..b.',
        '..b..b..b..b..',
        '..e..e..e..e..',
        '.e..e..e..e...',
        '.e..e..e..e...',
      ],
      [
        '..............',
        '...aaaaaaaa...',
        '..awwccyccca..',
        '.awcccyyyccca.',
        '.acccccycccca.',
        'abccccccccccba',
        'abbbbbbbbbbbba',
        '.aaaaaaaaaaaa.',
        '..b..b..b..b..',
        '..b..b..b..b..',
        '.b..b..b..b...',
        '.b..b..b..b...',
        '..b..b..b..b..',
        '..e..e..e..e..',
        '...e..e..e..e.',
        '...e..e..e..e.',
      ],
    ],
  };
})();
