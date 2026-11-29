// Katana Cat - sky-island enemy sprites (kasa, oni, usagi by OpenCode; komainu + bolt by Claude). Classic script (no modules); attaches to KC.SPRITES.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const S = KC.SPRITES = KC.SPRITES || {};

  // One-eyed paper-umbrella ghost hopping on a single geta-clad leg.
  S.kasa = {
    w: 14, h: 18,
    pal: {
      'o': ['#2a1020', 'cloth'],
      'p': ['#d4313d', 'cloth'],
      'r': ['#8a1a2a', 'cloth'],
      'h': ['#ff6a6a', 'cloth'],
      'w': ['#ffffff', 'cloth'],
      'e': ['#1a1228', 'cloth'],
      't': ['#ff7aa0', 'goo'],
      'd': ['#c04070', 'goo'],
      's': ['#8a6a40', 'wood'],
      'S': ['#3a2410', 'wood'],
      'g': ['#6a4a2a', 'wood']
    },
    frames: [
      [ // 0 hang: scalloped canopy, eye looking right, tongue down
        "......ss......",
        ".....orro.....",
        "....ohrpro....",
        "...ohprrpro...",
        "...oheeeero...",
        "..ohewweeero..",
        "..ohewweeero..",
        ".ohppeeeeppro.",
        ".ohppprrpttro.",
        ".ohppprrpttro.",
        ".ohppprrpttro.",
        ".oopoopoottoo.",
        ".....SssStt...",
        ".....SssSdd...",
        ".....SssS.....",
        ".....SssS.....",
        ".....SssS.....",
        "....SggggS...."
      ],
      [ // 1 crouch: canopy/eye 1px lower, leg shorter, tongue flicks up-right
        "..............",
        "......ss......",
        ".....orro.....",
        "....ohrpro....",
        "...ohprrpro...",
        "...oheeeero...",
        "..ohewweeero..",
        "..ohewweeero.d",
        ".ohppeeeepprot",
        ".ohppprrppprtt",
        ".ohppprrppprt.",
        ".ohppprrpppro.",
        ".opoopoopoopo.",
        ".....SssS.....",
        ".....SssS.....",
        ".....SssS.....",
        ".....SssS.....",
        "....SggggS...."
      ]
    ]
  };

  // komainu (manager-drawn): stone guardian lion-dog, curly mane with light spiral curls, gold eye, fangs, curled tail, moss
  S.komainu = {
    w: 16, h: 14,
    pal: { o: ['#2a2838', 'stone'], s: ['#8a8898', 'stone'], c: ['#6a6878', 'stone'], l: ['#b0aec0', 'stone'], d: ['#5a5868', 'stone'], w: ['#e8e4d8', 'stone'], y: ['#ffd84a', 'gold'], m: ['#6a9a4a', 'clay'], r: ['#5a1a2a', 'clay'] },
    frames: [
      [
        '........ooll....',
        '.......ommcloo..',
        '.oll..ollccsso..',
        'olcco.olccssysoo',
        'occoo.occcssssso',
        'oclco.occcsssrww',
        '.oco..olcccssowo',
        '.ocllllllccco...',
        '.osssmmssssso...',
        '.ossssmsssssso..',
        '.ossssssssddso..',
        '.osddsssddddso..',
        '..ossdsso.odso..',
        '..oooooo..oool..',
      ],
      [
        '................',
        '.oll............',
        'olcco...ooll....',
        'occoo..ommcloo..',
        'oclco.ollccsso..',
        '.oco..olccssysoo',
        '.oclllllccssssso',
        '.osssmmcccsssrww',
        '.ossssmlcccsswwr',
        '.osssssllccccso.',
        '.ossssssssddoso.',
        '..oddsssdddo.oo.',
        '..ossdso..oo.oo.',
        '..oooooo..oo.ol.',
      ],
    ],
  };


  // Thunder ogre that beats a taiko drum and hurls lightning sparks.
  S.oni = {
    w: 16, h: 18,
    pal: {
      'o': ['#1a1228', 'cloth'],
      'r': ['#c83a3a', 'cloth'],
      'd': ['#8a2020', 'cloth'],
      'h': ['#f0e0a0', 'stone'],
      'w': ['#f0f0f0', 'fur'],
      'f': ['#f0f0f0', 'stone'],
      'y': ['#ffe060', 'gold'],
      'l': ['#e8b020', 'cloth'],
      'b': ['#8a5a30', 'wood'],
      'k': ['#f0e0c0', 'cloth'],
      'g': ['#ffd84a', 'gold'],
      'j': ['#6a4a2a', 'wood']
    },
    frames: [
      [ // 0 stick raised: horns up, wild hair, tiger loincloth, drum at right
        "....oo...oo.....",
        "...ohho..ohho...",
        "owwoooooooo.ojo.",
        "owwodrrooro.ojo.",
        "owwodrryydo.ojo.",
        "owwodrofoforojo.",
        "ooooooooooorojo.",
        "...orrrrrroggggo",
        "...orrrrrrobbkko",
        "...orrrrrrobbkko",
        "...orrrrrrobbkko",
        "...olollloobbkko",
        "...oollollobbkko",
        "...olololloggggo",
        "....orrooro.....",
        "....orrooro.....",
        "....orrooro.....",
        "....oooooo......"
      ],
      [ // 1 stick hits the drum skin with three yellow sparks
        "....oo...oo.....",
        "...ohho..ohho...",
        "owwoooooooo.....",
        "owwodrrooro.....",
        "owwodrryydo.....",
        "owwodrofofo..ojo",
        "ooooooooooooojo.",
        "...orrrrrroggggo",
        "...orrrrrrobbkjy",
        "...orrrrrrobbjjy",
        "...orrrrrrobbkky",
        "...olollloobbkko",
        "...oollollobbkko",
        "...olololloggggo",
        "....orrooro.....",
        "....orrooro.....",
        "....orrooro.....",
        "....oooooo......"
      ]
    ]
  };

  // Moon rabbit that pounds with a wooden mallet, then hops.
  S.usagi = {
    w: 14, h: 16,
    pal: {
      'o': ['#3a3450', 'fur'],
      'w': ['#f0eef8', 'fur'],
      's': ['#c0bcd8', 'fur'],
      'p': ['#ff9ab8', 'fur'],
      'e': ['#d4313d', 'gold'],
      'H': ['#8a6a40', 'wood'],
      'M': ['#6a4a2a', 'wood'],
      'L': ['#a8885a', 'wood']
    },
    frames: [
      [ // 0 stand: ears straight up, mallet over shoulder, feet flat
        "oLLo....oooooo",
        "oMMo....opwopw",
        "oMMoH...opwopw",
        ".....H..opwopw",
        "......H.opwopw",
        ".......Hopwopw",
        ".......oooooo.",
        ".......owwewo.",
        ".......owwwwpo",
        "..owwo.oooooo.",
        "..oww.oswwwo..",
        "..owwooswwwo..",
        "......oswwwo..",
        "......oswwwo..",
        ".....owwwwo...",
        ".....owwwwwo.."
      ],
      [ // 1 hop: body up two rows, ears swept left, legs reach the ground
        "oLLo.oooooo...",
        "oMMo..opwopw..",
        "oMMoH..opwopw.",
        ".....H..opwopw",
        ".......oooooo.",
        ".......owwewo.",
        ".......owwwwpo",
        "..owwo.oooooo.",
        "..oww.oswwwo..",
        "..owwooswwwo..",
        "......oswwwo..",
        "......oswwwo..",
        ".....owwwwo...",
        ".....owwwwo...",
        ".....owwwwo...",
        ".....owwwwwo.."
      ]
    ]
  };

  // bolt (manager-drawn): the oni's lightning orb, white-hot core, gold body, orange rim, cyan sparks jumping around it
  S.bolt = {
    w: 8, h: 8,
    pal: { w: ['#ffffff', 'gold'], y: ['#ffe060', 'gold'], o: ['#ff9a2a', 'gold'], c: ['#9ff0ff', 'gold'] },
    frames: [
      [
        '...c....',
        '..oyo..c',
        '.oywyo.c',
        'coywwyo.',
        '.oywwyoc',
        '..oyyo..',
        'c..oo...',
        '.c....c.',
      ],
      [
        'c.....c.',
        '.c.oo...',
        '..oyyo..',
        '.oywwyo.',
        'coywwyoc',
        '.oywyo..',
        '..oyo.c.',
        '....c...',
      ],
    ],
  };
})();
