// Katana Cat - sprite data. Classic script (no modules); attaches KC.SPRITES.
// Each sprite: { w, h, pal: { char: [hex, material] }, frames: [ [rows...] ] }.
// '.' = transparent. Sprites face right. Feet / bottom edge touch the last row.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  KC.SPRITES = {
    // ------------------------------------------------------------------ cat
    cat: {
      w: 20, h: 20,
      pal: {
        'o': ['#1c1a26', 'fur'],
        'd': ['#2e2a3d', 'fur'],
        'm': ['#3a3450', 'fur'],
        'r': ['#4a4462', 'fur'],
        'e': ['#ffd23f', 'fur'],
        's': ['#d4313d', 'cloth'],
        'k': ['#8e1f2a', 'cloth'],
        'n': ['#665e80', 'fur']
      },
      // pixel where the paws grip the sword, per frame (sprite-local coords)
      hands: [[15, 12], [15, 13], [4, 12], [18, 11], [15, 14], [4, 10]],
      frames: [
        [ // 0 idle A
          "......o.....o.......",
          ".....oro...oro......",
          "......orrrrro.......",
          ".....rdddddddo......",
          ".....rdeeddeeo......",
          ".....rddnndddo......",
          ".....rdddnnddo......",
          "......rddddddo......",
          ".......rddddo.......",
          ".......rsssso.......",
          ".kkssssssssso.......",
          "...oo..rdmmmdo......",
          "..oro..rdmmmdoodo...",
          "..odo..rdddddo......",
          "...odo.rdddddo......",
          "....odordddddo......",
          ".....oordddddo......",
          "........od.do.......",
          "........od.do.......",
          "........oo.oo......."
        ],
        [ // 1 idle B (head/chest 1px lower, scarf tails moved)
          "....................",
          "......o.....o.......",
          ".....oro...oro......",
          "......orrrrro.......",
          ".....rdddddddo......",
          ".....rdeeddeeo......",
          ".....rddnndddo......",
          ".....rdddnnddo......",
          "......rddddddo......",
          ".......rddddo.......",
          ".......rsssso.......",
          "..kksssssssso.......",
          "...oo..rdmmmdo......",
          "..oro..rdmmmdoodo...",
          "...odo.rdddddo......",
          "....odordddddo......",
          ".....oordddddo......",
          "........od.do.......",
          "........od.do.......",
          "........oo.oo......."
        ],
        [ // 2 windup (crouched, body back-left, paws to left shoulder, tail up)
          "....................",
          "....................",
          ".....o.....o........",
          "....oro...oro.......",
          ".....orrrrro........",
          "....rdddddddo.......",
          ".o..rdeeddeeo.......",
          ".or.rddnndddo.......",
          ".odordddnnddo.......",
          "..odorddddddo.......",
          "...odorddddo........",
          "....odrsssso........",
          "..ooosssssso........",
          ".koddorddddo........",
          ".k..oddddddo........",
          "....oddddddo........",
          ".....oo.oooo........",
          ".....oo..oo.........",
          "....ooo..ooo........",
          "...oooo..oooo......."
        ],
        [ // 3 slash (lunge right, front leg far right, back leg stretched left, scarf streaming)
          "....................",
          "......o......o......",
          ".....oo.....oo......",
          "....ooroo..ooro.....",
          "......rddddddddo....",
          ".....rdddddddddo....",
          ".....rddeeddeedo....",
          ".....rddnnnddddo....",
          ".....rrddddddddo....",
          ".kkksssrdddddddo....",
          "kkkssssrddddddddo...",
          "kksssssodddddddddddo",
          ".sssssoddddddddddo..",
          "..osssodddddddddo...",
          "...o.ooddddddddo....",
          "...oo.oodddddddo....",
          "..ooo..oodddddooo...",
          ".ooo....oo...oooo...",
          ".ooo.....oo...oooo..",
          "oooo......oo...oooo."
        ],
        [ // 4 follow (twisted forward-down, paws low front-right, scarf tails flip up)
          "....................",
          "....................",
          ".k..................",
          ".kk....o.....o......",
          ".ss...oro...oro.....",
          "..ss...orrrrro......",
          "..kk..rdddddddo.....",
          "...k..rdeeddeeo.....",
          "......rddnndddo.....",
          "......rdddddddo.....",
          "......rssssssso.....",
          "......odddddddo.....",
          ".......oddddddo.....",
          ".......oddddddoodo..",
          "........odddddoddo..",
          "........oo..oo......",
          "........oo..oo......",
          ".......oo...ooo.....",
          "......ooo...oooo....",
          ".....oooo....oooo..."
        ],
        [ // 5 hurt (knocked back left, dark squeezed eyes, ears flat, tail down)
          "....................",
          "....................",
          "....................",
          "..oo.oo.............",
          "...oorrrrro.........",
          "...rdodddodo........",
          "...rdddddddo........",
          "....rddddddo........",
          "....rsssssso........",
          ".kkkssssssso........",
          ".kkodddddddo........",
          "...odddddddo........",
          "...odddddddo........",
          "...odddddddo........",
          "..o.oodddddo........",
          "..o..oo..oo.........",
          "..o..oo..oo.........",
          "..ooooo..ooo........",
          ".oooooo..ooo........",
          "oooooooo.oooo......."
        ]
      ]
    },

    // ---------------------------------------------------------------- crate
    crate: {
      w: 14, h: 14,
      pal: {
        'o': ['#3b2414', 'wood'],
        'd': ['#5a3a1e', 'wood'],
        'm': ['#a0683a', 'wood'],
        'l': ['#c48a52', 'wood'],
        'n': ['#8a8fa0', 'metal']
      },
      frames: [
        [
          "oooooooooooooo",
          "onmmmmmmmmmmon",
          "omllllllllllmo",
          "ommmmmmmmmmmmo",
          "oddddddddddddo",
          "ommdmmmmmmmmmo",
          "ommmdmmmmmmmmo",
          "ommmmdmmmmmmmo",
          "oddddddddddddo",
          "ommmmmmmdmmmmo",
          "ommmmmmmmdmmmo",
          "onmmmmmmmmmmon",
          "oddddddddddddo",
          "oooooooooooooo"
        ]
      ]
    },

    // ------------------------------------------------------------------ pot
    pot: {
      w: 12, h: 13,
      pal: {
        'o': ['#7a3420', 'clay'],
        'd': ['#a04528', 'clay'],
        'm': ['#b5552d', 'clay'],
        'l': ['#d9773f', 'clay'],
        'h': ['#f0a05a', 'clay'],
        'c': ['#e8d2a8', 'clay']
      },
      frames: [
        [
          "....oooo....",
          "...oddddo...",
          "....oddo....",
          ".oommmmmmoo.",
          ".ommmmmmmmo.",
          "ommmmmmmmmmo",
          "omllccccmmmo",
          "omllccccmmmo",
          "ommmmmmmmmmo",
          "ommmmmmmmmmo",
          ".ommmmmmmmo.",
          ".oommmmmmoo.",
          "..oooooooo.."
        ]
      ]
    },

    // ---------------------------------------------------------------- slime
    slime: {
      w: 14, h: 12,
      pal: {
        'o': ['#1f5e2a', 'goo'],
        'd': ['#3fae49', 'goo'],
        'm': ['#7ee06a', 'goo'],
        'h': ['#d8ffb0', 'goo'],
        'e': ['#10301a', 'goo']
      },
      frames: [
        [ // 0 round
          "....oooooo....",
          "..oommmmmmoo..",
          ".ommmmmmmmmmo.",
          ".omhhmmmmmmmo.",
          "omhhmmmmmmmmmo",
          "ommmmmmmmmmmmo",
          "ommeemmmmeemmo",
          "ommeemmmmeemmo",
          "ommmmmmmmmmmmo",
          "odmmmmmmmmmmdo",
          "oddmmmmmmmmddo",
          "oooooooooooooo"
        ],
        [ // 1 squashed, 2px lower
          "..............",
          "..............",
          "...oooooooo...",
          ".oommmmmmmmoo.",
          "ommmmmmmmmmmmo",
          "omhmmmmmmmmmmo",
          "omhmmmmmmmmmmo",
          "ommeemmmmeemmo",
          "ommeemmmmeemmo",
          "ommmmmmmmmmmmo",
          "oddmmmmmmmmddo",
          "oooooooooooooo"
        ]
      ]
    },

    // ---------------------------------------------------------------- ninja
    ninja: {
      w: 14, h: 18,
      pal: {
        'o': ['#1a1228', 'cloth'],
        'd': ['#3b2a5c', 'cloth'],
        'm': ['#5c4590', 'cloth'],
        's': ['#e8b890', 'cloth'],
        'r': ['#d4313d', 'cloth']
      },
      frames: [
        [ // 0 contact (right leg forward)
          "......oooo....",
          ".....oddddo...",
          ".....osssso...",
          ".....odddo....",
          "..rr.oddddo...",
          "..rrr.odddo...",
          ".....odddddo..",
          "....odmmmmmdo.",
          "...odmmmmmmddo",
          "..odmmmmmmmddo",
          "..odmmrrrmmdo.",
          "...odmmmmmdo..",
          "....oddo.oddo.",
          "...oddo...oddo",
          "..oddo....oddo",
          "..odo......odo",
          ".oddo.....oddo",
          ".ooo......ooo."
        ],
        [ // 1 passing (legs gathered)
          "......oooo....",
          ".....oddddo...",
          ".....osssso...",
          ".....odddo....",
          "...rr.oddddo..",
          "...rrr.odddo..",
          ".....odddddo..",
          "....odmmmmmdo.",
          "...odmmmmmmddo",
          "..odmmmmmmmddo",
          "...odmmrrrmdo.",
          "....odmmmmdo..",
          ".....odddddo..",
          ".....oddo.oddo",
          ".....oddo.oddo",
          ".....oddo.oddo",
          ".....oddo.oddo",
          ".....oooo.oooo"
        ],
        [ // 2 contact (opposite / legs splaying)
          "......oooo....",
          ".....oddddo...",
          ".....osssso...",
          ".....odddo....",
          "..rr.oddddo...",
          "..rrr.odddo...",
          ".....odddddo..",
          "....odmmmmmdo.",
          "...odmmmmmmddo",
          "..odmmmmmmmddo",
          "..odmmrrrmmdo.",
          "...odmmmmmdo..",
          "....oddo.oddo.",
          "....oddo.oddo.",
          "...oddo..oddo.",
          "..oddo....oddo",
          ".oddo.....oddo",
          ".ooo......ooo."
        ],
        [ // 3 passing (legs gathered, lower)
          "......oooo....",
          ".....oddddo...",
          ".....osssso...",
          ".....odddo....",
          "...rr.oddddo..",
          "...rrr.odddo..",
          ".....odddddo..",
          "....odmmmmmdo.",
          "...odmmmmmmddo",
          "..odmmmmmmmddo",
          "...odmmrrrmdo.",
          "....odmmmmdo..",
          ".....odddddo..",
          ".....oddo.oddo",
          "...oddo..oddo.",
          "...oddo..oddo.",
          "...oddo..oddo.",
          "...oooo..oooo."
        ]
      ]
    },

    // ------------------------------------------------------------- shuriken
    shuriken: {
      w: 9, h: 9,
      pal: {
        'o': ['#4a4e5c', 'metal'],
        'l': ['#9aa0b4', 'metal'],
        'h': ['#d8dcea', 'metal']
      },
      frames: [
        [ // 0 upright
          "....o....",
          "...oho...",
          "...olo...",
          ".olhohlo.",
          "olho.ohlo",
          ".olhohlo.",
          "...olo...",
          "...oho...",
          "....o...."
        ],
        [ // 1 rotated 45
          "h.......h",
          ".ol...lo.",
          "..ol.lo..",
          "...o.o...",
          ".........",
          "...o.o...",
          "..ol.lo..",
          ".ol...lo.",
          "h.......h"
        ]
      ]
    },

    // ----------------------------------------------------------------- bomb
    bomb: {
      w: 11, h: 13,
      pal: {
        'o': ['#141420', 'bomb'],
        'd': ['#2c2c3c', 'bomb'],
        'm': ['#4a4a62', 'bomb'],
        'h': ['#b8b8d0', 'bomb'],
        'f': ['#c8a060', 'bomb']
      },
      frames: [
        [
          "........ff.",
          ".......ff..",
          "......ff...",
          "....ooooo..",
          "..odddddo..",
          ".odddddddo.",
          ".odhdddddo.",
          "omhdddddddo",
          "omddddddddo",
          "omddddddddo",
          ".odddddddo.",
          ".odddddddo.",
          "..ooooooo.."
        ]
      ]
    },

    // ----------------------------------------------------------------- coin
    coin: {
      w: 5, h: 5,
      pal: {
        'o': ['#8a5a10', 'gold'],
        'd': ['#e0a820', 'gold'],
        'h': ['#ffe070', 'gold']
      },
      frames: [
        [
          ".ooo.",
          "ohddo",
          "odddo",
          "odddo",
          ".ooo."
        ]
      ]
    },

    // ------------------------------------------------------------- crow
    // tengu-crow flying RIGHT; frame 0 wings up in a V, frame 1 wings down.
    crow: {
      w: 16, h: 12,
      pal: {
        'o': ['#141226', 'cloth'],
        'd': ['#3a3466', 'cloth'],
        'm': ['#8a82c8', 'cloth'],
        'v': ['#5a5290', 'cloth'],
        'b': ['#f0a030', 'gold'],
        'e': ['#ff4040', 'gold'],
        'h': ['#ffd0d0', 'gold'],
        's': ['#d4313d', 'cloth']
      },
      frames: [
        [ // 0 wings UP (wide V above the body)
          "mm............mm",
          "ddmm........mmdd",
          "ooddmm....mmddoo",
          "..ooddmmmmddoo..",
          "....ooddoddddo..",
          "......oooddheobb",
          "......ssoddddo..",
          "......s.ovvvvo..",
          "................",
          "................",
          "................",
          "................"
        ],
        [ // 1 wings DOWN (swept below the body; body on the same rows)
          "................",
          "................",
          "................",
          "................",
          "....ooddoddddo..",
          "......oooddheobb",
          "......ssoddddo..",
          "......s.ovvvvo..",
          "......mmmm......",
          "....mmdoodmm....",
          "..mmdoo..oodmm..",
          "mmooo......ooomm"
        ]
      ]
    },

    // ---------------------------------------------------------- lantern
    // chochin-obake (paper lantern ghost); frame 1 bobs up 1px, tongue swings.
    lantern: {
      w: 12, h: 16,
      pal: {
        'k': ['#2a2030', 'wood'],
        'p': ['#f2e2c0', 'cloth'],
        'a': ['#c8a878', 'cloth'],
        'r': ['#8a6a40', 'wood'],
        'g': ['#ffd070', 'gold'],
        'e': ['#1a1020', 'cloth'],
        'w': ['#ffffff', 'cloth'],
        't': ['#e03050', 'goo']
      },
      frames: [
        [ // 0 rest (tongue hangs to the left)
          "............",
          "....kkkk....",
          "...kkkkkk...",
          "...krrrrk...",
          "..kppggppak.",
          "..kpeeeppak.",
          "..kpeweppak.",
          "..kpeeeppak.",
          "..kppggppak.",
          "..krrrrrrk..",
          "..keeeeeek..",
          "..keetteek..",
          "..krrttrrk..",
          "...kkttkk...",
          "....kttk....",
          ".....t......"
        ],
        [ // 1 bobbed up 1px, tongue swung to the right
          "....kkkk....",
          "...kkkkkk...",
          "...krrrrk...",
          "..kppggppak.",
          "..kpeeeppak.",
          "..kpeweppak.",
          "..kpeeeppak.",
          "..kppggppak.",
          "..krrrrrrk..",
          "..keeeeeek..",
          "..keeettek..",
          "..krrrttrk..",
          "...kkkttk...",
          "....kkttk...",
          "......t.....",
          "............"
        ]
      ]
    },

    // ---------------------------------------------------------------- kite
    // Diamond Japanese paper kite with an angry red oni face; frame 1 swings
    // the string tail to the other side (diamond identical in both frames).
    kite: {
      w: 14, h: 16,
      pal: {
        'o': ['#1a1226', 'cloth'],
        'p': ['#f2e2c0', 'cloth'],
        'a': ['#c8a878', 'cloth'],
        'r': ['#d4313d', 'cloth'],
        'k': ['#1a1226', 'cloth'],
        'w': ['#8a6a40', 'wood']
      },
      frames: [
        [ // 0 tail swings left
          "......oo......",
          ".....opwo.....",
          "....oppwpo....",
          "...oppwpppo...",
          "..opprrrrppo..",
          ".opkkrrrrkkpo.",
          "owprrkrrkrrpwo",
          ".oprrrrrrrrao.",
          "..oprrkkrrao..",
          "...oprrrrao...",
          "....oppwpo....",
          ".....oooo.....",
          "......o.......",
          ".....oro......",
          "....o..o......",
          "...oro........"
        ],
        [ // 1 tail swings right (diamond identical)
          "......oo......",
          ".....opwo.....",
          "....oppwpo....",
          "...oppwpppo...",
          "..opprrrrppo..",
          ".opkkrrrrkkpo.",
          "owprrkrrkrrpwo",
          ".oprrrrrrrrao.",
          "..oprrkkrrao..",
          "...oprrrrao...",
          "....oppwpo....",
          ".....oooo.....",
          ".......o......",
          "......oro.....",
          ".......o..o...",
          "........oro..."
        ]
      ]
    },

    // --------------------------------------------------------------- crane
    // Friendly white ORIGAMI crane gliding right; frame 0 wings raised in a V,
    // frame 1 wings level. Body/neck/tail sit on the same rows in both frames.
    crane: {
      w: 16, h: 10,
      pal: {
        'o': ['#2a3a6a', 'cloth'],
        'w': ['#f4f4ff', 'cloth'],
        'c': ['#a8c8ff', 'cloth'],
        'g': ['#9ff0ff', 'gold']
      },
      frames: [
        [ // 0 wings raised V
          "..oo............",
          ".ogwo...........",
          ".owwwo.....oo...",
          "..owwwo...owwwoo",
          "...owcwo..owwo..",
          "....owwwo.owwo..",
          ".....owwoowwwo..",
          "owwwwwwwwwwwwo..",
          ".oocwwwwwwwcoo..",
          "...ooooooo......"
        ],
        [ // 1 wings level
          "................",
          "................",
          "...........oo...",
          "..........owwwoo",
          "..........owwo..",
          "..ogwo....owwo..",
          ".ocwwwwooowwwo..",
          "owwwwwwwwwwwwo..",
          ".oocwwwwwwwcoo..",
          "...ooooooo......"
        ]
      ]
    },

    // ---------------------------------------------------------------- puff
    // Round cute cloud spirit (bursts into rain); frame 1 breathes down 1 px
    // and spreads 1 px wider along the bottom.
    puff: {
      w: 16, h: 12,
      pal: {
        'o': ['#4a4070', 'goo'],
        'w': ['#e8e4ff', 'goo'],
        'c': ['#b8b0e0', 'goo'],
        'e': ['#2a2040', 'goo'],
        'k': ['#ff9ab8', 'goo']
      },
      frames: [
        [ // 0 rest
          "....oo..oo..oo..",
          "..oowwoowwoowwo.",
          ".owwwwwwwwwwwwo.",
          "owwwwwwwwwwwwwwo",
          "owwwwewwwwewwwwo",
          "owwwewewwwewewwo",
          "owwwwwwwwwwwwwwo",
          "owwkkwwwwwwkkwwo",
          "owcwwwwwwwwwwcwo",
          "owccwwwwwwwwccwo",
          ".ocwwwwwwwwwwco.",
          "..oooooooooooo.."
        ],
        [ // 1 squashed down 1px, wider bottom
          "................",
          "....oo..oo..oo..",
          "..oowwoowwoowwo.",
          ".owwwwwwwwwwwwo.",
          "owwwwwwwwwwwwwwo",
          "owwwwewwwwewwwwo",
          "owwwewewwwewewwo",
          "owwkkwwwwwwkkwwo",
          "owwwwwwwwwwwwwwo",
          "owcwwwwwwwwwwcwo",
          "owccwwwwwwwwccwo",
          "oooooooooooooooo"
        ]
      ]
    },

    // --------------------------------------------------------------- tengu
    // HOSTILE flying tengu warrior: red face, long red nose, white hair/brows,
    // glowing eyes, black feathered wings (up in frame 0, down in frame 1) and a
    // small robe with a hand fan. Head/body stay on the same rows.
    tengu: {
      w: 18, h: 16,
      pal: {
        'k': ['#1a1226', 'cloth'],
        'd': ['#141226', 'cloth'],
        'm': ['#3d3866', 'cloth'],
        'h': ['#c0b8ff', 'cloth'],
        'r': ['#d4313d', 'cloth'],
        'w': ['#f0f0f0', 'fur'],
        'y': ['#ffe060', 'gold'],
        'b': ['#3b2a5c', 'cloth'],
        'l': ['#5a4488', 'cloth'],
        'f': ['#c8a878', 'wood']
      },
      frames: [
        [ // 0 wings UP (raised high above the head line)
          ".khhkhhkhk.kkkkkk.",
          "kkmmhmmhmkkkkkkkkk",
          "khddmddmdkkkwwwwkk",
          "kmdddddddkkwwwwwrk",
          "hddddddddkkrryyrrk",
          "mddddddddkkrryyrrr",
          "ddddddddkkkrrrrrrr",
          "kddddddkkkkrrrrrkk",
          "kkddddkk.kkkkkkkkk",
          ".kkkkkk..kkbbbbbkk",
          ".........kkbblbffk",
          ".........kkblbbffk",
          ".........kkbbbbkkk",
          ".........kkkbbbkkk",
          "..........kkkkkkk.",
          "..........kkkkkk.."
        ],
        [ // 1 wings DOWN (swept below the body; head/body on the same rows)
          "...........kkkkkk.",
          "..........kkkkkkkk",
          ".........kkkwwwwkk",
          ".........kkwwwwwrk",
          ".........kkrryyrrk",
          ".........kkrryyrrr",
          ".........kkrrrrrrr",
          "....kkkkkkkrrrrrkk",
          "...kkhhhkkkkkkkkkk",
          "..kkhmmmkkkbbbbbkk",
          ".kkhmdddkkkbblbffk",
          "kkhmddddkkkblbbffk",
          "khmdddddkkkbbbbkkk",
          "hmddddddkkkkbbbkkk",
          "mdkddkddk.kkkkkkk.",
          "dkkdkkdkk.kkkkkk.."
        ]
      ]
    }
  };
})();
