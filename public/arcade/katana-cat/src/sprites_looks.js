// Katana Cat - headwear stamps for the cat (cosmetics). Classic script (no modules); attaches to KC.SPRITES.
// Same format as the other sprites: w/h, pal (char -> [hex, material]), frames of w-char rows.
// '.' = transparent. The anchor pixel of each hat lands on the pixel between the cat's eyes on the eye row.
// Cat-relative coords used below: x = hat column - anchor[0], y = hat row - anchor[1];
// the cat faces RIGHT, eyes sit on row 0 at x=-2,-1 and x=+2,+3, head top is row -2.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const S = KC.SPRITES = KC.SPRITES || {};

  // red cloth band across the forehead (rows -2/-1), white knot at the back, two loose ends to the left
  S.hat_band = {
    w: 14, h: 4, anchor: [9, 2],
    pal: {
      r: ['#e0303a', 'cloth'],
      d: ['#8e1f2a', 'cloth'],
      w: ['#f0f0f0', 'cloth']
    },
    frames: [[
      ".drrd.drrrrrd.",
      "rrddwdrrrrrrrd",
      ".rrd..........",
      "..rd.........."
    ]]
  };

  // straw kasa: wide flat brim on row -2, cone to a point at row -6, red chin cord at x=+4
  S.hat_straw = {
    w: 15, h: 7, anchor: [7, 6],
    pal: {
      s: ['#e0c070', 'wood'],
      d: ['#a8883a', 'wood'],
      w: ['#6a5020', 'wood'],
      c: ['#c8303a', 'cloth']
    },
    frames: [[
      ".......w.......",
      ".....wssdw.....",
      "....wssssdw....",
      "..wsswssswsdw..",
      "wssswssssswsdsw",
      "...........c...",
      "...........c..."
    ]]
  };

  // dark ninja hood: rows -5..+3, x -5..+5, eye slit on row 0 (x -3..+4), ear bumps, knot + tails at back-left
  S.hat_hood = {
    w: 13, h: 9, anchor: [7, 5],
    pal: {
      d: ['#2a2438', 'cloth'],
      k: ['#18141f', 'cloth'],
      h: ['#4a4062', 'cloth']
    },
    frames: [[
      "...kdk...kdk.",
      "...kdddddddk.",
      "..kdddddddddk",
      "d.kdddhhddddk",
      "khkdddddddddk",
      "d.kd........k",
      ".kkdddddddddk",
      "...kdddddddk.",
      "....kdddddk.."
    ]]
  };

  // iron kabuto: bowl rows -6..-2, gold crescent horns up to row -10, flared neck guard at the back-left
  S.hat_helmet = {
    w: 15, h: 11, anchor: [9, 10],
    pal: {
      i: ['#3a3c4a', 'metal'],
      l: ['#6a6e80', 'metal'],
      k: ['#16181f', 'metal'],
      g: ['#ffd84a', 'gold'],
      s: ['#c89a20', 'gold']
    },
    frames: [[
      "....g.........g",
      "....gs.......sg",
      ".....gs.....sg.",
      "......gs...sg..",
      ".....kisgggsik.",
      "....kiiiiiiiiik",
      "....killliiiiik",
      "....kiiiiiiiiik",
      "..killllllllllk",
      ".kiil..........",
      "kiiil.........."
    ]]
  };

  // red oni mask: rows -2..+3, stone horns above, angry brows, transparent eye holes, fanged mouth on row +2
  S.hat_mask = {
    w: 9, h: 8, anchor: [4, 4],
    pal: {
      r: ['#c83a3a', 'cloth'],
      d: ['#8a2020', 'cloth'],
      b: ['#4a1414', 'cloth'],
      h: ['#f0e0a0', 'stone'],
      m: ['#2a0a0a', 'cloth'],
      f: ['#f0f0f0', 'cloth']
    },
    frames: [[
      ".h.....h.",
      ".h.....h.",
      "drrrrrrrd",
      "dbbbrrbbd",
      "dr..rr..d",
      "drrrrrrrd",
      "ddfmmmfdd",
      "..drrrd.."
    ]]
  };
})();
